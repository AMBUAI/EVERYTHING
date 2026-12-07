import Decimal from 'decimal.js';

export interface SlaConfigInput {
  createdIso: string;
  responseTargetMinutes: number;
  resolutionTargetMinutes: number;
  mode: '24x7' | 'business_hours';
  workStartHour: number; // 0..23
  workEndHour: number; // 1..24
  skipWeekends: boolean;
  holidaysYmd: string[];
}

export interface SlaResult {
  responseDueIso: string;
  resolutionDueIso: string;
  businessWindowValid: boolean;
  assumptions: string;
}

function addWorkingMinutes(
  startMs: number,
  minutesToAdd: number,
  cfg: Pick<SlaConfigInput, 'mode' | 'workStartHour' | 'workEndHour' | 'skipWeekends' | 'holidaysYmd'>
): number {
  const target = Math.max(0, Math.round(minutesToAdd));
  if (cfg.mode === '24x7' || cfg.workEndHour <= cfg.workStartHour) {
    return startMs + target * 60000;
  }
  const holidaySet = new Set(cfg.holidaysYmd.map((d) => d.trim()).filter(Boolean));
  let cursor = new Date(startMs);
  let remaining = target;
  let guard = 0;

  while (remaining > 0 && guard < 365 * 24 * 60) {
    guard++;
    const ymd = cursor.toISOString().slice(0, 10);
    const day = cursor.getDay(); // 0=Sun, 6=Sat
    const isWeekend = cfg.skipWeekends && (day === 0 || day === 6);
    const isHoliday = holidaySet.has(ymd);

    if (isWeekend || isHoliday) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(cfg.workStartHour, 0, 0, 0);
      continue;
    }

    const startOfDayWork = new Date(cursor);
    startOfDayWork.setHours(cfg.workStartHour, 0, 0, 0);
    const endOfDayWork = new Date(cursor);
    endOfDayWork.setHours(cfg.workEndHour, 0, 0, 0);

    if (cursor.getTime() < startOfDayWork.getTime()) {
      cursor = startOfDayWork;
    }
    if (cursor.getTime() >= endOfDayWork.getTime()) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(cfg.workStartHour, 0, 0, 0);
      continue;
    }

    const availMins = Math.floor((endOfDayWork.getTime() - cursor.getTime()) / 60000);
    if (availMins >= remaining) {
      cursor = new Date(cursor.getTime() + remaining * 60000);
      remaining = 0;
    } else {
      remaining -= Math.max(1, availMins);
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(cfg.workStartHour, 0, 0, 0);
    }
  }
  return cursor.getTime();
}

export function calcBusinessHoursSla(input: SlaConfigInput): SlaResult {
  const startMs = Date.parse(input.createdIso);
  const validStart = Number.isFinite(startMs) ? startMs : Date.now();
  const businessWindowValid = input.mode === '24x7' || input.workEndHour > input.workStartHour;

  const respMs = addWorkingMinutes(validStart, input.responseTargetMinutes, input);
  const resMs = addWorkingMinutes(validStart, input.resolutionTargetMinutes, input);

  return {
    responseDueIso: new Date(respMs).toISOString(),
    resolutionDueIso: new Date(resMs).toISOString(),
    businessWindowValid,
    assumptions:
      input.mode === '24x7'
        ? '24x7 continuous clock with no weekend or holiday pauses.'
        : `Business hours ${String(input.workStartHour).padStart(2, '0')}:00–${String(input.workEndHour).padStart(2, '0')}:00 local time${input.skipWeekends ? ', excluding Sat/Sun' : ''}${input.holidaysYmd.length ? ` and ${input.holidaysYmd.length} holiday date(s)` : ''}.`,
  };
}

export interface ResponseSample {
  id: string;
  createdAt: string;
  firstResponseAt: string;
  resolvedAt?: string;
}

export interface ResponseAnalysisSummary {
  count: number;
  avgFirstResponseMin: number;
  medianFirstResponseMin: number;
  minFirstResponseMin: number;
  maxFirstResponseMin: number;
  avgResolutionHours: number;
  rows: Array<{id: string; firstResponseMin: number; resolutionHours: number | null}>;
}

