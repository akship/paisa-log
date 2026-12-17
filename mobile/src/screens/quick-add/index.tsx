import { sortCategoriesByUsage } from "@shared/calculations";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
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
  addTransaction,
  checkDuplicateTransaction,
} from "@/data/repositories/transaction-repository";
import { BASE_EXPENSE_CATEGORIES, BASE_INCOME_CATEGORIES } from "@/domain/constants";
import { TransactionType } from "@/domain/models";
import { useAuth } from "@/features/auth/auth-context";
import { useTransactions } from "@/features/transactions/transactions-context";
import { formatFriendlyDate, getCategoryEmoji } from "@/utils/formatters";

function sanitizeAmountInput(text: string): string {
  const cleaned = text.replace(/[^0-9.]/g, "");
  const firstDot = cleaned.indexOf(".");
  if (firstDot === -1) {
    return cleaned.slice(0, 10);
  }
  const intPart = cleaned.slice(0, firstDot).slice(0, 8);
  const decPart = cleaned.slice(firstDot + 1).replace(/\./g, "").slice(0, 2);
  return `${intPart}.${decPart}`;
}

export function QuickAddScreen() {
  const { user, preferences, vaultKey } = useAuth();
  const {
    memos,
    activityLog,
    upsertLocalTransaction,
    hasDuplicateForDay,
    recordActivity,
    clearActivityLog,
  } = useTransactions();
  const { semantic, brand } = useAppTheme();
  const insets = useSafeAreaInsets();
  const amountInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const [type, setType] = useState<TransactionType>("expense");
  const [amountStr, setAmountStr] = useState("");
  const [selectedCategory, setCategory] = useState<string>(BASE_EXPENSE_CATEGORIES[0]);
  const [description, setDescription] = useState("");
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ text: string; isError?: boolean } | null>(null);

  useEffect(() => {
    if (!statusMsg) return;
    const timer = setTimeout(() => {
      setStatusMsg(null);
    }, 10000);
    return () => clearTimeout(timer);
  }, [statusMsg]);

  const sortedCategories = useMemo(() => {
    const base =
      type === "expense"
        ? preferences?.enabledExpenseCategories ?? [...BASE_EXPENSE_CATEGORIES]
        : preferences?.enabledIncomeCategories ?? [...BASE_INCOME_CATEGORIES];
    return sortCategoriesByUsage(base, preferences?.categoryUsage?.[type]);
  }, [type, preferences]);

  const category = useMemo(
    () =>
      sortedCategories.length > 0 && !sortedCategories.includes(selectedCategory)
        ? sortedCategories[0]
        : selectedCategory,
    [sortedCategories, selectedCategory]
  );

  const memoSuggestions = useMemo(() => {
    const query = description.trim().toLowerCase();
    const byCategory = memos.filter(
      (m) =>
        m.type === type &&
        m.cat === category &&
        (!query || m.desc.toLowerCase().includes(query))
    );
    if (byCategory.length > 0 || !query) {
      return byCategory.slice(0, 8);
    }
    return memos
      .filter((m) => m.type === type && m.desc.toLowerCase().includes(query))
      .slice(0, 8);
  }, [memos, type, category, description]);

  const handleAmountChange = (text: string) => {
    setStatusMsg(null);
    setAmountStr(sanitizeAmountInput(text));
  };

  const commitSave = async (numericAmount: number, finalDesc: string) => {
    if (!user || !vaultKey) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const id = await addTransaction(
        {
          user_id: user.uid,
          type,
          amount: numericAmount,
          category,
          description: finalDesc,
          timestamp: selectedDate,
        },
        vaultKey
      );
      upsertLocalTransaction({
        id,
        user_id: user.uid,
        type,
        amount: numericAmount,
        category,
        description: finalDesc,
        timestamp: selectedDate,
      });
      setAmountStr("");
      setDescription("");
      setStatusMsg({ text: `Saved ₹${numericAmount.toLocaleString("en-IN")} · ${category}` });
      recordActivity({
        action: "Added",
        type,
        amount: numericAmount,
        category,
        description: finalDesc,
        txDateIso: selectedDate.toISOString(),
      });
    } catch (err) {
      setStatusMsg({
        text: err instanceof Error ? err.message : "Failed to save entry",
        isError: true,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (!user || !vaultKey) return;
    const numericAmount = Number(amountStr);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setStatusMsg({ text: "Enter a valid amount", isError: true });
      return;
    }

    const finalDesc = description.trim() || category;
    setSaving(true);
    setStatusMsg(null);

    try {
      const cachedDuplicate = hasDuplicateForDay(
        numericAmount,
        selectedDate,
        category,
        finalDesc
      );
      const isDuplicate =
        cachedDuplicate !== null
          ? cachedDuplicate
          : await checkDuplicateTransaction(
              user.uid,
              numericAmount,
              selectedDate,
              category,
              finalDesc,
              vaultKey
            );

      if (isDuplicate) {
        setSaving(false);
        Alert.alert(
          "Duplicate Entry?",
          `You already logged ₹${numericAmount.toLocaleString("en-IN")} for "${finalDesc}" (${category}) on this date.`,
          [
            { text: "Cancel", style: "cancel" },
            {
              text: "Add Anyway",
              onPress: () => {
                commitSave(numericAmount, finalDesc);
              },
            },
          ]
        );
        return;
      }

      await commitSave(numericAmount, finalDesc);
    } catch (err) {
      setStatusMsg({
        text: err instanceof Error ? err.message : "Failed to save entry",
        isError: true,
      });
      setSaving(false);
    }
  };

  const isExpense = type === "expense";

  return (
    <GlassBackdrop>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <View
          style={{
            flex: 1,
            alignItems: "center",
            paddingTop: insets.top + Spacing.one,
            paddingBottom: insets.bottom + BottomTabInset,
            paddingHorizontal: Spacing.three,
          }}
        >
          <View
            style={{
              flex: 1,
              width: "100%",
              maxWidth: FormMaxWidth,
              gap: Spacing.two,
            }}
          >
            {/* Top bar: Brand + Date Picker + Profile */}
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                paddingVertical: Spacing.half,
              }}
            >
              <Text
                style={{
                  color: semantic.label,
                  fontSize: 18,
                  fontWeight: "800",
                  letterSpacing: -0.3,
                }}
              >
                Paisa Log
              </Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.two }}>
                <DatePickerField value={selectedDate} onChange={setSelectedDate} />
                <ProfileAvatarButton />
              </View>
            </View>

            {/* Expense / Income Segmented Control */}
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
              <Pressable
                style={{
                  flex: 1,
                  paddingVertical: Spacing.two + 2,
                  borderRadius: Radius.sm + 1,
                  borderCurve: "continuous",
                  alignItems: "center",
                  backgroundColor: isExpense ? brand.expense : "transparent",
                }}
                onPress={() => setType("expense")}
              >
                <Text
                  style={{
                    color: isExpense ? brand.onTint : semantic.secondaryLabel,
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
                  paddingVertical: Spacing.two + 2,
                  borderRadius: Radius.sm + 1,
                  borderCurve: "continuous",
                  alignItems: "center",
                  backgroundColor: !isExpense ? brand.income : "transparent",
                }}
                onPress={() => setType("income")}
              >
                <Text
                  style={{
                    color: !isExpense ? brand.onTint : semantic.secondaryLabel,
                    fontSize: 14,
                    fontWeight: "700",
                  }}
                >
                  Income
                </Text>
              </Pressable>
            </View>

            {/* Hero Amount Input (Uses Phone's Native Decimal Numpad) */}
            <Pressable
              onPress={() => amountInputRef.current?.focus()}
              style={{
                backgroundColor: semantic.surface,
                borderWidth: 1,
                borderColor: semantic.border,
                borderTopColor: semantic.borderTopSheen,
                borderRadius: Radius.lg,
                borderCurve: "continuous",
                paddingVertical: Spacing.two,
                paddingHorizontal: Spacing.three,
                alignItems: "center",
                justifyContent: "center",
                gap: Spacing.one,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: Spacing.one + 2,
                }}
              >
                <Text
                  style={{
                    color: isExpense ? brand.expense : brand.income,
                    fontSize: 28,
                    fontWeight: "700",
                  }}
                >
                  ₹
                </Text>
                <TextInput
                  ref={amountInputRef}
                  style={{
                    color: semantic.label,
                    fontSize: 44,
                    fontWeight: "800",
                    fontVariant: ["tabular-nums"],
                    minWidth: 90,
                    textAlign: "center",
                    paddingVertical: 0,
                  }}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  placeholderTextColor={semantic.secondaryLabel}
                  value={amountStr}
                  onChangeText={handleAmountChange}
                  returnKeyType="next"
                />
              </View>

              <View style={{ height: 18, width: "100%", justifyContent: "center" }}>
                {statusMsg ? (
                  <Text
                    style={{
                      width: "100%",
                      color: statusMsg.isError ? brand.expense : semantic.secondaryLabel,
                      fontSize: 12,
                      fontWeight: "600",
                      textAlign: statusMsg.isError ? "center" : "right",
                    }}
                    numberOfLines={1}
                  >
                    {statusMsg.text}
                  </Text>
                ) : null}
              </View>
            </Pressable>

            {/* Category Chips (Single Horizontal Row) */}
            <View style={{ gap: Spacing.two }}>
              <Text
                style={{
                  color: semantic.secondaryLabel,
                  fontSize: 11,
                  fontWeight: "700",
                  letterSpacing: 1,
                  textTransform: "uppercase",
                }}
              >
                Category
              </Text>
              <ScrollView
                horizontal
                keyboardShouldPersistTaps="handled"
                showsHorizontalScrollIndicator={false}
                style={{ flexGrow: 0 }}
                contentContainerStyle={{ gap: Spacing.two, paddingVertical: Spacing.half }}
              >
                {sortedCategories.map((cat) => {
                  const selected = cat === category;
                  return (
                    <Pressable
                      key={cat}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                        backgroundColor: selected ? brand.accentTint : semantic.surface,
                        borderWidth: 1,
                        borderColor: selected ? brand.accent : semantic.border,
                        borderRadius: Radius.pill,
                        paddingHorizontal: 13,
                        paddingVertical: 8,
                      }}
                      onPress={() => setCategory(cat)}
                    >
                      <Text style={{ fontSize: 13 }}>{getCategoryEmoji(cat)}</Text>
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
            </View>

            {/* Note Input & Category-Specific Suggestions */}
            <View style={{ gap: Spacing.two }}>
              <Text
                style={{
                  color: semantic.secondaryLabel,
                  fontSize: 11,
                  fontWeight: "700",
                  letterSpacing: 1,
                  textTransform: "uppercase",
                }}
              >
                Note
              </Text>
              <TextInput
                style={{
                  backgroundColor: semantic.surface,
                  borderWidth: 1,
                  borderColor: semantic.border,
                  borderTopColor: semantic.borderTopSheen,
                  borderRadius: Radius.md,
                  borderCurve: "continuous",
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  color: semantic.label,
                  fontSize: 15,
                }}
                placeholder={`Add a note for ${category}...`}
                placeholderTextColor={semantic.secondaryLabel}
                value={description}
                onChangeText={setDescription}
                returnKeyType="done"
              />
              <View style={{ height: 34, justifyContent: "center" }}>
                {memoSuggestions.length > 0 ? (
                  <ScrollView
                    horizontal
                    keyboardShouldPersistTaps="handled"
                    showsHorizontalScrollIndicator={false}
                    style={{ flexGrow: 0 }}
                    contentContainerStyle={{ gap: Spacing.two, alignItems: "center" }}
                  >
                    {memoSuggestions.map((m) => (
                      <Pressable
                        key={`${m.desc}_${m.cat}`}
                        style={({ pressed }) => ({
                          backgroundColor: pressed ? semantic.surfaceElevated : semantic.surface,
                          borderWidth: 1,
                          borderColor: semantic.border,
                          borderRadius: Radius.pill,
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                        })}
                        onPress={() => {
                          setDescription(m.desc);
                          if (sortedCategories.includes(m.cat)) {
                            setCategory(m.cat);
                          }
                        }}
                      >
                        <Text style={{ color: semantic.label, fontSize: 12, fontWeight: "500" }}>
                          {m.desc}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                ) : null}
              </View>
            </View>

            {/* Primary Save CTA */}
            <Pressable
              style={({ pressed }) => ({
                borderRadius: Radius.lg,
                borderCurve: "continuous",
                paddingVertical: 14,
                alignItems: "center",
                backgroundColor: isExpense ? brand.accent : brand.income,
                opacity: pressed ? 0.88 : 1,
                transform: [{ scale: pressed ? 0.99 : 1 }],
              })}
              onPress={() => {
                Keyboard.dismiss();
                handleSave();
              }}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color={brand.onAccent} />
              ) : (
                <Text style={{ color: brand.onAccent, fontSize: 16, fontWeight: "800" }}>
                  {isExpense ? "Add Expense" : "Add Income"}
                </Text>
              )}
            </Pressable>

            {/* Local Recent Activity Log */}
            <View style={{ flex: 1, minHeight: 120, gap: Spacing.one + 2, marginTop: Spacing.half }}>
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    color: semantic.secondaryLabel,
                    fontSize: 11,
                    fontWeight: "700",
                    letterSpacing: 1,
                    textTransform: "uppercase",
                  }}
                >
                  Recent Activity
                </Text>
                {activityLog.length > 0 ? (
                  <Pressable onPress={clearActivityLog} hitSlop={8}>
                    <Text style={{ color: semantic.secondaryLabel, fontSize: 11, fontWeight: "600" }}>
                      Clear
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <FlatList
                data={activityLog}
                keyExtractor={(item) => item.logId}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ gap: 6, paddingBottom: Spacing.two }}
                ListEmptyComponent={
                  <Text style={{ color: semantic.secondaryLabel, fontSize: 12, opacity: 0.7 }}>
                    Entries added, edited, or removed on this device will appear here.
                  </Text>
                }
                renderItem={({ item }) => {
                  const isExp = item.type === "expense";
                  const isRemoved = item.action === "Removed";
                  return (
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        backgroundColor: semantic.surface,
                        borderWidth: 1,
                        borderColor: semantic.border,
                        borderRadius: Radius.md,
                        borderCurve: "continuous",
                        paddingHorizontal: 12,
                        paddingVertical: 9,
                        gap: Spacing.two,
                        opacity: isRemoved ? 0.75 : 1,
                      }}
                    >
                      <Text style={{ fontSize: 14 }}>{getCategoryEmoji(item.category)}</Text>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            color: semantic.label,
                            fontSize: 13,
                            fontWeight: "600",
                            textDecorationLine: isRemoved ? "line-through" : "none",
                          }}
                          numberOfLines={1}
                        >
                          {item.description || item.category}
                        </Text>
                        <Text style={{ color: semantic.secondaryLabel, fontSize: 11 }}>
                          <Text
                            style={{
                              color: isRemoved ? brand.expense : semantic.secondaryLabel,
                              fontWeight: isRemoved ? "700" : "400",
                            }}
                          >
                            {item.action}
                          </Text>{" "}
                          · {item.category} · {formatFriendlyDate(new Date(item.txDateIso))}
                        </Text>
                      </View>
                      <Text
                        selectable
                        style={{
                          color: isRemoved
                            ? semantic.secondaryLabel
                            : isExp
                            ? brand.expense
                            : brand.income,
                          fontSize: 13,
                          fontWeight: "700",
                          fontVariant: ["tabular-nums"],
                          textDecorationLine: isRemoved ? "line-through" : "none",
                        }}
                      >
                        {isExp ? "-" : "+"}₹{item.amount.toLocaleString("en-IN")}
                      </Text>
                    </View>
                  );
                }}
              />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </GlassBackdrop>
  );
}
