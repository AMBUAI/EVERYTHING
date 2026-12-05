import {detectFileSignature, type DetectedFileFormat} from '../../utils/fileValidation';

export interface ParsedGifFrame {
  rgba: Uint8ClampedArray;
  delayMs: number;
}

export interface ParsedGifResult {
  width: number;
  height: number;
  frames: ParsedGifFrame[];
  totalDurationMs: number;
}

/**
 * Pure-TS GIF87a / GIF89a decoder with full LZW decompression, color tables,
 * Graphic Control Extension delays, and disposal handling (0/1/2/3).
 */
export function parseGifFrames(bytes: Uint8Array): ParsedGifResult {
  if (bytes.length < 13) throw new Error('File too short to be a GIF.');
  const hdr = String.fromCharCode(...bytes.subarray(0, 6));
  if (hdr !== 'GIF87a' && hdr !== 'GIF89a') {
    throw new Error('Invalid GIF header signature.');
  }

  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = dv.getUint16(6, true);
  const height = dv.getUint16(8, true);
  const packed = bytes[10];
  const hasGct = Boolean(packed & 0x80);
  const gctSize = hasGct ? 1 << ((packed & 0x07) + 1) : 0;
  let pos = 13;

  let gct: Uint8Array | null = null;
  if (hasGct) {
    if (pos + gctSize * 3 > bytes.length) throw new Error('Truncated GIF global color table.');
    gct = bytes.subarray(pos, pos + gctSize * 3);
    pos += gctSize * 3;
  }

  const readSubBlocks = (): Uint8Array => {
    const parts: Uint8Array[] = [];
    let total = 0;
    while (pos < bytes.length) {
      const sz = bytes[pos++];
      if (sz === 0) break;
      const chunk = bytes.subarray(pos, Math.min(bytes.length, pos + sz));
      parts.push(chunk);
      total += chunk.length;
      pos += sz;
    }
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of parts) {
      out.set(c, off);
      off += c.length;
    }
    return out;
  };

  const skipSubBlocks = () => {
    while (pos < bytes.length) {
      const sz = bytes[pos++];
      if (sz === 0) break;
      pos += sz;
    }
  };

  const lzwDecode = (minCodeSize: number, lzwData: Uint8Array, pixelCount: number): Uint8Array => {
    const clearCode = 1 << minCodeSize;
    const eoiCode = clearCode + 1;
    let codeSize = minCodeSize + 1;
    let nextCode = eoiCode + 1;
    const dict: number[][] = [];

    const resetDict = () => {
      dict.length = 0;
      for (let i = 0; i < clearCode; i++) dict[i] = [i];
      dict[clearCode] = [];
      dict[eoiCode] = [];
      codeSize = minCodeSize + 1;
      nextCode = eoiCode + 1;
    };
    resetDict();

    const output = new Uint8Array(pixelCount);
    let outPos = 0;
    let bitPos = 0;
    const readCode = (): number => {
      let code = 0;
      for (let i = 0; i < codeSize; i++) {
        const byteIdx = (bitPos + i) >> 3;
        if (byteIdx >= lzwData.length) return eoiCode;
        const bit = (lzwData[byteIdx] >> ((bitPos + i) & 7)) & 1;
        code |= bit << i;
      }
      bitPos += codeSize;
      return code;
    };

    let prevCode = -1;
    while (outPos < pixelCount) {
      const code = readCode();
      if (code === eoiCode) break;
      if (code === clearCode) {
        resetDict();
        prevCode = -1;
        continue;
      }

      let entry: number[];
      if (code < nextCode && dict[code]) {
        entry = dict[code];
      } else if (code === nextCode && prevCode >= 0 && dict[prevCode]) {
        entry = [...dict[prevCode], dict[prevCode][0]];
      } else {
        break;
      }

      for (let i = 0; i < entry.length && outPos < pixelCount; i++) {
        output[outPos++] = entry[i];
      }

      if (prevCode >= 0 && nextCode < 4096) {
        dict[nextCode++] = [...dict[prevCode], entry[0]];
        if (nextCode === 1 << codeSize && codeSize < 12) codeSize++;
      }
      prevCode = code;
    }
    return output;
  };

  let gce = {disposal: 0, hasTrans: false, transIdx: 0, delayMs: 100};
  const canvasRgba = new Uint8ClampedArray(width * height * 4);
  const frames: ParsedGifFrame[] = [];
  let totalDurationMs = 0;

  while (pos < bytes.length) {
    const marker = bytes[pos++];
    if (marker === 0x3b) break; // Trailer
    if (marker === 0x21) {
      const label = bytes[pos++];
      if (label === 0xf9 && pos + 6 <= bytes.length) {
        const bSize = bytes[pos++];
        const gcePacked = bytes[pos];
        const delayCs = dv.getUint16(pos + 1, true);
        const transIdx = bytes[pos + 3];
        gce = {
          disposal: (gcePacked >> 2) & 0x07,
          hasTrans: Boolean(gcePacked & 0x01),
          transIdx,
          delayMs: Math.max(20, (delayCs || 10) * 10),
        };
        pos += bSize;
        if (bytes[pos] === 0) pos++;
      } else {
        skipSubBlocks();
      }
      continue;
    }

    if (marker === 0x2c && pos + 9 <= bytes.length) {
      const fx = dv.getUint16(pos, true);
      const fy = dv.getUint16(pos + 2, true);
      const fw = dv.getUint16(pos + 4, true);
      const fh = dv.getUint16(pos + 6, true);
      const imgPacked = bytes[pos + 8];
      pos += 9;

      const hasLct = Boolean(imgPacked & 0x80);
      const interlaced = Boolean(imgPacked & 0x40);
      const lctSize = hasLct ? 1 << ((imgPacked & 0x07) + 1) : 0;
      let ct = gct;
      if (hasLct) {
        ct = bytes.subarray(pos, pos + lctSize * 3);
        pos += lctSize * 3;
      }
      const minCodeSize = bytes[pos++];
      const lzwData = readSubBlocks();
      const indices = lzwDecode(minCodeSize, lzwData, fw * fh);

      const prevSnapshot = gce.disposal === 3 ? new Uint8ClampedArray(canvasRgba) : null;

      // De-interlace row mapping if interlaced
      const rowMap: number[] = [];
      if (interlaced) {
        for (const [start, step] of [[0, 8], [4, 8], [2, 4], [1, 2]]) {
          for (let r = start; r < fh; r += step) rowMap.push(r);
        }
      }

      if (ct) {
        for (let r = 0; r < fh; r++) {
          const destY = fy + (interlaced ? (rowMap[r] ?? r) : r);
          if (destY < 0 || destY >= height) continue;
          for (let c = 0; c < fw; c++) {
            const destX = fx + c;
            if (destX < 0 || destX >= width) continue;
            const cIdx = indices[r * fw + c];
            if (gce.hasTrans && cIdx === gce.transIdx) continue;
            const p = (destY * width + destX) * 4;
            canvasRgba[p] = ct[cIdx * 3] ?? 0;
            canvasRgba[p + 1] = ct[cIdx * 3 + 1] ?? 0;
            canvasRgba[p + 2] = ct[cIdx * 3 + 2] ?? 0;
            canvasRgba[p + 3] = 255;
          }
        }
      }

      frames.push({rgba: new Uint8ClampedArray(canvasRgba), delayMs: gce.delayMs});
      totalDurationMs += gce.delayMs;

      if (gce.disposal === 2) {
        for (let r = fy; r < fy + fh && r < height; r++) {
          for (let c = fx; c < fx + fw && c < width; c++) {
            const p = (r * width + c) * 4;
            canvasRgba[p] = 0;
            canvasRgba[p + 1] = 0;
            canvasRgba[p + 2] = 0;
            canvasRgba[p + 3] = 0;
          }
        }
      } else if (gce.disposal === 3 && prevSnapshot) {
        canvasRgba.set(prevSnapshot);
      }
      gce = {disposal: 0, hasTrans: false, transIdx: 0, delayMs: 100};
    }
  }

  if (!frames.length) throw new Error('No image frames found inside GIF.');
  return {width, height, frames, totalDurationMs};
}

