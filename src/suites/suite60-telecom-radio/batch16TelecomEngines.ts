import Decimal from 'decimal.js';

export const SPEED_OF_LIGHT_MPS = 299792458;

// ============================================================================
// 1501. Phone Number Format Normaliser
// ============================================================================
export interface CountryDialRule {
  iso2: string;
  name: string;
  dialCode: string;
  stripLeadingZero: boolean;
  minNsn: number;
  maxNsn: number;
  groupPattern: number[];
}

export const COUNTRY_DIAL_RULES: CountryDialRule[] = [
  {iso2: 'US', name: 'United States / Canada', dialCode: '1', stripLeadingZero: false, minNsn: 10, maxNsn: 10, groupPattern: [3, 3, 4]},
  {iso2: 'GB', name: 'United Kingdom', dialCode: '44', stripLeadingZero: true, minNsn: 9, maxNsn: 10, groupPattern: [4, 6]},
  {iso2: 'IN', name: 'India', dialCode: '91', stripLeadingZero: true, minNsn: 10, maxNsn: 10, groupPattern: [5, 5]},
  {iso2: 'AU', name: 'Australia', dialCode: '61', stripLeadingZero: true, minNsn: 9, maxNsn: 9, groupPattern: [3, 3, 3]},
  {iso2: 'DE', name: 'Germany', dialCode: '49', stripLeadingZero: true, minNsn: 7, maxNsn: 12, groupPattern: [3, 4, 4]},
  {iso2: 'FR', name: 'France', dialCode: '33', stripLeadingZero: true, minNsn: 9, maxNsn: 9, groupPattern: [1, 2, 2, 2, 2]},
  {iso2: 'JP', name: 'Japan', dialCode: '81', stripLeadingZero: true, minNsn: 9, maxNsn: 10, groupPattern: [2, 4, 4]},
  {iso2: 'SG', name: 'Singapore', dialCode: '65', stripLeadingZero: false, minNsn: 8, maxNsn: 8, groupPattern: [4, 4]},
  {iso2: 'AE', name: 'United Arab Emirates', dialCode: '971', stripLeadingZero: true, minNsn: 8, maxNsn: 9, groupPattern: [2, 3, 4]},
  {iso2: 'BR', name: 'Brazil', dialCode: '55', stripLeadingZero: true, minNsn: 10, maxNsn: 11, groupPattern: [2, 5, 4]},
  {iso2: 'ZA', name: 'South Africa', dialCode: '27', stripLeadingZero: true, minNsn: 9, maxNsn: 9, groupPattern: [2, 3, 4]},
];

function groupDigits(digits: string, pattern: number[]): string {
  const parts: string[] = [];
  let idx = 0;
  for (const size of pattern) {
    if (idx >= digits.length) break;
    parts.push(digits.slice(idx, idx + size));
    idx += size;
  }
  if (idx < digits.length) parts.push(digits.slice(idx));
  return parts.join(' ');
}

