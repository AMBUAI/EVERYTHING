import Decimal from 'decimal.js';

export function timeWindowOverlaps(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  if (!startA || !endA || !startB || !endB) return false;
  return startA < endB && startB < endA;
}

export function dateRangeOverlaps(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  if (!startA || !endA || !startB || !endB) return false;
  return startA <= endB && startB <= endA;
}

export function detectTransportConflict(
  candidate: {vehicleId: string; date: string; startTime: string; endTime: string},
  existing: Array<{id: string; vehicleId?: string; date?: string; startTime?: string; endTime?: string; tourRef?: string}>
): string | null {
  const v = candidate.vehicleId.trim().toLowerCase();
  if (!v || !candidate.date) return null;
  if (candidate.endTime <= candidate.startTime) {
    return 'End time must be strictly after start time.';
  }
  for (const row of existing) {
    if ((row.vehicleId || '').trim().toLowerCase() === v && row.date === candidate.date) {
      if (timeWindowOverlaps(candidate.startTime, candidate.endTime, row.startTime || '', row.endTime || '')) {
        return `Conflict: "${candidate.vehicleId}" is already allocated (${row.startTime}–${row.endTime}${row.tourRef ? `, ${row.tourRef}` : ''}).`;
      }
    }
  }
  return null;
}

export function detectGuideConflict(
  candidate: {guideName: string; startDate: string; endDate: string},
  existing: Array<{guideName?: string; startDate?: string; endDate?: string; tourRef?: string}>
): string | null {
  const g = candidate.guideName.trim().toLowerCase();
  if (!g || !candidate.startDate || !candidate.endDate) return null;
  if (candidate.endDate < candidate.startDate) {
    return 'Assignment end date cannot be earlier than start date.';
  }
  for (const row of existing) {
    if ((row.guideName || '').trim().toLowerCase() === g) {
      if (dateRangeOverlaps(candidate.startDate, candidate.endDate, row.startDate || '', row.endDate || '')) {
        return `Schedule overlap: Guide "${candidate.guideName}" is assigned ${row.startDate} to ${row.endDate}${row.tourRef ? ` (${row.tourRef})` : ''}.`;
      }
    }
  }
  return null;
}

export function calcTourPackageCost(params: {
  pax: number;
  fixedCoachCost: number;
  fixedGuideCost: number;
  fixedPermitsCost: number;
  varHotelPerPax: number;
  varTicketsPerPax: number;
  varMealsPerPax: number;
  markupPct: number;
}) {
  const pax = Math.max(1, Math.floor(params.pax || 1));
  const fixedTotal = new Decimal(params.fixedCoachCost || 0)
    .plus(params.fixedGuideCost || 0)
    .plus(params.fixedPermitsCost || 0);
  const varPerPax = new Decimal(params.varHotelPerPax || 0)
    .plus(params.varTicketsPerPax || 0)
    .plus(params.varMealsPerPax || 0);
  const varTotal = varPerPax.times(pax);
  const netGroupCost = fixedTotal.plus(varTotal);
  const netCostPerPax = netGroupCost.div(pax);
  const markupFactor = new Decimal(1).plus(new Decimal(params.markupPct || 0).div(100));
  const sellGroupTotal = netGroupCost.times(markupFactor);
  const sellPerPax = sellGroupTotal.div(pax);
  const marginPerPax = sellPerPax.minus(varPerPax);
  const breakEvenPax = marginPerPax.gt(0) ? Math.ceil(fixedTotal.div(marginPerPax).toNumber()) : null;

  return {
    pax,
    fixedTotal: fixedTotal.toDecimalPlaces(2).toNumber(),
    varPerPax: varPerPax.toDecimalPlaces(2).toNumber(),
    varTotal: varTotal.toDecimalPlaces(2).toNumber(),
    netGroupCost: netGroupCost.toDecimalPlaces(2).toNumber(),
    netCostPerPax: netCostPerPax.toDecimalPlaces(2).toNumber(),
    sellGroupTotal: sellGroupTotal.toDecimalPlaces(2).toNumber(),
    sellPerPax: sellPerPax.toDecimalPlaces(2).toNumber(),
    grossMarginTotal: sellGroupTotal.minus(netGroupCost).toDecimalPlaces(2).toNumber(),
    breakEvenPax,
  };
}

export interface QuoteLineItem {
  category: 'Accommodation' | 'Transport' | 'Activities' | 'Meals' | 'Taxes' | 'Service Fees';
  description: string;
  qty: number;
  unitPrice: number;
}

export function calcTravelQuotation(lines: QuoteLineItem[], discountPct = 0, taxPct = 0) {
  const subtotal = lines.reduce(
    (acc, line) => acc.plus(new Decimal(line.qty || 0).times(line.unitPrice || 0)),
    new Decimal(0)
  );
  const discountAmount = subtotal.times(new Decimal(Math.max(0, discountPct)).div(100));
  const afterDiscount = Decimal.max(0, subtotal.minus(discountAmount));
  const taxAmount = afterDiscount.times(new Decimal(Math.max(0, taxPct)).div(100));
  const grandTotal = afterDiscount.plus(taxAmount);
  return {
    subtotal: subtotal.toDecimalPlaces(2).toNumber(),
    discountAmount: discountAmount.toDecimalPlaces(2).toNumber(),
    taxAmount: taxAmount.toDecimalPlaces(2).toNumber(),
    grandTotal: grandTotal.toDecimalPlaces(2).toNumber(),
  };
}

