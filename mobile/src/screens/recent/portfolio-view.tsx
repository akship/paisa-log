import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DatePickerField } from "@/components/date-picker-sheet";
import { calculatePortfolioTotals } from "@shared/calculations";
import { BottomTabInset, FormMaxWidth, Radius, Spacing, useAppTheme } from "@/constants/theme";
import {
  addPortfolioItem,
  deletePortfolioItem,
  deletePortfolioSnapshot,
  savePortfolioSnapshot,
  subscribeToPortfolio,
  subscribeToPortfolioHistory,
  updatePortfolioItem,
  updatePortfolioSnapshot,
} from "@/data/repositories/portfolio-repository";
import { BASE_PORTFOLIO_CATEGORIES } from "@/domain/constants";
import {
  PortfolioCategoryGroup,
  PortfolioItem,
  PortfolioSnapshot,
  PortfolioSnapshotItem,
} from "@/domain/models";
import { useAuth } from "@/features/auth/auth-context";
import { formatFriendlyDate } from "@/utils/formatters";

const GROUPS: { key: PortfolioCategoryGroup; label: string; emoji: string }[] = [
  { key: "LIQUID", label: "Liquid", emoji: "💧" },
  { key: "INVESTMENTS", label: "Investments", emoji: "📈" },
  { key: "RECEIVABLES", label: "Assets", emoji: "🏠" },
  { key: "LIABILITIES", label: "Liabilities", emoji: "💳" },
];

interface PortfolioViewProps {
  header: React.ReactNode;
}

