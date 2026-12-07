import Decimal from 'decimal.js';

export interface RouteStopInput {
  id: string;
  label: string;
  address: string;
  lat: number;
  lon: number;
}

export interface RouteStopOrdered extends RouteStopInput {
  legDistanceKm: number;
  cumulativeDistanceKm: number;
  estimatedLegMinutes: number;
}

export interface PlannedRouteResult {
  orderedStops: RouteStopOrdered[];
  totalDistanceKm: number;
  totalEstimatedMinutes: number;
  osmDirectionsUrl: string;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return Math.round(R * c * 100) / 100;
}

/**
 * Nearest-neighbour local route ordering starting from stops[0] (depot/start location).
 * Uses straight-line Haversine distance; not live road/traffic routing.
 */
export function planFieldRoute(stops: RouteStopInput[], avgSpeedKmh = 35): PlannedRouteResult {
  const valid = stops.filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lon));
  if (valid.length === 0) {
    return {orderedStops: [], totalDistanceKm: 0, totalEstimatedMinutes: 0, osmDirectionsUrl: ''};
  }
  const speed = Math.max(5, avgSpeedKmh || 35);
  const remaining = valid.slice(1);
  const ordered: RouteStopOrdered[] = [
    {...valid[0], legDistanceKm: 0, cumulativeDistanceKm: 0, estimatedLegMinutes: 0},
  ];
  let current = valid[0];
  let cumKm = 0;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = haversineKm(current.lat, current.lon, remaining[i].lat, remaining[i].lon);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const next = remaining.splice(bestIdx, 1)[0];
    cumKm = Math.round((cumKm + bestDist) * 100) / 100;
    const legMin = Math.round((bestDist / speed) * 60);
    ordered.push({
      ...next,
      legDistanceKm: bestDist,
      cumulativeDistanceKm: cumKm,
      estimatedLegMinutes: legMin,
    });
    current = next;
  }

  const totalMin = ordered.reduce((acc, s) => acc + s.estimatedLegMinutes, 0);
  const coordsParam = ordered.map((s) => `${s.lat.toFixed(5)},${s.lon.toFixed(5)}`).join(';');
  const osmDirectionsUrl =
    ordered.length >= 2
      ? `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${encodeURIComponent(coordsParam)}`
      : '';

  return {
    orderedStops: ordered,
    totalDistanceKm: cumKm,
    totalEstimatedMinutes: totalMin,
    osmDirectionsUrl,
  };
}

export function calcWarrantyStatus(purchaseDateYmd: string, warrantyMonths: number, refDateYmd: string) {
  const base = new Date(`${purchaseDateYmd}T00:00:00Z`);
  const ref = new Date(`${refDateYmd}T00:00:00Z`);
  if (Number.isNaN(base.getTime()) || Number.isNaN(ref.getTime())) {
    return {expiryYmd: 'Invalid Date', inWarranty: false, daysRemaining: 0};
  }
  const months = Math.max(0, Math.round(warrantyMonths));
  const exp = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + months, base.getUTCDate()));
  const daysRemaining = Math.round((exp.getTime() - ref.getTime()) / 86400000);
  return {
    expiryYmd: exp.toISOString().slice(0, 10),
    inWarranty: daysRemaining >= 0,
    daysRemaining,
  };
}

export function calcSparePartBalance(opening: number, received: number, issued: number) {
  const available = opening + received;
  if (issued < 0 || opening < 0 || received < 0) {
    return {valid: false, balance: 0, error: 'Stock quantities cannot be negative.'};
  }
  if (issued > available) {
    return {
      valid: false,
      balance: available - issued,
      error: `Cannot issue ${issued} units when only ${available} units are available.`,
    };
  }
  return {valid: true, balance: available - issued, error: null as string | null};
}

export interface RepairCostInput {
  labourHours: number;
  hourlyRate: number;
  parts: Array<{qty: number; unitCost: number}>;
  travelFee: number;
  extraCharges: number;
  taxRatePct: number;
}

export function calcRepairCost(input: RepairCostInput) {
  const labourCost = new Decimal(input.labourHours || 0).mul(input.hourlyRate || 0);
  const partsCost = input.parts.reduce(
    (acc, p) => acc.plus(new Decimal(p.qty || 0).mul(p.unitCost || 0)),
    new Decimal(0)
  );
  const travel = new Decimal(input.travelFee || 0);
  const extras = new Decimal(input.extraCharges || 0);
  const subtotal = labourCost.plus(partsCost).plus(travel).plus(extras);
  const taxAmount = subtotal.mul(new Decimal(input.taxRatePct || 0).div(100));
  const grandTotal = subtotal.plus(taxAmount);

  return {
    labourCost: Number(labourCost.toFixed(2)),
    partsCost: Number(partsCost.toFixed(2)),
    travelFee: Number(travel.toFixed(2)),
    extraCharges: Number(extras.toFixed(2)),
    subtotal: Number(subtotal.toFixed(2)),
    taxAmount: Number(taxAmount.toFixed(2)),
    grandTotal: Number(grandTotal.toFixed(2)),
  };
}

export interface FieldSlaRecordInput {
  id: string;
  responseMinutes: number;
  resolutionMinutes: number;
}

export function analyseFieldSla(
  records: FieldSlaRecordInput[],
  responseTargetMin: number,
  resolutionTargetMin: number
) {
  if (!records.length) {
    return {
      total: 0,
      responseMetCount: 0,
      resolutionMetCount: 0,
      overallMetCount: 0,
      responseCompliancePct: 0,
      resolutionCompliancePct: 0,
      avgResponseMin: 0,
      avgResolutionMin: 0,
    };
  }
  let respMet = 0;
  let resMet = 0;
  let bothMet = 0;
  let sumResp = 0;
  let sumRes = 0;

  for (const r of records) {
    const rOk = r.responseMinutes <= responseTargetMin;
    const sOk = r.resolutionMinutes <= resolutionTargetMin;
    if (rOk) respMet++;
    if (sOk) resMet++;
    if (rOk && sOk) bothMet++;
    sumResp += r.responseMinutes;
    sumRes += r.resolutionMinutes;
  }

  return {
    total: records.length,
    responseMetCount: respMet,
    resolutionMetCount: resMet,
    overallMetCount: bothMet,
    responseCompliancePct: Number(((respMet / records.length) * 100).toFixed(1)),
    resolutionCompliancePct: Number(((resMet / records.length) * 100).toFixed(1)),
    avgResponseMin: Number((sumResp / records.length).toFixed(1)),
    avgResolutionMin: Number((sumRes / records.length).toFixed(1)),
  };
}

export function addDaysYmd(baseYmd: string, days: number): string {
  const dt = new Date(`${baseYmd}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return baseYmd;
  dt.setUTCDate(dt.getUTCDate() + Math.round(days));
  return dt.toISOString().slice(0, 10);
}
