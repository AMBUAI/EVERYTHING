import Decimal from 'decimal.js';
import {ELEMENT_BY_SYMBOL, parseChemicalFormula} from '../suite16-education/elements';

export const AVOGADRO = 6.02214076e23;

// ============================================================================
// 1. SIGNIFICANT FIGURES (1276)
// ============================================================================
export interface SigFigAnalysis {
  ok: boolean;
  error?: string;
  normalized: string;
  numericValue: number;
  sigFigs: number;
  decimalPlaces: number;
  scientific: string;
  explanation: string[];
}

export function analyzeSigFigs(rawInput: string): SigFigAnalysis {
  const s = rawInput.trim().replace(/\s+/g, '');
  if (!s) {
    return {ok: false, error: 'Enter a numeric value.', normalized: '', numericValue: NaN, sigFigs: 0, decimalPlaces: 0, scientific: '', explanation: []};
  }
  const match = s.match(/^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/);
  if (!match) {
    return {ok: false, error: 'Invalid number format. Examples: 0.00450, 1200., 3.40e-5.', normalized: s, numericValue: NaN, sigFigs: 0, decimalPlaces: 0, scientific: '', explanation: []};
  }
  const numericValue = Number(s);
  if (!Number.isFinite(numericValue)) {
    return {ok: false, error: 'Value overflows finite floating-point range.', normalized: s, numericValue: NaN, sigFigs: 0, decimalPlaces: 0, scientific: '', explanation: []};
  }

  const intPart = match[2] || '';
  const fracPart = match[3] ?? match[4] ?? '';
  const hasDecimalPoint = s.includes('.');
  const expVal = match[5] ? Number(match[5]) : 0;
  const mantissaDigits = (intPart + fracPart).replace(/^0+/, '');
  const explanation: string[] = [];

  let sigFigs = 0;
  if (!mantissaDigits) {
    // All zeros, e.g. 0 or 0.00
    sigFigs = Math.max(1, fracPart.length || 1);
    explanation.push('Zero-only measurement: precision corresponds to recorded digits.');
  } else if (hasDecimalPoint) {
    sigFigs = mantissaDigits.length;
    if ((intPart + fracPart).startsWith('0')) {
      explanation.push('Leading zeros locate the decimal point and are NOT significant.');
    }
    if (fracPart.endsWith('0')) {
      explanation.push('Trailing zeros after a decimal point ARE significant.');
    }
  } else {
    const trimmedTrailing = mantissaDigits.replace(/0+$/, '');
    sigFigs = trimmedTrailing.length;
    if (trimmedTrailing.length < mantissaDigits.length) {
      explanation.push('Trailing zeros in an integer without a decimal point are treated as placeholder (non-significant) unless written as "1200." or scientific notation.');
    }
  }
  if (explanation.length === 0) {
    explanation.push('All non-zero digits and captive zeros between non-zero digits are significant.');
  }

  const decimalPlaces = hasDecimalPoint
    ? Math.max(0, fracPart.length - expVal)
    : Math.max(0, -expVal);

  const scientific = numericValue === 0 ? '0' : numericValue.toExponential(Math.max(0, sigFigs - 1));

  return {
    ok: true,
    normalized: s,
    numericValue,
    sigFigs,
    decimalPlaces,
    scientific,
    explanation,
  };
}

export function roundToSigFigs(val: number, sigFigs: number): string {
  if (!Number.isFinite(val)) return 'Invalid';
  const sf = Math.max(1, Math.min(15, Math.round(sigFigs)));
  if (val === 0) return sf === 1 ? '0' : `0.${'0'.repeat(sf - 1)}`;
  const d = new Decimal(val);
  const rounded = d.toSignificantDigits(sf);
  return rounded.toPrecision(sf);
}

export function sigFigArithmetic(aStr: string, op: '+' | '-' | '*' | '/', bStr: string): {
  ok: boolean;
  error?: string;
  exact: number;
  rounded: string;
  scientific: string;
  ruleApplied: string;
} {
  const a = analyzeSigFigs(aStr);
  const b = analyzeSigFigs(bStr);
  if (!a.ok || !b.ok) {
    return {ok: false, error: a.error || b.error || 'Invalid input.', exact: NaN, rounded: '', scientific: '', ruleApplied: ''};
  }
  if (op === '/' && b.numericValue === 0) {
    return {ok: false, error: 'Division by zero is undefined.', exact: NaN, rounded: '', scientific: '', ruleApplied: ''};
  }
  const exact = op === '+' ? a.numericValue + b.numericValue : op === '-' ? a.numericValue - b.numericValue : op === '*' ? a.numericValue * b.numericValue : a.numericValue / b.numericValue;

  if (op === '+' || op === '-') {
    const targetDp = Math.min(a.decimalPlaces, b.decimalPlaces);
    const rounded = new Decimal(exact).toFixed(Math.min(12, targetDp));
    const sigCount = analyzeSigFigs(rounded).sigFigs || 1;
    return {
      ok: true,
      exact,
      rounded,
      scientific: exact === 0 ? '0' : exact.toExponential(Math.max(0, sigCount - 1)),
      ruleApplied: `Addition/Subtraction keeps least decimal places: min(${a.decimalPlaces}, ${b.decimalPlaces}) = ${targetDp} d.p.`,
    };
  }
  const targetSf = Math.min(a.sigFigs, b.sigFigs);
  const rounded = roundToSigFigs(exact, targetSf);
  return {
    ok: true,
    exact,
    rounded,
    scientific: exact === 0 ? '0' : exact.toExponential(Math.max(0, targetSf - 1)),
    ruleApplied: `Multiplication/Division keeps least sig figs: min(${a.sigFigs}, ${b.sigFigs}) = ${targetSf} sig figs.`,
  };
}

