'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Calculator, TrendingUp, Target, Sparkles, ChevronDown, ChevronUp } from 'lucide-react';
import DashboardShell from '@/components/layout/DashboardShell';

type CalcMode = 'sip' | 'lumpsum' | 'goal';

interface YearRow {
  year: number;
  label: string;
  invested: number;
  realInvested: number;
  returns: number;
  totalValue: number;
  realValue: number;
}

const formatINR = (amount: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(amount));

const formatCompactINR = (amount: number) => {
  if (amount >= 1e7) return `₹${(amount / 1e7).toFixed(2)}Cr`;
  if (amount >= 1e5) return `₹${(amount / 1e5).toFixed(1)}L`;
  if (amount >= 1e3) return `₹${(amount / 1e3).toFixed(0)}k`;
  return `₹${Math.round(amount)}`;
};

export default function SipCalculatorPage() {
  const [mode, setMode] = useState<CalcMode>('sip');
  const [monthlySip, setMonthlySip] = useState<number>(10000);
  const [lumpSum, setLumpSum] = useState<number>(100000);
  const [goalTarget, setGoalTarget] = useState<number>(10000000);
  const [expectedReturnRate, setExpectedReturnRate] = useState<number>(12);
  const [years, setYears] = useState<number>(10);
  const [stepUpRate, setStepUpRate] = useState<number>(10);
  const [adjustInflation, setAdjustInflation] = useState<boolean>(false);
  const [inflationRate, setInflationRate] = useState<number>(6);
  const [showSchedule, setShowSchedule] = useState<boolean>(false);
  const [chartMounted, setChartMounted] = useState<boolean>(false);

  useEffect(() => {
    setChartMounted(true);
  }, []);

  const calculation = useMemo(() => {
    const safeYears = Math.max(1, Math.min(50, years || 1));
    const annualRate = Math.max(0, expectedReturnRate || 0) / 100;
    const monthlyRate = annualRate / 12;
    const annualStepUp = Math.max(0, stepUpRate || 0) / 100;
    const annualInflation = Math.max(0, inflationRate || 0) / 100;
    const safeGoalTarget = Math.max(0, goalTarget || 0);
    const safeLumpSum = Math.max(0, lumpSum || 0);

    // Reverse calculation for Goal Planner (constant monthly SIP needed)
    let requiredMonthlySip = 0;
    if (mode === 'goal') {
      const n = safeYears * 12;
      const targetNominal = adjustInflation
        ? safeGoalTarget * Math.pow(1 + annualInflation, safeYears)
        : safeGoalTarget;
      const lumpFuture = safeLumpSum * Math.pow(1 + monthlyRate, n);
      const remainingTarget = Math.max(0, targetNominal - lumpFuture);
      if (monthlyRate === 0) {
        requiredMonthlySip = remainingTarget / n;
      } else {
        requiredMonthlySip = remainingTarget / (((Math.pow(1 + monthlyRate, n) - 1) / monthlyRate) * (1 + monthlyRate));
      }
    }

    const activeMonthlySip = mode === 'lumpsum' ? 0 : mode === 'goal' ? requiredMonthlySip : Math.max(0, monthlySip || 0);
    const activeLumpSum = mode === 'sip' ? 0 : safeLumpSum;
    const activeStepUp = mode === 'sip' ? annualStepUp : 0;

    let balance = activeLumpSum;
    let totalInvested = activeLumpSum;
    let totalRealInvested = activeLumpSum;
    let currentMonthly = activeMonthlySip;
    const schedule: YearRow[] = [];

    for (let y = 1; y <= safeYears; y++) {
      if (mode === 'lumpsum') {
        // Standard annual CAGR compounding for lump sum investments
        balance = activeLumpSum * Math.pow(1 + annualRate, y);
      } else {
        for (let m = 1; m <= 12; m++) {
          const monthIndex = (y - 1) * 12 + (m - 1);
          balance = (balance + currentMonthly) * (1 + monthlyRate);
          totalInvested += currentMonthly;
          totalRealInvested += currentMonthly / Math.pow(1 + annualInflation, monthIndex / 12);
        }
      }
      const returns = Math.max(0, balance - totalInvested);
      const realValue = balance / Math.pow(1 + annualInflation, y);
      schedule.push({
        year: y,
        label: `Yr ${y}`,
        invested: Math.round(totalInvested),
        realInvested: Math.round(totalRealInvested),
        returns: Math.round(returns),
        totalValue: Math.round(balance),
        realValue: Math.round(realValue),
      });
      currentMonthly *= 1 + activeStepUp;
    }

    const finalRow = schedule[schedule.length - 1] ?? {
      invested: totalInvested,
      realInvested: totalRealInvested,
      returns: 0,
      totalValue: totalInvested,
      realValue: totalInvested,
    };

    const effectiveInvested = adjustInflation ? finalRow.realInvested : finalRow.invested;
    const effectiveValue = adjustInflation ? finalRow.realValue : finalRow.totalValue;
    const effectiveReturns = effectiveValue - effectiveInvested;
    const investedPct = effectiveValue > 0 ? (effectiveInvested / effectiveValue) * 100 : 100;

    return {
      schedule,
      totalInvested: finalRow.invested,
      effectiveInvested,
      totalValue: finalRow.totalValue,
      realValue: finalRow.realValue,
      estimatedReturns: finalRow.returns,
      effectiveValue,
      effectiveReturns,
      investedPct: Math.min(100, Math.max(0, investedPct)),
      requiredMonthlySip,
    };
  }, [mode, monthlySip, lumpSum, goalTarget, expectedReturnRate, years, stepUpRate, adjustInflation, inflationRate]);

  return (
    <DashboardShell requirePersonalAuth={false}>
      <div className="max-w-6xl mx-auto py-6 md:py-10 space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-300 text-[10px] font-black uppercase tracking-[0.2em] mb-3">
              <Sparkles className="w-3 h-3" /> Wealth Projection
            </div>
            <h1 className="text-3xl md:text-4xl font-black font-display tracking-tight text-white">
              Investment &amp; SIP <span className="text-primary italic font-serif">Calculator</span>
            </h1>
            <p className="text-sm text-on-surface-variant/70 mt-1">
              Model step-up SIPs, lump sum compounding, inflation impact, or reverse-plan a financial goal.
            </p>
          </div>

          {/* Mode Tabs */}
          <div className="inline-flex p-1.5 rounded-2xl bg-white/[0.04] border border-white/10 self-start">
            {[
              { id: 'sip', label: 'SIP', icon: TrendingUp },
              { id: 'lumpsum', label: 'Lump Sum', icon: Calculator },
              { id: 'goal', label: 'Goal Planner', icon: Target },
            ].map((item) => {
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setMode(item.id as CalcMode)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? 'bg-primary text-slate-950 shadow-lg'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  <item.icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Controls Panel */}
          <div className="lg:col-span-5 glass-card p-6 md:p-7 space-y-6">
            {mode === 'sip' && (
              <>
                <SliderField
                  label="Monthly SIP Amount"
                  value={monthlySip}
                  min={500}
                  max={200000}
                  step={500}
                  prefix="₹"
                  onChange={setMonthlySip}
                />
                <SliderField
                  label="Annual Step-Up"
                  value={stepUpRate}
                  min={0}
                  max={30}
                  step={1}
                  suffix="%"
                  onChange={setStepUpRate}
                  hint="Increase your SIP automatically each year"
                />
              </>
            )}

            {mode === 'lumpsum' && (
              <SliderField
                label="One-Time Investment"
                value={lumpSum}
                min={5000}
                max={10000000}
                step={5000}
                prefix="₹"
                onChange={setLumpSum}
              />
            )}

            {mode === 'goal' && (
              <>
                <SliderField
                  label={adjustInflation ? "Target Goal (in today's value)" : 'Target Corpus'}
                  value={goalTarget}
                  min={100000}
                  max={100000000}
                  step={100000}
                  prefix="₹"
                  onChange={setGoalTarget}
                />
                <SliderField
                  label="Existing / Initial Lump Sum"
                  value={lumpSum}
                  min={0}
                  max={5000000}
                  step={10000}
                  prefix="₹"
                  onChange={setLumpSum}
                />
              </>
            )}

            <SliderField
              label="Expected Return Rate (p.a.)"
              value={expectedReturnRate}
              min={1}
              max={30}
              step={0.5}
              suffix="%"
              onChange={setExpectedReturnRate}
            />

            <SliderField
              label="Time Horizon"
              value={years}
              min={1}
              max={40}
              step={1}
              suffix=" yrs"
              onChange={setYears}
            />

            {/* Inflation Toggle */}
            <div className="pt-4 border-t border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-white uppercase tracking-wider">Adjust for Inflation</p>
                  <p className="text-[11px] text-white/40">Show value in today&apos;s purchasing power</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={adjustInflation}
                  onClick={() => setAdjustInflation((v) => !v)}
                  className={`w-12 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                    adjustInflation ? 'bg-primary' : 'bg-white/10'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white transition-transform ${
                      adjustInflation ? 'translate-x-6' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
              {adjustInflation && (
                <SliderField
                  label="Assumed Inflation Rate"
                  value={inflationRate}
                  min={1}
                  max={15}
                  step={0.5}
                  suffix="%"
                  onChange={setInflationRate}
                />
              )}
            </div>
          </div>

          {/* Results + Chart Panel */}
          <div className="lg:col-span-7 space-y-6">
            {/* Summary Cards */}
            <div className="glass-card p-6 md:p-7 space-y-5">
              {mode === 'goal' && (
                <div className="p-4 rounded-2xl bg-primary/10 border border-primary/25 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">Required Monthly SIP</p>
                    <p className="text-xs text-white/60">To reach {formatINR(goalTarget)} in {years} years</p>
                  </div>
                  <p className="text-2xl md:text-3xl font-black font-display text-white">
                    {formatINR(calculation.requiredMonthlySip)}<span className="text-xs font-normal text-white/50">/mo</span>
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-white/50">
                    {adjustInflation ? 'Real Invested' : 'Total Invested'}
                  </p>
                  <p className="text-xl font-black font-display text-white mt-1">
                    {formatINR(calculation.effectiveInvested)}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/20">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-400/80">
                    {adjustInflation ? 'Real Gains' : 'Est. Returns'}
                  </p>
                  <p className={`text-xl font-black font-display mt-1 ${calculation.effectiveReturns >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {formatINR(calculation.effectiveReturns)}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300/90">
                    {adjustInflation ? "Today's Value" : 'Total Value'}
                  </p>
                  <p className="text-xl font-black font-display text-amber-300 mt-1">
                    {formatINR(calculation.effectiveValue)}
                  </p>
                </div>
              </div>

              {/* Invested vs Returns Progress Bar */}
              <div className="space-y-2">
                <div className="h-3 w-full rounded-full bg-white/5 overflow-hidden flex">
                  <div
                    className="h-full bg-primary transition-all duration-500"
                    style={{ width: `${calculation.investedPct}%` }}
                  />
                  <div
                    className="h-full bg-emerald-400 transition-all duration-500"
                    style={{ width: `${100 - calculation.investedPct}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-white/50">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-primary inline-block" />
                    Invested ({calculation.investedPct.toFixed(0)}%)
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
                    Returns ({(100 - calculation.investedPct).toFixed(0)}%)
                  </span>
                </div>
              </div>
            </div>

            {/* Growth Chart */}
            <div className="glass-card p-6 md:p-7">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-black uppercase tracking-[0.15em] text-white/80">
                  Year-by-Year Growth
                </h2>
                {adjustInflation && (
                  <span className="text-[11px] text-amber-300/80">
                    Nominal: {formatCompactINR(calculation.totalValue)}
                  </span>
                )}
              </div>
              <div className="h-64 w-full">
                {chartMounted ? (
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={256}>
                    <AreaChart data={calculation.schedule} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="sipValueGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#00fd7e" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#00fd7e" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="sipInvestedGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#84adff" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#84adff" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="label" stroke="rgba(255,255,255,0.4)" fontSize={11} />
                    <YAxis stroke="rgba(255,255,255,0.4)" fontSize={11} tickFormatter={formatCompactINR} width={58} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#131313',
                        border: '1px solid rgba(255,255,255,0.12)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                      formatter={(val: unknown, name: unknown) => [
                        formatINR(Number(val) || 0),
                        name === 'invested' || name === 'realInvested'
                          ? adjustInflation ? 'Real Invested' : 'Invested'
                          : adjustInflation ? "Today's Value" : 'Total Value',
                      ]}
                    />
                    <Area
                      type="monotone"
                      dataKey={adjustInflation ? 'realValue' : 'totalValue'}
                      stroke="#00fd7e"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#sipValueGrad)"
                    />
                    <Area
                      type="monotone"
                      dataKey={adjustInflation ? 'realInvested' : 'invested'}
                      stroke="#84adff"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#sipInvestedGrad)"
                    />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full w-full rounded-2xl bg-white/[0.02] animate-pulse" />
                )}
              </div>
            </div>

            {/* Year-by-Year Table Toggle */}
            <div className="glass-card overflow-hidden">
              <button
                type="button"
                onClick={() => setShowSchedule((s) => !s)}
                className="w-full flex items-center justify-between px-6 py-4 text-xs font-black uppercase tracking-[0.15em] text-white/70 hover:text-white transition-colors cursor-pointer"
              >
                <span>Year-by-Year Breakdown ({calculation.schedule.length} years)</span>
                {showSchedule ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {showSchedule && (
                <div className="px-6 pb-5 max-h-72 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-white/40 uppercase border-b border-white/10">
                      <tr>
                        <th className="py-2">Year</th>
                        <th className="py-2 text-right">Invested</th>
                        <th className="py-2 text-right">Returns</th>
                        <th className="py-2 text-right">Total Value</th>
                        {adjustInflation && <th className="py-2 text-right">Real Value</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {calculation.schedule.map((row) => (
                        <tr key={row.year} className="text-white/80">
                          <td className="py-2 font-semibold">{row.year}</td>
                          <td className="py-2 text-right">{formatINR(row.invested)}</td>
                          <td className="py-2 text-right text-emerald-400">{formatINR(row.returns)}</td>
                          <td className="py-2 text-right font-semibold">{formatINR(row.totalValue)}</td>
                          {adjustInflation && (
                            <td className="py-2 text-right text-amber-300">{formatINR(row.realValue)}</td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}

interface SliderFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  prefix?: string;
  suffix?: string;
  hint?: string;
  onChange: (val: number) => void;
}

function SliderField({
  label,
  value,
  min,
  max,
  step,
  prefix,
  suffix,
  hint,
  onChange,
}: SliderFieldProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-bold uppercase tracking-wider text-white/70">{label}</label>
        <div className="flex items-center gap-1 bg-black/40 border border-white/10 rounded-xl px-3 py-1.5 focus-within:border-primary/50">
          {prefix && <span className="text-xs text-white/40">{prefix}</span>}
          <input
            type="number"
            value={value}
            min={0}
            onChange={(e) => onChange(Number(e.target.value))}
            className="w-24 bg-transparent text-right text-sm font-bold text-white outline-none"
          />
          {suffix && <span className="text-xs text-white/40">{suffix}</span>}
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.min(max, Math.max(min, value || min))}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-primary cursor-pointer"
      />
      {hint && <p className="text-[11px] text-white/40">{hint}</p>}
    </div>
  );
}
