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
import { PortfolioItem, PortfolioSnapshot } from "@/domain/models";

const PORTFOLIO_COLLECTION = "portfolio";
const PORTFOLIO_HISTORY_COLLECTION = "portfolio_history";

function mapDocToPortfolioItem(
  d: QueryDocumentSnapshot<DocumentData, DocumentData>,
  vaultKey: Uint8Array | null
): PortfolioItem {
  const data = d.data();
  const item: PortfolioItem = {
    id: d.id,
    user_id: data.user_id,
    name: typeof data.name === "string" ? data.name : "",
    categoryGroup: data.categoryGroup,
    category: typeof data.category === "string" ? data.category : "Other",
    amount: typeof data.amount === "number" ? data.amount : 0,
    timestamp: data.timestamp?.toDate
      ? data.timestamp.toDate()
      : new Date(data.timestamp ?? Date.now()),
    isEncrypted: Boolean(data.isEncrypted),
    v: data.v,
  };

  if (item.isEncrypted) {
    if (vaultKey) {
      try {
        item.name = VaultCrypto.decryptString(data.name, vaultKey);
        item.category = VaultCrypto.decryptString(data.category, vaultKey);
        item.amount = VaultCrypto.decryptNumber(data.amount, vaultKey);
      } catch {
        item.name = "[Locked Portfolio Item]";
        item.category = "Locked";
        item.amount = 0;
        item.decryptionFailed = true;
      }
    } else {
      item.name = "[Locked Portfolio Item]";
      item.category = "Locked";
      item.amount = 0;
    }
  }

  return item;
}

function mapDocToPortfolioSnapshot(
  d: QueryDocumentSnapshot<DocumentData, DocumentData>,
  vaultKey: Uint8Array | null
): PortfolioSnapshot {
  const data = d.data();
  const snap: PortfolioSnapshot = {
    id: d.id,
    user_id: data.user_id,
    monthYear: data.monthYear,
    totalNetWorth: typeof data.totalNetWorth === "number" ? data.totalNetWorth : 0,
    liquid: typeof data.liquid === "number" ? data.liquid : 0,
    investments: typeof data.investments === "number" ? data.investments : 0,
    receivables: typeof data.receivables === "number" ? data.receivables : 0,
    liabilities: typeof data.liabilities === "number" ? data.liabilities : 0,
    items: typeof data.items === "object" && data.items !== null ? data.items : undefined,
    ledgerSummary:
      typeof data.ledgerSummary === "object" && data.ledgerSummary !== null
        ? data.ledgerSummary
        : undefined,
    timestamp: data.timestamp?.toDate
      ? data.timestamp.toDate()
      : new Date(data.timestamp ?? Date.now()),
    isEncrypted: Boolean(data.isEncrypted),
    v: data.v,
  };

  if (snap.isEncrypted) {
    if (vaultKey) {
      try {
        snap.totalNetWorth = VaultCrypto.decryptNumber(data.totalNetWorth, vaultKey);
        snap.liquid = VaultCrypto.decryptNumber(data.liquid, vaultKey);
        snap.investments = VaultCrypto.decryptNumber(data.investments, vaultKey);
        snap.receivables = VaultCrypto.decryptNumber(data.receivables, vaultKey);
        snap.liabilities = VaultCrypto.decryptNumber(data.liabilities, vaultKey);
        if (typeof data.items === "string" && data.items) {
          snap.items = JSON.parse(VaultCrypto.decryptString(data.items, vaultKey));
        }
        if (typeof data.ledgerSummary === "string" && data.ledgerSummary) {
          snap.ledgerSummary = JSON.parse(VaultCrypto.decryptString(data.ledgerSummary, vaultKey));
        }
      } catch {
        snap.decryptionFailed = true;
      }
    } else {
      snap.totalNetWorth = 0;
      snap.liquid = 0;
      snap.investments = 0;
      snap.receivables = 0;
      snap.liabilities = 0;
    }
  }

  return snap;
}

export async function fetchPortfolio(
  userId: string,
  vaultKey: Uint8Array | null
): Promise<PortfolioItem[]> {
  const q = query(
    collection(db, PORTFOLIO_COLLECTION),
    where("user_id", "==", userId),
    orderBy("timestamp", "desc")
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => mapDocToPortfolioItem(d, vaultKey));
}

