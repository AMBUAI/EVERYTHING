import Decimal from 'decimal.js';
import {diffLines, diffWords} from 'diff';
import {PDFDocument, StandardFonts, degrees, rgb} from 'pdf-lib';

function toWinAnsiSafe(text: string): string {
  return String(text || '')
    .replace(/[—–]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/→/g, '->')
    .replace(/×/g, 'x')
    .replace(/•/g, '*')
    .replace(/[^\x20-\xFF]/g, '?');
}

export interface PageSizePreset {
  id: string;
  label: string;
  widthMm: number;
  heightMm: number;
}

export const PAGE_SIZE_PRESETS: PageSizePreset[] = [
  {id: 'a4', label: 'A4 (210 × 297 mm)', widthMm: 210, heightMm: 297},
  {id: 'letter', label: 'US Letter (215.9 × 279.4 mm)', widthMm: 215.9, heightMm: 279.4},
  {id: 'a5', label: 'A5 (148 × 210 mm)', widthMm: 148, heightMm: 210},
  {id: 'a3', label: 'A3 (297 × 420 mm)', widthMm: 297, heightMm: 420},
  {id: 'legal', label: 'US Legal (215.9 × 355.6 mm)', widthMm: 215.9, heightMm: 355.6},
  {id: 'tabloid', label: 'Tabloid (279.4 × 431.8 mm)', widthMm: 279.4, heightMm: 431.8},
];

// 927. Print Margin Calculator
export interface MarginCalcInput {
  pageWidthMm: number;
  pageHeightMm: number;
  marginTopMm: number;
  marginBottomMm: number;
  marginInnerMm: number;
  marginOuterMm: number;
  bindingAllowanceMm: number;
}

export interface MarginCalcResult {
  ok: boolean;
  error?: string;
  usableWidthMm: number;
  usableHeightMm: number;
  horizontalMarginTotalMm: number;
  verticalMarginTotalMm: number;
  printableAreaPct: number;
}

export function calculatePrintMargins(input: MarginCalcInput): MarginCalcResult {
  const vals = [
    input.pageWidthMm,
    input.pageHeightMm,
    input.marginTopMm,
    input.marginBottomMm,
    input.marginInnerMm,
    input.marginOuterMm,
    input.bindingAllowanceMm,
  ];
  if (vals.some((v) => !Number.isFinite(v) || v < 0)) {
    return {
      ok: false,
      error: 'All page dimensions and margins must be non-negative numbers.',
      usableWidthMm: 0,
      usableHeightMm: 0,
      horizontalMarginTotalMm: 0,
      verticalMarginTotalMm: 0,
      printableAreaPct: 0,
    };
  }
  if (input.pageWidthMm <= 0 || input.pageHeightMm <= 0) {
    return {
      ok: false,
      error: 'Page width and height must be greater than zero.',
      usableWidthMm: 0,
      usableHeightMm: 0,
      horizontalMarginTotalMm: 0,
      verticalMarginTotalMm: 0,
      printableAreaPct: 0,
    };
  }
  const hTotal = input.marginInnerMm + input.marginOuterMm + input.bindingAllowanceMm;
  const vTotal = input.marginTopMm + input.marginBottomMm;
  const usableWidthMm = Number((input.pageWidthMm - hTotal).toFixed(2));
  const usableHeightMm = Number((input.pageHeightMm - vTotal).toFixed(2));
  if (usableWidthMm <= 0 || usableHeightMm <= 0) {
    return {
      ok: false,
      error: 'Margins and binding allowance exceed the available page size.',
      usableWidthMm,
      usableHeightMm,
      horizontalMarginTotalMm: Number(hTotal.toFixed(2)),
      verticalMarginTotalMm: Number(vTotal.toFixed(2)),
      printableAreaPct: 0,
    };
  }
  const pct = ((usableWidthMm * usableHeightMm) / (input.pageWidthMm * input.pageHeightMm)) * 100;
  return {
    ok: true,
    usableWidthMm,
    usableHeightMm,
    horizontalMarginTotalMm: Number(hTotal.toFixed(2)),
    verticalMarginTotalMm: Number(vTotal.toFixed(2)),
    printableAreaPct: Number(pct.toFixed(1)),
  };
}

// 928. Booklet Imposition Planner (Saddle-Stitch Signature Pairing)
export interface BookletSheetPairing {
  sheetNumber: number;
  frontLeft: number | null;
  frontRight: number | null;
  backLeft: number | null;
  backRight: number | null;
}

export interface BookletImpositionPlan {
  ok: boolean;
  error?: string;
  contentPages: number;
  paddedTotalPages: number;
  blankPagesAdded: number;
  sheetCount: number;
  foldDirection: 'left-to-right' | 'top-to-bottom';
  sheetSize: string;
  sheets: BookletSheetPairing[];
}

export function planBookletImposition(
  contentPages: number,
  sheetSize = 'A4 folded to A5',
  foldDirection: 'left-to-right' | 'top-to-bottom' = 'left-to-right'
): BookletImpositionPlan {
  if (!Number.isInteger(contentPages) || contentPages < 1 || contentPages > 512) {
    return {
      ok: false,
      error: 'Content page count must be an integer between 1 and 512.',
      contentPages: 0,
      paddedTotalPages: 0,
      blankPagesAdded: 0,
      sheetCount: 0,
      foldDirection,
      sheetSize,
      sheets: [],
    };
  }
  const paddedTotalPages = Math.ceil(contentPages / 4) * 4;
  const blankPagesAdded = paddedTotalPages - contentPages;
  const sheetCount = paddedTotalPages / 4;
  const pageOrBlank = (p: number) => (p <= contentPages ? p : null);
  const sheets: BookletSheetPairing[] = [];
  for (let s = 0; s < sheetCount; s++) {
    const outerHigh = paddedTotalPages - s * 2;
    const outerLow = 1 + s * 2;
    const innerLow = outerLow + 1;
    const innerHigh = outerHigh - 1;
    sheets.push({
      sheetNumber: s + 1,
      frontLeft: pageOrBlank(outerHigh),
      frontRight: pageOrBlank(outerLow),
      backLeft: pageOrBlank(innerLow),
      backRight: pageOrBlank(innerHigh),
    });
  }
  return {
    ok: true,
    contentPages,
    paddedTotalPages,
    blankPagesAdded,
    sheetCount,
    foldDirection,
    sheetSize,
    sheets,
  };
}

