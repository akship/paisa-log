export type CalcMode = 'sip' | 'lumpsum' | 'goal' | 'emi' | 'swp' | 'cagr';
export type TimeUnit = 'years' | 'months';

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

export function getTotalMonths(duration: number, timeUnit: TimeUnit): number {
  const raw = timeUnit === 'months' ? duration || 1 : (duration || 1) * 12;
  return Math.max(1, Math.min(600, Math.round(raw)));
}

export function formatDurationText(totalMonths: number): string {
  const yrs = Math.floor(totalMonths / 12);
  const mos = totalMonths % 12;
  if (yrs > 0 && mos > 0) return `${yrs} yr${yrs > 1 ? 's' : ''} ${mos} mo${mos > 1 ? 's' : ''}`;
  if (yrs > 0) return `${yrs} yr${yrs > 1 ? 's' : ''}`;
  return `${mos} mo${mos > 1 ? 's' : ''}`;
}

export function calculateInvestmentProjection(params: {
  mode: 'sip' | 'lumpsum' | 'goal';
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
  if (mode === 'goal') {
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
    mode === 'lumpsum' ? 0 : mode === 'goal' ? requiredMonthlySip : Math.max(0, monthlySip || 0);
  const activeLumpSum = safeLumpSum;
  const activeStepUp = mode === 'sip' ? annualStepUp : 0;

  const isMonthlySchedule = timeUnit === 'months' && totalMonths <= 36;
  let balance = activeLumpSum;
  let totalInvested = activeLumpSum;
  let totalRealInvested = activeLumpSum;
  let currentMonthly = activeMonthlySip;
  const schedule: InvestmentScheduleRow[] = [];

  for (let m = 1; m <= totalMonths; m++) {
    if (mode === 'lumpsum') {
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

  // Baseline amortization (no prepayment)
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

  // Actual amortization with prepayments
  let bal = principal;
  let totalInterest = 0;
  let totalPrepaid = 0;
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
      totalPrepaid += extraThisMonth;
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

function timeUnitIsMonthly(timeUnit: TimeUnit, totalMonths: number): boolean {
  return timeUnit === 'months' && totalMonths <= 36;
}
