import type {
  LedgerFlowsData,
  PortfolioItem,
  PortfolioSnapshot,
  PortfolioSnapshotItem,
  Transaction,
} from "./models";
import {
  classifyExpenses,
  computeAverageDayToDayExpense,
  filterTransactionsInWindow,
  findTallySnapshots,
  type AverageExpenseResult,
  type ExpenseClassification,
  type SnapshotPeriod,
} from "./tally";

export interface ConsolidatedSheetBlockItem {
  id?: string;
  name: string;
  amount: number;
}

export interface ConsolidatedSheetBlocks {
  investments: ConsolidatedSheetBlockItem[];
  investmentsTotal: number;
  liquid: ConsolidatedSheetBlockItem[];
  liquidTotal: number;
  receivables: ConsolidatedSheetBlockItem[];
  receivablesTotal: number;
  liabilities: ConsolidatedSheetBlockItem[];
  liabilitiesTotal: number;
  fixedInflow: ConsolidatedSheetBlockItem[];
  fixedInflowTotal: number;
  fixedOutflow: ConsolidatedSheetBlockItem[];
  fixedOutflowTotal: number;
  actualNetWorth: number | null;
  source: "live" | "snapshot" | "missing";
}

export interface ConsolidatedSheetData {
  monthYear: string;
  prevSnapshot: PortfolioSnapshot | null;
  currentMonthSnapshot: PortfolioSnapshot | null;
  blocks: ConsolidatedSheetBlocks;
  incomeTotal: number;
  expenseBreakdown: ExpenseClassification;
  averageDayToDay: AverageExpenseResult;
}

