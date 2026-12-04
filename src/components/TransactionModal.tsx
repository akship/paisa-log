'use client';

import React, { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { Group, Transaction, SplitType, MemberSplit } from '@/types';
import { addTransaction, editTransaction } from '@/lib/firestore';
import { computeEqualSplit, percentageToAbsolute } from '@/lib/ledgerUtils';
import { useToast } from '@/components/ui/Toast';
import Modal from '@/components/ui/Modal';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  group: Group;
  members: { uid: string; displayName: string }[];
  transaction?: Transaction | null;
}

export default function TransactionModal({ isOpen, onClose, group, members, transaction }: Props) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [description, setDescription] = useState(transaction?.description ?? '');
  const [amount, setAmount] = useState(transaction ? transaction.amount.toString() : '');
  const [paidBy, setPaidBy] = useState(transaction?.paidBy ?? user?.uid ?? '');
  const [splitType, setSplitType] = useState<SplitType>(transaction?.splitType ?? 'equal');
  const [customShares, setCustomShares] = useState<Record<string, string>>({});
  const [percentageShares, setPercentageShares] = useState<Record<string, string>>({});
  const [selectedMembers, setSelectedMembers] = useState<string[]>(members.map((m) => m.uid));
  const [submitting, setSubmitting] = useState(false);
  const initializedKeyRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (!isOpen) {
      initializedKeyRef.current = null;
      return;
    }

    const key = transaction?.id ?? 'new';
    if (initializedKeyRef.current === key) return;
    initializedKeyRef.current = key;

    if (transaction) {
      setDescription(transaction.description);
      setAmount(transaction.amount.toString());
      setPaidBy(transaction.paidBy);
      setSplitType(transaction.splitType);

      const shares = transaction.splitAmong || {};
      const newCustom: Record<string, string> = {};
      const newPct: Record<string, string> = {};
      const newSelected: string[] = [];

      for (const [uid, split] of Object.entries(shares)) {
        newSelected.push(uid);
        newCustom[uid] = split.share.toString();
        if (transaction.splitType === 'percentage' && transaction.amount > 0) {
          newPct[uid] = ((split.share / transaction.amount) * 100).toFixed(1);
        }
      }
      setCustomShares(newCustom);
      setPercentageShares(newPct);
      setSelectedMembers(newSelected);
    } else {
      setDescription('');
      setAmount('');
      setPaidBy(user?.uid ?? '');
      setSplitType('equal');
      setCustomShares({});
      setPercentageShares({});
      setSelectedMembers(members.map((m) => m.uid));
    }
  }, [isOpen, transaction, user?.uid, members]);

  const totalAmount = parseFloat(amount) || 0;
  const sym = group.currencySymbol;

  const toggleMember = (uid: string) => {
    setSelectedMembers((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const computeSplitAmong = (): Record<string, MemberSplit> | null => {
    const involvedMembers = members.filter((m) => selectedMembers.includes(m.uid));
    if (involvedMembers.length === 0) return null;

    if (splitType === 'equal') {
      return computeEqualSplit(totalAmount, involvedMembers);
    }

    if (splitType === 'percentage') {
      const pcts = involvedMembers.reduce<Record<string, { percentage: number; displayName: string }>>(
        (acc, m) => {
          acc[m.uid] = {
            percentage: parseFloat(percentageShares[m.uid] ?? '0') || 0,
            displayName: m.displayName,
          };
          return acc;
        },
        {}
      );
      const totalPct = Object.values(pcts).reduce((sum, v) => sum + v.percentage, 0);
      if (Math.abs(totalPct - 100) > 0.5) return null;
      return percentageToAbsolute(totalAmount, pcts);
    }

    if (splitType === 'custom') {
      const result: Record<string, MemberSplit> = {};
      let sum = 0;
      for (const m of involvedMembers) {
        const share = parseFloat(customShares[m.uid] ?? '0') || 0;
        result[m.uid] = { share, displayName: m.displayName };
        sum += share;
      }
      if (Math.abs(sum - totalAmount) > 0.01) return null;
      return result;
    }

    return null;
  };

  const splitAmong = computeSplitAmong();
  const isValid = description.trim() && totalAmount > 0 && paidBy && splitAmong !== null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isValid || !splitAmong) return;

    const payer = members.find((m) => m.uid === paidBy);
    if (!payer) return;

    setSubmitting(true);

    const currentMember = members.find(m => m.uid === user.uid);
    const editorName = currentMember?.displayName || user.displayName || 'Unknown';

    try {
      if (transaction) {
        await editTransaction(
          group.id,
          transaction.id,
          {
            description: description.trim(),
            amount: totalAmount,
            paidBy,
            paidByName: payer.displayName,
            splitType,
            splitAmong,
          },
          user.uid,
          editorName,
          transaction.amount,
          transaction.splitType
        );
        showToast('Expense updated!', 'success');
      } else {
        await addTransaction(group.id, {
          description: description.trim(),
          amount: totalAmount,
          paidBy,
          paidByName: payer.displayName,
          splitType,
          splitAmong,
          status: 'active',
          deletedBy: null,
          deletedByName: null,
        });
        showToast('Expense added!', 'success');
      }
      resetAndClose();
    } catch {
      showToast('Failed to save expense.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setDescription('');
    setAmount('');
    setPaidBy(user?.uid ?? '');
    setSplitType('equal');
    setCustomShares({});
    setPercentageShares({});
    setSelectedMembers(members.map((m) => m.uid));
    onClose();
  };

  const pctTotal = Object.values(percentageShares).reduce((s, v) => s + (parseFloat(v) || 0), 0);
  const customTotal = Object.values(customShares).reduce((s, v) => s + (parseFloat(v) || 0), 0);

  const footer = (
    <>
      <button id="tx-modal-cancel-btn" className="btn btn-ghost" onClick={resetAndClose} type="button">
        Cancel
      </button>
      <button
        id="tx-modal-submit-btn"
        className="btn btn-primary"
        form="tx-form"
        type="submit"
        disabled={!isValid || submitting}
      >
        {submitting ? 'Saving…' : (transaction ? 'Save Changes' : 'Add Expense')}
      </button>
    </>
  );

  return (
    <Modal isOpen={isOpen} onClose={resetAndClose} title={transaction ? "Edit Expense" : "Add Expense"} footer={footer} maxWidth="560px">
      <form id="tx-form" onSubmit={handleSubmit} style={{ display: 'contents' }}>
        <div className="form-group">
          <label className="form-label" htmlFor="tx-description-input">What was it for?</label>
          <input
            id="tx-description-input"
            className="form-input"
            type="text"
            placeholder="e.g. Dinner at Spice Garden, Cab to airport"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={100}
            required
            autoFocus
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div className="form-group">
            <label className="form-label" htmlFor="tx-amount-input">Total Amount ({sym})</label>
            <input
              id="tx-amount-input"
              className="form-input"
              type="number"
              min="0.01"
              step="0.01"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="tx-paidby-select">Paid By</label>
            <select
              id="tx-paidby-select"
              className="form-select"
              value={paidBy}
              onChange={(e) => setPaidBy(e.target.value)}
            >
              {members.map((m) => (
                <option key={m.uid} value={m.uid}>{m.displayName}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Split Method</label>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            {(['equal', 'percentage', 'custom'] as SplitType[]).map((t) => (
              <button
                key={t}
                type="button"
                id={`split-type-${t}-btn`}
                className={splitType === t ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
                onClick={() => setSplitType(t)}
                style={{ flex: 1, textTransform: 'capitalize' }}
              >
                {t === 'equal' ? '÷ Equal' : t === 'percentage' ? '% Percentage' : '# Custom'}
              </button>
            ))}
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">
            Split Among
            {splitType === 'percentage' && (
              <span style={{
                marginLeft: '0.5rem',
                color: Math.abs(pctTotal - 100) < 0.5 ? 'var(--accent-green)' : 'var(--accent-red)',
                fontWeight: 600,
              }}>
                {pctTotal.toFixed(1)}%
              </span>
            )}
            {splitType === 'custom' && totalAmount > 0 && (
              <span style={{
                marginLeft: '0.5rem',
                color: Math.abs(customTotal - totalAmount) < 0.01 ? 'var(--accent-green)' : 'var(--accent-red)',
                fontWeight: 600,
              }}>
                {sym}{customTotal.toFixed(2)} / {sym}{totalAmount.toFixed(2)}
              </span>
            )}
          </label>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            {members.map((m) => {
              const included = selectedMembers.includes(m.uid);
              const equalShare = included && totalAmount > 0 && selectedMembers.length > 0
                ? (totalAmount / selectedMembers.length).toFixed(2)
                : '—';

              return (
                <div key={m.uid} style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                  padding: '0.5rem 0.75rem',
                  background: included ? 'var(--accent-primary-dim)' : 'var(--bg-elevated)',
                  border: `1px solid ${included ? 'rgba(99,102,241,0.25)' : 'var(--border-glass)'}`,
                  borderRadius: 'var(--radius-md)',
                  transition: 'all var(--transition-fast)',
                }}>
                  <input
                    type="checkbox"
                    id={`member-${m.uid}-check`}
                    checked={included}
                    onChange={() => toggleMember(m.uid)}
                    style={{ accentColor: 'var(--accent-primary)', width: 16, height: 16, cursor: 'pointer' }}
                  />
                  <label htmlFor={`member-${m.uid}-check`} style={{
                    flex: 1,
                    fontSize: '0.875rem',
                    color: included ? 'var(--text-primary)' : 'var(--text-muted)',
                    cursor: 'pointer',
                  }}>
                    {m.displayName}
                    {m.uid === user?.uid && <span style={{ color: 'var(--text-muted)', marginLeft: '0.3rem' }}>(you)</span>}
                  </label>

                  {included && (
                    <>
                      {splitType === 'equal' && (
                        <span style={{ fontSize: '0.8rem', color: 'var(--accent-primary-hover)', fontWeight: 500 }}>
                          {sym}{equalShare}
                        </span>
                      )}
                      {splitType === 'percentage' && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                          <input
                            id={`pct-${m.uid}-input`}
                            className="form-input"
                            type="number"
                            min="0"
                            max="100"
                            step="0.1"
                            placeholder="0"
                            value={percentageShares[m.uid] ?? ''}
                            onChange={(e) => setPercentageShares((p) => ({ ...p, [m.uid]: e.target.value }))}
                            style={{ width: 68, textAlign: 'right', padding: '0.3rem 0.5rem' }}
                          />
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>%</span>
                        </div>
                      )}
                      {splitType === 'custom' && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{sym}</span>
                          <input
                            id={`custom-${m.uid}-input`}
                            className="form-input"
                            type="number"
                            min="0"
                            step="0.01"
                            placeholder="0.00"
                            value={customShares[m.uid] ?? ''}
                            onChange={(e) => setCustomShares((p) => ({ ...p, [m.uid]: e.target.value }))}
                            style={{ width: 80, textAlign: 'right', padding: '0.3rem 0.5rem' }}
                          />
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {splitType === 'percentage' && Math.abs(pctTotal - 100) > 0.5 && pctTotal > 0 && (
          <p style={{ fontSize: '0.8rem', color: 'var(--accent-red-hover)' }}>
            Percentages must add up to 100%. Current: {pctTotal.toFixed(1)}%
          </p>
        )}
        {splitType === 'custom' && totalAmount > 0 && Math.abs(customTotal - totalAmount) > 0.01 && customTotal > 0 && (
          <p style={{ fontSize: '0.8rem', color: 'var(--accent-red-hover)' }}>
            Custom shares ({sym}{customTotal.toFixed(2)}) must equal the total ({sym}{totalAmount.toFixed(2)}).
          </p>
        )}
      </form>
    </Modal>
  );
}
