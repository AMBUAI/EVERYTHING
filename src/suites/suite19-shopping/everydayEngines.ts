import Decimal from 'decimal.js';

export type ComparableUnit = 'g' | 'kg' | 'oz' | 'lb' | 'ml' | 'l' | 'fl_oz' | 'piece' | 'pack' | 'm' | 'cm';

function toBaseDim(qty: number, unit: ComparableUnit): {
  dim: 'mass' | 'volume' | 'count' | 'length';
  baseUnitLabel: string;
  baseQty: number;
} {
  switch (unit) {
    case 'g': return {dim: 'mass', baseUnitLabel: '100 g', baseQty: qty / 100};
    case 'kg': return {dim: 'mass', baseUnitLabel: '100 g', baseQty: qty * 10};
    case 'oz': return {dim: 'mass', baseUnitLabel: '100 g', baseQty: (qty * 28.34952) / 100};
    case 'lb': return {dim: 'mass', baseUnitLabel: '100 g', baseQty: (qty * 453.59237) / 100};
    case 'ml': return {dim: 'volume', baseUnitLabel: '100 mL', baseQty: qty / 100};
    case 'l': return {dim: 'volume', baseUnitLabel: '100 mL', baseQty: qty * 10};
    case 'fl_oz': return {dim: 'volume', baseUnitLabel: '100 mL', baseQty: (qty * 29.57353) / 100};
    case 'cm': return {dim: 'length', baseUnitLabel: '1 m', baseQty: qty / 100};
    case 'm': return {dim: 'length', baseUnitLabel: '1 m', baseQty: qty};
    case 'piece':
    case 'pack':
    default:
      return {dim: 'count', baseUnitLabel: '1 unit', baseQty: qty};
  }
}

export interface UnitOfferInput {
  id: string;
  label: string;
  price: string;
  qty: string;
  unit: ComparableUnit;
}

export function compareUnitPrices(offers: UnitOfferInput[]): {
  ok: true;
  baseUnitLabel: string;
  results: Array<{id: string; label: string; pricePerBase: string; rawPerBase: number; isBestValue: boolean}>;
} | {ok: false; error: string} {
  if (offers.length === 0) return {ok: false, error: 'Add at least one offer to compare.'};
  const dims = new Set<string>();
  let baseUnitLabel = '';
  const computed: Array<{id: string; label: string; rawPerBase: number; pricePerBase: string}> = [];

  for (const off of offers) {
    const price = Number(off.price);
    const qty = Number(off.qty);
    if (!Number.isFinite(price) || price < 0 || !Number.isFinite(qty) || qty <= 0) {
      return {ok: false, error: `Offer "${off.label}" needs a valid price (>=0) and quantity (>0).`};
    }
    const base = toBaseDim(qty, off.unit);
    dims.add(base.dim);
    baseUnitLabel = base.baseUnitLabel;
    const dPer = new Decimal(price).div(base.baseQty);
    computed.push({
      id: off.id,
      label: off.label,
      rawPerBase: dPer.toNumber(),
      pricePerBase: dPer.toFixed(4),
    });
  }

  if (dims.size > 1) {
    return {
      ok: false,
      error: `Incompatible dimensions detected (${Array.from(dims).join(', ')}). Compare weight-with-weight, volume-with-volume, length-with-length, or count-with-count.`,
    };
  }

  const minVal = Math.min(...computed.map((c) => c.rawPerBase));
  return {
    ok: true,
    baseUnitLabel,
    results: computed.map((c) => ({...c, isBestValue: Math.abs(c.rawPerBase - minVal) < 1e-9})),
  };
}

export function evaluateSequentialDiscounts(
  originalPriceStr: string,
  discountSteps: Array<{type: 'percent' | 'fixed'; value: string}>
): {
  ok: true;
  originalPrice: string;
  finalPrice: string;
  totalSavings: string;
  effectiveDiscountPct: string;
  stepsTrace: string[];
} | {ok: false; error: string} {
  const orig = Number(originalPriceStr);
  if (!Number.isFinite(orig) || orig <= 0) {
    return {ok: false, error: 'Original price must be > 0.'};
  }
  let current = new Decimal(orig);
  const trace: string[] = [];
  for (let i = 0; i < discountSteps.length; i++) {
    const st = discountSteps[i];
    const v = Number(st.value);
    if (!Number.isFinite(v) || v < 0) return {ok: false, error: `Discount step ${i + 1} cannot be negative.`};
    if (st.type === 'percent') {
      const cut = current.times(v).div(100);
      current = Decimal.max(0, current.minus(cut));
      trace.push(`Step ${i + 1}: -${v}% (-${cut.toFixed(2)}) -> ${current.toFixed(2)}`);
    } else {
      current = Decimal.max(0, current.minus(v));
      trace.push(`Step ${i + 1}: -$${v.toFixed(2)} -> ${current.toFixed(2)}`);
    }
  }
  const savings = new Decimal(orig).minus(current);
  const effPct = savings.div(orig).times(100);
  return {
    ok: true,
    originalPrice: new Decimal(orig).toFixed(2),
    finalPrice: current.toFixed(2),
    totalSavings: savings.toFixed(2),
    effectiveDiscountPct: effPct.toFixed(2),
    stepsTrace: trace,
  };
}

