"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  Camera,
  Check,
  Download,
  Edit3,
  IndianRupee,
  Lock,
  Plus,
  Printer,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { useAuth } from "@/lib/firebase/auth";
import { useData } from "@/lib/DataContext";
import { usePortfolio } from "@/lib/PortfolioContext";
import { useModal } from "@/lib/ModalContext";
import {
  decryptLedgerFlows,
  deletePortfolioItem,
  LedgerFlowItem,
  LedgerFlowKind,
  LedgerFlowsData,
  PortfolioCategoryGroup,
  PortfolioItem,
  saveLedgerFlows,
  savePortfolioSnapshot,
  updatePortfolioItem,
  updatePortfolioSnapshot,
} from "@/lib/firebase/firestore";
import { buildConsolidatedSheet } from "@/lib/sheetUtils";
import {
  buildSnapshotPeriods,
  computeMonthlyTally,
  filterTransactionsInWindow,
  findNearbySnapshot,
  sortSnapshotsChronological,
  summarizeCashflow,
} from "@/lib/tallyUtils";
import { formatINR } from "@/lib/utils";
import PageHeader from "@/components/layout/PageHeader";
import PageLoading from "@/components/layout/PageLoading";
import AddTransactionModal from "@/components/transactions/AddTransactionModal";
import AddPortfolioItemModal from "@/components/portfolio/AddPortfolioItemModal";
import LedgerFlowModal from "@/components/sheet/LedgerFlowModal";
import LogSnapshotModal from "@/components/portfolio/LogSnapshotModal";
import EditSnapshotModal from "@/components/analytics/EditSnapshotModal";

interface SheetRowItem {
  id: string;
  label: string;
  sublabel?: string;
  amount: number;
  editableId?: string;
  isModified?: boolean;
  onClick?: () => void;
  onDelete?: () => void;
}

interface DraftValue {
  label: string;
  amount: string;
}

