export interface TzConversionResult {
  ok: boolean;
  error?: string;
  status: 'exact' | 'ambiguous' | 'nonexistent' | 'invalid';
  note?: string;
  inputDisplay: string;
  sourceOffsetLabel: string;
  destDate: string;
  destTime: string;
  destFull: string;
  destOffsetLabel: string;
  dayChangeLabel: string;
  utcIso: string;
}

export interface CalendarDiffResult {
  ok: boolean;
  error?: string;
  isNegative: boolean;
  years: number;
  months: number;
  days: number;
  totalCalendarDays: number;
  countedDays: number;
  signedTotalDays: number;
  totalWeeks: number;
  remainingDaysAfterWeeks: number;
  totalHours: number;
  totalMonthsApprox: string;
}

export interface AgeResult {
  ok: boolean;
  error?: string;
  years: number;
  months: number;
  days: number;
  totalDays: number;
  totalWeeks: number;
  totalMonths: number;
  nextBirthday: string;
  daysUntilNextBirthday: number;
}

export interface DateAddResult {
  ok: boolean;
  error?: string;
  resultDate: string;
  weekday: string;
  monthEndAdjusted: boolean;
  ruleExplanation: string;
}

export interface BusinessDaysResult {
  ok: boolean;
  error?: string;
  reversed: boolean;
  totalDays: number;
  workingDays: number;
  weekendDays: number;
  excludedHolidays: number;
  holidaysOnWeekends: number;
}

export interface ShiftItemInput {
  label: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
}

export interface SolarTimesResult {
  ok: boolean;
  error?: string;
  status: 'normal' | 'polar_day' | 'polar_night';
  sunrise: string;
  sunset: string;
  solarNoon: string;
  dayLength: string;
  methodNote: string;
}

export const CURATED_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Sao_Paulo',
  'America/Mexico_City',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Madrid',
  'Europe/Rome',
  'Europe/Amsterdam',
  'Europe/Zurich',
  'Europe/Istanbul',
  'Africa/Cairo',
  'Africa/Johannesburg',
  'Africa/Lagos',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Bangkok',
  'Asia/Singapore',
  'Asia/Shanghai',
  'Asia/Hong_Kong',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Australia/Sydney',
  'Pacific/Auckland',
  'Pacific/Honolulu',
];

export function getSupportedTimezones(): string[] {
  try {
    const intlAny = Intl as unknown as {supportedValuesOf?: (key: string) => string[]};
    if (typeof intlAny.supportedValuesOf === 'function') {
      const vals = intlAny.supportedValuesOf('timeZone');
      if (vals.length > 0) return vals;
    }
  } catch {
    // Fallback
  }
  return CURATED_TIMEZONES;
}

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', {timeZone: tz});
    return true;
  } catch {
    return false;
  }
}

export function getZonedParts(utcMs: number, tz: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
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
  }).formatToParts(new Date(utcMs));
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

