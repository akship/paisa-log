import {
  buildCalculatorSummary,
  buildDefaultScenarioName,
  CalcMode,
  calculateCagrProjection,
  calculateEmiPrepayment,
  calculateInvestmentProjection,
  calculateSwpProjection,
  CalculatorInputSnapshot,
  formatCompactINR,
  formatDurationText,
  formatINR,
  getTotalMonths,
  SavedCalculatorScenario,
  TimeUnit,
} from "@shared/sip";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlassBackdrop } from "@/components/glass-backdrop";
import { FormMaxWidth, Radius, Spacing, useAppTheme } from "@/constants/theme";
import {
  loadLocalCalculators,
  saveLocalCalculators,
} from "@/data/local/calculator-storage";
import { useAuth } from "@/features/auth/auth-context";
import {
  ComparisonBarChart,
  ExpandableScheduleCard,
  HighlightBanner,
  ProgressBreakdownBar,
  SliderField,
  StatTileRow,
  TableColumn,
} from "@/screens/profile/calculator-primitives";
import { SavedCalculatorsSheet } from "@/screens/profile/saved-calculators-modal";

const MODE_TABS: { id: CalcMode; label: string }[] = [
  { id: "sip", label: "SIP" },
  { id: "lumpsum", label: "Lump Sum" },
  { id: "goal", label: "Goal Planner" },
  { id: "emi", label: "EMI & Prepay" },
  { id: "swp", label: "SWP" },
  { id: "cagr", label: "CAGR" },
];