function SheetSectionCard({
  title,
  dotClass = "bg-primary",
  rows,
  totalLabel = "Total",
  totalValue,
  emptyText = "No entries",
  onAdd,
  isBulkEditing = false,
  drafts,
  onDraftChange,
  highlightColorClass = "text-white",
}: {
  title: string;
  dotClass?: string;
  rows: SheetRowItem[];
  totalLabel?: string;
  totalValue: number;
  emptyText?: string;
  onAdd?: () => void;
  isBulkEditing?: boolean;
  drafts?: Record<string, DraftValue>;
  onDraftChange?: (key: string, field: keyof DraftValue, value: string) => void;
  highlightColorClass?: string;
}) {
  return (
    <div className="glass-card rounded-3xl border-white/5 bg-white/[0.01] overflow-hidden flex flex-col">
      <div className="px-5 py-3.5 border-b border-white/[0.04] bg-white/[0.01] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className={`h-2 w-2 rounded-full shrink-0 ${dotClass}`} />
          <h2 className="text-[10px] font-black uppercase tracking-[0.25em] text-white/70 truncate">
            {title}
          </h2>
          <span className="px-1.5 py-0.5 rounded-full bg-white/5 text-[9px] font-bold text-white/40 tabular-nums shrink-0">
            {rows.length}
          </span>
        </div>
        {onAdd && !isBulkEditing && (
          <button
            type="button"
            onClick={onAdd}
            title={`Add to ${title}`}
            aria-label={`Add to ${title}`}
            className="h-7 w-7 rounded-xl bg-white/5 hover:bg-primary/20 border border-white/5 hover:border-primary/30 text-white/60 hover:text-primary flex items-center justify-center transition-colors cursor-pointer shrink-0 print:hidden"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="px-4 py-5 text-xs text-slate-500 text-center">{emptyText}</div>
      ) : (
        <div className="divide-y divide-white/[0.05]">
          {rows.map((row) => {
            const draft = row.editableId && drafts ? drafts[row.editableId] : undefined;
            if (isBulkEditing && row.editableId && draft && onDraftChange) {
              return (
                <div
                  key={row.id}
                  className={`px-3 py-2 flex items-center gap-2 transition-colors ${
                    row.isModified
                      ? "bg-amber-500/[0.07] border-l-2 border-amber-400"
                      : "bg-white/[0.015]"
                  }`}
                >
                  <input
                    type="text"
                    value={draft.label}
                    onChange={(e) => onDraftChange(row.editableId!, "label", e.target.value)}
                    aria-label={`Edit ${row.label}`}
                    className={`flex-1 min-w-0 bg-black/40 border rounded-lg px-2.5 py-1.5 text-sm font-medium text-white outline-none focus:border-primary/60 ${
                      row.isModified ? "border-amber-400/50" : "border-white/10"
                    }`}
                  />
                  <div
                    className={`flex items-center gap-1 bg-black/40 border rounded-lg px-2.5 py-1.5 w-28 shrink-0 focus-within:border-primary/60 ${
                      row.isModified ? "border-amber-400/50" : "border-white/10"
                    }`}
                  >
                    <span className="text-xs text-white/40">₹</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={draft.amount}
                      onChange={(e) => onDraftChange(row.editableId!, "amount", e.target.value)}
                      aria-label={`Edit amount for ${row.label}`}
                      className={`w-full bg-transparent text-right text-sm font-semibold tabular-nums outline-none ${highlightColorClass}`}
                    />
                  </div>
                </div>
              );
            }

            return (
              <div
                key={row.id}
                onClick={row.onClick}
                className={`group px-4 py-2.5 flex items-center justify-between gap-2 text-sm ${
                  row.onClick ? "hover:bg-white/[0.04] cursor-pointer transition-colors" : ""
                }`}
              >
                <div className="min-w-0 flex-1">
                  <span className="text-slate-200 font-medium truncate block">{row.label}</span>
                  {row.sublabel && (
                    <span className="text-xs text-slate-500 truncate block">{row.sublabel}</span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className={`font-semibold tabular-nums ${highlightColorClass}`}>
                    {formatINR(row.amount)}
                  </span>
                  {row.onDelete && !isBulkEditing && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        row.onDelete?.();
                      }}
                      title={`Delete ${row.label}`}
                      aria-label={`Delete ${row.label}`}
                      className="p-1 rounded-md text-slate-500 hover:text-rose-400 hover:bg-rose-500/15 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-all cursor-pointer print:hidden"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="px-5 py-3 bg-white/[0.02] border-t border-white/[0.05] flex items-center justify-between text-xs font-bold">
        <span className="text-white/40 uppercase tracking-[0.2em] text-[10px] font-black">{totalLabel}</span>
        <span className="text-white font-display font-black tabular-nums text-base">{formatINR(totalValue)}</span>
      </div>
    </div>
  );
}

function SheetContent() {
  const { user, preferences, encryptionKey, refreshPreferences } = useAuth();
  const { confirm } = useModal();
  const {
    transactions,
    transactionsLoading,
    error: dataError,
    isWarning,
    forceStopLoading,
    hasMore,
    loadFullHistory,
    isFullHistoryLoaded,
  } = useData();

  const {
    portfolioItems,
    portfolioHistory,
    validHistory,
    portfolioLoading,
    loadPortfolioData,
    loadLimitedHistory,
    loadFullHistory: loadFullPortfolioHistory,
    netWorth,
    liquid,
    investments,
    receivables,
    liabilities,
  } = usePortfolio();

  const currentMonthYear = format(new Date(), "yyyy-MM");
  const [selectedSnapshotId, setSelectedSnapshotId] = useState("live");

  // Ledger-only Fixed Inflow / Fixed Outflow state (encrypted in user preferences)
  const [liveFlows, setLiveFlows] = useState<LedgerFlowsData>({ inflow: [], outflow: [] });
  const [isFlowModalOpen, setIsFlowModalOpen] = useState(false);
  const [flowModalKind, setFlowModalKind] = useState<LedgerFlowKind>("inflow");
  const [editingFlowItem, setEditingFlowItem] = useState<LedgerFlowItem | null>(null);

  // Transaction quick-add modal state
  const [isAddTxOpen, setIsAddTxOpen] = useState(false);
  const [txDefaultType, setTxDefaultType] = useState<"income" | "expense">("expense");

  // Portfolio item add/edit modal state
  const [editingPortfolioItem, setEditingPortfolioItem] = useState<PortfolioItem | null>(null);
  const [isAddPortfolioOpen, setIsAddPortfolioOpen] = useState(false);
  const [portfolioDefaultGroup, setPortfolioDefaultGroup] =
    useState<PortfolioCategoryGroup>("INVESTMENTS");

  // Snapshot modals state
  const [isLogSnapshotOpen, setIsLogSnapshotOpen] = useState(false);
  const [savingSnapshot, setSavingSnapshot] = useState(false);
  const [isEditSnapshotOpen, setIsEditSnapshotOpen] = useState(false);

  // Bulk Edit All state (Live Portfolio items + Fixed Inflow + Fixed Outflow)
  const [isBulkEditing, setIsBulkEditing] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, DraftValue>>({});
  const [savingBulk, setSavingBulk] = useState(false);

  useEffect(() => {
    loadPortfolioData();
    loadLimitedHistory(24);
  }, [loadPortfolioData, loadLimitedHistory]);

  useEffect(() => {
    let active = true;
    decryptLedgerFlows(preferences, encryptionKey).then((flows) => {
      if (active) setLiveFlows(flows);
    });
    return () => {
      active = false;
    };
  }, [preferences, encryptionKey]);

  const snapshotPeriods = useMemo(
    () => buildSnapshotPeriods(validHistory, currentMonthYear),
    [validHistory, currentMonthYear]
  );

  const activeSnapshotPeriod = useMemo(() => {
    if (snapshotPeriods.length === 0) return null;
    return snapshotPeriods.find((p) => p.id === selectedSnapshotId) || snapshotPeriods[0];
  }, [snapshotPeriods, selectedSnapshotId]);

  useEffect(() => {
    if (!isFullHistoryLoaded && hasMore) {
      loadFullHistory();
    }
    if (activeSnapshotPeriod && activeSnapshotPeriod.id !== "live") {
      loadFullPortfolioHistory();
    }
  }, [
    activeSnapshotPeriod,
    isFullHistoryLoaded,
    hasMore,
    loadFullHistory,
    loadFullPortfolioHistory,
  ]);

  useEffect(() => {
    setIsBulkEditing(false);
    setDrafts({});
  }, [selectedSnapshotId]);

  const sheet = useMemo(
    () =>
      buildConsolidatedSheet({
        monthYear: currentMonthYear,
        currentMonthYear,
        transactions,
        portfolioItems,
        validHistory,
        liveFlows,
        snapshotPeriod: activeSnapshotPeriod,
      }),
    [
      currentMonthYear,
      transactions,
      portfolioItems,
      validHistory,
      liveFlows,
      activeSnapshotPeriod,
    ]
  );

  const portfolioItemById = useMemo(() => {
    const map = new Map<string, PortfolioItem>();
    for (const item of portfolioItems) {
      if (item.id) map.set(item.id, item);
    }
    return map;
  }, [portfolioItems]);

  const isLiveBlocks = sheet.blocks.source === "live";

  const persistFlows = async (nextFlows: LedgerFlowsData) => {
    if (!user || !encryptionKey) {
      toast.error("Please verify you are signed in with your PIN unlocked.");
      return false;
    }
    const previous = liveFlows;
    setLiveFlows(nextFlows);
    try {
      await saveLedgerFlows(user.uid, nextFlows, encryptionKey);
      await refreshPreferences();
      return true;
    } catch (err: unknown) {
      setLiveFlows(previous);
      toast.error(err instanceof Error ? err.message : "Failed to save fixed items");
      return false;
    }
  };

  // Start Bulk Edit (Live Portfolio items + Fixed Inflow + Fixed Outflow)
  const handleStartBulkEdit = () => {
    if (!isLiveBlocks) return;
    const initial: Record<string, DraftValue> = {};
    for (const item of portfolioItems) {
      if (item.id && item.name !== "[Locked Portfolio Item]") {
        initial[`port:${item.id}`] = {
          label: item.name,
          amount: String(item.amount),
        };
      }
    }
    for (const item of liveFlows.inflow) {
      initial[`flow:inflow:${item.id}`] = {
        label: item.name,
        amount: String(item.amount),
      };
    }
    for (const item of liveFlows.outflow) {
      initial[`flow:outflow:${item.id}`] = {
        label: item.name,
        amount: String(item.amount),
      };
    }
    setDrafts(initial);
    setIsBulkEditing(true);
  };

  const handleCancelBulkEdit = () => {
    setIsBulkEditing(false);
    setDrafts({});
  };

  const handleDraftChange = (key: string, field: keyof DraftValue, value: string) => {
    setDrafts((prev) => ({
      ...prev,
      [key]: { ...(prev[key] ?? { label: "", amount: "0" }), [field]: value },
    }));
  };

  const modifiedPortfolioItems = useMemo(() => {
    if (!isBulkEditing || !isLiveBlocks) return [];
    return portfolioItems.filter((item) => {
      if (!item.id || item.name === "[Locked Portfolio Item]") return false;
      const d = drafts[`port:${item.id}`];
      if (!d) return false;
      return d.label.trim() !== item.name || parseFloat(d.amount) !== item.amount;
    });
  }, [isBulkEditing, isLiveBlocks, portfolioItems, drafts]);

  const modifiedInflowItems = useMemo(() => {
    if (!isBulkEditing || !isLiveBlocks) return [];
    return liveFlows.inflow.filter((item) => {
      const d = drafts[`flow:inflow:${item.id}`];
      if (!d) return false;
      return d.label.trim() !== item.name || parseFloat(d.amount) !== item.amount;
    });
  }, [isBulkEditing, isLiveBlocks, liveFlows.inflow, drafts]);

  const modifiedOutflowItems = useMemo(() => {
    if (!isBulkEditing || !isLiveBlocks) return [];
    return liveFlows.outflow.filter((item) => {
      const d = drafts[`flow:outflow:${item.id}`];
      if (!d) return false;
      return d.label.trim() !== item.name || parseFloat(d.amount) !== item.amount;
    });
  }, [isBulkEditing, isLiveBlocks, liveFlows.outflow, drafts]);

  const totalModifiedCount =
    modifiedPortfolioItems.length +
    modifiedInflowItems.length +
    modifiedOutflowItems.length;

  const handleSaveBulkEdit = async () => {
    if (totalModifiedCount === 0) {
      handleCancelBulkEdit();
      return;
    }

    for (const item of modifiedPortfolioItems) {
      const d = drafts[`port:${item.id!}`];
      const trimmed = d.label.trim();
      const num = parseFloat(d.amount);
      if (!trimmed) {
        toast.error("Asset name cannot be empty.");
        return;
      }
      if (!Number.isFinite(num) || num < 0) {
        toast.error(`Invalid amount for "${trimmed}".`);
        return;
      }
    }

    for (const item of modifiedInflowItems) {
      const d = drafts[`flow:inflow:${item.id}`];
      const trimmed = d.label.trim();
      const num = parseFloat(d.amount);
      if (!trimmed) {
        toast.error("Fixed inflow item name cannot be empty.");
        return;
      }
      if (!Number.isFinite(num) || num < 0) {
        toast.error(`Invalid amount for "${trimmed}".`);
        return;
      }
    }

    for (const item of modifiedOutflowItems) {
      const d = drafts[`flow:outflow:${item.id}`];
      const trimmed = d.label.trim();
      const num = parseFloat(d.amount);
      if (!trimmed) {
        toast.error("Fixed outflow item name cannot be empty.");
        return;
      }
      if (!Number.isFinite(num) || num < 0) {
        toast.error(`Invalid amount for "${trimmed}".`);
        return;
      }
    }

    setSavingBulk(true);
    try {
      const tasks: Promise<unknown>[] = modifiedPortfolioItems.map((item) => {
        const d = drafts[`port:${item.id!}`];
        return updatePortfolioItem(
          item.id!,
          { name: d.label.trim(), amount: parseFloat(d.amount) },
          encryptionKey
        );
      });

      if (modifiedInflowItems.length > 0 || modifiedOutflowItems.length > 0) {
        const nextFlows: LedgerFlowsData = {
          inflow: liveFlows.inflow.map((item) => {
            const d = drafts[`flow:inflow:${item.id}`];
            return d
              ? { ...item, name: d.label.trim(), amount: Math.round(parseFloat(d.amount)) }
              : item;
          }),
          outflow: liveFlows.outflow.map((item) => {
            const d = drafts[`flow:outflow:${item.id}`];
            return d
              ? { ...item, name: d.label.trim(), amount: Math.round(parseFloat(d.amount)) }
              : item;
          }),
        };
        const saved = await persistFlows(nextFlows);
        if (!saved) return;
      }

      await Promise.all(tasks);
      toast.success(`Saved ${totalModifiedCount} ${totalModifiedCount === 1 ? "change" : "changes"}`);
      setIsBulkEditing(false);
      setDrafts({});
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save changes");
    } finally {
      setSavingBulk(false);
    }
  };

  // Live draft-aware totals during Bulk Edit
  const effectiveTotals = useMemo(() => {
    const draftSum = (items: { id?: string; amount: number }[], prefix: string) =>
      items.reduce((sum, item) => {
        if (isBulkEditing && item.id && drafts[`${prefix}:${item.id}`]) {
          const parsed = parseFloat(drafts[`${prefix}:${item.id}`].amount);
          return sum + (Number.isFinite(parsed) && parsed >= 0 ? parsed : 0);
        }
        return sum + (Number(item.amount) || 0);
      }, 0);

    const investmentsTotal = isLiveBlocks
      ? draftSum(sheet.blocks.investments, "port")
      : sheet.blocks.investmentsTotal;
    const liquidTotal = isLiveBlocks
      ? draftSum(sheet.blocks.liquid, "port")
      : sheet.blocks.liquidTotal;
    const receivablesTotal = isLiveBlocks
      ? draftSum(sheet.blocks.receivables, "port")
      : sheet.blocks.receivablesTotal;
    const liabilitiesTotal = isLiveBlocks
      ? draftSum(sheet.blocks.liabilities, "port")
      : sheet.blocks.liabilitiesTotal;
    const fixedInflowTotal = isLiveBlocks
      ? draftSum(sheet.blocks.fixedInflow, "flow:inflow")
      : sheet.blocks.fixedInflowTotal;
    const fixedOutflowTotal = isLiveBlocks
      ? draftSum(sheet.blocks.fixedOutflow, "flow:outflow")
      : sheet.blocks.fixedOutflowTotal;
    const actualNetWorth = isLiveBlocks
      ? liquidTotal + investmentsTotal + receivablesTotal - liabilitiesTotal
      : sheet.blocks.actualNetWorth;

    return {
      investmentsTotal,
      liquidTotal,
      receivablesTotal,
      liabilitiesTotal,
      fixedInflowTotal,
      fixedOutflowTotal,
      actualNetWorth,
      tallyInflowTotal: fixedInflowTotal + sheet.incomeTotal,
      tallyOutflowTotal: fixedOutflowTotal + sheet.expenseBreakdown.total,
    };
  }, [isBulkEditing, isLiveBlocks, drafts, sheet]);

  const prevBalance = sheet.prevSnapshot ? sheet.prevSnapshot.totalNetWorth : null;
  const actualBalance = effectiveTotals.actualNetWorth;

  const tally = useMemo(
    () =>
      computeMonthlyTally({
        prevBalance,
        monthIncome: effectiveTotals.tallyInflowTotal,
        monthExpense: effectiveTotals.tallyOutflowTotal,
        actualBalance,
      }),
    [prevBalance, effectiveTotals.tallyInflowTotal, effectiveTotals.tallyOutflowTotal, actualBalance]
  );

  const displayUntrackedExpense =
    tally.untrackedExpense !== null
      ? tally.untrackedExpense
      : sheet.currentMonthSnapshot?.ledgerSummary?.untrackedExpense ?? null;

  const groupItems = (group: PortfolioCategoryGroup) =>
    portfolioItems.filter((i) => i.categoryGroup === group);

  const buildSnapshotItems = () => ({
    LIQUID: groupItems("LIQUID").map((i) => ({ name: i.name, amount: i.amount })),
    INVESTMENTS: groupItems("INVESTMENTS").map((i) => ({ name: i.name, amount: i.amount })),
    RECEIVABLES: groupItems("RECEIVABLES").map((i) => ({ name: i.name, amount: i.amount })),
    LIABILITIES: groupItems("LIABILITIES").map((i) => ({ name: i.name, amount: i.amount })),
    FIXED_INFLOW: liveFlows.inflow.map((i) => ({ name: i.name, amount: i.amount })),
    FIXED_OUTFLOW: liveFlows.outflow.map((i) => ({ name: i.name, amount: i.amount })),
  });

  const buildLedgerSummaryForSnapshot = (snapshotDate: Date, excludeId?: string) => {
    const fixedInflowTotal = liveFlows.inflow.reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const fixedOutflowTotal = liveFlows.outflow.reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const targetMs = snapshotDate.getTime();
    const candidates = sortSnapshotsChronological(validHistory).filter(
      (s) => s.id !== excludeId && (s.timestamp ? new Date(s.timestamp).getTime() : 0) < targetMs
    );
    const prior = candidates.length > 0 ? candidates[candidates.length - 1] : null;
    const priorMs = prior?.timestamp ? new Date(prior.timestamp).getTime() : null;
    const windowTxs = filterTransactionsInWindow(transactions, priorMs, targetMs, false);
    const cashflow = summarizeCashflow(windowTxs);
    const totalInflow = fixedInflowTotal + cashflow.income;
    const totalOutflow = fixedOutflowTotal + cashflow.expense;
    const opening = prior ? prior.totalNetWorth : null;
    const computed = computeMonthlyTally({
      prevBalance: opening,
      monthIncome: totalInflow,
      monthExpense: totalOutflow,
      actualBalance: netWorth,
    });
    return {
      openingBalance: opening,
      fixedInflowTotal,
      fixedOutflowTotal,
      creditsTotal: cashflow.income,
      expenseTotal: cashflow.expense,
      expectedBalance: computed.expectedBalance,
      actualBalance: netWorth,
      untrackedExpense: computed.untrackedExpense,
      increaseInBalance: computed.increaseInBalance,
    };
  };

  const handleSaveSnapshot = async (snapshotDate: Date, monthYear: string) => {
    if (savingSnapshot) return;
    if (!user || !encryptionKey) {
      toast.error("Please verify you are signed in with your PIN unlocked.");
      return;
    }
    const nearby = findNearbySnapshot(portfolioHistory, snapshotDate, 2);
    if (nearby) {
      toast.error("New snapshots must be at least 2 days apart. Use Overwrite instead.");
      return;
    }
    setSavingSnapshot(true);
    try {
      await savePortfolioSnapshot(
        {
          user_id: user.uid,
          monthYear,
          timestamp: snapshotDate,
          totalNetWorth: netWorth,
          liquid,
          investments,
          receivables,
          liabilities,
          items: buildSnapshotItems(),
          ledgerSummary: buildLedgerSummaryForSnapshot(snapshotDate),
        },
        encryptionKey
      );
      toast.success(`Snapshot saved for ${format(snapshotDate, "dd MMM yyyy")}`);
      setIsLogSnapshotOpen(false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save snapshot");
    } finally {
      setSavingSnapshot(false);
    }
  };

  const handleOverwriteSnapshot = async (
    snapshotId: string,
    snapshotDate: Date,
    monthYear: string
  ) => {
    if (!user || !encryptionKey) {
      toast.error("Missing credentials.");
      return;
    }
    setSavingSnapshot(true);
    try {
      await updatePortfolioSnapshot(
        snapshotId,
        {
          monthYear,
          timestamp: snapshotDate,
          totalNetWorth: netWorth,
          liquid,
          investments,
          receivables,
          liabilities,
          items: buildSnapshotItems(),
          ledgerSummary: buildLedgerSummaryForSnapshot(snapshotDate, snapshotId),
        },
        encryptionKey
      );
      toast.success(`Snapshot updated for ${format(snapshotDate, "dd MMM yyyy")}`);
      setIsLogSnapshotOpen(false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update snapshot");
    } finally {
      setSavingSnapshot(false);
    }
  };

  const handleOpenAddPortfolio = (group: PortfolioCategoryGroup) => {
    setEditingPortfolioItem(null);
    setPortfolioDefaultGroup(group);
    setIsAddPortfolioOpen(true);
  };

  const handleDeletePortfolio = (id: string, name: string) => {
    confirm({
      title: "Remove Asset / Liability",
      message: `Are you sure you want to remove "${name}" from your live portfolio?`,
      confirmText: "Remove",
      variant: "danger",
      onConfirm: async () => {
        await deletePortfolioItem(id);
        toast.success(`Removed "${name}"`);
      },
    });
  };

  const handleOpenAddFlow = (kind: LedgerFlowKind) => {
    setEditingFlowItem(null);
    setFlowModalKind(kind);
    setIsFlowModalOpen(true);
  };

  const handleSaveFlowItem = async (
    kind: LedgerFlowKind,
    payload: { id?: string; name: string; amount: number }
  ) => {
    const nextFlows: LedgerFlowsData = {
      inflow: [...liveFlows.inflow],
      outflow: [...liveFlows.outflow],
    };
    const list = kind === "inflow" ? nextFlows.inflow : nextFlows.outflow;
    if (payload.id) {
      const idx = list.findIndex((i) => i.id === payload.id);
      if (idx >= 0) {
        list[idx] = { id: payload.id, name: payload.name, amount: payload.amount };
      }
    } else {
      const id =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `flow-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      list.push({ id, name: payload.name, amount: payload.amount });
    }
    const ok = await persistFlows(nextFlows);
    if (ok) {
      toast.success(payload.id ? `Updated "${payload.name}"` : `Added "${payload.name}"`);
    }
  };

  const handleDeleteFlowItem = (kind: LedgerFlowKind, item: LedgerFlowItem) => {
    confirm({
      title: kind === "inflow" ? "Remove Fixed Inflow" : "Remove Fixed Outflow",
      message: `Remove "${item.name}" (${formatINR(item.amount)}) from your ledger?`,
      confirmText: "Remove",
      variant: "danger",
      onConfirm: async () => {
        const nextFlows: LedgerFlowsData = {
          inflow:
            kind === "inflow"
              ? liveFlows.inflow.filter((i) => i.id !== item.id)
              : liveFlows.inflow,
          outflow:
            kind === "outflow"
              ? liveFlows.outflow.filter((i) => i.id !== item.id)
              : liveFlows.outflow,
        };
        const ok = await persistFlows(nextFlows);
        if (ok) {
          toast.success(`Removed "${item.name}"`);
        }
      },
    });
  };

  const handleOpenAddTx = (type: "income" | "expense") => {
    setTxDefaultType(type);
    setIsAddTxOpen(true);
  };

  const handleExportCsv = () => {
    const csvRows: string[] = ["Section,Item,Amount"];
    const pushRows = (section: string, list: { name: string; amount: number }[], total: number) => {
      for (const item of list) {
        csvRows.push(`"${section}","${item.name.replace(/"/g, '""')}",${item.amount}`);
      }
      csvRows.push(`"${section}","Total",${total}`);
    };

    pushRows("INVESTMENTS", sheet.blocks.investments, effectiveTotals.investmentsTotal);
    pushRows("ACCOUNTS", sheet.blocks.liquid, effectiveTotals.liquidTotal);
    pushRows("GRANTS", sheet.blocks.receivables, effectiveTotals.receivablesTotal);
    pushRows("CC BILLS", sheet.blocks.liabilities, effectiveTotals.liabilitiesTotal);
    pushRows("FIXED INFLOW", sheet.blocks.fixedInflow, effectiveTotals.fixedInflowTotal);
    pushRows("FIXED OUTFLOW", sheet.blocks.fixedOutflow, effectiveTotals.fixedOutflowTotal);

    csvRows.push(`"TRACKED CASHFLOW","Credits (Transactions)",${sheet.incomeTotal}`);
    csvRows.push(`"TRACKED CASHFLOW","Expense (Transactions)",${sheet.expenseBreakdown.total}`);

    csvRows.push(`"TALLY","Opening Balance",${prevBalance ?? ""}`);
    csvRows.push(`"TALLY","Total Inflow (Fixed + Credits)",${effectiveTotals.tallyInflowTotal}`);
    csvRows.push(`"TALLY","Total Outflow (Fixed + Expense)",${effectiveTotals.tallyOutflowTotal}`);
    csvRows.push(`"TALLY","Expected Balance",${tally.expectedBalance ?? ""}`);
    csvRows.push(`"TALLY","Actual Balance",${actualBalance ?? ""}`);
    csvRows.push(`"TALLY","Untracked Expense",${displayUntrackedExpense ?? ""}`);
    csvRows.push(`"TALLY","Increase in Balance",${tally.increaseInBalance ?? ""}`);
    csvRows.push(`"TALLY","Monthly Avg Expense",${Math.round(sheet.averageDayToDay.average)}`);

    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const fileTag = activeSnapshotPeriod
      ? activeSnapshotPeriod.id === "live"
        ? `since-${activeSnapshotPeriod.prevSnapshot?.monthYear || currentMonthYear}`
        : activeSnapshotPeriod.referenceMonthYear
      : currentMonthYear;
    a.download = `paisa-log-ledger-${fileTag}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if ((transactionsLoading && transactions.length === 0) || portfolioLoading || dataError) {
    if (dataError || (transactionsLoading && transactions.length === 0)) {
      return (
        <PageLoading
          loading={transactionsLoading}
          error={dataError}
          isWarning={isWarning}
          onBypass={() => forceStopLoading()}
          message="Compiling consolidated ledger..."
        />
      );
    }
  }

  const dayToDayVsAvgPct =
    sheet.averageDayToDay.average > 0
      ? ((sheet.expenseBreakdown.dayToDay - sheet.averageDayToDay.average) /
          sheet.averageDayToDay.average) *
        100
      : null;

  const makePortfolioRows = (items: { id?: string; name: string; amount: number }[], prefix: string): SheetRowItem[] =>
    items.map((item, idx) => {
      const liveItem = item.id ? portfolioItemById.get(item.id) : undefined;
      const isLocked = item.name === "[Locked Portfolio Item]";
      const editableId = isLiveBlocks && item.id && !isLocked ? `port:${item.id}` : undefined;
      const d = editableId ? drafts[editableId] : undefined;
      const isModified =
        isBulkEditing &&
        !!d &&
        (d.label.trim() !== item.name || parseFloat(d.amount) !== item.amount);
      return {
        id: item.id || `${prefix}-${idx}-${item.name}`,
        label: item.name,
        amount: item.amount,
        editableId,
        isModified,
        onClick:
          isLiveBlocks && liveItem && !isLocked
            ? () => {
                setEditingPortfolioItem(liveItem);
                setIsAddPortfolioOpen(true);
              }
            : undefined,
        onDelete:
          isLiveBlocks && item.id
            ? () => handleDeletePortfolio(item.id!, item.name)
            : undefined,
      };
    });

  const makeFlowRows = (
    items: { id?: string; name: string; amount: number }[],
    kind: LedgerFlowKind
  ): SheetRowItem[] =>
    items.map((item, idx) => {
      const flowItem: LedgerFlowItem | null =
        item.id ? { id: item.id, name: item.name, amount: item.amount } : null;
      const editableId = isLiveBlocks && item.id ? `flow:${kind}:${item.id}` : undefined;
      const d = editableId ? drafts[editableId] : undefined;
      const isModified =
        isBulkEditing &&
        !!d &&
        (d.label.trim() !== item.name || parseFloat(d.amount) !== item.amount);
      return {
        id: item.id || `flow-${kind}-${idx}-${item.name}`,
        label: item.name,
        amount: item.amount,
        editableId,
        isModified,
        onClick:
          isLiveBlocks && flowItem
            ? () => {
                setEditingFlowItem(flowItem);
                setFlowModalKind(kind);
                setIsFlowModalOpen(true);
              }
            : undefined,
        onDelete:
          isLiveBlocks && flowItem
            ? () => handleDeleteFlowItem(kind, flowItem)
            : undefined,
      };
    });

  return (
    <div className="flex flex-col space-y-5 md:space-y-6 w-full pb-24 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <PageHeader
        category="Snapshot Ledger"
        title={
          <>
            Consolidated <span className="text-primary italic">Ledger</span>
          </>
        }
        subtitle={<>Edit live wealth blocks, <span className="text-white font-bold">reconcile cashflow, and log snapshots.</span></>}
        actions={
          <div className="flex flex-col items-stretch sm:items-end gap-2.5 print:hidden">
            <div className="flex flex-wrap items-center gap-2">
              {snapshotPeriods.length > 0 ? (
                <div className="relative flex items-center">
                  <CalendarDays className="h-3.5 w-3.5 text-primary absolute left-3.5 pointer-events-none" />
                  <select
                    value={activeSnapshotPeriod?.id || "live"}
                    onChange={(e) => setSelectedSnapshotId(e.target.value)}
                    aria-label="Select snapshot period"
                    className="pl-9 pr-4 py-2.5 rounded-2xl bg-white/[0.03] border border-white/10 text-[10px] font-black uppercase tracking-[0.15em] text-white outline-none focus:border-primary/50 cursor-pointer [color-scheme:dark] max-w-[240px]"
                  >
                    {snapshotPeriods.map((p) => (
                      <option key={p.id} value={p.id} className="bg-[#0d1016] text-white">
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white/[0.03] border border-white/10 text-[10px] font-black uppercase tracking-[0.2em] text-white/60">
                  <CalendarDays className="h-3.5 w-3.5 text-primary" />
                  <span>Live · No Snapshot</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setIsLogSnapshotOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-primary/10 hover:bg-primary/20 border border-primary/25 text-[10px] font-black uppercase tracking-[0.15em] text-primary transition-colors cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Log Snapshot</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              {!isBulkEditing && isLiveBlocks && (
                <button
                  type="button"
                  onClick={handleStartBulkEdit}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-primary/10 hover:bg-primary/20 border border-primary/25 text-[10px] font-black uppercase tracking-[0.2em] text-primary transition-colors cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Edit All</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => handleOpenAddTx("expense")}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 text-[10px] font-black uppercase tracking-[0.2em] text-white/60 hover:text-white transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 text-primary" />
                <span>Add Entry</span>
              </button>
            </div>
          </div>
        }
      />

      {/* Sticky Bulk Edit Bar */}
      {isBulkEditing && (
        <div className="sticky top-4 z-30 glass-card rounded-2xl px-5 py-3.5 border-primary/30 bg-[#0d1016]/95 backdrop-blur-2xl flex flex-wrap items-center justify-between gap-3 shadow-2xl print:hidden">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-black uppercase tracking-[0.2em] text-primary">
              Bulk Edit Mode
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-[10px] font-bold text-white/80">
              {totalModifiedCount} modified
            </span>
            <span className="text-[11px] text-slate-400">
              Editing Live Portfolio, Fixed Inflow &amp; Fixed Outflow
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCancelBulkEdit}
              disabled={savingBulk}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50"
            >
              <X className="h-3.5 w-3.5" />
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveBulkEdit}
              disabled={savingBulk}
              className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-primary text-slate-950 text-xs font-black uppercase tracking-wider hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              {savingBulk
                ? "Saving..."
                : totalModifiedCount > 0
                ? `Save All (${totalModifiedCount})`
                : "Done"}
            </button>
          </div>
        </div>
      )}

      {/* Source / Snapshot Status Strip */}
      <div className="glass-card rounded-3xl border-white/5 bg-white/[0.01] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-white/60">
          <span className="text-[10px] font-black uppercase tracking-[0.2em] text-white/30">Source</span>
          {sheet.blocks.source === "live" && (
            <span className="px-3 py-1 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-[10px] font-black uppercase tracking-wider">
              Live · Editable
            </span>
          )}
          {sheet.blocks.source === "snapshot" && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300 text-[10px] font-black uppercase tracking-wider">
              <Lock className="h-3 w-3" />
              Sealed Snapshot (
              {sheet.currentMonthSnapshot?.timestamp instanceof Date
                ? format(sheet.currentMonthSnapshot.timestamp, "dd MMM yyyy")
                : sheet.monthYear}
              ) · Read-Only
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {sheet.blocks.source === "snapshot" && sheet.currentMonthSnapshot && (
            <button
              type="button"
              onClick={() => setIsEditSnapshotOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/25 text-[10px] font-black uppercase tracking-[0.15em] text-blue-300 cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Manage Snapshot</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 text-[10px] font-black uppercase tracking-[0.15em] text-white/60 hover:text-white cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-secondary" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 text-[10px] font-black uppercase tracking-[0.15em] text-white/60 hover:text-white cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5 text-white/50" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Top Row: Fixed Inflow, Fixed Outflow & Cashflow / Ledger Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 print:grid-cols-2 gap-5 print:gap-4 items-start">
        <SheetSectionCard
          title="Fixed Inflow"
          dotClass="bg-secondary shadow-glow-secondary"
          rows={makeFlowRows(sheet.blocks.fixedInflow, "inflow")}
          totalValue={effectiveTotals.fixedInflowTotal}
          emptyText="No fixed inflow items"
          onAdd={isLiveBlocks ? () => handleOpenAddFlow("inflow") : undefined}
          isBulkEditing={isBulkEditing && isLiveBlocks}
          drafts={drafts}
          onDraftChange={handleDraftChange}
          highlightColorClass="text-emerald-200"
        />

        <SheetSectionCard
          title="Fixed Outflow"
          dotClass="bg-tertiary"
          rows={makeFlowRows(sheet.blocks.fixedOutflow, "outflow")}
          totalValue={effectiveTotals.fixedOutflowTotal}
          emptyText="No fixed outflow items"
          onAdd={isLiveBlocks ? () => handleOpenAddFlow("outflow") : undefined}
          isBulkEditing={isBulkEditing && isLiveBlocks}
          drafts={drafts}
          onDraftChange={handleDraftChange}
          highlightColorClass="text-rose-200"
        />

        {/* Tracked Cashflow Summary (links to Analytics), Ledger Summary, Monthly Avg Expense */}
        <div className="flex flex-col gap-5 md:col-span-2 xl:col-span-1">
          {/* Credits & Expense Summary Cards -> Analytics */}
          <div className="grid grid-cols-2 gap-3">
            <Link href="/analytics" className="group/card block">
              <div className="glass-card glass-interactive rounded-3xl p-4 flex flex-col relative overflow-hidden border-secondary/15 group-hover/card:border-secondary/35 transition-colors duration-300">
                <div className="absolute right-3 top-3 p-1.5 bg-secondary/10 rounded-xl border border-secondary/20 group-hover/card:bg-secondary/20 transition-colors">
                  <ArrowDownRight className="h-3.5 w-3.5 text-secondary" />
                </div>
                <IndianRupee className="h-16 w-16 text-secondary opacity-[0.04] absolute right-2 bottom-1 pointer-events-none" />
                <span className="text-[10px] font-black text-secondary uppercase tracking-[0.2em] mb-1">
                  Credits
                </span>
                <span className="text-lg md:text-xl font-extrabold font-display text-white tabular-nums truncate pr-6">
                  {formatINR(sheet.incomeTotal)}
                </span>
                <span className="text-[11px] text-white/40 group-hover/card:text-secondary transition-colors mt-1.5 print:hidden">
                  Open Analytics →
                </span>
              </div>
            </Link>

            <Link href="/analytics" className="group/card block">
              <div className="glass-card glass-interactive rounded-3xl p-4 flex flex-col relative overflow-hidden border-tertiary/15 group-hover/card:border-tertiary/35 transition-colors duration-300">
                <div className="absolute right-3 top-3 p-1.5 bg-tertiary/10 rounded-xl border border-tertiary/20 group-hover/card:bg-tertiary/20 transition-colors">
                  <ArrowUpRight className="h-3.5 w-3.5 text-tertiary" />
                </div>
                <IndianRupee className="h-16 w-16 text-tertiary opacity-[0.04] absolute right-2 bottom-1 pointer-events-none" />
                <span className="text-[10px] font-black text-tertiary uppercase tracking-[0.2em] mb-1">
                  Expense
                </span>
                <span className="text-lg md:text-xl font-extrabold font-display text-white tabular-nums truncate pr-6">
                  {formatINR(sheet.expenseBreakdown.total)}
                </span>
                <span className="text-[11px] text-white/40 group-hover/card:text-tertiary transition-colors mt-1.5 print:hidden">
                  Open Analytics →
                </span>
              </div>
            </Link>
          </div>

          {/* Opening Balance & Position Reconciliation */}
          <div className="glass-card rounded-3xl border-white/5 bg-white/[0.01] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-white/[0.04] bg-white/[0.01] flex items-center gap-2.5">
              <span className="h-2 w-2 rounded-full bg-primary shadow-glow-primary shrink-0" />
              <h2 className="text-[10px] font-black uppercase tracking-[0.25em] text-white/70">
                Ledger Summary
              </h2>
            </div>

            <div className="divide-y divide-white/[0.06] text-sm">
              <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                <div>
                  <span className="text-slate-300 font-medium block">Opening Balance</span>
                  <span className="text-[11px] text-slate-500 block">
                    {sheet.prevSnapshot
                      ? `From snapshot (${
                          sheet.prevSnapshot.timestamp instanceof Date
                            ? format(sheet.prevSnapshot.timestamp, "dd MMM yyyy")
                            : sheet.prevSnapshot.monthYear
                        })`
                      : "No prior snapshot"}
                  </span>
                </div>
                <span className="font-bold text-white tabular-nums shrink-0">
                  {prevBalance !== null ? formatINR(prevBalance) : "—"}
                </span>
              </div>

              <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                <div>
                  <span className="text-slate-300 font-medium block">Expected Balance</span>
                  <span className="text-[11px] text-slate-500 block tabular-nums">
                    +{formatINR(effectiveTotals.tallyInflowTotal)} inflow · −{formatINR(effectiveTotals.tallyOutflowTotal)} outflow
                  </span>
                </div>
                <span className="font-bold text-white tabular-nums shrink-0">
                  {tally.expectedBalance !== null ? formatINR(tally.expectedBalance) : "—"}
                </span>
              </div>

              <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                <div>
                  <span className="text-slate-300 font-medium block">Actual Balance</span>
                  <span className="text-[11px] text-slate-500 block">
                    {isLiveBlocks ? "Calculated from Portfolio" : "From Saved Snapshot"}
                  </span>
                </div>
                <span className="font-bold text-white tabular-nums shrink-0">
                  {actualBalance !== null ? formatINR(actualBalance) : "—"}
                </span>
              </div>

              <div className="px-4 py-2.5 flex items-center justify-between">
                <span className="font-semibold text-rose-300">Untracked Expense</span>
                <span
                  className={`font-bold tabular-nums ${
                    displayUntrackedExpense === null
                      ? "text-slate-400"
                      : displayUntrackedExpense > 0
                      ? "text-rose-300"
                      : "text-emerald-300"
                  }`}
                >
                  {displayUntrackedExpense !== null ? formatINR(displayUntrackedExpense) : "—"}
                </span>
              </div>

              <div className="px-4 py-2.5 flex items-center justify-between bg-white/[0.02]">
                <span className="font-semibold text-emerald-300">Increase in Balance</span>
                <span
                  className={`font-bold tabular-nums ${
                    tally.increaseInBalance === null
                      ? "text-slate-400"
                      : tally.increaseInBalance >= 0
                      ? "text-emerald-300"
                      : "text-rose-300"
                  }`}
                >
                  {tally.increaseInBalance !== null
                    ? `${tally.increaseInBalance >= 0 ? "+" : ""}${formatINR(tally.increaseInBalance)}`
                    : "—"}
                </span>
              </div>
            </div>
          </div>

          {/* Monthly Avg Expense Box */}
          <div className="glass-card rounded-3xl border-white/5 bg-white/[0.01] p-5 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40">Monthly Avg Expense</span>
              <span className="text-base font-black font-display text-white tabular-nums">
                {sheet.averageDayToDay.monthCount > 0
                  ? formatINR(Math.round(sheet.averageDayToDay.average))
                  : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>
                {sheet.averageDayToDay.monthCount > 0
                  ? `Rolling day-to-day (${sheet.averageDayToDay.monthCount} ${
                      sheet.averageDayToDay.monthCount === 1 ? "mo" : "mos"
                    })`
                  : "No day-to-day baseline yet"}
              </span>
              {dayToDayVsAvgPct !== null && sheet.expenseBreakdown.dayToDay > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded font-medium tabular-nums ${
                    dayToDayVsAvgPct <= 0
                      ? "bg-emerald-500/12 text-emerald-300"
                      : "bg-amber-500/12 text-amber-300"
                  }`}
                >
                  {dayToDayVsAvgPct > 0 ? "+" : ""}
                  {dayToDayVsAvgPct.toFixed(0)}% vs avg
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Portfolio Blocks (4 items) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 print:grid-cols-2 gap-5 print:gap-4 items-start">
        <SheetSectionCard
          title="Investments"
          dotClass="bg-primary shadow-glow-primary"
          rows={makePortfolioRows(sheet.blocks.investments, "inv")}
          totalValue={effectiveTotals.investmentsTotal}
          emptyText="No investments recorded"
          onAdd={isLiveBlocks ? () => handleOpenAddPortfolio("INVESTMENTS") : undefined}
          isBulkEditing={isBulkEditing && isLiveBlocks}
          drafts={drafts}
          onDraftChange={handleDraftChange}
        />

        <SheetSectionCard
          title="Accounts (Liquid)"
          dotClass="bg-secondary"
          rows={makePortfolioRows(sheet.blocks.liquid, "liq")}
          totalValue={effectiveTotals.liquidTotal}
          emptyText="No accounts recorded"
          onAdd={isLiveBlocks ? () => handleOpenAddPortfolio("LIQUID") : undefined}
          isBulkEditing={isBulkEditing && isLiveBlocks}
          drafts={drafts}
          onDraftChange={handleDraftChange}
        />

        <SheetSectionCard
          title="Grants (Receivables)"
          dotClass="bg-purple-400"
          rows={makePortfolioRows(sheet.blocks.receivables, "rec")}
          totalValue={effectiveTotals.receivablesTotal}
          emptyText="No grants / receivables"
          onAdd={isLiveBlocks ? () => handleOpenAddPortfolio("RECEIVABLES") : undefined}
          isBulkEditing={isBulkEditing && isLiveBlocks}
          drafts={drafts}
          onDraftChange={handleDraftChange}
        />

        <SheetSectionCard
          title="CC Bills (Liabilities)"
          dotClass="bg-tertiary"
          rows={makePortfolioRows(sheet.blocks.liabilities, "lia")}
          totalValue={effectiveTotals.liabilitiesTotal}
          emptyText="No liabilities / CC bills"
          onAdd={isLiveBlocks ? () => handleOpenAddPortfolio("LIABILITIES") : undefined}
          isBulkEditing={isBulkEditing && isLiveBlocks}
          drafts={drafts}
          onDraftChange={handleDraftChange}
          highlightColorClass="text-rose-200"
        />
      </div>

      <AddTransactionModal
        isOpen={isAddTxOpen}
        onClose={() => {
          setIsAddTxOpen(false);
        }}
        initialData={null}
        defaultType={txDefaultType}
      />

      <AddPortfolioItemModal
        isOpen={isAddPortfolioOpen}
        onClose={() => {
          setIsAddPortfolioOpen(false);
          setEditingPortfolioItem(null);
        }}
        initialData={editingPortfolioItem}
        defaultGroup={portfolioDefaultGroup}
      />

      <LedgerFlowModal
        isOpen={isFlowModalOpen}
        onClose={() => {
          setIsFlowModalOpen(false);
          setEditingFlowItem(null);
        }}
        kind={flowModalKind}
        initialData={editingFlowItem}
        onSave={handleSaveFlowItem}
      />

      <LogSnapshotModal
        isOpen={isLogSnapshotOpen}
        onClose={() => setIsLogSnapshotOpen(false)}
        onSaveNew={handleSaveSnapshot}
        onOverwriteExisting={handleOverwriteSnapshot}
        loading={savingSnapshot}
        portfolioHistory={portfolioHistory}
        currentValues={{
          netWorth,
          liquid,
          investments,
          receivables,
          liabilities,
        }}
      />

      <EditSnapshotModal
        isOpen={isEditSnapshotOpen}
        onClose={() => setIsEditSnapshotOpen(false)}
        snapshot={sheet.currentMonthSnapshot}
        encryptionKey={encryptionKey}
        onDeleted={() => setSelectedSnapshotId("live")}
      />
    </div>
  );
}

export default function SheetClient() {
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => setIsMounted(true), []);

  if (!isMounted) {
    return <PageLoading loading={true} error={null} message="Preparing consolidated ledger..." />;
  }

  return <SheetContent />;
}
