import Decimal from 'decimal.js';

function timeOverlap(aS: string, aE: string, bS: string, bE: string): boolean {
  return aS < bE && bS < aE;
}

// ============================================================================
// 1603. Vehicle Assignment Conflict Detector
// ============================================================================
export interface VehicleAssignmentRec {
  id: string;
  vehicleId: string;
  driverName: string;
  dateYmd: string;
  startTime: string;
  endTime: string;
}

export function detectVehicleAssignmentConflicts(list: VehicleAssignmentRec[]): Array<{type: 'Vehicle Overlap' | 'Driver Overlap'; resource: string; dateYmd: string; ids: [string, string]}> {
  const out: Array<{type: 'Vehicle Overlap' | 'Driver Overlap'; resource: string; dateYmd: string; ids: [string, string]}> = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      if (a.dateYmd !== b.dateYmd || !timeOverlap(a.startTime, a.endTime, b.startTime, b.endTime)) continue;
      if (a.vehicleId && b.vehicleId && a.vehicleId.trim().toLowerCase() === b.vehicleId.trim().toLowerCase()) {
        out.push({type: 'Vehicle Overlap', resource: a.vehicleId, dateYmd: a.dateYmd, ids: [a.id, b.id]});
      }
      if (a.driverName && b.driverName && a.driverName.trim().toLowerCase() === b.driverName.trim().toLowerCase()) {
        out.push({type: 'Driver Overlap', resource: a.driverName, dateYmd: a.dateYmd, ids: [a.id, b.id]});
      }
    }
  }
  return out;
}

// ============================================================================
// 1606. Vehicle Utilisation Analyser
// ============================================================================
export function calcVehicleUtilisation(
  vehicles: Array<{vehicleId: string; operatingHours: number; availableHours: number; distanceKm?: number}>
): Array<{vehicleId: string; operatingHours: number; availableHours: number; idleHours: number; utilisationPct: number; distanceKm: number}> {
  return vehicles.map((v) => {
    const avail = Math.max(0, Number(v.availableHours || 0));
    const op = Math.max(0, Number(v.operatingHours || 0));
    const idle = Math.max(0, Number((avail - op).toFixed(2)));
    const utilisationPct = avail > 0 ? Number(((op / avail) * 100).toFixed(1)) : 0;
    return {vehicleId: v.vehicleId, operatingHours: op, availableHours: avail, idleHours: idle, utilisationPct, distanceKm: Math.max(0, Number(v.distanceKm || 0))};
  });
}

// ============================================================================
// 1607. Fleet Fuel Consumption Analyser
// ============================================================================
export interface FuelFillEntry {
  id: string;
  vehicleId: string;
  dateYmd: string;
  odometerKm: number;
  litres: number;
  cost: number;
  fullTank: boolean;
}

export function analyzeFleetFuelLogs(entries: FuelFillEntry[]): {
  segments: Array<{id: string; vehicleId: string; dateYmd: string; distanceKm: number; litres: number; lPer100Km: number; kmPerLitre: number; mpgUs: number; costPerKm: number; anomaly?: string}>;
  totalKm: number;
  totalLitres: number;
  totalCost: number;
  avgLPer100Km: number;
} {
  const byVeh = new Map<string, FuelFillEntry[]>();
  for (const e of entries) {
    const arr = byVeh.get(e.vehicleId) || [];
    arr.push(e);
    byVeh.set(e.vehicleId, arr);
  }
  const segments: Array<{id: string; vehicleId: string; dateYmd: string; distanceKm: number; litres: number; lPer100Km: number; kmPerLitre: number; mpgUs: number; costPerKm: number; anomaly?: string}> = [];
  let totalKm = 0;
  let totalLitres = 0;
  let totalCost = 0;

  for (const [vehicleId, list] of byVeh.entries()) {
    const sorted = [...list].sort((a, b) => a.dateYmd.localeCompare(b.dateYmd) || a.odometerKm - b.odometerKm);
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const cur = sorted[i];
      const dist = cur.odometerKm - prev.odometerKm;
      const litres = Number(cur.litres || 0);
      let anomaly: string | undefined;
      if (dist <= 0) anomaly = 'Non-increasing odometer reading';
      else if (litres <= 0) anomaly = 'Fuel volume <= 0';
      else if ((litres / dist) * 100 > 80) anomaly = 'Unusually high consumption (>80 L/100km)';

      const lPer100Km = dist > 0 && litres > 0 ? Number(((litres / dist) * 100).toFixed(2)) : 0;
      const kmPerLitre = dist > 0 && litres > 0 ? Number((dist / litres).toFixed(2)) : 0;
      const mpgUs = lPer100Km > 0 ? Number((235.214583 / lPer100Km).toFixed(2)) : 0;
      const costPerKm = dist > 0 ? Number((cur.cost / dist).toFixed(3)) : 0;

      if (dist > 0 && litres > 0) {
        totalKm += dist;
        totalLitres += litres;
        totalCost += Number(cur.cost || 0);
      }
      segments.push({id: cur.id, vehicleId, dateYmd: cur.dateYmd, distanceKm: dist, litres, lPer100Km, kmPerLitre, mpgUs, costPerKm, anomaly});
    }
  }
  const avgLPer100Km = totalKm > 0 ? Number(((totalLitres / totalKm) * 100).toFixed(2)) : 0;
  return {segments, totalKm, totalLitres: Number(totalLitres.toFixed(2)), totalCost: Number(totalCost.toFixed(2)), avgLPer100Km};
}

