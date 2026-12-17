"use client";

import { useMemo } from "react";
import { isWithinInterval, startOfMonth, endOfMonth, subDays } from "date-fns";
import { Transaction } from "@/lib/firebase/firestore";
import { filterTransactionsInWindow, SnapshotPeriod } from "@/lib/tallyUtils";

export type DatePreset = "snapshot" | "custom";

interface FilterOptions {
  preset: DatePreset;
  startDate: Date | null;
  endDate: Date | null;
  snapshotPeriod?: SnapshotPeriod | null;
}

export function useFilteredTransactions(transactions: Transaction[], options: FilterOptions) {
  const { preset, startDate, endDate, snapshotPeriod } = options;

  const filteredTransactions = useMemo(() => {
    if (preset === "snapshot" && snapshotPeriod) {
      return filterTransactionsInWindow(
        transactions,
        snapshotPeriod.windowStartMs,
        snapshotPeriod.windowEndMs,
        snapshotPeriod.windowStartInclusive
      );
    }

    const today = new Date();
    const start = preset === "custom" ? (startDate || subDays(today, 30)) : startOfMonth(today);
    const end = preset === "custom" ? (endDate || today) : endOfMonth(today);

    const finalStart = new Date(start);
    const finalEnd = new Date(end);
    finalEnd.setHours(23, 59, 59, 999);

    return transactions.filter(tx => isWithinInterval(tx.timestamp, { start: finalStart, end: finalEnd }));
  }, [transactions, preset, startDate, endDate, snapshotPeriod]);

  return filteredTransactions;
}
