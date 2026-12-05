import {formatNumber, safeEvalMath} from '../../utils/toolHelpers';

export type EngineResult<T> = {ok: true; data: T} | {ok: false; error: string};

// 041 Standard calculator % evaluator & expression engine
export function evaluateStandardCalcExpr(expr: string): EngineResult<number> {
  const cleaned = expr.trim();
  if (!cleaned) return {ok: false, error: 'Enter an expression or number.'};
  try {
    // Support trailing % on binary ops: A + B% -> A + (A * B / 100); A * B% -> A * (B / 100)
    const normalized = cleaned
      .replace(/(\d+(?:\.\d+)?)\s*([+-])\s*(\d+(?:\.\d+)?)%/g, '($1 $2 ($1 * ($3 / 100)))')
      .replace(/(\d+(?:\.\d+)?)%/g, '($1 / 100)');
    const val = safeEvalMath(normalized, undefined, false);
    if (!Number.isFinite(val)) return {ok: false, error: 'Result is undefined or out of range.'};
    return {ok: true, data: val};
  } catch (e) {
    return {ok: false, error: e instanceof Error ? e.message : 'Invalid arithmetic expression.'};
  }
}

// 043 Percentage Calculator (all 5 modes)
export function calcPercentageMetrics(params: {
  xOfY_p: number;
  xOfY_v: number;
  whatPct_x: number;
  whatPct_y: number;
  inc_base: number;
  inc_pct: number;
  dec_base: number;
  dec_pct: number;
  diff_a: number;
  diff_b: number;
}) {
  const xOfY = (params.xOfY_p / 100) * params.xOfY_v;
  const whatPct = params.whatPct_y !== 0 ? (params.whatPct_x / params.whatPct_y) * 100 : null;
  const incResult = params.inc_base * (1 + params.inc_pct / 100);
  const decResult = params.dec_base * (1 - params.dec_pct / 100);
  const pctChange =
    params.diff_a !== 0 ? ((params.diff_b - params.diff_a) / Math.abs(params.diff_a)) * 100 : null;
  const avgDenom = (Math.abs(params.diff_a) + Math.abs(params.diff_b)) / 2;
  const pctDiff = avgDenom !== 0 ? (Math.abs(params.diff_a - params.diff_b) / avgDenom) * 100 : 0;

  return {xOfY, whatPct, incResult, decResult, pctChange, pctDiff};
}

export function gcdInt(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y) [x, y] = [y, x % y];
  return x || 1;
}

// 044 Fraction & Decimal-to-Fraction
export function decimalToSimplifiedFraction(decStr: string): EngineResult<{
  num: number;
  den: number;
  whole: number;
  remNum: number;
}> {
  const clean = decStr.trim();
  if (!clean) return {ok: false, error: 'Enter a decimal value.'};
  const val = Number(clean);
  if (!Number.isFinite(val)) return {ok: false, error: 'Invalid decimal number.'};
  if (Number.isInteger(val)) return {ok: true, data: {num: val, den: 1, whole: val, remNum: 0}};

  const sign = val < 0 ? -1 : 1;
  const abs = Math.abs(val);
  // Continued fraction approximation up to denominator <= 1_000_000
  let h1 = 1, h2 = 0, k1 = 0, k2 = 1;
  let b = abs;
  for (let i = 0; i < 32; i++) {
    const a = Math.floor(b);
    const auxH = a * h1 + h2;
    const auxK = a * k1 + k2;
    if (auxK > 1_000_000) break;
    h2 = h1; h1 = auxH;
    k2 = k1; k1 = auxK;
    if (Math.abs(abs - h1 / k1) < 1e-11) break;
    const frac = b - a;
    if (frac === 0) break;
    b = 1 / frac;
  }
  const g = gcdInt(h1, k1);
  const num = (sign * h1) / g;
  const den = k1 / g;
  const whole = Math.trunc(num / den);
  const remNum = Math.abs(num % den);
  return {ok: true, data: {num, den, whole, remNum}};
}

// 046 Proportion Calculator (Direct & Inverse)
export function solveProportion(params: {
  mode: 'direct' | 'inverse';
  a: string;
  b: string;
  c: string;
  d: string;
  solveFor: 'a' | 'b' | 'c' | 'd';
}): EngineResult<{unknown: 'a' | 'b' | 'c' | 'd'; value: number; a: number; b: number; c: number; d: number; steps: string[]}> {
  const vals = {
    a: params.solveFor === 'a' ? 0 : Number(params.a),
    b: params.solveFor === 'b' ? 0 : Number(params.b),
    c: params.solveFor === 'c' ? 0 : Number(params.c),
    d: params.solveFor === 'd' ? 0 : Number(params.d),
  };
  for (const k of ['a', 'b', 'c', 'd'] as const) {
    if (k !== params.solveFor && (!params[k].trim() || !Number.isFinite(vals[k]))) {
      return {ok: false, error: `Enter a valid number for ${k.toUpperCase()}.`};
    }
  }

  let res = 0;
  const steps: string[] = [];
  if (params.mode === 'direct') {
    steps.push('Direct proportion: A / B = C / D  ⇔  A · D = B · C');
    if (params.solveFor === 'a') {
      if (vals.d === 0) return {ok: false, error: 'Denominator D cannot be 0.'};
      res = (vals.b * vals.c) / vals.d;
      steps.push(`A = (B × C) / D = (${vals.b} × ${vals.c}) / ${vals.d} = ${formatNumber(res, 8)}`);
    } else if (params.solveFor === 'b') {
      if (vals.c === 0) return {ok: false, error: 'Denominator C cannot be 0.'};
      res = (vals.a * vals.d) / vals.c;
      steps.push(`B = (A × D) / C = (${vals.a} × ${vals.d}) / ${vals.c} = ${formatNumber(res, 8)}`);
    } else if (params.solveFor === 'c') {
      if (vals.b === 0) return {ok: false, error: 'Denominator B cannot be 0.'};
      res = (vals.a * vals.d) / vals.b;
      steps.push(`C = (A × D) / B = (${vals.a} × ${vals.d}) / ${vals.b} = ${formatNumber(res, 8)}`);
    } else {
      if (vals.a === 0) return {ok: false, error: 'Denominator A cannot be 0.'};
      res = (vals.b * vals.c) / vals.a;
      steps.push(`D = (B × C) / A = (${vals.b} × ${vals.c}) / ${vals.a} = ${formatNumber(res, 8)}`);
    }
  } else {
    steps.push('Inverse proportion: A · B = C · D');
    if (params.solveFor === 'a') {
      if (vals.b === 0) return {ok: false, error: 'B cannot be 0 in inverse proportion when solving for A.'};
      res = (vals.c * vals.d) / vals.b;
      steps.push(`A = (C × D) / B = (${vals.c} × ${vals.d}) / ${vals.b} = ${formatNumber(res, 8)}`);
    } else if (params.solveFor === 'b') {
      if (vals.a === 0) return {ok: false, error: 'A cannot be 0 in inverse proportion when solving for B.'};
      res = (vals.c * vals.d) / vals.a;
      steps.push(`B = (C × D) / A = (${vals.c} × ${vals.d}) / ${vals.a} = ${formatNumber(res, 8)}`);
    } else if (params.solveFor === 'c') {
      if (vals.d === 0) return {ok: false, error: 'D cannot be 0 in inverse proportion when solving for C.'};
      res = (vals.a * vals.b) / vals.d;
      steps.push(`C = (A × B) / D = (${vals.a} × ${vals.b}) / ${vals.d} = ${formatNumber(res, 8)}`);
    } else {
      if (vals.c === 0) return {ok: false, error: 'C cannot be 0 in inverse proportion when solving for D.'};
      res = (vals.a * vals.b) / vals.c;
      steps.push(`D = (A × B) / C = (${vals.a} × ${vals.b}) / ${vals.c} = ${formatNumber(res, 8)}`);
    }
  }

  vals[params.solveFor] = res;
  return {ok: true, data: {unknown: params.solveFor, value: res, ...vals, steps}};
}

