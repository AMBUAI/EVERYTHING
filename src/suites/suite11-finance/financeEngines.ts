import Decimal from 'decimal.js';

Decimal.set({precision: 30, rounding: Decimal.ROUND_HALF_UP});

// ============================================================================
// Suite 11 Pure Finance Engines — Decimal.js Precision & Edge-Case Guards
// ============================================================================

export function fmtDec(d: Decimal, places = 2): string {
  return d.toDecimalPlaces(places, Decimal.ROUND_HALF_UP).toFixed(places);
}

function parseFinite(val: number | string, label: string): Decimal {
  try {
    const d = new Decimal(val);
    if (!d.isFinite()) throw new Error(`${label} must be finite.`);
    return d;
  } catch {
    throw new Error(`Invalid numeric value for ${label}.`);
  }
}

// 281. Simple Interest
export function calcSimpleInterest(input: {
  principal: number | string;
  annualRatePct: number | string;
  duration: number | string;
  unit: 'years' | 'months' | 'days';
}): {interest: string; totalAmount: string; timeInYears: string} {
  const P = parseFinite(input.principal, 'Principal');
  const R = parseFinite(input.annualRatePct, 'Rate');
  const Traw = parseFinite(input.duration, 'Duration');
  if (P.lt(0) || R.lt(0) || Traw.lt(0)) throw new Error('Principal, rate, and duration cannot be negative.');
  const T = input.unit === 'years' ? Traw : input.unit === 'months' ? Traw.div(12) : Traw.div(365);
  const interest = P.mul(R).mul(T).div(100);
  return {
    interest: fmtDec(interest, 2),
    totalAmount: fmtDec(P.plus(interest), 2),
    timeInYears: fmtDec(T, 4),
  };
}

// 282. Compound Interest
export type CompoundFreq = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'half-yearly' | 'annually';
const FREQ_N: Record<CompoundFreq, number> = {
  daily: 365,
  weekly: 52,
  monthly: 12,
  quarterly: 4,
  'half-yearly': 2,
  annually: 1,
};

export function calcCompoundInterest(input: {
  principal: number | string;
  annualRatePct: number | string;
  years: number | string;
  frequency: CompoundFreq;
}): {finalAmount: string; totalInterest: string; effectiveAprPct: string; yearlyRows: Array<{year: number; balance: string; interestEarned: string}>} {
  const P = parseFinite(input.principal, 'Principal');
  const R = parseFinite(input.annualRatePct, 'Annual rate');
  const Y = parseFinite(input.years, 'Years');
  if (P.lt(0) || R.lt(0) || Y.lt(0)) throw new Error('Principal, rate, and years cannot be negative.');
  const n = new Decimal(FREQ_N[input.frequency]);
  const rDec = R.div(100);
  const ratePerPeriod = rDec.div(n);
  const finalAmount = P.mul(Decimal.pow(ratePerPeriod.plus(1), n.mul(Y)));
  const effApr = Decimal.pow(ratePerPeriod.plus(1), n).minus(1).mul(100);

  const wholeYears = Math.min(60, Math.max(0, Math.floor(Y.toNumber())));
  const yearlyRows: Array<{year: number; balance: string; interestEarned: string}> = [];
  for (let yr = 1; yr <= wholeYears; yr++) {
    const bal = P.mul(Decimal.pow(ratePerPeriod.plus(1), n.mul(yr)));
    yearlyRows.push({year: yr, balance: fmtDec(bal, 2), interestEarned: fmtDec(bal.minus(P), 2)});
  }

  return {
    finalAmount: fmtDec(finalAmount, 2),
    totalInterest: fmtDec(finalAmount.minus(P), 2),
    effectiveAprPct: fmtDec(effApr, 3),
    yearlyRows,
  };
}

// 283 & 284. Loan EMI & Repayment Schedule
export function calcLoanEmi(input: {
  principal: number | string;
  annualRatePct: number | string;
  months: number | string;
}): {emi: string; totalPayment: string; totalInterest: string} {
  const P = parseFinite(input.principal, 'Principal');
  const R = parseFinite(input.annualRatePct, 'Annual rate');
  const N = parseFinite(input.months, 'Tenure (months)');
  if (P.lt(0) || R.lt(0) || N.lte(0)) throw new Error('Principal and rate must be >= 0, and tenure must be > 0.');
  const nInt = Math.round(N.toNumber());
  if (P.eq(0)) return {emi: '0.00', totalPayment: '0.00', totalInterest: '0.00'};
  const r = R.div(100).div(12);
  let emi: Decimal;
  if (r.eq(0)) {
    emi = P.div(nInt);
  } else {
    const factor = Decimal.pow(r.plus(1), nInt);
    emi = P.mul(r).mul(factor).div(factor.minus(1));
  }
  const totalPay = emi.mul(nInt);
  return {
    emi: fmtDec(emi, 2),
    totalPayment: fmtDec(totalPay, 2),
    totalInterest: fmtDec(totalPay.minus(P), 2),
  };
}

