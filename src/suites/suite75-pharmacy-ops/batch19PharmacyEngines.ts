import Decimal from 'decimal.js';
import {daysBetweenYmd} from '../../utils/batch14Shared';

export interface PharmacyBatchItem {
  id: string;
  productName: string;
  batchNo: string;
  expiryDate: string;
  availableQty: number;
}

export interface BatchExpiryStatus extends PharmacyBatchItem {
  daysToExpiry: number;
  status: 'Expired' | 'Expiring Soon' | 'OK';
}

export function evaluateBatchExpiry(
  batches: PharmacyBatchItem[],
  warningWindowDays: number,
  referenceYmd: string
): BatchExpiryStatus[] {
  const windowD = Math.max(1, warningWindowDays);
  return batches
    .map((b) => {
      const days = daysBetweenYmd(referenceYmd, b.expiryDate);
      const status: BatchExpiryStatus['status'] =
        days < 0 ? 'Expired' : days <= windowD ? 'Expiring Soon' : 'OK';
      return {...b, daysToExpiry: days, status};
    })
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate)); // FEFO order
}

export function calcPharmacyReorderPoint(params: {
  stockOnHand: number;
  avgDailyUsage: number;
  leadTimeDays: number;
  safetyStock: number;
  moq: number;
}): {
  reorderPoint: number;
  needsReorder: boolean;
  daysCover: number;
  suggestedOrderQty: number;
} {
  const onHand = Math.max(0, params.stockOnHand);
  const daily = Math.max(0, params.avgDailyUsage);
  const lead = Math.max(0, params.leadTimeDays);
  const safety = Math.max(0, params.safetyStock);
  const moq = Math.max(1, Math.ceil(params.moq));
  const rop = Math.ceil(daily * lead + safety);
  const daysCover = daily > 0 ? Number((onHand / daily).toFixed(1)) : 999;
  const needsReorder = onHand <= rop;
  let suggested = 0;
  if (needsReorder) {
    const target = Math.ceil(daily * (lead + 21) + safety - onHand);
    const needed = Math.max(moq, target);
    suggested = Math.ceil(needed / moq) * moq;
  }
  return {reorderPoint: rop, needsReorder, daysCover, suggestedOrderQty: suggested};
}

export function calcGrnDiscrepancy(orderedQty: number, receivedQty: number): {
  variance: number;
  status: 'Exact Match' | 'Short Delivery' | 'Excess Delivery';
} {
  const diff = receivedQty - orderedQty;
  return {
    variance: diff,
    status: diff === 0 ? 'Exact Match' : diff < 0 ? 'Short Delivery' : 'Excess Delivery',
  };
}

export function calcPharmacyMarginProfit(params: {
  purchaseCost: number;
  sellingPrice: number;
  discountPercent: number;
  overheadPerUnit: number;
  unitsSold: number;
}): {
  netUnitSellingPrice: number;
  unitTotalCost: number;
  unitProfit: number;
  grossMarginPercent: number;
  markupPercent: number;
  totalProfit: number;
} {
  const buy = new Decimal(Math.max(0, params.purchaseCost));
  const mrp = new Decimal(Math.max(0, params.sellingPrice));
  const disc = new Decimal(Math.max(0, Math.min(100, params.discountPercent))).div(100);
  const netUnit = mrp.mul(new Decimal(1).minus(disc));
  const ovh = new Decimal(Math.max(0, params.overheadPerUnit));
  const totalCost = buy.plus(ovh);
  const unitProfit = netUnit.minus(totalCost);
  const marginPct = netUnit.gt(0) ? unitProfit.div(netUnit).mul(100) : new Decimal(0);
  const markupPct = buy.gt(0) ? unitProfit.div(buy).mul(100) : new Decimal(0);
  const totalProfit = unitProfit.mul(Math.max(0, params.unitsSold));
  return {
    netUnitSellingPrice: Number(netUnit.toFixed(2)),
    unitTotalCost: Number(totalCost.toFixed(2)),
    unitProfit: Number(unitProfit.toFixed(2)),
    grossMarginPercent: Number(marginPct.toFixed(2)),
    markupPercent: Number(markupPct.toFixed(2)),
    totalProfit: Number(totalProfit.toFixed(2)),
  };
}

export function evaluateColdChainExcursion(tempC: number, minC: number, maxC: number): 'In Range' | 'Excursion Low' | 'Excursion High' {
  if (tempC < minC) return 'Excursion Low';
  if (tempC > maxC) return 'Excursion High';
  return 'In Range';
}

export function reconcileControlledStock(params: {
  openingBalance: number;
  receivedQty: number;
  dispensedQty: number;
  damagedOrDestroyedQty: number;
  physicalCountQty: number;
}): {
  expectedClosingBalance: number;
  discrepancy: number;
  reconciled: boolean;
} {
  const expected =
    params.openingBalance +
    Math.max(0, params.receivedQty) -
    Math.max(0, params.dispensedQty) -
    Math.max(0, params.damagedOrDestroyedQty);
  const discrepancy = Number((params.physicalCountQty - expected).toFixed(3));
  return {
    expectedClosingBalance: Number(expected.toFixed(3)),
    discrepancy,
    reconciled: Math.abs(discrepancy) < 0.0001,
  };
}

export function calcPharmacyStockMovementBalances(movements: Array<{
  sku: string;
  movementType: 'Purchase' | 'Sale' | 'Return In' | 'Transfer Out' | 'Damaged' | 'Adjustment';
  qty: number;
}>): Record<string, number> {
  const map: Record<string, number> = {};
  for (const m of movements) {
    const sku = m.sku || 'UNKNOWN';
    const cur = map[sku] || 0;
    const q = m.qty;
    if (m.movementType === 'Purchase' || m.movementType === 'Return In') {
      map[sku] = cur + Math.max(0, q);
    } else if (m.movementType === 'Adjustment') {
      map[sku] = cur + q;
    } else {
      map[sku] = cur - Math.max(0, q);
    }
  }
  return map;
}