// Parse strict numeric list (returns error token if non-numeric garbage entered)
export function parseStrictNumbers(raw: string): EngineResult<number[]> {
  const parts = raw
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!parts.length) return {ok: false, error: 'Enter at least one numeric value.'};
  const nums: number[] = [];
  for (const p of parts) {
    const n = Number(p);
    if (!Number.isFinite(n)) return {ok: false, error: `Invalid numeric entry: "${p}"`};
    nums.push(n);
  }
  return {ok: true, data: nums};
}

// 047 Average Calculator (Mean, Median, Mode, Range + Geometric/Harmonic)
export function calcAverageSet(raw: string): EngineResult<{
  count: number;
  sum: number;
  mean: number;
  median: number;
  modes: number[];
  min: number;
  max: number;
  range: number;
  geometricMean: number | null;
  harmonicMean: number | null;
}> {
  const parsed = parseStrictNumbers(raw);
  if (!parsed.ok) return parsed;
  const nums = parsed.data;
  const sorted = [...nums].sort((a, b) => a - b);
  const n = sorted.length;
  const sum = sorted.reduce((s, v) => s + v, 0);
  const mean = sum / n;
  const median = n % 2 === 1 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;

  const freq = new Map<number, number>();
  for (const v of sorted) freq.set(v, (freq.get(v) || 0) + 1);
  let maxF = 0;
  for (const f of freq.values()) if (f > maxF) maxF = f;
  const modes = maxF > 1 ? [...freq.entries()].filter(([, f]) => f === maxF).map(([v]) => v) : [];

  const min = sorted[0];
  const max = sorted[n - 1];
  const range = max - min;
  const geometricMean = sorted.every((x) => x > 0)
    ? Math.exp(sorted.reduce((s, x) => s + Math.log(x), 0) / n)
    : null;
  const harmonicMean = sorted.every((x) => x !== 0)
    ? n / sorted.reduce((s, x) => s + 1 / x, 0)
    : null;

  return {ok: true, data: {count: n, sum, mean, median, modes, min, max, range, geometricMean, harmonicMean}};
}

// 048 Weighted Average
export function calcWeightedAverage(
  rows: Array<{value: string; weight: string}>
): EngineResult<{weightedMean: number; totalWeight: number; weightedSum: number; count: number}> {
  if (!rows.length) return {ok: false, error: 'Add at least one (value, weight) pair.'};
  let wSum = 0;
  let vwSum = 0;
  for (let i = 0; i < rows.length; i++) {
    const v = Number(rows[i].value);
    const w = Number(rows[i].weight);
    if (!rows[i].value.trim() || !Number.isFinite(v)) return {ok: false, error: `Row ${i + 1}: enter a valid value.`};
    if (!rows[i].weight.trim() || !Number.isFinite(w) || w < 0) {
      return {ok: false, error: `Row ${i + 1}: weight must be a non-negative number.`};
    }
    wSum += w;
    vwSum += v * w;
  }
  if (wSum <= 0) return {ok: false, error: 'Total weight must be greater than zero.'};
  return {ok: true, data: {weightedMean: vwSum / wSum, totalWeight: wSum, weightedSum: vwSum, count: rows.length}};
}

// 049 & 074 Statistics & Standard Deviation
export function calcStatsSummary(raw: string): EngineResult<{
  count: number;
  sum: number;
  mean: number;
  median: number;
  modes: number[];
  min: number;
  max: number;
  range: number;
  popVariance: number;
  sampleVariance: number | null;
  popStdDev: number;
  sampleStdDev: number | null;
  q1: number;
  q3: number;
  iqr: number;
}> {
  const avgRes = calcAverageSet(raw);
  if (!avgRes.ok) return avgRes;
  const {count: n, sum, mean, median, modes, min, max, range} = avgRes.data;
  const sorted = parseStrictNumbers(raw);
  if (!sorted.ok) return sorted;
  const arr = [...sorted.data].sort((a, b) => a - b);
  const ss = arr.reduce((s, v) => s + (v - mean) ** 2, 0);
  const popVariance = ss / n;
  const sampleVariance = n > 1 ? ss / (n - 1) : null;
  const popStdDev = Math.sqrt(popVariance);
  const sampleStdDev = sampleVariance !== null ? Math.sqrt(sampleVariance) : null;

  const quantile = (q: number) => {
    const pos = (arr.length - 1) * q;
    const base = Math.floor(pos);
    const rest = pos - base;
    return arr[base + 1] !== undefined ? arr[base] + rest * (arr[base + 1] - arr[base]) : arr[base];
  };
  const q1 = quantile(0.25);
  const q3 = quantile(0.75);
  return {
    ok: true,
    data: {count: n, sum, mean, median, modes, min, max, range, popVariance, sampleVariance, popStdDev, sampleStdDev, q1, q3, iqr: q3 - q1},
  };
}

