import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  onSnapshot,
  serverTimestamp,
  QueryDocumentSnapshot,
  QueryConstraint,
  Unsubscribe,
  writeBatch,
  deleteField,
  Timestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import { Group, Transaction, AccessRequest, UserProfile, SplitType, TransactionStatus, MemberSplit } from '@/types';
import { computeEqualSplit } from './ledgerUtils';

// ─── Users ───────────────────────────────────────────────────────────────────

export async function upsertUser(profile: Omit<UserProfile, 'createdAt'>): Promise<void> {
  const ref = doc(db, 'public_profiles', profile.uid);
  const snap = await getDoc(ref);

  if (!snap.exists()) {
    await setDoc(ref, {
      ...profile,
      createdAt: serverTimestamp(),
      ...(profile.isAnonymous
        ? { expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) }
        : {}),
    });
  } else {
    await updateDoc(ref, {
      displayName: profile.displayName,
      photoURL: profile.photoURL,
      isAnonymous: profile.isAnonymous,
      expiresAt: profile.isAnonymous
        ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        : deleteField(),
    });
  }
}

export async function getUser(uid: string): Promise<UserProfile | null> {
  const snap = await getDoc(doc(db, 'public_profiles', uid));
  return snap.exists() ? ({ ...snap.data(), uid: snap.id } as UserProfile) : null;
}

// ─── Groups ──────────────────────────────────────────────────────────────────

