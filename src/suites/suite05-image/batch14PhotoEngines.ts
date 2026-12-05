import Decimal from 'decimal.js';

export interface SensorPreset {
  id: string;
  label: string;
  widthMm: number;
  heightMm: number;
  cropFactor: number;
  cocMm: number;
  pixelPitchUm: number;
}

export const SENSOR_PRESETS: SensorPreset[] = [
  {id: 'ff', label: 'Full Frame (35mm)', widthMm: 36, heightMm: 24, cropFactor: 1.0, cocMm: 0.03, pixelPitchUm: 5.9},
  {id: 'apsc-std', label: 'APS-C (Nikon / Sony / Fuji)', widthMm: 23.5, heightMm: 15.6, cropFactor: 1.5, cocMm: 0.02, pixelPitchUm: 3.9},
  {id: 'apsc-canon', label: 'APS-C (Canon)', widthMm: 22.3, heightMm: 14.9, cropFactor: 1.6, cocMm: 0.019, pixelPitchUm: 3.7},
  {id: 'mft', label: 'Micro Four Thirds (MFT)', widthMm: 17.3, heightMm: 13.0, cropFactor: 2.0, cocMm: 0.015, pixelPitchUm: 3.3},
  {id: '1in', label: '1-inch Sensor', widthMm: 13.2, heightMm: 8.8, cropFactor: 2.7, cocMm: 0.011, pixelPitchUm: 2.4},
  {id: 'mf', label: 'Medium Format (44×33)', widthMm: 43.8, heightMm: 32.9, cropFactor: 0.79, cocMm: 0.036, pixelPitchUm: 5.3},
];

export const STANDARD_APERTURES = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22];
export const STANDARD_SHUTTERS = [
  1 / 4000, 1 / 2000, 1 / 1000, 1 / 500, 1 / 250, 1 / 125, 1 / 60, 1 / 30, 1 / 15, 1 / 8, 1 / 4, 0.5, 1, 2, 4, 8, 15, 30,
];
export const STANDARD_ISOS = [50, 100, 200, 400, 800, 1600, 3200, 6400, 12800];

export function formatShutterSpeed(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '—';
  if (sec < 0.75) {
    const denom = 1 / sec;
    return `1/${denom >= 10 ? Math.round(denom) : Number(denom.toFixed(1))}s`;
  }
  if (sec < 60) return `${sec >= 10 ? Math.round(sec) : Number(sec.toFixed(2))} s`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  if (m < 60) return `${m}m ${s}s`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return `${h}h ${rm}m ${s}s`;
}

export function calculateEv100(apertureN: number, shutterSec: number, iso: number): {
  ok: boolean;
  error?: string;
  evAtIso: number;
  ev100: number;
} {
  if (!Number.isFinite(apertureN) || apertureN <= 0 || !Number.isFinite(shutterSec) || shutterSec <= 0 || !Number.isFinite(iso) || iso <= 0) {
    return {ok: false, error: 'Aperture, shutter speed, and ISO must be positive numbers.', evAtIso: 0, ev100: 0};
  }
  const evAtIso = Math.log2((apertureN * apertureN) / shutterSec);
  const ev100 = evAtIso - Math.log2(iso / 100);
  return {ok: true, evAtIso: Number(evAtIso.toFixed(2)), ev100: Number(ev100.toFixed(2))};
}