// 050 Random Number Generator (Mulberry32 seeded or crypto.getRandomValues)
export function generateRandomNumbers(params: {
  min: number;
  max: number;
  count: number;
  mode: 'integer' | 'decimal';
  decimals: number;
  seed?: string;
}): EngineResult<{values: number[]; seeded: boolean}> {
  const {min, max, count, mode, decimals, seed} = params;
  if (!Number.isFinite(min) || !Number.isFinite(max)) return {ok: false, error: 'Minimum and maximum must be valid numbers.'};
  if (min > max) return {ok: false, error: 'Minimum cannot exceed maximum.'};
  if (!Number.isInteger(count) || count < 1 || count > 1000) return {ok: false, error: 'Count must be an integer between 1 and 1000.'};

  if (mode === 'integer') {
    const lo = Math.ceil(min);
    const hi = Math.floor(max);
    if (lo > hi) return {ok: false, error: 'No integers exist within that [min, max] interval.'};
  }

  let nextFloat: () => number;
  const seedTrimmed = (seed || '').trim();
  if (seedTrimmed) {
    // Deterministic hash of seed string -> Mulberry32
    let h = 2166136261 >>> 0;
    for (let i = 0; i < seedTrimmed.length; i++) {
      h ^= seedTrimmed.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    let state = h >>> 0;
    nextFloat = () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  } else {
    nextFloat = () => {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return buf[0] / 4294967296;
    };
  }

  const values: number[] = [];
  if (mode === 'integer') {
    const lo = Math.ceil(min);
    const hi = Math.floor(max);
    const span = hi - lo + 1;
    for (let i = 0; i < count; i++) {
      values.push(lo + Math.floor(nextFloat() * span));
    }
  } else {
    const d = Math.min(8, Math.max(1, Math.round(decimals)));
    for (let i = 0; i < count; i++) {
      const v = min + nextFloat() * (max - min);
      values.push(Number(v.toFixed(d)));
    }
  }
  return {ok: true, data: {values, seeded: !!seedTrimmed}};
}

// 051 Prime Checker & 052 Prime Generator & 053 Factor Calculator
export function analyzeIntegerPrimality(raw: string): EngineResult<{
  n: number;
  isPrime: boolean;
  classification: 'Prime' | 'Composite' | 'Unit (1)' | 'Non-positive';
  factors: Array<{p: number; exp: number}>;
  divisors: number[];
  phi: number | null;
  reason: string;
}> {
  const s = raw.trim();
  if (!s) return {ok: false, error: 'Enter an integer to test.'};
  const n = Number(s);
  if (!Number.isFinite(n) || !Number.isInteger(n)) {
    return {ok: false, error: 'Primality is defined only for whole integers (e.g. 2, 17, 360).'};
  }
  if (n > 1e12 || n < -1e12) {
    return {ok: false, error: 'Supported integer range is −10¹² to +10¹².'};
  }
  if (n <= 0) {
    return {
      ok: true,
      data: {
        n,
        isPrime: false,
        classification: 'Non-positive',
        factors: [],
        divisors: [],
        phi: null,
        reason: `${n} is not prime because prime numbers must be integers greater than 1.`,
      },
    };
  }
  if (n === 1) {
    return {
      ok: true,
      data: {
        n: 1,
        isPrime: false,
        classification: 'Unit (1)',
        factors: [],
        divisors: [1],
        phi: 1,
        reason: '1 is a mathematical unit — neither prime nor composite because it has only one positive divisor.',
      },
    };
  }

  const factors: Array<{p: number; exp: number}> = [];
  let rem = n;
  for (let d = 2; d * d <= rem; d += d === 2 ? 1 : 2) {
    if (rem % d === 0) {
      let exp = 0;
      while (rem % d === 0) {
        rem /= d;
        exp++;
      }
      factors.push({p: d, exp});
    }
  }
  if (rem > 1) factors.push({p: rem, exp: 1});
  const isPrime = factors.length === 1 && factors[0].exp === 1;
  let phi = n;
  for (const f of factors) phi = (phi / f.p) * (f.p - 1);

  const divisors: number[] = [];
  if (n <= 1e7) {
    for (let i = 1; i * i <= n; i++) {
      if (n % i === 0) {
        divisors.push(i);
        if (i !== n / i) divisors.push(n / i);
      }
    }
    divisors.sort((a, b) => a - b);
  }

  return {
    ok: true,
    data: {
      n,
      isPrime,
      classification: isPrime ? 'Prime' : 'Composite',
      factors,
      divisors,
      phi,
      reason: isPrime
        ? `${n} has exactly two positive divisors: 1 and ${n}.`
        : `${n} has ${factors.map((f) => (f.exp > 1 ? `${f.p}^${f.exp}` : f.p)).join(' × ')} as prime factorization.`,
    },
  };
}

export function generatePrimesRange(start: number, end: number): EngineResult<{primes: number[]; count: number}> {
  if (!Number.isInteger(start) || !Number.isInteger(end)) return {ok: false, error: 'Start and end bounds must be integers.'};
  if (end < start) return {ok: false, error: 'End value must be greater than or equal to start.'};
  if (end > 2_000_000 || end - start > 500_000) {
    return {ok: false, error: 'To keep browser response instant, keep end ≤ 2,000,000 and range span ≤ 500,000.'};
  }
  if (end < 2) return {ok: true, data: {primes: [], count: 0}};

  const lo = Math.max(2, start);
  const limit = Math.floor(Math.sqrt(end));
  const isCompSmall = new Uint8Array(limit + 1);
  const smallPrimes: number[] = [];
  for (let i = 2; i <= limit; i++) {
    if (!isCompSmall[i]) {
      smallPrimes.push(i);
      for (let j = i * i; j <= limit; j += i) isCompSmall[j] = 1;
    }
  }

  const size = end - lo + 1;
  const isComp = new Uint8Array(size);
  for (const p of smallPrimes) {
    let first = Math.max(p * p, Math.ceil(lo / p) * p);
    for (let m = first; m <= end; m += p) isComp[m - lo] = 1;
  }

  const primes: number[] = [];
  for (let i = 0; i < size; i++) {
    if (!isComp[i]) primes.push(lo + i);
  }
  return {ok: true, data: {primes, count: primes.length}};
}

export function findAllFactors(raw: string): EngineResult<{
  n: number;
  factors: number[];
  pairs: Array<[number, number]>;
  classification: 'Prime' | 'Composite' | 'Unit';
}> {
  const s = raw.trim();
  const n = Number(s);
  if (!s || !Number.isInteger(n) || n < 1 || n > 10_000_000) {
    return {ok: false, error: 'Enter a positive integer between 1 and 10,000,000.'};
  }
  const factors: number[] = [];
  const pairs: Array<[number, number]> = [];
  for (let i = 1; i * i <= n; i++) {
    if (n % i === 0) {
      factors.push(i);
      pairs.push([i, n / i]);
      if (i !== n / i) factors.push(n / i);
    }
  }
  factors.sort((a, b) => a - b);
  const classification = n === 1 ? 'Unit' : factors.length === 2 ? 'Prime' : 'Composite';
  return {ok: true, data: {n, factors, pairs, classification}};
}

// 054 BigInt GCD & LCM
export function calcGcdLcmBig(raw: string): EngineResult<{gcd: string; lcm: string; count: number}> {
  const tokens = raw.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
  if (tokens.length < 1) return {ok: false, error: 'Enter at least one non-zero integer.'};
  const vals: bigint[] = [];
  for (const t of tokens) {
    if (!/^-?\d+$/.test(t)) return {ok: false, error: `"${t}" is not a whole integer.`};
    const b = BigInt(t);
    const abs = b < 0n ? -b : b;
    if (abs === 0n) return {ok: false, error: 'All integers must be non-zero for LCM.'};
    vals.push(abs);
  }
  const gcdB = (x: bigint, y: bigint): bigint => {
    while (y !== 0n) [x, y] = [y, x % y];
    return x;
  };
  let g = vals[0];
  let l = vals[0];
  for (let i = 1; i < vals.length; i++) {
    g = gcdB(g, vals[i]);
    l = (l * vals[i]) / gcdB(l, vals[i]);
  }
  return {ok: true, data: {gcd: g.toString(), lcm: l.toString(), count: vals.length}};
}

// 055 Factorial Calculator
export function calcFactorialStrict(raw: string): EngineResult<{n: number; exact: string; digits: number; approxSci: string}> {
  const s = raw.trim();
  const n = Number(s);
  if (!s || !Number.isInteger(n)) return {ok: false, error: 'Factorial requires a non-negative integer.'};
  if (n < 0) return {ok: false, error: 'Factorial is undefined for negative integers.'};
  if (n > 2000) return {ok: false, error: 'Maximum supported n is 2,000 for instant exact display.'};

  let res = 1n;
  for (let i = 2n; i <= BigInt(n); i++) res *= i;
  const exact = res.toString();
  const digits = exact.length;
  const lead = exact.slice(0, 6);
  const approxSci = digits <= 12 ? exact : `${lead[0]}.${lead.slice(1)} × 10^${digits - 1}`;
  return {ok: true, data: {n, exact, digits, approxSci}};
}

// 056 Power and Root Calculator
export function calcPowerRoot(
  xStr: string,
  yStr: string,
  rootIndexStr: string
): EngineResult<{
  power: number;
  sqrtX: number | null;
  sqrtError: string | null;
  cbrtX: number;
  nthRoot: number | null;
  nthRootError: string | null;
}> {
  if (!xStr.trim() || !yStr.trim() || !rootIndexStr.trim()) {
    return {ok: false, error: 'Fill in base, exponent, and root index.'};
  }
  const x = Number(xStr);
  const y = Number(yStr);
  const n = Number(rootIndexStr);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(n)) {
    return {ok: false, error: 'Enter valid finite numbers.'};
  }
  if (x === 0 && y < 0) return {ok: false, error: '0 raised to a negative exponent is undefined (division by zero).'};
  if (x < 0 && !Number.isInteger(y)) {
    return {ok: false, error: 'Raising a negative base to a fractional exponent is not real-valued.'};
  }
  const power = Math.pow(x, y);
  if (!Number.isFinite(power)) return {ok: false, error: 'Power result overflowed JavaScript number range.'};

  const sqrtX = x >= 0 ? Math.sqrt(x) : null;
  const sqrtError = x < 0 ? 'Even (square) root of a negative number is not real.' : null;
  const cbrtX = Math.cbrt(x);

  let nthRoot: number | null = null;
  let nthRootError: string | null = null;
  if (n === 0) {
    nthRootError = 'Root index n cannot be 0.';
  } else if (x < 0) {
    if (Number.isInteger(n) && Math.abs(n) % 2 === 1) {
      nthRoot = -Math.pow(-x, 1 / n);
    } else {
      nthRootError = 'Real n-th root of a negative number requires an odd integer root index.';
    }
  } else if (x === 0 && n < 0) {
    nthRootError = 'Negative root of 0 is undefined.';
  } else {
    nthRoot = Math.pow(x, 1 / n);
    if (!Number.isFinite(nthRoot)) {
      nthRoot = null;
      nthRootError = 'n-th root overflowed range.';
    }
  }

  return {ok: true, data: {power, sqrtX, sqrtError, cbrtX, nthRoot, nthRootError}};
}

