import Decimal from 'decimal.js';

export interface TimeWindowEntry {
  id: string;
  resourceKey: string;
  dateYmd: string;
  startHm: string;
  endHm: string;
}

export function hmToMinutes(hm: string): number {
  const m = String(hm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return NaN;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function detectResourceTimeOverlaps(
  candidate: {id?: string; resourceKey: string; dateYmd: string; startHm: string; endHm: string},
  existing: TimeWindowEntry[]
): {ok: boolean; error?: string; conflicts: TimeWindowEntry[]} {
  const s1 = hmToMinutes(candidate.startHm);
  const e1 = hmToMinutes(candidate.endHm);
  if (!Number.isFinite(s1) || !Number.isFinite(e1) || e1 <= s1) {
    return {ok: false, error: 'End time must be after start time (HH:MM).', conflicts: []};
  }
  const rKey = candidate.resourceKey.trim().toLowerCase();
  const conflicts = existing.filter((it) => {
    if (candidate.id && it.id === candidate.id) return false;
    if (it.resourceKey.trim().toLowerCase() !== rKey || it.dateYmd !== candidate.dateYmd) return false;
    const s2 = hmToMinutes(it.startHm);
    const e2 = hmToMinutes(it.endHm);
    if (!Number.isFinite(s2) || !Number.isFinite(e2)) return false;
    return s1 < e2 && s2 < e1;
  });
  return {ok: conflicts.length === 0, error: conflicts.length ? `Time overlap for ${candidate.resourceKey} on ${candidate.dateYmd} (${conflicts[0].startHm}–${conflicts[0].endHm}).` : undefined, conflicts};
}

export function calcComponentRemainingLife(params: {
  lifeLimitHours: number;
  usedHours: number;
  lifeLimitCycles: number;
  usedCycles: number;
}) {
  const limH = Math.max(0, Number(params.lifeLimitHours) || 0);
  const usedH = Math.max(0, Number(params.usedHours) || 0);
  const limC = Math.max(0, Number(params.lifeLimitCycles) || 0);
  const usedC = Math.max(0, Number(params.usedCycles) || 0);
  const remH = Math.max(0, limH - usedH);
  const remC = Math.max(0, limC - usedC);
  const pctH = limH > 0 ? Number(new Decimal(remH).div(limH).mul(100).toFixed(1)) : 100;
  const pctC = limC > 0 ? Number(new Decimal(remC).div(limC).mul(100).toFixed(1)) : 100;
  const approachingLimit = (limH > 0 && pctH <= 15) || (limC > 0 && pctC <= 15);
  return {remainingHours: remH, remainingCycles: remC, remainingHoursPct: pctH, remainingCyclesPct: pctC, approachingLimit};
}

export interface FlightScheduleRow {
  flightNo: string;
  route: string;
  dateYmd: string;
  scheduledDepHm: string;
  actualDepHm: string;
  scheduledArrHm: string;
  actualArrHm: string;
  sourceLabel: string;
}

export function calcFlightScheduleDelays(rows: FlightScheduleRow[]) {
  const analyzed = rows.map((r) => {
    const depDelay = hmToMinutes(r.actualDepHm) - hmToMinutes(r.scheduledDepHm);
    const arrDelay = hmToMinutes(r.actualArrHm) - hmToMinutes(r.scheduledArrHm);
    const depMin = Number.isFinite(depDelay) ? depDelay : 0;
    const arrMin = Number.isFinite(arrDelay) ? arrDelay : 0;
    return {...r, depDelayMin: depMin, arrDelayMin: arrMin, onTime: arrMin <= 15};
  });
  const count = analyzed.length;
  const onTimeCount = analyzed.filter((x) => x.onTime).length;
  const onTimePct = count > 0 ? Number(new Decimal(onTimeCount).div(count).mul(100).toFixed(1)) : 0;
  const avgArrDelayMin = count > 0 ? Number(new Decimal(analyzed.reduce((a, b) => a + b.arrDelayMin, 0)).div(count).toFixed(1)) : 0;
  return {rows: analyzed, totalFlights: count, onTimeCount, onTimePct, avgArrDelayMin};
}

export function validateManifestPassenger(
  candidate: {id?: string; flightRef: string; passengerRef: string; seatNo: string},
  existing: Array<{id: string; flightRef: string; passengerRef: string; seatNo: string}>
): string | null {
  const flt = candidate.flightRef.trim().toLowerCase();
  const pref = candidate.passengerRef.trim().toLowerCase();
  const seat = candidate.seatNo.trim().toLowerCase();
  for (const e of existing) {
    if (candidate.id && e.id === candidate.id) continue;
    if (e.flightRef.trim().toLowerCase() !== flt) continue;
    if (pref && e.passengerRef.trim().toLowerCase() === pref) {
      return `Duplicate passenger reference "${candidate.passengerRef}" on flight ${candidate.flightRef}.`;
    }
    if (seat && e.seatNo.trim().toLowerCase() === seat) {
      return `Seat ${candidate.seatNo} is already assigned on flight ${candidate.flightRef}.`;
    }
  }
  return null;
}

export interface CargoLineInput {
  itemRef: string;
  description: string;
  containerRef: string;
  qty: number;
  weightKg: number;
}

export function calcCargoManifestTotals(lines: CargoLineInput[]) {
  let totalQty = 0;
  let totalWeightKg = new Decimal(0);
  const warnings: string[] = [];
  lines.forEach((l, idx) => {
    totalQty += Math.max(0, Number(l.qty) || 0);
    totalWeightKg = totalWeightKg.plus(Math.max(0, Number(l.weightKg) || 0));
    if (!l.containerRef.trim() || Number(l.weightKg) <= 0) {
      warnings.push(`Line #${idx + 1} (${l.itemRef || 'Unnamed'}) missing container ref or positive weight.`);
    }
  });
  return {
    lineCount: lines.length,
    totalQty,
    totalWeightKg: Number(totalWeightKg.toFixed(2)),
    warnings,
    complete: lines.length > 0 && warnings.length === 0,
  };
}

export interface ShipFuelEntry {
  vesselName: string;
  voyageRef: string;
  fuelLitresOrTonnes: number;
  unitLabel: string;
  operatingHours: number;
}

export function analyzeShipFuelConsumption(entries: ShipFuelEntry[]) {
  let totalFuel = new Decimal(0);
  let totalHours = new Decimal(0);
  let incompleteCount = 0;
  const perVoyage = entries.map((e) => {
    const f = Math.max(0, Number(e.fuelLitresOrTonnes) || 0);
    const h = Math.max(0, Number(e.operatingHours) || 0);
    if (f <= 0 || h <= 0) incompleteCount++;
    totalFuel = totalFuel.plus(f);
    totalHours = totalHours.plus(h);
    const ratePerHour = h > 0 ? Number(new Decimal(f).div(h).toFixed(2)) : 0;
    return {...e, ratePerHour};
  });
  const avgRatePerHour = totalHours.gt(0) ? Number(totalFuel.div(totalHours).toFixed(2)) : 0;
  return {
    perVoyage,
    totalFuel: Number(totalFuel.toFixed(2)),
    totalHours: Number(totalHours.toFixed(1)),
    avgRatePerHour,
    incompleteCount,
    completenessWarning: incompleteCount > 0 ? `${incompleteCount} voyage entry missing positive fuel or operating hours; averages reflect reported entries only.` : null,
  };
}
