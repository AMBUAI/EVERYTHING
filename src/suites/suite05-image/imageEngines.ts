import {detectFileSignature, type DetectedFileFormat} from '../../utils/fileValidation';

export interface PrintDimensionResult {
  widthPx: number;
  heightPx: number;
  dpi: number;
  widthIn: number;
  heightIn: number;
  widthCm: number;
  heightCm: number;
  totalPixels: number;
  megapixels: number;
  aspectRatio: string;
  qualityNote: string;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

export function formatAspectRatio(w: number, h: number): string {
  if (w <= 0 || h <= 0) return '—';
  const d = gcd(w, h);
  const rw = Math.round(w / d);
  const rh = Math.round(h / d);
  if (rw <= 40 && rh <= 40) return `${rw}:${rh}`;
  return `${(w / h).toFixed(2)}:1`;
}

export function calcPrintDimensions(widthPx: number, heightPx: number, dpi: number): PrintDimensionResult {
  const safeW = Math.max(1, widthPx);
  const safeH = Math.max(1, heightPx);
  const safeDpi = Math.max(1, dpi);
  const widthIn = safeW / safeDpi;
  const heightIn = safeH / safeDpi;
  const widthCm = widthIn * 2.54;
  const heightCm = heightIn * 2.54;
  const totalPixels = safeW * safeH;
  const megapixels = totalPixels / 1_000_000;

  let qualityNote = 'Large display / distant viewing (lower print density).';
  if (safeDpi >= 300) qualityNote = 'Sharp photo-grade print density (300+ PPI/DPI).';
  else if (safeDpi >= 150) qualityNote = 'Good poster / brochure print density (150–299 PPI/DPI).';

  return {
    widthPx: safeW,
    heightPx: safeH,
    dpi: safeDpi,
    widthIn: Number(widthIn.toFixed(2)),
    heightIn: Number(heightIn.toFixed(2)),
    widthCm: Number(widthCm.toFixed(2)),
    heightCm: Number(heightCm.toFixed(2)),
    totalPixels,
    megapixels: Number(megapixels.toFixed(2)),
    aspectRatio: formatAspectRatio(safeW, safeH),
    qualityNote,
  };
}

export interface ImageBinaryInfo {
  format: DetectedFileFormat;
  width: number | null;
  height: number | null;
  hasAlphaChannelHint: boolean | null;
  colorDepthBits: number | null;
}

export function parseImageBinaryInfo(bytes: Uint8Array): ImageBinaryInfo {
  const format = detectFileSignature(bytes);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (format === 'png' && bytes.length >= 26) {
    const width = dv.getUint32(16, false);
    const height = dv.getUint32(20, false);
    const bitDepth = bytes[24];
    const colorType = bytes[25];
    // Color types: 4 (grayscale+alpha), 6 (RGBA); tRNS chunk also grants indexed transparency
    let hasAlpha = colorType === 4 || colorType === 6;
    if (!hasAlpha && colorType === 3) {
      const scanText = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 8192)));
      if (scanText.includes('tRNS')) hasAlpha = true;
    }
    return {format, width, height, hasAlphaChannelHint: hasAlpha, colorDepthBits: bitDepth};
  }

  if (format === 'gif' && bytes.length >= 10) {
    return {
      format,
      width: dv.getUint16(6, true),
      height: dv.getUint16(8, true),
      hasAlphaChannelHint: true,
      colorDepthBits: ((bytes[10] & 0x07) + 1) || 8,
    };
  }

  if (format === 'bmp' && bytes.length >= 29) {
    const width = dv.getInt32(18, true);
    const height = Math.abs(dv.getInt32(22, true));
    const bpp = dv.getUint16(28, true);
    return {format, width, height, hasAlphaChannelHint: bpp === 32, colorDepthBits: bpp};
  }

  if (format === 'jpeg' && bytes.length >= 4) {
    let i = 2;
    while (i + 4 < bytes.length) {
      if (bytes[i] !== 0xff) {
        i++;
        continue;
      }
      const marker = bytes[i + 1];
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x00) {
        i += 2;
        continue;
      }
      if (i + 3 >= bytes.length) break;
      const segLen = dv.getUint16(i + 2, false);
      // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        if (i + 9 < bytes.length) {
          const precision = bytes[i + 4];
          const height = dv.getUint16(i + 5, false);
          const width = dv.getUint16(i + 7, false);
          return {format, width, height, hasAlphaChannelHint: false, colorDepthBits: precision};
        }
      }
      if (segLen < 2) break;
      i += 2 + segLen;
    }
    return {format, width: null, height: null, hasAlphaChannelHint: false, colorDepthBits: 8};
  }

  if (format === 'webp' && bytes.length >= 30) {
    const chunk = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
    if (chunk === 'VP8X' && bytes.length >= 30) {
      const flags = bytes[20];
      const wMinus1 = bytes[24] | (bytes[25] << 8) | (bytes[26] << 16);
      const hMinus1 = bytes[27] | (bytes[28] << 8) | (bytes[29] << 16);
      return {
        format,
        width: wMinus1 + 1,
        height: hMinus1 + 1,
        hasAlphaChannelHint: Boolean(flags & 0x10),
        colorDepthBits: 8,
      };
    }
    if (chunk === 'VP8L' && bytes.length >= 25) {
      const b0 = bytes[21], b1 = bytes[22], b2 = bytes[23], b3 = bytes[24];
      const bits = b0 | (b1 << 8) | (b2 << 16) | (b3 << 24);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >>> 14) & 0x3fff) + 1;
      const alpha = Boolean((bits >>> 28) & 1);
      return {format, width, height, hasAlphaChannelHint: alpha, colorDepthBits: 8};
    }
    if (chunk === 'VP8 ' && bytes.length >= 30) {
      const width = dv.getUint16(26, true) & 0x3fff;
      const height = dv.getUint16(28, true) & 0x3fff;
      return {format, width, height, hasAlphaChannelHint: false, colorDepthBits: 8};
    }
  }

  return {format, width: null, height: null, hasAlphaChannelHint: null, colorDepthBits: null};
}

