import React, {useEffect, useState} from 'react';
import {AlertCircle, Pause, Play, RotateCcw} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {formatNumber, type ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch06FitnessTool} from './batch06Fitness';
import {renderBatch12PetPartA} from './batch12PetPartA';
import {renderBatch12PetPartB} from './batch12PetPartB';
import {renderBatch13SportsPartA} from './batch13SportsPartA';
import {renderBatch13SportsPartB} from './batch13SportsPartB';

const DisclaimerBanner: React.FC = () => (
  <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
    <span>Informational wellness estimators only — not medical diagnosis, treatment, or clinical advice. All personal logs remain strictly local on your device.</span>
  </div>
);

const BodyNutritionTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sex, setSex] = useState<'male' | 'female'>('male');
  const [age, setAge] = useState('28');
  const [heightCm, setHeightCm] = useState('175');
  const [weightKg, setWeightKg] = useState('72');
  const [waistCm, setWaistCm] = useState('82');
  const [neckCm, setNeckCm] = useState('38');
  const [hipCm, setHipCm] = useState('96');
  const [act, setAct] = useState('1.55');
  const [goalMode, setGoalMode] = useState<'lose' | 'maintain' | 'gain'>('maintain');
  const [macroPreset, setMacroPreset] = useState<'balanced' | 'high_protein' | 'low_carb' | 'endurance'>('balanced');

  const macroRatios: Record<typeof macroPreset, {p: number; c: number; f: number; label: string}> = {
    balanced: {p: 30, c: 40, f: 30, label: 'Balanced 30/40/30'},
    high_protein: {p: 35, c: 35, f: 30, label: 'High Protein 35/35/30'},
    low_carb: {p: 35, c: 20, f: 45, label: 'Low Carb 35/20/45'},
    endurance: {p: 25, c: 55, f: 20, label: 'Endurance 25/55/20'},
  };
  const ratio = macroRatios[macroPreset];

  const h = Number(heightCm), w = Number(weightKg), a = Number(age);
  const bmi = h > 0 ? w / Math.pow(h / 100, 2) : 0;
  const bmr = sex === 'male' ? 10 * w + 6.25 * h - 5 * a + 5 : 10 * w + 6.25 * h - 5 * a - 161;
  const tdee = bmr * Number(act);
  const goalCalories = Math.max(1200, Math.round(tdee + (goalMode === 'lose' ? -500 : goalMode === 'gain' ? 300 : 0)));
  const inchesOver5Ft = Math.max(0, h / 2.54 - 60);
  const idealWeightKg = (sex === 'male' ? 50 : 45.5) + 2.3 * inchesOver5Ft;
  const hrMax = Math.round(208 - 0.7 * a);
  const whtr = h > 0 ? Number(waistCm) / h : 0;
  const navyBf = (() => {
    const wst = Number(waistCm), nck = Number(neckCm), hip = Number(hipCm);
    if (sex === 'male' && wst > nck && h > 0) {
      return 495 / (1.0324 - 0.19077 * Math.log10(wst - nck) + 0.15456 * Math.log10(h)) - 450;
    }
    if (sex === 'female' && wst + hip > nck && h > 0) {
      return 495 / (1.29579 - 0.35004 * Math.log10(wst + hip - nck) + 0.221 * Math.log10(h)) - 450;
    }
    return NaN;
  })();

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <DisclaimerBanner />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Sex<select value={sex} onChange={(e) => setSex(e.target.value as 'male' | 'female')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="male">Male</option><option value="female">Female</option></select></label>
          <label>Age (yrs)<input type="number" value={age} onChange={(e) => setAge(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Height (cm)<input type="number" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Weight (kg)<input type="number" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Waist (cm)<input type="number" value={waistCm} onChange={(e) => setWaistCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Neck (cm)<input type="number" value={neckCm} onChange={(e) => setNeckCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          {sex === 'female' && <label>Hip (cm)<input type="number" value={hipCm} onChange={(e) => setHipCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>}
          <label>Activity<select value={act} onChange={(e) => setAct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="1.2">Sedentary (1.2)</option><option value="1.375">Light (1.375)</option><option value="1.55">Moderate (1.55)</option><option value="1.725">Active (1.725)</option></select></label>
          <label>Calorie Goal
            <select value={goalMode} onChange={(e) => setGoalMode(e.target.value as typeof goalMode)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="lose">Fat Loss (-500 kcal)</option>
              <option value="maintain">Maintain Weight</option>
              <option value="gain">Lean Gain (+300 kcal)</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">BMI</div><div className="text-lg font-bold mt-1">{bmi.toFixed(1)}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">BMR / TDEE</div><div className="text-lg font-bold mt-1">{Math.round(bmr)} / {Math.round(tdee)}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Goal Calories</div><div className="text-lg font-bold text-blue-600 mt-1">{goalCalories} kcal</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Devine Ideal Wt</div><div className="text-lg font-bold mt-1">{idealWeightKg.toFixed(1)} kg</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Target HR (60–85%)</div><div className="text-lg font-bold mt-1">{Math.round(hrMax * 0.6)}–{Math.round(hrMax * 0.85)} bpm</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Navy BF / WHtR</div><div className="text-lg font-bold mt-1">{Number.isFinite(navyBf) ? `${navyBf.toFixed(1)}%` : 'N/A'} / {whtr.toFixed(2)}</div></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold">Macronutrient Breakdown</span>
            <select value={macroPreset} onChange={(e) => setMacroPreset(e.target.value as typeof macroPreset)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {Object.entries(macroRatios).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          <div className="font-mono">
            {ratio.label} at {goalCalories} kcal ({ratio.p}% P / {ratio.c}% C / {ratio.f}% F): <strong>{Math.round((goalCalories * (ratio.p / 100)) / 4)}g P</strong> · <strong>{Math.round((goalCalories * (ratio.c / 100)) / 4)}g C</strong> · <strong>{Math.round((goalCalories * (ratio.f / 100)) / 9)}g F</strong>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const FitnessTrainingTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [distKm, setDistKm] = useState('5');
  const [mins, setMins] = useState('25');
  const [liftKg, setLiftKg] = useState('80');
  const [reps, setReps] = useState('5');
  const [maxHrAge, setMaxHrAge] = useState('30');
  const [repCount, setRepCount] = useState(0);
  const [hiitSec, setHiitSec] = useState(30);
  const [hiitRun, setHiitRun] = useState(false);

  const [workoutNote, setWorkoutNote] = useState('5km Run · 26m');
  const [workouts, setWorkouts] = useState<Array<{id: string; kind: 'workout'; label: string; value: string; createdAt: number}>>([]);

  useEffect(() => {
    dbGetAll<{id: string; kind: string; label: string; value: string; createdAt: number}>('health').then((all) =>
      setWorkouts(all.filter((x) => x.kind === 'workout') as Array<{id: string; kind: 'workout'; label: string; value: string; createdAt: number}>)
    );
  }, []);

  useEffect(() => {
    if (!hiitRun) return;
    const id = setInterval(() => setHiitSec((s) => (s <= 1 ? (setHiitRun(false), 0) : s - 1)), 1000);
    return () => clearInterval(id);
  }, [hiitRun]);

  const paceMinPerKm = Number(distKm) > 0 ? Number(mins) / Number(distKm) : 0;
  const speedKmh = Number(mins) > 0 ? Number(distKm) / (Number(mins) / 60) : 0;
  const oneRm = Number(liftKg) * (1 + Number(reps) / 30); // Epley
  const hrMax = 208 - 0.7 * Number(maxHrAge); // Tanaka
  const hrZones = [
    ['Z1 Warm-Up (50–60%)', 0.5, 0.6],
    ['Z2 Fat Burn (60–70%)', 0.6, 0.7],
    ['Z3 Aerobic (70–80%)', 0.7, 0.8],
    ['Z4 Threshold (80–90%)', 0.8, 0.9],
    ['Z5 VO2 Max (90–100%)', 0.9, 1.0],
  ] as const;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <DisclaimerBanner />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Pace & Cycling Speed</h3>
            <label className="block">Distance (km)<input type="number" value={distKm} onChange={(e) => setDistKm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="block">Duration (minutes)<input type="number" value={mins} onChange={(e) => setMins(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">Pace: <strong>{paceMinPerKm.toFixed(2)} min/km</strong> · Speed: <strong>{speedKmh.toFixed(1)} km/h</strong></div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">1RM & HR Zones (Z1–Z5)</h3>
            <div className="grid grid-cols-2 gap-2">
              <label>Weight (kg)<input type="number" value={liftKg} onChange={(e) => setLiftKg(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Reps<input type="number" value={reps} onChange={(e) => setReps(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <label className="block">Age (Tanaka HRmax: {Math.round(hrMax)} bpm)<input type="number" value={maxHrAge} onChange={(e) => setMaxHrAge(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-0.5 text-[11px]">
              <div>Est. 1RM: <strong>{formatNumber(oneRm, 4)} kg</strong></div>
              {hrZones.map(([name, lo, hi]) => <div key={name}>{name}: <strong>{Math.round(hrMax * lo)}–{Math.round(hrMax * hi)}</strong></div>)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="font-bold text-sm">Workout Interval & Rep Counter</h3>
            <div className="flex items-center justify-between font-mono text-lg font-bold">
              <span>{hiitSec}s</span>
              <div className="flex gap-1">
                <button type="button" onClick={() => setHiitRun((r) => !r)} className="p-2 rounded bg-blue-600 text-white">{hiitRun ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}</button>
                <button type="button" onClick={() => { setHiitRun(false); setHiitSec(30); }} className="p-2 rounded border border-slate-300 dark:border-slate-700"><RotateCcw className="w-3.5 h-3.5" /></button>
              </div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
              <span className="font-mono font-bold text-base">Reps: {repCount}</span>
              <div className="flex gap-2">
                <button type="button" onClick={() => setRepCount((c) => c + 1)} className="px-3 py-1.5 rounded bg-emerald-600 text-white font-medium">+1 Rep</button>
                <button type="button" onClick={() => setRepCount(0)} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700">Reset</button>
              </div>
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold text-sm">Local Workout Log</div>
          <div className="flex gap-2">
            <input value={workoutNote} onChange={(e) => setWorkoutNote(e.target.value)} placeholder="Session summary" className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => { if (!workoutNote.trim()) return; const it = {id: `wo_${Date.now()}`, kind: 'workout' as const, label: workoutNote.trim(), value: new Date().toLocaleDateString(), createdAt: Date.now()}; await dbPut('health', it); setWorkouts((p) => [it, ...p]); setWorkoutNote(''); }} className="h-9 px-3 rounded bg-blue-600 text-white font-medium">Log Session</button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {workouts.map((w) => (
              <div key={w.id} className="py-1.5 flex justify-between">
                <span><strong>{w.label}</strong> · {w.value}</span>
                <button type="button" onClick={async () => { await dbDelete('health', w.id); setWorkouts((p) => p.filter((x) => x.id !== w.id)); }} className="text-rose-600">Delete</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const MindfulnessSleepTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [pattern, setPattern] = useState<'box' | '478'>('box');
  const [running, setRunning] = useState(false);
  const [tick, setTick] = useState(0);
  const [bedTimeIn, setBedTimeIn] = useState('23:15');
  const [wakeTime, setWakeTime] = useState('07:00');

  const [medMin, setMedMin] = useState(5);
  const [medLeft, setMedLeft] = useState(300);
  const [medRun, setMedRun] = useState(false);
  const [sleepHrs, setSleepHrs] = useState('7.5');
  const [sleepLogs, setSleepLogs] = useState<Array<{id: string; kind: 'sleep'; label: string; value: string; createdAt: number}>>([]);

  useEffect(() => {
    dbGetAll<{id: string; kind: string; label: string; value: string; createdAt: number}>('health').then((all) =>
      setSleepLogs(all.filter((x) => x.kind === 'sleep') as Array<{id: string; kind: 'sleep'; label: string; value: string; createdAt: number}>)
    );
  }, []);

  const ringBell = () => {
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 528;
      g.gain.setValueAtTime(0.2, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 2.2);
      osc.connect(g).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 2.3);
      osc.onended = () => ctx.close();
    } catch {}
  };

  useEffect(() => {
    if (!medRun) return;
    const id = setInterval(() => {
      setMedLeft((s) => {
        if (s <= 1) { setMedRun(false); ringBell(); return 0; }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [medRun]);

  const steps = pattern === 'box'
    ? [{label: 'Inhale', sec: 4}, {label: 'Hold', sec: 4}, {label: 'Exhale', sec: 4}, {label: 'Hold', sec: 4}]
    : [{label: 'Inhale', sec: 4}, {label: 'Hold', sec: 7}, {label: 'Exhale', sec: 8}];

  const totalCycle = steps.reduce((s, x) => s + x.sec, 0);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [running]);

  const currentPhase = (() => {
    let rem = tick % totalCycle;
    for (const st of steps) {
      if (rem < st.sec) return {label: st.label, left: st.sec - rem};
      rem -= st.sec;
    }
    return {label: steps[0].label, left: steps[0].sec};
  })();

  const bedtimes = [4, 5, 6].map((cycles) => {
    const [hh, mm] = wakeTime.split(':').map(Number);
    const wakeMin = (hh || 7) * 60 + (mm || 0);
    const bedMin = ((wakeMin - cycles * 90 - 15) % 1440 + 1440) % 1440;
    return `${cycles} cycles (${(cycles * 1.5).toFixed(1)}h): ${String(Math.floor(bedMin / 60)).padStart(2, '0')}:${String(bedMin % 60).padStart(2, '0')}`;
  });

  const sleepDuration = (() => {
    const [bh, bm] = bedTimeIn.split(':').map(Number);
    const [wh, wm] = wakeTime.split(':').map(Number);
    const diffMin = (((wh || 0) * 60 + (wm || 0)) - ((bh || 0) * 60 + (bm || 0)) + 1440) % 1440;
    const hrs = Math.floor(diffMin / 60);
    const mins = diffMin % 60;
    return {hrs, mins, cycles: (diffMin / 90).toFixed(1)};
  })();

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <DisclaimerBanner />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-center space-y-4">
            <div className="flex justify-center gap-2">
              <button type="button" onClick={() => { setPattern('box'); setTick(0); }} className={`px-3 py-1.5 rounded border ${pattern === 'box' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>Box (4-4-4-4)</button>
              <button type="button" onClick={() => { setPattern('478'); setTick(0); }} className={`px-3 py-1.5 rounded border ${pattern === '478' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>4-7-8 Calm</button>
            </div>
            <div className={`mx-auto w-32 h-32 rounded-full border-4 border-blue-500 flex flex-col items-center justify-center transition-transform duration-700 ${currentPhase.label === 'Inhale' ? 'scale-110 bg-blue-50 dark:bg-blue-950/40' : 'scale-95'}`}>
              <span className="text-sm font-bold">{currentPhase.label}</span>
              <span className="font-mono text-2xl font-bold">{currentPhase.left}s</span>
            </div>
            <button type="button" onClick={() => setRunning((r) => !r)} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-medium">{running ? 'Pause' : 'Start Guided Breathing'}</button>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-center gap-2">
              <span className="font-semibold">Meditation Bell:</span>
              <input type="number" min={1} max={60} value={medMin} onChange={(e) => { const m = Math.max(1, Number(e.target.value)); setMedMin(m); if (!medRun) setMedLeft(m * 60); }} className="w-14 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /> min
              <span className="font-mono font-bold">{String(Math.floor(medLeft / 60)).padStart(2, '0')}:{String(medLeft % 60).padStart(2, '0')}</span>
              <button type="button" onClick={() => setMedRun((r) => !r)} className="px-3 py-1 rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">{medRun ? 'Pause' : 'Start'}</button>
              <button type="button" onClick={ringBell} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Chime</button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="font-bold text-sm">Sleep Duration, Cycles &amp; Sleep Log</h3>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">Bedtime<input type="time" value={bedTimeIn} onChange={(e) => setBedTimeIn(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label className="block">Wake Time<input type="time" value={wakeTime} onChange={(e) => setWakeTime(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <div className="p-2.5 rounded bg-blue-50 dark:bg-blue-950/30 font-mono">
              Sleep Duration: <strong>{sleepDuration.hrs}h {sleepDuration.mins}m</strong> (~{sleepDuration.cycles} × 90m cycles)
            </div>
            <div className="space-y-1.5 font-mono">
              {bedtimes.map((b) => <div key={b} className="p-2 rounded bg-slate-50 dark:bg-slate-950">{b}</div>)}
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex gap-2">
              <input type="number" step="0.5" value={sleepHrs} onChange={(e) => setSleepHrs(e.target.value)} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="button" onClick={async () => { const it = {id: `slp_${Date.now()}`, kind: 'sleep' as const, label: `${sleepHrs} hrs sleep`, value: new Date().toLocaleDateString(), createdAt: Date.now()}; await dbPut('health', it); setSleepLogs((p) => [it, ...p]); }} className="px-3 py-1 rounded bg-blue-600 text-white font-medium">Log Night</button>
            </div>
            <div className="max-h-24 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 font-mono">
              {sleepLogs.map((s) => <div key={s.id} className="py-1 flex justify-between"><span>{s.label} ({s.value})</span><button type="button" onClick={async () => { await dbDelete('health', s.id); setSleepLogs((p) => p.filter((x) => x.id !== s.id)); }} className="text-rose-600">Del</button></div>)}
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

interface HealthLogItem {
  id: string;
  kind: 'water' | 'habit' | 'mood' | 'meds';
  label: string;
  value: string;
  createdAt: number;
}

const PersonalHealthLogsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [logs, setLogs] = useState<HealthLogItem[]>([]);
  const [kind, setKind] = useState<HealthLogItem['kind']>('water');
  const [label, setLabel] = useState('Water 250 mL');
  const [value, setValue] = useState('1 glass');

  const [stepsToday, setStepsToday] = useState(5400);
  const [stepGoal, setStepGoal] = useState(8000);
  const [cycleStart, setCycleStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [cycleDays, setCycleDays] = useState(28);
  const [postureActive, setPostureActive] = useState(false);

  useEffect(() => {
    dbGetAll<HealthLogItem>('health').then((all) => setLogs(all.sort((a, b) => b.createdAt - a.createdAt)));
  }, []);

  useEffect(() => {
    if (!postureActive) return;
    const id = setInterval(() => {
      try {
        const ctx = new AudioContext();
        const o = ctx.createOscillator();
        o.frequency.value = 660;
        o.connect(ctx.destination);
        o.start();
        o.stop(ctx.currentTime + 0.15);
        o.onended = () => ctx.close();
      } catch {}
    }, 1200000); // 20m eye/posture reminder while tab open
    return () => clearInterval(id);
  }, [postureActive]);

  const add = async () => {
    if (!label.trim()) return;
    const item: HealthLogItem = {id: `hlog_${Date.now()}`, kind, label: label.trim(), value: value.trim(), createdAt: Date.now()};
    await dbPut('health', item);
    setLogs((p) => [item, ...p]);
  };

  const cycleDates = (() => {
    const start = new Date(`${cycleStart}T00:00:00`);
    if (Number.isNaN(start.getTime())) return null;
    const addD = (d: number) => {
      const dt = new Date(start);
      dt.setDate(dt.getDate() + d);
      return dt.toISOString().slice(0, 10);
    };
    const ovuOffset = cycleDays - 14;
    return {nextPeriod: addD(cycleDays), fertileStart: addD(ovuOffset - 4), fertileEnd: addD(ovuOffset + 1)};
  })();

  const stepPct = Math.min(100, Math.round((stepsToday / Math.max(1, stepGoal)) * 100));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <DisclaimerBanner />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-bold text-sm">Daily Step Goal & Posture Break</div>
            <div className="grid grid-cols-2 gap-2">
              <label>Steps<input type="number" value={stepsToday} onChange={(e) => setStepsToday(Number(e.target.value))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Goal<input type="number" value={stepGoal} onChange={(e) => setStepGoal(Number(e.target.value))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-emerald-500" style={{width: `${stepPct}%`}} /></div>
            <div className="flex justify-between items-center pt-1">
              <span className="font-mono">{stepPct}% of daily goal</span>
              <button type="button" onClick={() => setPostureActive((p) => !p)} className={`px-3 py-1 rounded ${postureActive ? 'bg-emerald-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>{postureActive ? '20m Posture Alert: ON' : 'Enable 20m Posture Alert'}</button>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-bold text-sm">Menstrual Cycle Window Estimator</div>
            <div className="grid grid-cols-2 gap-2">
              <label>Last Period Start<input type="date" value={cycleStart} onChange={(e) => setCycleStart(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Cycle Length (days)<input type="number" min={20} max={45} value={cycleDays} onChange={(e) => setCycleDays(Number(e.target.value))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            {cycleDates && (
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-0.5">
                <div>Next Period Est: <strong>{cycleDates.nextPeriod}</strong></div>
                <div>Estimated Fertile Window: <strong>{cycleDates.fertileStart}</strong> to <strong>{cycleDates.fertileEnd}</strong></div>
              </div>
            )}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2">
          <select value={kind} onChange={(e) => setKind(e.target.value as HealthLogItem['kind'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="water">Water & Hydration</option>
            <option value="habit">Habit / Steps</option>
            <option value="mood">Mood Journal</option>
            <option value="meds">Medication Schedule</option>
          </select>
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Entry title" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Amount / Time / Note" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={add} className="h-9 px-3 rounded bg-blue-600 text-white font-medium">Log Locally</button>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {logs.length === 0 && <div className="p-4 text-slate-500">No wellness logs recorded yet.</div>}
          {logs.map((l) => (
            <div key={l.id} className="p-3 flex items-center justify-between gap-2">
              <div>
                <span className="uppercase font-mono text-[10px] text-slate-400 mr-2">{l.kind}</span>
                <strong className="text-slate-900 dark:text-white">{l.label}</strong> · <span className="text-slate-500">{l.value}</span>
                <span className="ml-2 text-slate-400">{new Date(l.createdAt).toLocaleString()}</span>
              </div>
              <button type="button" onClick={async () => { await dbDelete('health', l.id); setLogs((p) => p.filter((x) => x.id !== l.id)); }} className="text-rose-600 hover:underline">Delete</button>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
          <h3 className="font-bold text-sm">Offline Basic First-Aid Reference</h3>
          <p className="text-slate-600 dark:text-slate-400">Call local emergency services immediately for severe bleeding, chest pain, breathing distress, or loss of consciousness. For minor cuts: wash with clean running water and cover cleanly. For minor thermal burns: cool under cool running water for 20 minutes; do not apply ice or butter.</p>
        </div>
      </div>
    </ToolShell>
  );
};

export default function Suite17Health(props: ToolComponentProps) {
  const b13 = renderBatch13SportsPartA(props) ?? renderBatch13SportsPartB(props);
  if (b13) return b13;
  const b12 = renderBatch12PetPartA(props) ?? renderBatch12PetPartB(props);
  if (b12) return b12;
  const b6 = renderBatch06FitnessTool(props);
  if (b6) return b6;
  switch (props.tool.componentKey) {
    case 's17-body': return <BodyNutritionTool {...props} />;
    case 's17-fitness': return <FitnessTrainingTool {...props} />;
    case 's17-mindfulness': return <MindfulnessSleepTool {...props} />;
    case 's17-logs': return <PersonalHealthLogsTool {...props} />;
    default: return <BodyNutritionTool {...props} />;
  }
}