export function solveExposureParameter(params: {
  solveFor: 'ev100' | 'aperture' | 'shutter' | 'iso';
  ev100: number;
  apertureN: number;
  shutterSec: number;
  iso: number;
}): {
  ok: boolean;
  error?: string;
  ev100: number;
  apertureN: number;
  shutterSec: number;
  iso: number;
  equivalents: Array<{apertureN: number; shutterSec: number; iso: number; label: string}>;
} {
  let {ev100, apertureN, shutterSec, iso} = params;
  if (params.solveFor === 'ev100') {
    const res = calculateEv100(apertureN, shutterSec, iso);
    if (!res.ok) return {ok: false, error: res.error, ev100: 0, apertureN, shutterSec, iso, equivalents: []};
    ev100 = res.ev100;
  } else if (params.solveFor === 'aperture') {
    if (shutterSec <= 0 || iso <= 0) return {ok: false, error: 'Shutter and ISO must be positive.', ev100, apertureN, shutterSec, iso, equivalents: []};
    apertureN = Math.sqrt(shutterSec * Math.pow(2, ev100 + Math.log2(iso / 100)));
  } else if (params.solveFor === 'shutter') {
    if (apertureN <= 0 || iso <= 0) return {ok: false, error: 'Aperture and ISO must be positive.', ev100, apertureN, shutterSec, iso, equivalents: []};
    shutterSec = (apertureN * apertureN) / Math.pow(2, ev100 + Math.log2(iso / 100));
  } else {
    if (apertureN <= 0 || shutterSec <= 0) return {ok: false, error: 'Aperture and shutter must be positive.', ev100, apertureN, shutterSec, iso, equivalents: []};
    iso = 100 * ((apertureN * apertureN) / shutterSec) / Math.pow(2, ev100);
  }

  const equivalents = STANDARD_APERTURES.map((n) => {
    const eqShutter = (n * n) / Math.pow(2, ev100 + Math.log2(iso / 100));
    return {
      apertureN: n,
      shutterSec: eqShutter,
      iso: Math.round(iso),
      label: `f/${n} · ${formatShutterSpeed(eqShutter)} · ISO ${Math.round(iso)}`,
    };
  });

  return {
    ok: true,
    ev100: Number(ev100.toFixed(2)),
    apertureN: Number(apertureN.toFixed(2)),
    shutterSec,
    iso: Math.round(iso),
    equivalents,
  };
}

export function calculateDepthOfField(params: {
  focalMm: number;
  fStop: number;
  distM: number;
  cocMm: number;
}): {
  ok: boolean;
  error?: string;
  hyperfocalM: number;
  nearLimitM: number;
  farLimitM: number | null;
  totalDofM: number | null;
  inFrontM: number;
  behindM: number | null;
  frontPct: number | null;
  behindPct: number | null;
} {
  const {focalMm, fStop, distM, cocMm} = params;
  const distMm = distM * 1000;
  if (focalMm <= 0 || fStop <= 0 || cocMm <= 0 || distMm <= focalMm) {
    return {
      ok: false,
      error: 'Focal length, f-stop, CoC must be > 0 and subject distance must exceed focal length.',
      hyperfocalM: 0, nearLimitM: 0, farLimitM: null, totalDofM: null, inFrontM: 0, behindM: null, frontPct: null, behindPct: null,
    };
  }
  const hMm = (focalMm * focalMm) / (fStop * cocMm) + focalMm;
  const dnMm = (hMm * distMm) / (hMm + (distMm - focalMm));
  const isInfinity = distMm >= hMm;
  const dfMm = isInfinity ? null : (hMm * distMm) / (hMm - (distMm - focalMm));

  const nearLimitM = dnMm / 1000;
  const farLimitM = dfMm === null ? null : dfMm / 1000;
  const totalDofM = farLimitM === null ? null : Math.max(0, farLimitM - nearLimitM);
  const inFrontM = Math.max(0, distM - nearLimitM);
  const behindM = farLimitM === null ? null : Math.max(0, farLimitM - distM);
  const frontPct = totalDofM && totalDofM > 0 ? Number(((inFrontM / totalDofM) * 100).toFixed(1)) : null;
  const behindPct = totalDofM && totalDofM > 0 && behindM !== null ? Number(((behindM / totalDofM) * 100).toFixed(1)) : null;

  return {
    ok: true,
    hyperfocalM: Number((hMm / 1000).toFixed(2)),
    nearLimitM: Number(nearLimitM.toFixed(3)),
    farLimitM: farLimitM === null ? null : Number(farLimitM.toFixed(3)),
    totalDofM: totalDofM === null ? null : Number(totalDofM.toFixed(3)),
    inFrontM: Number(inFrontM.toFixed(3)),
    behindM: behindM === null ? null : Number(behindM.toFixed(3)),
    frontPct,
    behindPct,
  };
}

