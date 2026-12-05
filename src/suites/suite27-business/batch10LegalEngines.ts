import Decimal from 'decimal.js';
import {diffLines, diffWords} from 'diff';

// =========================================================================
// SUITE 38 — LEGAL & CIVIC DOCUMENT ORGANISATION SHARED ENGINES (#951–#975)
// Strictly neutral administrative & informational tools. Never invent laws.
// =========================================================================

export function makeLegalId(prefix: string): string {
  const arr = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(arr);
  return `${prefix}_${Date.now()}_${arr[0].toString(36)}`;
}

// #952 Chronological Case Timeline Sorter
export interface TimelineEventItem {
  id: string;
  kind: 'b10_legal_timeline';
  caseRef?: string;
  date: string;
  event: string;
  description: string;
  evidenceRef: string;
  source: string;
  notes: string;
  createdAt: string;
}

export function sortChronologicalEvents<T extends {date: string; createdAt?: string}>(
  items: T[],
  direction: 'asc' | 'desc' = 'asc'
): T[] {
  return [...items].sort((a, b) => {
    const cmp = (a.date || '').localeCompare(b.date || '');
    if (cmp !== 0) return direction === 'asc' ? cmp : -cmp;
    return (a.createdAt || '').localeCompare(b.createdAt || '');
  });
}

// #953 User-Rule Legal / Administrative Deadline Calculator
export interface DeadlineCalcInput {
  startDateIso: string; // YYYY-MM-DD
  mode: 'calendar' | 'working';
  days: number;
  includeStartDate: boolean;
  excludeWeekdays: number[]; // e.g. [0, 6] for Sun/Sat
  userHolidayDates: string[]; // YYYY-MM-DD strings entered by user
  rollForwardNonWorkingEnd: boolean;
}

export interface DeadlineCalcResult {
  ok: boolean;
  error?: string;
  startDateIso: string;
  targetDateIso: string;
  calendarSpanDays: number;
  skippedDates: Array<{date: string; reason: string}>;
  ruleSummary: string;
}