export function normalizePhoneNumber(
  rawInput: string,
  defaultIso2 = 'US'
): {
  ok: boolean;
  error?: string;
  countryIso2: string;
  countryName: string;
  dialCode: string;
  nationalSignificantNumber: string;
  e164: string;
  rfc3966: string;
  internationalFormatted: string;
  nationalFormatted: string;
  plausibleLength: boolean;
  lengthNote: string;
} {
  const trimmed = String(rawInput || '').trim();
  const fail = (error: string) => ({
    ok: false,
    error,
    countryIso2: defaultIso2,
    countryName: 'Unknown',
    dialCode: '',
    nationalSignificantNumber: '',
    e164: '',
    rfc3966: '',
    internationalFormatted: '',
    nationalFormatted: '',
    plausibleLength: false,
    lengthNote: error,
  });

  if (!trimmed) return fail('Enter a phone number to normalise.');

  // Strip extension suffixes if separated by ext/x/#
  const mainPart = trimmed.split(/\s*(?:ext\.?|x|#)\s*/i)[0].trim();
  const hasPlus = mainPart.startsWith('+');
  const hasIdd00 = !hasPlus && mainPart.startsWith('00');
  let digits = mainPart.replace(/\D/g, '');
  if (!digits) return fail('No dialable digits found in input.');

  let matchedRule = COUNTRY_DIAL_RULES.find((r) => r.iso2 === defaultIso2) || COUNTRY_DIAL_RULES[0];
  let nsn = digits;

  if (hasPlus || hasIdd00) {
    if (hasIdd00) digits = digits.slice(2);
    // Match longest country calling code prefix first
    const byCodeLen = [...COUNTRY_DIAL_RULES].sort((a, b) => b.dialCode.length - a.dialCode.length);
    const hit = byCodeLen.find((r) => digits.startsWith(r.dialCode));
    if (hit) {
      matchedRule = hit;
      nsn = digits.slice(hit.dialCode.length);
    } else {
      // Fallback unknown CC (1–3 digits)
      const cc = digits.slice(0, Math.min(3, Math.max(1, digits.length - 7)));
      nsn = digits.slice(cc.length);
      const e164 = `+${cc}${nsn}`;
      const plausible = e164.length >= 8 && e164.length <= 16;
      return {
        ok: true,
        countryIso2: 'INTL',
        countryName: `Custom (+${cc})`,
        dialCode: cc,
        nationalSignificantNumber: nsn,
        e164,
        rfc3966: `tel:${e164}`,
        internationalFormatted: `+${cc} ${nsn}`,
        nationalFormatted: nsn,
        plausibleLength: plausible,
        lengthNote: plausible
          ? 'Format only: matches ITU E.164 max 15-digit envelope (does not verify an active carrier line).'
          : 'Unusual digit count for E.164 format (expected 7–15 total digits).',
      };
    }
  } else {
    // Check if user omitted '+' but prefixed national input with the selected country dial code (e.g. 9198...)
    if (
      digits.startsWith(matchedRule.dialCode) &&
      digits.length >= matchedRule.dialCode.length + matchedRule.minNsn
    ) {
      nsn = digits.slice(matchedRule.dialCode.length);
    }
    if (matchedRule.stripLeadingZero && nsn.startsWith('0')) {
      nsn = nsn.replace(/^0+/, '');
    }
  }

  if (matchedRule.stripLeadingZero && nsn.startsWith('0')) {
    nsn = nsn.replace(/^0+/, '');
  }

  const e164 = `+${matchedRule.dialCode}${nsn}`;
  const totalDigits = matchedRule.dialCode.length + nsn.length;
  const plausibleLength =
    totalDigits <= 15 && nsn.length >= matchedRule.minNsn && nsn.length <= matchedRule.maxNsn;
  const intlGrouped = groupDigits(nsn, matchedRule.groupPattern);
  const nationalFormatted = matchedRule.stripLeadingZero ? `0${intlGrouped}` : intlGrouped;

  return {
    ok: true,
    countryIso2: matchedRule.iso2,
    countryName: matchedRule.name,
    dialCode: matchedRule.dialCode,
    nationalSignificantNumber: nsn,
    e164,
    rfc3966: `tel:${e164}`,
    internationalFormatted: `+${matchedRule.dialCode} ${intlGrouped}`,
    nationalFormatted,
    plausibleLength,
    lengthNote: plausibleLength
      ? `Plausible ${matchedRule.name} digit length (${nsn.length} NSN digits). Format normalisation only — does not verify an active line.`
      : `Unexpected NSN length (${nsn.length} digits; expected ${matchedRule.minNsn}–${matchedRule.maxNsn} for ${matchedRule.name}).`,
  };
}

// ============================================================================
// 1502. International Calling Cost Calculator
// ============================================================================
export interface CallingRateEntry {
  id: string;
  country: string;
  operatorPlan: string;
  ratePerMinute: number;
  connectionFee: number;
  billingIncrementSec: 1 | 30 | 60;
  currency: string;
  rateUpdatedDate: string;
}

export function calcInternationalCallCost(params: {
  durationMinutes: number;
  durationSeconds: number;
  ratePerMinute: number;
  connectionFee: number;
  billingIncrementSec: 1 | 30 | 60;
}): {ok: boolean; error?: string; rawSeconds: number; billedSeconds: number; billedMinutes: number; usageCost: number; totalCost: number} {
  const m = Number(params.durationMinutes || 0);
  const s = Number(params.durationSeconds || 0);
  if (!Number.isFinite(m) || !Number.isFinite(s) || m < 0 || s < 0) {
    return {ok: false, error: 'Call duration cannot be negative.', rawSeconds: 0, billedSeconds: 0, billedMinutes: 0, usageCost: 0, totalCost: 0};
  }
  if (!Number.isFinite(params.ratePerMinute) || params.ratePerMinute < 0 || !Number.isFinite(params.connectionFee) || params.connectionFee < 0) {
    return {ok: false, error: 'Rates and fees must be non-negative.', rawSeconds: 0, billedSeconds: 0, billedMinutes: 0, usageCost: 0, totalCost: 0};
  }
  const rawSeconds = Math.round(m * 60 + s);
  if (rawSeconds <= 0) {
    return {ok: true, rawSeconds: 0, billedSeconds: 0, billedMinutes: 0, usageCost: 0, totalCost: 0};
  }
  const inc = Math.max(1, params.billingIncrementSec || 60);
  const billedSeconds = Math.ceil(rawSeconds / inc) * inc;
  const billedMinutes = new Decimal(billedSeconds).div(60);
  const usageCost = billedMinutes.mul(params.ratePerMinute);
  const totalCost = usageCost.add(params.connectionFee);
  return {
    ok: true,
    rawSeconds,
    billedSeconds,
    billedMinutes: billedMinutes.toDecimalPlaces(4).toNumber(),
    usageCost: usageCost.toDecimalPlaces(4).toNumber(),
    totalCost: totalCost.toDecimalPlaces(4).toNumber(),
  };
}

// ============================================================================
// 1503 & 1504. SMS Character Counter & Template Renderer (GSM-7 vs UCS-2)
// ============================================================================
const GSM7_BASIC = new Set(
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ\x1BÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà".split(
    ''
  )
);
const GSM7_EXTENDED = new Set('^{}\\[~]|€'.split(''));

export interface SmsCountResult {
  encoding: 'GSM-7' | 'UCS-2';
  charLength: number;
  unitCount: number;
  segments: number;
  perSegmentLimit: number;
  remainingInCurrentSegment: number;
  nonGsmChars: string[];
  extendedGsmChars: string[];
}

export function countSmsSegments(text: string): SmsCountResult {
  const chars = Array.from(text || '');
  const nonGsmSet = new Set<string>();
  const extList: string[] = [];
  let septets = 0;

  for (const ch of chars) {
    if (GSM7_BASIC.has(ch)) {
      septets += 1;
    } else if (GSM7_EXTENDED.has(ch)) {
      septets += 2;
      extList.push(ch);
    } else {
      nonGsmSet.add(ch);
    }
  }

  if (nonGsmSet.size === 0) {
    const unitCount = septets;
    if (unitCount === 0) {
      return {
        encoding: 'GSM-7',
        charLength: 0,
        unitCount: 0,
        segments: 0,
        perSegmentLimit: 160,
        remainingInCurrentSegment: 160,
        nonGsmChars: [],
        extendedGsmChars: [],
      };
    }
    const perSegmentLimit = unitCount <= 160 ? 160 : 153;
    const segments = unitCount <= 160 ? 1 : Math.ceil(unitCount / 153);
    const maxCap = segments === 1 ? 160 : segments * 153;
    return {
      encoding: 'GSM-7',
      charLength: chars.length,
      unitCount,
      segments,
      perSegmentLimit,
      remainingInCurrentSegment: maxCap - unitCount,
      nonGsmChars: [],
      extendedGsmChars: Array.from(new Set(extList)),
    };
  }

  // UCS-2 / UTF-16 code units count (emojis / surrogate pairs consume 2 UTF-16 code units each)
  const utf16Units = (text || '').length;
  const perSegmentLimit = utf16Units <= 70 ? 70 : 67;
  const segments = utf16Units <= 70 ? 1 : Math.ceil(utf16Units / 67);
  const maxCap = segments === 1 ? 70 : segments * 67;
  return {
    encoding: 'UCS-2',
    charLength: chars.length,
    unitCount: utf16Units,
    segments,
    perSegmentLimit,
    remainingInCurrentSegment: maxCap - utf16Units,
    nonGsmChars: Array.from(nonGsmSet),
    extendedGsmChars: [],
  };
}

export function renderSmsTemplate(
  template: string,
  variables: Record<string, string>
): {rendered: string; placeholders: string[]; unresolved: string[]; smsCount: SmsCountResult} {
  const placeholders = Array.from(new Set(Array.from(template.matchAll(/\{([a-zA-Z0-9_]+)\}/g)).map((m) => m[1])));
  const unresolved: string[] = [];
  const rendered = template.replace(/\{([a-zA-Z0-9_]+)\}/g, (full, key) => {
    const val = variables[key];
    if (val === undefined || val === '') {
      unresolved.push(key);
      return full;
    }
    return val;
  });
  return {
    rendered,
    placeholders,
    unresolved: Array.from(new Set(unresolved)),
    smsCount: countSmsSegments(rendered),
  };
}

// ============================================================================
// 1505 & 1506. Telecom Data Planner & Mobile Package Comparator
// ============================================================================
export interface DataActivityInput {
  label: string;
  minutesPerDay: number;
  mbPerHour: number;
}

export function calcTelecomDataPlan(params: {
  activities: DataActivityInput[];
  extraDownloadsGbPerMonth: number;
  monthlyCapGb: number;
  daysInCycle?: number;
}): {
  ok: boolean;
  error?: string;
  dailyMb: number;
  monthlyGb: number;
  remainingGb: number;
  utilisationPct: number;
  overCap: boolean;
  breakdown: Array<{label: string; monthlyGb: number}>;
} {
  const days = params.daysInCycle ?? 30;
  if (!Number.isFinite(days) || days <= 0 || !Number.isFinite(params.monthlyCapGb) || params.monthlyCapGb < 0) {
    return {ok: false, error: 'Cycle days must be > 0 and monthly cap >= 0.', dailyMb: 0, monthlyGb: 0, remainingGb: 0, utilisationPct: 0, overCap: false, breakdown: []};
  }
  let dailyMb = new Decimal(0);
  const breakdown: Array<{label: string; monthlyGb: number}> = [];
  for (const act of params.activities) {
    const mins = Math.max(0, Number(act.minutesPerDay || 0));
    const rate = Math.max(0, Number(act.mbPerHour || 0));
    const actDailyMb = new Decimal(mins).div(60).mul(rate);
    dailyMb = dailyMb.add(actDailyMb);
    breakdown.push({
      label: act.label,
      monthlyGb: actDailyMb.mul(days).div(1024).toDecimalPlaces(2).toNumber(),
    });
  }
  const extraGb = Math.max(0, Number(params.extraDownloadsGbPerMonth || 0));
  if (extraGb > 0) breakdown.push({label: 'OS / App Downloads & Backups', monthlyGb: extraGb});

  const monthlyGb = dailyMb.mul(days).div(1024).add(extraGb);
  const cap = new Decimal(params.monthlyCapGb);
  const remainingGb = cap.sub(monthlyGb);
  const utilisationPct = cap.gt(0) ? monthlyGb.div(cap).mul(100) : new Decimal(0);
  return {
    ok: true,
    dailyMb: dailyMb.toDecimalPlaces(1).toNumber(),
    monthlyGb: monthlyGb.toDecimalPlaces(2).toNumber(),
    remainingGb: remainingGb.toDecimalPlaces(2).toNumber(),
    utilisationPct: utilisationPct.toDecimalPlaces(1).toNumber(),
    overCap: monthlyGb.gt(cap),
    breakdown,
  };
}

export interface MobilePackageInput {
  id: string;
  operator: string;
  planName: string;
  price: number;
  dataGb: number;
  validityDays: number;
  callsIncluded?: string;
}

export function compareMobileDataPackages(packages: MobilePackageInput[]) {
  return packages
    .filter((p) => Number.isFinite(p.price) && p.price >= 0 && Number.isFinite(p.dataGb) && p.dataGb > 0 && Number.isFinite(p.validityDays) && p.validityDays > 0)
    .map((p) => {
      const price = new Decimal(p.price);
      const costPerGb = price.div(p.dataGb);
      const costPerDay = price.div(p.validityDays);
      const costPer30Days = costPerDay.mul(30);
      const gbPerDay = new Decimal(p.dataGb).div(p.validityDays);
      return {
        ...p,
        costPerGb: costPerGb.toDecimalPlaces(2).toNumber(),
        costPerDay: costPerDay.toDecimalPlaces(2).toNumber(),
        costPer30Days: costPer30Days.toDecimalPlaces(2).toNumber(),
        gbPerDay: gbPerDay.toDecimalPlaces(2).toNumber(),
      };
    })
    .sort((a, b) => a.costPerGb - b.costPerGb);
}

// ============================================================================
// 1512–1518. RF Engineering Calculators (Wavelength, FSPL, Link Budget, Antenna, Power, Channels)
// ============================================================================
export type FreqUnit = 'Hz' | 'kHz' | 'MHz' | 'GHz';
export type LenUnit = 'mm' | 'cm' | 'm' | 'km' | 'in' | 'ft';

const FREQ_MULT: Record<FreqUnit, number> = {Hz: 1, kHz: 1e3, MHz: 1e6, GHz: 1e9};
const LEN_IN_METERS: Record<LenUnit, number> = {mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048};

export function rfFrequencyToWavelength(params: {
  frequency: number;
  freqUnit: FreqUnit;
  velocityFactor?: number;
  refractiveIndex?: number;
}): {
  ok: boolean;
  error?: string;
  frequencyHz: number;
  propagationSpeedMps: number;
  wavelengthMeters: number;
  wavelengthCm: number;
  wavelengthMm: number;
  wavelengthFt: number;
  quarterWaveMeters: number;
  halfWaveMeters: number;
} {
  if (!Number.isFinite(params.frequency) || params.frequency <= 0) {
    return {ok: false, error: 'Frequency must be strictly positive (> 0).', frequencyHz: 0, propagationSpeedMps: 0, wavelengthMeters: 0, wavelengthCm: 0, wavelengthMm: 0, wavelengthFt: 0, quarterWaveMeters: 0, halfWaveMeters: 0};
  }
  const vf = params.velocityFactor ?? 1;
  const n = params.refractiveIndex ?? 1;
  if (!Number.isFinite(vf) || vf <= 0 || vf > 1 || !Number.isFinite(n) || n < 1) {
    return {ok: false, error: 'Velocity factor must be in (0, 1] and refractive index >= 1.', frequencyHz: 0, propagationSpeedMps: 0, wavelengthMeters: 0, wavelengthCm: 0, wavelengthMm: 0, wavelengthFt: 0, quarterWaveMeters: 0, halfWaveMeters: 0};
  }
  const frequencyHz = params.frequency * FREQ_MULT[params.freqUnit];
  const propagationSpeedMps = (SPEED_OF_LIGHT_MPS * vf) / n;
  const wavelengthMeters = propagationSpeedMps / frequencyHz;
  return {
    ok: true,
    frequencyHz,
    propagationSpeedMps,
    wavelengthMeters,
    wavelengthCm: wavelengthMeters * 100,
    wavelengthMm: wavelengthMeters * 1000,
    wavelengthFt: wavelengthMeters / 0.3048,
    quarterWaveMeters: wavelengthMeters / 4,
    halfWaveMeters: wavelengthMeters / 2,
  };
}

export function rfWavelengthToFrequency(params: {
  wavelength: number;
  lenUnit: LenUnit;
  velocityFactor?: number;
  refractiveIndex?: number;
}): {
  ok: boolean;
  error?: string;
  wavelengthMeters: number;
  propagationSpeedMps: number;
  frequencyHz: number;
  frequencyKHz: number;
  frequencyMHz: number;
  frequencyGHz: number;
} {
  if (!Number.isFinite(params.wavelength) || params.wavelength <= 0) {
    return {ok: false, error: 'Wavelength must be strictly positive (> 0).', wavelengthMeters: 0, propagationSpeedMps: 0, frequencyHz: 0, frequencyKHz: 0, frequencyMHz: 0, frequencyGHz: 0};
  }
  const vf = params.velocityFactor ?? 1;
  const n = params.refractiveIndex ?? 1;
  if (!Number.isFinite(vf) || vf <= 0 || vf > 1 || !Number.isFinite(n) || n < 1) {
    return {ok: false, error: 'Velocity factor must be in (0, 1] and refractive index >= 1.', wavelengthMeters: 0, propagationSpeedMps: 0, frequencyHz: 0, frequencyKHz: 0, frequencyMHz: 0, frequencyGHz: 0};
  }
  const wavelengthMeters = params.wavelength * LEN_IN_METERS[params.lenUnit];
  const propagationSpeedMps = (SPEED_OF_LIGHT_MPS * vf) / n;
  const frequencyHz = propagationSpeedMps / wavelengthMeters;
  return {
    ok: true,
    wavelengthMeters,
    propagationSpeedMps,
    frequencyHz,
    frequencyKHz: frequencyHz / 1e3,
    frequencyMHz: frequencyHz / 1e6,
    frequencyGHz: frequencyHz / 1e9,
  };
}

export function calcFreeSpacePathLoss(params: {
  distance: number;
  distanceUnit: 'm' | 'km';
  frequency: number;
  freqUnit: FreqUnit;
}): {ok: boolean; error?: string; fsplDb: number; distanceMeters: number; frequencyHz: number} {
  if (!Number.isFinite(params.distance) || params.distance <= 0 || !Number.isFinite(params.frequency) || params.frequency <= 0) {
    return {ok: false, error: 'Distance and frequency must both be strictly positive.', fsplDb: 0, distanceMeters: 0, frequencyHz: 0};
  }
  const distanceMeters = params.distance * (params.distanceUnit === 'km' ? 1000 : 1);
  const frequencyHz = params.frequency * FREQ_MULT[params.freqUnit];
  const ratio = (4 * Math.PI * distanceMeters * frequencyHz) / SPEED_OF_LIGHT_MPS;
  const fsplDb = 20 * Math.log10(ratio);
  return {ok: true, fsplDb: Number(fsplDb.toFixed(4)), distanceMeters, frequencyHz};
}

export function calcRadioLinkBudget(params: {
  txPowerDbm: number;
  txAntennaGainDbi: number;
  txCableLossDb: number;
  pathLossDb: number;
  miscLossDb: number;
  rxAntennaGainDbi: number;
  rxCableLossDb: number;
  rxSensitivityDbm: number;
}): {
  ok: boolean;
  error?: string;
  eirpDbm: number;
  receivedSignalDbm: number;
  fadeMarginDb: number;
  viable: boolean;
} {
  const vals = Object.values(params);
  if (vals.some((v) => !Number.isFinite(v))) {
    return {ok: false, error: 'All link budget fields must be finite numbers.', eirpDbm: 0, receivedSignalDbm: 0, fadeMarginDb: 0, viable: false};
  }
  if (params.txCableLossDb < 0 || params.pathLossDb < 0 || params.miscLossDb < 0 || params.rxCableLossDb < 0) {
    return {ok: false, error: 'Loss figures in dB should be entered as positive magnitudes (>= 0).', eirpDbm: 0, receivedSignalDbm: 0, fadeMarginDb: 0, viable: false};
  }
  const eirpDbm = params.txPowerDbm + params.txAntennaGainDbi - params.txCableLossDb;
  const receivedSignalDbm = eirpDbm - params.pathLossDb - params.miscLossDb + params.rxAntennaGainDbi - params.rxCableLossDb;
  const fadeMarginDb = receivedSignalDbm - params.rxSensitivityDbm;
  return {
    ok: true,
    eirpDbm: Number(eirpDbm.toFixed(3)),
    receivedSignalDbm: Number(receivedSignalDbm.toFixed(3)),
    fadeMarginDb: Number(fadeMarginDb.toFixed(3)),
    viable: fadeMarginDb >= 0,
  };
}

export function calcAntennaLengths(params: {
  frequencyMHz: number;
  velocityFactor?: number;
}): {
  ok: boolean;
  error?: string;
  fullWaveM: number;
  halfWaveDipoleM: number;
  halfWaveArmM: number;
  quarterWaveMonopoleM: number;
  halfWaveDipoleFt: number;
  quarterWaveMonopoleCm: number;
} {
  if (!Number.isFinite(params.frequencyMHz) || params.frequencyMHz <= 0) {
    return {ok: false, error: 'Frequency (MHz) must be > 0.', fullWaveM: 0, halfWaveDipoleM: 0, halfWaveArmM: 0, quarterWaveMonopoleM: 0, halfWaveDipoleFt: 0, quarterWaveMonopoleCm: 0};
  }
  const k = params.velocityFactor ?? 0.95;
  if (!Number.isFinite(k) || k <= 0 || k > 1) {
    return {ok: false, error: 'Velocity factor must be between 0.01 and 1.0.', fullWaveM: 0, halfWaveDipoleM: 0, halfWaveArmM: 0, quarterWaveMonopoleM: 0, halfWaveDipoleFt: 0, quarterWaveMonopoleCm: 0};
  }
  const lambdaFree = SPEED_OF_LIGHT_MPS / (params.frequencyMHz * 1e6);
  const fullWaveM = lambdaFree * k;
  const halfWaveDipoleM = fullWaveM / 2;
  const quarterWaveMonopoleM = fullWaveM / 4;
  return {
    ok: true,
    fullWaveM: Number(fullWaveM.toFixed(4)),
    halfWaveDipoleM: Number(halfWaveDipoleM.toFixed(4)),
    halfWaveArmM: Number((halfWaveDipoleM / 2).toFixed(4)),
    quarterWaveMonopoleM: Number(quarterWaveMonopoleM.toFixed(4)),
    halfWaveDipoleFt: Number((halfWaveDipoleM / 0.3048).toFixed(4)),
    quarterWaveMonopoleCm: Number((quarterWaveMonopoleM * 100).toFixed(2)),
  };
}

export type RfPowerUnit = 'W' | 'mW' | 'dBm' | 'dBW';

export function convertRfPower(
  value: number,
  fromUnit: RfPowerUnit
): {ok: boolean; error?: string; watts: number; milliwatts: number; dBm: number; dBW: number} {
  if (!Number.isFinite(value)) {
    return {ok: false, error: 'Power value must be finite.', watts: 0, milliwatts: 0, dBm: 0, dBW: 0};
  }
  let mw = 0;
  if (fromUnit === 'W') {
    if (value <= 0) return {ok: false, error: 'Linear power (W) must be strictly > 0 for dB conversion.', watts: 0, milliwatts: 0, dBm: 0, dBW: 0};
    mw = value * 1000;
  } else if (fromUnit === 'mW') {
    if (value <= 0) return {ok: false, error: 'Linear power (mW) must be strictly > 0 for dB conversion.', watts: 0, milliwatts: 0, dBm: 0, dBW: 0};
    mw = value;
  } else if (fromUnit === 'dBm') {
    mw = Math.pow(10, value / 10);
  } else {
    mw = Math.pow(10, (value + 30) / 10);
  }
  const watts = mw / 1000;
  const dBm = 10 * Math.log10(mw);
  const dBW = dBm - 30;
  return {ok: true, watts, milliwatts: mw, dBm, dBW};
}

export interface PlannedRadioChannel {
  channelNumber: number;
  centerMHz: number;
  lowEdgeMHz: number;
  highEdgeMHz: number;
  overlapsPrevious: boolean;
  exceedsBand: boolean;
}

export function planRadioChannels(params: {
  startMHz: number;
  endMHz: number;
  channelSpacingKHz: number;
  channelBandwidthKHz: number;
}): {
  ok: boolean;
  error?: string;
  channels: PlannedRadioChannel[];
  overlapCount: number;
  outOfBandCount: number;
} {
  if (
    !Number.isFinite(params.startMHz) ||
    !Number.isFinite(params.endMHz) ||
    params.endMHz <= params.startMHz ||
    params.channelSpacingKHz <= 0 ||
    params.channelBandwidthKHz <= 0
  ) {
    return {ok: false, error: 'Start < End frequency and positive spacing/bandwidth are required.', channels: [], overlapCount: 0, outOfBandCount: 0};
  }
  const spacingMHz = params.channelSpacingKHz / 1000;
  const bwMHz = params.channelBandwidthKHz / 1000;
  const halfBw = bwMHz / 2;
  const maxChannels = 500;
  const channels: PlannedRadioChannel[] = [];
  let overlapCount = 0;
  let outOfBandCount = 0;
  let idx = 1;
  for (let c = params.startMHz + halfBw; c <= params.endMHz + 1e-9 && channels.length < maxChannels; c += spacingMHz) {
    const lowEdgeMHz = Number((c - halfBw).toFixed(6));
    const highEdgeMHz = Number((c + halfBw).toFixed(6));
    const prev = channels[channels.length - 1];
    const overlapsPrevious = Boolean(prev && lowEdgeMHz < prev.highEdgeMHz - 1e-6);
    const exceedsBand = highEdgeMHz > params.endMHz + 1e-6 || lowEdgeMHz < params.startMHz - 1e-6;
    if (overlapsPrevious) overlapCount++;
    if (exceedsBand) outOfBandCount++;
    channels.push({
      channelNumber: idx++,
      centerMHz: Number(c.toFixed(6)),
      lowEdgeMHz,
      highEdgeMHz,
      overlapsPrevious,
      exceedsBand,
    });
  }
  return {ok: true, channels, overlapCount, outOfBandCount};
}

// ============================================================================
// 1519. Frequency Band Reference
// ============================================================================
export interface FrequencyBandSpec {
  id: string;
  designation: string;
  region: 'ITU Global' | 'Region 1 (EMEA)' | 'Region 2 (Americas)' | 'Region 3 (APAC)';
  minMHz: number;
  maxMHz: number;
  notes: string;
  updatedAt: string;
}

export const DEFAULT_FREQUENCY_BANDS: FrequencyBandSpec[] = [
  {id: 'band-lf', designation: 'LF (30–300 kHz)', region: 'ITU Global', minMHz: 0.03, maxMHz: 0.3, notes: 'Longwave beacons, maritime & time signals', updatedAt: '2026-01-01'},
  {id: 'band-mf', designation: 'MF AM Broadcast', region: 'ITU Global', minMHz: 0.535, maxMHz: 1.705, notes: 'Medium-wave AM radio', updatedAt: '2026-01-01'},
  {id: 'band-hf-40m', designation: 'Amateur 40m HF', region: 'ITU Global', minMHz: 7.0, maxMHz: 7.3, notes: 'Regional/DX CW & SSB (7.0–7.2 Region 1/3; 7.0–7.3 Region 2)', updatedAt: '2026-01-01'},
  {id: 'band-hf-20m', designation: 'Amateur 20m HF', region: 'ITU Global', minMHz: 14.0, maxMHz: 14.35, notes: 'Primary daytime worldwide DX HF band', updatedAt: '2026-01-01'},
  {id: 'band-fm', designation: 'VHF FM Broadcast', region: 'ITU Global', minMHz: 87.5, maxMHz: 108.0, notes: 'Commercial FM radio broadcasting', updatedAt: '2026-01-01'},
  {id: 'band-air', designation: 'VHF Airband (AM)', region: 'ITU Global', minMHz: 108.0, maxMHz: 137.0, notes: 'VOR/ILS navigation & aeronautical voice', updatedAt: '2026-01-01'},
  {id: 'band-2m', designation: 'Amateur 2m VHF', region: 'Region 2 (Americas)', minMHz: 144.0, maxMHz: 148.0, notes: 'VHF FM repeaters, APRS, simplex (144–146 Region 1)', updatedAt: '2026-01-01'},
  {id: 'band-ism-433', designation: 'ISM / SRD 433 MHz', region: 'Region 1 (EMEA)', minMHz: 433.05, maxMHz: 434.79, notes: 'Short-range telemetry, remotes, LoRa EU433', updatedAt: '2026-01-01'},
  {id: 'band-ism-915', designation: 'ISM 915 MHz', region: 'Region 2 (Americas)', minMHz: 902.0, maxMHz: 928.0, notes: 'LoRa US915, RFID, telemetry', updatedAt: '2026-01-01'},
  {id: 'band-gnss', designation: 'GNSS L1 (GPS/Galileo)', region: 'ITU Global', minMHz: 1559.0, maxMHz: 1610.0, notes: 'Satellite navigation downlink (1575.42 MHz L1)', updatedAt: '2026-01-01'},
  {id: 'band-wifi24', designation: '2.4 GHz ISM / Wi-Fi / BLE', region: 'ITU Global', minMHz: 2400.0, maxMHz: 2483.5, notes: 'IEEE 802.11b/g/n/ax, Bluetooth, Zigbee', updatedAt: '2026-01-01'},
  {id: 'band-wifi5', designation: '5 GHz UNII / Wi-Fi', region: 'ITU Global', minMHz: 5150.0, maxMHz: 5850.0, notes: '802.11a/n/ac/ax channels (country DFS rules apply)', updatedAt: '2026-01-01'},
];

// ============================================================================
// 1520–1524. Audio Signal WAV, DTMF (Q.23 + Goertzel Decoder) & Morse Codec
// ============================================================================
export type ToneWaveform = 'sine' | 'square' | 'triangle' | 'sawtooth';

export function synthesizeToneSamples(params: {
  freqHz: number;
  durationSec: number;
  sampleRate?: number;
  waveform?: ToneWaveform;
  amplitude?: number;
}): Float32Array {
  const sr = params.sampleRate ?? 22050;
  const freq = Math.max(20, Math.min(20000, params.freqHz));
  const total = Math.max(1, Math.round(sr * Math.max(0.05, Math.min(30, params.durationSec))));
  const amp = Math.max(0.05, Math.min(0.95, params.amplitude ?? 0.5));
  const wf = params.waveform ?? 'sine';
  const out = new Float32Array(total);
  const fade = Math.min(Math.floor(sr * 0.015), Math.floor(total / 6));
  for (let i = 0; i < total; i++) {
    const phase = (i * freq) / sr;
    const frac = phase - Math.floor(phase);
    let val = 0;
    if (wf === 'sine') val = Math.sin(2 * Math.PI * phase);
    else if (wf === 'square') val = frac < 0.5 ? 1 : -1;
    else if (wf === 'triangle') val = 4 * Math.abs(frac - 0.5) - 1;
    else val = 2 * frac - 1;
    let env = 1;
    if (i < fade) env = i / Math.max(1, fade);
    else if (i >= total - fade) env = (total - 1 - i) / Math.max(1, fade);
    out[i] = val * amp * env;
  }
  return out;
}

export function encodeWavPcm16(samples: Float32Array, sampleRate = 22050): Uint8Array {
  const dataBytes = samples.length * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);
  let off = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    off += 2;
  }
  return new Uint8Array(buf);
}

