import React, {useEffect, useMemo, useRef, useState} from 'react';
import {AlertTriangle, Download, Maximize2, Pause, Play, Plus, RotateCcw, Save, Trash2, Trophy, Undo2, Volume2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {buildCsv, buildSimpleIcs, makeB12Id, todayYmd} from './batch12PetEngines';
import {
  calculateCricketRunRates,
  computeLeagueStandings,
  computeRoundRobinStandings,
  createInitialBadmintonState,
  createInitialTableTennisState,
  createInitialTennisState,
  createInitialVolleyballState,
  detectScheduleConflicts,
  formatClockSeconds,
  formatTennisPointLabel,
  generateRoundRobinFixtures,
  generateSingleEliminationBracket,
  parseCricketOvers,
  scoreBadmintonPoint,
  scoreTableTennisPoint,
  scoreTennisPoint,
  scoreVolleyballPoint,
  summarizeCricketCareer,
  updateBracketMatchScore,
  type BadmintonState,
  type BracketMatch,
  type CricketInningsRecord,
  type LeagueRowInput,
  type LeagueTieBreaker,
  type RoundRobinFixture,
  type ScheduledFixture,
  type SportsMatchLogItem,
  type TableTennisState,
  type TennisState,
  type VolleyballState,
} from './batch13SportsEngines';

// ============================================================================
// 1251. SPORTS SCOREBOARD
// ============================================================================
const SportsScoreboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const presets: Record<string, {periodName: string; increments: number[]}> = {
    Football: {periodName: 'Half', increments: [1]},
    Basketball: {periodName: 'Quarter', increments: [1, 2, 3]},
    Rugby: {periodName: 'Half', increments: [2, 3, 5]},
    Hockey: {periodName: 'Period', increments: [1]},
    Custom: {periodName: 'Period', increments: [1, 2, 3, 5]},
  };
  const [sport, setSport] = useState<string>('Basketball');
  const [teamA, setTeamA] = useState('Home Tigers');
  const [teamB, setTeamB] = useState('Away Falcons');
  const [scoreA, setScoreA] = useState(0);
  const [scoreB, setScoreB] = useState(0);
  const [foulsA, setFoulsA] = useState(0);
  const [foulsB, setFoulsB] = useState(0);
  const [timeoutsA, setTimeoutsA] = useState(3);
  const [timeoutsB, setTimeoutsB] = useState(3);
  const [period, setPeriod] = useState(1);
  const [status, setStatus] = useState('In Progress');
  const [history, setHistory] = useState<Array<{scoreA: number; scoreB: number}>>([]);
  const [savedLogs, setSavedLogs] = useState<SportsMatchLogItem[]>([]);
  const boardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    dbGetAll<SportsMatchLogItem>('toolState').then((all) =>
      setSavedLogs(all.filter((x) => x.kind === 'b13_sports_match').sort((a, b) => b.createdAt - a.createdAt))
    );
  }, []);

  const addPoints = (side: 'A' | 'B', pts: number) => {
    setHistory((h) => [...h.slice(-30), {scoreA, scoreB}]);
    if (side === 'A') setScoreA((s) => Math.max(0, s + pts));
    else setScoreB((s) => Math.max(0, s + pts));
  };

  const undo = () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setScoreA(prev.scoreA);
    setScoreB(prev.scoreB);
    setHistory((h) => h.slice(0, -1));
  };

  const saveMatch = async () => {
    const item: SportsMatchLogItem = {
      id: makeB12Id('match'),
      kind: 'b13_sports_match',
      sport,
      teamA: teamA.trim() || 'Team A',
      teamB: teamB.trim() || 'Team B',
      scoreA,
      scoreB,
      periodLabel: `${presets[sport]?.periodName || 'Period'} ${period} · ${status}`,
      dateYmd: todayYmd(),
      notes: `Fouls ${foulsA}-${foulsB}`,
      createdAt: Date.now(),
    };
    await dbPut('toolState', item);
    setSavedLogs((p) => [item, ...p]);
  };

  const cfg = presets[sport] || presets.Custom;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center gap-3 justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <label className="font-semibold">Sport:
              <select value={sport} onChange={(e) => setSport(e.target.value)} className="ml-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {Object.keys(presets).map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            <label className="font-semibold">Status:
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="ml-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option>Pre-Match</option>
                <option>In Progress</option>
                <option>Halftime / Break</option>
                <option>Final</option>
              </select>
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={undo} disabled={history.length === 0} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40 inline-flex items-center gap-1"><Undo2 className="w-3.5 h-3.5" /> Undo</button>
            <button type="button" onClick={() => { setScoreA(0); setScoreB(0); setFoulsA(0); setFoulsB(0); setPeriod(1); setHistory([]); }} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><RotateCcw className="w-3.5 h-3.5" /> Reset</button>
            <button type="button" onClick={() => boardRef.current?.requestFullscreen?.().catch(() => {})} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Maximize2 className="w-3.5 h-3.5" /> Fullscreen</button>
            <button type="button" onClick={saveMatch} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Save className="w-3.5 h-3.5" /> Save Record</button>
          </div>
        </div>

        <div ref={boardRef} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white p-6 space-y-5">
          <div className="flex items-center justify-between text-slate-300">
            <span className="uppercase tracking-wider font-semibold">{sport} · {status}</span>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setPeriod((p) => Math.max(1, p - 1))} className="px-2 py-0.5 rounded border border-slate-700">−</button>
              <span className="font-mono font-bold text-amber-400">{cfg.periodName} {period}</span>
              <button type="button" onClick={() => setPeriod((p) => p + 1)} className="px-2 py-0.5 rounded border border-slate-700">+</button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-center">
            {([
              {side: 'A' as const, name: teamA, setName: setTeamA, score: scoreA, fouls: foulsA, setFouls: setFoulsA, to: timeoutsA, setTo: setTimeoutsA, accent: 'text-sky-400'},
              {side: 'B' as const, name: teamB, setName: setTeamB, score: scoreB, fouls: foulsB, setFouls: setFoulsB, to: timeoutsB, setTo: setTimeoutsB, accent: 'text-rose-400'},
            ]).map((tm) => (
              <div key={tm.side} className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 text-center space-y-3">
                <input value={tm.name} onChange={(e) => tm.setName(e.target.value)} aria-label={`Team ${tm.side} name`} className="w-full text-center bg-transparent border-b border-slate-700 pb-1 text-base font-bold focus:outline-none" />
                <div className={`font-mono text-6xl font-bold tabular-nums ${tm.accent}`}>{tm.score}</div>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {cfg.increments.map((inc) => (
                    <button key={inc} type="button" onClick={() => addPoints(tm.side, inc)} className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-mono font-bold">+{inc}</button>
                  ))}
                  <button type="button" onClick={() => addPoints(tm.side, -1)} className="px-2.5 py-1.5 rounded border border-slate-700 text-slate-300 font-mono">−1</button>
                </div>
                <div className="flex justify-center gap-4 text-[11px] text-slate-300 pt-1">
                  <span>Fouls: <strong className="font-mono">{tm.fouls}</strong> <button type="button" onClick={() => tm.setFouls((f) => f + 1)} className="ml-1 px-1.5 rounded bg-slate-800">+1</button></span>
                  <span>Timeouts: <strong className="font-mono">{tm.to}</strong> <button type="button" onClick={() => tm.setTo((t) => Math.max(0, t - 1))} className="ml-1 px-1.5 rounded bg-slate-800">Use</button></span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm">Saved Match Records ({savedLogs.length})</h3>
            <button type="button" onClick={() => downloadText(buildCsv(['Date', 'Sport', 'Team A', 'Score A', 'Team B', 'Score B', 'Period/Status', 'Notes'], savedLogs.map((l) => [l.dateYmd, l.sport, l.teamA, l.scoreA, l.teamB, l.scoreB, l.periodLabel, l.notes])), 'sports-scoreboard-logs.csv', 'text/csv')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> CSV</button>
          </div>
          {savedLogs.length === 0 ? <p className="text-slate-500">No saved match records yet.</p> : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-48 overflow-y-auto">
              {savedLogs.map((l) => (
                <div key={l.id} className="py-1.5 flex items-center justify-between gap-2">
                  <span><strong className="font-mono">{l.dateYmd}</strong> · {l.sport} · <strong>{l.teamA} {l.scoreA}</strong> – <strong>{l.scoreB} {l.teamB}</strong> <span className="text-slate-500">({l.periodLabel})</span></span>
                  <button type="button" onClick={async () => { await dbDelete('toolState', l.id); setSavedLogs((p) => p.filter((x) => x.id !== l.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1252. MATCH TIMER & PERIOD CONTROLLER
// ============================================================================
const MatchTimerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<'down' | 'up'>('down');
  const [periodCount, setPeriodCount] = useState(2);
  const [periodMinutes, setPeriodMinutes] = useState(45);
  const [currentPeriod, setCurrentPeriod] = useState(1);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [running, setRunning] = useState(false);
  const [stoppageRunning, setStoppageRunning] = useState(false);
  const [stoppageSec, setStoppageSec] = useState(0);
  const [inBreak, setInBreak] = useState(false);
  const [halftimeMinutes, setHalftimeMinutes] = useState(15);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const playBuzzer = () => {
    if (!soundEnabled) return;
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = 440;
      g.gain.setValueAtTime(0.18, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.9);
      osc.connect(g).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.95);
      osc.onended = () => ctx.close();
    } catch {}
  };

  const targetSec = (inBreak ? halftimeMinutes : periodMinutes) * 60;

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setElapsedSec((s) => {
        const next = s + 1;
        if (next === targetSec) playBuzzer();
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, targetSec, soundEnabled]);

  useEffect(() => {
    if (!stoppageRunning) return;
    const id = setInterval(() => setStoppageSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [stoppageRunning]);

  const displaySec = mode === 'down' ? Math.max(0, targetSec - elapsedSec) : elapsedSec;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
          <label>Clock Mode
            <select value={mode} onChange={(e) => setMode(e.target.value as 'down' | 'up')} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="down">Count-Down</option>
              <option value="up">Count-Up (Football)</option>
            </select>
          </label>
          <label>Periods<input type="number" min={1} max={12} value={periodCount} onChange={(e) => setPeriodCount(Math.max(1, Number(e.target.value)))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Period Min<input type="number" min={1} max={90} value={periodMinutes} onChange={(e) => setPeriodMinutes(Math.max(1, Number(e.target.value)))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Break Min<input type="number" min={1} max={30} value={halftimeMinutes} onChange={(e) => setHalftimeMinutes(Math.max(1, Number(e.target.value)))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="flex items-end gap-2 pb-1.5">
            <input type="checkbox" checked={soundEnabled} onChange={(e) => setSoundEnabled(e.target.checked)} />
            <span>Period Buzzer</span>
          </label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white p-6 text-center space-y-4">
          <div className="text-sm font-semibold text-amber-400">
            {inBreak ? 'Halftime / Interval Break' : `Period ${currentPeriod} of ${periodCount}`}
          </div>
          <div className="font-mono text-6xl font-bold tabular-nums">{formatClockSeconds(displaySec)}</div>
          <div className="text-slate-300 font-mono">
            Stoppage / Added Time: <strong className="text-emerald-400">+{formatClockSeconds(stoppageSec)}</strong>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => setRunning((r) => !r)} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5">
              {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />} {running ? 'Pause Clock' : 'Start Clock'}
            </button>
            <button type="button" onClick={() => setStoppageRunning((r) => !r)} className={`px-3 py-2 rounded-lg font-semibold ${stoppageRunning ? 'bg-amber-600 text-white' : 'border border-slate-700 text-slate-200'}`}>
              {stoppageRunning ? 'Pause Stoppage' : 'Record Stoppage'}
            </button>
            <button type="button" onClick={() => { setRunning(false); setInBreak((b) => !b); setElapsedSec(0); }} className="px-3 py-2 rounded-lg border border-slate-700 text-slate-200">
              {inBreak ? 'Resume Play Period' : 'Switch to Break'}
            </button>
            <button type="button" onClick={() => { setRunning(false); setElapsedSec(0); setStoppageSec(0); setCurrentPeriod((p) => Math.min(periodCount, p + 1)); setInBreak(false); }} className="px-3 py-2 rounded-lg border border-slate-700 text-slate-200">
              Next Period
            </button>
            <button type="button" onClick={() => { setRunning(false); setStoppageRunning(false); setElapsedSec(0); setStoppageSec(0); setCurrentPeriod(1); setInBreak(false); }} className="px-3 py-2 rounded-lg border border-slate-700 text-slate-200 inline-flex items-center gap-1">
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
            <button type="button" onClick={playBuzzer} className="px-3 py-2 rounded-lg border border-slate-700 text-slate-200 inline-flex items-center gap-1"><Volume2 className="w-3.5 h-3.5" /> Test Buzzer</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1253. TOURNAMENT BRACKET GENERATOR
// ============================================================================
const TournamentBracketTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [title, setTitle] = useState('Summer Cup Knockout');
  const [namesText, setNamesText] = useState('Lions\nEagles\nSharks\nWolves\nHawks\nBears\nBulls\nFoxes');
  const [rounds, setRounds] = useState<BracketMatch[][]>(() =>
    generateSingleEliminationBracket(['Lions', 'Eagles', 'Sharks', 'Wolves', 'Hawks', 'Bears', 'Bulls', 'Foxes']).rounds
  );
  const [savedNotice, setSavedNotice] = useState('');

  const teamsCount = namesText.split('\n').map((s) => s.trim()).filter(Boolean).length;
  const champion = rounds.length > 0 ? rounds[rounds.length - 1][0]?.winner : null;

  const rebuild = () => {
    const list = namesText.split('\n').map((s) => s.trim()).filter(Boolean);
    if (list.length < 2 || list.length > 32) return;
    setRounds(generateSingleEliminationBracket(list).rounds);
    setSavedNotice('');
  };

  const buildBracketSvg = () => {
    const colW = 210;
    const matchH = 56;
    const gapY = 20;
    const totalMatchesR0 = rounds[0]?.length || 1;
    const h = Math.max(200, totalMatchesR0 * (matchH + gapY) + 40);
    const w = Math.max(400, rounds.length * colW + 40);
    const parts = [`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="sans-serif" font-size="11">`];
    parts.push(`<rect width="${w}" height="${h}" fill="#ffffff"/>`);
    rounds.forEach((rnd, r) => {
      const stepY = (matchH + gapY) * Math.pow(2, r);
      const offsetY = stepY / 2 - matchH / 2 + 20;
      rnd.forEach((m, idx) => {
        const x = 20 + r * colW;
        const y = offsetY + idx * stepY;
        parts.push(`<rect x="${x}" y="${y}" width="175" height="${matchH}" rx="6" fill="#f8fafc" stroke="#cbd5e1"/>`);
        parts.push(`<text x="${x + 8}" y="${y + 20}" fill="#0f172a">${(m.teamA || 'TBD').slice(0, 18)} (${m.scoreA || '-'})</text>`);
        parts.push(`<line x1="${x}" y1="${y + 28}" x2="${x + 175}" y2="${y + 28}" stroke="#e2e8f0"/>`);
        parts.push(`<text x="${x + 8}" y="${y + 46}" fill="#0f172a">${(m.teamB || 'TBD').slice(0, 18)} (${m.scoreB || '-'})</text>`);
      });
    });
    parts.push('</svg>');
    return parts.join('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <label className="block font-semibold">Tournament Name
              <input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <label className="block font-semibold">Seeded Participants (2–32, 1 per line · {teamsCount} entered)
              <textarea value={namesText} onChange={(e) => setNamesText(e.target.value)} rows={6} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={rebuild} disabled={teamsCount < 2 || teamsCount > 32} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold disabled:opacity-40">Generate Bracket</button>
              <button type="button" onClick={() => downloadText(buildBracketSvg(), `${title.toLowerCase().replace(/\s+/g, '-')}-bracket.svg`, 'image/svg+xml')} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">Export SVG</button>
              <button type="button" onClick={async () => { await dbPut('toolState', {id: makeB12Id('brk'), kind: 'b13_tournament_bracket', title, rounds, createdAt: Date.now()}); setSavedNotice('Saved bracket locally.'); }} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">Save</button>
            </div>
            {teamsCount > 32 && <p className="text-rose-600">Maximum 32 teams supported for clear bracket layout.</p>}
            {savedNotice && <p className="text-emerald-600">{savedNotice}</p>}
          </div>

          <div className="md:col-span-2 overflow-x-auto">
            {champion && (
              <div className="mb-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-2.5 flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200">
                <Trophy className="w-4 h-4" /> Champion: {champion}
              </div>
            )}
            <div className="flex gap-4 min-w-max pb-2">
              {rounds.map((rnd, rIdx) => (
                <div key={rIdx} className="w-52 space-y-3">
                  <div className="font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider text-[11px]">
                    {rIdx === rounds.length - 1 ? 'Final' : rIdx === rounds.length - 2 ? 'Semifinals' : `Round ${rIdx + 1}`}
                  </div>
                  {rnd.map((m) => (
                    <div key={m.id} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2 space-y-1.5">
                      {(['A', 'B'] as const).map((side) => {
                        const tName = side === 'A' ? m.teamA : m.teamB;
                        const sVal = side === 'A' ? m.scoreA : m.scoreB;
                        const isWin = tName && m.winner === tName;
                        return (
                          <div key={side} className="flex items-center gap-1.5">
                            <button type="button" disabled={!tName || tName === 'BYE'} onClick={() => setRounds((prev) => updateBracketMatchScore(prev, m.roundIdx, m.matchIdx, m.scoreA, m.scoreB, tName))} className={`flex-1 text-left truncate px-1.5 py-0.5 rounded ${isWin ? 'bg-emerald-100 dark:bg-emerald-900/40 font-bold text-emerald-800 dark:text-emerald-200' : ''}`}>
                              {tName || 'TBD'}
                            </button>
                            <input
                              type="number"
                              value={sVal}
                              disabled={!tName || tName === 'BYE'}
                              onChange={(e) => {
                                const val = e.target.value;
                                setRounds((prev) => updateBracketMatchScore(prev, m.roundIdx, m.matchIdx, side === 'A' ? val : m.scoreA, side === 'B' ? val : m.scoreB));
                              }}
                              aria-label="Match score"
                              className="w-12 h-6 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-center"
                            />
                          </div>
                        );
                      })}
                    </div>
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

// ============================================================================
// 1254. ROUND-ROBIN TOURNAMENT PLANNER
// ============================================================================
const RoundRobinTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [teamsText, setTeamsText] = useState('Arsenal\nChelsea\nLiverpool\nMan City\nTottenham');
  const [legs, setLegs] = useState<1 | 2>(1);
  const [winPts, setWinPts] = useState(3);
  const [drawPts, setDrawPts] = useState(1);
  const [fixtures, setFixtures] = useState<RoundRobinFixture[]>(() =>
    generateRoundRobinFixtures(['Arsenal', 'Chelsea', 'Liverpool', 'Man City', 'Tottenham'], 1)
  );

  const teamList = useMemo(() => teamsText.split('\n').map((s) => s.trim()).filter(Boolean), [teamsText]);
  const standings = useMemo(() => computeRoundRobinStandings(teamList, fixtures, winPts, drawPts, 0), [teamList, fixtures, winPts, drawPts]);

  const regenerate = () => setFixtures(generateRoundRobinFixtures(teamList, legs));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <label className="block font-semibold">Participants (1 per line, odd adds BYE)
              <textarea value={teamsText} onChange={(e) => setTeamsText(e.target.value)} rows={6} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
            <div className="grid grid-cols-3 gap-2">
              <label>Rounds
                <select value={legs} onChange={(e) => setLegs(Number(e.target.value) as 1 | 2)} className="w-full h-8 px-1 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value={1}>Single (1×)</option>
                  <option value={2}>Double (2×)</option>
                </select>
              </label>
              <label>Win Pts<input type="number" value={winPts} onChange={(e) => setWinPts(Number(e.target.value))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Draw Pts<input type="number" value={drawPts} onChange={(e) => setDrawPts(Number(e.target.value))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={regenerate} disabled={teamList.length < 2} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold disabled:opacity-40">Generate Fixtures</button>
              <button type="button" onClick={() => downloadText(buildCsv(['Round', 'Home', 'Home Score', 'Away Score', 'Away'], fixtures.map((f) => [f.round, f.home, f.homeScore, f.awayScore, f.away])), 'round-robin-fixtures.csv', 'text/csv')} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
            </div>
          </div>

          <div className="md:col-span-2 space-y-3">
            <div className="font-bold text-sm">Live Standings</div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse font-mono tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-1 px-2">#</th><th className="py-1 px-2">Team</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>GD</th><th className="px-2">Pts</th>
                  </tr>
                </thead>
                <tbody>
                  {standings.map((r) => (
                    <tr key={r.team} className="border-b border-slate-100 dark:border-slate-800/70">
                      <td className="py-1 px-2">{r.rank}</td>
                      <td className="py-1 px-2 font-sans font-semibold">{r.team}</td>
                      <td>{r.played}</td><td>{r.wins}</td><td>{r.draws}</td><td>{r.losses}</td><td>{r.gf}</td><td>{r.ga}</td><td>{r.gd >= 0 ? `+${r.gd}` : r.gd}</td>
                      <td className="px-2 font-bold text-blue-600">{r.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold text-sm">Berger Fixtures ({fixtures.length})</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {fixtures.map((fx, idx) => (
              <div key={fx.id} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2 flex items-center gap-1.5">
                <span className="font-mono text-[10px] text-slate-500 w-7">R{fx.round}</span>
                <span className="flex-1 truncate text-right font-medium">{fx.home}</span>
                <input type="number" value={fx.homeScore} onChange={(e) => setFixtures((prev) => prev.map((x, i) => (i === idx ? {...x, homeScore: e.target.value} : x)))} className="w-10 h-7 text-center rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
                <span>–</span>
                <input type="number" value={fx.awayScore} onChange={(e) => setFixtures((prev) => prev.map((x, i) => (i === idx ? {...x, awayScore: e.target.value} : x)))} className="w-10 h-7 text-center rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
                <span className="flex-1 truncate font-medium">{fx.away}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1255. LEAGUE TABLE CALCULATOR
// ============================================================================
const LeagueTableTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [winPts, setWinPts] = useState(3);
  const [drawPts, setDrawPts] = useState(1);
  const [lossPts, setLossPts] = useState(0);
  const [tieBreaker, setTieBreaker] = useState<LeagueTieBreaker>('points_gd_gf');
  const [rows, setRows] = useState<LeagueRowInput[]>([
    {team: 'United FC', wins: 12, draws: 3, losses: 2, gf: 34, ga: 14, bonus: 0, recentForm: 'WWDWW'},
    {team: 'City Rovers', wins: 11, draws: 4, losses: 2, gf: 36, ga: 15, bonus: 0, recentForm: 'WDWWW'},
    {team: 'Metro Athletic', wins: 11, draws: 4, losses: 2, gf: 29, ga: 13, bonus: 0, recentForm: 'WWLDW'},
    {team: 'Harbor Rangers', wins: 7, draws: 5, losses: 5, gf: 21, ga: 20, bonus: 0, recentForm: 'DLWWD'},
  ]);

  const sorted = useMemo(() => computeLeagueStandings(rows, {winPts, drawPts, lossPts, tieBreaker}), [rows, winPts, drawPts, lossPts, tieBreaker]);

  const updateRow = (idx: number, patch: Partial<LeagueRowInput>) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? {...r, ...patch} : r)));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-end justify-between">
          <div className="flex flex-wrap gap-2">
            <label>Win Pts<input type="number" value={winPts} onChange={(e) => setWinPts(Number(e.target.value))} className="w-16 h-8 px-2 mt-1 block rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Draw Pts<input type="number" value={drawPts} onChange={(e) => setDrawPts(Number(e.target.value))} className="w-16 h-8 px-2 mt-1 block rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Loss Pts<input type="number" value={lossPts} onChange={(e) => setLossPts(Number(e.target.value))} className="w-16 h-8 px-2 mt-1 block rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Tie-Breaker Rule
              <select value={tieBreaker} onChange={(e) => setTieBreaker(e.target.value as LeagueTieBreaker)} className="h-8 px-2 mt-1 block rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="points_gd_gf">Pts → Goal Diff → Goals For</option>
                <option value="points_gf_gd">Pts → Goals For → Goal Diff</option>
                <option value="points_wins_gd">Pts → Most Wins → Goal Diff</option>
              </select>
            </label>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setRows((p) => [...p, {team: `Club ${p.length + 1}`, wins: 0, draws: 0, losses: 0, gf: 0, ga: 0, bonus: 0, recentForm: ''}])} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add Team</button>
            <button type="button" onClick={() => downloadText(buildCsv(['Rank', 'Team', 'P', 'W', 'D', 'L', 'GF', 'GA', 'GD', 'Bonus', 'Pts', 'Form'], sorted.map((r) => [r.rank, r.team, r.played, r.wins, r.draws, r.losses, r.gf, r.ga, r.gd, r.bonus ?? 0, r.points, r.recentForm || ''])), 'league-table.csv', 'text/csv')} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto space-y-3">
          <div className="font-bold text-sm">Ranked Standings</div>
          <table className="w-full text-left border-collapse font-mono tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-1.5 px-2">Pos</th><th className="px-2">Team</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>GD</th><th>Pts</th><th>Form</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((r) => (
                <tr key={r.team + r.rank} className="border-b border-slate-100 dark:border-slate-800/60">
                  <td className="py-1.5 px-2 font-bold">{r.rank}</td>
                  <td className="px-2 font-sans font-semibold">{r.team}</td>
                  <td>{r.played}</td><td>{r.wins}</td><td>{r.draws}</td><td>{r.losses}</td><td>{r.gf}</td><td>{r.ga}</td>
                  <td>{r.gd >= 0 ? `+${r.gd}` : r.gd}</td>
                  <td className="font-bold text-blue-600">{r.points}</td>
                  <td>{r.recentForm || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto space-y-2">
          <div className="font-bold text-sm">Edit Team Inputs</div>
          <div className="space-y-1.5">
            {rows.map((r, i) => (
              <div key={i} className="grid grid-cols-9 gap-1.5 items-center min-w-[680px]">
                <input value={r.team} onChange={(e) => updateRow(i, {team: e.target.value})} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" title="Wins" value={r.wins} onChange={(e) => updateRow(i, {wins: Number(e.target.value)})} className="h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" title="Draws" value={r.draws} onChange={(e) => updateRow(i, {draws: Number(e.target.value)})} className="h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" title="Losses" value={r.losses} onChange={(e) => updateRow(i, {losses: Number(e.target.value)})} className="h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" title="Goals For" value={r.gf} onChange={(e) => updateRow(i, {gf: Number(e.target.value)})} className="h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" title="Goals Against" value={r.ga} onChange={(e) => updateRow(i, {ga: Number(e.target.value)})} className="h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input value={r.recentForm || ''} placeholder="WWDLW" onChange={(e) => updateRow(i, {recentForm: e.target.value.toUpperCase().slice(0, 6)})} className="h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <button type="button" onClick={() => setRows((p) => p.filter((_, idx) => idx !== i))} className="h-8 px-2 text-rose-600 justify-self-center"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1256. SPORTS FIXTURE SCHEDULER
// ============================================================================
const FixtureSchedulerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [fixtures, setFixtures] = useState<Array<ScheduledFixture & {kind: 'b13_sports_fixture'}>>([]);
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [timeHm, setTimeHm] = useState('15:00');
  const [durationMin, setDurationMin] = useState('90');
  const [homeTeam, setHomeTeam] = useState('North United');
  const [awayTeam, setAwayTeam] = useState('East Rovers');
  const [venue, setVenue] = useState('Pitch 1');
  const [notes, setNotes] = useState('League fixture');

  useEffect(() => {
    dbGetAll<ScheduledFixture & {kind: string}>('toolState').then((all) =>
      setFixtures(all.filter((x) => x.kind === 'b13_sports_fixture') as Array<ScheduledFixture & {kind: 'b13_sports_fixture'}>)
    );
  }, []);

  const conflicts = useMemo(() => detectScheduleConflicts(fixtures), [fixtures]);

  const addFixture = async () => {
    if (!homeTeam.trim() || !awayTeam.trim() || !dateYmd) return;
    const item = {
      id: makeB12Id('fix'),
      kind: 'b13_sports_fixture' as const,
      dateYmd,
      timeHm,
      durationMin: Math.max(15, Number(durationMin) || 90),
      homeTeam: homeTeam.trim(),
      awayTeam: awayTeam.trim(),
      venue: venue.trim() || 'Main Pitch',
      notes: notes.trim(),
    };
    await dbPut('toolState', item);
    setFixtures((p) => [...p, item].sort((a, b) => `${a.dateYmd}${a.timeHm}`.localeCompare(`${b.dateYmd}${b.timeHm}`)));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Date<input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Kick-Off<input type="time" value={timeHm} onChange={(e) => setTimeHm(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Duration (min)<input type="number" value={durationMin} onChange={(e) => setDurationMin(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Venue / Pitch<input value={venue} onChange={(e) => setVenue(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Home Team<input value={homeTeam} onChange={(e) => setHomeTeam(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Away Team<input value={awayTeam} onChange={(e) => setAwayTeam(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Notes<input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="flex items-end">
            <button type="button" onClick={addFixture} className="w-full h-8 rounded bg-blue-600 text-white font-semibold">Add Fixture</button>
          </div>
        </div>

        {conflicts.length > 0 && (
          <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3 space-y-1 text-rose-900 dark:text-rose-200">
            <div className="font-bold flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" /> Scheduling Conflicts Detected ({conflicts.length})</div>
            {conflicts.map((c, idx) => <div key={idx}>• {c.reason}</div>)}
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm">Scheduled Fixtures ({fixtures.length})</h3>
            <button type="button" onClick={() => downloadText(buildCsv(['Date', 'Time', 'Duration', 'Home', 'Away', 'Venue', 'Notes'], fixtures.map((f) => [f.dateYmd, f.timeHm, f.durationMin, f.homeTeam, f.awayTeam, f.venue, f.notes])), 'fixtures.csv', 'text/csv')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> CSV</button>
          </div>
          {fixtures.length === 0 ? <p className="text-slate-500">No scheduled fixtures yet.</p> : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {fixtures.map((f) => (
                <div key={f.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold mr-2">{f.dateYmd} {f.timeHm}</span>
                    <strong>{f.homeTeam} vs {f.awayTeam}</strong> · <span className="text-slate-500">{f.venue} ({f.durationMin} min)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => downloadText(buildSimpleIcs(`${f.homeTeam} vs ${f.awayTeam}`, f.dateYmd, f.timeHm, `${f.venue} — ${f.notes}`), `${f.homeTeam}-vs-${f.awayTeam}.ics`, 'text/calendar')} className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700">.ics</button>
                    <button type="button" onClick={async () => { await dbDelete('toolState', f.id); setFixtures((p) => p.filter((x) => x.id !== f.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1257. CRICKET SCORECARD
// ============================================================================
const CricketScorecardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  interface BatterRow {id: string; name: string; runs: number; balls: number; fours: number; sixes: number; outDesc: string}
  interface BowlerRow {id: string; name: string; legalBalls: number; maidens: number; runs: number; wickets: number}
  const [teamName, setTeamName] = useState('Strikers XI');
  const [maxOvers, setMaxOvers] = useState(20);
  const [batters, setBatters] = useState<BatterRow[]>([
    {id: 'b1', name: 'R. Sharma (Opener)', runs: 0, balls: 0, fours: 0, sixes: 0, outDesc: 'Not out'},
    {id: 'b2', name: 'V. Patel (Opener)', runs: 0, balls: 0, fours: 0, sixes: 0, outDesc: 'Not out'},
  ]);
  const [bowlers, setBowlers] = useState<BowlerRow[]>([
    {id: 'w1', name: 'M. Starc', legalBalls: 0, maidens: 0, runs: 0, wickets: 0},
  ]);
  const [strikerIdx, setStrikerIdx] = useState(0);
  const [activeBowlerIdx, setActiveBowlerIdx] = useState(0);
  const [extras, setExtras] = useState({wd: 0, nb: 0, b: 0, lb: 0});
  const [wickets, setWickets] = useState(0);
  const [legalBallsTotal, setLegalBallsTotal] = useState(0);
  const [partnershipRuns, setPartnershipRuns] = useState(0);
  const [ballLog, setBallLog] = useState<string[]>([]);
  const [snapHistory, setSnapHistory] = useState<Array<{batters: BatterRow[]; bowlers: BowlerRow[]; extras: typeof extras; wickets: number; legalBallsTotal: number; partnershipRuns: number; strikerIdx: number; ballLog: string[]}>>([]);

  const totalBattingRuns = batters.reduce((s, b) => s + b.runs, 0);
  const totalExtras = extras.wd + extras.nb + extras.b + extras.lb;
  const totalRuns = totalBattingRuns + totalExtras;
  const oversStr = `${Math.floor(legalBallsTotal / 6)}.${legalBallsTotal % 6}`;
  const crr = legalBallsTotal > 0 ? ((totalRuns / legalBallsTotal) * 6).toFixed(2) : '0.00';

  const recordBall = (kind: 'dot' | '1' | '2' | '3' | '4' | '6' | 'W' | 'Wd' | 'Nb') => {
    if (legalBallsTotal >= maxOvers * 6 || wickets >= 10) return;
    setSnapHistory((h) => [...h.slice(-20), {batters: batters.map((b) => ({...b})), bowlers: bowlers.map((w) => ({...w})), extras: {...extras}, wickets, legalBallsTotal, partnershipRuns, strikerIdx, ballLog: [...ballLog]}]);

    const nextBat = batters.map((b) => ({...b}));
    const nextBowl = bowlers.map((w) => ({...w}));
    const bat = nextBat[strikerIdx] || nextBat[0];
    const bowl = nextBowl[activeBowlerIdx] || nextBowl[0];

    if (kind === 'Wd' || kind === 'Nb') {
      setExtras((e) => ({...e, [kind === 'Wd' ? 'wd' : 'nb']: e[kind === 'Wd' ? 'wd' : 'nb'] + 1}));
      if (bowl) bowl.runs += 1;
      setPartnershipRuns((p) => p + 1);
      setBallLog((l) => [...l, kind]);
      setBowlers(nextBowl);
      return;
    }

    setLegalBallsTotal((b) => b + 1);
    if (bowl) bowl.legalBalls += 1;
    if (kind === 'W') {
      if (bat) { bat.balls += 1; bat.outDesc = `b ${bowl?.name || 'Bowler'}`; }
      if (bowl) bowl.wickets += 1;
      setWickets((w) => Math.min(10, w + 1));
      setPartnershipRuns(0);
      setBallLog((l) => [...l, 'W']);
    } else {
      const r = kind === 'dot' ? 0 : Number(kind);
      if (bat) {
        bat.runs += r;
        bat.balls += 1;
        if (r === 4) bat.fours += 1;
        if (r === 6) bat.sixes += 1;
      }
      if (bowl) bowl.runs += r;
      setPartnershipRuns((p) => p + r);
      setBallLog((l) => [...l, String(r)]);
      if (r % 2 === 1 && nextBat.length >= 2) {
        setStrikerIdx((idx) => (idx === 0 ? 1 : 0));
      }
    }
    setBatters(nextBat);
    setBowlers(nextBowl);
  };

  const undo = () => {
    const prev = snapHistory[snapHistory.length - 1];
    if (!prev) return;
    setBatters(prev.batters);
    setBowlers(prev.bowlers);
    setExtras(prev.extras);
    setWickets(prev.wickets);
    setLegalBallsTotal(prev.legalBallsTotal);
    setPartnershipRuns(prev.partnershipRuns);
    setStrikerIdx(prev.strikerIdx);
    setBallLog(prev.ballLog);
    setSnapHistory((h) => h.slice(0, -1));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <input value={teamName} onChange={(e) => setTeamName(e.target.value)} className="bg-transparent border-b border-slate-700 text-base font-bold focus:outline-none" />
            <div className="text-3xl font-mono font-bold mt-1 tabular-nums">{totalRuns}/{wickets} <span className="text-base text-slate-300">({oversStr} / {maxOvers} ov)</span></div>
            <div className="text-slate-400 font-mono mt-0.5">CRR: {crr} · Extras: {totalExtras} (wd {extras.wd}, nb {extras.nb}) · Partnership: {partnershipRuns}</div>
          </div>
          <div className="flex flex-wrap gap-1.5 items-center">
            <label className="text-slate-300 mr-2">Format Overs:
              <input type="number" min={1} max={90} value={maxOvers} onChange={(e) => setMaxOvers(Math.max(1, Number(e.target.value)))} className="ml-1.5 w-14 h-7 px-1.5 rounded bg-slate-900 border border-slate-700 font-mono text-white" />
            </label>
            {(['dot', '1', '2', '3', '4', '6', 'W', 'Wd', 'Nb'] as const).map((k) => (
              <button key={k} type="button" onClick={() => recordBall(k)} className={`px-2.5 py-1.5 rounded font-mono font-bold ${k === 'W' ? 'bg-rose-600' : k === '4' || k === '6' ? 'bg-emerald-600' : 'bg-blue-600'} text-white`}>
                {k === 'dot' ? '•' : k}
              </button>
            ))}
            <button type="button" onClick={undo} disabled={snapHistory.length === 0} className="px-2.5 py-1.5 rounded border border-slate-700 disabled:opacity-40">Undo</button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-sm">Batting</h3>
              <button type="button" onClick={() => setBatters((p) => [...p, {id: makeB12Id('bat'), name: `Batter ${p.length + 1}`, runs: 0, balls: 0, fours: 0, sixes: 0, outDesc: 'Not out'}])} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">+ Batter</button>
            </div>
            <table className="w-full text-left font-mono">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-1">Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead>
              <tbody>
                {batters.map((b, idx) => (
                  <tr key={b.id} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="py-1 font-sans">
                      <button type="button" onClick={() => setStrikerIdx(idx)} className={`mr-1.5 px-1 rounded text-[10px] ${strikerIdx === idx ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>*</button>
                      <input value={b.name} onChange={(e) => setBatters((p) => p.map((x, i) => (i === idx ? {...x, name: e.target.value} : x)))} className="bg-transparent w-32 font-medium" />
                      <div className="text-[10px] text-slate-500 pl-6">{b.outDesc}</div>
                    </td>
                    <td className="font-bold">{b.runs}</td><td>{b.balls}</td><td>{b.fours}</td><td>{b.sixes}</td>
                    <td>{b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-sm">Bowling &amp; Ball Timeline</h3>
              <button type="button" onClick={() => setBowlers((p) => [...p, {id: makeB12Id('bowl'), name: `Bowler ${p.length + 1}`, legalBalls: 0, maidens: 0, runs: 0, wickets: 0}])} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">+ Bowler</button>
            </div>
            <table className="w-full text-left font-mono">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-1">Bowler</th><th>O</th><th>R</th><th>W</th><th>Econ</th></tr></thead>
              <tbody>
                {bowlers.map((w, idx) => (
                  <tr key={w.id} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="py-1 font-sans">
                      <button type="button" onClick={() => setActiveBowlerIdx(idx)} className={`mr-1.5 px-1 rounded text-[10px] ${activeBowlerIdx === idx ? 'bg-emerald-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>Ball</button>
                      <input value={w.name} onChange={(e) => setBowlers((p) => p.map((x, i) => (i === idx ? {...x, name: e.target.value} : x)))} className="bg-transparent w-32 font-medium" />
                    </td>
                    <td>{Math.floor(w.legalBalls / 6)}.{w.legalBalls % 6}</td>
                    <td>{w.runs}</td><td className="font-bold">{w.wickets}</td>
                    <td>{w.legalBalls > 0 ? ((w.runs / w.legalBalls) * 6).toFixed(2) : '0.00'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="pt-2 flex items-center justify-between border-t border-slate-200 dark:border-slate-800">
              <span className="font-mono text-slate-500 truncate max-w-xs">Recent: {ballLog.slice(-12).join(' · ') || '—'}</span>
              <button type="button" onClick={() => downloadText(buildCsv(['Batter', 'Runs', 'Balls', '4s', '6s', 'Dismissal'], batters.map((b) => [b.name, b.runs, b.balls, b.fours, b.sixes, b.outDesc])), 'cricket-scorecard.csv', 'text/csv')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1258. CRICKET RUN RATE CALCULATOR
// ============================================================================
const CricketRunRateTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [runs, setRuns] = useState('112');
  const [oversStr, setOversStr] = useState('14.3');
  const [maxOvers, setMaxOvers] = useState('20');
  const [targetRuns, setTargetRuns] = useState('176');

  const res = useMemo(() => calculateCricketRunRates({
    runs: Number(runs),
    oversStr,
    maxOvers: Number(maxOvers),
    targetRuns: targetRuns.trim() ? Number(targetRuns) : null,
  }), [runs, oversStr, maxOvers, targetRuns]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Current Runs<input type="number" min={0} value={runs} onChange={(e) => setRuns(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Overs Bowled (e.g. 14.3)<input value={oversStr} onChange={(e) => setOversStr(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Match Limit (Overs)<input type="number" min={1} value={maxOvers} onChange={(e) => setMaxOvers(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Target Runs (optional)<input type="number" min={0} value={targetRuns} onChange={(e) => setTargetRuns(e.target.value)} placeholder="2nd innings" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        {!res.ok ? (
          <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3 text-rose-800 dark:text-rose-200">{res.error}</div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Current Run Rate</div><div className="text-2xl font-bold text-blue-600 mt-1">{res.crr.toFixed(2)}</div><div className="text-[11px] text-slate-400">{res.ballsBowled} legal balls</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Required Run Rate</div><div className="text-2xl font-bold text-amber-600 mt-1">{res.rrr === null ? 'N/A' : res.rrr === Infinity ? '∞' : res.rrr.toFixed(2)}</div><div className="text-[11px] text-slate-400">{res.chaseStatus}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Remaining Overs</div><div className="text-2xl font-bold mt-1">{res.oversRemainingStr}</div><div className="text-[11px] text-slate-400">{res.ballsRemaining} balls left</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Projected Total</div><div className="text-2xl font-bold text-emerald-600 mt-1">{res.projectedScore}</div><div className="text-[11px] text-slate-400">at {res.crr.toFixed(2)} rpo</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1259. CRICKET PLAYER STATISTICS TRACKER
// ============================================================================
const CricketPlayerStatsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type StoredPlayerInnings = CricketInningsRecord & {kind: 'b13_cricket_player_log'; playerName: string};
  const [playerName, setPlayerName] = useState('A. Khan');
  const [logs, setLogs] = useState<StoredPlayerInnings[]>([]);
  const [form, setForm] = useState({opponent: 'Lions', runsScored: '48', ballsFaced: '34', fours: '5', sixes: '2', notOut: false, oversBowled: '4.0', maidens: '0', runsConceded: '28', wickets: '2', catches: '1', stumpings: '0', runOuts: '0'});
  const [ovErr, setOvErr] = useState('');

  useEffect(() => {
    dbGetAll<StoredPlayerInnings & {kind: string}>('toolState').then((all) =>
      setLogs(all.filter((x) => x.kind === 'b13_cricket_player_log') as StoredPlayerInnings[])
    );
  }, []);

  const players = useMemo(() => Array.from(new Set([playerName, ...logs.map((l) => l.playerName)])).filter(Boolean), [playerName, logs]);
  const playerLogs = useMemo(() => logs.filter((l) => l.playerName === playerName), [logs, playerName]);
  const career = useMemo(() => summarizeCricketCareer(playerLogs), [playerLogs]);

  const addInnings = async () => {
    const ovCheck = parseCricketOvers(form.oversBowled || '0.0');
    if (!ovCheck.ok) { setOvErr(ovCheck.error || 'Invalid overs'); return; }
    setOvErr('');
    const item: StoredPlayerInnings = {
      id: makeB12Id('crkp'),
      kind: 'b13_cricket_player_log',
      playerName: playerName.trim() || 'Player 1',
      dateYmd: todayYmd(),
      opponent: form.opponent.trim() || 'Opponent',
      runsScored: Math.max(0, Number(form.runsScored) || 0),
      ballsFaced: Math.max(0, Number(form.ballsFaced) || 0),
      fours: Math.max(0, Number(form.fours) || 0),
      sixes: Math.max(0, Number(form.sixes) || 0),
      notOut: form.notOut,
      oversBowled: ovCheck.formatted,
      maidens: Math.max(0, Number(form.maidens) || 0),
      runsConceded: Math.max(0, Number(form.runsConceded) || 0),
      wickets: Math.max(0, Number(form.wickets) || 0),
      catches: Math.max(0, Number(form.catches) || 0),
      stumpings: Math.max(0, Number(form.stumpings) || 0),
      runOuts: Math.max(0, Number(form.runOuts) || 0),
    };
    await dbPut('toolState', item);
    setLogs((p) => [item, ...p]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2 items-center justify-between">
            <div className="flex flex-wrap gap-2 items-center">
              <label className="font-semibold">Player:
                <input value={playerName} onChange={(e) => setPlayerName(e.target.value)} className="ml-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </label>
              <select value={playerName} onChange={(e) => setPlayerName(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {players.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <button type="button" onClick={() => downloadText(buildCsv(['Date', 'Player', 'Opponent', 'Runs', 'Balls', 'NO', 'Overs', 'Runs Conceded', 'Wickets', 'Catches'], playerLogs.map((l) => [l.dateYmd, l.playerName, l.opponent, l.runsScored, l.ballsFaced, l.notOut, l.oversBowled, l.runsConceded, l.wickets, l.catches])), 'cricket-player-stats.csv', 'text/csv')} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 font-mono">
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Runs / HS</div><div className="font-bold text-sm">{career.totalRuns} / {career.highScore}{career.highScoreNotOut ? '*' : ''}</div></div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Bat Avg</div><div className="font-bold text-sm">{career.battingAvg === null ? '—' : career.battingAvg.toFixed(2)}</div></div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Strike Rate</div><div className="font-bold text-sm">{career.strikeRate.toFixed(1)}</div></div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Wickets (Ov)</div><div className="font-bold text-sm">{career.wickets} ({career.oversBowledFormatted})</div></div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Econ / Bowl Avg</div><div className="font-bold text-sm">{career.economy.toFixed(2)} / {career.bowlingAvg === null ? '—' : career.bowlingAvg.toFixed(1)}</div></div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">50s/100s · Ct</div><div className="font-bold text-sm">{career.fifties}/{career.hundreds} · {career.catches}</div></div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2">
          <label>Opponent<input value={form.opponent} onChange={(e) => setForm({...form, opponent: e.target.value})} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Runs<input type="number" value={form.runsScored} onChange={(e) => setForm({...form, runsScored: e.target.value})} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Balls<input type="number" value={form.ballsFaced} onChange={(e) => setForm({...form, ballsFaced: e.target.value})} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Overs Bowled<input value={form.oversBowled} onChange={(e) => setForm({...form, oversBowled: e.target.value})} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Wickets / Runs<div className="flex gap-1 mt-1"><input type="number" value={form.wickets} onChange={(e) => setForm({...form, wickets: e.target.value})} className="w-1/2 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" value={form.runsConceded} onChange={(e) => setForm({...form, runsConceded: e.target.value})} className="w-1/2 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
          <div className="flex items-end gap-2">
            <label className="flex items-center gap-1 pb-2"><input type="checkbox" checked={form.notOut} onChange={(e) => setForm({...form, notOut: e.target.checked})} /> NO</label>
            <button type="button" onClick={addInnings} className="flex-1 h-8 rounded bg-blue-600 text-white font-semibold">Log Match</button>
          </div>
          {ovErr && <div className="col-span-full text-rose-600">{ovErr}</div>}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1260. FOOTBALL MATCH STATISTICS TRACKER
// ============================================================================
const FootballStatsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type EventType = 'Goal' | 'Assist' | 'Shot On Target' | 'Shot Off Target' | 'Corner' | 'Foul' | 'Yellow Card' | 'Red Card' | 'Substitution';
  interface FootballEvent {id: string; minute: number; team: 'Home' | 'Away'; player: string; type: EventType}
  const [homeName, setHomeName] = useState('Home FC');
  const [awayName, setAwayName] = useState('Away City');
  const [homePoss, setHomePoss] = useState(54);
  const [minute, setMinute] = useState('23');
  const [team, setTeam] = useState<'Home' | 'Away'>('Home');
  const [player, setPlayer] = useState('#9 Striker');
  const [evType, setEvType] = useState<EventType>('Goal');
  const [events, setEvents] = useState<FootballEvent[]>([]);

  const count = (t: 'Home' | 'Away', ty: EventType) => events.filter((e) => e.team === t && e.type === ty).length;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white p-5 space-y-3">
          <div className="flex justify-between items-center text-lg font-bold">
            <input value={homeName} onChange={(e) => setHomeName(e.target.value)} className="bg-transparent w-40 border-b border-slate-700" />
            <span className="font-mono text-3xl text-emerald-400">{count('Home', 'Goal')} – {count('Away', 'Goal')}</span>
            <input value={awayName} onChange={(e) => setAwayName(e.target.value)} className="bg-transparent w-40 text-right border-b border-slate-700" />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between font-mono text-[11px]"><span>Possession: {homePoss}%</span><span>{100 - homePoss}%</span></div>
            <input type="range" min={10} max={90} value={homePoss} onChange={(e) => setHomePoss(Number(e.target.value))} className="w-full" />
          </div>
          <div className="grid grid-cols-5 gap-2 text-center font-mono text-[11px] pt-1">
            {(['Shot On Target', 'Shot Off Target', 'Corner', 'Foul', 'Yellow Card'] as EventType[]).map((ty) => (
              <div key={ty} className="rounded bg-slate-900 p-2"><div className="text-slate-400">{ty}</div><div className="font-bold text-sm">{count('Home', ty)} / {count('Away', ty)}</div></div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2">
          <label>Min<input type="number" min={1} max={130} value={minute} onChange={(e) => setMinute(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Team<select value={team} onChange={(e) => setTeam(e.target.value as 'Home' | 'Away')} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="Home">{homeName}</option><option value="Away">{awayName}</option></select></label>
          <label>Event<select value={evType} onChange={(e) => setEvType(e.target.value as EventType)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{(['Goal', 'Assist', 'Shot On Target', 'Shot Off Target', 'Corner', 'Foul', 'Yellow Card', 'Red Card', 'Substitution'] as EventType[]).map((e) => <option key={e}>{e}</option>)}</select></label>
          <label>Player<input value={player} onChange={(e) => setPlayer(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="flex items-end gap-1.5">
            <button type="button" onClick={() => setEvents((p) => [{id: makeB12Id('fbev'), minute: Number(minute) || 1, team, player: player.trim() || 'Player', type: evType}, ...p].sort((a, b) => a.minute - b.minute))} className="flex-1 h-8 rounded bg-blue-600 text-white font-semibold">Add Event</button>
            <button type="button" onClick={() => downloadText(buildCsv(['Minute', 'Team', 'Event', 'Player'], events.map((e) => [e.minute, e.team === 'Home' ? homeName : awayName, e.type, e.player])), 'football-match-report.csv', 'text/csv')} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">CSV</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
          <div className="font-bold text-sm">Match Timeline ({events.length})</div>
          {events.length === 0 ? <p className="text-slate-500">No events logged yet.</p> : events.map((e) => (
            <div key={e.id} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
              <span><strong className="font-mono">{e.minute}&apos;</strong> · {e.team === 'Home' ? homeName : awayName} — <strong>{e.type}</strong> ({e.player})</span>
              <button type="button" onClick={() => setEvents((p) => p.filter((x) => x.id !== e.id))} className="text-rose-600">Remove</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1261. BASKETBALL SCORE & STATISTICS TRACKER
// ============================================================================
const BasketballStatsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  interface BballPlayer {id: string; name: string; team: 'A' | 'B'; fgm: number; fga: number; tpm: number; tpa: number; ftm: number; fta: number; oreb: number; dreb: number; ast: number; stl: number; blk: number; tov: number; pf: number}
  const [quarter, setQuarter] = useState(1);
  const [players, setPlayers] = useState<BballPlayer[]>([
    {id: 'p1', name: 'Guard #4', team: 'A', fgm: 2, fga: 4, tpm: 1, tpa: 2, ftm: 2, fta: 2, oreb: 1, dreb: 2, ast: 3, stl: 1, blk: 0, tov: 1, pf: 1},
    {id: 'p2', name: 'Forward #12', team: 'B', fgm: 3, fga: 5, tpm: 0, tpa: 1, ftm: 1, fta: 2, oreb: 2, dreb: 3, ast: 1, stl: 0, blk: 1, tov: 1, pf: 2},
  ]);

  const pts = (p: BballPlayer) => p.fgm * 2 + p.tpm * 3 + p.ftm;
  const teamPts = (t: 'A' | 'B') => players.filter((p) => p.team === t).reduce((s, p) => s + pts(p), 0);

  const incStat = (id: string, field: keyof BballPlayer, pairedAttempt?: keyof BballPlayer) => {
    setPlayers((prev) => prev.map((p) => {
      if (p.id !== id) return p;
      const next = {...p, [field]: Number(p[field]) + 1};
      if (pairedAttempt) next[pairedAttempt] = Number(p[pairedAttempt]) + 1 as never;
      return next;
    }));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white p-5 flex items-center justify-between">
          <div><div className="text-slate-400">Team A</div><div className="font-mono text-4xl font-bold text-sky-400">{teamPts('A')}</div></div>
          <div className="text-center space-y-1">
            <div className="font-mono font-bold text-amber-400">Q{quarter}</div>
            <div className="flex gap-1">
              <button type="button" onClick={() => setQuarter((q) => Math.max(1, q - 1))} className="px-2 py-0.5 rounded border border-slate-700">−</button>
              <button type="button" onClick={() => setQuarter((q) => q + 1)} className="px-2 py-0.5 rounded border border-slate-700">+</button>
            </div>
          </div>
          <div className="text-right"><div className="text-slate-400">Team B</div><div className="font-mono text-4xl font-bold text-rose-400">{teamPts('B')}</div></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">Box Score</h3>
            <div className="flex gap-2">
              <button type="button" onClick={() => setPlayers((p) => [...p, {id: makeB12Id('bb'), name: `Player ${p.length + 1}`, team: p.length % 2 === 0 ? 'A' : 'B', fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0}])} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">+ Player</button>
              <button type="button" onClick={() => downloadText(buildCsv(['Team', 'Player', 'PTS', '2P', '3P', 'FT', 'REB', 'AST', 'STL', 'BLK', 'TOV', 'PF'], players.map((p) => [p.team, p.name, pts(p), `${p.fgm}/${p.fga}`, `${p.tpm}/${p.tpa}`, `${p.ftm}/${p.fta}`, p.oreb + p.dreb, p.ast, p.stl, p.blk, p.tov, p.pf])), 'basketball-boxscore.csv', 'text/csv')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
            </div>
          </div>
          <table className="w-full text-left font-mono min-w-[720px]">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-1">Team/Player</th><th>PTS</th><th>2FG</th><th>3PT</th><th>FT</th><th>REB</th><th>AST</th><th>STL/BLK</th><th>PF</th><th>Quick Log</th></tr></thead>
            <tbody>
              {players.map((p) => {
                const totalFga = p.fga + p.tpa;
                const totalFgm = p.fgm + p.tpm;
                return (
                  <tr key={p.id} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="py-1.5 font-sans font-semibold">{p.team} · {p.name} <span className="text-[10px] font-mono text-slate-400">({totalFga > 0 ? `${Math.round((totalFgm / totalFga) * 100)}% FG` : '0%'})</span></td>
                    <td className="font-bold text-blue-600">{pts(p)}</td>
                    <td>{p.fgm}/{p.fga}</td>
                    <td>{p.tpm}/{p.tpa}</td>
                    <td>{p.ftm}/{p.fta}</td>
                    <td>{p.oreb + p.dreb}</td>
                    <td>{p.ast}</td>
                    <td>{p.stl}/{p.blk}</td>
                    <td>{p.pf}</td>
                    <td className="flex flex-wrap gap-1 py-1">
                      <button type="button" onClick={() => incStat(p.id, 'fgm', 'fga')} className="px-1.5 py-0.5 rounded bg-blue-600 text-white">+2</button>
                      <button type="button" onClick={() => incStat(p.id, 'tpm', 'tpa')} className="px-1.5 py-0.5 rounded bg-emerald-600 text-white">+3</button>
                      <button type="button" onClick={() => incStat(p.id, 'ftm', 'fta')} className="px-1.5 py-0.5 rounded bg-indigo-600 text-white">+1</button>
                      <button type="button" onClick={() => incStat(p.id, 'fga')} className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700">Miss2</button>
                      <button type="button" onClick={() => incStat(p.id, 'dreb')} className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700">REB</button>
                      <button type="button" onClick={() => incStat(p.id, 'ast')} className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700">AST</button>
                      <button type="button" onClick={() => incStat(p.id, 'pf')} className="px-1.5 py-0.5 rounded border border-rose-300 text-rose-600">PF</button>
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
// 1262. TENNIS SCOREBOARD
// ============================================================================
const TennisScoreboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [state, setState] = useState<TennisState>(() => createInitialTennisState());
  const [history, setHistory] = useState<TennisState[]>([]);
  const labels = formatTennisPointLabel(state);

  const score = (side: 'A' | 'B') => {
    setHistory((h) => [...h.slice(-40), state]);
    setState((s) => scoreTennisPoint(s, side));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 justify-between items-center">
          <div className="flex flex-wrap gap-2">
            <select value={state.bestOfSets} onChange={(e) => setState(createInitialTennisState(state.playerA, state.playerB, Number(e.target.value) as 3 | 5, state.tiebreakTarget))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value={3}>Best of 3 Sets</option>
              <option value={5}>Best of 5 Sets</option>
            </select>
            <select value={state.tiebreakTarget} onChange={(e) => setState({...state, tiebreakTarget: Number(e.target.value) as 7 | 10})} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value={7}>7-pt Tiebreak</option>
              <option value={10}>10-pt Tiebreak</option>
            </select>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => { const p = history[history.length - 1]; if (p) { setState(p); setHistory((h) => h.slice(0, -1)); } }} disabled={history.length === 0} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40 inline-flex items-center gap-1"><Undo2 className="w-3.5 h-3.5" /> Undo</button>
            <button type="button" onClick={() => { setHistory([]); setState(createInitialTennisState(state.playerA, state.playerB, state.bestOfSets, state.tiebreakTarget)); }} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">Reset</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white p-6 space-y-4">
          {state.winner && <div className="rounded bg-emerald-600/20 border border-emerald-500 p-2 text-center font-bold text-emerald-300">Winner: {state.winner === 'A' ? state.playerA : state.playerB}</div>}
          <div className="space-y-2">
            {(['A', 'B'] as const).map((side) => {
              const name = side === 'A' ? state.playerA : state.playerB;
              const sets = side === 'A' ? state.setsWonA : state.setsWonB;
              const games = side === 'A' ? state.gamesA : state.gamesB;
              const ptsLabel = side === 'A' ? labels.labelA : labels.labelB;
              return (
                <div key={side} className="grid grid-cols-12 items-center gap-2 rounded-lg bg-slate-900 p-3">
                  <div className="col-span-5 flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${state.server === side ? 'bg-lime-400' : 'bg-slate-700'}`} title="Serving" />
                    <input value={name} onChange={(e) => setState((s) => (side === 'A' ? {...s, playerA: e.target.value} : {...s, playerB: e.target.value}))} className="bg-transparent font-bold text-sm w-full" />
                  </div>
                  <div className="col-span-2 text-center font-mono"><span className="text-[10px] text-slate-400 block">SETS</span><strong className="text-xl">{sets}</strong></div>
                  <div className="col-span-2 text-center font-mono"><span className="text-[10px] text-slate-400 block">GAMES</span><strong className="text-xl text-amber-400">{games}</strong></div>
                  <div className="col-span-1 text-center font-mono"><span className="text-[10px] text-slate-400 block">{state.inTiebreak ? 'TB' : 'PTS'}</span><strong className="text-xl text-sky-400">{ptsLabel}</strong></div>
                  <div className="col-span-2 text-right">
                    <button type="button" onClick={() => score(side)} disabled={Boolean(state.winner)} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold disabled:opacity-40">+ Point</button>
                  </div>
                </div>
              );
            })}
          </div>
          {state.completedSets.length > 0 && (
            <div className="text-slate-300 font-mono text-center">Set History: {state.completedSets.map((cs, i) => `S${i + 1}: ${cs.a}-${cs.b}${cs.tb ? ` (${cs.tb})` : ''}`).join(' · ')}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1263. BADMINTON SCOREBOARD
// ============================================================================
const BadmintonScoreboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [format, setFormat] = useState<'Singles' | 'Doubles'>('Singles');
  const [state, setState] = useState<BadmintonState>(() => createInitialBadmintonState());
  const [history, setHistory] = useState<BadmintonState[]>([]);

  const score = (side: 'A' | 'B') => {
    setHistory((h) => [...h.slice(-40), state]);
    setState((s) => scoreBadmintonPoint(s, side));
  };

  const decider11Notice = (state.gamesA + state.gamesB === state.bestOfGames - 1) && (state.scoreA === 11 || state.scoreB === 11) && state.scoreA + state.scoreB > 0;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-center gap-2">
          <div className="flex gap-2">
            <select value={format} onChange={(e) => setFormat(e.target.value as 'Singles' | 'Doubles')} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Singles</option><option>Doubles</option></select>
            <select value={state.bestOfGames} onChange={(e) => setState(createInitialBadmintonState(state.playerA, state.playerB, Number(e.target.value) as 3 | 5 | 1))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value={3}>BWF Best of 3 (21/cap 30)</option><option value={1}>Single Game (21/cap 30)</option></select>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => { const p = history[history.length - 1]; if (p) { setState(p); setHistory((h) => h.slice(0, -1)); } }} disabled={history.length === 0} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Undo</button>
            <button type="button" onClick={() => { setHistory([]); setState(createInitialBadmintonState(state.playerA, state.playerB, state.bestOfGames)); }} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">Reset</button>
          </div>
        </div>
        {decider11Notice && <div className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-2.5 text-amber-900 dark:text-amber-200 font-semibold">Deciding game reached 11 — BWF rules: switch court ends.</div>}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white p-6 grid grid-cols-1 sm:grid-cols-2 gap-6 text-center">
          {(['A', 'B'] as const).map((side) => {
            const name = side === 'A' ? state.playerA : state.playerB;
            const sc = side === 'A' ? state.scoreA : state.scoreB;
            const gm = side === 'A' ? state.gamesA : state.gamesB;
            return (
              <div key={side} className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
                <div className="text-[11px] text-slate-400">{format} {state.server === side ? '· SERVING' : ''}</div>
                <input value={name} onChange={(e) => setState((s) => (side === 'A' ? {...s, playerA: e.target.value} : {...s, playerB: e.target.value}))} className="w-full text-center bg-transparent font-bold text-base border-b border-slate-700 pb-1" />
                <div className="font-mono text-6xl font-bold tabular-nums text-emerald-400">{sc}</div>
                <div className="font-mono text-sm">Games Won: <strong className="text-amber-400">{gm}</strong></div>
                <button type="button" disabled={Boolean(state.winner)} onClick={() => score(side)} className="w-full py-2 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-40">+1 Rally Point</button>
              </div>
            );
          })}
          {state.winner && <div className="sm:col-span-2 font-bold text-emerald-400 text-base">Match Winner: {state.winner === 'A' ? state.playerA : state.playerB} ({state.completedGames.map((g) => `${g.a}-${g.b}`).join(', ')})</div>}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1264. VOLLEYBALL SCOREBOARD
// ============================================================================
const VolleyballScoreboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [state, setState] = useState<VolleyballState>(() => createInitialVolleyballState());
  const [history, setHistory] = useState<VolleyballState[]>([]);

  const score = (side: 'A' | 'B') => {
    setHistory((h) => [...h.slice(-40), state]);
    setState((s) => scoreVolleyballPoint(s, side));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-center gap-2">
          <select value={state.bestOfSets} onChange={(e) => setState(createInitialVolleyballState(state.teamA, state.teamB, Number(e.target.value) as 3 | 5))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value={5}>Best of 5 Sets (25 / 15 decider)</option>
            <option value={3}>Best of 3 Sets (25 / 15 decider)</option>
          </select>
          <div className="flex gap-2">
            <button type="button" onClick={() => { const p = history[history.length - 1]; if (p) { setState(p); setHistory((h) => h.slice(0, -1)); } }} disabled={history.length === 0} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Undo</button>
            <button type="button" onClick={() => { setHistory([]); setState(createInitialVolleyballState(state.teamA, state.teamB, state.bestOfSets)); }} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">Reset</button>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white p-6 grid grid-cols-1 sm:grid-cols-2 gap-6 text-center">
          {(['A', 'B'] as const).map((side) => {
            const name = side === 'A' ? state.teamA : state.teamB;
            const sc = side === 'A' ? state.scoreA : state.scoreB;
            const sets = side === 'A' ? state.setsA : state.setsB;
            const rot = side === 'A' ? state.rotationA : state.rotationB;
            const to = side === 'A' ? state.timeoutsA : state.timeoutsB;
            return (
              <div key={side} className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2.5">
                <div className="text-[11px] font-mono text-amber-400">{state.serving === side ? 'SERVING' : 'RECEIVING'} · Rotation R{rot}</div>
                <input value={name} onChange={(e) => setState((s) => (side === 'A' ? {...s, teamA: e.target.value} : {...s, teamB: e.target.value}))} className="w-full text-center bg-transparent font-bold text-base border-b border-slate-700 pb-1" />
                <div className="font-mono text-6xl font-bold text-sky-400 tabular-nums">{sc}</div>
                <div className="flex justify-center gap-4 font-mono text-xs">
                  <span>Sets: <strong>{sets}</strong></span>
                  <span>TO: <strong>{to}/2</strong> <button type="button" onClick={() => setState((s) => side === 'A' ? {...s, timeoutsA: Math.min(2, s.timeoutsA + 1)} : {...s, timeoutsB: Math.min(2, s.timeoutsB + 1)})} className="ml-1 px-1.5 rounded bg-slate-800">+TO</button></span>
                </div>
                <button type="button" disabled={Boolean(state.winner)} onClick={() => score(side)} className="w-full py-2 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-40">+1 Point</button>
              </div>
            );
          })}
          {state.completedSets.length > 0 && <div className="sm:col-span-2 font-mono text-slate-300">Sets: {state.completedSets.map((s, i) => `S${i + 1} ${s.a}-${s.b}`).join(' · ')}</div>}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1265. TABLE TENNIS SCOREBOARD
// ============================================================================
const TableTennisScoreboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [state, setState] = useState<TableTennisState>(() => createInitialTableTennisState());
  const [history, setHistory] = useState<TableTennisState[]>([]);

  const score = (side: 'A' | 'B') => {
    setHistory((h) => [...h.slice(-40), state]);
    setState((s) => scoreTableTennisPoint(s, side));
  };

  const inDeuce = state.scoreA >= 10 && state.scoreB >= 10;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-center gap-2">
          <select value={state.bestOfGames} onChange={(e) => setState(createInitialTableTennisState(state.playerA, state.playerB, Number(e.target.value) as 3 | 5 | 7))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value={5}>ITTF Best of 5 (11 pts)</option>
            <option value={7}>ITTF Best of 7 (11 pts)</option>
            <option value={3}>Best of 3 (11 pts)</option>
          </select>
          <div className="flex gap-2">
            <button type="button" onClick={() => { const p = history[history.length - 1]; if (p) { setState(p); setHistory((h) => h.slice(0, -1)); } }} disabled={history.length === 0} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Undo</button>
            <button type="button" onClick={() => { setHistory([]); setState(createInitialTableTennisState(state.playerA, state.playerB, state.bestOfGames)); }} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">Reset</button>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white p-6 grid grid-cols-1 sm:grid-cols-2 gap-6 text-center">
          <div className="sm:col-span-2 text-amber-400 font-mono text-xs">{inDeuce ? 'DEUCE MODE: 1-serve alternation' : '2-serve alternation'} · Serving: {state.server === 'A' ? state.playerA : state.playerB}</div>
          {(['A', 'B'] as const).map((side) => {
            const name = side === 'A' ? state.playerA : state.playerB;
            const sc = side === 'A' ? state.scoreA : state.scoreB;
            const gm = side === 'A' ? state.gamesA : state.gamesB;
            return (
              <div key={side} className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2.5">
                <input value={name} onChange={(e) => setState((s) => (side === 'A' ? {...s, playerA: e.target.value} : {...s, playerB: e.target.value}))} className="w-full text-center bg-transparent font-bold text-base border-b border-slate-700 pb-1" />
                <div className="font-mono text-6xl font-bold tabular-nums text-emerald-400">{sc}</div>
                <div className="font-mono">Games Won: <strong className="text-amber-400">{gm}</strong></div>
                <button type="button" disabled={Boolean(state.winner)} onClick={() => score(side)} className="w-full py-2 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-40">+1 Point</button>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch13SportsPartA(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b13-1251': return <SportsScoreboardTool {...props} />;
    case 'b13-1252': return <MatchTimerTool {...props} />;
    case 'b13-1253': return <TournamentBracketTool {...props} />;
    case 'b13-1254': return <RoundRobinTool {...props} />;
    case 'b13-1255': return <LeagueTableTool {...props} />;
    case 'b13-1256': return <FixtureSchedulerTool {...props} />;
    case 'b13-1257': return <CricketScorecardTool {...props} />;
    case 'b13-1258': return <CricketRunRateTool {...props} />;
    case 'b13-1259': return <CricketPlayerStatsTool {...props} />;
    case 'b13-1260': return <FootballStatsTool {...props} />;
    case 'b13-1261': return <BasketballStatsTool {...props} />;
    case 'b13-1262': return <TennisScoreboardTool {...props} />;
    case 'b13-1263': return <BadmintonScoreboardTool {...props} />;
    case 'b13-1264': return <VolleyballScoreboardTool {...props} />;
    case 'b13-1265': return <TableTennisScoreboardTool {...props} />;
    default: return null;
  }
}