export interface SrtCue {
  index: number;
  startSec: number;
  endSec: number;
  text: string;
}

function parseSrtTime(ts: string): number | null {
  const m = ts.trim().match(/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{3})$/);
  if (!m) return null;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
}

export function parseSrtSubtitles(srtText: string): SrtCue[] {
  const blocks = srtText.replace(/^\uFEFF/, '').trim().split(/\r?\n\s*\r?\n/);
  const cues: SrtCue[] = [];
  for (const block of blocks) {
    const lines = block.split(/\r?\n/).map((l) => l.trimEnd());
    if (lines.length < 2) continue;
    const hasIndex = /^\d+$/.test(lines[0].trim());
    const timingLine = hasIndex ? lines[1] : lines[0];
    const textLines = hasIndex ? lines.slice(2) : lines.slice(1);
    const arrowParts = timingLine.split('-->');
    if (arrowParts.length !== 2) continue;
    const startSec = parseSrtTime(arrowParts[0]);
    const endSec = parseSrtTime(arrowParts[1]);
    if (startSec === null || endSec === null || endSec <= startSec) continue;
    const text = textLines.join('\n').trim();
    if (!text) continue;
    cues.push({
      index: hasIndex ? Number(lines[0].trim()) : cues.length + 1,
      startSec,
      endSec,
      text,
    });
  }
  return cues;
}

