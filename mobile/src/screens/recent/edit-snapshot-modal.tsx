import React, { useMemo, useState } from "react";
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
import { GlassBackdrop } from "@/components/glass-backdrop";
import { FormMaxWidth, Radius, Spacing, useAppTheme } from "@/constants/theme";
import {
  deletePortfolioSnapshot,
  updatePortfolioSnapshot,
} from "@/data/repositories/portfolio-repository";
import { PortfolioSnapshot, PortfolioSnapshotItem } from "@/domain/models";
import { formatFriendlyDate } from "@/utils/formatters";

const CATEGORIES = [
  { id: "LIQUID", label: "Liquid Assets", isLiability: false },
  { id: "INVESTMENTS", label: "Investments", isLiability: false },
  { id: "RECEIVABLES", label: "Receivables", isLiability: false },
  { id: "LIABILITIES", label: "Liabilities", isLiability: true },
] as const;

const EDIT_CONFIRM_PHRASE = "CONFIRM";
const DELETE_CONFIRM_PHRASE = "DELETE";

function formatINR(val: number): string {
  const prefix = val < 0 ? "-" : "";
  return `${prefix}₹${Math.abs(Math.round(val)).toLocaleString("en-IN")}`;
}

interface EditSnapshotModalProps {
  visible: boolean;
  snapshot: PortfolioSnapshot;
  vaultKey: Uint8Array | null;
  onClose: () => void;
  onUpdated: (snapshotId: string, updated: Partial<PortfolioSnapshot>) => void;
  onDeleted: (snapshotId: string) => void;
}

