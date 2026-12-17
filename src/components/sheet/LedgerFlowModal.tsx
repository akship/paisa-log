"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDownRight, ArrowUpRight, Plus, X } from "lucide-react";
import { LedgerFlowItem, LedgerFlowKind } from "@/lib/firebase/firestore";
import { useScrollLock } from "@/lib/hooks/useScrollLock";

interface LedgerFlowModalProps {
  isOpen: boolean;
  onClose: () => void;
  kind: LedgerFlowKind;
  initialData?: LedgerFlowItem | null;
  onSave: (kind: LedgerFlowKind, item: { id?: string; name: string; amount: number }) => Promise<void>;
}

/** Modal for adding or editing a Ledger-only Fixed Inflow or Fixed Outflow item. */
export default function LedgerFlowModal({
  isOpen,
  onClose,
  kind,
  initialData,
  onSave,
}: LedgerFlowModalProps) {
  useScrollLock(isOpen);

  const [selectedKind, setSelectedKind] = useState<LedgerFlowKind>(kind);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedKind(kind);
    if (initialData) {
      setName(initialData.name);
      setAmount(String(initialData.amount));
    } else {
      setName("");
      setAmount("");
    }
  }, [isOpen, kind, initialData]);

  if (!isOpen || !mounted) return null;

  const isInflow = selectedKind === "inflow";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    const numeric = Number(amount);
    if (!trimmed || !Number.isFinite(numeric) || numeric < 0) return;

    setSaving(true);
    try {
      await onSave(selectedKind, {
        id: initialData?.id,
        name: trimmed,
        amount: Math.round(numeric),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-background/85 backdrop-blur-xl transition-opacity duration-300"
        onClick={onClose}
      />

      <div className="relative w-full max-w-md glass-card rounded-[2rem] border-white/10 bg-[#0d1016]/95 p-6 md:p-8 shadow-2xl animate-in zoom-in-95 duration-300">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <span className="text-[10px] font-black uppercase tracking-[0.25em] text-white/35 block mb-1">
              Ledger &amp; Tally Only
            </span>
            <h3 className="text-2xl font-extrabold font-display tracking-tight text-white">
              {initialData ? "Edit Fixed Item" : "New Fixed Item"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="h-9 w-9 rounded-2xl bg-white/5 hover:bg-white/10 text-white/60 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {!initialData && (
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-white/[0.03] border border-white/10">
              <button
                type="button"
                onClick={() => setSelectedKind("inflow")}
                className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                  isInflow
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                    : "text-white/40 hover:text-white"
                }`}
              >
                <ArrowDownRight className="h-3.5 w-3.5" />
                Fixed Inflow
              </button>
              <button
                type="button"
                onClick={() => setSelectedKind("outflow")}
                className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                  !isInflow
                    ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                    : "text-white/40 hover:text-white"
                }`}
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
                Fixed Outflow
              </button>
            </div>
          )}

          <div>
            <label className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40 block mb-2">
              Item Name
            </label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isInflow ? "e.g., Salary - A" : "e.g., House Rent"}
              className="w-full rounded-2xl bg-white/[0.04] border border-white/10 px-4 py-3 text-sm font-medium text-white placeholder:text-white/25 outline-none focus:border-primary/60"
            />
          </div>

          <div>
            <label className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40 block mb-2">
              Amount (₹)
            </label>
            <input
              type="number"
              required
              min="0"
              step="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="w-full rounded-2xl bg-white/[0.04] border border-white/10 px-4 py-3 text-base font-bold font-display tabular-nums text-white placeholder:text-white/25 outline-none focus:border-primary/60"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-white/70 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !name.trim() || amount === ""}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-primary text-slate-950 text-xs font-black uppercase tracking-wider hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {saving ? "Saving..." : initialData ? "Update Item" : "Add Item"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
