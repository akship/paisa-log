import AsyncStorage from "@react-native-async-storage/async-storage";
import { SavedCalculatorScenario } from "@shared/sip";
import { VaultCrypto } from "@/core/crypto/vault-crypto";

const STORAGE_PREFIX = "@paisalog_saved_calc_";

function getStorageKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId}`;
}

/** Loads and decrypts saved calculator scenarios from device-local AsyncStorage. */
export async function loadLocalCalculators(
  userId: string,
  vaultKey: Uint8Array | null
): Promise<SavedCalculatorScenario[]> {
  if (!vaultKey) return [];
  try {
    const encrypted = await AsyncStorage.getItem(getStorageKey(userId));
    if (!encrypted) return [];
    const json = VaultCrypto.decryptString(encrypted, vaultKey);
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return (parsed as SavedCalculatorScenario[]).sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

/** Encrypts and persists saved calculator scenarios exclusively on the local device. */
export async function saveLocalCalculators(
  userId: string,
  scenarios: SavedCalculatorScenario[],
  vaultKey: Uint8Array | null
): Promise<void> {
  if (!vaultKey) {
    throw new Error("Vault is locked");
  }
  const sorted = [...scenarios].sort((a, b) => b.updatedAt - a.updatedAt);
  const encrypted = VaultCrypto.encryptString(JSON.stringify(sorted), vaultKey);
  await AsyncStorage.setItem(getStorageKey(userId), encrypted);
}
