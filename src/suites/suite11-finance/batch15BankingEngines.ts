import Decimal from 'decimal.js';

// ============================================================================
// #1428 Bank Statement CSV Parser & Duplicate Detector
// ============================================================================
export interface CsvStatementMapping {
  dateCol: number;
  descCol: number;
  debitCol?: number;
  creditCol?: number;
  amountCol?: number;
  refCol?: number;
  balanceCol?: number;
  hasHeader: boolean;
}

export interface ParsedStatementRow {
  rowNum: number;
  dateYmd: string;
  description: string;
  type: 'Credit' | 'Debit';
  amount: number;
  reference: string;
  balance?: number;
  duplicate: boolean;
}

export interface ParseStatementResult {
  headers: string[];
  rows: ParsedStatementRow[];
  errors: string[];
}

export function parseCsvMatrix(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  const src = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

export function normaliseStatementDate(raw: string): string | null {
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
  if (dmy) {
    const a = Number(dmy[1]);
    const b = Number(dmy[2]);
    const y = dmy[3];
    // Assume DD/MM/YYYY unless second segment > 12 (MM/DD/YYYY)
    const day = b > 12 ? b : a;
    const month = b > 12 ? a : b;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  return null;
}

function parseMoneyCell(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[$,\s]/g, '').replace(/^\((.+)\)$/, '-$1');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function parseBankStatementCsv(
  csvText: string,
  mapping: CsvStatementMapping,
  existingSignatures: Set<string> = new Set()
): ParseStatementResult {
  const matrix = parseCsvMatrix(csvText);
  if (!matrix.length) return {headers: [], rows: [], errors: ['CSV input is empty.']};

  const headers = mapping.hasHeader ? matrix[0] : matrix[0].map((_, idx) => `Column ${idx + 1}`);
  const startIdx = mapping.hasHeader ? 1 : 0;
  const rows: ParsedStatementRow[] = [];
  const errors: string[] = [];

  for (let i = startIdx; i < matrix.length; i++) {
    const cols = matrix[i];
    const rawDate = cols[mapping.dateCol] || '';
    const dateYmd = normaliseStatementDate(rawDate);
    if (!dateYmd) {
      errors.push(`Row ${i + 1}: Invalid date "${rawDate}". Expected YYYY-MM-DD or DD/MM/YYYY.`);
      continue;
    }
    const description = (cols[mapping.descCol] || '').trim() || 'Statement Entry';
    let type: 'Credit' | 'Debit' = 'Debit';
    let amount = 0;

    if (mapping.amountCol !== undefined && mapping.amountCol >= 0) {
      const signed = parseMoneyCell(cols[mapping.amountCol]);
      if (signed === null) {
        errors.push(`Row ${i + 1}: Invalid amount.`);
        continue;
      }
      type = signed >= 0 ? 'Credit' : 'Debit';
      amount = Math.abs(signed);
    } else {
      const deb = mapping.debitCol !== undefined && mapping.debitCol >= 0 ? parseMoneyCell(cols[mapping.debitCol]) : null;
      const cr = mapping.creditCol !== undefined && mapping.creditCol >= 0 ? parseMoneyCell(cols[mapping.creditCol]) : null;
      if ((deb === null || deb === 0) && (cr === null || cr === 0)) {
        errors.push(`Row ${i + 1}: Both debit and credit values are empty or zero.`);
        continue;
      }
      if (cr && cr > 0) {
        type = 'Credit';
        amount = Math.abs(cr);
      } else {
        type = 'Debit';
        amount = Math.abs(deb || 0);
      }
    }

    const reference = mapping.refCol !== undefined && mapping.refCol >= 0 ? (cols[mapping.refCol] || '').trim() : '';
    const bal = mapping.balanceCol !== undefined && mapping.balanceCol >= 0 ? parseMoneyCell(cols[mapping.balanceCol]) : null;
    const sig = `${dateYmd}|${type}|${amount.toFixed(2)}|${description.toLowerCase()}`;
    rows.push({
      rowNum: i + 1,
      dateYmd,
      description,
      type,
      amount: new Decimal(amount).toDecimalPlaces(2).toNumber(),
      reference,
      balance: bal === null ? undefined : bal,
      duplicate: existingSignatures.has(sig),
    });
  }

  return {headers, rows, errors};
}

// ============================================================================
// #1429 Statement Reconciliation Matching (Non-Destructive)
// ============================================================================
export interface ReconEntry {
  id: string;
  date: string;
  type: 'Credit' | 'Debit';
  amount: number;
  description: string;
}

export interface ReconMatchPair {
  statementId: string;
  ledgerId: string | null;
  status: 'Matched' | 'Unmatched Statement';
  dayDiff: number;
}

export function reconcileStatements(
  statementEntries: ReconEntry[],
  ledgerEntries: ReconEntry[],
  dateToleranceDays = 3
): {pairs: ReconMatchPair[]; unmatchedLedgerIds: string[]} {
  const usedLedger = new Set<string>();
  const pairs: ReconMatchPair[] = [];

  for (const st of statementEntries) {
    let bestLedger: ReconEntry | null = null;
    let bestDiff = Infinity;

    for (const lg of ledgerEntries) {
      if (usedLedger.has(lg.id)) continue;
      if (lg.type !== st.type) continue;
      if (Math.abs(lg.amount - st.amount) > 0.005) continue;
      const d1 = new Date(`${st.date}T00:00:00Z`).getTime();
      const d2 = new Date(`${lg.date}T00:00:00Z`).getTime();
      const diff = Number.isFinite(d1) && Number.isFinite(d2) ? Math.abs(Math.round((d1 - d2) / 86400000)) : 999;
      if (diff <= dateToleranceDays && diff < bestDiff) {
        bestDiff = diff;
        bestLedger = lg;
      }
    }

    if (bestLedger) {
      usedLedger.add(bestLedger.id);
      pairs.push({statementId: st.id, ledgerId: bestLedger.id, status: 'Matched', dayDiff: bestDiff});
    } else {
      pairs.push({statementId: st.id, ledgerId: null, status: 'Unmatched Statement', dayDiff: 0});
    }
  }

  const unmatchedLedgerIds = ledgerEntries.filter((l) => !usedLedger.has(l.id)).map((l) => l.id);
  return {pairs, unmatchedLedgerIds};
}

// ============================================================================
// #1430 Rule-Based Categoriser
// ============================================================================
export interface CategorisationRule {
  id: string;
  keyword: string;
  txType: 'Any' | 'Credit' | 'Debit';
  category: string;
}

export function matchCategoryByRules(description: string, txType: 'Credit' | 'Debit', rules: CategorisationRule[]): string | null {
  const lower = description.toLowerCase();
  for (const r of rules) {
    if (r.txType !== 'Any' && r.txType !== txType) continue;
    const kw = r.keyword.trim().toLowerCase();
    if (kw && lower.includes(kw)) return r.category;
  }
  return null;
}

// ============================================================================
// #1437 Cheque Amount in Words Converter (International & Indian Numbering)
// ============================================================================
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function underThousandToWords(n: number): string {
  const parts: string[] = [];
  if (n >= 100) {
    parts.push(`${ONES[Math.floor(n / 100)]} Hundred`);
    n %= 100;
  }
  if (n >= 20) {
    parts.push(TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : ''));
  } else if (n > 0) {
    parts.push(ONES[n]);
  }
  return parts.join(' ');
}

function intToWordsInternational(num: number): string {
  if (num === 0) return 'Zero';
  const scales = ['', 'Thousand', 'Million', 'Billion', 'Trillion'];
  const groups: string[] = [];
  let rem = Math.floor(num);
  let idx = 0;
  while (rem > 0) {
    const chunk = rem % 1000;
    if (chunk > 0) {
      const words = underThousandToWords(chunk);
      groups.unshift(scales[idx] ? `${words} ${scales[idx]}` : words);
    }
    rem = Math.floor(rem / 1000);
    idx++;
  }
  return groups.join(' ');
}

function intToWordsIndian(num: number): string {
  if (num === 0) return 'Zero';
  let rem = Math.floor(num);
  const parts: string[] = [];
  const arab = Math.floor(rem / 1000000000);
  if (arab > 0) { parts.push(`${intToWordsIndian(arab)} Arab`); rem %= 1000000000; }
  const crore = Math.floor(rem / 10000000);
  if (crore > 0) { parts.push(`${underThousandToWords(crore)} Crore`); rem %= 10000000; }
  const lakh = Math.floor(rem / 100000);
  if (lakh > 0) { parts.push(`${underThousandToWords(lakh)} Lakh`); rem %= 100000; }
  const thousand = Math.floor(rem / 1000);
  if (thousand > 0) { parts.push(`${underThousandToWords(thousand)} Thousand`); rem %= 1000; }
  if (rem > 0) parts.push(underThousandToWords(rem));
  return parts.join(' ');
}

export function convertAmountToWords(params: {
  amountStr: string;
  majorUnit: string;
  minorUnit: string;
  numberingSystem: 'International' | 'Indian';
  appendOnly?: boolean;
}): {ok: boolean; error?: string; words: string; formattedNumeric: string} {
  const clean = params.amountStr.replace(/,/g, '').trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(clean)) {
    return {ok: false, error: 'Enter a valid non-negative monetary amount (max 2 decimals).', words: '', formattedNumeric: ''};
  }
  const d = new Decimal(clean);
  if (d.greaterThan('999999999999.99')) {
    return {ok: false, error: 'Maximum supported cheque amount is 999,999,999,999.99.', words: '', formattedNumeric: ''};
  }
  const fixed = d.toFixed(2);
  const [intPartStr, decPartStr] = fixed.split('.');
  const intVal = Number(intPartStr);
  const decVal = Number(decPartStr);

  const majorWords = params.numberingSystem === 'Indian' ? intToWordsIndian(intVal) : intToWordsInternational(intVal);
  const parts = [`${majorWords} ${params.majorUnit.trim() || 'Dollars'}`];
  if (decVal > 0) {
    parts.push(`and ${underThousandToWords(decVal)} ${params.minorUnit.trim() || 'Cents'}`);
  }
  if (params.appendOnly !== false) parts.push('Only');

  return {
    ok: true,
    words: parts.join(' ').replace(/\s+/g, ' ').trim(),
    formattedNumeric: fixed,
  };
}

