// ============================================================================
// Batch 11 Suite 40 Engines — Physical Phone Utilities, Sensors, Screen & Audio
// ============================================================================

export interface TiltReading {
  rawBeta: number;
  rawGamma: number;
  pitchDeg: number;
  rollDeg: number;
  totalTiltDeg: number;
  isLevel: boolean;
}

export function computeBubbleTiltAngles(
  rawBeta: number,
  rawGamma: number,
  zeroBeta = 0,
  zeroGamma = 0,
  sensitivityDeg = 1.0
): TiltReading {
  const b = Number.isFinite(rawBeta) ? rawBeta : 0;
  const g = Number.isFinite(rawGamma) ? rawGamma : 0;
  const zb = Number.isFinite(zeroBeta) ? zeroBeta : 0;
  const zg = Number.isFinite(zeroGamma) ? zeroGamma : 0;
  const pitchDeg = Math.max(-90, Math.min(90, Number((b - zb).toFixed(2))));
  const rollDeg = Math.max(-90, Math.min(90, Number((g - zg).toFixed(2))));
  const totalTiltDeg = Number(Math.hypot(pitchDeg, rollDeg).toFixed(2));
  const tol = Math.max(0.1, sensitivityDeg);
  return {
    rawBeta: b,
    rawGamma: g,
    pitchDeg,
    rollDeg,
    totalTiltDeg,
    isLevel: Math.abs(pitchDeg) <= tol && Math.abs(rollDeg) <= tol,
  };
}

export const STANDARD_CREDIT_CARD_MM = {width: 85.6, height: 53.98} as const;

export function computeRulerPxPerMm(params: {
  mode: 'css-default' | 'known-length' | 'credit-card';
  knownValue?: number;
  knownUnit?: 'mm' | 'cm' | 'in';
  measuredPx?: number;
  cardAxis?: 'width' | 'height';
}): {ok: true; pxPerMm: number; calibrated: boolean} | {ok: false; error: string} {
  if (params.mode === 'css-default') {
    // CSS standard 96 px = 1 in = 25.4 mm
    return {ok: true, pxPerMm: 96 / 25.4, calibrated: false};
  }
  const px = Number(params.measuredPx);
  if (!Number.isFinite(px) || px < 20) {
    return {ok: false, error: 'Measured calibration bar width must be at least 20 CSS px.'};
  }
  if (params.mode === 'credit-card') {
    const mm = params.cardAxis === 'height' ? STANDARD_CREDIT_CARD_MM.height : STANDARD_CREDIT_CARD_MM.width;
    return {ok: true, pxPerMm: Number((px / mm).toFixed(4)), calibrated: true};
  }
  const val = Number(params.knownValue);
  if (!Number.isFinite(val) || val <= 0) {
    return {ok: false, error: 'Known calibration length must be greater than 0.'};
  }
  const mm = params.knownUnit === 'in' ? val * 25.4 : params.knownUnit === 'cm' ? val * 10 : val;
  return {ok: true, pxPerMm: Number((px / mm).toFixed(4)), calibrated: true};
}

export function computeProtractorAngles(
  baselineAngleDeg: number,
  armAngleDeg: number
): {
  clockwiseDeg: number;
  anticlockwiseDeg: number;
  acuteOrObtuseDeg: number;
} {
  const norm = (a: number) => ((a % 360) + 360) % 360;
  const b = norm(baselineAngleDeg);
  const r = norm(armAngleDeg);
  const clockwiseDeg = Number((((r - b) % 360 + 360) % 360).toFixed(1));
  const anticlockwiseDeg = Number((((b - r) % 360 + 360) % 360).toFixed(1));
  const acuteOrObtuseDeg = Number(Math.min(clockwiseDeg, anticlockwiseDeg).toFixed(1));
  return {clockwiseDeg, anticlockwiseDeg, acuteOrObtuseDeg};
}

export function computeShakeDelta(
  ax: number | null,
  ay: number | null,
  az: number | null,
  prev?: {ax: number; ay: number; az: number} | null
): number {
  const x = ax ?? 0;
  const y = ay ?? 0;
  const z = az ?? 0;
  if (!prev) return Number(Math.hypot(x, y, z).toFixed(2));
  return Number(Math.hypot(x - prev.ax, y - prev.ay, z - prev.az).toFixed(2));
}

