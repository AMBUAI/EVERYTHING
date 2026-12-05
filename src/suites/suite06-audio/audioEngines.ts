export function encodePcmWav(channels: Float32Array[], sampleRate: number, bitDepth: 16 | 24 = 16): Uint8Array {
  const numCh = Math.max(1, channels.length);
  const len = channels[0]?.length ?? 0;
  const bytesPerSample = bitDepth === 24 ? 3 : 2;
  const blockAlign = numCh * bytesPerSample;
  const dataSize = len * blockAlign;
  const ab = new ArrayBuffer(44 + dataSize);
  const view = new DataView(ab);

  const ws = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  ws(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  ws(8, 'WAVE');
  ws(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numCh, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  ws(36, 'data');
  view.setUint32(40, dataSize, true);

  let off = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numCh; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i] ?? 0));
      if (bitDepth === 24) {
        const val = Math.round(s < 0 ? s * 0x800000 : s * 0x7fffff);
        view.setUint8(off, val & 0xff);
        view.setUint8(off + 1, (val >> 8) & 0xff);
        view.setUint8(off + 2, (val >> 16) & 0xff);
        off += 3;
      } else {
        view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        off += 2;
      }
    }
  }
  return new Uint8Array(ab);
}

export interface AudioContainerMeta {
  container: string;
  sampleRate?: number;
  channels?: number;
  bitsPerSample?: number;
  estimatedBitrateKbps?: number;
  tags: Array<{key: string; value: string}>;
}

function decodeId3Text(bytes: Uint8Array): string {
  if (!bytes.length) return '';
  const enc = bytes[0];
  const body = bytes.subarray(1);
  if (enc === 0) return new TextDecoder('latin1').decode(body).replace(/\0+$/, '').trim();
  if (enc === 3) return new TextDecoder('utf-8').decode(body).replace(/\0+$/, '').trim();
  return new TextDecoder('utf-16le').decode(body).replace(/\0+$/, '').trim();
}