export function EditSnapshotModal({
  visible,
  snapshot,
  vaultKey,
  onClose,
  onUpdated,
  onDeleted,
}: EditSnapshotModalProps) {
  const { semantic, brand, scheme } = useAppTheme();
  const insets = useSafeAreaInsets();

  const amberColor = scheme === "dark" ? "#fbbf24" : "#d97706";
  const amberBg = scheme === "dark" ? "rgba(245, 158, 11, 0.12)" : "rgba(217, 119, 6, 0.10)";
  const amberBorder = scheme === "dark" ? "rgba(245, 158, 11, 0.28)" : "rgba(217, 119, 6, 0.26)";

  const initialItems = useMemo<Record<string, PortfolioSnapshotItem[]>>(
    () => ({
      LIQUID: (snapshot.items?.LIQUID || []).map((i) => ({ ...i })),
      INVESTMENTS: (snapshot.items?.INVESTMENTS || []).map((i) => ({ ...i })),
      RECEIVABLES: (snapshot.items?.RECEIVABLES || []).map((i) => ({ ...i })),
      LIABILITIES: (snapshot.items?.LIABILITIES || []).map((i) => ({ ...i })),
    }),
    [snapshot]
  );

  const initialDate = useMemo(() => {
    const ts = snapshot.timestamp
      ? new Date(snapshot.timestamp)
      : new Date(`${snapshot.monthYear}-01T12:00:00`);
    return !Number.isNaN(ts.getTime()) ? ts : new Date();
  }, [snapshot]);

  const [items, setItems] = useState<Record<string, PortfolioSnapshotItem[]>>(initialItems);
  const [snapshotDate, setSnapshotDate] = useState<Date>(initialDate);
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  const [editConfirmText, setEditConfirmText] = useState("");
  const [dangerOpen, setDangerOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const isLocked = snapshot.totalNetWorth === -1;

  const calcTotal = (group: string) =>
    items[group]?.reduce((sum, item) => sum + (Number(item.amount) || 0), 0) || 0;

  const liquidTotal = calcTotal("LIQUID");
  const investmentsTotal = calcTotal("INVESTMENTS");
  const receivablesTotal = calcTotal("RECEIVABLES");
  const liabilitiesTotal = calcTotal("LIABILITIES");
  const totalNetWorth = liquidTotal + investmentsTotal + receivablesTotal - liabilitiesTotal;

  const dateKey = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  const hasChanges =
    !isLocked &&
    (dateKey(snapshotDate) !== dateKey(initialDate) ||
      JSON.stringify(items) !== JSON.stringify(initialItems));

  const isEditConfirmed = editConfirmText.trim() === EDIT_CONFIRM_PHRASE;
  const isDeleteConfirmed = deleteConfirmText.trim() === DELETE_CONFIRM_PHRASE;

  const updateItemField = (
    group: string,
    index: number,
    field: keyof PortfolioSnapshotItem,
    value: string
  ) => {
    setItems((prev) => {
      const nextGroup = [...(prev[group] || [])];
      nextGroup[index] = {
        ...nextGroup[index],
        [field]: field === "amount" ? Number(value) || 0 : value,
      };
      return { ...prev, [group]: nextGroup };
    });
  };

  const addItem = (group: string) => {
    setItems((prev) => ({
      ...prev,
      [group]: [...(prev[group] || []), { name: "New Item", amount: 0 }],
    }));
    setExpandedCategory(group);
  };

  const removeItem = (group: string, index: number) => {
    setItems((prev) => ({
      ...prev,
      [group]: (prev[group] || []).filter((_, i) => i !== index),
    }));
  };

  const handleSaveChanges = async () => {
    if (!snapshot.id || !hasChanges || !isEditConfirmed || saving || deleting) return;

    const updatedMonthYear = `${snapshotDate.getFullYear()}-${String(
      snapshotDate.getMonth() + 1
    ).padStart(2, "0")}`;
    const updatedTimestamp = new Date(
      snapshotDate.getFullYear(),
      snapshotDate.getMonth(),
      snapshotDate.getDate(),
      23,
      59,
      59
    );

    setSaving(true);
    try {
      const mergedItems: Record<string, PortfolioSnapshotItem[]> = {
        ...(snapshot.items || {}),
        ...items,
      };
      const updatedLedgerSummary = snapshot.ledgerSummary
        ? {
            ...snapshot.ledgerSummary,
            actualBalance: totalNetWorth,
            untrackedExpense:
              snapshot.ledgerSummary.expectedBalance !== null
                ? snapshot.ledgerSummary.expectedBalance - totalNetWorth
                : null,
            increaseInBalance:
              snapshot.ledgerSummary.openingBalance !== null
                ? totalNetWorth - snapshot.ledgerSummary.openingBalance
                : null,
          }
        : undefined;

      const patch: Partial<PortfolioSnapshot> = {
        monthYear: updatedMonthYear,
        timestamp: updatedTimestamp,
        totalNetWorth,
        liquid: liquidTotal,
        investments: investmentsTotal,
        receivables: receivablesTotal,
        liabilities: liabilitiesTotal,
        items: mergedItems,
        ...(updatedLedgerSummary ? { ledgerSummary: updatedLedgerSummary } : {}),
      };

      await updatePortfolioSnapshot(snapshot.id, patch, vaultKey);
      onUpdated(snapshot.id, patch);
      onClose();
    } catch (err) {
      Alert.alert("Update Failed", err instanceof Error ? err.message : "Failed to update snapshot");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!snapshot.id || !isDeleteConfirmed || saving || deleting) return;

    setDeleting(true);
    try {
      await deletePortfolioSnapshot(snapshot.id);
      onDeleted(snapshot.id);
      onClose();
    } catch (err) {
      Alert.alert("Delete Failed", err instanceof Error ? err.message : "Failed to delete snapshot");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={() => {
        if (!saving && !deleting) onClose();
      }}
    >
      <GlassBackdrop>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1 }}
        >
          <ScrollView
            style={{ flex: 1 }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              width: "100%",
              maxWidth: FormMaxWidth,
              alignSelf: "center",
              paddingTop: insets.top + Spacing.two,
              paddingBottom: insets.bottom + Spacing.five,
              paddingHorizontal: Spacing.three,
              gap: Spacing.three,
            }}
          >
            {/* Header */}
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    color: amberColor,
                    fontSize: 10,
                    fontWeight: "800",
                    letterSpacing: 1,
                    textTransform: "uppercase",
                  }}
                >
                  Sealed Snapshot · Edit or Delete
                </Text>
                <Text style={{ color: semantic.label, fontSize: 19, fontWeight: "700", marginTop: 2 }}>
                  {formatFriendlyDate(initialDate)} ({snapshot.monthYear})
                </Text>
              </View>
              <Pressable
                style={({ pressed }) => ({
                  backgroundColor: pressed ? semantic.surfaceElevated : semantic.surface,
                  borderWidth: 1,
                  borderColor: semantic.border,
                  borderRadius: Radius.pill,
                  paddingHorizontal: 14,
                  paddingVertical: 6,
                })}
                onPress={() => {
                  if (!saving && !deleting) onClose();
                }}
              >
                <Text style={{ color: semantic.label, fontSize: 13, fontWeight: "600" }}>Close</Text>
              </Pressable>
            </View>

            {!isLocked ? (
              <>
                {/* Calculated Net Worth + Snapshot Date */}
                <View
                  style={{
                    backgroundColor: semantic.surface,
                    borderWidth: 1,
                    borderColor: semantic.border,
                    borderRadius: Radius.lg,
                    padding: Spacing.three,
                    gap: Spacing.two + 2,
                  }}
                >
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: brand.accent, fontSize: 10, fontWeight: "800", textTransform: "uppercase" }}>
                        Calculated Net Worth
                      </Text>
                      <Text
                        selectable
                        style={{
                          color: totalNetWorth >= 0 ? brand.income : brand.expense,
                          fontSize: 24,
                          fontWeight: "800",
                          fontVariant: ["tabular-nums"],
                          marginTop: 2,
                        }}
                      >
                        {formatINR(totalNetWorth)}
                      </Text>
                      {totalNetWorth !== snapshot.totalNetWorth ? (
                        <Text style={{ color: amberColor, fontSize: 11, fontWeight: "600", marginTop: 2 }}>
                          Was {formatINR(snapshot.totalNetWorth)} → {formatINR(totalNetWorth)}
                        </Text>
                      ) : null}
                    </View>
                    <View style={{ alignItems: "flex-end", gap: 4 }}>
                      <Text style={{ color: semantic.secondaryLabel, fontSize: 10, fontWeight: "700" }}>
                        SNAPSHOT DATE
                      </Text>
                      <DatePickerField value={snapshotDate} onChange={setSnapshotDate} />
                    </View>
                  </View>
                </View>

                {/* Category Items Accordions */}
                <View style={{ gap: Spacing.two }}>
                  {CATEGORIES.map((cat) => {
                    const isExpanded = expandedCategory === cat.id;
                    const catItems = items[cat.id] || [];
                    const catTotal = calcTotal(cat.id);

                    return (
                      <View
                        key={cat.id}
                        style={{
                          backgroundColor: semantic.surface,
                          borderWidth: 1,
                          borderColor: isExpanded ? brand.accent : semantic.border,
                          borderRadius: Radius.lg,
                          overflow: "hidden",
                        }}
                      >
                        <Pressable
                          style={{
                            flexDirection: "row",
                            justifyContent: "space-between",
                            alignItems: "center",
                            padding: Spacing.three,
                          }}
                          onPress={() => setExpandedCategory(isExpanded ? null : cat.id)}
                        >
                          <View>
                            <Text style={{ color: semantic.secondaryLabel, fontSize: 10, fontWeight: "700", textTransform: "uppercase" }}>
                              {cat.label}
                            </Text>
                            <Text
                              style={{
                                color: cat.isLiability ? brand.expense : semantic.label,
                                fontSize: 16,
                                fontWeight: "800",
                                fontVariant: ["tabular-nums"],
                                marginTop: 2,
                              }}
                            >
                              {formatINR(catTotal)}
                            </Text>
                          </View>
                          <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
                            {catItems.length} items {isExpanded ? "▴" : "▾"}
                          </Text>
                        </Pressable>

                        {isExpanded ? (
                          <View
                            style={{
                              borderTopWidth: 1,
                              borderTopColor: semantic.border,
                              padding: Spacing.three,
                              gap: Spacing.two,
                            }}
                          >
                            {catItems.map((item, idx) => (
                              <View
                                key={`${cat.id}-${idx}`}
                                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
                              >
                                <TextInput
                                  style={{
                                    flex: 1,
                                    backgroundColor: semantic.surfaceElevated,
                                    borderWidth: 1,
                                    borderColor: semantic.border,
                                    borderRadius: Radius.sm + 2,
                                    paddingHorizontal: 10,
                                    paddingVertical: 8,
                                    color: semantic.label,
                                    fontSize: 13,
                                  }}
                                  placeholder="Item name"
                                  placeholderTextColor={semantic.secondaryLabel}
                                  value={item.name}
                                  onChangeText={(txt) => updateItemField(cat.id, idx, "name", txt)}
                                />
                                <TextInput
                                  style={{
                                    width: 96,
                                    backgroundColor: semantic.surfaceElevated,
                                    borderWidth: 1,
                                    borderColor: semantic.border,
                                    borderRadius: Radius.sm + 2,
                                    paddingHorizontal: 10,
                                    paddingVertical: 8,
                                    color: semantic.label,
                                    fontSize: 13,
                                    textAlign: "right",
                                    fontVariant: ["tabular-nums"],
                                  }}
                                  keyboardType="numeric"
                                  placeholder="0"
                                  placeholderTextColor={semantic.secondaryLabel}
                                  value={item.amount ? String(item.amount) : ""}
                                  onChangeText={(txt) => updateItemField(cat.id, idx, "amount", txt)}
                                />
                                <Pressable
                                  style={{
                                    backgroundColor: brand.expenseTint,
                                    borderRadius: Radius.sm + 2,
                                    paddingHorizontal: 9,
                                    paddingVertical: 8,
                                  }}
                                  onPress={() => removeItem(cat.id, idx)}
                                >
                                  <Text style={{ color: brand.expense, fontSize: 12, fontWeight: "700" }}>
                                    ✕
                                  </Text>
                                </Pressable>
                              </View>
                            ))}

                            <Pressable
                              style={{
                                borderWidth: 1,
                                borderStyle: "dashed",
                                borderColor: semantic.border,
                                borderRadius: Radius.md,
                                paddingVertical: 9,
                                alignItems: "center",
                              }}
                              onPress={() => addItem(cat.id)}
                            >
                              <Text style={{ color: brand.accent, fontSize: 12, fontWeight: "700" }}>
                                + Add Item
                              </Text>
                            </Pressable>
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>

                {/* Guarded Confirmation for Edits */}
                {hasChanges ? (
                  <View
                    style={{
                      backgroundColor: amberBg,
                      borderWidth: 1,
                      borderColor: amberBorder,
                      borderRadius: Radius.lg,
                      padding: Spacing.three,
                      gap: Spacing.two + 2,
                    }}
                  >
                    <Text style={{ color: amberColor, fontSize: 12, fontWeight: "700" }}>
                      Confirm Snapshot Edit ({formatINR(snapshot.totalNetWorth)} → {formatINR(totalNetWorth)})
                    </Text>
                    <Text style={{ color: semantic.secondaryLabel, fontSize: 11 }}>
                      Updating a sealed snapshot changes historical records and Opening Balances for newer periods. Type {EDIT_CONFIRM_PHRASE} to save.
                    </Text>
                    <TextInput
                      style={{
                        backgroundColor: semantic.surfaceElevated,
                        borderWidth: 1,
                        borderColor: amberBorder,
                        borderRadius: Radius.md,
                        paddingHorizontal: 12,
                        paddingVertical: 9,
                        color: semantic.label,
                        fontSize: 13,
                        fontWeight: "700",
                        letterSpacing: 1,
                      }}
                      autoCapitalize="characters"
                      placeholder={EDIT_CONFIRM_PHRASE}
                      placeholderTextColor={semantic.secondaryLabel}
                      value={editConfirmText}
                      onChangeText={setEditConfirmText}
                    />
                    <Pressable
                      style={{
                        backgroundColor: brand.accent,
                        borderRadius: Radius.md,
                        paddingVertical: 12,
                        alignItems: "center",
                        opacity: isEditConfirmed ? 1 : 0.45,
                      }}
                      onPress={handleSaveChanges}
                      disabled={!isEditConfirmed || saving || deleting}
                    >
                      {saving ? (
                        <ActivityIndicator color={brand.onAccent} />
                      ) : (
                        <Text style={{ color: brand.onAccent, fontSize: 14, fontWeight: "800" }}>
                          Save Snapshot Changes
                        </Text>
                      )}
                    </Pressable>
                  </View>
                ) : null}
              </>
            ) : null}

            {/* Danger Zone: Delete Snapshot */}
            <View
              style={{
                backgroundColor: brand.expenseTint,
                borderWidth: 1,
                borderColor: brand.expense,
                borderRadius: Radius.lg,
                overflow: "hidden",
              }}
            >
              <Pressable
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: Spacing.three,
                }}
                onPress={() => setDangerOpen((prev) => !prev)}
              >
                <Text style={{ color: brand.expense, fontSize: 12, fontWeight: "800", textTransform: "uppercase" }}>
                  Danger Zone · Delete Snapshot
                </Text>
                <Text style={{ color: brand.expense, fontSize: 13, fontWeight: "700" }}>
                  {dangerOpen ? "▴" : "▾"}
                </Text>
              </Pressable>

              {dangerOpen ? (
                <View
                  style={{
                    borderTopWidth: 1,
                    borderTopColor: brand.expense,
                    padding: Spacing.three,
                    gap: Spacing.two + 2,
                  }}
                >
                  <Text style={{ color: semantic.label, fontSize: 12 }}>
                    Permanently deletes this sealed snapshot and recalculates newer Opening Balances. Type {DELETE_CONFIRM_PHRASE} to confirm.
                  </Text>
                  <TextInput
                    style={{
                      backgroundColor: semantic.surfaceElevated,
                      borderWidth: 1,
                      borderColor: brand.expense,
                      borderRadius: Radius.md,
                      paddingHorizontal: 12,
                      paddingVertical: 9,
                      color: semantic.label,
                      fontSize: 13,
                      fontWeight: "700",
                      letterSpacing: 1,
                    }}
                    autoCapitalize="characters"
                    placeholder={DELETE_CONFIRM_PHRASE}
                    placeholderTextColor={semantic.secondaryLabel}
                    value={deleteConfirmText}
                    onChangeText={setDeleteConfirmText}
                  />
                  <Pressable
                    style={{
                      backgroundColor: brand.expense,
                      borderRadius: Radius.md,
                      paddingVertical: 12,
                      alignItems: "center",
                      opacity: isDeleteConfirmed ? 1 : 0.45,
                    }}
                    onPress={handleDelete}
                    disabled={!isDeleteConfirmed || saving || deleting}
                  >
                    {deleting ? (
                      <ActivityIndicator color={brand.onTint} />
                    ) : (
                      <Text style={{ color: brand.onTint, fontSize: 14, fontWeight: "800" }}>
                        Delete Permanently
                      </Text>
                    )}
                  </Pressable>
                </View>
              ) : null}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </GlassBackdrop>
    </Modal>
  );
}
