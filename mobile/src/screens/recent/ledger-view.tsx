import { buildConsolidatedSheet, ConsolidatedSheetBlockItem } from "@shared/sheet";
import {
  buildSnapshotPeriods,
  computeMonthlyTally,
  filterTransactionsInWindow,
  findNearbySnapshot,
  sortSnapshotsChronological,
  summarizeCashflow,
} from "@shared/tally";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DatePickerField } from "@/components/date-picker-sheet";
import { BottomTabInset, FormMaxWidth, Radius, Spacing, useAppTheme } from "@/constants/theme";
import {
  addPortfolioItem,
  deletePortfolioItem,
  savePortfolioSnapshot,
  updatePortfolioItem,
  updatePortfolioSnapshot,
} from "@/data/repositories/portfolio-repository";
import { decryptLedgerFlows, saveLedgerFlows } from "@/data/repositories/preferences-repository";
import { BASE_PORTFOLIO_CATEGORIES } from "@/domain/constants";
import {
  LedgerFlowItem,
  LedgerFlowKind,
  LedgerSnapshotSummary,
  PortfolioCategoryGroup,
  PortfolioItem,
  PortfolioSnapshotItem,
} from "@/domain/models";
import { useAuth } from "@/features/auth/auth-context";
import { usePortfolio } from "@/features/portfolio/portfolio-context";
import { useTransactions } from "@/features/transactions/transactions-context";
import { EditSnapshotModal } from "@/screens/recent/edit-snapshot-modal";
import { formatFriendlyDate } from "@/utils/formatters";

interface LedgerViewProps {
  header: React.ReactNode;
}

type ModalTarget =
  | { kind: "portfolio"; group: PortfolioCategoryGroup; item?: PortfolioItem }
  | { kind: "flow"; flowKind: LedgerFlowKind; item?: LedgerFlowItem };

function formatCurrency(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "—";
  const prefix = val < 0 ? "-" : "";
  return `${prefix}₹${Math.abs(Math.round(val)).toLocaleString("en-IN")}`;
}