export function calculateHyperfocal(focalMm: number, fStop: number, cocMm: number): {
  ok: boolean;
  error?: string;
  hyperfocalM: number;
  nearLimitM: number;
} {
  if (focalMm <= 0 || fStop <= 0 || cocMm <= 0) {
    return {ok: false, error: 'Focal length, f-stop, and CoC must be positive.', hyperfocalM: 0, nearLimitM: 0};
  }
  const hMm = (focalMm * focalMm) / (fStop * cocMm) + focalMm;
  const hM = hMm / 1000;
  return {
    ok: true,
    hyperfocalM: Number(hM.toFixed(2)),
    nearLimitM: Number((hM / 2).toFixed(2)),
  };
}

export function calculateFieldOfView(params: {
  focalMm: number;
  sensorWmm: number;
  sensorHmm: number;
  subjectDistM: number;
}): {
  ok: boolean;
  error?: string;
  fovHorizontalDeg: number;
  fovVerticalDeg: number;
  fovDiagonalDeg: number;
  coverageWidthM: number;
  coverageHeightM: number;
} {
  const {focalMm, sensorWmm, sensorHmm, subjectDistM} = params;
  if (focalMm <= 0 || sensorWmm <= 0 || sensorHmm <= 0 || subjectDistM <= 0) {
    return {
      ok: false,
      error: 'Focal length, sensor dimensions, and subject distance must be positive.',
      fovHorizontalDeg: 0, fovVerticalDeg: 0, fovDiagonalDeg: 0, coverageWidthM: 0, coverageHeightM: 0,
    };
  }
  const radToDeg = 180 / Math.PI;
  const diagMm = Math.hypot(sensorWmm, sensorHmm);
  const fovH = 2 * Math.atan(sensorWmm / (2 * focalMm)) * radToDeg;
  const fovV = 2 * Math.atan(sensorHmm / (2 * focalMm)) * radToDeg;
  const fovD = 2 * Math.atan(diagMm / (2 * focalMm)) * radToDeg;
  const covW = (subjectDistM * sensorWmm) / focalMm;
  const covH = (subjectDistM * sensorHmm) / focalMm;

  return {
    ok: true,
    fovHorizontalDeg: Number(fovH.toFixed(2)),
    fovVerticalDeg: Number(fovV.toFixed(2)),
    fovDiagonalDeg: Number(fovD.toFixed(2)),
    coverageWidthM: Number(covW.toFixed(2)),
    coverageHeightM: Number(covH.toFixed(2)),
  };
}

export function calculateEquivalentFocalLength(focalMm: number, fStop: number, cropFactor: number): {
  ok: boolean;
  error?: string;
  physicalFocalMm: number;
  equivalentFocalMm: number;
  physicalFStop: number;
  equivalentDofFStop: number;
  exposureFStopUnchanged: number;
} {
  if (focalMm <= 0 || fStop <= 0 || cropFactor <= 0) {
    return {
      ok: false, error: 'Inputs must be positive.',
      physicalFocalMm: 0, equivalentFocalMm: 0, physicalFStop: 0, equivalentDofFStop: 0, exposureFStopUnchanged: 0,
    };
  }
  return {
    ok: true,
    physicalFocalMm: focalMm,
    equivalentFocalMm: Number((focalMm * cropFactor).toFixed(1)),
    physicalFStop: fStop,
    equivalentDofFStop: Number((fStop * cropFactor).toFixed(2)),
    exposureFStopUnchanged: fStop,
  };
}

