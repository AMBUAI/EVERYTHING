import {DIMENSIONS, type DimensionDef} from './unitTables';

export type ConvResult<T> = {ok: true; data: T} | {ok: false; error: string};

export interface UnitConversionOptions {
  machSpeedMs?: number;
  normalizeAngle?: 'none' | '0_360' | '-180_180';
}

export function speedOfSoundCelsius(tempC: number): number {
  if (!Number.isFinite(tempC) || tempC < -273.15) return 340.29;
  return 331.3 * Math.sqrt(1 + tempC / 273.15);
}

export function validateTemperatureAbsoluteZero(value: number, unitId: string): string | null {
  if (!Number.isFinite(value)) return 'Enter a valid numeric temperature.';
  const eps = -1e-9;
  const kelvin =
    unitId === 'K' ? value :
    unitId === 'C' ? value + 273.15 :
    unitId === 'F' ? (value - 32) * (5 / 9) + 273.15 :
    unitId === 'R' ? value * (5 / 9) :
    value;
  if (kelvin < eps) {
    return 'Below physical absolute zero (0 K / −273.15 °C / −459.67 °F / 0 °R).';
  }
  return null;
}

export function convertDimensionValue(
  dimKey: string,
  valueStr: string,
  fromId: string,
  toId: string,
  options: UnitConversionOptions = {}
): ConvResult<{
  input: number;
  base: number;
  output: number;
  all: Array<{id: string; label: string; symbol: string; value: number; note?: string}>;
}> {
  const dim: DimensionDef | undefined = DIMENSIONS[dimKey];
  if (!dim) return {ok: false, error: `Unknown dimension: ${dimKey}`};
  const trimmed = valueStr.trim();
  if (!trimmed) return {ok: false, error: 'Enter a number to convert.'};
  const val = Number(trimmed);
  if (!Number.isFinite(val)) return {ok: false, error: 'Invalid numeric input (check decimals or e-notation).'};

  if (dimKey === 'temperature') {
    const absErr = validateTemperatureAbsoluteZero(val, fromId);
    if (absErr) return {ok: false, error: absErr};
  }
  if (dim.positiveOnly && val <= 0) {
    return {ok: false, error: `${dim.title} requires a strictly positive value (> 0).`};
  }
  if (dim.nonNegative && val < 0) {
    return {ok: false, error: `${dim.title} cannot be negative.`};
  }
  if (dimKey === 'power' && fromId !== 'dBm' && val <= 0 && toId === 'dBm') {
    return {ok: false, error: 'Logarithmic dBm requires positive power (> 0 W).'};
  }

  const fromUnit = dim.units.find((u) => u.id === fromId);
  const toUnit = dim.units.find((u) => u.id === toId);
  if (!fromUnit || !toUnit) {
    return {ok: false, error: `Invalid unit selection for ${dim.title}.`};
  }

  const machMs = options.machSpeedMs && options.machSpeedMs > 0 ? options.machSpeedMs : 340.29;
  const unitToBase = (uId: string, v: number) => {
    if (dimKey === 'speed' && uId === 'mach') return v * machMs;
    const u = dim.units.find((x) => x.id === uId)!;
    return u.toBase(v);
  };
  const unitFromBase = (uId: string, b: number) => {
    if (dimKey === 'speed' && uId === 'mach') return b / machMs;
    const u = dim.units.find((x) => x.id === uId)!;
    return u.fromBase(b);
  };

  let base = unitToBase(fromUnit.id, val);
  if (dimKey === 'angle' && options.normalizeAngle && options.normalizeAngle !== 'none') {
    let deg = ((base % 360) + 360) % 360;
    if (options.normalizeAngle === '-180_180' && deg >= 180) deg -= 360;
    base = deg;
  }

  if (!Number.isFinite(base)) {
    return {ok: false, error: 'Conversion overflowed or produced an undefined intermediate value.'};
  }

  const output = unitFromBase(toUnit.id, base);
  if (!Number.isFinite(output)) {
    return {ok: false, error: `Cannot represent ${val} ${fromUnit.symbol} in ${toUnit.symbol}.`};
  }

  const all = dim.units.map((u) => ({
    id: u.id,
    label: u.label,
    symbol: u.symbol,
    value: unitFromBase(u.id, base),
    note: u.note,
  }));

  return {ok: true, data: {input: val, base, output, all}};
}