export function LedgerView({ header }: LedgerViewProps) {
  const { user, preferences, vaultKey, refreshPreferences } = useAuth();
  const {
    transactions,
    refreshing: txRefreshing,
    ensureRangeCovered,
    forceRefreshTransactions,
  } = useTransactions();
  const {
    portfolioItems,
    portfolioHistory: history,
    refreshing: portRefreshing,
    syncError,
    ensurePortfolioLoaded,
    refreshPortfolio,
    setLocalPortfolioItems,
    setLocalPortfolioHistory,
  } = usePortfolio();
  const { semantic, brand } = useAppTheme();
  const insets = useSafeAreaInsets();

  const [selectedPeriodId, setSelectedPeriodId] = useState<string>("live");

  const [modalTarget, setModalTarget] = useState<ModalTarget | null>(null);
  const [inputName, setInputName] = useState("");
  const [inputAmount, setInputAmount] = useState("");
  const [inputCategory, setInputCategory] = useState("");
  const [savingItem, setSavingItem] = useState(false);
  const [itemError, setItemError] = useState<string | null>(null);

  const [snapshotModalOpen, setSnapshotModalOpen] = useState(false);
  const [editSnapshotOpen, setEditSnapshotOpen] = useState(false);
  const [snapshotDate, setSnapshotDate] = useState<Date>(() => new Date());
  const [savingSnapshot, setSavingSnapshot] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const now = new Date();
  const currentMonthYear = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  useEffect(() => {
    if (!user) return;
    ensurePortfolioLoaded().catch(() => {});
  }, [user, ensurePortfolioLoaded]);

  const handleRefreshAll = () => {
    refreshPortfolio();
    forceRefreshTransactions();
  };

  // Subscribe to transactions from earliest snapshot window (or start of current month)
  const minWindowDate = useMemo(() => {
    const [yr, mo] = currentMonthYear.split("-").map(Number);
    const startOfCurrentMonth = new Date(yr, mo - 1, 1, 0, 0, 0, 0);
    if (history.length === 0) return startOfCurrentMonth;
    let earliest = startOfCurrentMonth.getTime();
    for (const s of history) {
      const t = s.timestamp.getTime();
      if (t < earliest) earliest = t;
    }
    const d = new Date(earliest);
    return new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0);
  }, [history, currentMonthYear]);

  useEffect(() => {
    if (!user) return;
    ensureRangeCovered(minWindowDate).catch((err) =>
      setLocalError(err instanceof Error ? err.message : "Failed to load transactions")
    );
  }, [user, minWindowDate, ensureRangeCovered]);

  const validHistory = useMemo(
    () => history.filter((s) => !s.decryptionFailed && s.totalNetWorth !== -1),
    [history]
  );

  const periods = useMemo(
    () => buildSnapshotPeriods(validHistory, currentMonthYear),
    [validHistory, currentMonthYear]
  );

  const activePeriod = useMemo(
    () => periods.find((p) => p.id === selectedPeriodId) ?? periods[0] ?? null,
    [periods, selectedPeriodId]
  );

  const liveFlows = useMemo(
    () => decryptLedgerFlows(preferences, vaultKey),
    [preferences, vaultKey]
  );

  const sheet = useMemo(
    () =>
      buildConsolidatedSheet({
        monthYear: activePeriod?.referenceMonthYear ?? currentMonthYear,
        currentMonthYear,
        transactions,
        portfolioItems,
        validHistory,
        liveFlows,
        snapshotPeriod: activePeriod,
      }),
    [activePeriod, currentMonthYear, transactions, portfolioItems, validHistory, liveFlows]
  );

  const prevBalance = sheet.prevSnapshot ? sheet.prevSnapshot.totalNetWorth : null;
  const totalInflow = sheet.incomeTotal + sheet.blocks.fixedInflowTotal;
  const totalOutflow = sheet.expenseBreakdown.total + sheet.blocks.fixedOutflowTotal;

  const tally = useMemo(
    () =>
      computeMonthlyTally({
        prevBalance,
        monthIncome: totalInflow,
        monthExpense: totalOutflow,
        actualBalance: sheet.blocks.actualNetWorth,
      }),
    [prevBalance, totalInflow, totalOutflow, sheet.blocks.actualNetWorth]
  );

  const displayUntrackedExpense =
    tally.untrackedExpense !== null
      ? tally.untrackedExpense
      : sheet.currentMonthSnapshot?.ledgerSummary?.untrackedExpense ?? null;

  const dayToDayVsAvgPct =
    sheet.averageDayToDay.monthCount > 0 && sheet.averageDayToDay.average > 0
      ? ((sheet.expenseBreakdown.dayToDay - sheet.averageDayToDay.average) /
          sheet.averageDayToDay.average) *
        100
      : null;

  const isLive = sheet.blocks.source === "live";

  const nearbySnapshot = useMemo(
    () => findNearbySnapshot(validHistory, snapshotDate, 2),
    [validHistory, snapshotDate]
  );

  const openAddPortfolio = (group: PortfolioCategoryGroup) => {
    const cats = (preferences?.portfolioCategories ?? BASE_PORTFOLIO_CATEGORIES)[group];
    setInputName("");
    setInputAmount("");
    setInputCategory(cats[0] ?? "Other");
    setItemError(null);
    setModalTarget({ kind: "portfolio", group });
  };

  const openEditPortfolio = (group: PortfolioCategoryGroup, row: ConsolidatedSheetBlockItem) => {
    if (!isLive) {
      if (sheet.currentMonthSnapshot?.id) {
        setEditSnapshotOpen(true);
      }
      return;
    }
    if (!row.id) return;
    const found = portfolioItems.find((i) => i.id === row.id);
    if (!found) return;
    setInputName(found.name);
    setInputAmount(String(found.amount));
    setInputCategory(found.category);
    setItemError(null);
    setModalTarget({ kind: "portfolio", group, item: found });
  };

  const openAddFlow = (flowKind: LedgerFlowKind) => {
    setInputName("");
    setInputAmount("");
    setItemError(null);
    setModalTarget({ kind: "flow", flowKind });
  };

  const openEditFlow = (flowKind: LedgerFlowKind, row: ConsolidatedSheetBlockItem) => {
    if (!isLive || !row.id) return;
    const list = flowKind === "inflow" ? liveFlows.inflow : liveFlows.outflow;
    const found = list.find((i) => i.id === row.id);
    if (!found) return;
    setInputName(found.name);
    setInputAmount(String(found.amount));
    setItemError(null);
    setModalTarget({ kind: "flow", flowKind, item: found });
  };

  const handleSaveModal = async () => {
    if (!user || !modalTarget) return;
    const amt = Number(inputAmount);
    if (!inputName.trim()) {
      setItemError("Enter a name");
      return;
    }
    if (!Number.isFinite(amt) || amt < 0) {
      setItemError("Enter a valid amount");
      return;
    }

    setSavingItem(true);
    setItemError(null);
    try {
      if (modalTarget.kind === "portfolio") {
        if (modalTarget.item?.id) {
          const itemId = modalTarget.item.id;
          const nextFields = {
            name: inputName.trim(),
            category: inputCategory,
            amount: amt,
          };
          await updatePortfolioItem(itemId, nextFields, vaultKey);
          setLocalPortfolioItems((prev) =>
            prev.map((i) => (i.id === itemId ? { ...i, ...nextFields } : i))
          );
        } else {
          const newItem: Omit<PortfolioItem, "id"> = {
            user_id: user.uid,
            name: inputName.trim(),
            categoryGroup: modalTarget.group,
            category: inputCategory,
            amount: amt,
            timestamp: new Date(),
          };
          const newId = await addPortfolioItem(newItem, vaultKey);
          setLocalPortfolioItems((prev) => [{ ...newItem, id: newId }, ...prev]);
        }
      } else {
        const list = modalTarget.flowKind === "inflow" ? liveFlows.inflow : liveFlows.outflow;
        const nextList = modalTarget.item
          ? list.map((f) =>
              f.id === modalTarget.item!.id ? { ...f, name: inputName.trim(), amount: amt } : f
            )
          : [
              ...list,
              {
                id: `flow_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                name: inputName.trim(),
                amount: amt,
              },
            ];
        const nextFlows =
          modalTarget.flowKind === "inflow"
            ? { ...liveFlows, inflow: nextList }
            : { ...liveFlows, outflow: nextList };
        await saveLedgerFlows(user.uid, nextFlows, vaultKey);
        await refreshPreferences();
      }
      setModalTarget(null);
    } catch (err) {
      setItemError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSavingItem(false);
    }
  };

  const handleDeleteModal = () => {
    if (!user || !modalTarget) return;
    const label = modalTarget.kind === "portfolio" ? modalTarget.item?.name : modalTarget.item?.name;
    if (!label) return;

    Alert.alert("Delete Item", `Delete "${label}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          setSavingItem(true);
          try {
            if (modalTarget.kind === "portfolio" && modalTarget.item?.id) {
              const delId = modalTarget.item.id;
              await deletePortfolioItem(delId);
              setLocalPortfolioItems((prev) => prev.filter((i) => i.id !== delId));
            } else if (modalTarget.kind === "flow" && modalTarget.item) {
              const nextList = (
                modalTarget.flowKind === "inflow" ? liveFlows.inflow : liveFlows.outflow
              ).filter((f) => f.id !== modalTarget.item!.id);
              const nextFlows =
                modalTarget.flowKind === "inflow"
                  ? { ...liveFlows, inflow: nextList }
                  : { ...liveFlows, outflow: nextList };
              await saveLedgerFlows(user.uid, nextFlows, vaultKey);
              await refreshPreferences();
            }
            setModalTarget(null);
          } catch (err) {
            Alert.alert("Delete Failed", err instanceof Error ? err.message : "Could not delete");
          } finally {
            setSavingItem(false);
          }
        },
      },
    ]);
  };

  const handleLogSnapshot = async (overwriteId?: string) => {
    if (!user) return;
    setSavingSnapshot(true);
    try {
      const groupedItems: Record<string, PortfolioSnapshotItem[]> = {
        LIQUID: [],
        INVESTMENTS: [],
        RECEIVABLES: [],
        LIABILITIES: [],
        FIXED_INFLOW: liveFlows.inflow.map((i) => ({ name: i.name, amount: i.amount })),
        FIXED_OUTFLOW: liveFlows.outflow.map((i) => ({ name: i.name, amount: i.amount })),
      };
      for (const item of portfolioItems) {
        if (item.decryptionFailed) continue;
        if (groupedItems[item.categoryGroup]) {
          groupedItems[item.categoryGroup].push({ name: item.name, amount: item.amount });
        }
      }

      const monthYear = `${snapshotDate.getFullYear()}-${String(snapshotDate.getMonth() + 1).padStart(2, "0")}`;
      const endOfDay = new Date(
        snapshotDate.getFullYear(),
        snapshotDate.getMonth(),
        snapshotDate.getDate(),
        23,
        59,
        59
      );

      const actualNetWorth = sheet.blocks.actualNetWorth ?? 0;
      const fixedInflowTotal = liveFlows.inflow.reduce((s, i) => s + (Number(i.amount) || 0), 0);
      const fixedOutflowTotal = liveFlows.outflow.reduce((s, i) => s + (Number(i.amount) || 0), 0);
      const targetMs = endOfDay.getTime();
      const priorCandidates = sortSnapshotsChronological(validHistory).filter(
        (s) => s.id !== overwriteId && s.timestamp.getTime() < targetMs
      );
      const prior =
        priorCandidates.length > 0 ? priorCandidates[priorCandidates.length - 1] : null;
      const priorMs = prior ? prior.timestamp.getTime() : null;
      const windowTxs = filterTransactionsInWindow(transactions, priorMs, targetMs, false);
      const cashflow = summarizeCashflow(windowTxs);
      const openingBalance = prior ? prior.totalNetWorth : null;
      const computedTally = computeMonthlyTally({
        prevBalance: openingBalance,
        monthIncome: fixedInflowTotal + cashflow.income,
        monthExpense: fixedOutflowTotal + cashflow.expense,
        actualBalance: actualNetWorth,
      });

      const ledgerSummary: LedgerSnapshotSummary = {
        openingBalance,
        fixedInflowTotal,
        fixedOutflowTotal,
        creditsTotal: cashflow.income,
        expenseTotal: cashflow.expense,
        expectedBalance: computedTally.expectedBalance,
        actualBalance: actualNetWorth,
        untrackedExpense: computedTally.untrackedExpense,
        increaseInBalance: computedTally.increaseInBalance,
      };

      const payload = {
        user_id: user.uid,
        monthYear,
        totalNetWorth: actualNetWorth,
        liquid: sheet.blocks.liquidTotal,
        investments: sheet.blocks.investmentsTotal,
        receivables: sheet.blocks.receivablesTotal,
        liabilities: sheet.blocks.liabilitiesTotal,
        items: groupedItems,
        ledgerSummary,
        timestamp: endOfDay,
      };

      if (overwriteId) {
        await updatePortfolioSnapshot(overwriteId, payload, vaultKey);
        setLocalPortfolioHistory((prev) =>
          prev.map((s) => (s.id === overwriteId ? { ...s, ...payload } : s))
        );
      } else {
        const newSnapId = await savePortfolioSnapshot(payload, vaultKey);
        setLocalPortfolioHistory((prev) => [{ ...payload, id: newSnapId }, ...prev]);
      }
      setSnapshotModalOpen(false);
      Alert.alert(
        overwriteId ? "Snapshot Updated" : "Snapshot Logged",
        `Saved ${monthYear} ledger snapshot.`
      );
    } catch (err) {
      Alert.alert("Snapshot Failed", err instanceof Error ? err.message : "Could not save snapshot");
    } finally {
      setSavingSnapshot(false);
    }
  };

  const sections: {
    key: string;
    title: string;
    rows: ConsolidatedSheetBlockItem[];
    total: number;
    color: string;
    onAdd?: () => void;
    onRowPress?: (row: ConsolidatedSheetBlockItem) => void;
  }[] = [
    {
      key: "fixedInflow",
      title: "Fixed Inflow",
      rows: sheet.blocks.fixedInflow,
      total: sheet.blocks.fixedInflowTotal,
      color: brand.income,
      onAdd: isLive ? () => openAddFlow("inflow") : undefined,
      onRowPress: (r) => openEditFlow("inflow", r),
    },
    {
      key: "fixedOutflow",
      title: "Fixed Outflow",
      rows: sheet.blocks.fixedOutflow,
      total: sheet.blocks.fixedOutflowTotal,
      color: brand.expense,
      onAdd: isLive ? () => openAddFlow("outflow") : undefined,
      onRowPress: (r) => openEditFlow("outflow", r),
    },
    {
      key: "investments",
      title: "Investments",
      rows: sheet.blocks.investments,
      total: sheet.blocks.investmentsTotal,
      color: brand.accent,
      onAdd: isLive ? () => openAddPortfolio("INVESTMENTS") : undefined,
      onRowPress: (r) => openEditPortfolio("INVESTMENTS", r),
    },
    {
      key: "liquid",
      title: "Liquid",
      rows: sheet.blocks.liquid,
      total: sheet.blocks.liquidTotal,
      color: brand.income,
      onAdd: isLive ? () => openAddPortfolio("LIQUID") : undefined,
      onRowPress: (r) => openEditPortfolio("LIQUID", r),
    },
    {
      key: "receivables",
      title: "Receivables / Assets",
      rows: sheet.blocks.receivables,
      total: sheet.blocks.receivablesTotal,
      color: semantic.label,
      onAdd: isLive ? () => openAddPortfolio("RECEIVABLES") : undefined,
      onRowPress: (r) => openEditPortfolio("RECEIVABLES", r),
    },
    {
      key: "liabilities",
      title: "Liabilities",
      rows: sheet.blocks.liabilities,
      total: sheet.blocks.liabilitiesTotal,
      color: brand.expense,
      onAdd: isLive ? () => openAddPortfolio("LIABILITIES") : undefined,
      onRowPress: (r) => openEditPortfolio("LIABILITIES", r),
    },
  ];

  const modalPortfolioCats =
    modalTarget?.kind === "portfolio"
      ? (preferences?.portfolioCategories ?? BASE_PORTFOLIO_CATEGORIES)[modalTarget.group]
      : [];

  return (
    <>
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={
          <RefreshControl
            refreshing={txRefreshing || portRefreshing}
            onRefresh={handleRefreshAll}
            tintColor={brand.accent}
          />
        }
        contentContainerStyle={{
          width: "100%",
          maxWidth: FormMaxWidth,
          alignSelf: "center",
          paddingTop: insets.top + Spacing.two,
          paddingBottom: insets.bottom + BottomTabInset + Spacing.four,
          paddingHorizontal: Spacing.three,
          gap: Spacing.three,
        }}
      >
        {header}

        {syncError || localError ? (
          <View
            style={{
              backgroundColor: brand.expenseTint,
              borderWidth: 1,
              borderColor: brand.expense,
              borderRadius: Radius.md,
              padding: Spacing.three,
            }}
          >
            <Text style={{ color: brand.expense, fontSize: 12, fontWeight: "600" }}>
              Sync issue: {syncError || localError}
            </Text>
          </View>
        ) : null}

        {/* Period Selector */}
        {periods.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ gap: Spacing.two }}
          >
            {periods.map((p) => {
              const active = (activePeriod?.id ?? "live") === p.id;
              return (
                <Pressable
                  key={p.id}
                  style={{
                    backgroundColor: active ? brand.accentTint : semantic.surface,
                    borderWidth: 1,
                    borderColor: active ? brand.accent : semantic.border,
                    borderRadius: Radius.pill,
                    paddingHorizontal: 13,
                    paddingVertical: 7,
                  }}
                  onPress={() => setSelectedPeriodId(p.id)}
                >
                  <Text
                    style={{
                      color: active ? brand.accent : semantic.secondaryLabel,
                      fontSize: 12,
                      fontWeight: "700",
                    }}
                  >
                    {p.shortLabel}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {/* Tally Reconciliation Card */}
        <View
          style={{
            backgroundColor: semantic.surface,
            borderWidth: 1,
            borderColor: semantic.border,
            borderTopColor: semantic.borderTopSheen,
            borderRadius: Radius.lg,
            borderCurve: "continuous",
            padding: Spacing.three,
            gap: Spacing.three,
          }}
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View style={{ gap: 2 }}>
              <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
                {activePeriod ? activePeriod.label : isLive ? "Live Net Worth" : "Snapshot Net Worth"}
              </Text>
              <Text
                selectable
                style={{
                  color:
                    (sheet.blocks.actualNetWorth ?? 0) >= 0 ? brand.income : brand.expense,
                  fontSize: 28,
                  fontWeight: "800",
                  fontVariant: ["tabular-nums"],
                }}
              >
                {formatCurrency(sheet.blocks.actualNetWorth)}
              </Text>
            </View>
            {isLive ? (
              <Pressable
                style={{
                  backgroundColor: brand.accent,
                  borderRadius: Radius.pill,
                  paddingHorizontal: 13,
                  paddingVertical: 8,
                }}
                onPress={() => {
                  setSnapshotDate(new Date());
                  setSnapshotModalOpen(true);
                }}
              >
                <Text style={{ color: brand.onAccent, fontSize: 12, fontWeight: "700" }}>
                  📸 Log Snapshot
                </Text>
              </Pressable>
            ) : sheet.currentMonthSnapshot?.id ? (
              <Pressable
                style={{
                  backgroundColor: brand.accentTint,
                  borderWidth: 1,
                  borderColor: brand.accent,
                  borderRadius: Radius.pill,
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                }}
                onPress={() => setEditSnapshotOpen(true)}
              >
                <Text style={{ color: brand.accent, fontSize: 12, fontWeight: "700" }}>
                  Manage Snapshot
                </Text>
              </Pressable>
            ) : null}
          </View>

          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              gap: Spacing.two,
              paddingTop: Spacing.two,
              borderTopWidth: 1,
              borderTopColor: semantic.border,
            }}
          >
            {[
              { label: "Opening", val: formatCurrency(prevBalance) },
              { label: "Expected", val: formatCurrency(tally.expectedBalance) },
              { label: "Total Inflow", val: formatCurrency(totalInflow), color: brand.income },
              { label: "Total Outflow", val: formatCurrency(totalOutflow), color: brand.expense },
              { label: "Credits (Tx)", val: formatCurrency(sheet.incomeTotal), color: brand.income },
              { label: "Expenses (Tx)", val: formatCurrency(sheet.expenseBreakdown.total), color: brand.expense },
              {
                label: "Untracked",
                val: formatCurrency(displayUntrackedExpense),
                color:
                  displayUntrackedExpense === null
                    ? semantic.label
                    : displayUntrackedExpense > 0
                    ? brand.expense
                    : brand.income,
              },
              {
                label: "Δ Balance",
                val:
                  tally.increaseInBalance !== null
                    ? `${tally.increaseInBalance >= 0 ? "+" : ""}${formatCurrency(tally.increaseInBalance)}`
                    : "—",
                color:
                  tally.increaseInBalance === null
                    ? semantic.label
                    : tally.increaseInBalance >= 0
                    ? brand.income
                    : brand.expense,
              },
            ].map((stat) => (
              <View key={stat.label} style={{ width: "48%" }}>
                <Text style={{ color: semantic.secondaryLabel, fontSize: 11 }}>{stat.label}</Text>
                <Text
                  selectable
                  style={{
                    color: stat.color ?? semantic.label,
                    fontSize: 13,
                    fontWeight: "700",
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {stat.val}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Monthly Avg Expense Baseline */}
        <View
          style={{
            backgroundColor: semantic.surface,
            borderWidth: 1,
            borderColor: semantic.border,
            borderTopColor: semantic.borderTopSheen,
            borderRadius: Radius.lg,
            borderCurve: "continuous",
            padding: Spacing.three,
            gap: 6,
          }}
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
              Monthly Avg Expense
            </Text>
            <Text
              selectable
              style={{
                color: semantic.label,
                fontSize: 16,
                fontWeight: "800",
                fontVariant: ["tabular-nums"],
              }}
            >
              {sheet.averageDayToDay.monthCount > 0
                ? formatCurrency(Math.round(sheet.averageDayToDay.average))
                : "—"}
            </Text>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ color: semantic.secondaryLabel, fontSize: 11 }}>
              {sheet.averageDayToDay.monthCount > 0
                ? `Rolling day-to-day (${sheet.averageDayToDay.monthCount} ${
                    sheet.averageDayToDay.monthCount === 1 ? "mo" : "mos"
                  })`
                : "No day-to-day baseline yet"}
            </Text>
            {dayToDayVsAvgPct !== null && sheet.expenseBreakdown.dayToDay > 0 ? (
              <View
                style={{
                  backgroundColor: dayToDayVsAvgPct <= 0 ? brand.incomeTint : brand.expenseTint,
                  borderRadius: Radius.sm,
                  paddingHorizontal: 8,
                  paddingVertical: 2,
                }}
              >
                <Text
                  style={{
                    color: dayToDayVsAvgPct <= 0 ? brand.income : brand.expense,
                    fontSize: 11,
                    fontWeight: "700",
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {dayToDayVsAvgPct > 0 ? "+" : ""}
                  {dayToDayVsAvgPct.toFixed(0)}% vs avg
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* 6 Consolidated Sections */}
        {sections.map((sec) => (
          <View
            key={sec.key}
            style={{
              backgroundColor: semantic.surface,
              borderWidth: 1,
              borderColor: semantic.border,
              borderTopColor: semantic.borderTopSheen,
              borderRadius: Radius.lg,
              borderCurve: "continuous",
              overflow: "hidden",
            }}
          >
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                paddingHorizontal: Spacing.three,
                paddingVertical: 11,
                borderBottomWidth: 1,
                borderBottomColor: semantic.border,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: Radius.pill,
                    backgroundColor: sec.color,
                  }}
                />
                <Text style={{ color: semantic.label, fontSize: 13, fontWeight: "700" }}>
                  {sec.title}
                </Text>
                <Text style={{ color: semantic.secondaryLabel, fontSize: 11 }}>
                  ({sec.rows.length})
                </Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.two }}>
                <Text
                  selectable
                  style={{
                    color: sec.color,
                    fontSize: 14,
                    fontWeight: "700",
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {formatCurrency(sec.total)}
                </Text>
                {sec.onAdd ? (
                  <Pressable
                    style={{
                      backgroundColor: semantic.surfaceElevated,
                      borderWidth: 1,
                      borderColor: semantic.border,
                      borderRadius: Radius.pill,
                      paddingHorizontal: 9,
                      paddingVertical: 3,
                    }}
                    onPress={sec.onAdd}
                  >
                    <Text style={{ color: brand.accent, fontSize: 13, fontWeight: "800" }}>+</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>

            {sec.rows.length === 0 ? (
              <Text
                style={{
                  color: semantic.secondaryLabel,
                  fontSize: 12,
                  textAlign: "center",
                  paddingVertical: Spacing.three,
                }}
              >
                No entries
              </Text>
            ) : (
              sec.rows.map((row, idx) => (
                <Pressable
                  key={row.id || `${sec.key}_${idx}`}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    paddingHorizontal: Spacing.three,
                    paddingVertical: 11,
                    backgroundColor: pressed && isLive ? semantic.surfaceElevated : "transparent",
                    borderTopWidth: idx === 0 ? 0 : 1,
                    borderTopColor: semantic.border,
                  })}
                  onPress={() => sec.onRowPress?.(row)}
                  disabled={!isLive}
                >
                  <Text
                    style={{ color: semantic.label, fontSize: 14, fontWeight: "500", flex: 1 }}
                    numberOfLines={1}
                  >
                    {row.name}
                  </Text>
                  <Text
                    selectable
                    style={{
                      color: semantic.label,
                      fontSize: 14,
                      fontWeight: "600",
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    {formatCurrency(row.amount)}
                  </Text>
                </Pressable>
              ))
            )}
          </View>
        ))}
      </ScrollView>

      {/* Add / Edit Item Modal */}
      <Modal
        visible={modalTarget !== null}
        animationType="slide"
        transparent
        onRequestClose={() => {
          if (!savingItem) setModalTarget(null);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{
            flex: 1,
            backgroundColor: "rgba(0, 0, 0, 0.65)",
            justifyContent: "flex-end",
            alignItems: "center",
          }}
        >
          <View
            style={{
              width: "100%",
              maxWidth: FormMaxWidth + 40,
              backgroundColor: semantic.modalSurface,
              borderWidth: 1,
              borderColor: semantic.border,
              borderTopLeftRadius: Radius.xl,
              borderTopRightRadius: Radius.xl,
              borderCurve: "continuous",
              maxHeight: "88%",
            }}
          >
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                padding: Spacing.three + 4,
                paddingBottom: insets.bottom + Spacing.four,
                gap: Spacing.two + 4,
              }}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ color: semantic.label, fontSize: 18, fontWeight: "700" }}>
                  {modalTarget?.kind === "portfolio"
                    ? modalTarget.item
                      ? "Edit Holding"
                      : "Add Holding"
                    : modalTarget?.item
                    ? "Edit Fixed Flow"
                    : "Add Fixed Flow"}
                </Text>
                <Pressable
                  onPress={() => {
                    if (!savingItem) setModalTarget(null);
                  }}
                >
                  <Text style={{ color: semantic.secondaryLabel, fontSize: 15, fontWeight: "600" }}>
                    Cancel
                  </Text>
                </Pressable>
              </View>

              {modalTarget?.kind === "portfolio" && modalPortfolioCats.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ flexGrow: 0 }}
                  contentContainerStyle={{ gap: Spacing.two }}
                >
                  {modalPortfolioCats.map((cat) => {
                    const active = inputCategory === cat;
                    return (
                      <Pressable
                        key={cat}
                        style={{
                          backgroundColor: active ? brand.accentTint : semantic.surface,
                          borderWidth: 1,
                          borderColor: active ? brand.accent : semantic.border,
                          borderRadius: Radius.pill,
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                        }}
                        onPress={() => setInputCategory(cat)}
                      >
                        <Text
                          style={{
                            color: active ? brand.accent : semantic.secondaryLabel,
                            fontSize: 12,
                            fontWeight: "600",
                          }}
                        >
                          {cat}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : null}

              <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
                Name
              </Text>
              <TextInput
                style={{
                  backgroundColor: semantic.surface,
                  borderWidth: 1,
                  borderColor: semantic.border,
                  borderRadius: Radius.md,
                  paddingHorizontal: 14,
                  paddingVertical: 11,
                  color: semantic.label,
                  fontSize: 15,
                }}
                placeholder="Name..."
                placeholderTextColor={semantic.secondaryLabel}
                value={inputName}
                onChangeText={setInputName}
              />

              <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
                Amount (₹)
              </Text>
              <TextInput
                style={{
                  backgroundColor: semantic.surface,
                  borderWidth: 1,
                  borderColor: semantic.border,
                  borderRadius: Radius.md,
                  paddingHorizontal: 14,
                  paddingVertical: 11,
                  color: semantic.label,
                  fontSize: 15,
                }}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={semantic.secondaryLabel}
                value={inputAmount}
                onChangeText={setInputAmount}
              />

              {itemError ? <Text style={{ color: brand.expense, fontSize: 13 }}>{itemError}</Text> : null}

              <View style={{ flexDirection: "row", gap: Spacing.three, marginTop: Spacing.one }}>
                {modalTarget?.item ? (
                  <Pressable
                    style={{
                      backgroundColor: brand.expenseTint,
                      borderWidth: 1,
                      borderColor: brand.expense,
                      borderRadius: Radius.md,
                      paddingVertical: 14,
                      paddingHorizontal: 20,
                      alignItems: "center",
                    }}
                    onPress={handleDeleteModal}
                    disabled={savingItem}
                  >
                    <Text style={{ color: brand.expense, fontSize: 15, fontWeight: "700" }}>
                      Delete
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable
                  style={{
                    flex: 1,
                    backgroundColor: brand.accent,
                    borderRadius: Radius.md,
                    paddingVertical: 14,
                    alignItems: "center",
                  }}
                  onPress={handleSaveModal}
                  disabled={savingItem}
                >
                  {savingItem ? (
                    <ActivityIndicator color={brand.onAccent} />
                  ) : (
                    <Text style={{ color: brand.onAccent, fontSize: 15, fontWeight: "800" }}>
                      Save
                    </Text>
                  )}
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Log Snapshot Modal */}
      <Modal
        visible={snapshotModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => {
          if (!savingSnapshot) setSnapshotModalOpen(false);
        }}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0, 0, 0, 0.65)",
            justifyContent: "flex-end",
            alignItems: "center",
          }}
        >
          <View
            style={{
              width: "100%",
              maxWidth: FormMaxWidth + 40,
              backgroundColor: semantic.modalSurface,
              borderWidth: 1,
              borderColor: semantic.border,
              borderTopLeftRadius: Radius.xl,
              borderTopRightRadius: Radius.xl,
              borderCurve: "continuous",
              padding: Spacing.three + 4,
              paddingBottom: insets.bottom + Spacing.four,
              gap: Spacing.three,
            }}
          >
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ color: semantic.label, fontSize: 18, fontWeight: "700" }}>
                Log Ledger Snapshot
              </Text>
              <Pressable
                onPress={() => {
                  if (!savingSnapshot) setSnapshotModalOpen(false);
                }}
              >
                <Text style={{ color: semantic.secondaryLabel, fontSize: 15, fontWeight: "600" }}>
                  Cancel
                </Text>
              </Pressable>
            </View>

            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ color: semantic.secondaryLabel, fontSize: 13, fontWeight: "600" }}>
                Snapshot Date
              </Text>
              <DatePickerField value={snapshotDate} onChange={setSnapshotDate} />
            </View>

            <View
              style={{
                backgroundColor: semantic.surface,
                borderWidth: 1,
                borderColor: semantic.border,
                borderRadius: Radius.md,
                padding: Spacing.three,
                gap: 6,
              }}
            >
              <Text style={{ color: semantic.secondaryLabel, fontSize: 12 }}>
                Net Worth & Tally to Record
              </Text>
              <Text
                style={{
                  color: (sheet.blocks.actualNetWorth ?? 0) >= 0 ? brand.income : brand.expense,
                  fontSize: 24,
                  fontWeight: "800",
                  fontVariant: ["tabular-nums"],
                }}
              >
                {formatCurrency(sheet.blocks.actualNetWorth)}
              </Text>
              <Text style={{ color: semantic.secondaryLabel, fontSize: 12 }}>
                Expected {formatCurrency(tally.expectedBalance)} · Untracked{" "}
                {formatCurrency(tally.untrackedExpense)}
              </Text>
            </View>

            {nearbySnapshot ? (
              <View
                style={{
                  backgroundColor: brand.expenseTint,
                  borderWidth: 1,
                  borderColor: brand.expense,
                  borderRadius: Radius.md,
                  padding: Spacing.three,
                }}
              >
                <Text style={{ color: semantic.label, fontSize: 12, lineHeight: 18 }}>
                  Snapshots must be at least 2 days apart (nearby:{" "}
                  {formatFriendlyDate(nearbySnapshot.timestamp)},{" "}
                  {formatCurrency(nearbySnapshot.totalNetWorth)}). Overwrite it or pick another
                  date.
                </Text>
              </View>
            ) : null}

            <Pressable
              style={{
                backgroundColor: brand.accent,
                borderRadius: Radius.md,
                paddingVertical: 14,
                alignItems: "center",
              }}
              onPress={() => handleLogSnapshot(nearbySnapshot?.id)}
              disabled={savingSnapshot}
            >
              {savingSnapshot ? (
                <ActivityIndicator color={brand.onAccent} />
              ) : (
                <Text style={{ color: brand.onAccent, fontSize: 15, fontWeight: "800" }}>
                  {nearbySnapshot?.id
                    ? `Overwrite ${formatFriendlyDate(nearbySnapshot.timestamp)}`
                    : "Save Snapshot"}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>

      {sheet.currentMonthSnapshot?.id ? (
        <EditSnapshotModal
          key={`${sheet.currentMonthSnapshot.id}-${editSnapshotOpen}`}
          visible={editSnapshotOpen}
          snapshot={sheet.currentMonthSnapshot}
          vaultKey={vaultKey}
          onClose={() => setEditSnapshotOpen(false)}
          onUpdated={(snapId, patch) => {
            setLocalPortfolioHistory((prev) =>
              prev.map((s) => (s.id === snapId ? { ...s, ...patch } : s))
            );
          }}
          onDeleted={(snapId) => {
            setLocalPortfolioHistory((prev) => prev.filter((s) => s.id !== snapId));
            setSelectedPeriodId("live");
          }}
        />
      ) : null}
    </>
  );
}
