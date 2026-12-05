// Pure TypeScript Engines for Batch 08 Science & Engineering (#726-#750)
import {safeEvalMath} from '../../utils/toolHelpers';

// #726 Ohm's Law Solver (solve 3rd from any 2 positive inputs)
export function solveOhmsLaw(inputs: {v?: number | null; i?: number | null; r?: number | null}):
  | {ok: true; v: number; i: number; r: number; powerW: number; steps: string[]}
  | {ok: false; error: string} {
  const hasV = inputs.v !== null && inputs.v !== undefined && Number.isFinite(inputs.v);
  const hasI = inputs.i !== null && inputs.i !== undefined && Number.isFinite(inputs.i);
  const hasR = inputs.r !== null && inputs.r !== undefined && Number.isFinite(inputs.r);
  const count = Number(hasV) + Number(hasI) + Number(hasR);
  if (count !== 2) return {ok: false, error: 'Provide exactly two known quantities and leave the unknown empty.'};

  if (hasV && hasI) {
    const v = inputs.v!, i = inputs.i!;
    if (i === 0) return {ok: false, error: 'Current I cannot be zero when solving R = V / I.'};
    if (v < 0 || i < 0) return {ok: false, error: 'Enter non-negative voltage and current magnitudes.'};
    const r = v / i;
    return {ok: true, v, i, r, powerW: v * i, steps: [`R = V / I = ${v} V / ${i} A = ${r.toPrecision(6)} Ω`, `P = V × I = ${(v * i).toPrecision(6)} W`]};
  }
  if (hasV && hasR) {
    const v = inputs.v!, r = inputs.r!;
    if (r <= 0) return {ok: false, error: 'Resistance R must be > 0 Ω.'};
    if (v < 0) return {ok: false, error: 'Voltage magnitude must be non-negative.'};
    const i = v / r;
    return {ok: true, v, i, r, powerW: v * i, steps: [`I = V / R = ${v} V / ${r} Ω = ${i.toPrecision(6)} A`, `P = V² / R = ${(v * i).toPrecision(6)} W`]};
  }
  const i = inputs.i!, r = inputs.r!;
  if (i < 0 || r <= 0) return {ok: false, error: 'Current must be ≥ 0 and resistance > 0.'};
  const v = i * r;
  return {ok: true, v, i, r, powerW: v * i, steps: [`V = I × R = ${i} A × ${r} Ω = ${v.toPrecision(6)} V`, `P = I² × R = ${(v * i).toPrecision(6)} W`]};
}

// #727 Electrical Power Calculator
export function calcElectricalPower(
  mode: 'vi' | 'vr' | 'ir',
  a: number,
  b: number
): {ok: true; watts: number; milliwatts: number; kilowatts: number; megawatts: number; formula: string} | {ok: false; error: string} {
  if (!Number.isFinite(a) || !Number.isFinite(b) || a < 0 || b < 0) {
    return {ok: false, error: 'Enter valid non-negative numbers.'};
  }
  if (mode === 'vi') {
    const w = a * b;
    return {ok: true, watts: w, milliwatts: w * 1e3, kilowatts: w / 1e3, megawatts: w / 1e6, formula: `P = V × I = ${a} × ${b}`};
  }
  if (mode === 'vr') {
    if (b <= 0) return {ok: false, error: 'Resistance R must be > 0.'};
    const w = (a * a) / b;
    return {ok: true, watts: w, milliwatts: w * 1e3, kilowatts: w / 1e3, megawatts: w / 1e6, formula: `P = V² / R = ${a}² / ${b}`};
  }
  const w = a * a * b;
  return {ok: true, watts: w, milliwatts: w * 1e3, kilowatts: w / 1e3, megawatts: w / 1e6, formula: `P = I² × R = ${a}² × ${b}`};
}