export interface MotionSample {
  timestampIso: string;
  elapsedMs: number;
  ax: number | null;
  ay: number | null;
  az: number | null;
  rotAlpha: number | null;
  rotBeta: number | null;
  rotGamma: number | null;
  orientAlpha: number | null;
  orientBeta: number | null;
  orientGamma: number | null;
}

export function buildMotionCsv(samples: MotionSample[]): string {
  const header = 'timestamp_iso,elapsed_ms,ax_m_s2,ay_m_s2,az_m_s2,rot_alpha_deg_s,rot_beta_deg_s,rot_gamma_deg_s,orient_alpha_deg,orient_beta_deg,orient_gamma_deg';
  const rows = samples.map((s) =>
    [
      s.timestampIso,
      s.elapsedMs.toFixed(0),
      s.ax === null ? 'unavailable' : s.ax.toFixed(4),
      s.ay === null ? 'unavailable' : s.ay.toFixed(4),
      s.az === null ? 'unavailable' : s.az.toFixed(4),
      s.rotAlpha === null ? 'unavailable' : s.rotAlpha.toFixed(3),
      s.rotBeta === null ? 'unavailable' : s.rotBeta.toFixed(3),
      s.rotGamma === null ? 'unavailable' : s.rotGamma.toFixed(3),
      s.orientAlpha === null ? 'unavailable' : s.orientAlpha.toFixed(2),
      s.orientBeta === null ? 'unavailable' : s.orientBeta.toFixed(2),
      s.orientGamma === null ? 'unavailable' : s.orientGamma.toFixed(2),
    ].join(',')
  );
  return [header, ...rows].join('\n');
}

export interface RefreshRateStats {
  sampleCount: number;
  avgDeltaMs: number;
  estimatedFps: number;
  minFps: number;
  maxFps: number;
  jitterMs: number;
  frameFpsSeries: number[];
}

export function estimateRefreshRateStats(timestampsMs: number[]): RefreshRateStats {
  if (timestampsMs.length < 2) {
    return {sampleCount: timestampsMs.length, avgDeltaMs: 0, estimatedFps: 0, minFps: 0, maxFps: 0, jitterMs: 0, frameFpsSeries: []};
  }
  const deltas: number[] = [];
  for (let i = 1; i < timestampsMs.length; i++) {
    const d = timestampsMs[i] - timestampsMs[i - 1];
    if (d > 0.5 && d < 500) deltas.push(d);
  }
  if (deltas.length === 0) {
    return {sampleCount: timestampsMs.length, avgDeltaMs: 0, estimatedFps: 0, minFps: 0, maxFps: 0, jitterMs: 0, frameFpsSeries: []};
  }
  const avgDelta = deltas.reduce((s, d) => s + d, 0) / deltas.length;
  const frameFpsSeries = deltas.map((d) => Number((1000 / d).toFixed(1)));
  const minFps = Math.min(...frameFpsSeries);
  const maxFps = Math.max(...frameFpsSeries);
  const variance = deltas.reduce((s, d) => s + (d - avgDelta) ** 2, 0) / deltas.length;
  return {
    sampleCount: deltas.length,
    avgDeltaMs: Number(avgDelta.toFixed(2)),
    estimatedFps: Number((1000 / avgDelta).toFixed(1)),
    minFps: Number(minFps.toFixed(1)),
    maxFps: Number(maxFps.toFixed(1)),
    jitterMs: Number(Math.sqrt(variance).toFixed(2)),
    frameFpsSeries,
  };
}

export interface SensorSupportEntry {
  id: string;
  label: string;
  apiPresent: boolean;
  permissionNote: string;
  note: string;
}