export function calculateFlashGuideNumber(params: {
  solveFor: 'distance' | 'aperture' | 'gn100';
  gn100m: number;
  distanceM: number;
  fStop: number;
  iso: number;
  powerFraction: number;
}): {
  ok: boolean;
  error?: string;
  gn100m: number;
  effectiveGnM: number;
  distanceM: number;
  fStop: number;
} {
  const {solveFor, iso, powerFraction} = params;
  if (iso <= 0 || powerFraction <= 0) {
    return {ok: false, error: 'ISO and power fraction must be positive.', gn100m: 0, effectiveGnM: 0, distanceM: 0, fStop: 0};
  }
  const scale = Math.sqrt(iso / 100) * Math.sqrt(powerFraction);
  let gn100m = params.gn100m;
  let distanceM = params.distanceM;
  let fStop = params.fStop;

  if (solveFor === 'distance') {
    if (gn100m <= 0 || fStop <= 0) return {ok: false, error: 'Guide Number and f-stop must be positive.', gn100m, effectiveGnM: 0, distanceM, fStop};
    const eff = gn100m * scale;
    distanceM = eff / fStop;
    return {ok: true, gn100m, effectiveGnM: Number(eff.toFixed(2)), distanceM: Number(distanceM.toFixed(2)), fStop};
  }
  if (solveFor === 'aperture') {
    if (gn100m <= 0 || distanceM <= 0) return {ok: false, error: 'Guide Number and distance must be positive.', gn100m, effectiveGnM: 0, distanceM, fStop};
    const eff = gn100m * scale;
    fStop = eff / distanceM;
    return {ok: true, gn100m, effectiveGnM: Number(eff.toFixed(2)), distanceM, fStop: Number(fStop.toFixed(2))};
  }
  if (distanceM <= 0 || fStop <= 0) return {ok: false, error: 'Distance and f-stop must be positive.', gn100m, effectiveGnM: 0, distanceM, fStop};
  const eff = distanceM * fStop;
  gn100m = eff / scale;
  return {ok: true, gn100m: Number(gn100m.toFixed(2)), effectiveGnM: Number(eff.toFixed(2)), distanceM, fStop};
}

export function calculateLongExposureNd(params: {
  baseShutterSec: number;
  mode: 'stops' | 'factor';
  ndStops: number;
  ndFactor: number;
}): {
  ok: boolean;
  error?: string;
  stops: number;
  factor: number;
  targetShutterSec: number;
  formattedTarget: string;
} {
  const {baseShutterSec, mode, ndStops, ndFactor} = params;
  if (baseShutterSec <= 0) return {ok: false, error: 'Base shutter speed must be positive.', stops: 0, factor: 1, targetShutterSec: 0, formattedTarget: '—'};
  let stops = ndStops;
  let factor = Math.pow(2, ndStops);
  if (mode === 'factor') {
    if (ndFactor < 1) return {ok: false, error: 'ND optical factor must be >= 1 (e.g., 8, 64, 1000).', stops: 0, factor: 1, targetShutterSec: 0, formattedTarget: '—'};
    factor = ndFactor;
    stops = Math.log2(ndFactor);
  } else if (ndStops < 0) {
    return {ok: false, error: 'ND stops cannot be negative.', stops: 0, factor: 1, targetShutterSec: 0, formattedTarget: '—'};
  }
  const targetShutterSec = baseShutterSec * factor;
  return {
    ok: true,
    stops: Number(stops.toFixed(2)),
    factor: Math.round(factor),
    targetShutterSec,
    formattedTarget: formatShutterSpeed(targetShutterSec),
  };
}

export function calculateTimelapse(params: {
  solveFor: 'frames' | 'interval' | 'duration';
  intervalSec: number;
  eventDurationMin: number;
  frameCount: number;
  fps: number;
  mbPerFrame: number;
}): {
  ok: boolean;
  error?: string;
  intervalSec: number;
  eventDurationMin: number;
  frameCount: number;
  clipDurationSec: number;
  estimatedStorageGb: number;
} {
  let {intervalSec, eventDurationMin, frameCount} = params;
  const {solveFor, fps, mbPerFrame} = params;
  if (fps <= 0 || mbPerFrame < 0) {
    return {ok: false, error: 'FPS must be positive.', intervalSec: 0, eventDurationMin: 0, frameCount: 0, clipDurationSec: 0, estimatedStorageGb: 0};
  }
  if (solveFor === 'frames') {
    if (intervalSec <= 0 || eventDurationMin <= 0) return {ok: false, error: 'Interval and duration must be positive.', intervalSec, eventDurationMin, frameCount: 0, clipDurationSec: 0, estimatedStorageGb: 0};
    frameCount = Math.max(1, Math.round((eventDurationMin * 60) / intervalSec));
  } else if (solveFor === 'interval') {
    if (eventDurationMin <= 0 || frameCount <= 0) return {ok: false, error: 'Duration and frame count must be positive.', intervalSec: 0, eventDurationMin, frameCount, clipDurationSec: 0, estimatedStorageGb: 0};
    intervalSec = (eventDurationMin * 60) / frameCount;
  } else {
    if (intervalSec <= 0 || frameCount <= 0) return {ok: false, error: 'Interval and frame count must be positive.', intervalSec, eventDurationMin: 0, frameCount, clipDurationSec: 0, estimatedStorageGb: 0};
    eventDurationMin = (frameCount * intervalSec) / 60;
  }

  const clipDurationSec = frameCount / fps;
  const estimatedStorageGb = (frameCount * mbPerFrame) / 1024;
  return {
    ok: true,
    intervalSec: Number(intervalSec.toFixed(2)),
    eventDurationMin: Number(eventDurationMin.toFixed(2)),
    frameCount: Math.round(frameCount),
    clipDurationSec: Number(clipDurationSec.toFixed(2)),
    estimatedStorageGb: Number(estimatedStorageGb.toFixed(2)),
  };
}

