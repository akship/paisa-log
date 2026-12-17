import { GroupSplitType, GroupTransactionBase, GroupTransactionStatus } from "@shared/group-ledger";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/data/firebase/config";

export interface GroupRecord {
  id: string;
  name: string;
  ownerId: string;
  ownerName: string;
  memberLimit: number;
  currency: string;
  currencySymbol: string;
  approvedEditors: string[];
  dummyMembers: { id: string; name: string }[];
  createdAtMs: number;
}

export interface GroupMemberOption {
  uid: string;
  displayName: string;
}

export interface GroupTransactionRecord extends GroupTransactionBase {
  createdAtMs: number;
  deletedBy: string | null;
  deletedByName: string | null;
}

export interface GroupAccessRequest {
  uid: string;
  displayName: string;
  isAnonymous: boolean;
  status: "pending" | "approved" | "rejected";
}

export async function fetchUserGroups(uid: string): Promise<GroupRecord[]> {
  const ownerQuery = query(collection(db, "groups"), where("ownerId", "==", uid));
  const editorQuery = query(
    collection(db, "groups"),
    where("approvedEditors", "array-contains", uid)
  );

  const [ownerSnap, editorSnap] = await Promise.all([getDocs(ownerQuery), getDocs(editorQuery)]);

  const map = new Map<string, GroupRecord>();
  for (const d of [...ownerSnap.docs, ...editorSnap.docs]) {
    if (map.has(d.id)) continue;
    const data = d.data();
    map.set(d.id, {
      id: d.id,
      name: data.name || "Untitled Group",
      ownerId: data.ownerId,
      ownerName: data.ownerName || "Owner",
      memberLimit: data.memberLimit ?? 20,
      currency: data.currency || "INR",
      currencySymbol: data.currencySymbol || "₹",
      approvedEditors: Array.isArray(data.approvedEditors) ? data.approvedEditors : [],
      dummyMembers: Array.isArray(data.dummyMembers) ? data.dummyMembers : [],
      createdAtMs: data.createdAt?.seconds ? data.createdAt.seconds * 1000 : 0,
    });
  }

  return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function createGroupRecord(params: {
  name: string;
  ownerId: string;
  ownerName: string;
  dummyMemberNames: string[];
}): Promise<GroupRecord> {
  const dummyMembers = params.dummyMemberNames
    .map((n) => n.trim())
    .filter(Boolean)
    .map((name, idx) => ({
      id: `dummy_${Date.now()}_${idx}`,
      name,
    }));

  const docRef = await addDoc(collection(db, "groups"), {
    name: params.name.trim(),
    ownerId: params.ownerId,
    ownerName: params.ownerName,
    memberLimit: 20,
    currency: "INR",
    currencySymbol: "₹",
    approvedEditors: [],
    dummyMembers,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    id: docRef.id,
    name: params.name.trim(),
    ownerId: params.ownerId,
    ownerName: params.ownerName,
    memberLimit: 20,
    currency: "INR",
    currencySymbol: "₹",
    approvedEditors: [],
    dummyMembers,
    createdAtMs: Date.now(),
  };
}

export async function fetchGroupMembers(group: GroupRecord): Promise<GroupMemberOption[]> {
  const members: GroupMemberOption[] = [
    { uid: group.ownerId, displayName: group.ownerName || "Owner" },
  ];

  const editorProfiles = await Promise.all(
    group.approvedEditors
      .filter((uid) => uid !== group.ownerId)
      .map(async (uid) => {
        try {
          const snap = await getDoc(doc(db, "public_profiles", uid));
          const name = snap.exists() ? snap.data().displayName : null;
          return { uid, displayName: name || "Member" };
        } catch {
          return { uid, displayName: "Member" };
        }
      })
  );

  members.push(...editorProfiles);

  for (const dm of group.dummyMembers) {
    members.push({ uid: dm.id, displayName: dm.name });
  }

  return members;
}

export async function fetchGroupTransactions(
  groupId: string,
  limitCount = 50
): Promise<GroupTransactionRecord[]> {
  const q = query(
    collection(db, "groups", groupId, "transactions"),
    orderBy("createdAt", "desc"),
    limit(limitCount)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      description: data.description || "",
      amount: Number(data.amount) || 0,
      paidBy: data.paidBy,
      paidByName: data.paidByName || "Member",
      splitType: (data.splitType || "equal") as GroupSplitType,
      splitAmong: data.splitAmong || {},
      status: (data.status || "active") as GroupTransactionStatus,
      deletedBy: data.deletedBy ?? null,
      deletedByName: data.deletedByName ?? null,
      createdAtMs: data.createdAt?.seconds ? data.createdAt.seconds * 1000 : Date.now(),
    };
  });
}

