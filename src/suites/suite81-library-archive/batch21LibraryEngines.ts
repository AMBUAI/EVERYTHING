import Decimal from 'decimal.js';

export function daysBetweenYmd(startYmd: string, endYmd: string): number {
  if (!startYmd || !endYmd) return 0;
  const a = Date.parse(`${startYmd}T00:00:00Z`);
  const b = Date.parse(`${endYmd}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.floor((b - a) / 86400000);
}

export function calcLibraryFine(params: {
  overdueDays: number;
  graceDays: number;
  dailyRate: number;
  maxFineCap?: number;
  lostItemReplacementFee?: number;
}) {
  const overdue = Math.max(0, Math.floor(params.overdueDays || 0));
  const grace = Math.max(0, Math.floor(params.graceDays || 0));
  const chargeableDays = Math.max(0, overdue - grace);
  const rawFine = new Decimal(chargeableDays).times(Math.max(0, params.dailyRate || 0));
  const cap = params.maxFineCap && params.maxFineCap > 0 ? new Decimal(params.maxFineCap) : null;
  const cappedLateFine = cap ? Decimal.min(rawFine, cap) : rawFine;
  const replacement = new Decimal(Math.max(0, params.lostItemReplacementFee || 0));
  const totalDue = cappedLateFine.plus(replacement);

  return {
    overdueDays: overdue,
    graceDays: grace,
    chargeableDays,
    rawLateFine: rawFine.toDecimalPlaces(2).toNumber(),
    cappedLateFine: cappedLateFine.toDecimalPlaces(2).toNumber(),
    wasCapped: Boolean(cap && rawFine.gt(cap)),
    totalDue: totalDue.toDecimalPlaces(2).toNumber(),
  };
}

export function reconcileLibraryStocktake(expectedIdsRaw: string[], scannedIdsRaw: string[]) {
  const expectedSet = new Set(expectedIdsRaw.map((s) => s.trim().toUpperCase()).filter(Boolean));
  const scannedSet = new Set(scannedIdsRaw.map((s) => s.trim().toUpperCase()).filter(Boolean));

  const found: string[] = [];
  const missing: string[] = [];
  const unexpected: string[] = [];

  for (const id of expectedSet) {
    if (scannedSet.has(id)) found.push(id);
    else missing.push(id);
  }
  for (const id of scannedSet) {
    if (!expectedSet.has(id)) unexpected.push(id);
  }

  return {
    expectedCount: expectedSet.size,
    scannedCount: scannedSet.size,
    found: found.sort(),
    missing: missing.sort(),
    unexpected: unexpected.sort(),
  };
}

export type CitationStyle = 'APA' | 'MLA' | 'Chicago' | 'BibTeX';

export interface CitationInput {
  authors: string;
  title: string;
  year: string;
  publisher: string;
  place?: string;
  isbnOrUrl?: string;
  key?: string;
}

export function formatLibraryCitation(input: CitationInput, style: CitationStyle): string {
  const a = input.authors.trim() || 'Unknown Author';
  const t = input.title.trim() || 'Untitled Work';
  const y = input.year.trim() || 'n.d.';
  const p = input.publisher.trim() || 'Unknown Publisher';
  const isbn = input.isbnOrUrl?.trim();

  if (style === 'APA') {
    return `${a} (${y}). ${t}. ${p}.${isbn ? ` ${isbn}` : ''}`;
  }
  if (style === 'MLA') {
    return `${a}. ${t}. ${p}, ${y}.${isbn ? ` ${isbn}.` : ''}`;
  }
  if (style === 'Chicago') {
    return `${a}. ${t}. ${input.place?.trim() ? `${input.place.trim()}: ` : ''}${p}, ${y}.${isbn ? ` ${isbn}.` : ''}`;
  }
  const citeKey = (input.key || `${a.split(/\s+/)[0] || 'ref'}${y}`).replace(/[^a-zA-Z0-9_]/g, '');
  return `@book{${citeKey},\n  author = {${a}},\n  title = {${t}},\n  publisher = {${p}},\n  year = {${y}}${isbn ? `,\n  note = {${isbn}}` : ''}\n}`;
}

export function detectReadingSeatConflict(
  candidate: {seatCode: string; date: string; startTime: string; endTime: string},
  existing: Array<{seatCode?: string; date?: string; startTime?: string; endTime?: string; memberRef?: string}>
): string | null {
  const seat = candidate.seatCode.trim().toUpperCase();
  if (!seat || !candidate.date) return null;
  if (candidate.endTime <= candidate.startTime) return 'End time must be strictly after start time.';
  for (const row of existing) {
    if ((row.seatCode || '').trim().toUpperCase() === seat && row.date === candidate.date) {
      if (candidate.startTime < (row.endTime || '') && (row.startTime || '') < candidate.endTime) {
        return `Seat "${seat}" is already booked ${row.startTime}–${row.endTime}${row.memberRef ? ` (${row.memberRef})` : ''}.`;
      }
    }
  }
  return null;
}

export function calcDigitisationProgress(totalPages: number, scannedPages: number, qaPassedPages: number) {
  const total = Math.max(0, Math.floor(totalPages || 0));
  const scanned = Math.min(total || scannedPages, Math.max(0, Math.floor(scannedPages || 0)));
  const qa = Math.min(scanned, Math.max(0, Math.floor(qaPassedPages || 0)));
  const scanPct = total > 0 ? new Decimal(scanned).div(total).times(100).toDecimalPlaces(1).toNumber() : 0;
  const qaPct = total > 0 ? new Decimal(qa).div(total).times(100).toDecimalPlaces(1).toNumber() : 0;
  return {total, scanned, qa, scanPct, qaPct};
}
