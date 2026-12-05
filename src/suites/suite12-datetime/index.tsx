import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch04Suite12Tool} from './batch04Time';

const DEFAULT_ZONES = ['UTC', 'America/New_York', 'America/Los_Angeles', 'Europe/London', 'Europe/Berlin', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Sydney'];
const ALL_ZONES: string[] = (() => {
  try {
    const intlAny = Intl as unknown as {supportedValuesOf?: (key: string) => string[]};
    if (typeof intlAny.supportedValuesOf === 'function') {
      const list = intlAny.supportedValuesOf('timeZone');
      if (list.length > 0) return list;
    }
  } catch {
    // Fallback below
  }
  return [
    ...DEFAULT_ZONES,
    'America/Chicago', 'America/Denver', 'America/Toronto', 'America/Sao_Paulo', 'America/Mexico_City',
    'Europe/Paris', 'Europe/Madrid', 'Europe/Rome', 'Europe/Amsterdam', 'Europe/Zurich', 'Europe/Istanbul',
    'Asia/Dubai', 'Asia/Singapore', 'Asia/Shanghai', 'Asia/Hong_Kong', 'Asia/Seoul', 'Asia/Bangkok',
    'Africa/Cairo', 'Africa/Johannesburg', 'Africa/Lagos', 'Pacific/Auckland', 'Pacific/Honolulu',
  ];
})();

const WorldClockZonesTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [now, setNow] = useState(() => new Date());
  const [pinnedZones, setPinnedZones] = useState<string[]>(DEFAULT_ZONES);
  const [zoneQuery, setZoneQuery] = useState('');
  const [selectedAddZone, setSelectedAddZone] = useState('Asia/Singapore');
  const [srcTz, setSrcTz] = useState('America/New_York');
  const [dstTz, setDstTz] = useState('Asia/Tokyo');
  const [inputLocal, setInputLocal] = useState('2026-06-15T09:00');

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const fmtIn = (d: Date, tz: string) =>
    new Intl.DateTimeFormat('en-US', {timeZone: tz, dateStyle: 'medium', timeStyle: 'medium'}).format(d);

  const getHourInTz = (utcMs: number, tz: string) => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(utcMs));
    const hPart = parts.find((p) => p.type === 'hour');
    return hPart ? Number(hPart.value) : 0;
  };

  const getTzOffsetMs = (utcMs: number, tz: string) => {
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
    const asUtc = Date.UTC(map.year, map.month - 1, map.day, map.hour, map.minute, map.second);
    return asUtc - utcMs;
  };

  const convertedTarget = (() => {
    const m = inputLocal.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
    if (!m) return 'Invalid date/time';
    const wallUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), 0);
    const off1 = getTzOffsetMs(wallUtc, srcTz);
    const estUtc = wallUtc - off1;
    const off2 = getTzOffsetMs(estUtc, srcTz);
    const trueUtc = wallUtc - off2;
    return `${fmtIn(new Date(trueUtc), dstTz)} (${dstTz}) · UTC: ${fmtIn(new Date(trueUtc), 'UTC')}`;
  })();

  const matchingZones = ALL_ZONES.filter((z) => !zoneQuery || z.toLowerCase().includes(zoneQuery.toLowerCase())).slice(0, 80);

  // 24-hour overlap across up to 4 pinned non-UTC zones (fallback to all pinned)
  const overlapZones = pinnedZones.slice(0, 4);
  const baseDayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0);
  const overlapHours = Array.from({length: 24}, (_, utcHr) => {
    const ts = baseDayUtc + utcHr * 3600000;
    const localHours = overlapZones.map((tz) => ({tz, hr: getHourInTz(ts, tz)}));
    const allBusiness = localHours.every((x) => x.hr >= 9 && x.hr <= 17);
    const allAwake = localHours.every((x) => x.hr >= 7 && x.hr <= 21);
    return {utcHr, localHours, allBusiness, allAwake};
  });

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Uses native Intl.DateTimeFormat IANA time zone rules including automatic Daylight Saving Time transitions."
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center text-xs">
          <input
            type="search"
            value={zoneQuery}
            onChange={(e) => {
              setZoneQuery(e.target.value);
              const first = ALL_ZONES.find((z) => z.toLowerCase().includes(e.target.value.toLowerCase()));
              if (first) setSelectedAddZone(first);
            }}
            placeholder={`Search ${ALL_ZONES.length} IANA timezones (e.g. Tokyo, Toronto, Singapore)...`}
            className="flex-1 min-w-[200px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <select
            value={selectedAddZone}
            onChange={(e) => setSelectedAddZone(e.target.value)}
            className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono max-w-[220px]"
          >
            {matchingZones.map((z) => <option key={z}>{z}</option>)}
          </select>
          <button
            type="button"
            onClick={() => {
              if (selectedAddZone && !pinnedZones.includes(selectedAddZone)) {
                setPinnedZones((p) => [...p, selectedAddZone]);
              }
            }}
            className="h-9 px-3 rounded bg-blue-600 text-white font-semibold"
          >
            + Pin Clock
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {pinnedZones.map((tz) => (
            <div key={tz} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 relative">
              <div className="flex justify-between items-start gap-2">
                <div className="text-xs text-slate-500 font-medium truncate">{tz}</div>
                {pinnedZones.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setPinnedZones((p) => p.filter((x) => x !== tz))}
                    className="text-[11px] text-slate-400 hover:text-rose-600"
                    title="Unpin"
                  >
                    ×
                  </button>
                )}
              </div>
              <div className="font-mono text-sm font-bold mt-1">{fmtIn(now, tz)}</div>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
          <h3 className="text-sm font-bold">Time Zone Meeting Converter</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input type="datetime-local" value={inputLocal} onChange={(e) => setInputLocal(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={srcTz} onChange={(e) => setSrcTz(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{ALL_ZONES.map((z) => <option key={z}>{z}</option>)}</select>
            <select value={dstTz} onChange={(e) => setDstTz(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{ALL_ZONES.map((z) => <option key={z}>{z}</option>)}</select>
          </div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono">{convertedTarget}</div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="text-sm font-bold">Multi-City Meeting Overlap Planner ({overlapZones.join(' · ')})</h3>
            <span className="text-[11px] text-slate-500">Green = 09:00–17:00 business overlap · Amber = 07:00–21:00 awake overlap</span>
          </div>
          <div className="overflow-x-auto">
            <div className="grid grid-cols-24 min-w-[680px] gap-1 font-mono text-[10px] text-center">
              {overlapHours.map((slot) => (
                <div
                  key={slot.utcHr}
                  className={`p-1.5 rounded border ${
                    slot.allBusiness
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 text-emerald-800 dark:text-emerald-200 font-bold'
                      : slot.allAwake
                      ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 text-amber-800 dark:text-amber-200'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-400'
                  }`}
                  title={slot.localHours.map((l) => `${l.tz.split('/').pop()}: ${String(l.hr).padStart(2, '0')}:00`).join(' | ')}
                >
                  <div>{String(slot.utcHr).padStart(2, '0')}Z</div>
                  {slot.localHours.map((l) => (
                    <div key={l.tz}>{String(l.hr).padStart(2, '0')}</div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const TimersStopwatchTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {settings, showToast, triggerHaptic} = useApp();
  const [swMs, setSwMs] = useState(0);
  const [swRunning, setSwRunning] = useState(false);
  const [laps, setLaps] = useState<number[]>([]);
  const [customMin, setCustomMin] = useState(10);
  const [customSec, setCustomSec] = useState(0);
  const [cdSec, setCdSec] = useState(1500); // 25m Pomodoro
  const [cdRunning, setCdRunning] = useState(false);
  const [alarmTone, setAlarmTone] = useState<'chime' | 'double' | 'bell' | 'silent'>('chime');
  const [workSec, setWorkSec] = useState(30);
  const [restSec, setRestSec] = useState(15);
  const [rounds, setRounds] = useState(6);
  const [hiitRun, setHiitRun] = useState(false);
  const [hiitPhase, setHiitPhase] = useState<'work' | 'rest' | 'done'>('work');
  const [hiitRound, setHiitRound] = useState(1);
  const [hiitLeft, setHiitLeft] = useState(30);

  const prevCdSecRef = useRef(cdSec);
  const prevHiitPhaseRef = useRef(hiitPhase);

  const playAlarmSound = useCallback(
    (tone: typeof alarmTone) => {
      if (tone === 'silent' || typeof window === 'undefined') return;
      const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        const ctx = new AudioCtx();
        const triggerBeep = (freq: number, startOffset: number, dur: number) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = tone === 'bell' ? 'sine' : 'triangle';
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.1, ctx.currentTime + startOffset);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + dur);
          osc.connect(gain).connect(ctx.destination);
          osc.start(ctx.currentTime + startOffset);
          osc.stop(ctx.currentTime + startOffset + dur + 0.02);
        };
        if (tone === 'double') {
          triggerBeep(880, 0, 0.16);
          triggerBeep(1108, 0.22, 0.18);
          window.setTimeout(() => ctx.close(), 500);
        } else if (tone === 'bell') {
          triggerBeep(528, 0, 0.9);
          window.setTimeout(() => ctx.close(), 1000);
        } else {
          triggerBeep(880, 0, 0.28);
          window.setTimeout(() => ctx.close(), 350);
        }
      } catch {
        // Ignore audio context blocks
      }
    },
    []
  );

  const notifyTimerDone = useCallback(
    (label: string) => {
      showToast(label, 'success');
      triggerHaptic(30);
      if (settings.soundEnabled || alarmTone !== 'silent') {
        playAlarmSound(alarmTone);
      }
      if (settings.notificationsEnabled && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification('EVERYTHING Timer', {body: label});
        } catch {
          // Ignore unsupported environments
        }
      }
    },
    [settings.soundEnabled, settings.notificationsEnabled, alarmTone, playAlarmSound, showToast, triggerHaptic]
  );

  useEffect(() => {
    if (!swRunning) return;
    const start = Date.now() - swMs;
    const id = setInterval(() => setSwMs(Date.now() - start), 50);
    return () => clearInterval(id);
  }, [swRunning]);

  useEffect(() => {
    if (!cdRunning) return;
    const id = setInterval(() => {
      setCdSec((s) => {
        if (s <= 1) { setCdRunning(false); return 0; }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [cdRunning]);

  useEffect(() => {
    if (prevCdSecRef.current > 0 && cdSec === 0) {
      notifyTimerDone('Countdown timer finished!');
    }
    prevCdSecRef.current = cdSec;
  }, [cdSec, notifyTimerDone]);

  useEffect(() => {
    if (prevHiitPhaseRef.current !== 'done' && hiitPhase === 'done') {
      notifyTimerDone(`HIIT ${rounds}-round session complete!`);
    }
    prevHiitPhaseRef.current = hiitPhase;
  }, [hiitPhase, rounds, notifyTimerDone]);

  useEffect(() => {
    if (!hiitRun) return;
    const id = setInterval(() => {
      setHiitLeft((prev) => {
        if (prev > 1) return prev - 1;
        if (hiitPhase === 'work') {
          if (restSec > 0) {
            setHiitPhase('rest');
            return restSec;
          }
          if (hiitRound >= rounds) { setHiitRun(false); setHiitPhase('done'); return 0; }
          setHiitRound((r) => r + 1);
          return workSec;
        }
        if (hiitRound >= rounds) { setHiitRun(false); setHiitPhase('done'); return 0; }
        setHiitRound((r) => r + 1);
        setHiitPhase('work');
        return workSec;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [hiitRun, hiitPhase, hiitRound, rounds, workSec, restSec]);

  const fmtMs = (ms: number) => {
    const m = Math.floor(ms / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    const cs = Math.floor((ms % 1000) / 10);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
  };

  // Compute lap split deltas (laps stored newest-first)
  const chronoLaps = [...laps].reverse();
  const splitRows = chronoLaps.map((cumMs, idx) => ({
    num: idx + 1,
    cumMs,
    splitMs: idx === 0 ? cumMs : cumMs - chronoLaps[idx - 1],
  }));
  const fastestSplit = splitRows.length ? Math.min(...splitRows.map((r) => r.splitMs)) : 0;
  const slowestSplit = splitRows.length ? Math.max(...splitRows.map((r) => r.splitMs)) : 0;
  const avgSplit = splitRows.length ? splitRows.reduce((s, r) => s + r.splitMs, 0) / splitRows.length : 0;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      onReset={() => {
        setSwRunning(false); setSwMs(0); setLaps([]);
        setCdRunning(false); setCdSec(1500); setCustomMin(10); setCustomSec(0);
        setHiitRun(false); setHiitPhase('work'); setHiitRound(1); setWorkSec(30); setRestSec(15); setRounds(6); setHiitLeft(30);
      }}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h3 className="text-sm font-bold">Stopwatch & Lap Analyzer</h3>
          <div className="font-mono text-3xl font-extrabold tabular-nums">{fmtMs(swMs)}</div>
          <div className="flex gap-2 text-xs">
            <button type="button" onClick={() => setSwRunning((r) => !r)} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">{swRunning ? 'Pause' : 'Start'}</button>
            <button type="button" onClick={() => setLaps((l) => [swMs, ...l])} className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800">Lap</button>
            <button type="button" onClick={() => { setSwRunning(false); setSwMs(0); setLaps([]); }} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Reset</button>
          </div>
          {splitRows.length > 0 && (
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px] bg-slate-50 dark:bg-slate-950 p-2 rounded border border-slate-200 dark:border-slate-800">
                <div>Fast: <strong className="text-emerald-600">{fmtMs(fastestSplit)}</strong></div>
                <div>Slow: <strong className="text-rose-600">{fmtMs(slowestSplit)}</strong></div>
                <div>Avg: <strong>{fmtMs(avgSplit)}</strong></div>
              </div>
              <div className="max-h-36 overflow-y-auto font-mono text-xs space-y-1">
                {[...splitRows].reverse().map((r) => (
                  <div key={r.num} className="flex justify-between border-b border-slate-100 dark:border-slate-800 pb-0.5">
                    <span>Lap {r.num}</span>
                    <span>Split: <strong>{fmtMs(r.splitMs)}</strong> · Total: {fmtMs(r.cumMs)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold">Countdown / Pomodoro Timer</h3>
            <div className="flex items-center gap-1.5">
              <select value={alarmTone} onChange={(e) => setAlarmTone(e.target.value as typeof alarmTone)} className="h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                <option value="chime">Chime 880Hz</option>
                <option value="double">Double Beep</option>
                <option value="bell">Bell 528Hz</option>
                <option value="silent">Silent</option>
              </select>
              <button type="button" onClick={() => playAlarmSound(alarmTone)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Test</button>
            </div>
          </div>
          <div className="font-mono text-3xl font-extrabold tabular-nums">
            {String(Math.floor(cdSec / 60)).padStart(2, '0')}:{String(cdSec % 60).padStart(2, '0')}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setCdRunning((r) => !r)} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">{cdRunning ? 'Pause' : 'Start'}</button>
            <button type="button" onClick={() => { setCdRunning(false); setCdSec(1500); }} className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800">25m Focus</button>
            <button type="button" onClick={() => { setCdRunning(false); setCdSec(300); }} className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800">5m Break</button>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
            <label className="flex items-center gap-1">Min<input type="number" min={0} max={999} value={customMin} onChange={(e) => setCustomMin(Math.max(0, Number(e.target.value)))} className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="flex items-center gap-1">Sec<input type="number" min={0} max={59} value={customSec} onChange={(e) => setCustomSec(Math.min(59, Math.max(0, Number(e.target.value))))} className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <button type="button" onClick={() => { setCdRunning(false); setCdSec(Math.max(1, customMin * 60 + customSec)); }} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 font-medium">Set Custom</button>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 md:col-span-2">
          <h3 className="text-sm font-bold">HIIT / Interval Timer</h3>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <label>Work (s)<input type="number" min={5} value={workSec} onChange={(e) => { const v = Math.max(5, Number(e.target.value)); setWorkSec(v); if (!hiitRun) setHiitLeft(v); }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Rest (s)<input type="number" min={0} value={restSec} onChange={(e) => setRestSec(Math.max(0, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Rounds<input type="number" min={1} max={50} value={rounds} onChange={(e) => setRounds(Math.max(1, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="font-mono">
              <span className="text-xs uppercase font-bold text-blue-600">{hiitPhase}</span> · Round {hiitRound}/{rounds}
              <div className="text-2xl font-extrabold tabular-nums">{hiitLeft}s</div>
            </div>
            <div className="flex gap-2 text-xs">
              <button type="button" onClick={() => { if (hiitPhase === 'done') { setHiitPhase('work'); setHiitRound(1); setHiitLeft(workSec); } setHiitRun((r) => !r); }} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">{hiitRun ? 'Pause' : 'Start HIIT'}</button>
              <button type="button" onClick={() => { setHiitRun(false); setHiitPhase('work'); setHiitRound(1); setHiitLeft(workSec); }} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Reset</button>
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const DateCalcTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [d1, setD1] = useState('1995-05-15');
  const [d2, setD2] = useState(new Date().toISOString().slice(0, 10));
  const [addAmt, setAddAmt] = useState(30);
  const [addUnit, setAddUnit] = useState<'days' | 'weeks' | 'months' | 'years'>('days');

  const a = new Date(`${d1}T00:00:00`);
  const b = new Date(`${d2}T00:00:00`);
  const valid = Number.isFinite(a.getTime()) && Number.isFinite(b.getTime());
  const diffDays = valid ? Math.round((b.getTime() - a.getTime()) / 86400000) : NaN;

  let bizDays = 0;
  if (Number.isFinite(diffDays) && Math.abs(diffDays) < 20000) {
    const start = new Date(Math.min(a.getTime(), b.getTime()));
    const end = new Date(Math.max(a.getTime(), b.getTime()));
    const cur = new Date(start);
    while (cur <= end) {
      const dow = cur.getDay();
      if (dow !== 0 && dow !== 6) bizDays++;
      cur.setDate(cur.getDate() + 1);
    }
  }

  const calSpan = (() => {
    if (!valid) return null;
    const earlier = a <= b ? new Date(a) : new Date(b);
    const later = a <= b ? new Date(b) : new Date(a);
    let y = later.getFullYear() - earlier.getFullYear();
    let m = later.getMonth() - earlier.getMonth();
    let d = later.getDate() - earlier.getDate();
    if (d < 0) {
      m--;
      d += new Date(later.getFullYear(), later.getMonth(), 0).getDate();
    }
    if (m < 0) { y--; m += 12; }
    return `${y}y ${m}m ${d}d`;
  })();

  const nextBdayDays = (() => {
    if (!valid) return null;
    const next = new Date(b.getFullYear(), a.getMonth(), a.getDate());
    if (next < b) next.setFullYear(b.getFullYear() + 1);
    return Math.round((next.getTime() - b.getTime()) / 86400000);
  })();

  const isoInfo = (() => {
    if (!valid) return null;
    const dt = new Date(Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()));
    const dayNum = dt.getUTCDay() || 7;
    dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil(((dt.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    const yr = b.getFullYear();
    const isLeap = (yr % 4 === 0 && yr % 100 !== 0) || yr % 400 === 0;
    const dow = b.toLocaleDateString('en-US', {weekday: 'long'});
    return {weekNo, isLeap, dow, yr};
  })();

  const addedDate = (() => {
    if (!valid) return '—';
    const dt = new Date(b);
    if (addUnit === 'days') dt.setDate(dt.getDate() + addAmt);
    else if (addUnit === 'weeks') dt.setDate(dt.getDate() + addAmt * 7);
    else if (addUnit === 'months') dt.setMonth(dt.getMonth() + addAmt);
    else dt.setFullYear(dt.getFullYear() + addAmt);
    return dt.toISOString().slice(0, 10);
  })();

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div><label>Start / Birth Date</label><input type="date" value={d1} onChange={(e) => setD1(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Target Date</label><input type="date" value={d2} onChange={(e) => setD2(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Total Days: <strong>{Number.isFinite(diffDays) ? diffDays : '—'}</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Exact Age / Span: <strong>{calSpan ?? '—'}</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Weekdays (Mon–Fri): <strong>{bizDays}</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Next Birthday: <strong>{nextBdayDays !== null ? `${nextBdayDays} days` : '—'}</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Target Day / ISO Week: <strong>{isoInfo ? `${isoInfo.dow} · W${isoInfo.weekNo}` : '—'}</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Leap Year ({isoInfo?.yr ?? '—'}): <strong>{isoInfo ? (isoInfo.isLeap ? 'Yes' : 'No') : '—'}</strong></div>
        </div>
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold">Add / Subtract from Target Date:</span>
          <input type="number" value={addAmt} onChange={(e) => setAddAmt(Number(e.target.value))} className="w-24 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <select value={addUnit} onChange={(e) => setAddUnit(e.target.value as typeof addUnit)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="days">Days</option><option value="weeks">Weeks</option><option value="months">Months</option><option value="years">Years</option>
          </select>
          <span className="font-mono px-3 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">Result: <strong>{addedDate}</strong></span>
        </div>
      </div>
    </ToolShell>
  );
};

const PUBLIC_HOLIDAYS = [
  ['Global / Intl', 'Jan 01', 'New Year’s Day'],
  ['India', 'Jan 26', 'Republic Day'],
  ['Global / Intl', 'May 01', 'International Workers’ Day'],
  ['US', 'Jul 04', 'Independence Day'],
  ['India', 'Aug 15', 'Independence Day'],
  ['India', 'Oct 02', 'Gandhi Jayanti'],
  ['US', 'Nov (4th Thu)', 'Thanksgiving Day'],
  ['UK / Commonwealth', 'Dec 26', 'Boxing Day'],
  ['Global', 'Dec 25', 'Christmas Day'],
] as const;

const SchedulesIcsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [unix, setUnix] = useState(Math.floor(Date.now() / 1000));
  const [evTitle, setEvTitle] = useState('Team Sync');
  const [evDate, setEvDate] = useState('2026-07-01T10:00');
  const [wakeTime, setWakeTime] = useState('07:00');
  const [shiftStart, setShiftStart] = useState('09:00');
  const [shiftEnd, setShiftEnd] = useState('17:30');
  const [breakMin, setBreakMin] = useState(30);
  const [recFreq, setRecFreq] = useState<'weekly' | 'biweekly' | 'monthly'>('weekly');
  const [recCount, setRecCount] = useState(5);
  const [durA, setDurA] = useState('02:45:30');
  const [durB, setDurB] = useState('01:30:45');
  const [durOp, setDurOp] = useState<'+' | '-'>('+');
  const [holidayFilter, setHolidayFilter] = useState('');

  const exportIcs = () => {
    const dt = new Date(evDate);
    const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const end = new Date(dt.getTime() + 3600000);
    const ics = `BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//EVERYTHING//EN\nBEGIN:VEVENT\nUID:${Date.now()}@everything\nDTSTAMP:${fmt(new Date())}\nDTSTART:${fmt(dt)}\nDTEND:${fmt(end)}\nSUMMARY:${evTitle}\nEND:VEVENT\nEND:VCALENDAR`;
    downloadText(ics, 'event.ics', 'text/calendar');
  };

  const sleepBedtimes = [6, 5, 4].map((cycles) => {
    const [hh, mm] = wakeTime.split(':').map(Number);
    const minTotal = (hh * 60 + mm - cycles * 90 - 15 + 1440) % 1440;
    return `${String(Math.floor(minTotal / 60)).padStart(2, '0')}:${String(minTotal % 60).padStart(2, '0')} (${cycles} cycles)`;
  });

  const shiftNet = (() => {
    const [sh, sm] = shiftStart.split(':').map(Number);
    const [eh, em] = shiftEnd.split(':').map(Number);
    let mins = (eh * 60 + em) - (sh * 60 + sm);
    if (mins < 0) mins += 1440;
    const net = Math.max(0, mins - breakMin);
    return `${Math.floor(net / 60)}h ${net % 60}m (${(net / 60).toFixed(2)} hrs)`;
  })();

  const durResult = (() => {
    const toSec = (s: string) => {
      const m = s.trim().match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
      if (!m) return NaN;
      return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] || 0);
    };
    const sA = toSec(durA), sB = toSec(durB);
    if (!Number.isFinite(sA) || !Number.isFinite(sB)) return 'Use HH:MM:SS format';
    const tot = durOp === '+' ? sA + sB : sA - sB;
    const sign = tot < 0 ? '-' : '';
    const abs = Math.abs(tot);
    const h = Math.floor(abs / 3600), m = Math.floor((abs % 3600) / 60), s = abs % 60;
    return `${sign}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')} (${(tot / 3600).toFixed(3)} h)`;
  })();

  const unixDate = new Date(unix * 1000);
  const recDates = (() => {
    const base = new Date(evDate);
    if (Number.isNaN(base.getTime())) return [];
    const list: string[] = [];
    for (let i = 0; i < Math.min(24, Math.max(1, recCount)); i++) {
      const d = new Date(base);
      if (recFreq === 'weekly') d.setDate(d.getDate() + i * 7);
      else if (recFreq === 'biweekly') d.setDate(d.getDate() + i * 14);
      else d.setMonth(d.getMonth() + i);
      list.push(d.toISOString().slice(0, 10));
    }
    return list;
  })();

  const filteredHolidays = PUBLIC_HOLIDAYS.filter(([reg, dt, name]) => !holidayFilter || [reg, dt, name].some((c) => c.toLowerCase().includes(holidayFilter.toLowerCase())));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
          <strong>PWA Background Alarm Note:</strong> Browser tabs and PWAs cannot ring an OS wake-up alarm while suspended or killed by Android. Export .ICS files to your device calendar app for reliable OS-level reminders.
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="text-sm font-bold">Unix & Duration Math (HH:MM:SS)</h3>
            <input type="number" value={unix} onChange={(e) => setUnix(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <div className="font-mono space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
              <div>ISO: {unixDate.toISOString()}</div>
              <div>RFC2822: {unixDate.toUTCString()}</div>
              <div>US / EU: {unixDate.toLocaleDateString('en-US')} · {unixDate.toLocaleDateString('en-GB')}</div>
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="font-semibold">Time Duration Add / Subtract</div>
              <div className="flex gap-1">
                <input value={durA} onChange={(e) => setDurA(e.target.value)} className="w-24 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <select value={durOp} onChange={(e) => setDurOp(e.target.value as '+' | '-')} className="h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"><option>+</option><option>-</option></select>
                <input value={durB} onChange={(e) => setDurB(e.target.value)} className="w-24 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </div>
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono font-bold">{durResult}</div>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="text-sm font-bold">Sleep Cycle & Work Timesheet</h3>
            <label>Wake-up Time</label>
            <input type="time" value={wakeTime} onChange={(e) => setWakeTime(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <div className="font-mono space-y-0.5">{sleepBedtimes.map((b) => <div key={b}>Bed: <strong>{b}</strong></div>)}</div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
              <div className="font-semibold">Shift Net Hours</div>
              <div className="grid grid-cols-3 gap-1">
                <input type="time" value={shiftStart} onChange={(e) => setShiftStart(e.target.value)} className="h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="time" value={shiftEnd} onChange={(e) => setShiftEnd(e.target.value)} className="h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" min={0} value={breakMin} onChange={(e) => setBreakMin(Number(e.target.value))} title="Break min" className="h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </div>
              <div className="font-mono">Net: <strong>{shiftNet}</strong></div>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="text-sm font-bold">.ICS & Recurring Dates</h3>
            <input type="text" value={evTitle} onChange={(e) => setEvTitle(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="datetime-local" value={evDate} onChange={(e) => setEvDate(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={exportIcs} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">Download .ICS</button>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex gap-1">
              <select value={recFreq} onChange={(e) => setRecFreq(e.target.value as typeof recFreq)} className="h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="weekly">Weekly</option><option value="biweekly">Biweekly</option><option value="monthly">Monthly</option>
              </select>
              <input type="number" min={1} max={24} value={recCount} onChange={(e) => setRecCount(Number(e.target.value))} className="w-16 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
            <div className="font-mono text-[11px]">{recDates.join(', ')}</div>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="text-sm font-bold">Public Holiday Quick Reference</h3>
            <input type="search" value={holidayFilter} onChange={(e) => setHolidayFilter(e.target.value)} placeholder="Filter country or holiday..." className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono">
            {filteredHolidays.map(([reg, dt, name]) => (
              <div key={`${reg}-${name}`} className="p-2 rounded border border-slate-200 dark:border-slate-800 flex justify-between gap-2">
                <span><strong>{dt}</strong> · {name}</span>
                <span className="text-slate-500">{reg}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const Suite12View: React.FC<ToolComponentProps> = (props) => {
  const b4 = renderBatch04Suite12Tool(props);
  if (b4) return b4;
  switch (props.tool.componentKey) {
    case 's12-zones': return <WorldClockZonesTool {...props} />;
    case 's12-timers': return <TimersStopwatchTool {...props} />;
    case 's12-datecalc': return <DateCalcTool {...props} />;
    case 's12-schedules': return <SchedulesIcsTool {...props} />;
    default: return <WorldClockZonesTool {...props} />;
  }
};

export default Suite12View;
