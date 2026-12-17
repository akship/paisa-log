import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { VaultCrypto } from "@/core/crypto/vault-crypto";
import {
  fetchPortfolio,
  fetchPortfolioHistory,
} from "@/data/repositories/portfolio-repository";
import { PortfolioItem, PortfolioSnapshot } from "@/domain/models";
import { useAuth } from "@/features/auth/auth-context";

const PORTFOLIO_CACHE_PREFIX = "@paisalog_portfolio_";
const HISTORY_CACHE_PREFIX = "@paisalog_history_";

interface PortfolioContextValue {
  portfolioItems: PortfolioItem[];
  portfolioHistory: PortfolioSnapshot[];
  refreshing: boolean;
  syncError: string | null;
  ensurePortfolioLoaded: () => Promise<void>;
  refreshPortfolio: () => Promise<void>;
  setLocalPortfolioItems: (updater: (prev: PortfolioItem[]) => PortfolioItem[]) => void;
  setLocalPortfolioHistory: (updater: (prev: PortfolioSnapshot[]) => PortfolioSnapshot[]) => void;
}

const PortfolioContext = createContext<PortfolioContextValue | null>(null);

export function PortfolioProvider({ children }: { children: React.ReactNode }) {
  const { user, vaultKey, refreshPreferences } = useAuth();
  const [portfolioItems, setPortfolioItems] = useState<PortfolioItem[]>([]);
  const [portfolioHistory, setPortfolioHistory] = useState<PortfolioSnapshot[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const hasSyncedSessionRef = useRef(false);
  const hasCacheRef = useRef(false);
  const [hydratedKey, setHydratedKey] = useState<string | null>(null);
  const cacheHydrated = Boolean(user && vaultKey && hydratedKey === user.uid);

  const persistItems = useCallback(
    (items: PortfolioItem[]) => {
      if (!user || !vaultKey) return;
      try {
        const serialized = items.map((i) => ({ ...i, timestampIso: i.timestamp.toISOString() }));
        const encrypted = VaultCrypto.encryptString(JSON.stringify(serialized), vaultKey);
        AsyncStorage.setItem(`${PORTFOLIO_CACHE_PREFIX}${user.uid}`, encrypted).catch(() => {});
      } catch {
        // Ignore
      }
    },
    [user, vaultKey]
  );

  const persistHistory = useCallback(
    (history: PortfolioSnapshot[]) => {
      if (!user || !vaultKey) return;
      try {
        const serialized = history.map((s) => ({ ...s, timestampIso: s.timestamp.toISOString() }));
        const encrypted = VaultCrypto.encryptString(JSON.stringify(serialized), vaultKey);
        AsyncStorage.setItem(`${HISTORY_CACHE_PREFIX}${user.uid}`, encrypted).catch(() => {});
      } catch {
        // Ignore
      }
    },
    [user, vaultKey]
  );

  useEffect(() => {
    hasSyncedSessionRef.current = false;
    hasCacheRef.current = false;

    if (!user || !vaultKey) return;

    let active = true;
    Promise.all([
      AsyncStorage.getItem(`${PORTFOLIO_CACHE_PREFIX}${user.uid}`).catch(() => null),
      AsyncStorage.getItem(`${HISTORY_CACHE_PREFIX}${user.uid}`).catch(() => null),
    ]).then(([encItems, encHist]) => {
      if (!active) return;
      let loadedAny = false;
      if (encItems) {
        try {
          const parsed = JSON.parse(VaultCrypto.decryptString(encItems, vaultKey));
          if (Array.isArray(parsed)) {
            setPortfolioItems(
              parsed.map((i: PortfolioItem & { timestampIso: string }) => ({
                ...i,
                timestamp: new Date(i.timestampIso),
              }))
            );
            loadedAny = true;
          }
        } catch {
          // Ignore corrupted cache
        }
      }
      if (encHist) {
        try {
          const parsed = JSON.parse(VaultCrypto.decryptString(encHist, vaultKey));
          if (Array.isArray(parsed)) {
            setPortfolioHistory(
              parsed.map((s: PortfolioSnapshot & { timestampIso: string }) => ({
                ...s,
                timestamp: new Date(s.timestampIso),
              }))
            );
            loadedAny = true;
          }
        } catch {
          // Ignore corrupted cache
        }
      }
      hasCacheRef.current = loadedAny;
      setHydratedKey(user.uid);
    });

    return () => {
      active = false;
    };
  }, [user, vaultKey]);

  const refreshPortfolio = useCallback(async () => {
    if (!user || !vaultKey) return;
    setRefreshing(true);
    setSyncError(null);
    try {
      const [items, hist] = await Promise.all([
        fetchPortfolio(user.uid, vaultKey),
        fetchPortfolioHistory(user.uid, vaultKey, 24),
        refreshPreferences(),
      ]);
      setPortfolioItems(items);
      setPortfolioHistory(hist);
      persistItems(items);
      persistHistory(hist);
      hasSyncedSessionRef.current = true;
      hasCacheRef.current = true;
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : "Failed to load ledger data");
    } finally {
      setRefreshing(false);
    }
  }, [user, vaultKey, refreshPreferences, persistItems, persistHistory]);

  const ensurePortfolioLoaded = useCallback(async () => {
    if (!user || !vaultKey || !cacheHydrated) return;
    if (hasSyncedSessionRef.current || hasCacheRef.current) return;
    await refreshPortfolio();
  }, [user, vaultKey, cacheHydrated, refreshPortfolio]);

  const setLocalPortfolioItems = useCallback(
    (updater: (prev: PortfolioItem[]) => PortfolioItem[]) => {
      setPortfolioItems((prev) => {
        const next = updater(prev);
        persistItems(next);
        return next;
      });
    },
    [persistItems]
  );

  const setLocalPortfolioHistory = useCallback(
    (updater: (prev: PortfolioSnapshot[]) => PortfolioSnapshot[]) => {
      setPortfolioHistory((prev) => {
        const next = updater(prev);
        persistHistory(next);
        return next;
      });
    },
    [persistHistory]
  );

  const active = Boolean(user && vaultKey);

  return (
    <PortfolioContext.Provider
      value={{
        portfolioItems: active ? portfolioItems : [],
        portfolioHistory: active ? portfolioHistory : [],
        refreshing,
        syncError: active ? syncError : null,
        ensurePortfolioLoaded,
        refreshPortfolio,
        setLocalPortfolioItems,
        setLocalPortfolioHistory,
      }}
    >
      {children}
    </PortfolioContext.Provider>
  );
}

export function usePortfolio(): PortfolioContextValue {
  const ctx = useContext(PortfolioContext);
  if (!ctx) {
    throw new Error("usePortfolio must be used within PortfolioProvider");
  }
  return ctx;
}