const DTMF_ROWS = [697, 770, 852, 941];
const DTMF_COLS = [1209, 1336, 1477, 1633];
const DTMF_GRID = [
  ['1', '2', '3', 'A'],
  ['4', '5', '6', 'B'],
  ['7', '8', '9', 'C'],
  ['*', '0', '#', 'D'],
];

export function getDtmfPair(symbol: string): {lowHz: number; highHz: number} | null {
  const up = symbol.toUpperCase();
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (DTMF_GRID[r][c] === up) return {lowHz: DTMF_ROWS[r], highHz: DTMF_COLS[c]};
    }
  }
  return null;
}

export function synthesizeDtmfSequence(
  sequence: string,
  toneMs = 140,
  gapMs = 80,
  sampleRate = 8000
): {samples: Float32Array; sampleRate: number; validSymbols: string[]} {
  const validSymbols: string[] = [];
  for (const ch of sequence.toUpperCase()) {
    if (getDtmfPair(ch)) validSymbols.push(ch);
  }
  const toneN = Math.round((toneMs / 1000) * sampleRate);
  const gapN = Math.round((gapMs / 1000) * sampleRate);
  const out = new Float32Array(Math.max(1, validSymbols.length * (toneN + gapN)));
  let cursor = 0;
  for (const sym of validSymbols) {
    const pair = getDtmfPair(sym)!;
    const fade = Math.min(Math.floor(sampleRate * 0.006), Math.floor(toneN / 5));
    for (let i = 0; i < toneN; i++) {
      const env = i < fade ? i / fade : i >= toneN - fade ? (toneN - 1 - i) / fade : 1;
      out[cursor + i] =
        0.38 * env * (Math.sin((2 * Math.PI * pair.lowHz * i) / sampleRate) + Math.sin((2 * Math.PI * pair.highHz * i) / sampleRate));
    }
    cursor += toneN + gapN;
  }
  return {samples: out, sampleRate, validSymbols};
}

