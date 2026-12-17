"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { PortfolioItem, PortfolioCategoryGroup, deletePortfolioItem } from "@/lib/firebase/firestore";
import { formatINR } from "@/lib/utils";
import { Landmark, TrendingUp, HandCoins, CreditCard, Trash2, Edit2, ChevronDown, ChevronUp } from "lucide-react";

import { useModal } from "@/lib/ModalContext";

interface DraftEntry {
  name: string;
  amount: string;
}

interface Props {
  group: PortfolioCategoryGroup;
  items: PortfolioItem[];
  totalAssets?: number;
  onEdit?: (item: PortfolioItem) => void;
  onAdd?: (group: PortfolioCategoryGroup) => void;
  readOnly?: boolean;
  isBulkEditing?: boolean;
  drafts?: Record<string, DraftEntry>;
  onDraftChange?: (id: string, field: keyof DraftEntry, value: string) => void;
}

const GROUP_CONFIG = {
  LIQUID: { label: "Liquid Assets", icon: Landmark, color: "text-secondary", bg: "bg-secondary/10" },
  INVESTMENTS: { label: "Investments", icon: TrendingUp, color: "text-primary", bg: "bg-primary/10 shadow-glow-primary" },
  RECEIVABLES: { label: "Receivables", icon: HandCoins, color: "text-purple-400", bg: "bg-purple-400/10" },
  LIABILITIES: { label: "Liabilities", icon: CreditCard, color: "text-tertiary", bg: "bg-tertiary/10" },
};

