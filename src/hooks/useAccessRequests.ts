'use client';

import { useEffect, useState } from 'react';
import { subscribeToPendingRequests } from '@/lib/firestore';
import { AccessRequest } from '@/types';

export function useAccessRequests(groupId: string, isOwner: boolean) {
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!groupId || !isOwner) {
      setRequests([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsub = subscribeToPendingRequests(groupId, (reqs) => {
      setRequests(reqs);
      setLoading(false);
    });
    return unsub;
  }, [groupId, isOwner]);

  return { requests, loading };
}