export function calculateStarTrailPlan(params: {
  frameExposureSec: number;
  writeGapSec: number;
  mode: 'by_shots' | 'by_duration';
  shotCount: number;
  totalMinutes: number;
  focalMm: number;
  cropFactor: number;
  fStop: number;
  pixelPitchUm: number;
}): {
  ok: boolean;
  error?: string;
  cycleSec: number;
  shotCount: number;
  totalDurationMin: number;
  totalIntegrationMin: number;
  earthRotationDeg: number;
  rule500MaxSec: number;
  npfApproxSec: number;
} {
  const {frameExposureSec, writeGapSec, mode, focalMm, cropFactor, fStop, pixelPitchUm} = params;
  if (frameExposureSec <= 0 || writeGapSec < 0 || focalMm <= 0 || cropFactor <= 0) {
    return {
      ok: false, error: 'Exposure, focal length, and crop factor must be positive.',
      cycleSec: 0, shotCount: 0, totalDurationMin: 0, totalIntegrationMin: 0, earthRotationDeg: 0, rule500MaxSec: 0, npfApproxSec: 0,
    };
  }
  const cycleSec = frameExposureSec + writeGapSec;
  let shotCount = params.shotCount;
  let totalMinutes = params.totalMinutes;
  if (mode === 'by_shots') {
    shotCount = Math.max(1, Math.round(shotCount));
    totalMinutes = (shotCount * cycleSec) / 60;
  } else {
    totalMinutes = Math.max(0.1, totalMinutes);
    shotCount = Math.max(1, Math.floor((totalMinutes * 60) / cycleSec));
  }
  const totalIntegrationMin = (shotCount * frameExposureSec) / 60;
  // Sidereal rate ~15.041 deg / hour
  const earthRotationDeg = (totalMinutes / 60) * 15.041;
  const rule500MaxSec = 500 / (focalMm * cropFactor);
  const npfApproxSec = (35 * fStop + 30 * pixelPitchUm) / (focalMm * cropFactor);

  return {
    ok: true,
    cycleSec: Number(cycleSec.toFixed(2)),
    shotCount,
    totalDurationMin: Number(totalMinutes.toFixed(1)),
    totalIntegrationMin: Number(totalIntegrationMin.toFixed(1)),
    earthRotationDeg: Number(earthRotationDeg.toFixed(1)),
    rule500MaxSec: Number(rule500MaxSec.toFixed(1)),
    npfApproxSec: Number(npfApproxSec.toFixed(1)),
  };
}