// 929. Bleed and Trim Calculator
export interface BleedTrimResult {
  ok: boolean;
  error?: string;
  finishedWidthMm: number;
  finishedHeightMm: number;
  trimBoxWidthMm: number;
  trimBoxHeightMm: number;
  artworkWidthMm: number;
  artworkHeightMm: number;
  safeWidthMm: number;
  safeHeightMm: number;
}

export function calculateBleedAndTrim(
  finishedWidthMm: number,
  finishedHeightMm: number,
  bleedMm: number,
  safeMarginMm: number,
  trimAllowanceMm: number
): BleedTrimResult {
  if (
    [finishedWidthMm, finishedHeightMm, bleedMm, safeMarginMm, trimAllowanceMm].some(
      (n) => !Number.isFinite(n) || n < 0
    ) ||
    finishedWidthMm <= 0 ||
    finishedHeightMm <= 0
  ) {
    return {
      ok: false,
      error: 'Finished dimensions must be positive and allowances must be non-negative.',
      finishedWidthMm: 0,
      finishedHeightMm: 0,
      trimBoxWidthMm: 0,
      trimBoxHeightMm: 0,
      artworkWidthMm: 0,
      artworkHeightMm: 0,
      safeWidthMm: 0,
      safeHeightMm: 0,
    };
  }
  const safeWidthMm = Number((finishedWidthMm - 2 * safeMarginMm).toFixed(2));
  const safeHeightMm = Number((finishedHeightMm - 2 * safeMarginMm).toFixed(2));
  if (safeWidthMm <= 0 || safeHeightMm <= 0) {
    return {
      ok: false,
      error: 'Safe margin is too large for the finished page dimensions.',
      finishedWidthMm,
      finishedHeightMm,
      trimBoxWidthMm: finishedWidthMm,
      trimBoxHeightMm: finishedHeightMm,
      artworkWidthMm: 0,
      artworkHeightMm: 0,
      safeWidthMm,
      safeHeightMm,
    };
  }
  return {
    ok: true,
    finishedWidthMm: Number(finishedWidthMm.toFixed(2)),
    finishedHeightMm: Number(finishedHeightMm.toFixed(2)),
    trimBoxWidthMm: Number((finishedWidthMm + 2 * trimAllowanceMm).toFixed(2)),
    trimBoxHeightMm: Number((finishedHeightMm + 2 * trimAllowanceMm).toFixed(2)),
    artworkWidthMm: Number((finishedWidthMm + 2 * bleedMm + 2 * trimAllowanceMm).toFixed(2)),
    artworkHeightMm: Number((finishedHeightMm + 2 * bleedMm + 2 * trimAllowanceMm).toFixed(2)),
    safeWidthMm,
    safeHeightMm,
  };
}

// 930. Print Resolution Checker
export interface PpiCheckResult {
  ok: boolean;
  error?: string;
  widthInches: number;
  heightInches: number;
  ppiX: number;
  ppiY: number;
  effectivePpi: number;
  aspectMismatchPct: number;
  suitability: 'High quality print (300+ PPI)' | 'Standard print (200–299 PPI)' | 'Large format / distant view (150–199 PPI)' | 'Low resolution (<150 PPI)';
  guidance: string;
}

export function calculateEffectivePpi(
  pixelWidth: number,
  pixelHeight: number,
  physicalWidth: number,
  physicalHeight: number,
  unit: 'mm' | 'in' = 'mm'
): PpiCheckResult {
  if (
    [pixelWidth, pixelHeight, physicalWidth, physicalHeight].some((n) => !Number.isFinite(n) || n <= 0)
  ) {
    return {
      ok: false,
      error: 'Pixel dimensions and target print dimensions must all be greater than zero.',
      widthInches: 0,
      heightInches: 0,
      ppiX: 0,
      ppiY: 0,
      effectivePpi: 0,
      aspectMismatchPct: 0,
      suitability: 'Low resolution (<150 PPI)',
      guidance: 'Enter valid image pixels and print size.',
    };
  }
  const widthInches = unit === 'in' ? physicalWidth : physicalWidth / 25.4;
  const heightInches = unit === 'in' ? physicalHeight : physicalHeight / 25.4;
  const ppiX = pixelWidth / widthInches;
  const ppiY = pixelHeight / heightInches;
  const effectivePpi = Math.min(ppiX, ppiY);
  const srcRatio = pixelWidth / pixelHeight;
  const dstRatio = widthInches / heightInches;
  const aspectMismatchPct = (Math.abs(srcRatio - dstRatio) / dstRatio) * 100;

  let suitability: PpiCheckResult['suitability'] = 'Low resolution (<150 PPI)';
  let guidance =
    'Effective PPI is below 150. Fine text and photographic detail will likely appear soft or pixelated at handheld viewing distances. Upscaling pixel dimensions does NOT restore missing detail.';
  if (effectivePpi >= 300) {
    suitability = 'High quality print (300+ PPI)';
    guidance = 'Meets standard 300 PPI close-up magazine, brochure, and photo print guidelines.';
  } else if (effectivePpi >= 200) {
    suitability = 'Standard print (200–299 PPI)';
    guidance = 'Acceptable for general flyers and everyday printing, though ultra-fine detail is below 300 PPI.';
  } else if (effectivePpi >= 150) {
    suitability = 'Large format / distant view (150–199 PPI)';
    guidance = 'Best reserved for wall posters or banners viewed from at least an arm length away.';
  }

  return {
    ok: true,
    widthInches: Number(widthInches.toFixed(2)),
    heightInches: Number(heightInches.toFixed(2)),
    ppiX: Number(ppiX.toFixed(1)),
    ppiY: Number(ppiY.toFixed(1)),
    effectivePpi: Number(effectivePpi.toFixed(1)),
    aspectMismatchPct: Number(aspectMismatchPct.toFixed(1)),
    suitability,
    guidance,
  };
}