// 057 Logarithm Calculator
export function calcLogarithms(xStr: string, customBaseStr: string): EngineResult<{
  log10: number;
  ln: number;
  log2: number;
  logBase: number | null;
  customBaseError: string | null;
}> {
  if (!xStr.trim()) return {ok: false, error: 'Enter a positive argument x.'};
  const x = Number(xStr);
  if (!Number.isFinite(x) || x <= 0) {
    return {ok: false, error: 'Logarithm argument x must be strictly positive (x > 0).'};
  }
  const log10 = Math.log10(x);
  const ln = Math.log(x);
  const log2 = Math.log2(x);

  let logBase: number | null = null;
  let customBaseError: string | null = null;
  const b = Number(customBaseStr);
  if (!customBaseStr.trim() || !Number.isFinite(b) || b <= 0 || b === 1) {
    customBaseError = 'Logarithm base b must satisfy b > 0 and b ≠ 1.';
  } else {
    logBase = Math.log(x) / Math.log(b);
  }
  return {ok: true, data: {log10, ln, log2, logBase, customBaseError}};
}

// 058 Bidirectional Scientific Notation Converter
export function convertSciNotation(
  mode: 'decToSci' | 'sciToDec',
  decStr: string,
  mantissaStr: string,
  exponentStr: string,
  sigFigs: number
): EngineResult<{scientific: string; engineering: string; ordinary: string; eNotation: string}> {
  const sf = Math.min(12, Math.max(1, Math.round(sigFigs)));
  let n: number;
  if (mode === 'decToSci') {
    if (!decStr.trim()) return {ok: false, error: 'Enter a number (e.g. 299792458 or 0.00045).'};
    n = Number(decStr.trim());
    if (!Number.isFinite(n)) return {ok: false, error: 'Invalid numeric input.'};
  } else {
    const a = Number(mantissaStr);
    const e = Number(exponentStr);
    if (!mantissaStr.trim() || !exponentStr.trim() || !Number.isFinite(a) || !Number.isInteger(e)) {
      return {ok: false, error: 'Enter a finite coefficient a and integer exponent n.'};
    }
    n = a * Math.pow(10, e);
    if (!Number.isFinite(n)) return {ok: false, error: 'Result exceeds standard floating-point range.'};
  }

  if (n === 0) return {ok: true, data: {scientific: '0 × 10^0', engineering: '0 × 10^0', ordinary: '0', eNotation: '0e+0'}};
  const exp = Math.floor(Math.log10(Math.abs(n)));
  const engExp = Math.floor(exp / 3) * 3;
  const mant = n / Math.pow(10, exp);
  const engMant = n / Math.pow(10, engExp);
  const fmtMant = (v: number) => Number(v.toPrecision(sf)).toString();

  // Format ordinary decimal cleanly without unexpected e-notation for reasonable exponents
  let ordinary = n.toString();
  if (Math.abs(exp) <= 20) {
    ordinary = Number(n.toPrecision(sf)).toLocaleString('en-US', {useGrouping: false, maximumSignificantDigits: sf});
  }

  return {
    ok: true,
    data: {
      scientific: `${fmtMant(mant)} × 10^${exp}`,
      engineering: `${fmtMant(engMant)} × 10^${engExp}`,
      ordinary,
      eNotation: n.toExponential(Math.max(0, sf - 1)),
    },
  };
}