export async function fetchPortfolioHistory(
  userId: string,
  vaultKey: Uint8Array | null,
  limitCount = 24
): Promise<PortfolioSnapshot[]> {
  const q = query(
    collection(db, PORTFOLIO_HISTORY_COLLECTION),
    where("user_id", "==", userId),
    orderBy("monthYear", "desc"),
    orderBy("timestamp", "desc"),
    limit(limitCount)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => mapDocToPortfolioSnapshot(d, vaultKey));
}

export function subscribeToPortfolio(
  userId: string,
  vaultKey: Uint8Array | null,
  onUpdate: (items: PortfolioItem[]) => void,
  onError?: (error: unknown) => void
) {
  const q = query(
    collection(db, PORTFOLIO_COLLECTION),
    where("user_id", "==", userId),
    orderBy("timestamp", "desc")
  );

  return onSnapshot(
    q,
    (snapshot) => {
      onUpdate(snapshot.docs.map((d) => mapDocToPortfolioItem(d, vaultKey)));
    },
    onError
  );
}

export async function addPortfolioItem(
  item: Omit<PortfolioItem, "id">,
  vaultKey: Uint8Array | null
): Promise<string> {
  if (!Number.isFinite(item.amount) || item.amount < 0) {
    throw new Error("Amount must be zero or positive");
  }

  const payload: Record<string, unknown> = {
    user_id: item.user_id,
    categoryGroup: item.categoryGroup,
    timestamp: Timestamp.fromDate(item.timestamp),
    isEncrypted: !!vaultKey,
    v: vaultKey ? 1 : null,
    name: vaultKey ? VaultCrypto.encryptString(item.name, vaultKey) : item.name,
    category: vaultKey ? VaultCrypto.encryptString(item.category, vaultKey) : item.category,
    amount: vaultKey ? VaultCrypto.encryptNumber(item.amount, vaultKey) : item.amount,
  };

  const docRef = await addDoc(collection(db, PORTFOLIO_COLLECTION), payload);
  return docRef.id;
}

export async function updatePortfolioItem(
  itemId: string,
  updates: Partial<Pick<PortfolioItem, "name" | "categoryGroup" | "category" | "amount" | "timestamp">>,
  vaultKey: Uint8Array | null
): Promise<void> {
  if (updates.amount !== undefined && (!Number.isFinite(updates.amount) || updates.amount < 0)) {
    throw new Error("Amount must be zero or positive");
  }

  const payload: Record<string, unknown> = {};
  if (updates.categoryGroup !== undefined) payload.categoryGroup = updates.categoryGroup;
  if (updates.timestamp !== undefined) payload.timestamp = Timestamp.fromDate(updates.timestamp);

  if (vaultKey) {
    payload.isEncrypted = true;
    payload.v = 1;
    if (updates.name !== undefined) payload.name = VaultCrypto.encryptString(updates.name, vaultKey);
    if (updates.category !== undefined) payload.category = VaultCrypto.encryptString(updates.category, vaultKey);
    if (updates.amount !== undefined) payload.amount = VaultCrypto.encryptNumber(updates.amount, vaultKey);
  } else {
    if (updates.name !== undefined) payload.name = updates.name;
    if (updates.category !== undefined) payload.category = updates.category;
    if (updates.amount !== undefined) payload.amount = updates.amount;
  }

  await updateDoc(doc(db, PORTFOLIO_COLLECTION, itemId), payload);
}

export async function deletePortfolioItem(itemId: string): Promise<void> {
  await deleteDoc(doc(db, PORTFOLIO_COLLECTION, itemId));
}

export function subscribeToPortfolioHistory(
  userId: string,
  vaultKey: Uint8Array | null,
  onUpdate: (history: PortfolioSnapshot[]) => void,
  onError?: (error: unknown) => void,
  limitCount = 12
) {
  const q = query(
    collection(db, PORTFOLIO_HISTORY_COLLECTION),
    where("user_id", "==", userId),
    orderBy("monthYear", "desc"),
    orderBy("timestamp", "desc"),
    limit(limitCount)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      onUpdate(snapshot.docs.map((d) => mapDocToPortfolioSnapshot(d, vaultKey)));
    },
    onError
  );
}

