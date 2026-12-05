import Decimal from 'decimal.js';
import {PDFDocument, StandardFonts, rgb} from 'pdf-lib';

export interface BizLineItem {
  id: string;
  description: string;
  qty: number;
  unitPrice: number;
  discountPct?: number;
  taxPct?: number;
}

export interface CalcDocTotalsResult {
  ok: boolean;
  error?: string;
  subtotal: number;
  lineDiscounts: number;
  overallDiscount: number;
  taxableAmount: number;
  lineTaxes: number;
  overallTax: number;
  totalTax: number;
  grandTotal: number;
  lineTotals: Array<{id: string; gross: number; discount: number; net: number; tax: number; total: number}>;
}

export function calcDocumentTotals(
  items: BizLineItem[],
  overallDiscountPct = 0,
  overallTaxPct = 0
): CalcDocTotalsResult {
  const fail = (error: string): CalcDocTotalsResult => ({
    ok: false,
    error,
    subtotal: 0,
    lineDiscounts: 0,
    overallDiscount: 0,
    taxableAmount: 0,
    lineTaxes: 0,
    overallTax: 0,
    totalTax: 0,
    grandTotal: 0,
    lineTotals: [],
  });

  if (!items.length) return fail('Add at least one line item.');
  if (!Number.isFinite(overallDiscountPct) || overallDiscountPct < 0 || overallDiscountPct > 100) {
    return fail('Overall discount must be between 0% and 100%.');
  }
  if (!Number.isFinite(overallTaxPct) || overallTaxPct < 0 || overallTaxPct > 100) {
    return fail('Overall tax rate must be between 0% and 100%.');
  }

  let subtotal = new Decimal(0);
  let lineDiscounts = new Decimal(0);
  let lineTaxes = new Decimal(0);
  const lineTotals: CalcDocTotalsResult['lineTotals'] = [];

  for (const item of items) {
    if (!Number.isFinite(item.qty) || item.qty < 0 || !Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      return fail(`Invalid quantity or unit price for "${item.description || 'line item'}".`);
    }
    const dPct = Number(item.discountPct ?? 0);
    const tPct = Number(item.taxPct ?? 0);
    if (!Number.isFinite(dPct) || dPct < 0 || dPct > 100 || !Number.isFinite(tPct) || tPct < 0 || tPct > 100) {
      return fail(`Invalid discount or tax percentage for "${item.description || 'line item'}".`);
    }
    const gross = new Decimal(item.qty).mul(item.unitPrice);
    const disc = gross.mul(dPct).div(100);
    const net = gross.sub(disc);
    const tax = net.mul(tPct).div(100);
    const total = net.add(tax);

    subtotal = subtotal.add(gross);
    lineDiscounts = lineDiscounts.add(disc);
    lineTaxes = lineTaxes.add(tax);

    lineTotals.push({
      id: item.id,
      gross: gross.toDecimalPlaces(2).toNumber(),
      discount: disc.toDecimalPlaces(2).toNumber(),
      net: net.toDecimalPlaces(2).toNumber(),
      tax: tax.toDecimalPlaces(2).toNumber(),
      total: total.toDecimalPlaces(2).toNumber(),
    });
  }

  const afterLineDiscounts = subtotal.sub(lineDiscounts);
  const overallDiscount = afterLineDiscounts.mul(overallDiscountPct).div(100);
  const taxableAmount = afterLineDiscounts.sub(overallDiscount);
  const overallTax = taxableAmount.mul(overallTaxPct).div(100);
  const totalTax = lineTaxes.add(overallTax);
  const grandTotal = taxableAmount.add(totalTax);

  return {
    ok: true,
    subtotal: subtotal.toDecimalPlaces(2).toNumber(),
    lineDiscounts: lineDiscounts.toDecimalPlaces(2).toNumber(),
    overallDiscount: overallDiscount.toDecimalPlaces(2).toNumber(),
    taxableAmount: taxableAmount.toDecimalPlaces(2).toNumber(),
    lineTaxes: lineTaxes.toDecimalPlaces(2).toNumber(),
    overallTax: overallTax.toDecimalPlaces(2).toNumber(),
    totalTax: totalTax.toDecimalPlaces(2).toNumber(),
    grandTotal: grandTotal.toDecimalPlaces(2).toNumber(),
    lineTotals,
  };
}

