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
import {
  ArrowDownCircle,
  Calculator,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Percent,
  Target,
  TrendingUp,
} from 'lucide-react';
import DashboardShell from '@/components/layout/DashboardShell';
import PageHeader from '@/components/layout/PageHeader';
import {
  CalcMode,
  TimeUnit,
  calculateCagrProjection,
  calculateEmiPrepayment,
  calculateInvestmentProjection,
  calculateSwpProjection,
  formatDurationText,
  getTotalMonths,
} from '@/lib/calculatorMath';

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

const MODE_TABS: { id: CalcMode; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'sip', label: 'SIP', icon: TrendingUp },
  { id: 'lumpsum', label: 'Lump Sum', icon: Calculator },
  { id: 'goal', label: 'Goal Planner', icon: Target },
  { id: 'emi', label: 'EMI & Prepay', icon: CreditCard },
  { id: 'swp', label: 'SWP', icon: ArrowDownCircle },
  { id: 'cagr', label: 'CAGR', icon: Percent },
];

export default function SipCalculatorPage() {
  const [mode, setMode] = useState<CalcMode>('sip');

  // Shared Horizon + Inflation
  const [timeUnit, setTimeUnit] = useState<TimeUnit>('years');
  const [duration, setDuration] = useState<number>(10);
  const [adjustInflation, setAdjustInflation] = useState<boolean>(false);
  const [inflationRate, setInflationRate] = useState<number>(6);

  // SIP / Lump Sum / Goal
  const [monthlySip, setMonthlySip] = useState<number>(10000);
  const [sipInitialCorpus, setSipInitialCorpus] = useState<number>(0);
  const [lumpSum, setLumpSum] = useState<number>(100000);
  const [goalTarget, setGoalTarget] = useState<number>(10000000);
  const [expectedReturnRate, setExpectedReturnRate] = useState<number>(12);
  const [stepUpRate, setStepUpRate] = useState<number>(10);

  // EMI & Prepayment
  const [loanAmount, setLoanAmount] = useState<number>(1000000);
  const [loanRate, setLoanRate] = useState<number>(9);
  const [extraMonthlyEmi, setExtraMonthlyEmi] = useState<number>(0);
  const [annualPrepayment, setAnnualPrepayment] = useState<number>(0);

  // SWP
  const [swpCorpus, setSwpCorpus] = useState<number>(5000000);
  const [swpWithdrawal, setSwpWithdrawal] = useState<number>(40000);

  // CAGR
  const [cagrInitial, setCagrInitial] = useState<number>(100000);
  const [cagrFinal, setCagrFinal] = useState<number>(250000);

  const [showSchedule, setShowSchedule] = useState<boolean>(false);
  const [chartMounted, setChartMounted] = useState<boolean>(false);

  useEffect(() => {
    setChartMounted(true);
  }, []);

  const handleTimeUnitChange = (nextUnit: TimeUnit) => {
    if (nextUnit === timeUnit) return;
    if (nextUnit === 'months') {
      setDuration((d) => Math.max(1, Math.min(480, Math.round((d || 1) * 12))));
    } else {
      setDuration((d) => Math.max(1, Math.min(40, Math.round((d || 1) / 12) || 1)));
    }
    setTimeUnit(nextUnit);
  };

  const totalMonths = useMemo(() => getTotalMonths(duration, timeUnit), [duration, timeUnit]);
  const durationLabel = useMemo(() => formatDurationText(totalMonths), [totalMonths]);

  const investmentCalc = useMemo(() => {
    if (mode !== 'sip' && mode !== 'lumpsum' && mode !== 'goal') return null;
    return calculateInvestmentProjection({
      mode,
      monthlySip,
      lumpSum: mode === 'sip' ? sipInitialCorpus : lumpSum,
      goalTarget,
      expectedReturnRate,
      duration,
      timeUnit,
      stepUpRate,
      adjustInflation,
      inflationRate,
    });
  }, [
    mode,
    monthlySip,
    sipInitialCorpus,
    lumpSum,
    goalTarget,
    expectedReturnRate,
    duration,
    timeUnit,
    stepUpRate,
    adjustInflation,
    inflationRate,
  ]);

  const emiCalc = useMemo(() => {
    if (mode !== 'emi') return null;
    return calculateEmiPrepayment({
      loanAmount,
      interestRate: loanRate,
      duration,
      timeUnit,
      extraMonthly: extraMonthlyEmi,
      annualPrepayment,
    });
  }, [mode, loanAmount, loanRate, duration, timeUnit, extraMonthlyEmi, annualPrepayment]);

  const swpCalc = useMemo(() => {
    if (mode !== 'swp') return null;
    return calculateSwpProjection({
      corpus: swpCorpus,
      monthlyWithdrawal: swpWithdrawal,
      expectedReturnRate,
      duration,
      timeUnit,
      adjustInflation,
      inflationRate,
    });
  }, [mode, swpCorpus, swpWithdrawal, expectedReturnRate, duration, timeUnit, adjustInflation, inflationRate]);

  const cagrCalc = useMemo(() => {
    if (mode !== 'cagr') return null;
    return calculateCagrProjection({
      initialValue: cagrInitial,
      finalValue: cagrFinal,
      duration,
      timeUnit,
    });
  }, [mode, cagrInitial, cagrFinal, duration, timeUnit]);

  const timeHorizonControl = (
    <SliderField
      label={mode === 'emi' ? 'Loan Tenure' : 'Time Horizon'}
      value={duration}
      min={1}
      max={timeUnit === 'months' ? 480 : 40}
      step={1}
      suffix={timeUnit === 'months' ? ' mos' : ' yrs'}
      onChange={setDuration}
      headerAction={
        <div className="inline-flex p-0.5 rounded-xl bg-white/[0.04] border border-white/10">
          {(['years', 'months'] as const).map((unit) => (
            <button
              key={unit}
              type="button"
              onClick={() => handleTimeUnitChange(unit)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                timeUnit === unit
                  ? 'bg-primary text-slate-950'
                  : 'text-white/50 hover:text-white'
              }`}
            >
              {unit === 'years' ? 'Yrs' : 'Mos'}
            </button>
          ))}
        </div>
      }
    />
  );

  return (
    <DashboardShell requirePersonalAuth={false}>
      <div className="flex flex-col space-y-5 md:space-y-6 w-full pb-24">
        <PageHeader
          category="Financial Tools"
          title={
            <>
              Wealth &amp; Loan <span className="text-primary italic">Calculators</span>
            </>
          }
          subtitle={
            <>
              Model SIPs, goals, loan prepayments, retirement withdrawals, and{' '}
              <span className="text-white font-bold">CAGR returns.</span>
            </>
          }
        />

        {/* Mode Tabs Strip */}
        <div className="overflow-x-auto no-scrollbar pb-1">
          <div className="inline-flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-white/[0.03] border border-white/10">
            {MODE_TABS.map((item) => {
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setMode(item.id);
                    setShowSchedule(false);
                  }}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? 'bg-primary text-slate-950 shadow-lg'
                      : 'text-white/60 hover:text-white hover:bg-white/[0.04]'
                  }`}
                >
                  <item.icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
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
                  label="Existing / Initial Corpus"
                  value={sipInitialCorpus}
                  min={0}
                  max={10000000}
                  step={25000}
                  prefix="₹"
                  onChange={setSipInitialCorpus}
                  hint="Optional existing balance compounding alongside your SIP"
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
                <SliderField
                  label="Expected Return Rate (p.a.)"
                  value={expectedReturnRate}
                  min={1}
                  max={30}
                  step={0.5}
                  suffix="%"
                  onChange={setExpectedReturnRate}
                />
                {timeHorizonControl}
              </>
            )}

            {mode === 'lumpsum' && (
              <>
                <SliderField
                  label="One-Time Investment"
                  value={lumpSum}
                  min={5000}
                  max={10000000}
                  step={5000}
                  prefix="₹"
                  onChange={setLumpSum}
                />
                <SliderField
                  label="Expected Return Rate (p.a.)"
                  value={expectedReturnRate}
                  min={1}
                  max={30}
                  step={0.5}
                  suffix="%"
                  onChange={setExpectedReturnRate}
                />
                {timeHorizonControl}
              </>
            )}

            {mode === 'goal' && (
              <>
                <SliderField
                  label={adjustInflation ? "Target Goal (today's value)" : 'Target Corpus'}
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
                <SliderField
                  label="Expected Return Rate (p.a.)"
                  value={expectedReturnRate}
                  min={1}
                  max={30}
                  step={0.5}
                  suffix="%"
                  onChange={setExpectedReturnRate}
                />
                {timeHorizonControl}
              </>
            )}

            {mode === 'emi' && (
              <>
                <SliderField
                  label="Loan Amount"
                  value={loanAmount}
                  min={50000}
                  max={20000000}
                  step={50000}
                  prefix="₹"
                  onChange={setLoanAmount}
                />
                <SliderField
                  label="Interest Rate (p.a.)"
                  value={loanRate}
                  min={1}
                  max={24}
                  step={0.25}
                  suffix="%"
                  onChange={setLoanRate}
                />
                {timeHorizonControl}

                <div className="pt-4 border-t border-white/10 space-y-5">
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">
                    Optional Prepayments
                  </p>
                  <SliderField
                    label="Extra Monthly Payment"
                    value={extraMonthlyEmi}
                    min={0}
                    max={100000}
                    step={1000}
                    prefix="₹"
                    onChange={setExtraMonthlyEmi}
                    hint="Paid directly toward principal every month"
                  />
                  <SliderField
                    label="Annual Lump-Sum Prepayment"
                    value={annualPrepayment}
                    min={0}
                    max={1000000}
                    step={10000}
                    prefix="₹"
                    onChange={setAnnualPrepayment}
                    hint="Extra payment made once every 12 months"
                  />
                </div>
              </>
            )}

            {mode === 'swp' && (
              <>
                <SliderField
                  label="Starting Corpus"
                  value={swpCorpus}
                  min={100000}
                  max={100000000}
                  step={100000}
                  prefix="₹"
                  onChange={setSwpCorpus}
                />
                <SliderField
                  label="Monthly Withdrawal"
                  value={swpWithdrawal}
                  min={1000}
                  max={500000}
                  step={1000}
                  prefix="₹"
                  onChange={setSwpWithdrawal}
                />
                <SliderField
                  label="Expected Return Rate (p.a.)"
                  value={expectedReturnRate}
                  min={1}
                  max={24}
                  step={0.5}
                  suffix="%"
                  onChange={setExpectedReturnRate}
                />
                {timeHorizonControl}
              </>
            )}

            {mode === 'cagr' && (
              <>
                <SliderField
                  label="Initial Investment"
                  value={cagrInitial}
                  min={1000}
                  max={10000000}
                  step={5000}
                  prefix="₹"
                  onChange={setCagrInitial}
                />
                <SliderField
                  label="Final / Current Value"
                  value={cagrFinal}
                  min={1000}
                  max={50000000}
                  step={5000}
                  prefix="₹"
                  onChange={setCagrFinal}
                />
                {timeHorizonControl}
              </>
            )}

            {/* Inflation Toggle (SIP, Lump Sum, Goal, SWP) */}
            {mode !== 'emi' && mode !== 'cagr' && (
              <div className="pt-4 border-t border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-white uppercase tracking-wider">
                      {mode === 'swp' ? 'Step-Up Withdrawal for Inflation' : 'Adjust for Inflation'}
                    </p>
                    <p className="text-[11px] text-white/40">
                      {mode === 'swp'
                        ? 'Increase monthly withdrawal annually by inflation'
                        : "Show value in today's purchasing power"}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={adjustInflation}
                    onClick={() => setAdjustInflation((v) => !v)}
                    className={`w-12 h-6 shrink-0 rounded-full transition-colors p-0.5 cursor-pointer ${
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
            )}
          </div>

          {/* Results + Chart Panel */}
          <div className="lg:col-span-7 space-y-6">
            {/* ── SIP / LUMP SUM / GOAL RESULTS ── */}
            {investmentCalc && (
              <>
                <div className="glass-card p-6 md:p-7 space-y-5">
                  {mode === 'goal' && (
                    <div className="p-4 rounded-2xl bg-primary/10 border border-primary/25 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">
                          Required Monthly SIP
                        </p>
                        <p className="text-xs text-white/60">
                          To reach {formatINR(goalTarget)} in {durationLabel}
                        </p>
                      </div>
                      <p className="text-2xl md:text-3xl font-extrabold font-display text-white tabular-nums">
                        {formatINR(investmentCalc.requiredMonthlySip)}
                        <span className="text-xs font-normal text-white/50">/mo</span>
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-white/50">
                        {adjustInflation ? 'Real Invested' : 'Total Invested'}
                      </p>
                      <p className="text-xl font-extrabold font-display text-white mt-1 tabular-nums">
                        {formatINR(investmentCalc.effectiveInvested)}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/20">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-400/80">
                        {adjustInflation ? 'Real Gains' : 'Est. Returns'}
                      </p>
                      <p
                        className={`text-xl font-extrabold font-display mt-1 tabular-nums ${
                          investmentCalc.effectiveReturns >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatINR(investmentCalc.effectiveReturns)}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300/90">
                        {adjustInflation ? "Today's Value" : 'Total Value'}
                      </p>
                      <p className="text-xl font-extrabold font-display text-amber-300 mt-1 tabular-nums">
                        {formatINR(investmentCalc.effectiveValue)}
                      </p>
                    </div>
                  </div>

                  <ProgressBar
                    leftPct={investmentCalc.investedPct}
                    leftLabel={`Invested (${investmentCalc.investedPct.toFixed(0)}%)`}
                    rightLabel={`Returns (${(100 - investmentCalc.investedPct).toFixed(0)}%)`}
                    leftColorClass="bg-primary"
                    rightColorClass="bg-emerald-400"
                  />
                </div>

                <ChartCard
                  title={
                    investmentCalc.isMonthlySchedule ? 'Month-by-Month Growth' : 'Year-by-Year Growth'
                  }
                  rightHint={
                    adjustInflation ? `Nominal: ${formatCompactINR(investmentCalc.totalValue)}` : undefined
                  }
                  mounted={chartMounted}
                >
                  <AreaChart
                    data={investmentCalc.schedule}
                    margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                  >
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
                    <YAxis
                      stroke="rgba(255,255,255,0.4)"
                      fontSize={11}
                      tickFormatter={formatCompactINR}
                      width={58}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(val: unknown, name: unknown) => [
                        formatINR(Number(val) || 0),
                        name === 'invested' || name === 'realInvested'
                          ? adjustInflation
                            ? 'Real Invested'
                            : 'Invested'
                          : adjustInflation
                          ? "Today's Value"
                          : 'Total Value',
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
                </ChartCard>

                <ScheduleToggleCard
                  title={`${investmentCalc.isMonthlySchedule ? 'Month-by-Month' : 'Year-by-Year'} Breakdown (${
                    investmentCalc.schedule.length
                  } ${investmentCalc.isMonthlySchedule ? 'months' : 'entries'})`}
                  isOpen={showSchedule}
                  onToggle={() => setShowSchedule((s) => !s)}
                >
                  <table className="w-full text-left text-xs">
                    <thead className="text-white/40 uppercase border-b border-white/10">
                      <tr>
                        <th className="py-2">{investmentCalc.isMonthlySchedule ? 'Month' : 'Period'}</th>
                        <th className="py-2 text-right">Invested</th>
                        <th className="py-2 text-right">Returns</th>
                        <th className="py-2 text-right">Total Value</th>
                        {adjustInflation && <th className="py-2 text-right">Real Value</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {investmentCalc.schedule.map((row) => (
                        <tr key={row.label} className="text-white/80">
                          <td className="py-2 font-semibold">{row.label}</td>
                          <td className="py-2 text-right tabular-nums">{formatINR(row.invested)}</td>
                          <td className="py-2 text-right text-emerald-400 tabular-nums">
                            {formatINR(row.returns)}
                          </td>
                          <td className="py-2 text-right font-semibold tabular-nums">
                            {formatINR(row.totalValue)}
                          </td>
                          {adjustInflation && (
                            <td className="py-2 text-right text-amber-300 tabular-nums">
                              {formatINR(row.realValue)}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScheduleToggleCard>
              </>
            )}

            {/* ── EMI & PREPAYMENT RESULTS ── */}
            {emiCalc && (
              <>
                <div className="glass-card p-6 md:p-7 space-y-5">
                  <div className="p-4 rounded-2xl bg-primary/10 border border-primary/25 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">
                        Monthly EMI
                      </p>
                      <p className="text-xs text-white/60">
                        {emiCalc.hasPrepayment
                          ? `Pays off in ${formatDurationText(emiCalc.actualMonths)} (vs ${formatDurationText(
                              emiCalc.totalMonths
                            )})`
                          : `For ${formatDurationText(emiCalc.totalMonths)} @ ${loanRate}% p.a.`}
                      </p>
                    </div>
                    <p className="text-2xl md:text-3xl font-extrabold font-display text-white tabular-nums">
                      {formatINR(emiCalc.emi)}
                      <span className="text-xs font-normal text-white/50">/mo</span>
                    </p>
                  </div>

                  {emiCalc.hasPrepayment && (
                    <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-400">
                          Prepayment Savings
                        </p>
                        <p className="text-xs text-emerald-100/75 mt-0.5">
                          {emiCalc.monthsSaved > 0
                            ? `${formatDurationText(emiCalc.monthsSaved)} faster payoff`
                            : 'Reduced total interest outgo'}
                        </p>
                      </div>
                      <p className="text-xl font-extrabold font-display text-emerald-300 tabular-nums">
                        {formatINR(emiCalc.interestSaved)} saved
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-white/50">
                        Loan Principal
                      </p>
                      <p className="text-xl font-extrabold font-display text-white mt-1 tabular-nums">
                        {formatINR(emiCalc.principal)}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-rose-500/5 border border-rose-500/20">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-rose-300/80">
                        Total Interest
                      </p>
                      <p className="text-xl font-extrabold font-display text-rose-300 mt-1 tabular-nums">
                        {formatINR(emiCalc.totalInterest)}
                      </p>
                      {emiCalc.hasPrepayment && emiCalc.interestSaved > 0 && (
                        <p className="text-[10px] text-white/35 line-through mt-0.5 tabular-nums">
                          {formatINR(emiCalc.baselineInterest)}
                        </p>
                      )}
                    </div>
                    <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300/90">
                        Total Payable
                      </p>
                      <p className="text-xl font-extrabold font-display text-amber-300 mt-1 tabular-nums">
                        {formatINR(emiCalc.totalPayable)}
                      </p>
                    </div>
                  </div>

                  <ProgressBar
                    leftPct={emiCalc.principalPct}
                    leftLabel={`Principal (${emiCalc.principalPct.toFixed(0)}%)`}
                    rightLabel={`Interest (${(100 - emiCalc.principalPct).toFixed(0)}%)`}
                    leftColorClass="bg-primary"
                    rightColorClass="bg-rose-400"
                  />
                </div>

                <ChartCard
                  title="Remaining Loan Balance"
                  rightHint={emiCalc.hasPrepayment ? 'Dashed: without prepay' : undefined}
                  mounted={chartMounted}
                >
                  <AreaChart data={emiCalc.schedule} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="emiBalGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#84adff" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#84adff" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="label" stroke="rgba(255,255,255,0.4)" fontSize={11} />
                    <YAxis
                      stroke="rgba(255,255,255,0.4)"
                      fontSize={11}
                      tickFormatter={formatCompactINR}
                      width={58}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(val: unknown, name: unknown) => [
                        formatINR(Number(val) || 0),
                        name === 'baselineBalance' ? 'Without Prepayment' : 'Remaining Balance',
                      ]}
                    />
                    {emiCalc.hasPrepayment && (
                      <Area
                        type="monotone"
                        dataKey="baselineBalance"
                        stroke="#fb7185"
                        strokeWidth={1.5}
                        strokeDasharray="4 4"
                        fillOpacity={0}
                      />
                    )}
                    <Area
                      type="monotone"
                      dataKey="balance"
                      stroke="#84adff"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#emiBalGrad)"
                    />
                  </AreaChart>
                </ChartCard>

                <ScheduleToggleCard
                  title={`Amortization Schedule (${emiCalc.schedule.length} ${
                    emiCalc.isMonthlySchedule ? 'months' : 'entries'
                  })`}
                  isOpen={showSchedule}
                  onToggle={() => setShowSchedule((s) => !s)}
                >
                  <table className="w-full text-left text-xs">
                    <thead className="text-white/40 uppercase border-b border-white/10">
                      <tr>
                        <th className="py-2">Period</th>
                        <th className="py-2 text-right">Principal</th>
                        <th className="py-2 text-right">Interest</th>
                        {emiCalc.hasPrepayment && <th className="py-2 text-right">Prepaid</th>}
                        <th className="py-2 text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {emiCalc.schedule.map((row) => (
                        <tr key={row.label} className="text-white/80">
                          <td className="py-2 font-semibold">{row.label}</td>
                          <td className="py-2 text-right tabular-nums">{formatINR(row.principalPaid)}</td>
                          <td className="py-2 text-right text-rose-300 tabular-nums">
                            {formatINR(row.interestPaid)}
                          </td>
                          {emiCalc.hasPrepayment && (
                            <td className="py-2 text-right text-emerald-400 tabular-nums">
                              {formatINR(row.prepaid)}
                            </td>
                          )}
                          <td className="py-2 text-right font-semibold tabular-nums">
                            {formatINR(row.balance)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScheduleToggleCard>
              </>
            )}

            {/* ── SWP RESULTS ── */}
            {swpCalc && (
              <>
                <div className="glass-card p-6 md:p-7 space-y-5">
                  <div
                    className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                      swpCalc.depletedMonth
                        ? 'bg-rose-500/10 border-rose-500/25'
                        : 'bg-emerald-500/10 border-emerald-500/25'
                    }`}
                  >
                    <div>
                      <p
                        className={`text-[10px] font-black uppercase tracking-[0.2em] ${
                          swpCalc.depletedMonth ? 'text-rose-300' : 'text-emerald-400'
                        }`}
                      >
                        {swpCalc.depletedMonth ? 'Corpus Depletes Early' : 'Corpus Sustained'}
                      </p>
                      <p className="text-xs text-white/70 mt-0.5">
                        {swpCalc.depletedMonth
                          ? `Lasts ${formatDurationText(swpCalc.depletedMonth)} (${
                              swpCalc.depletedMonth
                            } months)`
                          : `Lasts the full ${durationLabel} with ${formatINR(
                              swpCalc.closingBalance
                            )} remaining`}
                      </p>
                    </div>
                    <p
                      className={`text-xl md:text-2xl font-extrabold font-display tabular-nums ${
                        swpCalc.depletedMonth ? 'text-rose-300' : 'text-emerald-300'
                      }`}
                    >
                      {swpCalc.depletedMonth
                        ? formatDurationText(swpCalc.depletedMonth)
                        : formatINR(swpCalc.closingBalance)}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-white/50">
                        Starting Corpus
                      </p>
                      <p className="text-xl font-extrabold font-display text-white mt-1 tabular-nums">
                        {formatINR(swpCalc.startingCorpus)}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-primary/5 border border-primary/20">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-primary/80">
                        Total Withdrawn
                      </p>
                      <p className="text-xl font-extrabold font-display text-primary mt-1 tabular-nums">
                        {formatINR(swpCalc.totalWithdrawn)}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/20">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-400/80">
                        Closing Balance
                      </p>
                      <p className="text-xl font-extrabold font-display text-emerald-300 mt-1 tabular-nums">
                        {formatINR(swpCalc.closingBalance)}
                      </p>
                    </div>
                  </div>
                </div>

                <ChartCard title="Corpus Balance vs. Cumulative Withdrawn" mounted={chartMounted}>
                  <AreaChart data={swpCalc.schedule} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="swpBalGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#00fd7e" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#00fd7e" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="swpWithdrawnGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#84adff" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#84adff" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="label" stroke="rgba(255,255,255,0.4)" fontSize={11} />
                    <YAxis
                      stroke="rgba(255,255,255,0.4)"
                      fontSize={11}
                      tickFormatter={formatCompactINR}
                      width={58}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(val: unknown, name: unknown) => [
                        formatINR(Number(val) || 0),
                        name === 'cumulativeWithdrawn' ? 'Total Withdrawn' : 'Corpus Balance',
                      ]}
                    />
                    <Area
                      type="monotone"
                      dataKey="balance"
                      stroke="#00fd7e"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#swpBalGrad)"
                    />
                    <Area
                      type="monotone"
                      dataKey="cumulativeWithdrawn"
                      stroke="#84adff"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#swpWithdrawnGrad)"
                    />
                  </AreaChart>
                </ChartCard>

                <ScheduleToggleCard
                  title={`Withdrawal Breakdown (${swpCalc.schedule.length} ${
                    swpCalc.isMonthlySchedule ? 'months' : 'entries'
                  })`}
                  isOpen={showSchedule}
                  onToggle={() => setShowSchedule((s) => !s)}
                >
                  <table className="w-full text-left text-xs">
                    <thead className="text-white/40 uppercase border-b border-white/10">
                      <tr>
                        <th className="py-2">Period</th>
                        <th className="py-2 text-right">Withdrawn</th>
                        <th className="py-2 text-right">Cumulative</th>
                        <th className="py-2 text-right">Closing Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {swpCalc.schedule.map((row) => (
                        <tr key={row.label} className="text-white/80">
                          <td className="py-2 font-semibold">{row.label}</td>
                          <td className="py-2 text-right text-primary tabular-nums">
                            {formatINR(row.withdrawn)}
                          </td>
                          <td className="py-2 text-right tabular-nums">
                            {formatINR(row.cumulativeWithdrawn)}
                          </td>
                          <td className="py-2 text-right font-semibold text-emerald-300 tabular-nums">
                            {formatINR(row.balance)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScheduleToggleCard>
              </>
            )}

            {/* ── CAGR RESULTS ── */}
            {cagrCalc && (
              <>
                <div className="glass-card p-6 md:p-7 space-y-5">
                  <div
                    className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                      cagrCalc.cagrPct >= 0
                        ? 'bg-emerald-500/10 border-emerald-500/25'
                        : 'bg-rose-500/10 border-rose-500/25'
                    }`}
                  >
                    <div>
                      <p
                        className={`text-[10px] font-black uppercase tracking-[0.2em] ${
                          cagrCalc.cagrPct >= 0 ? 'text-emerald-400' : 'text-rose-300'
                        }`}
                      >
                        Annualized Return (CAGR)
                      </p>
                      <p className="text-xs text-white/60">Over {durationLabel}</p>
                    </div>
                    <p
                      className={`text-2xl md:text-3xl font-extrabold font-display tabular-nums ${
                        cagrCalc.cagrPct >= 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {cagrCalc.cagrPct >= 0 ? '+' : ''}
                      {cagrCalc.cagrPct.toFixed(2)}%
                      <span className="text-xs font-normal text-white/50"> p.a.</span>
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-white/50">
                        Absolute Return
                      </p>
                      <p
                        className={`text-xl font-extrabold font-display mt-1 tabular-nums ${
                          cagrCalc.absoluteGain >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {cagrCalc.absoluteGain >= 0 ? '+' : ''}
                        {formatINR(cagrCalc.absoluteGain)}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-primary/5 border border-primary/20">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-primary/80">
                        Absolute Gain %
                      </p>
                      <p className="text-xl font-extrabold font-display text-white mt-1 tabular-nums">
                        {cagrCalc.absoluteGainPct >= 0 ? '+' : ''}
                        {cagrCalc.absoluteGainPct.toFixed(1)}%
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300/90">
                        Multiplier
                      </p>
                      <p className="text-xl font-extrabold font-display text-amber-300 mt-1 tabular-nums">
                        {cagrCalc.multiplier.toFixed(2)}x
                      </p>
                    </div>
                  </div>
                </div>

                <ChartCard title="Compounded Growth Curve" mounted={chartMounted}>
                  <AreaChart data={cagrCalc.schedule} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="cagrGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#00fd7e" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#00fd7e" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="label" stroke="rgba(255,255,255,0.4)" fontSize={11} />
                    <YAxis
                      stroke="rgba(255,255,255,0.4)"
                      fontSize={11}
                      tickFormatter={formatCompactINR}
                      width={58}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(val: unknown, name: unknown) => [
                        formatINR(Number(val) || 0),
                        name === 'initial' ? 'Initial Cost' : 'Compounded Value',
                      ]}
                    />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke="#00fd7e"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#cagrGrad)"
                    />
                    <Area
                      type="monotone"
                      dataKey="initial"
                      stroke="#84adff"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      fillOpacity={0}
                    />
                  </AreaChart>
                </ChartCard>

                <ScheduleToggleCard
                  title={`Trajectory Breakdown (${cagrCalc.schedule.length} ${
                    cagrCalc.isMonthlySchedule ? 'months' : 'entries'
                  })`}
                  isOpen={showSchedule}
                  onToggle={() => setShowSchedule((s) => !s)}
                >
                  <table className="w-full text-left text-xs">
                    <thead className="text-white/40 uppercase border-b border-white/10">
                      <tr>
                        <th className="py-2">Period</th>
                        <th className="py-2 text-right">Initial</th>
                        <th className="py-2 text-right">Value</th>
                        <th className="py-2 text-right">Gain</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {cagrCalc.schedule.map((row) => (
                        <tr key={row.label} className="text-white/80">
                          <td className="py-2 font-semibold">{row.label}</td>
                          <td className="py-2 text-right tabular-nums">{formatINR(row.initial)}</td>
                          <td className="py-2 text-right font-semibold tabular-nums">
                            {formatINR(row.value)}
                          </td>
                          <td
                            className={`py-2 text-right tabular-nums ${
                              row.value - row.initial >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {formatINR(row.value - row.initial)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScheduleToggleCard>
              </>
            )}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}

const TOOLTIP_STYLE = {
  backgroundColor: '#131313',
  border: '1px solid rgba(255,255,255,0.12)',
  borderRadius: '12px',
  fontSize: '12px',
};

function ProgressBar({
  leftPct,
  leftLabel,
  rightLabel,
  leftColorClass,
  rightColorClass,
}: {
  leftPct: number;
  leftLabel: string;
  rightLabel: string;
  leftColorClass: string;
  rightColorClass: string;
}) {
  return (
    <div className="space-y-2">
      <div className="h-3 w-full rounded-full bg-white/5 overflow-hidden flex">
        <div
          className={`h-full transition-all duration-500 ${leftColorClass}`}
          style={{ width: `${leftPct}%` }}
        />
        <div
          className={`h-full transition-all duration-500 ${rightColorClass}`}
          style={{ width: `${100 - leftPct}%` }}
        />
      </div>
      <div className="flex justify-between text-[11px] text-white/50">
        <span className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full inline-block ${leftColorClass}`} />
          {leftLabel}
        </span>
        <span className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full inline-block ${rightColorClass}`} />
          {rightLabel}
        </span>
      </div>
    </div>
  );
}

function ChartCard({
  title,
  rightHint,
  mounted,
  children,
}: {
  title: string;
  rightHint?: string;
  mounted: boolean;
  children: React.ReactElement;
}) {
  return (
    <div className="glass-card p-6 md:p-7">
      <div className="flex items-center justify-between mb-4 gap-2">
        <h2 className="text-sm font-black uppercase tracking-[0.15em] text-white/80">{title}</h2>
        {rightHint && <span className="text-[11px] text-amber-300/80">{rightHint}</span>}
      </div>
      <div className="h-64 w-full">
        {mounted ? (
          <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={256}>
            {children}
          </ResponsiveContainer>
        ) : (
          <div className="h-full w-full rounded-2xl bg-white/[0.02] animate-pulse" />
        )}
      </div>
    </div>
  );
}

function ScheduleToggleCard({
  title,
  isOpen,
  onToggle,
  children,
}: {
  title: string;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="glass-card overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center justify-between px-6 py-4 text-xs font-black uppercase tracking-[0.15em] text-white/70 hover:text-white transition-colors cursor-pointer"
      >
        <span>{title}</span>
        {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>
      {isOpen && <div className="px-6 pb-5 max-h-72 overflow-y-auto">{children}</div>}
    </div>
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
  headerAction?: React.ReactNode;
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
  headerAction,
  onChange,
}: SliderFieldProps) {
  const [inputStr, setInputStr] = useState(String(value));
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setInputStr(String(value));
    }
  }, [value, isFocused]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <label className="text-xs font-bold uppercase tracking-wider text-white/70">{label}</label>
          {headerAction}
        </div>
        <div className="flex items-center gap-1 bg-black/40 border border-white/10 rounded-xl px-3 py-1.5 focus-within:border-primary/50">
          {prefix && <span className="text-xs text-white/40">{prefix}</span>}
          <input
            type="number"
            value={inputStr}
            min={0}
            step="any"
            onFocus={() => setIsFocused(true)}
            onChange={(e) => {
              const raw = e.target.value;
              setInputStr(raw);
              if (raw === '') return;
              const parsed = Number(raw);
              if (Number.isFinite(parsed) && parsed >= 0) {
                onChange(parsed);
              }
            }}
            onBlur={() => {
              setIsFocused(false);
              const parsed = Number(inputStr);
              const settled = inputStr.trim() === '' || !Number.isFinite(parsed) || parsed < 0 ? min : parsed;
              onChange(settled);
              setInputStr(String(settled));
            }}
            className="w-24 bg-transparent text-right text-sm font-bold text-white outline-none tabular-nums"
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
