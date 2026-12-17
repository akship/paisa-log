"use client";

import { useState, useEffect, useMemo } from "react";
import {
  deletePortfolioSnapshot,
  PortfolioSnapshot,
  PortfolioSnapshotItem,
  updatePortfolioSnapshot,
} from "@/lib/firebase/firestore";
import { formatINR } from "@/lib/utils";
import { format } from "date-fns";
import {
  AlertTriangle,
  Calendar,
  ChevronDown,
  ChevronUp,
  Lock,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";
import DialogShell from "@/components/ui/DialogShell";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  snapshot: PortfolioSnapshot | null;
  encryptionKey: CryptoKey | null;
  onDeleted?: () => void;
}

const CATEGORIES = [
  { id: "LIQUID", label: "Liquid Assets" },
  { id: "INVESTMENTS", label: "Investments" },
  { id: "RECEIVABLES", label: "Receivables" },
  { id: "LIABILITIES", label: "Liabilities" },
] as const;

const EDIT_CONFIRM_PHRASE = "CONFIRM";
const DELETE_CONFIRM_PHRASE = "DELETE";

/** Combined modal for guarded editing and permanent deletion of a sealed snapshot. */
export default function EditSnapshotModal({
  isOpen,
  onClose,
  snapshot,
  encryptionKey,
  onDeleted,
}: Props) {
  const [items, setItems] = useState<Record<string, PortfolioSnapshotItem[]>>({
    LIQUID: [],
    INVESTMENTS: [],
    RECEIVABLES: [],
    LIABILITIES: [],
  });

  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  const [dateStr, setDateStr] = useState("");
  const [initialDateStr, setInitialDateStr] = useState("");
  const [editConfirmText, setEditConfirmText] = useState("");
  const [isDangerOpen, setIsDangerOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const initialItems = useMemo<Record<string, PortfolioSnapshotItem[]>>(() => {
    if (!snapshot) {
      return { LIQUID: [], INVESTMENTS: [], RECEIVABLES: [], LIABILITIES: [] };
    }
    return {
      LIQUID: (snapshot.items?.LIQUID || []).map((i) => ({ ...i })),
      INVESTMENTS: (snapshot.items?.INVESTMENTS || []).map((i) => ({ ...i })),
      RECEIVABLES: (snapshot.items?.RECEIVABLES || []).map((i) => ({ ...i })),
      LIABILITIES: (snapshot.items?.LIABILITIES || []).map((i) => ({ ...i })),
    };
  }, [snapshot]);

  useEffect(() => {
    if (isOpen && snapshot) {
      setItems({
        LIQUID: initialItems.LIQUID.map((i) => ({ ...i })),
        INVESTMENTS: initialItems.INVESTMENTS.map((i) => ({ ...i })),
        RECEIVABLES: initialItems.RECEIVABLES.map((i) => ({ ...i })),
        LIABILITIES: initialItems.LIABILITIES.map((i) => ({ ...i })),
      });
      const ts = snapshot.timestamp
        ? new Date(snapshot.timestamp)
        : new Date(`${snapshot.monthYear}-01T12:00:00`);
      const formatted = !Number.isNaN(ts.getTime())
        ? format(ts, "yyyy-MM-dd")
        : `${snapshot.monthYear}-01`;
      setDateStr(formatted);
      setInitialDateStr(formatted);
      setExpandedCategory(null);
      setEditConfirmText("");
      setIsDangerOpen(false);
      setDeleteConfirmText("");
    }
  }, [isOpen, snapshot, initialItems]);

  if (!snapshot) return null;

  const isLocked = snapshot.totalNetWorth === -1;

  const calculateCategoryTotal = (group: string) =>
    items[group]?.reduce((sum, item) => sum + (Number(item.amount) || 0), 0) || 0;

  const liquidTotal = calculateCategoryTotal("LIQUID");
  const investmentsTotal = calculateCategoryTotal("INVESTMENTS");
  const receivablesTotal = calculateCategoryTotal("RECEIVABLES");
  const liabilitiesTotal = calculateCategoryTotal("LIABILITIES");

  const totalNetWorth = liquidTotal + investmentsTotal + receivablesTotal - liabilitiesTotal;

  const hasChanges =
    !isLocked &&
    (dateStr !== initialDateStr || JSON.stringify(items) !== JSON.stringify(initialItems));
  const isEditConfirmed = editConfirmText.trim() === EDIT_CONFIRM_PHRASE;
  const isDeleteConfirmed = deleteConfirmText.trim() === DELETE_CONFIRM_PHRASE;

  const dateLabel = snapshot.timestamp
    ? format(new Date(snapshot.timestamp), "dd MMM yyyy")
    : snapshot.monthYear;

  const handleUpdateItem = (
    group: string,
    index: number,
    field: keyof PortfolioSnapshotItem,
    value: string | number
  ) => {
    setItems((prev) => {
      const newGroupItems = [...prev[group]];
      newGroupItems[index] = {
        ...newGroupItems[index],
        [field]: field === "amount" ? Number(value) : value,
      };
      return { ...prev, [group]: newGroupItems };
    });
  };

  const handleAddItem = (group: string) => {
    setItems((prev) => ({
      ...prev,
      [group]: [...(prev[group] || []), { name: "New Item", amount: 0 }],
    }));
    setExpandedCategory(group);
  };

  const handleRemoveItem = (group: string, index: number) => {
    setItems((prev) => ({
      ...prev,
      [group]: prev[group].filter((_, i) => i !== index),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasChanges || !isEditConfirmed || isSaving || isDeleting) return;
    if (!snapshot.id) {
      toast.error("Cannot update: snapshot has no ID");
      return;
    }

    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr);
    const updatedMonthYear = validDate ? dateStr.slice(0, 7) : snapshot.monthYear;
    const [y, m, d] = validDate ? dateStr.split("-").map(Number) : [0, 0, 0];
    const updatedTimestamp = validDate ? new Date(y, m - 1, d, 23, 59, 59) : undefined;

    setIsSaving(true);
    try {
      const mergedItems: Record<string, PortfolioSnapshotItem[]> = {
        ...(snapshot.items || {}),
        ...items,
      };
      const updatedLedgerSummary = snapshot.ledgerSummary
        ? {
            ...snapshot.ledgerSummary,
            actualBalance: totalNetWorth,
            untrackedExpense:
              snapshot.ledgerSummary.expectedBalance !== null
                ? snapshot.ledgerSummary.expectedBalance - totalNetWorth
                : null,
            increaseInBalance:
              snapshot.ledgerSummary.openingBalance !== null
                ? totalNetWorth - snapshot.ledgerSummary.openingBalance
                : null,
          }
        : undefined;

      await updatePortfolioSnapshot(
        snapshot.id,
        {
          monthYear: updatedMonthYear,
          ...(updatedTimestamp ? { timestamp: updatedTimestamp } : {}),
          totalNetWorth,
          liquid: liquidTotal,
          investments: investmentsTotal,
          receivables: receivablesTotal,
          liabilities: liabilitiesTotal,
          items: mergedItems,
          ...(updatedLedgerSummary ? { ledgerSummary: updatedLedgerSummary } : {}),
        },
        encryptionKey
      );
      toast.success(`Updated snapshot (${updatedMonthYear})`);
      onClose();
    } catch (err) {
      toast.error("Failed to update snapshot");
      console.error(err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!isDeleteConfirmed || !snapshot.id || isDeleting || isSaving) return;

    setIsDeleting(true);
    try {
      await deletePortfolioSnapshot(snapshot.id);
      toast.success(`Deleted snapshot (${dateLabel})`);
      onDeleted?.();
      onClose();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete snapshot");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <DialogShell
      isOpen={isOpen}
      onClose={onClose}
      dismissible={!isSaving && !isDeleting}
      maxWidthClass="max-w-2xl"
    >
      {({ titleId, requestClose }) => (
        <div className="flex flex-col max-h-[90vh]">
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-5 md:px-8 md:py-6 border-b border-white/5 bg-white/[0.02] shrink-0">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <Lock className="h-3 w-3 text-amber-400" />
                <span className="text-[10px] font-black text-amber-400 uppercase tracking-[0.25em]">
                  Sealed Snapshot · Edit or Delete
                </span>
              </div>
              <h3
                id={titleId}
                className="text-2xl md:text-3xl font-extrabold font-display text-white tracking-tight"
              >
                Manage Snapshot:{" "}
                <span className="text-primary">{dateLabel}</span>
              </h3>
            </div>
            <button
              type="button"
              onClick={requestClose}
              disabled={isSaving || isDeleting}
              aria-label="Close modal"
              className="p-2.5 rounded-2xl bg-white/5 text-white/40 hover:text-white hover:bg-white/10 transition-all cursor-pointer disabled:opacity-40"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Scrollable Content */}
          <div className="p-6 md:p-8 overflow-y-auto custom-scrollbar space-y-6 flex-1">
            {!isLocked && (
              <>
                {/* Net Worth Summary + Date */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
                  <div className="sm:col-span-2 glass-card p-5 bg-blue-500/5 border-blue-500/20 flex flex-col items-center justify-center text-center">
                    <span className="text-[10px] font-black text-blue-400/70 uppercase tracking-widest mb-1">
                      Calculated Net Worth
                    </span>
                    <span className="text-2xl sm:text-3xl font-extrabold font-display text-white tracking-tight tabular-nums">
                      {formatINR(totalNetWorth)}
                    </span>
                    {totalNetWorth !== snapshot.totalNetWorth && (
                      <span className="text-[11px] font-semibold text-amber-300 mt-1 tabular-nums">
                        Was {formatINR(snapshot.totalNetWorth)} → {formatINR(totalNetWorth)}
                      </span>
                    )}
                  </div>
                  <div className="glass-card p-4 bg-white/[0.02] border-white/10 flex flex-col justify-center">
                    <label
                      htmlFor="edit-snapshot-date-input"
                      className="text-[10px] font-black text-white/40 uppercase tracking-widest mb-2 flex items-center gap-1.5"
                    >
                      <Calendar className="h-3 w-3 text-blue-400" />
                      Snapshot Date
                    </label>
                    <input
                      id="edit-snapshot-date-input"
                      type="date"
                      value={dateStr}
                      onChange={(e) => setDateStr(e.target.value)}
                      className="w-full bg-white/[0.04] border border-white/10 rounded-xl px-3 py-2 text-xs font-bold text-white focus:outline-none focus:border-blue-500/50 [color-scheme:dark]"
                    />
                  </div>
                </div>

                {/* Category Items */}
                <div className="space-y-3">
                  {CATEGORIES.map((cat) => {
                    const categoryTotal = calculateCategoryTotal(cat.id);
                    const isExpanded = expandedCategory === cat.id;
                    const catItems = items[cat.id] || [];

                    return (
                      <div
                        key={cat.id}
                        className={`glass-card overflow-hidden transition-all duration-300 ${
                          isExpanded
                            ? "border-white/20 bg-white/[0.02]"
                            : "border-white/5 bg-white/[0.01]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedCategory(isExpanded ? null : cat.id)}
                          className="w-full flex items-center justify-between p-4 md:p-5 hover:bg-white/[0.02] transition-all cursor-pointer"
                        >
                          <div className="flex items-center gap-3.5">
                            <div
                              className={`h-2 w-2 rounded-full ${
                                cat.id === "LIABILITIES" ? "bg-rose-500" : "bg-primary"
                              }`}
                            />
                            <div className="text-left">
                              <span className="text-[10px] font-black text-white/35 uppercase tracking-widest block">
                                {cat.label}
                              </span>
                              <span className="text-lg font-extrabold font-display text-white tracking-tight tabular-nums">
                                {formatINR(categoryTotal)}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-[10px] font-black text-white/25 uppercase tracking-widest">
                              {catItems.length} items
                            </span>
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4 text-white/30" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-white/30" />
                            )}
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="p-4 md:p-5 pt-0 space-y-2.5">
                            <div className="h-px w-full bg-white/5 mb-3" />

                            {catItems.map((item, idx) => (
                              <div key={idx} className="flex gap-2.5 items-center">
                                <input
                                  type="text"
                                  value={item.name}
                                  onChange={(e) =>
                                    handleUpdateItem(cat.id, idx, "name", e.target.value)
                                  }
                                  className="flex-1 bg-white/[0.03] border border-white/10 rounded-xl px-3.5 py-2 text-xs font-bold text-white focus:outline-none focus:border-blue-500/50"
                                  placeholder="Item Name"
                                />
                                <div className="relative w-32">
                                  <input
                                    type="number"
                                    value={item.amount || ""}
                                    onChange={(e) =>
                                      handleUpdateItem(cat.id, idx, "amount", e.target.value)
                                    }
                                    className="w-full bg-white/[0.03] border border-white/10 rounded-xl pl-7 pr-3 py-2 text-xs font-bold text-white tabular-nums focus:outline-none focus:border-blue-500/50"
                                    placeholder="0"
                                  />
                                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] text-white/30 font-bold">
                                    ₹
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveItem(cat.id, idx)}
                                  aria-label={`Remove ${item.name || "item"}`}
                                  className="p-2 rounded-xl bg-rose-500/5 text-rose-400/60 hover:text-rose-400 hover:bg-rose-500/15 transition-all cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ))}

                            <button
                              type="button"
                              onClick={() => handleAddItem(cat.id)}
                              className="w-full py-2.5 mt-2 border border-dashed border-white/10 rounded-xl flex items-center justify-center gap-2 text-[10px] font-black text-white/30 uppercase tracking-widest hover:border-blue-500/30 hover:text-blue-400 hover:bg-blue-500/5 transition-all cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                              Add Item
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Typed Confirmation for Saving Edits */}
                {hasChanges && (
                  <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 space-y-3">
                    <div className="flex items-start gap-2.5 text-xs text-amber-200/90 leading-relaxed">
                      <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <strong className="text-amber-300">Confirm snapshot edit:</strong> Updating a
                        sealed snapshot permanently changes historical records (
                        {formatINR(snapshot.totalNetWorth)} → {formatINR(totalNetWorth)}) and
                        recalculates subsequent Opening Balance values.
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor="edit-snapshot-confirm"
                        className="block text-[10px] font-black uppercase tracking-[0.15em] text-amber-200/70 mb-1.5"
                      >
                        Type <span className="text-amber-300">{EDIT_CONFIRM_PHRASE}</span> to save
                        changes
                      </label>
                      <input
                        id="edit-snapshot-confirm"
                        type="text"
                        autoComplete="off"
                        value={editConfirmText}
                        onChange={(e) => setEditConfirmText(e.target.value)}
                        placeholder={EDIT_CONFIRM_PHRASE}
                        className="w-full rounded-xl bg-black/40 border border-amber-500/30 px-3.5 py-2 text-xs font-bold tracking-widest text-white placeholder:text-white/25 outline-none focus:border-amber-400"
                      />
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Danger Zone: Permanent Delete */}
            <div className="rounded-2xl border border-rose-500/20 bg-rose-500/[0.04] overflow-hidden">
              <button
                type="button"
                onClick={() => setIsDangerOpen((prev) => !prev)}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-left hover:bg-rose-500/[0.06] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Trash2 className="h-4 w-4 text-rose-400" />
                  <span className="text-[11px] font-black uppercase tracking-[0.2em] text-rose-300">
                    Danger Zone · Delete Snapshot
                  </span>
                </div>
                {isDangerOpen ? (
                  <ChevronUp className="h-4 w-4 text-rose-300/60" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-rose-300/60" />
                )}
              </button>

              {isDangerOpen && (
                <div className="p-4 pt-2 border-t border-rose-500/15 space-y-3">
                  <p className="text-xs text-rose-200/85 leading-relaxed">
                    This permanently deletes the sealed snapshot for <strong>{dateLabel}</strong>{" "}
                    along with its frozen asset breakdown, Fixed Inflow/Outflow items, and
                    snapshotted Untracked Expense. Opening Balance for newer periods will recalculate
                    automatically. This cannot be undone.
                  </p>
                  <div>
                    <label
                      htmlFor="delete-snapshot-confirm"
                      className="block text-[10px] font-black uppercase tracking-[0.15em] text-rose-200/70 mb-1.5"
                    >
                      Type <span className="text-rose-400">{DELETE_CONFIRM_PHRASE}</span> to
                      confirm deletion
                    </label>
                    <input
                      id="delete-snapshot-confirm"
                      type="text"
                      autoComplete="off"
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                      placeholder={DELETE_CONFIRM_PHRASE}
                      className="w-full rounded-xl bg-black/40 border border-rose-500/30 px-3.5 py-2 text-xs font-bold tracking-widest text-white placeholder:text-white/25 outline-none focus:border-rose-400"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={!isDeleteConfirmed || isDeleting || isSaving}
                    className="w-full py-2.5 px-4 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 text-[10px] font-black uppercase tracking-[0.2em] hover:bg-rose-500/30 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {isDeleting ? "Deleting..." : "Delete Snapshot Permanently"}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 md:px-8 md:py-5 border-t border-white/5 bg-white/[0.02] shrink-0">
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={requestClose}
                disabled={isSaving || isDeleting}
                className="flex-1 px-6 py-3.5 bg-white/5 text-white/60 text-[10px] font-black uppercase tracking-[0.2em] rounded-2xl hover:bg-white/10 hover:text-white transition-all cursor-pointer disabled:opacity-40"
              >
                Close
              </button>
              {!isLocked && (
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={!hasChanges || !isEditConfirmed || isSaving || isDeleting}
                  className="flex-1 px-6 py-3.5 bg-white text-background text-[10px] font-black uppercase tracking-[0.2em] rounded-2xl hover:opacity-90 transition-all disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  {isSaving
                    ? "Saving..."
                    : hasChanges
                    ? "Save Changes"
                    : "No Changes"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </DialogShell>
  );
}
