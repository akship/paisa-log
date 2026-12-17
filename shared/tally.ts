import type { PortfolioSnapshot, Transaction } from "./models";

export interface ExpenseClassification {
  dayToDay: number;
  fixed: number;
  investmentLoss: number;
  total: number;
}

export interface AverageExpenseResult {
  average: number;
  monthCount: number;
}

export interface TallyCalculationInput {
  prevBalance: number | null;
  monthIncome: number;
  monthExpense: number;
  actualBalance: number | null;
}

export interface TallyCalculationResult {
  expectedBalance: number | null;
  untrackedExpense: number | null;
  increaseInBalance: number | null;
}

export const FIXED_EXPENSE_CATEGORY = "Bills & EMIs";

export function classifyExpenses(transactions: Transaction[]): ExpenseClassification {
  let dayToDay = 0;
  let fixed = 0;
  let investmentLoss = 0;
  let total = 0;

  for (const tx of transactions) {
    if (tx.type !== "expense") continue;
    const amount = Number(tx.amount) || 0;
    total += amount;

    if (tx.category === "Investment Loss") {
      investmentLoss += amount;
    } else if (tx.category === FIXED_EXPENSE_CATEGORY) {
      fixed += amount;
    } else {
      dayToDay += amount;
    }
  }

  return { dayToDay, fixed, investmentLoss, total };
}