export function formatMoney(amount: number, currencyCode = 'USD'): string {
  const safeAmt = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currencyCode || 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeAmt);
  } catch {
    return `${currencyCode || ''} ${safeAmt.toFixed(2)}`.trim();
  }
}

export interface PartialPaymentEntry {
  id: string;
  amount: number;
  dateYmd: string;
  note?: string;
}

export function calcPaymentBalance(
  totalAmount: number,
  payments: PartialPaymentEntry[],
  dueDateYmd: string,
  refYmd = new Date().toISOString().slice(0, 10)
): {
  ok: boolean;
  error?: string;
  totalPaid: number;
  remainingBalance: number;
  status: 'Paid' | 'Overdue' | 'Partial' | 'Pending';
  daysOverdue: number;
} {
  if (!Number.isFinite(totalAmount) || totalAmount < 0) {
    return {ok: false, error: 'Amount due must be non-negative.', totalPaid: 0, remainingBalance: 0, status: 'Pending', daysOverdue: 0};
  }
  let paid = new Decimal(0);
  for (const p of payments) {
    if (!Number.isFinite(p.amount) || p.amount < 0) {
      return {ok: false, error: 'Payment entries cannot be negative.', totalPaid: 0, remainingBalance: 0, status: 'Pending', daysOverdue: 0};
    }
    paid = paid.add(p.amount);
  }
  const rem = Decimal.max(0, new Decimal(totalAmount).sub(paid));
  const totalPaidNum = paid.toDecimalPlaces(2).toNumber();
  const remNum = rem.toDecimalPlaces(2).toNumber();

  let daysOverdue = 0;
  if (dueDateYmd && refYmd) {
    const dueMs = new Date(`${dueDateYmd}T00:00:00Z`).getTime();
    const refMs = new Date(`${refYmd}T00:00:00Z`).getTime();
    if (!Number.isNaN(dueMs) && !Number.isNaN(refMs) && refMs > dueMs) {
      daysOverdue = Math.floor((refMs - dueMs) / 86400000);
    }
  }

  let status: 'Paid' | 'Overdue' | 'Partial' | 'Pending' = 'Pending';
  if (remNum <= 0) status = 'Paid';
  else if (daysOverdue > 0) status = 'Overdue';
  else if (totalPaidNum > 0) status = 'Partial';

  return {ok: true, totalPaid: totalPaidNum, remainingBalance: remNum, status, daysOverdue};
}

export type StockMovementType = 'Purchase' | 'Sale' | 'Return' | 'Transfer' | 'Adjustment' | 'Damaged';

export interface StockMovementEntry {
  id: string;
  sku: string;
  type: StockMovementType;
  quantity: number;
  timestamp: string;
  reference: string;
  notes: string;
}

export function calcStockLedgerBalance(
  openingStock: number,
  movements: StockMovementEntry[],
  reorderThreshold = 0
): {
  openingStock: number;
  received: number;
  issued: number;
  damaged: number;
  adjustmentsNet: number;
  currentBalance: number;
  belowReorder: boolean;
} {
  let received = new Decimal(0);
  let issued = new Decimal(0);
  let damaged = new Decimal(0);
  let adjustmentsNet = new Decimal(0);
  let balance = new Decimal(Number.isFinite(openingStock) ? openingStock : 0);

  for (const m of movements) {
    const q = Number(m.quantity);
    if (!Number.isFinite(q)) continue;
    const absQ = new Decimal(Math.abs(q));
    if (m.type === 'Purchase' || m.type === 'Return') {
      received = received.add(absQ);
      balance = balance.add(absQ);
    } else if (m.type === 'Sale' || m.type === 'Transfer') {
      issued = issued.add(absQ);
      balance = balance.sub(absQ);
    } else if (m.type === 'Damaged') {
      damaged = damaged.add(absQ);
      issued = issued.add(absQ);
      balance = balance.sub(absQ);
    } else if (m.type === 'Adjustment') {
      const signed = new Decimal(q);
      adjustmentsNet = adjustmentsNet.add(signed);
      if (q >= 0) received = received.add(signed);
      else issued = issued.add(signed.abs());
      balance = balance.add(signed);
    }
  }

  const currentBalance = balance.toDecimalPlaces(4).toNumber();
  return {
    openingStock: Number.isFinite(openingStock) ? openingStock : 0,
    received: received.toDecimalPlaces(4).toNumber(),
    issued: issued.toDecimalPlaces(4).toNumber(),
    damaged: damaged.toDecimalPlaces(4).toNumber(),
    adjustmentsNet: adjustmentsNet.toDecimalPlaces(4).toNumber(),
    currentBalance,
    belowReorder: currentBalance <= reorderThreshold,
  };
}

