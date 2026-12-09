import {dbDelete, dbGetAll, dbPut} from '../../storage/db';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HslColor {
  h: number;
  s: number;
  l: number;
}

export interface HsvColor {
  h: number;
  s: number;
  v: number;
}

export interface CmykColor {
  c: number;
  m: number;
  y: number;
  k: number;
}

export interface LabColor {
  L: number;
  a: number;
  b: number;
}

export interface XyzColor {
  x: number;
  y: number;
  z: number;
}

export type CvdSimulationType =
  | 'normal'
  | 'protanopia'
  | 'deuteranopia'
  | 'tritanopia'
  | 'protanomaly'
  | 'deuteranomaly'
  | 'achromatopsia';

export function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export function normalizeHue(h: number): number {
  const m = ((h % 360) + 360) % 360;
  return Math.round(m * 10) / 10;
}

export function normalizeHex(hex: string): string | null {
  const raw = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(raw)) {
    const exp = raw
      .split('')
      .map((c) => c + c)
      .join('');
    return `#${exp.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(raw)) {
    return `#${raw.toUpperCase()}`;
  }
  return null;
}

export function hexToRgb(hex: string): RgbColor {
  const norm = normalizeHex(hex) || '#3B82F6';
  const n = parseInt(norm.slice(1), 16);
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  };
}

export function rgbToHex({r, g, b}: RgbColor): string {
  const toHex = (v: number) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function rgbToHsl({r, g, b}: RgbColor): HslColor {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  const l = (max + min) / 2;
  let s = 0;
  if (d !== 0) {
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
    h *= 60;
  }
  return {
    h: Math.round(normalizeHue(h)),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToRgb({h, s, l}: HslColor): RgbColor {
  const hn = ((h % 360) + 360) % 360;
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (hn < 60) [rp, gp, bp] = [c, x, 0];
  else if (hn < 120) [rp, gp, bp] = [x, c, 0];
  else if (hn < 180) [rp, gp, bp] = [0, c, x];
  else if (hn < 240) [rp, gp, bp] = [0, x, c];
  else if (hn < 300) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];
  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255),
  };
}

export function hslToHex(hsl: HslColor): string {
  return rgbToHex(hslToRgb(hsl));
}

export function rgbToHsv({r, g, b}: RgbColor): HsvColor {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  const s = max === 0 ? 0 : d / max;
  const v = max;
  if (d !== 0) {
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
    h *= 60;
  }
  return {
    h: Math.round(normalizeHue(h)),
    s: Math.round(s * 100),
    v: Math.round(v * 100),
  };
}

export function hsvToRgb({h, s, v}: HsvColor): RgbColor {
  const hn = ((h % 360) + 360) % 360;
  const sn = clamp(s, 0, 100) / 100;
  const vn = clamp(v, 0, 100) / 100;
  const c = vn * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = vn - c;
  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (hn < 60) [rp, gp, bp] = [c, x, 0];
  else if (hn < 120) [rp, gp, bp] = [x, c, 0];
  else if (hn < 180) [rp, gp, bp] = [0, c, x];
  else if (hn < 240) [rp, gp, bp] = [0, x, c];
  else if (hn < 300) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];
  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255),
  };
}

export function rgbToCmyk({r, g, b}: RgbColor): CmykColor {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;
  const k = 1 - Math.max(rn, gn, bn);
  if (k >= 0.9999) {
    return {c: 0, m: 0, y: 0, k: 100};
  }
  const c = (1 - rn - k) / (1 - k);
  const m = (1 - gn - k) / (1 - k);
  const y = (1 - bn - k) / (1 - k);
  return {
    c: Math.round(c * 100),
    m: Math.round(m * 100),
    y: Math.round(y * 100),
    k: Math.round(k * 100),
  };
}

