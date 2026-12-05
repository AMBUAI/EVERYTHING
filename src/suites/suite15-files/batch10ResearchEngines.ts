import {parseCsvRfc4180, serializeCsvRfc4180} from './batch09FileDataEngines';

export {parseCsvRfc4180, serializeCsvRfc4180};

// =========================================================================
// Deterministic PRNG (Mulberry32) — seeded pseudo-random generator
// =========================================================================
export function createSeededRng(seed: number): () => number {
  let state = (Math.floor(seed) >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function isStrictIsoDate(val: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(val.trim());
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

export function parseDatasetText(raw: string): {headers: string[]; rows: string[][]; error?: string} {
  const trimmed = raw.trim();
  if (!trimmed) return {headers: [], rows: [], error: 'Dataset is empty.'};
  if (trimmed.startsWith('[')) {
    try {
      const arr = JSON.parse(trimmed);
      if (Array.isArray(arr) && arr.length > 0 && typeof arr[0] === 'object' && arr[0] !== null) {
        const keySet = new Set<string>();
        arr.forEach((item) => {
          if (item && typeof item === 'object') Object.keys(item as Record<string, unknown>).forEach((k) => keySet.add(k));
        });
        const headers = Array.from(keySet);
        const rows = arr.map((item) =>
          headers.map((h) => {
            const v = (item as Record<string, unknown>)[h];
            return v === null || v === undefined ? '' : String(v);
          })
        );
        return {headers, rows};
      }
    } catch {
      // fall through to CSV parse
    }
  }
  const parsed = parseCsvRfc4180(raw);
  if (parsed.length === 0) return {headers: [], rows: [], error: 'No rows parsed.'};
  const headers = parsed[0].map((h, i) => (h.trim() ? h.trim() : `Col_${i + 1}`));
  const rows = parsed.slice(1).map((r) => headers.map((_, idx) => r[idx] ?? ''));
  return {headers, rows};
}

// =========================================================================
// 904: Questionnaire Score Calculator
// =========================================================================
export interface QuestionnaireRuleItem {
  id: string;
  question: string;
  section: string;
  weight: number;
  reverseScored: boolean;
  scaleMin: number;
  scaleMax: number;
  valueMap?: Record<string, number>;
}

export interface QuestionnaireBand {
  id: string;
  label: string;
  minScore: number;
  maxScore: number;
}

export function scoreQuestionnaire(
  items: QuestionnaireRuleItem[],
  answers: Record<string, string | number>,
  bands: QuestionnaireBand[]
): {
  ok: boolean;
  error?: string;
  itemScores: Array<{id: string; question: string; section: string; rawVal: number; effectiveVal: number; weightedVal: number; reverseApplied: boolean}>;
  sectionTotals: Record<string, number>;
  overallScore: number;
  maxPossibleScore: number;
  formulaText: string;
  matchedBand: string;
} {
  if (!items.length) {
    return {
      ok: false,
      error: 'Add at least one scored question item.',
      itemScores: [],
      sectionTotals: {},
      overallScore: 0,
      maxPossibleScore: 0,
      formulaText: '',
      matchedBand: 'No band',
    };
  }
  const itemScores: Array<{id: string; question: string; section: string; rawVal: number; effectiveVal: number; weightedVal: number; reverseApplied: boolean}> = [];
  const sectionTotals: Record<string, number> = {};
  let overallScore = 0;
  let maxPossibleScore = 0;

  for (const item of items) {
    const rawInput = answers[item.id];
    let rawNum: number;
    if (typeof rawInput === 'number') {
      rawNum = rawInput;
    } else {
      const s = String(rawInput ?? '').trim();
      if (item.valueMap && Object.prototype.hasOwnProperty.call(item.valueMap, s)) {
        rawNum = item.valueMap[s];
      } else {
        rawNum = Number(s);
      }
    }
    if (!Number.isFinite(rawNum)) {
      return {
        ok: false,
        error: `Missing or non-numeric answer value for "${item.question}".`,
        itemScores: [],
        sectionTotals: {},
        overallScore: 0,
        maxPossibleScore: 0,
        formulaText: '',
        matchedBand: 'Incomplete',
      };
    }
    const effectiveVal = item.reverseScored ? item.scaleMin + item.scaleMax - rawNum : rawNum;
    const weightedVal = Number((effectiveVal * item.weight).toFixed(4));
    const sec = item.section.trim() || 'General';
    sectionTotals[sec] = Number(((sectionTotals[sec] || 0) + weightedVal).toFixed(4));
    overallScore = Number((overallScore + weightedVal).toFixed(4));
    maxPossibleScore = Number((maxPossibleScore + item.scaleMax * item.weight).toFixed(4));
    itemScores.push({
      id: item.id,
      question: item.question,
      section: sec,
      rawVal: rawNum,
      effectiveVal,
      weightedVal,
      reverseApplied: item.reverseScored,
    });
  }

  const matched = bands.find((b) => overallScore >= b.minScore && overallScore <= b.maxScore);
  return {
    ok: true,
    itemScores,
    sectionTotals,
    overallScore,
    maxPossibleScore,
    formulaText: 'Score = sum_i(weight_i * effective_i), where reverse-scored effective_i = (minScale_i + maxScale_i) - raw_i',
    matchedBand: matched ? matched.label : 'Outside defined interpretation bands',
  };
}

// =========================================================================
// 905: Data Pivot Table Builder
// =========================================================================
export type PivotAgg = 'sum' | 'count' | 'avg' | 'min' | 'max';

export interface PivotResult {
  rowKeys: string[];
  colKeys: string[];
  cells: Record<string, Record<string, number | null>>;
  rowTotals: Record<string, number>;
  colTotals: Record<string, number>;
  grandTotal: number;
  filteredRowCount: number;
}

export function buildPivotTable(
  headers: string[],
  rows: string[][],
  opts: {
    rowField: string;
    colField: string;
    valField: string;
    agg: PivotAgg;
    filterCol?: string;
    filterVal?: string;
  }
): PivotResult {
  const rIdx = headers.indexOf(opts.rowField);
  const cIdx = opts.colField ? headers.indexOf(opts.colField) : -1;
  const vIdx = opts.valField ? headers.indexOf(opts.valField) : -1;
  const fIdx = opts.filterCol ? headers.indexOf(opts.filterCol) : -1;

  const filtered = rows.filter((r) => {
    if (fIdx < 0 || !opts.filterVal?.trim()) return true;
    return (r[fIdx] ?? '').toLowerCase().includes(opts.filterVal.trim().toLowerCase());
  });

  const buckets = new Map<string, Map<string, number[]>>();
  const countBuckets = new Map<string, Map<string, number>>();
  const rowSet = new Set<string>();
  const colSet = new Set<string>();

  for (const r of filtered) {
    const rk = (rIdx >= 0 ? (r[rIdx] ?? '').trim() : '') || '(Missing)';
    const ck = cIdx >= 0 ? ((r[cIdx] ?? '').trim() || '(Missing)') : 'All';
    rowSet.add(rk);
    colSet.add(ck);

    if (!countBuckets.has(rk)) countBuckets.set(rk, new Map());
    countBuckets.get(rk)!.set(ck, (countBuckets.get(rk)!.get(ck) || 0) + 1);

    if (vIdx >= 0) {
      const rawV = (r[vIdx] ?? '').trim();
      const numV = rawV === '' ? NaN : Number(rawV);
      if (Number.isFinite(numV)) {
        if (!buckets.has(rk)) buckets.set(rk, new Map());
        if (!buckets.get(rk)!.has(ck)) buckets.get(rk)!.set(ck, []);
        buckets.get(rk)!.get(ck)!.push(numV);
      }
    }
  }

  const rowKeys = Array.from(rowSet).sort();
  const colKeys = Array.from(colSet).sort();
  const cells: Record<string, Record<string, number | null>> = {};
  const rowTotals: Record<string, number> = {};
  const colTotals: Record<string, number> = {};
  colKeys.forEach((ck) => { colTotals[ck] = 0; });

  const computeVal = (rk: string, ck: string): number | null => {
    const cnt = countBuckets.get(rk)?.get(ck) || 0;
    if (opts.agg === 'count') return cnt;
    const arr = buckets.get(rk)?.get(ck) || [];
    if (!arr.length) return null;
    if (opts.agg === 'sum') return Number(arr.reduce((s, x) => s + x, 0).toFixed(4));
    if (opts.agg === 'avg') return Number((arr.reduce((s, x) => s + x, 0) / arr.length).toFixed(4));
    if (opts.agg === 'min') return Math.min(...arr);
    return Math.max(...arr);
  };

  let grandTotal = 0;
  for (const rk of rowKeys) {
    cells[rk] = {};
    const allRowNums: number[] = [];
    let rowCnt = 0;
    for (const ck of colKeys) {
      const val = computeVal(rk, ck);
      cells[rk][ck] = val;
      rowCnt += countBuckets.get(rk)?.get(ck) || 0;
      const arr = buckets.get(rk)?.get(ck) || [];
      allRowNums.push(...arr);
      if (val !== null && (opts.agg === 'sum' || opts.agg === 'count')) {
        colTotals[ck] = Number((colTotals[ck] + val).toFixed(4));
      }
    }
    if (opts.agg === 'count') rowTotals[rk] = rowCnt;
    else if (allRowNums.length) {
      if (opts.agg === 'sum') rowTotals[rk] = Number(allRowNums.reduce((s, x) => s + x, 0).toFixed(4));
      else if (opts.agg === 'avg') rowTotals[rk] = Number((allRowNums.reduce((s, x) => s + x, 0) / allRowNums.length).toFixed(4));
      else if (opts.agg === 'min') rowTotals[rk] = Math.min(...allRowNums);
      else rowTotals[rk] = Math.max(...allRowNums);
    } else rowTotals[rk] = 0;
  }

  for (const ck of colKeys) {
    if (opts.agg !== 'sum' && opts.agg !== 'count') {
      const colNums: number[] = [];
      for (const rk of rowKeys) {
        const arr = buckets.get(rk)?.get(ck) || [];
        colNums.push(...arr);
      }
      if (colNums.length) {
        if (opts.agg === 'avg') colTotals[ck] = Number((colNums.reduce((s, x) => s + x, 0) / colNums.length).toFixed(4));
        else if (opts.agg === 'min') colTotals[ck] = Math.min(...colNums);
        else colTotals[ck] = Math.max(...colNums);
      }
    }
  }

  const allNums = rows
    .filter((_, idx) => idx < filtered.length)
    .flatMap(() => [] as number[]);
  void allNums;
  if (opts.agg === 'count') grandTotal = filtered.length;
  else {
    const flatVals: number[] = [];
    filtered.forEach((r) => {
      if (vIdx >= 0) {
        const raw = (r[vIdx] ?? '').trim();
        if (raw !== '' && Number.isFinite(Number(raw))) flatVals.push(Number(raw));
      }
    });
    if (flatVals.length) {
      if (opts.agg === 'sum') grandTotal = Number(flatVals.reduce((s, x) => s + x, 0).toFixed(4));
      else if (opts.agg === 'avg') grandTotal = Number((flatVals.reduce((s, x) => s + x, 0) / flatVals.length).toFixed(4));
      else if (opts.agg === 'min') grandTotal = Math.min(...flatVals);
      else grandTotal = Math.max(...flatVals);
    }
  }

  return {rowKeys, colKeys, cells, rowTotals, colTotals, grandTotal, filteredRowCount: filtered.length};
}

// =========================================================================
// 906: Data Grouping Analyser
// =========================================================================
export interface GroupSummaryRow {
  groupPath: string[];
  count: number;
  missingCategoryUsed: boolean;
  numericCount: number;
  sum: number | null;
  mean: number | null;
  min: number | null;
  max: number | null;
}

export function analyzeGroupings(
  headers: string[],
  rows: string[][],
  groupCols: string[],
  metricCol: string
): GroupSummaryRow[] {
  const gIdxs = groupCols.map((c) => headers.indexOf(c)).filter((i) => i >= 0);
  const mIdx = metricCol ? headers.indexOf(metricCol) : -1;
  const map = new Map<string, {path: string[]; missingFlag: boolean; count: number; nums: number[]}>();

  for (const r of rows) {
    let missingFlag = false;
    const path = gIdxs.map((idx) => {
      const v = (r[idx] ?? '').trim();
      if (!v) {
        missingFlag = true;
        return '(Missing Category)';
      }
      return v;
    });
    const key = path.join(' \u2192 ');
    if (!map.has(key)) map.set(key, {path, missingFlag, count: 0, nums: []});
    const entry = map.get(key)!;
    entry.count++;
    if (mIdx >= 0) {
      const raw = (r[mIdx] ?? '').trim();
      if (raw !== '' && Number.isFinite(Number(raw))) {
        entry.nums.push(Number(raw));
      }
    }
  }

  return Array.from(map.values())
    .sort((a, b) => b.count - a.count || a.path.join('|').localeCompare(b.path.join('|')))
    .map((g) => {
      if (!g.nums.length) {
        return {
          groupPath: g.path,
          count: g.count,
          missingCategoryUsed: g.missingFlag,
          numericCount: 0,
          sum: null,
          mean: null,
          min: null,
          max: null,
        };
      }
      const sum = g.nums.reduce((s, x) => s + x, 0);
      return {
        groupPath: g.path,
        count: g.count,
        missingCategoryUsed: g.missingFlag,
        numericCount: g.nums.length,
        sum: Number(sum.toFixed(4)),
        mean: Number((sum / g.nums.length).toFixed(4)),
        min: Math.min(...g.nums),
        max: Math.max(...g.nums),
      };
    });
}

// =========================================================================
// 907: Data Sampling Tool
// =========================================================================
export type SamplingMethod = 'simple' | 'systematic' | 'stratified';

export function sampleDataset(
  headers: string[],
  rows: string[][],
  opts: {
    method: SamplingMethod;
    sampleSize: number;
    seed: number;
    strataColumn?: string;
  }
): {sampledIndices: number[]; sampledRows: string[][]; note: string; limitations: string} {
  const n = rows.length;
  const k = Math.max(0, Math.min(n, Math.floor(opts.sampleSize)));
  if (n === 0 || k === 0) {
    return {sampledIndices: [], sampledRows: [], note: 'No rows sampled.', limitations: 'Dataset or target sample size is zero.'};
  }
  const rng = createSeededRng(opts.seed || 42);

  if (opts.method === 'simple') {
    const idxs = rows.map((_, i) => i);
    for (let i = idxs.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [idxs[i], idxs[j]] = [idxs[j], idxs[i]];
    }
    const picked = idxs.slice(0, k).sort((a, b) => a - b);
    return {
      sampledIndices: picked,
      sampledRows: picked.map((i) => rows[i]),
      note: `Simple random sample of ${picked.length} rows without replacement (seed=${opts.seed}).`,
      limitations: 'With small sample sizes, rare subgroups may be underrepresented or omitted by chance.',
    };
  }

  if (opts.method === 'systematic') {
    const step = n / k;
    const offset = rng() * step;
    const pickedSet = new Set<number>();
    const picked: number[] = [];
    for (let i = 0; i < k; i++) {
      const idx = Math.min(n - 1, Math.floor(offset + i * step));
      if (!pickedSet.has(idx)) {
        pickedSet.add(idx);
        picked.push(idx);
      }
    }
    return {
      sampledIndices: picked,
      sampledRows: picked.map((i) => rows[i]),
      note: `Systematic sample (interval=${step.toFixed(2)}, offset=${offset.toFixed(2)}, seed=${opts.seed}).`,
      limitations: 'Susceptible to periodic ordering bias if rows follow a repeating cycle matching the step interval.',
    };
  }

  // Stratified sampling
  const sIdx = opts.strataColumn ? headers.indexOf(opts.strataColumn) : -1;
  if (sIdx < 0) {
    return sampleDataset(headers, rows, {...opts, method: 'simple'});
  }
  const groups = new Map<string, number[]>();
  rows.forEach((r, idx) => {
    const key = (r[sIdx] ?? '').trim() || '(Missing)';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(idx);
  });

  const strata = Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  const quotas = strata.map(([key, idxs]) => {
    const exact = (idxs.length / n) * k;
    return {key, idxs, base: Math.floor(exact), frac: exact - Math.floor(exact)};
  });
  let remaining = k - quotas.reduce((s, q) => s + q.base, 0);
  const byRemainder = [...quotas].sort((a, b) => b.frac - a.frac);
  for (const q of byRemainder) {
    if (remaining <= 0) break;
    if (q.base < q.idxs.length) {
      q.base++;
      remaining--;
    }
  }

  const picked: number[] = [];
  for (const q of quotas) {
    const pool = [...q.idxs];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    picked.push(...pool.slice(0, q.base));
  }
  picked.sort((a, b) => a - b);

  return {
    sampledIndices: picked,
    sampledRows: picked.map((i) => rows[i]),
    note: `Proportional stratified sample across ${strata.length} strata in "${opts.strataColumn}" (seed=${opts.seed}).`,
    limitations: 'Rounding small strata to integer counts may slightly shift representation; tiny strata can receive 0 rows if k is very small.',
  };
}

// =========================================================================
// 908: Random Dataset Generator (Synthetic Test Data)
// =========================================================================
export type SyntheticColKind = 'uid' | 'numeric' | 'text' | 'date' | 'category';

export interface SyntheticColumnSpec {
  id: string;
  name: string;
  kind: SyntheticColKind;
  min?: number;
  max?: number;
  decimals?: number;
  categories?: string[];
  missingRatePct: number;
}

const SYNTH_WORDS = ['alpha', 'bravo', 'delta', 'echo', 'horizon', 'metric', 'node', 'pulse', 'signal', 'vector'];

export function generateSyntheticDataset(
  specs: SyntheticColumnSpec[],
  rowCount: number,
  seed: number
): {syntheticTestData: true; headers: string[]; rows: string[][]; csv: string} {
  const safeCount = Math.max(1, Math.min(2000, Math.floor(rowCount)));
  const rng = createSeededRng(seed || 101);
  const headers = specs.map((s) => s.name.trim() || 'column');
  const rows: string[][] = [];

  for (let r = 0; r < safeCount; r++) {
    const row = specs.map((spec) => {
      if (spec.kind !== 'uid' && spec.missingRatePct > 0 && rng() * 100 < spec.missingRatePct) {
        return '';
      }
      if (spec.kind === 'uid') {
        return `SYN-${String(r + 1).padStart(4, '0')}`;
      }
      if (spec.kind === 'numeric') {
        const min = spec.min ?? 0;
        const max = spec.max ?? 100;
        const dec = spec.decimals ?? 2;
        const val = min + rng() * (max - min);
        return dec <= 0 ? String(Math.round(val)) : val.toFixed(dec);
      }
      if (spec.kind === 'date') {
        const startMs = Date.UTC(2024, 0, 1);
        const days = Math.floor(rng() * 730);
        return new Date(startMs + days * 86400000).toISOString().slice(0, 10);
      }
      if (spec.kind === 'category') {
        const cats = spec.categories?.length ? spec.categories : ['Category A', 'Category B', 'Category C'];
        return cats[Math.floor(rng() * cats.length)];
      }
      const w1 = SYNTH_WORDS[Math.floor(rng() * SYNTH_WORDS.length)];
      const w2 = SYNTH_WORDS[Math.floor(rng() * SYNTH_WORDS.length)];
      return `${w1}_${w2}_${Math.floor(rng() * 900 + 100)}`;
    });
    rows.push(row);
  }

  return {
    syntheticTestData: true,
    headers,
    rows,
    csv: serializeCsvRfc4180([headers, ...rows]),
  };
}

// =========================================================================
// 909: Data Normalisation Tool
// =========================================================================
export type NormMethod = 'minmax' | 'zscore' | 'custom';

export interface NormalisedValueRow {
  rowIndex: number;
  originalRaw: string;
  originalNum: number | null;
  transformed: number | null;
  note?: string;
}

export function normaliseNumericColumn(
  rawValues: string[],
  method: NormMethod,
  customMin = 0,
  customMax = 100
): {
  ok: boolean;
  isConstantColumn: boolean;
  validCount: number;
  missingCount: number;
  min: number | null;
  max: number | null;
  mean: number | null;
  stdDev: number | null;
  rows: NormalisedValueRow[];
  warning?: string;
} {
  const parsed = rawValues.map((raw) => {
    const t = raw.trim();
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  });
  const valid = parsed.filter((x): x is number => x !== null);
  const missingCount = parsed.length - valid.length;

  if (!valid.length) {
    return {
      ok: false,
      isConstantColumn: false,
      validCount: 0,
      missingCount,
      min: null,
      max: null,
      mean: null,
      stdDev: null,
      rows: rawValues.map((raw, i) => ({rowIndex: i + 1, originalRaw: raw, originalNum: null, transformed: null, note: 'Missing / non-numeric'})),
      warning: 'No valid numeric values found in selected column.',
    };
  }

  const min = Math.min(...valid);
  const max = Math.max(...valid);
  const mean = valid.reduce((s, x) => s + x, 0) / valid.length;
  const variance = valid.reduce((s, x) => s + Math.pow(x - mean, 2), 0) / valid.length;
  const stdDev = Math.sqrt(variance);
  const isConstant = max === min;

  let warning: string | undefined;
  if (isConstant) {
    warning = 'Constant column detected (min === max, stdDev === 0). Z-score cannot divide by 0; constant scaled values are set to midpoint or 0 cleanly.';
  }

  const rows: NormalisedValueRow[] = rawValues.map((raw, i) => {
    const val = parsed[i];
    if (val === null) {
      return {rowIndex: i + 1, originalRaw: raw, originalNum: null, transformed: null, note: raw.trim() === '' ? 'Missing value' : 'Non-numeric'};
    }
    let transformed: number;
    if (method === 'zscore') {
      transformed = stdDev === 0 ? 0 : Number(((val - mean) / stdDev).toFixed(6));
    } else if (method === 'minmax') {
      transformed = max === min ? 0.5 : Number(((val - min) / (max - min)).toFixed(6));
    } else {
      const span = customMax - customMin;
      transformed = max === min ? Number((customMin + span / 2).toFixed(6)) : Number((customMin + ((val - min) / (max - min)) * span).toFixed(6));
    }
    return {rowIndex: i + 1, originalRaw: raw, originalNum: val, transformed};
  });

  return {
    ok: true,
    isConstantColumn: isConstant,
    validCount: valid.length,
    missingCount,
    min,
    max,
    mean: Number(mean.toFixed(6)),
    stdDev: Number(stdDev.toFixed(6)),
    rows,
    warning,
  };
}

// =========================================================================
// 910: Outlier Detector & 915: Percentile Analyser
// =========================================================================
export function computePercentileR7(sortedAsc: number[], p01: number): number | null {
  if (!sortedAsc.length) return null;
  if (sortedAsc.length === 1) return sortedAsc[0];
  const p = Math.max(0, Math.min(1, p01));
  const idx = p * (sortedAsc.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sortedAsc[lo];
  const frac = idx - lo;
  return sortedAsc[lo] * (1 - frac) + sortedAsc[hi] * frac;
}

export function analyzePercentiles(values: number[], targetPercentile: number): {
  ok: boolean;
  count: number;
  min: number | null;
  q1: number | null;
  median: number | null;
  q3: number | null;
  max: number | null;
  iqr: number | null;
  customValue: number | null;
  methodDoc: string;
} {
  const valid = values.filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (!valid.length) {
    return {ok: false, count: 0, min: null, q1: null, median: null, q3: null, max: null, iqr: null, customValue: null, methodDoc: ''};
  }
  const q1 = computePercentileR7(valid, 0.25)!;
  const median = computePercentileR7(valid, 0.5)!;
  const q3 = computePercentileR7(valid, 0.75)!;
  const customValue = computePercentileR7(valid, Math.max(0, Math.min(100, targetPercentile)) / 100)!;
  return {
    ok: true,
    count: valid.length,
    min: valid[0],
    q1: Number(q1.toFixed(6)),
    median: Number(median.toFixed(6)),
    q3: Number(q3.toFixed(6)),
    max: valid[valid.length - 1],
    iqr: Number((q3 - q1).toFixed(6)),
    customValue: Number(customValue.toFixed(6)),
    methodDoc: 'Hyndman & Fan Type 7 linear interpolation (pos = (p/100) * (N - 1)), matching Excel PERCENTILE.INC and R default.',
  };
}

export function detectOutliers(
  rawValues: string[],
  method: 'iqr' | 'zscore',
  threshold = method === 'iqr' ? 1.5 : 3
): {
  ok: boolean;
  lowerBound: number | null;
  upperBound: number | null;
  outlierIndices: number[];
  summary: string;
  error?: string;
} {
  const nums: Array<{idx: number; val: number}> = [];
  rawValues.forEach((raw, idx) => {
    const t = raw.trim();
    if (t !== '' && Number.isFinite(Number(t))) nums.push({idx, val: Number(t)});
  });
  if (nums.length < 3) {
    return {ok: false, lowerBound: null, upperBound: null, outlierIndices: [], summary: '', error: 'At least 3 numeric records are required.'};
  }
  if (method === 'iqr') {
    const sorted = nums.map((x) => x.val).sort((a, b) => a - b);
    const q1 = computePercentileR7(sorted, 0.25)!;
    const q3 = computePercentileR7(sorted, 0.75)!;
    const iqr = q3 - q1;
    const lo = q1 - threshold * iqr;
    const hi = q3 + threshold * iqr;
    const flagged = nums.filter((x) => x.val < lo || x.val > hi).map((x) => x.idx);
    return {
      ok: true,
      lowerBound: Number(lo.toFixed(6)),
      upperBound: Number(hi.toFixed(6)),
      outlierIndices: flagged,
      summary: `IQR Fence (Q1=${q1.toFixed(3)}, Q3=${q3.toFixed(3)}, IQR=${iqr.toFixed(3)}, k=${threshold}). Records outside [${lo.toFixed(3)}, ${hi.toFixed(3)}] are flagged for review — never auto-deleted.`,
    };
  }
  const mean = nums.reduce((s, x) => s + x.val, 0) / nums.length;
  const std = Math.sqrt(nums.reduce((s, x) => s + Math.pow(x.val - mean, 2), 0) / nums.length);
  if (std === 0) {
    return {
      ok: true,
      lowerBound: mean,
      upperBound: mean,
      outlierIndices: [],
      summary: 'Standard deviation is 0 (constant values); no Z-score outliers detected.',
    };
  }
  const lo = mean - threshold * std;
  const hi = mean + threshold * std;
  const flagged = nums.filter((x) => Math.abs((x.val - mean) / std) > threshold).map((x) => x.idx);
  return {
    ok: true,
    lowerBound: Number(lo.toFixed(6)),
    upperBound: Number(hi.toFixed(6)),
    outlierIndices: flagged,
    summary: `Z-score threshold |z| > ${threshold} (mean=${mean.toFixed(3)}, SD=${std.toFixed(3)}). Flagged records are highlighted only — original data remains untouched.`,
  };
}

// =========================================================================
// 911: Correlation Analyser
// =========================================================================
function averageRanks(vals: number[]): number[] {
  const indexed = vals.map((v, i) => ({v, i})).sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(vals.length);
  let i = 0;
  while (i < indexed.length) {
    let j = i;
    while (j + 1 < indexed.length && indexed[j + 1].v === indexed[i].v) j++;
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) ranks[indexed[k].i] = avgRank;
    i = j + 1;
  }
  return ranks;
}

function pearsonCore(xs: number[], ys: number[]): number | null {
  const n = xs.length;
  if (n < 2) return null;
  const mx = xs.reduce((s, x) => s + x, 0) / n;
  const my = ys.reduce((s, y) => s + y, 0) / n;
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  if (dx2 === 0 || dy2 === 0) return null;
  return num / Math.sqrt(dx2 * dy2);
}

export function computeCorrelation(xsRaw: string[], ysRaw: string[]): {
  ok: boolean;
  pairedCount: number;
  pearson: number | null;
  spearman: number | null;
  points: Array<{x: number; y: number}>;
  error?: string;
} {
  const points: Array<{x: number; y: number}> = [];
  const len = Math.min(xsRaw.length, ysRaw.length);
  for (let i = 0; i < len; i++) {
    const sx = xsRaw[i]?.trim() ?? '';
    const sy = ysRaw[i]?.trim() ?? '';
    if (sx !== '' && sy !== '' && Number.isFinite(Number(sx)) && Number.isFinite(Number(sy))) {
      points.push({x: Number(sx), y: Number(sy)});
    }
  }
  if (points.length < 2) {
    return {ok: false, pairedCount: points.length, pearson: null, spearman: null, points, error: 'At least 2 complete numeric pairs are required.'};
  }
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const r = pearsonCore(xs, ys);
  const rho = pearsonCore(averageRanks(xs), averageRanks(ys));
  if (r === null && rho === null) {
    return {ok: false, pairedCount: points.length, pearson: null, spearman: null, points, error: 'Correlation undefined because one or both columns have zero variance.'};
  }
  return {
    ok: true,
    pairedCount: points.length,
    pearson: r === null ? null : Number(r.toFixed(6)),
    spearman: rho === null ? null : Number(rho.toFixed(6)),
    points,
  };
}

// =========================================================================
// 912: Regression Analyser (Simple & Multiple OLS Linear Regression)
// =========================================================================
function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = A.length;
  const aug = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(aug[r][col]) > Math.abs(aug[pivot][col])) pivot = r;
    }
    if (Math.abs(aug[pivot][col]) < 1e-12) return null;
    [aug[col], aug[pivot]] = [aug[pivot], aug[col]];
    const div = aug[col][col];
    for (let j = col; j <= n; j++) aug[col][j] /= div;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = aug[r][col];
      for (let j = col; j <= n; j++) aug[r][j] -= factor * aug[col][j];
    }
  }
  return aug.map((row) => row[n]);
}