function getTxMonthYear(ts: Date | { toDate?: () => Date } | string | number): string {
  const d =
    ts instanceof Date
      ? ts
      : typeof ts === "object" && ts !== null && "toDate" in ts && typeof ts.toDate === "function"
      ? ts.toDate()
      : new Date(ts as string | number);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function sumSnapshotItems(items: PortfolioSnapshotItem[]): number {
  return items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
}

export function buildConsolidatedSheet({
  monthYear,
  currentMonthYear,
  transactions,
  portfolioItems,
  validHistory,
  liveFlows,
  preferSnapshotForCurrent = false,
  snapshotPeriod = null,
}: {
  monthYear: string;
  currentMonthYear: string;
  transactions: Transaction[];
  portfolioItems: PortfolioItem[];
  validHistory: PortfolioSnapshot[];
  liveFlows?: LedgerFlowsData;
  preferSnapshotForCurrent?: boolean;
  snapshotPeriod?: SnapshotPeriod | null;
}): ConsolidatedSheetData {
  const fallbackSnapshots = findTallySnapshots(validHistory, monthYear);
  const prevSnapshot = snapshotPeriod ? snapshotPeriod.prevSnapshot : fallbackSnapshots.prevSnapshot;
  const currentMonthSnapshot = snapshotPeriod
    ? snapshotPeriod.currentSnapshot
    : fallbackSnapshots.currentMonthSnapshot;

  const isLiveMode = snapshotPeriod
    ? snapshotPeriod.kind === "live"
    : monthYear === currentMonthYear && (!preferSnapshotForCurrent || !currentMonthSnapshot);

  let blocks: ConsolidatedSheetBlocks;

  if (isLiveMode) {
    const investments = portfolioItems
      .filter((i) => i.categoryGroup === "INVESTMENTS")
      .map((i) => ({ id: i.id, name: i.name, amount: Number(i.amount) || 0 }));
    const liquid = portfolioItems
      .filter((i) => i.categoryGroup === "LIQUID")
      .map((i) => ({ id: i.id, name: i.name, amount: Number(i.amount) || 0 }));
    const receivables = portfolioItems
      .filter((i) => i.categoryGroup === "RECEIVABLES")
      .map((i) => ({ id: i.id, name: i.name, amount: Number(i.amount) || 0 }));
    const liabilities = portfolioItems
      .filter((i) => i.categoryGroup === "LIABILITIES")
      .map((i) => ({ id: i.id, name: i.name, amount: Number(i.amount) || 0 }));
    const fixedInflow = (liveFlows?.inflow || []).map((i) => ({
      id: i.id,
      name: i.name,
      amount: Number(i.amount) || 0,
    }));
    const fixedOutflow = (liveFlows?.outflow || []).map((i) => ({
      id: i.id,
      name: i.name,
      amount: Number(i.amount) || 0,
    }));

    const investmentsTotal = sumSnapshotItems(investments);
    const liquidTotal = sumSnapshotItems(liquid);
    const receivablesTotal = sumSnapshotItems(receivables);
    const liabilitiesTotal = sumSnapshotItems(liabilities);
    const fixedInflowTotal = sumSnapshotItems(fixedInflow);
    const fixedOutflowTotal = sumSnapshotItems(fixedOutflow);

    blocks = {
      investments,
      investmentsTotal,
      liquid,
      liquidTotal,
      receivables,
      receivablesTotal,
      liabilities,
      liabilitiesTotal,
      fixedInflow,
      fixedInflowTotal,
      fixedOutflow,
      fixedOutflowTotal,
      actualNetWorth: liquidTotal + investmentsTotal + receivablesTotal - liabilitiesTotal,
      source: "live",
    };
  } else if (currentMonthSnapshot) {
    const investments = (currentMonthSnapshot.items?.INVESTMENTS || []).map((i) => ({
      name: i.name,
      amount: Number(i.amount) || 0,
    }));
    const liquid = (currentMonthSnapshot.items?.LIQUID || []).map((i) => ({
      name: i.name,
      amount: Number(i.amount) || 0,
    }));
    const receivables = (currentMonthSnapshot.items?.RECEIVABLES || []).map((i) => ({
      name: i.name,
      amount: Number(i.amount) || 0,
    }));
    const liabilities = (currentMonthSnapshot.items?.LIABILITIES || []).map((i) => ({
      name: i.name,
      amount: Number(i.amount) || 0,
    }));
    const fixedInflow = (currentMonthSnapshot.items?.FIXED_INFLOW || []).map((i) => ({
      name: i.name,
      amount: Number(i.amount) || 0,
    }));
    const fixedOutflow = (currentMonthSnapshot.items?.FIXED_OUTFLOW || []).map((i) => ({
      name: i.name,
      amount: Number(i.amount) || 0,
    }));

    blocks = {
      investments,
      investmentsTotal: investments.length > 0 ? sumSnapshotItems(investments) : currentMonthSnapshot.investments,
      liquid,
      liquidTotal: liquid.length > 0 ? sumSnapshotItems(liquid) : currentMonthSnapshot.liquid,
      receivables,
      receivablesTotal: receivables.length > 0 ? sumSnapshotItems(receivables) : currentMonthSnapshot.receivables,
      liabilities,
      liabilitiesTotal: liabilities.length > 0 ? sumSnapshotItems(liabilities) : currentMonthSnapshot.liabilities,
      fixedInflow,
      fixedInflowTotal: sumSnapshotItems(fixedInflow),
      fixedOutflow,
      fixedOutflowTotal: sumSnapshotItems(fixedOutflow),
      actualNetWorth: currentMonthSnapshot.totalNetWorth,
      source: "snapshot",
    };
  } else {
    blocks = {
      investments: [],
      investmentsTotal: 0,
      liquid: [],
      liquidTotal: 0,
      receivables: [],
      receivablesTotal: 0,
      liabilities: [],
      liabilitiesTotal: 0,
      fixedInflow: [],
      fixedInflowTotal: 0,
      fixedOutflow: [],
      fixedOutflowTotal: 0,
      actualNetWorth: null,
      source: "missing",
    };
  }

  const monthTxs = snapshotPeriod
    ? filterTransactionsInWindow(
        transactions,
        snapshotPeriod.windowStartMs,
        snapshotPeriod.windowEndMs,
        snapshotPeriod.windowStartInclusive
      )
    : transactions.filter((tx) => getTxMonthYear(tx.timestamp) === monthYear);

  const incomeTotal = monthTxs
    .filter((tx) => tx.type === "income")
    .reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);

  const expenseBreakdown = classifyExpenses(monthTxs);
  const averageDayToDay = computeAverageDayToDayExpense(
    transactions,
    snapshotPeriod ? (snapshotPeriod.kind === "live" ? currentMonthYear : undefined) : (monthYear === currentMonthYear ? currentMonthYear : undefined)
  );

  return {
    monthYear: snapshotPeriod ? snapshotPeriod.referenceMonthYear : monthYear,
    prevSnapshot,
    currentMonthSnapshot,
    blocks,
    incomeTotal,
    expenseBreakdown,
    averageDayToDay,
  };
}