export function evaluateCouponRules(input: {
  eligibleSubtotal: string;
  excludedSubtotal: string;
  couponType: 'percent' | 'fixed';
  couponValue: string;
  minSpend: string;
  maxCap: string;
}): {
  eligible: boolean;
  reason: string;
  discountAmount: string;
  finalTotal: string;
} {
  const elig = new Decimal(Math.max(0, Number(input.eligibleSubtotal) || 0));
  const excl = new Decimal(Math.max(0, Number(input.excludedSubtotal) || 0));
  const val = new Decimal(Math.max(0, Number(input.couponValue) || 0));
  const minSpend = new Decimal(Math.max(0, Number(input.minSpend) || 0));
  const cap = Number(input.maxCap);
  const totalBefore = elig.plus(excl);

  if (elig.lt(minSpend)) {
    return {
      eligible: false,
      reason: `Eligible items (${elig.toFixed(2)}) are below minimum spend (${minSpend.toFixed(2)}).`,
      discountAmount: '0.00',
      finalTotal: totalBefore.toFixed(2),
    };
  }
  let disc = input.couponType === 'percent' ? elig.times(val).div(100) : Decimal.min(elig, val);
  if (Number.isFinite(cap) && cap > 0) {
    disc = Decimal.min(disc, cap);
  }
  disc = Decimal.min(elig, disc);
  const finalTotal = totalBefore.minus(disc);
  return {
    eligible: true,
    reason: 'Coupon rules satisfied on eligible items.',
    discountAmount: disc.toFixed(2),
    finalTotal: finalTotal.toFixed(2),
  };
}

export function calcWarrantyExpiry(purchaseYmd: string, durationValue: number, unit: 'months' | 'years', refYmd: string): {
  ok: true;
  expiryYmd: string;
  daysRemaining: number;
  status: 'Active' | 'Expiring Soon' | 'Expired';
} | {ok: false; error: string} {
  const p = new Date(`${purchaseYmd}T00:00:00Z`);
  const r = new Date(`${refYmd}T00:00:00Z`);
  if (Number.isNaN(p.getTime()) || Number.isNaN(r.getTime()) || durationValue < 0) {
    return {ok: false, error: 'Invalid purchase date or warranty duration.'};
  }
  const exp = new Date(p);
  if (unit === 'years') exp.setUTCFullYear(exp.getUTCFullYear() + Math.round(durationValue));
  else exp.setUTCMonth(exp.getUTCMonth() + Math.round(durationValue));
  const daysRemaining = Math.floor((exp.getTime() - r.getTime()) / 86400000);
  const status = daysRemaining < 0 ? 'Expired' : daysRemaining <= 30 ? 'Expiring Soon' : 'Active';
  return {ok: true, expiryYmd: exp.toISOString().slice(0, 10), daysRemaining, status};
}

export function calcReturnDeadline(purchaseYmd: string, windowDays: number, mode: 'calendar' | 'business', refYmd: string): {
  ok: true;
  deadlineYmd: string;
  daysRemaining: number;
} | {ok: false; error: string} {
  const p = new Date(`${purchaseYmd}T00:00:00Z`);
  const r = new Date(`${refYmd}T00:00:00Z`);
  if (Number.isNaN(p.getTime()) || Number.isNaN(r.getTime()) || windowDays < 0) {
    return {ok: false, error: 'Valid purchase date and non-negative return days required.'};
  }
  const dt = new Date(p);
  if (mode === 'calendar') {
    dt.setUTCDate(dt.getUTCDate() + Math.round(windowDays));
  } else {
    let added = 0;
    while (added < Math.round(windowDays)) {
      dt.setUTCDate(dt.getUTCDate() + 1);
      const day = dt.getUTCDay();
      if (day !== 0 && day !== 6) added++;
    }
  }
  return {
    ok: true,
    deadlineYmd: dt.toISOString().slice(0, 10),
    daysRemaining: Math.floor((dt.getTime() - r.getTime()) / 86400000),
  };
}

