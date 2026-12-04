'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Group } from '@/types';
import { useAuth } from '@/context/AuthContext';

interface Props {
  group: Group;
}

const GroupCard = React.memo(function GroupCard({ group }: Props) {
  const { user } = useAuth();
  const [copied, setCopied] = useState(false);

  const isOwner = user?.uid === group.ownerId;
  const groupUrl = typeof window !== 'undefined'
    ? `${window.location.origin}/g?id=${group.id}`
    : `/g?id=${group.id}`;

  const copyLink = async (e: React.MouseEvent) => {
    e.preventDefault();
    await navigator.clipboard.writeText(groupUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const editorCount = group.approvedEditors.length;

  return (
    <Link href={`/g?id=${group.id}`} style={{ textDecoration: 'none', display: 'block' }}>
      <article className="glass-card" style={{
        padding: '1.25rem',
        cursor: 'pointer',
        transition: 'transform var(--transition-fast), box-shadow var(--transition-fast)',
        position: 'relative',
        overflow: 'hidden',
      }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)';
          (e.currentTarget as HTMLElement).style.boxShadow = 'var(--shadow-md)';
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLElement).style.transform = '';
          (e.currentTarget as HTMLElement).style.boxShadow = '';
        }}
      >
        <div style={{
          position: 'absolute',
          top: 0, left: 0, right: 0,
          height: '2px',
          background: isOwner
            ? 'linear-gradient(90deg, var(--accent-primary), var(--accent-teal))'
            : 'linear-gradient(90deg, var(--accent-teal), var(--accent-green))',
        }} />

        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem' }}>
          <div style={{ minWidth: 0 }}>
            <h3 style={{
              fontFamily: 'var(--font-heading)',
              fontSize: '1.05rem',
              fontWeight: 600,
              color: 'var(--text-primary)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}>
              {group.name}
            </h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
              {isOwner ? 'You own this group' : `Owned by ${group.ownerName}`}
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.4rem', flexShrink: 0 }}>
            <span className={`badge ${isOwner ? 'badge-primary' : 'badge-teal'}`}>
              {isOwner ? 'Owner' : 'Editor'}
            </span>
            <span className="badge badge-muted">{group.currencySymbol}</span>
          </div>
        </div>

        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginTop: '1rem',
        }}>
          <div style={{ display: 'flex', gap: '1rem' }}>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>{editorCount}</span>
              /{group.memberLimit} members
            </div>
          </div>

          <button
            id={`copy-link-${group.id}`}
            className="btn btn-ghost btn-sm"
            onClick={copyLink}
            style={{ gap: '0.35rem', fontSize: '0.78rem' }}
          >
            {copied ? (
              <>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--accent-green)" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                <span style={{ color: 'var(--accent-green)' }}>Copied!</span>
              </>
            ) : (
              <>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/>
                </svg>
                Copy Link
              </>
            )}
          </button>
        </div>
      </article>
    </Link>
  );
});

export default GroupCard;