export interface PlaybackTimingResult {
  originalDurationSec: number;
  speedFactor: number;
  resultingDurationSec: number;
  deltaSec: number;
  originalFrames: number;
  resampledFrames: number;
  effectiveFps: number;
  presets: Array<{speed: number; resultingDurationSec: number; resampledFrames: number}>;
}

export function calcVideoPlaybackTiming(
  durationSec: number,
  fps: number,
  speedFactor: number
): PlaybackTimingResult {
  const safeDur = Math.max(0, durationSec);
  const safeFps = Math.max(1, fps);
  const safeSpeed = Math.max(0.1, Math.min(32, speedFactor));
  const resultingDurationSec = safeDur / safeSpeed;
  const originalFrames = Math.round(safeDur * safeFps);
  const resampledFrames = Math.max(1, Math.round(resultingDurationSec * safeFps));

  const presets = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 4].map((s) => ({
    speed: s,
    resultingDurationSec: Number((safeDur / s).toFixed(2)),
    resampledFrames: Math.max(1, Math.round((safeDur / s) * safeFps)),
  }));

  return {
    originalDurationSec: Number(safeDur.toFixed(2)),
    speedFactor: safeSpeed,
    resultingDurationSec: Number(resultingDurationSec.toFixed(2)),
    deltaSec: Number((resultingDurationSec - safeDur).toFixed(2)),
    originalFrames,
    resampledFrames,
    effectiveFps: Number((safeFps * safeSpeed).toFixed(2)),
    presets,
  };
}

export function parseVideoContainerSignature(bytes: Uint8Array): {
  format: DetectedFileFormat;
  label: string;
  brand?: string;
} {
  const format = detectFileSignature(bytes);
  if (format === 'mp4' && bytes.length >= 12) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    return {format, label: 'MP4 / QuickTime ISO Base Media', brand};
  }
  if (format === 'webm') return {format, label: 'WebM / Matroska (EBML)'};
  if (format === 'avi') return {format, label: 'AVI (RIFF)'};
  if (format === 'gif') return {format, label: 'Animated GIF'};
  return {format, label: 'Unknown / Raw Container'};
}

export function calcAspectGeometry(
  srcW: number,
  srcH: number,
  outW: number,
  outH: number,
  mode: 'crop' | 'fit' | 'stretch'
): {sx: number; sy: number; sw: number; sh: number; dx: number; dy: number; dw: number; dh: number} {
  if (mode === 'stretch') {
    return {sx: 0, sy: 0, sw: srcW, sh: srcH, dx: 0, dy: 0, dw: outW, dh: outH};
  }
  const srcRatio = srcW / Math.max(1, srcH);
  const outRatio = outW / Math.max(1, outH);

  if (mode === 'crop') {
    let sx = 0, sy = 0, sw = srcW, sh = srcH;
    if (srcRatio > outRatio) {
      sw = Math.round(srcH * outRatio);
      sx = Math.floor((srcW - sw) / 2);
    } else {
      sh = Math.round(srcW / outRatio);
      sy = Math.floor((srcH - sh) / 2);
    }
    return {sx, sy, sw, sh, dx: 0, dy: 0, dw: outW, dh: outH};
  }

  // Fit (letterbox / pillarbox)
  let dw = outW, dh = outH, dx = 0, dy = 0;
  if (srcRatio > outRatio) {
    dh = Math.round(outW / srcRatio);
    dy = Math.floor((outH - dh) / 2);
  } else {
    dw = Math.round(outH * srcRatio);
    dx = Math.floor((outW - dw) / 2);
  }
  return {sx: 0, sy: 0, sw: srcW, sh: srcH, dx, dy, dw, dh};
}