export interface CookingIngredient {
  id: string;
  name: string;
  gPerMl: number;
  note: string;
}

export const COOKING_INGREDIENTS: CookingIngredient[] = [
  {id: 'water', name: 'Water / Milk', gPerMl: 1.0, note: '1.00 g/mL'},
  {id: 'flour', name: 'All-Purpose Flour (sifted)', gPerMl: 120 / 236.5882365, note: '120 g/US cup'},
  {id: 'sugar', name: 'Granulated White Sugar', gPerMl: 200 / 236.5882365, note: '200 g/US cup'},
  {id: 'brownSugar', name: 'Packed Brown Sugar', gPerMl: 220 / 236.5882365, note: '220 g/US cup'},
  {id: 'butter', name: 'Butter', gPerMl: 227 / 236.5882365, note: '227 g/US cup'},
  {id: 'honey', name: 'Honey / Syrup', gPerMl: 340 / 236.5882365, note: '340 g/US cup'},
  {id: 'rice', name: 'Uncooked White Rice', gPerMl: 185 / 236.5882365, note: '185 g/US cup'},
  {id: 'oats', name: 'Rolled Oats', gPerMl: 90 / 236.5882365, note: '90 g/US cup'},
];

export type CookingUnit = 'tsp' | 'tbsp' | 'floz' | 'cup' | 'pt' | 'qt' | 'ml' | 'l' | 'g';

export function convertCookingMeasurement(
  amountStr: string,
  unit: CookingUnit,
  system: 'us' | 'metric',
  ingredientId: string | 'none'
): ConvResult<{
  ml: number;
  l: number;
  cup: number;
  tbsp: number;
  tsp: number;
  floz: number;
  pt: number;
  qt: number;
  grams: number | null;
}> {
  const n = Number(amountStr);
  if (!amountStr.trim() || !Number.isFinite(n) || n < 0) {
    return {ok: false, error: 'Enter a non-negative cooking measurement.'};
  }
  const factorsUs = {tsp: 4.92892159375, tbsp: 14.78676478125, floz: 29.5735295625, cup: 236.5882365, pt: 473.176473, qt: 946.352946};
  const factorsMetric = {tsp: 5, tbsp: 15, floz: 28.4130625, cup: 250, pt: 500, qt: 1000};
  const f = system === 'us' ? factorsUs : factorsMetric;
  const ing = ingredientId === 'none' ? null : COOKING_INGREDIENTS.find((i) => i.id === ingredientId) || null;

  let ml = 0;
  if (unit === 'g') {
    if (!ing) return {ok: false, error: 'Select an ingredient density to convert between mass (g) and volume.'};
    ml = n / ing.gPerMl;
  } else if (unit === 'ml') ml = n;
  else if (unit === 'l') ml = n * 1000;
  else ml = n * f[unit];

  return {
    ok: true,
    data: {
      ml,
      l: ml / 1000,
      cup: ml / f.cup,
      tbsp: ml / f.tbsp,
      tsp: ml / f.tsp,
      floz: ml / f.floz,
      pt: ml / f.pt,
      qt: ml / f.qt,
      grams: ing ? ml * ing.gPerMl : null,
    },
  };
}

export type TypographyUnit = 'px' | 'pt' | 'pc' | 'rem' | 'em' | 'mm' | 'cm' | 'in';