export function PortfolioView({ header }: PortfolioViewProps) {
  const { user, preferences, vaultKey } = useAuth();
  const { semantic, brand } = useAppTheme();
  const insets = useSafeAreaInsets();

  const [items, setItems] = useState<PortfolioItem[]>([]);
  const [history, setHistory] = useState<PortfolioSnapshot[]>([]);
  const [snapshotModalOpen, setSnapshotModalOpen] = useState(false);
  const [snapshotDate, setSnapshotDate] = useState<Date>(() => new Date());
  const [savingSnapshot, setSavingSnapshot] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PortfolioItem | null>(null);
  const [group, setGroup] = useState<PortfolioCategoryGroup>("LIQUID");
  const [selectedCategory, setCategory] = useState<string>(BASE_PORTFOLIO_CATEGORIES.LIQUID[0]);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    const unsubItems = subscribeToPortfolio(user.uid, vaultKey, setItems);
    const unsubHistory = subscribeToPortfolioHistory(user.uid, vaultKey, setHistory);
    return () => {
      unsubItems();
      unsubHistory();
    };
  }, [user, vaultKey]);

  const groupCategories = useMemo(() => {
    const map = preferences?.portfolioCategories ?? BASE_PORTFOLIO_CATEGORIES;
    return map[group] ?? BASE_PORTFOLIO_CATEGORIES[group];
  }, [preferences, group]);

  const category = useMemo(
    () =>
      groupCategories.length > 0 && !groupCategories.includes(selectedCategory)
        ? groupCategories[0]
        : selectedCategory,
    [groupCategories, selectedCategory]
  );

  const totals = useMemo(() => calculatePortfolioTotals(items), [items]);

  const groupTotalMap: Record<PortfolioCategoryGroup, number> = {
    LIQUID: totals.liquid,
    INVESTMENTS: totals.investments,
    RECEIVABLES: totals.receivables,
    LIABILITIES: totals.liabilities,
  };

  const openAdd = () => {
    setEditingItem(null);
    setGroup("LIQUID");
    setCategory((preferences?.portfolioCategories ?? BASE_PORTFOLIO_CATEGORIES).LIQUID[0]);
    setName("");
    setAmount("");
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (item: PortfolioItem) => {
    setEditingItem(item);
    setGroup(item.categoryGroup);
    setCategory(item.category);
    setName(item.name);
    setAmount(String(item.amount));
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!user) return;
    const numericAmount = Number(amount);
    if (!name.trim()) {
      setError("Enter an item name");
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      setError("Enter a valid amount");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (editingItem?.id) {
        await updatePortfolioItem(
          editingItem.id,
          {
            name: name.trim(),
            categoryGroup: group,
            category,
            amount: numericAmount,
          },
          vaultKey
        );
      } else {
        await addPortfolioItem(
          {
            user_id: user.uid,
            name: name.trim(),
            categoryGroup: group,
            category,
            amount: numericAmount,
            timestamp: new Date(),
          },
          vaultKey
        );
      }
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save portfolio item");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (item: PortfolioItem) => {
    if (!item.id) return;
    Alert.alert("Delete Portfolio Item", `Delete "${item.name}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deletePortfolioItem(item.id!);
            setModalOpen(false);
          } catch (err) {
            Alert.alert("Delete Failed", err instanceof Error ? err.message : "Could not delete");
          }
        },
      },
    ]);
  };

  const nearbySnapshot = useMemo(() => {
    const targetMs = new Date(
      snapshotDate.getFullYear(),
      snapshotDate.getMonth(),
      snapshotDate.getDate(),
      23,
      59,
      59
    ).getTime();
    const minGapMs = 2 * 86_400_000;
    return (
      history.find((s) => Math.abs(s.timestamp.getTime() - targetMs) < minGapMs) ?? null
    );
  }, [history, snapshotDate]);

  const buildSnapshotPayload = () => {
    const groupedItems: Record<string, PortfolioSnapshotItem[]> = {
      LIQUID: [],
      INVESTMENTS: [],
      RECEIVABLES: [],
      LIABILITIES: [],
    };
    for (const item of items) {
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

    return {
      monthYear,
      endOfDay,
      groupedItems,
    };
  };

  const handleLogSnapshot = async (overwriteId?: string) => {
    if (!user) return;
    setSavingSnapshot(true);
    try {
      const { monthYear, endOfDay, groupedItems } = buildSnapshotPayload();
      if (overwriteId) {
        await updatePortfolioSnapshot(
          overwriteId,
          {
            monthYear,
            totalNetWorth: totals.totalNetWorth,
            liquid: totals.liquid,
            investments: totals.investments,
            receivables: totals.receivables,
            liabilities: totals.liabilities,
            items: groupedItems,
            timestamp: endOfDay,
          },
          vaultKey
        );
      } else {
        await savePortfolioSnapshot(
          {
            user_id: user.uid,
            monthYear,
            totalNetWorth: totals.totalNetWorth,
            liquid: totals.liquid,
            investments: totals.investments,
            receivables: totals.receivables,
            liabilities: totals.liabilities,
            items: groupedItems,
            timestamp: endOfDay,
          },
          vaultKey
        );
      }
      setSnapshotModalOpen(false);
      Alert.alert(
        overwriteId ? "Snapshot Updated" : "Snapshot Logged",
        `Saved ${monthYear} net worth snapshot.`
      );
    } catch (err) {
      Alert.alert("Snapshot Failed", err instanceof Error ? err.message : "Could not save snapshot");
    } finally {
      setSavingSnapshot(false);
    }
  };

  const confirmDeleteSnapshot = (snap: PortfolioSnapshot) => {
    if (!snap.id) return;
    Alert.alert("Delete Snapshot", `Delete ${snap.monthYear} snapshot?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          deletePortfolioSnapshot(snap.id!).catch((err) =>
            Alert.alert("Delete Failed", err instanceof Error ? err.message : "Could not delete")
          );
        },
      },
    ]);
  };

  return (
    <>
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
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

        {/* Net Worth Card */}
        <View
          style={{
            backgroundColor: semantic.surface,
            borderWidth: 1,
            borderColor: semantic.border,
            borderRadius: Radius.lg,
            borderCurve: "continuous",
            padding: Spacing.three,
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <View style={{ gap: 4 }}>
            <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
              Total Net Worth
            </Text>
            <Text
              selectable
              style={{
                color: totals.totalNetWorth >= 0 ? brand.income : brand.expense,
                fontSize: 28,
                fontWeight: "800",
                fontVariant: ["tabular-nums"],
              }}
            >
              {totals.totalNetWorth < 0 ? "-" : ""}₹
              {Math.abs(totals.totalNetWorth).toLocaleString("en-IN")}
            </Text>
          </View>
          <View style={{ flexDirection: "row", gap: Spacing.two }}>
            <Pressable
              style={{
                backgroundColor: semantic.surfaceElevated,
                borderWidth: 1,
                borderColor: semantic.border,
                borderRadius: Radius.pill,
                paddingHorizontal: 12,
                paddingVertical: 9,
              }}
              onPress={() => {
                setSnapshotDate(new Date());
                setSnapshotModalOpen(true);
              }}
            >
              <Text style={{ color: semantic.label, fontSize: 12, fontWeight: "700" }}>
                📸 Log
              </Text>
            </Pressable>
            <Pressable
              style={{
                backgroundColor: brand.accent,
                borderRadius: Radius.pill,
                paddingHorizontal: 14,
                paddingVertical: 9,
              }}
              onPress={openAdd}
            >
              <Text style={{ color: brand.onAccent, fontSize: 13, fontWeight: "700" }}>
                + Add
              </Text>
            </Pressable>
          </View>
        </View>

        {/* 4 Group Totals */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: Spacing.two }}>
          {GROUPS.map((g) => {
            const isLiability = g.key === "LIABILITIES";
            return (
              <View
                key={g.key}
                style={{
                  width: "48.5%",
                  backgroundColor: semantic.surface,
                  borderWidth: 1,
                  borderColor: semantic.border,
                  borderRadius: Radius.lg,
                  borderCurve: "continuous",
                  padding: Spacing.three,
                  gap: 4,
                }}
              >
                <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
                  {g.emoji} {g.label}
                </Text>
                <Text
                  selectable
                  style={{
                    color: isLiability ? brand.expense : semantic.label,
                    fontSize: 16,
                    fontWeight: "700",
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  ₹{groupTotalMap[g.key].toLocaleString("en-IN")}
                </Text>
              </View>
            );
          })}
        </View>

        {/* Items List */}
        <View style={{ gap: Spacing.two }}>
          <Text style={{ color: semantic.label, fontSize: 15, fontWeight: "700" }}>
            Holdings ({items.length})
          </Text>
          {items.length === 0 ? (
            <Text style={{ color: semantic.secondaryLabel, fontSize: 13 }}>
              No portfolio items yet. Tap + Add to track an asset or liability.
            </Text>
          ) : (
            items.map((item) => {
              const isLiability = item.categoryGroup === "LIABILITIES";
              return (
                <Pressable
                  key={item.id}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    backgroundColor: pressed ? semantic.surfaceElevated : semantic.surface,
                    borderWidth: 1,
                    borderColor: semantic.border,
                    borderRadius: Radius.lg,
                    borderCurve: "continuous",
                    paddingHorizontal: Spacing.three,
                    paddingVertical: 13,
                    gap: Spacing.two,
                  })}
                  onPress={() => openEdit(item)}
                  onLongPress={() => confirmDelete(item)}
                >
                  <View style={{ flex: 1 }}>
                    <Text
                      selectable
                      style={{ color: semantic.label, fontSize: 15, fontWeight: "600" }}
                      numberOfLines={1}
                    >
                      {item.name}
                    </Text>
                    <Text style={{ color: semantic.secondaryLabel, fontSize: 12, marginTop: 2 }}>
                      {item.category} · {item.categoryGroup}
                    </Text>
                  </View>
                  <Text
                    selectable
                    style={{
                      color: isLiability ? brand.expense : brand.income,
                      fontSize: 15,
                      fontWeight: "700",
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    {isLiability ? "-" : ""}₹{item.amount.toLocaleString("en-IN")}
                  </Text>
                </Pressable>
              );
            })
          )}
        </View>

        {/* Snapshot History */}
        <View style={{ gap: Spacing.two }}>
          <Text style={{ color: semantic.label, fontSize: 15, fontWeight: "700" }}>
            Snapshot History ({history.length})
          </Text>
          {history.length === 0 ? (
            <Text style={{ color: semantic.secondaryLabel, fontSize: 13 }}>
              No snapshots logged yet. Tap 📸 Log to record your monthly net worth.
            </Text>
          ) : (
            history.map((snap) => (
              <Pressable
                key={snap.id}
                style={({ pressed }) => ({
                  backgroundColor: pressed ? semantic.surfaceElevated : semantic.surface,
                  borderWidth: 1,
                  borderColor: semantic.border,
                  borderRadius: Radius.lg,
                  borderCurve: "continuous",
                  paddingHorizontal: Spacing.three,
                  paddingVertical: 13,
                  gap: 4,
                })}
                onLongPress={() => confirmDeleteSnapshot(snap)}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={{ color: semantic.label, fontSize: 14, fontWeight: "700" }}>
                    {snap.monthYear} · {formatFriendlyDate(snap.timestamp)}
                  </Text>
                  <Text
                    selectable
                    style={{
                      color: snap.totalNetWorth >= 0 ? brand.income : brand.expense,
                      fontSize: 15,
                      fontWeight: "700",
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    ₹{snap.totalNetWorth.toLocaleString("en-IN")}
                  </Text>
                </View>
                <Text style={{ color: semantic.secondaryLabel, fontSize: 11 }}>
                  Liquid ₹{snap.liquid.toLocaleString("en-IN")} · Inv ₹
                  {snap.investments.toLocaleString("en-IN")} · Liab ₹
                  {snap.liabilities.toLocaleString("en-IN")}
                </Text>
                {snap.ledgerSummary ? (
                  <Text style={{ color: semantic.secondaryLabel, fontSize: 11 }}>
                    {snap.ledgerSummary.increaseInBalance !== null
                      ? `Δ Balance ${snap.ledgerSummary.increaseInBalance >= 0 ? "+" : "-"}₹${Math.abs(snap.ledgerSummary.increaseInBalance).toLocaleString("en-IN")}`
                      : "Ledger attached"}
                    {snap.ledgerSummary.untrackedExpense !== null
                      ? ` · Untracked ₹${snap.ledgerSummary.untrackedExpense.toLocaleString("en-IN")}`
                      : ""}
                  </Text>
                ) : null}
              </Pressable>
            ))
          )}
        </View>
      </ScrollView>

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
                Log Net Worth Snapshot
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
                Net Worth to Record
              </Text>
              <Text
                style={{
                  color: totals.totalNetWorth >= 0 ? brand.income : brand.expense,
                  fontSize: 24,
                  fontWeight: "800",
                  fontVariant: ["tabular-nums"],
                }}
              >
                ₹{totals.totalNetWorth.toLocaleString("en-IN")}
              </Text>
              <Text style={{ color: semantic.secondaryLabel, fontSize: 12 }}>
                Liquid ₹{totals.liquid.toLocaleString("en-IN")} · Inv ₹
                {totals.investments.toLocaleString("en-IN")} · Assets ₹
                {totals.receivables.toLocaleString("en-IN")} · Liab ₹
                {totals.liabilities.toLocaleString("en-IN")}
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
                  {formatFriendlyDate(nearbySnapshot.timestamp)}, ₹
                  {nearbySnapshot.totalNetWorth.toLocaleString("en-IN")}). Overwrite it or pick
                  another date.
                </Text>
              </View>
            ) : null}

            <View style={{ flexDirection: "row", gap: Spacing.two }}>
              {nearbySnapshot?.id ? (
                <Pressable
                  style={{
                    flex: 1,
                    backgroundColor: brand.accent,
                    borderRadius: Radius.md,
                    borderCurve: "continuous",
                    paddingVertical: 14,
                    alignItems: "center",
                  }}
                  onPress={() => handleLogSnapshot(nearbySnapshot.id)}
                  disabled={savingSnapshot}
                >
                  {savingSnapshot ? (
                    <ActivityIndicator color={brand.onAccent} />
                  ) : (
                    <Text style={{ color: brand.onAccent, fontSize: 15, fontWeight: "800" }}>
                      Overwrite {formatFriendlyDate(nearbySnapshot.timestamp)}
                    </Text>
                  )}
                </Pressable>
              ) : (
                <Pressable
                  style={{
                    flex: 1,
                    backgroundColor: brand.accent,
                    borderRadius: Radius.md,
                    borderCurve: "continuous",
                    paddingVertical: 14,
                    alignItems: "center",
                  }}
                  onPress={() => handleLogSnapshot()}
                  disabled={savingSnapshot}
                >
                  {savingSnapshot ? (
                    <ActivityIndicator color={brand.onAccent} />
                  ) : (
                    <Text style={{ color: brand.onAccent, fontSize: 15, fontWeight: "800" }}>
                      Save Snapshot
                    </Text>
                  )}
                </Pressable>
              )}
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={modalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => {
          if (!saving) setModalOpen(false);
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
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <Text style={{ color: semantic.label, fontSize: 18, fontWeight: "700" }}>
                  {editingItem ? "Edit Holding" : "Add Holding"}
                </Text>
                <Pressable
                  onPress={() => {
                    if (!saving) setModalOpen(false);
                  }}
                >
                  <Text style={{ color: semantic.secondaryLabel, fontSize: 15, fontWeight: "600" }}>
                    Cancel
                  </Text>
                </Pressable>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ flexGrow: 0 }}
                contentContainerStyle={{ gap: Spacing.two }}
              >
                {GROUPS.map((g) => {
                  const active = group === g.key;
                  return (
                    <Pressable
                      key={g.key}
                      style={{
                        backgroundColor: active ? brand.accentTint : semantic.surface,
                        borderWidth: 1,
                        borderColor: active ? brand.accent : semantic.border,
                        borderRadius: Radius.pill,
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                      }}
                      onPress={() => setGroup(g.key)}
                    >
                      <Text
                        style={{
                          color: active ? brand.accent : semantic.secondaryLabel,
                          fontSize: 12,
                          fontWeight: "700",
                        }}
                      >
                        {g.emoji} {g.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
                Category
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ flexGrow: 0 }}
                contentContainerStyle={{ gap: Spacing.two }}
              >
                {groupCategories.map((cat) => {
                  const active = category === cat;
                  return (
                    <Pressable
                      key={cat}
                      style={{
                        backgroundColor: active ? brand.accentTint : semantic.surface,
                        borderWidth: 1,
                        borderColor: active ? brand.accent : semantic.border,
                        borderRadius: Radius.pill,
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                      }}
                      onPress={() => setCategory(cat)}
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

              <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
                Name
              </Text>
              <TextInput
                style={{
                  backgroundColor: semantic.surface,
                  borderWidth: 1,
                  borderColor: semantic.border,
                  borderRadius: Radius.md,
                  borderCurve: "continuous",
                  paddingHorizontal: 14,
                  paddingVertical: 11,
                  color: semantic.label,
                  fontSize: 15,
                }}
                placeholder="e.g. HDFC Savings, Nifty 50 SIP..."
                placeholderTextColor={semantic.secondaryLabel}
                value={name}
                onChangeText={setName}
              />

              <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
                Current Value (₹)
              </Text>
              <TextInput
                style={{
                  backgroundColor: semantic.surface,
                  borderWidth: 1,
                  borderColor: semantic.border,
                  borderRadius: Radius.md,
                  borderCurve: "continuous",
                  paddingHorizontal: 14,
                  paddingVertical: 11,
                  color: semantic.label,
                  fontSize: 15,
                }}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={semantic.secondaryLabel}
                value={amount}
                onChangeText={setAmount}
              />

              {error ? <Text style={{ color: brand.expense, fontSize: 13 }}>{error}</Text> : null}

              <View style={{ flexDirection: "row", gap: Spacing.three, marginTop: Spacing.one }}>
                {editingItem ? (
                  <Pressable
                    style={{
                      backgroundColor: brand.expenseTint,
                      borderWidth: 1,
                      borderColor: brand.expense,
                      borderRadius: Radius.md,
                      borderCurve: "continuous",
                      paddingVertical: 14,
                      paddingHorizontal: 20,
                      alignItems: "center",
                    }}
                    onPress={() => confirmDelete(editingItem)}
                    disabled={saving}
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
                    borderCurve: "continuous",
                    paddingVertical: 14,
                    alignItems: "center",
                  }}
                  onPress={handleSave}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator color={brand.onAccent} />
                  ) : (
                    <Text style={{ color: brand.onAccent, fontSize: 15, fontWeight: "800" }}>
                      {editingItem ? "Save Changes" : "Add Holding"}
                    </Text>
                  )}
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}