export async function addGroupTransaction(
  groupId: string,
  data: Omit<GroupTransactionRecord, "id" | "createdAtMs">
): Promise<string> {
  const ref = await addDoc(collection(db, "groups", groupId, "transactions"), {
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function editGroupTransaction(
  groupId: string,
  txId: string,
  data: Pick<
    GroupTransactionRecord,
    "description" | "amount" | "paidBy" | "paidByName" | "splitType" | "splitAmong"
  >,
  userId: string,
  userName: string,
  previousAmount: number,
  previousSplitType: GroupSplitType
): Promise<string> {
  const oldRef = doc(db, "groups", groupId, "transactions", txId);
  const snap = await getDoc(oldRef);
  const oldData = snap.data();
  if (!oldData) throw new Error("Transaction not found");

  const currentHistory = Array.isArray(oldData.editHistory) ? oldData.editHistory : [];
  const batch = writeBatch(db);

  batch.update(oldRef, {
    status: "soft_deleted",
    deletedBy: userId,
    deletedByName: userName,
    updatedAt: serverTimestamp(),
    editHistory: [
      ...currentHistory,
      { action: "deleted_for_edit", by: userId, byName: userName, at: new Date() },
    ],
  });

  const newRef = doc(collection(db, "groups", groupId, "transactions"));
  const createdAt =
    oldData.createdAt instanceof Timestamp
      ? Timestamp.fromMillis(oldData.createdAt.toMillis() + 1)
      : serverTimestamp();

  batch.set(newRef, {
    ...oldData,
    ...data,
    status: "active",
    deletedBy: null,
    deletedByName: null,
    createdAt,
    updatedAt: serverTimestamp(),
    editHistory: [
      ...currentHistory,
      {
        action: "edited",
        by: userId,
        byName: userName,
        at: new Date(),
        previousAmount,
        previousSplitType,
      },
    ],
  });

  await batch.commit();
  return newRef.id;
}

export async function softDeleteGroupTransaction(
  groupId: string,
  txId: string,
  deletedBy: string,
  deletedByName: string
): Promise<void> {
  const ref = doc(db, "groups", groupId, "transactions", txId);
  const snap = await getDoc(ref);
  const currentHistory = Array.isArray(snap.data()?.editHistory) ? snap.data()?.editHistory : [];

  await updateDoc(ref, {
    status: "soft_deleted",
    deletedBy,
    deletedByName,
    updatedAt: serverTimestamp(),
    editHistory: [
      ...currentHistory,
      { action: "deleted", by: deletedBy, byName: deletedByName, at: new Date() },
    ],
  });
}

export async function revertGroupTransaction(
  groupId: string,
  txId: string,
  userId: string,
  userName: string
): Promise<void> {
  const ref = doc(db, "groups", groupId, "transactions", txId);
  const snap = await getDoc(ref);
  const currentHistory = Array.isArray(snap.data()?.editHistory) ? snap.data()?.editHistory : [];

  await updateDoc(ref, {
    status: "active",
    deletedBy: null,
    deletedByName: null,
    updatedAt: serverTimestamp(),
    editHistory: [
      ...currentHistory,
      { action: "restored", by: userId, byName: userName, at: new Date() },
    ],
  });
}

export async function recordGroupSettlement(
  groupId: string,
  fromUid: string,
  fromName: string,
  toUid: string,
  toName: string,
  amount: number
): Promise<string> {
  return addGroupTransaction(groupId, {
    description: "Settlement",
    amount,
    paidBy: fromUid,
    paidByName: fromName,
    splitType: "settlement",
    splitAmong: {
      [toUid]: { share: amount, displayName: toName },
    },
    status: "active",
    deletedBy: null,
    deletedByName: null,
  });
}

export async function fetchPendingGroupRequests(groupId: string): Promise<GroupAccessRequest[]> {
  const q = query(
    collection(db, "groups", groupId, "accessRequests"),
    where("status", "==", "pending"),
    orderBy("requestedAt", "asc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      uid: data.uid || d.id,
      displayName: data.displayName || "User",
      isAnonymous: Boolean(data.isAnonymous),
      status: (data.status || "pending") as GroupAccessRequest["status"],
    };
  });
}

export async function rejectGroupAccessRequest(groupId: string, uid: string): Promise<void> {
  await updateDoc(doc(db, "groups", groupId, "accessRequests", uid), { status: "rejected" });
}

export async function approveGroupEditor(
  groupId: string,
  realUid: string,
  realName: string,
  dummyId: string | null
): Promise<void> {
  const groupRef = doc(db, "groups", groupId);
  const snap = await getDoc(groupRef);
  if (!snap.exists()) throw new Error("Group not found");
  const data = snap.data();

  const currentEditors: string[] = Array.isArray(data.approvedEditors) ? data.approvedEditors : [];
  const nextEditors = Array.from(new Set([...currentEditors, realUid]));
  const currentDummies: { id: string; name: string }[] = Array.isArray(data.dummyMembers)
    ? data.dummyMembers
    : [];
  const nextDummies = dummyId ? currentDummies.filter((d) => d.id !== dummyId) : currentDummies;

  const batch = writeBatch(db);
  batch.update(groupRef, {
    approvedEditors: nextEditors,
    dummyMembers: nextDummies,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, "groups", groupId, "accessRequests", realUid), { status: "approved" });

  if (dummyId) {
    const txSnap = await getDocs(collection(db, "groups", groupId, "transactions"));
    txSnap.docs.forEach((docSnap) => {
      const tx = docSnap.data();
      let changed = false;
      const updates: Record<string, unknown> = {};
      if (tx.paidBy === dummyId) {
        updates.paidBy = realUid;
        updates.paidByName = realName;
        changed = true;
      }
      if (tx.splitAmong && tx.splitAmong[dummyId]) {
        const nextSplit = { ...tx.splitAmong };
        const entry = nextSplit[dummyId];
        delete nextSplit[dummyId];
        nextSplit[realUid] = { share: entry.share, displayName: realName };
        updates.splitAmong = nextSplit;
        changed = true;
      }
      if (changed) batch.update(docSnap.ref, updates);
    });
  }

  await batch.commit();
}

export async function renameGroupRecord(groupId: string, name: string): Promise<void> {
  await updateDoc(doc(db, "groups", groupId), {
    name: name.trim(),
    updatedAt: serverTimestamp(),
  });
}

export async function addGroupDummyMember(
  groupId: string,
  existingDummies: { id: string; name: string }[],
  memberName: string
): Promise<{ id: string; name: string }[]> {
  const newMember = { id: `dummy_${Date.now()}`, name: memberName.trim() };
  const nextDummies = [...existingDummies, newMember];
  await updateDoc(doc(db, "groups", groupId), {
    dummyMembers: nextDummies,
    updatedAt: serverTimestamp(),
  });
  return nextDummies;
}