export function fitLinearRegression(
  predictorNames: string[],
  XRows: number[][],
  y: number[]
): {
  ok: boolean;
  intercept: number;
  coefficients: Array<{name: string; value: number}>;
  predictions: number[];
  residuals: number[];
  rSquared: number | null;
  rmse: number | null;
  error?: string;
} {
  const n = y.length;
  const p = predictorNames.length;
  if (n < p + 2) {
    return {ok: false, intercept: 0, coefficients: [], predictions: [], residuals: [], rSquared: null, rmse: null, error: `Need at least ${p + 2} valid rows for ${p} predictor(s).`};
  }
  const m = p + 1; // intercept + p predictors
  const design = XRows.map((row) => [1, ...row]);
  const XtX: number[][] = Array.from({length: m}, () => new Array(m).fill(0));
  const Xty: number[] = new Array(m).fill(0);

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      Xty[j] += design[i][j] * y[i];
      for (let k = 0; k < m; k++) {
        XtX[j][k] += design[i][j] * design[i][k];
      }
    }
  }

  const beta = solveLinearSystem(XtX, Xty);
  if (!beta) {
    return {ok: false, intercept: 0, coefficients: [], predictions: [], residuals: [], rSquared: null, rmse: null, error: 'Singular design matrix (collinear or constant predictor columns).'};
  }

  const predictions = design.map((row) => Number(row.reduce((s, v, idx) => s + v * beta[idx], 0).toFixed(6)));
  const residuals = y.map((actual, i) => Number((actual - predictions[i]).toFixed(6)));
  const meanY = y.reduce((s, v) => s + v, 0) / n;
  const ssTot = y.reduce((s, v) => s + Math.pow(v - meanY, 2), 0);
  const ssRes = residuals.reduce((s, r) => s + r * r, 0);
  const rSquared = ssTot === 0 ? 1 : Number((1 - ssRes / ssTot).toFixed(6));
  const rmse = Number(Math.sqrt(ssRes / n).toFixed(6));

  return {
    ok: true,
    intercept: Number(beta[0].toFixed(6)),
    coefficients: predictorNames.map((name, i) => ({name, value: Number(beta[i + 1].toFixed(6))})),
    predictions,
    residuals,
    rSquared,
    rmse,
  };
}

