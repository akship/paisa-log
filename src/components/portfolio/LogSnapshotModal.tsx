"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, Camera, RefreshCw, X } from "lucide-react";
import { format, subDays } from "date-fns";
import { PortfolioSnapshot } from "@/lib/firebase/firestore";
import { findNearbySnapshot } from "@/lib/tallyUtils";
import { formatINR } from "@/lib/utils";
import DialogShell from "@/components/ui/DialogShell";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSaveNew: (snapshotDate: Date, monthYear: string) => Promise<void>;
  onOverwriteExisting: (snapshotId: string, snapshotDate: Date, monthYear: string) => Promise<void>;
  loading: boolean;
  portfolioHistory: PortfolioSnapshot[];
  currentValues: {
    netWorth: number;
    liquid: number;
    investments: number;
    receivables: number;
    liabilities: number;
  };
}

export default function LogSnapshotModal({
  isOpen,
  onClose,
  onSaveNew,
  onOverwriteExisting,
  loading,
  portfolioHistory,
  currentValues,
}: Props) {
  const [dateStr, setDateStr] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const dateInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setDateStr(format(new Date(), "yyyy-MM-dd"));
    }
  }, [isOpen]);

  const todayStr = format(new Date(), "yyyy-MM-dd");
  const yesterdayStr = format(subDays(new Date(), 1), "yyyy-MM-dd");

  const monthYear = useMemo(() => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return dateStr.slice(0, 7);
    }
    return format(new Date(), "yyyy-MM");
  }, [dateStr]);

  const parsedDate = useMemo(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      const now = new Date();
      return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
    }
    const [y, m, d] = dateStr.split("-").map(Number);
    return new Date(y, m - 1, d, 23, 59, 59);
  }, [dateStr]);

  const nearbySnapshot = useMemo(() => {
    return findNearbySnapshot(portfolioHistory, parsedDate, 2);
  }, [portfolioHistory, parsedDate]);

  const overwriteLabel = nearbySnapshot?.timestamp
    ? format(new Date(nearbySnapshot.timestamp), "dd MMM yyyy")
    : nearbySnapshot?.monthYear || monthYear;

  return (
    <DialogShell
      isOpen={isOpen}
      onClose={onClose}
      dismissible={!loading}
      maxWidthClass="max-w-lg"
    >
      {({ titleId, requestClose }) => (
        <div className="flex flex-col">
          <div className="flex items-start justify-between px-6 pt-6 pb-4 border-b border-white/5 bg-white/[0.02]">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                <Camera className="h-5 w-5" />
              </div>
              <div>
                <h1 id={titleId} className="text-xl font-bold font-display tracking-tight text-white">
                  Log <span className="text-primary italic">Snapshot</span>
                </h1>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40 mt-0.5">
                  Attach net worth record
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={requestClose}
              disabled={loading}
              aria-label="Close modal"
              className="rounded-2xl p-2.5 bg-white/5 text-white/40 hover:text-white hover:bg-white/10 border border-white/5 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-6 space-y-5">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <label
                  htmlFor="snapshot-date-input"
                  className="block text-[11px] font-black uppercase tracking-[0.2em] text-slate-400"
                >
                  Snapshot Date
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDateStr(todayStr)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-semibold transition-colors cursor-pointer ${
                      dateStr === todayStr
                        ? "bg-primary/20 text-primary border border-primary/30"
                        : "bg-white/[0.04] text-slate-400 hover:text-white border border-white/[0.08]"
                    }`}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => setDateStr(yesterdayStr)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-semibold transition-colors cursor-pointer ${
                      dateStr === yesterdayStr
                        ? "bg-primary/20 text-primary border border-primary/30"
                        : "bg-white/[0.04] text-slate-400 hover:text-white border border-white/[0.08]"
                    }`}
                  >
                    Yesterday
                  </button>
                </div>
              </div>
              <div className="relative">
                <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-primary pointer-events-none" />
                <input
                  ref={dateInputRef}
                  id="snapshot-date-input"
                  type="date"
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  onClick={() => {
                    try {
                      dateInputRef.current?.showPicker?.();
                    } catch {
                      // Ignore browsers that restrict programmatic showPicker
                    }
                  }}
                  className="w-full bg-white/[0.04] border border-white/[0.12] rounded-xl pl-10 pr-4 py-2.5 text-sm font-medium text-white outline-none focus:border-primary/60 [color-scheme:dark] cursor-pointer"
                />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">Snapshot Net Worth</span>
                <span className="text-xl font-black font-display text-white tabular-nums">
                  {formatINR(currentValues.netWorth)}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/[0.06] text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 block">Liquid</span>
                  <span className="font-semibold text-white tabular-nums">{formatINR(currentValues.liquid)}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Investments</span>
                  <span className="font-semibold text-white tabular-nums">{formatINR(currentValues.investments)}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Receivables</span>
                  <span className="font-semibold text-white tabular-nums">{formatINR(currentValues.receivables)}</span>
                </div>
                <div>
                  <span className="text-[10px] text-rose-300/80 block">Liabilities</span>
                  <span className="font-semibold text-rose-300 tabular-nums">{formatINR(currentValues.liabilities)}</span>
                </div>
              </div>
            </div>

            {!loading && nearbySnapshot && (
              <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-200/90 leading-relaxed">
                New snapshots must be at least <strong>2 days apart</strong> (nearby snapshot:{" "}
                <strong>{overwriteLabel}</strong>, {formatINR(nearbySnapshot.totalNetWorth)}).
                Overwrite that snapshot or choose a date at least 2 days away.
              </div>
            )}
          </div>

          <div className="px-6 py-4 border-t border-white/5 bg-white/[0.02] flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={requestClose}
              disabled={loading}
              className="py-2.5 px-5 rounded-2xl bg-white/5 border border-white/10 text-[10px] font-black uppercase tracking-[0.2em] text-white/50 hover:text-white transition-colors cursor-pointer"
            >
              Cancel
            </button>
            {nearbySnapshot?.id && (
              <button
                type="button"
                disabled={loading}
                onClick={() => onOverwriteExisting(nearbySnapshot.id!, parsedDate, monthYear)}
                className="py-2.5 px-5 rounded-2xl bg-blue-500/15 border border-blue-500/30 text-blue-300 text-[10px] font-black uppercase tracking-[0.15em] hover:bg-blue-500/25 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Overwrite {overwriteLabel}
              </button>
            )}
            <button
              type="button"
              disabled={loading || !!nearbySnapshot}
              onClick={() => onSaveNew(parsedDate, monthYear)}
              className="py-2.5 px-6 rounded-2xl bg-primary/15 border border-primary/30 text-primary text-[10px] font-black uppercase tracking-[0.2em] hover:bg-primary/25 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Camera className="h-3.5 w-3.5" />
              {loading ? "Saving..." : "Save Snapshot"}
            </button>
          </div>
        </div>
      )}
    </DialogShell>
  );
}