// 932. Typography Scale Generator
export interface TypeScaleRow {
  step: number;
  role: string;
  token: string;
  px: number;
  rem: number;
}

export function generateTypographyScale(
  basePx: number,
  ratio: number,
  stepsAbove = 5,
  stepsBelow = 2
): {rows: TypeScaleRow[]; css: string} {
  const safeBase = Number.isFinite(basePx) && basePx > 4 ? basePx : 16;
  const safeRatio = Number.isFinite(ratio) && ratio > 1 ? ratio : 1.25;
  const above = Math.max(1, Math.min(10, Math.round(stepsAbove)));
  const below = Math.max(0, Math.min(4, Math.round(stepsBelow)));

  const roleForStep = (step: number) => {
    if (step === 0) return 'Body / Base';
    if (step === 1) return 'Lead / H6';
    if (step === 2) return 'H5';
    if (step === 3) return 'H4';
    if (step === 4) return 'H3';
    if (step === 5) return 'H2';
    if (step >= 6) return `Display / H1 (+${step})`;
    if (step === -1) return 'Small / Caption';
    return `Micro (${step})`;
  };

  const rows: TypeScaleRow[] = [];
  for (let s = above; s >= -below; s--) {
    const px = safeBase * Math.pow(safeRatio, s);
    rows.push({
      step: s,
      role: roleForStep(s),
      token: s >= 0 ? `--text-step-${s}` : `--text-step-n${Math.abs(s)}`,
      px: Number(px.toFixed(2)),
      rem: Number((px / 16).toFixed(3)),
    });
  }

  const css = [
    ':root {',
    `  --type-base: ${safeBase}px;`,
    `  --type-ratio: ${safeRatio};`,
    ...rows.map((r) => `  ${r.token}: ${r.rem}rem; /* ${r.px}px - ${r.role} */`),
    '}',
  ].join('\n');

  return {rows, css};
}

// 933. Line Length Optimiser
export function estimateLineLength(
  containerWidthPx: number,
  fontSizePx: number,
  avgCharWidthRatio = 0.5
): {
  cpl: number;
  widthInches: number;
  rating: 'Too narrow (<45 CPL)' | 'Optimal (45–75 CPL)' | 'Slightly wide (76–90 CPL)' | 'Too wide (>90 CPL)';
  guidance: string;
} {
  const w = Math.max(120, containerWidthPx);
  const f = Math.max(8, fontSizePx);
  const charPx = Math.max(3, f * Math.max(0.35, Math.min(0.8, avgCharWidthRatio)));
  const cpl = Math.round(w / charPx);
  const widthInches = Number((w / 96).toFixed(2));
  let rating: 'Too narrow (<45 CPL)' | 'Optimal (45–75 CPL)' | 'Slightly wide (76–90 CPL)' | 'Too wide (>90 CPL)' =
    'Optimal (45–75 CPL)';
  let guidance = 'Falls within the widely recommended 45–75 characters-per-line reading measure.';
  if (cpl < 45) {
    rating = 'Too narrow (<45 CPL)';
    guidance = 'Frequent line breaks may disrupt reading rhythm; widen the container or reduce font size.';
  } else if (cpl > 90) {
    rating = 'Too wide (>90 CPL)';
    guidance = 'Long lines make tracking back to the next line harder; target 60–75 CPL (around 60ch–68ch).';
  } else if (cpl > 75) {
    rating = 'Slightly wide (76–90 CPL)';
    guidance = 'Readable for desktop layouts, though narrowing slightly toward 65 CPL can improve comfort.';
  }
  return {cpl, widthInches, rating, guidance};
}

// 934. Document Grid Generator
export function generateDocumentGridSpec(input: {
  pageWidthMm: number;
  pageHeightMm: number;
  columns: number;
  gutterMm: number;
  marginTopMm: number;
  marginRightMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  baselineStepPx: number;
}) {
  const cols = Math.max(1, Math.min(24, Math.round(input.columns)));
  const contentWidthMm = Math.max(
    1,
    Number((input.pageWidthMm - input.marginLeftMm - input.marginRightMm).toFixed(2))
  );
  const contentHeightMm = Math.max(
    1,
    Number((input.pageHeightMm - input.marginTopMm - input.marginBottomMm).toFixed(2))
  );
  const totalGuttersMm = (cols - 1) * Math.max(0, input.gutterMm);
  const columnWidthMm = Number(Math.max(0, (contentWidthMm - totalGuttersMm) / cols).toFixed(2));
  const css = [
    '.doc-page-grid {',
    `  width: ${input.pageWidthMm}mm;`,
    `  min-height: ${input.pageHeightMm}mm;`,
    `  padding: ${input.marginTopMm}mm ${input.marginRightMm}mm ${input.marginBottomMm}mm ${input.marginLeftMm}mm;`,
    '  display: grid;',
    `  grid-template-columns: repeat(${cols}, minmax(0, 1fr));`,
    `  column-gap: ${input.gutterMm}mm;`,
    `  background-image: linear-gradient(to bottom, rgba(59,130,246,0.12) 1px, transparent 1px);`,
    `  background-size: 100% ${Math.max(4, input.baselineStepPx)}px;`,
    '}',
  ].join('\n');
  return {
    columns: cols,
    contentWidthMm,
    contentHeightMm,
    columnWidthMm,
    baselineStepPx: Math.max(4, input.baselineStepPx),
    css,
  };
}

// 935. Print Colour Separation Planner (Naive device-independent RGB -> CMYK)
export function hexToRgb(hex: string): {r: number; g: number; b: number; hex: string} | null {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    return {
      r,
      g,
      b,
      hex: `#${cleaned[0]}${cleaned[0]}${cleaned[1]}${cleaned[1]}${cleaned[2]}${cleaned[2]}`.toUpperCase(),
    };
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return {
      r: parseInt(cleaned.slice(0, 2), 16),
      g: parseInt(cleaned.slice(2, 4), 16),
      b: parseInt(cleaned.slice(4, 6), 16),
      hex: `#${cleaned.toUpperCase()}`,
    };
  }
  return null;
}