// ============================================================================
// 2. UNCERTAINTY & EXPERIMENTAL ERROR (1277, 1278)
// ============================================================================
export function propagateBinaryUncertainty(params: {
  a: number;
  ua: number;
  b: number;
  ub: number;
  op: '+' | '-' | '*' | '/';
}): {ok: boolean; error?: string; result: number; absUncertainty: number; worstCaseAbs: number; relUncertainty: number; pctUncertainty: number} {
  const {a, ua, b, ub, op} = params;
  if ([a, ua, b, ub].some((n) => !Number.isFinite(n)) || ua < 0 || ub < 0) {
    return {ok: false, error: 'Values must be finite and uncertainties ≥ 0.', result: 0, absUncertainty: 0, worstCaseAbs: 0, relUncertainty: 0, pctUncertainty: 0};
  }
  if (op === '/' && b === 0) {
    return {ok: false, error: 'Cannot divide by zero.', result: 0, absUncertainty: 0, worstCaseAbs: 0, relUncertainty: 0, pctUncertainty: 0};
  }

  let result = 0;
  let absUncertainty = 0;
  let worstCaseAbs = 0;
  if (op === '+' || op === '-') {
    result = op === '+' ? a + b : a - b;
    absUncertainty = Math.hypot(ua, ub);
    worstCaseAbs = ua + ub;
  } else {
    result = op === '*' ? a * b : a / b;
    if (a === 0 || b === 0) {
      absUncertainty = op === '*' ? Math.hypot(a * ub, b * ua) : ua / Math.abs(b);
      worstCaseAbs = op === '*' ? Math.abs(a) * ub + Math.abs(b) * ua : ua / Math.abs(b);
    } else {
      const rel = Math.hypot(ua / Math.abs(a), ub / Math.abs(b));
      absUncertainty = Math.abs(result) * rel;
      worstCaseAbs = Math.abs(result) * (ua / Math.abs(a) + ub / Math.abs(b));
    }
  }

  const relUncertainty = result !== 0 ? absUncertainty / Math.abs(result) : 0;
  return {
    ok: true,
    result,
    absUncertainty,
    worstCaseAbs,
    relUncertainty,
    pctUncertainty: relUncertainty * 100,
  };
}

export function propagatePowerUncertainty(x: number, ux: number, exponent: number): {
  ok: boolean;
  error?: string;
  result: number;
  absUncertainty: number;
  pctUncertainty: number;
} {
  if (!Number.isFinite(x) || !Number.isFinite(ux) || ux < 0 || !Number.isFinite(exponent)) {
    return {ok: false, error: 'Invalid input.', result: 0, absUncertainty: 0, pctUncertainty: 0};
  }
  if (x === 0 && exponent <= 0) {
    return {ok: false, error: 'Zero cannot be raised to a non-positive exponent.', result: 0, absUncertainty: 0, pctUncertainty: 0};
  }
  const result = Math.pow(x, exponent);
  const absUncertainty = x !== 0 ? Math.abs(result) * Math.abs(exponent) * (ux / Math.abs(x)) : 0;
  const pctUncertainty = result !== 0 ? (absUncertainty / Math.abs(result)) * 100 : 0;
  return {ok: true, result, absUncertainty, pctUncertainty};
}

export function computeCombinedUncertainty(trials: number[], instrumentResolution: number, specTolerance: number): {
  n: number;
  mean: number;
  uTypeA: number;
  uTypeB: number;
  uCombined: number;
  uExpandedK2: number;
} {
  const clean = trials.filter((v) => Number.isFinite(v));
  const n = clean.length;
  const mean = n > 0 ? clean.reduce((s, v) => s + v, 0) / n : 0;
  const variance = n > 1 ? clean.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / (n - 1) : 0;
  const sd = Math.sqrt(variance);
  const uTypeA = n > 0 ? sd / Math.sqrt(n) : 0;
  const uRes = Math.max(0, instrumentResolution) / Math.sqrt(12);
  const uSpec = Math.max(0, specTolerance) / Math.sqrt(3);
  const uTypeB = Math.hypot(uRes, uSpec);
  const uCombined = Math.hypot(uTypeA, uTypeB);
  return {n, mean, uTypeA, uTypeB, uCombined, uExpandedK2: 2 * uCombined};
}