export type SupportedBarcodeType = 'CODE128' | 'CODE39' | 'EAN13' | 'EAN8' | 'UPC';

export function validateBarcodeValue(
  rawCode: string,
  format: SupportedBarcodeType
): {ok: boolean; error?: string; normalized: string} {
  const code = rawCode.trim();
  if (!code) return {ok: false, error: 'Barcode value cannot be empty.', normalized: ''};

  const gs1CheckDigit = (digits: string) => {
    let sum = 0;
    const len = digits.length;
    for (let i = 0; i < len - 1; i++) {
      const d = Number(digits[i]);
      const fromRight = len - 1 - i;
      sum += d * (fromRight % 2 === 1 ? 3 : 1);
    }
    return (10 - (sum % 10)) % 10;
  };

  if (format === 'EAN13') {
    if (!/^\d{12,13}$/.test(code)) return {ok: false, error: 'EAN-13 requires 12 or 13 digits.', normalized: code};
    if (code.length === 13) {
      const expected = gs1CheckDigit(code);
      if (Number(code[12]) !== expected) {
        return {ok: false, error: `Invalid EAN-13 check digit (expected ${expected}).`, normalized: code};
      }
      return {ok: true, normalized: code};
    }
    const cd = gs1CheckDigit(`${code}0`);
    return {ok: true, normalized: `${code}${cd}`};
  }
  if (format === 'EAN8') {
    if (!/^\d{7,8}$/.test(code)) return {ok: false, error: 'EAN-8 requires 7 or 8 digits.', normalized: code};
    if (code.length === 8) {
      const expected = gs1CheckDigit(code);
      if (Number(code[7]) !== expected) {
        return {ok: false, error: `Invalid EAN-8 check digit (expected ${expected}).`, normalized: code};
      }
      return {ok: true, normalized: code};
    }
    const cd = gs1CheckDigit(`${code}0`);
    return {ok: true, normalized: `${code}${cd}`};
  }
  if (format === 'UPC') {
    if (!/^\d{11,12}$/.test(code)) return {ok: false, error: 'UPC-A requires 11 or 12 digits.', normalized: code};
    if (code.length === 12) {
      const expected = gs1CheckDigit(code);
      if (Number(code[11]) !== expected) {
        return {ok: false, error: `Invalid UPC-A check digit (expected ${expected}).`, normalized: code};
      }
      return {ok: true, normalized: code};
    }
    const cd = gs1CheckDigit(`${code}0`);
    return {ok: true, normalized: `${code}${cd}`};
  }
  if (format === 'CODE39') {
    if (!/^[0-9A-Z\-. $/+%]+$/i.test(code)) {
      return {ok: false, error: 'CODE 39 supports 0–9, A–Z, space, and - . $ / + % only.', normalized: code};
    }
    return {ok: true, normalized: code.toUpperCase()};
  }
  if (/[\r\n\0]/.test(code)) {
    return {ok: false, error: 'CODE 128 cannot contain newlines or null bytes.', normalized: code};
  }
  return {ok: true, normalized: code};
}

export interface ShiftScheduleEntry {
  id: string;
  employee: string;
  dateYmd: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  role: string;
}