export function convertRgbToNaiveCmyk(r: number, g: number, b: number): {
  c: number;
  m: number;
  y: number;
  k: number;
  totalInkPct: number;
} {
  const rn = Math.max(0, Math.min(255, r)) / 255;
  const gn = Math.max(0, Math.min(255, g)) / 255;
  const bn = Math.max(0, Math.min(255, b)) / 255;
  const k = 1 - Math.max(rn, gn, bn);
  if (k >= 0.999999) {
    return {c: 0, m: 0, y: 0, k: 100, totalInkPct: 100};
  }
  const c = ((1 - rn - k) / (1 - k)) * 100;
  const m = ((1 - gn - k) / (1 - k)) * 100;
  const y = ((1 - bn - k) / (1 - k)) * 100;
  const kPct = k * 100;
  return {
    c: Number(c.toFixed(1)),
    m: Number(m.toFixed(1)),
    y: Number(y.toFixed(1)),
    k: Number(kPct.toFixed(1)),
    totalInkPct: Number((c + m + y + kPct).toFixed(1)),
  };
}

// 938. Colour Harmony Planner
export type HarmonyScheme =
  | 'complementary'
  | 'analogous'
  | 'triadic'
  | 'split-complementary'
  | 'monochromatic';

export interface HarmonySwatch {
  label: string;
  hex: string;
  rgb: {r: number; g: number; b: number};
  hsl: {h: number; s: number; l: number};
  contrastOnWhite: number;
  contrastOnBlack: number;
}

export function rgbToHsl(r: number, g: number, b: number): {h: number; s: number; l: number} {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return {h: Math.round(h * 360) % 360, s: Math.round(s * 100), l: Math.round(l * 100)};
}

export function hslToRgb(h: number, s: number, l: number): {r: number; g: number; b: number; hex: string} {
  const hn = (((h % 360) + 360) % 360) / 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  let r: number, g: number, b: number;
  if (sn === 0) {
    r = g = b = ln;
  } else {
    const hue2rgb = (p: number, q: number, t: number) => {
      let tt = t;
      if (tt < 0) tt += 1;
      if (tt > 1) tt -= 1;
      if (tt < 1 / 6) return p + (q - p) * 6 * tt;
      if (tt < 1 / 2) return q;
      if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
      return p;
    };
    const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
    const p = 2 * ln - q;
    r = hue2rgb(p, q, hn + 1 / 3);
    g = hue2rgb(p, q, hn);
    b = hue2rgb(p, q, hn - 1 / 3);
  }
  const ri = Math.round(r * 255);
  const gi = Math.round(g * 255);
  const bi = Math.round(b * 255);
  const hex =
    '#' +
    [ri, gi, bi]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
  return {r: ri, g: gi, b: bi, hex};
}

function relativeLuminance(r: number, g: number, b: number): number {
  const norm = [r, g, b].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * norm[0] + 0.7152 * norm[1] + 0.0722 * norm[2];
}

function contrastRatio(lum1: number, lum2: number): number {
  const hi = Math.max(lum1, lum2);
  const lo = Math.min(lum1, lum2);
  return Number(((hi + 0.05) / (lo + 0.05)).toFixed(2));
}

export function generateColourHarmony(baseHex: string, scheme: HarmonyScheme): HarmonySwatch[] {
  const baseRgb = hexToRgb(baseHex) || {r: 37, g: 99, b: 235, hex: '#2563EB'};
  const baseHsl = rgbToHsl(baseRgb.r, baseRgb.g, baseRgb.b);

  const specs: Array<{label: string; h: number; s: number; l: number}> = [{label: 'Base', ...baseHsl}];
  if (scheme === 'complementary') {
    specs.push({label: 'Complement (+180°)', h: baseHsl.h + 180, s: baseHsl.s, l: baseHsl.l});
  } else if (scheme === 'analogous') {
    specs.push({label: 'Analogous (-30°)', h: baseHsl.h - 30, s: baseHsl.s, l: baseHsl.l});
    specs.push({label: 'Analogous (+30°)', h: baseHsl.h + 30, s: baseHsl.s, l: baseHsl.l});
  } else if (scheme === 'triadic') {
    specs.push({label: 'Triad (+120°)', h: baseHsl.h + 120, s: baseHsl.s, l: baseHsl.l});
    specs.push({label: 'Triad (+240°)', h: baseHsl.h + 240, s: baseHsl.s, l: baseHsl.l});
  } else if (scheme === 'split-complementary') {
    specs.push({label: 'Split (+150°)', h: baseHsl.h + 150, s: baseHsl.s, l: baseHsl.l});
    specs.push({label: 'Split (+210°)', h: baseHsl.h + 210, s: baseHsl.s, l: baseHsl.l});
  } else {
    specs.push({label: 'Tint (+20% L)', h: baseHsl.h, s: baseHsl.s, l: Math.min(92, baseHsl.l + 20)});
    specs.push({label: 'Shade (-20% L)', h: baseHsl.h, s: baseHsl.s, l: Math.max(12, baseHsl.l - 20)});
    specs.push({label: 'Muted (-25% S)', h: baseHsl.h, s: Math.max(10, baseHsl.s - 25), l: baseHsl.l});
  }

  return specs.map((sp) => {
    const out = hslToRgb(sp.h, sp.s, sp.l);
    const outHsl = rgbToHsl(out.r, out.g, out.b);
    const lum = relativeLuminance(out.r, out.g, out.b);
    return {
      label: sp.label,
      hex: out.hex,
      rgb: {r: out.r, g: out.g, b: out.b},
      hsl: outHsl,
      contrastOnWhite: contrastRatio(lum, 1),
      contrastOnBlack: contrastRatio(lum, 0),
    };
  });
}