export async function createGroup(data: Omit<Group, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const ref = await addDoc(collection(db, 'groups'), {
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function getGroup(groupId: string): Promise<Group | null> {
  const snap = await getDoc(doc(db, 'groups', groupId));
  return snap.exists() ? ({ ...snap.data(), id: snap.id } as Group) : null;
}

export function subscribeToGroup(groupId: string, callback: (group: Group | null) => void): Unsubscribe {
  return onSnapshot(doc(db, 'groups', groupId), (snap) => {
    callback(snap.exists() ? ({ ...snap.data(), id: snap.id } as Group) : null);
  });
}

export async function updateGroup(groupId: string, data: Partial<Group>): Promise<void> {
  await updateDoc(doc(db, 'groups', groupId), { ...data, updatedAt: serverTimestamp() });
}

export async function deleteGroupAndData(groupId: string): Promise<void> {
  const deleteSubcollectionInChunks = async (collectionPath: string) => {
    const q = query(collection(db, collectionPath));
    const snap = await getDocs(q);

    let batch = writeBatch(db);
    let count = 0;

    for (const document of snap.docs) {
      batch.delete(document.ref);
      count++;

      if (count === 500) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    }

    if (count > 0) {
      await batch.commit();
    }
  };

  await deleteSubcollectionInChunks(`groups/${groupId}/transactions`);
  await deleteSubcollectionInChunks(`groups/${groupId}/accessRequests`);
  await deleteDoc(doc(db, 'groups', groupId));
}

export function subscribeToUserGroups(
  uid: string,
  callback: (groups: Group[]) => void
): Unsubscribe {
  const ownerQuery = query(collection(db, 'groups'), where('ownerId', '==', uid));
  const editorQuery = query(collection(db, 'groups'), where('approvedEditors', 'array-contains', uid));

  const results: { owner: Group[]; editor: Group[] } = { owner: [], editor: [] };

  const merge = () => {
    const all = [...results.owner, ...results.editor];
    const seen = new Set<string>();
    const unique = all.filter((g) => !seen.has(g.id) && seen.add(g.id));
    callback(unique.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0)));
  };

  const unsub1 = onSnapshot(ownerQuery, (snap) => {
    results.owner = snap.docs.map((d) => ({ ...d.data(), id: d.id } as Group));
    merge();
  });
  const unsub2 = onSnapshot(editorQuery, (snap) => {
    results.editor = snap.docs.map((d) => ({ ...d.data(), id: d.id } as Group));
    merge();
  });

  return () => { unsub1(); unsub2(); };
}

// ─── Transactions ─────────────────────────────────────────────────────────────

export const TRANSACTIONS_PAGE_SIZE = 20;

export async function addTransaction(
  groupId: string,
  data: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const ref = await addDoc(collection(db, 'groups', groupId, 'transactions'), {
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export function subscribeToTransactions(
  groupId: string,
  callback: (txs: Transaction[], lastDoc: QueryDocumentSnapshot | null) => void,
  lastDoc?: QueryDocumentSnapshot | null,
  pageSize: number = TRANSACTIONS_PAGE_SIZE
): Unsubscribe {
  const constraints: QueryConstraint[] = [
    orderBy('createdAt', 'desc'),
    limit(pageSize),
  ];
  if (lastDoc) constraints.push(startAfter(lastDoc));

  const q = query(collection(db, 'groups', groupId, 'transactions'), ...constraints);

  return onSnapshot(q, (snap) => {
    const txs = snap.docs.map((d) => ({ ...d.data(), id: d.id } as Transaction));
    callback(txs, snap.docs[snap.docs.length - 1] ?? null);
  });
}

export async function softDeleteTransaction(
  groupId: string,
  txId: string,
  deletedBy: string,
  deletedByName: string
): Promise<void> {
  const ref = doc(db, 'groups', groupId, 'transactions', txId);
  const snap = await getDoc(ref);
  const currentHistory = snap.data()?.editHistory || [];

  await updateDoc(ref, {
    status: 'soft_deleted',
    deletedBy,
    deletedByName,
    updatedAt: serverTimestamp(),
    editHistory: [...currentHistory, {
      action: 'deleted',
      by: deletedBy,
      byName: deletedByName,
      at: new Date(),
    }],
  });
}

export async function revertTransaction(
  groupId: string,
  txId: string,
  userId: string,
  userName: string
): Promise<void> {
  const ref = doc(db, 'groups', groupId, 'transactions', txId);
  const snap = await getDoc(ref);
  const currentHistory = snap.data()?.editHistory || [];

  await updateDoc(ref, {
    status: 'active',
    deletedBy: null,
    deletedByName: null,
    updatedAt: serverTimestamp(),
    editHistory: [...currentHistory, {
      action: 'restored',
      by: userId,
      byName: userName,
      at: new Date(),
    }],
  });
}

export async function editTransaction(
  groupId: string,
  txId: string,
  data: Partial<Transaction>,
  userId: string,
  userName: string,
  previousAmount?: number,
  previousSplitType?: string
): Promise<void> {
  const oldRef = doc(db, 'groups', groupId, 'transactions', txId);
  const snap = await getDoc(oldRef);
  const oldData = snap.data() as Transaction | undefined;

  if (!oldData) throw new Error('Transaction not found');

  const currentHistory = oldData.editHistory || [];
  const batch = writeBatch(db);

  batch.update(oldRef, {
    status: 'soft_deleted',
    deletedBy: userId,
    deletedByName: userName,
    updatedAt: serverTimestamp(),
    editHistory: [...currentHistory, {
      action: 'deleted_for_edit',
      by: userId,
      byName: userName,
      at: new Date(),
    }],
  });

  const newRef = doc(collection(db, 'groups', groupId, 'transactions'));
  const createdAt = oldData.createdAt instanceof Timestamp
    ? Timestamp.fromMillis(oldData.createdAt.toMillis() + 1)
    : oldData.createdAt;

  batch.set(newRef, {
    ...oldData,
    ...data,
    status: 'active',
    deletedBy: null,
    deletedByName: null,
    createdAt,
    updatedAt: serverTimestamp(),
    editHistory: [...currentHistory, {
      action: 'edited',
      by: userId,
      byName: userName,
      at: new Date(),
      previousAmount,
      previousSplitType,
    }],
  });

  await batch.commit();
}

export function subscribeToAllTransactions(
  groupId: string,
  callback: (txs: Transaction[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'groups', groupId, 'transactions'),
    orderBy('createdAt', 'asc')
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ ...d.data(), id: d.id } as Transaction)));
  });
}

// ─── Access Requests ──────────────────────────────────────────────────────────