function toMinutes(hhmm: string): number | null {
  const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function calcShiftDurationMinutes(startTime: string, endTime: string, breakMinutes = 0): {
  ok: boolean;
  error?: string;
  grossMinutes: number;
  netMinutes: number;
  crossedMidnight: boolean;
} {
  const s = toMinutes(startTime);
  const e = toMinutes(endTime);
  if (s === null || e === null) {
    return {ok: false, error: 'Enter valid HH:MM start and end times.', grossMinutes: 0, netMinutes: 0, crossedMidnight: false};
  }
  let gross = e - s;
  let crossedMidnight = false;
  if (gross <= 0) {
    gross += 1440;
    crossedMidnight = true;
  }
  const brk = Math.max(0, Number(breakMinutes) || 0);
  if (brk > gross) {
    return {ok: false, error: 'Break duration exceeds total interval length.', grossMinutes: gross, netMinutes: 0, crossedMidnight};
  }
  return {ok: true, grossMinutes: gross, netMinutes: gross - brk, crossedMidnight};
}

export function detectShiftOverlaps(shifts: ShiftScheduleEntry[]): Array<{
  a: ShiftScheduleEntry;
  b: ShiftScheduleEntry;
  overlapMinutes: number;
}> {
  const byEmp = new Map<string, Array<{entry: ShiftScheduleEntry; startEpochMin: number; endEpochMin: number}>>();
  for (const s of shifts) {
    const startM = toMinutes(s.startTime);
    const endM = toMinutes(s.endTime);
    if (startM === null || endM === null || !s.dateYmd) continue;
    const dayMs = new Date(`${s.dateYmd}T00:00:00Z`).getTime();
    if (Number.isNaN(dayMs)) continue;
    const baseMin = Math.floor(dayMs / 60000);
    const dur = endM <= startM ? endM + 1440 - startM : endM - startM;
    const empKey = s.employee.trim().toLowerCase();
    if (!empKey) continue;
    const arr = byEmp.get(empKey) || [];
    arr.push({entry: s, startEpochMin: baseMin + startM, endEpochMin: baseMin + startM + dur});
    byEmp.set(empKey, arr);
  }

  const overlaps: Array<{a: ShiftScheduleEntry; b: ShiftScheduleEntry; overlapMinutes: number}> = [];
  for (const list of byEmp.values()) {
    list.sort((x, y) => x.startEpochMin - y.startEpochMin);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (list[j].startEpochMin < list[i].endEpochMin) {
          const ov = Math.min(list[i].endEpochMin, list[j].endEpochMin) - list[j].startEpochMin;
          if (ov > 0) overlaps.push({a: list[i].entry, b: list[j].entry, overlapMinutes: ov});
        }
      }
    }
  }
  return overlaps;
}

export interface LeaveRequestEntry {
  id: string;
  employee: string;
  leaveType: string;
  startDateYmd: string;
  endDateYmd: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  reason: string;
}

export function calcLeaveDaysInclusive(startYmd: string, endYmd: string): {ok: boolean; error?: string; days: number} {
  const s = new Date(`${startYmd}T00:00:00Z`).getTime();
  const e = new Date(`${endYmd}T00:00:00Z`).getTime();
  if (Number.isNaN(s) || Number.isNaN(e)) return {ok: false, error: 'Enter valid start and end dates.', days: 0};
  if (e < s) return {ok: false, error: 'End date cannot precede start date.', days: 0};
  return {ok: true, days: Math.floor((e - s) / 86400000) + 1};
}