export default function PortfolioCategoryCard({
  group,
  items,
  totalAssets,
  onEdit,
  onAdd,
  readOnly = false,
  isBulkEditing = false,
  drafts,
  onDraftChange,
}: Props) {
  const { confirm } = useModal();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const config = GROUP_CONFIG[group];
  const total = items.reduce((sum, item) => {
    if (isBulkEditing && item.id && drafts?.[item.id]) {
      const parsed = parseFloat(drafts[item.id].amount);
      return sum + (Number.isFinite(parsed) && parsed >= 0 ? parsed : 0);
    }
    return sum + item.amount;
  }, 0);
  const weight = totalAssets && totalAssets > 0 ? (total / totalAssets) * 100 : 0;

  const handleDelete = (id: string, name: string) => {
    confirm({
      title: "Remove Ledger Item",
      message: `Are you sure you want to remove "${name}" from ${config.label}?`,
      confirmText: "Remove Entry",
      variant: "danger",
      onConfirm: async () => {
        await deletePortfolioItem(id);
      }
    });
  };

  const showBody = isBulkEditing || !isCollapsed;

  return (
    <div className="flex flex-col rounded-3xl overflow-hidden glass-card glass-interactive transition-all duration-700 bg-white/[0.01]">
      <div className="flex items-center justify-between p-4 md:p-5 border-b border-white/[0.04] bg-white/[0.01]">
        <div className="flex items-center gap-3.5 md:gap-4">
          <div className={`p-2.5 md:p-3.5 rounded-2xl ${config.bg} ${config.color} border border-white/5 transition-all duration-700`}>
            <config.icon className="h-5 w-5 md:h-6 md:w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <h3 className="text-[9px] md:text-[10px] font-black text-on-surface-variant uppercase tracking-[0.25em] opacity-60">{config.label}</h3>
              <span className="px-1.5 py-0.5 rounded-full bg-white/5 text-[9px] font-bold text-white/50">
                {items.length}
              </span>
              {group !== 'LIABILITIES' && weight > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-[8px] font-black text-primary uppercase tracking-widest whitespace-nowrap">
                  {weight.toFixed(1)}% Weight
                </span>
              )}
            </div>
            <p className={`text-xl md:text-2xl font-display font-black tracking-tighter tabular-nums ${group === 'LIABILITIES' ? 'text-tertiary' : 'text-on-surface text-shadow-glow'}`}>
              <span className="opacity-30 mr-1 font-normal text-base translate-y-[-1px] inline-block">₹</span>{formatINR(total).replace('₹', '')}
            </p>
          </div>
        </div>
        {!isBulkEditing && items.length > 0 && (
          <button
            type="button"
            onClick={() => setIsCollapsed((c) => !c)}
            aria-label={isCollapsed ? `Expand ${config.label}` : `Collapse ${config.label}`}
            className="p-2 rounded-xl bg-white/5 text-white/50 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            {isCollapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
        )}
      </div>

      {showBody && (
      <div className="p-2.5 md:p-3.5">
        {items.length === 0 ? (
          <div className="py-10 text-center flex flex-col items-center opacity-40">
            <div className={`h-8 w-8 border-2 border-dashed rounded-xl mb-3 transition-all duration-700 group-hover/card:rotate-45 ${group === 'LIABILITIES' ? 'border-tertiary/30' : 'border-primary/30'}`} />
            <p className="text-[10px] font-black uppercase tracking-[0.25em] text-on-surface-variant mt-1">No Records Detected</p>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {items.map((item, index) => {
              const isLocked = item.name === "[Locked Portfolio Item]";
              const draft = item.id && drafts?.[item.id] ? drafts[item.id] : null;
              const isModified = Boolean(
                isBulkEditing &&
                draft &&
                (draft.name !== item.name || Number(draft.amount) !== item.amount)
              );

              if (isBulkEditing) {
                return (
                  <div
                    key={item.id}
                    className={`flex flex-col sm:flex-row sm:items-center gap-2 px-3 py-1.5 rounded-xl border transition-colors ${
                      isLocked
                        ? "bg-rose-500/5 border-rose-500/10 opacity-60"
                        : isModified
                          ? "bg-primary/10 border-primary/30"
                          : "bg-white/[0.03] border-white/10"
                    }`}
                  >
                    <input
                      type="text"
                      value={draft ? draft.name : item.name}
                      disabled={isLocked || !item.id}
                      onChange={(e) => item.id && onDraftChange?.(item.id, "name", e.target.value)}
                      placeholder="Asset name"
                      aria-label={`Edit name for ${item.name}`}
                      className="flex-1 min-w-0 bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-sm font-bold text-white placeholder:text-white/30 focus:outline-none focus:border-primary/60 disabled:opacity-50"
                    />
                    <div className="flex items-center gap-1.5 bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 focus-within:border-primary/60 sm:w-36 shrink-0">
                      <span className="text-xs text-white/40">₹</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={draft ? draft.amount : String(item.amount)}
                        disabled={isLocked || !item.id}
                        onChange={(e) => item.id && onDraftChange?.(item.id, "amount", e.target.value)}
                        placeholder="0"
                        aria-label={`Edit amount for ${item.name}`}
                        className={`w-full bg-transparent text-right text-sm font-black font-display tabular-nums outline-none disabled:opacity-50 ${
                          group === "LIABILITIES" ? "text-tertiary" : "text-white"
                        }`}
                      />
                    </div>
                  </div>
                );
              }

              return (
                <motion.div 
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.03, duration: 0.35, ease: "easeOut" }}
                  key={item.id} 
                  className={`group flex items-center justify-between px-3 py-2 md:px-3.5 md:py-2 rounded-xl glass-interactive border border-transparent hover:border-white/5 ${isLocked ? 'bg-rose-500/5' : 'bg-white/[0.02]'}`}
                >
                  <div className="flex flex-col min-w-0">
                    <span className={`text-sm font-bold tracking-tight truncate transition-colors ${isLocked ? 'text-rose-500' : 'text-on-surface group-hover:text-white'}`}>
                      {item.name}
                    </span>
                    {isLocked && (
                      <span className="text-[10px] text-rose-500/60 font-medium uppercase tracking-widest mt-0.5">Key Incompatibility</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 md:gap-4 shrink-0">
                    <span className={`text-sm md:text-base font-black font-display tracking-tight tabular-nums ${group === 'LIABILITIES' ? 'text-tertiary' : 'text-on-surface'}`}>
                      <span className="opacity-30 mr-0.5 font-normal text-xs">{formatINR(item.amount).slice(0, 1)}</span>
                      {formatINR(item.amount).slice(1)}
                    </span>
                    {!readOnly && (
                    <div className="flex items-center gap-1.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-all md:translate-x-2 md:group-hover:translate-x-0">
                      <button 
                        onClick={() => !isLocked && onEdit?.(item)}
                        disabled={isLocked}
                        className={`p-1.5 rounded-lg bg-white/5 transition-all cursor-pointer ${isLocked ? 'opacity-20 cursor-not-allowed' : 'text-on-surface-variant hover:text-white hover:bg-primary/20'}`}
                        title={isLocked ? "Cannot edit locked data" : "Update"}
                        aria-label={`Edit ${item.name}`}
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button 
                        onClick={() => item.id && handleDelete(item.id, item.name)}
                        className="p-1.5 rounded-lg bg-white/5 text-on-surface-variant hover:text-white hover:bg-tertiary/20 transition-all cursor-pointer"
                        title="Remove"
                        aria-label={`Remove ${item.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
      )}
    </div>
  );
}
