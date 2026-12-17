'use client';

import React, { useState, useMemo } from 'react';
import { Group, AccessRequest } from '@/types';
import { revokeEditor, updateAccessRequest, updateGroup, deleteGroupAndData, approveEditorAndReplaceDummy, updateGroupMemberLimit, renameDummyMember, getUser } from '@/lib/firestore';
import { useToast } from '@/components/ui/Toast';
import { useRouter } from 'next/navigation';

interface Props {
  group: Group;
  pendingRequests: AccessRequest[];
}

export default function OwnerDashboard({ group, pendingRequests }: Props) {
  const { showToast } = useToast();
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState(group.name);
  const router = useRouter();
  const [processing, setProcessing] = useState<string | null>(null);
  const [approvingReq, setApprovingReq] = useState<AccessRequest | null>(null);
  const [selectedDummy, setSelectedDummy] = useState<string>('none');
  const [editingLimit, setEditingLimit] = useState(false);
  const [newLimit, setNewLimit] = useState(group.memberLimit);
  const [editorProfiles, setEditorProfiles] = useState<Record<string, string>>({});

  const handleApprove = async (req: AccessRequest) => {
    if (group.dummyMembers && group.dummyMembers.length > 0) {
      setApprovingReq(req);
      setSelectedDummy(group.dummyMembers[0].id);
      return;
    }
    await confirmApprove(req, null);
  };

  const confirmApprove = async (req: AccessRequest, dummyId: string | null) => {
    setProcessing(req.uid);
    try {
      await approveEditorAndReplaceDummy(group.id, req.uid, req.displayName, dummyId === 'none' ? null : dummyId);
      showToast(`${req.displayName} approved as editor!`, 'success');
      setApprovingReq(null);
    } catch {
      showToast('Failed to approve request.', 'error');
    } finally {
      setProcessing(null);
    }
  };

  const handleReject = async (req: AccessRequest) => {
    setProcessing(req.uid);
    try {
      await updateAccessRequest(group.id, req.uid, 'rejected');
      showToast(`${req.displayName}'s request rejected.`, 'warning');
    } catch {
      showToast('Failed to reject request.', 'error');
    } finally {
      setProcessing(null);
    }
  };

  const handleRevoke = async (uid: string, name: string) => {
    if (!confirm(`Remove ${name}'s edit access?`)) return;
    setProcessing(uid);
    try {
      await revokeEditor(group.id, uid);
      showToast(`${name} removed from editors.`, 'info');
    } catch {
      showToast('Failed to revoke access.', 'error');
    } finally {
      setProcessing(null);
    }
  };

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || newName === group.name) return setRenaming(false);
    try {
      await updateGroup(group.id, { name: newName.trim() });
      showToast('Group renamed!', 'success');
      setRenaming(false);
    } catch {
      showToast('Failed to rename group.', 'error');
    }
  };

  const handleChangeLimit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newLimit === group.memberLimit || newLimit < 2) return setEditingLimit(false);

    let updateExisting = false;
    if (confirm(`You are changing the member limit from ${group.memberLimit} to ${newLimit}.\n\nDo you want to update all existing EQUAL-SPLIT transactions to be shared among the new number of people? (Custom and Percentage splits will NOT be updated automatically)`)) {
      updateExisting = true;
    }

    setProcessing('limit');
    try {
      await updateGroupMemberLimit(group.id, newLimit, updateExisting);
      showToast('Member limit updated!', 'success');
      setEditingLimit(false);
    } catch {
      showToast('Failed to update member limit.', 'error');
    } finally {
      setProcessing(null);
    }
  };

  const handleDeleteGroup = async () => {
    const confirmName = prompt(`To PERMANENTLY delete this group, type its name: ${group.name}`);
    if (confirmName !== group.name) {
      if (confirmName !== null) showToast('Group name did not match.', 'error');
      return;
    }
    try {
      await deleteGroupAndData(group.id);
      showToast('Group deleted permanently.', 'success');
      router.push('/groups');
    } catch {
      showToast('Failed to delete group.', 'error');
    }
  };

  const approvedEditors = useMemo(() => group.approvedEditors.filter((uid) => uid !== group.ownerId), [group.approvedEditors, group.ownerId]);

  React.useEffect(() => {
    async function fetchProfiles() {
      const profiles: Record<string, string> = {};
      for (const uid of approvedEditors) {
        if (!editorProfiles[uid]) {
          const u = await getUser(uid);
          profiles[uid] = u?.displayName || 'Unknown Member';
        }
      }
      if (Object.keys(profiles).length > 0) {
        setEditorProfiles(prev => ({ ...prev, ...profiles }));
      }
    }
    fetchProfiles();
  }, [approvedEditors]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {pendingRequests.length > 0 && (
        <section>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <h3 className="section-title" style={{ margin: 0 }}>Access Requests</h3>
            <span className="badge badge-amber" style={{ animation: 'pulse-glow 2s infinite' }}>
              {pendingRequests.length} pending
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {pendingRequests.map((req) => (
              <div key={req.uid} className="glass-card" style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.85rem 1rem',
              }}>
                <div style={{
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-teal))',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  color: '#fff',
                  flexShrink: 0,
                }}>
                  {req.displayName.charAt(0).toUpperCase()}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontWeight: 500, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                    {req.displayName}
                  </p>
                  <p style={{ fontSize: '0.775rem', color: 'var(--text-muted)' }}>
                    {req.isAnonymous ? 'Temporary profile' : 'Google account'}
                  </p>
                </div>
                {approvingReq?.uid === req.uid ? (
                  <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                    <select
                      className="form-select"
                      style={{ padding: '0.2rem 0.5rem', fontSize: '0.8rem', height: 'auto' }}
                      value={selectedDummy}
                      onChange={(e) => setSelectedDummy(e.target.value)}
                    >
                      <option value="none">Don&apos;t replace anyone</option>
                      {group.dummyMembers?.map((m) => (
                        <option key={m.id} value={m.id}>Replace {m.name}</option>
                      ))}
                    </select>
                    <button
                      className="btn btn-success btn-sm"
                      onClick={() => confirmApprove(req, selectedDummy)}
                      disabled={processing === req.uid}
                    >
                      Confirm
                    </button>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => setApprovingReq(null)}
                      disabled={processing === req.uid}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <button
                      id={`approve-${req.uid}-btn`}
                      className="btn btn-success btn-sm"
                      onClick={() => handleApprove(req)}
                      disabled={processing === req.uid}
                    >
                      ✓ Approve
                    </button>
                    <button
                      id={`reject-${req.uid}-btn`}
                      className="btn btn-danger btn-sm"
                      onClick={() => handleReject(req)}
                      disabled={processing === req.uid}
                    >
                      ✕ Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h3 className="section-title">Members</h3>
        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
          This list shows everyone who is part of the group. You can rename placeholder members to easily identify them.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {approvedEditors.map((uid) => {
            const displayName = editorProfiles[uid] || 'Loading...';
            return (
              <div key={uid} className="glass-card" style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.75rem 1rem',
              }}>
                <div style={{
                  width: 30,
                  height: 30,
                  borderRadius: '50%',
                  background: 'var(--accent-teal-dim)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  color: 'var(--accent-teal)',
                  flexShrink: 0,
                }}>
                  {displayName.charAt(0).toUpperCase()}
                </div>
                <p style={{ flex: 1, fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                  {displayName} <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>(Editor)</span>
                </p>
                <button
                  id={`revoke-${uid}-btn`}
                  className="btn btn-danger btn-sm"
                  onClick={() => handleRevoke(uid, displayName)}
                  disabled={processing === uid}
                >
                  Revoke
                </button>
              </div>
            );
          })}

          {group.dummyMembers?.map((dummy) => (
            <DummyMemberRow key={dummy.id} dummy={dummy} groupId={group.id} />
          ))}

          {approvedEditors.length === 0 && (!group.dummyMembers || group.dummyMembers.length === 0) && (
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              No other members in this group yet.
            </p>
          )}
        </div>
      </section>

      <section>
        <h3 className="section-title">Group Settings</h3>
        {renaming ? (
          <form onSubmit={handleRename} style={{ display: 'flex', gap: '0.5rem' }}>
            <input
              id="rename-group-input"
              className="form-input"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              maxLength={60}
              autoFocus
            />
            <button className="btn btn-primary btn-sm" type="submit">Save</button>
            <button className="btn btn-ghost btn-sm" type="button" onClick={() => { setRenaming(false); setNewName(group.name); }}>Cancel</button>
          </form>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              Name: <strong style={{ color: 'var(--text-primary)' }}>{group.name}</strong>
            </p>
            <button
              id="rename-group-btn"
              className="btn btn-ghost btn-sm"
              onClick={() => setRenaming(true)}
            >
              ✏ Rename
            </button>
          </div>
        )}

        {editingLimit ? (
          <form onSubmit={handleChangeLimit} style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem', alignItems: 'center' }}>
            <label style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>New Limit:</label>
            <input
              type="number"
              className="form-input"
              value={newLimit}
              onChange={(e) => setNewLimit(Number(e.target.value))}
              min={Math.max(2, group.approvedEditors.length)}
              max={50}
              style={{ width: '80px' }}
              autoFocus
            />
            <button className="btn btn-primary btn-sm" type="submit" disabled={processing === 'limit'}>Save</button>
            <button className="btn btn-ghost btn-sm" type="button" onClick={() => { setEditingLimit(false); setNewLimit(group.memberLimit); }}>Cancel</button>
          </form>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginTop: '1rem' }}>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              Member limit: <strong style={{ color: 'var(--text-primary)' }}>{group.memberLimit}</strong>
            </p>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => setEditingLimit(true)}
            >
              ✏ Change
            </button>
          </div>
        )}

        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
          Currency: {group.currency} ({group.currencySymbol})
        </p>

        <div style={{ marginTop: '1.5rem', paddingTop: '1.5rem', borderTop: '1px solid var(--border-glass)' }}>
          <h4 style={{ fontSize: '0.9rem', color: 'var(--text-primary)', marginBottom: '0.5rem' }}>Danger Zone</h4>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
            Permanently delete this group, all transactions, and access requests. This cannot be undone.
          </p>
          <button
            className="btn btn-danger"
            onClick={handleDeleteGroup}
            style={{ width: '100%', justifyContent: 'center' }}
          >
            Delete Group
          </button>
        </div>
      </section>
    </div>
  );
}