export function getTimezoneOffsetMinutes(utcMs: number, tz: string): number {
  const p = getZonedParts(utcMs, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const roundedSec = Math.floor(utcMs / 1000) * 1000;
  return Math.round((asUtc - roundedSec) / 60000);
}

export function formatUtcOffsetLabel(offsetMinutes: number): string {
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const h = String(Math.floor(abs / 60)).padStart(2, '0');
  const m = String(abs % 60).padStart(2, '0');
  return `UTC${sign}${h}:${m}`;
}

export function getDstStatusForZone(utcMs: number, tz: string): {
  observesDst: boolean;
  isDst: boolean;
  offsetMinutes: number;
  offsetLabel: string;
} {
  const year = getZonedParts(utcMs, tz).year;
  const janOff = getTimezoneOffsetMinutes(Date.UTC(year, 0, 1, 12, 0, 0), tz);
  const julOff = getTimezoneOffsetMinutes(Date.UTC(year, 6, 1, 12, 0, 0), tz);
  const curOff = getTimezoneOffsetMinutes(utcMs, tz);
  const observesDst = janOff !== julOff;
  const stdOff = Math.min(janOff, julOff);
  return {
    observesDst,
    isDst: observesDst && curOff > stdOff,
    offsetMinutes: curOff,
    offsetLabel: formatUtcOffsetLabel(curOff),
  };
}

export function convertBetweenTimezones(
  dateStr: string,
  timeStr: string,
  srcTz: string,
  dstTz: string,
  preferAmbiguous: 'earlier' | 'later' = 'earlier'
): TzConversionResult {
  const emptyFail = (error: string): TzConversionResult => ({
    ok: false,
    error,
    status: 'invalid',
    inputDisplay: `${dateStr} ${timeStr}`,
    sourceOffsetLabel: '',
    destDate: '',
    destTime: '',
    destFull: '',
    destOffsetLabel: '',
    dayChangeLabel: '',
    utcIso: '',
  });

  if (!isValidTimezone(srcTz) || !isValidTimezone(dstTz)) {
    return emptyFail('Please select valid IANA timezones.');
  }
  const dm = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const tm = timeStr.trim().match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!dm || !tm) {
    return emptyFail('Enter date as YYYY-MM-DD and time as HH:MM.');
  }
  const y = Number(dm[1]);
  const m = Number(dm[2]);
  const d = Number(dm[3]);
  const hh = Number(tm[1]);
  const mm = Number(tm[2]);
  const ss = Number(tm[3] ?? '0');

  if (!parseCalendarDate(dateStr.trim()) || hh > 23 || mm > 59 || ss > 59) {
    return emptyFail('Date or time values are out of valid calendar range.');
  }

  const wallUtc = Date.UTC(y, m - 1, d, hh, mm, ss);
  const probeEarly = wallUtc - getTimezoneOffsetMinutes(wallUtc - 43200000, srcTz) * 60000;
  const probeLate = wallUtc - getTimezoneOffsetMinutes(wallUtc + 43200000, srcTz) * 60000;
  const candSet = new Set<number>([probeEarly, probeLate]);
  const baseOff = getTimezoneOffsetMinutes(wallUtc, srcTz);
  candSet.add(wallUtc - baseOff * 60000);

  const exactMatches: number[] = [];
  for (const cand of Array.from(candSet).sort((a, b) => a - b)) {
    const zp = getZonedParts(cand, srcTz);
    if (zp.year === y && zp.month === m && zp.day === d && zp.hour === hh && zp.minute === mm && zp.second === ss) {
      exactMatches.push(cand);
    }
  }

  let status: TzConversionResult['status'] = 'exact';
  let note = '';
  let chosenUtc: number;

  if (exactMatches.length === 0) {
    status = 'nonexistent';
    const nextInstant = probeLate;
    const adjustedParts = getZonedParts(nextInstant, srcTz);
    chosenUtc = nextInstant;
    note = `Nonexistent local wall time in ${srcTz} (skipped forward during DST spring transition). Adjusted to next valid instant ${String(adjustedParts.hour).padStart(2, '0')}:${String(adjustedParts.minute).padStart(2, '0')}.`;
  } else if (exactMatches.length >= 2) {
    status = 'ambiguous';
    chosenUtc = preferAmbiguous === 'earlier' ? exactMatches[0] : exactMatches[exactMatches.length - 1];
    note = `Ambiguous local time in ${srcTz} (occurs twice during DST fall-back). Showing ${preferAmbiguous === 'earlier' ? 'first (DST)' : 'second (Standard)'} occurrence.`;
  } else {
    chosenUtc = exactMatches[0];
  }

  const srcOff = getTimezoneOffsetMinutes(chosenUtc, srcTz);
  const dstOff = getTimezoneOffsetMinutes(chosenUtc, dstTz);
  const dstParts = getZonedParts(chosenUtc, dstTz);
  const pad = (n: number) => String(n).padStart(2, '0');
  const destDate = `${String(dstParts.year).padStart(4, '0')}-${pad(dstParts.month)}-${pad(dstParts.day)}`;
  const destTime = `${pad(dstParts.hour)}:${pad(dstParts.minute)}:${pad(dstParts.second)}`;

  const srcDayNum = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  const dstDayNum = Math.floor(Date.UTC(dstParts.year, dstParts.month - 1, dstParts.day) / 86400000);
  const dayDelta = dstDayNum - srcDayNum;
  const dayChangeLabel =
    dayDelta === 0 ? 'Same calendar day' : dayDelta > 0 ? `+${dayDelta} day` : `${dayDelta} day`;

  const destFull = new Intl.DateTimeFormat('en-US', {
    timeZone: dstTz,
    dateStyle: 'full',
    timeStyle: 'medium',
  }).format(new Date(chosenUtc));

  return {
    ok: true,
    status,
    note: note || undefined,
    inputDisplay: `${dateStr} ${timeStr}`,
    sourceOffsetLabel: formatUtcOffsetLabel(srcOff),
    destDate,
    destTime,
    destFull,
    destOffsetLabel: formatUtcOffsetLabel(dstOff),
    dayChangeLabel,
    utcIso: new Date(chosenUtc).toISOString(),
  };
}

export function isLeapYear(year: number): {isLeap: boolean; febDays: number; explanation: string} {
  const div4 = year % 4 === 0;
  const div100 = year % 100 === 0;
  const div400 = year % 400 === 0;
  const isLeap = div4 && (!div100 || div400);
  let explanation = '';
  if (!div4) explanation = `${year} is not divisible by 4, so it is a common year.`;
  else if (!div100) explanation = `${year} is divisible by 4 and not divisible by 100, so it is a leap year.`;
  else if (div400) explanation = `${year} is divisible by 100 and also divisible by 400, so it is a leap year.`;
  else explanation = `${year} is divisible by 100 but not by 400, so it is a common year.`;
  return {isLeap, febDays: isLeap ? 29 : 28, explanation};
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year).febDays;
  if ([4, 6, 9, 11].includes(month)) return 30;
  return 31;
}