export function parseAudioContainerMetadata(bytes: Uint8Array, totalSize = bytes.length): AudioContainerMeta {
  const tags: Array<{key: string; value: string}> = [];
  if (bytes.length < 12) return {container: 'Unknown', tags};
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // RIFF WAVE
  const sig = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (sig === 'RIFF' && String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) === 'WAVE') {
    let pos = 12;
    let sampleRate: number | undefined;
    let channels: number | undefined;
    let bitsPerSample: number | undefined;
    let byteRate: number | undefined;

    while (pos + 8 <= bytes.length) {
      const id = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
      const sz = dv.getUint32(pos + 4, true);
      const bodyStart = pos + 8;
      if (id === 'fmt ' && bodyStart + 16 <= bytes.length) {
        channels = dv.getUint16(bodyStart + 2, true);
        sampleRate = dv.getUint32(bodyStart + 4, true);
        byteRate = dv.getUint32(bodyStart + 8, true);
        bitsPerSample = dv.getUint16(bodyStart + 14, true);
      } else if (id === 'LIST' && bodyStart + 4 <= bytes.length) {
        const listType = String.fromCharCode(bytes[bodyStart], bytes[bodyStart + 1], bytes[bodyStart + 2], bytes[bodyStart + 3]);
        if (listType === 'INFO') {
          let p = bodyStart + 4;
          const end = Math.min(bytes.length, bodyStart + sz);
          while (p + 8 <= end) {
            const subId = String.fromCharCode(bytes[p], bytes[p + 1], bytes[p + 2], bytes[p + 3]);
            const subSz = dv.getUint32(p + 4, true);
            const val = new TextDecoder('utf-8').decode(bytes.subarray(p + 8, Math.min(end, p + 8 + subSz))).replace(/\0+$/, '').trim();
            if (val) tags.push({key: subId, value: val});
            p += 8 + subSz + (subSz % 2);
          }
        }
      }
      pos = bodyStart + sz + (sz % 2);
    }

    return {
      container: 'WAV (RIFF PCM)',
      sampleRate,
      channels,
      bitsPerSample,
      estimatedBitrateKbps: byteRate ? Math.round((byteRate * 8) / 1000) : undefined,
      tags,
    };
  }

  // MP3 ID3v2
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33 && bytes.length >= 10) {
    const version = `ID3v2.${bytes[3]}.${bytes[4]}`;
    const tagSize =
      ((bytes[6] & 0x7f) << 21) |
      ((bytes[7] & 0x7f) << 14) |
      ((bytes[8] & 0x7f) << 7) |
      (bytes[9] & 0x7f);
    tags.push({key: 'ID3 Version', value: version});
    const end = Math.min(bytes.length, 10 + tagSize);
    let p = 10;
    const frameMap: Record<string, string> = {
      TIT2: 'Title',
      TPE1: 'Artist',
      TALB: 'Album',
      TYER: 'Year',
      TDRC: 'Year',
      TCON: 'Genre',
      TRCK: 'Track',
    };
    while (p + 10 <= end && bytes[3] >= 3) {
      const fid = String.fromCharCode(bytes[p], bytes[p + 1], bytes[p + 2], bytes[p + 3]);
      if (!/^[A-Z0-9]{4}$/.test(fid)) break;
      const fsize = bytes[3] === 4
        ? ((bytes[p + 4] & 0x7f) << 21) | ((bytes[p + 5] & 0x7f) << 14) | ((bytes[p + 6] & 0x7f) << 7) | (bytes[p + 7] & 0x7f)
        : dv.getUint32(p + 4, false);
      if (fsize <= 0 || p + 10 + fsize > end) break;
      if (frameMap[fid]) {
        const txt = decodeId3Text(bytes.subarray(p + 10, p + 10 + fsize));
        if (txt) tags.push({key: frameMap[fid], value: txt});
      }
      p += 10 + fsize;
    }
    return {container: 'MP3 (MPEG Audio)', tags};
  }

  // ID3v1 tail check if whole file buffer provided
  if (totalSize >= 128 && bytes.length >= 128) {
    const tail = bytes.subarray(bytes.length - 128);
    if (String.fromCharCode(tail[0], tail[1], tail[2]) === 'TAG') {
      const readLatin = (a: number, b: number) =>
        new TextDecoder('latin1').decode(tail.subarray(a, b)).replace(/\0+$/, '').trim();
      const title = readLatin(3, 33);
      const artist = readLatin(33, 63);
      const album = readLatin(63, 93);
      const year = readLatin(93, 97);
      if (title) tags.push({key: 'Title', value: title});
      if (artist) tags.push({key: 'Artist', value: artist});
      if (album) tags.push({key: 'Album', value: album});
      if (year) tags.push({key: 'Year', value: year});
    }
  }

  if (sig === 'OggS') return {container: 'OGG (Vorbis / Opus)', tags};
  if (sig === 'fLaC') {
    let sampleRate: number | undefined;
    let channels: number | undefined;
    let bitsPerSample: number | undefined;
    if (bytes.length >= 26) {
      sampleRate = (bytes[18] << 12) | (bytes[19] << 4) | (bytes[20] >> 4);
      channels = ((bytes[20] >> 1) & 0x07) + 1;
      bitsPerSample = (((bytes[20] & 0x01) << 4) | (bytes[21] >> 4)) + 1;
    }
    return {container: 'FLAC (Free Lossless Audio Codec)', sampleRate, channels, bitsPerSample, tags};
  }
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf) return {container: 'WebM / Matroska Audio', tags};
  if (bytes.length >= 8 && String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]) === 'ftyp') {
    return {container: 'M4A / MP4 Audio', tags};
  }

  return {container: sig.replace(/[^\x20-\x7e]/g, '?'), tags};
}

export function mixChannelsToMono(
  channels: Float32Array[],
  mode: 'average' | 'left' | 'right' = 'average'
): Float32Array[] {
  if (!channels.length) return [];
  const len = channels[0].length;
  const out = new Float32Array(len);
  if (mode === 'left' || channels.length === 1) {
    out.set(channels[0]);
  } else if (mode === 'right') {
    out.set(channels[Math.min(1, channels.length - 1)]);
  } else {
    for (let i = 0; i < len; i++) {
      let s = 0;
      for (let c = 0; c < channels.length; c++) s += channels[c][i];
      out[i] = s / channels.length;
    }
  }
  return [out];
}