export function convertTypographyUnits(
  valStr: string,
  unit: TypographyUnit,
  rootPx: number,
  dpi: number
): ConvResult<Record<TypographyUnit, number>> {
  const v = Number(valStr);
  if (!valStr.trim() || !Number.isFinite(v)) return {ok: false, error: 'Enter a valid numeric size.'};
  if (!Number.isFinite(rootPx) || rootPx <= 0) return {ok: false, error: 'Root font size must be > 0 px.'};
  if (!Number.isFinite(dpi) || dpi <= 0) return {ok: false, error: 'DPI must be > 0.'};

  const px =
    unit === 'px' ? v :
    unit === 'rem' || unit === 'em' ? v * rootPx :
    unit === 'in' ? v * dpi :
    unit === 'pt' ? (v / 72) * dpi :
    unit === 'pc' ? (v / 6) * dpi :
    unit === 'cm' ? (v / 2.54) * dpi :
    (v / 25.4) * dpi;

  return {
    ok: true,
    data: {
      px,
      pt: (px / dpi) * 72,
      pc: (px / dpi) * 6,
      rem: px / rootPx,
      em: px / rootPx,
      mm: (px / dpi) * 25.4,
      cm: (px / dpi) * 2.54,
      in: px / dpi,
    },
  };
}

export function convertSoundLevel(
  valStr: string,
  mode: 'dB' | 'Pa' | 'mPa' | 'uPa',
  refPressurePa = 2e-5
): ConvResult<{dB: number; pa: number; mpa: number; upa: number; intensityWm2: number; nepers: number}> {
  const v = Number(valStr);
  if (!valStr.trim() || !Number.isFinite(v)) return {ok: false, error: 'Enter a valid numeric value.'};
  if (!Number.isFinite(refPressurePa) || refPressurePa <= 0) return {ok: false, error: 'Reference pressure p₀ must be > 0 Pa.'};

  let pa: number;
  let dB: number;
  if (mode === 'dB') {
    dB = v;
    pa = refPressurePa * Math.pow(10, v / 20);
  } else {
    pa = mode === 'Pa' ? v : mode === 'mPa' ? v * 1e-3 : v * 1e-6;
    if (pa <= 0) return {ok: false, error: 'Acoustic pressure must be strictly positive (> 0) for logarithmic dB conversion.'};
    dB = 20 * Math.log10(pa / refPressurePa);
  }
  const intensityWm2 = 1e-12 * Math.pow(10, dB / 10);
  const nepers = (dB / 20) * Math.LN10;
  return {
    ok: true,
    data: {dB, pa, mpa: pa * 1e3, upa: pa * 1e6, intensityWm2, nepers},
  };
}

export function convertImageResolution(
  widthPx: number,
  heightPx: number,
  colorDepthBpp: number
): ConvResult<{
  width: number;
  height: number;
  totalPixels: number;
  megapixels: number;
  aspectRatio: string;
  rawBytes: number;
  rawKiB: number;
  rawMiB: number;
  rawMBDecimal: number;
}> {
  if (!Number.isInteger(widthPx) || widthPx <= 0 || !Number.isInteger(heightPx) || heightPx <= 0) {
    return {ok: false, error: 'Width and height must be positive whole pixel counts.'};
  }
  if (!Number.isFinite(colorDepthBpp) || colorDepthBpp <= 0 || colorDepthBpp > 128) {
    return {ok: false, error: 'Color depth must be between 1 and 128 bits per pixel.'};
  }
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const g = gcd(widthPx, heightPx);
  const totalPixels = widthPx * heightPx;
  const rawBytes = (totalPixels * colorDepthBpp) / 8;
  return {
    ok: true,
    data: {
      width: widthPx,
      height: heightPx,
      totalPixels,
      megapixels: totalPixels / 1e6,
      aspectRatio: `${widthPx / g}:${heightPx / g}`,
      rawBytes,
      rawKiB: rawBytes / 1024,
      rawMiB: rawBytes / (1024 ** 2),
      rawMBDecimal: rawBytes / 1e6,
    },
  };
}

export interface CookingTempResult {
  celsius: number;
  fahrenheit: number;
  gasMark: number | null;
  gasMarkLabel: string;
  ovenBand: string;
}