export interface ExifParsedData {
  hasExif: boolean;
  make?: string;
  model?: string;
  software?: string;
  dateTime?: string;
  dateTimeOriginal?: string;
  orientation?: number;
  exposureTime?: string;
  fNumber?: string;
  iso?: number;
  focalLength?: string;
  gpsLat?: number;
  gpsLon?: number;
  gpsWarning: boolean;
  rawTags: Array<{tag: string; value: string}>;
}

const IFD0_TAGS: Record<number, string> = {
  0x010f: 'Make',
  0x0110: 'Model',
  0x0112: 'Orientation',
  0x0131: 'Software',
  0x0132: 'DateTime',
  0x013b: 'Artist',
  0x8298: 'Copyright',
};

const EXIF_TAGS: Record<number, string> = {
  0x829a: 'ExposureTime',
  0x829d: 'FNumber',
  0x8827: 'ISO',
  0x9003: 'DateTimeOriginal',
  0x9004: 'CreateDate',
  0x920a: 'FocalLength',
  0xa002: 'ExifImageWidth',
  0xa003: 'ExifImageHeight',
};

export function parseExifMetadata(bytes: Uint8Array): ExifParsedData {
  const empty: ExifParsedData = {hasExif: false, gpsWarning: false, rawTags: []};
  if (bytes.length < 16 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return empty;

  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 2;
  let tiffStart = -1;
  let app1End = 0;

  while (pos + 4 < bytes.length) {
    if (bytes[pos] !== 0xff) break;
    const marker = bytes[pos + 1];
    if (marker === 0xda || marker === 0xd9) break;
    const segLen = dv.getUint16(pos + 2, false);
    if (marker === 0xe1 && pos + 10 < bytes.length) {
      const hdr = String.fromCharCode(bytes[pos + 4], bytes[pos + 5], bytes[pos + 6], bytes[pos + 7]);
      if (hdr === 'Exif' && bytes[pos + 8] === 0 && bytes[pos + 9] === 0) {
        tiffStart = pos + 10;
        app1End = Math.min(bytes.length, pos + 2 + segLen);
        break;
      }
    }
    if (segLen < 2) break;
    pos += 2 + segLen;
  }

  if (tiffStart < 0 || tiffStart + 8 > app1End) return empty;
  const endianTag = String.fromCharCode(bytes[tiffStart], bytes[tiffStart + 1]);
  if (endianTag !== 'II' && endianTag !== 'MM') return empty;
  const le = endianTag === 'II';
  if (dv.getUint16(tiffStart + 2, le) !== 42) return empty;

  const result: ExifParsedData = {hasExif: true, gpsWarning: false, rawTags: []};
  const firstIfdOffset = dv.getUint32(tiffStart + 4, le);

  const readString = (absOff: number, count: number) => {
    const end = Math.min(app1End, absOff + count);
    let s = '';
    for (let k = absOff; k < end; k++) {
      if (bytes[k] === 0) break;
      if (bytes[k] >= 32 && bytes[k] <= 126) s += String.fromCharCode(bytes[k]);
    }
    return s.trim();
  };

  const readRationals = (absOff: number, count: number): number[] => {
    const out: number[] = [];
    for (let i = 0; i < count; i++) {
      const o = absOff + i * 8;
      if (o + 8 > app1End) break;
      const num = dv.getUint32(o, le);
      const den = dv.getUint32(o + 4, le);
      out.push(den ? num / den : 0);
    }
    return out;
  };

  const readIfd = (relOffset: number, tagMap: Record<number, string>, isGps = false) => {
    const abs = tiffStart + relOffset;
    if (abs + 2 > app1End) return {exifIfdOff: null as number | null, gpsIfdOff: null as number | null};
    const count = dv.getUint16(abs, le);
    let exifIfdOff: number | null = null;
    let gpsIfdOff: number | null = null;
    let latRef = 'N';
    let lonRef = 'E';
    let latVals: number[] | null = null;
    let lonVals: number[] | null = null;

    for (let i = 0; i < count; i++) {
      const entry = abs + 2 + i * 12;
      if (entry + 12 > app1End) break;
      const tag = dv.getUint16(entry, le);
      const type = dv.getUint16(entry + 2, le);
      const valCount = dv.getUint32(entry + 4, le);
      const valOrOff = dv.getUint32(entry + 8, le);

      const typeSizes: Record<number, number> = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8};
      const totalBytes = (typeSizes[type] || 1) * valCount;
      const dataAbs = totalBytes <= 4 ? entry + 8 : tiffStart + valOrOff;
      if (dataAbs < tiffStart || dataAbs >= app1End) continue;

      if (!isGps && tag === 0x8769) {
        exifIfdOff = valOrOff;
        continue;
      }
      if (!isGps && tag === 0x8825) {
        gpsIfdOff = valOrOff;
        continue;
      }

      if (isGps) {
        if (tag === 1 && type === 2) latRef = readString(dataAbs, valCount) || 'N';
        if (tag === 2 && type === 5) latVals = readRationals(dataAbs, Math.min(3, valCount));
        if (tag === 3 && type === 2) lonRef = readString(dataAbs, valCount) || 'E';
        if (tag === 4 && type === 5) lonVals = readRationals(dataAbs, Math.min(3, valCount));
        continue;
      }

      const name = tagMap[tag];
      if (!name) continue;

      let formatted = '';
      if (type === 2) {
        formatted = readString(dataAbs, valCount);
      } else if (type === 3 && dataAbs + 2 <= app1End) {
        formatted = String(dv.getUint16(dataAbs, le));
      } else if (type === 4 && dataAbs + 4 <= app1End) {
        formatted = String(dv.getUint32(dataAbs, le));
      } else if (type === 5 && dataAbs + 8 <= app1End) {
        const num = dv.getUint32(dataAbs, le);
        const den = dv.getUint32(dataAbs + 4, le);
        if (tag === 0x829a && den > 0) {
          formatted = num < den ? `1/${Math.round(den / num)}s` : `${(num / den).toFixed(2)}s`;
        } else if (tag === 0x829d && den > 0) {
          formatted = `f/${(num / den).toFixed(1)}`;
        } else if (tag === 0x920a && den > 0) {
          formatted = `${(num / den).toFixed(1)} mm`;
        } else {
          formatted = den ? (num / den).toFixed(2) : String(num);
        }
      }

      if (formatted) {
        result.rawTags.push({tag: name, value: formatted});
        if (tag === 0x010f) result.make = formatted;
        if (tag === 0x0110) result.model = formatted;
        if (tag === 0x0131) result.software = formatted;
        if (tag === 0x0132) result.dateTime = formatted;
        if (tag === 0x0112) result.orientation = Number(formatted);
        if (tag === 0x9003) result.dateTimeOriginal = formatted;
        if (tag === 0x829a) result.exposureTime = formatted;
        if (tag === 0x829d) result.fNumber = formatted;
        if (tag === 0x8827) result.iso = Number(formatted);
        if (tag === 0x920a) result.focalLength = formatted;
      }
    }

    if (isGps && latVals && latVals.length === 3 && lonVals && lonVals.length === 3) {
      let lat = latVals[0] + latVals[1] / 60 + latVals[2] / 3600;
      let lon = lonVals[0] + lonVals[1] / 60 + lonVals[2] / 3600;
      if (latRef === 'S') lat = -lat;
      if (lonRef === 'W') lon = -lon;
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        result.gpsLat = Number(lat.toFixed(6));
        result.gpsLon = Number(lon.toFixed(6));
        result.gpsWarning = true;
        result.rawTags.push({tag: 'GPS', value: `${result.gpsLat}, ${result.gpsLon}`});
      }
    }

    return {exifIfdOff, gpsIfdOff};
  };

  const root = readIfd(firstIfdOffset, IFD0_TAGS, false);
  if (root.exifIfdOff !== null) readIfd(root.exifIfdOff, EXIF_TAGS, false);
  if (root.gpsIfdOff !== null) {
    result.gpsWarning = true;
    readIfd(root.gpsIfdOff, {}, true);
  }
  return result;
}