export function calculateExperimentalError(measured: number[], referenceVal: number): {
  ok: boolean;
  error?: string;
  rows: Array<{idx: number; measured: number; signedError: number; absError: number; relError: number | null; pctError: number | null}>;
  meanMeasured: number;
  meanPctError: number | null;
} {
  const clean = measured.filter((v) => Number.isFinite(v));
  if (clean.length === 0 || !Number.isFinite(referenceVal)) {
    return {ok: false, error: 'Provide valid numeric observations and reference value.', rows: [], meanMeasured: 0, meanPctError: null};
  }
  const rows = clean.map((m, i) => {
    const signedError = m - referenceVal;
    const absError = Math.abs(signedError);
    const relError = referenceVal !== 0 ? absError / Math.abs(referenceVal) : null;
    const pctError = relError !== null ? relError * 100 : null;
    return {idx: i + 1, measured: m, signedError, absError, relError, pctError};
  });
  const meanMeasured = clean.reduce((s, v) => s + v, 0) / clean.length;
  const meanPctError = referenceVal !== 0 ? (Math.abs(meanMeasured - referenceVal) / Math.abs(referenceVal)) * 100 : null;
  return {ok: true, rows, meanMeasured, meanPctError};
}

// ============================================================================
// 3. SI PREFIXES (1280)
// ============================================================================
export const SI_PREFIXES: Array<{symbol: string; name: string; exp: number}> = [
  {symbol: 'y', name: 'yocto', exp: -24},
  {symbol: 'z', name: 'zepto', exp: -21},
  {symbol: 'a', name: 'atto', exp: -18},
  {symbol: 'f', name: 'femto', exp: -15},
  {symbol: 'p', name: 'pico', exp: -12},
  {symbol: 'n', name: 'nano', exp: -9},
  {symbol: 'µ', name: 'micro', exp: -6},
  {symbol: 'm', name: 'milli', exp: -3},
  {symbol: 'c', name: 'centi', exp: -2},
  {symbol: 'd', name: 'deci', exp: -1},
  {symbol: '', name: '(base unit)', exp: 0},
  {symbol: 'da', name: 'deca', exp: 1},
  {symbol: 'h', name: 'hecto', exp: 2},
  {symbol: 'k', name: 'kilo', exp: 3},
  {symbol: 'M', name: 'mega', exp: 6},
  {symbol: 'G', name: 'giga', exp: 9},
  {symbol: 'T', name: 'tera', exp: 12},
  {symbol: 'P', name: 'peta', exp: 15},
  {symbol: 'E', name: 'exa', exp: 18},
  {symbol: 'Z', name: 'zetta', exp: 21},
  {symbol: 'Y', name: 'yotta', exp: 24},
];

export function convertSiPrefix(valueStr: string, fromExp: number, toExp: number): {ok: boolean; decimalStr: string; scientificStr: string; factorExp: number; error?: string} {
  try {
    const val = new Decimal(valueStr.trim() || '0');
    const diffExp = fromExp - toExp;
    const converted = val.times(new Decimal(10).pow(diffExp));
    return {
      ok: true,
      decimalStr: Math.abs(diffExp) > 12 ? converted.toExponential(6) : converted.toSignificantDigits(10).toString(),
      scientificStr: converted.toExponential(6),
      factorExp: diffExp,
    };
  } catch {
    return {ok: false, decimalStr: '', scientificStr: '', factorExp: 0, error: 'Invalid numeric input.'};
  }
}

// ============================================================================
// 4. HYDRATE-AWARE CHEMICAL FORMULAS & SOLUTION CHEMISTRY (1281–1286)
// ============================================================================
export function parseHydrateFormula(rawFormula: string): {
  ok: boolean;
  error?: string;
  counts: Record<string, number>;
  molarMass: number;
  breakdown: Array<{symbol: string; name: string; count: number; atomicMass: number; subtotal: number; massPct: number}>;
} {
  const clean = rawFormula.trim().replace(/\s+/g, '');
  if (!clean) {
    return {ok: false, error: 'Enter a chemical formula (e.g., CuSO4·5H2O or C6H12O6).', counts: {}, molarMass: 0, breakdown: []};
  }
  const parts = clean.split(/[·.*]/);
  const totalCounts: Record<string, number> = {};
  try {
    for (const part of parts) {
      if (!part) throw new Error('Empty hydrate segment.');
      const m = part.match(/^(\d+)(.+)$/);
      const mult = m ? Number(m[1]) : 1;
      const body = m ? m[2] : part;
      const segCounts = parseChemicalFormula(body);
      for (const [el, cnt] of Object.entries(segCounts)) {
        totalCounts[el] = (totalCounts[el] || 0) + cnt * mult;
      }
    }
    let molarMass = 0;
    const rawRows: Array<{symbol: string; name: string; count: number; atomicMass: number; subtotal: number}> = [];
    for (const [symbol, count] of Object.entries(totalCounts)) {
      const el = ELEMENT_BY_SYMBOL[symbol];
      if (!el) throw new Error(`Unknown element: ${symbol}`);
      const subtotal = el[3] * count;
      molarMass += subtotal;
      rawRows.push({symbol, name: el[2], count, atomicMass: el[3], subtotal});
    }
    const breakdown = rawRows.map((r) => ({
      ...r,
      massPct: molarMass > 0 ? (r.subtotal / molarMass) * 100 : 0,
    }));
    return {ok: true, counts: totalCounts, molarMass, breakdown};
  } catch (err) {
    return {ok: false, error: err instanceof Error ? err.message : 'Invalid formula.', counts: {}, molarMass: 0, breakdown: []};
  }
}

