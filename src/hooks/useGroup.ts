'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { subscribeToUserGroups } from '@/lib/firestore';
import { Group } from '@/types';

export function useUserGroups() {
  const { user } = useAuth();
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setGroups([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsub = subscribeToUserGroups(user.uid, (g) => {
      setGroups(g);
      setLoading(false);
    });
    return unsub;
  }, [user]);

  return { groups, loading };
}