export interface AmortizationRow {
  period: number;
  payment: string;
  principal: string;
  interest: string;
  balance: string;
}

export function buildRepaymentSchedule(input: {
  principal: number | string;
  annualRatePct: number | string;
  years: number | string;
  frequency: 'monthly' | 'bi-weekly' | 'weekly';
}): {periodicPayment: string; totalInterest: string; totalPayment: string; rows: AmortizationRow[]} {
  const P = parseFinite(input.principal, 'Principal');
  const R = parseFinite(input.annualRatePct, 'Rate');
  const Y = parseFinite(input.years, 'Years');
  if (P.lt(0) || R.lt(0) || Y.lte(0)) throw new Error('Invalid loan parameters.');
  const perYear = input.frequency === 'monthly' ? 12 : input.frequency === 'bi-weekly' ? 26 : 52;
  const totalPeriods = Math.max(1, Math.round(Y.mul(perYear).toNumber()));
  const r = R.div(100).div(perYear);

  let pmt: Decimal;
  if (P.eq(0)) pmt = new Decimal(0);
  else if (r.eq(0)) pmt = P.div(totalPeriods);
  else {
    const f = Decimal.pow(r.plus(1), totalPeriods);
    pmt = P.mul(r).mul(f).div(f.minus(1));
  }

  let bal = P;
  let totInt = new Decimal(0);
  let totPay = new Decimal(0);
  const rows: AmortizationRow[] = [];

  for (let p = 1; p <= totalPeriods; p++) {
    const interest = bal.mul(r);
    let principalPart = pmt.minus(interest);
    let actualPmt = pmt;
    if (p === totalPeriods || principalPart.gt(bal)) {
      principalPart = bal;
      actualPmt = principalPart.plus(interest);
    }
    bal = bal.minus(principalPart);
    totInt = totInt.plus(interest);
    totPay = totPay.plus(actualPmt);
    if (rows.length < 1560) {
      rows.push({
        period: p,
        payment: fmtDec(actualPmt, 2),
        principal: fmtDec(principalPart, 2),
        interest: fmtDec(interest, 2),
        balance: fmtDec(bal.lt(0) ? new Decimal(0) : bal, 2),
      });
    }
  }

  return {
    periodicPayment: fmtDec(pmt, 2),
    totalInterest: fmtDec(totInt, 2),
    totalPayment: fmtDec(totPay, 2),
    rows,
  };
}

