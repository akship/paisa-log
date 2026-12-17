export type GroupSplitType = "equal" | "percentage" | "custom" | "settlement";
export type GroupTransactionStatus = "active" | "soft_deleted";

export interface GroupMemberSplit {
  share: number;
  displayName: string;
}

export interface GroupTransactionBase {
  id: string;
  description: string;
  amount: number;
  paidBy: string;
  paidByName: string;
  splitType: GroupSplitType;
  splitAmong: Record<string, GroupMemberSplit>;
  status: GroupTransactionStatus;
}

export interface GroupBalanceEntry {
  uid: string;
  displayName: string;
  netBalance: number;
}

export interface GroupSettlement {
  fromUid: string;
  fromName: string;
  toUid: string;
  toName: string;
  amount: number;
}

export function computeGroupBalances(
  transactions: GroupTransactionBase[]
): GroupBalanceEntry[] {
  const balanceMap: Record<string, { displayName: string; net: number }> = {};

  const ensure = (uid: string, name: string) => {
    if (!balanceMap[uid]) balanceMap[uid] = { displayName: name, net: 0 };
  };

  for (const tx of transactions) {
    if (tx.status !== "active") continue;
    ensure(tx.paidBy, tx.paidByName);
    balanceMap[tx.paidBy].net += tx.amount;

    for (const [uid, split] of Object.entries(tx.splitAmong)) {
      ensure(uid, split.displayName);
      balanceMap[uid].net -= split.share;
    }
  }

  return Object.entries(balanceMap).map(([uid, { displayName, net }]) => ({
    uid,
    displayName,
    netBalance: Math.round(net * 100) / 100,
  }));
}

export function simplifyGroupDebts(balances: GroupBalanceEntry[]): GroupSettlement[] {
  const settlements: GroupSettlement[] = [];
  const entries = balances
    .map((b) => ({
      uid: b.uid,
      displayName: b.displayName,
      cents: Math.round(b.netBalance * 100),
    }))
    .filter((b) => Math.abs(b.cents) > 1);

  if (entries.length === 0) return settlements;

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

  const debtors = remaining
    .filter((e) => e.cents < 0)
    .map((e) => ({ ...e, cents: -e.cents }))
    .sort((a, b) => b.cents - a.cents);
  const creditors = remaining
    .filter((e) => e.cents > 0)
    .sort((a, b) => b.cents - a.cents);

  let di = 0;
  let ci = 0;
  while (di < debtors.length && ci < creditors.length) {
    const pay = Math.min(debtors[di].cents, creditors[ci].cents);
    if (pay > 1) {
      settlements.push({
        fromUid: debtors[di].uid,
        fromName: debtors[di].displayName,
        toUid: creditors[ci].uid,
        toName: creditors[ci].displayName,
        amount: Math.round(pay) / 100,
      });
    }
    debtors[di].cents -= pay;
    creditors[ci].cents -= pay;
    if (debtors[di].cents <= 1) di++;
    if (creditors[ci].cents <= 1) ci++;
  }

  return settlements;
}

export function computeEqualGroupSplit(
  totalAmount: number,
  members: { uid: string; displayName: string }[]
): Record<string, GroupMemberSplit> {
  if (members.length === 0) return {};
  const perPerson = Math.round((totalAmount / members.length) * 100) / 100;
  const result: Record<string, GroupMemberSplit> = {};

  let distributed = 0;
  members.forEach((m, i) => {
    const share =
      i === members.length - 1
        ? Math.round((totalAmount - distributed) * 100) / 100
        : perPerson;
    result[m.uid] = { share, displayName: m.displayName };
    distributed += perPerson;
  });

  return result;
}

export function validateCustomGroupSplit(
  totalAmount: number,
  splitAmong: Record<string, GroupMemberSplit>
): boolean {
  const sum = Object.values(splitAmong).reduce((acc, m) => acc + m.share, 0);
  return Math.abs(sum - totalAmount) < 0.01;
}

export function percentageToAbsoluteGroupSplit(
  totalAmount: number,
  splits: Record<string, { percentage: number; displayName: string }>
): Record<string, GroupMemberSplit> {
  const result: Record<string, GroupMemberSplit> = {};
  let distributed = 0;
  const entries = Object.entries(splits);

  entries.forEach(([uid, { percentage, displayName }], i) => {
    const share =
      i === entries.length - 1
        ? Math.round((totalAmount - distributed) * 100) / 100
        : Math.round(((totalAmount * percentage) / 100) * 100) / 100;
    result[uid] = { share, displayName };
    distributed += share;
  });

  return result;
}