export function cmykToRgb({c, m, y, k}: CmykColor): RgbColor {
  const cn = clamp(c, 0, 100) / 100;
  const mn = clamp(m, 0, 100) / 100;
  const yn = clamp(y, 0, 100) / 100;
  const kn = clamp(k, 0, 100) / 100;
  return {
    r: Math.round(255 * (1 - cn) * (1 - kn)),
    g: Math.round(255 * (1 - mn) * (1 - kn)),
    b: Math.round(255 * (1 - yn) * (1 - kn)),
  };
}

// IEC 61966-2-1 sRGB linearization
export function srgbChannelToLinear(c255: number): number {
  const v = clamp(c255, 0, 255) / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

export function linearChannelToSrgb(lin: number): number {
  const clamped = clamp(lin, 0, 1);
  const s = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.round(clamp(s, 0, 1) * 255);
}

// CIE XYZ (D65 2-degree standard observer, scaled 0..100)
const D65_XN = 95.047;
const D65_YN = 100.0;
const D65_ZN = 108.883;

export function rgbToXyzD65({r, g, b}: RgbColor): XyzColor {
  const rl = srgbChannelToLinear(r);
  const gl = srgbChannelToLinear(g);
  const bl = srgbChannelToLinear(b);
  return {
    x: (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) * 100,
    y: (rl * 0.2126729 + gl * 0.7151522 + bl * 0.072175) * 100,
    z: (rl * 0.0193339 + gl * 0.119192 + bl * 0.9503041) * 100,
  };
}

export function xyzD65ToRgbUnclamped({x, y, z}: XyzColor): {rgb: RgbColor; inSrgbGamut: boolean} {
  const xn = x / 100;
  const yn = y / 100;
  const zn = z / 100;
  const rl = xn * 3.2404542 + yn * -1.5371385 + zn * -0.4985314;
  const gl = xn * -0.969266 + yn * 1.8760108 + zn * 0.041556;
  const bl = xn * 0.0556434 + yn * -0.2040259 + zn * 1.0572252;
  const eps = 0.0005;
  const inSrgbGamut =
    rl >= -eps && rl <= 1 + eps && gl >= -eps && gl <= 1 + eps && bl >= -eps && bl <= 1 + eps;
  return {
    rgb: {
      r: linearChannelToSrgb(rl),
      g: linearChannelToSrgb(gl),
      b: linearChannelToSrgb(bl),
    },
    inSrgbGamut,
  };
}

export function xyzToChromaticityXy(xyz: XyzColor): {x: number; y: number} {
  const sum = xyz.x + xyz.y + xyz.z;
  if (sum <= 1e-6) {
    return {x: 0.3127, y: 0.329}; // D65 white point
  }
  return {
    x: xyz.x / sum,
    y: xyz.y / sum,
  };
}

export function rgbToLab(rgb: RgbColor): LabColor {
  const xyz = rgbToXyzD65(rgb);
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27) * t / 116 + 16 / 116);
  const fx = f(xyz.x / D65_XN);
  const fy = f(xyz.y / D65_YN);
  const fz = f(xyz.z / D65_ZN);
  return {
    L: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

export function labToXyzD65({L, a, b}: LabColor): XyzColor {
  const fy = (L + 16) / 116;
  const fx = a / 500 + fy;
  const fz = fy - b / 200;
  const eps = 216 / 24389;
  const kappa = 24389 / 27;
  const xr = fx * fx * fx > eps ? fx * fx * fx : (116 * fx - 16) / kappa;
  const yr = L > kappa * eps ? Math.pow((L + 16) / 116, 3) : L / kappa;
  const zr = fz * fz * fz > eps ? fz * fz * fz : (116 * fz - 16) / kappa;
  return {
    x: xr * D65_XN,
    y: yr * D65_YN,
    z: zr * D65_ZN,
  };
}

export function labToRgb(lab: LabColor): {rgb: RgbColor; inSrgbGamut: boolean} {
  return xyzD65ToRgbUnclamped(labToXyzD65(lab));
}

export function deltaE76(lab1: LabColor, lab2: LabColor): number {
  const dL = lab1.L - lab2.L;
  const da = lab1.a - lab2.a;
  const db = lab1.b - lab2.b;
  return Math.sqrt(dL * dL + da * da + db * db);
}

export function deltaE94(lab1: LabColor, lab2: LabColor): number {
  const dL = lab1.L - lab2.L;
  const da = lab1.a - lab2.a;
  const db = lab1.b - lab2.b;
  const C1 = Math.sqrt(lab1.a * lab1.a + lab1.b * lab1.b);
  const C2 = Math.sqrt(lab2.a * lab2.a + lab2.b * lab2.b);
  const dC = C1 - C2;
  const dH2 = Math.max(0, da * da + db * db - dC * dC);
  const sL = 1;
  const sC = 1 + 0.045 * C1;
  const sH = 1 + 0.015 * C1;
  return Math.sqrt(
    Math.pow(dL / sL, 2) + Math.pow(dC / sC, 2) + dH2 / (sH * sH)
  );
}

// Sharma, Wu, Dalal (2005) CIEDE2000 reference implementation
export function deltaE2000(lab1: LabColor, lab2: LabColor): number {
  const deg2rad = (d: number) => (d * Math.PI) / 180;
  const rad2deg = (r: number) => (r * 180) / Math.PI;

  const C1 = Math.sqrt(lab1.a * lab1.a + lab1.b * lab1.b);
  const C2 = Math.sqrt(lab2.a * lab2.a + lab2.b * lab2.b);
  const Cbar = (C1 + C2) / 2;
  const Cbar7 = Math.pow(Cbar, 7);
  const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + Math.pow(25, 7))));

  const a1p = (1 + G) * lab1.a;
  const a2p = (1 + G) * lab2.a;
  const C1p = Math.sqrt(a1p * a1p + lab1.b * lab1.b);
  const C2p = Math.sqrt(a2p * a2p + lab2.b * lab2.b);

  const huePrime = (b: number, ap: number) => {
    if (b === 0 && ap === 0) return 0;
    const deg = rad2deg(Math.atan2(b, ap));
    return deg >= 0 ? deg : deg + 360;
  };
  const h1p = huePrime(lab1.b, a1p);
  const h2p = huePrime(lab2.b, a2p);

  const dLp = lab2.L - lab1.L;
  const dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) {
    const diff = h2p - h1p;
    if (Math.abs(diff) <= 180) dhp = diff;
    else if (diff > 180) dhp = diff - 360;
    else dhp = diff + 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(deg2rad(dhp / 2));

  const Lbarp = (lab1.L + lab2.L) / 2;
  const Cbarp = (C1p + C2p) / 2;
  let Hbarp = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) <= 180) Hbarp = (h1p + h2p) / 2;
    else if (h1p + h2p < 360) Hbarp = (h1p + h2p + 360) / 2;
    else Hbarp = (h1p + h2p - 360) / 2;
  }

  const T =
    1 -
    0.17 * Math.cos(deg2rad(Hbarp - 30)) +
    0.24 * Math.cos(deg2rad(2 * Hbarp)) +
    0.32 * Math.cos(deg2rad(3 * Hbarp + 6)) -
    0.2 * Math.cos(deg2rad(4 * Hbarp - 63));

  const dTheta = 30 * Math.exp(-Math.pow((Hbarp - 275) / 25, 2));
  const Cbarp7 = Math.pow(Cbarp, 7);
  const RC = 2 * Math.sqrt(Cbarp7 / (Cbarp7 + Math.pow(25, 7)));
  const LbarpMinus50Sq = Math.pow(Lbarp - 50, 2);
  const SL = 1 + (0.015 * LbarpMinus50Sq) / Math.sqrt(20 + LbarpMinus50Sq);
  const SC = 1 + 0.045 * Cbarp;
  const SH = 1 + 0.015 * Cbarp * T;
  const RT = -Math.sin(deg2rad(2 * dTheta)) * RC;

  return Math.sqrt(
    Math.pow(dLp / SL, 2) +
      Math.pow(dCp / SC, 2) +
      Math.pow(dHp / SH, 2) +
      RT * (dCp / SC) * (dHp / SH)
  );
}