export function monoToStereoDuplicate(mono: Float32Array, panBalance = 0): Float32Array[] {
  const p = Math.max(-1, Math.min(1, panBalance));
  const lGain = p <= 0 ? 1 : 1 - p;
  const rGain = p >= 0 ? 1 : 1 + p;
  const left = new Float32Array(mono.length);
  const right = new Float32Array(mono.length);
  for (let i = 0; i < mono.length; i++) {
    left[i] = mono[i] * lGain;
    right[i] = mono[i] * rGain;
  }
  return [left, right];
}

export function reverseChannelBuffers(channels: Float32Array[]): Float32Array[] {
  return channels.map((ch) => {
    const out = new Float32Array(ch.length);
    for (let i = 0; i < ch.length; i++) out[i] = ch[ch.length - 1 - i];
    return out;
  });
}

export function applyFadeEnvelope(
  channels: Float32Array[],
  sampleRate: number,
  fadeInSec: number,
  fadeOutSec: number,
  curve: 'linear' | 'sine' = 'linear'
): Float32Array[] {
  const len = channels[0]?.length ?? 0;
  const inSamples = Math.min(len, Math.max(0, Math.round(fadeInSec * sampleRate)));
  const outSamples = Math.min(len, Math.max(0, Math.round(fadeOutSec * sampleRate)));

  return channels.map((ch) => {
    const out = new Float32Array(ch);
    for (let i = 0; i < inSamples; i++) {
      const t = i / Math.max(1, inSamples);
      out[i] *= curve === 'sine' ? Math.sin((t * Math.PI) / 2) : t;
    }
    for (let i = 0; i < outSamples; i++) {
      const idx = len - 1 - i;
      const t = i / Math.max(1, outSamples);
      out[idx] *= curve === 'sine' ? Math.sin((t * Math.PI) / 2) : t;
    }
    return out;
  });
}

export function measurePeakAndRmsDb(channels: Float32Array[]): {
  peakLinear: number;
  peakDb: number;
  rmsLinear: number;
  rmsDb: number;
} {
  let peak = 0;
  let sumSq = 0;
  let count = 0;
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) {
      const a = Math.abs(ch[i]);
      if (a > peak) peak = a;
      sumSq += ch[i] * ch[i];
      count++;
    }
  }
  const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
  return {
    peakLinear: peak,
    peakDb: peak > 1e-9 ? 20 * Math.log10(peak) : -120,
    rmsLinear: rms,
    rmsDb: rms > 1e-9 ? 20 * Math.log10(rms) : -120,
  };
}

export function normaliseChannels(
  channels: Float32Array[],
  mode: 'peak' | 'rms',
  targetDb: number
): {channels: Float32Array[]; appliedGainLinear: number; clippedPrevented: boolean} {
  const stats = measurePeakAndRmsDb(channels);
  const targetLinear = Math.pow(10, targetDb / 20);
  const ref = mode === 'rms' ? stats.rmsLinear : stats.peakLinear;
  let gain = ref > 1e-9 ? targetLinear / ref : 1;

  // Prevent severe clipping when RMS normalizing dynamic tracks unless soft-limited
  let clippedPrevented = false;
  if (stats.peakLinear * gain > 0.995 && mode === 'rms') {
    clippedPrevented = true;
  }

  const out = channels.map((ch) => {
    const res = new Float32Array(ch.length);
    for (let i = 0; i < ch.length; i++) {
      const v = ch[i] * gain;
      res[i] = Math.abs(v) > 0.995 ? Math.tanh(v) : v;
    }
    return res;
  });
  return {channels: out, appliedGainLinear: gain, clippedPrevented};
}

export function applyGainWithSoftClip(
  channels: Float32Array[],
  gainLinear: number,
  preventClip = true
): {channels: Float32Array[]; clippedSamples: number} {
  let clippedSamples = 0;
  const out = channels.map((ch) => {
    const res = new Float32Array(ch.length);
    for (let i = 0; i < ch.length; i++) {
      const v = ch[i] * gainLinear;
      if (Math.abs(v) > 1) {
        clippedSamples++;
        res[i] = preventClip ? Math.tanh(v) : Math.max(-1, Math.min(1, v));
      } else {
        res[i] = v;
      }
    }
    return res;
  });
  return {channels: out, clippedSamples};
}

