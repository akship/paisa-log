import { doc, getDoc, increment, onSnapshot, setDoc, updateDoc } from "firebase/firestore";
import { VaultCrypto } from "@/core/crypto/vault-crypto";
import { db } from "@/data/firebase/config";
import {
  BASE_EXPENSE_CATEGORIES,
  BASE_INCOME_CATEGORIES,
  BASE_PORTFOLIO_CATEGORIES,
} from "@/domain/constants";
import { LedgerFlowsData, TransactionType, UserPreferences } from "@/domain/models";

const USERS_COLLECTION = "users";

export function createDefaultPreferences(): UserPreferences {
  return {
    enabledExpenseCategories: [...BASE_EXPENSE_CATEGORIES],
    enabledIncomeCategories: [...BASE_INCOME_CATEGORIES],
    portfolioCategories: { ...BASE_PORTFOLIO_CATEGORIES },
    categoryUsage: {
      expense: {},
      income: {},
    },
  };
}

export function subscribeToUserPreferences(
  userId: string,
  onUpdate: (prefs: UserPreferences) => void
) {
  const defaults = createDefaultPreferences();
  const docRef = doc(db, USERS_COLLECTION, userId);
  return onSnapshot(docRef, (snap) => {
    if (!snap.exists()) {
      onUpdate(defaults);
      return;
    }
    const data = snap.data();
    onUpdate({
      customDisplayName: data.customDisplayName,
      encryptionSalt: data.encryptionSalt,
      pinVerificationToken: data.pinVerificationToken,
      enabledExpenseCategories: data.enabledExpenseCategories || defaults.enabledExpenseCategories,
      enabledIncomeCategories: data.enabledIncomeCategories || defaults.enabledIncomeCategories,
      portfolioCategories: data.portfolioCategories || defaults.portfolioCategories,
      categoryUsage: data.categoryUsage || defaults.categoryUsage,
      migrationVersion: data.migrationVersion ?? 0,
      encryptedLedgerFlows: data.encryptedLedgerFlows,
    });
  });
}

export async function getUserPreferences(userId: string): Promise<UserPreferences> {
  const defaults = createDefaultPreferences();
  const docRef = doc(db, USERS_COLLECTION, userId);
  const snap = await getDoc(docRef);

  if (!snap.exists()) {
    return defaults;
  }

  const data = snap.data();
  return {
    customDisplayName: data.customDisplayName,
    encryptionSalt: data.encryptionSalt,
    pinVerificationToken: data.pinVerificationToken,
    enabledExpenseCategories: data.enabledExpenseCategories || defaults.enabledExpenseCategories,
    enabledIncomeCategories: data.enabledIncomeCategories || defaults.enabledIncomeCategories,
    portfolioCategories: data.portfolioCategories || defaults.portfolioCategories,
    categoryUsage: data.categoryUsage || defaults.categoryUsage,
    migrationVersion: data.migrationVersion ?? 0,
    encryptedLedgerFlows: data.encryptedLedgerFlows,
  };
}

export async function updateUserPreferences(
  userId: string,
  data: Partial<UserPreferences>
): Promise<void> {
  const docRef = doc(db, USERS_COLLECTION, userId);
  const snap = await getDoc(docRef);

  if (!snap.exists()) {
    await setDoc(docRef, { ...createDefaultPreferences(), ...data });
  } else {
    await updateDoc(docRef, data);
  }
}

export async function incrementCategoryUsage(
  userId: string,
  type: TransactionType,
  category: string
): Promise<void> {
  const docRef = doc(db, USERS_COLLECTION, userId);
  const fieldPath = `categoryUsage.${type}.${category.replace(/\./g, "_")}`;

  try {
    await updateDoc(docRef, { [fieldPath]: increment(1) });
  } catch {
    // Doc might not exist yet on first entry
  }
}

export function decryptLedgerFlows(
  preferences: UserPreferences | null,
  vaultKey: Uint8Array | null
): LedgerFlowsData {
  const empty: LedgerFlowsData = { inflow: [], outflow: [] };
  if (!preferences?.encryptedLedgerFlows || !vaultKey) return empty;
  try {
    const json = VaultCrypto.decryptString(preferences.encryptedLedgerFlows, vaultKey);
    const parsed = JSON.parse(json);
    return {
      inflow: Array.isArray(parsed?.inflow) ? parsed.inflow : [],
      outflow: Array.isArray(parsed?.outflow) ? parsed.outflow : [],
    };
  } catch {
    return empty;
  }
}

export async function saveLedgerFlows(
  userId: string,
  flows: LedgerFlowsData,
  vaultKey: Uint8Array | null
): Promise<void> {
  if (!vaultKey) {
    throw new Error("Vault is locked");
  }
  const encrypted = VaultCrypto.encryptString(JSON.stringify(flows), vaultKey);
  await updateUserPreferences(userId, { encryptedLedgerFlows: encrypted });
}