export function calcAgencyCommission(params: {
  mode: 'gross' | 'net';
  amount: number;
  commissionPct: number;
  tieredBonusThreshold?: number;
  tieredBonusPct?: number;
  taxOnCommissionPct?: number;
}) {
  const amt = new Decimal(Math.max(0, params.amount || 0));
  const basePct = new Decimal(Math.max(0, params.commissionPct || 0));
  const bonusApplied =
    params.tieredBonusThreshold &&
    params.tieredBonusThreshold > 0 &&
    amt.gte(params.tieredBonusThreshold) &&
    (params.tieredBonusPct || 0) > 0;
  const effectivePct = bonusApplied ? basePct.plus(params.tieredBonusPct || 0) : basePct;

  let grossToCustomer: Decimal;
  let supplierPayable: Decimal;
  let grossCommission: Decimal;

  if (params.mode === 'gross') {
    grossToCustomer = amt;
    grossCommission = amt.times(effectivePct.div(100));
    supplierPayable = amt.minus(grossCommission);
  } else {
    supplierPayable = amt;
    grossCommission = amt.times(effectivePct.div(100));
    grossToCustomer = amt.plus(grossCommission);
  }

  const taxAmt = grossCommission.times(new Decimal(Math.max(0, params.taxOnCommissionPct || 0)).div(100));
  const netCommission = grossCommission.minus(taxAmt);
  const marginPct = grossToCustomer.gt(0) ? netCommission.div(grossToCustomer).times(100) : new Decimal(0);

  return {
    grossToCustomer: grossToCustomer.toDecimalPlaces(2).toNumber(),
    supplierPayable: supplierPayable.toDecimalPlaces(2).toNumber(),
    effectivePct: effectivePct.toDecimalPlaces(2).toNumber(),
    bonusApplied: Boolean(bonusApplied),
    grossCommission: grossCommission.toDecimalPlaces(2).toNumber(),
    taxOnCommission: taxAmt.toDecimalPlaces(2).toNumber(),
    netCommission: netCommission.toDecimalPlaces(2).toNumber(),
    netMarginPct: marginPct.toDecimalPlaces(2).toNumber(),
  };
}

export function calcTravelRefund(params: {
  amountPaid: number;
  cancellationAdminFee: number;
  supplierPenalty: number;
  nonRefundableTaxesOrFees: number;
}) {
  const paid = new Decimal(Math.max(0, params.amountPaid || 0));
  const totalDeductions = new Decimal(Math.max(0, params.cancellationAdminFee || 0))
    .plus(Math.max(0, params.supplierPenalty || 0))
    .plus(Math.max(0, params.nonRefundableTaxesOrFees || 0));
  const rawRefund = paid.minus(totalDeductions);
  const refundableAmount = Decimal.max(0, Decimal.min(paid, rawRefund));
  const shortfall = rawRefund.lt(0) ? rawRefund.abs().toDecimalPlaces(2).toNumber() : 0;

  return {
    amountPaid: paid.toDecimalPlaces(2).toNumber(),
    totalDeductions: totalDeductions.toDecimalPlaces(2).toNumber(),
    refundableAmount: refundableAmount.toDecimalPlaces(2).toNumber(),
    retainedPercentage: paid.gt(0)
      ? paid.minus(refundableAmount).div(paid).times(100).toDecimalPlaces(1).toNumber()
      : 0,
    shortfall,
  };
}

export function calcPaymentBalance(totalAmount: number, paidAmount: number) {
  const total = new Decimal(Math.max(0, totalAmount || 0));
  const paid = new Decimal(Math.max(0, paidAmount || 0));
  const balanceDue = Decimal.max(0, total.minus(paid));
  const overpaid = paid.gt(total) ? paid.minus(total).toDecimalPlaces(2).toNumber() : 0;
  return {
    total: total.toDecimalPlaces(2).toNumber(),
    paid: paid.toDecimalPlaces(2).toNumber(),
    balanceDue: balanceDue.toDecimalPlaces(2).toNumber(),
    overpaid,
  };
}

export function analyseTravelSales(
  enquiries: Array<{status?: string}>,
  bookings: Array<{destination?: string; packageName?: string; totalAmount?: number; currency?: string; status?: string}>
) {
  const activeBookings = bookings.filter((b) => String(b.status || '').toLowerCase() !== 'cancelled');
  const totalSales = activeBookings.reduce((s, b) => s.plus(Number(b.totalAmount || 0)), new Decimal(0));
  const conversionRate =
    enquiries.length > 0
      ? new Decimal(enquiries.filter((e) => e.status === 'Converted').length).div(enquiries.length).times(100)
      : new Decimal(0);

  const byPackage = new Map<string, number>();
  for (const b of activeBookings) {
    const key = String(b.packageName || b.destination || 'Custom Package').trim() || 'Custom Package';
    byPackage.set(key, (byPackage.get(key) || 0) + Number(b.totalAmount || 0));
  }

  return {
    totalEnquiries: enquiries.length,
    totalBookings: bookings.length,
    activeBookingsCount: activeBookings.length,
    totalSales: totalSales.toDecimalPlaces(2).toNumber(),
    conversionPct: conversionRate.toDecimalPlaces(1).toNumber(),
    topPackages: Array.from(byPackage.entries())
      .map(([label, value]) => ({label, value: Number(value.toFixed(2))}))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8),
  };
}
