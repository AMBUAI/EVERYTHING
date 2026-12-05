import {convertDimensionValue} from '../suite01-conversion/conversionEngines';
import {DIMENSIONS} from '../suite01-conversion/unitTables';
import {ELEMENT_BY_SYMBOL, parseChemicalFormula} from './elements';

// =========================================================================
// CSPRNG SHUFFLE & RANDOM HELPERS (ZERO Math.random)
// =========================================================================

export function csprngInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  let val = 0;
  do {
    crypto.getRandomValues(buf);
    val = buf[0];
  } while (val >= limit);
  return val % maxExclusive;
}

export function csprngShuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = csprngInt(i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

// =========================================================================
// SM-2 SPACED REPETITION ENGINE (452)
// =========================================================================

export interface Sm2State {
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  nextReviewAt: number;
}

export interface Sm2Settings {
  minEase?: number;
  initialIntervalDays?: number;
  secondIntervalDays?: number;
  easyBonus?: number;
}

/**
 * Standard SuperMemo SM-2 algorithm with configurable bounds.
 * Quality scale: 1 = Again, 3 = Hard, 4 = Good, 5 = Easy.
 */
export function sm2NextReview(
  prev: Sm2State,
  quality: 0 | 1 | 2 | 3 | 4 | 5,
  nowMs = Date.now(),
  opts: Sm2Settings = {}
): Sm2State {
  const minEase = opts.minEase ?? 1.3;
  const firstInt = opts.initialIntervalDays ?? 1;
  const secondInt = opts.secondIntervalDays ?? 6;
  const easyBonus = opts.easyBonus ?? 1.3;

  let repetitions = prev.repetitions;
  let intervalDays = prev.intervalDays;
  let easeFactor = prev.easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  if (easeFactor < minEase) easeFactor = minEase;

  if (quality < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    if (repetitions === 0) {
      intervalDays = firstInt;
    } else if (repetitions === 1) {
      intervalDays = secondInt;
    } else {
      intervalDays = Math.round(prev.intervalDays * easeFactor);
    }
    if (quality === 5) {
      intervalDays = Math.max(intervalDays + 1, Math.round(intervalDays * easyBonus));
    } else if (quality === 3 && repetitions > 0) {
      intervalDays = Math.max(1, Math.round(intervalDays * 0.8));
    }
    repetitions += 1;
  }

  return {
    repetitions,
    intervalDays,
    easeFactor: Number(easeFactor.toFixed(3)),
    nextReviewAt: nowMs + intervalDays * 86400000,
  };
}

// =========================================================================
// CHEMISTRY REACTION BALANCER — EXACT RATIONAL NULLSPACE SOLVER (466)
// =========================================================================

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

function bigLcm(a: bigint, b: bigint): bigint {
  if (a === 0n || b === 0n) return 0n;
  const ax = a < 0n ? -a : a;
  const bx = b < 0n ? -b : b;
  return (ax / bigGcd(ax, bx)) * bx;
}

interface Frac {
  n: bigint;
  d: bigint;
}

function makeFrac(n: bigint, d = 1n): Frac {
  if (d === 0n) throw new Error('Division by zero');
  if (n === 0n) return {n: 0n, d: 1n};
  const sign = d < 0n ? -1n : 1n;
  const g = bigGcd(n, d);
  return {n: (n * sign) / g, d: (d * sign) / g};
}

function subFrac(a: Frac, b: Frac): Frac {
  return makeFrac(a.n * b.d - b.n * a.d, a.d * b.d);
}
function mulFrac(a: Frac, b: Frac): Frac {
  return makeFrac(a.n * b.n, a.d * b.d);
}
function divFrac(a: Frac, b: Frac): Frac {
  return makeFrac(a.n * b.d, a.d * b.n);
}

export function balanceChemicalEquation(equation: string):
  | {
      ok: true;
      reactants: Array<{formula: string; coeff: number}>;
      products: Array<{formula: string; coeff: number}>;
      balancedEquation: string;
      elementCheck: Array<{element: string; leftCount: number; rightCount: number}>;
    }
  | {ok: false; error: string} {
  const clean = equation.replace(/<->|==>|->|=>|⇌|→/g, '=').trim();
  const sides = clean.split('=');
  if (sides.length !== 2) {
    return {ok: false, error: 'Enter an equation with reactants and products separated by -> or = (e.g. Fe + O2 -> Fe2O3).'};
  }

  const parseSide = (rawSide: string) =>
    rawSide
      .split('+')
      .map((s) => s.trim().replace(/^\d+\s*/, ''))
      .filter(Boolean);

  const leftFormulas = parseSide(sides[0]);
  const rightFormulas = parseSide(sides[1]);
  if (leftFormulas.length === 0 || rightFormulas.length === 0) {
    return {ok: false, error: 'Both reactants and products must contain at least one chemical formula.'};
  }

  const allFormulas = [...leftFormulas, ...rightFormulas];
  const parsed: Array<Record<string, number>> = [];
  const elementSet = new Set<string>();

  for (const f of allFormulas) {
    // Reject ionic charge strings or unrecognized chars outside [A-Za-z0-9()]
    if (!/^[A-Za-z0-9()]+$/.test(f)) {
      return {ok: false, error: `Unsupported characters in formula "${f}". Only neutral formulas with A-Z, a-z, digits, and () are supported.`};
    }
    try {
      const counts = parseChemicalFormula(f);
      if (Object.keys(counts).length === 0) {
        return {ok: false, error: `Could not recognize elements in "${f}".`};
      }
      parsed.push(counts);
      for (const el of Object.keys(counts)) elementSet.add(el);
    } catch (err) {
      return {ok: false, error: err instanceof Error ? err.message : `Invalid formula "${f}".`};
    }
  }

  const elements = Array.from(elementSet).sort();
  const numCols = allFormulas.length;
  const numRows = elements.length;

  // Build matrix M where reactants are positive and products are negative
  const M: Frac[][] = elements.map((el) =>
    parsed.map((counts, colIdx) => {
      const c = BigInt(counts[el] || 0);
      return makeFrac(colIdx < leftFormulas.length ? c : -c, 1n);
    })
  );

  // RREF over Q
  let pivotRow = 0;
  const pivotCols: number[] = [];
  for (let col = 0; col < numCols && pivotRow < numRows; col++) {
    let sel = -1;
    for (let r = pivotRow; r < numRows; r++) {
      if (M[r][col].n !== 0n) {
        sel = r;
        break;
      }
    }
    if (sel === -1) continue;
    [M[pivotRow], M[sel]] = [M[sel], M[pivotRow]];
    const pv = M[pivotRow][col];
    for (let c = col; c < numCols; c++) {
      M[pivotRow][c] = divFrac(M[pivotRow][c], pv);
    }
    for (let r = 0; r < numRows; r++) {
      if (r !== pivotRow && M[r][col].n !== 0n) {
        const factor = M[r][col];
        for (let c = col; c < numCols; c++) {
          M[r][c] = subFrac(M[r][c], mulFrac(factor, M[pivotRow][c]));
        }
      }
    }
    pivotCols.push(col);
    pivotRow++;
  }

  const freeCols: number[] = [];
  for (let c = 0; c < numCols; c++) {
    if (!pivotCols.includes(c)) freeCols.push(c);
  }
  if (freeCols.length !== 1) {
    return {
      ok: false,
      error:
        freeCols.length === 0
          ? 'No non-zero stoichiometric solution exists (check reactant/product elements).'
          : 'Equation has multiple independent reactions; split into a single chemical reaction.',
    };
  }

  const freeCol = freeCols[0];
  const vec: Frac[] = Array.from({length: numCols}, () => makeFrac(0n));
  vec[freeCol] = makeFrac(1n);
  for (let r = 0; r < pivotCols.length; r++) {
    const pCol = pivotCols[r];
    vec[pCol] = makeFrac(-M[r][freeCol].n, M[r][freeCol].d);
  }

  // Clear denominators
  let commonDen = 1n;
  for (const f of vec) commonDen = bigLcm(commonDen, f.d);
  let ints = vec.map((f) => (f.n * commonDen) / f.d);
  if (ints[0] < 0n) ints = ints.map((x) => -x);
  if (ints.some((x) => x <= 0n)) {
    return {ok: false, error: 'Cannot balance with strictly positive coefficients (one species vanishes or reverses side).'};
  }

  let g = ints[0];
  for (let i = 1; i < ints.length; i++) g = bigGcd(g, ints[i]);
  const coeffs = ints.map((x) => Number(x / g));

  const reactants = leftFormulas.map((formula, idx) => ({formula, coeff: coeffs[idx]}));
  const products = rightFormulas.map((formula, idx) => ({formula, coeff: coeffs[leftFormulas.length + idx]}));

  // Verify conservation atom-by-atom
  const elementCheck = elements.map((el) => {
    const leftCount = reactants.reduce((s, r, idx) => s + r.coeff * (parsed[idx][el] || 0), 0);
    const rightCount = products.reduce((s, p, idx) => s + p.coeff * (parsed[leftFormulas.length + idx][el] || 0), 0);
    return {element: el, leftCount, rightCount};
  });
  if (elementCheck.some((ec) => ec.leftCount !== ec.rightCount)) {
    return {ok: false, error: 'Internal atom conservation verification failed.'};
  }

  const fmtTerm = (t: {formula: string; coeff: number}) => (t.coeff === 1 ? t.formula : `${t.coeff}${t.formula}`);
  const balancedEquation = `${reactants.map(fmtTerm).join(' + ')} → ${products.map(fmtTerm).join(' + ')}`;

  return {ok: true, reactants, products, balancedEquation, elementCheck};
}

// =========================================================================
// CHEMICAL SOLUTION CALCULATOR (468)
// =========================================================================

export function calcChemicalSolution(params: {
  mode: 'molarity_from_moles' | 'molarity_from_mass' | 'mass_needed' | 'mass_conc';
  moles?: number;
  massGrams?: number;
  molarMassGPerMol?: number;
  volumeLiters?: number;
  targetMolarity?: number;
}): {ok: true; resultLabel: string; value: number; unit: string; formula: string; steps: string[]} | {ok: false; error: string} {
  const V = params.volumeLiters ?? 0;
  if (!Number.isFinite(V) || V <= 0) {
    return {ok: false, error: 'Solution volume must be greater than 0 L.'};
  }

  if (params.mode === 'molarity_from_moles') {
    const n = params.moles ?? 0;
    if (!Number.isFinite(n) || n < 0) return {ok: false, error: 'Moles of solute must be >= 0.'};
    const M = n / V;
    return {
      ok: true,
      resultLabel: 'Molarity (M)',
      value: M,
      unit: 'mol/L (M)',
      formula: 'M = n / V',
      steps: [`Substitute n = ${n} mol and V = ${V} L`, `M = ${n} / ${V} = ${M.toFixed(6)} mol/L`],
    };
  }

  if (params.mode === 'molarity_from_mass') {
    const m = params.massGrams ?? 0;
    const mm = params.molarMassGPerMol ?? 0;
    if (!Number.isFinite(m) || m < 0) return {ok: false, error: 'Solute mass must be >= 0 g.'};
    if (!Number.isFinite(mm) || mm <= 0) return {ok: false, error: 'Molar mass must be > 0 g/mol.'};
    const n = m / mm;
    const M = n / V;
    return {
      ok: true,
      resultLabel: 'Molarity (M)',
      value: M,
      unit: 'mol/L (M)',
      formula: 'n = m / MM,  M = n / V',
      steps: [
        `Step 1: n = ${m} g / ${mm} g/mol = ${n.toFixed(6)} mol`,
        `Step 2: M = ${n.toFixed(6)} mol / ${V} L = ${M.toFixed(6)} mol/L`,
      ],
    };
  }

  if (params.mode === 'mass_needed') {
    const targetM = params.targetMolarity ?? 0;
    const mm = params.molarMassGPerMol ?? 0;
    if (!Number.isFinite(targetM) || targetM < 0) return {ok: false, error: 'Target molarity must be >= 0 M.'};
    if (!Number.isFinite(mm) || mm <= 0) return {ok: false, error: 'Molar mass must be > 0 g/mol.'};
    const n = targetM * V;
    const mass = n * mm;
    return {
      ok: true,
      resultLabel: 'Solute Mass Needed (m)',
      value: mass,
      unit: 'g',
      formula: 'm = M × V × MM',
      steps: [
        `Step 1: n = M × V = ${targetM} mol/L × ${V} L = ${n.toFixed(6)} mol`,
        `Step 2: m = ${n.toFixed(6)} mol × ${mm} g/mol = ${mass.toFixed(6)} g`,
      ],
    };
  }

  const m = params.massGrams ?? 0;
  if (!Number.isFinite(m) || m < 0) return {ok: false, error: 'Solute mass must be >= 0 g.'};
  const cMass = m / V;
  return {
    ok: true,
    resultLabel: 'Mass Concentration (ρ)',
    value: cMass,
    unit: 'g/L',
    formula: 'ρ = m / V',
    steps: [`Substitute m = ${m} g and V = ${V} L`, `ρ = ${m} / ${V} = ${cMass.toFixed(6)} g/L`],
  };
}

// =========================================================================
// MATHEMATICAL STEP SOLVER — SAFE DETERMINISTIC SOLVER (472)
// =========================================================================

function intGcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function safeEvalPemdas(expr: string, steps: string[]): number {
  const tokens = expr.replace(/\s+/g, '').match(/\d+(?:\.\d+)?|[()+\-*/^]/g);
  if (!tokens || tokens.join('') !== expr.replace(/\s+/g, '')) {
    throw new Error('Unsupported characters in arithmetic expression. Use digits, +, -, *, /, ^, and ().');
  }
  let pos = 0;

  const parseExpr = (): number => {
    let val = parseTerm();
    while (tokens[pos] === '+' || tokens[pos] === '-') {
      const op = tokens[pos++];
      const rhs = parseTerm();
      const next = op === '+' ? val + rhs : val - rhs;
      steps.push(`Compute ${val} ${op} ${rhs} = ${Number(next.toFixed(8))}`);
      val = next;
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parsePower();
    while (tokens[pos] === '*' || tokens[pos] === '/') {
      const op = tokens[pos++];
      const rhs = parsePower();
      if (op === '/' && rhs === 0) throw new Error('Division by zero encountered.');
      const next = op === '*' ? val * rhs : val / rhs;
      steps.push(`Compute ${val} ${op} ${rhs} = ${Number(next.toFixed(8))}`);
      val = next;
    }
    return val;
  };

  const parsePower = (): number => {
    const base = parseFactor();
    if (tokens[pos] === '^') {
      pos++;
      const exp = parsePower();
      const next = Math.pow(base, exp);
      steps.push(`Compute ${base}^${exp} = ${Number(next.toFixed(8))}`);
      return next;
    }
    return base;
  };

  const parseFactor = (): number => {
    if (tokens[pos] === '-') {
      pos++;
      return -parseFactor();
    }
    if (tokens[pos] === '+') {
      pos++;
      return parseFactor();
    }
    if (tokens[pos] === '(') {
      pos++;
      const inner = parseExpr();
      if (tokens[pos] !== ')') throw new Error('Unmatched parenthesis.');
      pos++;
      return inner;
    }
    const numStr = tokens[pos++];
    if (!numStr || !/^\d+(?:\.\d+)?$/.test(numStr)) {
      throw new Error(`Unexpected token "${numStr || 'EOF'}".`);
    }
    return Number(numStr);
  };

  const res = parseExpr();
  if (pos !== tokens.length) throw new Error('Unexpected trailing tokens.');
  return res;
}

export function solveMathWithSteps(input: string):
  | {ok: true; category: string; result: string; steps: string[]}
  | {ok: false; error: string} {
  const clean = input.trim();
  if (!clean) return {ok: false, error: 'Enter a supported equation, fraction expression, or arithmetic expression.'};

  if (/\b(sin|cos|tan|log|ln|sqrt|integral|diff)\b/i.test(clean)) {
    return {
      ok: false,
      error: 'Unsupported symbolic function (trigonometry/logarithms/calculus are outside this step solver). Supported: linear equations, quadratics, fractions, and PEMDAS arithmetic.',
    };
  }

  // 1) Linear / Quadratic equation in x
  if (clean.includes('=')) {
    const parts = clean.split('=');
    if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) {
      return {ok: false, error: 'Equation must have one "=" with valid left and right sides.'};
    }

    const parseSidePoly = (side: string): {a: number; b: number; c: number} | null => {
      const normalized = side.replace(/\s+/g, '').replace(/-/g, '+-');
      const terms = normalized.split('+').filter(Boolean);
      let a = 0, b = 0, c = 0;
      for (const t of terms) {
        let m = t.match(/^([+-]?\d*(?:\.\d+)?)\*?x\^2$/i);
        if (m) {
          const coef = m[1] === '' || m[1] === '+' ? 1 : m[1] === '-' ? -1 : Number(m[1]);
          a += coef;
          continue;
        }
        m = t.match(/^([+-]?\d*(?:\.\d+)?)\*?x$/i);
        if (m) {
          const coef = m[1] === '' || m[1] === '+' ? 1 : m[1] === '-' ? -1 : Number(m[1]);
          b += coef;
          continue;
        }
        if (/^[+-]?\d+(?:\.\d+)?$/.test(t)) {
          c += Number(t);
          continue;
        }
        return null;
      }
      return {a, b, c};
    };

    const L = parseSidePoly(parts[0]);
    const R = parseSidePoly(parts[1]);
    if (!L || !R) {
      return {
        ok: false,
        error: 'Unsupported equation format. Supported forms: ax + b = cx + d or ax^2 + bx + c = d (variable x only).',
      };
    }

    const A = L.a - R.a;
    const B = L.b - R.b;
    const C = L.c - R.c;
    const steps: string[] = [
      `Move all terms to the left side: (${A})x² + (${B})x + (${C}) = 0`,
    ];

    if (Math.abs(A) < 1e-12) {
      if (Math.abs(B) < 1e-12) {
        const identity = Math.abs(C) < 1e-12;
        return {
          ok: true,
          category: 'Degenerate Linear Equation',
          result: identity ? 'Infinitely many solutions (0 = 0)' : 'No solution (contradiction)',
          steps: [...steps, identity ? '0 = 0 holds for all x.' : `${C} = 0 is impossible.`],
        };
      }
      const x = -C / B;
      steps.push(`Isolate x term: ${B}x = ${-C}`);
      steps.push(`Divide by ${B}: x = ${-C} / ${B} = ${Number(x.toFixed(6))}`);
      return {ok: true, category: 'Linear Equation', result: `x = ${Number(x.toFixed(6))}`, steps};
    }

    const disc = B * B - 4 * A * C;
    steps.push(`Compute discriminant Δ = b² - 4ac = (${B})² - 4(${A})(${C}) = ${Number(disc.toFixed(6))}`);
    if (disc > 0) {
      const sqrtD = Math.sqrt(disc);
      const x1 = (-B + sqrtD) / (2 * A);
      const x2 = (-B - sqrtD) / (2 * A);
      steps.push(`Δ > 0 → two real roots: x = (-b ± √Δ) / (2a)`);
      steps.push(`x₁ = (${-B} + ${sqrtD.toFixed(6)}) / ${2 * A} = ${Number(x1.toFixed(6))}`);
      steps.push(`x₂ = (${-B} - ${sqrtD.toFixed(6)}) / ${2 * A} = ${Number(x2.toFixed(6))}`);
      return {
        ok: true,
        category: 'Quadratic Equation',
        result: `x₁ = ${Number(x1.toFixed(6))}, x₂ = ${Number(x2.toFixed(6))}`,
        steps,
      };
    }
    if (Math.abs(disc) < 1e-12) {
      const x = -B / (2 * A);
      steps.push(`Δ = 0 → one repeated real root: x = -b / (2a) = ${Number(x.toFixed(6))}`);
      return {ok: true, category: 'Quadratic Equation', result: `x = ${Number(x.toFixed(6))}`, steps};
    }
    const real = -B / (2 * A);
    const imag = Math.sqrt(-disc) / Math.abs(2 * A);
    steps.push(`Δ < 0 → complex conjugate roots using √(${disc}) = ${Math.sqrt(-disc).toFixed(6)}i`);
    return {
      ok: true,
      category: 'Quadratic Equation (Complex Roots)',
      result: `x = ${Number(real.toFixed(6))} ± ${Number(imag.toFixed(6))}i`,
      steps,
    };
  }

  // 2) Fraction binary operation (e.g. "3/4 + 5/6")
  const fracMatch = clean.match(/^\s*(-?\d+)\s*\/\s*(\d+)\s*([+\-*/])\s*(-?\d+)\s*\/\s*(\d+)\s*$/);
  if (fracMatch) {
    const n1 = Number(fracMatch[1]);
    const d1 = Number(fracMatch[2]);
    const op = fracMatch[3];
    const n2 = Number(fracMatch[4]);
    const d2 = Number(fracMatch[5]);
    if (d1 === 0 || d2 === 0) return {ok: false, error: 'Denominator cannot be zero.'};
    const steps: string[] = [];
    let rn = 0, rd = 1;
    if (op === '+' || op === '-') {
      const lcm = (d1 * d2) / intGcd(d1, d2);
      const a = n1 * (lcm / d1);
      const b = n2 * (lcm / d2);
      rn = op === '+' ? a + b : a - b;
      rd = lcm;
      steps.push(`Find common denominator LCM(${d1}, ${d2}) = ${lcm}`);
      steps.push(`Convert: ${a}/${lcm} ${op} ${b}/${lcm} = ${rn}/${rd}`);
    } else if (op === '*') {
      rn = n1 * n2;
      rd = d1 * d2;
      steps.push(`Multiply numerators and denominators: (${n1}×${n2}) / (${d1}×${d2}) = ${rn}/${rd}`);
    } else {
      if (n2 === 0) return {ok: false, error: 'Cannot divide by zero fraction.'};
      rn = n1 * d2;
      rd = d1 * n2;
      steps.push(`Multiply by reciprocal: (${n1}/${d1}) × (${d2}/${n2}) = ${rn}/${rd}`);
    }
    if (rd < 0) {
      rn = -rn;
      rd = -rd;
    }
    const g = intGcd(rn, rd);
    const sn = rn / g;
    const sd = rd / g;
    if (g > 1) steps.push(`Simplify by dividing numerator & denominator by GCD ${g} → ${sn}/${sd}`);
    return {
      ok: true,
      category: 'Fraction Arithmetic',
      result: sd === 1 ? `${sn}` : `${sn}/${sd} (${(sn / sd).toFixed(6)})`,
      steps,
    };
  }

  // 3) Basic PEMDAS arithmetic
  try {
    const steps: string[] = [];
    const val = safeEvalPemdas(clean, steps);
    if (steps.length === 0) steps.push(`Evaluate literal constant = ${val}`);
    return {ok: true, category: 'Arithmetic (PEMDAS)', result: `${Number(val.toFixed(8))}`, steps};
  } catch (err) {
    return {ok: false, error: err instanceof Error ? err.message : 'Unsupported mathematical input.'};
  }
}

// =========================================================================
// CODATA 2022 PHYSICAL CONSTANTS & MATH SYMBOLS (464, 465)
// =========================================================================

export interface PhysicsConstantItem {
  name: string;
  symbol: string;
  value: string;
  unit: string;
  exact: boolean;
  description: string;
}

export const CODATA_2022_SOURCE = 'CODATA 2022 Internationally Recommended Values (NIST)';

export const CODATA_2022_CONSTANTS: PhysicsConstantItem[] = [
  {name: 'Speed of light in vacuum', symbol: 'c', value: '299 792 458', unit: 'm s⁻¹', exact: true, description: 'Exact defining constant for the SI meter.'},
  {name: 'Planck constant', symbol: 'h', value: '6.626 070 15 × 10⁻³⁴', unit: 'J Hz⁻¹', exact: true, description: 'Exact defining constant for the SI kilogram.'},
  {name: 'Reduced Planck constant', symbol: 'ℏ', value: '1.054 571 817... × 10⁻³⁴', unit: 'J s', exact: false, description: 'h / (2π), fundamental quantum of angular momentum.'},
  {name: 'Elementary charge', symbol: 'e', value: '1.602 176 634 × 10⁻¹⁹', unit: 'C', exact: true, description: 'Exact magnitude of electron/proton electric charge.'},
  {name: 'Boltzmann constant', symbol: 'k_B', value: '1.380 649 × 10⁻²³', unit: 'J K⁻¹', exact: true, description: 'Exact defining constant relating temperature and energy.'},
  {name: 'Avogadro constant', symbol: 'N_A', value: '6.022 140 76 × 10²³', unit: 'mol⁻¹', exact: true, description: 'Exact number of constituent particles per mole.'},
  {name: 'Newtonian constant of gravitation', symbol: 'G', value: '6.674 30(15) × 10⁻¹¹', unit: 'm³ kg⁻¹ s⁻²', exact: false, description: 'Gravitational coupling constant in Newton & Einstein gravity.'},
  {name: 'Molar gas constant', symbol: 'R', value: '8.314 462 618...', unit: 'J mol⁻¹ K⁻¹', exact: false, description: 'Product of N_A × k_B (ideal gas equation PV = nRT).'},
  {name: 'Vacuum electric permittivity', symbol: 'ε₀', value: '8.854 187 8188(14) × 10⁻¹²', unit: 'F m⁻¹', exact: false, description: 'Permittivity of free space in Coulomb and Maxwell equations.'},
  {name: 'Vacuum magnetic permeability', symbol: 'μ₀', value: '1.256 637 061 27(20) × 10⁻⁶', unit: 'N A⁻²', exact: false, description: 'Permeability of free space.'},
  {name: 'Electron mass', symbol: 'm_e', value: '9.109 383 7139(28) × 10⁻³¹', unit: 'kg', exact: false, description: 'Rest mass of an electron.'},
  {name: 'Proton mass', symbol: 'm_p', value: '1.672 621 925 95(52) × 10⁻²⁷', unit: 'kg', exact: false, description: 'Rest mass of a proton.'},
  {name: 'Fine-structure constant', symbol: 'α', value: '7.297 352 5643(11) × 10⁻³', unit: 'dimensionless', exact: false, description: 'Strength of the electromagnetic interaction (~1/137.036).'},
  {name: 'Stefan-Boltzmann constant', symbol: 'σ', value: '5.670 374 419... × 10⁻⁸', unit: 'W m⁻² K⁻⁴', exact: false, description: 'Proportionality constant for blackbody thermal radiation.'},
  {name: 'Standard acceleration of gravity', symbol: 'g_n', value: '9.806 65', unit: 'm s⁻²', exact: true, description: 'Conventional standard gravity at sea level.'},
  {name: 'Faraday constant', symbol: 'F', value: '96 485.332 12...', unit: 'C mol⁻¹', exact: false, description: 'Magnitude of electric charge per mole of electrons (N_A × e).'},
];

export const MATH_SYMBOLS_DATA: Array<{symbol: string; name: string; category: string; meaning: string; example: string; latex: string}> = [
  {symbol: '∑', name: 'Summation', category: 'Algebra & Calculus', meaning: 'Sum over a sequence of indexed terms', example: '∑ᵢ₌₁ⁿ i = n(n+1)/2', latex: '\\sum'},
  {symbol: '∏', name: 'Product', category: 'Algebra & Calculus', meaning: 'Product over a sequence of terms', example: '∏ᵢ₌₁ⁿ i = n!', latex: '\\prod'},
  {symbol: '∫', name: 'Integral', category: 'Algebra & Calculus', meaning: 'Definite or indefinite integral', example: '∫ x dx = x²/2 + C', latex: '\\int'},
  {symbol: '∂', name: 'Partial Derivative', category: 'Algebra & Calculus', meaning: 'Rate of change with respect to one variable', example: '∂f/∂x', latex: '\\partial'},
  {symbol: '∇', name: 'Nabla / Gradient', category: 'Algebra & Calculus', meaning: 'Vector differential operator', example: '∇f', latex: '\\nabla'},
  {symbol: '∞', name: 'Infinity', category: 'Algebra & Calculus', meaning: 'Unbounded quantity', example: 'limₓ→∞ 1/x = 0', latex: '\\infty'},
  {symbol: '≈', name: 'Approximately Equal', category: 'Relations', meaning: 'Values are approximately equal', example: 'π ≈ 3.14159', latex: '\\approx'},
  {symbol: '≠', name: 'Not Equal', category: 'Relations', meaning: 'Values are unequal', example: '2 ≠ 3', latex: '\\neq'},
  {symbol: '≤', name: 'Less Than or Equal', category: 'Relations', meaning: 'At most', example: 'x ≤ 10', latex: '\\leq'},
  {symbol: '≥', name: 'Greater Than or Equal', category: 'Relations', meaning: 'At least', example: 'x ≥ 0', latex: '\\geq'},
  {symbol: '≡', name: 'Identical / Congruent', category: 'Relations', meaning: 'Identical by definition or modular congruence', example: '17 ≡ 2 (mod 5)', latex: '\\equiv'},
  {symbol: '∈', name: 'Element Of', category: 'Set Theory', meaning: 'Membership in a set', example: 'x ∈ ℝ', latex: '\\in'},
  {symbol: '∉', name: 'Not Element Of', category: 'Set Theory', meaning: 'Non-membership in a set', example: '-1 ∉ ℕ', latex: '\\notin'},
  {symbol: '∪', name: 'Set Union', category: 'Set Theory', meaning: 'Elements in either set A or B', example: 'A ∪ B', latex: '\\cup'},
  {symbol: '∩', name: 'Set Intersection', category: 'Set Theory', meaning: 'Elements in both sets A and B', example: 'A ∩ B', latex: '\\cap'},
  {symbol: '⊂', name: 'Proper Subset', category: 'Set Theory', meaning: 'Every element of A is in B and A ≠ B', example: 'ℕ ⊂ ℤ', latex: '\\subset'},
  {symbol: '∅', name: 'Empty Set', category: 'Set Theory', meaning: 'Set containing zero elements', example: 'A ∩ B = ∅', latex: '\\emptyset'},
  {symbol: '∀', name: 'For All', category: 'Logic', meaning: 'Universal quantifier', example: '∀x ∈ ℝ, x² ≥ 0', latex: '\\forall'},
  {symbol: '∃', name: 'There Exists', category: 'Logic', meaning: 'Existential quantifier', example: '∃x : x² = 4', latex: '\\exists'},
  {symbol: '⇒', name: 'Implies', category: 'Logic', meaning: 'Logical implication', example: 'P ⇒ Q', latex: '\\Rightarrow'},
  {symbol: '⇔', name: 'If and Only If', category: 'Logic', meaning: 'Logical equivalence', example: 'P ⇔ Q', latex: '\\iff'},
  {symbol: '±', name: 'Plus-Minus', category: 'Arithmetic', meaning: 'Both positive and negative values', example: 'x = ±3', latex: '\\pm'},
  {symbol: '√', name: 'Square Root', category: 'Arithmetic', meaning: 'Principal square root', example: '√144 = 12', latex: '\\sqrt{}'},
  {symbol: '∠', name: 'Angle', category: 'Geometry', meaning: 'Geometric angle formed by rays', example: '∠ABC = 90°', latex: '\\angle'},
  {symbol: '⊥', name: 'Perpendicular', category: 'Geometry', meaning: 'Lines meeting at 90 degrees', example: 'AB ⊥ CD', latex: '\\perp'},
  {symbol: '∥', name: 'Parallel', category: 'Geometry', meaning: 'Non-intersecting coplanar lines', example: 'L₁ ∥ L₂', latex: '\\parallel'},
];

// =========================================================================
// BUILT-IN EXPLICITLY LABELED SAMPLE BANK (455)
// =========================================================================

export interface QuestionBankItem {
  id: string;
  category: string;
  difficulty: 'easy' | 'medium' | 'hard';
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  isBuiltInSample?: boolean;
}

export const BUILT_IN_SAMPLE_QUESTIONS: QuestionBankItem[] = [
  {
    id: 'sample_q1',
    category: 'Physics',
    difficulty: 'easy',
    question: 'What is the SI base unit of electric current?',
    options: ['Volt', 'Ampere', 'Ohm', 'Watt'],
    correctIndex: 1,
    explanation: 'The ampere (A) is the SI base unit of electric current.',
    isBuiltInSample: true,
  },
  {
    id: 'sample_q2',
    category: 'Chemistry',
    difficulty: 'easy',
    question: 'What is the chemical symbol for Potassium?',
    options: ['Pt', 'Po', 'K', 'P'],
    correctIndex: 2,
    explanation: 'Potassium has the symbol K (from Latin kalium) and atomic number 19.',
    isBuiltInSample: true,
  },
  {
    id: 'sample_q3',
    category: 'Mathematics',
    difficulty: 'medium',
    question: 'What is the discriminant Δ of 2x² - 4x + 2 = 0?',
    options: ['0', '8', '16', '-8'],
    correctIndex: 0,
    explanation: 'Δ = b² - 4ac = (-4)² - 4(2)(2) = 16 - 16 = 0.',
    isBuiltInSample: true,
  },
  {
    id: 'sample_q4',
    category: 'Computer Science',
    difficulty: 'medium',
    question: 'What is the worst-case time complexity of binary search on a sorted array of n items?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
    correctIndex: 1,
    explanation: 'Binary search halves the search interval each comparison step, taking O(log n).',
    isBuiltInSample: true,
  },
];

// =========================================================================
// UNIT CONVERSION PRACTICE GENERATOR (REUSES BATCH 01 ENGINE) (473)
// =========================================================================

export interface UnitPracticeExercise {
  dimensionKey: string;
  dimensionTitle: string;
  inputValue: number;
  fromUnitId: string;
  fromSymbol: string;
  toUnitId: string;
  toSymbol: string;
  expectedValue: number;
}

export function generateUnitPracticeExercise(
  dimensionKey: string,
  difficulty: 'easy' | 'medium' | 'hard'
): UnitPracticeExercise {
  const dim = DIMENSIONS[dimensionKey] || DIMENSIONS.length;
  const key = DIMENSIONS[dimensionKey] ? dimensionKey : 'length';
  const units = dim.units;
  const maxPool = difficulty === 'easy' ? Math.min(units.length, 6) : units.length;
  const slice = units.slice(0, maxPool);
  const fromIdx = csprngInt(slice.length);
  let toIdx = csprngInt(slice.length);
  if (slice.length > 1 && toIdx === fromIdx) {
    toIdx = (fromIdx + 1) % slice.length;
  }
  const fromU = slice[fromIdx];
  const toU = slice[toIdx];
  const rawVal =
    difficulty === 'easy'
      ? 1 + csprngInt(20)
      : difficulty === 'medium'
        ? Number((1 + csprngInt(95) + csprngInt(10) * 0.1).toFixed(1))
        : Number((0.25 + csprngInt(500) * 0.25).toFixed(2));

  const conv = convertDimensionValue(key, String(rawVal), fromU.id, toU.id);
  const expected = conv.ok ? conv.data.output : rawVal;

  return {
    dimensionKey: key,
    dimensionTitle: dim.title,
    inputValue: rawVal,
    fromUnitId: fromU.id,
    fromSymbol: fromU.symbol,
    toUnitId: toU.id,
    toSymbol: toU.symbol,
    expectedValue: expected,
  };
}

// =========================================================================
// SCIENTIFIC NOTATION PRACTICE ENGINE (474)
// =========================================================================

export interface SciNotationExercise {
  prompt: string;
  mode: 'to_sci' | 'to_dec' | 'multiply' | 'divide' | 'add';
  expectedValue: number;
  expectedSci: string;
  steps: string[];
}

export function formatNormalizedSci(val: number): string {
  if (val === 0) return '0 × 10^0';
  const exp = Math.floor(Math.log10(Math.abs(val)));
  const mant = Number((val / Math.pow(10, exp)).toFixed(6));
  return `${mant} × 10^${exp}`;
}

export function generateSciNotationExercise(mode: SciNotationExercise['mode']): SciNotationExercise {
  const m1 = Number((1 + csprngInt(89) / 10).toFixed(1));
  const e1 = csprngInt(7) - 3;
  const m2 = Number((1 + csprngInt(89) / 10).toFixed(1));
  const e2 = csprngInt(7) - 3;
  const v1 = m1 * Math.pow(10, e1);
  const v2 = m2 * Math.pow(10, e2);

  if (mode === 'to_sci') {
    const prompt = `Convert ${Number(v1.toPrecision(6))} into scientific notation (e.g. 3.4e5 or 3.4 × 10^5).`;
    return {
      prompt,
      mode,
      expectedValue: v1,
      expectedSci: formatNormalizedSci(v1),
      steps: [`Shift decimal point until 1 ≤ |mantissa| < 10`, `Result: ${formatNormalizedSci(v1)}`],
    };
  }
  if (mode === 'to_dec') {
    return {
      prompt: `Convert ${m1} × 10^${e1} into standard decimal notation.`,
      mode,
      expectedValue: v1,
      expectedSci: String(Number(v1.toPrecision(8))),
      steps: [`Multiply ${m1} by 10^${e1} (${Math.pow(10, e1)})`, `Result: ${Number(v1.toPrecision(8))}`],
    };
  }
  if (mode === 'multiply') {
    const prod = v1 * v2;
    return {
      prompt: `Compute (${m1} × 10^${e1}) × (${m2} × 10^${e2}).`,
      mode,
      expectedValue: prod,
      expectedSci: formatNormalizedSci(prod),
      steps: [
        `Multiply mantissas: ${m1} × ${m2} = ${(m1 * m2).toFixed(4)}`,
        `Add exponents: ${e1} + (${e2}) = ${e1 + e2}`,
        `Normalize: ${formatNormalizedSci(prod)}`,
      ],
    };
  }
  if (mode === 'divide') {
    const quot = v1 / v2;
    return {
      prompt: `Compute (${m1} × 10^${e1}) ÷ (${m2} × 10^${e2}).`,
      mode,
      expectedValue: quot,
      expectedSci: formatNormalizedSci(quot),
      steps: [
        `Divide mantissas: ${m1} ÷ ${m2} = ${(m1 / m2).toFixed(4)}`,
        `Subtract exponents: ${e1} - (${e2}) = ${e1 - e2}`,
        `Normalize: ${formatNormalizedSci(quot)}`,
      ],
    };
  }
  const sum = v1 + v2;
  return {
    prompt: `Compute (${m1} × 10^${e1}) + (${m2} × 10^${e2}).`,
    mode,
    expectedValue: sum,
    expectedSci: formatNormalizedSci(sum),
    steps: [
      `Align both terms to the same power of 10 before adding mantissas`,
      `Normalize sum: ${formatNormalizedSci(sum)}`,
    ],
  };
}

export function parseSciInput(raw: string): number | null {
  const s = raw.trim().replace(/×|\*/g, 'x').replace(/\s+/g, '');
  if (!s) return null;
  if (/^[+-]?\d+(?:\.\d+)?e[+-]?\d+$/i.test(s)) {
    const v = Number(s);
    return Number.isFinite(v) ? v : null;
  }
  const powMatch = s.match(/^([+-]?\d+(?:\.\d+)?)x10\^?([+-]?\d+)$/i);
  if (powMatch) {
    const v = Number(powMatch[1]) * Math.pow(10, Number(powMatch[2]));
    return Number.isFinite(v) ? v : null;
  }
  const plain = Number(s);
  return Number.isFinite(plain) ? plain : null;
}

// =========================================================================
// STUDY PERFORMANCE ANALYSER (475)
// =========================================================================

export interface QuizAttemptRecord {
  id: string;
  subject: string;
  score: number;
  maxScore: number;
  missedTopics?: string[];
  timestamp: number;
}

export interface StudySessionLog {
  id: string;
  subject: string;
  durationMinutes: number;
  timestamp: number;
}

export function analyzeStudyPerformance(
  attempts: QuizAttemptRecord[],
  sessions: StudySessionLog[]
): {
  totalStudyMinutes: number;
  totalAttempts: number;
  overallAccuracyPct: number;
  bySubject: Array<{subject: string; attempts: number; avgAccuracyPct: number; studyMinutes: number}>;
  recurringWeakTopics: Array<{topic: string; missCount: number}>;
} {
  let totalScore = 0;
  let totalMax = 0;
  const subMap = new Map<string, {attempts: number; score: number; max: number; mins: number}>();
  const missMap = new Map<string, number>();

  for (const a of attempts) {
    const subj = a.subject.trim() || 'General';
    totalScore += a.score;
    totalMax += a.maxScore;
    const cur = subMap.get(subj) || {attempts: 0, score: 0, max: 0, mins: 0};
    cur.attempts += 1;
    cur.score += a.score;
    cur.max += a.maxScore;
    subMap.set(subj, cur);
    for (const topic of a.missedTopics || []) {
      const clean = topic.trim();
      if (clean) missMap.set(clean, (missMap.get(clean) || 0) + 1);
    }
  }

  let totalStudyMinutes = 0;
  for (const s of sessions) {
    const subj = s.subject.trim() || 'General';
    totalStudyMinutes += Math.max(0, s.durationMinutes);
    const cur = subMap.get(subj) || {attempts: 0, score: 0, max: 0, mins: 0};
    cur.mins += Math.max(0, s.durationMinutes);
    subMap.set(subj, cur);
  }

  const bySubject = Array.from(subMap.entries()).map(([subject, d]) => ({
    subject,
    attempts: d.attempts,
    avgAccuracyPct: d.max > 0 ? Number(((d.score / d.max) * 100).toFixed(1)) : 0,
    studyMinutes: d.mins,
  }));

  const recurringWeakTopics = Array.from(missMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([topic, missCount]) => ({topic, missCount}));

  return {
    totalStudyMinutes,
    totalAttempts: attempts.length,
    overallAccuracyPct: totalMax > 0 ? Number(((totalScore / totalMax) * 100).toFixed(1)) : 0,
    bySubject,
    recurringWeakTopics,
  };
}

export function formatMolarMassQuick(formula: string): number | null {
  try {
    const counts = parseChemicalFormula(formula);
    let total = 0;
    for (const [sym, cnt] of Object.entries(counts)) {
      total += ELEMENT_BY_SYMBOL[sym][3] * cnt;
    }
    return Number(total.toFixed(4));
  } catch {
    return null;
  }
}
