import React, {useEffect, useMemo, useRef, useState} from 'react';
import {PDFDocument, StandardFonts, rgb} from 'pdf-lib';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  addToDate,
  calcAgeFromDob,
  calcBusinessDays,
  calcCalendarDiff,
  calcSolarTimesNoaa,
  calcWorkShifts,
  convertBetweenTimezones,
  convertDateFormat,
  convertUnixTimestamp,
  evaluateMeetingSlot,
  formatUtcOffsetLabel,
  generateMonthCalendarGrid,
  getDayOfWeekInfo,
  getDstStatusForZone,
  getSupportedTimezones,
  getTimezoneOffsetMinutes,
  getWeekNumberInfo,
  isLeapYear,
  sumTimeDurations,
  type DateFormatChoice,
  type ShiftItemInput,
} from './dateTimeEngines';

function makeLocalId(prefix: string): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return `${prefix}_${Date.now()}_${arr[0].toString(36)}`;
}

function todayYmdLocal(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatStopwatchMs(ms: number): string {
  const totalMs = Math.max(0, Math.floor(ms));
  const hrs = Math.floor(totalMs / 3600000);
  const mins = Math.floor((totalMs % 3600000) / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const cs = Math.floor((totalMs % 1000) / 10);
  const p = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${p(hrs)}:${p(mins)}:${p(secs)}.${p(cs)}` : `${p(mins)}:${p(secs)}.${p(cs)}`;
}

function playShortBeep(freq = 780, durationMs = 160): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    setTimeout(() => {
      osc.stop();
      ctx.close().catch(() => {});
    }, durationMs);
  } catch {
    // Ignore audio context blocks
  }
}

function downloadSimpleIcs(title: string, dateYmd: string, timeHm = '09:00', desc = ''): void {
  const cleanDate = dateYmd.replace(/-/g, '');
  const cleanTime = `${timeHm.replace(':', '')}00`;
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//EVERYTHING//Batch04//EN',
    'BEGIN:VEVENT',
    `UID:${makeLocalId('ics')}@everything.local`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART:${cleanDate}T${cleanTime}`,
    `SUMMARY:${title.replace(/[\r\n]/g, ' ')}`,
    `DESCRIPTION:${desc.replace(/[\r\n]/g, ' ')}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  downloadText(ics, `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'event'}.ics`, 'text/calendar;charset=utf-8');
}

// 301. World Clock
const WorldClockTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const allZones = useMemo(() => getSupportedTimezones(), []);
  const [zones, setZones] = useState<string[]>([
    'UTC',
    'America/New_York',
    'Europe/London',
    'Asia/Kolkata',
    'Asia/Tokyo',
    'Australia/Sydney',
  ]);
  const [query, setQuery] = useState('');
  const [selectedZone, setSelectedZone] = useState('America/Los_Angeles');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const filteredZones = useMemo(
    () => allZones.filter((z) => !query.trim() || z.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 100),
    [allZones, query]
  );

  const summaryText = zones
    .map((tz) => {
      const dst = getDstStatusForZone(now, tz);
      const tStr = new Intl.DateTimeFormat('en-US', {timeZone: tz, dateStyle: 'medium', timeStyle: 'medium'}).format(new Date(now));
      return `${tz}: ${tStr} (${dst.offsetLabel}${dst.isDst ? ' DST' : ''})`;
    })
    .join('\n');

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={summaryText}>
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search IANA timezone (e.g. Tokyo, Berlin, New_York)..."
            className="flex-1 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          />
          <select
            value={selectedZone}
            onChange={(e) => setSelectedZone(e.target.value)}
            className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
          >
            {filteredZones.map((z) => (
              <option key={z} value={z}>{z}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              if (selectedZone && !zones.includes(selectedZone)) setZones((p) => [...p, selectedZone]);
            }}
            className="h-10 px-4 rounded-lg bg-blue-600 text-white text-xs font-semibold whitespace-nowrap"
          >
            Add Location
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {zones.map((tz) => {
            const dst = getDstStatusForZone(now, tz);
            const timePart = new Intl.DateTimeFormat('en-US', {
              timeZone: tz,
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
              hour12: false,
            }).format(new Date(now));
            const datePart = new Intl.DateTimeFormat('en-US', {
              timeZone: tz,
              weekday: 'short',
              year: 'numeric',
              month: 'short',
              day: 'numeric',
            }).format(new Date(now));
            return (
              <div key={tz} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-slate-900 dark:text-white">{tz}</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {dst.offsetLabel} · {dst.isDst ? 'DST Active' : dst.observesDst ? 'Standard Time' : 'No DST'}
                    </div>
                  </div>
                  {zones.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setZones((p) => p.filter((x) => x !== tz))}
                      className="text-xs text-rose-600 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white">{timePart}</div>
                <div className="text-xs text-slate-600 dark:text-slate-400">{datePart}</div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// 302. Time Zone Converter
const TimeZoneConverterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const allZones = useMemo(() => getSupportedTimezones(), []);
  const [dateStr, setDateStr] = useState(todayYmdLocal());
  const [timeStr, setTimeStr] = useState('09:00');
  const [srcTz, setSrcTz] = useState('America/New_York');
  const [dstTz, setDstTz] = useState('Asia/Tokyo');
  const [prefer, setPrefer] = useState<'earlier' | 'later'>('earlier');

  const res = useMemo(
    () => convertBetweenTimezones(dateStr, timeStr, srcTz, dstTz, prefer),
    [dateStr, timeStr, srcTz, dstTz, prefer]
  );

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      copyText={res.ok ? `${res.destDate} ${res.destTime} (${dstTz}, ${res.destOffsetLabel})` : undefined}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="font-semibold">Date</label>
            <input type="date" value={dateStr} onChange={(e) => setDateStr(e.target.value)} className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div>
            <label className="font-semibold">Time (24h)</label>
            <input type="time" value={timeStr} onChange={(e) => setTimeStr(e.target.value)} className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div>
            <label className="font-semibold">Source Timezone</label>
            <select value={srcTz} onChange={(e) => setSrcTz(e.target.value)} className="w-full h-10 px-2 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {allZones.map((z) => <option key={z} value={z}>{z}</option>)}
            </select>
          </div>
          <div>
            <label className="font-semibold">Destination Timezone</label>
            <select value={dstTz} onChange={(e) => setDstTz(e.target.value)} className="w-full h-10 px-2 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {allZones.map((z) => <option key={z} value={z}>{z}</option>)}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setSrcTz(dstTz);
              setDstTz(srcTz);
            }}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
          >
            Swap Timezones
          </button>
          {res.status === 'ambiguous' && (
            <div className="flex items-center gap-2">
              <span className="font-semibold text-amber-700 dark:text-amber-300">Ambiguous DST fall-back overlap:</span>
              <select value={prefer} onChange={(e) => setPrefer(e.target.value as 'earlier' | 'later')} className="h-8 px-2 rounded border border-amber-400 bg-white dark:bg-slate-950">
                <option value="earlier">First occurrence (DST)</option>
                <option value="later">Second occurrence (Standard)</option>
              </select>
            </div>
          )}
        </div>

        {res.ok ? (
          <div className="space-y-3">
            {res.note && (
              <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
                {res.note}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Converted Date</div>
                <div className="text-base font-bold">{res.destDate}</div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Converted Time</div>
                <div className="text-base font-bold text-blue-600 dark:text-blue-400">{res.destTime}</div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">UTC Offsets</div>
                <div className="font-bold">{res.sourceOffsetLabel} → {res.destOffsetLabel}</div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Day Change</div>
                <div className="font-bold">{res.dayChangeLabel}</div>
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono">
              Full: <strong>{res.destFull}</strong> · UTC ISO: {res.utcIso}
            </div>
          </div>
        ) : (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
        )}
      </div>
    </ToolShell>
  );
};

// 303. Age Calculator
const AgeCalculatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dob, setDob] = useState('1996-05-14');
  const [asOf, setAsOf] = useState(todayYmdLocal());
  const res = useMemo(() => calcAgeFromDob(dob, asOf), [dob, asOf]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      copyText={res.ok ? `${res.years} years, ${res.months} months, ${res.days} days (${res.totalDays} total days)` : undefined}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="font-semibold">Date of Birth</label>
            <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div>
            <label className="font-semibold">Reference Date</label>
            <input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 col-span-2 sm:col-span-4">
              <div className="text-slate-500">Calendar Age</div>
              <div className="text-xl font-bold text-blue-600 dark:text-blue-400">
                {res.years} years, {res.months} months, {res.days} days
              </div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Total Days: <strong>{res.totalDays.toLocaleString()}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Total Weeks: <strong>{res.totalWeeks.toLocaleString()}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Total Full Months: <strong>{res.totalMonths.toLocaleString()}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Next Birthday: <strong>{res.nextBirthday}</strong> ({res.daysUntilNextBirthday}d)</div>
          </div>
        ) : (
          <p className="text-rose-600 font-semibold">{res.error}</p>
        )}
      </div>
    </ToolShell>
  );
};

// 304. Date Difference Calculator
const DateDifferenceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [start, setStart] = useState(todayYmdLocal());
  const [end, setEnd] = useState('2027-01-01');
  const [inclusive, setInclusive] = useState(false);

  const res = useMemo(
    () => calcCalendarDiff(start, end, {includeStart: true, includeEnd: inclusive}),
    [start, end, inclusive]
  );

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      copyText={res.ok ? `${res.isNegative ? '-' : ''}${res.years}y ${res.months}m ${res.days}d (${res.countedDays} days)` : undefined}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="font-semibold">Start Date</label>
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div>
            <label className="font-semibold">End Date</label>
            <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
        </div>
        <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
          <input type="checkbox" checked={inclusive} onChange={(e) => setInclusive(e.target.checked)} />
          Include both start and end dates (+1 day)
        </label>
        {res.ok ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 sm:col-span-3">
              Calendar Span: <strong>{res.isNegative ? '(Reversed / Negative) ' : ''}{res.years} years, {res.months} months, {res.days} days</strong>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Counted Days: <strong>{res.countedDays.toLocaleString()}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Weeks: <strong>{res.totalWeeks.toLocaleString()}w {res.remainingDaysAfterWeeks}d</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Total Hours: <strong>{res.totalHours.toLocaleString()} h</strong></div>
          </div>
        ) : (
          <p className="text-rose-600">{res.error}</p>
        )}
      </div>
    </ToolShell>
  );
};

// 305. Days Between Dates
const DaysBetweenDatesTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [start, setStart] = useState('2026-01-01');
  const [end, setEnd] = useState('2026-12-31');
  const [includeStart, setIncludeStart] = useState(true);
  const [includeEnd, setIncludeEnd] = useState(false);

  const res = useMemo(
    () => calcCalendarDiff(start, end, {includeStart, includeEnd}),
    [start, end, includeStart, includeEnd]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.ok ? `${res.countedDays} days` : undefined}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className="font-semibold">Start Date</label><input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="font-semibold">End Date</label><input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        <div className="flex flex-wrap gap-4">
          <label className="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={includeStart} onChange={(e) => setIncludeStart(e.target.checked)} /> Include Start Date</label>
          <label className="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={includeEnd} onChange={(e) => setIncludeEnd(e.target.checked)} /> Include End Date</label>
        </div>
        {res.ok ? (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
            <div className="text-xl font-bold text-blue-600 dark:text-blue-400">{res.countedDays.toLocaleString()} calendar days</div>
            <div>Signed difference (end − start): <strong>{res.signedTotalDays} days</strong> · Span hours: <strong>{res.totalHours.toLocaleString()} h</strong></div>
          </div>
        ) : (
          <p className="text-rose-600">{res.error}</p>
        )}
      </div>
    </ToolShell>
  );
};

// 306. Date Addition Calculator
const DateAdditionTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [baseDate, setBaseDate] = useState('2026-01-31');
  const [op, setOp] = useState<'add' | 'sub'>('add');
  const [years, setYears] = useState(0);
  const [months, setMonths] = useState(1);
  const [weeks, setWeeks] = useState(0);
  const [days, setDays] = useState(0);
  const [rule, setRule] = useState<'clamp' | 'overflow'>('clamp');

  const sign = op === 'add' ? 1 : -1;
  const res = useMemo(
    () => addToDate(baseDate, {years: sign * years, months: sign * months, weeks: sign * weeks, days: sign * days}, rule),
    [baseDate, sign, years, months, weeks, days, rule]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.ok ? `${res.resultDate} (${res.weekday})` : undefined}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div><label className="font-semibold">Base Date</label><input type="date" value={baseDate} onChange={(e) => setBaseDate(e.target.value)} className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div>
            <label className="font-semibold">Operation</label>
            <select value={op} onChange={(e) => setOp(e.target.value as 'add' | 'sub')} className="w-full h-10 px-2 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="add">Add (+)</option>
              <option value="sub">Subtract (−)</option>
            </select>
          </div>
          <div>
            <label className="font-semibold">Month-End Adjustment Rule</label>
            <select value={rule} onChange={(e) => setRule(e.target.value as 'clamp' | 'overflow')} className="w-full h-10 px-2 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="clamp">Clamp to end of target month</option>
              <option value="overflow">Overflow excess days into next month</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div><label>Years</label><input type="number" min={0} value={years} onChange={(e) => setYears(Math.max(0, Number(e.target.value)))} className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Months</label><input type="number" min={0} value={months} onChange={(e) => setMonths(Math.max(0, Number(e.target.value)))} className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Weeks</label><input type="number" min={0} value={weeks} onChange={(e) => setWeeks(Math.max(0, Number(e.target.value)))} className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Days</label><input type="number" min={0} value={days} onChange={(e) => setDays(Math.max(0, Number(e.target.value)))} className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        </div>
        {res.ok ? (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-1.5">
            <div className="text-lg font-mono font-bold text-blue-600 dark:text-blue-400">{res.resultDate} ({res.weekday})</div>
            <div className="text-slate-600 dark:text-slate-400">{res.ruleExplanation}</div>
            {res.monthEndAdjusted && <div className="text-amber-700 dark:text-amber-300 font-semibold">Month-end adjustment was applied for this calculation.</div>}
          </div>
        ) : (
          <p className="text-rose-600">{res.error}</p>
        )}
      </div>
    </ToolShell>
  );
};

// 307. Business Days Calculator
const BusinessDaysTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [start, setStart] = useState('2026-06-01');
  const [end, setEnd] = useState('2026-06-30');
  const [weekendDays, setWeekendDays] = useState<number[]>([0, 6]);
  const [holidayText, setHolidayText] = useState('2026-06-19');

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const holidays = holidayText.split(/[\s,;]+/).filter(Boolean);
  const res = useMemo(() => calcBusinessDays(start, end, weekendDays, holidays), [start, end, weekendDays, holidays]);

  const toggleDay = (d: number) =>
    setWeekendDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.ok ? `Working days: ${res.workingDays}` : undefined}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className="font-semibold">Start Date (Inclusive)</label><input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="font-semibold">End Date (Inclusive)</label><input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        <div className="space-y-2">
          <div className="font-semibold">Weekend Configuration (varies by region)</div>
          <div className="flex flex-wrap gap-1.5">
            {dayNames.map((nm, idx) => (
              <button
                key={nm}
                type="button"
                onClick={() => toggleDay(idx)}
                className={`px-3 py-1.5 rounded-lg border font-semibold ${
                  weekendDays.includes(idx)
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                {nm}
              </button>
            ))}
            <button type="button" onClick={() => setWeekendDays([0, 6])} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Sat/Sun</button>
            <button type="button" onClick={() => setWeekendDays([5, 6])} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Fri/Sat</button>
          </div>
        </div>
        <div>
          <label className="font-semibold">Optional Holidays (YYYY-MM-DD separated by spaces or newlines)</label>
          <textarea value={holidayText} onChange={(e) => setHolidayText(e.target.value)} rows={2} className="w-full p-2.5 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>
        {res.ok ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Working Days: <strong className="text-emerald-600">{res.workingDays}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Weekend Days: <strong>{res.weekendDays}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Excluded Holidays: <strong>{res.excludedHolidays}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Total Days: <strong>{res.totalDays}</strong></div>
          </div>
        ) : (
          <p className="text-rose-600">{res.error}</p>
        )}
      </div>
    </ToolShell>
  );
};