export function calculatePanoramaGrid(params: {
  focalMm: number;
  sensorWmm: number;
  sensorHmm: number;
  orientation: 'portrait' | 'landscape';
  targetFovH: number;
  targetFovV: number;
  overlapPct: number;
}): {
  ok: boolean;
  error?: string;
  frameFovH: number;
  frameFovV: number;
  stepH: number;
  stepV: number;
  cols: number;
  rows: number;
  totalShots: number;
} {
  const {focalMm, sensorWmm, sensorHmm, orientation, targetFovH, targetFovV, overlapPct} = params;
  if (focalMm <= 0 || sensorWmm <= 0 || sensorHmm <= 0 || targetFovH <= 0 || targetFovV <= 0 || overlapPct < 0 || overlapPct >= 90) {
    return {ok: false, error: 'Check focal length, target FoV (>0), and overlap (0–89%).', frameFovH: 0, frameFovV: 0, stepH: 0, stepV: 0, cols: 0, rows: 0, totalShots: 0};
  }
  const effW = orientation === 'portrait' ? sensorHmm : sensorWmm;
  const effH = orientation === 'portrait' ? sensorWmm : sensorHmm;
  const radToDeg = 180 / Math.PI;
  const frameFovH = 2 * Math.atan(effW / (2 * focalMm)) * radToDeg;
  const frameFovV = 2 * Math.atan(effH / (2 * focalMm)) * radToDeg;
  const factor = 1 - overlapPct / 100;
  const stepH = frameFovH * factor;
  const stepV = frameFovV * factor;

  const cols = targetFovH <= frameFovH ? 1 : Math.ceil((targetFovH - frameFovH) / stepH) + 1;
  const rows = targetFovV <= frameFovV ? 1 : Math.ceil((targetFovV - frameFovV) / stepV) + 1;

  return {
    ok: true,
    frameFovH: Number(frameFovH.toFixed(1)),
    frameFovV: Number(frameFovV.toFixed(1)),
    stepH: Number(stepH.toFixed(1)),
    stepV: Number(stepV.toFixed(1)),
    cols,
    rows,
    totalShots: cols * rows,
  };
}

export function calculateAspectCropDimensions(params: {
  origW: number;
  origH: number;
  ratioW: number;
  ratioH: number;
  orientation: 'landscape' | 'portrait' | 'square' | 'as_entered';
}): {
  ok: boolean;
  error?: string;
  outW: number;
  outH: number;
  origMp: number;
  croppedMp: number;
  croppedAreaLossPct: number;
  targetRatioLabel: string;
} {
  const {origW, origH, ratioW, ratioH, orientation} = params;
  if (origW <= 0 || origH <= 0 || ratioW <= 0 || ratioH <= 0) {
    return {ok: false, error: 'Dimensions and aspect ratio must be positive.', outW: 0, outH: 0, origMp: 0, croppedMp: 0, croppedAreaLossPct: 0, targetRatioLabel: '—'};
  }
  let rw = ratioW;
  let rh = ratioH;
  if (orientation === 'square') {
    rw = 1;
    rh = 1;
  } else if (orientation === 'landscape') {
    rw = Math.max(ratioW, ratioH);
    rh = Math.min(ratioW, ratioH);
  } else if (orientation === 'portrait') {
    rw = Math.min(ratioW, ratioH);
    rh = Math.max(ratioW, ratioH);
  }

  const targetRatio = rw / rh;
  const currentRatio = origW / origH;
  let outW = origW;
  let outH = origH;
  if (currentRatio > targetRatio) {
    outH = Math.round(origH);
    outW = Math.max(1, Math.round(origH * targetRatio));
  } else {
    outW = Math.round(origW);
    outH = Math.max(1, Math.round(origW / targetRatio));
  }
  const origArea = origW * origH;
  const outArea = outW * outH;
  const lossPct = ((origArea - outArea) / origArea) * 100;

  return {
    ok: true,
    outW,
    outH,
    origMp: Number((origArea / 1_000_000).toFixed(2)),
    croppedMp: Number((outArea / 1_000_000).toFixed(2)),
    croppedAreaLossPct: Number(Math.max(0, lossPct).toFixed(1)),
    targetRatioLabel: `${rw}:${rh}`,
  };
}