// WCAG 2.1 / 2.2 luminance & contrast
export function relativeLuminance(rgb: RgbColor): number {
  const rl = srgbChannelToLinear(rgb.r);
  const gl = srgbChannelToLinear(rgb.g);
  const bl = srgbChannelToLinear(rgb.b);
  return 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;
}

export function wcagContrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexToRgb(hexA));
  const l2 = relativeLuminance(hexToRgb(hexB));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function wcagRating(ratio: number) {
  return {
    ratio,
    aaLarge: ratio >= 3.0,
    aaNormal: ratio >= 4.5,
    aaaLarge: ratio >= 4.5,
    aaaNormal: ratio >= 7.0,
    uiComponent: ratio >= 3.0,
  };
}

export function suggestAccessibleForeground(fgHex: string, bgHex: string, targetRatio = 4.5): string {
  const bgLum = relativeLuminance(hexToRgb(bgHex));
  const fgHsl = rgbToHsl(hexToRgb(fgHex));
  let bestHex = fgHex;
  let bestDiff = 999;

  for (let l = 0; l <= 100; l++) {
    const candidate = hslToHex({h: fgHsl.h, s: fgHsl.s, l});
    const ratio = wcagContrastRatio(candidate, bgHex);
    if (ratio >= targetRatio) {
      const diff = Math.abs(l - fgHsl.l);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestHex = candidate;
      }
    }
  }
  if (bestDiff === 999) {
    return bgLum > 0.179 ? '#000000' : '#FFFFFF';
  }
  return bestHex;
}

