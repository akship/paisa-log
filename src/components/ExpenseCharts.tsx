'use client';

import React, { useMemo } from 'react';
import { Transaction } from '@/types';
import { formatCurrency } from '@/lib/ledgerUtils';

interface Props {
  transactions: Transaction[];
  currencySymbol: string;
  members: { uid: string; displayName: string }[];
}

const COLORS = [
  '#6366f1', '#14b8a6', '#10b981', '#f59e0b',
  '#f43f5e', '#8b5cf6', '#06b6d4', '#ec4899',
];

export default function ExpenseCharts({ transactions, currencySymbol, members }: Props) {
  const sym = currencySymbol;

  const resolveName = (uid: string, fallback: string) => {
    const member = members.find(m => m.uid === uid);
    return member?.displayName || fallback;
  };

  const activeTransactions = useMemo(
    () => transactions.filter((t) => t.status === 'active' && t.splitType !== 'settlement'),
    [transactions]
  );

  const byPayer = useMemo(() => {
    const map: Record<string, { name: string; amount: number }> = {};
    for (const tx of activeTransactions) {
      if (!map[tx.paidBy]) map[tx.paidBy] = { name: resolveName(tx.paidBy, tx.paidByName), amount: 0 };
      map[tx.paidBy].amount += tx.amount;
    }
    return Object.values(map).sort((a, b) => b.amount - a.amount);
  }, [activeTransactions, members]);

  const totalSpent = useMemo(
    () => byPayer.reduce((sum, p) => sum + p.amount, 0),
    [byPayer]
  );

  const topExpenses = useMemo(
    () => activeTransactions.slice().sort((a, b) => b.amount - a.amount).slice(0, 5),
    [activeTransactions]
  );

  if (activeTransactions.length === 0) {
    return (
      <div className="empty-state" style={{ padding: '1.5rem' }}>
        <p style={{ fontSize: '0.85rem' }}>Charts will appear as expenses are added.</p>
      </div>
    );
  }

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const slices = byPayer.reduce<Array<{ name: string; amount: number; pct: number; dashLen: number; offset: number; color: string }>>(
    (acc, p, i) => {
      const prev = acc[acc.length - 1];
      const offset = prev ? prev.offset + prev.dashLen : 0;
      const pct = p.amount / totalSpent;
      const dashLen = pct * circumference;
      acc.push({ ...p, pct, dashLen, offset, color: COLORS[i % COLORS.length] });
      return acc;
    },
    []
  );

  const maxExpense = topExpenses[0]?.amount || 1;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div style={{
        padding: '1rem',
        background: 'var(--accent-primary-dim)',
        border: '1px solid rgba(99,102,241,0.2)',
        borderRadius: 'var(--radius-md)',
        textAlign: 'center',
      }}>
        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
          Total Group Spend
        </p>
        <p style={{
          fontFamily: 'var(--font-heading)',
          fontSize: '1.75rem',
          fontWeight: 800,
          color: 'var(--accent-primary-hover)',
          marginTop: '0.2rem',
          animation: 'kl-countUp 0.5s ease',
        }}>
          {formatCurrency(totalSpent, sym)}
        </p>
      </div>

      <div>
        <h4 style={{
          fontSize: '0.8rem',
          fontWeight: 600,
          color: 'var(--text-muted)',
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
          marginBottom: '0.75rem',
        }}>
          Spending by Person
        </h4>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap' }}>
          <svg width="140" height="140" viewBox="0 0 140 140" style={{ flexShrink: 0 }}>
            <circle cx="70" cy="70" r={radius} fill="none" stroke="var(--bg-elevated)" strokeWidth="18" />
            {slices.map((s, i) => (
              <circle
                key={i}
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke={s.color}
                strokeWidth="18"
                strokeDasharray={`${s.dashLen} ${circumference - s.dashLen}`}
                strokeDashoffset={-s.offset + circumference / 4}
                style={{ transition: 'stroke-dasharray 0.5s ease' }}
              />
            ))}
            <text x="70" y="66" textAnchor="middle" fontSize="11" fill="var(--text-muted)" fontFamily="Inter, sans-serif">Spent</text>
            <text x="70" y="82" textAnchor="middle" fontSize="13" fill="var(--text-primary)" fontWeight="700" fontFamily="Manrope, sans-serif">
              {slices.length}
            </text>
            <text x="70" y="94" textAnchor="middle" fontSize="10" fill="var(--text-muted)" fontFamily="Inter, sans-serif">payers</text>
          </svg>

          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            {slices.map((s, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <div style={{ width: 10, height: 10, borderRadius: 2, background: s.color, flexShrink: 0 }} />
                <span style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', flex: 1 }}>{s.name}</span>
                <span style={{ fontSize: '0.825rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {formatCurrency(s.amount, sym)}
                </span>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', width: 36, textAlign: 'right' }}>
                  {(s.pct * 100).toFixed(0)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div>
        <h4 style={{
          fontSize: '0.8rem',
          fontWeight: 600,
          color: 'var(--text-muted)',
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
          marginBottom: '0.75rem',
        }}>
          Top Expenses
        </h4>
        {topExpenses.map((tx, i) => {
          const barWidth = (tx.amount / maxExpense) * 100;
          return (
            <div key={tx.id} style={{ marginBottom: '0.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.2rem' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{tx.description}</span>
                <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {formatCurrency(tx.amount, sym)}
                </span>
              </div>
              <div style={{ background: 'var(--bg-elevated)', borderRadius: 4, height: 6, overflow: 'hidden' }}>
                <div style={{
                  width: `${barWidth}%`,
                  height: '100%',
                  background: COLORS[i % COLORS.length],
                  borderRadius: 4,
                  transition: 'width 0.6s ease',
                }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