// 059 Signed BigInt Base Converter
export function parseSignedBigIntInBase(raw: string, base: number): EngineResult<bigint> {
  let clean = raw.trim().toLowerCase();
  if (!clean) return {ok: false, error: 'Enter an integer to convert.'};
  if (base < 2 || base > 36 || !Number.isInteger(base)) return {ok: false, error: 'Base must be 2–36.'};

  let negative = false;
  if (clean.startsWith('-')) {
    negative = true;
    clean = clean.slice(1).trim();
  } else if (clean.startsWith('+')) {
    clean = clean.slice(1).trim();
  }
  // Strip optional standard prefixes matching the selected base
  if (base === 16 && clean.startsWith('0x')) clean = clean.slice(2);
  else if (base === 2 && clean.startsWith('0b')) clean = clean.slice(2);
  else if (base === 8 && clean.startsWith('0o')) clean = clean.slice(2);

  if (!clean) return {ok: false, error: 'Enter at least one digit.'};

  const b = BigInt(base);
  let acc = 0n;
  for (const ch of clean) {
    if (!/^[0-9a-z]$/.test(ch)) {
      return {ok: false, error: `Invalid character "${ch}" for base ${base}.`};
    }
    const digit = parseInt(ch, 36);
    if (Number.isNaN(digit) || digit >= base) {
      return {ok: false, error: `Digit "${ch.toUpperCase()}" is not valid in base ${base}.`};
    }
    acc = acc * b + BigInt(digit);
  }
  return {ok: true, data: negative && acc > 0n ? -acc : acc};
}

// 060 Roman Numeral Converter (1..3999 strict canonical)
const ROMAN_PAIRS: Array<[number, string]> = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
  [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
  [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];

export function intToRomanStrict(raw: string): EngineResult<string> {
  const s = raw.trim();
  if (!s) return {ok: false, error: 'Enter an integer between 1 and 3999.'};
  const n = Number(s);
  if (!Number.isInteger(n) || n < 1 || n > 3999) {
    return {ok: false, error: 'Standard Roman numerals only represent whole integers from 1 to 3999.'};
  }
  let rem = n;
  let out = '';
  for (const [val, sym] of ROMAN_PAIRS) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return {ok: true, data: out};
}

const CANONICAL_ROMAN_RE = /^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;

export function romanToIntStrict(raw: string): EngineResult<number> {
  const s = raw.trim().toUpperCase();
  if (!s) return {ok: false, error: 'Enter a Roman numeral (e.g. MCMXCIV).'};
  if (!CANONICAL_ROMAN_RE.test(s)) {
    return {ok: false, error: `"${s}" is not a valid canonical Roman numeral (rejects IIII, VV, IC, VX, or invalid symbols).`};
  }
  const map: Record<string, number> = {I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000};
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const cur = map[s[i]];
    const next = map[s[i + 1]] || 0;
    total += cur < next ? -cur : cur;
  }
  return {ok: true, data: total};
}