export function stripJpegMetadataLossless(bytes: Uint8Array): {bytes: Uint8Array; removedSegments: number} {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error('Not a valid JPEG byte stream.');
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks: Uint8Array[] = [bytes.subarray(0, 2)]; // Keep SOI FF D8
  let pos = 2;
  let removedSegments = 0;

  while (pos < bytes.length) {
    if (bytes[pos] !== 0xff) {
      chunks.push(bytes.subarray(pos));
      break;
    }
    const marker = bytes[pos + 1];
    // Start of Scan (FF DA) -> copy remainder verbatim
    if (marker === 0xda) {
      chunks.push(bytes.subarray(pos));
      break;
    }
    if (marker === 0xd9) {
      chunks.push(bytes.subarray(pos, pos + 2));
      break;
    }
    if (pos + 3 >= bytes.length) {
      chunks.push(bytes.subarray(pos));
      break;
    }
    const segLen = dv.getUint16(pos + 2, false);
    const segTotal = 2 + segLen;
    // Strip APP1..APP15 (0xE1..0xEF — EXIF, XMP, IPTC, ICC/Adobe) and COM (0xFE)
    const shouldStrip = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (shouldStrip) {
      removedSegments++;
    } else {
      chunks.push(bytes.subarray(pos, Math.min(bytes.length, pos + segTotal)));
    }
    pos += segTotal;
  }

  const outLen = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(outLen);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return {bytes: out, removedSegments};
}

