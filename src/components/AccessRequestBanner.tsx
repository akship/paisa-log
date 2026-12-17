'use client';

import React, { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { createAccessRequest as firestoreCreateRequest } from '@/lib/firestore';
import { useToast } from '@/components/ui/Toast';
import { Group } from '@/types';

interface Props {
  group: Group;
  requestStatus: 'none' | 'pending' | 'approved' | 'rejected';
}

export default function AccessRequestBanner({ group, requestStatus }: Props) {
  const { user, signInWithGoogle, signInAnon } = useAuth();
  const { showToast } = useToast();
  const [anonName, setAnonName] = useState('');
  const [showAnonForm, setShowAnonForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const submitRequest = async (uid: string, displayName: string, isAnonymous: boolean, photoURL: string | null) => {
    try {
      await firestoreCreateRequest(group.id, {
        uid,
        displayName,
        isAnonymous,
        photoURL,
        status: 'pending',
      });
      showToast('Access request sent! The owner will be notified.', 'success');
    } catch {
      showToast('Failed to send request. Please try again.', 'error');
    }
  };

  const handleGoogleRequest = async () => {
    setSubmitting(true);
    try {
      const loggedInUser = await signInWithGoogle();
      if (loggedInUser) {
        await submitRequest(
          loggedInUser.uid,
          loggedInUser.displayName ?? 'Google User',
          false,
          loggedInUser.photoURL
        );
      }
    } catch {
      showToast('Google sign-in failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAnonRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!anonName.trim()) return;
    setSubmitting(true);
    try {
      const loggedInUser = await signInAnon(anonName.trim());
      if (loggedInUser) {
        await submitRequest(loggedInUser.uid, anonName.trim(), true, null);
      }
    } catch {
      showToast('Failed to create temporary profile.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoggedInRequest = async () => {
    if (!user) return;
    setSubmitting(true);
    await submitRequest(user.uid, user.displayName ?? 'User', user.isAnonymous, user.photoURL);
    setSubmitting(false);
  };

  if (requestStatus === 'pending') {
    return (
      <div style={bannerStyle('var(--accent-amber-dim)', 'rgba(245,158,11,0.2)')}>
        <span>⏳</span>
        <p style={{ fontSize: '0.875rem', color: 'var(--accent-amber)' }}>
          Your edit access request is <strong>pending</strong>. The group owner will review it shortly.
        </p>
      </div>
    );
  }

  if (requestStatus === 'rejected') {
    return (
      <div style={bannerStyle('var(--accent-red-dim)', 'rgba(244,63,94,0.2)')}>
        <span>✕</span>
        <p style={{ fontSize: '0.875rem', color: 'var(--accent-red-hover)' }}>
          Your access request was <strong>declined</strong> by the group owner.
        </p>
      </div>
    );
  }

  if (requestStatus === 'approved') return null;

  return (
    <div style={bannerStyle('var(--bg-glass)', 'var(--border-glass-strong)')}>
      <div style={{ flex: 1 }}>
        <p style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-primary)', marginBottom: '0.2rem' }}>
          You&apos;re viewing in read-only mode
        </p>
        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          Request edit access to add and manage expenses.
        </p>
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
        {user ? (
          <button
            id="request-access-btn"
            className="btn btn-primary btn-sm"
            onClick={handleLoggedInRequest}
            disabled={submitting}
          >
            {submitting ? 'Requesting…' : 'Request Edit Access'}
          </button>
        ) : showAnonForm ? (
          <form onSubmit={handleAnonRequest} style={{ display: 'flex', gap: '0.5rem' }}>
            <input
              id="anon-name-banner-input"
              className="form-input"
              type="text"
              placeholder="Your display name…"
              value={anonName}
              onChange={(e) => setAnonName(e.target.value)}
              style={{ width: 180 }}
              autoFocus
              maxLength={30}
            />
            <button
              id="anon-request-submit-btn"
              className="btn btn-primary btn-sm"
              type="submit"
              disabled={submitting || !anonName.trim()}
            >
              {submitting ? '…' : 'Request Access'}
            </button>
          </form>
        ) : (
          <>
            <button
              id="google-request-access-btn"
              className="btn btn-primary btn-sm"
              onClick={handleGoogleRequest}
              disabled={submitting}
            >
              Sign in & Request Access
            </button>
            <button
              id="anon-request-toggle-btn"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowAnonForm(true)}
            >
              Use Temp Profile
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function bannerStyle(bg: string, border: string): React.CSSProperties {
  return {
    display: 'flex',
    alignItems: 'center',
    gap: '1rem',
    padding: '0.9rem 1.25rem',
    background: bg,
    border: `1px solid ${border}`,
    borderRadius: 'var(--radius-lg)',
    backdropFilter: 'blur(8px)',
    marginBottom: '1.5rem',
    flexWrap: 'wrap',
  };
}