// 061 Single-variable Algebraic Equation Solver (ax^2 + bx + c = 0 / linear px + q = rx + s)
function parsePolySide(sideExpr: string): EngineResult<[number, number, number]> {
  // Returns [c, b, a] corresponding to a*x^2 + b*x + c
  const clean = sideExpr.replace(/\s+/g, '').replace(/−/g, '-');
  if (!clean) return {ok: false, error: 'Equation side cannot be empty.'};
  if (/[^0-9a-zA-Z.+\-^*]/.test(clean)) return {ok: false, error: 'Unsupported symbol in algebraic expression.'};
  if (/[a-zA-Z]/.test(clean.replace(/x/gi, ''))) {
    return {ok: false, error: 'Only single variable "x" is supported.'};
  }
  // Split into additive terms preserving leading sign
  const norm = clean.replace(/-/g, '+-').replace(/^\+-/, '-').replace(/\(\+-/g, '(-');
  if (norm.includes('(') || norm.includes(')')) {
    return {ok: false, error: 'Parentheses are not supported; expand terms into ax^2 + bx + c format.'};
  }
  const rawTerms = norm.split('+').filter(Boolean);
  let c0 = 0, c1 = 0, c2 = 0;
  for (const term of rawTerms) {
    const t = term.toLowerCase();
    const matchX2 = t.match(/^([+-]?(?:\d+(?:\.\d+)?)?)\*?x\^2$/);
    if (matchX2) {
      const k = matchX2[1] === '' || matchX2[1] === '+' ? 1 : matchX2[1] === '-' ? -1 : Number(matchX2[1]);
      if (!Number.isFinite(k)) return {ok: false, error: `Invalid term "${term}"`};
      c2 += k;
      continue;
    }
    const matchX = t.match(/^([+-]?(?:\d+(?:\.\d+)?)?)\*?x$/);
    if (matchX) {
      const k = matchX[1] === '' || matchX[1] === '+' ? 1 : matchX[1] === '-' ? -1 : Number(matchX[1]);
      if (!Number.isFinite(k)) return {ok: false, error: `Invalid term "${term}"`};
      c1 += k;
      continue;
    }
    const num = Number(t);
    if (!Number.isFinite(num)) return {ok: false, error: `Cannot parse algebraic term "${term}".`};
    c0 += num;
  }
  return {ok: true, data: [c0, c1, c2]};
}

export function solveAlgebraicEquation(eq: string): EngineResult<{
  degree: number;
  standardForm: string;
  solutionSummary: string;
  solutions: string[];
  steps: string[];
}> {
  const parts = eq.split('=');
  if (parts.length !== 2) return {ok: false, error: 'Equation must contain exactly one "=" sign (e.g. 3x - 7 = 2x + 5).'};
  const lhs = parsePolySide(parts[0]);
  if (!lhs.ok) return lhs;
  const rhs = parsePolySide(parts[1]);
  if (!rhs.ok) return rhs;

  const c = lhs.data[0] - rhs.data[0];
  const b = lhs.data[1] - rhs.data[1];
  const a = lhs.data[2] - rhs.data[2];

  const steps: string[] = [`Original equation: ${eq.trim()}`];
  const standardForm = `${a !== 0 ? `${formatNumber(a, 5)}x² + ` : ''}${formatNumber(b, 5)}x + ${formatNumber(c, 5)} = 0`;
  steps.push(`Move all terms to left side: ${standardForm}`);

  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) < 1e-12) {
      if (Math.abs(c) < 1e-12) {
        steps.push('0 = 0 holds for all real numbers.');
        return {ok: true, data: {degree: 0, standardForm: '0 = 0', solutionSummary: 'Identity: infinitely many solutions (all real x)', solutions: ['All real x'], steps}};
      }
      steps.push(`${formatNumber(c, 6)} = 0 is a contradiction.`);
      return {ok: true, data: {degree: 0, standardForm, solutionSummary: 'Contradiction: no solution', solutions: [], steps}};
    }
    steps.push(`Isolate x term: ${formatNumber(b, 6)}x = ${formatNumber(-c, 6)}`);
    const x = -c / b;
    steps.push(`Divide by ${formatNumber(b, 6)}: x = ${formatNumber(x, 8)}`);
    return {ok: true, data: {degree: 1, standardForm, solutionSummary: `x = ${formatNumber(x, 8)}`, solutions: [formatNumber(x, 8)], steps}};
  }

  const disc = b * b - 4 * a * c;
  steps.push(`Quadratic coefficients: a = ${a}, b = ${b}, c = ${c}`);
  steps.push(`Discriminant Δ = b² − 4ac = ${formatNumber(disc, 8)}`);

  if (disc > 0) {
    const r1 = (-b - Math.sqrt(disc)) / (2 * a);
    const r2 = (-b + Math.sqrt(disc)) / (2 * a);
    const sorted = [r1, r2].sort((u, v) => u - v);
    steps.push(`Two distinct real roots: (−b ± √Δ) / (2a)`);
    return {
      ok: true,
      data: {
        degree: 2,
        standardForm,
        solutionSummary: `x₁ = ${formatNumber(sorted[0], 6)}, x₂ = ${formatNumber(sorted[1], 6)}`,
        solutions: sorted.map((v) => formatNumber(v, 6)),
        steps,
      },
    };
  } else if (Math.abs(disc) <= 1e-12) {
    const r = -b / (2 * a);
    steps.push(`Repeated real root: x = −b / (2a) = ${formatNumber(r, 6)}`);
    return {ok: true, data: {degree: 2, standardForm, solutionSummary: `x = ${formatNumber(r, 6)} (double root)`, solutions: [formatNumber(r, 6)], steps}};
  } else {
    const re = -b / (2 * a);
    const im = Math.sqrt(-disc) / Math.abs(2 * a);
    const s1 = `${formatNumber(re, 5)} + ${formatNumber(im, 5)}i`;
    const s2 = `${formatNumber(re, 5)} − ${formatNumber(im, 5)}i`;
    steps.push(`Complex conjugate roots (Δ < 0)`);
    return {ok: true, data: {degree: 2, standardForm, solutionSummary: `x₁ = ${s1}, x₂ = ${s2}`, solutions: [s1, s2], steps}};
  }
}

// 062 Linear Equation Solver (1-var & 2-var with inconsistent vs dependent check)
export function solveLinearSystem2x2(a1: number, b1: number, c1: number, a2: number, b2: number, c2: number): {
  kind: 'unique' | 'inconsistent' | 'dependent';
  x?: number;
  y?: number;
  det: number;
  message: string;
} {
  const det = a1 * b2 - a2 * b1;
  if (Math.abs(det) > 1e-12) {
    const x = (c1 * b2 - c2 * b1) / det;
    const y = (a1 * c2 - a2 * c1) / det;
    return {kind: 'unique', x, y, det, message: `Unique solution: x = ${formatNumber(x, 6)}, y = ${formatNumber(y, 6)}`};
  }
  // Check consistency: cross-products with RHS constants
  const dx = c1 * b2 - c2 * b1;
  const dy = a1 * c2 - a2 * c1;
  if (Math.abs(dx) < 1e-12 && Math.abs(dy) < 1e-12) {
    return {kind: 'dependent', det: 0, message: 'Dependent system (coincident lines): infinitely many solutions.'};
  }
  return {kind: 'inconsistent', det: 0, message: 'Inconsistent system (parallel lines): no solution.'};
}

// 064 Simultaneous Equations via Gaussian Elimination (2x2 or 3x3)
export function solveGaussianSystem(augMatrix: number[][]): EngineResult<{
  status: 'unique' | 'inconsistent' | 'dependent';
  solution: number[] | null;
  steps: string[];
}> {
  const rows = augMatrix.length;
  const cols = augMatrix[0].length;
  const m = augMatrix.map((r) => [...r]);
  const steps: string[] = [];
  let pivotRow = 0;

  for (let col = 0; col < cols - 1 && pivotRow < rows; col++) {
    let maxR = pivotRow;
    for (let r = pivotRow + 1; r < rows; r++) {
      if (Math.abs(m[r][col]) > Math.abs(m[maxR][col])) maxR = r;
    }
    if (Math.abs(m[maxR][col]) < 1e-11) continue;
    if (maxR !== pivotRow) {
      [m[pivotRow], m[maxR]] = [m[maxR], m[pivotRow]];
      steps.push(`Swap R${pivotRow + 1} ↔ R${maxR + 1}`);
    }
    const piv = m[pivotRow][col];
    for (let c = col; c < cols; c++) m[pivotRow][c] /= piv;
    steps.push(`Scale R${pivotRow + 1} by 1/${formatNumber(piv, 4)}`);

    for (let r = 0; r < rows; r++) {
      if (r === pivotRow || Math.abs(m[r][col]) < 1e-12) continue;
      const factor = m[r][col];
      for (let c = col; c < cols; c++) m[r][c] -= factor * m[pivotRow][c];
      steps.push(`R${r + 1} ← R${r + 1} − (${formatNumber(factor, 4)})·R${pivotRow + 1}`);
    }
    pivotRow++;
  }

  for (let r = 0; r < rows; r++) {
    const allZero = m[r].slice(0, cols - 1).every((v) => Math.abs(v) < 1e-10);
    if (allZero && Math.abs(m[r][cols - 1]) > 1e-10) {
      return {ok: true, data: {status: 'inconsistent', solution: null, steps}};
    }
  }
  if (pivotRow < cols - 1) {
    return {ok: true, data: {status: 'dependent', solution: null, steps}};
  }
  const solution = Array.from({length: cols - 1}, (_, i) => (Math.abs(m[i][cols - 1]) < 1e-12 ? 0 : m[i][cols - 1]));
  return {ok: true, data: {status: 'unique', solution, steps}};
}

