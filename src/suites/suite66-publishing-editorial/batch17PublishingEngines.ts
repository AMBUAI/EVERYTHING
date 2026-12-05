import Decimal from 'decimal.js';

// ============================================================================
// 1658. Editorial Revision Comparison (Word & Character Diff + Unified Hunks)
// ============================================================================
export interface DiffSegment {
  type: 'equal' | 'insert' | 'delete';
  text: string;
}

function lcsDiffTokens(a: string[], b: string[]): DiffSegment[] {
  // Fast common prefix/suffix trim + bounded DP table
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length - 1;
  let endB = b.length - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA--;
    endB--;
  }

  const out: DiffSegment[] = [];
  if (start > 0) out.push({type: 'equal', text: a.slice(0, start).join('')});

  const midA = a.slice(start, endA + 1);
  const midB = b.slice(start, endB + 1);

  // If extreme scale (> 1500 changed tokens), fallback to direct replace summary to stay fast
  if (midA.length * midB.length > 900000) {
    if (midA.length) out.push({type: 'delete', text: midA.join('')});
    if (midB.length) out.push({type: 'insert', text: midB.join('')});
  } else {
    const m = midA.length;
    const n = midB.length;
    const dp = Array.from({length: m + 1}, () => new Int32Array(n + 1));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        dp[i][j] = midA[i] === midB[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midA[i] === midB[j]) {
        out.push({type: 'equal', text: midA[i++]});
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        out.push({type: 'delete', text: midA[i++]});
      } else {
        out.push({type: 'insert', text: midB[j++]});
      }
    }
    while (i < m) out.push({type: 'delete', text: midA[i++]});
    while (j < n) out.push({type: 'insert', text: midB[j++]});
  }

  if (endA + 1 < a.length) out.push({type: 'equal', text: a.slice(endA + 1).join('')});

  // Merge adjacent equal/insert/delete runs
  const merged: DiffSegment[] = [];
  for (const seg of out) {
    if (!seg.text) continue;
    const last = merged[merged.length - 1];
    if (last && last.type === seg.type) last.text += seg.text;
    else merged.push({...seg});
  }
  return merged;
}

export function computeEditorialRevisionDiff(
  originalText: string,
  revisedText: string,
  granularity: 'word' | 'char' = 'word'
): {
  segments: DiffSegment[];
  addedCount: number;
  deletedCount: number;
  unchangedCount: number;
  similarityPct: number;
  unifiedPatch: string;
} {
  const tokenize = (s: string) =>
    granularity === 'char' ? Array.from(s) : s.split(/(\s+)/).filter((t) => t.length > 0);
  const a = tokenize(originalText || '');
  const b = tokenize(revisedText || '');
  const segments = lcsDiffTokens(a, b);

  let addedCount = 0;
  let deletedCount = 0;
  let unchangedCount = 0;
  for (const s of segments) {
    const count = granularity === 'char' ? s.text.length : s.text.trim().split(/\s+/).filter(Boolean).length;
    if (s.type === 'insert') addedCount += count;
    else if (s.type === 'delete') deletedCount += count;
    else unchangedCount += count;
  }
  const denom = Math.max(1, unchangedCount + addedCount + deletedCount);
  const similarityPct = Number(((unchangedCount / denom) * 100).toFixed(1));

  // Build line-level unified patch summary
  const linesA = (originalText || '').split(/\r?\n/);
  const linesB = (revisedText || '').split(/\r?\n/);
  const patchLines = [`--- Original (${linesA.length} lines)`, `+++ Revised (${linesB.length} lines)`];
  const maxL = Math.max(linesA.length, linesB.length);
  for (let i = 0; i < maxL; i++) {
    const la = linesA[i];
    const lb = linesB[i];
    if (la === lb) patchLines.push(`  ${la ?? ''}`);
    else {
      if (la !== undefined) patchLines.push(`- ${la}`);
      if (lb !== undefined) patchLines.push(`+ ${lb}`);
    }
  }

  return {segments, addedCount, deletedCount, unchangedCount, similarityPct, unifiedPatch: patchLines.join('\n')};
}

// ============================================================================
// 1661. Publication Page Allocation Grid Validator
// ============================================================================
export interface PageSlotItem {
  id: string;
  title: string;
  kind: 'Article' | 'Ad' | 'Contents / Frontmatter' | 'Cover / Back';
  startPage: number;
  pageSpan: number;
}