// 285. Loan Affordability
export function calcLoanAffordability(input: {
  monthlyIncome: number | string;
  monthlyObligations: number | string;
  maxDtiPct: number | string;
  annualRatePct: number | string;
  tenureYears: number | string;
  proposedMonthlyEmi?: number | string;
  affordabilityThresholdPct?: number | string;
}): {
  maxMonthlyEmi: string;
  estimatedMaxLoan: string;
  emiToIncomePct: string;
  remainingMonthlyIncome: string;
  affordabilityStatus: 'Within Limit' | 'Over Limit';
} {
  const inc = parseFinite(input.monthlyIncome, 'Monthly income');
  const obs = parseFinite(input.monthlyObligations, 'Obligations');
  const dti = parseFinite(input.maxDtiPct, 'Max DTI %');
  const rate = parseFinite(input.annualRatePct, 'Interest rate');
  const yrs = parseFinite(input.tenureYears, 'Tenure');
  if (inc.lt(0) || obs.lt(0) || dti.lte(0) || rate.lt(0) || yrs.lte(0)) {
    throw new Error('Income/obligations/rate cannot be negative; DTI and tenure must be > 0.');
  }
  const allowedTotalDebt = inc.mul(dti).div(100);
  const maxEmi = Decimal.max(0, allowedTotalDebt.minus(obs));
  const months = Math.max(1, Math.round(yrs.mul(12).toNumber()));
  const r = rate.div(100).div(12);
  let maxLoan: Decimal;
  if (maxEmi.eq(0)) maxLoan = new Decimal(0);
  else if (r.eq(0)) maxLoan = maxEmi.mul(months);
  else {
    const f = Decimal.pow(r.plus(1), months);
    maxLoan = maxEmi.mul(f.minus(1)).div(r.mul(f));
  }
  const proposedEmi =
    input.proposedMonthlyEmi !== undefined && String(input.proposedMonthlyEmi).trim() !== ''
      ? parseFinite(input.proposedMonthlyEmi, 'Proposed Monthly EMI')
      : maxEmi;
  if (proposedEmi.lt(0)) {
    throw new Error('Proposed Monthly EMI cannot be negative.');
  }
  const threshold =
    input.affordabilityThresholdPct !== undefined && String(input.affordabilityThresholdPct).trim() !== ''
      ? parseFinite(input.affordabilityThresholdPct, 'Affordability threshold %')
      : dti;
  if (threshold.lte(0)) {
    throw new Error('Affordability threshold % must be > 0.');
  }
  const emiRatioPct = inc.gt(0) ? proposedEmi.div(inc).mul(100) : new Decimal(0);
  const totalDebtRatioPct = inc.gt(0) ? proposedEmi.plus(obs).div(inc).mul(100) : new Decimal(0);
  const remainingIncome = inc.minus(obs).minus(proposedEmi);
  const status: 'Within Limit' | 'Over Limit' =
    inc.gt(0) && emiRatioPct.lte(threshold) && totalDebtRatioPct.lte(dti) ? 'Within Limit' : 'Over Limit';
  return {
    maxMonthlyEmi: fmtDec(maxEmi, 2),
    estimatedMaxLoan: fmtDec(maxLoan, 2),
    emiToIncomePct: fmtDec(emiRatioPct, 1),
    remainingMonthlyIncome: fmtDec(remainingIncome, 2),
    affordabilityStatus: status,
  };
}

// 286. Mortgage Calculator
export function calcMortgage(input: {
  homePrice: number | string;
  downPayment: number | string;
  annualRatePct: number | string;
  years: number | string;
  annualPropertyTax?: number | string;
  annualInsurance?: number | string;
  monthlyHoa?: number | string;
}): {loanAmount: string; monthlyPI: string; monthlyTaxInsHoa: string; totalMonthlyPayment: string; totalInterest: string} {
  const price = parseFinite(input.homePrice, 'Home price');
  const down = parseFinite(input.downPayment, 'Down payment');
  const rate = parseFinite(input.annualRatePct, 'Rate');
  const yrs = parseFinite(input.years, 'Years');
  const tax = parseFinite(input.annualPropertyTax || 0, 'Property tax');
  const ins = parseFinite(input.annualInsurance || 0, 'Insurance');
  const hoa = parseFinite(input.monthlyHoa || 0, 'HOA');
  if (price.lt(0) || down.lt(0) || down.gt(price) || rate.lt(0) || yrs.lte(0)) {
    throw new Error('Check home price, down payment (<= price), rate, and years.');
  }
  const loan = price.minus(down);
  const months = Math.max(1, Math.round(yrs.mul(12).toNumber()));
  const emiRes = calcLoanEmi({principal: loan.toString(), annualRatePct: rate.toString(), months});
  const extras = tax.div(12).plus(ins.div(12)).plus(hoa);
  const pi = new Decimal(emiRes.emi);
  return {
    loanAmount: fmtDec(loan, 2),
    monthlyPI: fmtDec(pi, 2),
    monthlyTaxInsHoa: fmtDec(extras, 2),
    totalMonthlyPayment: fmtDec(pi.plus(extras), 2),
    totalInterest: emiRes.totalInterest,
  };
}

// 287. Down Payment
export function calcDownPayment(price: number | string, downPct: number | string): {downAmount: string; loanBalance: string} {
  const p = parseFinite(price, 'Price');
  const pct = parseFinite(downPct, 'Percentage');
  if (p.lt(0) || pct.lt(0) || pct.gt(100)) throw new Error('Price must be >= 0 and down payment % between 0 and 100.');
  const down = p.mul(pct).div(100);
  return {downAmount: fmtDec(down, 2), loanBalance: fmtDec(p.minus(down), 2)};
}