export async function createAccessRequest(
  groupId: string,
  request: Omit<AccessRequest, 'requestedAt'>
): Promise<void> {
  await setDoc(doc(db, 'groups', groupId, 'accessRequests', request.uid), {
    ...request,
    requestedAt: serverTimestamp(),
  });
}

export function subscribeToPendingRequests(
  groupId: string,
  callback: (requests: AccessRequest[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'groups', groupId, 'accessRequests'),
    where('status', '==', 'pending'),
    orderBy('requestedAt', 'asc')
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ ...d.data() } as AccessRequest)));
  });
}

export async function getAccessRequest(
  groupId: string,
  uid: string
): Promise<AccessRequest | null> {
  const snap = await getDoc(doc(db, 'groups', groupId, 'accessRequests', uid));
  return snap.exists() ? (snap.data() as AccessRequest) : null;
}

export async function updateAccessRequest(
  groupId: string,
  uid: string,
  status: 'approved' | 'rejected'
): Promise<void> {
  await updateDoc(doc(db, 'groups', groupId, 'accessRequests', uid), { status });
}

export async function approveEditor(groupId: string, uid: string): Promise<void> {
  const group = await getGroup(groupId);
  if (!group) throw new Error('Group not found');
  const editors = Array.from(new Set([...group.approvedEditors, uid]));
  await updateGroup(groupId, { approvedEditors: editors });
  await updateAccessRequest(groupId, uid, 'approved');
}

export async function revokeEditor(groupId: string, uid: string): Promise<void> {
  const group = await getGroup(groupId);
  if (!group) throw new Error('Group not found');
  const editors = group.approvedEditors.filter((e) => e !== uid);
  await updateGroup(groupId, { approvedEditors: editors });
}

export async function approveEditorAndReplaceDummy(
  groupId: string,
  realUid: string,
  realName: string,
  dummyId: string | null
): Promise<void> {
  const group = await getGroup(groupId);
  if (!group) throw new Error('Group not found');

  const editors = Array.from(new Set([...group.approvedEditors, realUid]));
  const updates: Partial<Group> = { approvedEditors: editors };

  if (dummyId) {
    const dummyMembers = group.dummyMembers || [];
    updates.dummyMembers = dummyMembers.filter((m) => m.id !== dummyId);

    const txQuery = query(collection(db, 'groups', groupId, 'transactions'));
    const txSnap = await getDocs(txQuery);

    const batch = writeBatch(db);
    let count = 0;

    txSnap.docs.forEach((docSnap) => {
      const tx = docSnap.data() as Transaction;
      let changed = false;
      const txUpdates: Partial<Transaction> = {};

      if (tx.paidBy === dummyId) {
        txUpdates.paidBy = realUid;
        txUpdates.paidByName = realName;
        changed = true;
      }

      if (tx.splitAmong && tx.splitAmong[dummyId]) {
        txUpdates.splitAmong = { ...tx.splitAmong };
        txUpdates.splitAmong[realUid] = {
          share: tx.splitAmong[dummyId].share,
          displayName: realName,
        };
        delete txUpdates.splitAmong[dummyId];
        changed = true;
      }

      if (changed) {
        batch.update(docSnap.ref, txUpdates);
        count++;
      }
    });

    if (count > 0) {
      await batch.commit();
    }
  }

  await updateGroup(groupId, updates);
  await updateAccessRequest(groupId, realUid, 'approved');
}

