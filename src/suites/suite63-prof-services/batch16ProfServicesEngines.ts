import Decimal from 'decimal.js';

// ============================================================================
// 1581. Proposal & Statement of Work Pricing Calculator
// ============================================================================
export interface ServiceLineInput {
  id: string;
  description: string;
  qty: number;
  rate: number;
  discountPct?: number;
  taxPct?: number;
}

export function calcServiceProposalTotals(lines: ServiceLineInput[]): {
  ok: boolean;
  error?: string;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  grandTotal: number;
} {
  let sub = new Decimal(0);
  let disc = new Decimal(0);
  let tax = new Decimal(0);
  for (const l of lines) {
    if (!Number.isFinite(l.qty) || l.qty < 0 || !Number.isFinite(l.rate) || l.rate < 0) {
      return {ok: false, error: 'Quantities and rates must be >= 0.', subtotal: 0, discountTotal: 0, taxTotal: 0, grandTotal: 0};
    }
    const gross = new Decimal(l.qty).mul(l.rate);
    const d = gross.mul(Math.max(0, Math.min(100, l.discountPct ?? 0))).div(100);
    const net = gross.sub(d);
    const t = net.mul(Math.max(0, Math.min(100, l.taxPct ?? 0))).div(100);
    sub = sub.add(gross);
    disc = disc.add(d);
    tax = tax.add(t);
  }
  return {
    ok: true,
    subtotal: sub.toDecimalPlaces(2).toNumber(),
    discountTotal: disc.toDecimalPlaces(2).toNumber(),
    taxTotal: tax.toDecimalPlaces(2).toNumber(),
    grandTotal: sub.sub(disc).add(tax).toDecimalPlaces(2).toNumber(),
  };
}

// ============================================================================
// 1586 & 1587. Timesheet Billable Hours Calculator (Unrounded vs Rounded Tiers)
// ============================================================================
export interface BillableTimeEntry {
  id: string;
  roleOrTier: string;
  minutes: number;
  hourlyRate: number;
  billable: boolean;
}

export function calcBillableHoursSummary(
  entries: BillableTimeEntry[],
  roundingIncrementMinutes: 1 | 6 | 15 | 30 = 15,
  roundingMode: 'up' | 'nearest' | 'none' = 'nearest'
): {
  unroundedHours: number;
  roundedHours: number;
  nonBillableHours: number;
  unroundedAmount: number;
  roundedAmount: number;
  tierBreakdown: Array<{tier: string; unroundedHrs: number; roundedHrs: number; rate: number; amount: number}>;
} {
  let unroundedMin = 0;
  let roundedMin = 0;
  let nonBillableMin = 0;
  let unroundedAmt = new Decimal(0);
  let roundedAmt = new Decimal(0);
  const byTier = new Map<string, {unrMin: number; rndMin: number; rate: number; amt: Decimal}>();

  const roundFn = (m: number): number => {
    if (roundingMode === 'none' || roundingIncrementMinutes <= 1) return m;
    if (roundingMode === 'up') return Math.ceil(m / roundingIncrementMinutes) * roundingIncrementMinutes;
    return Math.round(m / roundingIncrementMinutes) * roundingIncrementMinutes;
  };

  for (const e of entries) {
    const mins = Math.max(0, Number(e.minutes || 0));
    if (!e.billable) {
      nonBillableMin += mins;
      continue;
    }
    const rMins = roundFn(mins);
    const rate = Math.max(0, Number(e.hourlyRate || 0));
    const uLine = new Decimal(mins).div(60).mul(rate);
    const rLine = new Decimal(rMins).div(60).mul(rate);
    unroundedMin += mins;
    roundedMin += rMins;
    unroundedAmt = unroundedAmt.add(uLine);
    roundedAmt = roundedAmt.add(rLine);

    const k = `${e.roleOrTier || 'Standard'}@@${rate}`;
    const cur = byTier.get(k) || {unrMin: 0, rndMin: 0, rate, amt: new Decimal(0)};
    cur.unrMin += mins;
    cur.rndMin += rMins;
    cur.amt = cur.amt.add(rLine);
    byTier.set(k, cur);
  }

  return {
    unroundedHours: Number((unroundedMin / 60).toFixed(2)),
    roundedHours: Number((roundedMin / 60).toFixed(2)),
    nonBillableHours: Number((nonBillableMin / 60).toFixed(2)),
    unroundedAmount: unroundedAmt.toDecimalPlaces(2).toNumber(),
    roundedAmount: roundedAmt.toDecimalPlaces(2).toNumber(),
    tierBreakdown: Array.from(byTier.entries()).map(([k, v]) => ({
      tier: k.split('@@')[0],
      unroundedHrs: Number((v.unrMin / 60).toFixed(2)),
      roundedHrs: Number((v.rndMin / 60).toFixed(2)),
      rate: v.rate,
      amount: v.amt.toDecimalPlaces(2).toNumber(),
    })),
  };
}