// 288. Savings Goal
export function calcSavingsGoal(input: {
  target: number | string;
  current: number | string;
  monthlyDeposit: number | string;
  annualRatePct: number | string;
}): {remainingAmount: string; monthsNeeded: number; yearsText: string; totalContributed: string; interestEarned: string; unreachable: boolean} {
  const target = parseFinite(input.target, 'Target');
  const current = parseFinite(input.current, 'Current savings');
  const dep = parseFinite(input.monthlyDeposit, 'Monthly deposit');
  const rate = parseFinite(input.annualRatePct, 'Rate');
  if (target.lt(0) || current.lt(0) || dep.lt(0) || rate.lt(0)) throw new Error('Values cannot be negative.');
  const remaining = fmtDec(Decimal.max(0, target.minus(current)), 2);
  if (current.gte(target)) {
    return {remainingAmount: '0.00', monthsNeeded: 0, yearsText: '0 months (Already reached)', totalContributed: '0.00', interestEarned: '0.00', unreachable: false};
  }
  if (dep.eq(0) && rate.eq(0)) {
    return {remainingAmount: remaining, monthsNeeded: 0, yearsText: 'Unreachable with 0 deposit and 0% return', totalContributed: '0.00', interestEarned: '0.00', unreachable: true};
  }
  const r = rate.div(100).div(12);
  let bal = current;
  let months = 0;
  let contrib = new Decimal(0);
  while (bal.lt(target) && months < 1200) {
    months++;
    bal = bal.mul(r.plus(1)).plus(dep);
    contrib = contrib.plus(dep);
  }
  const yrs = Math.floor(months / 12);
  const remM = months % 12;
  return {
    remainingAmount: remaining,
    monthsNeeded: months,
    yearsText: months >= 1200 ? '100+ years' : `${yrs > 0 ? `${yrs} yr ` : ''}${remM} mo`,
    totalContributed: fmtDec(contrib, 2),
    interestEarned: fmtDec(Decimal.max(0, bal.minus(current).minus(contrib)), 2),
    unreachable: months >= 1200 && bal.lt(target),
  };
}

// 289. Recurring Deposit
export function calcRecurringDeposit(input: {
  depositAmount: number | string;
  annualRatePct: number | string;
  months: number | string;
  frequency: 'monthly' | 'quarterly';
}): {totalDeposited: string; interestEarned: string; maturityValue: string} {
  const dep = parseFinite(input.depositAmount, 'Deposit');
  const rate = parseFinite(input.annualRatePct, 'Rate');
  const m = parseFinite(input.months, 'Duration (months)');
  if (dep.lt(0) || rate.lt(0) || m.lte(0)) throw new Error('Deposit and rate must be >= 0; duration > 0.');
  const totalMonths = Math.round(m.toNumber());
  const stepMonths = input.frequency === 'monthly' ? 1 : 3;
  const rMonthly = rate.div(100).div(12);
  let bal = new Decimal(0);
  let deposited = new Decimal(0);
  for (let i = 1; i <= totalMonths; i++) {
    if ((i - 1) % stepMonths === 0) {
      bal = bal.plus(dep);
      deposited = deposited.plus(dep);
    }
    bal = bal.mul(rMonthly.plus(1));
  }
  return {
    totalDeposited: fmtDec(deposited, 2),
    interestEarned: fmtDec(bal.minus(deposited), 2),
    maturityValue: fmtDec(bal, 2),
  };
}

// 290. SIP Return
export function calcSipReturn(input: {
  monthlyInvestment: number | string;
  annualReturnPct: number | string;
  years: number | string;
}): {investedAmount: string; futureValue: string; estimatedGain: string} {
  const p = parseFinite(input.monthlyInvestment, 'Monthly SIP');
  const rate = parseFinite(input.annualReturnPct, 'Annual return %');
  const yrs = parseFinite(input.years, 'Years');
  if (p.lt(0) || rate.lt(0) || yrs.lte(0)) throw new Error('SIP and rate must be >= 0; years > 0.');
  const n = Math.max(1, Math.round(yrs.mul(12).toNumber()));
  const i = rate.div(100).div(12);
  const invested = p.mul(n);
  const fv = i.eq(0)
    ? invested
    : p.mul(Decimal.pow(i.plus(1), n).minus(1)).div(i).mul(i.plus(1));
  return {
    investedAmount: fmtDec(invested, 2),
    futureValue: fmtDec(fv, 2),
    estimatedGain: fmtDec(fv.minus(invested), 2),
  };
}