// ============================================================================
// #1440 Fixed Deposit & #1441 Recurring Deposit Projections
// ============================================================================
export function calcFixedDepositMaturity(
  principal: number,
  annualRatePct: number,
  tenureDays: number,
  compoundsPerYear: 1 | 2 | 4 | 12 = 4
): {maturityValue: number; interestEarned: number} {
  if (principal <= 0 || tenureDays <= 0) return {maturityValue: Math.max(0, principal), interestEarned: 0};
  const years = new Decimal(tenureDays).div(365);
  const r = new Decimal(annualRatePct).div(100);
  const base = new Decimal(1).plus(r.div(compoundsPerYear));
  const exponent = years.mul(compoundsPerYear).toNumber();
  const mat = new Decimal(principal).mul(Math.pow(base.toNumber(), exponent));
  return {
    maturityValue: mat.toDecimalPlaces(2).toNumber(),
    interestEarned: mat.sub(principal).toDecimalPlaces(2).toNumber(),
  };
}

export function calcRecurringDepositValue(
  monthlyInstallment: number,
  annualRatePct: number,
  months: number
): {totalDeposited: number; maturityValue: number; interestEarned: number} {
  if (monthlyInstallment <= 0 || months <= 0) return {totalDeposited: 0, maturityValue: 0, interestEarned: 0};
  const p = new Decimal(monthlyInstallment);
  const totalDeposited = p.mul(months);
  if (annualRatePct <= 0) {
    return {totalDeposited: totalDeposited.toDecimalPlaces(2).toNumber(), maturityValue: totalDeposited.toDecimalPlaces(2).toNumber(), interestEarned: 0};
  }
  const monthlyRate = new Decimal(annualRatePct).div(1200);
  let bal = new Decimal(0);
  for (let m = 0; m < months; m++) {
    bal = bal.plus(p).mul(new Decimal(1).plus(monthlyRate));
  }
  return {
    totalDeposited: totalDeposited.toDecimalPlaces(2).toNumber(),
    maturityValue: bal.toDecimalPlaces(2).toNumber(),
    interestEarned: bal.sub(totalDeposited).toDecimalPlaces(2).toNumber(),
  };
}