// Linear-sRGB CVD simulation matrices (Brettel / Viénot / Machado approximations)
const CVD_MATRICES: Record<Exclude<CvdSimulationType, 'normal'>, [number[], number[], number[]]> = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
  protanomaly: [
    [0.458064, 0.679578, -0.137642],
    [0.092785, 0.846313, 0.060902],
    [-0.007494, -0.016807, 1.024301],
  ],
  deuteranomaly: [
    [0.547494, 0.607765, -0.155259],
    [0.181692, 0.781742, 0.036566],
    [-0.01041, 0.027275, 0.983136],
  ],
  achromatopsia: [
    [0.2126, 0.7152, 0.0722],
    [0.2126, 0.7152, 0.0722],
    [0.2126, 0.7152, 0.0722],
  ],
};

export function simulateCvdHex(hex: string, mode: CvdSimulationType): string {
  if (mode === 'normal') return normalizeHex(hex) || '#000000';
  const rgb = hexToRgb(hex);
  const rl = srgbChannelToLinear(rgb.r);
  const gl = srgbChannelToLinear(rgb.g);
  const bl = srgbChannelToLinear(rgb.b);
  const m = CVD_MATRICES[mode];
  return rgbToHex({
    r: linearChannelToSrgb(m[0][0] * rl + m[0][1] * gl + m[0][2] * bl),
    g: linearChannelToSrgb(m[1][0] * rl + m[1][1] * gl + m[1][2] * bl),
    b: linearChannelToSrgb(m[2][0] * rl + m[2][1] * gl + m[2][2] * bl),
  });
}

// Correlated Colour Temperature (1000K..15000K Planckian locus approximation)
export function kelvinToRgb(kelvin: number): RgbColor {
  const temp = clamp(kelvin, 1000, 15000) / 100;
  let r: number;
  let g: number;
  let b: number;

  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }
  return {
    r: Math.round(clamp(r, 0, 255)),
    g: Math.round(clamp(g, 0, 255)),
    b: Math.round(clamp(b, 0, 255)),
  };
}

