'use client';

import { useEffect, useState, useCallback } from 'react';
import { QueryDocumentSnapshot } from 'firebase/firestore';
import { subscribeToTransactions, subscribeToAllTransactions, TRANSACTIONS_PAGE_SIZE } from '@/lib/firestore';
import { Transaction } from '@/types';

export function useTransactions(groupId: string) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [pageSize, setPageSize] = useState(TRANSACTIONS_PAGE_SIZE);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setPageSize(TRANSACTIONS_PAGE_SIZE);
  }, [groupId]);

  useEffect(() => {
    if (!groupId) return;
    setLoading(true);

    const unsub = subscribeToTransactions(
      groupId,
      (txs, last) => {
        setTransactions(txs);
        setLastDoc(last);
        setLoading(false);
      },
      null,
      pageSize
    );

    return unsub;
  }, [groupId, pageSize]);

  const loadMore = useCallback(() => {
    setPageSize((prev) => prev + TRANSACTIONS_PAGE_SIZE);
  }, []);

  const hasMore = transactions.length >= pageSize;

  return { transactions, lastDoc, loading, hasMore, loadMore };
}

export function useAllTransactions(groupId: string) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!groupId) return;
    setLoading(true);

    const unsub = subscribeToAllTransactions(groupId, (txs) => {
      setTransactions(txs);
      setLoading(false);
    });

    return unsub;
  }, [groupId]);

  return { transactions, loading };
}
