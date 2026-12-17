import AsyncStorage from "@react-native-async-storage/async-storage";
import { GoogleSignin } from "@react-native-google-signin/google-signin";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signOut as firebaseSignOut,
  User,
} from "firebase/auth";
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  deriveKeyFromPin,
  generateSecureSalt,
  VaultCrypto,
} from "@/core/crypto/vault-crypto";
import {
  clearVaultKey,
  hasStoredVaultKey,
  isBiometricAvailable,
  isBiometricEnabled,
  saveVaultKey,
  setBiometricEnabled,
  unlockVaultKeyWithBiometrics,
} from "@/core/storage/vault-storage";
import { auth, configureGoogleSignIn } from "@/data/firebase/config";
import {
  getUserPreferences,
  updateUserPreferences,
} from "@/data/repositories/preferences-repository";
import { VAULT_CANARY } from "@/domain/constants";
import { UserPreferences } from "@/domain/models";

const PREFS_CACHE_PREFIX = "@paisalog_prefs_";

interface AuthContextValue {
  user: User | null;
  preferences: UserPreferences | null;
  vaultKey: Uint8Array | null;
  loading: boolean;
  isVaultUnlocked: boolean;
  biometricAvailable: boolean;
  biometricEnabled: boolean;
  canUnlockWithBiometrics: boolean;
  signInWithGoogle: () => Promise<void>;
  unlockWithPin: (pin: string) => Promise<void>;
  unlockWithBiometrics: () => Promise<{ success: boolean; error?: string }>;
  toggleBiometricUnlock: (enable: boolean) => Promise<void>;
  lockVault: () => void;
  signOut: () => Promise<void>;
  refreshPreferences: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [vaultKey, setVaultKey] = useState<Uint8Array | null>(null);
  const [loading, setLoading] = useState(true);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricEnabled, setBiometricEnabledState] = useState(false);
  const [hasBiometricKey, setHasBiometricKey] = useState(false);

  useEffect(() => {
    configureGoogleSignIn();
    isBiometricAvailable().then(setBiometricAvailable).catch(() => setBiometricAvailable(false));
  }, []);

  const refreshPreferences = useCallback(async () => {
    if (!auth.currentUser) return;
    const prefs = await getUserPreferences(auth.currentUser.uid);
    setPreferences(prefs);
    AsyncStorage.setItem(`${PREFS_CACHE_PREFIX}${auth.currentUser.uid}`, JSON.stringify(prefs)).catch(
      () => {}
    );
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setVaultKey(null);

      if (!currentUser) {
        setPreferences(null);
        setBiometricEnabledState(false);
        setHasBiometricKey(false);
        setLoading(false);
        return;
      }

      const prefsKey = `${PREFS_CACHE_PREFIX}${currentUser.uid}`;
      try {
        const enabled = await isBiometricEnabled(currentUser.uid);
        setBiometricEnabledState(enabled);

        if (!enabled) {
          await clearVaultKey(currentUser.uid).catch(() => {});
          setHasBiometricKey(false);
        } else {
          const hasKey = await hasStoredVaultKey(currentUser.uid).catch(() => false);
          setHasBiometricKey(hasKey);
        }

        const cachedRaw = await AsyncStorage.getItem(prefsKey).catch(() => null);
        if (cachedRaw) {
          try {
            setPreferences(JSON.parse(cachedRaw));
            setLoading(false);
          } catch {
            // Ignore malformed cache
          }
        }
        const prefs = await getUserPreferences(currentUser.uid);
        setPreferences(prefs);
        AsyncStorage.setItem(prefsKey, JSON.stringify(prefs)).catch(() => {});
      } finally {
        setLoading(false);
      }
    });

    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    const idToken = response.data?.idToken;
    if (!idToken) {
      throw new Error("Google Sign-In did not return an ID token");
    }
    const credential = GoogleAuthProvider.credential(idToken);
    await signInWithCredential(auth, credential);
  }, []);

  const unlockWithPin = useCallback(
    async (pin: string) => {
      if (!user || !preferences) {
        throw new Error("Not signed in");
      }
      if (!/^\d{6}$/.test(pin)) {
        throw new Error("PIN must be 6 digits");
      }

      let salt = preferences.encryptionSalt;
      let token = preferences.pinVerificationToken;

      if (!salt || !token) {
        salt = generateSecureSalt();
        const newKey = await deriveKeyFromPin(pin, salt);
        token = VaultCrypto.encryptString(VAULT_CANARY, newKey);
        await updateUserPreferences(user.uid, {
          encryptionSalt: salt,
          pinVerificationToken: token,
        });
        setPreferences({ ...preferences, encryptionSalt: salt, pinVerificationToken: token });
        if (biometricEnabled) {
          await saveVaultKey(user.uid, newKey).catch(() => {});
          setHasBiometricKey(true);
        }
        setVaultKey(newKey);
        return;
      }

      const candidateKey = await deriveKeyFromPin(pin, salt);
      const decryptedCanary = VaultCrypto.decryptString(token, candidateKey);
      if (decryptedCanary !== VAULT_CANARY) {
        throw new Error("Incorrect PIN");
      }

      if (biometricEnabled) {
        await saveVaultKey(user.uid, candidateKey).catch(() => {});
        setHasBiometricKey(true);
      }
      setVaultKey(candidateKey);
    },
    [user, preferences, biometricEnabled]
  );

  const unlockWithBiometrics = useCallback(async (): Promise<{
    success: boolean;
    error?: string;
  }> => {
    if (!user || !biometricEnabled || !biometricAvailable) {
      return { success: false };
    }
    const res = await unlockVaultKeyWithBiometrics(user.uid);
    if (!res.key) {
      return { success: false, error: res.error };
    }
    setVaultKey(res.key);
    return { success: true };
  }, [user, biometricEnabled, biometricAvailable]);

  const toggleBiometricUnlock = useCallback(
    async (enable: boolean) => {
      if (!user) {
        throw new Error("Not signed in");
      }
      if (!enable) {
        await setBiometricEnabled(user.uid, false);
        await clearVaultKey(user.uid).catch(() => {});
        setBiometricEnabledState(false);
        setHasBiometricKey(false);
        return;
      }

      const available = await isBiometricAvailable();
      setBiometricAvailable(available);
      if (!available) {
        throw new Error("Set up fingerprint or face unlock in your phone settings first.");
      }
      if (!vaultKey) {
        throw new Error("Unlock your vault with your PIN first.");
      }

      // Vault is already PIN-unlocked; store key securely without prompting inside <Modal>.
      await saveVaultKey(user.uid, vaultKey);
      await setBiometricEnabled(user.uid, true);
      setBiometricEnabledState(true);
      setHasBiometricKey(true);
    },
    [user, vaultKey]
  );

  const lockVault = useCallback(() => {
    setVaultKey(null);
  }, []);

  const signOut = useCallback(async () => {
    if (user) {
      await clearVaultKey(user.uid).catch(() => {});
    }
    setVaultKey(null);
    setHasBiometricKey(false);
    try {
      await GoogleSignin.signOut();
    } catch {
      // Ignore if not signed in via GoogleSignin
    }
    await firebaseSignOut(auth);
  }, [user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        preferences,
        vaultKey,
        loading,
        isVaultUnlocked: vaultKey !== null,
        biometricAvailable,
        biometricEnabled,
        canUnlockWithBiometrics: biometricAvailable && biometricEnabled && hasBiometricKey,
        signInWithGoogle,
        unlockWithPin,
        unlockWithBiometrics,
        toggleBiometricUnlock,
        lockVault,
        signOut,
        refreshPreferences,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
