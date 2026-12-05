import Decimal from 'decimal.js';

export interface DeductibleCalcInput {
  claimAmount: number;
  policyLimit: number;
  deductibleType: 'flat' | 'pct';
  deductibleValue: number;
  compulsoryExcess: number;
  coPayPct: number;
}

export interface DeductibleCalcResult {
  ok: boolean;
  error?: string;
  claimAmount: number;
  deductibleApplied: number;
  excessApplied: number;
  afterDeductible: number;
  coPayApplied: number;
  cappedBeforeLimit: number;
  insurerPayable: number;
  uncoveredAboveLimit: number;
  userOutOfPocket: number;
  steps: string[];
}

export function calcDeductibleOutOfPocket(input: DeductibleCalcInput): DeductibleCalcResult {
  const zero: DeductibleCalcResult = {
    ok: false,
    claimAmount: 0,
    deductibleApplied: 0,
    excessApplied: 0,
    afterDeductible: 0,
    coPayApplied: 0,
    cappedBeforeLimit: 0,
    insurerPayable: 0,
    uncoveredAboveLimit: 0,
    userOutOfPocket: 0,
    steps: [],
  };
  if (!Number.isFinite(input.claimAmount) || input.claimAmount < 0) return {...zero, error: 'Claim amount must be 0 or greater.'};
  if (!Number.isFinite(input.policyLimit) || input.policyLimit <= 0) return {...zero, error: 'Policy limit must be greater than 0.'};
  if (!Number.isFinite(input.deductibleValue) || input.deductibleValue < 0) return {...zero, error: 'Deductible must be 0 or greater.'};
  if (!Number.isFinite(input.compulsoryExcess) || input.compulsoryExcess < 0) return {...zero, error: 'Excess must be 0 or greater.'};
  if (!Number.isFinite(input.coPayPct) || input.coPayPct < 0 || input.coPayPct > 100) return {...zero, error: 'Co-pay % must be between 0 and 100.'};

  const claim = new Decimal(input.claimAmount);
  const limit = new Decimal(input.policyLimit);
  const rawDed =
    input.deductibleType === 'pct'
      ? claim.mul(input.deductibleValue).div(100)
      : new Decimal(input.deductibleValue);
  const dedApplied = Decimal.min(claim, rawDed);
  const remAfterDed = claim.sub(dedApplied);
  const excApplied = Decimal.min(remAfterDed, new Decimal(input.compulsoryExcess));
  const afterDedAndExcess = remAfterDed.sub(excApplied);
  const coPay = afterDedAndExcess.mul(input.coPayPct).div(100);
  const beforeLimit = afterDedAndExcess.sub(coPay);
  const insurerPayable = Decimal.min(limit, beforeLimit);
  const uncoveredAboveLimit = Decimal.max(0, beforeLimit.sub(limit));
  const outOfPocket = claim.sub(insurerPayable);

  return {
    ok: true,
    claimAmount: claim.toDecimalPlaces(2).toNumber(),
    deductibleApplied: dedApplied.toDecimalPlaces(2).toNumber(),
    excessApplied: excApplied.toDecimalPlaces(2).toNumber(),
    afterDeductible: afterDedAndExcess.toDecimalPlaces(2).toNumber(),
    coPayApplied: coPay.toDecimalPlaces(2).toNumber(),
    cappedBeforeLimit: beforeLimit.toDecimalPlaces(2).toNumber(),
    insurerPayable: insurerPayable.toDecimalPlaces(2).toNumber(),
    uncoveredAboveLimit: uncoveredAboveLimit.toDecimalPlaces(2).toNumber(),
    userOutOfPocket: outOfPocket.toDecimalPlaces(2).toNumber(),
    steps: [
      `Claim Loss: ${claim.toFixed(2)}`,
      `Deductible (${input.deductibleType === 'pct' ? `${input.deductibleValue}%` : 'Flat'}): -${dedApplied.toFixed(2)}`,
      `Compulsory Excess: -${excApplied.toFixed(2)} -> Balance: ${afterDedAndExcess.toFixed(2)}`,
      `Co-pay (${input.coPayPct}% of remaining): -${coPay.toFixed(2)} -> Eligible Payout: ${beforeLimit.toFixed(2)}`,
      `Policy Limit Cap (${limit.toFixed(2)}): Insurer Payable = ${insurerPayable.toFixed(2)} | Out-of-Pocket = ${outOfPocket.toFixed(2)}`,
    ],
  };
}

