import {
  computeGroupBalances,
  GroupMemberSplit,
  GroupSettlement,
  simplifyGroupDebts,
} from "@shared/group-ledger";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlassBackdrop } from "@/components/glass-backdrop";
import { FormMaxWidth, Radius, Spacing, useAppTheme } from "@/constants/theme";
import {
  addGroupDummyMember,
  addGroupTransaction,
  approveGroupEditor,
  createGroupRecord,
  editGroupTransaction,
  fetchGroupMembers,
  fetchGroupTransactions,
  fetchPendingGroupRequests,
  fetchUserGroups,
  GroupAccessRequest,
  GroupMemberOption,
  GroupRecord,
  GroupTransactionRecord,
  recordGroupSettlement,
  rejectGroupAccessRequest,
  renameGroupRecord,
  revertGroupTransaction,
  softDeleteGroupTransaction,
} from "@/data/repositories/groups-repository";
import { useAuth } from "@/features/auth/auth-context";
import {
  CreateGroupModal,
  GroupExpenseModal,
  GroupManageModal,
} from "@/screens/profile/group-modals";

export function GroupsView({ onBack }: { onBack: () => void }) {
  const { user, preferences } = useAuth();
  const { semantic, brand } = useAppTheme();
  const insets = useSafeAreaInsets();

  const [groups, setGroups] = useState<GroupRecord[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(true);
  const [selectedGroup, setSelectedGroup] = useState<GroupRecord | null>(null);
  const [members, setMembers] = useState<GroupMemberOption[]>([]);
  const [groupTxs, setGroupTxs] = useState<GroupTransactionRecord[]>([]);
  const [pendingRequests, setPendingRequests] = useState<GroupAccessRequest[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<GroupTransactionRecord | null>(null);
  const [savingTx, setSavingTx] = useState(false);

  const [manageOpen, setManageOpen] = useState(false);
  const [managing, setManaging] = useState(false);
  const [showDeleted, setShowDeleted] = useState(false);

  const displayName = preferences?.customDisplayName || user?.displayName || "Me";

  const refreshGroupsList = useCallback(async () => {
    if (!user) return;
    setLoadingGroups(true);
    try {
      const list = await fetchUserGroups(user.uid);
      setGroups(list);
    } finally {
      setLoadingGroups(false);
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    if (!user) return;
    fetchUserGroups(user.uid)
      .then((list) => {
        if (active) setGroups(list);
      })
      .finally(() => {
        if (active) setLoadingGroups(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const loadGroupDetail = useCallback(
    async (g: GroupRecord) => {
      setSelectedGroup(g);
      setLoadingDetail(true);
      try {
        const isOwner = user?.uid === g.ownerId;
        const [m, txs, reqs] = await Promise.all([
          fetchGroupMembers(g),
          fetchGroupTransactions(g.id),
          isOwner ? fetchPendingGroupRequests(g.id) : Promise.resolve([]),
        ]);
        setMembers(m);
        setGroupTxs(txs);
        setPendingRequests(reqs);
      } finally {
        setLoadingDetail(false);
      }
    },
    [user?.uid]
  );

  const balances = useMemo(() => computeGroupBalances(groupTxs), [groupTxs]);
  const settlements = useMemo(() => simplifyGroupDebts(balances), [balances]);
  const activeTxs = useMemo(() => groupTxs.filter((t) => t.status === "active"), [groupTxs]);
  const deletedTxs = useMemo(() => groupTxs.filter((t) => t.status === "soft_deleted"), [groupTxs]);

  const isOwner = user?.uid === selectedGroup?.ownerId;

  const handleCreateGroup = async (name: string, dummyNames: string[]) => {
    if (!user) return;
    setCreating(true);
    try {
      const created = await createGroupRecord({
        name,
        ownerId: user.uid,
        ownerName: displayName,
        dummyMemberNames: dummyNames,
      });
      setGroups((prev) => [created, ...prev]);
      setCreateOpen(false);
    } catch (err) {
      Alert.alert("Create Failed", err instanceof Error ? err.message : "Could not create group");
    } finally {
      setCreating(false);
    }
  };

  const handleSaveExpense = async (payload: {
    description: string;
    amount: number;
    paidBy: GroupMemberOption;
    splitType: "equal" | "percentage" | "custom";
    splitAmong: Record<string, GroupMemberSplit>;
  }) => {
    if (!user || !selectedGroup) return;
    setSavingTx(true);
    try {
      if (editingTx) {
        const newId = await editGroupTransaction(
          selectedGroup.id,
          editingTx.id,
          {
            description: payload.description,
            amount: payload.amount,
            paidBy: payload.paidBy.uid,
            paidByName: payload.paidBy.displayName,
            splitType: payload.splitType,
            splitAmong: payload.splitAmong,
          },
          user.uid,
          displayName,
          editingTx.amount,
          editingTx.splitType
        );
        setGroupTxs((prev) => [
          {
            id: newId,
            description: payload.description,
            amount: payload.amount,
            paidBy: payload.paidBy.uid,
            paidByName: payload.paidBy.displayName,
            splitType: payload.splitType,
            splitAmong: payload.splitAmong,
            status: "active",
            deletedBy: null,
            deletedByName: null,
            createdAtMs: editingTx.createdAtMs + 1,
          },
          ...prev.map((t) =>
            t.id === editingTx.id
              ? { ...t, status: "soft_deleted" as const, deletedBy: user.uid, deletedByName: displayName }
              : t
          ),
        ]);
      } else {
        const id = await addGroupTransaction(selectedGroup.id, {
          description: payload.description,
          amount: payload.amount,
          paidBy: payload.paidBy.uid,
          paidByName: payload.paidBy.displayName,
          splitType: payload.splitType,
          splitAmong: payload.splitAmong,
          status: "active",
          deletedBy: null,
          deletedByName: null,
        });
        setGroupTxs((prev) => [
          {
            id,
            description: payload.description,
            amount: payload.amount,
            paidBy: payload.paidBy.uid,
            paidByName: payload.paidBy.displayName,
            splitType: payload.splitType,
            splitAmong: payload.splitAmong,
            status: "active",
            deletedBy: null,
            deletedByName: null,
            createdAtMs: Date.now(),
          },
          ...prev,
        ]);
      }
      setTxModalOpen(false);
      setEditingTx(null);
    } catch (err) {
      Alert.alert("Save Failed", err instanceof Error ? err.message : "Could not save expense");
    } finally {
      setSavingTx(false);
    }
  };

  const confirmDeleteTx = (tx: GroupTransactionRecord) => {
    if (!user || !selectedGroup) return;
    Alert.alert("Cross Out Expense", `"${tx.description}" (${selectedGroup.currencySymbol}${tx.amount})`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Cross Out",
        style: "destructive",
        onPress: async () => {
          try {
            await softDeleteGroupTransaction(selectedGroup.id, tx.id, user.uid, displayName);
            setGroupTxs((prev) =>
              prev.map((t) =>
                t.id === tx.id
                  ? { ...t, status: "soft_deleted", deletedBy: user.uid, deletedByName: displayName }
                  : t
              )
            );
          } catch (err) {
            Alert.alert("Action Failed", err instanceof Error ? err.message : "Could not cross out");
          }
        },
      },
    ]);
  };

  const handleRestoreTx = async (tx: GroupTransactionRecord) => {
    if (!user || !selectedGroup) return;
    try {
      await revertGroupTransaction(selectedGroup.id, tx.id, user.uid, displayName);
      setGroupTxs((prev) =>
        prev.map((t) =>
          t.id === tx.id ? { ...t, status: "active", deletedBy: null, deletedByName: null } : t
        )
      );
    } catch (err) {
      Alert.alert("Restore Failed", err instanceof Error ? err.message : "Could not restore");
    }
  };

  const confirmSettle = (s: GroupSettlement) => {
    if (!selectedGroup) return;
    Alert.alert(
      "Record Settlement",
      `${s.fromName} pays ${s.toName} ${selectedGroup.currencySymbol}${s.amount.toLocaleString("en-IN")}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Settle Up",
          onPress: async () => {
            try {
              const id = await recordGroupSettlement(
                selectedGroup.id,
                s.fromUid,
                s.fromName,
                s.toUid,
                s.toName,
                s.amount
              );
              setGroupTxs((prev) => [
                {
                  id,
                  description: "Settlement",
                  amount: s.amount,
                  paidBy: s.fromUid,
                  paidByName: s.fromName,
                  splitType: "settlement",
                  splitAmong: { [s.toUid]: { share: s.amount, displayName: s.toName } },
                  status: "active",
                  deletedBy: null,
                  deletedByName: null,
                  createdAtMs: Date.now(),
                },
                ...prev,
              ]);
            } catch (err) {
              Alert.alert(
                "Settlement Failed",
                err instanceof Error ? err.message : "Could not record settlement"
              );
            }
          },
        },
      ]
    );
  };

  const handleApproveRequest = async (req: GroupAccessRequest) => {
    if (!selectedGroup) return;
    try {
      await approveGroupEditor(selectedGroup.id, req.uid, req.displayName, null);
      setPendingRequests((prev) => prev.filter((r) => r.uid !== req.uid));
      const updatedGroup: GroupRecord = {
        ...selectedGroup,
        approvedEditors: Array.from(new Set([...selectedGroup.approvedEditors, req.uid])),
      };
      setSelectedGroup(updatedGroup);
      setGroups((prev) => prev.map((g) => (g.id === updatedGroup.id ? updatedGroup : g)));
      setMembers((prev) =>
        prev.some((m) => m.uid === req.uid)
          ? prev
          : [...prev, { uid: req.uid, displayName: req.displayName }]
      );
    } catch (err) {
      Alert.alert("Approve Failed", err instanceof Error ? err.message : "Could not approve");
    }
  };

  const handleRejectRequest = async (req: GroupAccessRequest) => {
    if (!selectedGroup) return;
    try {
      await rejectGroupAccessRequest(selectedGroup.id, req.uid);
      setPendingRequests((prev) => prev.filter((r) => r.uid !== req.uid));
    } catch (err) {
      Alert.alert("Reject Failed", err instanceof Error ? err.message : "Could not reject");
    }
  };

  return (
    <GlassBackdrop>
      <ScrollView
        style={{ flex: 1 }}
        refreshControl={
          <RefreshControl
            refreshing={selectedGroup ? loadingDetail : loadingGroups}
            onRefresh={() => (selectedGroup ? loadGroupDetail(selectedGroup) : refreshGroupsList())}
            tintColor={brand.accent}
          />
        }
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
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.two, flex: 1 }}>
            <Pressable
              style={({ pressed }) => ({
                backgroundColor: pressed ? semantic.surfaceElevated : semantic.surface,
                borderWidth: 1,
                borderColor: semantic.border,
                borderRadius: Radius.pill,
                paddingHorizontal: 12,
                paddingVertical: 6,
              })}
              onPress={() => {
                if (selectedGroup) {
                  setSelectedGroup(null);
                  setShowDeleted(false);
                } else {
                  onBack();
                }
              }}
            >
              <Text style={{ color: semantic.label, fontSize: 13, fontWeight: "600" }}>‹ Back</Text>
            </Pressable>
            <Text style={{ color: semantic.label, fontSize: 19, fontWeight: "700", flex: 1 }} numberOfLines={1}>
              {selectedGroup ? selectedGroup.name : "Shared Groups"}
            </Text>
          </View>
          {selectedGroup && isOwner ? (
            <Pressable
              style={{
                backgroundColor: semantic.surface,
                borderWidth: 1,
                borderColor: semantic.border,
                borderRadius: Radius.pill,
                paddingHorizontal: 11,
                paddingVertical: 7,
              }}
              onPress={() => setManageOpen(true)}
            >
              <Text style={{ color: semantic.label, fontSize: 12, fontWeight: "600" }}>Manage</Text>
            </Pressable>
          ) : null}
          <Pressable
            style={{
              backgroundColor: brand.accent,
              borderRadius: Radius.pill,
              paddingHorizontal: 13,
              paddingVertical: 7,
            }}
            onPress={() => {
              if (selectedGroup) {
                setEditingTx(null);
                setTxModalOpen(true);
              } else {
                setCreateOpen(true);
              }
            }}
          >
            <Text style={{ color: brand.onAccent, fontSize: 12, fontWeight: "700" }}>
              {selectedGroup ? "+ Expense" : "+ Group"}
            </Text>
          </Pressable>
        </View>

        {!selectedGroup ? (
          loadingGroups && groups.length === 0 ? (
            <ActivityIndicator color={brand.accent} style={{ marginTop: Spacing.five }} />
          ) : groups.length === 0 ? (
            <View
              style={{
                backgroundColor: semantic.surface,
                borderWidth: 1,
                borderColor: semantic.border,
                borderRadius: Radius.lg,
                padding: Spacing.four,
                alignItems: "center",
                gap: Spacing.two,
              }}
            >
              <Text style={{ color: semantic.label, fontSize: 15, fontWeight: "700" }}>
                No groups yet
              </Text>
              <Text style={{ color: semantic.secondaryLabel, fontSize: 13, textAlign: "center" }}>
                Create a group to split bills and settle up with friends.
              </Text>
            </View>
          ) : (
            <View style={{ gap: Spacing.two }}>
              {groups.map((g) => (
                <Pressable
                  key={g.id}
                  style={({ pressed }) => ({
                    backgroundColor: pressed ? semantic.surfaceElevated : semantic.surface,
                    borderWidth: 1,
                    borderColor: semantic.border,
                    borderTopColor: semantic.borderTopSheen,
                    borderRadius: Radius.lg,
                    padding: Spacing.three,
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                  })}
                  onPress={() => loadGroupDetail(g)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: semantic.label, fontSize: 16, fontWeight: "700" }}>
                      {g.name}
                    </Text>
                    <Text style={{ color: semantic.secondaryLabel, fontSize: 12, marginTop: 2 }}>
                      Owner: {g.ownerName} · {g.approvedEditors.length + g.dummyMembers.length + 1} members
                    </Text>
                  </View>
                  <Text style={{ color: brand.accent, fontSize: 16, fontWeight: "700" }}>›</Text>
                </Pressable>
              ))}
            </View>
          )
        ) : loadingDetail && groupTxs.length === 0 ? (
          <ActivityIndicator color={brand.accent} style={{ marginTop: Spacing.five }} />
        ) : (
          <>
            {/* Owner Pending Access Requests */}
            {isOwner && pendingRequests.length > 0 ? (
              <View
                style={{
                  backgroundColor: brand.accentTint,
                  borderWidth: 1,
                  borderColor: brand.accent,
                  borderRadius: Radius.lg,
                  padding: Spacing.three,
                  gap: Spacing.two,
                }}
              >
                <Text style={{ color: brand.accent, fontSize: 13, fontWeight: "700" }}>
                  Access Requests ({pendingRequests.length})
                </Text>
                {pendingRequests.map((req) => (
                  <View
                    key={req.uid}
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <Text style={{ color: semantic.label, fontSize: 13, fontWeight: "600", flex: 1 }}>
                      {req.displayName}
                    </Text>
                    <Pressable
                      style={{
                        backgroundColor: brand.income,
                        borderRadius: Radius.sm,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                      }}
                      onPress={() => handleApproveRequest(req)}
                    >
                      <Text style={{ color: brand.onTint, fontSize: 11, fontWeight: "700" }}>
                        Approve
                      </Text>
                    </Pressable>
                    <Pressable
                      style={{
                        backgroundColor: brand.expenseTint,
                        borderWidth: 1,
                        borderColor: brand.expense,
                        borderRadius: Radius.sm,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                      }}
                      onPress={() => handleRejectRequest(req)}
                    >
                      <Text style={{ color: brand.expense, fontSize: 11, fontWeight: "700" }}>
                        Reject
                      </Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}

            {/* Balances & Settlements Card */}
            <View
              style={{
                backgroundColor: semantic.surface,
                borderWidth: 1,
                borderColor: semantic.border,
                borderTopColor: semantic.borderTopSheen,
                borderRadius: Radius.lg,
                padding: Spacing.three,
                gap: Spacing.two + 2,
              }}
            >
              <Text style={{ color: semantic.label, fontSize: 14, fontWeight: "700" }}>
                Settlements
              </Text>
              {settlements.length === 0 ? (
                <Text style={{ color: brand.income, fontSize: 13, fontWeight: "600" }}>
                  All settled up!
                </Text>
              ) : (
                settlements.map((s, idx) => (
                  <View
                    key={`${s.fromUid}_${s.toUid}_${idx}`}
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <Text style={{ color: semantic.label, fontSize: 13, flex: 1 }}>
                      {s.fromName} → {s.toName}
                    </Text>
                    <Text
                      selectable
                      style={{
                        color: brand.expense,
                        fontSize: 13,
                        fontWeight: "700",
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {selectedGroup.currencySymbol}
                      {s.amount.toLocaleString("en-IN")}
                    </Text>
                    <Pressable
                      style={{
                        backgroundColor: brand.incomeTint,
                        borderWidth: 1,
                        borderColor: brand.income,
                        borderRadius: Radius.sm,
                        paddingHorizontal: 9,
                        paddingVertical: 4,
                      }}
                      onPress={() => confirmSettle(s)}
                    >
                      <Text style={{ color: brand.income, fontSize: 11, fontWeight: "700" }}>
                        Settle
                      </Text>
                    </Pressable>
                  </View>
                ))
              )}

              {balances.length > 0 ? (
                <View
                  style={{
                    borderTopWidth: 1,
                    borderTopColor: semantic.border,
                    paddingTop: Spacing.two,
                    gap: 4,
                  }}
                >
                  <Text style={{ color: semantic.secondaryLabel, fontSize: 11, fontWeight: "700" }}>
                    Net Balances
                  </Text>
                  {balances.map((b) => {
                    const zero = Math.abs(b.netBalance) < 0.01;
                    const pos = b.netBalance > 0;
                    return (
                      <View
                        key={b.uid}
                        style={{ flexDirection: "row", justifyContent: "space-between" }}
                      >
                        <Text style={{ color: semantic.secondaryLabel, fontSize: 12 }}>
                          {b.displayName}
                        </Text>
                        <Text
                          style={{
                            color: zero
                              ? semantic.secondaryLabel
                              : pos
                              ? brand.income
                              : brand.expense,
                            fontSize: 12,
                            fontWeight: "700",
                            fontVariant: ["tabular-nums"],
                          }}
                        >
                          {zero
                            ? "Settled"
                            : `${pos ? "+" : "-"}${selectedGroup.currencySymbol}${Math.abs(
                                b.netBalance
                              ).toLocaleString("en-IN")}`}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </View>

            {/* Expenses List */}
            <View style={{ gap: Spacing.two }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ color: semantic.label, fontSize: 14, fontWeight: "700" }}>
                  Expenses ({activeTxs.length})
                </Text>
                <Text style={{ color: semantic.secondaryLabel, fontSize: 11 }}>
                  Tap to edit · Hold to cross out
                </Text>
              </View>
              {activeTxs.length === 0 ? (
                <Text style={{ color: semantic.secondaryLabel, fontSize: 13 }}>
                  No expenses yet. Tap + Expense to split a bill.
                </Text>
              ) : (
                activeTxs.map((tx) => {
                  const isSettlement = tx.splitType === "settlement";
                  const recipient = isSettlement
                    ? Object.values(tx.splitAmong)[0]?.displayName ?? ""
                    : "";
                  return (
                    <Pressable
                      key={tx.id}
                      style={({ pressed }) => ({
                        backgroundColor: pressed ? semantic.surfaceElevated : semantic.surface,
                        borderWidth: 1,
                        borderColor: isSettlement ? brand.income : semantic.border,
                        borderRadius: Radius.lg,
                        paddingHorizontal: Spacing.three,
                        paddingVertical: 12,
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "center",
                      })}
                      onPress={() => {
                        if (!isSettlement) {
                          setEditingTx(tx);
                          setTxModalOpen(true);
                        }
                      }}
                      onLongPress={() => confirmDeleteTx(tx)}
                    >
                      <View style={{ flex: 1, marginRight: 10 }}>
                        <Text style={{ color: semantic.label, fontSize: 14, fontWeight: "600" }}>
                          {isSettlement ? `🤝 ${tx.paidByName} → ${recipient}` : tx.description}
                        </Text>
                        <Text style={{ color: semantic.secondaryLabel, fontSize: 12, marginTop: 2 }}>
                          {isSettlement
                            ? "Settlement"
                            : `Paid by ${tx.paidByName} · ${tx.splitType} (${
                                Object.keys(tx.splitAmong).length
                              })`}
                        </Text>
                      </View>
                      <Text
                        selectable
                        style={{
                          color: isSettlement ? brand.income : semantic.label,
                          fontSize: 15,
                          fontWeight: "700",
                          fontVariant: ["tabular-nums"],
                        }}
                      >
                        {selectedGroup.currencySymbol}
                        {tx.amount.toLocaleString("en-IN")}
                      </Text>
                    </Pressable>
                  );
                })
              )}
            </View>

            {/* Crossed-Out History + Restore */}
            {deletedTxs.length > 0 ? (
              <View style={{ gap: Spacing.two }}>
                <Pressable onPress={() => setShowDeleted((s) => !s)}>
                  <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
                    {showDeleted
                      ? `Hide crossed-out (${deletedTxs.length}) ▴`
                      : `Show crossed-out (${deletedTxs.length}) ▾`}
                  </Text>
                </Pressable>
                {showDeleted
                  ? deletedTxs.map((tx) => (
                      <View
                        key={tx.id}
                        style={{
                          backgroundColor: semantic.surface,
                          borderWidth: 1,
                          borderColor: semantic.border,
                          borderRadius: Radius.md,
                          paddingHorizontal: Spacing.three,
                          paddingVertical: 10,
                          flexDirection: "row",
                          justifyContent: "space-between",
                          alignItems: "center",
                          opacity: 0.7,
                          gap: 8,
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text
                            style={{
                              color: semantic.secondaryLabel,
                              fontSize: 13,
                              textDecorationLine: "line-through",
                            }}
                          >
                            {tx.description} ({selectedGroup.currencySymbol}
                            {tx.amount})
                          </Text>
                        </View>
                        <Pressable
                          style={{
                            backgroundColor: brand.accentTint,
                            borderWidth: 1,
                            borderColor: brand.accent,
                            borderRadius: Radius.sm,
                            paddingHorizontal: 10,
                            paddingVertical: 4,
                          }}
                          onPress={() => handleRestoreTx(tx)}
                        >
                          <Text style={{ color: brand.accent, fontSize: 11, fontWeight: "700" }}>
                            Restore
                          </Text>
                        </Pressable>
                      </View>
                    ))
                  : null}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      <CreateGroupModal
        visible={createOpen}
        creating={creating}
        onClose={() => setCreateOpen(false)}
        onCreate={handleCreateGroup}
      />

      {selectedGroup ? (
        <GroupExpenseModal
          key={`${editingTx?.id ?? "new"}-${txModalOpen}`}
          visible={txModalOpen}
          group={selectedGroup}
          members={members}
          currentUserId={user?.uid ?? ""}
          editingTx={editingTx}
          saving={savingTx}
          onClose={() => {
            setTxModalOpen(false);
            setEditingTx(null);
          }}
          onSubmit={handleSaveExpense}
        />
      ) : null}

      {selectedGroup ? (
        <GroupManageModal
          key={`${selectedGroup.id}-${manageOpen}`}
          visible={manageOpen}
          group={selectedGroup}
          busy={managing}
          onClose={() => setManageOpen(false)}
          onRenameGroup={async (nextName) => {
            setManaging(true);
            try {
              await renameGroupRecord(selectedGroup.id, nextName);
              const updated = { ...selectedGroup, name: nextName.trim() };
              setSelectedGroup(updated);
              setGroups((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
              setManageOpen(false);
            } catch (err) {
              Alert.alert("Rename Failed", err instanceof Error ? err.message : "Could not rename");
            } finally {
              setManaging(false);
            }
          }}
          onAddDummyMember={async (name) => {
            setManaging(true);
            try {
              const nextDummies = await addGroupDummyMember(
                selectedGroup.id,
                selectedGroup.dummyMembers,
                name
              );
              const updated = { ...selectedGroup, dummyMembers: nextDummies };
              setSelectedGroup(updated);
              setGroups((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
              setMembers(await fetchGroupMembers(updated));
            } catch (err) {
              Alert.alert("Add Failed", err instanceof Error ? err.message : "Could not add member");
            } finally {
              setManaging(false);
            }
          }}
        />
      ) : null}
    </GlassBackdrop>
  );
}
