"use client";

import { useEffect, useMemo, useState } from "react";
import { addDays, format } from "date-fns";
import { ArrowLeftRight, CalendarDays } from "lucide-react";
import { Transaction, deleteTransaction } from "@/lib/firebase/firestore";
import { useAuth } from "@/lib/firebase/auth";
import { useData } from "@/lib/DataContext";
import { usePortfolio } from "@/lib/PortfolioContext";
import {
  filterTransactionsInWindow,
  getLatestSnapshot,
  summarizeCashflow,
} from "@/lib/tallyUtils";
import AddTransactionModal from "@/components/transactions/AddTransactionModal";
import PageHeader from "@/components/layout/PageHeader";
import SummaryGrid from "@/components/dashboard/SummaryGrid";
import RecentTransactions from "@/components/dashboard/RecentTransactions";
import PageLoading from "@/components/layout/PageLoading";

import { useModal } from "@/lib/ModalContext";

function DashboardContent() {
  const { user } = useAuth();
  const { 
    transactions,
    transactionsLoading: loading, 
    error, 
    isWarning, 
    forceStopLoading, 
    preferences,
    loadFullHistory,
    isFullHistoryLoaded,
  } = useData();

  const {
    validHistory,
    loadPortfolioData,
    loadLimitedHistory,
  } = usePortfolio();

  const [periodMode, setPeriodMode] = useState<"snapshot" | "month">("snapshot");

  useEffect(() => {
    loadPortfolioData();
    loadLimitedHistory(12);
  }, [loadPortfolioData, loadLimitedHistory]);

  const latestSnapshot = useMemo(() => getLatestSnapshot(validHistory), [validHistory]);
  const isSnapshotMode = periodMode === "snapshot" && latestSnapshot !== null;

  // Ensure all transactions back to latestSnapshot.timestamp are loaded
  useEffect(() => {
    if (!latestSnapshot || isFullHistoryLoaded || transactions.length === 0) return;
    const oldestLoaded = transactions[transactions.length - 1]?.timestamp;
    const snapMs =
      latestSnapshot.timestamp instanceof Date
        ? latestSnapshot.timestamp.getTime()
        : new Date(latestSnapshot.timestamp).getTime();
    if (oldestLoaded && oldestLoaded.getTime() > snapMs) {
      loadFullHistory();
    }
  }, [latestSnapshot, isFullHistoryLoaded, transactions, loadFullHistory]);

  const snapshotTransactions = useMemo(() => {
    if (!latestSnapshot) return [];
    const startMs =
      latestSnapshot.timestamp instanceof Date
        ? latestSnapshot.timestamp.getTime()
        : new Date(latestSnapshot.timestamp).getTime();
    return filterTransactionsInWindow(transactions, startMs, null, false);
  }, [transactions, latestSnapshot]);

  const snapshotCashflow = useMemo(
    () => summarizeCashflow(snapshotTransactions),
    [snapshotTransactions]
  );

  const { isAddTxOpen, editingTx, openAddTransaction, closeAddTransaction, confirm } = useModal();

  const displayName = preferences?.customDisplayName || user?.displayName?.split(' ')[0] || 'User';

  const handleEdit = (tx: Transaction) => {
    openAddTransaction(tx);
  };

  const handleDeleteClick = (tx: Transaction) => {
    if (!tx.id) return;
    const txId = tx.id;
    confirm({
      title: "Expunge Record",
      message: `Are you sure you want to delete "${tx.description || tx.category}"? This action cannot be undone.`,
      confirmText: "Delete Record",
      variant: "danger",
      onConfirm: async () => {
        try {
          await deleteTransaction(txId);
        } catch (err) {
          console.error("Delete error:", err);
          throw err;
        }
      }
    });
  };

  if ((loading && transactions.length === 0) || error) {
    return (
      <PageLoading 
        loading={loading} 
        error={error} 
        isWarning={isWarning} 
        onBypass={() => forceStopLoading()} 
      />
    );
  }

  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const livePeriodSinceLabel = latestSnapshot?.timestamp
    ? format(addDays(new Date(latestSnapshot.timestamp), 1), "dd MMM")
    : null;

  return (
    <div className="flex flex-col space-y-5 md:space-y-6 w-full animate-in fade-in slide-in-from-bottom-4 duration-1000 pb-24">

      <PageHeader
        category="Overview"
        title={<>{greeting}, <span className="text-primary italic">{displayName}</span></>}
        subtitle={<>Your financial pulse <span className="text-white/60">at a glance.</span></>}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            {latestSnapshot ? (
              <button
                type="button"
                onClick={() => setPeriodMode((m) => (m === "snapshot" ? "month" : "snapshot"))}
                title="Switch between Snapshot-to-Snapshot and Calendar Month cashflow"
                className="group/toggle inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 text-[10px] font-black uppercase tracking-[0.2em] text-white/60 hover:text-white transition-colors cursor-pointer"
              >
                <CalendarDays className="h-3.5 w-3.5 text-primary" />
                <span>
                  {isSnapshotMode && livePeriodSinceLabel
                    ? `Since ${livePeriodSinceLabel} (Snapshot)`
                    : `${format(now, "MMMM yyyy")} (Month)`}
                </span>
                <ArrowLeftRight className="h-3.5 w-3.5 text-white/35 group-hover/toggle:text-primary transition-colors" />
              </button>
            ) : (
              <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white/[0.03] border border-white/10 text-[10px] font-black uppercase tracking-[0.2em] text-white/60">
                <CalendarDays className="h-3.5 w-3.5 text-primary" />
                <span>{format(now, "MMMM yyyy")}</span>
              </div>
            )}
          </div>
        }
      />

      <SummaryGrid
        incomeOverride={isSnapshotMode ? snapshotCashflow.income : undefined}
        expenseOverride={isSnapshotMode ? snapshotCashflow.expense : undefined}
        periodLabel={
          isSnapshotMode && livePeriodSinceLabel
            ? `Since ${livePeriodSinceLabel}`
            : undefined
        }
      />

      <RecentTransactions 
        onEdit={handleEdit}
        onDelete={handleDeleteClick}
      />

      <AddTransactionModal
        isOpen={isAddTxOpen}
        onClose={closeAddTransaction}
        initialData={editingTx}
      />
    </div>
  );
}

export default function DashboardClient() {
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  if (!isMounted) {
    return <PageLoading loading={true} error={null} message="Initializing workspace..." />;
  }

  return <DashboardContent />;
}
