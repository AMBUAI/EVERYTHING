import Decimal from 'decimal.js';

export type ConcUnit = 'M' | 'mM' | 'uM' | 'mg/mL' | 'ug/mL' | '% w/v';
export type VolUnit = 'L' | 'mL' | 'uL';

const VOL_TO_LITRES: Record<VolUnit, number> = {
  L: 1,
  mL: 1e-3,
  uL: 1e-6,
};

const MOLAR_TO_M: Record<'M' | 'mM' | 'uM', number> = {
  M: 1,
  mM: 1e-3,
  uM: 1e-6,
};

export interface ReagentPrepMassInput {
  targetConc: number;
  targetConcUnit: 'M' | 'mM' | 'uM';
  finalVolume: number;
  volumeUnit: VolUnit;
  molecularWeightGPerMol: number;
}

export interface ReagentPrepMassResult {
  valid: boolean;
  error?: string;
  massGrams: number;
  massMilligrams: number;
  moles: number;
  formulaSummary: string;
}

export function calcReagentMassPrep(input: ReagentPrepMassInput): ReagentPrepMassResult {
  if (
    !Number.isFinite(input.targetConc) ||
    input.targetConc <= 0 ||
    !Number.isFinite(input.finalVolume) ||
    input.finalVolume <= 0 ||
    !Number.isFinite(input.molecularWeightGPerMol) ||
    input.molecularWeightGPerMol <= 0
  ) {
    return {
      valid: false,
      error: 'Target concentration, final volume, and molecular weight must all be positive finite numbers.',
      massGrams: 0,
      massMilligrams: 0,
      moles: 0,
      formulaSummary: '',
    };
  }
  const molarity = new Decimal(input.targetConc).times(MOLAR_TO_M[input.targetConcUnit]);
  const litres = new Decimal(input.finalVolume).times(VOL_TO_LITRES[input.volumeUnit]);
  const moles = molarity.times(litres);
  const grams = moles.times(input.molecularWeightGPerMol);
  const mg = grams.times(1000);
  return {
    valid: true,
    massGrams: Number(grams.toSignificantDigits(6)),
    massMilligrams: Number(mg.toSignificantDigits(6)),
    moles: Number(moles.toSignificantDigits(6)),
    formulaSummary: `mass (g) = C (mol/L) × V (L) × MW (g/mol) = ${molarity.toString()} × ${litres.toString()} × ${input.molecularWeightGPerMol}`,
  };
}

export interface ReagentDilutionInput {
  stockConc: number;
  stockUnit: 'M' | 'mM' | 'uM';
  targetConc: number;
  targetUnit: 'M' | 'mM' | 'uM';
  finalVolume: number;
  volumeUnit: VolUnit;
}

export interface ReagentDilutionResult {
  valid: boolean;
  error?: string;
  stockVolume: number;
  diluentVolume: number;
  volumeUnit: VolUnit;
  dilutionFactor: number;
  formulaSummary: string;
}

export function calcReagentDilution(input: ReagentDilutionInput): ReagentDilutionResult {
  if (
    !Number.isFinite(input.stockConc) ||
    input.stockConc <= 0 ||
    !Number.isFinite(input.targetConc) ||
    input.targetConc <= 0 ||
    !Number.isFinite(input.finalVolume) ||
    input.finalVolume <= 0
  ) {
    return {
      valid: false,
      error: 'Stock concentration, target concentration, and final volume must be greater than zero.',
      stockVolume: 0,
      diluentVolume: 0,
      volumeUnit: input.volumeUnit,
      dilutionFactor: 0,
      formulaSummary: '',
    };
  }
  const c1 = new Decimal(input.stockConc).times(MOLAR_TO_M[input.stockUnit]);
  const c2 = new Decimal(input.targetConc).times(MOLAR_TO_M[input.targetUnit]);
  if (c2.greaterThan(c1)) {
    return {
      valid: false,
      error: 'Target concentration cannot exceed stock concentration.',
      stockVolume: 0,
      diluentVolume: 0,
      volumeUnit: input.volumeUnit,
      dilutionFactor: 0,
      formulaSummary: '',
    };
  }
  const v2 = new Decimal(input.finalVolume);
  const v1 = c2.times(v2).div(c1);
  const diluent = v2.minus(v1);
  return {
    valid: true,
    stockVolume: Number(v1.toDecimalPlaces(6)),
    diluentVolume: Number(diluent.toDecimalPlaces(6)),
    volumeUnit: input.volumeUnit,
    dilutionFactor: Number(c1.div(c2).toSignificantDigits(6)),
    formulaSummary: `C₁V₁ = C₂V₂ => V₁ = (${c2.toString()} × ${v2.toString()}) / ${c1.toString()}`,
  };
}