// Visible spectrum wavelength (380nm..780nm -> approximate sRGB)
export function wavelengthToRgb(nm: number): RgbColor {
  const w = clamp(nm, 380, 780);
  let r = 0;
  let g = 0;
  let b = 0;

  if (w >= 380 && w < 440) {
    r = -(w - 440) / (440 - 380);
    g = 0;
    b = 1;
  } else if (w < 490) {
    r = 0;
    g = (w - 440) / (490 - 440);
    b = 1;
  } else if (w < 510) {
    r = 0;
    g = 1;
    b = -(w - 510) / (510 - 490);
  } else if (w < 580) {
    r = (w - 510) / (580 - 510);
    g = 1;
    b = 0;
  } else if (w < 645) {
    r = 1;
    g = -(w - 645) / (645 - 580);
    b = 0;
  } else {
    r = 1;
    g = 0;
    b = 0;
  }

  let factor = 1;
  if (w >= 380 && w < 420) factor = 0.3 + (0.7 * (w - 380)) / (420 - 380);
  else if (w > 700) factor = 0.3 + (0.7 * (780 - w)) / (780 - 700);

  const gamma = 0.8;
  const scale = (c: number) => (c <= 0 ? 0 : Math.round(255 * Math.pow(c * factor, gamma)));
  return {r: scale(r), g: scale(g), b: scale(b)};
}

// Interpolate gradients in sRGB vs CIELAB vs HSL
export function interpolateGradient(hexA: string, hexB: string, steps: number, space: 'srgb' | 'lab' | 'hsl-short' | 'hsl-long'): string[] {
  const count = Math.max(2, Math.floor(steps));
  const out: string[] = [];
  const rgbA = hexToRgb(hexA);
  const rgbB = hexToRgb(hexB);
  const labA = rgbToLab(rgbA);
  const labB = rgbToLab(rgbB);
  const hslA = rgbToHsl(rgbA);
  const hslB = rgbToHsl(rgbB);

  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    if (space === 'srgb') {
      out.push(
        rgbToHex({
          r: rgbA.r + (rgbB.r - rgbA.r) * t,
          g: rgbA.g + (rgbB.g - rgbA.g) * t,
          b: rgbA.b + (rgbB.b - rgbA.b) * t,
        })
      );
    } else if (space === 'lab') {
      const interp = labToRgb({
        L: labA.L + (labB.L - labA.L) * t,
        a: labA.a + (labB.a - labA.a) * t,
        b: labA.b + (labB.b - labA.b) * t,
      });
      out.push(rgbToHex(interp.rgb));
    } else {
      let dh = hslB.h - hslA.h;
      if (space === 'hsl-short') {
        if (dh > 180) dh -= 360;
        if (dh < -180) dh += 360;
      } else {
        if (dh >= 0 && dh < 180) dh -= 360;
        else if (dh < 0 && dh > -180) dh += 360;
      }
      out.push(
        hslToHex({
          h: normalizeHue(hslA.h + dh * t),
          s: hslA.s + (hslB.s - hslA.s) * t,
          l: hslA.l + (hslB.l - hslA.l) * t,
        })
      );
    }
  }
  return out;
}

export function classifyHueFamily(hue: number, sat: number, light: number): string {
  if (light <= 8) return 'Achromatic Black / Near-Black';
  if (light >= 95 && sat <= 10) return 'Achromatic White / Near-White';
  if (sat <= 10) return 'Achromatic Neutral Grey';
  const h = normalizeHue(hue);
  if (h < 15 || h >= 345) return 'Red';
  if (h < 42) return 'Orange';
  if (h < 68) return 'Yellow';
  if (h < 95) return 'Yellow-Green (Chartreuse)';
  if (h < 150) return 'Green';
  if (h < 175) return 'Spring / Teal-Green';
  if (h < 200) return 'Cyan';
  if (h < 225) return 'Azure / Sky Blue';
  if (h < 255) return 'Blue';
  if (h < 285) return 'Indigo / Violet';
  if (h < 320) return 'Purple / Magenta';
  return 'Rose / Crimson-Pink';
}

