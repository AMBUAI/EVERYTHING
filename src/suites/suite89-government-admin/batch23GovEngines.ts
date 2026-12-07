import Decimal from 'decimal.js';

/**
 * Adds N working days (Mon–Fri) to a YYYY-MM-DD date, skipping weekends and optional holiday YYYY-MM-DD strings.
 */
export function addWorkingDaysYmd(startYmd: string, workingDays: number, holidaysYmd: string[] = []): string {
  const dt = new Date(`${startYmd}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return startYmd;
  const holidaySet = new Set(holidaysYmd.map((h) => h.trim()).filter(Boolean));
  let remaining = Math.max(0, Math.round(workingDays));
  while (remaining > 0) {
    dt.setUTCDate(dt.getUTCDate() + 1);
    const day = dt.getUTCDay();
    const ymd = dt.toISOString().slice(0, 10);
    if (day !== 0 && day !== 6 && !holidaySet.has(ymd)) {
      remaining--;
    }
  }
  return dt.toISOString().slice(0, 10);
}

export interface BudgetLineInput {
  id: string;
  department: string;
  allocated: number;
  expended: number;
}

export function analyseBudgetUtilisation(lines: BudgetLineInput[]) {
  let totalAllocated = new Decimal(0);
  let totalExpended = new Decimal(0);

  const items = lines.map((l) => {
    const alloc = new Decimal(Math.max(0, l.allocated || 0));
    const exp = new Decimal(Math.max(0, l.expended || 0));
    const remaining = alloc.minus(exp);
    const pct = alloc.gt(0) ? exp.div(alloc).mul(100) : new Decimal(0);
    totalAllocated = totalAllocated.plus(alloc);
    totalExpended = totalExpended.plus(exp);
    return {
      ...l,
      remaining: Number(remaining.toFixed(2)),
      utilisationPct: Number(pct.toFixed(1)),
      overBudget: exp.gt(alloc),
    };
  });

  const totalRemaining = totalAllocated.minus(totalExpended);
  const overallPct = totalAllocated.gt(0) ? totalExpended.div(totalAllocated).mul(100) : new Decimal(0);

  return {
    items,
    totalAllocated: Number(totalAllocated.toFixed(2)),
    totalExpended: Number(totalExpended.toFixed(2)),
    totalRemaining: Number(totalRemaining.toFixed(2)),
    overallUtilisationPct: Number(overallPct.toFixed(1)),
  };
}

export function calcRecordRetention(recordDateYmd: string, retentionYears: number, refDateYmd: string) {
  const base = new Date(`${recordDateYmd}T00:00:00Z`);
  const ref = new Date(`${refDateYmd}T00:00:00Z`);
  if (Number.isNaN(base.getTime()) || Number.isNaN(ref.getTime())) {
    return {eligibleDateYmd: 'Invalid Date', eligibleForReview: false, daysUntilReview: 0};
  }
  const yrs = Math.max(0, Math.round(retentionYears));
  const reviewDt = new Date(Date.UTC(base.getUTCFullYear() + yrs, base.getUTCMonth(), base.getUTCDate()));
  const daysUntilReview = Math.round((reviewDt.getTime() - ref.getTime()) / 86400000);
  return {
    eligibleDateYmd: reviewDt.toISOString().slice(0, 10),
    eligibleForReview: daysUntilReview <= 0,
    daysUntilReview,
  };
}

export function analyseInfoRequestDeadline(
  receivedYmd: string,
  targetWorkingDays: number,
  todayRefYmd: string,
  holidaysYmd: string[] = []
) {
  const dueDateYmd = addWorkingDaysYmd(receivedYmd, targetWorkingDays, holidaysYmd);
  const dueMs = new Date(`${dueDateYmd}T00:00:00Z`).getTime();
  const refMs = new Date(`${todayRefYmd}T00:00:00Z`).getTime();
  const calendarDaysRemaining =
    Number.isFinite(dueMs) && Number.isFinite(refMs) ? Math.round((dueMs - refMs) / 86400000) : 0;
  return {
    dueDateYmd,
    calendarDaysRemaining,
    overdue: calendarDaysRemaining < 0,
  };
}
