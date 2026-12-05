import Decimal from 'decimal.js';

export interface ConflictPartyRecord {
  id: string;
  source: string;
  matterRef: string;
  partyName: string;
  role: string;
}

export interface ConflictMatchResult {
  record: ConflictPartyRecord;
  matchReason: string;
  reviewLabel: 'Potential Match — Requires Professional Lawyer Review';
}

function normalizePartyName(s: string): string {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(ltd|llc|inc|corp|plc|co|the)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function checkLegalConflicts(queryName: string, records: ConflictPartyRecord[]): ConflictMatchResult[] {
  const normQ = normalizePartyName(queryName);
  if (!normQ || normQ.length < 2) return [];
  const qTokens = normQ.split(' ').filter((t) => t.length >= 3);
  const matches: ConflictMatchResult[] = [];

  for (const rec of records) {
    const normR = normalizePartyName(rec.partyName);
    if (!normR) continue;
    if (normR === normQ) {
      matches.push({record: rec, matchReason: 'Exact normalized name match', reviewLabel: 'Potential Match — Requires Professional Lawyer Review'});
      continue;
    }
    if (normR.includes(normQ) || normQ.includes(normR)) {
      matches.push({record: rec, matchReason: 'Substring name match', reviewLabel: 'Potential Match — Requires Professional Lawyer Review'});
      continue;
    }
    const rTokens = normR.split(' ').filter((t) => t.length >= 3);
    const shared = qTokens.filter((t) => rTokens.includes(t));
    if (shared.length > 0 && (shared.length >= 2 || shared[0].length >= 5)) {
      matches.push({
        record: rec,
        matchReason: `Shared name token(s): ${shared.join(', ')}`,
        reviewLabel: 'Potential Match — Requires Professional Lawyer Review',
      });
    }
  }
  return matches;
}

export function calcLimitationDate(params: {
  triggerDateYmd: string;
  years: number;
  months: number;
  days: number;
}): {candidateDeadlineYmd: string; valid: boolean} {
  const parts = params.triggerDateYmd.split('-').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return {candidateDeadlineYmd: '', valid: false};
  }
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  if (Number.isNaN(dt.getTime())) return {candidateDeadlineYmd: '', valid: false};
  dt.setUTCFullYear(dt.getUTCFullYear() + Math.trunc(params.years || 0));
  dt.setUTCMonth(dt.getUTCMonth() + Math.trunc(params.months || 0));
  dt.setUTCDate(dt.getUTCDate() + Math.trunc(params.days || 0));
  return {
    candidateDeadlineYmd: dt.toISOString().slice(0, 10),
    valid: true,
  };
}

export function mergeLegalTemplate(templateText: string, fields: Record<string, string>): {
  mergedText: string;
  placeholdersFound: string[];
  unfilledPlaceholders: string[];
} {
  const found = new Set<string>();
  const unfilled = new Set<string>();
  const regex = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;
  const merged = String(templateText || '').replace(regex, (_, key: string) => {
    found.add(key);
    const val = fields[key];
    if (val && val.trim().length > 0) return val;
    unfilled.add(key);
    return `{{${key}}}`;
  });
  return {
    mergedText: merged,
    placeholdersFound: Array.from(found),
    unfilledPlaceholders: Array.from(unfilled),
  };
}

export function formatAuthorityCitation(params: {
  style: 'OSCOLA-like' | 'Bluebook-like' | 'Plain Structured';
  authorityType: 'Case' | 'Statute' | 'Regulation';
  title: string;
  year: string;
  citationRef: string;
  pinpoint?: string;
}): string {
  const t = params.title.trim();
  const y = params.year.trim();
  const c = params.citationRef.trim();
  const p = (params.pinpoint || '').trim();
  if (!t) return '';
  if (params.style === 'OSCOLA-like') {
    if (params.authorityType === 'Case') return `${t} [${y}] ${c}${p ? `, [${p}]` : ''}`.trim();
    return `${t} ${y}${c ? `, ${c}` : ''}${p ? ` ${p}` : ''}`.trim();
  }
  if (params.style === 'Bluebook-like') {
    return `${t}${c ? `, ${c}` : ''}${p ? `, at ${p}` : ''}${y ? ` (${y})` : ''}`.trim();
  }
  return `${t}${y ? ` (${y})` : ''}${c ? ` — ${c}` : ''}${p ? ` [Pinpoint: ${p}]` : ''}`.trim();
}

