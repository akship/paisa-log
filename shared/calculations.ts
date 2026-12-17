import { PortfolioItem, Transaction } from "./models";

export interface PortfolioTotals {
  totalNetWorth: number;
  liquid: number;
  investments: number;
  receivables: number;
  liabilities: number;
}

export function calculatePortfolioTotals(
  items: Pick<PortfolioItem, "categoryGroup" | "amount" | "decryptionFailed">[]
): PortfolioTotals {
  const totals: PortfolioTotals = {
    totalNetWorth: 0,
    liquid: 0,
    investments: 0,
    receivables: 0,
    liabilities: 0,
  };

  for (const item of items) {
    if (item.decryptionFailed) continue;
    const amt = item.amount || 0;
    switch (item.categoryGroup) {
      case "LIQUID":
        totals.liquid += amt;
        totals.totalNetWorth += amt;
        break;
      case "INVESTMENTS":
        totals.investments += amt;
        totals.totalNetWorth += amt;
        break;
      case "RECEIVABLES":
        totals.receivables += amt;
        totals.totalNetWorth += amt;
        break;
      case "LIABILITIES":
        totals.liabilities += amt;
        totals.totalNetWorth -= amt;
        break;
    }
  }

  return totals;
}

export interface CategoryBreakdownItem {
  category: string;
  amount: number;
  pct: number;
}

export interface MonthlyStats {
  income: number;
  expense: number;
  net: number;
  savingsRate: number | null;
  breakdown: CategoryBreakdownItem[];
  count: number;
}

export function aggregateMonthlyStats(
  transactions: Pick<Transaction, "type" | "amount" | "category" | "decryptionFailed">[]
): MonthlyStats {
  let income = 0;
  let expense = 0;
  const categoryTotals = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.decryptionFailed) continue;
    if (tx.type === "income") {
      income += tx.amount;
    } else {
      expense += tx.amount;
      categoryTotals.set(tx.category, (categoryTotals.get(tx.category) ?? 0) + tx.amount);
    }
  }

  const breakdown = Array.from(categoryTotals.entries())
    .map(([category, amount]) => ({
      category,
      amount,
      pct: expense > 0 ? Math.round((amount / expense) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const net = income - expense;
  const savingsRate = income > 0 ? Math.round((net / income) * 100) : null;

  return {
    income,
    expense,
    net,
    savingsRate,
    breakdown,
    count: transactions.length,
  };
}

export function sortCategoriesByUsage(
  categories: readonly string[],
  usage?: Record<string, number>
): string[] {
  const map = usage ?? {};
  return [...categories].sort((a, b) => {
    const countA = map[a.replace(/\./g, "_")] ?? 0;
    const countB = map[b.replace(/\./g, "_")] ?? 0;
    return countB - countA;
  });
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}
