export type CalcMode = "sip" | "lumpsum" | "goal" | "emi" | "swp" | "cagr";
export type TimeUnit = "years" | "months";

export interface InvestmentScheduleRow {
  period: number;
  label: string;
  invested: number;
  realInvested: number;
  returns: number;
  totalValue: number;
  realValue: number;
}

export interface InvestmentProjectionResult {
  schedule: InvestmentScheduleRow[];
  isMonthlySchedule: boolean;
  totalInvested: number;
  effectiveInvested: number;
  totalValue: number;
  realValue: number;
  estimatedReturns: number;
  effectiveValue: number;
  effectiveReturns: number;
  investedPct: number;
  requiredMonthlySip: number;
}

/** Formats an amount in full Indian Rupee grouping (e.g. ₹12,34,567). */
export function formatINR(amount: number): string {
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? "-" : "";
  const digits = Math.abs(rounded).toString();
  if (digits.length <= 3) return `${sign}₹${digits}`;
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${sign}₹${rest},${lastThree}`;
}

/** Formats an amount in compact INR notation matching the web calculator. */
export function formatCompactINR(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(1)}L`;
  if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(0)}k`;
  return `${sign}₹${Math.round(abs)}`;
}

export function getTotalMonths(duration: number, timeUnit: TimeUnit): number {
  const raw = timeUnit === "months" ? duration || 1 : (duration || 1) * 12;
  return Math.max(1, Math.min(600, Math.round(raw)));
}

export function formatDurationText(totalMonths: number): string {
  const yrs = Math.floor(totalMonths / 12);
  const mos = totalMonths % 12;
  if (yrs > 0 && mos > 0) return `${yrs} yr${yrs > 1 ? "s" : ""} ${mos} mo${mos > 1 ? "s" : ""}`;
  if (yrs > 0) return `${yrs} yr${yrs > 1 ? "s" : ""}`;
  return `${mos} mo${mos > 1 ? "s" : ""}`;
}

export function timeUnitIsMonthly(timeUnit: TimeUnit, totalMonths: number): boolean {
  return timeUnit === "months" && totalMonths <= 36;
}

export interface CalculatorInputSnapshot {
  timeUnit: TimeUnit;
  duration: number;
  adjustInflation: boolean;
  inflationRate: number;
  monthlySip: number;
  sipInitialCorpus: number;
  lumpSum: number;
  goalTarget: number;
  expectedReturnRate: number;
  stepUpRate: number;
  loanAmount: number;
  loanRate: number;
  extraMonthlyEmi: number;
  annualPrepayment: number;
  swpCorpus: number;
  swpWithdrawal: number;
  cagrInitial: number;
  cagrFinal: number;
}

export interface CalculatorDetailItem {
  label: string;
  value: string;
}

export interface SavedCalculatorScenario {
  id: string;
  name: string;
  mode: CalcMode;
  headlineLabel: string;
  headlineValue: string;
  inputs: CalculatorInputSnapshot;
  details: CalculatorDetailItem[];
  createdAt: number;
  updatedAt: number;
}

/** Generates a sensible fallback scenario name when the user leaves the name blank. */
export function buildDefaultScenarioName(mode: CalcMode, inputs: CalculatorInputSnapshot): string {
  const horizon = formatDurationText(getTotalMonths(inputs.duration, inputs.timeUnit));
  switch (mode) {
    case "sip":
      return `SIP · ${formatCompactINR(inputs.monthlySip)}/mo · ${horizon}`;
    case "lumpsum":
      return `Lump Sum · ${formatCompactINR(inputs.lumpSum)} · ${horizon}`;
    case "goal":
      return `Goal · ${formatCompactINR(inputs.goalTarget)} · ${horizon}`;
    case "emi":
      return `Loan · ${formatCompactINR(inputs.loanAmount)} @ ${inputs.loanRate}%`;
    case "swp":
      return `SWP · ${formatCompactINR(inputs.swpWithdrawal)}/mo · ${horizon}`;
    case "cagr":
      return `CAGR · ${formatCompactINR(inputs.cagrInitial)} → ${formatCompactINR(inputs.cagrFinal)}`;
  }
}

/** Builds complete saved summary and input/output detail rows for any calculator mode. */
export function buildCalculatorSummary(
  mode: CalcMode,
  inputs: CalculatorInputSnapshot
): {
  headlineLabel: string;
  headlineValue: string;
  details: CalculatorDetailItem[];
} {
  const horizon = formatDurationText(getTotalMonths(inputs.duration, inputs.timeUnit));

  if (mode === "sip" || mode === "lumpsum" || mode === "goal") {
    const res = calculateInvestmentProjection({
      mode,
      monthlySip: inputs.monthlySip,
      lumpSum: mode === "sip" ? inputs.sipInitialCorpus : inputs.lumpSum,
      goalTarget: inputs.goalTarget,
      expectedReturnRate: inputs.expectedReturnRate,
      duration: inputs.duration,
      timeUnit: inputs.timeUnit,
      stepUpRate: inputs.stepUpRate,
      adjustInflation: inputs.adjustInflation,
      inflationRate: inputs.inflationRate,
    });

    const details: CalculatorDetailItem[] = [];
    if (mode === "sip") {
      details.push({ label: "Monthly SIP", value: `${formatINR(inputs.monthlySip)}/mo` });
      if (inputs.sipInitialCorpus > 0) {
        details.push({ label: "Initial Corpus", value: formatINR(inputs.sipInitialCorpus) });
      }
      if (inputs.stepUpRate > 0) {
        details.push({ label: "Annual Step-Up", value: `${inputs.stepUpRate}%` });
      }
    } else if (mode === "lumpsum") {
      details.push({ label: "Investment", value: formatINR(inputs.lumpSum) });
    } else {
      details.push({
        label: inputs.adjustInflation ? "Target (Today's Val)" : "Target Corpus",
        value: formatINR(inputs.goalTarget),
      });
      if (inputs.lumpSum > 0) {
        details.push({ label: "Initial Lump Sum", value: formatINR(inputs.lumpSum) });
      }
      details.push({ label: "Required Monthly SIP", value: `${formatINR(res.requiredMonthlySip)}/mo` });
    }

    details.push(
      { label: "Expected Return", value: `${inputs.expectedReturnRate}% p.a.` },
      { label: "Time Horizon", value: horizon },
      {
        label: inputs.adjustInflation ? "Real Invested" : "Total Invested",
        value: formatINR(res.effectiveInvested),
      },
      {
        label: inputs.adjustInflation ? "Real Gains" : "Est. Returns",
        value: formatINR(res.effectiveReturns),
      },
      {
        label: inputs.adjustInflation ? "Today's Value" : "Total Value",
        value: formatINR(res.effectiveValue),
      }
    );

    if (inputs.adjustInflation) {
      details.push(
        { label: "Inflation Rate", value: `${inputs.inflationRate}% p.a.` },
        { label: "Nominal Value", value: formatINR(res.totalValue) }
      );
    }

    return {
      headlineLabel:
        mode === "goal"
          ? "Required Monthly SIP"
          : inputs.adjustInflation
          ? "Today's Value"
          : "Projected Value",
      headlineValue:
        mode === "goal"
          ? `${formatINR(res.requiredMonthlySip)}/mo`
          : formatINR(res.effectiveValue),
      details,
    };
  }

  if (mode === "emi") {
    const res = calculateEmiPrepayment({
      loanAmount: inputs.loanAmount,
      interestRate: inputs.loanRate,
      duration: inputs.duration,
      timeUnit: inputs.timeUnit,
      extraMonthly: inputs.extraMonthlyEmi,
      annualPrepayment: inputs.annualPrepayment,
    });
    const details: CalculatorDetailItem[] = [
      { label: "Loan Amount", value: formatINR(res.principal) },
      { label: "Interest Rate", value: `${inputs.loanRate}% p.a.` },
      { label: "Original Tenure", value: horizon },
      { label: "Monthly EMI", value: `${formatINR(res.emi)}/mo` },
      { label: "Total Interest", value: formatINR(res.totalInterest) },
      { label: "Total Payable", value: formatINR(res.totalPayable) },
    ];
    if (res.hasPrepayment) {
      if (inputs.extraMonthlyEmi > 0) {
        details.push({ label: "Extra Monthly", value: `${formatINR(inputs.extraMonthlyEmi)}/mo` });
      }
      if (inputs.annualPrepayment > 0) {
        details.push({ label: "Annual Prepay", value: formatINR(inputs.annualPrepayment) });
      }
      details.push(
        { label: "Actual Payoff", value: formatDurationText(res.actualMonths) },
        { label: "Interest Saved", value: formatINR(res.interestSaved) }
      );
    }
    return {
      headlineLabel: "Monthly EMI",
      headlineValue: `${formatINR(res.emi)}/mo`,
      details,
    };
  }

  if (mode === "swp") {
    const res = calculateSwpProjection({
      corpus: inputs.swpCorpus,
      monthlyWithdrawal: inputs.swpWithdrawal,
      expectedReturnRate: inputs.expectedReturnRate,
      duration: inputs.duration,
      timeUnit: inputs.timeUnit,
      adjustInflation: inputs.adjustInflation,
      inflationRate: inputs.inflationRate,
    });
    const details: CalculatorDetailItem[] = [
      { label: "Starting Corpus", value: formatINR(res.startingCorpus) },
      { label: "Monthly Withdrawal", value: `${formatINR(inputs.swpWithdrawal)}/mo` },
      { label: "Expected Return", value: `${inputs.expectedReturnRate}% p.a.` },
      { label: "Time Horizon", value: horizon },
      { label: "Total Withdrawn", value: formatINR(res.totalWithdrawn) },
      { label: "Closing Balance", value: formatINR(res.closingBalance) },
      {
        label: "Status",
        value: res.depletedMonth
          ? `Depletes in ${formatDurationText(res.depletedMonth)}`
          : "Sustained full horizon",
      },
    ];
    if (inputs.adjustInflation) {
      details.push({ label: "Inflation Step-Up", value: `${inputs.inflationRate}% p.a.` });
    }
    return {
      headlineLabel: res.depletedMonth ? "Corpus Depletes" : "Closing Balance",
      headlineValue: res.depletedMonth
        ? formatDurationText(res.depletedMonth)
        : formatINR(res.closingBalance),
      details,
    };
  }

  const res = calculateCagrProjection({
    initialValue: inputs.cagrInitial,
    finalValue: inputs.cagrFinal,
    duration: inputs.duration,
    timeUnit: inputs.timeUnit,
  });
  return {
    headlineLabel: "CAGR",
    headlineValue: `${res.cagrPct >= 0 ? "+" : ""}${res.cagrPct.toFixed(2)}% p.a.`,
    details: [
      { label: "Initial Value", value: formatINR(res.initialValue) },
      { label: "Final Value", value: formatINR(res.finalValue) },
      { label: "Time Horizon", value: horizon },
      {
        label: "Absolute Return",
        value: `${res.absoluteGain >= 0 ? "+" : ""}${formatINR(res.absoluteGain)}`,
      },
      {
        label: "Gain %",
        value: `${res.absoluteGainPct >= 0 ? "+" : ""}${res.absoluteGainPct.toFixed(1)}%`,
      },
      { label: "Multiplier", value: `${res.multiplier.toFixed(2)}x` },
    ],
  };
}

export function calculateInvestmentProjection(params: {
  mode: "sip" | "lumpsum" | "goal";
  monthlySip: number;
  lumpSum: number;
  goalTarget: number;
  expectedReturnRate: number;
  duration: number;
  timeUnit: TimeUnit;
  stepUpRate: number;
  adjustInflation: boolean;
  inflationRate: number;
}): InvestmentProjectionResult {
  const {
    mode,
    monthlySip,
    lumpSum,
    goalTarget,
    expectedReturnRate,
    duration,
    timeUnit,
    stepUpRate,
    adjustInflation,
    inflationRate,
  } = params;

  const totalMonths = getTotalMonths(duration, timeUnit);
  const totalYearsFrac = totalMonths / 12;
  const annualRate = Math.max(0, expectedReturnRate || 0) / 100;
  const monthlyRate = annualRate / 12;
  const annualStepUp = Math.max(0, stepUpRate || 0) / 100;
  const annualInflation = Math.max(0, inflationRate || 0) / 100;
  const safeGoalTarget = Math.max(0, goalTarget || 0);
  const safeLumpSum = Math.max(0, lumpSum || 0);

  let requiredMonthlySip = 0;
  if (mode === "goal") {
    const n = totalMonths;
    const targetNominal = adjustInflation
      ? safeGoalTarget * Math.pow(1 + annualInflation, totalYearsFrac)
      : safeGoalTarget;
    const lumpFuture = safeLumpSum * Math.pow(1 + monthlyRate, n);
    const remainingTarget = Math.max(0, targetNominal - lumpFuture);
    if (monthlyRate === 0) {
      requiredMonthlySip = remainingTarget / n;
    } else {
      requiredMonthlySip =
        remainingTarget / (((Math.pow(1 + monthlyRate, n) - 1) / monthlyRate) * (1 + monthlyRate));
    }
  }

  const activeMonthlySip =
    mode === "lumpsum" ? 0 : mode === "goal" ? requiredMonthlySip : Math.max(0, monthlySip || 0);
  const activeLumpSum = safeLumpSum;
  const activeStepUp = mode === "sip" ? annualStepUp : 0;

  const isMonthlySchedule = timeUnitIsMonthly(timeUnit, totalMonths);
  let balance = activeLumpSum;
  let totalInvested = activeLumpSum;
  let totalRealInvested = activeLumpSum;
  let currentMonthly = activeMonthlySip;
  const schedule: InvestmentScheduleRow[] = [];

  for (let m = 1; m <= totalMonths; m++) {
    if (mode === "lumpsum") {
      balance = activeLumpSum * Math.pow(1 + annualRate, m / 12);
    } else {
      if (m > 1 && (m - 1) % 12 === 0) {
        currentMonthly *= 1 + activeStepUp;
      }
      balance = (balance + currentMonthly) * (1 + monthlyRate);
      totalInvested += currentMonthly;
      totalRealInvested += currentMonthly / Math.pow(1 + annualInflation, (m - 1) / 12);
    }

    if (isMonthlySchedule || m % 12 === 0 || m === totalMonths) {
      const returns = Math.max(0, balance - totalInvested);
      const realValue = balance / Math.pow(1 + annualInflation, m / 12);
      const label = isMonthlySchedule ? `Mo ${m}` : m % 12 === 0 ? `Yr ${m / 12}` : `Mo ${m}`;
      schedule.push({
        period: isMonthlySchedule ? m : m % 12 === 0 ? m / 12 : m,
        label,
        invested: Math.round(totalInvested),
        realInvested: Math.round(totalRealInvested),
        returns: Math.round(returns),
        totalValue: Math.round(balance),
        realValue: Math.round(realValue),
      });
    }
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
    isMonthlySchedule,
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
}

export interface EmiScheduleRow {
  label: string;
  principalPaid: number;
  interestPaid: number;
  prepaid: number;
  balance: number;
  baselineBalance: number;
}

export interface EmiProjectionResult {
  emi: number;
  principal: number;
  baselineInterest: number;
  baselineTotalPayable: number;
  totalInterest: number;
  totalPayable: number;
  interestSaved: number;
  monthsSaved: number;
  actualMonths: number;
  totalMonths: number;
  hasPrepayment: boolean;
  principalPct: number;
  isMonthlySchedule: boolean;
  schedule: EmiScheduleRow[];
}

export function calculateEmiPrepayment(params: {
  loanAmount: number;
  interestRate: number;
  duration: number;
  timeUnit: TimeUnit;
  extraMonthly: number;
  annualPrepayment: number;
}): EmiProjectionResult {
  const principal = Math.max(0, params.loanAmount || 0);
  const annualRate = Math.max(0, params.interestRate || 0) / 100;
  const monthlyRate = annualRate / 12;
  const totalMonths = getTotalMonths(params.duration, params.timeUnit);
  const extraMonthly = Math.max(0, params.extraMonthly || 0);
  const annualPrepayment = Math.max(0, params.annualPrepayment || 0);
  const hasPrepayment = extraMonthly > 0 || annualPrepayment > 0;

  let emi = 0;
  if (principal > 0) {
    if (monthlyRate === 0) {
      emi = principal / totalMonths;
    } else {
      const factor = Math.pow(1 + monthlyRate, totalMonths);
      emi = (principal * monthlyRate * factor) / (factor - 1);
    }
  }

  let baseBal = principal;
  let baselineInterest = 0;
  const baselineMonthlyBalances: number[] = [];
  for (let m = 1; m <= totalMonths; m++) {
    const interest = baseBal * monthlyRate;
    const paidPrincipal = Math.min(baseBal, Math.max(0, emi - interest));
    baseBal = Math.max(0, baseBal - paidPrincipal);
    baselineInterest += interest;
    baselineMonthlyBalances.push(baseBal);
  }

  let bal = principal;
  let totalInterest = 0;
  let actualMonths = principal > 0 ? 0 : totalMonths;
  let periodPrincipal = 0;
  let periodInterest = 0;
  let periodPrepaid = 0;
  const isMonthlySchedule = timeUnitIsMonthly(params.timeUnit, totalMonths);
  const schedule: EmiScheduleRow[] = [];

  for (let m = 1; m <= totalMonths; m++) {
    if (bal > 0.01) {
      actualMonths = m;
      const interest = bal * monthlyRate;
      const scheduledPrincipal = Math.min(bal, Math.max(0, emi - interest));
      const balAfterEmi = bal - scheduledPrincipal;
      const extraThisMonth = Math.min(
        balAfterEmi,
        extraMonthly + (m % 12 === 0 ? annualPrepayment : 0)
      );
      bal = Math.max(0, balAfterEmi - extraThisMonth);
      totalInterest += interest;
      periodPrincipal += scheduledPrincipal;
      periodInterest += interest;
      periodPrepaid += extraThisMonth;
    }

    const shouldEmit = isMonthlySchedule || m % 12 === 0 || m === totalMonths;
    if (shouldEmit) {
      const label = isMonthlySchedule ? `Mo ${m}` : m % 12 === 0 ? `Yr ${m / 12}` : `Mo ${m}`;
      schedule.push({
        label,
        principalPaid: Math.round(periodPrincipal),
        interestPaid: Math.round(periodInterest),
        prepaid: Math.round(periodPrepaid),
        balance: Math.round(bal),
        baselineBalance: Math.round(baselineMonthlyBalances[m - 1] ?? 0),
      });
      periodPrincipal = 0;
      periodInterest = 0;
      periodPrepaid = 0;
    }
  }

  const totalPayable = principal + totalInterest;
  const baselineTotalPayable = principal + baselineInterest;
  const interestSaved = Math.max(0, baselineInterest - totalInterest);
  const monthsSaved = Math.max(0, totalMonths - actualMonths);
  const principalPct = totalPayable > 0 ? (principal / totalPayable) * 100 : 100;

  return {
    emi,
    principal,
    baselineInterest,
    baselineTotalPayable,
    totalInterest,
    totalPayable,
    interestSaved,
    monthsSaved,
    actualMonths,
    totalMonths,
    hasPrepayment,
    principalPct: Math.min(100, Math.max(0, principalPct)),
    isMonthlySchedule,
    schedule,
  };
}

export interface SwpScheduleRow {
  label: string;
  withdrawn: number;
  cumulativeWithdrawn: number;
  balance: number;
}

export interface SwpProjectionResult {
  startingCorpus: number;
  totalWithdrawn: number;
  closingBalance: number;
  totalReturns: number;
  depletedMonth: number | null;
  totalMonths: number;
  isMonthlySchedule: boolean;
  schedule: SwpScheduleRow[];
}

export function calculateSwpProjection(params: {
  corpus: number;
  monthlyWithdrawal: number;
  expectedReturnRate: number;
  duration: number;
  timeUnit: TimeUnit;
  adjustInflation: boolean;
  inflationRate: number;
}): SwpProjectionResult {
  const startingCorpus = Math.max(0, params.corpus || 0);
  const annualRate = Math.max(0, params.expectedReturnRate || 0) / 100;
  const monthlyRate = annualRate / 12;
  const totalMonths = getTotalMonths(params.duration, params.timeUnit);
  const annualInflation = Math.max(0, params.inflationRate || 0) / 100;

  let bal = startingCorpus;
  let currentWithdrawal = Math.max(0, params.monthlyWithdrawal || 0);
  let totalWithdrawn = 0;
  let totalReturns = 0;
  let periodWithdrawn = 0;
  let depletedMonth: number | null = null;
  const isMonthlySchedule = timeUnitIsMonthly(params.timeUnit, totalMonths);
  const schedule: SwpScheduleRow[] = [];

  for (let m = 1; m <= totalMonths; m++) {
    if (m > 1 && (m - 1) % 12 === 0 && params.adjustInflation) {
      currentWithdrawal *= 1 + annualInflation;
    }

    const interest = bal * monthlyRate;
    const balWithReturn = bal + interest;
    const actualOut = Math.min(balWithReturn, currentWithdrawal);
    bal = Math.max(0, balWithReturn - actualOut);

    totalReturns += interest;
    totalWithdrawn += actualOut;
    periodWithdrawn += actualOut;

    if (depletedMonth === null && bal <= 0.01 && actualOut < currentWithdrawal) {
      depletedMonth = m;
    } else if (depletedMonth === null && bal <= 0.01 && currentWithdrawal > 0) {
      depletedMonth = m;
    }

    if (isMonthlySchedule || m % 12 === 0 || m === totalMonths) {
      const label = isMonthlySchedule ? `Mo ${m}` : m % 12 === 0 ? `Yr ${m / 12}` : `Mo ${m}`;
      schedule.push({
        label,
        withdrawn: Math.round(periodWithdrawn),
        cumulativeWithdrawn: Math.round(totalWithdrawn),
        balance: Math.round(bal),
      });
      periodWithdrawn = 0;
    }
  }

  return {
    startingCorpus,
    totalWithdrawn: Math.round(totalWithdrawn),
    closingBalance: Math.round(bal),
    totalReturns: Math.round(totalReturns),
    depletedMonth,
    totalMonths,
    isMonthlySchedule,
    schedule,
  };
}

export interface CagrProjectionResult {
  initialValue: number;
  finalValue: number;
  cagrPct: number;
  absoluteGain: number;
  absoluteGainPct: number;
  multiplier: number;
  totalMonths: number;
  isMonthlySchedule: boolean;
  schedule: { label: string; value: number; initial: number }[];
}

export function calculateCagrProjection(params: {
  initialValue: number;
  finalValue: number;
  duration: number;
  timeUnit: TimeUnit;
}): CagrProjectionResult {
  const initialValue = Math.max(0, params.initialValue || 0);
  const finalValue = Math.max(0, params.finalValue || 0);
  const totalMonths = getTotalMonths(params.duration, params.timeUnit);
  const yearsFrac = totalMonths / 12;

  let cagr = 0;
  if (initialValue > 0 && finalValue > 0) {
    cagr = Math.pow(finalValue / initialValue, 1 / yearsFrac) - 1;
  } else if (initialValue > 0 && finalValue === 0) {
    cagr = -1;
  }

  const absoluteGain = finalValue - initialValue;
  const absoluteGainPct = initialValue > 0 ? (absoluteGain / initialValue) * 100 : 0;
  const multiplier = initialValue > 0 ? finalValue / initialValue : 0;

  const isMonthlySchedule = timeUnitIsMonthly(params.timeUnit, totalMonths);
  const schedule: { label: string; value: number; initial: number }[] = [];

  for (let m = 1; m <= totalMonths; m++) {
    if (isMonthlySchedule || m % 12 === 0 || m === totalMonths) {
      const val =
        initialValue > 0 && cagr > -1
          ? initialValue * Math.pow(1 + cagr, m / 12)
          : m === totalMonths
          ? finalValue
          : initialValue;
      const label = isMonthlySchedule ? `Mo ${m}` : m % 12 === 0 ? `Yr ${m / 12}` : `Mo ${m}`;
      schedule.push({
        label,
        value: Math.round(val),
        initial: Math.round(initialValue),
      });
    }
  }

  return {
    initialValue,
    finalValue,
    cagrPct: cagr * 100,
    absoluteGain,
    absoluteGainPct,
    multiplier,
    totalMonths,
    isMonthlySchedule,
    schedule,
  };
}
