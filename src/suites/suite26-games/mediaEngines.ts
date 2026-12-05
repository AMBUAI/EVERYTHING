import {parseGifFrames, type ParsedGifFrame} from '../suite07-video/videoEngines';

export interface SubtitleCue {
  id: number;
  startMs: number;
  endMs: number;
  text: string;
}

export function formatSubtitleTimestamp(ms: number, format: 'srt' | 'vtt'): string {
  const safe = Math.max(0, Math.round(ms));
  const h = Math.floor(safe / 3600000);
  const m = Math.floor((safe % 3600000) / 60000);
  const s = Math.floor((safe % 60000) / 1000);
  const mil = safe % 1000;
  const sep = format === 'srt' ? ',' : '.';
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${sep}${String(mil).padStart(3, '0')}`;
}

export function parseSubtitleTimestampMs(raw: string): number | null {
  const clean = raw.trim().split(/\s+/)[0];
  const full = clean.match(/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/);
  if (full) {
    const mil = Number(full[4].padEnd(3, '0'));
    return Number(full[1]) * 3600000 + Number(full[2]) * 60000 + Number(full[3]) * 1000 + mil;
  }
  const short = clean.match(/^(\d{1,2}):(\d{2})[,.](\d{1,3})$/);
  if (short) {
    const mil = Number(short[3].padEnd(3, '0'));
    return Number(short[1]) * 60000 + Number(short[2]) * 1000 + mil;
  }
  return null;
}

export function detectSubtitleFormat(raw: string): 'vtt' | 'srt' | 'unknown' {
  const clean = raw.replace(/^\uFEFF/, '').trimStart();
  if (/^WEBVTT\b/i.test(clean)) return 'vtt';
  if (/-->/.test(clean)) return 'srt';
  return 'unknown';
}

export function parseSubtitles(raw: string): {
  format: 'vtt' | 'srt' | 'unknown';
  cues: SubtitleCue[];
  warnings: string[];
} {
  const format = detectSubtitleFormat(raw);
  const warnings: string[] = [];
  const cues: SubtitleCue[] = [];
  const normalized = raw.replace(/^\uFEFF/, '').trim();
  if (!normalized) return {format, cues: [], warnings: ['Subtitle input is empty.']};

  const blocks = normalized.split(/\r?\n\s*\r?\n/);
  for (const block of blocks) {
    const lines = block.split(/\r?\n/).map((l) => l.trimEnd());
    if (!lines.length) continue;
    if (/^WEBVTT\b/i.test(lines[0]) || /^NOTE\b/i.test(lines[0]) || /^STYLE\b/i.test(lines[0])) {
      if (/^WEBVTT\b/i.test(lines[0]) && lines.length === 1) continue;
    }

    const timingIdx = lines.findIndex((l) => l.includes('-->'));
    if (timingIdx === -1) continue;

    const arrowParts = lines[timingIdx].split('-->');
    if (arrowParts.length !== 2) {
      warnings.push(`Malformed timing line: "${lines[timingIdx]}"`);
      continue;
    }
    const startMs = parseSubtitleTimestampMs(arrowParts[0]);
    const endMs = parseSubtitleTimestampMs(arrowParts[1]);
    if (startMs === null || endMs === null) {
      warnings.push(`Unrecognized timestamp format: "${lines[timingIdx]}"`);
      continue;
    }
    if (endMs <= startMs) {
      warnings.push(`Invalid cue range (end <= start) at "${lines[timingIdx]}"`);
    }
    const text = lines.slice(timingIdx + 1).join('\n').trim();
    cues.push({id: cues.length + 1, startMs, endMs, text});
  }

  for (let i = 1; i < cues.length; i++) {
    if (cues[i].startMs < cues[i - 1].endMs) {
      warnings.push(`Cue #${i + 1} overlaps with Cue #${i}.`);
    }
  }

  return {format, cues, warnings};
}

export function shiftSubtitles(
  cues: SubtitleCue[],
  offsetMs: number,
  range?: {fromCueIndex?: number; toCueIndex?: number},
): {cues: SubtitleCue[]; clampedCount: number} {
  let clampedCount = 0;
  const from = range?.fromCueIndex ?? 1;
  const to = range?.toCueIndex ?? cues.length;
  const shifted = cues.map((c, idx) => {
    const oneBased = idx + 1;
    if (oneBased < from || oneBased > to) return c;
    const rawStart = c.startMs + offsetMs;
    const rawEnd = c.endMs + offsetMs;
    if (rawStart < 0) clampedCount++;
    const duration = Math.max(100, c.endMs - c.startMs);
    const startMs = Math.max(0, rawStart);
    const endMs = rawStart < 0 ? startMs + duration : Math.max(startMs + 100, rawEnd);
    return {...c, startMs, endMs};
  });
  return {cues: shifted, clampedCount};
}

