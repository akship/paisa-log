import { aggregateMonthlyStats } from "@shared/calculations";
import {
  buildSnapshotPeriods,
  classifyExpenses,
  filterTransactionsInWindow,
} from "@shared/tally";
import React, { useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BottomTabInset, FormMaxWidth, Radius, Spacing, useAppTheme } from "@/constants/theme";
import { useAuth } from "@/features/auth/auth-context";
import { usePortfolio } from "@/features/portfolio/portfolio-context";
import { useTransactions } from "@/features/transactions/transactions-context";
import { getCategoryEmoji } from "@/utils/formatters";

interface MonthlySummaryProps {
  header: React.ReactNode;
}

export function MonthlySummary({ header }: MonthlySummaryProps) {
  const { user } = useAuth();
  const {
    transactions: cachedTransactions,
    refreshing: txRefreshing,
    ensureRangeCovered,
    forceRefreshTransactions,
  } = useTransactions();
  const {
    portfolioHistory: history,
    refreshing: portRefreshing,
    ensurePortfolioLoaded,
    refreshPortfolio,
  } = usePortfolio();
  const { semantic, brand } = useAppTheme();
  const insets = useSafeAreaInsets();

  const now = new Date();
  const currentMonthYear = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const [mode, setMode] = useState<"period" | "month">("period");
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [selectedPeriodId, setSelectedPeriodId] = useState("live");
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    ensurePortfolioLoaded().catch(() => {});
  }, [user, ensurePortfolioLoaded]);

  const handleRefreshAll = () => {
    refreshPortfolio();
    forceRefreshTransactions();
  };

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

  const minWindowDate = useMemo(() => {
    const [yr, mo] = currentMonthYear.split("-").map(Number);
    const startOfCurrentMonth = new Date(yr, mo - 1, 1, 0, 0, 0, 0);
    if (validHistory.length === 0) return startOfCurrentMonth;
    let earliest = startOfCurrentMonth.getTime();
    for (const s of validHistory) {
      const t = s.timestamp.getTime();
      if (t < earliest) earliest = t;
    }
    const d = new Date(earliest);
    return new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0);
  }, [validHistory, currentMonthYear]);

  useEffect(() => {
    if (!user) return;
    if (mode === "month" || periods.length === 0) {
      ensureRangeCovered(new Date(year, month, 1, 0, 0, 0, 0)).catch(() => {});
      return;
    }
    ensureRangeCovered(minWindowDate).catch(() => {});
  }, [user, mode, periods.length, year, month, minWindowDate, ensureRangeCovered]);

  const shiftMonth = (delta: number) => {
    const next = new Date(year, month + delta, 1);
    setYear(next.getFullYear());
    setMonth(next.getMonth());
  };

  const monthLabel = new Date(year, month, 1).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });

  const activeTransactions = useMemo(() => {
    if (mode === "month" || !activePeriod) {
      const monthStartMs = new Date(year, month, 1, 0, 0, 0, 0).getTime();
      const monthEndMs = new Date(year, month + 1, 0, 23, 59, 59, 999).getTime();
      return filterTransactionsInWindow(cachedTransactions, monthStartMs, monthEndMs, true);
    }
    return filterTransactionsInWindow(
      cachedTransactions,
      activePeriod.windowStartMs,
      activePeriod.windowEndMs,
      activePeriod.windowStartInclusive
    );
  }, [mode, activePeriod, year, month, cachedTransactions]);

  const stats = useMemo(() => aggregateMonthlyStats(activeTransactions), [activeTransactions]);
  const classification = useMemo(
    () => classifyExpenses(activeTransactions),
    [activeTransactions]
  );

  const memoBreakdownByCategory = useMemo(() => {
    const map = new Map<string, { memo: string; amount: number }[]>();
    const grouped = new Map<string, Map<string, number>>();
    for (const tx of activeTransactions) {
      if (tx.decryptionFailed || tx.type !== "expense") continue;
      let memoMap = grouped.get(tx.category);
      if (!memoMap) {
        memoMap = new Map<string, number>();
        grouped.set(tx.category, memoMap);
      }
      const memo = tx.description?.trim() || "General";
      memoMap.set(memo, (memoMap.get(memo) ?? 0) + tx.amount);
    }
    for (const [cat, memoMap] of grouped.entries()) {
      map.set(
        cat,
        Array.from(memoMap.entries())
          .map(([memo, amount]) => ({ memo, amount }))
          .sort((a, b) => b.amount - a.amount)
      );
    }
    return map;
  }, [activeTransactions]);

  const usingPeriodMode = mode === "period" && periods.length > 0;

  return (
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

      {/* Period vs Month Switcher */}
      {periods.length > 0 ? (
        <View style={{ flexDirection: "row", gap: Spacing.two }}>
          {(
            [
              { key: "period", label: "Snapshot Period" },
              { key: "month", label: "Calendar Month" },
            ] as const
          ).map((m) => {
            const active = mode === m.key;
            return (
              <Pressable
                key={m.key}
                style={{
                  flex: 1,
                  backgroundColor: active ? brand.accentTint : semantic.surface,
                  borderWidth: 1,
                  borderColor: active ? brand.accent : semantic.border,
                  borderRadius: Radius.pill,
                  paddingVertical: 7,
                  alignItems: "center",
                }}
                onPress={() => setMode(m.key)}
              >
                <Text
                  style={{
                    color: active ? brand.accent : semantic.secondaryLabel,
                    fontSize: 12,
                    fontWeight: "700",
                  }}
                >
                  {m.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {/* Period Selector OR Month Switcher */}
      {usingPeriodMode ? (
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
      ) : (
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            backgroundColor: semantic.surface,
            borderWidth: 1,
            borderColor: semantic.border,
            borderRadius: Radius.lg,
            borderCurve: "continuous",
            padding: Spacing.two,
          }}
        >
          <Pressable
            style={{
              backgroundColor: semantic.surfaceElevated,
              borderRadius: Radius.md,
              paddingHorizontal: 14,
              paddingVertical: 6,
            }}
            onPress={() => shiftMonth(-1)}
          >
            <Text style={{ color: semantic.label, fontSize: 16, fontWeight: "700" }}>‹</Text>
          </Pressable>
          <View style={{ alignItems: "center" }}>
            <Text style={{ color: semantic.label, fontSize: 15, fontWeight: "700" }}>
              {monthLabel}
            </Text>
            <Text style={{ color: semantic.secondaryLabel, fontSize: 11 }}>
              {stats.count} {stats.count === 1 ? "entry" : "entries"}
            </Text>
          </View>
          <Pressable
            style={{
              backgroundColor: semantic.surfaceElevated,
              borderRadius: Radius.md,
              paddingHorizontal: 14,
              paddingVertical: 6,
            }}
            onPress={() => shiftMonth(1)}
          >
            <Text style={{ color: semantic.label, fontSize: 16, fontWeight: "700" }}>›</Text>
          </Pressable>
        </View>
      )}

      {/* Net Balance Card */}
      <View
        style={{
          backgroundColor: semantic.surface,
          borderWidth: 1,
          borderColor: semantic.border,
          borderRadius: Radius.lg,
          borderCurve: "continuous",
          padding: Spacing.three,
          gap: Spacing.one,
        }}
      >
        <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
          {usingPeriodMode && activePeriod ? activePeriod.label : "Net Cashflow"} ({stats.count}{" "}
          {stats.count === 1 ? "entry" : "entries"})
        </Text>
        <Text
          selectable
          style={{
            color: stats.net >= 0 ? brand.income : brand.expense,
            fontSize: 30,
            fontWeight: "800",
            fontVariant: ["tabular-nums"],
          }}
        >
          {stats.net < 0 ? "-" : "+"}₹{Math.abs(stats.net).toLocaleString("en-IN")}
        </Text>
        {stats.savingsRate !== null ? (
          <Text style={{ color: semantic.secondaryLabel, fontSize: 12 }}>
            Savings rate: {stats.savingsRate}%
          </Text>
        ) : null}
      </View>

      {/* Income & Expense Split */}
      <View style={{ flexDirection: "row", gap: Spacing.two + 2 }}>
        <View
          style={{
            flex: 1,
            backgroundColor: semantic.surface,
            borderWidth: 1,
            borderColor: semantic.border,
            borderRadius: Radius.lg,
            borderCurve: "continuous",
            padding: Spacing.three,
            gap: Spacing.one,
          }}
        >
          <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
            Income
          </Text>
          <Text
            selectable
            style={{
              color: brand.income,
              fontSize: 19,
              fontWeight: "700",
              fontVariant: ["tabular-nums"],
            }}
          >
            +₹{stats.income.toLocaleString("en-IN")}
          </Text>
        </View>

        <View
          style={{
            flex: 1,
            backgroundColor: semantic.surface,
            borderWidth: 1,
            borderColor: semantic.border,
            borderRadius: Radius.lg,
            borderCurve: "continuous",
            padding: Spacing.three,
            gap: Spacing.one,
          }}
        >
          <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
            Expense
          </Text>
          <Text
            selectable
            style={{
              color: brand.expense,
              fontSize: 19,
              fontWeight: "700",
              fontVariant: ["tabular-nums"],
            }}
          >
            -₹{stats.expense.toLocaleString("en-IN")}
          </Text>
        </View>
      </View>

      {/* Day-to-Day vs Fixed Classification */}
      <View
        style={{
          backgroundColor: semantic.surface,
          borderWidth: 1,
          borderColor: semantic.border,
          borderTopColor: semantic.borderTopSheen,
          borderRadius: Radius.lg,
          borderCurve: "continuous",
          padding: Spacing.three,
          gap: Spacing.two + 2,
        }}
      >
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <View style={{ gap: 2 }}>
            <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
              Day-to-Day
            </Text>
            <Text
              selectable
              style={{
                color: brand.expense,
                fontSize: 16,
                fontWeight: "700",
                fontVariant: ["tabular-nums"],
              }}
            >
              ₹{classification.dayToDay.toLocaleString("en-IN")}
            </Text>
          </View>
          <View style={{ alignItems: "flex-end", gap: 2 }}>
            <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
              Fixed (Bills & EMIs)
            </Text>
            <Text
              selectable
              style={{
                color: brand.accent,
                fontSize: 16,
                fontWeight: "700",
                fontVariant: ["tabular-nums"],
              }}
            >
              ₹{classification.fixed.toLocaleString("en-IN")}
            </Text>
          </View>
        </View>

        {classification.total > 0 ? (
          <View
            style={{
              height: 6,
              borderRadius: Radius.pill,
              backgroundColor: semantic.surfaceElevated,
              flexDirection: "row",
              overflow: "hidden",
            }}
          >
            <View
              style={{
                flex: Math.max(0.05, classification.dayToDay),
                backgroundColor: brand.expense,
              }}
            />
            <View
              style={{
                flex: Math.max(0.05, classification.fixed),
                backgroundColor: brand.accent,
              }}
            />
          </View>
        ) : null}
      </View>

      {/* Top Spending Categories */}
      <View
        style={{
          backgroundColor: semantic.surface,
          borderWidth: 1,
          borderColor: semantic.border,
          borderRadius: Radius.lg,
          borderCurve: "continuous",
          padding: Spacing.three,
          gap: Spacing.three,
        }}
      >
        <Text style={{ color: semantic.label, fontSize: 15, fontWeight: "700" }}>
          Spending by Category
        </Text>

        {stats.breakdown.length === 0 ? (
          <Text style={{ color: semantic.secondaryLabel, fontSize: 13 }}>
            No expenses recorded for this {usingPeriodMode ? "period" : "month"}.
          </Text>
        ) : (
          <View style={{ gap: Spacing.two + 4 }}>
            {stats.breakdown.map((item) => {
              const isExpanded = expandedCategory === item.category;
              const memos = isExpanded
                ? memoBreakdownByCategory.get(item.category) ?? []
                : [];
              return (
                <Pressable
                  key={item.category}
                  style={{ gap: 6 }}
                  onPress={() =>
                    setExpandedCategory(isExpanded ? null : item.category)
                  }
                >
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <Text style={{ color: semantic.label, fontSize: 13, fontWeight: "600" }}>
                      {getCategoryEmoji(item.category)} {item.category}{" "}
                      <Text style={{ color: semantic.secondaryLabel, fontSize: 11 }}>
                        {isExpanded ? "▾" : "▸"}
                      </Text>
                    </Text>
                    <Text
                      selectable
                      style={{
                        color: semantic.label,
                        fontSize: 13,
                        fontWeight: "700",
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      ₹{item.amount.toLocaleString("en-IN")} ({item.pct}%)
                    </Text>
                  </View>
                  <View
                    style={{
                      height: 6,
                      borderRadius: Radius.pill,
                      backgroundColor: semantic.surfaceElevated,
                      overflow: "hidden",
                    }}
                  >
                    <View
                      style={{
                        height: "100%",
                        width: `${Math.max(4, item.pct)}%`,
                        borderRadius: Radius.pill,
                        backgroundColor: brand.expense,
                      }}
                    />
                  </View>
                  {isExpanded && memos.length > 0 ? (
                    <View
                      style={{
                        marginTop: 4,
                        paddingLeft: Spacing.three,
                        borderLeftWidth: 2,
                        borderLeftColor: semantic.border,
                        gap: 4,
                      }}
                    >
                      {memos.slice(0, 8).map((m) => (
                        <View
                          key={m.memo}
                          style={{
                            flexDirection: "row",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <Text
                            style={{ color: semantic.secondaryLabel, fontSize: 12, flex: 1 }}
                            numberOfLines={1}
                          >
                            {m.memo}
                          </Text>
                          <Text
                            selectable
                            style={{
                              color: semantic.secondaryLabel,
                              fontSize: 12,
                              fontWeight: "600",
                              fontVariant: ["tabular-nums"],
                            }}
                          >
                            ₹{m.amount.toLocaleString("en-IN")}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </ScrollView>
  );
}