// 941. Poster Dimension Planner
export function calculatePosterSpecs(input: {
  width: number;
  height: number;
  unit: 'mm' | 'in';
  orientation: 'portrait' | 'landscape';
  dpi: number;
  bleedMm: number;
  safeMarginMm: number;
}) {
  const rawW = input.unit === 'in' ? input.width * 25.4 : input.width;
  const rawH = input.unit === 'in' ? input.height * 25.4 : input.height;
  const minDim = Math.min(rawW, rawH);
  const maxDim = Math.max(rawW, rawH);
  const finishedWmm = Number((input.orientation === 'portrait' ? minDim : maxDim).toFixed(2));
  const finishedHmm = Number((input.orientation === 'portrait' ? maxDim : minDim).toFixed(2));
  const dpi = Math.max(72, input.dpi);
  const artworkWmm = Number((finishedWmm + 2 * input.bleedMm).toFixed(2));
  const artworkHmm = Number((finishedHmm + 2 * input.bleedMm).toFixed(2));
  const pixelWidth = Math.round((artworkWmm / 25.4) * dpi);
  const pixelHeight = Math.round((artworkHmm / 25.4) * dpi);
  const safeWidthMm = Number(Math.max(0, finishedWmm - 2 * input.safeMarginMm).toFixed(2));
  const safeHeightMm = Number(Math.max(0, finishedHmm - 2 * input.safeMarginMm).toFixed(2));
  return {
    finishedWmm,
    finishedHmm,
    artworkWmm,
    artworkHmm,
    safeWidthMm,
    safeHeightMm,
    pixelWidth,
    pixelHeight,
    dpi,
  };
}

// 942. Presentation Slide Grid Planner
export function generateSlideGridSpec(input: {
  aspect: '16:9' | '4:3' | 'custom';
  customWidthPx: number;
  customHeightPx: number;
  columns: number;
  gutterPx: number;
  marginPx: number;
}) {
  const widthPx =
    input.aspect === '16:9' ? 1920 : input.aspect === '4:3' ? 1440 : Math.max(320, input.customWidthPx);
  const heightPx =
    input.aspect === '16:9' ? 1080 : input.aspect === '4:3' ? 1080 : Math.max(240, input.customHeightPx);
  const cols = Math.max(1, Math.min(24, Math.round(input.columns)));
  const contentW = Math.max(1, widthPx - input.marginPx * 2);
  const contentH = Math.max(1, heightPx - input.marginPx * 2);
  const colW = Number(((contentW - (cols - 1) * input.gutterPx) / cols).toFixed(1));
  const css = [
    '.slide-canvas {',
    `  width: ${widthPx}px;`,
    `  height: ${heightPx}px;`,
    `  padding: ${input.marginPx}px;`,
    '  display: grid;',
    `  grid-template-columns: repeat(${cols}, minmax(0, 1fr));`,
    `  gap: ${input.gutterPx}px;`,
    '}',
  ].join('\n');
  return {widthPx, heightPx, cols, contentW, contentH, colW, css};
}

// 944. Document Page Numbering Planner
export interface NumberingSection {
  id: string;
  name: string;
  role: 'front-matter' | 'body' | 'appendix';
  format: 'roman-lower' | 'roman-upper' | 'arabic' | 'none';
  startAt: number;
  pageCount: number;
  prefix?: string;
}

export function toRomanNumeral(num: number): string {
  if (!Number.isInteger(num) || num <= 0 || num > 3999) return String(num);
  const table: Array<[number, string]> = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let rem = num;
  let out = '';
  for (const [val, sym] of table) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return out;
}

export function buildPageNumberingPlan(sections: NumberingSection[]) {
  const entries: Array<{
    physicalPage: number;
    sectionName: string;
    role: string;
    displayLabel: string;
  }> = [];
  let physical = 1;
  for (const sec of sections) {
    const count = Math.max(0, Math.min(500, Math.round(sec.pageCount)));
    for (let i = 0; i < count; i++) {
      const n = sec.startAt + i;
      let label = '';
      if (sec.format === 'none') label = '(unnumbered)';
      else if (sec.format === 'roman-lower') label = `${sec.prefix || ''}${toRomanNumeral(n).toLowerCase()}`;
      else if (sec.format === 'roman-upper') label = `${sec.prefix || ''}${toRomanNumeral(n)}`;
      else label = `${sec.prefix || ''}${n}`;
      entries.push({
        physicalPage: physical++,
        sectionName: sec.name,
        role: sec.role,
        displayLabel: label,
      });
    }
  }
  return {totalPhysicalPages: entries.length, entries};
}

// 945. Document Content Inventory
export interface ParsedDocumentInventory {
  headings: Array<{level: number; text: string; line: number}>;
  tables: number;
  images: Array<{alt: string; src: string}>;
  figures: string[];
  captions: string[];
  references: string[];
  appendices: string[];
}

export function parseDocumentContentInventory(source: string): ParsedDocumentInventory {
  const lines = source.split(/\r?\n/);
  const headings: ParsedDocumentInventory['headings'] = [];
  const images: ParsedDocumentInventory['images'] = [];
  const figures: string[] = [];
  const captions: string[] = [];
  const references: string[] = [];
  const appendices: string[] = [];
  let tables = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const hm = line.match(/^(#{1,6})\s+(.+)$/);
    if (hm) {
      headings.push({level: hm[1].length, text: hm[2].trim(), line: i + 1});
      if (/^appendix\b/i.test(hm[2])) appendices.push(hm[2].trim());
    }
    if (/^\|.+\|$/.test(line) && i + 1 < lines.length && /^\|[\s:-]+\|/.test(lines[i + 1].trim())) {
      tables++;
    }
    for (const m of line.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)) {
      images.push({alt: m[1] || 'Untitled image', src: m[2]});
    }
    if (/^(figure|fig\.?)\s+\d+/i.test(line)) {
      figures.push(line);
    }
    if (/^(caption|table\s+\d+)\s*[:.-]/i.test(line)) {
      captions.push(line);
    }
    if (/^(\[\d+\]|doi:|https?:\/\/)/i.test(line)) {
      references.push(line);
    }
  }
  return {headings, tables, images, figures, captions, references, appendices};
}

