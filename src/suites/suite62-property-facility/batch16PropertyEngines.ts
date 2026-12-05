import Decimal from 'decimal.js';
import {daysBetweenYmd} from '../../utils/batch14Shared';

// ============================================================================
// 1555 & 1556. Rent Collection Ledger & Ageing Arrears Tracker
// ============================================================================
export interface RentChargeEntry {
  id: string;
  tenantName: string;
  unitLabel: string;
  dueDateYmd: string;
  billedAmount: number;
  paidAmount: number;
}

export interface AgedArrearSummary {
  totalOutstanding: number;
  bucket0to30: number;
  bucket31to60: number;
  bucket61to90: number;
  bucket90Plus: number;
  rows: Array<RentChargeEntry & {balance: number; daysOverdue: number; bucket: 'Current' | '0-30' | '31-60' | '61-90' | '90+'}>;
}

export function calcRentArrearsAgeing(entries: RentChargeEntry[], asOfYmd: string): AgedArrearSummary {
  let totalOutstanding = new Decimal(0);
  let bucket0to30 = new Decimal(0);
  let bucket31to60 = new Decimal(0);
  let bucket61to90 = new Decimal(0);
  let bucket90Plus = new Decimal(0);
  const rows: AgedArrearSummary['rows'] = [];

  for (const e of entries) {
    const bal = Decimal.max(0, new Decimal(e.billedAmount || 0).sub(e.paidAmount || 0));
    if (bal.lte(0)) continue;
    const daysOverdue = e.dueDateYmd ? Math.max(0, daysBetweenYmd(e.dueDateYmd, asOfYmd)) : 0;
    let bucket: AgedArrearSummary['rows'][number]['bucket'] = 'Current';
    if (daysOverdue === 0 && (!e.dueDateYmd || e.dueDateYmd >= asOfYmd)) {
      bucket = 'Current';
    } else if (daysOverdue <= 30) {
      bucket = '0-30';
      bucket0to30 = bucket0to30.add(bal);
    } else if (daysOverdue <= 60) {
      bucket = '31-60';
      bucket31to60 = bucket31to60.add(bal);
    } else if (daysOverdue <= 90) {
      bucket = '61-90';
      bucket61to90 = bucket61to90.add(bal);
    } else {
      bucket = '90+';
      bucket90Plus = bucket90Plus.add(bal);
    }
    totalOutstanding = totalOutstanding.add(bal);
    rows.push({...e, balance: bal.toDecimalPlaces(2).toNumber(), daysOverdue, bucket});
  }

  return {
    totalOutstanding: totalOutstanding.toDecimalPlaces(2).toNumber(),
    bucket0to30: bucket0to30.toDecimalPlaces(2).toNumber(),
    bucket31to60: bucket31to60.toDecimalPlaces(2).toNumber(),
    bucket61to90: bucket61to90.toDecimalPlaces(2).toNumber(),
    bucket90Plus: bucket90Plus.toDecimalPlaces(2).toNumber(),
    rows: rows.sort((a, b) => b.daysOverdue - a.daysOverdue),
  };
}

// ============================================================================
// 1557. Lease Escalation Calculator
// ============================================================================
export interface EscalationYearRow {
  periodNumber: number;
  startDateYmd: string;
  monthlyRent: number;
  annualRent: number;
  increaseAmount: number;
  cumulativeIncreasePct: number;
}

export function calcLeaseEscalationSchedule(params: {
  baseMonthlyRent: number;
  startDateYmd: string;
  years: number;
  escalationType: 'percentage' | 'fixed';
  escalationValue: number;
  stepIntervalYears?: number;
}): {ok: boolean; error?: string; schedule: EscalationYearRow[]; totalLeaseCommitment: number} {
  if (!Number.isFinite(params.baseMonthlyRent) || params.baseMonthlyRent < 0 || !Number.isFinite(params.years) || params.years < 1 || params.years > 30) {
    return {ok: false, error: 'Base rent must be >= 0 and term must be 1–30 years.', schedule: [], totalLeaseCommitment: 0};
  }
  const interval = Math.max(1, Math.floor(params.stepIntervalYears ?? 1));
  const base = new Decimal(params.baseMonthlyRent);
  let curMonthly = base;
  let totalCommit = new Decimal(0);
  const schedule: EscalationYearRow[] = [];
  const startYear = Number((params.startDateYmd || '2026-01-01').slice(0, 4)) || 2026;
  const monthDay = (params.startDateYmd || '2026-01-01').slice(4) || '-01-01';

  for (let yr = 1; yr <= params.years; yr++) {
    let inc = new Decimal(0);
    if (yr > 1 && (yr - 1) % interval === 0) {
      const prev = curMonthly;
      if (params.escalationType === 'percentage') {
        curMonthly = prev.mul(new Decimal(1).add(new Decimal(params.escalationValue).div(100)));
      } else {
        curMonthly = prev.add(params.escalationValue);
      }
      inc = curMonthly.sub(prev);
    }
    const annual = curMonthly.mul(12);
    totalCommit = totalCommit.add(annual);
    const cumPct = base.gt(0) ? curMonthly.sub(base).div(base).mul(100).toDecimalPlaces(2).toNumber() : 0;
    schedule.push({
      periodNumber: yr,
      startDateYmd: `${startYear + yr - 1}${monthDay}`,
      monthlyRent: curMonthly.toDecimalPlaces(2).toNumber(),
      annualRent: annual.toDecimalPlaces(2).toNumber(),
      increaseAmount: inc.toDecimalPlaces(2).toNumber(),
      cumulativeIncreasePct: cumPct,
    });
  }
  return {
    ok: true,
    schedule,
    totalLeaseCommitment: totalCommit.toDecimalPlaces(2).toNumber(),
  };
}

