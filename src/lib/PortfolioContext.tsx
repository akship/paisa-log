"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from "react";
import { format } from "date-fns";
import { useAuth } from "@/lib/firebase/auth";
import { 
  subscribeToPortfolio, 
  subscribeToPortfolioHistory, 
  PortfolioItem, 
  PortfolioSnapshot,
  calculatePortfolioTotals
} from "@/lib/firebase/firestore";

interface PortfolioContextState {
  portfolioItems: PortfolioItem[];
  portfolioHistory: PortfolioSnapshot[];
  portfolioLoading: boolean;
  error: string | null;
  historyLimit: number | undefined;
  loadPortfolioData: () => void;
  loadLimitedHistory: (limit: number) => void;
  loadFullHistory: () => void;
  // Summary Metrics
  netWorth: number;
  liquid: number;
  investments: number;
  receivables: number;
  liabilities: number;
  momChange: number;
  momPercent: number;
  overallGrowth: number;
  // Snapshot Status
  snapshotsThisMonth: number;
  canTakeSnapshot: boolean;
  daysUntilNextSnapshot: number; // 0 when allowed, >0 shows cooldown remaining
  latestSnapshot: PortfolioSnapshot | null; // most-recent valid snapshot (for update)
  validHistory: PortfolioSnapshot[];
  growthData: any[]; // Combined history + live data for charts
}

const PortfolioContext = createContext<PortfolioContextState>({
  portfolioItems: [],
  portfolioHistory: [],
  portfolioLoading: true,
  error: null,
  historyLimit: undefined,
  loadPortfolioData: () => {},
  loadLimitedHistory: () => {},
  loadFullHistory: () => {},
  netWorth: 0,
  liquid: 0,
  investments: 0,
  receivables: 0,
  liabilities: 0,
  momChange: 0,
  momPercent: 0,
  overallGrowth: 0,
  snapshotsThisMonth: 0,
  canTakeSnapshot: false,
  daysUntilNextSnapshot: 0,
  latestSnapshot: null,
  validHistory: [],
  growthData: [],
});

export const usePortfolio = () => useContext(PortfolioContext);