export function inspectBrowserSensorApis(win: Record<string, unknown>, nav: Record<string, unknown>): SensorSupportEntry[] {
  const hasFn = (k: string) => typeof win[k] === 'function';
  return [
    {
      id: 'deviceorientation',
      label: 'DeviceOrientationEvent (alpha / beta / gamma)',
      apiPresent: hasFn('DeviceOrientationEvent'),
      permissionNote: typeof (win.DeviceOrientationEvent as {requestPermission?: unknown} | undefined)?.requestPermission === 'function' ? 'Explicit prompt required (iOS/Safari)' : 'Browser event listener',
      note: 'API symbol present does not confirm physical gyroscope/magnetometer hardware until live non-null readings arrive.',
    },
    {
      id: 'devicemotion',
      label: 'DeviceMotionEvent (acceleration & rotationRate)',
      apiPresent: hasFn('DeviceMotionEvent'),
      permissionNote: typeof (win.DeviceMotionEvent as {requestPermission?: unknown} | undefined)?.requestPermission === 'function' ? 'Explicit prompt required (iOS/Safari)' : 'Browser event listener',
      note: 'Requires mobile accelerometer/IMU hardware for real non-zero events.',
    },
    {
      id: 'accelerometer',
      label: 'Generic Sensor: Accelerometer',
      apiPresent: hasFn('Accelerometer'),
      permissionNote: 'Requires Permissions Policy & user gesture',
      note: 'Chromium-only Generic Sensor API; not exposed in Firefox/Safari.',
    },
    {
      id: 'gyroscope',
      label: 'Generic Sensor: Gyroscope',
      apiPresent: hasFn('Gyroscope'),
      permissionNote: 'Requires Permissions Policy & user gesture',
      note: 'Chromium-only Generic Sensor API; absent on most desktop hardware.',
    },
    {
      id: 'magnetometer',
      label: 'Generic Sensor: Magnetometer',
      apiPresent: hasFn('Magnetometer'),
      permissionNote: 'Often disabled unless Chrome flag or native Android app',
      note: 'Native Android integration is recommended where browser blocks Magnetometer.',
    },
    {
      id: 'ambientlight',
      label: 'Generic Sensor: AmbientLightSensor',
      apiPresent: hasFn('AmbientLightSensor'),
      permissionNote: 'Usually disabled by browser privacy defaults',
      note: 'Most modern mobile browsers hide raw lux readings.',
    },
    {
      id: 'proximity',
      label: 'ProximitySensor',
      apiPresent: hasFn('ProximitySensor'),
      permissionNote: 'Typically unavailable in web browsers',
      note: 'Requires native Android OS sensor APIs on virtually all devices.',
    },
    {
      id: 'vibration',
      label: 'Vibration API (navigator.vibrate)',
      apiPresent: typeof nav.vibrate === 'function',
      permissionNote: 'Requires recent user interaction',
      note: 'Timing patterns only; browser API does not control vibration strength.',
    },
    {
      id: 'camera-mic',
      label: 'MediaDevices (Camera / Torch / Microphone)',
      apiPresent: typeof (nav.mediaDevices as {getUserMedia?: unknown} | undefined)?.getUserMedia === 'function',
      permissionNote: 'Requires HTTPS/localhost & explicit user grant',
      note: 'Hardware camera torch requires Android Chrome + rear camera capabilities.',
    },
  ];
}

export function playShortToneBeep(freqHz = 880, durationSec = 0.08, gainLevel = 0.08): void {
  if (typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freqHz;
    gain.gain.setValueAtTime(Math.min(0.25, Math.max(0.01, gainLevel)), ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationSec);
    setTimeout(() => { void ctx.close().catch(() => {}); }, Math.round((durationSec + 0.1) * 1000));
  } catch {
    // Ignore audio blocked errors
  }
}

export function validateCustomVibratePattern(raw: string): {ok: true; pattern: number[]} | {ok: false; error: string} {
  const parts = raw.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
  if (parts.length === 0) return {ok: false, error: 'Enter comma-separated durations in milliseconds (e.g. 120,80,250).'};
  const nums: number[] = [];
  for (const p of parts) {
    const n = Number(p);
    if (!Number.isFinite(n) || n < 0 || n > 10000) {
      return {ok: false, error: `Invalid segment "${p}". Each value must be between 0 and 10000 ms.`};
    }
    nums.push(Math.round(n));
  }
  return {ok: true, pattern: nums};
}