export function analyseResponseTimes(samples: ResponseSample[]): ResponseAnalysisSummary {
  const rows: Array<{id: string; firstResponseMin: number; resolutionHours: number | null}> = [];
  for (const s of samples) {
    const t0 = Date.parse(s.createdAt);
    const t1 = Date.parse(s.firstResponseAt);
    if (!Number.isFinite(t0) || !Number.isFinite(t1) || t1 < t0) continue;
    const firstResponseMin = new Decimal(t1 - t0).div(60000).toDecimalPlaces(2).toNumber();
    let resolutionHours: number | null = null;
    if (s.resolvedAt) {
      const t2 = Date.parse(s.resolvedAt);
      if (Number.isFinite(t2) && t2 >= t0) {
        resolutionHours = new Decimal(t2 - t0).div(3600000).toDecimalPlaces(2).toNumber();
      }
    }
    rows.push({id: s.id, firstResponseMin, resolutionHours});
  }
  if (!rows.length) {
    return {
      count: 0,
      avgFirstResponseMin: 0,
      medianFirstResponseMin: 0,
      minFirstResponseMin: 0,
      maxFirstResponseMin: 0,
      avgResolutionHours: 0,
      rows: [],
    };
  }
  const sorted = [...rows.map((r) => r.firstResponseMin)].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 1 ? sorted[mid] : new Decimal(sorted[mid - 1]).plus(sorted[mid]).div(2).toDecimalPlaces(2).toNumber();
  const avgResp = rows.reduce((acc, r) => acc.plus(r.firstResponseMin), new Decimal(0)).div(rows.length).toDecimalPlaces(2).toNumber();
  const resRows = rows.filter((r) => r.resolutionHours !== null);
  const avgRes = resRows.length
    ? resRows.reduce((acc, r) => acc.plus(r.resolutionHours || 0), new Decimal(0)).div(resRows.length).toDecimalPlaces(2).toNumber()
    : 0;

  return {
    count: rows.length,
    avgFirstResponseMin: avgResp,
    medianFirstResponseMin: median,
    minFirstResponseMin: sorted[0],
    maxFirstResponseMin: sorted[sorted.length - 1],
    avgResolutionHours: avgRes,
    rows,
  };
}

export interface StaffingInput {
  contactsPerHour: number;
  ahtSeconds: number;
  targetOccupancyPct: number; // e.g., 85
  shrinkagePct: number; // e.g., 25
  serviceLevelTargetPct: number; // e.g., 80
  serviceLevelWaitSeconds: number; // e.g., 20
}

export interface StaffingResult {
  trafficErlangs: number;
  occupancyAgents: number;
  erlangCAgents: number;
  predictedServiceLevelPct: number;
  actualOccupancyPct: number;
  rosteredFteWithShrinkage: number;
  formulaNote: string;
}

function erlangCProbability(erlangs: number, agents: number): number {
  if (agents <= erlangs) return 1;
  // Iterative ratio calculation to avoid factorial overflow
  let term = 1;
  let sum = 1;
  for (let k = 1; k < agents; k++) {
    term = (term * erlangs) / k;
    sum += term;
  }
  const lastTerm = (term * erlangs) / agents;
  const denomTail = lastTerm * (agents / (agents - erlangs));
  const pw = denomTail / (sum + denomTail);
  return Math.max(0, Math.min(1, pw));
}

export function calcStaffingErlang(input: StaffingInput): StaffingResult {
  const rate = Math.max(0, input.contactsPerHour);
  const aht = Math.max(1, input.ahtSeconds);
  const targetOcc = Math.max(0.1, Math.min(0.99, input.targetOccupancyPct / 100));
  const shrink = Math.max(0, Math.min(0.85, input.shrinkagePct / 100));
  const slTarget = Math.max(0.1, Math.min(0.999, input.serviceLevelTargetPct / 100));
  const slWait = Math.max(1, input.serviceLevelWaitSeconds);

  const erlangs = (rate * aht) / 3600;
  if (erlangs === 0) {
    return {
      trafficErlangs: 0,
      occupancyAgents: 0,
      erlangCAgents: 0,
      predictedServiceLevelPct: 100,
      actualOccupancyPct: 0,
      rosteredFteWithShrinkage: 0,
      formulaNote: 'Zero contact volume yields 0 required productive agents.',
    };
  }

  const occAgents = Math.max(1, Math.ceil(erlangs / targetOcc));
  let n = Math.max(1, Math.floor(erlangs) + 1);
  let achievedSl = 0;
  for (let i = 0; i < 400; i++) {
    const pw = erlangCProbability(erlangs, n);
    achievedSl = 1 - pw * Math.exp((-(n - erlangs) * slWait) / aht);
    if (achievedSl >= slTarget && erlangs / n <= 0.98) break;
    n++;
  }
  const erlangCAgents = Math.max(occAgents, n);
  const pwFinal = erlangCProbability(erlangs, erlangCAgents);
  const slFinal = 1 - pwFinal * Math.exp((-(erlangCAgents - erlangs) * slWait) / aht);
  const rostered = Math.ceil(erlangCAgents / (1 - shrink));

  return {
    trafficErlangs: new Decimal(erlangs).toDecimalPlaces(2).toNumber(),
    occupancyAgents: occAgents,
    erlangCAgents,
    predictedServiceLevelPct: new Decimal(slFinal * 100).toDecimalPlaces(1).toNumber(),
    actualOccupancyPct: new Decimal((erlangs / erlangCAgents) * 100).toDecimalPlaces(1).toNumber(),
    rosteredFteWithShrinkage: rostered,
    formulaNote:
      'Erlang-C workload model (A = V*AHT/3600). Assumes Poisson arrivals, exponential handle times, stationary interval, and zero abandonment.',
  };
}