export type ConcUnit = 'M' | 'mM' | 'µM';
export type VolUnit = 'L' | 'mL' | 'µL';
export type MassUnit = 'kg' | 'g' | 'mg' | 'µg';

export function concToM(val: number, u: ConcUnit): number {
  return u === 'M' ? val : u === 'mM' ? val * 1e-3 : val * 1e-6;
}
export function mToConc(valM: number, u: ConcUnit): number {
  return u === 'M' ? valM : u === 'mM' ? valM * 1e3 : valM * 1e6;
}
export function volToL(val: number, u: VolUnit): number {
  return u === 'L' ? val : u === 'mL' ? val * 1e-3 : val * 1e-6;
}
export function lToVol(valL: number, u: VolUnit): number {
  return u === 'L' ? valL : u === 'mL' ? valL * 1e3 : valL * 1e6;
}
export function massToG(val: number, u: MassUnit): number {
  return u === 'kg' ? val * 1000 : u === 'g' ? val : u === 'mg' ? val * 1e-3 : val * 1e-6;
}
export function gToMass(valG: number, u: MassUnit): number {
  return u === 'kg' ? valG / 1000 : u === 'g' ? valG : u === 'mg' ? valG * 1e3 : valG * 1e6;
}

export function solveDilutionC1V1(params: {
  solveFor: 'c1' | 'v1' | 'c2' | 'v2';
  c1: number;
  c1Unit: ConcUnit;
  v1: number;
  v1Unit: VolUnit;
  c2: number;
  c2Unit: ConcUnit;
  v2: number;
  v2Unit: VolUnit;
}): {
  ok: boolean;
  error?: string;
  solvedValue: number;
  solvedUnit: string;
  aliquotL: number;
  finalL: number;
  diluentL: number;
} {
  const {solveFor, c1, c1Unit, v1, v1Unit, c2, c2Unit, v2, v2Unit} = params;
  const C1 = concToM(c1, c1Unit);
  const V1 = volToL(v1, v1Unit);
  const C2 = concToM(c2, c2Unit);
  const V2 = volToL(v2, v2Unit);

  let outC1 = C1, outV1 = V1, outC2 = C2, outV2 = V2;
  let solvedBase = 0;
  let solvedValue = 0;
  let solvedUnit = '';

  if (solveFor === 'v1') {
    if (C1 <= 0 || C2 <= 0 || V2 <= 0) return {ok: false, error: 'C1, C2, and V2 must be > 0.', solvedValue: 0, solvedUnit: v1Unit, aliquotL: 0, finalL: 0, diluentL: 0};
    outV1 = (C2 * V2) / C1;
    solvedBase = outV1;
    solvedValue = lToVol(outV1, v1Unit);
    solvedUnit = v1Unit;
  } else if (solveFor === 'v2') {
    if (C1 <= 0 || V1 <= 0 || C2 <= 0) return {ok: false, error: 'C1, V1, and C2 must be > 0.', solvedValue: 0, solvedUnit: v2Unit, aliquotL: 0, finalL: 0, diluentL: 0};
    outV2 = (C1 * V1) / C2;
    solvedBase = outV2;
    solvedValue = lToVol(outV2, v2Unit);
    solvedUnit = v2Unit;
  } else if (solveFor === 'c2') {
    if (C1 <= 0 || V1 <= 0 || V2 <= 0) return {ok: false, error: 'C1, V1, and V2 must be > 0.', solvedValue: 0, solvedUnit: c2Unit, aliquotL: 0, finalL: 0, diluentL: 0};
    outC2 = (C1 * V1) / V2;
    solvedBase = outC2;
    solvedValue = mToConc(outC2, c2Unit);
    solvedUnit = c2Unit;
  } else {
    if (V1 <= 0 || C2 <= 0 || V2 <= 0) return {ok: false, error: 'V1, C2, and V2 must be > 0.', solvedValue: 0, solvedUnit: c1Unit, aliquotL: 0, finalL: 0, diluentL: 0};
    outC1 = (C2 * V2) / V1;
    solvedBase = outC1;
    solvedValue = mToConc(outC1, c1Unit);
    solvedUnit = c1Unit;
  }

  if (!Number.isFinite(solvedBase) || outV1 > outV2 * 1.000001) {
    return {
      ok: false,
      error: `Impossible dilution: required stock volume (${lToVol(outV1, v2Unit).toPrecision(4)} ${v2Unit}) exceeds final volume (${lToVol(outV2, v2Unit).toPrecision(4)} ${v2Unit}). Stock concentration must be ≥ target concentration.`,
      solvedValue,
      solvedUnit,
      aliquotL: outV1,
      finalL: outV2,
      diluentL: outV2 - outV1,
    };
  }

  return {
    ok: true,
    solvedValue,
    solvedUnit,
    aliquotL: outV1,
    finalL: outV2,
    diluentL: Math.max(0, outV2 - outV1),
  };
}

