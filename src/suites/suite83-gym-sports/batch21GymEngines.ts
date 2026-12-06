import Decimal from 'decimal.js';

export function detectGymTimeSlotConflict(
  resourceField: 'trainerName' | 'courtName' | 'zoneName',
  candidate: {resourceValue: string; date: string; startTime: string; endTime: string},
  existing: Array<Record<string, unknown>>
): string | null {
  const key = candidate.resourceValue.trim().toLowerCase();
  if (!key || !candidate.date) return null;
  if (candidate.endTime <= candidate.startTime) {
    return 'End time must be strictly after start time.';
  }
  for (const row of existing) {
    if (String(row[resourceField] || '').trim().toLowerCase() === key && String(row.date || '') === candidate.date) {
      const rStart = String(row.startTime || '');
      const rEnd = String(row.endTime || '');
      if (candidate.startTime < rEnd && rStart < candidate.endTime) {
        return `Conflict: "${candidate.resourceValue}" is already scheduled ${rStart}–${rEnd}.`;
      }
    }
  }
  return null;
}

export function calcVolumeAndOneRepMax(weight: number, reps: number, sets: number) {
  const w = new Decimal(Math.max(0, weight || 0));
  const r = Math.max(0, Math.floor(reps || 0));
  const s = Math.max(0, Math.floor(sets || 0));
  const volumeLoad = w.times(r).times(s);
  // Standard Epley formula: 1RM = weight * (1 + reps / 30), exact weight when reps === 1
  const estOneRm = r <= 1 ? w : w.times(new Decimal(1).plus(new Decimal(r).div(30)));
  return {
    volumeLoad: volumeLoad.toDecimalPlaces(2).toNumber(),
    estOneRm: estOneRm.toDecimalPlaces(2).toNumber(),
  };
}

export function calcSportsFacilityRental(params: {
  hourlyRate: number;
  hours: number;
  equipmentHireFee: number;
  memberDiscountPct: number;
  taxPct: number;
}) {
  const baseRental = new Decimal(Math.max(0, params.hourlyRate || 0)).times(Math.max(0, params.hours || 0));
  const gross = baseRental.plus(Math.max(0, params.equipmentHireFee || 0));
  const discountAmount = gross.times(new Decimal(Math.max(0, params.memberDiscountPct || 0)).div(100));
  const afterDiscount = Decimal.max(0, gross.minus(discountAmount));
  const taxAmount = afterDiscount.times(new Decimal(Math.max(0, params.taxPct || 0)).div(100));
  const totalDue = afterDiscount.plus(taxAmount);

  return {
    baseRental: baseRental.toDecimalPlaces(2).toNumber(),
    grossBeforeDiscount: gross.toDecimalPlaces(2).toNumber(),
    discountAmount: discountAmount.toDecimalPlaces(2).toNumber(),
    taxAmount: taxAmount.toDecimalPlaces(2).toNumber(),
    totalDue: totalDue.toDecimalPlaces(2).toNumber(),
  };
}

export function analyseGymAttendance(
  checkins: Array<{date?: string; checkInTime?: string; memberId?: string}>
) {
  const byHour = new Map<string, number>();
  const byDate = new Map<string, number>();
  const members = new Set<string>();

  for (const c of checkins) {
    if (c.date) byDate.set(c.date, (byDate.get(c.date) || 0) + 1);
    const hour = String(c.checkInTime || '').slice(0, 2);
    if (/^\d{2}$/.test(hour)) {
      const label = `${hour}:00`;
      byHour.set(label, (byHour.get(label) || 0) + 1);
    }
    if (c.memberId) members.add(String(c.memberId).trim().toUpperCase());
  }

  return {
    totalCheckins: checkins.length,
    uniqueMembers: members.size,
    hourlyBars: Array.from(byHour.entries())
      .map(([label, value]) => ({label, value}))
      .sort((a, b) => a.label.localeCompare(b.label)),
    dailyBars: Array.from(byDate.entries())
      .map(([label, value]) => ({label, value}))
      .sort((a, b) => a.label.localeCompare(b.label))
      .slice(-10),
  };
}

export function summariseGymPerformance(params: {
  renewals: Array<{fee?: number}>;
  ptPackages: Array<{price?: number}>;
  courts: Array<{rentalFee?: number; status?: string}>;
  expenses: Array<{amount?: number; category?: string}>;
}) {
  const membershipRev = params.renewals.reduce((s, r) => s.plus(Number(r.fee || 0)), new Decimal(0));
  const ptRev = params.ptPackages.reduce((s, p) => s.plus(Number(p.price || 0)), new Decimal(0));
  const courtRev = params.courts
    .filter((c) => String(c.status || '') !== 'Cancelled')
    .reduce((s, c) => s.plus(Number(c.rentalFee || 0)), new Decimal(0));
  const totalRevenue = membershipRev.plus(ptRev).plus(courtRev);
  const totalExpenses = params.expenses.reduce((s, e) => s.plus(Number(e.amount || 0)), new Decimal(0));
  const netOperating = totalRevenue.minus(totalExpenses);

  return {
    membershipRev: membershipRev.toDecimalPlaces(2).toNumber(),
    ptRev: ptRev.toDecimalPlaces(2).toNumber(),
    courtRev: courtRev.toDecimalPlaces(2).toNumber(),
    totalRevenue: totalRevenue.toDecimalPlaces(2).toNumber(),
    totalExpenses: totalExpenses.toDecimalPlaces(2).toNumber(),
    netOperating: netOperating.toDecimalPlaces(2).toNumber(),
  };
}
