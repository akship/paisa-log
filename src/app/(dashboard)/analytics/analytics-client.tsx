"use client";

import { useState, useEffect, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/firebase/auth";
import { Transaction } from "@/lib/firebase/firestore";
import { useData } from "@/lib/DataContext";
import { usePortfolio } from "@/lib/PortfolioContext";
import { format } from "date-fns";
import { buildSnapshotPeriods } from "@/lib/tallyUtils";
import AddTransactionModal from "@/components/transactions/AddTransactionModal";
import { useFilteredTransactions } from "@/hooks/useFilteredTransactions";
import { useAnalyticsAggregation } from "@/hooks/useAnalyticsAggregation";

import AnalyticsHeader, { AnalyticsTab, DatePreset } from "@/components/analytics/AnalyticsHeader";
import SpendingView from "@/components/analytics/SpendingView";
import GrowthView from "@/components/analytics/GrowthView";
import PageLoading from "@/components/layout/PageLoading";

function AnalyticsParamsHandler({ onTabChange }: { onTabChange: (tab: AnalyticsTab) => void }) {
  return (
    <Suspense fallback={null}>
      <AnalyticsParamsInner onTabChange={onTabChange} />
    </Suspense>
  );
}

function AnalyticsParamsInner({ onTabChange }: { onTabChange: (tab: AnalyticsTab) => void }) {
  const searchParams = useSearchParams();
  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab === 'growth' || tab === 'spending') {
      onTabChange(tab as AnalyticsTab);
    }
  }, [searchParams, onTabChange]);
  return null;
}

