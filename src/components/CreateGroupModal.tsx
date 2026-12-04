'use client';

import React, { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { createGroup } from '@/lib/firestore';
import { useToast } from '@/components/ui/Toast';
import { useRouter } from 'next/navigation';
import Modal from '@/components/ui/Modal';
import { CURRENCY_OPTIONS } from '@/types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export default function CreateGroupModal({ isOpen, onClose }: Props) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();

  const [name, setName] = useState('');
  const [memberLimit, setMemberLimit] = useState<number | ''>('');
  const [currency, setCurrency] = useState('INR');
  const [submitting, setSubmitting] = useState(false);

  const selectedCurrency = CURRENCY_OPTIONS.find((c) => c.code === currency) ?? CURRENCY_OPTIONS[0];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim() || typeof memberLimit !== 'number' || memberLimit < 2) return;

    setSubmitting(true);
    try {
      const dummyMembers = Array.from({ length: memberLimit - 1 }).map((_, i) => ({
        id: `dummy-${Date.now()}-${i}`,
        name: `Member ${i + 1}`,
      }));

      const groupId = await createGroup({
        name: name.trim(),
        ownerId: user.uid,
        ownerName: user.displayName ?? 'Unknown',
        memberLimit,
        currency: selectedCurrency.code,
        currencySymbol: selectedCurrency.symbol,
        approvedEditors: [user.uid],
        dummyMembers,
      });
      showToast(`"${name.trim()}" created!`, 'success');
      onClose();
      setName('');
      router.push(`/g?id=${groupId}`);
    } catch {
      showToast('Failed to create group. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const footer = (
    <>
      <button className="btn btn-ghost" onClick={onClose} type="button" id="create-group-cancel-btn">
        Cancel
      </button>
      <button
        className="btn btn-primary"
        form="create-group-form"
        type="submit"
        disabled={submitting || !name.trim()}
        id="create-group-submit-btn"
      >
        {submitting ? (
          <>
            <svg className="animate-spin" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
            </svg>
            Creating…
          </>
        ) : (
          <>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Create Group
          </>
        )}
      </button>
    </>
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Create New Group" footer={footer}>
      <form id="create-group-form" onSubmit={handleCreate} style={{ display: 'contents' }}>
        <div className="form-group">
          <label className="form-label" htmlFor="group-name-input">Group Name</label>
          <input
            id="group-name-input"
            className="form-input"
            type="text"
            placeholder="e.g. Goa Trip 2025, Flat 4B Expenses"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            required
            autoFocus
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div className="form-group">
            <label className="form-label" htmlFor="member-limit-input">Max Members</label>
            <input
              id="member-limit-input"
              className="form-input"
              type="number"
              min={2}
              max={50}
              value={memberLimit}
              onChange={(e) => setMemberLimit(e.target.value === '' ? '' : Number(e.target.value))}
              required
              placeholder="e.g. 5"
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="currency-select">Currency</label>
            <select
              id="currency-select"
              className="form-select"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            >
              {CURRENCY_OPTIONS.map((c) => (
                <option key={c.code} value={c.code}>{c.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div style={{
          padding: '0.75rem 1rem',
          background: 'var(--accent-primary-dim)',
          border: '1px solid rgba(99,102,241,0.2)',
          borderRadius: 'var(--radius-md)',
          fontSize: '0.825rem',
          color: 'var(--accent-primary-hover)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
        }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          A shareable link will be generated. Anyone with the link can view the ledger.
        </div>
      </form>
    </Modal>
  );
}