// 291. Lump Sum
export function calcLumpSum(input: {
  initialAmount: number | string;
  annualReturnPct: number | string;
  years: number | string;
}): {initialAmount: string; futureValue: string; totalGain: string; rows: Array<{year: number; value: string}>} {
  const p = parseFinite(input.initialAmount, 'Initial amount');
  const r = parseFinite(input.annualReturnPct, 'Return %');
  const y = parseFinite(input.years, 'Years');
  if (p.lt(0) || r.lt(-100) || y.lt(0)) throw new Error('Initial amount and years must be >= 0.');
  const mult = r.div(100).plus(1);
  const fv = p.mul(Decimal.pow(mult, y));
  const whole = Math.min(60, Math.floor(y.toNumber()));
  const rows: Array<{year: number; value: string}> = [];
  for (let yr = 1; yr <= whole; yr++) {
    rows.push({year: yr, value: fmtDec(p.mul(Decimal.pow(mult, yr)), 2)});
  }
  return {initialAmount: fmtDec(p, 2), futureValue: fmtDec(fv, 2), totalGain: fmtDec(fv.minus(p), 2), rows};
}

// 292. Inflation
export function calcInflation(input: {
  amount: number | string;
  annualInflationPct: number | string;
  years: number | string;
}): {futureEquivalentCost: string; futurePurchasingPower: string; cumulativeInflationPct: string} {
  const amt = parseFinite(input.amount, 'Amount');
  const inf = parseFinite(input.annualInflationPct, 'Inflation %');
  const yrs = parseFinite(input.years, 'Years');
  if (amt.lt(0) || yrs.lt(0)) throw new Error('Amount and years cannot be negative.');
  const factor = Decimal.pow(inf.div(100).plus(1), yrs);
  return {
    futureEquivalentCost: fmtDec(amt.mul(factor), 2),
    futurePurchasingPower: fmtDec(amt.div(factor), 2),
    cumulativeInflationPct: fmtDec(factor.minus(1).mul(100), 2),
  };
}

// 293. Currency Converter (Curated Offline Reference Snapshot + Live Hook)
export const OFFLINE_FX_SNAPSHOT_DATE = '2026-11-01';
export const OFFLINE_FX_RATES_USD: Record<string, {name: string; ratePerUsd: number}> = {
  USD: {name: 'US Dollar', ratePerUsd: 1.0},
  EUR: {name: 'Euro', ratePerUsd: 0.92},
  GBP: {name: 'British Pound', ratePerUsd: 0.79},
  INR: {name: 'Indian Rupee', ratePerUsd: 84.1},
  JPY: {name: 'Japanese Yen', ratePerUsd: 153.2},
  CAD: {name: 'Canadian Dollar', ratePerUsd: 1.39},
  AUD: {name: 'Australian Dollar', ratePerUsd: 1.52},
  CHF: {name: 'Swiss Franc', ratePerUsd: 0.87},
  CNY: {name: 'Chinese Yuan', ratePerUsd: 7.12},
  SGD: {name: 'Singapore Dollar', ratePerUsd: 1.32},
  AED: {name: 'UAE Dirham', ratePerUsd: 3.6725},
  NZD: {name: 'New Zealand Dollar', ratePerUsd: 1.67},
  SEK: {name: 'Swedish Krona', ratePerUsd: 10.65},
  MXN: {name: 'Mexican Peso', ratePerUsd: 20.1},
  BRL: {name: 'Brazilian Real', ratePerUsd: 5.75},
  ZAR: {name: 'South African Rand', ratePerUsd: 17.6},
};

export function convertCurrencyAmount(amount: number | string, fromRatePerUsd: number, toRatePerUsd: number): string {
  const amt = parseFinite(amount, 'Amount');
  if (amt.lt(0) || fromRatePerUsd <= 0 || toRatePerUsd <= 0) throw new Error('Invalid currency amount or exchange rate.');
  const res = amt.div(fromRatePerUsd).mul(toRatePerUsd);
  return fmtDec(res, 2);
}

// 294. Discount
export function calcDiscount(originalPrice: number | string, discountPct: number | string): {
  savings: string;
  finalPrice: string;
} {
  const p = parseFinite(originalPrice, 'Price');
  const d = parseFinite(discountPct, 'Discount %');
  if (p.lt(0) || d.lt(0) || d.gt(100)) throw new Error('Price must be >= 0 and discount % between 0 and 100.');
  const sav = p.mul(d).div(100);
  return {savings: fmtDec(sav, 2), finalPrice: fmtDec(p.minus(sav), 2)};
}

