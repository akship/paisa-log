import React, { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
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
import { GlassBackdrop } from "@/components/glass-backdrop";
import { ProfileAvatarButton } from "@/components/profile-button";
import {
  BottomTabInset,
  FormMaxWidth,
  Radius,
  Spacing,
  useAppTheme,
} from "@/constants/theme";
import {
  deleteTransaction,
  updateTransaction,
} from "@/data/repositories/transaction-repository";
import { sortCategoriesByUsage } from "@shared/calculations";
import { BASE_EXPENSE_CATEGORIES, BASE_INCOME_CATEGORIES } from "@/domain/constants";
import { Transaction, TransactionType } from "@/domain/models";
import { useAuth } from "@/features/auth/auth-context";
import { useTransactions } from "@/features/transactions/transactions-context";
import { MonthlySummary } from "@/screens/recent/monthly-summary";
import { formatFriendlyDate, getCategoryEmoji } from "@/utils/formatters";

export function RecentScreen() {
  const { preferences, vaultKey } = useAuth();
  const {
    transactions,
    hasMoreOlder,
    loadingOlder,
    refreshing,
    loadOlderTransactions,
    forceRefreshTransactions,
    upsertLocalTransaction,
    removeLocalTransaction,
    recordActivity,
  } = useTransactions();
  const { semantic, brand, scheme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<Transaction>>(null);

  const [activeView, setActiveView] = useState<"entries" | "summary">("entries");
  const [visibleCount, setVisibleCount] = useState(15);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | TransactionType>("all");

  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editType, setEditType] = useState<TransactionType>("expense");
  const [editAmount, setEditAmount] = useState("");
  const [selectedEditCategory, setEditCategory] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editDate, setEditDate] = useState<Date>(() => new Date());
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const visibleTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const isFiltering = q.length > 0 || typeFilter !== "all";
    const pool = isFiltering ? transactions : transactions.slice(0, visibleCount);
    return pool.filter((tx) => {
      if (typeFilter !== "all" && tx.type !== typeFilter) return false;
      if (!q) return true;
      return (
        tx.description.toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q) ||
        String(tx.amount).includes(q)
      );
    });
  }, [transactions, visibleCount, searchQuery, typeFilter]);

  const canLoadMore = visibleCount < transactions.length || hasMoreOlder;

  const handleLoadOlder = async () => {
    const nextCount = visibleCount + 15;
    setVisibleCount(nextCount);
    if (nextCount > transactions.length && hasMoreOlder) {
      await loadOlderTransactions();
    }
  };

  const sortedCategories = useMemo(() => {
    const base =
      editType === "expense"
        ? preferences?.enabledExpenseCategories ?? [...BASE_EXPENSE_CATEGORIES]
        : preferences?.enabledIncomeCategories ?? [...BASE_INCOME_CATEGORIES];
    const sorted = sortCategoriesByUsage(base, preferences?.categoryUsage?.[editType]);
    if (editingTx && editingTx.type === editType && editingTx.category && !sorted.includes(editingTx.category)) {
      return [editingTx.category, ...sorted];
    }
    return sorted;
  }, [editType, preferences, editingTx]);

  const editCategory = useMemo(
    () =>
      sortedCategories.length > 0 && !sortedCategories.includes(selectedEditCategory)
        ? sortedCategories[0]
        : selectedEditCategory,
    [sortedCategories, selectedEditCategory]
  );

  const openEditModal = (tx: Transaction) => {
    setEditingTx(tx);
    setEditType(tx.type);
    setEditAmount(String(tx.amount));
    setEditCategory(tx.category);
    setEditDescription(tx.description);
    setEditDate(tx.timestamp);
    setEditError(null);
  };

  const closeEditModal = () => {
    if (saving) return;
    setEditingTx(null);
    setEditError(null);
  };

  const confirmDelete = (tx: Transaction) => {
    if (!tx.id) return;
    Alert.alert(
      "Delete Entry",
      `"${tx.description || tx.category}" (₹${tx.amount.toLocaleString("en-IN")})`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteTransaction(tx.id!);
              removeLocalTransaction(tx.id!);
              recordActivity({
                action: "Removed",
                type: tx.type,
                amount: tx.amount,
                category: tx.category,
                description: tx.description || tx.category,
                txDateIso: tx.timestamp.toISOString(),
              });
              if (editingTx?.id === tx.id) {
                setEditingTx(null);
              }
            } catch (err) {
              Alert.alert(
                "Delete Failed",
                err instanceof Error ? err.message : "Could not delete entry"
              );
            }
          },
        },
      ]
    );
  };

  const handleSaveEdit = async () => {
    if (!editingTx?.id) return;
    const numericAmount = Number(editAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setEditError("Enter a valid positive amount");
      return;
    }

    setSaving(true);
    setEditError(null);
    try {
      const cleanDesc = editDescription.trim() || editCategory;
      await updateTransaction(
        editingTx.id,
        {
          type: editType,
          amount: numericAmount,
          category: editCategory,
          description: cleanDesc,
          timestamp: editDate,
        },
        vaultKey
      );
      upsertLocalTransaction({
        ...editingTx,
        type: editType,
        amount: numericAmount,
        category: editCategory,
        description: cleanDesc,
        timestamp: editDate,
      });
      recordActivity({
        action: "Edited",
        type: editType,
        amount: numericAmount,
        category: editCategory,
        description: cleanDesc,
        txDateIso: editDate.toISOString(),
      });
      setEditingTx(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Failed to update entry");
    } finally {
      setSaving(false);
    }
  };

  const viewTitles = {
    entries: "Recent Entries",
    summary: "Summary",
  };

  const sharedHeader = (
    <View style={{ gap: Spacing.two }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          paddingVertical: Spacing.one,
          gap: Spacing.two,
        }}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ color: semantic.label, fontSize: 22, fontWeight: "700" }}>
            {viewTitles[activeView]}
          </Text>
          <Text style={{ color: semantic.secondaryLabel, fontSize: 12, marginTop: 2 }}>
            {activeView === "entries"
              ? "Tap an entry to edit or long-press to delete"
              : "Income, spending, and Day-to-Day vs Fixed"}
          </Text>
        </View>
        <ProfileAvatarButton />
      </View>

      <View
        style={{
          flexDirection: "row",
          backgroundColor: semantic.surface,
          borderWidth: 1,
          borderColor: semantic.border,
          borderRadius: Radius.md,
          borderCurve: "continuous",
          padding: Spacing.one,
        }}
      >
        {(
          [
            { key: "entries", label: "Entries" },
            { key: "summary", label: "Summary" },
          ] as const
        ).map((tab) => {
          const active = activeView === tab.key;
          return (
            <Pressable
              key={tab.key}
              style={{
                flex: 1,
                paddingVertical: 8,
                borderRadius: Radius.sm + 1,
                borderCurve: "continuous",
                alignItems: "center",
                backgroundColor: active ? brand.accent : "transparent",
              }}
              onPress={() => setActiveView(tab.key)}
            >
              <Text
                style={{
                  color: active ? brand.onAccent : semantic.secondaryLabel,
                  fontSize: 13,
                  fontWeight: "700",
                }}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  if (activeView === "summary") {
    return (
      <GlassBackdrop>
        <MonthlySummary header={sharedHeader} />
      </GlassBackdrop>
    );
  }

  return (
    <GlassBackdrop>
      <FlatList
        ref={listRef}
        data={visibleTransactions}
        keyExtractor={(item) => item.id ?? String(item.timestamp.getTime())}
        refreshing={refreshing}
        onRefresh={forceRefreshTransactions}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          width: "100%",
          maxWidth: FormMaxWidth,
          alignSelf: "center",
          paddingTop: insets.top + Spacing.two,
          paddingBottom: insets.bottom + BottomTabInset + Spacing.six,
          paddingHorizontal: Spacing.three,
          gap: Spacing.two + 2,
        }}
        ListHeaderComponent={
          <View style={{ gap: Spacing.two }}>
            {sharedHeader}
            <View style={{ gap: Spacing.two }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  backgroundColor: semantic.surface,
                  borderWidth: 1,
                  borderColor: semantic.border,
                  borderTopColor: semantic.borderTopSheen,
                  borderRadius: Radius.md,
                  borderCurve: "continuous",
                  paddingHorizontal: 14,
                }}
              >
                <TextInput
                  style={{
                    flex: 1,
                    paddingVertical: 10,
                    color: semantic.label,
                    fontSize: 14,
                  }}
                  placeholder="Search notes, categories, or amount..."
                  placeholderTextColor={semantic.secondaryLabel}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  returnKeyType="search"
                />
                {searchQuery.length > 0 ? (
                  <Pressable
                    onPress={() => setSearchQuery("")}
                    hitSlop={8}
                    style={{ paddingLeft: Spacing.two }}
                  >
                    <Text style={{ color: semantic.secondaryLabel, fontSize: 14, fontWeight: "700" }}>
                      ✕
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              <View style={{ flexDirection: "row", gap: Spacing.two }}>
                {(["all", "expense", "income"] as const).map((f) => {
                  const active = typeFilter === f;
                  return (
                    <Pressable
                      key={f}
                      style={{
                        backgroundColor: active ? brand.accentTint : semantic.surface,
                        borderWidth: 1,
                        borderColor: active ? brand.accent : semantic.border,
                        borderRadius: Radius.pill,
                        paddingHorizontal: 12,
                        paddingVertical: 5,
                      }}
                      onPress={() => setTypeFilter(f)}
                    >
                      <Text
                        style={{
                          color: active ? brand.accent : semantic.secondaryLabel,
                          fontSize: 12,
                          fontWeight: "600",
                          textTransform: "capitalize",
                        }}
                      >
                        {f}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        }
        ListEmptyComponent={
          <Text
            style={{
              color: semantic.secondaryLabel,
              textAlign: "center",
              marginTop: Spacing.six,
              fontSize: 14,
            }}
          >
            No entries yet. Add your first one!
          </Text>
        }
        ListFooterComponent={
          visibleTransactions.length > 0 && !searchQuery.trim() && typeFilter === "all" ? (
            <View style={{ paddingTop: Spacing.two, alignItems: "center" }}>
              {canLoadMore ? (
                <Pressable
                  style={({ pressed }) => ({
                    width: "100%",
                    backgroundColor: pressed ? semantic.surfaceElevated : semantic.surface,
                    borderWidth: 1,
                    borderColor: semantic.border,
                    borderRadius: Radius.md,
                    borderCurve: "continuous",
                    paddingVertical: 12,
                    alignItems: "center",
                  })}
                  onPress={handleLoadOlder}
                  disabled={loadingOlder}
                >
                  {loadingOlder ? (
                    <ActivityIndicator color={brand.accent} />
                  ) : (
                    <Text style={{ color: brand.accent, fontSize: 14, fontWeight: "700" }}>
                      Load Older Entries
                    </Text>
                  )}
                </Pressable>
              ) : (
                <Text style={{ color: semantic.secondaryLabel, fontSize: 12 }}>
                  Showing all {visibleTransactions.length} entries
                </Text>
              )}
            </View>
          ) : undefined
        }
        renderItem={({ item }) => {
          const isExpense = item.type === "expense";
          return (
            <Pressable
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
                gap: Spacing.three,
              })}
              onPress={() => openEditModal(item)}
              onLongPress={() => confirmDelete(item)}
            >
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: Radius.md,
                  borderCurve: "continuous",
                  backgroundColor: isExpense ? brand.expenseTint : brand.incomeTint,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ fontSize: 18 }}>{getCategoryEmoji(item.category)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  selectable
                  style={{ color: semantic.label, fontSize: 15, fontWeight: "600" }}
                  numberOfLines={1}
                >
                  {item.description || item.category}
                </Text>
                <Text style={{ color: semantic.secondaryLabel, fontSize: 12, marginTop: 3 }}>
                  {item.category} · {formatFriendlyDate(item.timestamp)}
                </Text>
              </View>
              <Text
                selectable
                style={{
                  fontSize: 16,
                  fontWeight: "700",
                  fontVariant: ["tabular-nums"],
                  color: isExpense ? brand.expense : brand.income,
                }}
              >
                {isExpense ? "-" : "+"}₹{item.amount.toLocaleString("en-IN")}
              </Text>
            </Pressable>
          );
        }}
      />

      {visibleTransactions.length > 6 ? (
        <View
          style={{
            position: "absolute",
            right: Spacing.three,
            bottom: insets.bottom + BottomTabInset + Spacing.two,
            gap: 8,
          }}
        >
          <Pressable
            style={({ pressed }) => ({
              width: 38,
              height: 38,
              borderRadius: Radius.pill,
              backgroundColor:
                scheme === "dark" ? "rgba(22, 24, 30, 0.78)" : "rgba(255, 255, 255, 0.88)",
              borderWidth: 1,
              borderColor: semantic.border,
              borderTopColor: semantic.borderTopSheen,
              alignItems: "center",
              justifyContent: "center",
              opacity: pressed ? 0.75 : 1,
              transform: [{ scale: pressed ? 0.94 : 1 }],
            })}
            onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
            accessibilityLabel="Scroll to top"
          >
            <Text style={{ color: semantic.label, fontSize: 13, fontWeight: "700" }}>▲</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => ({
              width: 38,
              height: 38,
              borderRadius: Radius.pill,
              backgroundColor:
                scheme === "dark" ? "rgba(22, 24, 30, 0.78)" : "rgba(255, 255, 255, 0.88)",
              borderWidth: 1,
              borderColor: semantic.border,
              borderTopColor: semantic.borderTopSheen,
              alignItems: "center",
              justifyContent: "center",
              opacity: pressed ? 0.75 : 1,
              transform: [{ scale: pressed ? 0.94 : 1 }],
            })}
            onPress={() => listRef.current?.scrollToEnd({ animated: true })}
            accessibilityLabel="Scroll to bottom"
          >
            <Text style={{ color: semantic.label, fontSize: 13, fontWeight: "700" }}>▼</Text>
          </Pressable>
        </View>
      ) : null}

      <Modal
        visible={editingTx !== null}
        animationType="slide"
        transparent
        onRequestClose={closeEditModal}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{
            flex: 1,
            backgroundColor: "rgba(0, 0, 0, 0.6)",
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
                  Edit Entry
                </Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.three }}>
                  <DatePickerField value={editDate} onChange={setEditDate} />
                  <Pressable onPress={closeEditModal} disabled={saving}>
                    <Text style={{ color: semantic.secondaryLabel, fontSize: 15, fontWeight: "600" }}>
                      Cancel
                    </Text>
                  </Pressable>
                </View>
              </View>

              <View
                style={{
                  flexDirection: "row",
                  backgroundColor: semantic.surface,
                  borderRadius: Radius.md,
                  borderCurve: "continuous",
                  padding: Spacing.one,
                }}
              >
                <Pressable
                  style={{
                    flex: 1,
                    paddingVertical: 9,
                    borderRadius: Radius.sm + 1,
                    borderCurve: "continuous",
                    alignItems: "center",
                    backgroundColor: editType === "expense" ? brand.expense : "transparent",
                  }}
                  onPress={() => setEditType("expense")}
                >
                  <Text
                    style={{
                      color: editType === "expense" ? brand.onTint : semantic.secondaryLabel,
                      fontSize: 14,
                      fontWeight: "700",
                    }}
                  >
                    Expense
                  </Text>
                </Pressable>
                <Pressable
                  style={{
                    flex: 1,
                    paddingVertical: 9,
                    borderRadius: Radius.sm + 1,
                    borderCurve: "continuous",
                    alignItems: "center",
                    backgroundColor: editType === "income" ? brand.income : "transparent",
                  }}
                  onPress={() => setEditType("income")}
                >
                  <Text
                    style={{
                      color: editType === "income" ? brand.onTint : semantic.secondaryLabel,
                      fontSize: 14,
                      fontWeight: "700",
                    }}
                  >
                    Income
                  </Text>
                </Pressable>
              </View>

              <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
                Amount (₹)
              </Text>
              <TextInput
                style={{
                  backgroundColor: semantic.surface,
                  borderWidth: 1,
                  borderColor: semantic.border,
                  borderRadius: Radius.md,
                  borderCurve: "continuous",
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  color: semantic.label,
                  fontSize: 15,
                }}
                keyboardType="decimal-pad"
                value={editAmount}
                onChangeText={setEditAmount}
                placeholder="0"
                placeholderTextColor={semantic.secondaryLabel}
              />

              <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
                Category
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ flexGrow: 0 }}
                contentContainerStyle={{
                  gap: Spacing.two,
                  alignItems: "center",
                  paddingVertical: Spacing.half,
                }}
              >
                {sortedCategories.map((cat) => {
                  const selected = cat === editCategory;
                  return (
                    <Pressable
                      key={cat}
                      style={{
                        backgroundColor: selected ? brand.accentTint : semantic.surface,
                        borderWidth: 1,
                        borderColor: selected ? brand.accent : semantic.border,
                        borderRadius: Radius.pill,
                        paddingHorizontal: 14,
                        paddingVertical: Spacing.two,
                      }}
                      onPress={() => setEditCategory(cat)}
                    >
                      <Text
                        style={{
                          color: selected ? brand.accent : semantic.secondaryLabel,
                          fontSize: 13,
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
                Note
              </Text>
              <TextInput
                style={{
                  backgroundColor: semantic.surface,
                  borderWidth: 1,
                  borderColor: semantic.border,
                  borderRadius: Radius.md,
                  borderCurve: "continuous",
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  color: semantic.label,
                  fontSize: 15,
                }}
                value={editDescription}
                onChangeText={setEditDescription}
                placeholder="Add a note..."
                placeholderTextColor={semantic.secondaryLabel}
              />

              {editError ? (
                <Text style={{ color: brand.expense, fontSize: 13 }}>{editError}</Text>
              ) : null}

              <View style={{ flexDirection: "row", gap: Spacing.three, marginTop: Spacing.two }}>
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
                    justifyContent: "center",
                  }}
                  onPress={() => editingTx && confirmDelete(editingTx)}
                  disabled={saving}
                >
                  <Text style={{ color: brand.expense, fontSize: 15, fontWeight: "700" }}>
                    Delete
                  </Text>
                </Pressable>
                <Pressable
                  style={{
                    flex: 1,
                    backgroundColor: brand.accent,
                    borderRadius: Radius.md,
                    borderCurve: "continuous",
                    paddingVertical: 14,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                  onPress={handleSaveEdit}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator color={brand.onAccent} />
                  ) : (
                    <Text style={{ color: brand.onAccent, fontSize: 15, fontWeight: "800" }}>
                      Save Changes
                    </Text>
                  )}
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </GlassBackdrop>
  );
}