export function detectLeaveOverlaps(requests: LeaveRequestEntry[]): Array<{
  a: LeaveRequestEntry;
  b: LeaveRequestEntry;
  overlapDays: number;
}> {
  const byEmp = new Map<string, Array<{req: LeaveRequestEntry; s: number; e: number}>>();
  for (const r of requests) {
    if (r.status === 'Rejected') continue;
    const s = new Date(`${r.startDateYmd}T00:00:00Z`).getTime();
    const e = new Date(`${r.endDateYmd}T00:00:00Z`).getTime();
    if (Number.isNaN(s) || Number.isNaN(e) || e < s) continue;
    const key = r.employee.trim().toLowerCase();
    if (!key) continue;
    const arr = byEmp.get(key) || [];
    arr.push({req: r, s, e});
    byEmp.set(key, arr);
  }
  const overlaps: Array<{a: LeaveRequestEntry; b: LeaveRequestEntry; overlapDays: number}> = [];
  for (const list of byEmp.values()) {
    list.sort((x, y) => x.s - y.s);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const startMax = Math.max(list[i].s, list[j].s);
        const endMin = Math.min(list[i].e, list[j].e);
        if (endMin >= startMax) {
          const days = Math.floor((endMin - startMax) / 86400000) + 1;
          overlaps.push({a: list[i].req, b: list[j].req, overlapDays: days});
        }
      }
    }
  }
  return overlaps;
}

export interface WorkIntervalInput {
  id: string;
  label: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
}

export function calcWorkHoursBreakdown(
  intervals: WorkIntervalInput[],
  overtimeThresholdHours = 40
): {
  ok: boolean;
  error?: string;
  totalMinutes: number;
  totalHours: number;
  regularHours: number;
  overtimeHours: number;
  perInterval: Array<{id: string; label: string; netMinutes: number; netHours: number; crossedMidnight: boolean}>;
  methodSummary: string;
} {
  if (!intervals.length) {
    return {ok: false, error: 'Add at least one work interval.', totalMinutes: 0, totalHours: 0, regularHours: 0, overtimeHours: 0, perInterval: [], methodSummary: ''};
  }
  const perInterval: Array<{id: string; label: string; netMinutes: number; netHours: number; crossedMidnight: boolean}> = [];
  let totalMinutes = 0;

  for (const iv of intervals) {
    const res = calcShiftDurationMinutes(iv.startTime, iv.endTime, iv.breakMinutes);
    if (!res.ok) {
      return {ok: false, error: `${iv.label || 'Interval'}: ${res.error}`, totalMinutes: 0, totalHours: 0, regularHours: 0, overtimeHours: 0, perInterval: [], methodSummary: ''};
    }
    totalMinutes += res.netMinutes;
    perInterval.push({
      id: iv.id,
      label: iv.label,
      netMinutes: res.netMinutes,
      netHours: Number((res.netMinutes / 60).toFixed(2)),
      crossedMidnight: res.crossedMidnight,
    });
  }

  const totalHours = Number((totalMinutes / 60).toFixed(2));
  const thresh = Math.max(0, Number(overtimeThresholdHours) || 0);
  const regularHours = Number(Math.min(thresh, totalHours).toFixed(2));
  const overtimeHours = Number(Math.max(0, totalHours - thresh).toFixed(2));

  return {
    ok: true,
    totalMinutes,
    totalHours,
    regularHours,
    overtimeHours,
    perInterval,
    methodSummary: `Net interval minutes = (End - Start; +1440m if End <= Start overnight) - Break min. Overtime = max(0, Total Hours - ${thresh}h).`,
  };
}

export function calcBizExpiryStatus(
  expiryYmd: string,
  warnDays = 30,
  todayYmd = new Date().toISOString().slice(0, 10)
): {daysRemaining: number | null; status: 'Expired' | 'Expiring Soon' | 'Active' | 'No Expiry'} {
  if (!expiryYmd) return {daysRemaining: null, status: 'No Expiry'};
  const exp = new Date(`${expiryYmd}T00:00:00Z`).getTime();
  const tod = new Date(`${todayYmd}T00:00:00Z`).getTime();
  if (Number.isNaN(exp) || Number.isNaN(tod)) return {daysRemaining: null, status: 'No Expiry'};
  const diff = Math.floor((exp - tod) / 86400000);
  if (diff < 0) return {daysRemaining: diff, status: 'Expired'};
  if (diff <= warnDays) return {daysRemaining: diff, status: 'Expiring Soon'};
  return {daysRemaining: diff, status: 'Active'};
}

