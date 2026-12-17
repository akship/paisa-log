import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  DocumentData,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  QueryDocumentSnapshot,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { VaultCrypto } from "@/core/crypto/vault-crypto";
import { db } from "@/data/firebase/config";
import { incrementCategoryUsage } from "@/data/repositories/preferences-repository";
import { Transaction, TransactionType } from "@/domain/models";

const TRANSACTIONS_COLLECTION = "transactions";

const decryptionCache = new Map<string, Transaction>();
let lastCacheKeyRef: Uint8Array | null = null;

export async function checkDuplicateTransaction(
  userId: string,
  amount: number,
  date: Date,
  category: string,
  description: string,
  vaultKey: Uint8Array | null
): Promise<boolean> {
  const startOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
  const endOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);

  const q = query(
    collection(db, TRANSACTIONS_COLLECTION),
    where("user_id", "==", userId),
    where("timestamp", ">=", Timestamp.fromDate(startOfDay)),
    where("timestamp", "<=", Timestamp.fromDate(endOfDay)),
    orderBy("timestamp", "desc")
  );

  const snapshot = await getDocs(q);
  if (snapshot.empty) return false;

  for (const d of snapshot.docs) {
    const data = d.data();
    if (!data.isEncrypted) {
      if (data.amount === amount && data.category === category && data.description === description) {
        return true;
      }
    } else if (vaultKey) {
      try {
        const decAmt = VaultCrypto.decryptNumber(data.amount, vaultKey);
        const decCat = VaultCrypto.decryptString(data.category, vaultKey);
        const decDesc = VaultCrypto.decryptString(data.description, vaultKey);
        if (decAmt === amount && decCat === category && decDesc === description) {
          return true;
        }
      } catch {
        // Ignore entries encrypted with a different key
      }
    }
  }

  return false;
}

export async function addTransaction(
  transaction: Omit<Transaction, "id">,
  vaultKey: Uint8Array | null
): Promise<string> {
  if (!Number.isFinite(transaction.amount) || transaction.amount <= 0) {
    throw new Error("Amount must be a positive number");
  }

  const payload: Record<string, unknown> = {
    user_id: transaction.user_id,
    type: transaction.type,
    timestamp: Timestamp.fromDate(transaction.timestamp),
    isEncrypted: !!vaultKey,
    v: vaultKey ? 1 : null,
    description: vaultKey
      ? VaultCrypto.encryptString(transaction.description, vaultKey)
      : transaction.description,
    category: vaultKey
      ? VaultCrypto.encryptString(transaction.category, vaultKey)
      : transaction.category,
    amount: vaultKey
      ? VaultCrypto.encryptNumber(transaction.amount, vaultKey)
      : transaction.amount,
  };

  const docRef = await addDoc(collection(db, TRANSACTIONS_COLLECTION), payload);
  await incrementCategoryUsage(transaction.user_id, transaction.type, transaction.category);
  return docRef.id;
}

export async function updateTransaction(
  transactionId: string,
  data: Partial<Pick<Transaction, "type" | "amount" | "category" | "description" | "timestamp">>,
  vaultKey: Uint8Array | null
): Promise<void> {
  if (data.amount !== undefined && (!Number.isFinite(data.amount) || data.amount <= 0)) {
    throw new Error("Amount must be a positive number");
  }

  const updatePayload: Record<string, unknown> = {};
  if (data.type !== undefined) updatePayload.type = data.type;
  if (data.timestamp !== undefined) updatePayload.timestamp = Timestamp.fromDate(data.timestamp);

  if (vaultKey) {
    updatePayload.isEncrypted = true;
    updatePayload.v = 1;
    if (data.description !== undefined) {
      updatePayload.description = VaultCrypto.encryptString(data.description, vaultKey);
    }
    if (data.category !== undefined) {
      updatePayload.category = VaultCrypto.encryptString(data.category, vaultKey);
    }
    if (data.amount !== undefined) {
      updatePayload.amount = VaultCrypto.encryptNumber(data.amount, vaultKey);
    }
  } else {
    if (data.description !== undefined) updatePayload.description = data.description;
    if (data.category !== undefined) updatePayload.category = data.category;
    if (data.amount !== undefined) updatePayload.amount = data.amount;
  }

  await updateDoc(doc(db, TRANSACTIONS_COLLECTION, transactionId), updatePayload);
}

export async function deleteTransaction(transactionId: string): Promise<void> {
  await deleteDoc(doc(db, TRANSACTIONS_COLLECTION, transactionId));
}