export interface HistogramResult {
  r: Uint32Array;
  g: Uint32Array;
  b: Uint32Array;
  luma: Uint32Array;
  pixelCount: number;
  meanLuma: number;
  medianLuma: number;
  minLuma: number;
  maxLuma: number;
  shadowClipPct: number;
  highlightClipPct: number;
}

export function computeHistogram(rgba: Uint8ClampedArray): HistogramResult {
  const r = new Uint32Array(256);
  const g = new Uint32Array(256);
  const b = new Uint32Array(256);
  const luma = new Uint32Array(256);
  let pixelCount = 0;
  let lumaSum = 0;
  let minLuma = 255;
  let maxLuma = 0;

  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] === 0) continue;
    const rv = rgba[i];
    const gv = rgba[i + 1];
    const bv = rgba[i + 2];
    const y = Math.min(255, Math.max(0, Math.round(0.2126 * rv + 0.7152 * gv + 0.0722 * bv)));
    r[rv]++;
    g[gv]++;
    b[bv]++;
    luma[y]++;
    pixelCount++;
    lumaSum += y;
    if (y < minLuma) minLuma = y;
    if (y > maxLuma) maxLuma = y;
  }

  if (pixelCount === 0) {
    return {
      r, g, b, luma,
      pixelCount: 0,
      meanLuma: 0,
      medianLuma: 0,
      minLuma: 0,
      maxLuma: 0,
      shadowClipPct: 0,
      highlightClipPct: 0,
    };
  }

  let acc = 0;
  let medianLuma = 0;
  const half = pixelCount / 2;
  for (let k = 0; k < 256; k++) {
    acc += luma[k];
    if (acc >= half) {
      medianLuma = k;
      break;
    }
  }

  return {
    r,
    g,
    b,
    luma,
    pixelCount,
    meanLuma: Number((lumaSum / pixelCount).toFixed(1)),
    medianLuma,
    minLuma,
    maxLuma,
    shadowClipPct: Number(((luma[0] / pixelCount) * 100).toFixed(2)),
    highlightClipPct: Number(((luma[255] / pixelCount) * 100).toFixed(2)),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function rgbToHsl(r: number, g: number, b: number): {h: number; s: number; l: number} {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h /= 6;
  }
  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export interface PaletteSwatch {
  hex: string;
  r: number;
  g: number;
  b: number;
  pct: number;
}

export function extractDominantPalette(rgba: Uint8ClampedArray, k = 6): PaletteSwatch[] {
  // Sample pixels uniformly up to ~12,000 samples for deterministic speed
  const totalPixels = Math.floor(rgba.length / 4);
  const step = Math.max(1, Math.floor(totalPixels / 12000));
  const samples: Array<[number, number, number]> = [];
  for (let i = 0; i < totalPixels; i += step) {
    const off = i * 4;
    if (rgba[off + 3] < 32) continue;
    samples.push([rgba[off], rgba[off + 1], rgba[off + 2]]);
  }
  if (!samples.length) return [];

  // Quantize into 5-bit per channel buckets (32x32x32) and merge nearby buckets via median-cut
  let buckets: Array<Array<[number, number, number]>> = [samples];
  const targetK = Math.max(2, Math.min(12, k));

  while (buckets.length < targetK) {
    // Pick bucket with largest color range
    let bestIdx = -1;
    let bestRange = -1;
    let bestCh = 0;
    for (let bi = 0; bi < buckets.length; bi++) {
      const bkt = buckets[bi];
      if (bkt.length < 2) continue;
      for (let ch = 0; ch < 3; ch++) {
        let min = 255, max = 0;
        for (const px of bkt) {
          if (px[ch] < min) min = px[ch];
          if (px[ch] > max) max = px[ch];
        }
        if (max - min > bestRange) {
          bestRange = max - min;
          bestIdx = bi;
          bestCh = ch;
        }
      }
    }
    if (bestIdx < 0 || bestRange <= 0) break;
    const chosen = buckets.splice(bestIdx, 1)[0];
    chosen.sort((a, b) => a[bestCh] - b[bestCh]);
    const mid = Math.floor(chosen.length / 2);
    buckets.push(chosen.slice(0, mid), chosen.slice(mid));
  }

  const total = samples.length;
  return buckets
    .map((bkt) => {
      let sr = 0, sg = 0, sb = 0;
      for (const px of bkt) {
        sr += px[0];
        sg += px[1];
        sb += px[2];
      }
      const r = Math.round(sr / bkt.length);
      const g = Math.round(sg / bkt.length);
      const b = Math.round(sb / bkt.length);
      return {
        hex: rgbToHex(r, g, b),
        r,
        g,
        b,
        pct: Number(((bkt.length / total) * 100).toFixed(1)),
      };
    })
    .sort((a, b) => b.pct - a.pct);
}

export function applyInvertPreserveAlpha(rgba: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  for (let i = 0; i < out.length; i += 4) {
    out[i] = 255 - out[i];
    out[i + 1] = 255 - out[i + 1];
    out[i + 2] = 255 - out[i + 2];
    // out[i + 3] alpha strictly preserved
  }
  return out;
}

export function applyLuminanceGrayscale(rgba: Uint8ClampedArray, intensityPct = 100): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  const t = Math.max(0, Math.min(1, intensityPct / 100));
  for (let i = 0; i < out.length; i += 4) {
    const r = out[i], g = out[i + 1], b = out[i + 2];
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    out[i] = Math.round(r + (y - r) * t);
    out[i + 1] = Math.round(g + (y - g) * t);
    out[i + 2] = Math.round(b + (y - b) * t);
  }
  return out;
}

export function applySharpenRgba(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  intensityPct: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  const amt = Math.max(0, intensityPct / 100) * 1.4;
  if (amt <= 0) return out;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = (y * w + x) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const center = rgba[idx + ch] * (1 + 4 * amt);
        const sumNeighbors =
          rgba[((y - 1) * w + x) * 4 + ch] +
          rgba[((y + 1) * w + x) * 4 + ch] +
          rgba[(y * w + x - 1) * 4 + ch] +
          rgba[(y * w + x + 1) * 4 + ch];
        out[idx + ch] = Math.max(0, Math.min(255, Math.round(center - sumNeighbors * amt)));
      }
    }
  }
  return out;
}