export function calcKpiPerformance(
  target: number,
  actual: number,
  direction: 'higher_better' | 'lower_better' = 'higher_better'
): {
  ok: boolean;
  error?: string;
  achievementPct: number;
  variance: number;
  status: 'Target Met' | 'Near Target' | 'Below Target';
} {
  if (!Number.isFinite(target) || !Number.isFinite(actual) || target === 0) {
    return {ok: false, error: 'Enter finite numeric target (non-zero) and actual value.', achievementPct: 0, variance: 0, status: 'Below Target'};
  }
  const t = new Decimal(target);
  const a = new Decimal(actual);
  const variance = a.sub(t).toDecimalPlaces(2).toNumber();
  const pct = direction === 'higher_better'
    ? a.div(t).mul(100)
    : t.div(a.eq(0) ? new Decimal(1e-9) : a).mul(100);
  const achievementPct = pct.toDecimalPlaces(1).toNumber();
  const status: 'Target Met' | 'Near Target' | 'Below Target' =
    achievementPct >= 100 ? 'Target Met' : achievementPct >= 80 ? 'Near Target' : 'Below Target';
  return {ok: true, achievementPct, variance, status};
}

export function toWinAnsiSafe(text: string): string {
  return text
    .replace(/₹/g, 'Rs.')
    .replace(/€/g, 'EUR ')
    .replace(/£/g, 'GBP ')
    .replace(/¥/g, 'JPY ')
    .replace(/[—–]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/→/g, '->')
    .replace(/•/g, '*')
    .replace(/[^\x20-\xFF]/g, '?');
}

export async function generateStructuredPdf(
  title: string,
  subtitle: string,
  blocks: Array<{heading?: string; lines: string[]}>,
  footerNote = 'User-generated document created offline in EVERYTHING'
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const pageW = 595.28;
  const pageH = 841.89;
  const margin = 44;
  const maxW = pageW - margin * 2;
  let page = doc.addPage([pageW, pageH]);
  let y = pageH - margin;

  const ensureSpace = (needed: number) => {
    if (y - needed < margin + 24) {
      page = doc.addPage([pageW, pageH]);
      y = pageH - margin;
    }
  };

  const wrapLine = (txt: string, fontSize: number, useBold = false) => {
    const f = useBold ? bold : regular;
    const words = toWinAnsiSafe(txt).split(/\s+/);
    const out: string[] = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (f.widthOfTextAtSize(test, fontSize) <= maxW) cur = test;
      else {
        if (cur) out.push(cur);
        cur = w;
      }
    }
    if (cur) out.push(cur);
    return out.length ? out : [''];
  };

  page.drawText(toWinAnsiSafe(title), {x: margin, y, size: 18, font: bold, color: rgb(0.08, 0.12, 0.22)});
  y -= 20;
  if (subtitle) {
    for (const ln of wrapLine(subtitle, 10)) {
      page.drawText(ln, {x: margin, y, size: 10, font: regular, color: rgb(0.35, 0.4, 0.48)});
      y -= 14;
    }
  }
  page.drawLine({start: {x: margin, y: y - 4}, end: {x: pageW - margin, y: y - 4}, thickness: 0.75, color: rgb(0.82, 0.85, 0.9)});
  y -= 20;

  for (const b of blocks) {
    if (b.heading) {
      ensureSpace(24);
      page.drawText(toWinAnsiSafe(b.heading), {x: margin, y, size: 12, font: bold, color: rgb(0.1, 0.16, 0.28)});
      y -= 16;
    }
    for (const raw of b.lines) {
      const wrapped = wrapLine(raw, 10);
      for (const ln of wrapped) {
        ensureSpace(15);
        page.drawText(ln, {x: margin, y, size: 10, font: regular, color: rgb(0.15, 0.18, 0.24)});
        y -= 14;
      }
    }
    y -= 8;
  }

  const pages = doc.getPages();
  pages.forEach((p, idx) => {
    p.drawText(`${toWinAnsiSafe(footerNote)} | Page ${idx + 1} of ${pages.length}`, {
      x: margin,
      y: 22,
      size: 8,
      font: regular,
      color: rgb(0.5, 0.55, 0.62),
    });
  });

  return doc.save();
}