export function serializeSubtitles(cues: SubtitleCue[], format: 'srt' | 'vtt'): string {
  const body = cues
    .map((c, idx) => {
      const timeLine = `${formatSubtitleTimestamp(c.startMs, format)} --> ${formatSubtitleTimestamp(c.endMs, format)}`;
      return format === 'srt' ? `${idx + 1}\n${timeLine}\n${c.text}` : `${timeLine}\n${c.text}`;
    })
    .join('\n\n');
  return format === 'vtt' ? `WEBVTT\n\n${body}\n` : `${body}\n`;
}

export function formatDurationHms(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m ${String(sec).padStart(2, '0')}s` : `${m}m ${String(sec).padStart(2, '0')}s`;
}

export function calcAudioPlaylistDuration(durationsSec: number[], speedFactor: number):
  | {
      ok: true;
      trackCount: number;
      totalSeconds: number;
      averageSeconds: number;
      adjustedSeconds: number;
      formattedTotal: string;
      formattedAverage: string;
      formattedAdjusted: string;
    }
  | {ok: false; error: string} {
  if (!durationsSec.length || speedFactor <= 0) {
    return {ok: false, error: 'Add at least one track duration and keep speed > 0.'};
  }
  const totalSeconds = durationsSec.reduce((s, d) => s + Math.max(0, d), 0);
  const averageSeconds = totalSeconds / durationsSec.length;
  const adjustedSeconds = totalSeconds / speedFactor;
  return {
    ok: true,
    trackCount: durationsSec.length,
    totalSeconds: Number(totalSeconds.toFixed(1)),
    averageSeconds: Number(averageSeconds.toFixed(1)),
    adjustedSeconds: Number(adjustedSeconds.toFixed(1)),
    formattedTotal: formatDurationHms(totalSeconds),
    formattedAverage: formatDurationHms(averageSeconds),
    formattedAdjusted: formatDurationHms(adjustedSeconds),
  };
}

export function calcVideoWatchTime(params: {
  durationsMinutes: number[];
  playbackSpeed: number;
  breakMinutesPerVideo: number;
}):
  | {
      ok: true;
      videoCount: number;
      rawMinutes: number;
      watchMinutesAtSpeed: number;
      totalBreakMinutes: number;
      totalMinutes: number;
      formattedTotal: string;
    }
  | {ok: false; error: string} {
  if (!params.durationsMinutes.length || params.playbackSpeed <= 0 || params.breakMinutesPerVideo < 0) {
    return {ok: false, error: 'Provide at least one video duration, speed > 0, and break >= 0.'};
  }
  const rawMinutes = params.durationsMinutes.reduce((s, m) => s + Math.max(0, m), 0);
  const watchMinutesAtSpeed = rawMinutes / params.playbackSpeed;
  const totalBreakMinutes = Math.max(0, params.durationsMinutes.length - 1) * params.breakMinutesPerVideo;
  const totalMinutes = watchMinutesAtSpeed + totalBreakMinutes;
  return {
    ok: true,
    videoCount: params.durationsMinutes.length,
    rawMinutes: Number(rawMinutes.toFixed(1)),
    watchMinutesAtSpeed: Number(watchMinutesAtSpeed.toFixed(1)),
    totalBreakMinutes: Number(totalBreakMinutes.toFixed(1)),
    totalMinutes: Number(totalMinutes.toFixed(1)),
    formattedTotal: formatDurationHms(totalMinutes * 60),
  };
}

export function estimateMediaStorage(params: {
  audioBitrateKbps: number;
  audioDurationSec: number;
  audioFiles: number;
  videoBitrateKbps: number;
  videoDurationSec: number;
  videoFiles: number;
  imageWidthPx: number;
  imageHeightPx: number;
  imageBitsPerPixel: number;
  imageFiles: number;
}): {
  audioBytes: number;
  videoBytes: number;
  imageBytes: number;
  totalBytes: number;
} {
  const audioBytes = Math.round(((Math.max(0, params.audioBitrateKbps) * 1000) / 8) * Math.max(0, params.audioDurationSec) * Math.max(0, params.audioFiles));
  const videoBytes = Math.round(((Math.max(0, params.videoBitrateKbps) * 1000) / 8) * Math.max(0, params.videoDurationSec) * Math.max(0, params.videoFiles));
  const imageBytes = Math.round(((Math.max(0, params.imageWidthPx) * Math.max(0, params.imageHeightPx) * Math.max(0, params.imageBitsPerPixel)) / 8) * Math.max(0, params.imageFiles));
  return {
    audioBytes,
    videoBytes,
    imageBytes,
    totalBytes: audioBytes + videoBytes + imageBytes,
  };
}

export function parseGifLoopCount(bytes: Uint8Array): number | null {
  // Scan for Netscape 2.0 / Animexts 1.0 Application Extension: 0x21 0xFF 0x0B "NETSCAPE2.0" 0x03 0x01 <uint16 LE loopCount> 0x00
  for (let i = 0; i + 18 < bytes.length; i++) {
    if (bytes[i] === 0x21 && bytes[i + 1] === 0xff && bytes[i + 2] === 0x0b) {
      const appId = String.fromCharCode(...bytes.subarray(i + 3, i + 14));
      if (appId === 'NETSCAPE2.0' || appId === 'ANIMEXTS1.0') {
        if (bytes[i + 14] === 0x03 && bytes[i + 15] === 0x01) {
          return bytes[i + 16] | (bytes[i + 17] << 8);
        }
      }
    }
  }
  return null;
}

export interface InspectedGifSummary {
  width: number;
  height: number;
  frameCount: number;
  totalDurationMs: number;
  loopCount: number | null;
  frames: ParsedGifFrame[];
}

export function inspectGifBytes(bytes: Uint8Array): InspectedGifSummary {
  const parsed = parseGifFrames(bytes);
  const loopCount = parseGifLoopCount(bytes);
  return {
    width: parsed.width,
    height: parsed.height,
    frameCount: parsed.frames.length,
    totalDurationMs: parsed.totalDurationMs,
    loopCount,
    frames: parsed.frames,
  };
}

export function analyzeGifOptimizationMetrics(details: InspectedGifSummary, fileSizeBytes: number): {
  uncompressedRgbaBytes: number;
  averageBytesPerFrame: number;
  minFrameDelayMs: number;
  maxFrameDelayMs: number;
  approaches: string[];
} {
  const uncompressedRgbaBytes = details.width * details.height * 4 * details.frameCount;
  const averageBytesPerFrame = details.frameCount > 0 ? Math.round(fileSizeBytes / details.frameCount) : 0;
  const delays = details.frames.map((f) => f.delayMs);
  const minFrameDelayMs = delays.length ? Math.min(...delays) : 0;
  const maxFrameDelayMs = delays.length ? Math.max(...delays) : 0;
  const approaches: string[] = [];

  if (details.width > 640 || details.height > 640) {
    approaches.push(`Downscale canvas (${details.width}×${details.height}px -> <=480px width scales pixel count quadratically).`);
  }
  if (details.frameCount > 30) {
    approaches.push(`Drop every 2nd frame (${details.frameCount} -> ~${Math.ceil(details.frameCount / 2)} frames) while doubling frame delay.`);
  }
  if (averageBytesPerFrame > 12_000) {
    approaches.push('Use local palette quantization / reduce global color table size (256 -> 64 or 128 colors).');
  }
  approaches.push('Crop unchanged outer regions or consider MP4/WebM export for video-like clips.');

  return {
    uncompressedRgbaBytes,
    averageBytesPerFrame,
    minFrameDelayMs,
    maxFrameDelayMs,
    approaches,
  };
}

export function comparePlaybackSpeeds(originalDurationSec: number, speeds: number[]):
  | {
      ok: true;
      rows: Array<{speed: number; resultingSec: number; deltaSec: number; formattedResult: string; formattedSaved: string}>;
    }
  | {ok: false; error: string} {
  if (!Number.isFinite(originalDurationSec) || originalDurationSec <= 0) {
    return {ok: false, error: 'Original duration must be positive.'};
  }
  const validSpeeds = speeds.filter((s) => Number.isFinite(s) && s > 0);
  if (!validSpeeds.length) return {ok: false, error: 'Provide at least one positive speed factor.'};

  const rows = validSpeeds.map((speed) => {
    const resultingSec = originalDurationSec / speed;
    const savedSec = originalDurationSec - resultingSec;
    return {
      speed,
      resultingSec: Number(resultingSec.toFixed(1)),
      deltaSec: Number(savedSec.toFixed(1)),
      formattedResult: formatDurationHms(resultingSec),
      formattedSaved: savedSec >= 0 ? `-${formatDurationHms(savedSec)} saved` : `+${formatDurationHms(Math.abs(savedSec))} slower`,
    };
  });
  return {ok: true, rows};
}

export function cryptoRandomPickIndex(length: number): number {
  if (length <= 0) return -1;
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / length) * length;
  let v = 0;
  do {
    crypto.getRandomValues(buf);
    v = buf[0];
  } while (v >= limit);
  return v % length;
}

export function pickRandomEntertainmentItem<T extends {id: string; category: string}>(params: {
  items: T[];
  categoryFilter: string;
  excludeIds: string[];
}): T | null {
  const pool = params.items.filter((it) => {
    if (params.categoryFilter !== 'All' && it.category !== params.categoryFilter) return false;
    return !params.excludeIds.includes(it.id);
  });
  if (!pool.length) return null;
  return pool[cryptoRandomPickIndex(pool.length)];
}

export function computeScoreboardStandings(
  players: Array<{id: string; name: string; roundScores: number[]}>,
): Array<{id: string; name: string; total: number; rank: number}> {
  const withTotals = players
    .map((p) => ({
      id: p.id,
      name: p.name,
      total: p.roundScores.reduce((s, v) => s + (Number.isFinite(v) ? v : 0), 0),
    }))
    .sort((a, b) => b.total - a.total);

  let currentRank = 1;
  return withTotals.map((p, idx) => {
    if (idx > 0 && p.total < withTotals[idx - 1].total) {
      currentRank = idx + 1;
    }
    return {...p, rank: currentRank};
  });
}
