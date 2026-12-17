import AsyncStorage from "@react-native-async-storage/async-storage";
import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { base64ToBytes, bytesToBase64 } from "@/core/crypto/vault-crypto";

const VAULT_KEY_STORAGE_PREFIX = "paisalog_vault_key_";
const BIOMETRIC_PREF_PREFIX = "@paisalog_biometric_enabled_";

function getStorageKey(uid: string): string {
  return `${VAULT_KEY_STORAGE_PREFIX}${uid}`;
}

function getBiometricPrefKey(uid: string): string {
  return `${BIOMETRIC_PREF_PREFIX}${uid}`;
}

export async function isBiometricAvailable(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    if (!hasHardware) return false;
    return await LocalAuthentication.isEnrolledAsync();
  } catch {
    return false;
  }
}

export async function isBiometricEnabled(uid: string): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    const raw = await AsyncStorage.getItem(getBiometricPrefKey(uid));
    return raw === "true";
  } catch {
    return false;
  }
}

export async function setBiometricEnabled(uid: string, enabled: boolean): Promise<void> {
  if (Platform.OS === "web") return;
  await AsyncStorage.setItem(getBiometricPrefKey(uid), enabled ? "true" : "false");
}

export async function hasStoredVaultKey(uid: string): Promise<boolean> {
  if (Platform.OS === "web") return false;
  const value = await SecureStore.getItemAsync(getStorageKey(uid));
  return value !== null;
}

export async function saveVaultKey(uid: string, key: Uint8Array): Promise<void> {
  if (Platform.OS === "web") return;
  await SecureStore.setItemAsync(getStorageKey(uid), bytesToBase64(key), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function unlockVaultKeyWithBiometrics(
  uid: string
): Promise<{ key: Uint8Array | null; error?: string }> {
  if (Platform.OS === "web") return { key: null, error: "Unsupported on web" };

  const enabled = await isBiometricEnabled(uid);
  if (!enabled) return { key: null };

  const stored = await SecureStore.getItemAsync(getStorageKey(uid));
  if (!stored) {
    return { key: null, error: "Enter your 6-digit PIN once to refresh biometric key." };
  }

  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: "Unlock Paisa-log Vault",
    cancelLabel: "Use 6-digit PIN",
    disableDeviceFallback: true,
  });

  if (!result.success) {
    if (result.error === "user_cancel" || result.error === "app_cancel" || result.error === "system_cancel") {
      return { key: null };
    }
    return {
      key: null,
      error: result.warning || `Biometric failed (${result.error})`,
    };
  }

  return { key: base64ToBytes(stored) };
}

export async function clearVaultKey(uid: string): Promise<void> {
  if (Platform.OS === "web") return;
  await SecureStore.deleteItemAsync(getStorageKey(uid));
}
