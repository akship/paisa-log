import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { VaultCrypto } from "@/core/crypto/vault-crypto";
import {
  fetchOlderTransactions,
  fetchTransactionsSince,
  RecentMemo,
  subscribeToRecentTransactions,
} from "@/data/repositories/transaction-repository";
import { Transaction, TransactionType } from "@/domain/models";
import { useAuth } from "@/features/auth/auth-context";

export interface ActivityLogItem {
  logId: string;
  action: "Added" | "Edited" | "Removed";
  type: TransactionType;
  amount: number;
  category: string;
  description: string;
  txDateIso: string;
  actionAt: number;
}

interface PersistedTxCache {
  coveredSinceMs: number | null;
  items: (Omit<Transaction, "timestamp"> & { timestampIso: string })[];
}

const ACTIVITY_STORAGE_PREFIX = "@paisalog_activity_";
const TX_CACHE_STORAGE_PREFIX = "@paisalog_tx_cache_";
const MAX_ACTIVITY_ITEMS = 15;
const LIVE_HEAD_LIMIT = 15;
const OLDER_PAGE_SIZE = 15;

interface TransactionsContextValue {
  transactions: Transaction[];
  memos: RecentMemo[];
  activityLog: ActivityLogItem[];
  hasMoreOlder: boolean;
  loadingOlder: boolean;
  refreshing: boolean;
  loadOlderTransactions: () => Promise<void>;
  ensureRangeCovered: (startDate: Date) => Promise<void>;
  forceRefreshTransactions: () => Promise<void>;
  upsertLocalTransaction: (tx: Transaction) => void;
  removeLocalTransaction: (id: string) => void;
  hasDuplicateForDay: (
    amount: number,
    date: Date,
    category: string,
    description: string
  ) => boolean | null;
  recordActivity: (entry: Omit<ActivityLogItem, "logId" | "actionAt">) => void;
  clearActivityLog: () => void;
}

const TransactionsContext = createContext<TransactionsContextValue | null>(null);

function sortByTimestampDesc(list: Transaction[]): Transaction[] {
  return [...list].sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
}