const GAS_MARK_TABLE: Array<{mark: number; label: string; c: number}> = [
  {mark: 0.25, label: '¼', c: 110},
  {mark: 0.5, label: '½', c: 120},
  {mark: 1, label: '1', c: 140},
  {mark: 2, label: '2', c: 150},
  {mark: 3, label: '3', c: 170},
  {mark: 4, label: '4', c: 180},
  {mark: 5, label: '5', c: 190},
  {mark: 6, label: '6', c: 200},
  {mark: 7, label: '7', c: 220},
  {mark: 8, label: '8', c: 230},
  {mark: 9, label: '9', c: 240},
  {mark: 10, label: '10', c: 260},
];

export function convertCookingTemp(valStr: string, from: 'C' | 'F' | 'gas'): ConvResult<CookingTempResult> {
  const n = Number(valStr);
  if (!valStr.trim() || !Number.isFinite(n)) return {ok: false, error: 'Enter a valid cooking temperature.'};

  let c: number;
  if (from === 'C') {
    if (n < -273.15) return {ok: false, error: 'Temperature cannot be below −273.15 °C.'};
    c = n;
  } else if (from === 'F') {
    if (n < -459.67) return {ok: false, error: 'Temperature cannot be below −459.67 °F.'};
    c = (n - 32) * (5 / 9);
  } else {
    if (n < 0.25 || n > 10) return {ok: false, error: 'Standard Gas Mark range is ¼ (0.25) to 10.'};
    // Piecewise linear interpolation along standard Gas Mark scale
    let lower = GAS_MARK_TABLE[0];
    let upper = GAS_MARK_TABLE[GAS_MARK_TABLE.length - 1];
    for (let i = 0; i < GAS_MARK_TABLE.length - 1; i++) {
      if (n >= GAS_MARK_TABLE[i].mark && n <= GAS_MARK_TABLE[i + 1].mark) {
        lower = GAS_MARK_TABLE[i];
        upper = GAS_MARK_TABLE[i + 1];
        break;
      }
    }
    const t = upper.mark === lower.mark ? 0 : (n - lower.mark) / (upper.mark - lower.mark);
    c = lower.c + t * (upper.c - lower.c);
  }

  const f = (c * 9) / 5 + 32;
  let gasMark: number | null = null;
  let gasMarkLabel = 'Outside Gas Mark range (110–260 °C)';
  if (c >= 105 && c <= 265) {
    let best = GAS_MARK_TABLE[0];
    for (const row of GAS_MARK_TABLE) {
      if (Math.abs(row.c - c) < Math.abs(best.c - c)) best = row;
    }
    gasMark = best.mark;
    gasMarkLabel = `Gas Mark ${best.label} (~${best.c} °C)`;
  }

  const ovenBand =
    c < 130 ? 'Very Low / Slow' :
    c < 165 ? 'Low / Gentle Baking' :
    c < 195 ? 'Moderate Oven' :
    c < 225 ? 'Hot Oven' :
    c < 255 ? 'Very Hot Oven' :
    'Roast / Broil';

  return {ok: true, data: {celsius: c, fahrenheit: f, gasMark, gasMarkLabel, ovenBand}};
}