export function solvePhPoh(mode: 'pH' | 'pOH' | 'H' | 'OH', rawVal: number): {
  ok: boolean;
  error?: string;
  pH: number;
  pOH: number;
  hConc: number;
  ohConc: number;
  classification: 'Acidic' | 'Near-Neutral' | 'Basic';
} {
  if (!Number.isFinite(rawVal)) {
    return {ok: false, error: 'Enter a valid number.', pH: 7, pOH: 7, hConc: 1e-7, ohConc: 1e-7, classification: 'Near-Neutral'};
  }
  let pH = 7;
  if (mode === 'pH') {
    pH = rawVal;
  } else if (mode === 'pOH') {
    pH = 14 - rawVal;
  } else if (mode === 'H') {
    if (rawVal <= 0) return {ok: false, error: '[H⁺] must be strictly > 0 mol/L.', pH: 7, pOH: 7, hConc: 0, ohConc: 0, classification: 'Near-Neutral'};
    pH = -Math.log10(rawVal);
  } else {
    if (rawVal <= 0) return {ok: false, error: '[OH⁻] must be strictly > 0 mol/L.', pH: 7, pOH: 7, hConc: 0, ohConc: 0, classification: 'Near-Neutral'};
    const pOH = -Math.log10(rawVal);
    pH = 14 - pOH;
  }
  const pOH = 14 - pH;
  const hConc = Math.pow(10, -pH);
  const ohConc = Math.pow(10, -pOH);
  const classification = pH < 6.8 ? 'Acidic' : pH > 7.2 ? 'Basic' : 'Near-Neutral';
  return {ok: true, pH, pOH, hConc, ohConc, classification};
}

// ============================================================================
// 5. EXACT RATIONAL CHEMICAL EQUATION BALANCER & STOICHIOMETRY (1287–1291)
// ============================================================================
interface BigFrac {n: bigint; d: bigint}

function bigGcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

function makeFrac(n: bigint, d: bigint = 1n): BigFrac {
  if (d === 0n) throw new Error('Zero denominator');
  const sign = d < 0n ? -1n : 1n;
  const g = bigGcd(n, d);
  return {n: (n * sign) / g, d: (d * sign) / g};
}
const addF = (a: BigFrac, b: BigFrac) => makeFrac(a.n * b.d + b.n * a.d, a.d * b.d);
const subF = (a: BigFrac, b: BigFrac) => makeFrac(a.n * b.d - b.n * a.d, a.d * b.d);
const mulF = (a: BigFrac, b: BigFrac) => makeFrac(a.n * b.n, a.d * b.d);
const divF = (a: BigFrac, b: BigFrac) => makeFrac(a.n * b.d, a.d * b.n);

function bigLcm(a: bigint, b: bigint): bigint {
  const x = a < 0n ? -a : a;
  const y = b < 0n ? -b : b;
  return (x / bigGcd(x, y)) * y;
}

export interface ParsedEquationSpecies {
  formula: string;
  userCoeff: number;
  counts: Record<string, number>;
  molarMass: number;
}