// #728 Resistor Colour Code Decoder + Reverse Lookup
export interface ResistorColorDef {
  id: string;
  name: string;
  hex: string;
  digit: number | null;
  mult: number | null;
  tolPct: number | null;
  tempcoPpm: number | null;
}

export const RESISTOR_COLOR_DEFS: ResistorColorDef[] = [
  {id: 'black', name: 'Black', hex: '#111827', digit: 0, mult: 1, tolPct: null, tempcoPpm: 250},
  {id: 'brown', name: 'Brown', hex: '#78350f', digit: 1, mult: 10, tolPct: 1, tempcoPpm: 100},
  {id: 'red', name: 'Red', hex: '#dc2626', digit: 2, mult: 100, tolPct: 2, tempcoPpm: 50},
  {id: 'orange', name: 'Orange', hex: '#ea580c', digit: 3, mult: 1000, tolPct: null, tempcoPpm: 15},
  {id: 'yellow', name: 'Yellow', hex: '#eab308', digit: 4, mult: 10000, tolPct: null, tempcoPpm: 25},
  {id: 'green', name: 'Green', hex: '#16a34a', digit: 5, mult: 100000, tolPct: 0.5, tempcoPpm: 20},
  {id: 'blue', name: 'Blue', hex: '#2563eb', digit: 6, mult: 1000000, tolPct: 0.25, tempcoPpm: 10},
  {id: 'violet', name: 'Violet', hex: '#7c3aed', digit: 7, mult: 10000000, tolPct: 0.1, tempcoPpm: 5},
  {id: 'grey', name: 'Grey', hex: '#64748b', digit: 8, mult: 100000000, tolPct: 0.05, tempcoPpm: 1},
  {id: 'white', name: 'White', hex: '#f8fafc', digit: 9, mult: 1000000000, tolPct: null, tempcoPpm: null},
  {id: 'gold', name: 'Gold', hex: '#d97706', digit: null, mult: 0.1, tolPct: 5, tempcoPpm: null},
  {id: 'silver', name: 'Silver', hex: '#cbd5e1', digit: null, mult: 0.01, tolPct: 10, tempcoPpm: null},
];

export function formatOhms(ohms: number): string {
  if (!Number.isFinite(ohms)) return 'Invalid';
  if (ohms >= 1e9) return `${Number((ohms / 1e9).toPrecision(5))} GΩ`;
  if (ohms >= 1e6) return `${Number((ohms / 1e6).toPrecision(5))} MΩ`;
  if (ohms >= 1e3) return `${Number((ohms / 1e3).toPrecision(5))} kΩ`;
  return `${Number(ohms.toPrecision(5))} Ω`;
}

export function decodeResistorBands(params: {
  bands: 4 | 5 | 6;
  b1: string;
  b2: string;
  b3?: string;
  mult: string;
  tol: string;
  tempco?: string;
}): {ok: true; ohms: number; formatted: string; tolPct: number; minOhms: number; maxOhms: number; tempcoPpm: number | null} | {ok: false; error: string} {
  const byId = (id?: string) => RESISTOR_COLOR_DEFS.find((c) => c.id === id);
  const c1 = byId(params.b1), c2 = byId(params.b2), c3 = byId(params.b3);
  const cm = byId(params.mult), ct = byId(params.tol), ck = byId(params.tempco);

  if (!c1 || c1.digit === null || !c2 || c2.digit === null) return {ok: false, error: 'Select valid digit bands.'};
  if (params.bands >= 5 && (!c3 || c3.digit === null)) return {ok: false, error: 'Select valid 3rd digit band.'};
  if (!cm || cm.mult === null) return {ok: false, error: 'Select valid multiplier band.'};
  if (!ct || ct.tolPct === null) return {ok: false, error: 'Select valid tolerance band.'};

  const sig = params.bands === 4 ? c1.digit * 10 + c2.digit : c1.digit * 100 + c2.digit * 10 + (c3?.digit ?? 0);
  const ohms = sig * cm.mult;
  const tolPct = ct.tolPct;
  return {
    ok: true,
    ohms,
    formatted: formatOhms(ohms),
    tolPct,
    minOhms: ohms * (1 - tolPct / 100),
    maxOhms: ohms * (1 + tolPct / 100),
    tempcoPpm: params.bands === 6 ? (ck?.tempcoPpm ?? null) : null,
  };
}