export function convertMapScale(params: {
  solveFor: 'ground' | 'map' | 'scale';
  scaleN: number;
  mapValue: number;
  mapUnit: 'mm' | 'cm' | 'in';
  groundValue: number;
  groundUnit: 'm' | 'km' | 'mi';
}): ConvResult<{scaleN: number; mapValue: number; groundMeters: number; groundKm: number; groundMi: number}> {
  const mapToM = params.mapUnit === 'mm' ? 1e-3 : params.mapUnit === 'cm' ? 1e-2 : 0.0254;
  const groundToM = params.groundUnit === 'm' ? 1 : params.groundUnit === 'km' ? 1000 : 1609.344;

  if (params.solveFor === 'ground') {
    if (params.scaleN <= 0 || params.mapValue < 0 || !Number.isFinite(params.scaleN) || !Number.isFinite(params.mapValue)) {
      return {ok: false, error: 'Scale denominator must be > 0 and map distance must be ≥ 0.'};
    }
    const groundMeters = params.mapValue * mapToM * params.scaleN;
    return {ok: true, data: {scaleN: params.scaleN, mapValue: params.mapValue, groundMeters, groundKm: groundMeters / 1000, groundMi: groundMeters / 1609.344}};
  }
  if (params.solveFor === 'map') {
    if (params.scaleN <= 0 || params.groundValue < 0 || !Number.isFinite(params.scaleN) || !Number.isFinite(params.groundValue)) {
      return {ok: false, error: 'Scale denominator must be > 0 and ground distance must be ≥ 0.'};
    }
    const groundMeters = params.groundValue * groundToM;
    const mapValue = groundMeters / params.scaleN / mapToM;
    return {ok: true, data: {scaleN: params.scaleN, mapValue, groundMeters, groundKm: groundMeters / 1000, groundMi: groundMeters / 1609.344}};
  }
  // solve scale
  if (params.mapValue <= 0 || params.groundValue < 0 || !Number.isFinite(params.mapValue) || !Number.isFinite(params.groundValue)) {
    return {ok: false, error: 'Map distance must be > 0 and ground distance ≥ 0 to determine scale ratio.'};
  }
  const groundMeters = params.groundValue * groundToM;
  const mapMeters = params.mapValue * mapToM;
  const scaleN = groundMeters / mapMeters;
  return {ok: true, data: {scaleN, mapValue: params.mapValue, groundMeters, groundKm: groundMeters / 1000, groundMi: groundMeters / 1609.344}};
}

export function convertScreenPpi(
  widthPx: number,
  heightPx: number,
  diagonalInches?: number
): ConvResult<{
  totalPixels: number;
  megapixels: number;
  aspectRatio: string;
  ppi: number | null;
  dotPitchMm: number | null;
  retinaCm: number | null;
  densityClass: string;
}> {
  if (!Number.isInteger(widthPx) || widthPx <= 0 || !Number.isInteger(heightPx) || heightPx <= 0) {
    return {ok: false, error: 'Width and height must be positive whole pixel counts.'};
  }
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(widthPx, heightPx);
  const totalPixels = widthPx * heightPx;
  const megapixels = totalPixels / 1e6;
  const aspectRatio = `${widthPx / d}:${heightPx / d}`;

  if (diagonalInches === undefined || !Number.isFinite(diagonalInches) || diagonalInches <= 0) {
    return {
      ok: true,
      data: {
        totalPixels,
        megapixels,
        aspectRatio,
        ppi: null,
        dotPitchMm: null,
        retinaCm: null,
        densityClass: 'Enter diagonal size to compute PPI & density class',
      },
    };
  }
  const diagPx = Math.hypot(widthPx, heightPx);
  const ppi = diagPx / diagonalInches;
  const dotPitchMm = 25.4 / ppi;
  const retinaCm = (3438 / ppi) * 2.54;
  const densityClass =
    ppi < 120 ? 'Standard DPI (~72–119 PPI)' :
    ppi < 200 ? 'High-Density Desktop (~120–199 PPI)' :
    ppi < 320 ? 'Retina / HiDPI Laptop (~200–319 PPI)' :
    'Ultra-High Mobile Density (≥ 320 PPI)';

  return {ok: true, data: {totalPixels, megapixels, aspectRatio, ppi, dotPitchMm, retinaCm, densityClass}};
}

export interface ShoeSizeRow {
  cm: number;
  uk: string;
  usMen: string;
  usWomen: string;
  eu: string;
}