export function goertzelPower(samples: Float32Array, start: number, len: number, targetFreq: number, sampleRate: number): number {
  const w = (2 * Math.PI * targetFreq) / sampleRate;
  const coeff = 2 * Math.cos(w);
  let q1 = 0;
  let q2 = 0;
  const end = Math.min(samples.length, start + len);
  for (let i = start; i < end; i++) {
    const q0 = coeff * q1 - q2 + samples[i];
    q2 = q1;
    q1 = q0;
  }
  return q1 * q1 + q2 * q2 - q1 * q2 * coeff;
}

export function decodeDtmfGoertzel(
  samples: Float32Array,
  sampleRate: number,
  frameMs = 45
): {decoded: string; detections: Array<{timeSec: number; symbol: string; confidencePct: number; status: 'detected' | 'ambiguous'}>} {
  const frameN = Math.max(128, Math.round((frameMs / 1000) * sampleRate));
  const frameStats: Array<{pos: number; rms: number}> = [];
  let maxRms = 0;
  for (let pos = 0; pos + frameN <= samples.length; pos += frameN) {
    let rms = 0;
    for (let i = pos; i < pos + frameN; i++) rms += samples[i] * samples[i];
    rms = Math.sqrt(rms / frameN);
    if (rms > maxRms) maxRms = rms;
    frameStats.push({pos, rms});
  }
  const activeFloor = Math.max(0.025, maxRms * 0.55);
  const rawFrames: Array<{timeSec: number; sym: string; conf: number}> = [];

  for (const fs of frameStats) {
    if (fs.rms < activeFloor) {
      rawFrames.push({timeSec: fs.pos / sampleRate, sym: '', conf: 0});
      continue;
    }
    const pos = fs.pos;
    const rowP = DTMF_ROWS.map((f) => goertzelPower(samples, pos, frameN, f, sampleRate));
    const colP = DTMF_COLS.map((f) => goertzelPower(samples, pos, frameN, f, sampleRate));
    const rMax = Math.max(...rowP);
    const cMax = Math.max(...colP);
    const rIdx = rowP.indexOf(rMax);
    const cIdx = colP.indexOf(cMax);
    const rSum = rowP.reduce((a, b) => a + b, 0) + 1e-12;
    const cSum = colP.reduce((a, b) => a + b, 0) + 1e-12;
    const dominance = Math.min(rMax / rSum, cMax / cSum);
    const twistDb = Math.abs(10 * Math.log10((rMax + 1e-12) / (cMax + 1e-12)));
    const conf = Math.round(Math.max(0, Math.min(100, dominance * 100 * (twistDb <= 12 ? 1 : 0.7))));
    if (dominance >= 0.48 && twistDb <= 15) {
      rawFrames.push({timeSec: pos / sampleRate, sym: DTMF_GRID[rIdx][cIdx], conf});
    } else {
      rawFrames.push({timeSec: pos / sampleRate, sym: '?', conf});
    }
  }

  // Group contiguous active frames into symbols
  const detections: Array<{timeSec: number; symbol: string; confidencePct: number; status: 'detected' | 'ambiguous'}> = [];
  let curSym = '';
  let curStart = 0;
  let confs: number[] = [];
  const flush = () => {
    if (!curSym) return;
    const avg = Math.round(confs.reduce((a, b) => a + b, 0) / Math.max(1, confs.length));
    detections.push({
      timeSec: Number(curStart.toFixed(3)),
      symbol: curSym,
      confidencePct: avg,
      status: curSym === '?' || avg < 55 ? 'ambiguous' : 'detected',
    });
    curSym = '';
    confs = [];
  };
  for (const f of rawFrames) {
    if (!f.sym) {
      flush();
    } else if (f.sym !== curSym) {
      flush();
      curSym = f.sym;
      curStart = f.timeSec;
      confs = [f.conf];
    } else {
      confs.push(f.conf);
    }
  }
  flush();

  const decoded = detections.map((d) => d.symbol).join('');
  return {decoded, detections};
}