export function balanceChemicalEquation(rawEq: string): {
  ok: boolean;
  error?: string;
  reactants: Array<ParsedEquationSpecies & {balancedCoeff: number}>;
  products: Array<ParsedEquationSpecies & {balancedCoeff: number}>;
  balancedString: string;
  userAlreadyBalanced: boolean;
  atomAudit: Array<{element: string; userLhs: number; userRhs: number; balancedSideCount: number}>;
} {
  const cleanEq = rawEq.trim();
  const arrowParts = cleanEq.split(/->|=>|→|=/);
  if (arrowParts.length !== 2) {
    return {ok: false, error: 'Equation must contain exactly one arrow ("->", "=>", or "=").', reactants: [], products: [], balancedString: '', userAlreadyBalanced: false, atomAudit: []};
  }

  const parseSide = (sideStr: string): ParsedEquationSpecies[] => {
    const terms = sideStr.split('+').map((t) => t.trim()).filter(Boolean);
    if (terms.length === 0) throw new Error('Missing species on one side of the equation.');
    return terms.map((term) => {
      const m = term.match(/^(\d+)?\s*(.+)$/);
      const userCoeff = m && m[1] ? Number(m[1]) : 1;
      const formula = (m ? m[2] : term).trim();
      const parsed = parseHydrateFormula(formula);
      if (!parsed.ok) throw new Error(parsed.error || `Invalid formula: ${formula}`);
      return {formula, userCoeff, counts: parsed.counts, molarMass: parsed.molarMass};
    });
  };

  let lhs: ParsedEquationSpecies[] = [];
  let rhs: ParsedEquationSpecies[] = [];
  try {
    lhs = parseSide(arrowParts[0]);
    rhs = parseSide(arrowParts[1]);
  } catch (err) {
    return {ok: false, error: err instanceof Error ? err.message : 'Invalid species.', reactants: [], products: [], balancedString: '', userAlreadyBalanced: false, atomAudit: []};
  }

  const elements = Array.from(new Set([...lhs, ...rhs].flatMap((sp) => Object.keys(sp.counts)))).sort();
  const cols = lhs.length + rhs.length;
  const rows = elements.length;
  const mat: BigFrac[][] = elements.map((el) => {
    const row: BigFrac[] = [];
    for (const sp of lhs) row.push(makeFrac(BigInt(sp.counts[el] || 0)));
    for (const sp of rhs) row.push(makeFrac(-BigInt(sp.counts[el] || 0)));
    return row;
  });

  // Gauss-Jordan RREF over exact BigInt rationals
  let pivotRow = 0;
  const pivotCols: number[] = [];
  for (let c = 0; c < cols && pivotRow < rows; c++) {
    let sel = -1;
    for (let r = pivotRow; r < rows; r++) {
      if (mat[r][c].n !== 0n) { sel = r; break; }
    }
    if (sel === -1) continue;
    [mat[pivotRow], mat[sel]] = [mat[sel], mat[pivotRow]];
    const piv = mat[pivotRow][c];
    for (let j = c; j < cols; j++) mat[pivotRow][j] = divF(mat[pivotRow][j], piv);
    for (let r = 0; r < rows; r++) {
      if (r !== pivotRow && mat[r][c].n !== 0n) {
        const factor = mat[r][c];
        for (let j = c; j < cols; j++) {
          mat[r][j] = subF(mat[r][j], mulF(factor, mat[pivotRow][j]));
        }
      }
    }
    pivotCols.push(c);
    pivotRow++;
  }

  const freeCols = Array.from({length: cols}, (_, i) => i).filter((i) => !pivotCols.includes(i));
  if (freeCols.length === 0) {
    return {ok: false, error: 'Equation has only the trivial zero solution (elements cannot balance across sides).', reactants: [], products: [], balancedString: '', userAlreadyBalanced: false, atomAudit: []};
  }
  if (freeCols.length > 1) {
    return {ok: false, error: 'Equation has multiple independent reactions (underdetermined stoichiometry). Enter a single reaction.', reactants: [], products: [], balancedString: '', userAlreadyBalanced: false, atomAudit: []};
  }

  const freeCol = freeCols[0];
  const vec: BigFrac[] = Array.from({length: cols}, () => makeFrac(0n));
  vec[freeCol] = makeFrac(1n);
  for (let r = 0; r < pivotCols.length; r++) {
    const pc = pivotCols[r];
    vec[pc] = makeFrac(-mat[r][freeCol].n, mat[r][freeCol].d);
  }

  let denomLcm = 1n;
  for (const f of vec) denomLcm = bigLcm(denomLcm, f.d);
  let ints = vec.map((f) => f.n * (denomLcm / f.d));
  if (ints[0] < 0n) ints = ints.map((v) => -v);

  if (ints.some((v) => v <= 0n)) {
    return {ok: false, error: 'Invalid reaction: balancing produces zero or negative coefficients (species may be on the wrong side).', reactants: [], products: [], balancedString: '', userAlreadyBalanced: false, atomAudit: []};
  }

  let g = ints[0];
  for (const v of ints.slice(1)) g = bigGcd(g, v);
  const finalCoeffs = ints.map((v) => Number(v / g));

  const reactants = lhs.map((sp, i) => ({...sp, balancedCoeff: finalCoeffs[i]}));
  const products = rhs.map((sp, i) => ({...sp, balancedCoeff: finalCoeffs[lhs.length + i]}));

  const fmtTerm = (c: number, f: string) => (c === 1 ? f : `${c} ${f}`);
  const balancedString = `${reactants.map((r) => fmtTerm(r.balancedCoeff, r.formula)).join(' + ')} -> ${products.map((p) => fmtTerm(p.balancedCoeff, p.formula)).join(' + ')}`;

  const atomAudit = elements.map((el) => {
    const userLhs = reactants.reduce((s, r) => s + r.userCoeff * (r.counts[el] || 0), 0);
    const userRhs = products.reduce((s, p) => s + p.userCoeff * (p.counts[el] || 0), 0);
    const balancedSideCount = reactants.reduce((s, r) => s + r.balancedCoeff * (r.counts[el] || 0), 0);
    return {element: el, userLhs, userRhs, balancedSideCount};
  });
  const userAlreadyBalanced = atomAudit.every((a) => a.userLhs === a.userRhs);

  return {ok: true, reactants, products, balancedString, userAlreadyBalanced, atomAudit};
}

export function computeStoichiometryFromBalanced(params: {
  equationStr: string;
  refSpeciesIndex: number; // 0..totalSpecies-1 (reactants then products)
  amount: number;
  unit: 'g' | 'mol';
}): {
  ok: boolean;
  error?: string;
  balancedString: string;
  rows: Array<{side: 'Reactant' | 'Product'; formula: string; coeff: number; molarMass: number; moles: number; massG: number}>;
} {
  const bal = balanceChemicalEquation(params.equationStr);
  if (!bal.ok) return {ok: false, error: bal.error, balancedString: '', rows: []};
  const all = [
    ...bal.reactants.map((r) => ({side: 'Reactant' as const, ...r})),
    ...bal.products.map((p) => ({side: 'Product' as const, ...p})),
  ];
  const ref = all[params.refSpeciesIndex] || all[0];
  if (!ref || !Number.isFinite(params.amount) || params.amount < 0) {
    return {ok: false, error: 'Enter a valid non-negative amount.', balancedString: bal.balancedString, rows: []};
  }
  const refMoles = params.unit === 'mol' ? params.amount : params.amount / ref.molarMass;
  const rxnExtent = refMoles / ref.balancedCoeff;
  const rows = all.map((sp) => {
    const moles = rxnExtent * sp.balancedCoeff;
    return {side: sp.side, formula: sp.formula, coeff: sp.balancedCoeff, molarMass: sp.molarMass, moles, massG: moles * sp.molarMass};
  });
  return {ok: true, balancedString: bal.balancedString, rows};
}