function toValidDate(ts: Date | { toDate?: () => Date } | string | number | undefined): Date | null {
  if (!ts) return null;
  if (ts instanceof Date) return Number.isNaN(ts.getTime()) ? null : ts;
  if (typeof ts === "object" && typeof ts.toDate === "function") {
    const converted = ts.toDate();
    return Number.isNaN(converted.getTime()) ? null : converted;
  }
  const parsed = new Date(ts as string | number);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function getMonthYear(ts: Date | { toDate?: () => Date } | string | number | undefined): string | null {
  const d = toValidDate(ts);
  if (!d) return null;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function computeAverageDayToDayExpense(
  transactions: Transaction[],
  excludeMonthYear?: string
): AverageExpenseResult {
  const byMonth = new Map<string, number>();

  for (const tx of transactions) {
    if (
      tx.type !== "expense" ||
      tx.category === FIXED_EXPENSE_CATEGORY ||
      tx.category === "Investment Loss"
    ) {
      continue;
    }
    const monthYear = getMonthYear(tx.timestamp);
    if (!monthYear) continue;
    byMonth.set(monthYear, (byMonth.get(monthYear) ?? 0) + (Number(tx.amount) || 0));
  }

  if (byMonth.size === 0) {
    return { average: 0, monthCount: 0 };
  }

  let entries = Array.from(byMonth.entries());
  if (excludeMonthYear) {
    const filtered = entries.filter(([m]) => m !== excludeMonthYear);
    if (filtered.length > 0) {
      entries = filtered;
    }
  }

  const sum = entries.reduce((acc, [, val]) => acc + val, 0);
  return {
    average: sum / entries.length,
    monthCount: entries.length,
  };
}

function getTimestampMs(ts: Date | { toDate?: () => Date } | string | number | undefined): number {
  const d = toValidDate(ts);
  return d ? d.getTime() : 0;
}

export interface SnapshotPeriod {
  id: string;
  kind: "live" | "snapshot";
  label: string;
  shortLabel: string;
  prevSnapshot: PortfolioSnapshot | null;
  currentSnapshot: PortfolioSnapshot | null;
  windowStartMs: number | null; // null => no lower bound (should not normally happen)
  windowStartInclusive: boolean;
  windowEndMs: number | null; // null => open-ended (live up to now)
  referenceMonthYear: string;
}

function formatShortDate(d: Date): string {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${String(d.getDate()).padStart(2, "0")} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

function formatDayMonth(d: Date): string {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${String(d.getDate()).padStart(2, "0")} ${months[d.getMonth()]}`;
}

export function sortSnapshotsChronological(validHistory: PortfolioSnapshot[]): PortfolioSnapshot[] {
  return [...validHistory]
    .filter((s) => s.totalNetWorth !== -1)
    .sort((a, b) => {
      const tsDiff = getTimestampMs(a.timestamp) - getTimestampMs(b.timestamp);
      if (tsDiff !== 0) return tsDiff;
      return (a.monthYear || "").localeCompare(b.monthYear || "");
    });
}

export function getLatestSnapshot(validHistory: PortfolioSnapshot[]): PortfolioSnapshot | null {
  const sorted = sortSnapshotsChronological(validHistory);
  return sorted.length > 0 ? sorted[sorted.length - 1] : null;
}

function startOfLocalDayMs(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime();
}

export function findNearbySnapshot(
  validHistory: PortfolioSnapshot[],
  targetDate: Date,
  minGapDays = 2
): PortfolioSnapshot | null {
  const targetDayMs = startOfLocalDayMs(targetDate);
  const sorted = sortSnapshotsChronological(validHistory);

  let closest: PortfolioSnapshot | null = null;
  let minDiffDays = Infinity;

  for (const s of sorted) {
    const snapDate = toValidDate(s.timestamp);
    if (!snapDate) continue;
    const diffDays = Math.abs(targetDayMs - startOfLocalDayMs(snapDate)) / 86_400_000;
    if (diffDays < minGapDays && diffDays < minDiffDays) {
      minDiffDays = diffDays;
      closest = s;
    }
  }

  return closest;
}

function nextCalendarDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
}

export function buildSnapshotPeriods(
  validHistory: PortfolioSnapshot[],
  currentMonthYear: string
): SnapshotPeriod[] {
  const sorted = sortSnapshotsChronological(validHistory);
  if (sorted.length === 0) return [];

  const periods: SnapshotPeriod[] = [];
  const latest = sorted[sorted.length - 1];
  const latestMs = getTimestampMs(latest.timestamp);
  const latestDate = toValidDate(latest.timestamp);
  const liveStartDate = latestDate ? nextCalendarDay(latestDate) : null;

  // 1. Live ongoing period starting the day after the latest snapshot (since snapshot closes its day at 23:59:59)
  periods.push({
    id: "live",
    kind: "live",
    label: liveStartDate ? `Live (Since ${formatShortDate(liveStartDate)})` : "Live (Since Last Snapshot)",
    shortLabel: liveStartDate ? `Since ${formatDayMonth(liveStartDate)}` : "Since Last Snapshot",
    prevSnapshot: latest,
    currentSnapshot: null,
    windowStartMs: latestMs,
    windowStartInclusive: false,
    windowEndMs: null,
    referenceMonthYear: currentMonthYear,
  });

  // 2. Closed snapshot-to-snapshot periods (newest first)
  for (let i = sorted.length - 1; i >= 0; i--) {
    const curr = sorted[i];
    const currMs = getTimestampMs(curr.timestamp);
    const currDate = toValidDate(curr.timestamp);
    const prev = i > 0 ? sorted[i - 1] : null;
    const prevMs = prev ? getTimestampMs(prev.timestamp) : null;
    const prevDate = prev ? toValidDate(prev.timestamp) : null;

    let windowStartMs: number | null = prevMs;
    let windowStartInclusive = false;
    if (windowStartMs === null && currDate) {
      // First snapshot ever: measure from start of its calendar month (or snapshot's month)
      windowStartMs = new Date(currDate.getFullYear(), currDate.getMonth(), 1, 0, 0, 0, 0).getTime();
      windowStartInclusive = true;
    }

    const candidateStart = prevDate ? nextCalendarDay(prevDate) : null;
    const closedStartDate =
      candidateStart && currDate && startOfLocalDayMs(candidateStart) <= startOfLocalDayMs(currDate)
        ? candidateStart
        : prevDate;

    const label =
      closedStartDate && currDate
        ? `${formatDayMonth(closedStartDate)} → ${formatShortDate(currDate)}`
        : currDate
        ? `Snapshot: ${formatShortDate(currDate)}`
        : `Snapshot (${curr.monthYear})`;

    const shortLabel =
      closedStartDate && currDate
        ? `${formatDayMonth(closedStartDate)} → ${formatDayMonth(currDate)}`
        : currDate
        ? formatDayMonth(currDate)
        : curr.monthYear;

    periods.push({
      id: curr.id || `snap-${i}-${currMs}`,
      kind: "snapshot",
      label,
      shortLabel,
      prevSnapshot: prev,
      currentSnapshot: curr,
      windowStartMs,
      windowStartInclusive,
      windowEndMs: currMs,
      referenceMonthYear: curr.monthYear || currentMonthYear,
    });
  }

  return periods;
}

export function filterTransactionsInWindow(
  transactions: Transaction[],
  windowStartMs: number | null,
  windowEndMs: number | null,
  startInclusive = false
): Transaction[] {
  return transactions.filter((tx) => {
    const ms = getTimestampMs(tx.timestamp);
    if (!ms) return false;
    if (windowStartMs !== null) {
      if (startInclusive ? ms < windowStartMs : ms <= windowStartMs) {
        return false;
      }
    }
    if (windowEndMs !== null && ms > windowEndMs) {
      return false;
    }
    return true;
  });
}

export function summarizeCashflow(transactions: Transaction[]): {
  income: number;
  expense: number;
  balance: number;
} {
  let income = 0;
  let expense = 0;
  for (const tx of transactions) {
    const amt = Number(tx.amount) || 0;
    if (tx.type === "income") income += amt;
    else if (tx.type === "expense") expense += amt;
  }
  return { income, expense, balance: income - expense };
}

export function findTallySnapshots(
  validHistory: PortfolioSnapshot[],
  targetMonthYear: string
): {
  prevSnapshot: PortfolioSnapshot | null;
  currentMonthSnapshot: PortfolioSnapshot | null;
} {
  const sorted = [...validHistory].sort((a, b) => {
    const monthCmp = (a.monthYear || "").localeCompare(b.monthYear || "");
    if (monthCmp !== 0) return monthCmp;
    return getTimestampMs(a.timestamp) - getTimestampMs(b.timestamp);
  });

  let prevSnapshot: PortfolioSnapshot | null = null;
  let currentMonthSnapshot: PortfolioSnapshot | null = null;

  for (const s of sorted) {
    if (!s.monthYear || s.totalNetWorth === -1) continue;
    if (s.monthYear < targetMonthYear) {
      prevSnapshot = s;
    } else if (s.monthYear === targetMonthYear) {
      currentMonthSnapshot = s;
    }
  }

  return { prevSnapshot, currentMonthSnapshot };
}

export function computeMonthlyTally({
  prevBalance,
  monthIncome,
  monthExpense,
  actualBalance,
}: TallyCalculationInput): TallyCalculationResult {
  const hasPrev = prevBalance !== null && Number.isFinite(prevBalance);
  const hasActual = actualBalance !== null && Number.isFinite(actualBalance);

  const expectedBalance = hasPrev ? prevBalance + monthIncome - monthExpense : null;
  const increaseInBalance = hasPrev && hasActual ? actualBalance - prevBalance : null;
  const untrackedExpense = expectedBalance !== null && hasActual ? expectedBalance - actualBalance : null;

  return {
    expectedBalance,
    untrackedExpense,
    increaseInBalance,
  };
}