export function calcLegalBillingSummary(params: {
  timeEntries: Array<{hours: number; hourlyRate: number}>;
  fixedFees: number;
  billableExpenses: number;
  taxPercent: number;
}): {
  timeFeeTotal: number;
  fixedFees: number;
  billableExpenses: number;
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
} {
  let timeSum = new Decimal(0);
  for (const e of params.timeEntries) {
    timeSum = timeSum.plus(new Decimal(Math.max(0, e.hours)).mul(Math.max(0, e.hourlyRate)));
  }
  const fixed = new Decimal(Math.max(0, params.fixedFees));
  const exp = new Decimal(Math.max(0, params.billableExpenses));
  const sub = timeSum.plus(fixed).plus(exp);
  const tax = sub.mul(Math.max(0, params.taxPercent)).div(100);
  return {
    timeFeeTotal: Number(timeSum.toFixed(2)),
    fixedFees: Number(fixed.toFixed(2)),
    billableExpenses: Number(exp.toFixed(2)),
    subtotal: Number(sub.toFixed(2)),
    taxAmount: Number(tax.toFixed(2)),
    grandTotal: Number(sub.plus(tax).toFixed(2)),
  };
}

export function computeTrustLedger(entries: Array<{
  id: string;
  date: string;
  matterRef: string;
  txType: 'Deposit' | 'Withdrawal';
  amount: number;
}>): {
  totalDeposits: number;
  totalWithdrawals: number;
  closingBalance: number;
  hasNegativeViolation: boolean;
  runningRows: Array<{id: string; signedAmount: number; runningBalance: number}>;
} {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  let bal = new Decimal(0);
  let dep = new Decimal(0);
  let wdr = new Decimal(0);
  let violation = false;
  const rows: Array<{id: string; signedAmount: number; runningBalance: number}> = [];

  for (const e of sorted) {
    const amt = new Decimal(Math.max(0, e.amount));
    if (e.txType === 'Deposit') {
      dep = dep.plus(amt);
      bal = bal.plus(amt);
    } else {
      wdr = wdr.plus(amt);
      bal = bal.minus(amt);
    }
    if (bal.lt(0)) violation = true;
    rows.push({
      id: e.id,
      signedAmount: e.txType === 'Deposit' ? Number(amt.toFixed(2)) : Number(amt.neg().toFixed(2)),
      runningBalance: Number(bal.toFixed(2)),
    });
  }
  return {
    totalDeposits: Number(dep.toFixed(2)),
    totalWithdrawals: Number(wdr.toFixed(2)),
    closingBalance: Number(bal.toFixed(2)),
    hasNegativeViolation: violation,
    runningRows: rows,
  };
}

export function canArchiveLegalMatter(params: {
  allFilesIndexed: boolean;
  trustBalanceCleared: boolean;
  finalFeeNoteIssued: boolean;
  openTasksCount: number;
}): {allowed: boolean; blockingReason: string | null} {
  if (params.openTasksCount > 0) {
    return {allowed: false, blockingReason: `${params.openTasksCount} matter deadline/task item(s) still open.`};
  }
  if (!params.allFilesIndexed || !params.trustBalanceCleared || !params.finalFeeNoteIssued) {
    return {allowed: false, blockingReason: 'All mandatory closure verification checkboxes must be completed first.'};
  }
  return {allowed: true, blockingReason: null};
}