export function isWarmHue(hue: number): boolean {
  const h = normalizeHue(hue);
  // Traditional perceptual split: ~315° (rose-magenta) through reds/oranges/yellows up to ~85° (warm yellow-green)
  return h <= 85 || h >= 315;
}

export type HarmonyScheme =
  | 'complementary'
  | 'analogous'
  | 'triadic'
  | 'tetradic-square'
  | 'tetradic-rect'
  | 'split-complementary'
  | 'double-complementary'
  | 'monochromatic';

export function computeHarmonyAngles(baseHue: number, scheme: HarmonyScheme, spread = 30): number[] {
  const h = normalizeHue(baseHue);
  switch (scheme) {
    case 'complementary':
      return [h, normalizeHue(h + 180)];
    case 'analogous':
      return [normalizeHue(h - spread), h, normalizeHue(h + spread)];
    case 'triadic':
      return [h, normalizeHue(h + 120), normalizeHue(h + 240)];
    case 'tetradic-square':
      return [h, normalizeHue(h + 90), normalizeHue(h + 180), normalizeHue(h + 270)];
    case 'tetradic-rect':
      return [h, normalizeHue(h + 60), normalizeHue(h + 180), normalizeHue(h + 240)];
    case 'split-complementary':
      return [h, normalizeHue(h + 180 - spread), normalizeHue(h + 180 + spread)];
    case 'double-complementary':
      return [h, normalizeHue(h + spread), normalizeHue(h + 180), normalizeHue(h + 180 + spread)];
    case 'monochromatic':
    default:
      return [h];
  }
}

// Simulate reflective print CMYK clamping & paper-black lift approximation
export function simulateScreenToPrintRgb(rgb: RgbColor): {printRgb: RgbColor; cmyk: CmykColor; outOfPrintGamut: boolean} {
  const cmyk = rgbToCmyk(rgb);
  // Matte/coated ink compression: reduce intense saturated greens/blues/cyans and lift pure black slightly (~14,14,16)
  const lab = rgbToLab(rgb);
  const chroma = Math.sqrt(lab.a * lab.a + lab.b * lab.b);
  const outOfPrintGamut = chroma > 68 || (rgb.b > 205 && rgb.r < 75) || (rgb.g > 215 && rgb.r < 85);
  const compressedLab: LabColor = {
    L: Math.max(12, Math.min(96, lab.L * 0.94 + 4)),
    a: lab.a * (outOfPrintGamut ? 0.72 : 0.9),
    b: lab.b * (outOfPrintGamut ? 0.72 : 0.9),
  };
  const printRgb = labToRgb(compressedLab).rgb;
  return {printRgb, cmyk, outOfPrintGamut};
}

// Approximate gamut membership checks in CIE 1931 xy
function pointInTriangle(px: number, py: number, a: [number, number], b: [number, number], c: [number, number]): boolean {
  const sign = (p1: [number, number], p2: [number, number], p3: [number, number]) =>
    (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1]);
  const d1 = sign([px, py], a, b);
  const d2 = sign([px, py], b, c);
  const d3 = sign([px, py], c, a);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

export const GAMUT_PRIMARIES = {
  srgb: {
    r: [0.64, 0.33] as [number, number],
    g: [0.3, 0.6] as [number, number],
    b: [0.15, 0.06] as [number, number],
  },
  displayP3: {
    r: [0.68, 0.32] as [number, number],
    g: [0.265, 0.69] as [number, number],
    b: [0.15, 0.06] as [number, number],
  },
  adobeRgb: {
    r: [0.64, 0.33] as [number, number],
    g: [0.21, 0.71] as [number, number],
    b: [0.15, 0.06] as [number, number],
  },
};