export interface SettlementInput {
  assessedLoss: number;
  depreciationPct: number;
  subLimit: number;
  deductibleAndExcess: number;
  priorInterimPaid: number;
}

export interface SettlementResult {
  ok: boolean;
  error?: string;
  assessedLoss: number;
  depreciationDeducted: number;
  depreciatedValue: number;
  afterSubLimit: number;
  afterDeductible: number;
  netPayableBalance: number;
  overpaidRefundable: number;
}

export function calcInsuranceSettlement(input: SettlementInput): SettlementResult {
  const zero: SettlementResult = {
    ok: false,
    assessedLoss: 0,
    depreciationDeducted: 0,
    depreciatedValue: 0,
    afterSubLimit: 0,
    afterDeductible: 0,
    netPayableBalance: 0,
    overpaidRefundable: 0,
  };
  if (!Number.isFinite(input.assessedLoss) || input.assessedLoss < 0) return {...zero, error: 'Assessed loss must be >= 0.'};
  if (!Number.isFinite(input.depreciationPct) || input.depreciationPct < 0 || input.depreciationPct > 100) {
    return {...zero, error: 'Depreciation % must be between 0 and 100.'};
  }
  if (!Number.isFinite(input.subLimit) || input.subLimit < 0) return {...zero, error: 'Sub-limit must be >= 0 (use 0 for no separate cap).'};
  if (!Number.isFinite(input.deductibleAndExcess) || input.deductibleAndExcess < 0) return {...zero, error: 'Deductible/excess must be >= 0.'};
  if (!Number.isFinite(input.priorInterimPaid) || input.priorInterimPaid < 0) return {...zero, error: 'Interim payment must be >= 0.'};

  const loss = new Decimal(input.assessedLoss);
  const dep = loss.mul(input.depreciationPct).div(100);
  const depVal = loss.sub(dep);
  const afterSub = input.subLimit > 0 ? Decimal.min(depVal, new Decimal(input.subLimit)) : depVal;
  const afterDed = Decimal.max(0, afterSub.sub(input.deductibleAndExcess));
  const net = afterDed.sub(input.priorInterimPaid);

  return {
    ok: true,
    assessedLoss: loss.toDecimalPlaces(2).toNumber(),
    depreciationDeducted: dep.toDecimalPlaces(2).toNumber(),
    depreciatedValue: depVal.toDecimalPlaces(2).toNumber(),
    afterSubLimit: afterSub.toDecimalPlaces(2).toNumber(),
    afterDeductible: afterDed.toDecimalPlaces(2).toNumber(),
    netPayableBalance: Decimal.max(0, net).toDecimalPlaces(2).toNumber(),
    overpaidRefundable: Decimal.max(0, net.neg()).toDecimalPlaces(2).toNumber(),
  };
}

export interface CoverageGapPolicy {
  id: string;
  policyName: string;
  category: string;
  coverageLimit: number;
  endDate: string;
  status: 'Active' | 'Expiring' | 'Expired' | 'Cancelled';
}

export interface CoverageGapAsset {
  id: string;
  name: string;
  category: string;
  valuation: number;
  linkedPolicyId?: string;
}

export interface CoverageGapFinding {
  assetId: string;
  assetName: string;
  valuation: number;
  policyName: string;
  policyLimit: number;
  gapAmount: number;
  severity: 'Critical' | 'Warning' | 'Covered';
  reason: string;
}