export function parseCalendarDate(ymd: string): {year: number; month: number; day: number} | null {
  const m = ymd.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1) return null;
  if (day > daysInMonth(year, month)) return null;
  return {year, month, day};
}

export function formatYmd(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function toUtcDayEpoch(c: {year: number; month: number; day: number}): number {
  return Math.floor(Date.UTC(c.year, c.month - 1, c.day) / 86400000);
}

function diffYmdOrdered(a: {year: number; month: number; day: number}, b: {year: number; month: number; day: number}) {
  let years = b.year - a.year;
  let months = b.month - a.month;
  let days = b.day - a.day;

  if (days < 0) {
    months -= 1;
    const prevMonth = b.month === 1 ? 12 : b.month - 1;
    const prevYear = b.month === 1 ? b.year - 1 : b.year;
    days += daysInMonth(prevYear, prevMonth);
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return {years, months, days};
}

export function calcCalendarDiff(
  startYmd: string,
  endYmd: string,
  options: {includeStart?: boolean; includeEnd?: boolean} = {}
): CalendarDiffResult {
  const a = parseCalendarDate(startYmd);
  const b = parseCalendarDate(endYmd);
  if (!a || !b) {
    return {
      ok: false,
      error: 'Enter valid YYYY-MM-DD start and end dates.',
      isNegative: false,
      years: 0,
      months: 0,
      days: 0,
      totalCalendarDays: 0,
      countedDays: 0,
      signedTotalDays: 0,
      totalWeeks: 0,
      remainingDaysAfterWeeks: 0,
      totalHours: 0,
      totalMonthsApprox: '0',
    };
  }
  const epA = toUtcDayEpoch(a);
  const epB = toUtcDayEpoch(b);
  const signedTotalDays = epB - epA;
  const isNegative = signedTotalDays < 0;
  const [early, late] = isNegative ? [b, a] : [a, b];
  const totalCalendarDays = Math.abs(signedTotalDays);
  const {years, months, days} = diffYmdOrdered(early, late);

  const includeStart = Boolean(options.includeStart);
  const includeEnd = Boolean(options.includeEnd);
  let countedDays = totalCalendarDays;
  if (includeStart && includeEnd) {
    countedDays = totalCalendarDays + 1;
  } else if (!includeStart && !includeEnd) {
    countedDays = Math.max(0, totalCalendarDays - 1);
  }

  return {
    ok: true,
    isNegative,
    years,
    months,
    days,
    totalCalendarDays,
    countedDays,
    signedTotalDays,
    totalWeeks: Math.floor(totalCalendarDays / 7),
    remainingDaysAfterWeeks: totalCalendarDays % 7,
    totalHours: countedDays * 24,
    totalMonthsApprox: (years * 12 + months + days / 30.4375).toFixed(2),
  };
}

export function calcAgeFromDob(dobYmd: string, asOfYmd: string): AgeResult {
  const dob = parseCalendarDate(dobYmd);
  const asOf = parseCalendarDate(asOfYmd);
  if (!dob || !asOf) {
    return {
      ok: false,
      error: 'Please enter valid birth and target dates.',
      years: 0,
      months: 0,
      days: 0,
      totalDays: 0,
      totalWeeks: 0,
      totalMonths: 0,
      nextBirthday: '',
      daysUntilNextBirthday: 0,
    };
  }
  const epDob = toUtcDayEpoch(dob);
  const epAsOf = toUtcDayEpoch(asOf);
  if (epDob > epAsOf) {
    return {
      ok: false,
      error: 'Date of birth cannot be after the reference date.',
      years: 0,
      months: 0,
      days: 0,
      totalDays: 0,
      totalWeeks: 0,
      totalMonths: 0,
      nextBirthday: '',
      daysUntilNextBirthday: 0,
    };
  }
  const {years, months, days} = diffYmdOrdered(dob, asOf);
  const totalDays = epAsOf - epDob;

  let nextYear = asOf.year;
  const makeBdayDay = (yr: number) =>
    dob.month === 2 && dob.day === 29 && !isLeapYear(yr).isLeap ? 28 : dob.day;
  let nextBdayEpoch = toUtcDayEpoch({year: nextYear, month: dob.month, day: makeBdayDay(nextYear)});
  if (nextBdayEpoch < epAsOf) {
    nextYear += 1;
    nextBdayEpoch = toUtcDayEpoch({year: nextYear, month: dob.month, day: makeBdayDay(nextYear)});
  }
  const nextBdayDate = formatYmd(nextYear, dob.month, makeBdayDay(nextYear));

  return {
    ok: true,
    years,
    months,
    days,
    totalDays,
    totalWeeks: Math.floor(totalDays / 7),
    totalMonths: years * 12 + months,
    nextBirthday: nextBdayDate,
    daysUntilNextBirthday: nextBdayEpoch - epAsOf,
  };
}

export function addToDate(
  ymd: string,
  delta: {years?: number; months?: number; weeks?: number; days?: number},
  monthEndRule: 'clamp' | 'overflow' = 'clamp'
): DateAddResult {
  const base = parseCalendarDate(ymd);
  if (!base) {
    return {
      ok: false,
      error: 'Enter a valid YYYY-MM-DD base date.',
      resultDate: '',
      weekday: '',
      monthEndAdjusted: false,
      ruleExplanation: '',
    };
  }
  const totalMonthsToAdd = (delta.years || 0) * 12 + (delta.months || 0);
  const rawMonthIndex = base.year * 12 + (base.month - 1) + totalMonthsToAdd;
  const targetYear = Math.floor(rawMonthIndex / 12);
  const targetMonth = ((rawMonthIndex % 12) + 12) % 12 + 1;
  if (targetYear < 1 || targetYear > 9999) {
    return {
      ok: false,
      error: 'Resulting year falls outside supported range 0001–9999.',
      resultDate: '',
      weekday: '',
      monthEndAdjusted: false,
      ruleExplanation: '',
    };
  }

  const maxDayInTarget = daysInMonth(targetYear, targetMonth);
  let monthEndAdjusted = false;
  let intermediateEpoch: number;

  if (base.day > maxDayInTarget) {
    monthEndAdjusted = true;
    if (monthEndRule === 'clamp') {
      intermediateEpoch = toUtcDayEpoch({year: targetYear, month: targetMonth, day: maxDayInTarget});
    } else {
      const overflowDays = base.day - maxDayInTarget;
      intermediateEpoch = toUtcDayEpoch({year: targetYear, month: targetMonth, day: maxDayInTarget}) + overflowDays;
    }
  } else {
    intermediateEpoch = toUtcDayEpoch({year: targetYear, month: targetMonth, day: base.day});
  }

  const finalEpoch = intermediateEpoch + (delta.weeks || 0) * 7 + (delta.days || 0);
  const dt = new Date(finalEpoch * 86400000);
  const resultDate = formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  const weekday = new Intl.DateTimeFormat('en-US', {weekday: 'long', timeZone: 'UTC'}).format(dt);
  const ruleExplanation =
    monthEndRule === 'clamp'
      ? 'Clamp rule: month-end dates exceeding the target month length clamp to the last valid day of that month (e.g., Jan 31 + 1 month -> Feb 28/29).'
      : 'Overflow rule: excess days beyond the target month length roll forward into the following month (e.g., Jan 31 + 1 month -> Mar 2/3).';

  return {
    ok: true,
    resultDate,
    weekday,
    monthEndAdjusted,
    ruleExplanation,
  };
}

export function calcBusinessDays(
  startYmd: string,
  endYmd: string,
  weekendDays: number[] = [0, 6],
  holidayYmds: string[] = []
): BusinessDaysResult {
  const a = parseCalendarDate(startYmd);
  const b = parseCalendarDate(endYmd);
  if (!a || !b) {
    return {
      ok: false,
      error: 'Enter valid start and end dates.',
      reversed: false,
      totalDays: 0,
      workingDays: 0,
      weekendDays: 0,
      excludedHolidays: 0,
      holidaysOnWeekends: 0,
    };
  }
  const epA = toUtcDayEpoch(a);
  const epB = toUtcDayEpoch(b);
  const reversed = epA > epB;
  const lo = Math.min(epA, epB);
  const hi = Math.max(epA, epB);
  const weekendSet = new Set(weekendDays);
  const holidaySet = new Set(holidayYmds.map((h) => h.trim()).filter((h) => Boolean(parseCalendarDate(h))));

  if (hi - lo > 40000) {
    return {
      ok: false,
      error: 'Range exceeds 40,000 days (~109 years) limit.',
      reversed,
      totalDays: 0,
      workingDays: 0,
      weekendDays: 0,
      excludedHolidays: 0,
      holidaysOnWeekends: 0,
    };
  }

  let workingDays = 0;
  let weekendCount = 0;
  let excludedHolidays = 0;
  let holidaysOnWeekends = 0;

  for (let ep = lo; ep <= hi; ep++) {
    const dt = new Date(ep * 86400000);
    const dow = dt.getUTCDay();
    const ymd = formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
    const isWeekend = weekendSet.has(dow);
    const isHoliday = holidaySet.has(ymd);
    if (isWeekend) {
      weekendCount++;
      if (isHoliday) holidaysOnWeekends++;
    } else if (isHoliday) {
      excludedHolidays++;
    } else {
      workingDays++;
    }
  }

  return {
    ok: true,
    reversed,
    totalDays: hi - lo + 1,
    workingDays,
    weekendDays: weekendCount,
    excludedHolidays,
    holidaysOnWeekends,
  };
}

export function getDayOfWeekInfo(ymd: string): {
  ok: boolean;
  error?: string;
  weekday: string;
  shortWeekday: string;
  isoWeekday: number;
  dayOfYear: number;
  quarter: number;
} {
  const c = parseCalendarDate(ymd);
  if (!c) {
    return {ok: false, error: 'Invalid calendar date.', weekday: '', shortWeekday: '', isoWeekday: 0, dayOfYear: 0, quarter: 0};
  }
  const dt = new Date(Date.UTC(c.year, c.month - 1, c.day));
  const weekday = new Intl.DateTimeFormat('en-US', {weekday: 'long', timeZone: 'UTC'}).format(dt);
  const shortWeekday = new Intl.DateTimeFormat('en-US', {weekday: 'short', timeZone: 'UTC'}).format(dt);
  const dow = dt.getUTCDay();
  const isoWeekday = dow === 0 ? 7 : dow;
  const jan1 = Date.UTC(c.year, 0, 1);
  const dayOfYear = Math.floor((dt.getTime() - jan1) / 86400000) + 1;
  const quarter = Math.ceil(c.month / 3);
  return {ok: true, weekday, shortWeekday, isoWeekday, dayOfYear, quarter};
}

export function getWeekNumberInfo(ymd: string, customStartDay = 1): {
  ok: boolean;
  error?: string;
  isoWeek: number;
  isoYear: number;
  sundayStartWeek: number;
  customStartWeek: number;
  dayOfYear: number;
} {
  const c = parseCalendarDate(ymd);
  if (!c) {
    return {ok: false, error: 'Invalid calendar date.', isoWeek: 0, isoYear: 0, sundayStartWeek: 0, customStartWeek: 0, dayOfYear: 0};
  }
  const dt = new Date(Date.UTC(c.year, c.month - 1, c.day));
  const jan1 = new Date(Date.UTC(c.year, 0, 1));
  const dayOfYear = Math.floor((dt.getTime() - jan1.getTime()) / 86400000) + 1;

  // ISO 8601 week
  const isoTarget = new Date(dt.getTime());
  const dayNum = dt.getUTCDay() || 7;
  isoTarget.setUTCDate(isoTarget.getUTCDate() + 4 - dayNum);
  const isoYear = isoTarget.getUTCFullYear();
  const isoYearStart = new Date(Date.UTC(isoYear, 0, 1));
  const isoWeek = Math.ceil(((isoTarget.getTime() - isoYearStart.getTime()) / 86400000 + 1) / 7);

  // Generic calendar week where Jan 1 is always Week 1 and week increments each occurrence of weekStartDay
  const calcStartWeek = (startDow: number) => {
    const jan1Dow = jan1.getUTCDay();
    const offset = (jan1Dow - startDow + 7) % 7;
    return Math.floor((dayOfYear - 1 + offset) / 7) + 1;
  };

  return {
    ok: true,
    isoWeek,
    isoYear,
    sundayStartWeek: calcStartWeek(0),
    customStartWeek: calcStartWeek(((customStartDay % 7) + 7) % 7),
    dayOfYear,
  };
}

export function generateMonthCalendarGrid(year: number, month: number, weekStartDay = 0): Array<Array<number | null>> {
  const totalDays = daysInMonth(year, month);
  const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const leadingEmpty = (firstDow - weekStartDay + 7) % 7;
  const cells: Array<number | null> = Array(leadingEmpty).fill(null);
  for (let d = 1; d <= totalDays; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: Array<Array<number | null>> = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export type DateFormatChoice = 'AUTO' | 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'DD-MM-YYYY' | 'ISO8601';

export function convertDateFormat(
  raw: string,
  inputFormat: DateFormatChoice,
  outputFormat: Exclude<DateFormatChoice, 'AUTO'> | 'LONG'
): {
  ok: boolean;
  ambiguous?: boolean;
  candidates?: string[];
  error?: string;
  formatted?: string;
  normalizedYmd?: string;
} {
  const s = raw.trim();
  if (!s) return {ok: false, error: 'Enter a date string.'};

  let year = 0;
  let month = 0;
  let day = 0;

  if (inputFormat === 'ISO8601' || (inputFormat === 'AUTO' && /^\d{4}-\d{2}-\d{2}T/.test(s))) {
    const d = new Date(s);
    if (Number.isNaN(d.getTime())) return {ok: false, error: 'Invalid ISO 8601 date string.'};
    year = d.getUTCFullYear();
    month = d.getUTCMonth() + 1;
    day = d.getUTCDate();
  } else if (inputFormat === 'YYYY-MM-DD' || (inputFormat === 'AUTO' && /^\d{4}-\d{1,2}-\d{1,2}$/.test(s))) {
    const parsed = parseCalendarDate(s);
    if (!parsed) return {ok: false, error: 'Invalid YYYY-MM-DD calendar date.'};
    ({year, month, day} = parsed);
  } else if (/^\d{1,2}[/-]\d{1,2}[/-]\d{4}$/.test(s)) {
    const parts = s.split(/[/-]/).map(Number);
    const [p1, p2, p3] = parts;
    const sep = s.includes('-') ? '-' : '/';
    if (inputFormat === 'AUTO') {
      const canDmy = parseCalendarDate(formatYmd(p3, p2, p1)) !== null;
      const canMdy = parseCalendarDate(formatYmd(p3, p1, p2)) !== null;
      if (canDmy && canMdy && p1 !== p2) {
        return {
          ok: false,
          ambiguous: true,
          candidates: [sep === '-' ? 'DD-MM-YYYY' : 'DD/MM/YYYY', 'MM/DD/YYYY'],
          error: `Ambiguous date "${s}": could be interpreted as DD/MM/YYYY or MM/DD/YYYY. Select an explicit input format.`,
        };
      }
      if (canDmy) {
        year = p3; month = p2; day = p1;
      } else if (canMdy) {
        year = p3; month = p1; day = p2;
      } else {
        return {ok: false, error: 'Invalid calendar day or month.'};
      }
    } else if (inputFormat === 'DD/MM/YYYY' || inputFormat === 'DD-MM-YYYY') {
      year = p3; month = p2; day = p1;
    } else if (inputFormat === 'MM/DD/YYYY') {
      year = p3; month = p1; day = p2;
    }
  } else {
    return {ok: false, error: 'Unrecognized date pattern for selected input format.'};
  }

  const normalizedYmd = formatYmd(year, month, day);
  if (!parseCalendarDate(normalizedYmd)) {
    return {ok: false, error: `Invalid calendar date (${normalizedYmd}).`};
  }

  const pad = (n: number) => String(n).padStart(2, '0');
  let formatted = normalizedYmd;
  if (outputFormat === 'DD/MM/YYYY') formatted = `${pad(day)}/${pad(month)}/${year}`;
  else if (outputFormat === 'MM/DD/YYYY') formatted = `${pad(month)}/${pad(day)}/${year}`;
  else if (outputFormat === 'DD-MM-YYYY') formatted = `${pad(day)}-${pad(month)}-${year}`;
  else if (outputFormat === 'ISO8601') formatted = `${normalizedYmd}T00:00:00.000Z`;
  else if (outputFormat === 'LONG') {
    formatted = new Intl.DateTimeFormat('en-US', {dateStyle: 'full', timeZone: 'UTC'}).format(
      new Date(Date.UTC(year, month - 1, day))
    );
  }

  return {ok: true, formatted, normalizedYmd};
}

export function convertUnixTimestamp(
  rawValue: string,
  unit: 'auto' | 'seconds' | 'milliseconds',
  tz = 'UTC'
): {
  ok: boolean;
  error?: string;
  detectedUnit?: 'seconds' | 'milliseconds';
  seconds?: number;
  milliseconds?: number;
  utc?: string;
  local?: string;
  iso?: string;
  human?: string;
} {
  const num = Number(rawValue.trim());
  if (!rawValue.trim() || !Number.isFinite(num)) {
    return {ok: false, error: 'Enter a valid numeric Unix timestamp.'};
  }
  const resolvedUnit = unit === 'auto' ? (Math.abs(num) >= 1e12 ? 'milliseconds' : 'seconds') : unit;
  const ms = resolvedUnit === 'seconds' ? Math.round(num * 1000) : Math.round(num);
  const dt = new Date(ms);
  if (Number.isNaN(dt.getTime())) {
    return {ok: false, error: 'Timestamp is out of valid JavaScript Date range.'};
  }
  const validTz = isValidTimezone(tz) ? tz : 'UTC';
  return {
    ok: true,
    detectedUnit: resolvedUnit,
    seconds: Math.floor(ms / 1000),
    milliseconds: ms,
    utc: dt.toUTCString(),
    local: new Intl.DateTimeFormat('en-US', {timeZone: validTz, dateStyle: 'medium', timeStyle: 'long'}).format(dt),
    iso: dt.toISOString(),
    human: new Intl.DateTimeFormat('en-US', {timeZone: validTz, dateStyle: 'full', timeStyle: 'medium'}).format(dt),
  };
}

export function sumTimeDurations(
  items: Array<{sign: 1 | -1; hours: number; minutes: number; seconds: number}>
): {
  totalSeconds: number;
  negative: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  formattedHms: string;
} {
  let totalSeconds = 0;
  for (const it of items) {
    const mag = Math.max(0, Math.floor(it.hours || 0)) * 3600 +
      Math.max(0, Math.floor(it.minutes || 0)) * 60 +
      Math.max(0, Math.floor(it.seconds || 0));
    totalSeconds += (it.sign === -1 ? -1 : 1) * mag;
  }
  const negative = totalSeconds < 0;
  const abs = Math.abs(totalSeconds);
  const days = Math.floor(abs / 86400);
  const totalH = Math.floor(abs / 3600);
  const hours = Math.floor((abs % 86400) / 3600);
  const minutes = Math.floor((abs % 3600) / 60);
  const seconds = abs % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const formattedHms = `${negative ? '-' : ''}${pad(totalH)}:${pad(minutes)}:${pad(seconds)}`;
  return {totalSeconds, negative, days, hours, minutes, seconds, formattedHms};
}

export function calcWorkShifts(shifts: ShiftItemInput[]): {
  ok: boolean;
  error?: string;
  rows: Array<{label: string; grossMinutes: number; breakMinutes: number; netMinutes: number; isOvernight: boolean; netFormatted: string}>;
  totalNetMinutes: number;
  totalFormatted: string;
  totalDecimalHours: string;
} {
  const parseMin = (hhmm: string): number | null => {
    const m = hhmm.trim().match(/^(\d{2}):(\d{2})$/);
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h > 23 || min > 59) return null;
    return h * 60 + min;
  };
  const fmt = (mins: number) => `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;

  const rows = [];
  let totalNetMinutes = 0;

  for (const s of shifts) {
    const start = parseMin(s.startTime);
    const end = parseMin(s.endTime);
    if (start === null || end === null) {
      return {ok: false, error: `Invalid shift time in "${s.label}".`, rows: [], totalNetMinutes: 0, totalFormatted: '0h 00m', totalDecimalHours: '0.00'};
    }
    const isOvernight = end < start;
    const grossMinutes = isOvernight ? end + 1440 - start : end - start;
    const breakMinutes = Math.max(0, Math.round(s.breakMinutes || 0));
    if (breakMinutes > grossMinutes) {
      return {ok: false, error: `Break duration exceeds shift duration in "${s.label}".`, rows: [], totalNetMinutes: 0, totalFormatted: '0h 00m', totalDecimalHours: '0.00'};
    }
    const netMinutes = grossMinutes - breakMinutes;
    totalNetMinutes += netMinutes;
    rows.push({
      label: s.label || 'Shift',
      grossMinutes,
      breakMinutes,
      netMinutes,
      isOvernight,
      netFormatted: fmt(netMinutes),
    });
  }

  return {
    ok: true,
    rows,
    totalNetMinutes,
    totalFormatted: fmt(totalNetMinutes),
    totalDecimalHours: (totalNetMinutes / 60).toFixed(2),
  };
}

export function evaluateMeetingSlot(
  dateYmd: string,
  timeHm: string,
  anchorTz: string,
  participants: Array<{tz: string; workStartHour: number; workEndHour: number}>
): {
  ok: boolean;
  error?: string;
  results: Array<{tz: string; localTime: string; localDate: string; hour: number; withinWorkingHours: boolean; offsetLabel: string}>;
} {
  if (!isValidTimezone(anchorTz)) return {ok: false, error: 'Invalid anchor timezone.', results: []};
  const anchor = convertBetweenTimezones(dateYmd, timeHm, anchorTz, 'UTC');
  if (!anchor.ok) return {ok: false, error: anchor.error, results: []};
  const utcMs = Date.parse(anchor.utcIso);

  const results = participants.map((p) => {
    const tz = isValidTimezone(p.tz) ? p.tz : 'UTC';
    const zp = getZonedParts(utcMs, tz);
    const off = getTimezoneOffsetMinutes(utcMs, tz);
    const pad = (n: number) => String(n).padStart(2, '0');
    const hourDecimal = zp.hour + zp.minute / 60;
    const within =
      p.workStartHour <= p.workEndHour
        ? hourDecimal >= p.workStartHour && hourDecimal < p.workEndHour
        : hourDecimal >= p.workStartHour || hourDecimal < p.workEndHour;
    return {
      tz,
      localTime: `${pad(zp.hour)}:${pad(zp.minute)}`,
      localDate: formatYmd(zp.year, zp.month, zp.day),
      hour: zp.hour,
      withinWorkingHours: within,
      offsetLabel: formatUtcOffsetLabel(off),
    };
  });

  return {ok: true, results};
}

export function calcSolarTimesNoaa(
  latDeg: number,
  lonDeg: number,
  dateYmd: string,
  tz: string
): SolarTimesResult {
  const fail = (error: string): SolarTimesResult => ({
    ok: false,
    error,
    status: 'normal',
    sunrise: '',
    sunset: '',
    solarNoon: '',
    dayLength: '',
    methodNote: 'NOAA Solar Calculation method',
  });
  const c = parseCalendarDate(dateYmd);
  if (!c) return fail('Invalid date (YYYY-MM-DD required).');
  if (!Number.isFinite(latDeg) || latDeg < -90 || latDeg > 90) return fail('Latitude must be between -90° and +90°.');
  if (!Number.isFinite(lonDeg) || lonDeg < -180 || lonDeg > 180) return fail('Longitude must be between -180° and +180°.');
  if (!isValidTimezone(tz)) return fail('Invalid IANA timezone.');

  const midnightUtc = Date.UTC(c.year, c.month - 1, c.day, 12, 0, 0);
  const jd = midnightUtc / 86400000 + 2440587.5;
  const jc = (jd - 2451545.0) / 36525.0;

  const rad = (deg: number) => (deg * Math.PI) / 180;
  const deg = (r: number) => (r * 180) / Math.PI;

  const geomMeanLongSun = (280.46646 + jc * (36000.76983 + jc * 0.0003032)) % 360;
  const geomMeanAnomSun = 357.52911 + jc * (35999.05029 - 0.0001537 * jc);
  const eccentEarthOrbit = 0.016708634 - jc * (0.000042037 + 0.0000001267 * jc);
  const sunEqOfCtr =
    Math.sin(rad(geomMeanAnomSun)) * (1.914602 - jc * (0.004817 + 0.000014 * jc)) +
    Math.sin(rad(2 * geomMeanAnomSun)) * (0.019993 - 0.000101 * jc) +
    Math.sin(rad(3 * geomMeanAnomSun)) * 0.000289;
  const sunTrueLong = geomMeanLongSun + sunEqOfCtr;
  const sunAppLong = sunTrueLong - 0.00569 - 0.00478 * Math.sin(rad(125.04 - 1934.136 * jc));
  const meanObliqEcliptic = 23 + (26 + (21.448 - jc * (46.815 + jc * (0.00059 - jc * 0.001813))) / 60) / 60;
  const obliqCorr = meanObliqEcliptic + 0.00256 * Math.cos(rad(125.04 - 1934.136 * jc));
  const sunDeclin = deg(Math.asin(Math.sin(rad(obliqCorr)) * Math.sin(rad(sunAppLong))));
  const varY = Math.tan(rad(obliqCorr / 2)) ** 2;
  const eqOfTime =
    4 *
    deg(
      varY * Math.sin(2 * rad(geomMeanLongSun)) -
        2 * eccentEarthOrbit * Math.sin(rad(geomMeanAnomSun)) +
        4 * eccentEarthOrbit * varY * Math.sin(rad(geomMeanAnomSun)) * Math.cos(2 * rad(geomMeanLongSun)) -
        0.5 * varY * varY * Math.sin(4 * rad(geomMeanLongSun)) -
        1.25 * eccentEarthOrbit * eccentEarthOrbit * Math.sin(2 * rad(geomMeanAnomSun))
    );

  const tzOffsetMin = getTimezoneOffsetMinutes(midnightUtc, tz);
  const solarNoonMinLocal = 720 - 4 * lonDeg - eqOfTime + tzOffsetMin;

  const formatMinLocal = (minLocal: number) => {
    const wrapped = ((Math.round(minLocal) % 1440) + 1440) % 1440;
    const h = String(Math.floor(wrapped / 60)).padStart(2, '0');
    const m = String(wrapped % 60).padStart(2, '0');
    const dayShift = minLocal < 0 ? ' (prev day)' : minLocal >= 1440 ? ' (next day)' : '';
    return `${h}:${m}${dayShift}`;
  };

  const cosHa =
    Math.cos(rad(90.833)) / (Math.cos(rad(latDeg)) * Math.cos(rad(sunDeclin))) -
    Math.tan(rad(latDeg)) * Math.tan(rad(sunDeclin));

  const methodNote = 'Estimated offline using NOAA Solar Equations (solar zenith 90.833° including atmospheric refraction).';

  if (cosHa < -1) {
    return {
      ok: true,
      status: 'polar_day',
      sunrise: 'None (24h Midnight Sun)',
      sunset: 'None (24h Midnight Sun)',
      solarNoon: formatMinLocal(solarNoonMinLocal),
      dayLength: '24h 00m',
      methodNote,
    };
  }
  if (cosHa > 1) {
    return {
      ok: true,
      status: 'polar_night',
      sunrise: 'None (24h Polar Night)',
      sunset: 'None (24h Polar Night)',
      solarNoon: formatMinLocal(solarNoonMinLocal),
      dayLength: '0h 00m',
      methodNote,
    };
  }

  const haDeg = deg(Math.acos(cosHa));
  const sunriseMin = solarNoonMinLocal - haDeg * 4;
  const sunsetMin = solarNoonMinLocal + haDeg * 4;
  const dayLenMin = Math.round(haDeg * 8);

  return {
    ok: true,
    status: 'normal',
    sunrise: formatMinLocal(sunriseMin),
    sunset: formatMinLocal(sunsetMin),
    solarNoon: formatMinLocal(solarNoonMinLocal),
    dayLength: `${Math.floor(dayLenMin / 60)}h ${String(dayLenMin % 60).padStart(2, '0')}m`,
    methodNote,
  };
}