export function auditPublicationPageAllocation(
  totalPages: number,
  items: PageSlotItem[]
): {
  unallocatedPages: number[];
  overlappingPages: number[];
  outOfBoundsIds: string[];
  allocatedCount: number;
} {
  const usage = new Map<number, string[]>();
  const outOfBoundsIds: string[] = [];
  for (const it of items) {
    const start = Math.floor(it.startPage);
    const span = Math.max(1, Math.floor(it.pageSpan));
    for (let p = start; p < start + span; p++) {
      if (p < 1 || p > totalPages) {
        if (!outOfBoundsIds.includes(it.id)) outOfBoundsIds.push(it.id);
      } else {
        const list = usage.get(p) || [];
        list.push(it.title);
        usage.set(p, list);
      }
    }
  }
  const unallocatedPages: number[] = [];
  const overlappingPages: number[] = [];
  let allocatedCount = 0;
  for (let p = 1; p <= totalPages; p++) {
    const occupants = usage.get(p) || [];
    if (occupants.length === 0) unallocatedPages.push(p);
    else {
      allocatedCount++;
      if (occupants.length > 1) overlappingPages.push(p);
    }
  }
  return {unallocatedPages, overlappingPages, outOfBoundsIds, allocatedCount};
}

// ============================================================================
// 1663. Content Source Citations (APA, BibTeX, RIS — Zero Invented Fields)
// ============================================================================
export interface SourceReferenceItem {
  id: string;
  title: string;
  author: string;
  year: string;
  publication: string;
  url: string;
}

export function formatSourceCitations(sources: SourceReferenceItem[]): {apaList: string[]; bibtex: string; ris: string} {
  const apaList = sources.map((s) => {
    const parts = [s.author, s.year ? `(${s.year}).` : '', s.title ? `${s.title}.` : '', s.publication ? `${s.publication}.` : '', s.url].filter(Boolean);
    return parts.join(' ');
  });
  const bibtex = sources
    .map((s, i) => {
      const key = `${(s.author || 'ref').split(/\W+/)[0].toLowerCase()}${s.year || i + 1}`;
      const lines = [`@misc{${key},`];
      if (s.title) lines.push(`  title = {${s.title}},`);
      if (s.author) lines.push(`  author = {${s.author}},`);
      if (s.year) lines.push(`  year = {${s.year}},`);
      if (s.publication) lines.push(`  howpublished = {${s.publication}},`);
      if (s.url) lines.push(`  url = {${s.url}},`);
      lines.push('}');
      return lines.join('\n');
    })
    .join('\n\n');
  const ris = sources
    .map((s) =>
      ['TY  - GEN', s.title ? `TI  - ${s.title}` : '', s.author ? `AU  - ${s.author}` : '', s.year ? `PY  - ${s.year}` : '', s.publication ? `JO  - ${s.publication}` : '', s.url ? `UR  - ${s.url}` : '', 'ER  - ']
        .filter(Boolean)
        .join('\n')
    )
    .join('\n\n');
  return {apaList, bibtex, ris};
}

// ============================================================================
// 1668 & 1669. Content Performance CSV Importer & Period Comparison
// ============================================================================
export interface ContentMetricRow {
  title: string;
  period: string;
  views: number;
  clicks: number;
  conversions: number;
}

export function parseContentCsvMetrics(
  csvText: string,
  mapping: {titleCol: number; periodCol: number; viewsCol: number; clicksCol: number; conversionsCol: number}
): {rows: ContentMetricRow[]; errors: string[]; duplicateCount: number} {
  const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return {rows: [], errors: ['CSV must include a header row and at least one data row.'], duplicateCount: 0};
  const seen = new Set<string>();
  const rows: ContentMetricRow[] = [];
  const errors: string[] = [];
  let duplicateCount = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const title = cols[mapping.titleCol] || '';
    const period = cols[mapping.periodCol] || 'Current';
    const views = Number(cols[mapping.viewsCol]);
    const clicks = Number(cols[mapping.clicksCol] || 0);
    const conversions = Number(cols[mapping.conversionsCol] || 0);
    if (!title || !Number.isFinite(views) || views < 0) {
      errors.push(`Row ${i + 1}: missing title or invalid views.`);
      continue;
    }
    const key = `${title.toLowerCase()}@@${period.toLowerCase()}`;
    if (seen.has(key)) {
      duplicateCount++;
      continue;
    }
    seen.add(key);
    rows.push({title, period, views, clicks: Number.isFinite(clicks) ? clicks : 0, conversions: Number.isFinite(conversions) ? conversions : 0});
  }
  return {rows, errors, duplicateCount};
}