// 295. Tax (Inclusive / Exclusive)
export function calcTax(amount: number | string, ratePct: number | string, mode: 'exclusive' | 'inclusive'): {
  preTax: string;
  taxAmount: string;
  totalAmount: string;
} {
  const amt = parseFinite(amount, 'Amount');
  const r = parseFinite(ratePct, 'Tax rate %');
  if (amt.lt(0) || r.lt(0)) throw new Error('Amount and tax rate cannot be negative.');
  const rateDec = r.div(100);
  if (mode === 'exclusive') {
    const tax = amt.mul(rateDec);
    return {preTax: fmtDec(amt, 2), taxAmount: fmtDec(tax, 2), totalAmount: fmtDec(amt.plus(tax), 2)};
  }
  const pre = amt.div(rateDec.plus(1));
  const tax = amt.minus(pre);
  return {preTax: fmtDec(pre, 2), taxAmount: fmtDec(tax, 2), totalAmount: fmtDec(amt, 2)};
}

// 296. GST Calculator
export function calcGst(
  amount: number | string,
  ratePct: number | string,
  mode: 'exclusive' | 'inclusive',
  supplyType: 'intra-state' | 'inter-state'
): {
  preGst: string;
  gstAmount: string;
  cgst: string;
  sgst: string;
  igst: string;
  totalAmount: string;
} {
  const base = calcTax(amount, ratePct, mode);
  const gst = new Decimal(base.taxAmount);
  const half = gst.div(2);
  return {
    preGst: base.preTax,
    gstAmount: base.taxAmount,
    cgst: supplyType === 'intra-state' ? fmtDec(half, 2) : '0.00',
    sgst: supplyType === 'intra-state' ? fmtDec(gst.minus(half.toDecimalPlaces(2)), 2) : '0.00',
    igst: supplyType === 'inter-state' ? base.taxAmount : '0.00',
    totalAmount: base.totalAmount,
  };
}

// 297. Profit & Loss
export function calcProfitLoss(costPrice: number | string, sellingPrice: number | string): {
  profitOrLoss: string;
  isProfit: boolean;
  markupPct: string;
  marginPct: string;
} {
  const cost = parseFinite(costPrice, 'Cost price');
  const sell = parseFinite(sellingPrice, 'Selling price');
  if (cost.lt(0) || sell.lt(0)) throw new Error('Prices cannot be negative.');
  const diff = sell.minus(cost);
  const markup = cost.gt(0) ? diff.div(cost).mul(100) : new Decimal(0);
  const margin = sell.gt(0) ? diff.div(sell).mul(100) : new Decimal(0);
  return {
    profitOrLoss: fmtDec(diff, 2),
    isProfit: diff.gte(0),
    markupPct: fmtDec(markup, 2),
    marginPct: fmtDec(margin, 2),
  };
}

// 298. Break-Even
export function calcBreakEven(input: {
  fixedCosts: number | string;
  variableCostPerUnit: number | string;
  sellingPricePerUnit: number | string;
}): {ok: true; contributionPerUnit: string; breakEvenUnitsExact: string; breakEvenUnitsCeil: number; breakEvenRevenue: string} | {ok: false; error: string} {
  const fc = parseFinite(input.fixedCosts, 'Fixed costs');
  const vc = parseFinite(input.variableCostPerUnit, 'Variable cost');
  const sp = parseFinite(input.sellingPricePerUnit, 'Selling price');
  if (fc.lt(0) || vc.lt(0) || sp.lt(0)) {
    return {ok: false, error: 'Fixed cost, variable cost, and selling price cannot be negative.'};
  }
  const contrib = sp.minus(vc);
  if (contrib.lte(0)) {
    return {ok: false, error: 'Contribution margin is zero or negative (Selling Price must exceed Variable Cost per unit to reach break-even).'};
  }
  const units = fc.div(contrib);
  const ceilUnits = units.ceil().toNumber();
  const rev = units.mul(sp);
  return {
    ok: true,
    contributionPerUnit: fmtDec(contrib, 2),
    breakEvenUnitsExact: fmtDec(units, 2),
    breakEvenUnitsCeil: ceilUnits,
    breakEvenRevenue: fmtDec(rev, 2),
  };
}