// =========================================================================
// 913: Trend Analyser & 914: Moving Average Calculator
// =========================================================================
export function analyzeTimeSeriesTrend(
  rawDates: string[],
  rawValues: string[]
): {
  ok: boolean;
  validPoints: Array<{date: string; value: number; pctChangeFromPrev: number | null}>;
  skippedRows: number;
  direction: 'Increasing' | 'Decreasing' | 'Flat';
  overallPctChange: number | null;
  min: number | null;
  max: number | null;
  periodAverages: Array<{period: string; avg: number; count: number}>;
  error?: string;
} {
  const pts: Array<{date: string; value: number; ts: number}> = [];
  let skipped = 0;
  const len = Math.min(rawDates.length, rawValues.length);
  for (let i = 0; i < len; i++) {
    const d = (rawDates[i] ?? '').trim();
    const v = (rawValues[i] ?? '').trim();
    const ts = Date.parse(d);
    if (!d || !Number.isFinite(ts) || v === '' || !Number.isFinite(Number(v))) {
      skipped++;
      continue;
    }
    pts.push({date: d, value: Number(v), ts});
  }
  if (pts.length < 2) {
    return {
      ok: false,
      validPoints: [],
      skippedRows: skipped,
      direction: 'Flat',
      overallPctChange: null,
      min: null,
      max: null,
      periodAverages: [],
      error: 'Require at least 2 rows with valid parseable dates and numeric values.',
    };
  }
  pts.sort((a, b) => a.ts - b.ts);
  const validPoints = pts.map((p, i) => {
    const prev = i > 0 ? pts[i - 1].value : null;
    const pct = prev !== null && prev !== 0 ? Number((((p.value - prev) / Math.abs(prev)) * 100).toFixed(2)) : null;
    return {date: p.date, value: p.value, pctChangeFromPrev: pct};
  });

  const reg = fitLinearRegression(['t'], pts.map((_, i) => [i]), pts.map((p) => p.value));
  const slope = reg.ok ? reg.coefficients[0].value : pts[pts.length - 1].value - pts[0].value;
  const direction: 'Increasing' | 'Decreasing' | 'Flat' = Math.abs(slope) < 1e-6 ? 'Flat' : slope > 0 ? 'Increasing' : 'Decreasing';
  const first = pts[0].value;
  const last = pts[pts.length - 1].value;
  const overallPctChange = first !== 0 ? Number((((last - first) / Math.abs(first)) * 100).toFixed(2)) : null;
  const vals = pts.map((p) => p.value);

  const periodMap = new Map<string, number[]>();
  pts.forEach((p) => {
    const ym = /^\d{4}-\d{2}/.test(p.date) ? p.date.slice(0, 7) : p.date;
    if (!periodMap.has(ym)) periodMap.set(ym, []);
    periodMap.get(ym)!.push(p.value);
  });
  const periodAverages = Array.from(periodMap.entries()).map(([period, arr]) => ({
    period,
    avg: Number((arr.reduce((s, x) => s + x, 0) / arr.length).toFixed(4)),
    count: arr.length,
  }));

  return {
    ok: true,
    validPoints,
    skippedRows: skipped,
    direction,
    overallPctChange,
    min: Math.min(...vals),
    max: Math.max(...vals),
    periodAverages,
  };
}