export const MORSE_TABLE: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....',
  I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.',
  Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-',
  Y: '-.--', Z: '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-',
  '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', '/': '-..-.', '-': '-....-',
};
const MORSE_REVERSE = new Map<string, string>(Object.entries(MORSE_TABLE).map(([k, v]) => [v, k]));

export function encodeMorseText(text: string): {morse: string; timingsUnits: Array<{on: boolean; units: number}>} {
  const words = text.toUpperCase().trim().split(/\s+/).filter(Boolean);
  const morseWords: string[] = [];
  const timingsUnits: Array<{on: boolean; units: number}> = [];
  words.forEach((word, wIdx) => {
    const letters: string[] = [];
    Array.from(word).forEach((ch, cIdx) => {
      const code = MORSE_TABLE[ch];
      if (!code) return;
      letters.push(code);
      for (let i = 0; i < code.length; i++) {
        timingsUnits.push({on: true, units: code[i] === '-' ? 3 : 1});
        if (i < code.length - 1) timingsUnits.push({on: false, units: 1});
      }
      if (cIdx < word.length - 1) timingsUnits.push({on: false, units: 3});
    });
    if (letters.length) {
      morseWords.push(letters.join(' '));
      if (wIdx < words.length - 1) timingsUnits.push({on: false, units: 7});
    }
  });
  return {morse: morseWords.join(' / '), timingsUnits};
}

