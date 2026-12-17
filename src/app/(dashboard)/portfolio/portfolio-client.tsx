"use client";

import { useEffect, useState } from "react";
import { usePortfolio } from "@/lib/PortfolioContext";
import { PortfolioCategoryGroup } from "@/lib/firebase/firestore";
import { formatINR } from "@/lib/utils";
import { ShieldCheck, TrendingUp } from "lucide-react";
import Link from "next/link";
import { motion } from "framer-motion";
import PageHeader from "@/components/layout/PageHeader";
import PortfolioCategoryCard from "@/components/portfolio/PortfolioCategoryCard";
import PageLoading from "@/components/layout/PageLoading";

function PortfolioContent() {
  const {
    portfolioItems: items,
    portfolioLoading: loading,
    loadPortfolioData,
    netWorth,
    liquid,
    investments,
    receivables,
  } = usePortfolio();

  useEffect(() => {
    loadPortfolioData();
  }, [loadPortfolioData]);

  const groupItems = (group: PortfolioCategoryGroup) =>
    items.filter((i) => i.categoryGroup === group);

  const totalAssets = liquid + investments + receivables;

  if (loading) {
    return <PageLoading loading={true} error={null} message="Loading portfolio..." />;
  }

  return (
    <div className="flex flex-col space-y-5 md:space-y-6 w-full selection:bg-primary/30 animate-in fade-in slide-in-from-bottom-4 duration-1000 pb-24">
      <PageHeader
        category="Portfolio"
        title={<>Asset <span className="text-primary italic">Portfolio</span></>}
        subtitle={<>Live snapshot of <span className="text-white font-bold">accumulated wealth.</span></>}
        actions={
          <div className="flex flex-col gap-2 shrink-0 pt-1">
            <div className="glass-card px-4 py-2.5 md:px-8 md:py-5 flex items-center gap-4 md:gap-10 border-white/10 bg-white/[0.02] shadow-2xl relative group/net overflow-hidden rounded-2xl md:rounded-[2rem]">
              <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-transparent opacity-0 group-hover/net:opacity-100 transition-opacity duration-1000" />

              <div className="flex flex-col">
                <span className="text-[8px] md:text-[10px] font-black text-primary/60 uppercase tracking-[0.4em] mb-0.5 md:mb-2">
                  Net Worth
                </span>
                <span className="text-xl md:text-4xl font-black font-display text-white tracking-tighter tabular-nums drop-shadow-2xl">
                  {formatINR(netWorth)}
                </span>
              </div>

              <div className="h-8 md:h-12 w-[1px] bg-white/10" />

              <div className="flex flex-col">
                <span className="text-[8px] md:text-[10px] font-black text-white/20 uppercase tracking-[0.4em] mb-0.5 md:mb-2">
                  Status
                </span>
                <span className="text-[8px] md:text-[10px] font-black text-white/60 uppercase tracking-widest flex items-center gap-2 group-hover/status:text-primary transition-colors">
                  <ShieldCheck className="h-3 md:h-4 w-3 md:w-4 text-primary shadow-glow-primary" /> SECURE
                </span>
              </div>
            </div>

            <Link
              href="/analytics?tab=growth"
              className="flex items-center justify-center gap-3 px-6 py-3 rounded-2xl bg-white/[0.03] border border-white/5 hover:bg-white/[0.07] hover:border-white/10 transition-all active:scale-[0.98] group shadow-xl"
            >
              <TrendingUp className="h-4 w-4 text-primary group-hover:scale-110 transition-transform" />
              <span className="text-[10px] font-black text-white/40 uppercase tracking-[0.3em] group-hover:text-white transition-colors whitespace-nowrap">
                View Growth Analytics
              </span>
            </Link>
          </div>
        }
      />

      <motion.div
        initial="hidden"
        animate="visible"
        variants={{
          hidden: { opacity: 0 },
          visible: {
            opacity: 1,
            transition: {
              staggerChildren: 0.1,
            },
          },
        }}
        className="grid grid-cols-1 md:grid-cols-2 items-start gap-4 md:gap-5 flex-1 content-start md:pb-32"
      >
        {([
          { group: "LIQUID", items: groupItems("LIQUID") },
          { group: "INVESTMENTS", items: groupItems("INVESTMENTS") },
          { group: "RECEIVABLES", items: groupItems("RECEIVABLES") },
          { group: "LIABILITIES", items: groupItems("LIABILITIES") },
        ] as const).map((block) => (
          <motion.div
            key={block.group}
            variants={{
              hidden: { opacity: 0, y: 20 },
              visible: { opacity: 1, y: 0 },
            }}
          >
            <PortfolioCategoryCard
              group={block.group}
              items={block.items}
              totalAssets={totalAssets}
              readOnly={true}
            />
          </motion.div>
        ))}
      </motion.div>
    </div>
  );
}

export default function PortfolioClient() {
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  if (!isMounted) {
    return <PageLoading loading={true} error={null} message="Synchronizing vault..." />;
  }

  return <PortfolioContent />;
}
