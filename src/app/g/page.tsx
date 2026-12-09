'use client';

import React, { useEffect, useState, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { Scale, Receipt, BarChart3, Settings, ArrowLeft } from 'lucide-react';
import { subscribeToGroup, getAccessRequest, getUser } from '@/lib/firestore';
import { Group, AccessRequest, Transaction } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useTransactions, useAllTransactions } from '@/hooks/useTransactions';
import { useAccessRequests } from '@/hooks/useAccessRequests';
import { computeBalances, simplifyDebts } from '@/lib/ledgerUtils';
import dynamic from 'next/dynamic';
import AccessRequestBanner from '@/components/AccessRequestBanner';
import TransactionList from '@/components/TransactionList';
import TransactionModal from '@/components/TransactionModal';
import LedgerView from '@/components/LedgerView';
import DashboardShell from '@/components/layout/DashboardShell';
import styles from './page.module.css';

const OwnerDashboard = dynamic(() => import('@/components/OwnerDashboard'), { ssr: false });
const ExpenseCharts = dynamic(() => import('@/components/ExpenseCharts'), { ssr: false });

type Tab = 'ledger' | 'expenses' | 'charts' | 'manage';

function GroupPageInner() {
  const searchParams = useSearchParams();
  const groupId = searchParams.get('id') ?? '';
  const { user } = useAuth();
  const router = useRouter();

  const [group, setGroup] = useState<Group | null>(null);
  const [groupLoading, setGroupLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('ledger');
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [copied, setCopied] = useState(false);
  const [myRequest, setMyRequest] = useState<AccessRequest | null>(null);
  const [editorProfiles, setEditorProfiles] = useState<Record<string, string>>({});

  const { transactions, loading: txLoading, hasMore, loadMore } = useTransactions(groupId);
  const { transactions: allTxs } = useAllTransactions(groupId);
  const isOwner = user?.uid === group?.ownerId;
  const isApprovedEditor = group?.approvedEditors.includes(user?.uid ?? '') ?? false;
  const canEdit = isOwner || isApprovedEditor;
  const { requests: pendingRequests } = useAccessRequests(groupId, isOwner);

  useEffect(() => {
    if (!groupId) {
      setGroupLoading(false);
      return;
    }
    setGroupLoading(true);
    const unsub = subscribeToGroup(groupId, (g) => {
      setGroup(g);
      setGroupLoading(false);
    });
    return unsub;
  }, [groupId]);

  useEffect(() => {
    async function fetchProfiles() {
      if (!group) return;
      const profiles: Record<string, string> = {};
      for (const uid of group.approvedEditors) {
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
  }, [group?.approvedEditors]);

  useEffect(() => {
    if (!user || !groupId || canEdit) {
      setMyRequest(null);
      return;
    }
    getAccessRequest(groupId, user.uid).then(setMyRequest);
  }, [user, groupId, canEdit]);

  const balances = useMemo(() => computeBalances(allTxs), [allTxs]);
  const settlements = useMemo(() => simplifyDebts(balances), [balances]);

  const members = useMemo(() => {
    if (!group) return [];

    const memberMap = new Map<string, { uid: string; displayName: string }>();

    (group.dummyMembers || []).forEach((m) => {
      memberMap.set(m.id, { uid: m.id, displayName: m.name });
    });

    group.approvedEditors.forEach((uid) => {
      const displayName = uid === group.ownerId ? group.ownerName : (editorProfiles[uid] || 'Unknown Member');
      memberMap.set(uid, { uid, displayName });
    });

    balances.forEach((b) => {
      if (!memberMap.has(b.uid)) {
        memberMap.set(b.uid, { uid: b.uid, displayName: b.displayName });
      }
    });

    allTxs.forEach((tx) => {
      if (!memberMap.has(tx.paidBy)) {
        memberMap.set(tx.paidBy, { uid: tx.paidBy, displayName: tx.paidByName });
      }
      Object.entries(tx.splitAmong || {}).forEach(([uid, split]) => {
        if (!memberMap.has(uid)) {
          memberMap.set(uid, { uid, displayName: split.displayName });
        }
      });
    });

    return Array.from(memberMap.values());
  }, [group, balances, editorProfiles, allTxs]);

  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (groupLoading) {
    return (
      <div className="container section">
        <div className={`skeleton ${styles.skeletonHeader}`} />
        <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
          {[1, 2, 3].map((i) => <div key={i} className={`skeleton ${styles.skeletonTab}`} />)}
        </div>
        <div className={`skeleton ${styles.skeletonBody}`} style={{ marginTop: '1.5rem' }} />
      </div>
    );
  }

  if (!group) {
    return (
      <div className="container section">
        <div className="empty-state" style={{ minHeight: 300 }}>
          <div className="empty-state-icon">🔍</div>
          <p style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--text-secondary)' }}>Group not found</p>
          <p>This group may have been deleted or the link is incorrect.</p>
          <button className="btn btn-primary" onClick={() => router.push('/groups')} style={{ marginTop: '0.5rem' }}>
            Back to Groups
          </button>
        </div>
      </div>
    );
  }

  const requestStatus = !user
    ? 'none'
    : canEdit
      ? 'approved'
      : myRequest?.status ?? 'none';

  const tabs: { key: Tab; label: string; icon: React.ComponentType<{ className?: string }>; ownerOnly?: boolean }[] = [
    { key: 'ledger', label: 'Ledger', icon: Scale },
    { key: 'expenses', label: 'Expenses', icon: Receipt },
    { key: 'charts', label: 'Charts', icon: BarChart3 },
    ...(isOwner ? [{ key: 'manage' as Tab, label: 'Manage', icon: Settings, ownerOnly: true }] : []),
  ];

  return (
    <div className="container section">
      <div style={{ marginBottom: '0.75rem' }}>
        <Link
          href="/groups"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/50 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          All Groups
        </Link>
      </div>
      <div className={styles.header}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: 'clamp(1.4rem, 4vw, 2rem)', fontWeight: 800, letterSpacing: '-0.02em' }}>
              {group.name}
            </h1>
            <span className="badge badge-muted">{group.currencySymbol} {group.currency}</span>
            {isOwner && <span className="badge badge-primary">Owner</span>}
            {!isOwner && isApprovedEditor && <span className="badge badge-teal">Editor</span>}
            {!canEdit && <span className="badge badge-muted">Viewer</span>}
            {pendingRequests.length > 0 && (
              <span className="badge badge-amber" style={{ animation: 'pulse-glow 2s infinite' }}>
                {pendingRequests.length} request{pendingRequests.length > 1 ? 's' : ''} pending
              </span>
            )}
          </div>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
            Owned by {group.ownerName} · {group.approvedEditors.length}/{group.memberLimit} members
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexShrink: 0, flexWrap: 'wrap' }}>
          <button
            id="copy-group-link-btn"
            className="btn btn-ghost btn-sm"
            onClick={copyLink}
          >
            {copied ? (
              <><span style={{ color: 'var(--accent-green)' }}>✓</span> Copied!</>
            ) : (
              <><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg> Share Link</>
            )}
          </button>
          {canEdit && (
            <button
              id="add-expense-btn"
              className="btn btn-primary btn-sm"
              onClick={() => { setEditingTx(null); setTxModalOpen(true); }}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              Add Expense
            </button>
          )}
        </div>
      </div>

      {!canEdit && (
        <AccessRequestBanner
          group={group}
          requestStatus={requestStatus as 'none' | 'pending' | 'approved' | 'rejected'}
        />
      )}

      <div className={styles.tabs} role="tablist">
        {tabs.map((t) => (
          <button
            key={t.key}
            id={`tab-${t.key}-btn`}
            role="tab"
            aria-selected={tab === t.key}
            className={`${styles.tab} ${tab === t.key ? styles.tabActive : ''}`}
            onClick={() => setTab(t.key)}
          >
            <t.icon className="w-4 h-4" />
            <span>{t.label}</span>
            {t.key === 'manage' && pendingRequests.length > 0 && (
              <span style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: 'var(--accent-amber)',
                display: 'inline-block',
                animation: 'pulse-glow 2s infinite',
              }} />
            )}
          </button>
        ))}
      </div>

      <div className={styles.tabContent}>
        {tab === 'ledger' && (
          <LedgerView
            balances={balances}
            settlements={settlements}
            currencySymbol={group.currencySymbol}
            groupId={groupId}
            isOwner={isOwner}
            userId={user?.uid}
            members={members}
          />
        )}
        {tab === 'expenses' && (
          <>
            <TransactionList
              transactions={transactions}
              loading={txLoading}
              group={group}
              members={members}
              canEdit={canEdit}
              isOwner={isOwner}
              onEdit={(tx) => {
                setEditingTx(tx);
                setTxModalOpen(true);
              }}
            />
            {hasMore && !txLoading && (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1rem' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={loadMore}
                >
                  Load More Expenses
                </button>
              </div>
            )}
          </>
        )}
        {tab === 'charts' && (
          <ExpenseCharts transactions={allTxs} currencySymbol={group.currencySymbol} members={members} />
        )}
        {tab === 'manage' && isOwner && (
          <OwnerDashboard group={group} pendingRequests={pendingRequests} />
        )}
      </div>

      {canEdit && (
        <TransactionModal
          isOpen={txModalOpen}
          onClose={() => { setTxModalOpen(false); setEditingTx(null); }}
          group={group}
          members={members.length > 0 ? members : [{ uid: user!.uid, displayName: user!.displayName ?? 'Me' }]}
          transaction={editingTx}
        />
      )}
    </div>
  );
}

export default function GroupPage() {
  return (
    <DashboardShell requirePersonalAuth={false}>
      <Suspense fallback={<div className="container section"><div className="skeleton" style={{ height: 200 }} /></div>}>
        <GroupPageInner />
      </Suspense>
    </DashboardShell>
  );
}