export interface SilenceSegment {
  startSec: number;
  endSec: number;
  durationSec: number;
}

export function detectSilenceSegments(
  channels: Float32Array[],
  sampleRate: number,
  thresholdDb = -40,
  minDurationSec = 0.4
): SilenceSegment[] {
  const len = channels[0]?.length ?? 0;
  if (!len) return [];
  const winSize = Math.max(64, Math.floor(sampleRate * 0.02)); // 20ms windows
  const threshLin = Math.pow(10, thresholdDb / 20);
  const segments: SilenceSegment[] = [];

  let silentStart: number | null = null;
  for (let start = 0; start < len; start += winSize) {
    const end = Math.min(len, start + winSize);
    let peak = 0;
    for (const ch of channels) {
      for (let i = start; i < end; i++) {
        const a = Math.abs(ch[i]);
        if (a > peak) peak = a;
      }
    }
    const isSilent = peak < threshLin;
    const t = start / sampleRate;
    if (isSilent && silentStart === null) {
      silentStart = t;
    } else if (!isSilent && silentStart !== null) {
      const dur = t - silentStart;
      if (dur >= minDurationSec) {
        segments.push({
          startSec: Number(silentStart.toFixed(3)),
          endSec: Number(t.toFixed(3)),
          durationSec: Number(dur.toFixed(3)),
        });
      }
      silentStart = null;
    }
  }
  if (silentStart !== null) {
    const endT = len / sampleRate;
    const dur = endT - silentStart;
    if (dur >= minDurationSec) {
      segments.push({
        startSec: Number(silentStart.toFixed(3)),
        endSec: Number(endT.toFixed(3)),
        durationSec: Number(dur.toFixed(3)),
      });
    }
  }
  return segments;
}

/**
 * Pitch-preserving WSOLA (Waveform Similarity Overlap-Add) time-stretcher.
 * rate > 1.0 speeds up (shorter output, same pitch); rate < 1.0 slows down (longer output, same pitch).
 */
export function timeStretchWsola(
  channels: Float32Array[],
  sampleRate: number,
  rate: number
): Float32Array[] {
  const safeRate = Math.max(0.25, Math.min(4, rate));
  if (Math.abs(safeRate - 1) < 1e-4) return channels.map((c) => new Float32Array(c));

  const len = channels[0]?.length ?? 0;
  if (len < 512) return channels.map((c) => new Float32Array(c));

  const frameLen = Math.max(256, Math.round(sampleRate * 0.04)); // 40ms Hann window
  const synHop = Math.floor(frameLen / 2);
  const anaHop = Math.max(1, Math.round(synHop * safeRate));
  const searchRadius = Math.floor(frameLen / 4);

  const hann = new Float32Array(frameLen);
  for (let i = 0; i < frameLen; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (frameLen - 1)));
  }

  const outLen = Math.max(frameLen, Math.round(len / safeRate));

  // Find cross-correlation alignment offsets once on channel 0 for phase coherence across stereo channels
  const monoRef = channels[0];
  const anaPositions: number[] = [];
  let targetAna = 0;
  let prevEnd = 0;
  while (anaPositions.length * synHop + frameLen < outLen + frameLen && targetAna + frameLen < len) {
    let bestPos = targetAna;
    if (anaPositions.length > 0 && prevEnd > 0) {
      const lo = Math.max(0, targetAna - searchRadius);
      const hi = Math.min(len - frameLen, targetAna + searchRadius);
      let bestCorr = -Infinity;
      const overlap = Math.min(synHop, frameLen);
      for (let cand = lo; cand <= hi; cand += 4) {
        let corr = 0;
        for (let k = 0; k < overlap; k += 2) {
          corr += monoRef[prevEnd - overlap + k] * monoRef[cand + k];
        }
        if (corr > bestCorr) {
          bestCorr = corr;
          bestPos = cand;
        }
      }
    }
    anaPositions.push(bestPos);
    prevEnd = bestPos + synHop;
    targetAna += anaHop;
  }

  return channels.map((src) => {
    const out = new Float32Array(outLen);
    const norm = new Float32Array(outLen);
    for (let f = 0; f < anaPositions.length; f++) {
      const aStart = anaPositions[f];
      const sStart = f * synHop;
      for (let i = 0; i < frameLen && sStart + i < outLen && aStart + i < len; i++) {
        const w = hann[i];
        out[sStart + i] += src[aStart + i] * w;
        norm[sStart + i] += w;
      }
    }
    for (let i = 0; i < outLen; i++) {
      if (norm[i] > 1e-6) out[i] /= norm[i];
    }
    return out;
  });
}