export function addUtcDaysIso(dateIso: string, delta: number): string {
  const d = new Date(`${dateIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function calculateUserRuleDeadline(input: DeadlineCalcInput): DeadlineCalcResult {
  const fail = (error: string): DeadlineCalcResult => ({
    ok: false,
    error,
    startDateIso: input.startDateIso,
    targetDateIso: '',
    calendarSpanDays: 0,
    skippedDates: [],
    ruleSummary: '',
  });

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startDateIso)) {
    return fail('Enter a valid start date in YYYY-MM-DD format.');
  }
  const startDt = new Date(`${input.startDateIso}T00:00:00Z`);
  if (Number.isNaN(startDt.getTime())) return fail('Invalid start calendar date.');
  if (!Number.isInteger(input.days) || input.days < 0 || input.days > 3650) {
    return fail('Day count must be an integer between 0 and 3,650.');
  }

  const holidaySet = new Set(
    input.userHolidayDates.map((s) => s.trim()).filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s))
  );
  const excludedSet = new Set(input.excludeWeekdays);
  const skippedDates: Array<{date: string; reason: string}> = [];

  const isNonWorking = (iso: string): string | null => {
    const dt = new Date(`${iso}T00:00:00Z`);
    const day = dt.getUTCDay();
    if (holidaySet.has(iso)) return 'User holiday';
    if (excludedSet.has(day)) {
      const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      return `Excluded weekday (${names[day]})`;
    }
    return null;
  };

  let curIso = input.startDateIso;
  if (input.days === 0) {
    return {
      ok: true,
      startDateIso: input.startDateIso,
      targetDateIso: curIso,
      calendarSpanDays: 0,
      skippedDates: [],
      ruleSummary: 'Zero-day offset: target matches start date.',
    };
  }

  if (input.mode === 'calendar') {
    const offset = input.includeStartDate ? input.days - 1 : input.days;
    curIso = addUtcDaysIso(input.startDateIso, offset);
    if (input.rollForwardNonWorkingEnd) {
      while (true) {
        const reason = isNonWorking(curIso);
        if (!reason) break;
        skippedDates.push({date: curIso, reason});
        curIso = addUtcDaysIso(curIso, 1);
      }
    }
  } else {
    let counted = 0;
    if (input.includeStartDate) {
      const reason = isNonWorking(curIso);
      if (reason) skippedDates.push({date: curIso, reason});
      else counted = 1;
    }
    let guard = 0;
    while (counted < input.days && guard < 10000) {
      guard++;
      curIso = addUtcDaysIso(curIso, 1);
      const reason = isNonWorking(curIso);
      if (reason) {
        skippedDates.push({date: curIso, reason});
      } else {
        counted++;
      }
    }
    if (guard >= 10000) return fail('All weekdays appear excluded; cannot advance working days.');
  }

  const endDt = new Date(`${curIso}T00:00:00Z`);
  const calendarSpanDays = Math.round((endDt.getTime() - startDt.getTime()) / 86400000);
  const ruleSummary = `User-supplied rule: ${input.days} ${input.mode} days (${
    input.includeStartDate ? 'including start date' : 'excluding start date'
  }), ${holidaySet.size} user holiday(s), ${excludedSet.size} excluded weekday(s). Independently verify official procedural rules.`;

  return {
    ok: true,
    startDateIso: input.startDateIso,
    targetDateIso: curIso,
    calendarSpanDays,
    skippedDates,
    ruleSummary,
  };
}

// #955 File SHA-256 Helper (Read-only hashing)
export async function computeFileSha256Hex(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

// #960 Contract Renewal & Expiry Reminder Calculator
export interface ContractRenewalCalc {
  ok: boolean;
  error?: string;
  endDateIso: string;
  noticeDays: number;
  reminderDateIso: string;
  daysUntilEnd: number;
  daysUntilReminder: number;
  urgency: 'Expired / Past Due' | 'Notice Window Active' | 'Upcoming' | 'Long-Term';
}

export function calculateContractRenewalReminder(
  endDateIso: string,
  noticeDays: number,
  todayIso = new Date().toISOString().slice(0, 10)
): ContractRenewalCalc {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endDateIso)) {
    return {
      ok: false,
      error: 'Enter contract end date as YYYY-MM-DD.',
      endDateIso,
      noticeDays,
      reminderDateIso: '',
      daysUntilEnd: 0,
      daysUntilReminder: 0,
      urgency: 'Upcoming',
    };
  }
  const safeNotice = Math.max(0, Math.min(1825, Math.round(noticeDays)));
  const reminderDateIso = addUtcDaysIso(endDateIso, -safeNotice);
  const todayMs = new Date(`${todayIso}T00:00:00Z`).getTime();
  const endMs = new Date(`${endDateIso}T00:00:00Z`).getTime();
  const remMs = new Date(`${reminderDateIso}T00:00:00Z`).getTime();

  const daysUntilEnd = Math.round((endMs - todayMs) / 86400000);
  const daysUntilReminder = Math.round((remMs - todayMs) / 86400000);

  let urgency: ContractRenewalCalc['urgency'] = 'Long-Term';
  if (daysUntilEnd < 0) urgency = 'Expired / Past Due';
  else if (daysUntilReminder <= 0) urgency = 'Notice Window Active';
  else if (daysUntilReminder <= 30) urgency = 'Upcoming';

  return {
    ok: true,
    endDateIso,
    noticeDays: safeNotice,
    reminderDateIso,
    daysUntilEnd,
    daysUntilReminder,
    urgency,
  };
}

// #961 Agreement Draft Comparison
export function compareAgreementDrafts(draftA: string, draftB: string) {
  const wordDiffs = diffWords(draftA, draftB);
  const lineDiffs = diffLines(draftA, draftB);
  let addedClauses = 0;
  let removedClauses = 0;
  for (const part of lineDiffs) {
    const lines = part.value.split(/\r?\n/).filter((l) => l.trim().length > 0).length;
    if (part.added) addedClauses += lines;
    else if (part.removed) removedClauses += lines;
  }
  return {wordDiffs, lineDiffs, addedClauses, removedClauses};
}

// #967 Authority Verification Freshness Checker
export function checkContactVerificationStatus(
  verifiedDateIso: string,
  todayIso = new Date().toISOString().slice(0, 10)
): {status: 'Unverified' | 'Outdated (>365d)' | 'Recently Verified'; daysSince: number | null} {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(verifiedDateIso)) {
    return {status: 'Unverified', daysSince: null};
  }
  const vMs = new Date(`${verifiedDateIso}T00:00:00Z`).getTime();
  const tMs = new Date(`${todayIso}T00:00:00Z`).getTime();
  if (Number.isNaN(vMs)) return {status: 'Unverified', daysSince: null};
  const daysSince = Math.round((tMs - vMs) / 86400000);
  if (daysSince > 365) return {status: 'Outdated (>365d)', daysSince};
  return {status: 'Recently Verified', daysSince};
}

// #972 Legal Fee Total Summary (Decimal.js)
export function summarizeLegalFees(
  records: Array<{amount: number; paymentStatus: 'Paid' | 'Pending' | 'Reimbursed' | 'Waived'}>
) {
  let total = new Decimal(0);
  let paid = new Decimal(0);
  let pending = new Decimal(0);
  for (const r of records) {
    const amt = Number.isFinite(r.amount) && r.amount >= 0 ? new Decimal(r.amount) : new Decimal(0);
    total = total.add(amt);
    if (r.paymentStatus === 'Paid' || r.paymentStatus === 'Reimbursed') paid = paid.add(amt);
    else if (r.paymentStatus === 'Pending') pending = pending.add(amt);
  }
  return {
    total: total.toDecimalPlaces(2).toNumber(),
    paid: paid.toDecimalPlaces(2).toNumber(),
    pending: pending.toDecimalPlaces(2).toNumber(),
  };
}
