import Decimal from 'decimal.js';

// ============================================================================
// 1677. Member Duplicate Guard
// ============================================================================
export function checkDuplicateMember(
  existing: Array<{id: string; memberId: string; email?: string}>,
  candidate: {memberId: string; email?: string},
  excludeId?: string
): {duplicate: boolean; reason?: string} {
  const mId = candidate.memberId.trim().toLowerCase();
  const em = (candidate.email || '').trim().toLowerCase();
  for (const row of existing) {
    if (row.id === excludeId) continue;
    if (mId && row.memberId.trim().toLowerCase() === mId) {
      return {duplicate: true, reason: `Member ID "${candidate.memberId}" already exists.`};
    }
    if (em && (row.email || '').trim().toLowerCase() === em) {
      return {duplicate: true, reason: `Member email "${candidate.email}" is already registered.`};
    }
  }
  return {duplicate: false};
}

// ============================================================================
// 1682. Volunteer Shift Conflict Detector
// ============================================================================
export function detectVolunteerShiftOverlaps(
  shifts: Array<{id: string; volunteerName: string; dateYmd: string; startTime: string; endTime: string}>
): Array<{volunteerName: string; dateYmd: string; ids: [string, string]}> {
  const conflicts: Array<{volunteerName: string; dateYmd: string; ids: [string, string]}> = [];
  for (let i = 0; i < shifts.length; i++) {
    for (let j = i + 1; j < shifts.length; j++) {
      const a = shifts[i];
      const b = shifts[j];
      if (a.dateYmd !== b.dateYmd) continue;
      if (a.volunteerName.trim().toLowerCase() !== b.volunteerName.trim().toLowerCase()) continue;
      if (a.startTime < b.endTime && b.startTime < a.endTime) {
        conflicts.push({volunteerName: a.volunteerName, dateYmd: a.dateYmd, ids: [a.id, b.id]});
      }
    }
  }
  return conflicts;
}

// ============================================================================
// 1687. Fundraising Target Progress & 1689. Grant Budget Allocation
// ============================================================================
export function calcFundraisingProgress(
  campaigns: Array<{id: string; campaignName: string; targetAmount: number}>,
  donations: Array<{campaignName: string; amount: number}>
): Array<{id: string; campaignName: string; targetAmount: number; raisedAmount: number; remainingAmount: number; progressPct: number}> {
  const totals = new Map<string, Decimal>();
  for (const d of donations) {
    const k = (d.campaignName || '').trim().toLowerCase();
    totals.set(k, (totals.get(k) || new Decimal(0)).add(Math.max(0, d.amount || 0)));
  }
  return campaigns.map((c) => {
    const raised = (totals.get(c.campaignName.trim().toLowerCase()) || new Decimal(0)).toDecimalPlaces(2).toNumber();
    const tgt = Math.max(0, c.targetAmount || 0);
    return {
      id: c.id,
      campaignName: c.campaignName,
      targetAmount: tgt,
      raisedAmount: raised,
      remainingAmount: Math.max(0, Number((tgt - raised).toFixed(2))),
      progressPct: tgt > 0 ? Number(((raised / tgt) * 100).toFixed(1)) : 0,
    };
  });
}

export function calcGrantBudgetSummary(
  lines: Array<{category: string; requestedAmount: number; availableFunding: number}>
): {
  totalRequested: number;
  totalAvailable: number;
  fundingGap: number;
  categories: Array<{category: string; requestedAmount: number; sharePct: number; gap: number}>;
} {
  const req = lines.reduce((acc, l) => acc.add(Math.max(0, l.requestedAmount || 0)), new Decimal(0));
  const avail = lines.reduce((acc, l) => acc.add(Math.max(0, l.availableFunding || 0)), new Decimal(0));
  const totReq = req.toDecimalPlaces(2).toNumber();
  const totAvail = avail.toDecimalPlaces(2).toNumber();
  return {
    totalRequested: totReq,
    totalAvailable: totAvail,
    fundingGap: Number((totReq - totAvail).toFixed(2)),
    categories: lines.map((l) => ({
      category: l.category,
      requestedAmount: Math.max(0, l.requestedAmount),
      sharePct: totReq > 0 ? Number(((l.requestedAmount / totReq) * 100).toFixed(1)) : 0,
      gap: Number((l.requestedAmount - l.availableFunding).toFixed(2)),
    })),
  };
}

// ============================================================================
// 1692. Nonprofit Budget Variance & 1699. Outputs vs Outcomes Tracker
// ============================================================================
export function calcNonprofitBudgetVariance(
  rows: Array<{category: string; budgetedAmount: number; actualExpenseAmount: number}>
): {
  totalBudget: number;
  totalActual: number;
  netVariance: number;
  rows: Array<{category: string; budgetedAmount: number; actualExpenseAmount: number; variance: number; variancePct: number; status: 'Over' | 'Under' | 'On Budget'}>;
} {
  let bTot = new Decimal(0);
  let aTot = new Decimal(0);
  const out = rows.map((r) => {
    const b = Math.max(0, r.budgetedAmount);
    const a = Math.max(0, r.actualExpenseAmount);
    bTot = bTot.add(b);
    aTot = aTot.add(a);
    const v = new Decimal(a).sub(b).toDecimalPlaces(2).toNumber();
    const pct = b > 0 ? Number(((v / b) * 100).toFixed(1)) : 0;
    const status: 'Over' | 'Under' | 'On Budget' = v > 0 ? 'Over' : v < 0 ? 'Under' : 'On Budget';
    return {category: r.category, budgetedAmount: b, actualExpenseAmount: a, variance: v, variancePct: pct, status};
  });
  return {
    totalBudget: bTot.toDecimalPlaces(2).toNumber(),
    totalActual: aTot.toDecimalPlaces(2).toNumber(),
    netVariance: aTot.sub(bTot).toDecimalPlaces(2).toNumber(),
    rows: out,
  };
}

export function summariseImpactIndicators(
  indicators: Array<{kindType: 'Output' | 'Outcome'; metricName: string; target: number; actual: number; measuredOrEstimate: 'Measured' | 'Estimate'}>
): {
  outputs: Array<{metricName: string; target: number; actual: number; attainmentPct: number; measuredOrEstimate: string}>;
  outcomes: Array<{metricName: string; target: number; actual: number; attainmentPct: number; measuredOrEstimate: string}>;
} {
  const mapRow = (i: typeof indicators[number]) => ({
    metricName: i.metricName,
    target: i.target,
    actual: i.actual,
    attainmentPct: i.target > 0 ? Number(((i.actual / i.target) * 100).toFixed(1)) : 0,
    measuredOrEstimate: i.measuredOrEstimate,
  });
  return {
    outputs: indicators.filter((i) => i.kindType === 'Output').map(mapRow),
    outcomes: indicators.filter((i) => i.kindType === 'Outcome').map(mapRow),
  };
}
