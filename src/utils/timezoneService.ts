// ============================================================================
// Shared DST-Aware IANA Timezone Service (shared across Suite 12 & Suite 25)
// ============================================================================

export const DEFAULT_WORLD_ZONES = [
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
] as const;

export function getSupportedTimeZones(): string[] {
  try {
    const intlAny = Intl as unknown as {supportedValuesOf?: (key: string) => string[]};
    if (typeof intlAny.supportedValuesOf === 'function') {
      const list = intlAny.supportedValuesOf('timeZone');
      if (list.length > 0) return list;
    }
  } catch {
    // Fallback list below
  }
  return [
    ...DEFAULT_WORLD_ZONES,
    'America/Chicago',
    'America/Denver',
    'America/Toronto',
    'America/Sao_Paulo',
    'America/Mexico_City',
    'Europe/Paris',
    'Europe/Madrid',
    'Europe/Rome',
    'Europe/Amsterdam',
    'Europe/Zurich',
    'Europe/Istanbul',
    'Asia/Shanghai',
    'Asia/Hong_Kong',
    'Asia/Seoul',
    'Asia/Bangkok',
    'Africa/Cairo',
    'Africa/Johannesburg',
    'Africa/Lagos',
    'Pacific/Auckland',
    'Pacific/Honolulu',
  ];
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', {timeZone: tz}).format(new Date(0));
    return true;
  } catch {
    return false;
  }
}

export function getZoneParts(date: Date, tz: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  ymd: string;
  hhmm: string;
} {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  const h = map.hour === 24 ? 0 : map.hour;
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: h,
    minute: map.minute,
    second: map.second,
    ymd: `${map.year}-${pad(map.month)}-${pad(map.day)}`,
    hhmm: `${pad(h)}:${pad(map.minute)}`,
  };
}

export function getZoneOffsetMinutes(utcMs: number, tz: string): number {
  const p = getZoneParts(new Date(utcMs), tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - utcMs) / 60000);
}

export function formatUtcOffset(offsetMinutes: number): string {
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return m === 0
    ? `UTC${sign}${h}`
    : `UTC${sign}${h}:${String(m).padStart(2, '0')}`;
}

export function localWallTimeToUtcMs(
  ymd: string,
  hhmm: string,
  tz: string
): {ok: true; utcMs: number} | {ok: false; error: string} {
  const dm = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const tm = hhmm.match(/^(\d{2}):(\d{2})$/);
  if (!dm || !tm) return {ok: false, error: 'Invalid date or time format.'};
  if (!isValidTimeZone(tz)) return {ok: false, error: `Unknown timezone "${tz}".`};
  const wallUtc = Date.UTC(
    Number(dm[1]),
    Number(dm[2]) - 1,
    Number(dm[3]),
    Number(tm[1]),
    Number(tm[2]),
    0
  );
  const off1 = getZoneOffsetMinutes(wallUtc, tz) * 60000;
  const estUtc = wallUtc - off1;
  const off2 = getZoneOffsetMinutes(estUtc, tz) * 60000;
  return {ok: true, utcMs: wallUtc - off2};
}

export interface ZoneComparisonRow {
  tz: string;
  localTime: string;
  localDate: string;
  offsetMinutes: number;
  offsetLabel: string;
  deltaFromRefHours: number;
  dayDelta: number;
  localHourDecimal: number;
  isDaytime: boolean;
}

export function compareTimeZones(utcMs: number, refTz: string, targetZones: string[]): ZoneComparisonRow[] {
  const refParts = getZoneParts(new Date(utcMs), refTz);
  const refOffset = getZoneOffsetMinutes(utcMs, refTz);
  const refDayVal = Date.UTC(refParts.year, refParts.month - 1, refParts.day);

  return targetZones.map((tz) => {
    const p = getZoneParts(new Date(utcMs), tz);
    const off = getZoneOffsetMinutes(utcMs, tz);
    const targetDayVal = Date.UTC(p.year, p.month - 1, p.day);
    const dayDelta = Math.round((targetDayVal - refDayVal) / 86400000);
    const localHourDecimal = p.hour + p.minute / 60;
    return {
      tz,
      localTime: p.hhmm,
      localDate: p.ymd,
      offsetMinutes: off,
      offsetLabel: formatUtcOffset(off),
      deltaFromRefHours: Number(((off - refOffset) / 60).toFixed(2)),
      dayDelta,
      localHourDecimal,
      isDaytime: p.hour >= 6 && p.hour < 18,
    };
  });
}

export interface OverlapSlot {
  utcHour: number;
  utcMs: number;
  inWorkingHoursAll: boolean;
  zoneDetails: Array<{
    tz: string;
    startHhmm: string;
    endHhmm: string;
    ymd: string;
    withinWorkHours: boolean;
  }>;
}

export function findMeetingOverlapSlots(params: {
  dateYmd: string;
  zones: string[];
  workStartHour: number;
  workEndHour: number;
  durationMinutes: number;
}): {ok: true; slots: OverlapSlot[]} | {ok: false; error: string} {
  const {dateYmd, zones, workStartHour, workEndHour, durationMinutes} = params;
  const dm = dateYmd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dm) return {ok: false, error: 'Enter a valid YYYY-MM-DD meeting date.'};
  if (zones.length === 0) return {ok: false, error: 'Select at least one city/timezone.'};
  for (const tz of zones) {
    if (!isValidTimeZone(tz)) return {ok: false, error: `Invalid IANA timezone: ${tz}`};
  }
  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0 || durationMinutes > 720) {
    return {ok: false, error: 'Duration must be between 1 and 720 minutes.'};
  }
  const baseUtc = Date.UTC(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), 0, 0, 0);
  const slots: OverlapSlot[] = [];

  for (let h = 0; h < 24; h++) {
    const startUtc = baseUtc + h * 3600000;
    const endUtc = startUtc + durationMinutes * 60000;
    const zoneDetails = zones.map((tz) => {
      const sp = getZoneParts(new Date(startUtc), tz);
      const ep = getZoneParts(new Date(endUtc), tz);
      const startH = sp.hour + sp.minute / 60;
      const endH = startH + durationMinutes / 60;
      const withinWorkHours = startH >= workStartHour && endH <= workEndHour;
      return {
        tz,
        startHhmm: sp.hhmm,
        endHhmm: ep.hhmm,
        ymd: sp.ymd,
        withinWorkHours,
      };
    });
    slots.push({
      utcHour: h,
      utcMs: startUtc,
      inWorkingHoursAll: zoneDetails.every((d) => d.withinWorkHours),
      zoneDetails,
    });
  }
  return {ok: true, slots};
}