export function computeLimitingReactant(params: {
  equationStr: string;
  reactantInputs: Array<{amount: number; unit: 'g' | 'mol'}>;
}): {
  ok: boolean;
  error?: string;
  balancedString: string;
  limitingFormula: string;
  reactionExtentMol: number;
  reactantSummary: Array<{formula: string; coeff: number; startMol: number; consumedMol: number; excessMol: number; excessG: number; isLimiting: boolean}>;
  productYields: Array<{formula: string; coeff: number; molarMass: number; yieldMol: number; yieldG: number}>;
} {
  const bal = balanceChemicalEquation(params.equationStr);
  if (!bal.ok) {
    return {ok: false, error: bal.error, balancedString: '', limitingFormula: '', reactionExtentMol: 0, reactantSummary: [], productYields: []};
  }
  const extents: number[] = [];
  const startMols: number[] = [];
  for (let i = 0; i < bal.reactants.length; i++) {
    const sp = bal.reactants[i];
    const inp = params.reactantInputs[i] ?? {amount: 0, unit: 'g'};
    if (!Number.isFinite(inp.amount) || inp.amount < 0) {
      return {ok: false, error: `Invalid amount for ${sp.formula}.`, balancedString: bal.balancedString, limitingFormula: '', reactionExtentMol: 0, reactantSummary: [], productYields: []};
    }
    const mol = inp.unit === 'mol' ? inp.amount : inp.amount / sp.molarMass;
    startMols.push(mol);
    extents.push(mol / sp.balancedCoeff);
  }
  const minExt = Math.min(...extents);
  const limitingIdx = extents.indexOf(minExt);
  const reactantSummary = bal.reactants.map((sp, i) => {
    const consumed = minExt * sp.balancedCoeff;
    const excessMol = Math.max(0, startMols[i] - consumed);
    return {
      formula: sp.formula,
      coeff: sp.balancedCoeff,
      startMol: startMols[i],
      consumedMol: consumed,
      excessMol,
      excessG: excessMol * sp.molarMass,
      isLimiting: i === limitingIdx || Math.abs(extents[i] - minExt) < 1e-12,
    };
  });
  const productYields = bal.products.map((sp) => {
    const yieldMol = minExt * sp.balancedCoeff;
    return {formula: sp.formula, coeff: sp.balancedCoeff, molarMass: sp.molarMass, yieldMol, yieldG: yieldMol * sp.molarMass};
  });
  return {
    ok: true,
    balancedString: bal.balancedString,
    limitingFormula: bal.reactants[limitingIdx]?.formula || '',
    reactionExtentMol: minExt,
    reactantSummary,
    productYields,
  };
}

// ============================================================================
// 6. SERIAL DILUTION, TEMPERATURE, REGRESSION & DATA STATS (1292, 1297–1299)
// ============================================================================
export function buildSerialDilutionSeries(params: {
  initialConc: number;
  concUnit: string;
  dilutionFactor: number;
  transferVol: number;
  volUnit: string;
  stages: number;
}): Array<{tube: number; conc: number; cumulativeDf: number; transferVol: number; diluentVol: number; totalVol: number}> {
  const {initialConc, dilutionFactor, transferVol, stages} = params;
  if (initialConc <= 0 || dilutionFactor <= 1 || transferVol <= 0 || stages < 1) return [];
  const totalVol = transferVol * dilutionFactor;
  const diluentVol = totalVol - transferVol;
  const rows = [];
  for (let i = 1; i <= Math.min(24, Math.round(stages)); i++) {
    const cumulativeDf = Math.pow(dilutionFactor, i);
    rows.push({
      tube: i,
      conc: initialConc / cumulativeDf,
      cumulativeDf,
      transferVol,
      diluentVol,
      totalVol,
    });
  }
  return rows;
}

export function convertLabTemperature(value: number, from: 'C' | 'F' | 'K'): {ok: boolean; error?: string; C: number; F: number; K: number} {
  if (!Number.isFinite(value)) return {ok: false, error: 'Enter a numeric temperature.', C: 0, F: 32, K: 273.15};
  const C = from === 'C' ? value : from === 'F' ? ((value - 32) * 5) / 9 : value - 273.15;
  const K = C + 273.15;
  if (K < 0) {
    return {ok: false, error: `Temperature below absolute zero (${K.toFixed(2)} K < 0 K) is physically impossible.`, C, F: (C * 9) / 5 + 32, K};
  }
  return {ok: true, C, F: (C * 9) / 5 + 32, K};
}

function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = A.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[maxRow][col])) maxRow = r;
    }
    [M[col], M[maxRow]] = [M[maxRow], M[col]];
    if (Math.abs(M[col][col]) < 1e-14) return null;
    for (let r = col + 1; r < n; r++) {
      const factor = M[r][col] / M[col][col];
      for (let j = col; j <= n; j++) M[r][j] -= factor * M[col][j];
    }
  }
  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let j = i + 1; j < n; j++) sum -= M[i][j] * x[j];
    x[i] = sum / M[i][i];
  }
  return x;
}

export type RegressionModelType = 'linear' | 'quad' | 'cubic' | 'exp' | 'log';