export interface QcChartPoint {
  index: number;
  label: string;
  value: number;
  status: 'IN_LIMIT' | 'ABOVE_UCL' | 'BELOW_LCL' | 'WARN_HIGH' | 'WARN_LOW';
}

export interface QcChartAnalysis {
  valid: boolean;
  error?: string;
  count: number;
  mean: number;
  sd: number;
  outOfLimitCount: number;
  warningCount: number;
  points: QcChartPoint[];
}

export function evaluateQcControlSeries(params: {
  values: Array<{label: string; value: number}>;
  targetMean: number;
  lcl: number;
  ucl: number;
}): QcChartAnalysis {
  if (!Number.isFinite(params.lcl) || !Number.isFinite(params.ucl) || params.lcl >= params.ucl) {
    return {
      valid: false,
      error: 'Lower Control Limit (LCL) must be strictly less than Upper Control Limit (UCL).',
      count: 0,
      mean: 0,
      sd: 0,
      outOfLimitCount: 0,
      warningCount: 0,
      points: [],
    };
  }
  const clean = params.values.filter((v) => Number.isFinite(v.value));
  if (clean.length === 0) {
    return {
      valid: true,
      count: 0,
      mean: 0,
      sd: 0,
      outOfLimitCount: 0,
      warningCount: 0,
      points: [],
    };
  }
  const mean = clean.reduce((s, v) => s + v.value, 0) / clean.length;
  const variance =
    clean.length > 1
      ? clean.reduce((s, v) => s + Math.pow(v.value - mean, 2), 0) / (clean.length - 1)
      : 0;
  const sd = Math.sqrt(variance);
  const warnHi = params.targetMean + (params.ucl - params.targetMean) * (2 / 3);
  const warnLo = params.targetMean - (params.targetMean - params.lcl) * (2 / 3);

  let outOfLimitCount = 0;
  let warningCount = 0;
  const points: QcChartPoint[] = clean.map((item, idx) => {
    let status: QcChartPoint['status'] = 'IN_LIMIT';
    if (item.value > params.ucl) {
      status = 'ABOVE_UCL';
      outOfLimitCount++;
    } else if (item.value < params.lcl) {
      status = 'BELOW_LCL';
      outOfLimitCount++;
    } else if (item.value > warnHi) {
      status = 'WARN_HIGH';
      warningCount++;
    } else if (item.value < warnLo) {
      status = 'WARN_LOW';
      warningCount++;
    }
    return {index: idx + 1, label: item.label || `Run #${idx + 1}`, value: item.value, status};
  });

  return {
    valid: true,
    count: clean.length,
    mean: Number(mean.toFixed(4)),
    sd: Number(sd.toFixed(4)),
    outOfLimitCount,
    warningCount,
    points,
  };
}

export interface LabUnitFactorDef {
  id: string;
  label: string;
  fromUnit: string;
  toUnit: string;
  factor: number; // converted = original * factor
  basisNote: string;
}