export interface ForecastOutput {
  method: 'moving_average' | 'weighted_ma' | 'linear_trend' | 'seasonal';
  forecasts: number[];
  mae: number;
  slopePerPeriod: number;
}

export function forecastCallVolume(
  history: number[],
  horizon: number,
  method: ForecastOutput['method'],
  windowSize = 3,
  seasonalMultiplier = 1
): ForecastOutput {
  const clean = history.filter((n) => Number.isFinite(n) && n >= 0);
  const h = Math.max(1, Math.min(24, Math.round(horizon)));
  if (!clean.length) return {method, forecasts: Array(h).fill(0), mae: 0, slopePerPeriod: 0};

  const w = Math.max(1, Math.min(clean.length, Math.round(windowSize)));
  const forecasts: number[] = [];
  let mae = 0;
  let slope = 0;

  if (method === 'moving_average') {
    const tail = clean.slice(-w);
    const avg = tail.reduce((a, b) => a + b, 0) / tail.length;
    for (let i = 0; i < h; i++) forecasts.push(Math.round(avg));
    let errs = 0;
    let cnt = 0;
    for (let i = w; i < clean.length; i++) {
      const slice = clean.slice(i - w, i);
      const pred = slice.reduce((a, b) => a + b, 0) / slice.length;
      errs += Math.abs(clean[i] - pred);
      cnt++;
    }
    mae = cnt ? new Decimal(errs).div(cnt).toDecimalPlaces(2).toNumber() : 0;
  } else if (method === 'weighted_ma') {
    const tail = clean.slice(-w);
    const weightSum = (tail.length * (tail.length + 1)) / 2;
    const wAvg = tail.reduce((acc, v, idx) => acc + v * (idx + 1), 0) / weightSum;
    for (let i = 0; i < h; i++) forecasts.push(Math.round(wAvg));
    let errs = 0;
    let cnt = 0;
    for (let i = w; i < clean.length; i++) {
      const slice = clean.slice(i - w, i);
      const ws = (slice.length * (slice.length + 1)) / 2;
      const pred = slice.reduce((acc, v, idx) => acc + v * (idx + 1), 0) / ws;
      errs += Math.abs(clean[i] - pred);
      cnt++;
    }
    mae = cnt ? new Decimal(errs).div(cnt).toDecimalPlaces(2).toNumber() : 0;
  } else {
    // OLS Linear Trend y = intercept + slope * t
    const n = clean.length;
    const meanT = (n - 1) / 2;
    const meanY = clean.reduce((a, b) => a + b, 0) / n;
    let num = 0;
    let den = 0;
    for (let i = 0; i < n; i++) {
      num += (i - meanT) * (clean[i] - meanY);
      den += (i - meanT) * (i - meanT);
    }
    slope = den === 0 ? 0 : num / den;
    const intercept = meanY - slope * meanT;
    let errs = 0;
    for (let i = 0; i < n; i++) {
      errs += Math.abs(clean[i] - (intercept + slope * i));
    }
    mae = new Decimal(errs).div(n).toDecimalPlaces(2).toNumber();
    const mult = method === 'seasonal' ? Math.max(0.1, seasonalMultiplier) : 1;
    for (let step = 0; step < h; step++) {
      const raw = Math.max(0, intercept + slope * (n + step));
      forecasts.push(Math.round(raw * mult));
    }
  }

  return {
    method,
    forecasts,
    mae,
    slopePerPeriod: new Decimal(slope).toDecimalPlaces(2).toNumber(),
  };
}