export type BillingCycle = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export function calcSubscriptionSummary(
  subs: Array<{amount: string; cycle: BillingCycle; active: boolean}>
): {monthlyEquivalent: string; annualTotal: string} {
  let annual = new Decimal(0);
  for (const s of subs) {
    if (!s.active) continue;
    const amt = Number(s.amount);
    if (!Number.isFinite(amt) || amt < 0) continue;
    const d = new Decimal(amt);
    if (s.cycle === 'weekly') annual = annual.plus(d.times(52));
    else if (s.cycle === 'monthly') annual = annual.plus(d.times(12));
    else if (s.cycle === 'quarterly') annual = annual.plus(d.times(4));
    else annual = annual.plus(d);
  }
  return {
    monthlyEquivalent: annual.div(12).toFixed(2),
    annualTotal: annual.toFixed(2),
  };
}

export function generateRecurringPayments(input: {
  amount: string;
  cycle: 'daily' | 'weekly' | 'monthly' | 'yearly';
  startYmd: string;
  endYmd: string;
}): {
  ok: true;
  dates: string[];
  occurrenceCount: number;
  totalAmount: string;
} | {ok: false; error: string} {
  const amt = Number(input.amount);
  const start = new Date(`${input.startYmd}T00:00:00Z`);
  const end = new Date(`${input.endYmd}T00:00:00Z`);
  if (!Number.isFinite(amt) || amt < 0 || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return {ok: false, error: 'Valid amount >= 0 and start <= end dates required.'};
  }
  const dates: string[] = [];
  const cur = new Date(start);
  let guard = 0;
  while (cur <= end && guard < 1000) {
    guard++;
    dates.push(cur.toISOString().slice(0, 10));
    if (input.cycle === 'daily') cur.setUTCDate(cur.getUTCDate() + 1);
    else if (input.cycle === 'weekly') cur.setUTCDate(cur.getUTCDate() + 7);
    else if (input.cycle === 'monthly') cur.setUTCMonth(cur.getUTCMonth() + 1);
    else cur.setUTCFullYear(cur.getUTCFullYear() + 1);
  }
  const total = new Decimal(amt).times(dates.length);
  return {ok: true, dates, occurrenceCount: dates.length, totalAmount: total.toFixed(2)};
}

export function splitBillExact(input: {
  subtotal: string;
  taxAmount: string;
  tipAmount: string;
  mode: 'equal' | 'percentage' | 'custom';
  participants: Array<{name: string; weightOrAmount: string}>;
}): {
  ok: true;
  grandTotal: string;
  shares: Array<{name: string; amount: string; roundingCentDelta: string}>;
  reconciledSum: string;
} | {ok: false; error: string} {
  if (input.participants.length === 0) return {ok: false, error: 'Add at least one participant.'};
  const sub = Number(input.subtotal);
  const tax = Number(input.taxAmount || '0');
  const tip = Number(input.tipAmount || '0');
  if (!Number.isFinite(sub) || sub < 0 || !Number.isFinite(tax) || tax < 0 || !Number.isFinite(tip) || tip < 0) {
    return {ok: false, error: 'Subtotal, tax, and tip must be non-negative.'};
  }
  const grand = new Decimal(sub).plus(tax).plus(tip);
  const grandCents = grand.times(100).round().toNumber();

  if (input.mode === 'custom') {
    const rawCents = input.participants.map((p) => {
      const n = Number(p.weightOrAmount);
      return Number.isFinite(n) && n >= 0 ? new Decimal(n).times(100).round().toNumber() : 0;
    });
    const sumCustom = rawCents.reduce((s, c) => s + c, 0);
    if (Math.abs(sumCustom - grandCents) > 1) {
      return {
        ok: false,
        error: `Custom split amounts sum to ${(sumCustom / 100).toFixed(2)}, which does not match bill total ${grand.toFixed(2)}.`,
      };
    }
    const diff = grandCents - sumCustom;
    const adjusted = rawCents.map((c, idx) => (idx === 0 ? c + diff : c));
    return {
      ok: true,
      grandTotal: grand.toFixed(2),
      shares: input.participants.map((p, idx) => ({
        name: p.name,
        amount: new Decimal(adjusted[idx]).div(100).toFixed(2),
        roundingCentDelta: idx === 0 && diff !== 0 ? `${diff > 0 ? '+' : ''}${(diff / 100).toFixed(2)}` : '0.00',
      })),
      reconciledSum: grand.toFixed(2),
    };
  }

  let weights: number[];
  if (input.mode === 'percentage') {
    weights = input.participants.map((p) => Math.max(0, Number(p.weightOrAmount) || 0));
    const sumPct = weights.reduce((s, w) => s + w, 0);
    if (Math.abs(sumPct - 100) > 0.05) {
      return {ok: false, error: `Percentages must sum to 100% (currently ${sumPct.toFixed(2)}%).`};
    }
  } else {
    weights = input.participants.map(() => 1);
  }

  const totalW = weights.reduce((s, w) => s + w, 0);
  const floors = weights.map((w) => Math.floor((grandCents * w) / totalW));
  let rem = grandCents - floors.reduce((s, c) => s + c, 0);
  const deltas = floors.map(() => 0);
  let i = 0;
  while (rem > 0) {
    floors[i % floors.length] += 1;
    deltas[i % floors.length] += 1;
    rem--;
    i++;
  }
  const sumCheck = floors.reduce((s, c) => s + c, 0);
  return {
    ok: true,
    grandTotal: grand.toFixed(2),
    shares: input.participants.map((p, idx) => ({
      name: p.name,
      amount: new Decimal(floors[idx]).div(100).toFixed(2),
      roundingCentDelta: deltas[idx] ? `+${(deltas[idx] / 100).toFixed(2)}` : '0.00',
    })),
    reconciledSum: new Decimal(sumCheck).div(100).toFixed(2),
  };
}