export function TransactionsProvider({ children }: { children: React.ReactNode }) {
  const { user, vaultKey } = useAuth();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [activityLog, setActivityLog] = useState<ActivityLogItem[]>([]);
  const [hasMoreOlder, setHasMoreOlder] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const coveredSinceMsRef = useRef<number | null>(null);
  const transactionsRef = useRef<Transaction[]>([]);
  const prevLiveHeadIdsRef = useRef<Set<string>>(new Set());

  const persistTxCache = useCallback(
    (items: Transaction[], coveredSinceMs: number | null) => {
      if (!user || !vaultKey) return;
      const payload: PersistedTxCache = {
        coveredSinceMs,
        items: items.map((tx) => ({
          ...tx,
          timestampIso: tx.timestamp.toISOString(),
        })),
      };
      try {
        const encrypted = VaultCrypto.encryptString(JSON.stringify(payload), vaultKey);
        AsyncStorage.setItem(`${TX_CACHE_STORAGE_PREFIX}${user.uid}`, encrypted).catch(() => {});
      } catch {
        // Ignore serialization/storage errors
      }
    },
    [user, vaultKey]
  );

  const updateTransactionsState = useCallback(
    (updater: (prev: Transaction[]) => Transaction[], nextCoveredSinceMs?: number | null) => {
      setTransactions((prev) => {
        const next = sortByTimestampDesc(updater(prev));
        transactionsRef.current = next;
        if (nextCoveredSinceMs !== undefined) {
          coveredSinceMsRef.current = nextCoveredSinceMs;
        }
        persistTxCache(next, coveredSinceMsRef.current);
        return next;
      });
    },
    [persistTxCache]
  );

  // Hydrate encrypted local caches + subscribe ONLY to latest LIVE_HEAD_LIMIT items
  useEffect(() => {
    if (!user || !vaultKey) {
      transactionsRef.current = [];
      coveredSinceMsRef.current = null;
      prevLiveHeadIdsRef.current = new Set();
      return;
    }

    let active = true;
    const txCacheKey = `${TX_CACHE_STORAGE_PREFIX}${user.uid}`;
    const activityKey = `${ACTIVITY_STORAGE_PREFIX}${user.uid}`;

    AsyncStorage.getItem(txCacheKey)
      .then((encrypted) => {
        if (!active || !encrypted) return;
        const parsed = JSON.parse(VaultCrypto.decryptString(encrypted, vaultKey)) as PersistedTxCache;
        if (Array.isArray(parsed?.items)) {
          const restored: Transaction[] = parsed.items.map((item) => ({
            ...item,
            timestamp: new Date(item.timestampIso),
          }));
          coveredSinceMsRef.current = parsed.coveredSinceMs ?? null;
          const sorted = sortByTimestampDesc(restored);
          transactionsRef.current = sorted;
          setTransactions(sorted);
        }
      })
      .catch(() => {});

    AsyncStorage.getItem(activityKey)
      .then((encrypted) => {
        if (!active || !encrypted) return;
        const parsed = JSON.parse(VaultCrypto.decryptString(encrypted, vaultKey));
        if (Array.isArray(parsed)) setActivityLog(parsed);
      })
      .catch(() => {
        if (active) setActivityLog([]);
      });

    // Live listener covers only the newest LIVE_HEAD_LIMIT entries
    const unsubLiveHead = subscribeToRecentTransactions(
      user.uid,
      vaultKey,
      (liveItems) => {
        if (!active) return;
        const incomingIds = new Set(liveItems.map((t) => t.id).filter(Boolean) as string[]);
        const oldestLiveMs =
          liveItems.length > 0 ? liveItems[liveItems.length - 1].timestamp.getTime() : 0;

        // Detect deletions within the previous live head window
        const removedFromHead = new Set<string>();
        for (const oldId of prevLiveHeadIdsRef.current) {
          if (!incomingIds.has(oldId)) {
            removedFromHead.add(oldId);
          }
        }
        prevLiveHeadIdsRef.current = incomingIds;

        updateTransactionsState((prev) => {
          const byId = new Map<string, Transaction>();
          for (const tx of prev) {
            if (!tx.id) continue;
            // Remove items that disappeared from the live window (unless pushed down by newer items)
            if (removedFromHead.has(tx.id) && tx.timestamp.getTime() >= oldestLiveMs) {
              continue;
            }
            byId.set(tx.id, tx);
          }
          for (const tx of liveItems) {
            if (tx.id) byId.set(tx.id, tx);
          }
          return Array.from(byId.values());
        });
      },
      undefined,
      LIVE_HEAD_LIMIT
    );

    return () => {
      active = false;
      unsubLiveHead();
    };
  }, [user, vaultKey, updateTransactionsState]);

  const loadOlderTransactions = useCallback(async () => {
    if (!user || !vaultKey || loadingOlder || !hasMoreOlder) return;
    const current = transactionsRef.current;
    const oldest = current.length > 0 ? current[current.length - 1].timestamp : new Date();

    setLoadingOlder(true);
    try {
      const older = await fetchOlderTransactions(user.uid, oldest, vaultKey, OLDER_PAGE_SIZE);
      if (older.length < OLDER_PAGE_SIZE) {
        setHasMoreOlder(false);
      }
      if (older.length > 0) {
        const oldestFetchedMs = older[older.length - 1].timestamp.getTime();
        const nextCovered =
          coveredSinceMsRef.current !== null
            ? Math.min(coveredSinceMsRef.current, oldestFetchedMs)
            : oldestFetchedMs;

        updateTransactionsState((prev) => {
          const byId = new Map<string, Transaction>();
          for (const tx of prev) if (tx.id) byId.set(tx.id, tx);
          for (const tx of older) if (tx.id) byId.set(tx.id, tx);
          return Array.from(byId.values());
        }, nextCovered);
      }
    } finally {
      setLoadingOlder(false);
    }
  }, [user, vaultKey, loadingOlder, hasMoreOlder, updateTransactionsState]);

  const ensureRangeCovered = useCallback(
    async (startDate: Date) => {
      if (!user || !vaultKey) return;
      const targetMs = startDate.getTime();
      if (coveredSinceMsRef.current !== null && coveredSinceMsRef.current <= targetMs) {
        return; // Already cached locally! 0 server reads.
      }

      const fetched = await fetchTransactionsSince(user.uid, startDate, vaultKey);
      updateTransactionsState((prev) => {
        const byId = new Map<string, Transaction>();
        for (const tx of prev) if (tx.id) byId.set(tx.id, tx);
        for (const tx of fetched) if (tx.id) byId.set(tx.id, tx);
        return Array.from(byId.values());
      }, targetMs);
    },
    [user, vaultKey, updateTransactionsState]
  );

  const forceRefreshTransactions = useCallback(async () => {
    if (!user || !vaultKey) return;
    setRefreshing(true);
    try {
      const current = transactionsRef.current;
      const fallbackStart = new Date();
      fallbackStart.setDate(1);
      fallbackStart.setHours(0, 0, 0, 0);

      const oldestMs =
        current.length > 0
          ? current[current.length - 1].timestamp.getTime()
          : fallbackStart.getTime();
      const sinceMs =
        coveredSinceMsRef.current !== null
          ? Math.min(coveredSinceMsRef.current, oldestMs)
          : oldestMs;

      const fresh = await fetchTransactionsSince(user.uid, new Date(sinceMs), vaultKey);
      updateTransactionsState(() => fresh, sinceMs);
    } finally {
      setRefreshing(false);
    }
  }, [user, vaultKey, updateTransactionsState]);

  const upsertLocalTransaction = useCallback(
    (tx: Transaction) => {
      if (!tx.id) return;
      updateTransactionsState((prev) => {
        const filtered = prev.filter((item) => item.id !== tx.id);
        return [tx, ...filtered];
      });
    },
    [updateTransactionsState]
  );

  const removeLocalTransaction = useCallback(
    (id: string) => {
      updateTransactionsState((prev) => prev.filter((tx) => tx.id !== id));
    },
    [updateTransactionsState]
  );

  const hasDuplicateForDay = useCallback(
    (amount: number, date: Date, category: string, description: string): boolean | null => {
      const startOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
      const endOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
      const startMs = startOfDay.getTime();
      const endMs = endOfDay.getTime();

      const list = transactionsRef.current;
      const coveredFull =
        coveredSinceMsRef.current !== null && coveredSinceMsRef.current <= startMs;
      const coveredByLiveHead =
        list.length > 0 && list[list.length - 1].timestamp.getTime() < startMs;

      if (!coveredFull && !coveredByLiveHead) {
        return null; // Date may extend beyond cached window; fall back to Firestore query
      }

      for (const tx of list) {
        const ts = tx.timestamp.getTime();
        if (ts < startMs || ts > endMs || tx.decryptionFailed) continue;
        if (
          tx.amount === amount &&
          tx.category === category &&
          tx.description.trim() === description.trim()
        ) {
          return true;
        }
      }
      return false;
    },
    []
  );

  const persistActivity = useCallback(
    (next: ActivityLogItem[]) => {
      if (!user || !vaultKey) return;
      try {
        const encrypted = VaultCrypto.encryptString(JSON.stringify(next), vaultKey);
        AsyncStorage.setItem(`${ACTIVITY_STORAGE_PREFIX}${user.uid}`, encrypted).catch(() => {});
      } catch {
        // Ignore storage error
      }
    },
    [user, vaultKey]
  );

  const recordActivity = useCallback(
    (entry: Omit<ActivityLogItem, "logId" | "actionAt">) => {
      const item: ActivityLogItem = {
        ...entry,
        logId: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        actionAt: Date.now(),
      };
      setActivityLog((prev) => {
        const next = [item, ...prev].slice(0, MAX_ACTIVITY_ITEMS);
        persistActivity(next);
        return next;
      });
    },
    [persistActivity]
  );

  const clearActivityLog = useCallback(() => {
    setActivityLog([]);
    if (!user) return;
    AsyncStorage.removeItem(`${ACTIVITY_STORAGE_PREFIX}${user.uid}`).catch(() => {});
  }, [user]);

  const memos = useMemo(() => {
    const map = new Map<string, RecentMemo>();
    for (const tx of transactions) {
      if (tx.decryptionFailed || !tx.description?.trim() || tx.description === "[Locked Data]") {
        continue;
      }
      const desc = tx.description.trim();
      const key = `${desc.toLowerCase()}_${tx.category}_${tx.type}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, { desc, cat: tx.category, type: tx.type, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [transactions]);

  const activeSession = Boolean(user && vaultKey);
  const exposedTransactions = activeSession ? transactions : [];
  const exposedActivityLog = activeSession ? activityLog : [];

  return (
    <TransactionsContext.Provider
      value={{
        transactions: exposedTransactions,
        memos: activeSession ? memos : [],
        activityLog: exposedActivityLog,
        hasMoreOlder: activeSession ? hasMoreOlder : true,
        loadingOlder,
        refreshing,
        loadOlderTransactions,
        ensureRangeCovered,
        forceRefreshTransactions,
        upsertLocalTransaction,
        removeLocalTransaction,
        hasDuplicateForDay,
        recordActivity,
        clearActivityLog,
      }}
    >
      {children}
    </TransactionsContext.Provider>
  );
}

export function useTransactions(): TransactionsContextValue {
  const ctx = useContext(TransactionsContext);
  if (!ctx) {
    throw new Error("useTransactions must be used within TransactionsProvider");
  }
  return ctx;
}