// 065 Polynomial Engine
export type PolyMap = Record<number, number>; // degree -> coeff

export function parsePolynomialExpr(expr: string): EngineResult<PolyMap> {
  const clean = expr.replace(/\s+/g, '').replace(/−/g, '-');
  if (!clean) return {ok: false, error: 'Enter a polynomial expression (e.g. 2x^3 - 4x + 1).'};
  if (/[^0-9xX.+\-^*]/.test(clean)) return {ok: false, error: 'Unsupported character; use variable x with + - * ^.'};
  const norm = clean.replace(/-/g, '+-').replace(/^\+-/, '-');
  const terms = norm.split('+').filter(Boolean);
  const poly: PolyMap = {};
  for (const term of terms) {
    const t = term.toLowerCase();
    const mPow = t.match(/^([+-]?(?:\d+(?:\.\d+)?)?)\*?x(?:\^(\d+))?$/);
    if (mPow) {
      const k = mPow[1] === '' || mPow[1] === '+' ? 1 : mPow[1] === '-' ? -1 : Number(mPow[1]);
      const deg = mPow[2] ? Number(mPow[2]) : 1;
      if (!Number.isFinite(k) || !Number.isInteger(deg) || deg > 30) {
        return {ok: false, error: `Invalid polynomial term "${term}"`};
      }
      poly[deg] = (poly[deg] || 0) + k;
    } else {
      const c = Number(t);
      if (!Number.isFinite(c)) return {ok: false, error: `Invalid constant term "${term}"`};
      poly[0] = (poly[0] || 0) + c;
    }
  }
  return {ok: true, data: poly};
}

export function formatPolynomialExpr(poly: PolyMap): string {
  const degs = Object.keys(poly).map(Number).filter((d) => Math.abs(poly[d]) > 1e-12).sort((a, b) => b - a);
  if (!degs.length) return '0';
  return degs
    .map((d, i) => {
      const c = poly[d];
      const sign = c < 0 ? (i === 0 ? '−' : ' − ') : i === 0 ? '' : ' + ';
      const absC = Math.abs(c);
      const coefStr = d === 0 || absC !== 1 ? formatNumber(absC, 6) : '';
      const varStr = d === 0 ? '' : d === 1 ? 'x' : `x^${d}`;
      return `${sign}${coefStr}${varStr}`;
    })
    .join('');
}

export function evalPolynomialExpr(poly: PolyMap, x: number): number {
  let sum = 0;
  for (const [dStr, c] of Object.entries(poly)) sum += c * Math.pow(x, Number(dStr));
  return sum;
}

export function combinePolynomials(p: PolyMap, q: PolyMap, op: 'add' | 'sub' | 'mul'): PolyMap {
  const res: PolyMap = {};
  if (op === 'add' || op === 'sub') {
    const sign = op === 'add' ? 1 : -1;
    for (const [d, c] of Object.entries(p)) res[Number(d)] = (res[Number(d)] || 0) + c;
    for (const [d, c] of Object.entries(q)) res[Number(d)] = (res[Number(d)] || 0) + sign * c;
    return res;
  }
  for (const [d1, c1] of Object.entries(p)) {
    for (const [d2, c2] of Object.entries(q)) {
      const deg = Number(d1) + Number(d2);
      res[deg] = (res[deg] || 0) + c1 * c2;
    }
  }
  return res;
}

// 068 Triangle Solver (SSS, SAS, ASA, AAS, SSA with 2-solution ambiguity)
export interface TriangleSolution {
  a: number; b: number; c: number;
  A: number; B: number; C: number; // in degrees
  area: number;
  perimeter: number;
  type: string;
}

