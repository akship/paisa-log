export const BASE_EXPENSE_CATEGORIES = [
  "Grocery",
  "Food & Dining",
  "Transportation",
  "Bills & EMIs",
  "Shopping & Self Care",
  "Vacation",
  "Gifts",
  "Investment Loss",
  "Misc",
];

export const BASE_INCOME_CATEGORIES = [
  "Cashback",
  "Refund",
  "Gift Received",
  "Bonus",
  "Other",
];

export const BASE_PORTFOLIO_CATEGORIES = {
  LIQUID: ["Bank Balance", "Cash in Hand"],
  INVESTMENTS: ["Stocks", "Mutual Funds", "Gold", "Fixed Deposits", "PF/PPF", "Other"],
  RECEIVABLES: ["Real Estate", "Vehicles", "Jewelry", "Other Assets"],
  LIABILITIES: ["Loans Taken", "Credit Card debt", "Mortgage/EMI Owed"],
};

export const VAULT_CANARY = "vault-unlocked";

export const MIGRATION_VERSION = 3;

export const EXPENSE_REMAP: Record<string, string> = {
  "Bills & Utilities": "Bills & EMIs",
  "EMI": "Bills & EMIs",
  "Insurance": "Bills & EMIs",
  "Shopping": "Shopping & Self Care",
  "Medicines": "Shopping & Self Care",
  "Entertainment": "Misc",
  "Travel": "Vacation",
  "Taxes": "Misc",
  "Other": "Misc",
};

export const INCOME_REMAP: Record<string, string> = {
  "Cashback & Rewards": "Cashback",
  "Cashback/Rewards": "Cashback",
  "Gifts Received": "Gift Received",
  "Bussiness": "Other",
  "Rental Income": "Other",
  "Investment Gain": "Other",
  "Interest/Dividends": "Other",
  "Interest & Gains": "Other",
};

export const REMOVED_INCOME_CATEGORIES = new Set([
  "Salary",
  "Interest & Gains",
  "Interest/Dividends",
  "Investment Gain",
  "Rental Income",
  "Bussiness",
  "Gift",
  "Gifts",
  "Income",
  "Investment",
  "Investments",
]);

/** Normalizes saved credit categories, remapping/dropping legacy tags. */
export function normalizeIncomeCategories(
  rawList: string[] | undefined,
  fillMissingBase = true
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of rawList ?? BASE_INCOME_CATEGORIES) {
    const trimmed = raw.trim();
    if (!trimmed || REMOVED_INCOME_CATEGORIES.has(trimmed)) continue;
    const mapped = INCOME_REMAP[trimmed] ?? trimmed;
    if (mapped && !REMOVED_INCOME_CATEGORIES.has(mapped) && !seen.has(mapped)) {
      seen.add(mapped);
      result.push(mapped);
    }
  }

  if (fillMissingBase) {
    for (const base of BASE_INCOME_CATEGORIES) {
      if (!seen.has(base)) {
        seen.add(base);
        result.push(base);
      }
    }
  }

  return result;
}

/** Normalizes saved expense categories, applying legacy remaps when needed. */
export function normalizeExpenseCategories(
  rawList: string[] | undefined,
  fillMissingBase = true
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of rawList ?? BASE_EXPENSE_CATEGORIES) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const mapped = EXPENSE_REMAP[trimmed] ?? trimmed;
    if (mapped && !seen.has(mapped)) {
      seen.add(mapped);
      result.push(mapped);
    }
  }

  if (fillMissingBase) {
    for (const base of BASE_EXPENSE_CATEGORIES) {
      if (!seen.has(base)) {
        seen.add(base);
        result.push(base);
      }
    }
  }

  return result;
}

export const PRISM_COLORS = [
  "#0ea5e9",
  "#06b6d4",
  "#3b82f6",
  "#6366f1",
  "#2dd4bf",
  "#38bdf8",
  "#22d3ee",
  "#60a5fa",
];