// ============================================================================
// 1671–1673. Author Royalties, Production Cost & Print Run Quantity
// ============================================================================
export interface RoyaltyTier {
  upToUnits: number | null;
  ratePct: number;
}

export function calcAuthorRoyalty(params: {
  unitsSold: number;
  basisPricePerUnit: number;
  model: 'fixed' | 'flat-pct' | 'tiered-pct';
  fixedPerUnit?: number;
  flatPct?: number;
  tiers?: RoyaltyTier[];
  advancePaid?: number;
}): {grossRoyalty: number; netPayableAfterAdvance: number; tierBreakdown: Array<{tierLabel: string; units: number; ratePctOrFixed: number; amount: number}>} {
  const units = Math.max(0, Math.floor(params.unitsSold));
  const price = Math.max(0, params.basisPricePerUnit);
  let gross = new Decimal(0);
  const tierBreakdown: Array<{tierLabel: string; units: number; ratePctOrFixed: number; amount: number}> = [];

  if (params.model === 'fixed') {
    const f = Math.max(0, params.fixedPerUnit ?? 0);
    gross = new Decimal(units).mul(f);
    tierBreakdown.push({tierLabel: 'Fixed per unit', units, ratePctOrFixed: f, amount: gross.toDecimalPlaces(2).toNumber()});
  } else if (params.model === 'flat-pct') {
    const pct = Math.max(0, Math.min(100, params.flatPct ?? 10));
    gross = new Decimal(units).mul(price).mul(pct).div(100);
    tierBreakdown.push({tierLabel: `Flat ${pct}%`, units, ratePctOrFixed: pct, amount: gross.toDecimalPlaces(2).toNumber()});
  } else {
    let rem = units;
    let prev = 0;
    for (const t of params.tiers || [{upToUnits: 1000, ratePct: 10}, {upToUnits: null, ratePct: 15}]) {
      if (rem <= 0) break;
      const cap = t.upToUnits !== null ? Math.max(0, t.upToUnits - prev) : rem;
      const slabU = Math.min(rem, cap);
      if (t.upToUnits !== null) prev = t.upToUnits;
      const amt = new Decimal(slabU).mul(price).mul(Math.max(0, t.ratePct)).div(100);
      gross = gross.add(amt);
      rem -= slabU;
      tierBreakdown.push({tierLabel: `Slab (${t.ratePct}%)`, units: slabU, ratePctOrFixed: t.ratePct, amount: amt.toDecimalPlaces(2).toNumber()});
    }
  }
  const adv = new Decimal(Math.max(0, params.advancePaid ?? 0));
  const net = Decimal.max(0, gross.sub(adv));
  return {
    grossRoyalty: gross.toDecimalPlaces(2).toNumber(),
    netPayableAfterAdvance: net.toDecimalPlaces(2).toNumber(),
    tierBreakdown,
  };
}

export function calcPrintRunScenario(params: {
  forecastDemandCopies: number;
  reservePct: number;
  promoAndReviewCopies: number;
  fixedPrepressCost: number;
  unitPrintCost: number;
}): {recommendedPrintRun: number; totalProductionCost: number; costPerCopy: number} {
  const demand = Math.max(0, Math.ceil(params.forecastDemandCopies));
  const reserve = Math.ceil(demand * (Math.max(0, params.reservePct) / 100));
  const promo = Math.max(0, Math.ceil(params.promoAndReviewCopies));
  const run = demand + reserve + promo;
  const totalCost = new Decimal(Math.max(0, params.fixedPrepressCost)).add(new Decimal(run).mul(Math.max(0, params.unitPrintCost)));
  return {
    recommendedPrintRun: run,
    totalProductionCost: totalCost.toDecimalPlaces(2).toNumber(),
    costPerCopy: run > 0 ? totalCost.div(run).toDecimalPlaces(2).toNumber() : 0,
  };
}