export function encodeOhmsToResistorBands(
  ohms: number,
  bands: 4 | 5 | 6,
  tolPct = 5,
  tempcoPpm = 100
): {ok: true; bandIds: string[]; bandNames: string[]; exactMatch: boolean; representedOhms: number} | {ok: false; error: string} {
  if (!Number.isFinite(ohms) || ohms <= 0) return {ok: false, error: 'Resistance must be greater than 0 Ω.'};
  const tolBand = RESISTOR_COLOR_DEFS.find((c) => c.tolPct === tolPct) || RESISTOR_COLOR_DEFS.find((c) => c.id === 'gold')!;
  const tempBand = RESISTOR_COLOR_DEFS.find((c) => c.tempcoPpm === tempcoPpm) || RESISTOR_COLOR_DEFS.find((c) => c.id === 'brown')!;

  const sigCount = bands === 4 ? 2 : 3;
  const minSig = sigCount === 2 ? 10 : 100;
  const maxSig = sigCount === 2 ? 99 : 999;

  const multCandidates = RESISTOR_COLOR_DEFS.filter((c) => c.mult !== null).sort((a, b) => a.mult! - b.mult!);
  let best: {d1: number; d2: number; d3: number; multBand: ResistorColorDef; err: number; rep: number} | null = null;

  for (const mBand of multCandidates) {
    const rawSig = Math.round(ohms / mBand.mult!);
    if (rawSig >= minSig && rawSig <= maxSig) {
      const rep = rawSig * mBand.mult!;
      const err = Math.abs(rep - ohms);
      const digits = String(rawSig).split('').map(Number);
      if (!best || err < best.err) {
        best = {
          d1: digits[0],
          d2: digits[1],
          d3: digits[2] ?? 0,
          multBand: mBand,
          err,
          rep,
        };
      }
    }
  }

  if (!best) return {ok: false, error: `Value ${formatOhms(ohms)} is outside standard ${bands}-band resistor range.`};
  const digitColor = (d: number) => RESISTOR_COLOR_DEFS.find((c) => c.digit === d)!;
  const list = bands === 4
    ? [digitColor(best.d1), digitColor(best.d2), best.multBand, tolBand]
    : bands === 5
      ? [digitColor(best.d1), digitColor(best.d2), digitColor(best.d3), best.multBand, tolBand]
      : [digitColor(best.d1), digitColor(best.d2), digitColor(best.d3), best.multBand, tolBand, tempBand];

  return {
    ok: true,
    bandIds: list.map((c) => c.id),
    bandNames: list.map((c) => c.name),
    exactMatch: Math.abs(best.rep - ohms) < 1e-9,
    representedOhms: best.rep,
  };
}