export function fitScientificRegression(
  points: Array<{x: number; y: number}>,
  model: RegressionModelType
): {
  ok: boolean;
  error?: string;
  equation: string;
  r2: number;
  rmse: number;
  predict: (x: number) => number;
  residuals: Array<{x: number; y: number; yHat: number; residual: number}>;
} {
  const pts = points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  const minPts = model === 'cubic' ? 4 : model === 'quad' ? 3 : 2;
  if (pts.length < minPts) {
    return {ok: false, error: `At least ${minPts} valid data points are required for this model.`, equation: '', r2: 0, rmse: 0, predict: () => 0, residuals: []};
  }

  let predict = (_x: number) => 0;
  let equation = '';

  if (model === 'linear' || model === 'quad' || model === 'cubic') {
    const deg = model === 'linear' ? 1 : model === 'quad' ? 2 : 3;
    const size = deg + 1;
    const A: number[][] = Array.from({length: size}, () => Array(size).fill(0));
    const b: number[] = Array(size).fill(0);
    for (const p of pts) {
      for (let r = 0; r < size; r++) {
        b[r] += p.y * Math.pow(p.x, r);
        for (let c = 0; c < size; c++) {
          A[r][c] += Math.pow(p.x, r + c);
        }
      }
    }
    const coeffs = solveLinearSystem(A, b);
    if (!coeffs) return {ok: false, error: 'Singular X-values: cannot fit polynomial (distinct X values required).', equation: '', r2: 0, rmse: 0, predict: () => 0, residuals: []};
    predict = (x: number) => coeffs.reduce((s, c, pow) => s + c * Math.pow(x, pow), 0);
    if (deg === 1) equation = `y = ${coeffs[1].toPrecision(5)}x + ${coeffs[0].toPrecision(5)}`;
    else if (deg === 2) equation = `y = ${coeffs[2].toPrecision(4)}x² + ${coeffs[1].toPrecision(4)}x + ${coeffs[0].toPrecision(4)}`;
    else equation = `y = ${coeffs[3].toPrecision(4)}x³ + ${coeffs[2].toPrecision(4)}x² + ${coeffs[1].toPrecision(4)}x + ${coeffs[0].toPrecision(4)}`;
  } else if (model === 'exp') {
    if (pts.some((p) => p.y <= 0)) {
      return {ok: false, error: 'Exponential regression (y = a·e^(bx)) requires all Y values > 0.', equation: '', r2: 0, rmse: 0, predict: () => 0, residuals: []};
    }
    const lin = fitScientificRegression(pts.map((p) => ({x: p.x, y: Math.log(p.y)})), 'linear');
    if (!lin.ok) return lin;
    const slopeMatch = lin.equation.match(/y = ([^\s]+)x \+ ([^\s]+)/);
    const bVal = slopeMatch ? Number(slopeMatch[1]) : 0;
    const lnA = slopeMatch ? Number(slopeMatch[2]) : 0;
    const aVal = Math.exp(lnA);
    predict = (x: number) => aVal * Math.exp(bVal * x);
    equation = `y = ${aVal.toPrecision(5)} · e^(${bVal.toPrecision(5)}x)`;
  } else {
    if (pts.some((p) => p.x <= 0)) {
      return {ok: false, error: 'Logarithmic regression (y = a + b·ln(x)) requires all X values > 0.', equation: '', r2: 0, rmse: 0, predict: () => 0, residuals: []};
    }
    const lin = fitScientificRegression(pts.map((p) => ({x: Math.log(p.x), y: p.y})), 'linear');
    if (!lin.ok) return lin;
    const slopeMatch = lin.equation.match(/y = ([^\s]+)x \+ ([^\s]+)/);
    const bVal = slopeMatch ? Number(slopeMatch[1]) : 0;
    const aVal = slopeMatch ? Number(slopeMatch[2]) : 0;
    predict = (x: number) => (x > 0 ? aVal + bVal * Math.log(x) : NaN);
    equation = `y = ${aVal.toPrecision(5)} + ${bVal.toPrecision(5)}·ln(x)`;
  }

  const meanY = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  let ssRes = 0;
  let ssTot = 0;
  const residuals = pts.map((p) => {
    const yHat = predict(p.x);
    const residual = p.y - yHat;
    ssRes += residual * residual;
    ssTot += (p.y - meanY) * (p.y - meanY);
    return {x: p.x, y: p.y, yHat, residual};
  });
  const r2 = ssTot > 0 ? Math.max(0, 1 - ssRes / ssTot) : 1;
  const rmse = Math.sqrt(ssRes / pts.length);

  return {ok: true, equation, r2, rmse, predict, residuals};
}

export function computeReplicateStats(values: number[]): {n: number; mean: number; sd: number; rsdPct: number} {
  const clean = values.filter((v) => Number.isFinite(v));
  const n = clean.length;
  if (n === 0) return {n: 0, mean: 0, sd: 0, rsdPct: 0};
  const mean = clean.reduce((s, v) => s + v, 0) / n;
  const variance = n > 1 ? clean.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / (n - 1) : 0;
  const sd = Math.sqrt(variance);
  const rsdPct = mean !== 0 ? (sd / Math.abs(mean)) * 100 : 0;
  return {n, mean, sd, rsdPct};
}