// ============================================================================
// #1443 Loan Statement Reconciliation
// ============================================================================
export interface LoanStatementDiff {
  month: number;
  expectedInstallment: number;
  statementInstallment: number;
  variance: number;
  expectedInterest: number;
  statementInterest: number;
  interestVariance: number;
}

export function reconcileLoanStatement(
  principal: number,
  annualRatePct: number,
  tenureMonths: number,
  actualStatements: Array<{month: number; totalPaid: number; interestCharged: number}>
): {expectedEmi: number; rows: LoanStatementDiff[]; totalVariance: number} {
  const m = Math.max(1, Math.round(tenureMonths));
  const r = annualRatePct / 1200;
  const emi = r === 0 ? principal / m : (principal * r * Math.pow(1 + r, m)) / (Math.pow(1 + r, m) - 1);

  let bal = principal;
  const schedule = new Map<number, {emi: number; interest: number}>();
  for (let i = 1; i <= m; i++) {
    const intP = bal * r;
    const prinP = emi - intP;
    bal = Math.max(0, bal - prinP);
    schedule.set(i, {emi: Number(emi.toFixed(2)), interest: Number(intP.toFixed(2))});
  }

  let totalVar = new Decimal(0);
  const rows: LoanStatementDiff[] = actualStatements.map((s) => {
    const exp = schedule.get(s.month) || {emi: Number(emi.toFixed(2)), interest: 0};
    const v = new Decimal(s.totalPaid).sub(exp.emi).toDecimalPlaces(2).toNumber();
    const iv = new Decimal(s.interestCharged).sub(exp.interest).toDecimalPlaces(2).toNumber();
    totalVar = totalVar.plus(v);
    return {
      month: s.month,
      expectedInstallment: exp.emi,
      statementInstallment: s.totalPaid,
      variance: v,
      expectedInterest: exp.interest,
      statementInterest: s.interestCharged,
      interestVariance: iv,
    };
  });

  return {expectedEmi: Number(emi.toFixed(2)), rows, totalVariance: totalVar.toDecimalPlaces(2).toNumber()};
}