export function synthesizeMorseAudio(params: {
  text: string;
  wpm: number;
  toneHz: number;
  sampleRate?: number;
}): {samples: Float32Array; sampleRate: number; morse: string; dotMs: number} {
  const sr = params.sampleRate ?? 16000;
  const wpm = Math.max(5, Math.min(45, params.wpm || 18));
  const dotSec = 1.2 / wpm;
  const {morse, timingsUnits} = encodeMorseText(params.text);
  const totalSamples = timingsUnits.reduce((sum, u) => sum + Math.round(u.units * dotSec * sr), 0) + Math.round(0.05 * sr);
  const out = new Float32Array(Math.max(1, totalSamples));
  let cursor = Math.round(0.02 * sr);
  const ramp = Math.max(8, Math.round(sr * 0.004));
  for (const seg of timingsUnits) {
    const n = Math.round(seg.units * dotSec * sr);
    if (seg.on) {
      for (let i = 0; i < n && cursor + i < out.length; i++) {
        const env = i < ramp ? i / ramp : i >= n - ramp ? (n - 1 - i) / ramp : 1;
        out[cursor + i] = 0.55 * env * Math.sin((2 * Math.PI * params.toneHz * (cursor + i)) / sr);
      }
    }
    cursor += n;
  }
  return {samples: out, sampleRate: sr, morse, dotMs: Math.round(dotSec * 1000)};
}