export function checkGamutMembership(xy: {x: number; y: number}) {
  return {
    inSrgb: pointInTriangle(xy.x, xy.y, GAMUT_PRIMARIES.srgb.r, GAMUT_PRIMARIES.srgb.g, GAMUT_PRIMARIES.srgb.b),
    inDisplayP3: pointInTriangle(xy.x, xy.y, GAMUT_PRIMARIES.displayP3.r, GAMUT_PRIMARIES.displayP3.g, GAMUT_PRIMARIES.displayP3.b),
    inAdobeRgb: pointInTriangle(xy.x, xy.y, GAMUT_PRIMARIES.adobeRgb.r, GAMUT_PRIMARIES.adobeRgb.g, GAMUT_PRIMARIES.adobeRgb.b),
  };
}

export function shuffleWithCrypto<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    const j = buf[0] % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Local IndexedDB study persistence
export interface SavedColorStudy {
  id: string;
  toolId: string;
  toolName: string;
  title: string;
  notes: string;
  colors: string[];
  metadata?: Record<string, string | number>;
  createdAt: number;
}

export interface ColorQuizAttempt {
  id: string;
  topic: string;
  score: number;
  total: number;
  timestamp: number;
}

export interface CustomColorQuestion {
  id: string;
  topic: string;
  question: string;
  options: [string, string, string, string];
  answerIndex: number;
  explanation: string;
}

export async function saveColorStudy(study: Omit<SavedColorStudy, 'id' | 'createdAt'>): Promise<SavedColorStudy> {
  const entry: SavedColorStudy = {
    ...study,
    id: `color-study-${Date.now()}-${Math.floor(crypto.getRandomValues(new Uint32Array(1))[0] % 10000)}`,
    createdAt: Date.now(),
  };
  await dbPut('study', entry);
  return entry;
}

export async function loadColorStudies(): Promise<SavedColorStudy[]> {
  const all = await dbGetAll<Record<string, unknown>>('study');
  return all
    .filter((item) => typeof item.id === 'string' && item.id.startsWith('color-study-'))
    .map((item) => item as unknown as SavedColorStudy)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteColorStudy(id: string): Promise<void> {
  await dbDelete('study', id);
}

export async function saveColorQuizAttempt(topic: string, score: number, total: number): Promise<void> {
  await dbPut('study', {
    id: `color-quiz-${Date.now()}`,
    topic,
    score,
    total,
    timestamp: Date.now(),
  });
}

export async function loadColorQuizAttempts(): Promise<ColorQuizAttempt[]> {
  const all = await dbGetAll<Record<string, unknown>>('study');
  return all
    .filter((item) => typeof item.id === 'string' && item.id.startsWith('color-quiz-'))
    .map((item) => item as unknown as ColorQuizAttempt)
    .sort((a, b) => b.timestamp - a.timestamp);
}

export async function loadFlashcardMastery(): Promise<string[]> {
  const all = await dbGetAll<Record<string, unknown>>('study');
  const rec = all.find((x) => x.id === 'color-flashcards-mastery');
  return Array.isArray(rec?.masteredIds) ? (rec.masteredIds as string[]) : [];
}

export async function saveFlashcardMastery(masteredIds: string[]): Promise<void> {
  await dbPut('study', {
    id: 'color-flashcards-mastery',
    masteredIds,
    updatedAt: Date.now(),
  });
}

export async function loadCustomColorQuestions(): Promise<CustomColorQuestion[]> {
  const all = await dbGetAll<Record<string, unknown>>('study');
  return all
    .filter((item) => typeof item.id === 'string' && item.id.startsWith('color-custom-q-'))
    .map((item) => item as unknown as CustomColorQuestion);
}

export async function saveCustomColorQuestion(q: Omit<CustomColorQuestion, 'id'>): Promise<CustomColorQuestion> {
  const item: CustomColorQuestion = {
    ...q,
    id: `color-custom-q-${Date.now()}`,
  };
  await dbPut('study', item);
  return item;
}

export async function deleteCustomColorQuestion(id: string): Promise<void> {
  await dbDelete('study', id);
}