// 946. Print Paper Usage Calculator
export interface PaperUsageResult {
  ok: boolean;
  error?: string;
  itemsPerSheet: number;
  cols: number;
  rows: number;
  rotated: boolean;
  sheetsRequired: number;
  totalPrintedSlots: number;
  unusedSlots: number;
  areaUtilisationPct: number;
  wastePct: number;
}

export function calculatePrintPaperUsage(input: {
  itemWidthMm: number;
  itemHeightMm: number;
  sheetWidthMm: number;
  sheetHeightMm: number;
  marginMm: number;
  gutterMm: number;
  quantity: number;
  allowRotation: boolean;
}): PaperUsageResult {
  const fail = (error: string): PaperUsageResult => ({
    ok: false,
    error,
    itemsPerSheet: 0,
    cols: 0,
    rows: 0,
    rotated: false,
    sheetsRequired: 0,
    totalPrintedSlots: 0,
    unusedSlots: 0,
    areaUtilisationPct: 0,
    wastePct: 100,
  });

  if (
    input.itemWidthMm <= 0 ||
    input.itemHeightMm <= 0 ||
    input.sheetWidthMm <= 0 ||
    input.sheetHeightMm <= 0 ||
    input.marginMm < 0 ||
    input.gutterMm < 0 ||
    input.quantity < 1
  ) {
    return fail('All dimensions and quantity must be positive (margins/gutter >= 0).');
  }

  const availW = input.sheetWidthMm - 2 * input.marginMm;
  const availH = input.sheetHeightMm - 2 * input.marginMm;
  if (availW <= 0 || availH <= 0) return fail('Margins consume the entire press sheet.');

  const fitCount = (avail: number, item: number, gutter: number) =>
    item > avail ? 0 : Math.floor((avail + gutter) / (item + gutter));

  const stdCols = fitCount(availW, input.itemWidthMm, input.gutterMm);
  const stdRows = fitCount(availH, input.itemHeightMm, input.gutterMm);
  const stdTotal = stdCols * stdRows;

  let rotTotal = 0;
  let rotCols = 0;
  let rotRows = 0;
  if (input.allowRotation) {
    rotCols = fitCount(availW, input.itemHeightMm, input.gutterMm);
    rotRows = fitCount(availH, input.itemWidthMm, input.gutterMm);
    rotTotal = rotCols * rotRows;
  }

  const useRotated = input.allowRotation && rotTotal > stdTotal;
  const cols = useRotated ? rotCols : stdCols;
  const rows = useRotated ? rotRows : stdRows;
  const itemsPerSheet = useRotated ? rotTotal : stdTotal;

  if (itemsPerSheet <= 0) {
    return fail('Finished item is too large to fit inside the printable press sheet area.');
  }

  const sheetsRequired = Math.ceil(input.quantity / itemsPerSheet);
  const totalPrintedSlots = sheetsRequired * itemsPerSheet;
  const unusedSlots = totalPrintedSlots - input.quantity;
  const usedArea = itemsPerSheet * input.itemWidthMm * input.itemHeightMm;
  const sheetArea = input.sheetWidthMm * input.sheetHeightMm;
  const areaUtilisationPct = Number(((usedArea / sheetArea) * 100).toFixed(1));
  const wastePct = Number((100 - areaUtilisationPct).toFixed(1));

  return {
    ok: true,
    itemsPerSheet,
    cols,
    rows,
    rotated: useRotated,
    sheetsRequired,
    totalPrintedSlots,
    unusedSlots,
    areaUtilisationPct,
    wastePct,
  };
}

// 947. Label Sheet Layout Planner
export interface LabelBoxSpec {
  row: number;
  col: number;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
}

export interface LabelSheetResult {
  ok: boolean;
  error?: string;
  fitsSheet: boolean;
  totalLabelsPerSheet: number;
  requiredWidthMm: number;
  requiredHeightMm: number;
  boxes: LabelBoxSpec[];
}

export function calculateLabelSheetLayout(input: {
  sheetWidthMm: number;
  sheetHeightMm: number;
  labelWidthMm: number;
  labelHeightMm: number;
  hGapMm: number;
  vGapMm: number;
  cols: number;
  rows: number;
  marginLeftMm: number;
  marginTopMm: number;
}): LabelSheetResult {
  const cols = Math.max(1, Math.min(30, Math.round(input.cols)));
  const rows = Math.max(1, Math.min(40, Math.round(input.rows)));
  if (input.labelWidthMm <= 0 || input.labelHeightMm <= 0 || input.sheetWidthMm <= 0 || input.sheetHeightMm <= 0) {
    return {
      ok: false,
      error: 'Sheet and label dimensions must be positive.',
      fitsSheet: false,
      totalLabelsPerSheet: 0,
      requiredWidthMm: 0,
      requiredHeightMm: 0,
      boxes: [],
    };
  }
  const requiredWidthMm = Number(
    (input.marginLeftMm + cols * input.labelWidthMm + Math.max(0, cols - 1) * input.hGapMm).toFixed(2)
  );
  const requiredHeightMm = Number(
    (input.marginTopMm + rows * input.labelHeightMm + Math.max(0, rows - 1) * input.vGapMm).toFixed(2)
  );
  const fitsSheet = requiredWidthMm <= input.sheetWidthMm + 0.01 && requiredHeightMm <= input.sheetHeightMm + 0.01;
  const boxes: LabelBoxSpec[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      boxes.push({
        row: r + 1,
        col: c + 1,
        xMm: Number((input.marginLeftMm + c * (input.labelWidthMm + input.hGapMm)).toFixed(2)),
        yMm: Number((input.marginTopMm + r * (input.labelHeightMm + input.vGapMm)).toFixed(2)),
        widthMm: input.labelWidthMm,
        heightMm: input.labelHeightMm,
      });
    }
  }
  return {
    ok: true,
    fitsSheet,
    totalLabelsPerSheet: cols * rows,
    requiredWidthMm,
    requiredHeightMm,
    boxes,
  };
}