export async function savePortfolioSnapshot(
  snapshot: Omit<PortfolioSnapshot, "id" | "timestamp"> & { timestamp?: Date },
  vaultKey: Uint8Array | null
): Promise<string> {
  const payload: Record<string, unknown> = {
    user_id: snapshot.user_id,
    monthYear: snapshot.monthYear,
    timestamp: snapshot.timestamp ? Timestamp.fromDate(snapshot.timestamp) : Timestamp.now(),
    isEncrypted: !!vaultKey,
    v: vaultKey ? 1 : null,
  };

  if (vaultKey) {
    payload.totalNetWorth = VaultCrypto.encryptNumber(snapshot.totalNetWorth, vaultKey);
    payload.liquid = VaultCrypto.encryptNumber(snapshot.liquid, vaultKey);
    payload.investments = VaultCrypto.encryptNumber(snapshot.investments, vaultKey);
    payload.receivables = VaultCrypto.encryptNumber(snapshot.receivables, vaultKey);
    payload.liabilities = VaultCrypto.encryptNumber(snapshot.liabilities, vaultKey);
    if (snapshot.items) {
      payload.items = VaultCrypto.encryptString(JSON.stringify(snapshot.items), vaultKey);
    }
    if (snapshot.ledgerSummary) {
      payload.ledgerSummary = VaultCrypto.encryptString(
        JSON.stringify(snapshot.ledgerSummary),
        vaultKey
      );
    }
  } else {
    payload.totalNetWorth = snapshot.totalNetWorth;
    payload.liquid = snapshot.liquid;
    payload.investments = snapshot.investments;
    payload.receivables = snapshot.receivables;
    payload.liabilities = snapshot.liabilities;
    if (snapshot.items) payload.items = snapshot.items;
    if (snapshot.ledgerSummary) payload.ledgerSummary = snapshot.ledgerSummary;
  }

  const docRef = await addDoc(collection(db, PORTFOLIO_HISTORY_COLLECTION), payload);
  return docRef.id;
}

export async function updatePortfolioSnapshot(
  snapshotId: string,
  updates: Partial<PortfolioSnapshot>,
  vaultKey: Uint8Array | null
): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (updates.monthYear !== undefined) payload.monthYear = updates.monthYear;
  if (updates.timestamp !== undefined) payload.timestamp = Timestamp.fromDate(updates.timestamp);

  if (vaultKey) {
    payload.isEncrypted = true;
    payload.v = 1;
    if (updates.totalNetWorth !== undefined) {
      payload.totalNetWorth = VaultCrypto.encryptNumber(updates.totalNetWorth, vaultKey);
    }
    if (updates.liquid !== undefined) {
      payload.liquid = VaultCrypto.encryptNumber(updates.liquid, vaultKey);
    }
    if (updates.investments !== undefined) {
      payload.investments = VaultCrypto.encryptNumber(updates.investments, vaultKey);
    }
    if (updates.receivables !== undefined) {
      payload.receivables = VaultCrypto.encryptNumber(updates.receivables, vaultKey);
    }
    if (updates.liabilities !== undefined) {
      payload.liabilities = VaultCrypto.encryptNumber(updates.liabilities, vaultKey);
    }
    if (updates.items !== undefined) {
      payload.items = VaultCrypto.encryptString(JSON.stringify(updates.items), vaultKey);
    }
    if (updates.ledgerSummary !== undefined) {
      payload.ledgerSummary = VaultCrypto.encryptString(
        JSON.stringify(updates.ledgerSummary),
        vaultKey
      );
    }
  } else {
    if (updates.totalNetWorth !== undefined) payload.totalNetWorth = updates.totalNetWorth;
    if (updates.liquid !== undefined) payload.liquid = updates.liquid;
    if (updates.investments !== undefined) payload.investments = updates.investments;
    if (updates.receivables !== undefined) payload.receivables = updates.receivables;
    if (updates.liabilities !== undefined) payload.liabilities = updates.liabilities;
    if (updates.items !== undefined) payload.items = updates.items;
    if (updates.ledgerSummary !== undefined) payload.ledgerSummary = updates.ledgerSummary;
  }

  await updateDoc(doc(db, PORTFOLIO_HISTORY_COLLECTION, snapshotId), payload);
}

export async function deletePortfolioSnapshot(snapshotId: string): Promise<void> {
  await deleteDoc(doc(db, PORTFOLIO_HISTORY_COLLECTION, snapshotId));
}