export function analyzeCoverageGaps(
  assets: CoverageGapAsset[],
  policies: CoverageGapPolicy[],
  todayYmdStr: string
): CoverageGapFinding[] {
  const byId = new Map(policies.map((p) => [p.id, p]));
  const totalAllocatedByPolicy = new Map<string, number>();
  for (const a of assets) {
    if (a.linkedPolicyId) {
      totalAllocatedByPolicy.set(a.linkedPolicyId, (totalAllocatedByPolicy.get(a.linkedPolicyId) || 0) + a.valuation);
    }
  }

  return assets.map((a) => {
    const p = a.linkedPolicyId ? byId.get(a.linkedPolicyId) : undefined;
    if (!p) {
      return {
        assetId: a.id,
        assetName: a.name,
        valuation: a.valuation,
        policyName: 'Unlinked',
        policyLimit: 0,
        gapAmount: a.valuation,
        severity: 'Critical',
        reason: 'No insurance policy linked to this asset.',
      };
    }
    const isExpired = p.status === 'Expired' || p.status === 'Cancelled' || (p.endDate && p.endDate < todayYmdStr);
    if (isExpired) {
      return {
        assetId: a.id,
        assetName: a.name,
        valuation: a.valuation,
        policyName: p.policyName,
        policyLimit: p.coverageLimit,
        gapAmount: a.valuation,
        severity: 'Critical',
        reason: `Linked policy "${p.policyName}" is ${p.status.toLowerCase()} or past expiry (${p.endDate}).`,
      };
    }
    const groupedVal = totalAllocatedByPolicy.get(p.id) || a.valuation;
    if (groupedVal > p.coverageLimit) {
      const shareGap = new Decimal(a.valuation)
        .mul(groupedVal - p.coverageLimit)
        .div(Math.max(1, groupedVal))
        .toDecimalPlaces(2)
        .toNumber();
      return {
        assetId: a.id,
        assetName: a.name,
        valuation: a.valuation,
        policyName: p.policyName,
        policyLimit: p.coverageLimit,
        gapAmount: shareGap,
        severity: 'Warning',
        reason: `Total assets linked to "${p.policyName}" (${groupedVal.toFixed(2)}) exceed coverage limit (${p.coverageLimit.toFixed(2)}).`,
      };
    }
    return {
      assetId: a.id,
      assetName: a.name,
      valuation: a.valuation,
      policyName: p.policyName,
      policyLimit: p.coverageLimit,
      gapAmount: 0,
      severity: 'Covered',
      reason: 'Asset valuation fits within active linked policy limit.',
    };
  });
}

export type RiskTier = 'Low' | 'Medium' | 'High' | 'Critical';

export function scoreRisk(likelihood: number, impact: number, matrixSize: 3 | 5 = 5): {score: number; tier: RiskTier} {
  const max = matrixSize;
  const l = Math.min(max, Math.max(1, Math.round(likelihood)));
  const i = Math.min(max, Math.max(1, Math.round(impact)));
  const score = l * i;
  if (matrixSize === 3) {
    if (score >= 7) return {score, tier: 'Critical'};
    if (score >= 4) return {score, tier: 'High'};
    if (score >= 2) return {score, tier: 'Medium'};
    return {score, tier: 'Low'};
  }
  if (score >= 16) return {score, tier: 'Critical'};
  if (score >= 10) return {score, tier: 'High'};
  if (score >= 5) return {score, tier: 'Medium'};
  return {score, tier: 'Low'};
}

export interface RiskItemForMatrix {
  id: string;
  title: string;
  likelihood: number;
  impact: number;
}

export function buildRiskMatrixGrid(
  risks: RiskItemForMatrix[],
  matrixSize: 3 | 5 = 5
): Array<{likelihood: number; impact: number; score: number; tier: RiskTier; items: RiskItemForMatrix[]}> {
  const cells: Array<{likelihood: number; impact: number; score: number; tier: RiskTier; items: RiskItemForMatrix[]}> = [];
  for (let l = matrixSize; l >= 1; l--) {
    for (let i = 1; i <= matrixSize; i++) {
      const {score, tier} = scoreRisk(l, i, matrixSize);
      const items = risks.filter((r) => Math.min(matrixSize, Math.max(1, Math.round(r.likelihood))) === l && Math.min(matrixSize, Math.max(1, Math.round(r.impact))) === i);
      cells.push({likelihood: l, impact: i, score, tier, items});
    }
  }
  return cells;
}

export function annualisePremium(amount: number, frequency: 'Monthly' | 'Quarterly' | 'Half-Yearly' | 'Annual' | 'One-Time'): number {
  const d = new Decimal(Math.max(0, Number(amount) || 0));
  switch (frequency) {
    case 'Monthly': return d.mul(12).toDecimalPlaces(2).toNumber();
    case 'Quarterly': return d.mul(4).toDecimalPlaces(2).toNumber();
    case 'Half-Yearly': return d.mul(2).toDecimalPlaces(2).toNumber();
    case 'Annual': return d.toDecimalPlaces(2).toNumber();
    case 'One-Time': return d.toDecimalPlaces(2).toNumber();
  }
}

export function calcRtoRpoCompliance(targetMinutes: number, actualMinutes: number): {gapMinutes: number; compliant: boolean; ratioPct: number} {
  const t = Math.max(1, Number(targetMinutes) || 1);
  const a = Math.max(0, Number(actualMinutes) || 0);
  return {
    gapMinutes: Number((a - t).toFixed(1)),
    compliant: a <= t,
    ratioPct: Number(((a / t) * 100).toFixed(1)),
  };
}