// #729 Mixed Resistor Network Parser & Evaluator: supports series(R1+R2) & parallel(R1||R2)
export function evaluateResistorNetworkExpression(expr: string):
  | {ok: true; totalOhms: number; steps: string[]}
  | {ok: false; error: string} {
  const clean = expr.trim();
  if (!clean) return {ok: false, error: 'Enter a resistor network expression (e.g. "100 + (200 || 200)").'};

  // Tokenize numbers (with optional k/M suffix) + + || ( )
  const tokens: string[] = [];
  let i = 0;
  while (i < clean.length) {
    const ch = clean[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (clean.slice(i, i + 2) === '||') { tokens.push('||'); i += 2; continue; }
    if ('+()'.includes(ch)) { tokens.push(ch); i++; continue; }
    if (/[0-9.]/.test(ch)) {
      let num = ch;
      i++;
      while (i < clean.length && /[0-9.]/.test(clean[i])) num += clean[i++];
      if (i < clean.length && (clean[i] === 'k' || clean[i] === 'K')) {
        tokens.push(String(Number(num) * 1e3));
        i++;
      } else if (i < clean.length && clean[i] === 'M') {
        tokens.push(String(Number(num) * 1e6));
        i++;
      } else {
        tokens.push(num);
      }
      continue;
    }
    return {ok: false, error: `Invalid character "${ch}". Use resistor values (optionally k or M), "+", "||", and parentheses.`};
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  const steps: string[] = [];

  const parseSeries = (): number => {
    let left = parseParallel();
    while (peek() === '+') {
      next();
      const right = parseParallel();
      const sum = left + right;
      steps.push(`Series: ${formatOhms(left)} + ${formatOhms(right)} = ${formatOhms(sum)}`);
      left = sum;
    }
    return left;
  };

  const parseParallel = (): number => {
    let left = parseAtom();
    while (peek() === '||') {
      next();
      const right = parseAtom();
      if (left <= 0 || right <= 0) throw new Error('Parallel resistors must be > 0 Ω.');
      const eq = (left * right) / (left + right);
      steps.push(`Parallel: ${formatOhms(left)} || ${formatOhms(right)} = ${formatOhms(eq)}`);
      left = eq;
    }
    return left;
  };

  const parseAtom = (): number => {
    const t = next();
    if (!t) throw new Error('Unexpected end of network expression.');
    if (t === '(') {
      const inner = parseSeries();
      if (next() !== ')') throw new Error('Missing closing parenthesis ")".');
      return inner;
    }
    const n = Number(t);
    if (!Number.isFinite(n) || n <= 0) throw new Error(`Resistor values must be positive numbers (got "${t}").`);
    return n;
  };

  try {
    const totalOhms = parseSeries();
    if (pos < tokens.length) return {ok: false, error: `Unexpected token "${tokens[pos]}".`};
    return {ok: true, totalOhms, steps};
  } catch (e) {
    return {ok: false, error: e instanceof Error ? e.message : 'Invalid resistor network expression.'};
  }
}

// #730 Capacitor Code Decoder (rejects ambiguous markings)
const CAP_TOL_LETTERS: Record<string, string> = {
  B: '±0.1 pF', C: '±0.25 pF', D: '±0.5 pF', F: '±1%', G: '±2%', J: '±5%', K: '±10%', M: '±20%', Z: '+80% / -20%',
};

export function decodeCapacitorCode(raw: string):
  | {ok: true; pF: number; nF: number; uF: number; tolerance: string; note: string}
  | {ok: false; error: string} {
  const s = raw.trim().toUpperCase();
  if (!s) return {ok: false, error: 'Enter a 3-digit EIA capacitor code (e.g. 104, 473K, 222J, 4R7).'};

  const rMatch = s.match(/^(\d+)R(\d+)([A-Z])?$/);
  if (rMatch) {
    const pF = Number(`${rMatch[1]}.${rMatch[2]}`);
    const tol = rMatch[3] ? CAP_TOL_LETTERS[rMatch[3]] || `Unknown tolerance (${rMatch[3]})` : 'Not specified';
    return {ok: true, pF, nF: pF / 1e3, uF: pF / 1e6, tolerance: tol, note: 'R denotes decimal point in picofarads (pF).'};
  }

  const m = s.match(/^(\d{2})(\d)([A-Z])?$/);
  if (!m) {
    return {
      ok: false,
      error: `Ambiguous or unsupported marking "${s}". Enter standard 3-digit EIA code (e.g. 104, 473K) or picofarad R-notation (e.g. 4R7) — single/2-digit ceramic codes or color stripes are not guessed.`,
    };
  }
  const base = Number(m[1]);
  const multExp = Number(m[2]);
  if (multExp === 8 || multExp === 9) {
    const pF = base * (multExp === 8 ? 0.01 : 0.1);
    const tol = m[3] ? CAP_TOL_LETTERS[m[3]] || `Code "${m[3]}" (verify datasheet)` : 'Not specified';
    return {ok: true, pF, nF: pF / 1e3, uF: pF / 1e6, tolerance: tol, note: `Special EIA multiplier ${multExp} (×${multExp === 8 ? 0.01 : 0.1} pF).`};
  }
  const pF = base * Math.pow(10, multExp);
  const tol = m[3] ? CAP_TOL_LETTERS[m[3]] || `Code "${m[3]}" (verify datasheet)` : 'Not specified';
  return {
    ok: true,
    pF,
    nF: pF / 1e3,
    uF: pF / 1e6,
    tolerance: tol,
    note: `${base} × 10^${multExp} pF`,
  };
}

// #731 Series/Parallel Circuit Solver
export interface CircuitComponentItem {
  id: string;
  label: string;
  ohms: number;
}

export function solveSimpleCircuit(
  topology: 'series' | 'parallel',
  supplyVoltage: number,
  components: CircuitComponentItem[]
): {
  ok: true;
  totalOhms: number;
  totalCurrentA: number;
  totalPowerW: number;
  breakdown: Array<{id: string; label: string; ohms: number; voltageV: number; currentA: number; powerW: number}>;
} | {ok: false; error: string} {
  if (!Number.isFinite(supplyVoltage) || supplyVoltage < 0) return {ok: false, error: 'Supply voltage must be ≥ 0 V.'};
  if (components.length === 0) return {ok: false, error: 'Add at least one resistor.'};
  for (const c of components) {
    if (!Number.isFinite(c.ohms) || c.ohms <= 0) return {ok: false, error: `Resistance for "${c.label}" must be > 0 Ω.`};
  }

  if (topology === 'series') {
    const totalOhms = components.reduce((s, c) => s + c.ohms, 0);
    const totalCurrentA = supplyVoltage / totalOhms;
    const totalPowerW = supplyVoltage * totalCurrentA;
    const breakdown = components.map((c) => {
      const v = totalCurrentA * c.ohms;
      return {id: c.id, label: c.label, ohms: c.ohms, voltageV: v, currentA: totalCurrentA, powerW: v * totalCurrentA};
    });
    return {ok: true, totalOhms, totalCurrentA, totalPowerW, breakdown};
  }

  const invSum = components.reduce((s, c) => s + 1 / c.ohms, 0);
  const totalOhms = 1 / invSum;
  const totalCurrentA = supplyVoltage / totalOhms;
  const totalPowerW = supplyVoltage * totalCurrentA;
  const breakdown = components.map((c) => {
    const i = supplyVoltage / c.ohms;
    return {id: c.id, label: c.label, ohms: c.ohms, voltageV: supplyVoltage, currentA: i, powerW: supplyVoltage * i};
  });
  return {ok: true, totalOhms, totalCurrentA, totalPowerW, breakdown};
}

// #732 Voltage Divider (unloaded & loaded separate)
export function calcVoltageDivider(vin: number, r1: number, r2: number, rLoad?: number | null):
  | {ok: true; voutUnloaded: number; voutLoaded: number | null; rParallelOhms: number | null; currentUnloadedA: number}
  | {ok: false; error: string} {
  if (!Number.isFinite(vin) || r1 <= 0 || r2 <= 0) return {ok: false, error: 'Enter valid Vin and positive R1, R2 values.'};
  const voutUnloaded = vin * (r2 / (r1 + r2));
  const currentUnloadedA = vin / (r1 + r2);
  if (rLoad !== null && rLoad !== undefined && Number.isFinite(rLoad) && rLoad > 0) {
    const rPar = (r2 * rLoad) / (r2 + rLoad);
    const voutLoaded = vin * (rPar / (r1 + rPar));
    return {ok: true, voutUnloaded, voutLoaded, rParallelOhms: rPar, currentUnloadedA};
  }
  return {ok: true, voutUnloaded, voutLoaded: null, rParallelOhms: null, currentUnloadedA};
}

// #733 Battery Runtime Estimator & #734 Battery Capacity Converter
export function estimateBatteryRuntime(params: {
  capacityVal: number;
  capacityUnit: 'mAh' | 'Ah' | 'Wh';
  batteryVoltageV: number;
  loadVal: number;
  loadUnit: 'mA' | 'A' | 'W';
  efficiencyPct: number;
}): {ok: true; hours: number; energyWh: number; loadWatts: number} | {ok: false; error: string} {
  const {capacityVal, capacityUnit, batteryVoltageV, loadVal, loadUnit, efficiencyPct} = params;
  if (capacityVal <= 0 || loadVal <= 0 || efficiencyPct <= 0 || efficiencyPct > 100) {
    return {ok: false, error: 'Capacity, load, and efficiency (1–100%) must be positive.'};
  }
  if ((capacityUnit !== 'Wh' || loadUnit !== 'W') && batteryVoltageV <= 0) {
    return {ok: false, error: 'Battery nominal voltage (> 0 V) is required when converting mAh/Ah or current load.'};
  }
  const energyWh =
    capacityUnit === 'Wh' ? capacityVal : capacityUnit === 'Ah' ? capacityVal * batteryVoltageV : (capacityVal / 1000) * batteryVoltageV;
  const loadWatts =
    loadUnit === 'W' ? loadVal : loadUnit === 'A' ? loadVal * batteryVoltageV : (loadVal / 1000) * batteryVoltageV;
  const hours = (energyWh * (efficiencyPct / 100)) / loadWatts;
  return {ok: true, hours, energyWh, loadWatts};
}

export function convertBatteryCapacity(val: number, unit: 'mAh' | 'Ah' | 'Wh' | 'kWh', voltageV: number):
  | {ok: true; mAh: number; Ah: number; Wh: number; kWh: number}
  | {ok: false; error: string} {
  if (!Number.isFinite(val) || val < 0) return {ok: false, error: 'Capacity must be ≥ 0.'};
  if (!Number.isFinite(voltageV) || voltageV <= 0) return {ok: false, error: 'Nominal battery voltage (> 0 V) is required for charge ↔ energy conversion.'};
  const Wh =
    unit === 'Wh' ? val : unit === 'kWh' ? val * 1000 : unit === 'Ah' ? val * voltageV : (val / 1000) * voltageV;
  const Ah = Wh / voltageV;
  return {ok: true, mAh: Ah * 1000, Ah, Wh, kWh: Wh / 1000};
}

// #735 Transformer Turns Ratio
export function calcTransformerRatio(vp: number, np: number, ns: number):
  | {ok: true; vs: number; turnsRatio: number; idealCurrentRatioIpOverIs: number; mode: 'Step-Down' | 'Step-Up' | 'Isolation'}
  | {ok: false; error: string} {
  if (vp < 0 || np <= 0 || ns <= 0) return {ok: false, error: 'Enter non-negative Vp and positive primary/secondary turns.'};
  const vs = vp * (ns / np);
  const turnsRatio = np / ns;
  const mode = ns < np ? 'Step-Down' : ns > np ? 'Step-Up' : 'Isolation';
  return {ok: true, vs, turnsRatio, idealCurrentRatioIpOverIs: ns / np, mode};
}

// #736 & #737 Wave & Sound Calculators
export function solveWaveEquation(params: {wavelengthM?: number | null; freqHz?: number | null; speedMs?: number | null}):
  | {ok: true; wavelengthM: number; freqHz: number; speedMs: number; periodS: number}
  | {ok: false; error: string} {
  const hasL = params.wavelengthM !== null && params.wavelengthM !== undefined && Number.isFinite(params.wavelengthM);
  const hasF = params.freqHz !== null && params.freqHz !== undefined && Number.isFinite(params.freqHz);
  const hasV = params.speedMs !== null && params.speedMs !== undefined && Number.isFinite(params.speedMs);
  if (Number(hasL) + Number(hasF) + Number(hasV) !== 2) {
    return {ok: false, error: 'Provide exactly two of wavelength (λ), frequency (f), and wave speed (v).'};
  }
  let wavelengthM = params.wavelengthM ?? 0;
  let freqHz = params.freqHz ?? 0;
  let speedMs = params.speedMs ?? 0;
  if (hasV && hasF) {
    if (freqHz <= 0 || speedMs <= 0) return {ok: false, error: 'Speed and frequency must be > 0.'};
    wavelengthM = speedMs / freqHz;
  } else if (hasV && hasL) {
    if (wavelengthM <= 0 || speedMs <= 0) return {ok: false, error: 'Speed and wavelength must be > 0.'};
    freqHz = speedMs / wavelengthM;
  } else {
    if (wavelengthM <= 0 || freqHz <= 0) return {ok: false, error: 'Wavelength and frequency must be > 0.'};
    speedMs = freqHz * wavelengthM;
  }
  return {ok: true, wavelengthM, freqHz, speedMs, periodS: 1 / freqHz};
}

export function calcSoundSpeedInDryAir(tempC: number): number {
  return 331.3 + 0.606 * tempC;
}

// #743 Projectile Motion with trajectory samples
export interface ProjectileResult {
  rangeM: number;
  maxHeightM: number;
  flightTimeS: number;
  vx: number;
  vy0: number;
  samples: Array<{t: number; x: number; y: number}>;
}

export function calcProjectileTrajectory(v0: number, angleDeg: number, h0 = 0, g = 9.80665):
  | {ok: true; result: ProjectileResult}
  | {ok: false; error: string} {
  if (v0 < 0 || h0 < 0 || g <= 0 || angleDeg < 0 || angleDeg > 90) {
    return {ok: false, error: 'Requires v0 ≥ 0, h0 ≥ 0, g > 0, and 0° ≤ angle ≤ 90°.'};
  }
  const rad = (angleDeg * Math.PI) / 180;
  const vx = v0 * Math.cos(rad);
  const vy0 = v0 * Math.sin(rad);
  const disc = vy0 * vy0 + 2 * g * h0;
  const flightTimeS = (vy0 + Math.sqrt(disc)) / g;
  const rangeM = vx * flightTimeS;
  const tPeak = vy0 / g;
  const maxHeightM = h0 + vy0 * tPeak - 0.5 * g * tPeak * tPeak;
  const steps = 40;
  const samples: Array<{t: number; x: number; y: number}> = [];
  for (let k = 0; k <= steps; k++) {
    const t = (flightTimeS * k) / steps;
    const x = vx * t;
    const y = Math.max(0, h0 + vy0 * t - 0.5 * g * t * t);
    samples.push({t, x, y});
  }
  return {ok: true, result: {rangeM, maxHeightM, flightTimeS, vx, vy0, samples}};
}

// #746 Compound Gear Ratio
export function calcCompoundGearTrain(
  stages: Array<{driverTeeth: number; drivenTeeth: number}>,
  inputRpm: number
): {ok: true; totalRatio: number; outputRpm: number; stageRatios: number[]} | {ok: false; error: string} {
  if (stages.length === 0) return {ok: false, error: 'Add at least one gear pair.'};
  const stageRatios: number[] = [];
  let totalRatio = 1;
  for (const st of stages) {
    if (st.driverTeeth <= 0 || st.drivenTeeth <= 0) {
      return {ok: false, error: 'Gear tooth counts must be positive.'};
    }
    const r = st.drivenTeeth / st.driverTeeth;
    stageRatios.push(r);
    totalRatio *= r;
  }
  return {ok: true, totalRatio, outputRpm: inputRpm / totalRatio, stageRatios};
}

// #748 Simply Supported Beam Load Reference
export function calcSimplySupportedBeam(params: {
  loadType: 'center_point' | 'offset_point' | 'udl';
  spanL: number;
  loadMag: number; // N for point load, N/m for UDL
  offsetA?: number; // distance from left support for offset_point
}): {ok: true; r1N: number; r2N: number; maxMomentNm: number; formula: string} | {ok: false; error: string} {
  const {loadType, spanL, loadMag, offsetA} = params;
  if (spanL <= 0 || loadMag < 0) return {ok: false, error: 'Span L must be > 0 and load ≥ 0.'};
  if (loadType === 'center_point') {
    const r = loadMag / 2;
    const m = (loadMag * spanL) / 4;
    return {ok: true, r1N: r, r2N: r, maxMomentNm: m, formula: 'R1 = R2 = P/2, Mmax = P·L/4'};
  }
  if (loadType === 'offset_point') {
    const a = offsetA ?? spanL / 2;
    if (a < 0 || a > spanL) return {ok: false, error: 'Load offset a must be between 0 and L.'};
    const b = spanL - a;
    const r1N = (loadMag * b) / spanL;
    const r2N = (loadMag * a) / spanL;
    const maxMomentNm = (loadMag * a * b) / spanL;
    return {ok: true, r1N, r2N, maxMomentNm, formula: 'R1 = P·b/L, R2 = P·a/L, Mmax = P·a·b/L'};
  }
  const totalW = loadMag * spanL;
  const r = totalW / 2;
  const maxMomentNm = (loadMag * spanL * spanL) / 8;
  return {ok: true, r1N: r, r2N: r, maxMomentNm, formula: 'R1 = R2 = w·L/2, Mmax = w·L²/8'};
}

// #749 Stress & Strain
export function calcStressStrain(forceN: number, areaM2: number, deltaLM: number, originalLM: number):
  | {ok: true; stressPa: number; strain: number; youngsModulusPa: number | null}
  | {ok: false; error: string} {
  if (areaM2 <= 0 || originalLM <= 0) return {ok: false, error: 'Cross-sectional area and original length must be > 0.'};
  const stressPa = forceN / areaM2;
  const strain = deltaLM / originalLM;
  const youngsModulusPa = Math.abs(strain) > 1e-15 ? stressPa / strain : null;
  return {ok: true, stressPa, strain, youngsModulusPa};
}

// #750 Safe Graph Plotter Sampler (strictly uses recursive-descent safeEvalMath — ZERO eval/Function)
export interface PlotPoint {
  x: number;
  y: number | null;
}

export function sampleSafeMathFunction(
  expr: string,
  xMin: number,
  xMax: number,
  samplesCount = 240,
  degMode = false
): {ok: true; points: PlotPoint[]} | {ok: false; error: string} {
  if (!Number.isFinite(xMin) || !Number.isFinite(xMax) || xMax <= xMin) {
    return {ok: false, error: 'xMax must be strictly greater than xMin.'};
  }
  const steps = Math.max(20, Math.min(1000, Math.round(samplesCount)));
  // Probe syntax on midpoint or xMin first so invalid identifiers/injection fail loudly
  let syntaxValidCount = 0;
  let lastSyntaxErr = '';
  const points: PlotPoint[] = [];

  for (let i = 0; i <= steps; i++) {
    const x = xMin + ((xMax - xMin) * i) / steps;
    try {
      const y = safeEvalMath(expr, x, degMode);
      syntaxValidCount++;
      points.push({x, y: Number.isFinite(y) ? y : null});
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Invalid expression';
      if (/Division by zero|domain|Square root of negative/i.test(msg)) {
        syntaxValidCount++;
        points.push({x, y: null});
      } else {
        lastSyntaxErr = msg;
      }
    }
  }

  if (syntaxValidCount === 0) {
    return {ok: false, error: lastSyntaxErr || 'Invalid mathematical expression.'};
  }
  return {ok: true, points};
}
