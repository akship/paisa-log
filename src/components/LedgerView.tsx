'use client';

import React, { useState } from 'react';
import { Settlement, BalanceEntry } from '@/types';
import { formatCurrency } from '@/lib/ledgerUtils';
import { recordSettlement } from '@/lib/firestore';
import { CheckCircle2, ArrowRight } from 'lucide-react';

interface Props {
  balances: BalanceEntry[];
  settlements: Settlement[];
  currencySymbol: string;
  loading?: boolean;
  groupId: string;
  isOwner: boolean;
  userId: string | undefined;
  members: { uid: string; displayName: string }[];
}

const LedgerView = React.memo(function LedgerView({ balances, settlements, currencySymbol, loading, groupId, isOwner, userId, members }: Props) {
  const sym = currencySymbol;
  const [settling, setSettling] = useState<string | null>(null);

  const resolveName = (uid: string, fallback: string) => {
    const member = members.find(m => m.uid === uid);
    return member?.displayName || fallback;
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {[1, 2, 3].map((i) => (
          <div key={i} className="skeleton" style={{ height: 56, borderRadius: 'var(--radius-md)' }} />
        ))}
      </div>
    );
  }

  if (balances.length === 0) {
    return (
      <div className="empty-state" style={{ padding: '1.5rem' }}>
        <p style={{ fontSize: '0.85rem' }}>No transactions to compute balances from.</p>
      </div>
    );
  }

  const allSettled = settlements.length === 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div>
        <h4 style={{
          fontSize: '0.8rem',
          fontWeight: 600,
          color: 'var(--text-muted)',
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
          marginBottom: '0.6rem',
        }}>
          Net Balances
        </h4>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          {balances.map((b) => {
            const positive = b.netBalance > 0;
            const zero = Math.abs(b.netBalance) < 0.01;
            return (
              <div key={b.uid} style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.6rem 0.85rem',
                background: zero
                  ? 'var(--bg-glass)'
                  : positive
                    ? 'var(--accent-green-dim)'
                    : 'var(--accent-red-dim)',
                border: `1px solid ${zero
                  ? 'var(--border-glass)'
                  : positive
                    ? 'rgba(16,185,129,0.2)'
                    : 'rgba(244,63,94,0.2)'}`,
                borderRadius: 'var(--radius-md)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <div style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: zero ? 'var(--text-muted)' : positive ? 'var(--accent-green)' : 'var(--accent-red)',
                    flexShrink: 0,
                  }} />
                  <span style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                    {resolveName(b.uid, b.displayName)}
                  </span>
                </div>
                <span style={{
                  fontFamily: 'var(--font-heading)',
                  fontWeight: 700,
                  fontSize: '0.95rem',
                  color: zero ? 'var(--text-muted)' : positive ? 'var(--accent-green)' : 'var(--accent-red)',
                }}>
                  {zero ? 'Settled ✓' : positive ? `+${formatCurrency(b.netBalance, sym)}` : `-${formatCurrency(b.netBalance, sym)}`}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="divider" />

      <div>
        <h4 style={{
          fontSize: '0.8rem',
          fontWeight: 600,
          color: 'var(--text-muted)',
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
          marginBottom: '0.6rem',
        }}>
          Suggested Settlements
        </h4>

        {allSettled ? (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
            padding: '0.85rem',
            background: 'var(--accent-green-dim)',
            border: '1px solid rgba(16,185,129,0.2)',
            borderRadius: 'var(--radius-md)',
          }}>
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <p style={{ fontSize: '0.875rem', color: 'var(--accent-green)', fontWeight: 500 }}>
              All settled up! No payments needed.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {settlements.map((s, i) => (
              <div key={i} style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '0.5rem',
                padding: '0.75rem 0.85rem',
                background: 'var(--bg-glass)',
                border: '1px solid var(--border-glass)',
                borderRadius: 'var(--radius-md)',
              }}>
                <span style={{
                  padding: '0.2rem 0.55rem',
                  background: 'var(--accent-red-dim)',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '0.825rem',
                  fontWeight: 600,
                  color: 'var(--accent-red-hover)',
                  flexShrink: 0,
                }}>
                  {resolveName(s.fromUid, s.fromName)}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-white/40 shrink-0" />
                <span style={{
                  fontFamily: 'var(--font-heading)',
                  fontWeight: 700,
                  color: 'var(--text-primary)',
                  flexShrink: 0,
                }}>
                  {formatCurrency(s.amount, sym)}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-white/40 shrink-0" />
                <span style={{
                  padding: '0.2rem 0.55rem',
                  background: 'var(--accent-green-dim)',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '0.825rem',
                  fontWeight: 600,
                  color: 'var(--accent-green)',
                  flexShrink: 0,
                }}>
                  {resolveName(s.toUid, s.toName)}
                </span>

                <div style={{ flex: '1 1 auto' }} />

                {(isOwner || userId === s.fromUid || userId === s.toUid) && (
                  <button
                    className="btn btn-ghost btn-sm"
                    disabled={settling !== null}
                    onClick={async () => {
                      const fromDisplayName = resolveName(s.fromUid, s.fromName);
                      const toDisplayName = resolveName(s.toUid, s.toName);
                      if (!confirm(`Are you sure you want to record that ${fromDisplayName} paid ${formatCurrency(s.amount, sym)} to ${toDisplayName}?`)) return;
                      setSettling(`${s.fromUid}-${s.toUid}`);
                      try {
                        await recordSettlement(groupId, s.fromUid, fromDisplayName, s.toUid, toDisplayName, s.amount);
                      } catch (e) {
                        console.error('Failed to settle', e);
                      } finally {
                        setSettling(null);
                      }
                    }}
                    style={{ padding: '0.3rem 0.6rem', fontSize: '0.75rem', marginLeft: 'auto' }}
                  >
                    {settling === `${s.fromUid}-${s.toUid}` ? '...' : 'Settle Up'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
});

export default LedgerView;