// 948. Document Revision Comparison
export function compareDocumentRevisions(beforeText: string, afterText: string) {
  const wordDiffs = diffWords(beforeText, afterText);
  const lineDiffs = diffLines(beforeText, afterText);
  const extractHeadings = (txt: string) =>
    txt
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /^#{1,6}\s+/.test(l));
  const beforeHeadings = extractHeadings(beforeText);
  const afterHeadings = extractHeadings(afterText);
  const addedHeadings = afterHeadings.filter((h) => !beforeHeadings.includes(h));
  const removedHeadings = beforeHeadings.filter((h) => !afterHeadings.includes(h));

  let addedWords = 0;
  let removedWords = 0;
  for (const part of wordDiffs) {
    const wc = part.value.trim().split(/\s+/).filter(Boolean).length;
    if (part.added) addedWords += wc;
    else if (part.removed) removedWords += wc;
  }

  return {
    wordDiffs,
    lineDiffs,
    addedWords,
    removedWords,
    addedHeadings,
    removedHeadings,
  };
}

// 950. Print Production Cost Estimator
export interface PrintCostInput {
  quantity: number;
  paperCost: number;
  paperPerCopy: boolean;
  inkCost: number;
  inkPerCopy: boolean;
  bindingCost: number;
  bindingPerCopy: boolean;
  finishingCost: number;
  finishingPerCopy: boolean;
  labourCost: number;
  additionalExpenses: number;
}

export function calculatePrintProductionCost(input: PrintCostInput) {
  const qty = Math.max(1, Math.round(input.quantity));
  const vals = [
    input.paperCost,
    input.inkCost,
    input.bindingCost,
    input.finishingCost,
    input.labourCost,
    input.additionalExpenses,
  ];
  if (vals.some((v) => !Number.isFinite(v) || v < 0)) {
    return {ok: false as const, error: 'All cost inputs must be non-negative numbers.', totalCost: 0, perCopyCost: 0, lines: []};
  }
  const calc = (amt: number, perCopy: boolean) =>
    perCopy ? new Decimal(amt).mul(qty) : new Decimal(amt);

  const paper = calc(input.paperCost, input.paperPerCopy);
  const ink = calc(input.inkCost, input.inkPerCopy);
  const binding = calc(input.bindingCost, input.bindingPerCopy);
  const finishing = calc(input.finishingCost, input.finishingPerCopy);
  const labour = new Decimal(input.labourCost);
  const extra = new Decimal(input.additionalExpenses);

  const total = paper.add(ink).add(binding).add(finishing).add(labour).add(extra);
  const perCopy = total.div(qty);

  return {
    ok: true as const,
    quantity: qty,
    totalCost: total.toDecimalPlaces(2).toNumber(),
    perCopyCost: perCopy.toDecimalPlaces(4).toNumber(),
    lines: [
      {label: `Paper (${input.paperPerCopy ? 'per copy' : 'batch'})`, amount: paper.toDecimalPlaces(2).toNumber()},
      {label: `Ink / Printing (${input.inkPerCopy ? 'per copy' : 'batch'})`, amount: ink.toDecimalPlaces(2).toNumber()},
      {label: `Binding (${input.bindingPerCopy ? 'per copy' : 'batch'})`, amount: binding.toDecimalPlaces(2).toNumber()},
      {label: `Finishing (${input.finishingPerCopy ? 'per copy' : 'batch'})`, amount: finishing.toDecimalPlaces(2).toNumber()},
      {label: 'Labour (batch)', amount: labour.toDecimalPlaces(2).toNumber()},
      {label: 'Additional expenses', amount: extra.toDecimalPlaces(2).toNumber()},
    ],
  };
}

// =========================================================================
// PDF EXPORTS (pdf-lib) FOR SUITE 37
// =========================================================================
const MM_TO_PT = 72 / 25.4;

