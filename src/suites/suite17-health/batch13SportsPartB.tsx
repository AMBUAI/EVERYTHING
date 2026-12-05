import React, {useEffect, useMemo, useState} from 'react';
import {AlertCircle, ArrowUpRight, Download, Pause, Play, Plus, RotateCcw, Save, Trash2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {buildCsv, makeB12Id, todayYmd} from './batch12PetEngines';
import {
  calculateCyclingPerformance,
  calculateRaceSplits,
  calculateRiegelProjection,
  calculateSwimmingPace,
  evaluateHighJumpCompetition,
  evaluateLongJumpCompetition,
  formatClockSeconds,
  parseTimeHmsToSec,
  summarizeTrainingLoad,
  type HighJumpAthlete,
  type LongJumpAthleteRow,
  type TrainingLoadSession,
} from './batch13SportsEngines';

// ============================================================================
// 1267. RACE SPLIT CALCULATOR
// ============================================================================
const RaceSplitTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const presets = [
    {label: '5K (5.0 km)', km: 5},
    {label: '10K (10.0 km)', km: 10},
    {label: 'Half Marathon (21.0975 km)', km: 21.0975},
    {label: 'Marathon (42.195 km)', km: 42.195},
  ];
  const [distKm, setDistKm] = useState('10');
  const [targetTime, setTargetTime] = useState('48:00');
  const [strategy, setStrategy] = useState<'even' | 'negative' | 'positive'>('even');
  const [splitKm, setSplitKm] = useState('1');
  const [customSegments, setCustomSegments] = useState('');
  const [actualSplitsStr, setActualSplitsStr] = useState('');

  const targetSec = parseTimeHmsToSec(targetTime) ?? 0;
  const parsedCustomSegs = useMemo(() => {
    if (!customSegments.trim()) return undefined;
    return customSegments.split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n) && n > 0);
  }, [customSegments]);

  const parsedActuals = useMemo(() => {
    if (!actualSplitsStr.trim()) return undefined;
    return actualSplitsStr.split(',').map((s) => parseTimeHmsToSec(s.trim()) ?? NaN);
  }, [actualSplitsStr]);

  const rows = useMemo(() => calculateRaceSplits({
    totalDistanceKm: Number(distKm),
    targetSeconds: targetSec,
    strategy,
    splitKm: Number(splitKm),
    customSegmentDistancesKm: parsedCustomSegs,
    actualSplitSeconds: parsedActuals,
  }), [distKm, targetSec, strategy, splitKm, parsedCustomSegs, parsedActuals]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => (
              <button key={p.label} type="button" onClick={() => setDistKm(String(p.km))} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800">{p.label}</button>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label>Distance (km)<input type="number" step="0.01" value={distKm} onChange={(e) => setDistKm(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Target Time (MM:SS or HH:MM:SS)<input value={targetTime} onChange={(e) => setTargetTime(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Pacing Strategy
              <select value={strategy} onChange={(e) => setStrategy(e.target.value as 'even' | 'negative' | 'positive')} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="even">Even Splits</option>
                <option value="negative">Negative Splits (−2.5% finish)</option>
                <option value="positive">Positive Splits (+2.5% fade)</option>
              </select>
            </label>
            <label>Checkpoint Interval (km)<input type="number" step="0.5" value={splitKm} onChange={(e) => setSplitKm(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label>Custom Segment Distances (optional km list, comma-separated)<input value={customSegments} onChange={(e) => setCustomSegments(e.target.value)} placeholder="e.g. 2, 3, 5" className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Actual Splits vs Target (optional MM:SS comma-separated)<input value={actualSplitsStr} onChange={(e) => setActualSplitsStr(e.target.value)} placeholder="e.g. 4:45, 4:52, 4:40" className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 overflow-x-auto">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">Split Plan ({rows.length} checkpoints)</h3>
            <button type="button" onClick={() => downloadText(buildCsv(['#', 'Distance km', 'Cumulative km', 'Split Time', 'Cumulative Time', 'Pace /km', 'Actual', 'Delta s'], rows.map((r) => [r.segmentIdx, r.segmentKm, r.cumulativeKm.toFixed(2), formatClockSeconds(Math.round(r.targetSplitSec)), formatClockSeconds(Math.round(r.cumulativeSec)), formatClockSeconds(Math.round(r.paceSecPerKm)), r.actualSplitSec ? formatClockSeconds(Math.round(r.actualSplitSec)) : '', r.deltaSec !== undefined ? r.deltaSec.toFixed(1) : ''])), 'race-splits.csv', 'text/csv')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> CSV</button>
          </div>
          {rows.length === 0 ? <p className="text-rose-600">Enter positive distance and valid target time.</p> : (
            <table className="w-full text-left font-mono tabular-nums">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-1">#</th><th>Checkpoint</th><th>Segment</th><th>Split</th><th>Cumulative</th><th>Pace /km</th><th>Actual (Δ)</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.segmentIdx} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="py-1">{r.segmentIdx}</td>
                    <td>{r.segmentLabel}</td>
                    <td>{r.segmentKm.toFixed(2)} km</td>
                    <td className="font-bold">{formatClockSeconds(Math.round(r.targetSplitSec))}</td>
                    <td className="font-bold text-blue-600">{formatClockSeconds(Math.round(r.cumulativeSec))}</td>
                    <td>{formatClockSeconds(Math.round(r.paceSecPerKm))} /km</td>
                    <td>{r.actualSplitSec !== undefined ? `${formatClockSeconds(Math.round(r.actualSplitSec))} (${r.deltaSec! >= 0 ? '+' : ''}${r.deltaSec!.toFixed(0)}s)` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1268. ATHLETICS PERFORMANCE CALCULATOR
// ============================================================================
const AthleticsPerformanceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  interface PbItem {id: string; kind: 'b13_athletics_pb'; category: 'Run' | 'Jump' | 'Throw'; eventName: string; mark: string; unit: string; dateYmd: string}
  const [distM, setDistM] = useState('400');
  const [timeStr, setTimeStr] = useState('52.4');
  const [targetDistM, setTargetDistM] = useState('800');
  const [pbs, setPbs] = useState<PbItem[]>([]);
  const [cat, setCat] = useState<PbItem['category']>('Run');
  const [evName, setEvName] = useState('100m Sprint');
  const [mark, setMark] = useState('11.42');
  const [unit, setUnit] = useState('sec');

  useEffect(() => {
    dbGetAll<PbItem & {kind: string}>('toolState').then((all) =>
      setPbs(all.filter((x) => x.kind === 'b13_athletics_pb') as PbItem[])
    );
  }, []);

  const d1 = Number(distM);
  const t1 = parseTimeHmsToSec(timeStr) ?? 0;
  const speedMs = d1 > 0 && t1 > 0 ? d1 / t1 : 0;
  const riegelSec = calculateRiegelProjection(d1, t1, Number(targetDistM));

  const addPb = async () => {
    if (!evName.trim() || !mark.trim()) return;
    const item: PbItem = {id: makeB12Id('pb'), kind: 'b13_athletics_pb', category: cat, eventName: evName.trim(), mark: mark.trim(), unit, dateYmd: todayYmd()};
    await dbPut('toolState', item);
    setPbs((p) => [item, ...p]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">Track Speed &amp; Riegel Performance Projection</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label>Event Distance (m)<input type="number" value={distM} onChange={(e) => setDistM(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Elapsed Time (s or MM:SS)<input value={timeStr} onChange={(e) => setTimeStr(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Target Projection Distance (m)<input type="number" value={targetDistM} onChange={(e) => setTargetDistM(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Speed (m/s)</div><div className="text-base font-bold">{speedMs.toFixed(2)} m/s</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Speed (km/h · mph)</div><div className="text-base font-bold">{(speedMs * 3.6).toFixed(2)} · {(speedMs * 2.23694).toFixed(2)}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">400m Equivalent</div><div className="text-base font-bold">{speedMs > 0 ? (400 / speedMs).toFixed(2) : '—'} s</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Riegel {targetDistM}m Est.</div><div className="text-base font-bold text-blue-600">{riegelSec > 0 ? formatClockSeconds(Math.round(riegelSec)) : '—'}</div></div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="font-bold text-sm">Personal Best (PB) Register — Running, Jumping &amp; Throwing</div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <select value={cat} onChange={(e) => setCat(e.target.value as PbItem['category'])} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Run</option><option>Jump</option><option>Throw</option></select>
            <input value={evName} onChange={(e) => setEvName(e.target.value)} placeholder="Event (e.g. Shot Put)" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={mark} onChange={(e) => setMark(e.target.value)} placeholder="Mark (e.g. 14.20)" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={unit} onChange={(e) => setUnit(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>sec</option><option>min:sec</option><option>m</option><option>ft</option></select>
            <button type="button" onClick={addPb} className="h-8 rounded bg-blue-600 text-white font-semibold">Save PB</button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {pbs.map((p) => (
              <div key={p.id} className="py-1.5 flex justify-between items-center">
                <span><strong className="font-mono">[{p.category}]</strong> {p.eventName}: <strong className="font-mono text-blue-600">{p.mark} {p.unit}</strong> <span className="text-slate-400">({p.dateYmd})</span></span>
                <button type="button" onClick={async () => { await dbDelete('toolState', p.id); setPbs((prev) => prev.filter((x) => x.id !== p.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1269. LONG JUMP MEASUREMENT REGISTER
// ============================================================================
const LongJumpRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [unit, setUnit] = useState<'m' | 'ft'>('m');
  const [athletes, setAthletes] = useState<LongJumpAthleteRow[]>([
    {
      id: 'lj1',
      name: 'Athlete 1',
      attempts: [
        {value: 6.45, status: 'valid', wind: 0.8},
        {value: null, status: 'X', wind: 1.2},
        {value: 6.62, status: 'valid', wind: 1.5},
      ],
    },
    {
      id: 'lj2',
      name: 'Athlete 2',
      attempts: [
        {value: 6.51, status: 'valid', wind: 1.9},
        {value: 6.48, status: 'valid', wind: 2.3},
        {value: null, status: '-', wind: null},
      ],
    },
  ]);

  const ranked = useMemo(() => evaluateLongJumpCompetition(athletes), [athletes]);
  const formatDist = (m: number | null) => (m === null ? 'NM' : unit === 'm' ? `${m.toFixed(2)} m` : `${(m / 0.3048).toFixed(2)} ft`);

  const addAttempt = (id: string, status: 'valid' | 'X' | '-', distInput?: string, windInput?: string) => {
    const val = status === 'valid' ? Number(distInput) : null;
    if (status === 'valid' && (!Number.isFinite(val) || (val ?? 0) <= 0)) return;
    const meters = val === null ? null : unit === 'm' ? val : val * 0.3048;
    const wind = windInput && windInput.trim() ? Number(windInput) : null;
    setAthletes((prev) => prev.map((a) => (a.id === id ? {...a, attempts: [...a.attempts, {value: meters, status, wind}]} : a)));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-center gap-2">
          <div className="flex gap-2 items-center">
            <span>Display Unit:</span>
            <select value={unit} onChange={(e) => setUnit(e.target.value as 'm' | 'ft')} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="m">Meters (m)</option>
              <option value="ft">Feet (ft)</option>
            </select>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setAthletes((p) => [...p, {id: makeB12Id('lj'), name: `Athlete ${p.length + 1}`, attempts: []}])} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">+ Athlete</button>
            <button type="button" onClick={() => downloadText(buildCsv(['Rank', 'Athlete', 'Best Legal (m)', 'Second Best (m)', 'Attempts'], ranked.map((r) => [r.rank ?? 'NM', r.name, r.bestLegalM?.toFixed(2) ?? 'NM', r.secondBestM?.toFixed(2) ?? '', r.attempts.map((a) => a.status === 'valid' ? `${a.value?.toFixed(2)}m` : a.status).join(' | ')])), 'long-jump-results.csv', 'text/csv')} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>
        </div>

        <div className="space-y-3">
          {ranked.map((r) => <LongJumpAthleteCard key={r.id} row={r} unit={unit} formatDist={formatDist} onAddAttempt={addAttempt} onRename={(name) => setAthletes((p) => p.map((a) => a.id === r.id ? {...a, name} : a))} />)}
        </div>
      </div>
    </ToolShell>
  );
};

const LongJumpAthleteCard: React.FC<{
  row: ReturnType<typeof evaluateLongJumpCompetition>[number];
  unit: 'm' | 'ft';
  formatDist: (m: number | null) => string;
  onAddAttempt: (id: string, status: 'valid' | 'X' | '-', distInput?: string, windInput?: string) => void;
  onRename: (name: string) => void;
}> = ({row, unit, formatDist, onAddAttempt, onRename}) => {
  const [dist, setDist] = useState('6.55');
  const [wind, setWind] = useState('1.1');
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono font-bold">#{row.rank ?? 'NM'}</span>
          <input value={row.name} onChange={(e) => onRename(e.target.value)} className="font-bold text-sm bg-transparent border-b border-transparent focus:border-blue-500" />
        </div>
        <div className="font-mono">Best Legal: <strong className="text-blue-600 text-sm">{formatDist(row.bestLegalM)}</strong></div>
      </div>
      <div className="flex flex-wrap gap-1.5 font-mono">
        {row.attempts.map((a, i) => (
          <span key={i} className={`px-2 py-1 rounded border ${a.status === 'X' ? 'border-rose-300 text-rose-600' : a.status === '-' ? 'border-slate-300 text-slate-500' : 'border-emerald-300 text-emerald-700 dark:text-emerald-300'}`}>
            #{i + 1}: {a.status === 'valid' ? `${formatDist(a.value)}${a.wind !== null && a.wind !== undefined ? ` (${a.wind > 2 ? `${a.wind}w!` : a.wind})` : ''}` : a.status}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 items-center pt-1">
        <input type="number" step="0.01" value={dist} onChange={(e) => setDist(e.target.value)} className="w-20 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <span>{unit}</span>
        <input type="number" step="0.1" value={wind} onChange={(e) => setWind(e.target.value)} placeholder="wind" className="w-16 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <span>m/s</span>
        <button type="button" onClick={() => onAddAttempt(row.id, 'valid', dist, wind)} className="h-7 px-2.5 rounded bg-emerald-600 text-white font-semibold">Valid</button>
        <button type="button" onClick={() => onAddAttempt(row.id, 'X', undefined, wind)} className="h-7 px-2.5 rounded bg-rose-600 text-white font-semibold">Foul (X)</button>
        <button type="button" onClick={() => onAddAttempt(row.id, '-')} className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700">Pass (-)</button>
      </div>
    </div>
  );
};

// ============================================================================
// 1270. HIGH JUMP COMPETITION TRACKER
// ============================================================================
const HighJumpTrackerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [heights, setHeights] = useState<number[]>([1.85, 1.90, 1.95, 2.00, 2.04]);
  const [newHeight, setNewHeight] = useState('2.08');
  const [athletes, setAthletes] = useState<HighJumpAthlete[]>([
    {id: 'hj1', name: 'Jumper A', openingHeightIdx: 0, cells: {0: 'O', 1: 'XO', 2: 'O', 3: 'XXX'}},
    {id: 'hj2', name: 'Jumper B', openingHeightIdx: 0, cells: {0: 'O', 1: 'O', 2: 'XO', 3: 'XXX'}},
    {id: 'hj3', name: 'Jumper C', openingHeightIdx: 1, cells: {1: 'O', 2: 'O', 3: 'XXO'}},
  ]);

  const evaluated = useMemo(() => evaluateHighJumpCompetition(heights, athletes), [heights, athletes]);

  const appendMark = (id: string, hIdx: number, mark: 'O' | 'X' | '-') => {
    setAthletes((prev) => prev.map((a) => {
      if (a.id !== id) return a;
      const cur = a.cells[hIdx] || '';
      if (cur.length >= 3 || cur.includes('O')) return a;
      return {...a, cells: {...a.cells, [hIdx]: cur + mark}};
    }));
  };

  const clearCell = (id: string, hIdx: number) => {
    setAthletes((prev) => prev.map((a) => (a.id === id ? {...a, cells: {...a.cells, [hIdx]: ''}} : a)));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-center gap-2">
          <div className="flex gap-2 items-center">
            <input type="number" step="0.01" value={newHeight} onChange={(e) => setNewHeight(e.target.value)} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={() => { const h = Number(newHeight); if (h > 0 && !heights.includes(h)) setHeights((p) => [...p, h].sort((a, b) => a - b)); }} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700">+ Add Bar Height (m)</button>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setAthletes((p) => [...p, {id: makeB12Id('hj'), name: `Jumper ${p.length + 1}`, openingHeightIdx: 0, cells: {}}])} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">+ Athlete</button>
            <button type="button" onClick={() => downloadText(buildCsv(['Rank', 'Athlete', 'Highest Cleared', 'Misses @ Top', 'Total Misses', 'Status'], evaluated.map((e) => [e.rank ?? 'NM', e.name, e.highestClearedM?.toFixed(2) ?? 'NM', e.missesAtClearedHeight, e.totalMissesOverall, e.statusText])), 'high-jump-standings.csv', 'text/csv')} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto space-y-3">
          <div className="font-bold text-sm">Official O / X / - Matrix (3 consecutive misses = Elimination · Full Countback Tie-Break)</div>
          <table className="w-full text-left font-mono min-w-[700px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-1.5">Pos</th><th>Athlete</th>
                {heights.map((h) => <th key={h} className="text-center">{h.toFixed(2)}m</th>)}
                <th>Best / Countback</th>
              </tr>
            </thead>
            <tbody>
              {evaluated.map((ev) => {
                const raw = athletes.find((a) => a.id === ev.id)!;
                return (
                  <tr key={ev.id} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="py-2 font-bold">{ev.rank ?? 'NM'}{ev.tiedForFirst ? ' (Tie)' : ''}</td>
                    <td className="font-sans font-semibold">
                      <input value={raw.name} onChange={(e) => setAthletes((p) => p.map((a) => a.id === ev.id ? {...a, name: e.target.value} : a))} className="bg-transparent w-28" />
                    </td>
                    {heights.map((h, hIdx) => {
                      const val = raw.cells[hIdx] || '';
                      return (
                        <td key={h} className="p-1 text-center">
                          <div className="font-bold text-xs mb-1">{val || '·'}</div>
                          <div className="flex justify-center gap-0.5 text-[10px]">
                            <button type="button" onClick={() => appendMark(ev.id, hIdx, 'O')} className="px-1 rounded bg-emerald-600 text-white">O</button>
                            <button type="button" onClick={() => appendMark(ev.id, hIdx, 'X')} className="px-1 rounded bg-rose-600 text-white">X</button>
                            <button type="button" onClick={() => appendMark(ev.id, hIdx, '-')} className="px-1 rounded border border-slate-300 dark:border-slate-700">-</button>
                            <button type="button" onClick={() => clearCell(ev.id, hIdx)} className="px-1 rounded text-slate-400">×</button>
                          </div>
                        </td>
                      );
                    })}
                    <td className="text-[11px]">
                      <strong>{ev.statusText}</strong>
                      <div className="text-slate-500">Top misses: {ev.missesAtClearedHeight} · Total: {ev.totalMissesOverall}</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1271. SWIMMING PACE CALCULATOR
// ============================================================================
const SwimmingPaceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [distM, setDistM] = useState('1500');
  const [timeStr, setTimeStr] = useState('24:30');
  const [poolLen, setPoolLen] = useState('25');
  const [css400, setCss400] = useState('06:10');
  const [css200, setCss200] = useState('02:55');

  const res = useMemo(() => calculateSwimmingPace({
    distanceM: Number(distM),
    timeSec: parseTimeHmsToSec(timeStr) ?? 0,
    poolLengthM: Number(poolLen),
    css400Sec: parseTimeHmsToSec(css400) ?? undefined,
    css200Sec: parseTimeHmsToSec(css200) ?? undefined,
  }), [distM, timeStr, poolLen, css400, css200]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
          <label>Swim Distance (m)<input type="number" value={distM} onChange={(e) => setDistM(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Total Time (MM:SS)<input value={timeStr} onChange={(e) => setTimeStr(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Pool Length
            <select value={poolLen} onChange={(e) => setPoolLen(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="25">25 m (SCM)</option>
              <option value="50">50 m (LCM)</option>
              <option value="22.86">25 yd (SCY)</option>
            </select>
          </label>
          <label>CSS 400m Time<input value={css400} onChange={(e) => setCss400(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>CSS 200m Time<input value={css200} onChange={(e) => setCss200(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Pace / 100m</div><div className="text-xl font-bold text-blue-600 mt-1">{formatClockSeconds(Math.round(res.pacePer100mSec))}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Pace / 100yd</div><div className="text-xl font-bold mt-1">{formatClockSeconds(Math.round(res.pacePer100ydSec))}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Pool Lengths</div><div className="text-xl font-bold mt-1">{res.poolLengths.toFixed(1)}</div><div className="text-[11px] text-slate-400">{res.secPerLength.toFixed(1)} s/length</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Speed</div><div className="text-xl font-bold mt-1">{res.speedMs.toFixed(2)} m/s</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Critical Swim Speed</div><div className="text-xl font-bold text-emerald-600 mt-1">{res.cssPer100mSec ? `${formatClockSeconds(Math.round(res.cssPer100mSec))} /100m` : 'Invalid'}</div></div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1272. SWIMMING LAP COUNTER
// ============================================================================
const SwimmingLapCounterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  interface SwimSession {id: string; kind: 'b13_swim_session'; dateYmd: string; poolLabel: string; laps: number; totalMeters: number; totalSec: number}
  const [poolMeters, setPoolMeters] = useState(25);
  const [poolLabel, setPoolLabel] = useState('25 m');
  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [lapTimestamps, setLapTimestamps] = useState<number[]>([]);
  const [sessions, setSessions] = useState<SwimSession[]>([]);

  useEffect(() => {
    dbGetAll<SwimSession & {kind: string}>('toolState').then((all) =>
      setSessions(all.filter((x) => x.kind === 'b13_swim_session') as SwimSession[])
    );
  }, []);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [running]);

  const lapsCount = lapTimestamps.length;
  const totalMeters = lapsCount * poolMeters;
  const pace100m = totalMeters > 0 && elapsedSec > 0 ? (elapsedSec / totalMeters) * 100 : 0;

  const recordLap = () => setLapTimestamps((p) => [...p, elapsedSec]);

  const saveSession = async () => {
    if (lapsCount === 0) return;
    const item: SwimSession = {id: makeB12Id('swim'), kind: 'b13_swim_session', dateYmd: todayYmd(), poolLabel, laps: lapsCount, totalMeters: Math.round(totalMeters), totalSec: elapsedSec};
    await dbPut('toolState', item);
    setSessions((p) => [item, ...p]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-amber-900 dark:text-amber-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Manual tap-per-lap pool stopwatch only. Browser PWAs cannot perform automatic underwater stroke or turn lap detection without external wearable hardware sensors.</span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white p-6 text-center space-y-4">
          <div className="flex justify-center gap-2">
            {([['25 m', 25], ['50 m', 50], ['25 yd', 22.86]] as const).map(([lbl, m]) => (
              <button key={lbl} type="button" onClick={() => { setPoolLabel(lbl); setPoolMeters(m); }} className={`px-3 py-1 rounded border ${poolLabel === lbl ? 'bg-blue-600 border-blue-500 text-white' : 'border-slate-700 text-slate-300'}`}>{lbl}</button>
            ))}
          </div>
          <div className="font-mono text-5xl font-bold tabular-nums">{formatClockSeconds(elapsedSec)}</div>
          <div className="font-mono text-lg text-sky-400">
            Laps: <strong>{lapsCount}</strong> · Distance: <strong>{Math.round(totalMeters)} m</strong> · Avg Pace: <strong>{pace100m > 0 ? `${formatClockSeconds(Math.round(pace100m))}/100m` : '—'}</strong>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => setRunning((r) => !r)} className="px-4 py-2 rounded-lg bg-slate-800 border border-slate-600 font-semibold inline-flex items-center gap-1">{running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />} {running ? 'Pause' : 'Start Timer'}</button>
            <button type="button" onClick={recordLap} className="px-6 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold">+1 Manual Lap</button>
            <button type="button" onClick={saveSession} disabled={lapsCount === 0} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-40 inline-flex items-center gap-1"><Save className="w-4 h-4" /> Save</button>
            <button type="button" onClick={() => { setRunning(false); setElapsedSec(0); setLapTimestamps([]); }} className="px-3 py-2 rounded-lg border border-slate-700 inline-flex items-center gap-1"><RotateCcw className="w-3.5 h-3.5" /> Reset</button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
            <div className="font-bold text-sm">Lap Splits</div>
            {lapTimestamps.length === 0 ? <p className="text-slate-500">Tap +1 Manual Lap after each pool length.</p> : (
              <div className="max-h-40 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 font-mono">
                {lapTimestamps.map((ts, i) => {
                  const prev = i === 0 ? 0 : lapTimestamps[i - 1];
                  return <div key={i} className="py-1 flex justify-between"><span>Lap {i + 1} ({Math.round((i + 1) * poolMeters)} m)</span><span>Split: <strong>{formatClockSeconds(ts - prev)}</strong> · Total: {formatClockSeconds(ts)}</span></div>;
                })}
              </div>
            )}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
            <div className="font-bold text-sm">Saved Swim Logs ({sessions.length})</div>
            {sessions.map((s) => (
              <div key={s.id} className="py-1 flex justify-between border-b border-slate-100 dark:border-slate-800/60 font-mono">
                <span>{s.dateYmd} · {s.laps} laps ({s.totalMeters} m) in {formatClockSeconds(s.totalSec)}</span>
                <button type="button" onClick={async () => { await dbDelete('toolState', s.id); setSessions((p) => p.filter((x) => x.id !== s.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1273. CYCLING SPEED & PERFORMANCE CALCULATOR
// ============================================================================
const CyclingPerformanceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  interface RideLog {id: string; kind: 'b13_cycling_log'; dateYmd: string; distKm: number; durStr: string; speedKmh: number; notes: string}
  const [distKm, setDistKm] = useState('42');
  const [durStr, setDurStr] = useState('1:20:00');
  const [chainring, setChainring] = useState('50');
  const [cog, setCog] = useState('17');
  const [wheelMm, setWheelMm] = useState('2105');
  const [cadence, setCadence] = useState('90');
  const [riderKg, setRiderKg] = useState('72');
  const [bikeKg, setBikeKg] = useState('8.5');
  const [gradPct, setGradPct] = useState('1.5');
  const [wattsIn, setWattsIn] = useState('230');
  const [notes, setNotes] = useState('Morning tempo loop');
  const [rides, setRides] = useState<RideLog[]>([]);

  useEffect(() => {
    dbGetAll<RideLog & {kind: string}>('toolState').then((all) =>
      setRides(all.filter((x) => x.kind === 'b13_cycling_log') as RideLog[])
    );
  }, []);

  const durSec = parseTimeHmsToSec(durStr) ?? 0;
  const res = useMemo(() => calculateCyclingPerformance({
    distanceKm: Number(distKm),
    durationSec: durSec,
    chainringTeeth: Number(chainring),
    cogTeeth: Number(cog),
    wheelCircumMm: Number(wheelMm),
    cadenceRpm: Number(cadence),
    riderKg: Number(riderKg),
    bikeKg: Number(bikeKg),
    gradientPct: Number(gradPct),
    wattsInput: Number(wattsIn),
  }), [distKm, durSec, chainring, cog, wheelMm, cadence, riderKg, bikeKg, gradPct, wattsIn]);

  const logRide = async () => {
    const item: RideLog = {id: makeB12Id('ride'), kind: 'b13_cycling_log', dateYmd: todayYmd(), distKm: Number(distKm), durStr, speedKmh: Number(res.speedKmh.toFixed(1)), notes};
    await dbPut('toolState', item);
    setRides((p) => [item, ...p]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
          <label>Distance (km)<input type="number" step="0.1" value={distKm} onChange={(e) => setDistKm(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Elapsed (HH:MM:SS)<input value={durStr} onChange={(e) => setDurStr(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Chainring / Cog<div className="flex gap-1 mt-1"><input type="number" value={chainring} onChange={(e) => setChainring(e.target.value)} className="w-1/2 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" value={cog} onChange={(e) => setCog(e.target.value)} className="w-1/2 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
          <label>Wheel Circ (mm)<input type="number" value={wheelMm} onChange={(e) => setWheelMm(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Cadence (RPM)<input type="number" value={cadence} onChange={(e) => setCadence(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Rider Mass (kg)<input type="number" value={riderKg} onChange={(e) => setRiderKg(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Bike Mass (kg)<input type="number" step="0.5" value={bikeKg} onChange={(e) => setBikeKg(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Avg Grade (%)<input type="number" step="0.5" value={gradPct} onChange={(e) => setGradPct(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Power (W)<input type="number" value={wattsIn} onChange={(e) => setWattsIn(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <div className="flex items-end"><button type="button" onClick={logRide} className="w-full h-8 rounded bg-blue-600 text-white font-semibold">Log Ride</button></div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Speed</div><div className="text-xl font-bold text-blue-600 mt-1">{res.speedKmh.toFixed(1)} km/h</div><div className="text-[11px] text-slate-400">{res.speedMph.toFixed(1)} mph · {res.paceMinPerKm.toFixed(2)} min/km</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Gearing</div><div className="text-xl font-bold mt-1">{res.gearRatio.toFixed(2)}:1</div><div className="text-[11px] text-slate-400">{res.gearInches.toFixed(1)}&quot; · {res.developmentM.toFixed(2)} m rollout</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Cadence Speed</div><div className="text-xl font-bold mt-1">{res.cadenceSpeedKmh.toFixed(1)} km/h</div><div className="text-[11px] text-slate-400">at {cadence} RPM</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">W/kg &amp; Model Watts</div><div className="text-xl font-bold text-emerald-600 mt-1">{res.wattsPerKg.toFixed(2)} W/kg</div><div className="text-[11px] text-slate-400">Steady est: ~{Math.round(res.estimatedSteadyWatts)} W</div></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-slate-600 dark:text-slate-400">
          Steady-state power estimate assumes calm wind, CdA 0.34 m², Crr 0.0045, and 97% drivetrain efficiency — informational estimate only, not direct power-meter telemetry.
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex gap-2 items-center"><span className="font-bold text-sm">Manual Ride Log ({rides.length})</span><input value={notes} onChange={(e) => setNotes(e.target.value)} className="ml-auto h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          {rides.map((r) => (
            <div key={r.id} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60 font-mono">
              <span>{r.dateYmd} · {r.distKm} km in {r.durStr} ({r.speedKmh} km/h) — {r.notes}</span>
              <button type="button" onClick={async () => { await dbDelete('toolState', r.id); setRides((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1274. SPORTS TRAINING LOAD JOURNAL
// ============================================================================
const TrainingLoadJournalTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sessions, setSessions] = useState<TrainingLoadSession[]>([]);
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [sport, setSport] = useState('Running');
  const [durationMin, setDurationMin] = useState('50');
  const [rpe, setRpe] = useState('7');
  const [notes, setNotes] = useState('Threshold intervals');

  useEffect(() => {
    dbGetAll<TrainingLoadSession & {kind: string}>('toolState').then((all) =>
      setSessions(all.filter((x) => x.kind === 'b13_training_load').sort((a, b) => b.createdAt - a.createdAt) as TrainingLoadSession[])
    );
  }, []);

  const summary = useMemo(() => summarizeTrainingLoad(sessions, todayYmd()), [sessions]);
  const maxBar = Math.max(100, ...summary.weeklySeries.map((w) => w.load));

  const addSession = async () => {
    const dur = Math.max(1, Number(durationMin) || 30);
    const r = Math.min(10, Math.max(1, Number(rpe) || 5));
    const item: TrainingLoadSession = {
      id: makeB12Id('srpe'),
      kind: 'b13_training_load',
      dateYmd,
      sport: sport.trim() || 'Training',
      durationMin: dur,
      rpe: r,
      srpeLoad: dur * r,
      notes: notes.trim(),
      createdAt: Date.now(),
    };
    await dbPut('toolState', item);
    setSessions((p) => [item, ...p]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-amber-900 dark:text-amber-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Simple manual Session RPE (Duration × RPE) workload estimates only — not clinical diagnostics, injury prediction, or professional sports medicine assessment.</span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
          <label>Date<input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Sport / Activity<input value={sport} onChange={(e) => setSport(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Duration (min)<input type="number" min={1} value={durationMin} onChange={(e) => setDurationMin(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Session RPE (1–10)<input type="number" min={1} max={10} value={rpe} onChange={(e) => setRpe(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <div className="flex items-end"><button type="button" onClick={addSession} className="w-full h-8 rounded bg-blue-600 text-white font-semibold">Log ({(Number(durationMin) || 0) * (Number(rpe) || 0)} AU)</button></div>
          <label className="col-span-full">Notes<input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="grid grid-cols-3 gap-2 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">7-Day Acute</div><div className="text-xl font-bold text-blue-600 mt-1">{summary.acute7d} AU</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">28-Day Avg/Wk</div><div className="text-xl font-bold mt-1">{Math.round(summary.chronicWeekly28d)} AU</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Workload Ratio</div><div className="text-xl font-bold text-emerald-600 mt-1">{summary.ratio !== null ? summary.ratio.toFixed(2) : '—'}</div></div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="font-bold mb-2">4-Week Manual Workload Trend (AU)</div>
            <svg viewBox="0 0 360 90" className="w-full h-24">
              {summary.weeklySeries.map((wk, idx) => {
                const bh = Math.max(4, (wk.load / maxBar) * 58);
                const x = 25 + idx * 82;
                return (
                  <g key={wk.weekLabel}>
                    <rect x={x} y={64 - bh} width={44} height={bh} rx={4} fill="#2563eb" />
                    <text x={x + 22} y={59 - bh} textAnchor="middle" fontSize="9" fill="#64748b">{wk.load}</text>
                    <text x={x + 22} y={80} textAnchor="middle" fontSize="9" fill="#64748b">{wk.weekLabel}</text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center"><span className="font-bold text-sm">Logged Sessions ({sessions.length})</span><button type="button" onClick={() => downloadText(buildCsv(['Date', 'Sport', 'Minutes', 'RPE', 'sRPE Load', 'Notes'], sessions.map((s) => [s.dateYmd, s.sport, s.durationMin, s.rpe, s.srpeLoad, s.notes])), 'training-load.csv', 'text/csv')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export CSV</button></div>
          {sessions.map((s) => (
            <div key={s.id} className="py-1.5 flex justify-between border-b border-slate-100 dark:border-slate-800/60 font-mono">
              <span>{s.dateYmd} · {s.sport} · {s.durationMin}m × RPE {s.rpe} = <strong>{s.srpeLoad} AU</strong> <span className="font-sans text-slate-500">({s.notes})</span></span>
              <button type="button" onClick={async () => { await dbDelete('toolState', s.id); setSessions((p) => p.filter((x) => x.id !== s.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1275. SPORTS & ATHLETICS DASHBOARD
// ============================================================================
const SportsDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [counts, setCounts] = useState({matches: 0, brackets: 0, fixtures: 0, pbs: 0, swim: 0, rides: 0, load: 0});
  const [acuteLoad, setAcuteLoad] = useState(0);
  const [allRecords, setAllRecords] = useState<Array<{id: string; kind: string}>>([]);

  useEffect(() => {
    dbGetAll<{id: string; kind: string} & Omit<Partial<TrainingLoadSession>, 'kind'>>('toolState').then((all) => {
      const b13 = all.filter((x) => typeof x.kind === 'string' && x.kind.startsWith('b13_'));
      setAllRecords(b13);
      const loads = b13.filter((x) => x.kind === 'b13_training_load') as TrainingLoadSession[];
      setAcuteLoad(summarizeTrainingLoad(loads, todayYmd()).acute7d);
      setCounts({
        matches: b13.filter((x) => x.kind === 'b13_sports_match').length,
        brackets: b13.filter((x) => x.kind === 'b13_tournament_bracket').length,
        fixtures: b13.filter((x) => x.kind === 'b13_sports_fixture').length,
        pbs: b13.filter((x) => x.kind === 'b13_athletics_pb').length,
        swim: b13.filter((x) => x.kind === 'b13_swim_session').length,
        rides: b13.filter((x) => x.kind === 'b13_cycling_log').length,
        load: loads.length,
      });
    });
  }, []);

  const quickTools = [
    {id: 'b13-1251-sports-scoreboard', label: 'Sports Scoreboard'},
    {id: 'b13-1252-match-timer-period-controller', label: 'Match Timer'},
    {id: 'b13-1253-tournament-bracket-generator', label: 'Tournament Brackets'},
    {id: 'b13-1257-cricket-scorecard', label: 'Cricket Scorecard'},
    {id: 'b13-1262-tennis-scoreboard', label: 'Tennis Scoreboard'},
    {id: 'b13-1267-race-split-calculator', label: 'Race Splits'},
    {id: 'b13-1270-high-jump-competition-tracker', label: 'High Jump Matrix'},
    {id: 'b13-1274-sports-training-load-journal', label: 'Training Load Journal'},
    {id: 'b6-512-running-pace', label: 'Running Pace (#512)'},
  ];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Saved Matches &amp; Brackets</div><div className="text-2xl font-bold mt-1">{counts.matches + counts.brackets}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Scheduled Fixtures</div><div className="text-2xl font-bold mt-1">{counts.fixtures}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">PBs, Swim &amp; Ride Logs</div><div className="text-2xl font-bold mt-1">{counts.pbs + counts.swim + counts.rides}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">7-Day Manual Load</div><div className="text-2xl font-bold text-blue-600 mt-1">{acuteLoad} AU</div></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">Sports &amp; Athletics Quick Launch</h3>
            <button type="button" onClick={() => downloadText(JSON.stringify(allRecords, null, 2), 'sports-suite-backup.json', 'application/json')} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Backup Local Records (JSON)</button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {quickTools.map((qt) => (
              <button key={qt.id} type="button" onClick={() => onOpenTool?.(qt.id)} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-500 flex items-center justify-between text-left font-medium">
                <span>{qt.label}</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch13SportsPartB(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b13-1267': return <RaceSplitTool {...props} />;
    case 'b13-1268': return <AthleticsPerformanceTool {...props} />;
    case 'b13-1269': return <LongJumpRegisterTool {...props} />;
    case 'b13-1270': return <HighJumpTrackerTool {...props} />;
    case 'b13-1271': return <SwimmingPaceTool {...props} />;
    case 'b13-1272': return <SwimmingLapCounterTool {...props} />;
    case 'b13-1273': return <CyclingPerformanceTool {...props} />;
    case 'b13-1274': return <TrainingLoadJournalTool {...props} />;
    case 'b13-1275': return <SportsDashboardTool {...props} />;
    default: return null;
  }
}