export function formatSecondsHms(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}m ${String(r).padStart(2, '0')}s`;
}

export function calcAhtMetrics(totalContacts: number, talkSec: number, holdSec: number, acwSec: number) {
  const c = Math.max(1, Math.round(totalContacts));
  const talk = new Decimal(Math.max(0, talkSec));
  const hold = new Decimal(Math.max(0, holdSec));
  const acw = new Decimal(Math.max(0, acwSec));
  const totalSec = talk.plus(hold).plus(acw);
  const ahtSec = totalSec.div(c).toDecimalPlaces(2);
  const denom = totalSec.gt(0) ? totalSec : new Decimal(1);
  return {
    totalSeconds: totalSec.toDecimalPlaces(0).toNumber(),
    ahtSeconds: ahtSec.toNumber(),
    ahtFormatted: formatSecondsHms(ahtSec.toNumber()),
    talkPct: talk.div(denom).mul(100).toDecimalPlaces(1).toNumber(),
    holdPct: hold.div(denom).mul(100).toDecimalPlaces(1).toNumber(),
    acwPct: acw.div(denom).mul(100).toDecimalPlaces(1).toNumber(),
  };
}

export function calcFcrMetrics(totalResolvedContacts: number, firstContactResolved: number) {
  const total = Math.max(0, Math.round(totalResolvedContacts));
  const fcrCount = Math.min(total, Math.max(0, Math.round(firstContactResolved)));
  const repeatCount = Math.max(0, total - fcrCount);
  const fcrPct = total > 0 ? new Decimal(fcrCount).div(total).mul(100).toDecimalPlaces(2).toNumber() : 0;
  const repeatPct = total > 0 ? new Decimal(100).minus(fcrPct).toDecimalPlaces(2).toNumber() : 0;
  return {total, fcrCount, repeatCount, fcrPct, repeatPct};
}

export function calcAgentScorecard(params: {
  handledPct: number;
  handledWeight: number;
  fcrPct: number;
  fcrWeight: number;
  slaCompliancePct: number;
  slaWeight: number;
  qaAttendancePct: number;
  qaWeight: number;
}) {
  const totalWeight = new Decimal(params.handledWeight)
    .plus(params.fcrWeight)
    .plus(params.slaWeight)
    .plus(params.qaWeight);
  const safeW = totalWeight.gt(0) ? totalWeight : new Decimal(100);
  const weighted = new Decimal(params.handledPct)
    .mul(params.handledWeight)
    .plus(new Decimal(params.fcrPct).mul(params.fcrWeight))
    .plus(new Decimal(params.slaCompliancePct).mul(params.slaWeight))
    .plus(new Decimal(params.qaAttendancePct).mul(params.qaWeight))
    .div(safeW)
    .toDecimalPlaces(2);
  const score = Math.max(0, Math.min(100, weighted.toNumber()));
  const band = score >= 90 ? 'Exceeds' : score >= 75 ? 'Meets Standard' : score >= 60 ? 'Developing' : 'Action Required';
  return {totalWeight: totalWeight.toNumber(), score, band};
}

export function calcNpsScore(scores: number[]) {
  const valid = scores.filter((n) => Number.isFinite(n) && n >= 0 && n <= 10).map((n) => Math.round(n));
  const total = valid.length;
  if (!total) {
    return {total: 0, promoters: 0, passives: 0, detractors: 0, promoterPct: 0, passivePct: 0, detractorPct: 0, nps: 0};
  }
  const promoters = valid.filter((n) => n >= 9).length;
  const passives = valid.filter((n) => n === 7 || n === 8).length;
  const detractors = valid.filter((n) => n <= 6).length;
  const promoterPct = new Decimal(promoters).div(total).mul(100).toDecimalPlaces(1).toNumber();
  const passivePct = new Decimal(passives).div(total).mul(100).toDecimalPlaces(1).toNumber();
  const detractorPct = new Decimal(detractors).div(total).mul(100).toDecimalPlaces(1).toNumber();
  const nps = new Decimal(promoterPct).minus(detractorPct).toDecimalPlaces(1).toNumber();
  return {total, promoters, passives, detractors, promoterPct, passivePct, detractorPct, nps};
}

export function renderResponseTemplate(template: string, values: Record<string, string>) {
  const vars = Array.from(new Set(Array.from(template.matchAll(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g)).map((m) => m[1])));
  const missing: string[] = [];
  const rendered = template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_all, name: string) => {
    const val = values[name];
    if (val === undefined || val === '') {
      missing.push(name);
      return `[${name}]`;
    }
    return val;
  });
  return {vars, missing: Array.from(new Set(missing)), rendered};
}