function DummyMemberRow({ dummy, groupId }: { dummy: { id: string; name: string }; groupId: string }) {
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(dummy.name);
  const [saving, setSaving] = useState(false);
  const { showToast } = useToast();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || name === dummy.name) return setIsEditing(false);
    setSaving(true);
    try {
      await renameDummyMember(groupId, dummy.id, name.trim());
      showToast('Dummy member renamed successfully.', 'success');
      setIsEditing(false);
    } catch {
      showToast('Failed to rename dummy member.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="glass-card" style={{
      display: 'flex',
      alignItems: 'center',
      gap: '0.75rem',
      padding: '0.75rem 1rem',
    }}>
      <div style={{
        width: 30,
        height: 30,
        borderRadius: '50%',
        background: 'var(--accent-amber-dim)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '0.75rem',
        fontWeight: 700,
        color: 'var(--accent-amber)',
        flexShrink: 0,
      }}>
        ?
      </div>
      {isEditing ? (
        <form onSubmit={handleSave} style={{ flex: 1, display: 'flex', gap: '0.5rem' }}>
          <input
            className="form-input"
            style={{ padding: '0.3rem 0.5rem', fontSize: '0.85rem' }}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={30}
            autoFocus
          />
          <button className="btn btn-primary btn-sm" type="submit" disabled={saving}>Save</button>
          <button className="btn btn-ghost btn-sm" type="button" onClick={() => setIsEditing(false)} disabled={saving}>Cancel</button>
        </form>
      ) : (
        <>
          <p style={{ flex: 1, fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
            {dummy.name}
          </p>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setIsEditing(true)}
          >
            ✏ Rename
          </button>
        </>
      )}
    </div>
  );
}