/**
 * True Pitch Shifting without changing playback speed/duration:
 * Shifts pitch by `semitones` by time-stretching first by factor `2^(semitones/12)` (preserving duration after resampling)
 * and then linearly resampling back to the original sample count!
 */
export function pitchShiftChannels(
  channels: Float32Array[],
  sampleRate: number,
  semitones: number
): Float32Array[] {
  const safeSemi = Math.max(-12, Math.min(12, semitones));
  if (Math.abs(safeSemi) < 1e-3) return channels.map((c) => new Float32Array(c));

  const pitchFactor = Math.pow(2, safeSemi / 12);
  // Stretch duration by pitchFactor so resampling back at pitchFactor restores original length
  const stretched = timeStretchWsola(channels, sampleRate, 1 / pitchFactor);
  const targetLen = channels[0].length;

  return stretched.map((buf) => {
    const out = new Float32Array(targetLen);
    const maxIdx = buf.length - 1;
    for (let i = 0; i < targetLen; i++) {
      const pos = (i / Math.max(1, targetLen - 1)) * maxIdx;
      const i0 = Math.floor(pos);
      const i1 = Math.min(maxIdx, i0 + 1);
      const frac = pos - i0;
      out[i] = buf[i0] * (1 - frac) + buf[i1] * frac;
    }
    return out;
  });
}

/**
 * Local DSP spectral-like windowed RMS noise gate + optional 1st-order high-pass filter.
 */
export function spectralNoiseGate(
  channels: Float32Array[],
  sampleRate: number,
  thresholdDb = -36,
  reductionRatio = 0.85,
  highPassHz = 80
): Float32Array[] {
  const threshLin = Math.pow(10, thresholdDb / 20);
  const floorGain = Math.max(0.02, 1 - Math.max(0, Math.min(1, reductionRatio)));
  const blockLen = Math.max(128, Math.round(sampleRate * 0.015));

  // Optional 1-pole high-pass coefficients
  const rc = highPassHz > 0 ? 1 / (2 * Math.PI * highPassHz) : 0;
  const dt = 1 / sampleRate;
  const alpha = rc > 0 ? rc / (rc + dt) : 0;

  return channels.map((src) => {
    const filtered = new Float32Array(src.length);
    if (alpha > 0) {
      let prevIn = 0;
      let prevOut = 0;
      for (let i = 0; i < src.length; i++) {
        const y = alpha * (prevOut + src[i] - prevIn);
        prevIn = src[i];
        prevOut = y;
        filtered[i] = y;
      }
    } else {
      filtered.set(src);
    }

    const out = new Float32Array(filtered.length);
    let smoothGain = 1;
    for (let start = 0; start < filtered.length; start += blockLen) {
      const end = Math.min(filtered.length, start + blockLen);
      let sumSq = 0;
      for (let i = start; i < end; i++) sumSq += filtered[i] * filtered[i];
      const rms = Math.sqrt(sumSq / Math.max(1, end - start));
      const targetGain = rms >= threshLin ? 1 : floorGain + (1 - floorGain) * (rms / Math.max(1e-9, threshLin));
      for (let i = start; i < end; i++) {
        smoothGain = smoothGain * 0.96 + targetGain * 0.04;
        out[i] = filtered[i] * smoothGain;
      }
    }
    return out;
  });
}