// ============================================================================
// #1445 & #1446 Credit Card Utilisation & Payoff Planner
// ============================================================================
export interface CreditCardInput {
  id: string;
  name: string;
  balance: number;
  limit: number;
  aprPct: number;
  minDue: number;
}

export function calcCreditUtilisation(cards: CreditCardInput[]) {
  let totalBal = new Decimal(0);
  let totalLim = new Decimal(0);
  const perCard = cards.map((c) => {
    const bal = new Decimal(Math.max(0, c.balance));
    const lim = new Decimal(Math.max(0, c.limit));
    totalBal = totalBal.plus(bal);
    totalLim = totalLim.plus(lim);
    const pct = lim.gt(0) ? bal.div(lim).mul(100).toDecimalPlaces(1).toNumber() : 0;
    const band = pct > 50 ? 'High (>50%)' : pct > 30 ? 'Elevated (>30%)' : pct > 10 ? 'Moderate (10-30%)' : 'Low (<=10%)';
    return {id: c.id, name: c.name, balance: bal.toNumber(), limit: lim.toNumber(), pct, band};
  });
  const totalPct = totalLim.gt(0) ? totalBal.div(totalLim).mul(100).toDecimalPlaces(1).toNumber() : 0;
  return {
    perCard,
    totalBalance: totalBal.toDecimalPlaces(2).toNumber(),
    totalLimit: totalLim.toDecimalPlaces(2).toNumber(),
    aggregatePct: totalPct,
  };
}

export function simulateCreditCardPayoff(
  cards: CreditCardInput[],
  extraMonthlyPayment: number,
  strategy: 'avalanche' | 'snowball'
): {months: number; totalInterest: number; totalPaid: number; capped: boolean} {
  const active = cards.filter((c) => c.balance > 0).map((c) => ({...c}));
  if (!active.length) return {months: 0, totalInterest: 0, totalPaid: 0, capped: false};

  let months = 0;
  let totalInterest = new Decimal(0);
  let totalPaid = new Decimal(0);

  while (active.some((c) => c.balance > 0.01) && months < 360) {
    months++;
    for (const c of active) {
      if (c.balance <= 0) continue;
      const interest = (c.balance * (Math.max(0, c.aprPct) / 100)) / 12;
      c.balance += interest;
      totalInterest = totalInterest.plus(interest);
    }
    let extraPool = Math.max(0, extraMonthlyPayment);
    // Pay minimums first
    for (const c of active) {
      if (c.balance <= 0) continue;
      const minPmt = Math.min(c.balance, Math.max(c.minDue || 25, c.balance * 0.02));
      c.balance -= minPmt;
      totalPaid = totalPaid.plus(minPmt);
    }
    const ordered = active
      .filter((c) => c.balance > 0.01)
      .sort((a, b) => (strategy === 'avalanche' ? b.aprPct - a.aprPct : a.balance - b.balance));
    for (const c of ordered) {
      if (extraPool <= 0) break;
      const pay = Math.min(c.balance, extraPool);
      c.balance -= pay;
      extraPool -= pay;
      totalPaid = totalPaid.plus(pay);
    }
  }

  return {
    months,
    totalInterest: totalInterest.toDecimalPlaces(2).toNumber(),
    totalPaid: totalPaid.toDecimalPlaces(2).toNumber(),
    capped: months >= 360 && active.some((c) => c.balance > 0.01),
  };
}

// ============================================================================
// #1447 Bank Reconciliation Summary Math
// ============================================================================
export function calcBankReconciliationSummary(params: {
  bookBalance: number;
  bankStatementBalance: number;
  depositsInTransit: number;
  outstandingCheques: number;
  unrecordedBankCredits: number;
  unrecordedBankFees: number;
}) {
  const adjustedBank = new Decimal(params.bankStatementBalance).plus(params.depositsInTransit).sub(params.outstandingCheques);
  const adjustedBook = new Decimal(params.bookBalance).plus(params.unrecordedBankCredits).sub(params.unrecordedBankFees);
  const diff = adjustedBank.sub(adjustedBook);
  return {
    adjustedBank: adjustedBank.toDecimalPlaces(2).toNumber(),
    adjustedBook: adjustedBook.toDecimalPlaces(2).toNumber(),
    reconciledDifference: diff.toDecimalPlaces(2).toNumber(),
    isBalanced: diff.abs().lte(0.01),
  };
}