export function kelvinToApproximateSrgb(kelvin: number): {
  r: number;
  g: number;
  b: number;
  hex: string;
  mired: number;
} {
  // Tanner Helland blackbody approximation for display swatches (1500K - 15000K)
  const k = Math.max(1500, Math.min(15000, kelvin));
  const temp = k / 100;
  let r = 255;
  let g = 255;
  let b = 255;

  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }

  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const cr = clamp(r);
  const cg = clamp(g);
  const cb = clamp(b);
  const hex = `#${[cr, cg, cb].map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
  return {
    r: cr,
    g: cg,
    b: cb,
    hex,
    mired: Math.round(1_000_000 / k),
  };
}

export function calcMiredShift(fromK: number, toK: number): number {
  if (fromK <= 0 || toK <= 0) return 0;
  return Math.round(1_000_000 / toK - 1_000_000 / fromK);
}

export function calculateLightingRatio(params: {
  keyVal: number;
  fillVal: number;
  unitMode: 'lux' | 'ws' | 'ev';
}): {
  ok: boolean;
  error?: string;
  keyToFillRatio: number;
  incidentTotalToFillRatio: number;
  stopDelta: number;
} {
  const {keyVal, fillVal, unitMode} = params;
  if (unitMode === 'ev') {
    const delta = keyVal - fillVal;
    const rawRatio = Math.pow(2, delta);
    return {
      ok: true,
      keyToFillRatio: Number(rawRatio.toFixed(2)),
      incidentTotalToFillRatio: Number((rawRatio + 1).toFixed(2)),
      stopDelta: Number(delta.toFixed(2)),
    };
  }
  if (keyVal <= 0 || fillVal <= 0) {
    return {ok: false, error: 'Key and Fill power/lux values must be positive.', keyToFillRatio: 0, incidentTotalToFillRatio: 0, stopDelta: 0};
  }
  const ratio = keyVal / fillVal;
  return {
    ok: true,
    keyToFillRatio: Number(ratio.toFixed(2)),
    incidentTotalToFillRatio: Number((ratio + 1).toFixed(2)),
    stopDelta: Number(Math.log2(ratio).toFixed(2)),
  };
}

export function expandPhotoFileNamingTemplate(params: {
  template: string;
  dateStr: string;
  client: string;
  shoot: string;
  customTag: string;
  startSeq: number;
  padDigits: number;
  count: number;
  ext: string;
}): {
  filenames: string[];
  duplicates: string[];
} {
  const cleanSeg = (s: string) => s.trim().replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'untitled';
  const ext = params.ext.trim().replace(/^\./, '') || 'jpg';
  const count = Math.max(1, Math.min(200, Math.round(params.count)));
  const filenames: string[] = [];
  const seen = new Set<string>();
  const duplicates = new Set<string>();

  for (let i = 0; i < count; i++) {
    const seqStr = String(params.startSeq + i).padStart(Math.max(1, Math.min(8, params.padDigits)), '0');
    const stem = params.template
      .replace(/\{date\}/gi, cleanSeg(params.dateStr))
      .replace(/\{client\}/gi, cleanSeg(params.client))
      .replace(/\{shoot\}/gi, cleanSeg(params.shoot))
      .replace(/\{tag\}/gi, cleanSeg(params.customTag))
      .replace(/\{seq\}/gi, seqStr);
    const full = `${stem}.${ext}`;
    if (seen.has(full.toLowerCase())) duplicates.add(full);
    seen.add(full.toLowerCase());
    filenames.push(full);
  }
  return {filenames, duplicates: [...duplicates]};
}

export interface PhotoBookingConflictItem {
  id: string;
  dateYmd: string;
  startHm: string;
  endHm: string;
  location: string;
  title: string;
}

function hmToMinutes(hm: string): number {
  const [h, m] = hm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return -1;
  return h * 60 + m;
}

export function detectPhotoBookingConflicts(bookings: PhotoBookingConflictItem[]): Array<{
  aId: string;
  bId: string;
  message: string;
}> {
  const out: Array<{aId: string; bId: string; message: string}> = [];
  for (let i = 0; i < bookings.length; i++) {
    for (let j = i + 1; j < bookings.length; j++) {
      const a = bookings[i];
      const b = bookings[j];
      if (a.dateYmd !== b.dateYmd) continue;
      const a1 = hmToMinutes(a.startHm);
      const a2 = hmToMinutes(a.endHm);
      const b1 = hmToMinutes(b.startHm);
      const b2 = hmToMinutes(b.endHm);
      if (a1 < 0 || a2 <= a1 || b1 < 0 || b2 <= b1) continue;
      if (a1 < b2 && b1 < a2) {
        out.push({
          aId: a.id,
          bId: b.id,
          message: `Overlap on ${a.dateYmd}: "${a.title}" (${a.startHm}–${a.endHm}) overlaps "${b.title}" (${b.startHm}–${b.endHm})`,
        });
      }
    }
  }
  return out;
}

export function calculatePhotographyPackageQuote(params: {
  shootHours: number;
  shootRate: number;
  editHours: number;
  editRate: number;
  travelDistance: number;
  travelRate: number;
  licensingAndPrints: number;
  discountPct: number;
  taxPct: number;
}): {
  shootFee: number;
  editFee: number;
  travelFee: number;
  extrasFee: number;
  subtotal: number;
  discountAmt: number;
  taxableAmount: number;
  taxAmt: number;
  totalQuote: number;
} {
  const shootFee = new Decimal(Math.max(0, params.shootHours)).mul(Math.max(0, params.shootRate));
  const editFee = new Decimal(Math.max(0, params.editHours)).mul(Math.max(0, params.editRate));
  const travelFee = new Decimal(Math.max(0, params.travelDistance)).mul(Math.max(0, params.travelRate));
  const extrasFee = new Decimal(Math.max(0, params.licensingAndPrints));
  const subtotal = shootFee.add(editFee).add(travelFee).add(extrasFee);
  const discPct = Math.max(0, Math.min(100, params.discountPct));
  const discountAmt = subtotal.mul(discPct).div(100);
  const taxable = subtotal.sub(discountAmt);
  const taxPct = Math.max(0, Math.min(100, params.taxPct));
  const taxAmt = taxable.mul(taxPct).div(100);
  const totalQuote = taxable.add(taxAmt);

  return {
    shootFee: shootFee.toDecimalPlaces(2).toNumber(),
    editFee: editFee.toDecimalPlaces(2).toNumber(),
    travelFee: travelFee.toDecimalPlaces(2).toNumber(),
    extrasFee: extrasFee.toDecimalPlaces(2).toNumber(),
    subtotal: subtotal.toDecimalPlaces(2).toNumber(),
    discountAmt: discountAmt.toDecimalPlaces(2).toNumber(),
    taxableAmount: taxable.toDecimalPlaces(2).toNumber(),
    taxAmt: taxAmt.toDecimalPlaces(2).toNumber(),
    totalQuote: totalQuote.toDecimalPlaces(2).toNumber(),
  };
}

export function estimateArchiveStorage(params: {
  shootsPerYear: number;
  photosPerShoot: number;
  rawPct: number;
  rawMb: number;
  jpegMb: number;
  years: number;
}): {
  totalPhotosPerYear: number;
  annualPrimaryGb: number;
  multiYearPrimaryTb: number;
  backup321TotalTb: number;
  annualPrimaryTb: number;
} {
  const totalPhotos = Math.max(0, params.shootsPerYear) * Math.max(0, params.photosPerShoot);
  const rawFrac = Math.max(0, Math.min(100, params.rawPct)) / 100;
  const rawCount = totalPhotos * rawFrac;
  const jpgCount = totalPhotos; // typical deliverable JPEG alongside RAW or standalone
  const annualMb = rawCount * Math.max(0, params.rawMb) + jpgCount * Math.max(0, params.jpegMb);
  const annualGb = annualMb / 1024;
  const annualTb = annualGb / 1024;
  const multiYearPrimaryTb = annualTb * Math.max(1, params.years);
  const backup321TotalTb = multiYearPrimaryTb * 3; // 3 total copies: primary + local backup + offsite/cloud

  return {
    totalPhotosPerYear: Math.round(totalPhotos),
    annualPrimaryGb: Number(annualGb.toFixed(1)),
    annualPrimaryTb: Number(annualTb.toFixed(3)),
    multiYearPrimaryTb: Number(multiYearPrimaryTb.toFixed(2)),
    backup321TotalTb: Number(backup321TotalTb.toFixed(2)),
  };
}
