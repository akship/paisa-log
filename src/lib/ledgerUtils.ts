import type { Settlement, Transaction, BalanceEntry } from '@/types';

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
 * to settle all debts (minimum-transactions philosophy).
 *
 * 1. Works in integer cents/paise to avoid floating-point drift.
 * 2. Pairs exact-match debtor/creditor opposites immediately (1 tx settles 2 people).
 * 3. Runs exact branch-and-bound DFS (with greedy upper bound) for <= 14 remaining
 *    non-zero members to guarantee the strict minimum number of transactions,
 *    falling back to O(n log n) greedy matching for larger groups.
 */
export function simplifyDebts(balances: BalanceEntry[]): Settlement[] {
  const settlements: Settlement[] = [];

  const entries = balances
    .map((b) => ({
      uid: b.uid,
      displayName: b.displayName,
      cents: Math.round(b.netBalance * 100),
    }))
    .filter((b) => Math.abs(b.cents) > 1);

  if (entries.length === 0) return settlements;

  // 1. Exact-match pre-pass: pair any debtor (-X) with a creditor (+X) directly
  const remaining = entries.map((e) => ({ ...e }));
  for (let i = 0; i < remaining.length; i++) {
    if (remaining[i].cents >= 0) continue;
    for (let j = 0; j < remaining.length; j++) {
      if (remaining[j].cents > 0 && remaining[j].cents === -remaining[i].cents) {
        settlements.push({
          fromUid: remaining[i].uid,
          fromName: remaining[i].displayName,
          toUid: remaining[j].uid,
          toName: remaining[j].displayName,
          amount: remaining[j].cents / 100,
        });
        remaining[i].cents = 0;
        remaining[j].cents = 0;
        break;
      }
    }
  }

  const activeAfterPairs = remaining.filter((e) => e.cents !== 0);
  if (activeAfterPairs.length === 0) return settlements;

  // 2. Fast O(n^2) 3-person zero-sum cancellation pass (1 debtor = 2 creditors, or 2 debtors = 1 creditor)
  if (activeAfterPairs.length > 14) {
    const posMap = new Map<number, number[]>();
    const negMap = new Map<number, number[]>();
    for (let i = 0; i < remaining.length; i++) {
      if (remaining[i].cents > 0) {
        const list = posMap.get(remaining[i].cents) ?? [];
        list.push(i);
        posMap.set(remaining[i].cents, list);
      } else if (remaining[i].cents < 0) {
        const list = negMap.get(-remaining[i].cents) ?? [];
        list.push(i);
        negMap.set(-remaining[i].cents, list);
      }
    }

    // 1 debtor (-D) = 2 creditors (+C1 + +C2)
    for (let i = 0; i < remaining.length; i++) {
      if (remaining[i].cents >= 0) continue;
      const debt = -remaining[i].cents;
      let matched = false;
      for (let j = 0; j < remaining.length && !matched; j++) {
        if (remaining[j].cents <= 0 || remaining[j].cents >= debt) continue;
        const needed = debt - remaining[j].cents;
        const candidates = posMap.get(needed) ?? [];
        for (const k of candidates) {
          if (k !== j && remaining[k].cents === needed) {
            settlements.push(
              { fromUid: remaining[i].uid, fromName: remaining[i].displayName, toUid: remaining[j].uid, toName: remaining[j].displayName, amount: remaining[j].cents / 100 },
              { fromUid: remaining[i].uid, fromName: remaining[i].displayName, toUid: remaining[k].uid, toName: remaining[k].displayName, amount: remaining[k].cents / 100 }
            );
            remaining[i].cents = 0;
            remaining[j].cents = 0;
            remaining[k].cents = 0;
            matched = true;
            break;
          }
        }
      }
    }

    // 2 debtors (-D1 + -D2) = 1 creditor (+C)
    for (let i = 0; i < remaining.length; i++) {
      if (remaining[i].cents <= 0) continue;
      const credit = remaining[i].cents;
      let matched = false;
      for (let j = 0; j < remaining.length && !matched; j++) {
        if (remaining[j].cents >= 0 || -remaining[j].cents >= credit) continue;
        const needed = credit + remaining[j].cents; // positive debt needed
        const candidates = negMap.get(needed) ?? [];
        for (const k of candidates) {
          if (k !== j && remaining[k].cents === -needed) {
            settlements.push(
              { fromUid: remaining[j].uid, fromName: remaining[j].displayName, toUid: remaining[i].uid, toName: remaining[i].displayName, amount: -remaining[j].cents / 100 },
              { fromUid: remaining[k].uid, fromName: remaining[k].displayName, toUid: remaining[i].uid, toName: remaining[i].displayName, amount: -remaining[k].cents / 100 }
            );
            remaining[i].cents = 0;
            remaining[j].cents = 0;
            remaining[k].cents = 0;
            matched = true;
            break;
          }
        }
      }
    }
  }

  const active = remaining.filter((e) => e.cents !== 0);
  if (active.length === 0) return settlements;

  // Compute greedy solution as a fast baseline / upper bound
  const greedySolve = (items: typeof active): Settlement[] => {
    const res: Settlement[] = [];
    const creditors = items
      .filter((b) => b.cents > 0)
      .map((b) => ({ ...b }))
      .sort((a, b) => b.cents - a.cents);
    const debtors = items
      .filter((b) => b.cents < 0)
      .map((b) => ({ ...b, cents: -b.cents }))
      .sort((a, b) => b.cents - a.cents);

    let ci = 0;
    let di = 0;
    while (ci < creditors.length && di < debtors.length) {
      const pay = Math.min(creditors[ci].cents, debtors[di].cents);
      if (pay > 1) {
        res.push({
          fromUid: debtors[di].uid,
          fromName: debtors[di].displayName,
          toUid: creditors[ci].uid,
          toName: creditors[ci].displayName,
          amount: pay / 100,
        });
      }
      creditors[ci].cents -= pay;
      debtors[di].cents -= pay;
      if (creditors[ci].cents <= 1) ci++;
      if (debtors[di].cents <= 1) di++;
    }
    return res;
  };

  let best = greedySolve(active);
  const totalCents = active.reduce((sum, e) => sum + e.cents, 0);

  // 2. Exact minimum-transactions search for balanced small/medium groups
  if (totalCents === 0 && active.length <= 14 && best.length > 2) {
    const sorted = [...active].sort((a, b) => Math.abs(b.cents) - Math.abs(a.cents));
    const vals = sorted.map((e) => e.cents);
    const current: Settlement[] = [];

    const dfs = (idx: number) => {
      while (idx < vals.length && vals[idx] === 0) idx++;
      if (idx === vals.length) {
        if (current.length < best.length) {
          best = [...current];
        }
        return;
      }
      if (current.length + 1 >= best.length) return;

      const curVal = vals[idx];
      const seen = new Set<number>();

      for (let j = idx + 1; j < vals.length; j++) {
        const partnerVal = vals[j];
        if (partnerVal === 0 || (curVal > 0 && partnerVal > 0) || (curVal < 0 && partnerVal < 0)) {
          continue;
        }
        if (seen.has(partnerVal)) continue;
        seen.add(partnerVal);

        const pay = Math.min(Math.abs(curVal), Math.abs(partnerVal));
        const from = curVal < 0 ? sorted[idx] : sorted[j];
        const to = curVal < 0 ? sorted[j] : sorted[idx];

        vals[idx] += curVal < 0 ? pay : -pay;
        vals[j] += partnerVal < 0 ? pay : -pay;
        current.push({
          fromUid: from.uid,
          fromName: from.displayName,
          toUid: to.uid,
          toName: to.displayName,
          amount: pay / 100,
        });

        dfs(vals[idx] === 0 ? idx + 1 : idx);

        current.pop();
        vals[idx] = curVal;
        vals[j] = partnerVal;
      }
    };

    dfs(0);
  }

  return [...settlements, ...best];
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