// ============================================================================
// 1588. Retainer Tracker & 1590. Project Budget Variance
// ============================================================================
export function calcRetainerStatus(params: {
  includedHours: number;
  usedHours: number;
  hourlyOverageRate: number;
  monthlyRetainerFee: number;
}): {
  remainingHours: number;
  overageHours: number;
  overageCost: number;
  utilisationPct: number;
  totalEstimatedCharge: number;
} {
  const inc = Math.max(0, params.includedHours);
  const used = Math.max(0, params.usedHours);
  const remainingHours = Math.max(0, Number((inc - used).toFixed(2)));
  const overageHours = Math.max(0, Number((used - inc).toFixed(2)));
  const overageCost = new Decimal(overageHours).mul(Math.max(0, params.hourlyOverageRate)).toDecimalPlaces(2).toNumber();
  const utilisationPct = inc > 0 ? Number(((used / inc) * 100).toFixed(1)) : 0;
  const totalEstimatedCharge = new Decimal(Math.max(0, params.monthlyRetainerFee)).add(overageCost).toDecimalPlaces(2).toNumber();
  return {remainingHours, overageHours, overageCost, utilisationPct, totalEstimatedCharge};
}

export function calcProjectBudgetVariance(
  categories: Array<{category: string; plannedCost: number; actualCost: number}>
): {
  totalPlanned: number;
  totalActual: number;
  variance: number;
  variancePct: number;
  overBudget: boolean;
  rows: Array<{category: string; plannedCost: number; actualCost: number; variance: number; variancePct: number}>;
} {
  let totP = new Decimal(0);
  let totA = new Decimal(0);
  const rows = categories.map((c) => {
    const p = Math.max(0, Number(c.plannedCost || 0));
    const a = Math.max(0, Number(c.actualCost || 0));
    totP = totP.add(p);
    totA = totA.add(a);
    const v = new Decimal(a).sub(p).toDecimalPlaces(2).toNumber();
    const pct = p > 0 ? Number(((v / p) * 100).toFixed(1)) : 0;
    return {category: c.category, plannedCost: p, actualCost: a, variance: v, variancePct: pct};
  });
  const variance = totA.sub(totP).toDecimalPlaces(2).toNumber();
  const variancePct = totP.gt(0) ? Number((totA.sub(totP).div(totP).mul(100)).toFixed(1)) : 0;
  return {
    totalPlanned: totP.toDecimalPlaces(2).toNumber(),
    totalActual: totA.toDecimalPlaces(2).toNumber(),
    variance,
    variancePct,
    overBudget: totA.gt(totP),
    rows,
  };
}

// ============================================================================
// 1595. SLA Attainment Calculator
// ============================================================================
export function calcSlaPerformance(
  records: Array<{id: string; targetResponseHrs: number; actualResponseHrs: number; targetResolutionHrs: number; actualResolutionHrs: number}>
): {
  totalTickets: number;
  responseMetCount: number;
  resolutionMetCount: number;
  responseAttainmentPct: number;
  resolutionAttainmentPct: number;
  breachedIds: string[];
} {
  const totalTickets = records.length;
  let responseMetCount = 0;
  let resolutionMetCount = 0;
  const breachedIds: string[] = [];
  for (const r of records) {
    const respOk = r.actualResponseHrs <= r.targetResponseHrs;
    const resOk = r.actualResolutionHrs <= r.targetResolutionHrs;
    if (respOk) responseMetCount++;
    if (resOk) resolutionMetCount++;
    if (!respOk || !resOk) breachedIds.push(r.id);
  }
  return {
    totalTickets,
    responseMetCount,
    resolutionMetCount,
    responseAttainmentPct: totalTickets > 0 ? Number(((responseMetCount / totalTickets) * 100).toFixed(1)) : 100,
    resolutionAttainmentPct: totalTickets > 0 ? Number(((resolutionMetCount / totalTickets) * 100).toFixed(1)) : 100,
    breachedIds,
  };
}
