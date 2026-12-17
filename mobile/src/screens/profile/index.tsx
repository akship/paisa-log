import { Image } from "expo-image";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlassBackdrop } from "@/components/glass-backdrop";
import { BottomTabInset, FormMaxWidth, Radius, Spacing, useAppTheme } from "@/constants/theme";
import { updateUserPreferences } from "@/data/repositories/preferences-repository";
import { BASE_EXPENSE_CATEGORIES, BASE_INCOME_CATEGORIES } from "@/domain/constants";
import { TransactionType } from "@/domain/models";
import { useAuth } from "@/features/auth/auth-context";
import { GroupsView } from "@/screens/profile/groups-view";
import { SipCalculatorView } from "@/screens/profile/sip-calculator-view";
import { getCategoryEmoji } from "@/utils/formatters";

interface CategorySectionProps {
  title: string;
  subtitle: string;
  placeholder: string;
  categories: string[];
  expanded: boolean;
  onToggleExpand: () => void;
  draftValue: string;
  onChangeDraft: (text: string) => void;
  onAdd: () => void;
  onRemove: (category: string) => void;
  addButtonColor: string;
  addTextColor: string;
  saving: boolean;
}

function CategorySection({
  title,
  subtitle,
  placeholder,
  categories,
  expanded,
  onToggleExpand,
  draftValue,
  onChangeDraft,
  onAdd,
  onRemove,
  addButtonColor,
  addTextColor,
  saving,
}: CategorySectionProps) {
  const { semantic } = useAppTheme();

  return (
    <View
      style={{
        backgroundColor: semantic.surface,
        borderWidth: 1,
        borderColor: semantic.border,
        borderRadius: Radius.lg,
        borderCurve: "continuous",
        padding: Spacing.three,
        gap: expanded ? Spacing.three : 0,
      }}
    >
      <Pressable
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: Spacing.two,
        }}
        onPress={onToggleExpand}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ color: semantic.label, fontSize: 15, fontWeight: "700" }}>{title}</Text>
          <Text style={{ color: semantic.secondaryLabel, fontSize: 11, marginTop: 2 }}>
            {subtitle} · {categories.length}
          </Text>
        </View>
        <View
          style={{
            backgroundColor: semantic.surfaceElevated,
            borderWidth: 1,
            borderColor: semantic.border,
            borderRadius: Radius.pill,
            paddingHorizontal: 12,
            paddingVertical: 6,
          }}
        >
          <Text style={{ color: semantic.label, fontSize: 12, fontWeight: "600" }}>
            {expanded ? "Collapse ▴" : "Expand ▾"}
          </Text>
        </View>
      </Pressable>

      {expanded ? (
        <>
          <View style={{ flexDirection: "row", gap: Spacing.two }}>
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
                fontSize: 14,
              }}
              placeholder={placeholder}
              placeholderTextColor={semantic.secondaryLabel}
              value={draftValue}
              onChangeText={onChangeDraft}
              returnKeyType="done"
              onSubmitEditing={onAdd}
            />
            <Pressable
              style={{
                backgroundColor: addButtonColor,
                borderRadius: Radius.md,
                paddingHorizontal: 14,
                justifyContent: "center",
              }}
              onPress={onAdd}
              disabled={saving}
            >
              <Text style={{ color: addTextColor, fontSize: 13, fontWeight: "700" }}>Add</Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: Spacing.two }}>
            {categories.map((cat) => (
              <Pressable
                key={cat}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  backgroundColor: semantic.surfaceElevated,
                  borderWidth: 1,
                  borderColor: semantic.border,
                  borderRadius: Radius.pill,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                }}
                onPress={() => onRemove(cat)}
              >
                <Text style={{ color: semantic.label, fontSize: 13 }}>
                  {getCategoryEmoji(cat)} {cat}
                </Text>
                <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "700" }}>
                  ✕
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