export function computeMovingAverages(
  values: number[],
  windowSize: number,
  mode: 'sma' | 'wma'
): {
  ok: boolean;
  excludedInitialCount: number;
  rows: Array<{index: number; value: number; average: number | null; excluded: boolean}>;
  error?: string;
} {
  const w = Math.floor(windowSize);
  if (w < 2) return {ok: false, excludedInitialCount: 0, rows: [], error: 'Window size must be at least 2.'};
  if (values.length < w) return {ok: false, excludedInitialCount: values.length, rows: [], error: 'Dataset length is smaller than the window size.'};

  const weightSum = (w * (w + 1)) / 2;
  const rows = values.map((val, i) => {
    if (i < w - 1) {
      return {index: i + 1, value: val, average: null, excluded: true};
    }
    const slice = values.slice(i - w + 1, i + 1);
    let avg: number;
    if (mode === 'sma') {
      avg = slice.reduce((s, x) => s + x, 0) / w;
    } else {
      avg = slice.reduce((s, x, pos) => s + x * (pos + 1), 0) / weightSum;
    }
    return {index: i + 1, value: val, average: Number(avg.toFixed(6)), excluded: false};
  });

  return {ok: true, excludedInitialCount: w - 1, rows};
}

// =========================================================================
// 916: Frequency Distribution & 917: Cross-Tabulation
// =========================================================================
export interface FrequencyBinRow {
  label: string;
  count: number;
  relativePct: number;
  cumulativeCount: number;
  cumulativePct: number;
}

