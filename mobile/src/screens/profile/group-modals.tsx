import {
  computeEqualGroupSplit,
  GroupMemberSplit,
  percentageToAbsoluteGroupSplit,
  validateCustomGroupSplit,
} from "@shared/group-ledger";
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
import { FormMaxWidth, Radius, Spacing, useAppTheme } from "@/constants/theme";
import {
  GroupMemberOption,
  GroupRecord,
  GroupTransactionRecord,
} from "@/data/repositories/groups-repository";

type EditableSplitType = "equal" | "percentage" | "custom";

export function CreateGroupModal({
  visible,
  creating,
  onClose,
  onCreate,
}: {
  visible: boolean;
  creating: boolean;
  onClose: () => void;
  onCreate: (name: string, dummyNames: string[]) => Promise<void>;
}) {
  const { semantic, brand } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState("");
  const [membersText, setMembersText] = useState("");

  const handleSubmit = async () => {
    if (!name.trim()) {
      Alert.alert("Missing Name", "Enter a group name.");
      return;
    }
    await onCreate(name.trim(), membersText.split(","));
    setName("");
    setMembersText("");
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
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
            padding: Spacing.three + 4,
            paddingBottom: insets.bottom + Spacing.four,
            gap: Spacing.three,
          }}
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ color: semantic.label, fontSize: 18, fontWeight: "700" }}>
              New Group
            </Text>
            <Pressable
              onPress={() => {
                if (!creating) onClose();
              }}
            >
              <Text style={{ color: semantic.secondaryLabel, fontSize: 15, fontWeight: "600" }}>
                Cancel
              </Text>
            </Pressable>
          </View>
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
            placeholder="Group name (e.g. Goa Trip, Flatmates)"
            placeholderTextColor={semantic.secondaryLabel}
            value={name}
            onChangeText={setName}
          />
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
            placeholder="Member names, comma separated (optional)"
            placeholderTextColor={semantic.secondaryLabel}
            value={membersText}
            onChangeText={setMembersText}
          />
          <Pressable
            style={{
              backgroundColor: brand.accent,
              borderRadius: Radius.md,
              paddingVertical: 14,
              alignItems: "center",
            }}
            onPress={handleSubmit}
            disabled={creating}
          >
            {creating ? (
              <ActivityIndicator color={brand.onAccent} />
            ) : (
              <Text style={{ color: brand.onAccent, fontSize: 15, fontWeight: "800" }}>
                Create Group
              </Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function GroupExpenseModal({
  visible,
  group,
  members,
  currentUserId,
  editingTx,
  saving,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  group: GroupRecord;
  members: GroupMemberOption[];
  currentUserId: string;
  editingTx: GroupTransactionRecord | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    description: string;
    amount: number;
    paidBy: GroupMemberOption;
    splitType: EditableSplitType;
    splitAmong: Record<string, GroupMemberSplit>;
  }) => Promise<void>;
}) {
  const { semantic, brand } = useAppTheme();
  const insets = useSafeAreaInsets();

  const initialSplitType: EditableSplitType =
    editingTx && editingTx.splitType !== "settlement" ? editingTx.splitType : "equal";
  const initialSelected = editingTx
    ? Object.keys(editingTx.splitAmong)
    : members.map((m) => m.uid);

  const [desc, setDesc] = useState(editingTx?.description ?? "");
  const [amountStr, setAmountStr] = useState(editingTx ? String(editingTx.amount) : "");
  const [paidByUid, setPaidByUid] = useState(editingTx?.paidBy ?? currentUserId);
  const [splitType, setSplitType] = useState<EditableSplitType>(initialSplitType);
  const [selectedIds, setSelectedIds] = useState<string[]>(initialSelected);
  const [customShares, setCustomShares] = useState<Record<string, string>>(() => {
    if (!editingTx) return {};
    const map: Record<string, string> = {};
    for (const [uid, s] of Object.entries(editingTx.splitAmong)) {
      map[uid] = String(s.share);
    }
    return map;
  });
  const [pctShares, setPctShares] = useState<Record<string, string>>(() => {
    if (!editingTx || editingTx.splitType !== "percentage" || editingTx.amount <= 0) return {};
    const map: Record<string, string> = {};
    for (const [uid, s] of Object.entries(editingTx.splitAmong)) {
      map[uid] = ((s.share / editingTx.amount) * 100).toFixed(1);
    }
    return map;
  });

  const numericAmount = Number(amountStr) || 0;
  const involved = useMemo(
    () => members.filter((m) => selectedIds.includes(m.uid)),
    [members, selectedIds]
  );

  const splitSummary = useMemo(() => {
    if (involved.length === 0 || numericAmount <= 0) {
      return { valid: false, hint: "Select at least 1 member & positive amount", map: null };
    }
    if (splitType === "equal") {
      const perPerson = numericAmount / involved.length;
      return {
        valid: true,
        hint: `${group.currencySymbol}${perPerson.toFixed(2)} / person (${involved.length} selected)`,
        map: computeEqualGroupSplit(numericAmount, involved),
      };
    }
    if (splitType === "percentage") {
      const pctInput: Record<string, { percentage: number; displayName: string }> = {};
      let sumPct = 0;
      for (const m of involved) {
        const pct = Number(pctShares[m.uid] ?? "0") || 0;
        pctInput[m.uid] = { percentage: pct, displayName: m.displayName };
        sumPct += pct;
      }
      const valid = Math.abs(sumPct - 100) <= 0.5;
      return {
        valid,
        hint: `Total: ${sumPct.toFixed(1)}% / 100%`,
        map: valid ? percentageToAbsoluteGroupSplit(numericAmount, pctInput) : null,
      };
    }

    const customMap: Record<string, GroupMemberSplit> = {};
    let sum = 0;
    for (const m of involved) {
      const share = Number(customShares[m.uid] ?? "0") || 0;
      customMap[m.uid] = { share, displayName: m.displayName };
      sum += share;
    }
    const valid = validateCustomGroupSplit(numericAmount, customMap);
    return {
      valid,
      hint: `Allocated: ${group.currencySymbol}${sum.toFixed(2)} / ${group.currencySymbol}${numericAmount.toFixed(2)}`,
      map: valid ? customMap : null,
    };
  }, [involved, numericAmount, splitType, pctShares, customShares, group.currencySymbol]);

  const toggleMember = (uid: string) => {
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleConfirm = async () => {
    if (!desc.trim() || numericAmount <= 0 || !splitSummary.valid || !splitSummary.map) {
      Alert.alert("Invalid Split", "Enter description, positive amount, and a valid split.");
      return;
    }
    const payer = members.find((m) => m.uid === paidByUid) ?? members[0];
    if (!payer) return;
    await onSubmit({
      description: desc.trim(),
      amount: numericAmount,
      paidBy: payer,
      splitType,
      splitAmong: splitSummary.map,
    });
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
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
            maxHeight: "88%",
            backgroundColor: semantic.modalSurface,
            borderWidth: 1,
            borderColor: semantic.border,
            borderTopLeftRadius: Radius.xl,
            borderTopRightRadius: Radius.xl,
            paddingTop: Spacing.three + 4,
            paddingHorizontal: Spacing.three + 4,
            paddingBottom: insets.bottom + Spacing.four,
          }}
        >
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={{ gap: Spacing.two + 4 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ color: semantic.label, fontSize: 18, fontWeight: "700" }}>
                  {editingTx ? "Edit Expense" : "Add Group Expense"}
                </Text>
                <Pressable
                  onPress={() => {
                    if (!saving) onClose();
                  }}
                >
                  <Text style={{ color: semantic.secondaryLabel, fontSize: 15, fontWeight: "600" }}>
                    Cancel
                  </Text>
                </Pressable>
              </View>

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
                placeholder="What was it for?"
                placeholderTextColor={semantic.secondaryLabel}
                value={desc}
                onChangeText={setDesc}
              />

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
                placeholder={`Amount (${group.currencySymbol})`}
                placeholderTextColor={semantic.secondaryLabel}
                value={amountStr}
                onChangeText={setAmountStr}
              />

              <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
                Paid By
              </Text>
              <ScrollView
                horizontal
                keyboardShouldPersistTaps="handled"
                showsHorizontalScrollIndicator={false}
                style={{ flexGrow: 0 }}
                contentContainerStyle={{ gap: Spacing.two }}
              >
                {members.map((m) => {
                  const active = paidByUid === m.uid;
                  return (
                    <Pressable
                      key={`payer-${m.uid}`}
                      style={{
                        backgroundColor: active ? brand.accentTint : semantic.surface,
                        borderWidth: 1,
                        borderColor: active ? brand.accent : semantic.border,
                        borderRadius: Radius.pill,
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                      }}
                      onPress={() => setPaidByUid(m.uid)}
                    >
                      <Text
                        style={{
                          color: active ? brand.accent : semantic.secondaryLabel,
                          fontSize: 12,
                          fontWeight: "600",
                        }}
                      >
                        {m.displayName}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
                Split Type
              </Text>
              <View
                style={{
                  flexDirection: "row",
                  backgroundColor: semantic.surface,
                  borderWidth: 1,
                  borderColor: semantic.border,
                  borderRadius: Radius.md,
                  padding: 3,
                }}
              >
                {(
                  [
                    { key: "equal", label: "Equal" },
                    { key: "percentage", label: "Percent %" },
                    { key: "custom", label: "Custom ₹" },
                  ] as const
                ).map((item) => {
                  const active = splitType === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      style={{
                        flex: 1,
                        paddingVertical: 7,
                        borderRadius: Radius.sm,
                        alignItems: "center",
                        backgroundColor: active ? brand.accent : "transparent",
                      }}
                      onPress={() => setSplitType(item.key)}
                    >
                      <Text
                        style={{
                          color: active ? brand.onAccent : semantic.secondaryLabel,
                          fontSize: 12,
                          fontWeight: "700",
                        }}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
                Split Among ({involved.length}/{members.length})
              </Text>
              <View style={{ gap: 8 }}>
                {members.map((m) => {
                  const included = selectedIds.includes(m.uid);
                  return (
                    <View
                      key={`split-${m.uid}`}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        backgroundColor: semantic.surface,
                        borderWidth: 1,
                        borderColor: included ? brand.accent : semantic.border,
                        borderRadius: Radius.md,
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        gap: Spacing.two,
                      }}
                    >
                      <Pressable
                        style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}
                        onPress={() => toggleMember(m.uid)}
                      >
                        <Text style={{ color: included ? brand.accent : semantic.secondaryLabel, fontSize: 14 }}>
                          {included ? "☑" : "☐"}
                        </Text>
                        <Text style={{ color: semantic.label, fontSize: 13, fontWeight: "600" }}>
                          {m.displayName}
                        </Text>
                      </Pressable>

                      {included && splitType !== "equal" ? (
                        <TextInput
                          style={{
                            width: 84,
                            backgroundColor: semantic.surfaceElevated,
                            borderWidth: 1,
                            borderColor: semantic.border,
                            borderRadius: Radius.sm,
                            paddingHorizontal: 8,
                            paddingVertical: 5,
                            color: semantic.label,
                            fontSize: 13,
                            textAlign: "right",
                            fontVariant: ["tabular-nums"],
                          }}
                          keyboardType="decimal-pad"
                          placeholder={splitType === "percentage" ? "%" : group.currencySymbol}
                          placeholderTextColor={semantic.secondaryLabel}
                          value={
                            splitType === "percentage"
                              ? pctShares[m.uid] ?? ""
                              : customShares[m.uid] ?? ""
                          }
                          onChangeText={(txt) => {
                            if (splitType === "percentage") {
                              setPctShares((prev) => ({ ...prev, [m.uid]: txt }));
                            } else {
                              setCustomShares((prev) => ({ ...prev, [m.uid]: txt }));
                            }
                          }}
                        />
                      ) : null}
                    </View>
                  );
                })}
              </View>

              <Text
                style={{
                  color: splitSummary.valid ? brand.income : brand.expense,
                  fontSize: 12,
                  fontWeight: "600",
                }}
              >
                {splitSummary.hint}
              </Text>

              <Pressable
                style={{
                  backgroundColor: brand.accent,
                  borderRadius: Radius.md,
                  paddingVertical: 14,
                  alignItems: "center",
                  marginTop: Spacing.one,
                  opacity: splitSummary.valid ? 1 : 0.5,
                }}
                onPress={handleConfirm}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color={brand.onAccent} />
                ) : (
                  <Text style={{ color: brand.onAccent, fontSize: 15, fontWeight: "800" }}>
                    {editingTx ? "Update Expense" : "Save Split Expense"}
                  </Text>
                )}
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function GroupManageModal({
  visible,
  group,
  busy,
  onClose,
  onRenameGroup,
  onAddDummyMember,
}: {
  visible: boolean;
  group: GroupRecord;
  busy: boolean;
  onClose: () => void;
  onRenameGroup: (nextName: string) => Promise<void>;
  onAddDummyMember: (name: string) => Promise<void>;
}) {
  const { semantic, brand } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [groupName, setGroupName] = useState(group.name);
  const [newMember, setNewMember] = useState("");

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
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
            padding: Spacing.three + 4,
            paddingBottom: insets.bottom + Spacing.four,
            gap: Spacing.three,
          }}
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ color: semantic.label, fontSize: 18, fontWeight: "700" }}>
              Manage Group
            </Text>
            <Pressable
              onPress={() => {
                if (!busy) onClose();
              }}
            >
              <Text style={{ color: semantic.secondaryLabel, fontSize: 15, fontWeight: "600" }}>
                Done
              </Text>
            </Pressable>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
              Group Name
            </Text>
            <View style={{ flexDirection: "row", gap: Spacing.two }}>
              <TextInput
                style={{
                  flex: 1,
                  backgroundColor: semantic.surface,
                  borderWidth: 1,
                  borderColor: semantic.border,
                  borderRadius: Radius.md,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  color: semantic.label,
                  fontSize: 14,
                }}
                value={groupName}
                onChangeText={setGroupName}
              />
              <Pressable
                style={{
                  backgroundColor: brand.accent,
                  borderRadius: Radius.md,
                  paddingHorizontal: 14,
                  justifyContent: "center",
                }}
                onPress={() => onRenameGroup(groupName)}
                disabled={busy || !groupName.trim()}
              >
                <Text style={{ color: brand.onAccent, fontSize: 13, fontWeight: "700" }}>Save</Text>
              </Pressable>
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
              Add Member (Offline / Dummy)
            </Text>
            <View style={{ flexDirection: "row", gap: Spacing.two }}>
              <TextInput
                style={{
                  flex: 1,
                  backgroundColor: semantic.surface,
                  borderWidth: 1,
                  borderColor: semantic.border,
                  borderRadius: Radius.md,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  color: semantic.label,
                  fontSize: 14,
                }}
                placeholder="Member name..."
                placeholderTextColor={semantic.secondaryLabel}
                value={newMember}
                onChangeText={setNewMember}
              />
              <Pressable
                style={{
                  backgroundColor: brand.income,
                  borderRadius: Radius.md,
                  paddingHorizontal: 14,
                  justifyContent: "center",
                }}
                onPress={async () => {
                  if (!newMember.trim()) return;
                  await onAddDummyMember(newMember.trim());
                  setNewMember("");
                }}
                disabled={busy}
              >
                <Text style={{ color: brand.onTint, fontSize: 13, fontWeight: "700" }}>Add</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
