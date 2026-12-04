import { Settlement, Transaction, BalanceEntry } from '@/types';

/**
 * Computes each member's net balance across all active transactions.
 * Positive balance = owed money (creditor).
 * Negative balance = owes money (debtor).
 */
export function computeBalances(transactions: Transaction[]): BalanceEntry[] {
  const balanceMap: Record<string, { displayName: string; net: number }> = {};

  const ensure = (uid: string, name: string) => {
    if (!balanceMap[uid]) balanceMap[uid] = { displayName: name, net: 0 };
  };

  for (const tx of transactions) {
    if (tx.status !== 'active') continue;

    ensure(tx.paidBy, tx.paidByName);
    // Payer is owed the full amount
    balanceMap[tx.paidBy].net += tx.amount;

    // Each member in the split owes their share
    for (const [uid, split] of Object.entries(tx.splitAmong)) {
      ensure(uid, split.displayName);
      balanceMap[uid].net -= split.share;
    }
  }

  return Object.entries(balanceMap).map(([uid, { displayName, net }]) => ({
    uid,
    displayName,
    netBalance: Math.round(net * 100) / 100, // round to 2 decimal places
  }));
}

/**
 * Debt-simplification algorithm: minimizes the number of payments needed
 * to settle all debts. Uses a greedy two-pointer approach (O(n log n)).
 *
 * Based on the same approach used by Splitwise.
 */
export function simplifyDebts(balances: BalanceEntry[]): Settlement[] {
  const settlements: Settlement[] = [];

  // Separate into creditors (positive) and debtors (negative)
  const creditors = balances
    .filter((b) => b.netBalance > 0.01)
    .sort((a, b) => b.netBalance - a.netBalance);
  const debtors = balances
    .filter((b) => b.netBalance < -0.01)
    .sort((a, b) => a.netBalance - b.netBalance);

  let ci = 0; // creditor index
  let di = 0; // debtor index

  const credAmt = creditors.map((c) => c.netBalance);
  const debtAmt = debtors.map((d) => Math.abs(d.netBalance));

  while (ci < creditors.length && di < debtors.length) {
    const pay = Math.min(credAmt[ci], debtAmt[di]);
    const roundedPay = Math.round(pay * 100) / 100;

    if (roundedPay > 0) {
      settlements.push({
        fromUid: debtors[di].uid,
        fromName: debtors[di].displayName,
        toUid: creditors[ci].uid,
        toName: creditors[ci].displayName,
        amount: roundedPay,
      });
    }

    credAmt[ci] -= pay;
    debtAmt[di] -= pay;

    if (credAmt[ci] < 0.01) ci++;
    if (debtAmt[di] < 0.01) di++;
  }

  return settlements;
}

/**
 * Given a total amount and a list of member UIDs + names,
 * returns an equally-split splitAmong record.
 */
export function computeEqualSplit(
  totalAmount: number,
  members: { uid: string; displayName: string }[]
): Record<string, { share: number; displayName: string }> {
  if (members.length === 0) return {};
  const perPerson = Math.round((totalAmount / members.length) * 100) / 100;
  const result: Record<string, { share: number; displayName: string }> = {};

  let distributed = 0;
  members.forEach((m, i) => {
    const share = i === members.length - 1
      ? Math.round((totalAmount - distributed) * 100) / 100
      : perPerson;
    result[m.uid] = { share, displayName: m.displayName };
    distributed += perPerson;
  });

  return result;
}

/**
 * Validates that a custom split sums to the total amount.
 */
export function validateCustomSplit(
  totalAmount: number,
  splitAmong: Record<string, { share: number; displayName: string }>
): boolean {
  const sum = Object.values(splitAmong).reduce((acc, m) => acc + m.share, 0);
  return Math.abs(sum - totalAmount) < 0.01;
}

/**
 * Converts percentage splits into absolute amounts.
 */
export function percentageToAbsolute(
  totalAmount: number,
  splits: Record<string, { percentage: number; displayName: string }>
): Record<string, { share: number; displayName: string }> {
  const result: Record<string, { share: number; displayName: string }> = {};
  let distributed = 0;
  const entries = Object.entries(splits);

  entries.forEach(([uid, { percentage, displayName }], i) => {
    const share = i === entries.length - 1
      ? Math.round((totalAmount - distributed) * 100) / 100
      : Math.round((totalAmount * percentage) / 100 * 100) / 100;
    result[uid] = { share, displayName };
    distributed += share;
  });

  return result;
}

/**
 * Formats a number as a currency string.
 */
export function formatCurrency(amount: number, symbol: string): string {
  return `${symbol}${Math.abs(amount).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