export function calcTipSplit(billStr: string, tipMode: 'percent' | 'fixed', tipValStr: string, people: number): {
  ok: true;
  tipAmount: string;
  grandTotal: string;
  perPerson: string;
} | {ok: false; error: string} {
  const bill = Number(billStr);
  const tipV = Number(tipValStr);
  if (!Number.isFinite(bill) || bill < 0 || !Number.isFinite(tipV) || tipV < 0 || people < 1) {
    return {ok: false, error: 'Bill >= 0, tip >= 0, and people >= 1 required.'};
  }
  const dBill = new Decimal(bill);
  const tip = tipMode === 'percent' ? dBill.times(tipV).div(100) : new Decimal(tipV);
  const grand = dBill.plus(tip);
  return {
    ok: true,
    tipAmount: tip.toFixed(2),
    grandTotal: grand.toFixed(2),
    perPerson: grand.div(Math.round(people)).toFixed(2),
  };
}

export const LAUNDRY_CATEGORY_WEIGHTS_KG: Array<{id: string; label: string; approxKg: number}> = [
  {id: 'tshirt', label: 'T-Shirt / Top (~0.18 kg)', approxKg: 0.18},
  {id: 'shirt', label: 'Button Shirt / Blouse (~0.25 kg)', approxKg: 0.25},
  {id: 'jeans', label: 'Jeans / Heavy Trousers (~0.65 kg)', approxKg: 0.65},
  {id: 'hoodie', label: 'Sweater / Hoodie (~0.55 kg)', approxKg: 0.55},
  {id: 'towel', label: 'Bath Towel (~0.50 kg)', approxKg: 0.5},
  {id: 'sheet', label: 'Bed Sheet (~0.70 kg)', approxKg: 0.7},
  {id: 'socks_undies', label: 'Socks / Underwear Pair (~0.07 kg)', approxKg: 0.07},
];

export function calcLaundryLoadWeight(items: Array<{qty: number; unitKg: number}>, washerCapacityKg: number): {
  totalKg: number;
  totalLb: number;
  capacityPct: number;
  overCapacity: boolean;
} {
  const totalKg = items.reduce((s, i) => s + Math.max(0, i.qty) * Math.max(0, i.unitKg), 0);
  const cap = Math.max(0.5, washerCapacityKg || 7);
  const pct = Math.round((totalKg / cap) * 100);
  return {
    totalKg: Number(totalKg.toFixed(2)),
    totalLb: Number((totalKg * 2.20462).toFixed(2)),
    capacityPct: pct,
    overCapacity: totalKg > cap,
  };
}

export function calcNextDueDateYmd(lastDoneYmd: string, intervalDays: number): string {
  const d = new Date(`${lastDoneYmd}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return 'Invalid';
  d.setUTCDate(d.getUTCDate() + Math.max(1, Math.round(intervalDays)));
  return d.toISOString().slice(0, 10);
}

export function advanceChoreRotation(participants: string[], currentIndex: number): {
  currentPerson: string;
  nextIndex: number;
  nextPerson: string;
} {
  if (participants.length === 0) return {currentPerson: 'Unassigned', nextIndex: 0, nextPerson: 'Unassigned'};
  const safeCur = ((currentIndex % participants.length) + participants.length) % participants.length;
  const nextIndex = (safeCur + 1) % participants.length;
  return {
    currentPerson: participants[safeCur],
    nextIndex,
    nextPerson: participants[nextIndex],
  };
}
