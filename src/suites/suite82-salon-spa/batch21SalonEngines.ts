import Decimal from 'decimal.js';

export function hhmmToMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!m) return NaN;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return NaN;
  return h * 60 + min;
}

export function minutesToHhmm(totalMins: number): string {
  const norm = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function detectSalonResourceConflict(
  resourceField: 'staffName' | 'roomOrChair',
  candidate: {resourceValue: string; date: string; startTime: string; endTime: string},
  existing: Array<Record<string, unknown>>
): string | null {
  const key = candidate.resourceValue.trim().toLowerCase();
  if (!key || !candidate.date) return null;
  if (candidate.endTime <= candidate.startTime) {
    return 'End time must be strictly after start time.';
  }
  for (const row of existing) {
    const rowVal = String(row[resourceField] || '').trim().toLowerCase();
    if (rowVal === key && String(row.date || '') === candidate.date) {
      const rStart = String(row.startTime || '');
      const rEnd = String(row.endTime || '');
      if (candidate.startTime < rEnd && rStart < candidate.endTime) {
        return `Overlap conflict: "${candidate.resourceValue}" already booked ${rStart}–${rEnd}.`;
      }
    }
  }
  return null;
}

export function calcSalonServiceDuration(params: {
  startTime: string;
  serviceMinutes: number[];
  prepMinutes: number;
  processingMinutes: number;
  cleanupMinutes: number;
}) {
  const servicesSum = params.serviceMinutes.reduce((s, m) => s + Math.max(0, m || 0), 0);
  const bufferTotal =
    Math.max(0, params.prepMinutes || 0) +
    Math.max(0, params.processingMinutes || 0) +
    Math.max(0, params.cleanupMinutes || 0);
  const totalMinutes = servicesSum + bufferTotal;
  const startM = hhmmToMinutes(params.startTime);
  const endTime = Number.isFinite(startM) ? minutesToHhmm(startM + totalMinutes) : '—';
  return {servicesSum, bufferTotal, totalMinutes, endTime};
}

export function calcProductConsumptionCost(usedAmount: number, packSize: number, packPrice: number) {
  const used = new Decimal(Math.max(0, usedAmount || 0));
  const pack = new Decimal(Math.max(0.0001, packSize || 1));
  const price = new Decimal(Math.max(0, packPrice || 0));
  const unitCost = price.div(pack);
  const consumptionCost = used.times(unitCost);
  return {
    unitCost: unitCost.toDecimalPlaces(4).toNumber(),
    consumptionCost: consumptionCost.toDecimalPlaces(2).toNumber(),
  };
}

export function calcSalonServiceProfit(params: {
  serviceRevenue: number;
  labourCost: number;
  backbarProductCost: number;
  overheadCost: number;
}) {
  const rev = new Decimal(Math.max(0, params.serviceRevenue || 0));
  const totalCost = new Decimal(Math.max(0, params.labourCost || 0))
    .plus(Math.max(0, params.backbarProductCost || 0))
    .plus(Math.max(0, params.overheadCost || 0));
  const grossProfit = rev.minus(totalCost);
  const marginPct = rev.gt(0) ? grossProfit.div(rev).times(100) : new Decimal(0);
  return {
    totalCost: totalCost.toDecimalPlaces(2).toNumber(),
    grossProfit: grossProfit.toDecimalPlaces(2).toNumber(),
    marginPct: marginPct.toDecimalPlaces(1).toNumber(),
  };
}

export function calcSalonReceiptTotals(
  items: Array<{qty: number; unitPrice: number}>,
  discountPct: number,
  flatDiscount: number,
  taxPct: number
) {
  const subtotal = items.reduce(
    (s, it) => s.plus(new Decimal(Math.max(0, it.qty || 0)).times(Math.max(0, it.unitPrice || 0))),
    new Decimal(0)
  );
  const pctDisc = subtotal.times(new Decimal(Math.max(0, discountPct || 0)).div(100));
  const totalDiscount = Decimal.min(subtotal, pctDisc.plus(Math.max(0, flatDiscount || 0)));
  const taxable = Decimal.max(0, subtotal.minus(totalDiscount));
  const taxAmount = taxable.times(new Decimal(Math.max(0, taxPct || 0)).div(100));
  const grandTotal = taxable.plus(taxAmount);
  return {
    subtotal: subtotal.toDecimalPlaces(2).toNumber(),
    totalDiscount: totalDiscount.toDecimalPlaces(2).toNumber(),
    taxAmount: taxAmount.toDecimalPlaces(2).toNumber(),
    grandTotal: grandTotal.toDecimalPlaces(2).toNumber(),
  };
}

export function calcSalonCommission(params: {
  serviceSales: number;
  serviceTierThreshold: number;
  serviceBaseRatePct: number;
  serviceTierBonusPct: number;
  retailSales: number;
  retailRatePct: number;
  tipsAmount: number;
}) {
  const svc = new Decimal(Math.max(0, params.serviceSales || 0));
  const rate =
    params.serviceTierThreshold > 0 && svc.gte(params.serviceTierThreshold)
      ? new Decimal(params.serviceBaseRatePct || 0).plus(params.serviceTierBonusPct || 0)
      : new Decimal(params.serviceBaseRatePct || 0);
  const serviceCommission = svc.times(rate.div(100));
  const retailCommission = new Decimal(Math.max(0, params.retailSales || 0)).times(
    new Decimal(Math.max(0, params.retailRatePct || 0)).div(100)
  );
  const totalPayout = serviceCommission.plus(retailCommission).plus(Math.max(0, params.tipsAmount || 0));
  return {
    effectiveServiceRatePct: rate.toDecimalPlaces(2).toNumber(),
    serviceCommission: serviceCommission.toDecimalPlaces(2).toNumber(),
    retailCommission: retailCommission.toDecimalPlaces(2).toNumber(),
    totalPayout: totalPayout.toDecimalPlaces(2).toNumber(),
  };
}