export function SipCalculatorView({ onBack }: { onBack: () => void }) {
  const { user, vaultKey } = useAuth();
  const { semantic, brand, scheme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const amberColor = scheme === "dark" ? "#fbbf24" : "#d97706";

  const [mode, setMode] = useState<CalcMode>("sip");

  // Shared Horizon + Inflation
  const [timeUnit, setTimeUnit] = useState<TimeUnit>("years");
  const [duration, setDuration] = useState<number>(10);
  const [adjustInflation, setAdjustInflation] = useState<boolean>(false);
  const [inflationRate, setInflationRate] = useState<number>(6);

  // SIP / Lump Sum / Goal
  const [monthlySip, setMonthlySip] = useState<number>(10000);
  const [sipInitialCorpus, setSipInitialCorpus] = useState<number>(0);
  const [lumpSum, setLumpSum] = useState<number>(100000);
  const [goalTarget, setGoalTarget] = useState<number>(10000000);
  const [expectedReturnRate, setExpectedReturnRate] = useState<number>(12);
  const [stepUpRate, setStepUpRate] = useState<number>(10);

  // EMI & Prepayment
  const [loanAmount, setLoanAmount] = useState<number>(1000000);
  const [loanRate, setLoanRate] = useState<number>(9);
  const [extraMonthlyEmi, setExtraMonthlyEmi] = useState<number>(0);
  const [annualPrepayment, setAnnualPrepayment] = useState<number>(0);

  // SWP
  const [swpCorpus, setSwpCorpus] = useState<number>(5000000);
  const [swpWithdrawal, setSwpWithdrawal] = useState<number>(40000);

  // CAGR
  const [cagrInitial, setCagrInitial] = useState<number>(100000);
  const [cagrFinal, setCagrFinal] = useState<number>(250000);

  const [showSchedule, setShowSchedule] = useState<boolean>(false);
  const [savedSheetOpen, setSavedSheetOpen] = useState<boolean>(false);
  const [editingScenarioId, setEditingScenarioId] = useState<string | null>(null);
  const [scenarioNameInput, setScenarioNameInput] = useState<string>("");
  const [savingScenario, setSavingScenario] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<{ id: number; text: string } | null>(null);

  useEffect(() => {
    if (!savedNotice) return;
    const timer = setTimeout(() => {
      setSavedNotice(null);
    }, 10000);
    return () => clearTimeout(timer);
  }, [savedNotice]);

  const [storedState, setStoredState] = useState<{
    uid: string;
    items: SavedCalculatorScenario[];
  }>({ uid: "", items: [] });

  useEffect(() => {
    let active = true;
    if (!user || !vaultKey) return;
    loadLocalCalculators(user.uid, vaultKey).then((items) => {
      if (active) setStoredState({ uid: user.uid, items });
    });
    return () => {
      active = false;
    };
  }, [user, vaultKey]);

  const savedScenarios = useMemo(
    () => (user && vaultKey && storedState.uid === user.uid ? storedState.items : []),
    [user, vaultKey, storedState]
  );

  const editingScenario = useMemo(
    () => savedScenarios.find((s) => s.id === editingScenarioId) ?? null,
    [savedScenarios, editingScenarioId]
  );

  const currentSnapshot: CalculatorInputSnapshot = useMemo(
    () => ({
      timeUnit,
      duration,
      adjustInflation,
      inflationRate,
      monthlySip,
      sipInitialCorpus,
      lumpSum,
      goalTarget,
      expectedReturnRate,
      stepUpRate,
      loanAmount,
      loanRate,
      extraMonthlyEmi,
      annualPrepayment,
      swpCorpus,
      swpWithdrawal,
      cagrInitial,
      cagrFinal,
    }),
    [
      timeUnit,
      duration,
      adjustInflation,
      inflationRate,
      monthlySip,
      sipInitialCorpus,
      lumpSum,
      goalTarget,
      expectedReturnRate,
      stepUpRate,
      loanAmount,
      loanRate,
      extraMonthlyEmi,
      annualPrepayment,
      swpCorpus,
      swpWithdrawal,
      cagrInitial,
      cagrFinal,
    ]
  );

  const currentSummary = useMemo(
    () => buildCalculatorSummary(mode, currentSnapshot),
    [mode, currentSnapshot]
  );

  const defaultScenarioName = useMemo(
    () => buildDefaultScenarioName(mode, currentSnapshot),
    [mode, currentSnapshot]
  );

  const persistScenarios = async (nextList: SavedCalculatorScenario[], message: string) => {
    if (!user) return;
    setSavingScenario(true);
    try {
      await saveLocalCalculators(user.uid, nextList, vaultKey);
      setStoredState({
        uid: user.uid,
        items: [...nextList].sort((a, b) => b.updatedAt - a.updatedAt),
      });
      setSavedNotice({ id: Date.now(), text: message });
    } catch (err) {
      Alert.alert("Save Failed", err instanceof Error ? err.message : "Could not save calculation");
    } finally {
      setSavingScenario(false);
    }
  };

  const handleSaveAction = async (action: "create" | "update") => {
    Keyboard.dismiss();
    const resolvedName = scenarioNameInput.trim() || defaultScenarioName;
    const now = Date.now();
    if (action === "update" && editingScenario) {
      const next = savedScenarios.map((item) =>
        item.id === editingScenario.id
          ? {
              ...item,
              name: resolvedName,
              mode,
              ...currentSummary,
              inputs: currentSnapshot,
              updatedAt: now,
            }
          : item
      );
      await persistScenarios(next, `Saved updates to "${resolvedName}"`);
      return;
    }

    const newItem: SavedCalculatorScenario = {
      id: `calc_${now}_${Math.random().toString(36).slice(2, 6)}`,
      name: resolvedName,
      mode,
      ...currentSummary,
      inputs: currentSnapshot,
      createdAt: now,
      updatedAt: now,
    };
    await persistScenarios([newItem, ...savedScenarios], `Saved "${resolvedName}"`);
    setEditingScenarioId(newItem.id);
    setScenarioNameInput(resolvedName);
  };

  const handleLoadForEdit = (item: SavedCalculatorScenario) => {
    const inp = item.inputs;
    setMode(item.mode);
    setTimeUnit(inp.timeUnit);
    setDuration(inp.duration);
    setAdjustInflation(inp.adjustInflation);
    setInflationRate(inp.inflationRate);
    setMonthlySip(inp.monthlySip);
    setSipInitialCorpus(inp.sipInitialCorpus);
    setLumpSum(inp.lumpSum);
    setGoalTarget(inp.goalTarget);
    setExpectedReturnRate(inp.expectedReturnRate);
    setStepUpRate(inp.stepUpRate);
    setLoanAmount(inp.loanAmount);
    setLoanRate(inp.loanRate);
    setExtraMonthlyEmi(inp.extraMonthlyEmi);
    setAnnualPrepayment(inp.annualPrepayment);
    setSwpCorpus(inp.swpCorpus);
    setSwpWithdrawal(inp.swpWithdrawal);
    setCagrInitial(inp.cagrInitial);
    setCagrFinal(inp.cagrFinal);
    setEditingScenarioId(item.id);
    setScenarioNameInput(item.name);
    setShowSchedule(false);
    setSavedNotice(null);
    setSavedSheetOpen(false);
  };

  const handleRenameScenario = async (item: SavedCalculatorScenario, nextName: string) => {
    const next = savedScenarios.map((s) =>
      s.id === item.id ? { ...s, name: nextName, updatedAt: Date.now() } : s
    );
    if (editingScenarioId === item.id) {
      setScenarioNameInput(nextName);
    }
    await persistScenarios(next, `Renamed to "${nextName}"`);
  };

  const handleDeleteScenario = async (scenarioId: string) => {
    const next = savedScenarios.filter((s) => s.id !== scenarioId);
    if (editingScenarioId === scenarioId) {
      setEditingScenarioId(null);
      setScenarioNameInput("");
    }
    await persistScenarios(next, "Deleted saved calculation");
  };

  const handleTimeUnitChange = (nextUnit: TimeUnit) => {
    if (nextUnit === timeUnit) return;
    if (nextUnit === "months") {
      setDuration((d) => Math.max(1, Math.min(480, Math.round((d || 1) * 12))));
    } else {
      setDuration((d) => Math.max(1, Math.min(40, Math.round((d || 1) / 12) || 1)));
    }
    setTimeUnit(nextUnit);
  };

  const totalMonths = useMemo(() => getTotalMonths(duration, timeUnit), [duration, timeUnit]);
  const durationLabel = useMemo(() => formatDurationText(totalMonths), [totalMonths]);

  const investmentCalc = useMemo(() => {
    if (mode !== "sip" && mode !== "lumpsum" && mode !== "goal") return null;
    return calculateInvestmentProjection({
      mode,
      monthlySip,
      lumpSum: mode === "sip" ? sipInitialCorpus : lumpSum,
      goalTarget,
      expectedReturnRate,
      duration,
      timeUnit,
      stepUpRate,
      adjustInflation,
      inflationRate,
    });
  }, [
    mode,
    monthlySip,
    sipInitialCorpus,
    lumpSum,
    goalTarget,
    expectedReturnRate,
    duration,
    timeUnit,
    stepUpRate,
    adjustInflation,
    inflationRate,
  ]);

  const emiCalc = useMemo(() => {
    if (mode !== "emi") return null;
    return calculateEmiPrepayment({
      loanAmount,
      interestRate: loanRate,
      duration,
      timeUnit,
      extraMonthly: extraMonthlyEmi,
      annualPrepayment,
    });
  }, [mode, loanAmount, loanRate, duration, timeUnit, extraMonthlyEmi, annualPrepayment]);

  const swpCalc = useMemo(() => {
    if (mode !== "swp") return null;
    return calculateSwpProjection({
      corpus: swpCorpus,
      monthlyWithdrawal: swpWithdrawal,
      expectedReturnRate,
      duration,
      timeUnit,
      adjustInflation,
      inflationRate,
    });
  }, [mode, swpCorpus, swpWithdrawal, expectedReturnRate, duration, timeUnit, adjustInflation, inflationRate]);

  const cagrCalc = useMemo(() => {
    if (mode !== "cagr") return null;
    return calculateCagrProjection({
      initialValue: cagrInitial,
      finalValue: cagrFinal,
      duration,
      timeUnit,
    });
  }, [mode, cagrInitial, cagrFinal, duration, timeUnit]);

  const timeHorizonControl = (
    <SliderField
      label={mode === "emi" ? "Loan Tenure" : "Time Horizon"}
      value={duration}
      min={1}
      max={timeUnit === "months" ? 480 : 40}
      step={1}
      suffix={timeUnit === "months" ? " mos" : " yrs"}
      hint={timeUnit === "months" ? `= ${durationLabel}` : `= ${totalMonths} months`}
      onChange={setDuration}
      headerAction={
        <View
          style={{
            flexDirection: "row",
            backgroundColor: semantic.surfaceElevated,
            borderWidth: 1,
            borderColor: semantic.border,
            borderRadius: Radius.pill,
            padding: 2,
          }}
        >
          {(["years", "months"] as const).map((unit) => {
            const active = timeUnit === unit;
            return (
              <Pressable
                key={unit}
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 2,
                  borderRadius: Radius.pill,
                  backgroundColor: active ? brand.accent : "transparent",
                }}
                onPress={() => handleTimeUnitChange(unit)}
              >
                <Text
                  style={{
                    color: active ? brand.onAccent : semantic.secondaryLabel,
                    fontSize: 10,
                    fontWeight: "700",
                    textTransform: "uppercase",
                  }}
                >
                  {unit === "years" ? "Yrs" : "Mos"}
                </Text>
              </Pressable>
            );
          })}
        </View>
      }
    />
  );

  // Build schedule table config for the active mode
  const scheduleConfig = useMemo<{
    title: string;
    columns: TableColumn[];
    rows: Record<string, string>[];
  } | null>(() => {
    if (investmentCalc) {
      const cols: TableColumn[] = [
        {
          key: "label",
          title: investmentCalc.isMonthlySchedule ? "MONTH" : "PERIOD",
          flex: 0.8,
          align: "left",
          bold: true,
        },
        { key: "invested", title: "INVESTED", flex: 1.2 },
        { key: "returns", title: "RETURNS", flex: 1.2, color: brand.income },
        { key: "total", title: "TOTAL", flex: 1.3, bold: true },
        ...(adjustInflation
          ? [{ key: "real", title: "REAL", flex: 1.2, color: amberColor }]
          : []),
      ];
      return {
        title: `${investmentCalc.isMonthlySchedule ? "Month-by-Month" : "Year-by-Year"} Breakdown (${investmentCalc.schedule.length} ${investmentCalc.isMonthlySchedule ? "months" : "entries"})`,
        columns: cols,
        rows: investmentCalc.schedule.map((r) => ({
          label: r.label,
          invested: formatINR(r.invested),
          returns: formatINR(r.returns),
          total: formatINR(r.totalValue),
          real: formatINR(r.realValue),
        })),
      };
    }

    if (emiCalc) {
      const cols: TableColumn[] = [
        { key: "label", title: "PERIOD", flex: 0.8, align: "left", bold: true },
        { key: "principal", title: "PRINCIPAL", flex: 1.2 },
        { key: "interest", title: "INTEREST", flex: 1.2, color: brand.expense },
        ...(emiCalc.hasPrepayment
          ? [{ key: "prepaid", title: "PREPAID", flex: 1.1, color: brand.income }]
          : []),
        { key: "balance", title: "BALANCE", flex: 1.3, bold: true },
      ];
      return {
        title: `Amortization Schedule (${emiCalc.schedule.length} ${emiCalc.isMonthlySchedule ? "months" : "entries"})`,
        columns: cols,
        rows: emiCalc.schedule.map((r) => ({
          label: r.label,
          principal: formatINR(r.principalPaid),
          interest: formatINR(r.interestPaid),
          prepaid: formatINR(r.prepaid),
          balance: formatINR(r.balance),
        })),
      };
    }

    if (swpCalc) {
      return {
        title: `Withdrawal Breakdown (${swpCalc.schedule.length} ${swpCalc.isMonthlySchedule ? "months" : "entries"})`,
        columns: [
          { key: "label", title: "PERIOD", flex: 0.8, align: "left", bold: true },
          { key: "withdrawn", title: "WITHDRAWN", flex: 1.2, color: brand.accent },
          { key: "cumulative", title: "CUMULATIVE", flex: 1.3 },
          { key: "balance", title: "CLOSING", flex: 1.3, color: brand.income, bold: true },
        ],
        rows: swpCalc.schedule.map((r) => ({
          label: r.label,
          withdrawn: formatINR(r.withdrawn),
          cumulative: formatINR(r.cumulativeWithdrawn),
          balance: formatINR(r.balance),
        })),
      };
    }

    if (cagrCalc) {
      return {
        title: `Trajectory Breakdown (${cagrCalc.schedule.length} ${cagrCalc.isMonthlySchedule ? "months" : "entries"})`,
        columns: [
          { key: "label", title: "PERIOD", flex: 0.8, align: "left", bold: true },
          { key: "initial", title: "INITIAL", flex: 1.2 },
          { key: "value", title: "VALUE", flex: 1.3, bold: true },
          { key: "gain", title: "GAIN", flex: 1.2, color: cagrCalc.absoluteGain >= 0 ? brand.income : brand.expense },
        ],
        rows: cagrCalc.schedule.map((r) => ({
          label: r.label,
          initial: formatINR(r.initial),
          value: formatINR(r.value),
          gain: formatINR(r.value - r.initial),
        })),
      };
    }

    return null;
  }, [investmentCalc, emiCalc, swpCalc, cagrCalc, adjustInflation, brand, amberColor]);

  return (
    <GlassBackdrop>
      <ScrollView
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          width: "100%",
          maxWidth: FormMaxWidth,
          alignSelf: "center",
          paddingTop: insets.top + Spacing.two,
          paddingBottom: insets.bottom + Spacing.four,
          paddingHorizontal: Spacing.three,
          gap: Spacing.three,
        }}
      >
        {/* Header */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.two }}>
          <Pressable
            style={({ pressed }) => ({
              backgroundColor: pressed ? semantic.surfaceElevated : semantic.surface,
              borderWidth: 1,
              borderColor: semantic.border,
              borderRadius: Radius.pill,
              paddingHorizontal: 12,
              paddingVertical: 6,
            })}
            onPress={onBack}
          >
            <Text style={{ color: semantic.label, fontSize: 13, fontWeight: "600" }}>‹ Back</Text>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={{ color: semantic.label, fontSize: 19, fontWeight: "700" }}>
              Wealth &amp; Loan Calculators
            </Text>
            <Text style={{ color: semantic.secondaryLabel, fontSize: 11 }}>
              SIP, Goals, EMI Prepay, SWP &amp; CAGR
            </Text>
          </View>
          <Pressable
            style={({ pressed }) => ({
              backgroundColor: pressed ? semantic.surfaceElevated : brand.accentTint,
              borderWidth: 1,
              borderColor: brand.accent,
              borderRadius: Radius.pill,
              paddingHorizontal: 12,
              paddingVertical: 6,
            })}
            onPress={() => setSavedSheetOpen(true)}
          >
            <Text style={{ color: brand.accent, fontSize: 12, fontWeight: "700" }}>
              Saved ({savedScenarios.length})
            </Text>
          </Pressable>
        </View>

        {editingScenario ? (
          <View
            style={{
              backgroundColor: brand.accentTint,
              borderWidth: 1,
              borderColor: brand.accent,
              borderRadius: Radius.md,
              paddingHorizontal: 12,
              paddingVertical: 8,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: Spacing.two,
            }}
          >
            <Text style={{ color: semantic.label, fontSize: 12, fontWeight: "600", flex: 1 }} numberOfLines={1}>
              Editing: {editingScenario.name}
            </Text>
            <Pressable
              onPress={() => {
                setEditingScenarioId(null);
                setScenarioNameInput("");
              }}
              hitSlop={8}
            >
              <Text style={{ color: brand.accent, fontSize: 12, fontWeight: "700" }}>Exit</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Horizontal Scrollable Mode Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            gap: Spacing.one + 2,
            backgroundColor: semantic.surface,
            borderWidth: 1,
            borderColor: semantic.border,
            borderRadius: Radius.md,
            padding: Spacing.one,
          }}
        >
          {MODE_TABS.map((m) => {
            const active = mode === m.id;
            return (
              <Pressable
                key={m.id}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  borderRadius: Radius.sm + 1,
                  backgroundColor: active ? brand.accent : "transparent",
                }}
                onPress={() => {
                  setMode(m.id);
                  setShowSchedule(false);
                }}
              >
                <Text
                  style={{
                    color: active ? brand.onAccent : semantic.secondaryLabel,
                    fontSize: 12,
                    fontWeight: "700",
                  }}
                >
                  {m.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* ── RESULTS SUMMARY CARD ── */}
        {investmentCalc ? (
          <View
            style={{
              backgroundColor: semantic.surface,
              borderWidth: 1,
              borderColor: semantic.border,
              borderTopColor: semantic.borderTopSheen,
              borderRadius: Radius.lg,
              padding: Spacing.three,
              gap: Spacing.two + 4,
            }}
          >
            {mode === "goal" ? (
              <HighlightBanner
                eyebrow="Required Monthly SIP"
                subtitle={`To reach ${formatINR(goalTarget)} in ${durationLabel}`}
                value={formatINR(investmentCalc.requiredMonthlySip)}
                unitSuffix="/mo"
                tone="accent"
              />
            ) : null}

            <StatTileRow
              items={[
                {
                  label: adjustInflation ? "Real Invested" : "Total Invested",
                  value: formatINR(investmentCalc.effectiveInvested),
                  tone: "neutral",
                },
                {
                  label: adjustInflation ? "Real Gains" : "Est. Returns",
                  value: formatINR(investmentCalc.effectiveReturns),
                  tone: investmentCalc.effectiveReturns >= 0 ? "income" : "expense",
                },
                {
                  label: adjustInflation ? "Today's Value" : "Total Value",
                  value: formatINR(investmentCalc.effectiveValue),
                  tone: "amber",
                },
              ]}
            />

            <ProgressBreakdownBar
              leftPct={investmentCalc.investedPct}
              leftLabel={`Invested (${investmentCalc.investedPct.toFixed(0)}%)`}
              rightLabel={`Returns (${(100 - investmentCalc.investedPct).toFixed(0)}%)`}
              leftColor={brand.accent}
              rightColor={brand.income}
            />
          </View>
        ) : null}

        {emiCalc ? (
          <View
            style={{
              backgroundColor: semantic.surface,
              borderWidth: 1,
              borderColor: semantic.border,
              borderTopColor: semantic.borderTopSheen,
              borderRadius: Radius.lg,
              padding: Spacing.three,
              gap: Spacing.two + 4,
            }}
          >
            <HighlightBanner
              eyebrow="Monthly EMI"
              subtitle={
                emiCalc.hasPrepayment
                  ? `Pays off in ${formatDurationText(emiCalc.actualMonths)} (vs ${formatDurationText(emiCalc.totalMonths)})`
                  : `For ${formatDurationText(emiCalc.totalMonths)} @ ${loanRate}% p.a.`
              }
              value={formatINR(emiCalc.emi)}
              unitSuffix="/mo"
              tone="accent"
            />

            {emiCalc.hasPrepayment ? (
              <HighlightBanner
                eyebrow="Prepayment Savings"
                subtitle={
                  emiCalc.monthsSaved > 0
                    ? `${formatDurationText(emiCalc.monthsSaved)} faster payoff`
                    : "Reduced total interest outgo"
                }
                value={`${formatINR(emiCalc.interestSaved)} saved`}
                tone="income"
              />
            ) : null}

            <StatTileRow
              items={[
                { label: "Loan Principal", value: formatINR(emiCalc.principal), tone: "neutral" },
                {
                  label: "Total Interest",
                  value: formatINR(emiCalc.totalInterest),
                  strikeValue:
                    emiCalc.hasPrepayment && emiCalc.interestSaved > 0
                      ? formatINR(emiCalc.baselineInterest)
                      : undefined,
                  tone: "expense",
                },
                { label: "Total Payable", value: formatINR(emiCalc.totalPayable), tone: "amber" },
              ]}
            />

            <ProgressBreakdownBar
              leftPct={emiCalc.principalPct}
              leftLabel={`Principal (${emiCalc.principalPct.toFixed(0)}%)`}
              rightLabel={`Interest (${(100 - emiCalc.principalPct).toFixed(0)}%)`}
              leftColor={brand.accent}
              rightColor={brand.expense}
            />
          </View>
        ) : null}

        {swpCalc ? (
          <View
            style={{
              backgroundColor: semantic.surface,
              borderWidth: 1,
              borderColor: semantic.border,
              borderTopColor: semantic.borderTopSheen,
              borderRadius: Radius.lg,
              padding: Spacing.three,
              gap: Spacing.two + 4,
            }}
          >
            <HighlightBanner
              eyebrow={swpCalc.depletedMonth ? "Corpus Depletes Early" : "Corpus Sustained"}
              subtitle={
                swpCalc.depletedMonth
                  ? `Lasts ${formatDurationText(swpCalc.depletedMonth)} (${swpCalc.depletedMonth} months)`
                  : `Lasts full ${durationLabel} with ${formatINR(swpCalc.closingBalance)} left`
              }
              value={
                swpCalc.depletedMonth
                  ? formatDurationText(swpCalc.depletedMonth)
                  : formatINR(swpCalc.closingBalance)
              }
              tone={swpCalc.depletedMonth ? "expense" : "income"}
            />

            <StatTileRow
              items={[
                { label: "Starting Corpus", value: formatINR(swpCalc.startingCorpus), tone: "neutral" },
                { label: "Total Withdrawn", value: formatINR(swpCalc.totalWithdrawn), tone: "accent" },
                { label: "Closing Balance", value: formatINR(swpCalc.closingBalance), tone: "income" },
              ]}
            />
          </View>
        ) : null}

        {cagrCalc ? (
          <View
            style={{
              backgroundColor: semantic.surface,
              borderWidth: 1,
              borderColor: semantic.border,
              borderTopColor: semantic.borderTopSheen,
              borderRadius: Radius.lg,
              padding: Spacing.three,
              gap: Spacing.two + 4,
            }}
          >
            <HighlightBanner
              eyebrow="Annualized Return (CAGR)"
              subtitle={`Over ${durationLabel}`}
              value={`${cagrCalc.cagrPct >= 0 ? "+" : ""}${cagrCalc.cagrPct.toFixed(2)}%`}
              unitSuffix=" p.a."
              tone={cagrCalc.cagrPct >= 0 ? "income" : "expense"}
            />

            <StatTileRow
              items={[
                {
                  label: "Absolute Return",
                  value: `${cagrCalc.absoluteGain >= 0 ? "+" : ""}${formatINR(cagrCalc.absoluteGain)}`,
                  tone: cagrCalc.absoluteGain >= 0 ? "income" : "expense",
                },
                {
                  label: "Gain %",
                  value: `${cagrCalc.absoluteGainPct >= 0 ? "+" : ""}${cagrCalc.absoluteGainPct.toFixed(1)}%`,
                  tone: "accent",
                },
                {
                  label: "Multiplier",
                  value: `${cagrCalc.multiplier.toFixed(2)}x`,
                  tone: "amber",
                },
              ]}
            />
          </View>
        ) : null}

        {/* 1-Tap Save / Update Row with Optional Name */}
        <View
          style={{
            backgroundColor: semantic.surface,
            borderWidth: 1,
            borderColor: semantic.border,
            borderRadius: Radius.lg,
            padding: Spacing.two + 2,
            gap: Spacing.two,
          }}
        >
          <View style={{ flexDirection: "row", gap: Spacing.two, alignItems: "center" }}>
            <TextInput
              style={{
                flex: 1,
                backgroundColor: semantic.surfaceElevated,
                borderWidth: 1,
                borderColor: semantic.border,
                borderRadius: Radius.md,
                paddingHorizontal: 12,
                paddingVertical: 9,
                color: semantic.label,
                fontSize: 13,
              }}
              placeholder={defaultScenarioName}
              placeholderTextColor={semantic.secondaryLabel}
              value={scenarioNameInput}
              onChangeText={setScenarioNameInput}
              returnKeyType="done"
            />
            {editingScenario ? (
              <>
                <Pressable
                  style={{
                    backgroundColor: brand.accent,
                    borderRadius: Radius.md,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                  onPress={() => handleSaveAction("update")}
                  disabled={savingScenario}
                >
                  {savingScenario ? (
                    <ActivityIndicator size="small" color={brand.onAccent} />
                  ) : (
                    <Text style={{ color: brand.onAccent, fontSize: 13, fontWeight: "700" }}>
                      Update
                    </Text>
                  )}
                </Pressable>
                <Pressable
                  style={{
                    backgroundColor: semantic.surfaceElevated,
                    borderWidth: 1,
                    borderColor: semantic.border,
                    borderRadius: Radius.md,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                  onPress={() => handleSaveAction("create")}
                  disabled={savingScenario}
                >
                  <Text style={{ color: semantic.label, fontSize: 12, fontWeight: "700" }}>
                    + New
                  </Text>
                </Pressable>
              </>
            ) : (
              <Pressable
                style={{
                  backgroundColor: brand.accent,
                  borderRadius: Radius.md,
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  alignItems: "center",
                  justifyContent: "center",
                }}
                onPress={() => handleSaveAction("create")}
                disabled={savingScenario}
              >
                {savingScenario ? (
                  <ActivityIndicator size="small" color={brand.onAccent} />
                ) : (
                  <Text style={{ color: brand.onAccent, fontSize: 13, fontWeight: "700" }}>
                    Save
                  </Text>
                )}
              </Pressable>
            )}
          </View>

          {savedNotice ? (
            <Text style={{ color: brand.income, fontSize: 12, fontWeight: "600", textAlign: "center" }}>
              {savedNotice.text}
            </Text>
          ) : null}
        </View>

        {/* ── CONTROLS CARD ── */}
        <View
          style={{
            backgroundColor: semantic.surface,
            borderWidth: 1,
            borderColor: semantic.border,
            borderRadius: Radius.lg,
            padding: Spacing.three,
            gap: Spacing.three,
          }}
        >
          {mode === "sip" ? (
            <>
              <SliderField
                label="Monthly SIP Amount"
                value={monthlySip}
                min={500}
                max={200000}
                step={500}
                prefix="₹"
                onChange={setMonthlySip}
              />
              <SliderField
                label="Existing / Initial Corpus"
                value={sipInitialCorpus}
                min={0}
                max={10000000}
                step={25000}
                prefix="₹"
                hint="Optional existing balance compounding alongside your SIP"
                onChange={setSipInitialCorpus}
              />
              <SliderField
                label="Annual Step-Up"
                value={stepUpRate}
                min={0}
                max={30}
                step={1}
                suffix="%"
                hint="Increase your SIP automatically each year"
                onChange={setStepUpRate}
              />
              <SliderField
                label="Expected Return Rate (p.a.)"
                value={expectedReturnRate}
                min={1}
                max={30}
                step={0.5}
                suffix="%"
                allowDecimal
                onChange={setExpectedReturnRate}
              />
              {timeHorizonControl}
            </>
          ) : null}

          {mode === "lumpsum" ? (
            <>
              <SliderField
                label="One-Time Investment"
                value={lumpSum}
                min={5000}
                max={10000000}
                step={5000}
                prefix="₹"
                onChange={setLumpSum}
              />
              <SliderField
                label="Expected Return Rate (p.a.)"
                value={expectedReturnRate}
                min={1}
                max={30}
                step={0.5}
                suffix="%"
                allowDecimal
                onChange={setExpectedReturnRate}
              />
              {timeHorizonControl}
            </>
          ) : null}

          {mode === "goal" ? (
            <>
              <SliderField
                label={adjustInflation ? "Target Goal (today's value)" : "Target Corpus"}
                value={goalTarget}
                min={100000}
                max={100000000}
                step={100000}
                prefix="₹"
                onChange={setGoalTarget}
              />
              <SliderField
                label="Existing / Initial Lump Sum"
                value={lumpSum}
                min={0}
                max={5000000}
                step={10000}
                prefix="₹"
                onChange={setLumpSum}
              />
              <SliderField
                label="Expected Return Rate (p.a.)"
                value={expectedReturnRate}
                min={1}
                max={30}
                step={0.5}
                suffix="%"
                allowDecimal
                onChange={setExpectedReturnRate}
              />
              {timeHorizonControl}
            </>
          ) : null}

          {mode === "emi" ? (
            <>
              <SliderField
                label="Loan Amount"
                value={loanAmount}
                min={50000}
                max={20000000}
                step={50000}
                prefix="₹"
                onChange={setLoanAmount}
              />
              <SliderField
                label="Interest Rate (p.a.)"
                value={loanRate}
                min={1}
                max={24}
                step={0.25}
                suffix="%"
                allowDecimal
                onChange={setLoanRate}
              />
              {timeHorizonControl}

              <View
                style={{
                  borderTopWidth: 1,
                  borderTopColor: semantic.border,
                  paddingTop: Spacing.two + 4,
                  gap: Spacing.three,
                }}
              >
                <Text
                  style={{
                    color: brand.accent,
                    fontSize: 10,
                    fontWeight: "800",
                    letterSpacing: 1,
                    textTransform: "uppercase",
                  }}
                >
                  Optional Prepayments
                </Text>
                <SliderField
                  label="Extra Monthly Payment"
                  value={extraMonthlyEmi}
                  min={0}
                  max={100000}
                  step={1000}
                  prefix="₹"
                  hint="Paid directly toward principal every month"
                  onChange={setExtraMonthlyEmi}
                />
                <SliderField
                  label="Annual Lump-Sum Prepayment"
                  value={annualPrepayment}
                  min={0}
                  max={1000000}
                  step={10000}
                  prefix="₹"
                  hint="Extra payment made once every 12 months"
                  onChange={setAnnualPrepayment}
                />
              </View>
            </>
          ) : null}

          {mode === "swp" ? (
            <>
              <SliderField
                label="Starting Corpus"
                value={swpCorpus}
                min={100000}
                max={100000000}
                step={100000}
                prefix="₹"
                onChange={setSwpCorpus}
              />
              <SliderField
                label="Monthly Withdrawal"
                value={swpWithdrawal}
                min={1000}
                max={500000}
                step={1000}
                prefix="₹"
                onChange={setSwpWithdrawal}
              />
              <SliderField
                label="Expected Return Rate (p.a.)"
                value={expectedReturnRate}
                min={1}
                max={24}
                step={0.5}
                suffix="%"
                allowDecimal
                onChange={setExpectedReturnRate}
              />
              {timeHorizonControl}
            </>
          ) : null}

          {mode === "cagr" ? (
            <>
              <SliderField
                label="Initial Investment"
                value={cagrInitial}
                min={1000}
                max={10000000}
                step={5000}
                prefix="₹"
                onChange={setCagrInitial}
              />
              <SliderField
                label="Final / Current Value"
                value={cagrFinal}
                min={1000}
                max={50000000}
                step={5000}
                prefix="₹"
                onChange={setCagrFinal}
              />
              {timeHorizonControl}
            </>
          ) : null}

          {/* Inflation Toggle (SIP, Lump Sum, Goal, SWP) */}
          {mode !== "emi" && mode !== "cagr" ? (
            <View
              style={{
                borderTopWidth: 1,
                borderTopColor: semantic.border,
                paddingTop: Spacing.two + 4,
                gap: Spacing.two + 2,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: Spacing.two,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      color: semantic.label,
                      fontSize: 12,
                      fontWeight: "700",
                      textTransform: "uppercase",
                      letterSpacing: 0.5,
                    }}
                  >
                    {mode === "swp" ? "Step-Up Withdrawal for Inflation" : "Adjust for Inflation"}
                  </Text>
                  <Text style={{ color: semantic.secondaryLabel, fontSize: 11, marginTop: 2 }}>
                    {mode === "swp"
                      ? "Increase monthly withdrawal annually by inflation"
                      : "Show value in today's purchasing power"}
                  </Text>
                </View>
                <Switch
                  value={adjustInflation}
                  onValueChange={setAdjustInflation}
                  trackColor={{ false: semantic.surfaceElevated, true: brand.accent }}
                />
              </View>

              {adjustInflation ? (
                <SliderField
                  label="Assumed Inflation Rate"
                  value={inflationRate}
                  min={1}
                  max={15}
                  step={0.5}
                  suffix="%"
                  allowDecimal
                  onChange={setInflationRate}
                />
              ) : null}
            </View>
          ) : null}
        </View>

        {/* ── MODE-SPECIFIC CHART ── */}
        {investmentCalc ? (
          <ComparisonBarChart
            title={investmentCalc.isMonthlySchedule ? "Month-by-Month Growth" : "Year-by-Year Growth"}
            rightHint={adjustInflation ? `Nominal: ${formatCompactINR(investmentCalc.totalValue)}` : undefined}
            variant="stacked"
            primaryLabel={adjustInflation ? "Real Val" : "Value"}
            secondaryLabel={adjustInflation ? "Real Inv" : "Invested"}
            primaryColor={brand.income}
            secondaryColor={brand.accent}
            data={investmentCalc.schedule.map((r) => ({
              label: r.label,
              primaryValue: adjustInflation ? r.realValue : r.totalValue,
              secondaryValue: adjustInflation ? r.realInvested : r.invested,
            }))}
          />
        ) : null}

        {emiCalc ? (
          <ComparisonBarChart
            title="Remaining Loan Balance"
            rightHint={emiCalc.hasPrepayment ? "Faded bar: without prepay" : undefined}
            variant={emiCalc.hasPrepayment ? "dual" : "single"}
            primaryLabel="Balance"
            secondaryLabel={emiCalc.hasPrepayment ? "No Prepay" : undefined}
            primaryColor={brand.accent}
            secondaryColor={brand.expense}
            data={emiCalc.schedule.map((r) => ({
              label: r.label,
              primaryValue: r.balance,
              secondaryValue: emiCalc.hasPrepayment ? r.baselineBalance : undefined,
            }))}
          />
        ) : null}

        {swpCalc ? (
          <ComparisonBarChart
            title="Corpus Balance vs. Withdrawn"
            variant="dual"
            primaryLabel="Balance"
            secondaryLabel="Withdrawn"
            primaryColor={brand.income}
            secondaryColor={brand.accent}
            data={swpCalc.schedule.map((r) => ({
              label: r.label,
              primaryValue: r.balance,
              secondaryValue: r.cumulativeWithdrawn,
            }))}
          />
        ) : null}

        {cagrCalc ? (
          <ComparisonBarChart
            title="Compounded Growth Curve"
            variant="dual"
            primaryLabel="Value"
            secondaryLabel="Initial"
            primaryColor={brand.income}
            secondaryColor={brand.accent}
            data={cagrCalc.schedule.map((r) => ({
              label: r.label,
              primaryValue: r.value,
              secondaryValue: r.initial,
            }))}
          />
        ) : null}

        {/* ── SCHEDULE TABLE ── */}
        {scheduleConfig ? (
          <ExpandableScheduleCard
            title={scheduleConfig.title}
            isOpen={showSchedule}
            onToggle={() => setShowSchedule((s) => !s)}
            columns={scheduleConfig.columns}
            rows={scheduleConfig.rows}
          />
        ) : null}
      </ScrollView>

      <SavedCalculatorsSheet
        visible={savedSheetOpen}
        scenarios={savedScenarios}
        saving={savingScenario}
        notice={savedNotice}
        onClose={() => setSavedSheetOpen(false)}
        onLoadForEdit={handleLoadForEdit}
        onRename={handleRenameScenario}
        onDelete={handleDeleteScenario}
      />
    </GlassBackdrop>
  );
}