function mapDocToTransaction(
  d: QueryDocumentSnapshot<DocumentData, DocumentData>,
  vaultKey: Uint8Array | null
): Transaction {
  if (vaultKey !== lastCacheKeyRef) {
    decryptionCache.clear();
    lastCacheKeyRef = vaultKey;
  }

  const data = d.data();
  const timestamp = data.timestamp?.toDate
    ? data.timestamp.toDate()
    : new Date(data.timestamp ?? Date.now());
  const cacheSignature = `${d.id}|${data.type}|${data.amount}|${data.category}|${data.description}|${timestamp.getTime()}|${Boolean(data.isEncrypted)}`;

  if (vaultKey) {
    const cached = decryptionCache.get(cacheSignature);
    if (cached) return cached;
  }

  const tx: Transaction = {
    id: d.id,
    user_id: data.user_id,
    type: data.type,
    amount: typeof data.amount === "number" ? data.amount : 0,
    category: typeof data.category === "string" ? data.category : "Unknown",
    description: typeof data.description === "string" ? data.description : "",
    timestamp,
    isEncrypted: Boolean(data.isEncrypted),
    v: data.v,
  };

  if (tx.isEncrypted) {
    if (vaultKey) {
      try {
        tx.description = VaultCrypto.decryptString(data.description, vaultKey);
        tx.category = VaultCrypto.decryptString(data.category, vaultKey);
        tx.amount = VaultCrypto.decryptNumber(data.amount, vaultKey);
        decryptionCache.set(cacheSignature, tx);
      } catch {
        tx.decryptionFailed = true;
      }
    } else {
      tx.description = "[Locked Data]";
      tx.category = "Unknown";
      tx.amount = 0;
    }
  }

  return tx;
}

export async function fetchOlderTransactions(
  userId: string,
  beforeDate: Date,
  vaultKey: Uint8Array | null,
  limitCount = 15
): Promise<Transaction[]> {
  const q = query(
    collection(db, TRANSACTIONS_COLLECTION),
    where("user_id", "==", userId),
    where("timestamp", "<", Timestamp.fromDate(beforeDate)),
    orderBy("timestamp", "desc"),
    limit(limitCount)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => mapDocToTransaction(d, vaultKey));
}

export async function fetchTransactionsSince(
  userId: string,
  startDate: Date,
  vaultKey: Uint8Array | null
): Promise<Transaction[]> {
  const q = query(
    collection(db, TRANSACTIONS_COLLECTION),
    where("user_id", "==", userId),
    where("timestamp", ">=", Timestamp.fromDate(startDate)),
    orderBy("timestamp", "desc")
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => mapDocToTransaction(d, vaultKey));
}

export function subscribeToRecentTransactions(
  userId: string,
  vaultKey: Uint8Array | null,
  onUpdate: (transactions: Transaction[]) => void,
  onError?: (error: unknown) => void,
  limitCount = 20
) {
  const q = query(
    collection(db, TRANSACTIONS_COLLECTION),
    where("user_id", "==", userId),
    orderBy("timestamp", "desc"),
    limit(limitCount)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      onUpdate(snapshot.docs.map((d) => mapDocToTransaction(d, vaultKey)));
    },
    onError
  );
}

export function subscribeToMonthTransactions(
  userId: string,
  year: number,
  month: number,
  vaultKey: Uint8Array | null,
  onUpdate: (transactions: Transaction[]) => void,
  onError?: (error: unknown) => void
) {
  const start = new Date(year, month, 1, 0, 0, 0, 0);
  const end = new Date(year, month + 1, 0, 23, 59, 59, 999);

  const q = query(
    collection(db, TRANSACTIONS_COLLECTION),
    where("user_id", "==", userId),
    where("timestamp", ">=", Timestamp.fromDate(start)),
    where("timestamp", "<=", Timestamp.fromDate(end)),
    orderBy("timestamp", "desc")
  );

  return onSnapshot(
    q,
    (snapshot) => {
      onUpdate(snapshot.docs.map((d) => mapDocToTransaction(d, vaultKey)));
    },
    onError
  );
}

export function subscribeToTransactionsSince(
  userId: string,
  startDate: Date,
  vaultKey: Uint8Array | null,
  onUpdate: (transactions: Transaction[]) => void,
  onError?: (error: unknown) => void
) {
  const q = query(
    collection(db, TRANSACTIONS_COLLECTION),
    where("user_id", "==", userId),
    where("timestamp", ">=", Timestamp.fromDate(startDate)),
    orderBy("timestamp", "desc")
  );

  return onSnapshot(
    q,
    (snapshot) => {
      onUpdate(snapshot.docs.map((d) => mapDocToTransaction(d, vaultKey)));
    },
    onError
  );
}

export interface RecentMemo {
  desc: string;
  cat: string;
  type: TransactionType;
  count: number;
}

export async function getRecentMemos(
  userId: string,
  vaultKey: Uint8Array | null,
  limitCount = 25
): Promise<RecentMemo[]> {
  const q = query(
    collection(db, TRANSACTIONS_COLLECTION),
    where("user_id", "==", userId),
    orderBy("timestamp", "desc"),
    limit(limitCount)
  );

  const snapshot = await getDocs(q);
  const memosMap = new Map<string, RecentMemo>();

  for (const d of snapshot.docs) {
    const data = d.data();
    let description = data.description;
    let category = data.category;
    const type: TransactionType = data.type;

    if (data.isEncrypted) {
      if (!vaultKey) continue;
      try {
        description = VaultCrypto.decryptString(data.description, vaultKey);
        category = VaultCrypto.decryptString(data.category, vaultKey);
      } catch {
        continue;
      }
    }

    if (typeof description === "string" && description.trim() && description !== "[Locked Data]") {
      const normalized = description.trim();
      const mapKey = `${normalized.toLowerCase()}_${category}_${type}`;
      const existing = memosMap.get(mapKey);
      if (existing) {
        existing.count += 1;
      } else {
        memosMap.set(mapKey, { desc: normalized, cat: category, type, count: 1 });
      }
    }
  }

  return Array.from(memosMap.values()).sort((a, b) => b.count - a.count);
}