// ============================================================================
// 1565. Building Occupancy Metrics
// ============================================================================
export function calcBuildingOccupancy(
  units: Array<{status: 'Occupied' | 'Vacant' | 'Maintenance' | 'Reserved'; areaSqM: number}>
): {
  totalUnits: number;
  occupiedUnits: number;
  vacantUnits: number;
  maintenanceUnits: number;
  unitOccupancyPct: number;
  areaOccupancyPct: number;
} {
  const totalUnits = units.length;
  let occupiedUnits = 0;
  let vacantUnits = 0;
  let maintenanceUnits = 0;
  let totalArea = 0;
  let occupiedArea = 0;
  for (const u of units) {
    const area = Math.max(0, Number(u.areaSqM || 0));
    totalArea += area;
    if (u.status === 'Occupied') {
      occupiedUnits++;
      occupiedArea += area;
    } else if (u.status === 'Vacant') {
      vacantUnits++;
    } else if (u.status === 'Maintenance') {
      maintenanceUnits++;
    }
  }
  return {
    totalUnits,
    occupiedUnits,
    vacantUnits,
    maintenanceUnits,
    unitOccupancyPct: totalUnits > 0 ? Number(((occupiedUnits / totalUnits) * 100).toFixed(1)) : 0,
    areaOccupancyPct: totalArea > 0 ? Number(((occupiedArea / totalArea) * 100).toFixed(1)) : 0,
  };
}

// ============================================================================
// 1568 & 1569. Facility Electricity & Water Cost Allocators (Exact Penny Reconciliation)
// ============================================================================
export interface UtilityUnitShareInput {
  id: string;
  unitLabel: string;
  areaSqM: number;
  meterReadingUnits: number;
  hasIndividualMeter?: boolean;
  occupantsCount?: number;
}

export function allocateFacilityUtilityCost(params: {
  totalBillAmount: number;
  method: 'area' | 'meter' | 'equal' | 'hybrid-meter-area';
  units: UtilityUnitShareInput[];
  fixedChargeSharePct?: number; // split fixed % equally, remainder by usage/area
}): {
  ok: boolean;
  error?: string;
  allocations: Array<{id: string; unitLabel: string; sharePct: number; allocatedAmount: number; basisNote: string}>;
  sumAllocated: number;
} {
  if (!Number.isFinite(params.totalBillAmount) || params.totalBillAmount < 0 || params.units.length === 0) {
    return {ok: false, error: 'Total bill must be >= 0 and at least one unit is required.', allocations: [], sumAllocated: 0};
  }
  const fixedPct = Math.max(0, Math.min(100, params.fixedChargeSharePct ?? 0));
  const fixedPool = new Decimal(params.totalBillAmount).mul(fixedPct).div(100);
  const varPool = new Decimal(params.totalBillAmount).sub(fixedPool);

  const weights = params.units.map((u) => {
    if (params.method === 'equal') return 1;
    if (params.method === 'area') return Math.max(0, u.areaSqM);
    if (params.method === 'meter') return Math.max(0, u.meterReadingUnits);
    return u.hasIndividualMeter ? Math.max(0, u.meterReadingUnits) : Math.max(0, u.areaSqM);
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  if (totalWeight <= 0 && varPool.gt(0)) {
    return {ok: false, error: 'Selected allocation basis weights sum to zero.', allocations: [], sumAllocated: 0};
  }

  const perUnitFixed = fixedPool.div(params.units.length);
  const rawAmounts = params.units.map((_, idx) => {
    const varPart = totalWeight > 0 ? varPool.mul(weights[idx]).div(totalWeight) : new Decimal(0);
    return perUnitFixed.add(varPart);
  });

  // Round to cents and adjust largest remainder so sum matches bill strictly
  const totalCents = new Decimal(params.totalBillAmount).mul(100).round().toNumber();
  const floored = rawAmounts.map((d) => d.mul(100).floor().toNumber());
  let rem = totalCents - floored.reduce((a, b) => a + b, 0);
  const fracs = rawAmounts
    .map((d, i) => ({i, frac: d.mul(100).sub(floored[i]).toNumber()}))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < rem && k < fracs.length; k++) {
    floored[fracs[k].i] += 1;
  }

  const allocations = params.units.map((u, idx) => {
    const amt = new Decimal(floored[idx]).div(100).toNumber();
    const sharePct = params.totalBillAmount > 0 ? Number(((amt / params.totalBillAmount) * 100).toFixed(2)) : 0;
    const basisNote =
      params.method === 'equal'
        ? 'Equal split'
        : params.method === 'area'
          ? `Area (${u.areaSqM})`
          : params.method === 'meter'
            ? `Meter (${u.meterReadingUnits})`
            : u.hasIndividualMeter
              ? `Sub-meter (${u.meterReadingUnits})`
              : `Shared Area Estimate (${u.areaSqM})`;
    return {id: u.id, unitLabel: u.unitLabel, sharePct, allocatedAmount: amt, basisNote};
  });
  const sumAllocated = allocations.reduce((s, a) => new Decimal(s).add(a.allocatedAmount).toNumber(), 0);
  return {ok: true, allocations, sumAllocated};
}