function AnalyticsContent() {
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => setIsMounted(true), []);

  const { encryptionKey } = useAuth();
  const {
    transactions: rawTransactions,
    transactionsLoading,
    categories: dataCategories,
    error: dataError,
    isWarning,
    forceStopLoading,
    hasMore,
    loadFullHistory,
    isFullHistoryLoaded,
  } = useData();

  const {
    portfolioHistory,
    validHistory,
    portfolioLoading,
    loadPortfolioData,
    loadLimitedHistory: loadLimitedPortfolioHistory,
    loadFullHistory: loadFullPortfolioHistory,
    error: portfolioError
  } = usePortfolio();

  // States
  const [activeTab, setActiveTab] = useState<AnalyticsTab>("spending");
  const [preset, setPreset] = useState<DatePreset>("snapshot");
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string>("live");
  const [startDate, setStartDate] = useState<Date | null>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d;
  });
  const [endDate, setEndDate] = useState<Date | null>(new Date());
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [activeCategoryId, setActiveCategoryId] = useState<string>("total");

  const currentMonthYear = format(new Date(), "yyyy-MM");

  const snapshotPeriods = useMemo(
    () => buildSnapshotPeriods(validHistory, currentMonthYear),
    [validHistory, currentMonthYear]
  );

  const activeSnapshotPeriod = useMemo(() => {
    if (preset !== "snapshot" || snapshotPeriods.length === 0) return null;
    return snapshotPeriods.find((p) => p.id === selectedSnapshotId) || snapshotPeriods[0];
  }, [preset, snapshotPeriods, selectedSnapshotId]);

  // Load necessary data based on tab/selection
  useEffect(() => {
    loadPortfolioData();
    loadLimitedPortfolioHistory(12);
  }, [loadPortfolioData, loadLimitedPortfolioHistory]);

  useEffect(() => {
    if (activeTab === "growth") {
      loadFullPortfolioHistory();
      return;
    }
    if (activeTab !== "spending") return;
    if (
      preset === "custom" ||
      (preset === "snapshot" && selectedSnapshotId !== "live")
    ) {
      loadFullHistory();
      loadFullPortfolioHistory();
    } else if (
      preset === "snapshot" &&
      activeSnapshotPeriod?.windowStartMs &&
      !isFullHistoryLoaded &&
      rawTransactions.length > 0
    ) {
      const oldestLoaded = rawTransactions[rawTransactions.length - 1]?.timestamp;
      if (oldestLoaded && oldestLoaded.getTime() > activeSnapshotPeriod.windowStartMs) {
        loadFullHistory();
      }
    }
  }, [
    activeTab,
    preset,
    selectedSnapshotId,
    activeSnapshotPeriod,
    isFullHistoryLoaded,
    rawTransactions,
    loadFullHistory,
    loadFullPortfolioHistory,
  ]);

  const filteredTransactions = useFilteredTransactions(rawTransactions, {
    preset,
    startDate,
    endDate,
    snapshotPeriod: activeSnapshotPeriod,
  });

  const {
    incomeTotal,
    expenseTotal,
    expensesByCategory,
    incomeByCategory,
    transactionsByCategory
  } = useAnalyticsAggregation(filteredTransactions, dataCategories);

  const isLoading = activeTab === "spending" ? transactionsLoading : portfolioLoading;
  const activeError = activeTab === "spending" ? dataError : portfolioError;

  if (!isMounted) {
    return (
      <div className="flex flex-col space-y-6 w-full max-w-[1600px] mx-auto pb-32">
        <div className="h-48 w-full glass-card rounded-[3rem] animate-pulse bg-white/5" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 glass-card rounded-3xl animate-pulse bg-white/5" />
          ))}
        </div>
        <div className="h-[400px] glass-card rounded-[40px] animate-pulse bg-white/5" />
      </div>
    );
  }

  return (
    <div className="flex flex-col space-y-5 md:space-y-6 w-full selection:bg-blue-500/30 animate-in fade-in slide-in-from-bottom-4 duration-1000 pb-24">
      <Suspense fallback={null}>
        <AnalyticsParamsHandler onTabChange={setActiveTab} />
      </Suspense>

      <AnalyticsHeader
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        preset={preset}
        setPreset={setPreset}
        startDate={startDate}
        setStartDate={setStartDate}
        endDate={endDate}
        setEndDate={setEndDate}
        onClearCategory={() => setActiveCategoryId("total")}
        snapshotPeriods={snapshotPeriods}
        selectedSnapshotId={activeSnapshotPeriod?.id || selectedSnapshotId}
        setSelectedSnapshotId={setSelectedSnapshotId}
      />

      {(isLoading && rawTransactions.length === 0 || activeError) ? (
        <PageLoading
          loading={isLoading}
          error={activeError}
          isWarning={isWarning}
          onBypass={() => forceStopLoading()}
          message={activeTab === "spending" ? "Scanning records..." : "Analyzing trajectory..."}
        />
      ) : activeTab === "spending" ? (
        <SpendingView
          filteredTransactions={filteredTransactions}
          incomeTotal={incomeTotal}
          expenseTotal={expenseTotal}
          expensesByCategory={expensesByCategory}
          incomeByCategory={incomeByCategory}
          transactionsByCategory={transactionsByCategory}
          activeCategoryId={activeCategoryId}
          setActiveCategoryId={setActiveCategoryId}
          setEditingTx={setEditingTx}
        />
      ) : (
        <GrowthView
          portfolioHistory={portfolioHistory}
          encryptionKey={encryptionKey}
        />
      )}

      <AddTransactionModal
        isOpen={!!editingTx}
        onClose={() => setEditingTx(null)}
        initialData={editingTx}
      />
    </div>
  );
}

export default function AnalyticsClient() {
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => setIsMounted(true), []);

  if (!isMounted) {
    return (
      <div className="flex flex-col space-y-6 w-full max-w-[1600px] mx-auto pb-32">
        <div className="h-48 w-full glass-card rounded-[3rem] animate-pulse bg-white/5" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 glass-card rounded-3xl animate-pulse bg-white/5" />
          ))}
        </div>
        <div className="h-[400px] glass-card rounded-[40px] animate-pulse bg-white/5" />
      </div>
    );
  }

  return <AnalyticsContent />;
}
