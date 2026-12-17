'use client';

import React, { createContext, useContext, useEffect, useState, ReactNode, useCallback, useMemo } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  GoogleAuthProvider,
  signInAnonymously,
  signOut,
  updateProfile,
  linkWithPopup,
} from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { upsertUser } from '@/lib/firestore';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  signInWithGoogle: () => Promise<User | null>;
  signInAnon: (displayName: string) => Promise<User>;
  linkWithGoogle: () => Promise<User | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        await upsertUser({
          uid: firebaseUser.uid,
          displayName: firebaseUser.displayName ?? 'Anonymous',
          photoURL: firebaseUser.photoURL,
          isAnonymous: firebaseUser.isAnonymous,
        });
      }
      setLoading(false);
    });
    return unsub;
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    const provider = new GoogleAuthProvider();
    try {
      const cred = await signInWithPopup(auth, provider);
      return cred.user;
    } catch (error: unknown) {
      const err = error as { code?: string };
      if (err?.code !== 'auth/popup-closed-by-user') {
        console.error('Error signing in with Google:', error);
      }
      throw error;
    }
  }, []);

  const signInAnon = useCallback(async (displayName: string): Promise<User> => {
    const cred = await signInAnonymously(auth);

    try {
      await updateProfile(cred.user, { displayName });
    } catch (e) {
      console.warn('updateProfile failed during signInAnon:', e);
    }

    try {
      await upsertUser({
        uid: cred.user.uid,
        displayName,
        photoURL: null,
        isAnonymous: true,
      });
    } catch (e) {
      console.warn('upsertUser failed during signInAnon:', e);
    }

    setUser(cred.user);
    return cred.user;
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const linkWithGoogle = useCallback(async (): Promise<User | null> => {
    if (!user || !user.isAnonymous) return null;
    const provider = new GoogleAuthProvider();
    try {
      const cred = await linkWithPopup(user, provider);
      await upsertUser({
        uid: cred.user.uid,
        displayName: cred.user.displayName ?? 'Anonymous',
        photoURL: cred.user.photoURL,
        isAnonymous: false,
      });
      setUser(cred.user);
      return cred.user;
    } catch (error: unknown) {
      const err = error as { code?: string };
      if (err?.code !== 'auth/popup-closed-by-user') {
        console.error('Error linking with Google:', error);
      }
      throw error;
    }
  }, [user]);

  const value = useMemo(
    () => ({ user, loading, signInWithGoogle, signInAnon, linkWithGoogle, logout }),
    [user, loading, signInWithGoogle, signInAnon, linkWithGoogle, logout]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