export const VERIFIED_LAB_UNIT_CONVERSIONS: LabUnitFactorDef[] = [
  {id: 'glu_mgdl_mmol', label: 'Glucose: mg/dL → mmol/L', fromUnit: 'mg/dL', toUnit: 'mmol/L', factor: 0.0555, basisNote: 'MW 180.16 g/mol (× 0.0555)'},
  {id: 'glu_mmol_mgdl', label: 'Glucose: mmol/L → mg/dL', fromUnit: 'mmol/L', toUnit: 'mg/dL', factor: 18.016, basisNote: 'MW 180.16 g/mol (× 18.016)'},
  {id: 'chol_mgdl_mmol', label: 'Cholesterol: mg/dL → mmol/L', fromUnit: 'mg/dL', toUnit: 'mmol/L', factor: 0.02586, basisNote: 'MW 386.65 g/mol (× 0.02586)'},
  {id: 'chol_mmol_mgdl', label: 'Cholesterol: mmol/L → mg/dL', fromUnit: 'mmol/L', toUnit: 'mg/dL', factor: 38.67, basisNote: 'MW 386.65 g/mol (× 38.67)'},
  {id: 'creat_mgdl_umol', label: 'Creatinine: mg/dL → µmol/L', fromUnit: 'mg/dL', toUnit: 'µmol/L', factor: 88.4, basisNote: 'MW 113.12 g/mol (× 88.4)'},
  {id: 'creat_umol_mgdl', label: 'Creatinine: µmol/L → mg/dL', fromUnit: 'µmol/L', toUnit: 'mg/dL', factor: 0.01131, basisNote: 'MW 113.12 g/mol (× 0.01131)'},
  {id: 'urea_mgdl_mmol', label: 'Urea Nitrogen (BUN): mg/dL → mmol/L', fromUnit: 'mg/dL', toUnit: 'mmol/L', factor: 0.357, basisNote: 'Nitrogen MW 28.014 g/mol (× 0.357)'},
  {id: 'ca_mgdl_mmol', label: 'Calcium: mg/dL → mmol/L', fromUnit: 'mg/dL', toUnit: 'mmol/L', factor: 0.2495, basisNote: 'Atomic weight 40.08 g/mol (× 0.2495)'},
  {id: 'mg_l_ug_ml', label: 'Concentration: mg/L → µg/mL (ppm)', fromUnit: 'mg/L', toUnit: 'µg/mL', factor: 1, basisNote: 'Exact SI mass/volume identity (1:1)'},
  {id: 'g_dl_g_l', label: 'Haemoglobin / Protein: g/dL → g/L', fromUnit: 'g/dL', toUnit: 'g/L', factor: 10, basisNote: 'Exact SI volume scaling (1 dL = 0.1 L)'},
  {id: 'g_l_g_dl', label: 'Haemoglobin / Protein: g/L → g/dL', fromUnit: 'g/L', toUnit: 'g/dL', factor: 0.1, basisNote: 'Exact SI volume scaling (× 0.1)'},
];

export function convertLabResultValue(value: number, conversionId: string, customFactor?: number): {
  valid: boolean;
  error?: string;
  originalValue: number;
  fromUnit: string;
  convertedValue: number;
  toUnit: string;
  basisNote: string;
} {
  if (!Number.isFinite(value)) {
    return {valid: false, error: 'Measured result value must be finite.', originalValue: 0, fromUnit: '', convertedValue: 0, toUnit: '', basisNote: ''};
  }
  if (conversionId === 'custom') {
    if (!Number.isFinite(customFactor) || Number(customFactor) <= 0) {
      return {valid: false, error: 'Custom conversion factor must be positive.', originalValue: value, fromUnit: 'Orig', convertedValue: 0, toUnit: 'Target', basisNote: ''};
    }
    const res = new Decimal(value).times(Number(customFactor));
    return {
      valid: true,
      originalValue: value,
      fromUnit: 'Original Unit',
      convertedValue: Number(res.toSignificantDigits(6)),
      toUnit: 'Target Unit',
      basisNote: `User-supplied custom factor × ${customFactor}`,
    };
  }
  const def = VERIFIED_LAB_UNIT_CONVERSIONS.find((c) => c.id === conversionId);
  if (!def) {
    return {valid: false, error: 'Unsupported conversion factor selected.', originalValue: value, fromUnit: '', convertedValue: 0, toUnit: '', basisNote: ''};
  }
  const converted = new Decimal(value).times(def.factor);
  return {
    valid: true,
    originalValue: value,
    fromUnit: def.fromUnit,
    convertedValue: Number(converted.toSignificantDigits(6)),
    toUnit: def.toUnit,
    basisNote: def.basisNote,
  };
}

export function addDaysYmd(startYmd: string, days: number): string {
  const dt = new Date(`${startYmd}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return startYmd;
  dt.setUTCDate(dt.getUTCDate() + Math.round(days));
  return dt.toISOString().slice(0, 10);
}

export async function verifyAuditHashChain(
  events: Array<{id: string; timestamp: string; action: string; summary: string; prevHash: string; entryHash: string}>,
  shaFn: (s: string) => Promise<string>
): Promise<{valid: boolean; brokenIndex: number | null; checkedCount: number}> {
  const sorted = [...events].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  let expectedPrev = 'GENESIS';
  for (let i = 0; i < sorted.length; i++) {
    const ev = sorted[i];
    if (ev.prevHash !== expectedPrev) {
      return {valid: false, brokenIndex: i, checkedCount: i + 1};
    }
    const recomputed = await shaFn(`${ev.prevHash}|${ev.timestamp}|${ev.action}|${ev.summary}`);
    if (recomputed !== ev.entryHash) {
      return {valid: false, brokenIndex: i, checkedCount: i + 1};
    }
    expectedPrev = ev.entryHash;
  }
  return {valid: true, brokenIndex: null, checkedCount: sorted.length};
}
