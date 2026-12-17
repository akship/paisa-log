'use client';

import React, { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { subscribeToUserGroups } from '@/lib/firestore';
import { Group } from '@/types';
import GroupCard from '@/components/GroupCard';
import { useToast } from '@/components/ui/Toast';
import dynamic from 'next/dynamic';
import { Users, UserCircle2 } from 'lucide-react';
import DashboardShell from '@/components/layout/DashboardShell';
import PageHeader from '@/components/layout/PageHeader';
import styles from './page.module.css';

const CreateGroupModal = dynamic(() => import('@/components/CreateGroupModal'), { ssr: false });

export default function GroupsPage() {
  const { user, loading: authLoading, signInWithGoogle, signInAnon } = useAuth();
  const { showToast } = useToast();

  const [groups, setGroups] = useState<Group[]>([]);
  const [groupsLoading, setGroupsLoading] = useState(true);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [anonName, setAnonName] = useState('');
  const [showAnonForm, setShowAnonForm] = useState(false);
  const [anonSubmitting, setAnonSubmitting] = useState(false);

  useEffect(() => {
    if (!user) {
      setGroups([]);
      setGroupsLoading(false);
      return;
    }
    setGroupsLoading(true);
    const unsub = subscribeToUserGroups(user.uid, (g) => {
      setGroups(g);
      setGroupsLoading(false);
    });
    return unsub;
  }, [user]);

  const handleAnonSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!anonName.trim()) return;
    setAnonSubmitting(true);
    try {
      await signInAnon(anonName.trim());
      showToast(`Welcome, ${anonName.trim()}!`, 'success');
    } catch {
      showToast('Failed to create temporary profile.', 'error');
    } finally {
      setAnonSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <DashboardShell requirePersonalAuth={false}>
        <div className={styles.loadingWrap}>
          <div style={{ width: 32, height: 32, border: '3px solid rgba(255,255,255,0.1)', borderTopColor: 'var(--accent-primary)', borderRadius: '50%', animation: 'kl-spin 1s linear infinite' }} />
        </div>
      </DashboardShell>
    );
  }

  if (user) {
    return (
      <DashboardShell requirePersonalAuth={false}>
        <div className="flex flex-col space-y-5 md:space-y-6 w-full pb-24">
          <PageHeader
            category="Shared Expenses"
            title={
              user.isAnonymous ? (
                <>Hey, <span className="text-primary italic">{user.displayName}!</span></>
              ) : (
                <>Your <span className="text-primary italic">Groups</span></>
              )
            }
            subtitle={
              user.isAnonymous
                ? 'Browse groups you have access to, or open a shared link to join one.'
                : 'Manage your expense groups, split bills, and settle debts in real-time.'
            }
            actions={
              !user.isAnonymous ? (
                <button
                  id="create-group-btn"
                  className="btn btn-primary self-start"
                  onClick={() => setCreateModalOpen(true)}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                  New Group
                </button>
              ) : undefined
            }
          />

          {groupsLoading ? (
            <div className={styles.groupGrid}>
              {[1, 2, 3].map(i => (
                <div key={i} className={`skeleton ${styles.skeletonCard}`} />
              ))}
            </div>
          ) : groups.length === 0 ? (
            <div className="empty-state" style={{ minHeight: 300 }}>
              <div className="empty-state-icon">🫂</div>
              <p style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--text-secondary)' }}>No groups yet</p>
              <p style={{ fontSize: '0.85rem' }}>
                {user.isAnonymous
                  ? 'Ask someone to share a group link with you.'
                  : 'Create your first group to start splitting expenses.'}
              </p>
              {!user.isAnonymous && (
                <button className="btn btn-primary" onClick={() => setCreateModalOpen(true)} style={{ marginTop: '0.5rem' }}>
                  Create a Group
                </button>
              )}
            </div>
          ) : (
            <div className={styles.groupGrid}>
              {groups.map(group => (
                <GroupCard key={group.id} group={group} />
              ))}
            </div>
          )}

          <CreateGroupModal
            isOpen={createModalOpen}
            onClose={() => setCreateModalOpen(false)}
          />
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell requirePersonalAuth={false}>
      <div className="flex min-h-[75vh] w-full flex-col items-center justify-center relative overflow-hidden py-8">
        <div className="z-10 w-full max-w-md px-4">
          <div className="glass-card flex flex-col items-center p-10 text-center relative overflow-hidden group">
            <div className="absolute inset-0 bg-gradient-to-t from-surface-container-low/60 to-transparent" />

            <div className="z-10 bg-teal-500/10 p-4 rounded-full mb-6 ring-1 ring-teal-500/20 group-hover:scale-110 transition-transform duration-500">
              <Users className="h-10 w-10 text-teal-400" />
            </div>

            <h1 className="z-10 text-3xl font-bold tracking-tight font-display text-on-surface mb-2">
              Shared<span className="text-teal-400">.groups</span>
            </h1>

            <p className="z-10 text-on-surface-variant mb-8 text-sm">
              Split expenses and settle debts. Zero drama.
            </p>

            <button
              onClick={() => signInWithGoogle()}
              className="z-10 flex w-full items-center justify-center gap-3 rounded-full bg-white px-4 py-3.5 text-sm font-semibold text-slate-900 transition-all hover:bg-slate-100 active:scale-95 shadow-lg shadow-white/10 mb-4 cursor-pointer"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
              Continue with Google
            </button>

            {showAnonForm ? (
              <form onSubmit={handleAnonSignIn} className="z-10 w-full animate-in fade-in slide-in-from-top-2 duration-300">
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Your display name..."
                    value={anonName}
                    onChange={e => setAnonName(e.target.value)}
                    maxLength={30}
                    autoFocus
                    className="w-full bg-black/40 border border-white/10 rounded-full px-4 py-3.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-teal-500/50 transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={anonSubmitting || !anonName.trim()}
                    className="absolute right-1 top-1 bottom-1 bg-teal-500/20 hover:bg-teal-500/30 text-teal-300 px-4 rounded-full text-xs font-bold transition-colors disabled:opacity-50"
                  >
                    {anonSubmitting ? 'Joining...' : 'Join'}
                  </button>
                </div>
              </form>
            ) : (
              <button
                onClick={() => setShowAnonForm(true)}
                className="z-10 flex w-full items-center justify-center gap-3 rounded-full bg-white/5 border border-white/10 px-4 py-3.5 text-sm font-semibold text-white transition-all hover:bg-white/10 active:scale-95 cursor-pointer"
              >
                <UserCircle2 className="h-5 w-5 text-white/50" />
                Use a Temporary Profile
              </button>
            )}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