// 308. Countdown Timer
interface SavedCountdown {
  id: string;
  kind: 'b4_countdown';
  title: string;
  category: 'Custom' | 'Exam' | 'Event' | 'Birthday' | 'Deadline';
  targetIso: string;
}

const CountdownTimerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [title, setTitle] = useState('Final Project Submission');
  const [category, setCategory] = useState<SavedCountdown['category']>('Deadline');
  const [targetLocal, setTargetLocal] = useState(() => {
    const dt = new Date(Date.now() + 3 * 86400000);
    return dt.toISOString().slice(0, 16);
  });
  const [saved, setSaved] = useState<SavedCountdown[]>([]);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    dbGetAll<SavedCountdown & {kind?: string}>('toolState').then((all) =>
      setSaved(all.filter((x) => x.kind === 'b4_countdown'))
    );
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const renderRemaining = (iso: string) => {
    const diff = Date.parse(iso) - now;
    if (Number.isNaN(diff)) return 'Invalid target';
    if (diff <= 0) return 'Completed / Passed';
    const sec = Math.floor(diff / 1000);
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="text-2xl font-mono font-bold tabular-nums text-blue-600 dark:text-blue-400">
            {renderRemaining(new Date(targetLocal).toISOString())}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Countdown label" className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={category} onChange={(e) => setCategory(e.target.value as SavedCountdown['category'])} className="h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {['Custom', 'Exam', 'Event', 'Birthday', 'Deadline'].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <input type="datetime-local" value={targetLocal} onChange={(e) => setTargetLocal(e.target.value)} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <button
            type="button"
            onClick={async () => {
              if (!title.trim() || Number.isNaN(Date.parse(targetLocal))) return;
              const rec: SavedCountdown = {
                id: makeLocalId('cd'),
                kind: 'b4_countdown',
                title: title.trim(),
                category,
                targetIso: new Date(targetLocal).toISOString(),
              };
              await dbPut('toolState', rec);
              setSaved((p) => [rec, ...p]);
            }}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold"
          >
            Save Countdown Locally
          </button>
        </div>

        {saved.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
            {saved.map((item) => (
              <div key={item.id} className="p-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-sm">{item.title} <span className="text-[11px] font-normal text-slate-500">({item.category})</span></div>
                  <div className="font-mono text-slate-500">{new Date(item.targetIso).toLocaleString()}</div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-sm tabular-nums">{renderRemaining(item.targetIso)}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await dbDelete('toolState', item.id);
                      setSaved((p) => p.filter((x) => x.id !== item.id));
                    }}
                    className="text-rose-600"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 309. Stopwatch (Monotonic performance.now)
const StopwatchTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [running, setRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [laps, setLaps] = useState<Array<{num: number; splitMs: number; totalMs: number}>>([]);
  const baseElapsedRef = useRef(0);
  const startedPerfRef = useRef(0);

  useEffect(() => {
    if (!running) return;
    let raf = 0;
    const tick = () => {
      setElapsedMs(baseElapsedRef.current + (performance.now() - startedPerfRef.current));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running]);

  const startOrResume = () => {
    startedPerfRef.current = performance.now();
    setRunning(true);
  };
  const pause = () => {
    baseElapsedRef.current += performance.now() - startedPerfRef.current;
    setElapsedMs(baseElapsedRef.current);
    setRunning(false);
  };
  const reset = () => {
    setRunning(false);
    baseElapsedRef.current = 0;
    setElapsedMs(0);
    setLaps([]);
  };
  const recordLap = () => {
    const current = running ? baseElapsedRef.current + (performance.now() - startedPerfRef.current) : elapsedMs;
    const prevTotal = laps[0]?.totalMs || 0;
    setLaps((p) => [{num: p.length + 1, splitMs: current - prevTotal, totalMs: current}, ...p]);
  };

  const lapText = laps.map((l) => `Lap ${l.num}: Split ${formatStopwatchMs(l.splitMs)} | Total ${formatStopwatchMs(l.totalMs)}`).join('\n');

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={lapText || formatStopwatchMs(elapsedMs)}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 text-center">
        <div className="text-4xl sm:text-5xl font-mono font-bold tabular-nums text-slate-900 dark:text-white">
          {formatStopwatchMs(elapsedMs)}
        </div>
        <div className="flex flex-wrap justify-center gap-2 text-xs">
          {!running ? (
            <button type="button" onClick={startOrResume} className="px-5 py-2.5 rounded-lg bg-blue-600 text-white font-semibold">
              {elapsedMs > 0 ? 'Resume' : 'Start'}
            </button>
          ) : (
            <button type="button" onClick={pause} className="px-5 py-2.5 rounded-lg bg-amber-600 text-white font-semibold">Pause</button>
          )}
          <button type="button" onClick={recordLap} disabled={elapsedMs === 0 && !running} className="px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">
            Record Lap
          </button>
          <button type="button" onClick={reset} className="px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">
            Reset
          </button>
        </div>
        {laps.length > 0 && (
          <div className="max-h-60 overflow-y-auto text-left font-mono text-xs divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800 pt-2">
            {laps.map((l) => (
              <div key={l.num} className="py-2 flex justify-between">
                <span>Lap #{l.num}</span>
                <span>Split: <strong>{formatStopwatchMs(l.splitMs)}</strong></span>
                <span>Total: <strong>{formatStopwatchMs(l.totalMs)}</strong></span>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 310. Multi-Stopwatch
interface MultiSwSession {
  id: string;
  name: string;
  running: boolean;
  baseMs: number;
  startedAtPerf: number;
  laps: string[];
}

const MultiStopwatchTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sessions, setSessions] = useState<MultiSwSession[]>([
    {id: 'sw-1', name: 'Runner A', running: false, baseMs: 0, startedAtPerf: 0, laps: []},
    {id: 'sw-2', name: 'Runner B', running: false, baseMs: 0, startedAtPerf: 0, laps: []},
  ]);
  const [nowPerf, setNowPerf] = useState(() => performance.now());

  useEffect(() => {
    if (!sessions.some((s) => s.running)) return;
    let raf = 0;
    const step = () => {
      setNowPerf(performance.now());
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [sessions]);

  const getMs = (s: MultiSwSession) => (s.running ? s.baseMs + (nowPerf - s.startedAtPerf) : s.baseMs);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <button
          type="button"
          onClick={() =>
            setSessions((p) => [
              ...p,
              {id: makeLocalId('sw'), name: `Session ${p.length + 1}`, running: false, baseMs: 0, startedAtPerf: 0, laps: []},
            ])
          }
          className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold"
        >
          Add Stopwatch
        </button>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {sessions.map((s) => (
            <div key={s.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <input
                  value={s.name}
                  onChange={(e) => setSessions((p) => p.map((x) => (x.id === s.id ? {...x, name: e.target.value} : x)))}
                  className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
                />
                {sessions.length > 1 && (
                  <button type="button" onClick={() => setSessions((p) => p.filter((x) => x.id !== s.id))} className="text-rose-600">Remove</button>
                )}
              </div>
              <div className="text-2xl font-mono font-bold tabular-nums">{formatStopwatchMs(getMs(s))}</div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const t = performance.now();
                    setSessions((p) =>
                      p.map((x) =>
                        x.id === s.id
                          ? x.running
                            ? {...x, running: false, baseMs: x.baseMs + (t - x.startedAtPerf)}
                            : {...x, running: true, startedAtPerf: t}
                          : x
                      )
                    );
                  }}
                  className={`px-3 py-1.5 rounded font-semibold text-white ${s.running ? 'bg-amber-600' : 'bg-blue-600'}`}
                >
                  {s.running ? 'Pause' : s.baseMs > 0 ? 'Resume' : 'Start'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ms = s.running ? s.baseMs + (performance.now() - s.startedAtPerf) : s.baseMs;
                    setSessions((p) => p.map((x) => (x.id === s.id ? {...x, laps: [formatStopwatchMs(ms), ...x.laps]} : x)));
                  }}
                  className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  Lap
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSessions((p) => p.map((x) => (x.id === s.id ? {...x, running: false, baseMs: 0, laps: []} : x)))
                  }
                  className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  Reset
                </button>
              </div>
              {s.laps.length > 0 && (
                <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                  Laps: {s.laps.slice(0, 6).join(', ')}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 311. Interval Timer
const IntervalTimerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [prepSec, setPrepSec] = useState(5);
  const [workSec, setWorkSec] = useState(30);
  const [restSec, setRestSec] = useState(15);
  const [rounds, setRounds] = useState(4);
  const [phase, setPhase] = useState<'idle' | 'prep' | 'work' | 'rest' | 'done'>('idle');
  const [roundIdx, setRoundIdx] = useState(1);
  const [remainingSec, setRemainingSec] = useState(30);
  const [paused, setPaused] = useState(false);

  const advancePhase = () => {
    playShortBeep();
    if (phase === 'prep') {
      setPhase('work');
      setRemainingSec(workSec);
    } else if (phase === 'work') {
      if (roundIdx < rounds && restSec > 0) {
        setPhase('rest');
        setRemainingSec(restSec);
      } else if (roundIdx < rounds) {
        setRoundIdx((r) => r + 1);
        setPhase('work');
        setRemainingSec(workSec);
      } else {
        setPhase('done');
        setRemainingSec(0);
      }
    } else if (phase === 'rest') {
      setRoundIdx((r) => r + 1);
      setPhase('work');
      setRemainingSec(workSec);
    }
  };

  useEffect(() => {
    if (phase === 'idle' || phase === 'done' || paused) return;
    const id = setInterval(() => {
      setRemainingSec((r) => {
        if (r <= 1) {
          advancePhase();
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  });

  const start = () => {
    setRoundIdx(1);
    setPaused(false);
    if (prepSec > 0) {
      setPhase('prep');
      setRemainingSec(prepSec);
    } else {
      setPhase('work');
      setRemainingSec(workSec);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div><label>Prep (sec)</label><input type="number" min={0} value={prepSec} onChange={(e) => setPrepSec(Math.max(0, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Work (sec)</label><input type="number" min={1} value={workSec} onChange={(e) => setWorkSec(Math.max(1, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Rest (sec)</label><input type="number" min={0} value={restSec} onChange={(e) => setRestSec(Math.max(0, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Rounds</label><input type="number" min={1} value={rounds} onChange={(e) => setRounds(Math.max(1, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        </div>
        <div className="text-center py-4 space-y-2 border-y border-slate-200 dark:border-slate-800">
          <div className="uppercase font-bold tracking-wider text-slate-500">
            {phase === 'idle' ? 'Ready' : phase === 'done' ? 'Workout Complete' : `${phase} · Round ${roundIdx} / ${rounds}`}
          </div>
          <div className="text-5xl font-mono font-bold tabular-nums">{remainingSec}s</div>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {phase === 'idle' || phase === 'done' ? (
            <button type="button" onClick={start} className="px-5 py-2 rounded-lg bg-blue-600 text-white font-semibold">Start</button>
          ) : (
            <>
              <button type="button" onClick={() => setPaused((p) => !p)} className="px-4 py-2 rounded-lg bg-amber-600 text-white font-semibold">
                {paused ? 'Resume' : 'Pause'}
              </button>
              <button type="button" onClick={advancePhase} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">
                Skip Interval
              </button>
              <button type="button" onClick={() => { setPhase('idle'); setPaused(false); setRemainingSec(workSec); }} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">
                Stop
              </button>
            </>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// 312. Pomodoro Timer
const PomodoroTimerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [focusMin, setFocusMin] = useState(25);
  const [shortMin, setShortMin] = useState(5);
  const [longMin, setLongMin] = useState(15);
  const [cyclesBeforeLong, setCyclesBeforeLong] = useState(4);
  const [mode, setMode] = useState<'focus' | 'short' | 'long'>('focus');
  const [running, setRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [completedCount, setCompletedCount] = useState(0);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          playShortBeep(880, 220);
          if (mode === 'focus') {
            const nextCount = completedCount + 1;
            setCompletedCount(nextCount);
            const nextMode = nextCount % cyclesBeforeLong === 0 ? 'long' : 'short';
            setMode(nextMode);
            return (nextMode === 'long' ? longMin : shortMin) * 60;
          } else {
            setMode('focus');
            return focusMin * 60;
          }
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, mode, completedCount, cyclesBeforeLong, focusMin, shortMin, longMin]);

  const switchMode = (m: 'focus' | 'short' | 'long') => {
    setRunning(false);
    setMode(m);
    setSecondsLeft((m === 'focus' ? focusMin : m === 'short' ? shortMin : longMin) * 60);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div><label>Focus (min)</label><input type="number" min={1} value={focusMin} onChange={(e) => { const v = Math.max(1, Number(e.target.value)); setFocusMin(v); if (!running && mode === 'focus') setSecondsLeft(v * 60); }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Short Break</label><input type="number" min={1} value={shortMin} onChange={(e) => { const v = Math.max(1, Number(e.target.value)); setShortMin(v); if (!running && mode === 'short') setSecondsLeft(v * 60); }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Long Break</label><input type="number" min={1} value={longMin} onChange={(e) => { const v = Math.max(1, Number(e.target.value)); setLongMin(v); if (!running && mode === 'long') setSecondsLeft(v * 60); }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Long Break Every</label><input type="number" min={2} value={cyclesBeforeLong} onChange={(e) => setCyclesBeforeLong(Math.max(2, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        </div>
        <div className="flex justify-center gap-2">
          {(['focus', 'short', 'long'] as const).map((m) => (
            <button key={m} type="button" onClick={() => switchMode(m)} className={`px-3 py-1.5 rounded-lg border font-semibold capitalize ${mode === m ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>
              {m === 'short' ? 'Short Break' : m === 'long' ? 'Long Break' : 'Focus'}
            </button>
          ))}
        </div>
        <div className="text-center text-5xl font-mono font-bold tabular-nums py-2">
          {String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:{String(secondsLeft % 60).padStart(2, '0')}
        </div>
        <div className="flex justify-center gap-2">
          <button type="button" onClick={() => setRunning((r) => !r)} className="px-5 py-2 rounded-lg bg-blue-600 text-white font-semibold">{running ? 'Pause' : 'Start'}</button>
          <button type="button" onClick={() => switchMode(mode)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">Reset</button>
        </div>
        <div className="text-center font-mono text-slate-500">Completed focus sessions this run: <strong>{completedCount}</strong></div>
      </div>
    </ToolShell>
  );
};

// 313. Alarm Scheduler
interface SavedAlarm {
  id: string;
  kind: 'b4_alarm';
  label: string;
  date: string;
  time: string;
  repeat: 'once' | 'daily' | 'weekdays';
  enabled: boolean;
  lastFiredMinute?: string;
}

const AlarmSchedulerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [label, setLabel] = useState('Morning Standup');
  const [date, setDate] = useState(todayYmdLocal());
  const [time, setTime] = useState('09:00');
  const [repeat, setRepeat] = useState<SavedAlarm['repeat']>('once');
  const [alarms, setAlarms] = useState<SavedAlarm[]>([]);
  const [permState, setPermState] = useState<string>(() => (typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'));

  useEffect(() => {
    dbGetAll<SavedAlarm & {kind?: string}>('toolState').then((all) => setAlarms(all.filter((x) => x.kind === 'b4_alarm')));
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const curYmd = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
      const curHm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
      const minuteKey = `${curYmd}T${curHm}`;
      const dow = now.getDay();

      setAlarms((prev) =>
        prev.map((a) => {
          if (!a.enabled || a.lastFiredMinute === minuteKey || a.time !== curHm) return a;
          const dateMatch = a.repeat === 'daily' || (a.repeat === 'weekdays' && dow >= 1 && dow <= 5) || a.date === curYmd;
          if (!dateMatch) return a;
          playShortBeep(920, 350);
          showToast(`Alarm: ${a.label}`, 'info');
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            new Notification(`Alarm: ${a.label}`, {body: `${a.date} ${a.time}`});
          }
          const updated = {...a, lastFiredMinute: minuteKey};
          dbPut('toolState', updated).catch(() => {});
          return updated;
        })
      );
    }, 5000);
    return () => clearInterval(id);
  }, [showToast]);

  const requestNotif = async () => {
    if (typeof Notification === 'undefined') {
      setPermState('unsupported');
      return;
    }
    const res = await Notification.requestPermission();
    setPermState(res);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 leading-relaxed">
          <strong>Browser Alarm Limitation:</strong> Web alarms fire only while the browser or PWA process remains active. They are <strong>not</strong> guaranteed OS background alarms when the browser is closed or suspended; native Android AlarmManager requires a native app. You can also export an <code>.ics</code> event to your system calendar.
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono">Notification Permission: <strong>{permState}</strong></span>
            {typeof Notification !== 'undefined' && permState !== 'granted' && (
              <button type="button" onClick={requestNotif} className="px-3 py-1.5 rounded-lg border border-blue-600 text-blue-600 dark:text-blue-400 font-semibold">
                Allow Browser Notifications
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Alarm label" className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={repeat} onChange={(e) => setRepeat(e.target.value as SavedAlarm['repeat'])} className="h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="once">Once</option>
              <option value="daily">Daily (while open)</option>
              <option value="weekdays">Weekdays (while open)</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={async () => {
                if (!label.trim()) return;
                const rec: SavedAlarm = {id: makeLocalId('alm'), kind: 'b4_alarm', label: label.trim(), date, time, repeat, enabled: true};
                await dbPut('toolState', rec);
                setAlarms((p) => [rec, ...p]);
              }}
              className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold"
            >
              Add Alarm
            </button>
            <button type="button" onClick={() => downloadSimpleIcs(label || 'Alarm', date, time)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">
              Export .ICS for Native Calendar
            </button>
          </div>
        </div>

        {alarms.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
            {alarms.map((a) => (
              <div key={a.id} className="p-3.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold">{a.label}</div>
                  <div className="font-mono text-slate-500">{a.date} · {a.time} · {a.repeat}</div>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={async () => {
                      const next = {...a, enabled: !a.enabled};
                      await dbPut('toolState', next);
                      setAlarms((p) => p.map((x) => (x.id === next.id ? next : x)));
                    }}
                    className={`px-3 py-1 rounded font-semibold ${a.enabled ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-800'}`}
                  >
                    {a.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', a.id); setAlarms((p) => p.filter((x) => x.id !== a.id)); }} className="text-rose-600">
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 314. Reminder Scheduler
interface SavedReminder {
  id: string;
  kind: 'b4_reminder';
  title: string;
  description: string;
  date: string;
  time: string;
  repeat: 'none' | 'daily' | 'weekly' | 'monthly';
  completed: boolean;
}

const ReminderSchedulerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(todayYmdLocal());
  const [time, setTime] = useState('14:00');
  const [repeat, setRepeat] = useState<SavedReminder['repeat']>('none');
  const [items, setItems] = useState<SavedReminder[]>([]);

  useEffect(() => {
    dbGetAll<SavedReminder & {kind?: string}>('toolState').then((all) => setItems(all.filter((x) => x.kind === 'b4_reminder')));
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Reminder title" className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (optional)" className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={repeat} onChange={(e) => setRepeat(e.target.value as SavedReminder['repeat'])} className="h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="none">No repeat</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>
          <button
            type="button"
            onClick={async () => {
              if (!title.trim()) return;
              const rec: SavedReminder = {id: makeLocalId('rem'), kind: 'b4_reminder', title: title.trim(), description: description.trim(), date, time, repeat, completed: false};
              await dbPut('toolState', rec);
              setItems((p) => [rec, ...p]);
              setTitle('');
              setDescription('');
            }}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold"
          >
            Add Reminder
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {items.length === 0 ? (
            <div className="p-4 text-slate-500">No reminders saved yet.</div>
          ) : (
            items.map((r) => (
              <div key={r.id} className="p-3.5 flex items-center justify-between gap-2">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={r.completed}
                    onChange={async () => {
                      const next = {...r, completed: !r.completed};
                      await dbPut('toolState', next);
                      setItems((p) => p.map((x) => (x.id === next.id ? next : x)));
                    }}
                  />
                  <div className={r.completed ? 'line-through text-slate-400' : ''}>
                    <div className="font-bold">{r.title}</div>
                    {r.description && <div className="text-slate-500">{r.description}</div>}
                    <div className="font-mono text-[11px] text-slate-500">{r.date} {r.time} · Repeat: {r.repeat}</div>
                  </div>
                </label>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => downloadSimpleIcs(r.title, r.date, r.time, r.description)} className="text-blue-600 hover:underline">.ICS</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', r.id); setItems((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Delete</button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// 315. Birthday Reminder Manager
interface SavedBirthday {
  id: string;
  kind: 'b4_birthday';
  name: string;
  birthDate: string;
  notifyEnabled: boolean;
}

const BirthdayManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [name, setName] = useState('');
  const [birthDate, setBirthDate] = useState('1995-08-20');
  const [notifyEnabled, setNotifyEnabled] = useState(false);
  const [list, setList] = useState<SavedBirthday[]>([]);
  const today = todayYmdLocal();

  useEffect(() => {
    dbGetAll<SavedBirthday & {kind?: string}>('toolState').then((all) => setList(all.filter((x) => x.kind === 'b4_birthday')));
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400">
          Privacy Guarantee: Birthday entries stay exclusively in your browser's local IndexedDB storage and are never uploaded externally.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Person's name" className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <label className="inline-flex items-center gap-2 px-2 cursor-pointer">
              <input type="checkbox" checked={notifyEnabled} onChange={(e) => setNotifyEnabled(e.target.checked)} />
              Optional browser reminder flag
            </label>
          </div>
          <button
            type="button"
            onClick={async () => {
              if (!name.trim()) return;
              const rec: SavedBirthday = {id: makeLocalId('bday'), kind: 'b4_birthday', name: name.trim(), birthDate, notifyEnabled};
              await dbPut('toolState', rec);
              setList((p) => [rec, ...p]);
              setName('');
            }}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold"
          >
            Add Birthday Entry
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {list.length === 0 ? (
            <div className="p-4 text-slate-500">No birthday entries saved yet.</div>
          ) : (
            list.map((b) => {
              const info = calcAgeFromDob(b.birthDate, today);
              return (
                <div key={b.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm">{b.name}</div>
                    <div className="font-mono text-slate-500">DOB: {b.birthDate} {info.ok ? `· Next: ${info.nextBirthday}` : ''}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    {info.ok && (
                      <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                        {info.daysUntilNextBirthday === 0 ? 'Today!' : `${info.daysUntilNextBirthday} days left`}
                      </span>
                    )}
                    <button type="button" onClick={async () => { await dbDelete('toolState', b.id); setList((p) => p.filter((x) => x.id !== b.id)); }} className="text-rose-600">Remove</button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// 316. Leap Year Checker
const LeapYearTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [year, setYear] = useState(2024);
  const valid = Number.isInteger(year) && year >= 1 && year <= 9999;
  const info = valid ? isLeapYear(year) : null;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={info ? `${year}: ${info.isLeap ? 'Leap Year' : 'Common Year'} (${info.febDays} days in Feb)` : undefined}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div>
          <label className="font-semibold">Gregorian Year (1–9999)</label>
          <input type="number" min={1} max={9999} value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-48 block h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>
        {info ? (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2">
            <div className={`text-lg font-bold ${info.isLeap ? 'text-emerald-600' : 'text-slate-800 dark:text-slate-100'}`}>
              {year}: {info.isLeap ? 'Leap Year' : 'Common (Non-Leap) Year'}
            </div>
            <div>Days in February: <strong className="font-mono">{info.febDays} days</strong> · Total days in {year}: <strong className="font-mono">{info.isLeap ? 366 : 365}</strong></div>
            <div className="text-slate-600 dark:text-slate-400">{info.explanation}</div>
          </div>
        ) : (
          <p className="text-rose-600">Enter an integer year between 1 and 9999.</p>
        )}
      </div>
    </ToolShell>
  );
};

// 317. Day of Week Calculator
const DayOfWeekTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dateYmd, setDateYmd] = useState(todayYmdLocal());
  const info = useMemo(() => getDayOfWeekInfo(dateYmd), [dateYmd]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={info.ok ? `${dateYmd} is ${info.weekday}` : undefined}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div>
          <label className="font-semibold">Select Date</label>
          <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-56 block h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>
        {info.ok ? (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 sm:col-span-2">Weekday: <strong className="text-blue-600 dark:text-blue-400 text-base">{info.weekday}</strong> ({info.shortWeekday})</div>
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">ISO Weekday: <strong>{info.isoWeekday}</strong> / 7</div>
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">Day of Year: <strong>#{info.dayOfYear}</strong> · Q{info.quarter}</div>
          </div>
        ) : (
          <p className="text-rose-600">{info.error}</p>
        )}
      </div>
    </ToolShell>
  );
};

// 318. Week Number Calculator
const WeekNumberTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dateYmd, setDateYmd] = useState(todayYmdLocal());
  const [customStart, setCustomStart] = useState(6); // Saturday example
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const info = useMemo(() => getWeekNumberInfo(dateYmd, customStart), [dateYmd, customStart]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={info.ok ? `ISO Week ${info.isoYear}-W${String(info.isoWeek).padStart(2, '0')} | Sunday-Start Week ${info.sundayStartWeek}` : undefined}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className="font-semibold">Date</label><input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div>
            <label className="font-semibold">Custom Week-Start Day</label>
            <select value={customStart} onChange={(e) => setCustomStart(Number(e.target.value))} className="w-full h-10 px-2 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {dayNames.map((n, i) => <option key={n} value={i}>{n}</option>)}
            </select>
          </div>
        </div>
        {info.ok ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">ISO 8601 Week: <strong className="text-blue-600 dark:text-blue-400">{info.isoYear}-W{String(info.isoWeek).padStart(2, '0')}</strong></div>
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">Sunday-Start Week: <strong>Week {info.sundayStartWeek}</strong></div>
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">{dayNames[customStart]}-Start Week: <strong>Week {info.customStartWeek}</strong></div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 leading-relaxed">
              <strong>Convention Differences:</strong> ISO 8601 starts weeks on Monday and defines Week 1 as the week containing the year's first Thursday (Jan 4), so early January or late December dates can belong to the adjacent ISO week-year. Sunday-start and custom calendars begin Week 1 on January 1 and increment on each selected start weekday.
            </div>
          </div>
        ) : (
          <p className="text-rose-600">{info.error}</p>
        )}
      </div>
    </ToolShell>
  );
};

// 319. Calendar Generator
const CalendarGeneratorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [scope, setScope] = useState<'month' | 'year'>('month');
  const [year, setYear] = useState(new Date().getFullYear());
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [weekStart, setWeekStart] = useState<0 | 1>(0);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [editingDate, setEditingDate] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const headers = weekStart === 0 ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const monthsToShow = scope === 'month' ? [month] : Array.from({length: 12}, (_, i) => i + 1);

  const exportCalendarPng = () => {
    const c = document.createElement('canvas');
    c.width = 960;
    c.height = scope === 'month' ? 620 : 1280;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(scope === 'month' ? `${monthNames[month - 1]} ${year}` : `Calendar ${year}`, 36, 48);

    const cols = scope === 'month' ? 1 : 3;
    const boxW = scope === 'month' ? 888 : 284;
    const boxH = scope === 'month' ? 520 : 280;

    monthsToShow.forEach((mNum, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x0 = 36 + col * (boxW + 18);
      const y0 = 76 + row * (boxH + 20);
      ctx.fillStyle = '#1e293b';
      ctx.font = scope === 'month' ? 'bold 16px sans-serif' : 'bold 14px sans-serif';
      ctx.fillText(monthNames[mNum - 1], x0, y0 + 18);
      const cellW = boxW / 7;
      headers.forEach((h, hi) => {
        ctx.fillStyle = '#64748b';
        ctx.font = scope === 'month' ? 'bold 13px sans-serif' : 'bold 10px sans-serif';
        ctx.fillText(h, x0 + hi * cellW + 6, y0 + 40);
      });
      const grid = generateMonthCalendarGrid(year, mNum, weekStart);
      const rowH = (boxH - 50) / grid.length;
      grid.forEach((wk, wi) => {
        wk.forEach((dayNum, di) => {
          const cx = x0 + di * cellW;
          const cy = y0 + 50 + wi * rowH;
          ctx.strokeStyle = '#cbd5e1';
          ctx.strokeRect(cx, cy, cellW, rowH);
          if (dayNum !== null) {
            ctx.fillStyle = '#0f172a';
            ctx.font = scope === 'month' ? 'bold 14px monospace' : '11px monospace';
            ctx.fillText(String(dayNum), cx + 6, cy + 18);
            const ymd = `${year}-${String(mNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
            if (notes[ymd] && scope === 'month') {
              ctx.fillStyle = '#2563eb';
              ctx.font = '11px sans-serif';
              ctx.fillText(notes[ymd].slice(0, 14), cx + 6, cy + 36);
            }
          }
        });
      });
    });

    c.toBlob((blob) => {
      if (blob) downloadBlob(blob, `calendar-${year}${scope === 'month' ? `-${month}` : ''}.png`);
    }, 'image/png');
  };

  const exportCalendarPdf = async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const page = doc.addPage([612, 792]);
    page.drawText(scope === 'month' ? `${monthNames[month - 1]} ${year}` : `Year Calendar ${year}`, {x: 40, y: 748, size: 18, font: bold, color: rgb(0.08, 0.1, 0.16)});

    const cols = scope === 'month' ? 1 : 3;
    const blockW = scope === 'month' ? 532 : 170;
    const blockH = scope === 'month' ? 640 : 165;

    monthsToShow.forEach((mNum, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x0 = 40 + col * (blockW + 11);
      const yTop = 720 - row * (blockH + 12);
      page.drawText(monthNames[mNum - 1], {x: x0, y: yTop, size: scope === 'month' ? 13 : 10, font: bold});
      const cw = blockW / 7;
      headers.forEach((h, hi) => page.drawText(h, {x: x0 + hi * cw + 2, y: yTop - 16, size: scope === 'month' ? 9 : 7, font: bold, color: rgb(0.35, 0.4, 0.5)}));
      const grid = generateMonthCalendarGrid(year, mNum, weekStart);
      const rh = scope === 'month' ? 90 : 20;
      grid.forEach((wk, wi) => {
        wk.forEach((dNum, di) => {
          const cx = x0 + di * cw;
          const cy = yTop - 32 - wi * rh;
          page.drawRectangle({x: cx, y: cy - rh + 12, width: cw, height: rh, borderColor: rgb(0.82, 0.85, 0.9), borderWidth: 0.6});
          if (dNum !== null) {
            page.drawText(String(dNum), {x: cx + 4, y: cy - 2, size: scope === 'month' ? 10 : 7, font});
            const ymd = `${year}-${String(mNum).padStart(2, '0')}-${String(dNum).padStart(2, '0')}`;
            if (notes[ymd] && scope === 'month') {
              page.drawText(notes[ymd].slice(0, 13), {x: cx + 4, y: cy - 16, size: 7.5, font, color: rgb(0.15, 0.35, 0.85)});
            }
          }
        });
      });
    });

    const bytes = await doc.save();
    const arr = new Uint8Array(bytes.length);
    arr.set(bytes);
    downloadBlob(new Blob([arr.buffer], {type: 'application/pdf'}), `calendar-${year}${scope === 'month' ? `-${month}` : ''}.pdf`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-end gap-3">
          <div>
            <label className="font-semibold">View</label>
            <select value={scope} onChange={(e) => setScope(e.target.value as 'month' | 'year')} className="block h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="month">Monthly</option>
              <option value="year">Full Year</option>
            </select>
          </div>
          <div>
            <label className="font-semibold">Year</label>
            <input type="number" min={1900} max={2100} value={year} onChange={(e) => setYear(Number(e.target.value) || 2026)} className="w-24 block h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          {scope === 'month' && (
            <div>
              <label className="font-semibold">Month</label>
              <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="block h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {monthNames.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
              </select>
            </div>
          )}
          <div>
            <label className="font-semibold">Week Start</label>
            <select value={weekStart} onChange={(e) => setWeekStart(Number(e.target.value) as 0 | 1)} className="block h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value={0}>Sunday</option>
              <option value={1}>Monday</option>
            </select>
          </div>
          <button type="button" onClick={exportCalendarPng} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Download PNG</button>
          <button type="button" onClick={exportCalendarPdf} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">Export PDF</button>
        </div>

        {editingDate && (
          <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-3 flex flex-wrap items-center gap-2">
            <span className="font-mono font-bold">Note for {editingDate}:</span>
            <input value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} placeholder="Optional event note" className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={() => { setNotes((p) => ({...p, [editingDate]: noteDraft.trim()})); setEditingDate(null); }} className="px-3 py-1 rounded bg-blue-600 text-white font-semibold">Save Note</button>
            <button type="button" onClick={() => setEditingDate(null)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Cancel</button>
          </div>
        )}

        <div className={`grid gap-4 ${scope === 'month' ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-3'}`}>
          {monthsToShow.map((mNum) => {
            const grid = generateMonthCalendarGrid(year, mNum, weekStart);
            return (
              <div key={mNum} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <div className="font-bold text-sm">{monthNames[mNum - 1]} {year}</div>
                <div className="grid grid-cols-7 gap-1 text-center font-mono text-[11px] font-semibold text-slate-500">
                  {headers.map((h) => <div key={h}>{h}</div>)}
                </div>
                <div className="grid grid-cols-7 gap-1 font-mono">
                  {grid.flat().map((dNum, idx) => {
                    const ymd = dNum ? `${year}-${String(mNum).padStart(2, '0')}-${String(dNum).padStart(2, '0')}` : '';
                    return dNum ? (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => { setEditingDate(ymd); setNoteDraft(notes[ymd] || ''); }}
                        className={`rounded border border-slate-200 dark:border-slate-800 p-1.5 text-left hover:border-blue-500 ${scope === 'month' ? 'min-h-[58px]' : 'min-h-[34px] text-center'}`}
                      >
                        <div className="font-bold">{dNum}</div>
                        {notes[ymd] && <div className="text-[10px] text-blue-600 dark:text-blue-400 truncate">{notes[ymd]}</div>}
                      </button>
                    ) : (
                      <div key={idx} className="min-h-[34px]" />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// 320. Date Format Converter
const DateFormatConverterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [input, setInput] = useState('04/07/2026');
  const [inFmt, setInFmt] = useState<DateFormatChoice>('AUTO');
  const [outFmt, setOutFmt] = useState<'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'DD-MM-YYYY' | 'ISO8601' | 'LONG'>('YYYY-MM-DD');

  const res = useMemo(() => convertDateFormat(input, inFmt, outFmt), [input, inFmt, outFmt]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.ok ? res.formatted : undefined}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="font-semibold">Date Input</label>
            <input value={input} onChange={(e) => setInput(e.target.value)} className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div>
            <label className="font-semibold">Input Interpretation</label>
            <select value={inFmt} onChange={(e) => setInFmt(e.target.value as DateFormatChoice)} className="w-full h-10 px-2 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="AUTO">Auto (blocks ambiguous dates)</option>
              <option value="DD/MM/YYYY">DD/MM/YYYY</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              <option value="DD-MM-YYYY">DD-MM-YYYY</option>
              <option value="ISO8601">ISO 8601</option>
            </select>
          </div>
          <div>
            <label className="font-semibold">Target Format</label>
            <select value={outFmt} onChange={(e) => setOutFmt(e.target.value as typeof outFmt)} className="w-full h-10 px-2 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              <option value="DD/MM/YYYY">DD/MM/YYYY</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY</option>
              <option value="DD-MM-YYYY">DD-MM-YYYY</option>
              <option value="ISO8601">ISO 8601 (UTC)</option>
              <option value="LONG">Long Human Date</option>
            </select>
          </div>
        </div>
        {res.ok ? (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
            <div className="text-lg font-bold text-blue-600 dark:text-blue-400">{res.formatted}</div>
            <div>Normalized ISO Calendar Date: <strong>{res.normalizedYmd}</strong></div>
          </div>
        ) : (
          <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 space-y-2">
            <div>{res.error}</div>
            {res.ambiguous && (
              <div className="flex gap-2">
                <button type="button" onClick={() => setInFmt('DD/MM/YYYY')} className="px-3 py-1 rounded bg-blue-600 text-white font-semibold">Interpret as DD/MM/YYYY</button>
                <button type="button" onClick={() => setInFmt('MM/DD/YYYY')} className="px-3 py-1 rounded bg-slate-800 text-white font-semibold">Interpret as MM/DD/YYYY</button>
              </div>
            )}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 321. Unix Timestamp Date Tool
const UnixTimestampTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const allZones = useMemo(() => getSupportedTimezones(), []);
  const [rawTs, setRawTs] = useState(() => String(Math.floor(Date.now() / 1000)));
  const [unit, setUnit] = useState<'auto' | 'seconds' | 'milliseconds'>('auto');
  const [tz, setTz] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  const [revDate, setRevDate] = useState(() => new Date().toISOString().slice(0, 16));

  const res = useMemo(() => convertUnixTimestamp(rawTs, unit, tz), [rawTs, unit, tz]);
  const revMs = Date.parse(revDate);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.ok ? res.iso : undefined}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={rawTs} onChange={(e) => setRawTs(e.target.value)} placeholder="Unix seconds or ms" className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={unit} onChange={(e) => setUnit(e.target.value as typeof unit)} className="h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="auto">Auto-detect (sec vs ms)</option>
              <option value="seconds">Seconds</option>
              <option value="milliseconds">Milliseconds</option>
            </select>
            <select value={tz} onChange={(e) => setTz(e.target.value)} className="h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {allZones.map((z) => <option key={z} value={z}>{z}</option>)}
            </select>
          </div>
          <button type="button" onClick={() => setRawTs(String(Math.floor(Date.now() / 1000)))} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold">
            Use Current Epoch
          </button>
          {res.ok ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Detected Unit: <strong>{res.detectedUnit}</strong> ({res.seconds}s / {res.milliseconds}ms)</div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">ISO 8601: <strong>{res.iso}</strong></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">UTC Date: <strong>{res.utc}</strong></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Local ({tz}): <strong>{res.local}</strong></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 sm:col-span-2">Human-Readable: <strong>{res.human}</strong></div>
            </div>
          ) : (
            <p className="text-rose-600">{res.error}</p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold">Date/Time to Unix Timestamp</div>
          <div className="flex flex-wrap items-center gap-3">
            <input type="datetime-local" value={revDate} onChange={(e) => setRevDate(e.target.value)} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            {!Number.isNaN(revMs) && (
              <span className="font-mono">Seconds: <strong>{Math.floor(revMs / 1000)}</strong> · Milliseconds: <strong>{revMs}</strong></span>
            )}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// 322. Time Duration Calculator
const TimeDurationCalcTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<Array<{id: string; sign: 1 | -1; hours: number; minutes: number; seconds: number}>>([
    {id: 'd1', sign: 1, hours: 2, minutes: 45, seconds: 30},
    {id: 'd2', sign: 1, hours: 1, minutes: 30, seconds: 45},
  ]);

  const res = useMemo(() => sumTimeDurations(rows), [rows]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.formattedHms}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="space-y-2">
          {rows.map((r, idx) => (
            <div key={r.id} className="grid grid-cols-5 gap-2 items-center font-mono">
              <select value={r.sign} onChange={(e) => setRows((p) => p.map((x) => (x.id === r.id ? {...x, sign: Number(e.target.value) as 1 | -1} : x)))} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value={1}>+ Add</option>
                <option value={-1}>− Subtract</option>
              </select>
              <input type="number" min={0} value={r.hours} onChange={(e) => setRows((p) => p.map((x) => (x.id === r.id ? {...x, hours: Number(e.target.value)} : x)))} placeholder="Hours" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" min={0} value={r.minutes} onChange={(e) => setRows((p) => p.map((x) => (x.id === r.id ? {...x, minutes: Number(e.target.value)} : x)))} placeholder="Min" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" min={0} value={r.seconds} onChange={(e) => setRows((p) => p.map((x) => (x.id === r.id ? {...x, seconds: Number(e.target.value)} : x)))} placeholder="Sec" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              {rows.length > 1 ? (
                <button type="button" onClick={() => setRows((p) => p.filter((x) => x.id !== r.id))} className="text-rose-600">Remove</button>
              ) : <span className="text-slate-400">#{idx + 1}</span>}
            </div>
          ))}
        </div>
        <button type="button" onClick={() => setRows((p) => [...p, {id: makeLocalId('dur'), sign: 1, hours: 0, minutes: 0, seconds: 0}])} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">
          Add Duration Row
        </button>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
          <div className="text-xl font-bold text-blue-600 dark:text-blue-400">{res.formattedHms}</div>
          <div>Normalized: <strong>{res.negative ? '-' : ''}{res.days}d {res.hours}h {res.minutes}m {res.seconds}s</strong> · Total seconds: <strong>{res.totalSeconds.toLocaleString()}s</strong></div>
        </div>
      </div>
    </ToolShell>
  );
};

// 323. Work Shift Calculator
const WorkShiftCalcTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [shifts, setShifts] = useState<Array<ShiftItemInput & {id: string}>>([
    {id: 'sh1', label: 'Day Shift', startTime: '09:00', endTime: '17:30', breakMinutes: 30},
    {id: 'sh2', label: 'Night Shift', startTime: '22:00', endTime: '06:30', breakMinutes: 45},
  ]);

  const res = useMemo(() => calcWorkShifts(shifts), [shifts]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.ok ? `Total working time: ${res.totalFormatted} (${res.totalDecimalHours} hrs)` : undefined}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="space-y-2">
          {shifts.map((s) => (
            <div key={s.id} className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-center font-mono">
              <input value={s.label} onChange={(e) => setShifts((p) => p.map((x) => (x.id === s.id ? {...x, label: e.target.value} : x)))} placeholder="Label" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-sans" />
              <input type="time" value={s.startTime} onChange={(e) => setShifts((p) => p.map((x) => (x.id === s.id ? {...x, startTime: e.target.value} : x)))} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="time" value={s.endTime} onChange={(e) => setShifts((p) => p.map((x) => (x.id === s.id ? {...x, endTime: e.target.value} : x)))} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" min={0} value={s.breakMinutes} onChange={(e) => setShifts((p) => p.map((x) => (x.id === s.id ? {...x, breakMinutes: Number(e.target.value)} : x)))} placeholder="Break min" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              {shifts.length > 1 ? (
                <button type="button" onClick={() => setShifts((p) => p.filter((x) => x.id !== s.id))} className="text-rose-600 font-sans">Remove</button>
              ) : <span />}
            </div>
          ))}
        </div>
        <button type="button" onClick={() => setShifts((p) => [...p, {id: makeLocalId('sh'), label: `Shift ${p.length + 1}`, startTime: '09:00', endTime: '17:00', breakMinutes: 30}])} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">
          Add Shift
        </button>

        {res.ok ? (
          <div className="space-y-2">
            <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
              {res.rows.map((r, i) => (
                <div key={i} className="p-3 flex flex-wrap justify-between gap-2 font-mono">
                  <span><strong>{r.label}</strong> {r.isOvernight ? '(Overnight +1d)' : ''}</span>
                  <span>Net: <strong>{r.netFormatted}</strong> ({(r.netMinutes / 60).toFixed(2)}h · break {r.breakMinutes}m)</span>
                </div>
              ))}
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 font-mono">
              Total Working Time: <strong className="text-blue-600 dark:text-blue-400 text-base">{res.totalFormatted}</strong> ({res.totalDecimalHours} decimal hours)
            </div>
          </div>
        ) : (
          <p className="text-rose-600">{res.error}</p>
        )}
      </div>
    </ToolShell>
  );
};

// 324. Time Zone Meeting Planner
const MeetingPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const allZones = useMemo(() => getSupportedTimezones(), []);
  const [dateYmd, setDateYmd] = useState(todayYmdLocal());
  const [timeHm, setTimeHm] = useState('10:00');
  const [anchorTz, setAnchorTz] = useState('America/New_York');
  const [participants, setParticipants] = useState<Array<{id: string; tz: string; workStartHour: number; workEndHour: number}>>([
    {id: 'p1', tz: 'America/New_York', workStartHour: 9, workEndHour: 17},
    {id: 'p2', tz: 'Europe/London', workStartHour: 9, workEndHour: 17},
    {id: 'p3', tz: 'Asia/Kolkata', workStartHour: 9, workEndHour: 18},
  ]);

  const res = useMemo(
    () => evaluateMeetingSlot(dateYmd, timeHm, anchorTz, participants),
    [dateYmd, timeHm, anchorTz, participants]
  );

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      copyText={res.ok ? res.results.map((r) => `${r.tz}: ${r.localDate} ${r.localTime} (${r.withinWorkingHours ? 'In Hours' : 'Outside Hours'})`).join('\n') : undefined}
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div><label className="font-semibold">Meeting Date</label><input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="font-semibold">Proposed Time</label><input type="time" value={timeHm} onChange={(e) => setTimeHm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div>
            <label className="font-semibold">Host / Anchor Timezone</label>
            <select value={anchorTz} onChange={(e) => setAnchorTz(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {allZones.map((z) => <option key={z} value={z}>{z}</option>)}
            </select>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex justify-between items-center">
            <span className="font-bold">Participant Timezones & Working Hours</span>
            <button type="button" onClick={() => setParticipants((p) => [...p, {id: makeLocalId('mp'), tz: 'Asia/Tokyo', workStartHour: 9, workEndHour: 17}])} className="px-3 py-1 rounded bg-blue-600 text-white font-semibold">
              Add Participant
            </button>
          </div>
          {participants.map((p) => (
            <div key={p.id} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
              <select value={p.tz} onChange={(e) => setParticipants((list) => list.map((x) => (x.id === p.id ? {...x, tz: e.target.value} : x)))} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono sm:col-span-2">
                {allZones.map((z) => <option key={z} value={z}>{z}</option>)}
              </select>
              <div className="flex items-center gap-1 font-mono">
                <span>Work:</span>
                <input type="number" min={0} max={23} value={p.workStartHour} onChange={(e) => setParticipants((list) => list.map((x) => (x.id === p.id ? {...x, workStartHour: Number(e.target.value)} : x)))} className="w-14 h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <span>to</span>
                <input type="number" min={0} max={24} value={p.workEndHour} onChange={(e) => setParticipants((list) => list.map((x) => (x.id === p.id ? {...x, workEndHour: Number(e.target.value)} : x)))} className="w-14 h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              {participants.length > 1 && (
                <button type="button" onClick={() => setParticipants((list) => list.filter((x) => x.id !== p.id))} className="text-rose-600 text-left sm:text-right">Remove</button>
              )}
            </div>
          ))}
        </div>

        {res.ok && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            {res.results.map((r, idx) => (
              <div
                key={`${r.tz}-${idx}`}
                className={`p-4 rounded-xl border ${
                  r.withinWorkingHours
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20'
                    : 'border-rose-300 dark:border-rose-800 bg-rose-50/50 dark:bg-rose-950/20'
                }`}
              >
                <div className="font-bold text-slate-900 dark:text-white">{r.tz}</div>
                <div className="text-lg font-bold mt-1">{r.localTime}</div>
                <div>{r.localDate} · {r.offsetLabel}</div>
                <div className={`mt-1 font-semibold ${r.withinWorkingHours ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                  {r.withinWorkingHours ? 'Within working hours' : 'Outside configured working hours'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 325. Sunrise and Sunset Calculator
const SunriseSunsetCalcTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const allZones = useMemo(() => getSupportedTimezones(), []);
  const [lat, setLat] = useState('51.5072');
  const [lon, setLon] = useState('-0.1276');
  const [dateYmd, setDateYmd] = useState(todayYmdLocal());
  const [tz, setTz] = useState('Europe/London');

  const res = useMemo(
    () => calcSolarTimesNoaa(Number(lat), Number(lon), dateYmd, tz),
    [lat, lon, dateYmd, tz]
  );

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      copyText={res.ok ? `Sunrise: ${res.sunrise}, Sunset: ${res.sunset}, Solar Noon: ${res.solarNoon}, Day Length: ${res.dayLength}` : undefined}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div><label className="font-semibold">Latitude (−90 to +90)</label><input type="number" step="0.0001" value={lat} onChange={(e) => setLat(e.target.value)} className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="font-semibold">Longitude (−180 to +180)</label><input type="number" step="0.0001" value={lon} onChange={(e) => setLon(e.target.value)} className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="font-semibold">Date</label><input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div>
            <label className="font-semibold">Output Timezone</label>
            <select value={tz} onChange={(e) => setTz(e.target.value)} className="w-full h-10 px-2 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {allZones.map((z) => <option key={z} value={z}>{z}</option>)}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { setLat('51.5072'); setLon('-0.1276'); setTz('Europe/London'); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">London</button>
          <button type="button" onClick={() => { setLat('40.7128'); setLon('-74.0060'); setTz('America/New_York'); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">New York</button>
          <button type="button" onClick={() => { setLat('78.2232'); setLon('15.6267'); setTz('Arctic/Longyearbyen'); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Svalbard (Polar)</button>
        </div>
        {res.ok ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 font-mono">
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">Estimated Sunrise: <strong className="text-amber-600 dark:text-amber-400">{res.sunrise}</strong></div>
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">Estimated Sunset: <strong className="text-indigo-600 dark:text-indigo-400">{res.sunset}</strong></div>
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">Solar Noon: <strong>{res.solarNoon}</strong></div>
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">Day Length: <strong>{res.dayLength}</strong></div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400">
              {res.methodNote} Status: <strong className="font-mono">{res.status}</strong>.
            </div>
          </div>
        ) : (
          <p className="text-rose-600">{res.error}</p>
        )}
      </div>
    </ToolShell>
  );
};

export function renderBatch04Suite12Tool(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b4-301': return <WorldClockTool {...props} />;
    case 'b4-302': return <TimeZoneConverterTool {...props} />;
    case 'b4-303': return <AgeCalculatorTool {...props} />;
    case 'b4-304': return <DateDifferenceTool {...props} />;
    case 'b4-305': return <DaysBetweenDatesTool {...props} />;
    case 'b4-306': return <DateAdditionTool {...props} />;
    case 'b4-307': return <BusinessDaysTool {...props} />;
    case 'b4-308': return <CountdownTimerTool {...props} />;
    case 'b4-309': return <StopwatchTool {...props} />;
    case 'b4-310': return <MultiStopwatchTool {...props} />;
    case 'b4-311': return <IntervalTimerTool {...props} />;
    case 'b4-312': return <PomodoroTimerTool {...props} />;
    case 'b4-313': return <AlarmSchedulerTool {...props} />;
    case 'b4-314': return <ReminderSchedulerTool {...props} />;
    case 'b4-315': return <BirthdayManagerTool {...props} />;
    case 'b4-316': return <LeapYearTool {...props} />;
    case 'b4-317': return <DayOfWeekTool {...props} />;
    case 'b4-318': return <WeekNumberTool {...props} />;
    case 'b4-319': return <CalendarGeneratorTool {...props} />;
    case 'b4-320': return <DateFormatConverterTool {...props} />;
    case 'b4-321': return <UnixTimestampTool {...props} />;
    case 'b4-322': return <TimeDurationCalcTool {...props} />;
    case 'b4-323': return <WorkShiftCalcTool {...props} />;
    case 'b4-324': return <MeetingPlannerTool {...props} />;
    case 'b4-325': return <SunriseSunsetCalcTool {...props} />;
    default: return null;
  }
}