export function solveTriangleGeneral(params: {
  caseType: 'SSS' | 'SAS' | 'ASA' | 'AAS' | 'SSA';
  v1: number;
  v2: number;
  v3: number;
  angleUnit: 'deg' | 'rad';
}): EngineResult<{solutions: TriangleSolution[]; note: string}> {
  const {caseType, v1, v2, v3, angleUnit} = params;
  const toDeg = (x: number) => (angleUnit === 'rad' ? (x * 180) / Math.PI : x);
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const acosClamped = (x: number) => (Math.acos(Math.max(-1, Math.min(1, x))) * 180) / Math.PI;
  const asinClamped = (x: number) => (Math.asin(Math.max(-1, Math.min(1, x))) * 180) / Math.PI;

  const makeTri = (a: number, b: number, c: number, A: number, B: number, C: number): TriangleSolution => {
    const s = (a + b + c) / 2;
    const area = Math.sqrt(Math.max(0, s * (s - a) * (s - b) * (s - c)));
    const sides = [a, b, c].sort((u, v) => u - v);
    const sideKind =
      Math.abs(sides[0] - sides[2]) < 1e-6 ? 'Equilateral' :
      Math.abs(sides[0] - sides[1]) < 1e-6 || Math.abs(sides[1] - sides[2]) < 1e-6 ? 'Isosceles' : 'Scalene';
    const maxAng = Math.max(A, B, C);
    const angKind = Math.abs(maxAng - 90) < 1e-4 ? 'Right' : maxAng > 90 ? 'Obtuse' : 'Acute';
    return {a, b, c, A, B, C, area, perimeter: a + b + c, type: `${angKind} ${sideKind}`};
  };

  if (caseType === 'SSS') {
    const a = v1, b = v2, c = v3;
    if (a <= 0 || b <= 0 || c <= 0) return {ok: false, error: 'All sides must be > 0.'};
    if (a + b <= c || a + c <= b || b + c <= a) return {ok: false, error: 'Violates triangle inequality (sum of any two sides must exceed third).'};
    const A = acosClamped((b * b + c * c - a * a) / (2 * b * c));
    const B = acosClamped((a * a + c * c - b * b) / (2 * a * c));
    const C = 180 - A - B;
    return {ok: true, data: {solutions: [makeTri(a, b, c, A, B, C)], note: 'Unique SSS triangle via Law of Cosines.'}};
  }

  if (caseType === 'SAS') {
    const a = v1, C = toDeg(v2), b = v3;
    if (a <= 0 || b <= 0) return {ok: false, error: 'Sides a and b must be > 0.'};
    if (C <= 0 || C >= 180) return {ok: false, error: 'Included angle C must be strictly between 0° and 180°.'};
    const c = Math.sqrt(a * a + b * b - 2 * a * b * Math.cos(toRad(C)));
    const A = acosClamped((b * b + c * c - a * a) / (2 * b * c));
    const B = 180 - A - C;
    return {ok: true, data: {solutions: [makeTri(a, b, c, A, B, C)], note: 'Unique SAS triangle via Law of Cosines.'}};
  }

  if (caseType === 'ASA') {
    const A = toDeg(v1), c = v2, B = toDeg(v3);
    if (c <= 0) return {ok: false, error: 'Side c must be > 0.'};
    if (A <= 0 || B <= 0 || A + B >= 180) return {ok: false, error: 'Angles A > 0, B > 0 and A + B < 180° required.'};
    const C = 180 - A - B;
    const a = (c * Math.sin(toRad(A))) / Math.sin(toRad(C));
    const b = (c * Math.sin(toRad(B))) / Math.sin(toRad(C));
    return {ok: true, data: {solutions: [makeTri(a, b, c, A, B, C)], note: 'Unique ASA triangle via Law of Sines.'}};
  }

  if (caseType === 'AAS') {
    const A = toDeg(v1), B = toDeg(v2), a = v3;
    if (a <= 0) return {ok: false, error: 'Side a must be > 0.'};
    if (A <= 0 || B <= 0 || A + B >= 180) return {ok: false, error: 'Angles A > 0, B > 0 and A + B < 180° required.'};
    const C = 180 - A - B;
    const b = (a * Math.sin(toRad(B))) / Math.sin(toRad(A));
    const c = (a * Math.sin(toRad(C))) / Math.sin(toRad(A));
    return {ok: true, data: {solutions: [makeTri(a, b, c, A, B, C)], note: 'Unique AAS triangle via Law of Sines.'}};
  }

  // SSA ambiguous case: Side a, Side b, Angle A
  const a = v1, b = v2, A = toDeg(v3);
  if (a <= 0 || b <= 0 || A <= 0 || A >= 180) {
    return {ok: false, error: 'Sides a, b > 0 and angle 0° < A < 180° required.'};
  }
  const sinB = (b * Math.sin(toRad(A))) / a;
  if (sinB > 1 + 1e-10) {
    return {ok: false, error: 'No triangle exists (side a is shorter than altitude b·sin(A)).'};
  }
  const B1 = asinClamped(sinB);
  const solutions: TriangleSolution[] = [];
  if (A + B1 < 180 - 1e-9) {
    const C1 = 180 - A - B1;
    const c1 = (a * Math.sin(toRad(C1))) / Math.sin(toRad(A));
    solutions.push(makeTri(a, b, c1, A, B1, C1));
  }
  const B2 = 180 - B1;
  if (Math.abs(B2 - B1) > 1e-5 && A + B2 < 180 - 1e-9 && sinB < 1 - 1e-9) {
    const C2 = 180 - A - B2;
    const c2 = (a * Math.sin(toRad(C2))) / Math.sin(toRad(A));
    solutions.push(makeTri(a, b, c2, A, B2, C2));
  }
  if (!solutions.length) return {ok: false, error: 'No valid triangle satisfies SSA inputs.'};
  return {
    ok: true,
    data: {
      solutions,
      note: solutions.length === 2 ? 'Ambiguous SSA case: TWO distinct valid triangles exist.' : 'SSA case yielded ONE unique triangle.',
    },
  };
}

// 075 General Matrix Calculator up to 4x4 (Arbitrary valid m x n dimensions)
export function matrixDeterminant(mat: number[][]): number {
  const n = mat.length;
  if (n === 1) return mat[0][0];
  if (n === 2) return mat[0][0] * mat[1][1] - mat[0][1] * mat[1][0];
  // Gaussian elimination with partial pivoting
  const a = mat.map((r) => [...r]);
  let det = 1;
  for (let i = 0; i < n; i++) {
    let piv = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(a[r][i]) > Math.abs(a[piv][i])) piv = r;
    if (Math.abs(a[piv][i]) < 1e-12) return 0;
    if (piv !== i) {
      [a[i], a[piv]] = [a[piv], a[i]];
      det *= -1;
    }
    det *= a[i][i];
    for (let r = i + 1; r < n; r++) {
      const f = a[r][i] / a[i][i];
      for (let c = i; c < n; c++) a[r][c] -= f * a[i][c];
    }
  }
  return det;
}

export function matrixInverse(mat: number[][]): number[][] | null {
  const n = mat.length;
  if (n === 0 || mat[0].length !== n) return null;
  const aug = mat.map((row, i) => [...row, ...Array.from({length: n}, (_, j) => (i === j ? 1 : 0))]);
  for (let i = 0; i < n; i++) {
    let piv = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(aug[r][i]) > Math.abs(aug[piv][i])) piv = r;
    if (Math.abs(aug[piv][i]) < 1e-12) return null;
    if (piv !== i) [aug[i], aug[piv]] = [aug[piv], aug[i]];
    const div = aug[i][i];
    for (let c = 0; c < 2 * n; c++) aug[i][c] /= div;
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const f = aug[r][i];
      for (let c = 0; c < 2 * n; c++) aug[r][c] -= f * aug[i][c];
    }
  }
  return aug.map((row) => row.slice(n));
}

export function multiplyMatrices(a: number[][], b: number[][]): EngineResult<number[][]> {
  if (!a.length || !b.length || a[0].length !== b.length) {
    return {ok: false, error: `Cannot multiply: columns of A (${a[0]?.length || 0}) must equal rows of B (${b.length}).`};
  }
  const rA = a.length, cB = b[0].length, inner = b.length;
  const res = Array.from({length: rA}, (_, r) =>
    Array.from({length: cB}, (_, c) => {
      let s = 0;
      for (let k = 0; k < inner; k++) s += a[r][k] * b[k][c];
      return s;
    })
  );
  return {ok: true, data: res};
}