// ============================================================================
// 1612 & 1613. Downtime Availability & Operating Cost Per Km
// ============================================================================
export function calcFleetAvailability(totalPeriodHours: number, downtimeHours: number): {availabilityPct: number; uptimeHours: number} {
  const tot = Math.max(0.01, totalPeriodHours);
  const down = Math.max(0, Math.min(tot, downtimeHours));
  const uptimeHours = Number((tot - down).toFixed(2));
  return {availabilityPct: Number(((uptimeHours / tot) * 100).toFixed(2)), uptimeHours};
}

export function calcFleetOperatingCost(params: {
  distanceKm: number;
  fuelCost: number;
  maintenanceCost: number;
  insuranceCost: number;
  tollsAndMiscCost: number;
}): {ok: boolean; error?: string; totalCost: number; costPerKm: number; breakdownPct: Array<{label: string; amount: number; pct: number}>} {
  if (!Number.isFinite(params.distanceKm) || params.distanceKm <= 0) {
    return {ok: false, error: 'Total distance (km) must be > 0.', totalCost: 0, costPerKm: 0, breakdownPct: []};
  }
  const parts = [
    {label: 'Fuel', amount: Math.max(0, params.fuelCost)},
    {label: 'Maintenance', amount: Math.max(0, params.maintenanceCost)},
    {label: 'Insurance', amount: Math.max(0, params.insuranceCost)},
    {label: 'Tolls & Misc', amount: Math.max(0, params.tollsAndMiscCost)},
  ];
  const totalDec = parts.reduce((acc, p) => acc.add(p.amount), new Decimal(0));
  const totalCost = totalDec.toDecimalPlaces(2).toNumber();
  const costPerKm = totalDec.div(params.distanceKm).toDecimalPlaces(4).toNumber();
  return {
    ok: true,
    totalCost,
    costPerKm,
    breakdownPct: parts.map((p) => ({label: p.label, amount: p.amount, pct: totalCost > 0 ? Number(((p.amount / totalCost) * 100).toFixed(1)) : 0})),
  };
}

// ============================================================================
// 1616 & 1619 & 1623. Payload Check, Trip Profitability, Replacement Planner
// ============================================================================
export function checkPayloadCapacity(maxPayloadKg: number, items: Array<{label: string; weightKg: number}>): {
  totalLoadKg: number;
  remainingKg: number;
  utilisationPct: number;
  overloaded: boolean;
} {
  const totalLoadKg = items.reduce((s, i) => s + Math.max(0, Number(i.weightKg || 0)), 0);
  const cap = Math.max(0, maxPayloadKg);
  return {
    totalLoadKg: Number(totalLoadKg.toFixed(2)),
    remainingKg: Number((cap - totalLoadKg).toFixed(2)),
    utilisationPct: cap > 0 ? Number(((totalLoadKg / cap) * 100).toFixed(1)) : 0,
    overloaded: totalLoadKg > cap,
  };
}

export function calcTripProfitability(params: {
  freightRevenue: number;
  fuelCost: number;
  tollsCost: number;
  driverAllowance: number;
  otherTripCost: number;
}): {totalCosts: number; netContribution: number; marginPct: number; profitable: boolean} {
  const rev = new Decimal(Math.max(0, params.freightRevenue));
  const cost = new Decimal(Math.max(0, params.fuelCost))
    .add(Math.max(0, params.tollsCost))
    .add(Math.max(0, params.driverAllowance))
    .add(Math.max(0, params.otherTripCost));
  const net = rev.sub(cost);
  const marginPct = rev.gt(0) ? net.div(rev).mul(100).toDecimalPlaces(2).toNumber() : 0;
  return {
    totalCosts: cost.toDecimalPlaces(2).toNumber(),
    netContribution: net.toDecimalPlaces(2).toNumber(),
    marginPct,
    profitable: net.gte(0),
  };
}

export function evaluateVehicleReplacement(params: {
  ageYears: number;
  maxAgeThreshold: number;
  odometerKm: number;
  maxKmThreshold: number;
  annualMaintenanceCost: number;
  currentResaleValue: number;
  newVehicleNetCost: number;
  newVehicleAnnualSavings: number;
}): {flagsTriggered: string[]; recommendation: 'Review for Replacement' | 'Retain & Monitor'; simplePaybackYears: number | null} {
  const flagsTriggered: string[] = [];
  if (params.ageYears >= params.maxAgeThreshold) flagsTriggered.push(`Age ${params.ageYears}y >= ${params.maxAgeThreshold}y threshold`);
  if (params.odometerKm >= params.maxKmThreshold) flagsTriggered.push(`Odometer ${params.odometerKm} km >= ${params.maxKmThreshold} km`);
  if (params.currentResaleValue > 0 && params.annualMaintenanceCost > params.currentResaleValue * 0.35) {
    flagsTriggered.push('Annual maintenance exceeds 35% of current resale value');
  }
  const netCapital = Math.max(0, params.newVehicleNetCost - params.currentResaleValue);
  const simplePaybackYears = params.newVehicleAnnualSavings > 0 ? Number((netCapital / params.newVehicleAnnualSavings).toFixed(2)) : null;
  return {
    flagsTriggered,
    recommendation: flagsTriggered.length >= 2 ? 'Review for Replacement' : 'Retain & Monitor',
    simplePaybackYears,
  };
}