export function buildFrequencyDistribution(
  rawValues: string[],
  mode: 'categorical' | 'numeric_bins',
  binCount = 5
): FrequencyBinRow[] {
  const nonEmpty = rawValues.map((s) => s.trim()).filter(Boolean);
  if (!nonEmpty.length) return [];

  if (mode === 'categorical') {
    const map = new Map<string, number>();
    nonEmpty.forEach((v) => map.set(v, (map.get(v) || 0) + 1));
    const entries = Array.from(map.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    let cum = 0;
    return entries.map(([label, count]) => {
      cum += count;
      return {
        label,
        count,
        relativePct: Number(((count / nonEmpty.length) * 100).toFixed(2)),
        cumulativeCount: cum,
        cumulativePct: Number(((cum / nonEmpty.length) * 100).toFixed(2)),
      };
    });
  }

  const nums = nonEmpty.map(Number).filter((n) => Number.isFinite(n));
  if (!nums.length) return [];
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const k = Math.max(1, Math.min(30, Math.floor(binCount)));
  if (min === max) {
    return [{label: `${min}`, count: nums.length, relativePct: 100, cumulativeCount: nums.length, cumulativePct: 100}];
  }
  const width = (max - min) / k;
  const counts = new Array(k).fill(0);
  for (const x of nums) {
    let idx = Math.floor((x - min) / width);
    if (idx >= k) idx = k - 1;
    if (idx < 0) idx = 0;
    counts[idx]++;
  }
  let cum = 0;
  return counts.map((count, i) => {
    const lo = min + i * width;
    const hi = min + (i + 1) * width;
    cum += count;
    return {
      label: `${lo.toFixed(2)} – ${hi.toFixed(2)}`,
      count,
      relativePct: Number(((count / nums.length) * 100).toFixed(2)),
      cumulativeCount: cum,
      cumulativePct: Number(((cum / nums.length) * 100).toFixed(2)),
    };
  });
}

export function buildCrossTabulation(
  headers: string[],
  rows: string[][],
  rowCol: string,
  colCol: string,
  rowFilter = ''
): {
  rowLabels: string[];
  colLabels: string[];
  counts: Record<string, Record<string, number>>;
  rowTotals: Record<string, number>;
  colTotals: Record<string, number>;
  grandTotal: number;
} {
  const rIdx = headers.indexOf(rowCol);
  const cIdx = headers.indexOf(colCol);
  const counts: Record<string, Record<string, number>> = {};
  const rowTotals: Record<string, number> = {};
  const colTotals: Record<string, number> = {};
  const rSet = new Set<string>();
  const cSet = new Set<string>();
  let grandTotal = 0;
  const q = rowFilter.trim().toLowerCase();

  for (const r of rows) {
    const rv = (rIdx >= 0 ? (r[rIdx] ?? '').trim() : '') || '(Missing)';
    if (q && !rv.toLowerCase().includes(q)) continue;
    const cv = (cIdx >= 0 ? (r[cIdx] ?? '').trim() : '') || '(Missing)';
    rSet.add(rv);
    cSet.add(cv);
    if (!counts[rv]) counts[rv] = {};
    counts[rv][cv] = (counts[rv][cv] || 0) + 1;
    rowTotals[rv] = (rowTotals[rv] || 0) + 1;
    colTotals[cv] = (colTotals[cv] || 0) + 1;
    grandTotal++;
  }

  return {
    rowLabels: Array.from(rSet).sort(),
    colLabels: Array.from(cSet).sort(),
    counts,
    rowTotals,
    colTotals,
    grandTotal,
  };
}

// =========================================================================
// 918: Missing Data Analyser, 919: Validation Rules, 920: Data Quality Scorecard
// =========================================================================
export function analyzeMissingData(headers: string[], rows: string[][]): {
  totalRows: number;
  completeRows: number;
  incompleteRows: number;
  perColumn: Array<{column: string; missingCount: number; missingPct: number}>;
  patterns: Array<{signature: string; count: number}>;
} {
  const missingCounts = new Array(headers.length).fill(0);
  let completeRows = 0;
  const patMap = new Map<string, number>();

  for (const r of rows) {
    const missingCols: string[] = [];
    headers.forEach((col, i) => {
      if ((r[i] ?? '').trim() === '') {
        missingCounts[i]++;
        missingCols.push(col);
      }
    });
    if (missingCols.length === 0) completeRows++;
    const sig = missingCols.length ? `Missing: ${missingCols.join(', ')}` : 'All columns present';
    patMap.set(sig, (patMap.get(sig) || 0) + 1);
  }

  return {
    totalRows: rows.length,
    completeRows,
    incompleteRows: rows.length - completeRows,
    perColumn: headers.map((column, i) => ({
      column,
      missingCount: missingCounts[i],
      missingPct: rows.length ? Number(((missingCounts[i] / rows.length) * 100).toFixed(2)) : 0,
    })),
    patterns: Array.from(patMap.entries())
      .map(([signature, count]) => ({signature, count}))
      .sort((a, b) => b.count - a.count),
  };
}

export interface DataValidationRule {
  id: string;
  column: string;
  ruleType: 'required' | 'numeric_range' | 'text_length' | 'allowed_values' | 'date_iso' | 'unique' | 'cross_column';
  min?: number;
  max?: number;
  allowedList?: string[];
  otherColumn?: string;
  crossOp?: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq';
}

export interface ValidationFailure {
  rowIndex: number;
  column: string;
  ruleType: string;
  value: string;
  reason: string;
}

export function validateDatasetRules(
  headers: string[],
  rows: string[][],
  rules: DataValidationRule[]
): {validCellChecks: number; totalChecks: number; failures: ValidationFailure[]} {
  const failures: ValidationFailure[] = [];
  let totalChecks = 0;

  for (const rule of rules) {
    const colIdx = headers.indexOf(rule.column);
    if (colIdx < 0) continue;

    if (rule.ruleType === 'unique') {
      const seen = new Map<string, number>();
      rows.forEach((r, ri) => {
        totalChecks++;
        const val = (r[colIdx] ?? '').trim();
        if (!val) return;
        if (seen.has(val)) {
          failures.push({rowIndex: ri + 1, column: rule.column, ruleType: 'unique', value: val, reason: `Duplicate of row ${seen.get(val)! + 1}`});
        } else {
          seen.set(val, ri);
        }
      });
      continue;
    }

    const otherIdx = rule.otherColumn ? headers.indexOf(rule.otherColumn) : -1;

    rows.forEach((r, ri) => {
      totalChecks++;
      const val = (r[colIdx] ?? '').trim();
      if (rule.ruleType === 'required') {
        if (!val) failures.push({rowIndex: ri + 1, column: rule.column, ruleType: 'required', value: val, reason: 'Value is missing.'});
      } else if (rule.ruleType === 'numeric_range') {
        if (!val) return;
        const n = Number(val);
        if (!Number.isFinite(n)) failures.push({rowIndex: ri + 1, column: rule.column, ruleType: 'numeric_range', value: val, reason: 'Not numeric.'});
        else if ((rule.min !== undefined && n < rule.min) || (rule.max !== undefined && n > rule.max)) {
          failures.push({rowIndex: ri + 1, column: rule.column, ruleType: 'numeric_range', value: val, reason: `Outside [${rule.min ?? '-inf'}, ${rule.max ?? '+inf'}]`});
        }
      } else if (rule.ruleType === 'text_length') {
        if ((rule.min !== undefined && val.length < rule.min) || (rule.max !== undefined && val.length > rule.max)) {
          failures.push({rowIndex: ri + 1, column: rule.column, ruleType: 'text_length', value: val, reason: `Length ${val.length} outside [${rule.min ?? 0}, ${rule.max ?? 'inf'}]`});
        }
      } else if (rule.ruleType === 'allowed_values') {
        if (!val) return;
        if (rule.allowedList?.length && !rule.allowedList.includes(val)) {
          failures.push({rowIndex: ri + 1, column: rule.column, ruleType: 'allowed_values', value: val, reason: `Not in allowed set (${rule.allowedList.join(', ')})`});
        }
      } else if (rule.ruleType === 'date_iso') {
        if (val && !isStrictIsoDate(val)) {
          failures.push({rowIndex: ri + 1, column: rule.column, ruleType: 'date_iso', value: val, reason: 'Invalid YYYY-MM-DD calendar date.'});
        }
      } else if (rule.ruleType === 'cross_column' && otherIdx >= 0) {
        const other = (r[otherIdx] ?? '').trim();
        if (!val || !other) return;
        const n1 = Number(val);
        const n2 = Number(other);
        const op = rule.crossOp || 'gte';
        let ok = true;
        if (Number.isFinite(n1) && Number.isFinite(n2)) {
          if (op === 'gt') ok = n1 > n2;
          else if (op === 'gte') ok = n1 >= n2;
          else if (op === 'lt') ok = n1 < n2;
          else if (op === 'lte') ok = n1 <= n2;
          else if (op === 'eq') ok = n1 === n2;
          else ok = n1 !== n2;
        } else {
          if (op === 'eq') ok = val === other;
          else if (op === 'neq') ok = val !== other;
        }
        if (!ok) {
          failures.push({rowIndex: ri + 1, column: rule.column, ruleType: 'cross_column', value: `${val} vs ${other}`, reason: `Failed ${rule.column} ${op} ${rule.otherColumn}`});
        }
      }
    });
  }

  return {validCellChecks: Math.max(0, totalChecks - failures.length), totalChecks, failures};
}

export function computeDataQualityScorecard(
  headers: string[],
  rows: string[][],
  weights = {completeness: 25, validity: 25, uniqueness: 20, consistency: 15, formatCompliance: 15},
  rules: DataValidationRule[] = []
): {
  completeness: number;
  validity: number;
  uniqueness: number;
  consistency: number;
  formatCompliance: number;
  weightedOverall: number;
  explanation: string;
} {
  if (!headers.length || !rows.length) {
    return {completeness: 0, validity: 0, uniqueness: 0, consistency: 0, formatCompliance: 0, weightedOverall: 0, explanation: 'Empty dataset.'};
  }
  const totalCells = headers.length * rows.length;
  let nonEmpty = 0;
  let formatOk = 0;
  rows.forEach((r) => {
    headers.forEach((_, i) => {
      const v = (r[i] ?? '').trim();
      if (v !== '') {
        nonEmpty++;
        // Check trimmed whitespace / no control chars / standard clean format
        const raw = r[i] ?? '';
        if (raw === v && !/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(raw)) formatOk++;
      }
    });
  });

  const completeness = Number(((nonEmpty / totalCells) * 100).toFixed(2));
  const rowSignatures = new Set(rows.map((r) => JSON.stringify(r)));
  const uniqueness = Number(((rowSignatures.size / rows.length) * 100).toFixed(2));
  const formatCompliance = nonEmpty > 0 ? Number(((formatOk / nonEmpty) * 100).toFixed(2)) : 100;

  let validity = 100;
  if (rules.length) {
    const res = validateDatasetRules(headers, rows, rules);
    validity = res.totalChecks > 0 ? Number(((res.validCellChecks / res.totalChecks) * 100).toFixed(2)) : 100;
  } else {
    // Column type consistency heuristic
    let consistentCols = 0;
    headers.forEach((_, ci) => {
      const vals = rows.map((r) => (r[ci] ?? '').trim()).filter(Boolean);
      if (!vals.length) { consistentCols++; return; }
      const numRatio = vals.filter((v) => Number.isFinite(Number(v))).length / vals.length;
      if (numRatio === 1 || numRatio === 0) consistentCols++;
      else consistentCols += Math.max(numRatio, 1 - numRatio);
    });
    validity = Number(((consistentCols / headers.length) * 100).toFixed(2));
  }

  // Consistency: case uniformity + consistent column width
  const expectedLen = headers.length;
  const matchingWidthRows = rows.filter((r) => r.length === expectedLen).length;
  const consistency = Number(((matchingWidthRows / rows.length) * 100).toFixed(2));

  const wSum = weights.completeness + weights.validity + weights.uniqueness + weights.consistency + weights.formatCompliance || 100;
  const weightedOverall = Number((
    (completeness * weights.completeness +
      validity * weights.validity +
      uniqueness * weights.uniqueness +
      consistency * weights.consistency +
      formatCompliance * weights.formatCompliance) /
    wSum
  ).toFixed(2));

  return {
    completeness,
    validity,
    uniqueness,
    consistency,
    formatCompliance,
    weightedOverall,
    explanation: `Weighted average over Completeness (${weights.completeness}%), Validity (${weights.validity}%), Uniqueness (${weights.uniqueness}%), Consistency (${weights.consistency}%), and Format Compliance (${weights.formatCompliance}%). Informational internal quality metric only — not an official certification.`,
  };
}

// =========================================================================
// 922: Citation Format Builder (Strict non-fabrication)
// =========================================================================
export type CitationStyle = 'APA' | 'MLA' | 'Chicago' | 'IEEE';

export interface CitationFields {
  authors: string;
  title: string;
  publication: string;
  year: string;
  volume?: string;
  pages?: string;
  doiOrUrl?: string;
}

export function formatResearchCitation(
  fields: CitationFields,
  style: CitationStyle
): {formatted: string; missingFields: string[]; styleRuleNote: string} {
  const missingFields: string[] = [];
  const a = fields.authors.trim();
  const t = fields.title.trim();
  const p = fields.publication.trim();
  const y = fields.year.trim();
  const vol = (fields.volume || '').trim();
  const pg = (fields.pages || '').trim();
  const loc = (fields.doiOrUrl || '').trim();

  if (!a) missingFields.push('Author(s)');
  if (!t) missingFields.push('Title');
  if (!p) missingFields.push('Publication / Publisher');
  if (!y) missingFields.push('Year');

  if (style === 'APA') {
    const parts = [
      a || '[Author omitted]',
      y ? `(${y}).` : '([Year omitted]).',
      t ? `${t}.` : '[Title omitted].',
      p ? `${p}${vol ? `, ${vol}` : ''}${pg ? `, ${pg}` : ''}.` : '',
      loc || '',
    ].filter(Boolean);
    return {
      formatted: parts.join(' '),
      missingFields,
      styleRuleNote: 'APA 7th Edition: Author(s). (Year). Title. Publication, Volume, Pages. DOI/URL.',
    };
  }
  if (style === 'MLA') {
    const parts = [
      a ? `${a}.` : '[Author omitted].',
      t ? `"${t}."` : '"[Title omitted]."',
      p ? `${p},` : '',
      vol ? `${vol},` : '',
      y ? `${y},` : '[Year omitted],',
      pg ? `pp. ${pg}.` : '',
      loc ? `${loc}.` : '',
    ].filter(Boolean);
    return {
      formatted: parts.join(' '),
      missingFields,
      styleRuleNote: 'MLA 9th Edition: Author(s). "Title." Publication, Volume, Year, pp. Pages. DOI/URL.',
    };
  }
  if (style === 'Chicago') {
    const parts = [
      a ? `${a}.` : '[Author omitted].',
      t ? `"${t}."` : '"[Title omitted]."',
      p ? `${p}${vol ? ` ${vol}` : ''}` : '',
      y ? `(${y})${pg ? `: ${pg}` : ''}.` : '([Year omitted]).',
      loc || '',
    ].filter(Boolean);
    return {
      formatted: parts.join(' '),
      missingFields,
      styleRuleNote: 'Chicago 17th (Notes & Bibliography): Author(s). "Title." Publication Volume (Year): Pages. DOI/URL.',
    };
  }
  const parts = [
    a ? `${a},` : '[Author omitted],',
    t ? `"${t},"` : '"[Title omitted],"',
    p ? `${p},` : '',
    vol ? `vol. ${vol},` : '',
    pg ? `pp. ${pg},` : '',
    y ? `${y}.` : '[Year omitted].',
    loc ? `[Online]. Available: ${loc}` : '',
  ].filter(Boolean);
  return {
    formatted: parts.join(' '),
    missingFields,
    styleRuleNote: 'IEEE Style: [N] A. Author, "Title," Publication, vol. X, pp. Y, Year.',
  };
}