export function PortfolioProvider({ children }: { children: React.ReactNode }) {
  const { user, encryptionKey } = useAuth();
  const [portfolioItems, setPortfolioItems] = useState<PortfolioItem[]>([]);
  const [portfolioHistory, setPortfolioHistory] = useState<PortfolioSnapshot[]>([]);
  const [portfolioLoading, setPortfolioLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [historyLimit, setHistoryLimit] = useState<number | undefined>(3);
  const [shouldLoadPortfolio, setShouldLoadPortfolio] = useState(false);

  const loadPortfolioData = useCallback(() => {
    setShouldLoadPortfolio(true);
  }, []);

  const loadLimitedHistory = useCallback((limit: number) => {
    setHistoryLimit(prev => (prev === undefined || prev >= limit) ? prev : limit);
  }, []);

  const loadFullHistory = useCallback(() => {
    setHistoryLimit(undefined);
  }, []);

  useEffect(() => {
    if (!user || !shouldLoadPortfolio) {
      if (!user) {
        setPortfolioItems([]);
        setPortfolioHistory([]);
        setPortfolioLoading(false);
      }
      return;
    }

    setPortfolioLoading(true);
    let loadedPortfolio = false;
    let loadedHistory = false;

    const checkDone = () => {
      if (loadedPortfolio && loadedHistory) setPortfolioLoading(false);
    };

    const unsubPortfolio = subscribeToPortfolio(user.uid, (data) => {
      setPortfolioItems(data);
      loadedPortfolio = true;
      setError(null);
      checkDone();
    }, encryptionKey, (err) => {
      console.error("Firestore Portfolio Items subscription error:", err);
      setError(err.message || "Failed to sync portfolio items");
      setPortfolioLoading(false);
    });

    const unsubHistory = subscribeToPortfolioHistory(user.uid, (data) => {
      // Data from firestore is desc, but metrics/charts expect asc
      const sorted = [...data].sort((a, b) => a.monthYear.localeCompare(b.monthYear));
      setPortfolioHistory(sorted);
      loadedHistory = true;
      setError(null);
      checkDone();
    }, encryptionKey, { limitCount: historyLimit }, (err) => {
      console.error("Firestore Portfolio Snapshots subscription error:", err);
      setError(err.message || "Failed to sync portfolio history");
      setPortfolioLoading(false);
    });

    return () => {
      unsubPortfolio();
      unsubHistory();
    };
  }, [user, encryptionKey, shouldLoadPortfolio, historyLimit]);

  const totals = useMemo(() => {
    return calculatePortfolioTotals(portfolioItems);
  }, [portfolioItems]);

  const SNAPSHOT_COOLDOWN_DAYS = 2;

  const metrics = useMemo(() => {
    if (portfolioHistory.length === 0) {
      return {
        validHistory: [],
        snapshotsThisMonth: 0,
        canTakeSnapshot: true,
        daysUntilNextSnapshot: 0,
        latestSnapshot: null,
        momChange: 0,
        momPercent: 0,
        overallGrowth: 0,
        growthData: []
      };
    }

    const currentMonthYear = format(new Date(), "yyyy-MM");

    const getSnapMs = (s: PortfolioSnapshot) =>
      s.timestamp instanceof Date ? s.timestamp.getTime() : new Date(s.timestamp as any).getTime();

    // Sort snapshots strictly in chronological order (oldest -> newest)
    const sortedHistory = [...portfolioHistory].sort((a, b) => {
      const diff = getSnapMs(a) - getSnapMs(b);
      if (diff !== 0) return diff;
      return (a.monthYear || "").localeCompare(b.monthYear || "");
    });
    const validHistory = sortedHistory.filter(s => s.totalNetWorth !== -1);

    const latestSnapshot = validHistory.length > 0 ? validHistory[validHistory.length - 1] : null;

    const nowDate = new Date();
    const todayStartMs = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
    const latestDate = latestSnapshot?.timestamp ? new Date(latestSnapshot.timestamp as any) : null;
    const latestDayStartMs = latestDate
      ? new Date(latestDate.getFullYear(), latestDate.getMonth(), latestDate.getDate()).getTime()
      : 0;
    const daysSinceLatest = latestDayStartMs > 0
      ? Math.floor((todayStartMs - latestDayStartMs) / (1000 * 60 * 60 * 24))
      : SNAPSHOT_COOLDOWN_DAYS;
    const canTakeSnapshot = daysSinceLatest >= SNAPSHOT_COOLDOWN_DAYS;
    const daysUntilNextSnapshot = canTakeSnapshot ? 0 : SNAPSHOT_COOLDOWN_DAYS - daysSinceLatest;

    // Count this-month snapshots
    let snapshotsThisMonth = 0;

    for (let i = 0; i < sortedHistory.length; i++) {
      const s = sortedHistory[i];
      if (s.monthYear === currentMonthYear) {
        snapshotsThisMonth++;
      }
    }

    // Live vs latest saved snapshot comparison (used on /portfolio summary)
    const previousSnapshot = latestSnapshot;
    const momChange = previousSnapshot ? totals.totalNetWorth - previousSnapshot.totalNetWorth : 0;
    const momPercent = previousSnapshot && previousSnapshot.totalNetWorth !== 0 
      ? (momChange / previousSnapshot.totalNetWorth) * 100 
      : 0;

    // Growth Analytics comes strictly from saved ledger snapshots
    const overallGrowth =
      validHistory.length > 0 && latestSnapshot
        ? latestSnapshot.totalNetWorth - validHistory[0].totalNetWorth
        : 0;

    const growthData = validHistory;

    return {
      validHistory,
      snapshotsThisMonth,
      canTakeSnapshot,
      daysUntilNextSnapshot,
      latestSnapshot,
      momChange,
      momPercent,
      overallGrowth,
      growthData
    };
  }, [portfolioHistory, totals]);

  return (
    <PortfolioContext.Provider value={{
      portfolioItems,
      portfolioHistory,
      portfolioLoading,
      error,
      loadPortfolioData,
      loadLimitedHistory,
      loadFullHistory,
      historyLimit,
      netWorth: totals.totalNetWorth,
      liquid: totals.liquid,
      investments: totals.investments,
      receivables: totals.receivables,
      liabilities: totals.liabilities,
      ...metrics
    }}>
      {children}
    </PortfolioContext.Provider>
  );
}