export async function exportPageLayoutPdf(spec: {
  title: string;
  pageWidthMm: number;
  pageHeightMm: number;
  orientation: 'portrait' | 'landscape';
  marginTopMm: number;
  marginRightMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  columns: number;
  gutterMm: number;
  headerText: string;
  footerText: string;
  blocks: Array<{title: string; colStart: number; colSpan: number; heightMm: number}>;
}): Promise<Uint8Array> {
  const wMm = spec.orientation === 'portrait' ? Math.min(spec.pageWidthMm, spec.pageHeightMm) : Math.max(spec.pageWidthMm, spec.pageHeightMm);
  const hMm = spec.orientation === 'portrait' ? Math.max(spec.pageWidthMm, spec.pageHeightMm) : Math.min(spec.pageWidthMm, spec.pageHeightMm);
  const doc = await PDFDocument.create();
  const page = doc.addPage([wMm * MM_TO_PT, hMm * MM_TO_PT]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const pageW = page.getWidth();
  const pageH = page.getHeight();
  const mL = spec.marginLeftMm * MM_TO_PT;
  const mR = spec.marginRightMm * MM_TO_PT;
  const mT = spec.marginTopMm * MM_TO_PT;
  const mB = spec.marginBottomMm * MM_TO_PT;
  const contentW = Math.max(20, pageW - mL - mR);
  const contentH = Math.max(20, pageH - mT - mB);

  page.drawRectangle({
    x: mL,
    y: mB,
    width: contentW,
    height: contentH,
    borderColor: rgb(0.75, 0.8, 0.9),
    borderWidth: 0.75,
  });

  if (spec.headerText) {
    page.drawText(toWinAnsiSafe(spec.headerText), {
      x: mL,
      y: pageH - mT + 8,
      size: 9,
      font: bold,
      color: rgb(0.35, 0.4, 0.48),
    });
  }
  if (spec.footerText) {
    page.drawText(toWinAnsiSafe(spec.footerText), {
      x: mL,
      y: Math.max(10, mB - 14),
      size: 9,
      font,
      color: rgb(0.35, 0.4, 0.48),
    });
  }

  const cols = Math.max(1, spec.columns);
  const gutterPt = spec.gutterMm * MM_TO_PT;
  const colW = (contentW - (cols - 1) * gutterPt) / cols;

  for (let c = 0; c < cols; c++) {
    page.drawRectangle({
      x: mL + c * (colW + gutterPt),
      y: mB,
      width: colW,
      height: contentH,
      color: rgb(0.94, 0.96, 1),
      opacity: 0.55,
    });
  }

  let cursorY = pageH - mT - 12;
  for (const blk of spec.blocks) {
    const startCol = Math.max(0, Math.min(cols - 1, blk.colStart - 1));
    const span = Math.max(1, Math.min(cols - startCol, blk.colSpan));
    const x = mL + startCol * (colW + gutterPt);
    const w = span * colW + (span - 1) * gutterPt;
    const h = Math.max(24, blk.heightMm * MM_TO_PT);
    if (cursorY - h < mB) break;
    page.drawRectangle({
      x,
      y: cursorY - h,
      width: w,
      height: h,
      borderColor: rgb(0.22, 0.45, 0.85),
      borderWidth: 1,
      color: rgb(0.98, 0.99, 1),
    });
    page.drawText(toWinAnsiSafe(blk.title), {
      x: x + 6,
      y: cursorY - 16,
      size: 10,
      font: bold,
      color: rgb(0.1, 0.16, 0.3),
    });
    cursorY -= h + 10;
  }

  return doc.save();
}

export async function exportSwatchSheetPdf(
  title: string,
  swatches: Array<{hex: string; label: string}>,
  columns = 3
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  page.drawText(toWinAnsiSafe(title || 'Print Colour Swatch Sheet'), {
    x: 42,
    y: 796,
    size: 16,
    font: bold,
    color: rgb(0.08, 0.12, 0.2),
  });
  page.drawText(
    'Note: Screen sRGB previews and office/commercial printed inks may differ without an ICC colour profile.',
    {x: 42, y: 778, size: 8.5, font, color: rgb(0.45, 0.48, 0.55)}
  );

  const cols = Math.max(1, Math.min(5, columns));
  const gap = 12;
  const usableW = 595.28 - 84;
  const cardW = (usableW - (cols - 1) * gap) / cols;
  const cardH = 86;

  swatches.slice(0, cols * 7).forEach((sw, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const x = 42 + c * (cardW + gap);
    const y = 746 - (r + 1) * (cardH + gap);
    const parsed = hexToRgb(sw.hex) || {r: 120, g: 120, b: 120, hex: '#787878'};
    page.drawRectangle({
      x,
      y: y + 30,
      width: cardW,
      height: cardH - 30,
      color: rgb(parsed.r / 255, parsed.g / 255, parsed.b / 255),
      borderColor: rgb(0.82, 0.85, 0.9),
      borderWidth: 0.75,
    });
    page.drawRectangle({
      x,
      y,
      width: cardW,
      height: 30,
      color: rgb(0.98, 0.99, 1),
      borderColor: rgb(0.82, 0.85, 0.9),
      borderWidth: 0.75,
    });
    page.drawText(toWinAnsiSafe(`${parsed.hex} (${parsed.r},${parsed.g},${parsed.b})`), {
      x: x + 6,
      y: y + 17,
      size: 8,
      font: bold,
      color: rgb(0.1, 0.14, 0.22),
    });
    page.drawText(toWinAnsiSafe(sw.label || 'Swatch').slice(0, 26), {
      x: x + 6,
      y: y + 6,
      size: 7.5,
      font,
      color: rgb(0.4, 0.45, 0.52),
    });
  });

  return doc.save();
}

export async function exportWatermarkLayoutPdf(spec: {
  text: string;
  angleDeg: number;
  opacity: number;
  fontSize: number;
  tiled: boolean;
  position: 'center' | 'top-left' | 'bottom-right';
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const txt = toWinAnsiSafe(spec.text || 'CONFIDENTIAL DRAFT');
  const op = Math.max(0.05, Math.min(0.95, spec.opacity));
  const sz = Math.max(12, Math.min(96, spec.fontSize));

  if (spec.tiled) {
    for (let y = 90; y < 790; y += 160) {
      for (let x = 60; x < 540; x += 190) {
        page.drawText(txt, {
          x,
          y,
          size: sz * 0.65,
          font: bold,
          color: rgb(0.4, 0.45, 0.55),
          opacity: op,
          rotate: degrees(spec.angleDeg),
        });
      }
    }
  } else {
    const pos =
      spec.position === 'top-left'
        ? {x: 64, y: 740}
        : spec.position === 'bottom-right'
          ? {x: 300, y: 80}
          : {x: 160, y: 410};
    page.drawText(txt, {
      x: pos.x,
      y: pos.y,
      size: sz,
      font: bold,
      color: rgb(0.35, 0.4, 0.5),
      opacity: op,
      rotate: degrees(spec.angleDeg),
    });
  }
  return doc.save();
}

export async function exportLabelSheetPdf(
  sheetWidthMm: number,
  sheetHeightMm: number,
  boxes: LabelBoxSpec[],
  sampleLabelText = 'Label Preview'
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([sheetWidthMm * MM_TO_PT, sheetHeightMm * MM_TO_PT]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pageH = page.getHeight();
  const safeTxt = toWinAnsiSafe(sampleLabelText);

  for (const b of boxes) {
    const x = b.xMm * MM_TO_PT;
    const w = b.widthMm * MM_TO_PT;
    const h = b.heightMm * MM_TO_PT;
    const y = pageH - (b.yMm + b.heightMm) * MM_TO_PT;
    page.drawRectangle({
      x,
      y,
      width: w,
      height: h,
      borderColor: rgb(0.55, 0.62, 0.72),
      borderWidth: 0.6,
    });
    page.drawText(`${safeTxt} (${b.row},${b.col})`, {
      x: x + 6,
      y: y + h / 2 - 4,
      size: 8,
      font,
      color: rgb(0.25, 0.3, 0.38),
    });
  }
  return doc.save();
}