export function decodeMorseAudioSamples(params: {
  samples: Float32Array;
  sampleRate: number;
  dotMs?: number;
  toneHz?: number;
}): {morse: string; text: string; estimatedDotMs: number} {
  const {samples, sampleRate} = params;
  const winMs = 8;
  const winN = Math.max(16, Math.round((winMs / 1000) * sampleRate));
  const env: number[] = [];
  for (let p = 0; p + winN <= samples.length; p += winN) {
    if (params.toneHz && params.toneHz > 50) {
      const mag = Math.sqrt(Math.max(0, goertzelPower(samples, p, winN, params.toneHz, sampleRate))) / winN;
      env.push(mag);
    } else {
      let s = 0;
      for (let i = p; i < p + winN; i++) s += Math.abs(samples[i]);
      env.push(s / winN);
    }
  }
  const maxEnv = Math.max(...env, 0);
  if (maxEnv <= 0.01) return {morse: '', text: '', estimatedDotMs: params.dotMs ?? 60};
  const thresh = maxEnv * 0.35;

  const runs: Array<{on: boolean; ms: number}> = [];
  let curOn = env[0] >= thresh;
  let curLen = 1;
  for (let i = 1; i < env.length; i++) {
    const isOn = env[i] >= thresh;
    if (isOn === curOn) curLen++;
    else {
      runs.push({on: curOn, ms: curLen * winMs});
      curOn = isOn;
      curLen = 1;
    }
  }
  runs.push({on: curOn, ms: curLen * winMs});

  const onDurations = runs.filter((r) => r.on && r.ms >= 15).map((r) => r.ms).sort((a, b) => a - b);
  const estimatedDotMs = params.dotMs && params.dotMs > 10 ? params.dotMs : onDurations[0] || 60;
  const dashCutoff = estimatedDotMs * 2.0;
  const charGapCutoff = estimatedDotMs * 2.0;
  const wordGapCutoff = estimatedDotMs * 5.0;

  let morse = '';
  let currentChar = '';
  const tokens: string[] = [];
  const flushChar = () => {
    if (!currentChar) return;
    morse += currentChar;
    tokens.push(MORSE_REVERSE.get(currentChar) || '?');
    currentChar = '';
  };

  for (let i = 0; i < runs.length; i++) {
    const r = runs[i];
    if (r.on) {
      if (r.ms < 12) continue;
      currentChar += r.ms >= dashCutoff ? '-' : '.';
    } else {
      // Ignore leading/trailing silence
      if (!currentChar && tokens.length === 0) continue;
      if (r.ms >= wordGapCutoff) {
        flushChar();
        if (tokens[tokens.length - 1] !== ' ') {
          morse += ' / ';
          tokens.push(' ');
        }
      } else if (r.ms >= charGapCutoff) {
        flushChar();
        morse += ' ';
      }
    }
  }
  flushChar();
  return {
    morse: morse.trim().replace(/\s*\/\s*$/, ''),
    text: tokens.join('').trim(),
    estimatedDotMs: Math.round(estimatedDotMs),
  };
}
