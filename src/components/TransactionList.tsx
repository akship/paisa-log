'use client';

import React from 'react';
import { Transaction, Group } from '@/types';
import { softDeleteTransaction, revertTransaction } from '@/lib/firestore';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/context/AuthContext';
import { formatCurrency } from '@/lib/ledgerUtils';
import { Ban, Handshake, Wallet, RotateCcw, Pencil, X } from 'lucide-react';

interface Props {
  transactions: Transaction[];
  loading: boolean;
  group: Group;
  members: { uid: string; displayName: string }[];
  canEdit: boolean;
  isOwner: boolean;
  onEdit: (tx: Transaction) => void;
}

const TransactionList = React.memo(function TransactionList({ transactions, loading, group, members, canEdit, isOwner, onEdit }: Props) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const sym = group.currencySymbol;

  const resolveName = (uid: string | null | undefined, fallback: string | null | undefined) => {
    if (!uid) return fallback || 'Unknown';
    const member = members.find(m => m.uid === uid);
    return member?.displayName || fallback || 'Unknown';
  };

  const handleSoftDelete = async (tx: Transaction) => {
    if (!user) return;
    try {
      const myName = resolveName(user.uid, user.displayName);
      await softDeleteTransaction(group.id, tx.id, user.uid, myName);
      showToast('Transaction crossed out.', 'warning');
    } catch {
      showToast('Failed to cross out transaction.', 'error');
    }
  };

  const handleRevert = async (tx: Transaction) => {
    if (!user) return;
    try {
      const myName = resolveName(user.uid, user.displayName);
      await revertTransaction(group.id, tx.id, user.uid, myName);
      showToast('Transaction restored.', 'success');
    } catch {
      showToast('Failed to restore transaction.', 'error');
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="skeleton" style={{ height: 72, borderRadius: 'var(--radius-md)' }} />
        ))}
      </div>
    );
  }

  if (transactions.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-state-icon">💸</div>
        <p style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>No expenses yet</p>
        <p style={{ fontSize: '0.85rem' }}>
          {canEdit ? 'Add your first expense using the button above.' : 'Expenses added by editors will appear here.'}
        </p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      {transactions.map((tx) => {
        const isDeleted = tx.status === 'soft_deleted';
        const isSettlement = tx.splitType === 'settlement';
        const myShare = tx.splitAmong[user?.uid ?? ''];

        let toName = '';
        if (isSettlement) {
          const keys = Object.keys(tx.splitAmong);
          if (keys.length > 0) toName = resolveName(keys[0], tx.splitAmong[keys[0]].displayName);
        }

        return (
          <div
            key={tx.id}
            className={isDeleted ? 'tx-soft-deleted' : ''}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              padding: '0.85rem 1rem',
              background: isDeleted ? 'rgba(245,158,11,0.04)' : 'var(--bg-glass)',
              border: `1px solid ${isDeleted ? 'rgba(245,158,11,0.15)' : 'var(--border-glass)'}`,
              borderRadius: 'var(--radius-md)',
              transition: 'all var(--transition-fast)',
              animation: 'kl-slideInDown 0.2s ease',
            }}
          >
            <div style={{
              width: 38,
              height: 38,
              borderRadius: 'var(--radius-md)',
              background: isDeleted ? 'var(--accent-amber-dim)' : 'var(--accent-primary-dim)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}>
              {isDeleted ? (
                <Ban className="w-4 h-4 text-amber-400" />
              ) : isSettlement ? (
                <Handshake className="w-4 h-4 text-emerald-400" />
              ) : (
                <Wallet className="w-4 h-4 text-primary" />
              )}
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <p
                className="tx-description"
                style={{
                  fontWeight: 500,
                  fontSize: '0.9rem',
                  color: isDeleted ? 'var(--text-muted)' : 'var(--text-primary)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {isSettlement ? `${resolveName(tx.paidBy, tx.paidByName)} paid ${toName}` : tx.description}
              </p>
              {!isSettlement && (
                <p style={{ fontSize: '0.775rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>
                  Paid by <strong style={{ color: 'var(--text-secondary)' }}>{resolveName(tx.paidBy, tx.paidByName)}</strong>
                  {isDeleted && tx.deletedByName && (
                    <span style={{ color: 'var(--accent-amber)', marginLeft: '0.5rem' }}>
                      · crossed out by {resolveName(tx.deletedBy, tx.deletedByName)}
                    </span>
                  )}
                </p>
              )}
              {isSettlement && isDeleted && tx.deletedByName && (
                <p style={{ fontSize: '0.775rem', color: 'var(--accent-amber)', marginTop: '0.1rem' }}>
                  crossed out by {resolveName(tx.deletedBy, tx.deletedByName)}
                </p>
              )}
              {myShare && (
                <p style={{ fontSize: '0.75rem', color: isDeleted ? 'var(--text-muted)' : 'var(--accent-primary-hover)', marginTop: '0.1rem' }}>
                  Your share: {formatCurrency(myShare.share, sym)}
                </p>
              )}
            </div>

            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <p style={{
                fontFamily: 'var(--font-heading)',
                fontWeight: 700,
                fontSize: '1rem',
                color: isDeleted ? 'var(--text-muted)' : 'var(--text-primary)',
              }}>
                {formatCurrency(tx.amount, sym)}
              </p>
              <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'capitalize' }}>
                {isSettlement ? 'Settlement' : tx.splitType}
              </p>
            </div>

            {(canEdit || isOwner) && (
              <div style={{ display: 'flex', gap: '0.3rem', flexShrink: 0 }}>
                {isDeleted ? (
                  canEdit && (
                    <button
                      id={`revert-${tx.id}-btn`}
                      className="btn btn-success btn-sm btn-icon"
                      onClick={() => handleRevert(tx)}
                      title="Restore transaction"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )
                ) : (
                  canEdit && (
                    <>
                      <button
                        id={`edit-${tx.id}-btn`}
                        className="btn btn-ghost btn-sm btn-icon"
                        onClick={() => onEdit(tx)}
                        title="Edit transaction"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        id={`soft-delete-${tx.id}-btn`}
                        className="btn btn-ghost btn-sm btn-icon"
                        onClick={() => handleSoftDelete(tx)}
                        title="Cross out transaction"
                        style={{ color: 'var(--accent-amber)' }}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
});

export default TransactionList;