export function ProfileScreen({ onClose }: { onClose?: () => void }) {
  const {
    user,
    preferences,
    biometricAvailable,
    biometricEnabled,
    toggleBiometricUnlock,
    lockVault,
    refreshPreferences,
    signOut,
  } = useAuth();
  const { semantic, brand } = useAppTheme();
  const insets = useSafeAreaInsets();

  const [newExpense, setNewExpense] = useState("");
  const [newIncome, setNewIncome] = useState("");
  const [saving, setSaving] = useState(false);
  const [togglingBiometric, setTogglingBiometric] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [subView, setSubView] = useState<"main" | "groups" | "sip">("main");
  const [expenseExpanded, setExpenseExpanded] = useState(false);
  const [incomeExpanded, setIncomeExpanded] = useState(false);

  const displayName = preferences?.customDisplayName || user?.displayName || "Paisa Log User";
  const initial = displayName.trim().charAt(0).toUpperCase() || "P";
  const photoUrl = !imgError ? user?.photoURL : null;

  const expenseCategories = preferences?.enabledExpenseCategories ?? [...BASE_EXPENSE_CATEGORIES];
  const incomeCategories = preferences?.enabledIncomeCategories ?? [...BASE_INCOME_CATEGORIES];

  const saveCategories = async (nextExpense: string[], nextIncome: string[]) => {
    if (!user) return;
    setSaving(true);
    try {
      await updateUserPreferences(user.uid, {
        enabledExpenseCategories: nextExpense,
        enabledIncomeCategories: nextIncome,
      });
      await refreshPreferences();
    } catch (err) {
      Alert.alert("Save Failed", err instanceof Error ? err.message : "Could not update categories");
    } finally {
      setSaving(false);
    }
  };

  const handleAdd = (type: TransactionType) => {
    const raw = (type === "expense" ? newExpense : newIncome).trim();
    if (!raw) return;
    const list = type === "expense" ? expenseCategories : incomeCategories;
    if (list.some((c) => c.toLowerCase() === raw.toLowerCase())) {
      Alert.alert("Already Exists", `"${raw}" is already in your ${type} categories.`);
      return;
    }

    if (type === "expense") {
      setNewExpense("");
      saveCategories([...expenseCategories, raw], incomeCategories);
    } else {
      setNewIncome("");
      saveCategories(expenseCategories, [...incomeCategories, raw]);
    }
  };

  const handleRemove = (type: TransactionType, category: string) => {
    const list = type === "expense" ? expenseCategories : incomeCategories;
    if (list.length <= 1) {
      Alert.alert("Cannot Remove", "Keep at least one category.");
      return;
    }
    Alert.alert("Remove Category", `Remove "${category}" from ${type} categories?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => {
          if (type === "expense") {
            saveCategories(
              expenseCategories.filter((c) => c !== category),
              incomeCategories
            );
          } else {
            saveCategories(
              expenseCategories,
              incomeCategories.filter((c) => c !== category)
            );
          }
        },
      },
    ]);
  };

  const handleResetDefaults = () => {
    Alert.alert("Reset Categories", "Restore default expense and income categories?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Reset",
        onPress: () => saveCategories([...BASE_EXPENSE_CATEGORIES], [...BASE_INCOME_CATEGORIES]),
      },
    ]);
  };

  const confirmSignOut = () => {
    Alert.alert("Lock & Sign Out", "Lock your vault and sign out of this account?", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign Out", style: "destructive", onPress: signOut },
    ]);
  };

  const handleToggleBiometric = async (next: boolean) => {
    setTogglingBiometric(true);
    try {
      await toggleBiometricUnlock(next);
    } catch (err) {
      Alert.alert(
        "Biometric Unlock",
        err instanceof Error ? err.message : "Could not update biometric setting"
      );
    } finally {
      setTogglingBiometric(false);
    }
  };

  if (subView === "groups") {
    return <GroupsView onBack={() => setSubView("main")} />;
  }

  if (subView === "sip") {
    return <SipCalculatorView onBack={() => setSubView("main")} />;
  }

  return (
    <GlassBackdrop>
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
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
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Text style={{ color: semantic.label, fontSize: 22, fontWeight: "700" }}>
            Profile & Settings
          </Text>
          {onClose ? (
            <Pressable
              style={({ pressed }) => ({
                backgroundColor: pressed ? semantic.surfaceElevated : semantic.surface,
                borderWidth: 1,
                borderColor: semantic.border,
                borderRadius: Radius.pill,
                paddingHorizontal: 14,
                paddingVertical: 6,
              })}
              onPress={onClose}
            >
              <Text style={{ color: semantic.label, fontSize: 13, fontWeight: "600" }}>
                Done
              </Text>
            </Pressable>
          ) : null}
        </View>

        {/* Account Card */}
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
          <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.three }}>
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: Radius.pill,
                backgroundColor: brand.accentTint,
                borderWidth: 1,
                borderColor: brand.accent,
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
              }}
            >
              {photoUrl ? (
                <Image
                  source={{ uri: photoUrl }}
                  style={{ width: 48, height: 48 }}
                  contentFit="cover"
                  alt={`${displayName} avatar`}
                  onError={() => setImgError(true)}
                />
              ) : (
                <Text style={{ color: brand.accent, fontSize: 20, fontWeight: "800" }}>
                  {initial}
                </Text>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: semantic.label, fontSize: 16, fontWeight: "700" }}>
                {displayName}
              </Text>
              <Text
                selectable
                style={{ color: semantic.secondaryLabel, fontSize: 13, marginTop: 2 }}
                numberOfLines={1}
              >
                {user?.email}
              </Text>
            </View>
          </View>

          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              paddingTop: Spacing.two,
              borderTopWidth: 1,
              borderTopColor: semantic.border,
              gap: Spacing.two,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: semantic.label, fontSize: 13, fontWeight: "600" }}>
                Biometric Unlock
              </Text>
              <Text style={{ color: semantic.secondaryLabel, fontSize: 11, marginTop: 2 }}>
                {!biometricAvailable
                  ? "Unavailable on this device"
                  : biometricEnabled
                  ? "ON · Biometrics or 6-digit PIN"
                  : "OFF · 6-digit PIN required"}
              </Text>
            </View>
            <Switch
              value={biometricEnabled}
              onValueChange={handleToggleBiometric}
              disabled={togglingBiometric || !biometricAvailable}
              trackColor={{ false: semantic.surfaceElevated, true: brand.accent }}
            />
          </View>

          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              paddingTop: Spacing.two,
              borderTopWidth: 1,
              borderTopColor: semantic.border,
              gap: Spacing.two,
            }}
          >
            <Text style={{ color: semantic.secondaryLabel, fontSize: 12, flex: 1 }}>
              Vault: 6-Digit PIN
            </Text>
            <Pressable
              style={({ pressed }) => ({
                backgroundColor: semantic.surfaceElevated,
                borderWidth: 1,
                borderColor: semantic.border,
                borderRadius: Radius.md,
                borderCurve: "continuous",
                paddingHorizontal: 12,
                paddingVertical: 8,
                opacity: pressed ? 0.8 : 1,
              })}
              onPress={() => {
                onClose?.();
                lockVault();
              }}
            >
              <Text style={{ color: semantic.label, fontSize: 12, fontWeight: "700" }}>
                Lock Vault
              </Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => ({
                backgroundColor: brand.expenseTint,
                borderWidth: 1,
                borderColor: brand.expense,
                borderRadius: Radius.md,
                borderCurve: "continuous",
                paddingHorizontal: 12,
                paddingVertical: 8,
                opacity: pressed ? 0.8 : 1,
              })}
              onPress={confirmSignOut}
            >
              <Text style={{ color: brand.expense, fontSize: 12, fontWeight: "700" }}>
                Sign Out
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Tools: Shared Groups & SIP Calculator */}
        <View style={{ flexDirection: "row", gap: Spacing.two }}>
          <Pressable
            style={({ pressed }) => ({
              flex: 1,
              backgroundColor: pressed ? semantic.surfaceElevated : semantic.surface,
              borderWidth: 1,
              borderColor: semantic.border,
              borderTopColor: semantic.borderTopSheen,
              borderRadius: Radius.lg,
              borderCurve: "continuous",
              padding: Spacing.three,
              gap: 4,
            })}
            onPress={() => setSubView("groups")}
          >
            <Text style={{ fontSize: 18 }}>👥</Text>
            <Text style={{ color: semantic.label, fontSize: 14, fontWeight: "700" }}>
              Shared Groups
            </Text>
            <Text style={{ color: semantic.secondaryLabel, fontSize: 11 }}>
              Split bills & settle
            </Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => ({
              flex: 1,
              backgroundColor: pressed ? semantic.surfaceElevated : semantic.surface,
              borderWidth: 1,
              borderColor: semantic.border,
              borderTopColor: semantic.borderTopSheen,
              borderRadius: Radius.lg,
              borderCurve: "continuous",
              padding: Spacing.three,
              gap: 4,
            })}
            onPress={() => setSubView("sip")}
          >
            <Text style={{ fontSize: 18 }}>📊</Text>
            <Text style={{ color: semantic.label, fontSize: 14, fontWeight: "700" }}>
              Calculators
            </Text>
            <Text style={{ color: semantic.secondaryLabel, fontSize: 11 }}>
              SIP, EMI, SWP &amp; CAGR
            </Text>
          </Pressable>
        </View>

        {saving ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.two }}>
            <ActivityIndicator size="small" color={brand.accent} />
            <Text style={{ color: semantic.secondaryLabel, fontSize: 12 }}>
              Syncing categories with web...
            </Text>
          </View>
        ) : null}

        <CategorySection
          title="Outflow Categories"
          subtitle="Expense"
          placeholder="New expense category..."
          categories={expenseCategories}
          expanded={expenseExpanded}
          onToggleExpand={() => setExpenseExpanded((prev) => !prev)}
          draftValue={newExpense}
          onChangeDraft={setNewExpense}
          onAdd={() => handleAdd("expense")}
          onRemove={(cat) => handleRemove("expense", cat)}
          addButtonColor={brand.accent}
          addTextColor={brand.onAccent}
          saving={saving}
        />

        <CategorySection
          title="Inflow Categories"
          subtitle="Income"
          placeholder="New income category..."
          categories={incomeCategories}
          expanded={incomeExpanded}
          onToggleExpand={() => setIncomeExpanded((prev) => !prev)}
          draftValue={newIncome}
          onChangeDraft={setNewIncome}
          onAdd={() => handleAdd("income")}
          onRemove={(cat) => handleRemove("income", cat)}
          addButtonColor={brand.income}
          addTextColor={brand.onTint}
          saving={saving}
        />

        {expenseExpanded || incomeExpanded ? (
          <Pressable
            style={{
              backgroundColor: semantic.surface,
              borderWidth: 1,
              borderColor: semantic.border,
              borderRadius: Radius.md,
              paddingVertical: 12,
              alignItems: "center",
            }}
            onPress={handleResetDefaults}
            disabled={saving}
          >
            <Text style={{ color: semantic.secondaryLabel, fontSize: 13, fontWeight: "600" }}>
              Reset Categories to Defaults
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </GlassBackdrop>
  );
}