export async function updateGroupMemberLimit(
  groupId: string,
  newLimit: number,
  updateExistingTxns: boolean
): Promise<void> {
  const group = await getGroup(groupId);
  if (!group) throw new Error('Group not found');

  const currentLimit = group.memberLimit;
  if (newLimit === currentLimit) return;

  const updates: Partial<Group> = { memberLimit: newLimit };
  const currentDummies = group.dummyMembers || [];
  const realMembersCount = group.approvedEditors.length;

  let newDummies = [...currentDummies];

  if (newLimit > currentLimit) {
    let maxNum = 0;
    for (const d of currentDummies) {
      const match = d.name.match(/Member (\d+)/);
      if (match) {
        maxNum = Math.max(maxNum, parseInt(match[1], 10));
      }
    }
    const startIndex = maxNum > 0 ? maxNum + 1 : (realMembersCount + currentDummies.length + 1);

    const countToAdd = newLimit - (realMembersCount + currentDummies.length);
    if (countToAdd > 0) {
      for (let i = 0; i < countToAdd; i++) {
        newDummies.push({
          id: `dummy-${Date.now()}-${i}`,
          name: `Member ${startIndex + i}`,
        });
      }
    }
  } else {
    const allowedDummies = Math.max(0, newLimit - realMembersCount);
    newDummies = newDummies.slice(0, allowedDummies);
  }

  updates.dummyMembers = newDummies;

  const batch = writeBatch(db);
  batch.update(doc(db, 'groups', groupId), updates);

  if (updateExistingTxns) {
    const allMemberIds = [
      ...group.approvedEditors,
      ...newDummies.map((d) => d.id),
    ];

    const realUsersData: Record<string, string> = {};
    for (const uid of group.approvedEditors) {
      if (uid === group.ownerId) {
        realUsersData[uid] = group.ownerName;
      } else {
        const u = await getUser(uid);
        realUsersData[uid] = u?.displayName || 'Unknown Member';
      }
    }

    const txQuery = query(collection(db, 'groups', groupId, 'transactions'));
    const txSnap = await getDocs(txQuery);

    txSnap.docs.forEach((docSnap) => {
      const tx = docSnap.data() as Transaction;
      if (tx.splitType === 'equal' && tx.status === 'active') {
        const splitMembers = allMemberIds.map((uid) => {
          let displayName = 'Unknown';
          if (tx.splitAmong && tx.splitAmong[uid]) {
            displayName = tx.splitAmong[uid].displayName;
          } else {
            const dummy = newDummies.find((d) => d.id === uid);
            if (dummy) displayName = dummy.name;
            else if (realUsersData[uid]) displayName = realUsersData[uid];
          }
          return { uid, displayName };
        });

        const newSplitAmong: Record<string, MemberSplit> = computeEqualSplit(tx.amount, splitMembers);
        batch.update(docSnap.ref, { splitAmong: newSplitAmong });
      }
    });
  }

  await batch.commit();
}

export async function recordSettlement(
  groupId: string,
  fromUid: string,
  fromName: string,
  toUid: string,
  toName: string,
  amount: number
): Promise<void> {
  const data = {
    description: `Settlement`,
    amount,
    paidBy: fromUid,
    paidByName: fromName,
    splitType: 'settlement' as SplitType,
    splitAmong: {
      [toUid]: { share: amount, displayName: toName },
    },
    status: 'active' as TransactionStatus,
    deletedBy: null,
    deletedByName: null,
  };
  await addTransaction(groupId, data);
}

export async function renameDummyMember(
  groupId: string,
  dummyId: string,
  newName: string
): Promise<void> {
  const group = await getGroup(groupId);
  if (!group) throw new Error('Group not found');

  const currentDummies = group.dummyMembers || [];
  const dummyIndex = currentDummies.findIndex(d => d.id === dummyId);
  if (dummyIndex === -1) throw new Error('Dummy member not found');

  const newDummies = [...currentDummies];
  newDummies[dummyIndex] = { ...newDummies[dummyIndex], name: newName };

  const batch = writeBatch(db);
  batch.update(doc(db, 'groups', groupId), { dummyMembers: newDummies });

  const txQuery = query(collection(db, 'groups', groupId, 'transactions'));
  const txSnap = await getDocs(txQuery);

  txSnap.docs.forEach((docSnap) => {
    const tx = docSnap.data() as Transaction;
    let changed = false;
    const txUpdates: Partial<Transaction> = {};

    if (tx.paidBy === dummyId) {
      txUpdates.paidByName = newName;
      changed = true;
    }

    if (tx.splitAmong && tx.splitAmong[dummyId]) {
      txUpdates.splitAmong = { ...tx.splitAmong };
      txUpdates.splitAmong[dummyId] = {
        ...tx.splitAmong[dummyId],
        displayName: newName,
      };
      changed = true;
    }

    if (changed) {
      batch.update(docSnap.ref, txUpdates);
    }
  });

  await batch.commit();
}