// ISO/Mondopoint approximate standard foot length correspondence chart
export const SHOE_SIZE_CHART: ShoeSizeRow[] = [
  {cm: 22.0, uk: '3.5', usMen: '4', usWomen: '5.5', eu: '36'},
  {cm: 22.5, uk: '4', usMen: '4.5', usWomen: '6', eu: '36.5'},
  {cm: 23.0, uk: '4.5', usMen: '5', usWomen: '6.5', eu: '37.5'},
  {cm: 23.5, uk: '5', usMen: '5.5', usWomen: '7', eu: '38'},
  {cm: 24.0, uk: '5.5', usMen: '6', usWomen: '7.5', eu: '38.5'},
  {cm: 24.5, uk: '6', usMen: '6.5', usWomen: '8', eu: '39'},
  {cm: 25.0, uk: '6.5', usMen: '7', usWomen: '8.5', eu: '40'},
  {cm: 25.5, uk: '7', usMen: '7.5', usWomen: '9', eu: '40.5'},
  {cm: 26.0, uk: '7.5', usMen: '8', usWomen: '9.5', eu: '41'},
  {cm: 26.5, uk: '8', usMen: '8.5', usWomen: '10', eu: '42'},
  {cm: 27.0, uk: '8.5', usMen: '9', usWomen: '10.5', eu: '42.5'},
  {cm: 27.5, uk: '9', usMen: '9.5', usWomen: '11', eu: '43'},
  {cm: 28.0, uk: '9.5', usMen: '10', usWomen: '11.5', eu: '44'},
  {cm: 28.5, uk: '10', usMen: '10.5', usWomen: '12', eu: '44.5'},
  {cm: 29.0, uk: '10.5', usMen: '11', usWomen: '12.5', eu: '45'},
  {cm: 29.5, uk: '11', usMen: '11.5', usWomen: '13', eu: '45.5'},
  {cm: 30.0, uk: '11.5', usMen: '12', usWomen: '13.5', eu: '46'},
  {cm: 30.5, uk: '12', usMen: '12.5', usWomen: '14', eu: '47'},
  {cm: 31.0, uk: '12.5', usMen: '13', usWomen: '14.5', eu: '47.5'},
];

export interface ClothingSizeRow {
  intl: 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL';
  us: string;
  uk: string;
  eu: string;
  chestOrBustCm: string;
  waistCm: string;
}

export const CLOTHING_SIZE_MEN: ClothingSizeRow[] = [
  {intl: 'XS', us: '34', uk: '34', eu: '44', chestOrBustCm: '84–89 cm', waistCm: '71–76 cm'},
  {intl: 'S', us: '36', uk: '36', eu: '46', chestOrBustCm: '89–94 cm', waistCm: '76–81 cm'},
  {intl: 'M', us: '38–40', uk: '38–40', eu: '48–50', chestOrBustCm: '96–102 cm', waistCm: '81–86 cm'},
  {intl: 'L', us: '42', uk: '42', eu: '52', chestOrBustCm: '104–109 cm', waistCm: '89–94 cm'},
  {intl: 'XL', us: '44', uk: '44', eu: '54', chestOrBustCm: '112–117 cm', waistCm: '97–102 cm'},
  {intl: 'XXL', us: '46', uk: '46', eu: '56', chestOrBustCm: '119–124 cm', waistCm: '104–109 cm'},
];

export const CLOTHING_SIZE_WOMEN: ClothingSizeRow[] = [
  {intl: 'XS', us: '0–2', uk: '4–6', eu: '32–34', chestOrBustCm: '78–83 cm', waistCm: '60–65 cm'},
  {intl: 'S', us: '4–6', uk: '8–10', eu: '36–38', chestOrBustCm: '84–89 cm', waistCm: '66–71 cm'},
  {intl: 'M', us: '8–10', uk: '12–14', eu: '40–42', chestOrBustCm: '90–96 cm', waistCm: '72–78 cm'},
  {intl: 'L', us: '12–14', uk: '16–18', eu: '44–46', chestOrBustCm: '97–104 cm', waistCm: '79–86 cm'},
  {intl: 'XL', us: '16', uk: '20', eu: '48', chestOrBustCm: '105–112 cm', waistCm: '87–95 cm'},
  {intl: 'XXL', us: '18–20', uk: '22–24', eu: '50–52', chestOrBustCm: '113–121 cm', waistCm: '96–104 cm'},
];
