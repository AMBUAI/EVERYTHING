import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {TOOLS_BATCH_11} from '../../registry/toolsBatch11';
import {type ToolComponentProps} from '../../utils/toolHelpers';
import {
  estimateRefreshRateStats,
  inspectBrowserSensorApis,
  type RefreshRateStats,
} from './batch11PhoneEngines';

// =========================================================================
// #1014 SCREEN TOUCH TESTER
// =========================================================================
interface PointerLog {
  id: number;
  x: number;
  y: number;
  startMs: number;
  durationMs: number;
  type: string;
}

const ScreenTouchTesterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [activePts, setActivePts] = useState<Map<number, PointerLog>>(new Map());
  const [trails, setTrails] = useState<Array<{x: number; y: number}>>([]);
  const [lastGesture, setLastGesture] = useState('Tap, hold, or drag inside the surface below.');
  const boxRef = useRef<HTMLDivElement | null>(null);

  const relPos = (e: React.PointerEvent) => {
    const r = boxRef.current?.getBoundingClientRect();
    return r ? {x: Math.round(e.clientX - r.left), y: Math.round(e.clientY - r.top)} : {x: 0, y: 0};
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Inspects browser pointer and touch events inside the interactive pad. Does not diagnose physical hardware digitiser faults outside active viewport events.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <div className="font-mono">Active Contacts: <strong>{activePts.size}</strong> · {lastGesture}</div>
          <button type="button" onClick={() => { setActivePts(new Map()); setTrails([]); setLastGesture('Cleared surface.'); }} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Reset Surface</button>
        </div>

        <div
          ref={boxRef}
          className="relative h-72 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 touch-none select-none overflow-hidden"
          onPointerDown={(e) => {
            const pos = relPos(e);
            const pt: PointerLog = {id: e.pointerId, x: pos.x, y: pos.y, startMs: Date.now(), durationMs: 0, type: e.pointerType};
            setActivePts((m) => new Map(m).set(e.pointerId, pt));
            setLastGesture(`Down (${e.pointerType}) at (${pos.x}, ${pos.y})`);
          }}
          onPointerMove={(e) => {
            if (!activePts.has(e.pointerId)) return;
            const pos = relPos(e);
            setActivePts((m) => {
              const next = new Map(m);
              const prev = next.get(e.pointerId);
              if (prev) next.set(e.pointerId, {...prev, x: pos.x, y: pos.y, durationMs: Date.now() - prev.startMs});
              return next;
            });
            setTrails((t) => [...t.slice(-180), pos]);
            setLastGesture(`Move at (${pos.x}, ${pos.y})`);
          }}
          onPointerUp={(e) => {
            const cur = activePts.get(e.pointerId);
            if (cur) setLastGesture(`Released after ${Date.now() - cur.startMs} ms at (${cur.x}, ${cur.y})`);
            setActivePts((m) => { const n = new Map(m); n.delete(e.pointerId); return n; });
          }}
          onPointerCancel={(e) => {
            setActivePts((m) => { const n = new Map(m); n.delete(e.pointerId); return n; });
          }}
        >
          <svg className="absolute inset-0 w-full h-full pointer-events-none">
            {trails.map((p, idx) => <circle key={idx} cx={p.x} cy={p.y} r="2.5" fill="#3b82f6" opacity="0.65" />)}
            {Array.from(activePts.values()).map((pt) => (
              <g key={pt.id}>
                <circle cx={pt.x} cy={pt.y} r="22" fill="#2563eb" fillOpacity="0.22" stroke="#2563eb" strokeWidth="2" />
                <text x={pt.x} y={pt.y - 26} textAnchor="middle" fontSize="10" fill="currentColor" className="font-mono text-slate-700 dark:text-slate-200">({pt.x}, {pt.y})</text>
              </g>
            ))}
          </svg>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1015 MULTITOUCH TESTER
// =========================================================================
const TOUCH_COLORS = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#6366f1'];

const MultitouchTesterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [touches, setTouches] = useState<Array<{id: number; x: number; y: number}>>([]);
  const [maxObserved, setMaxObserved] = useState(0);
  const [trails, setTrails] = useState<Array<{x: number; y: number; color: string}>>([]);
  const areaRef = useRef<HTMLDivElement | null>(null);

  const syncTouches = (e: React.TouchEvent<HTMLDivElement>) => {
    const r = areaRef.current?.getBoundingClientRect();
    if (!r) return;
    const list = Array.from(e.touches).map((t) => ({
      id: t.identifier,
      x: Math.round(t.clientX - r.left),
      y: Math.round(t.clientY - r.top),
    }));
    setTouches(list);
    setMaxObserved((m) => Math.max(m, list.length));
    if (list.length > 0) {
      setTrails((prev) => [
        ...prev.slice(-240),
        ...list.map((t, i) => ({x: t.x, y: t.y, color: TOUCH_COLORS[Math.abs(t.id + i) % TOUCH_COLORS.length]})),
      ]);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Reports only simultaneous Touch events delivered by your browser. Note that OS three-finger screenshot gestures or desktop mouse hardware limit observed touch points.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-3 items-center justify-between font-mono">
          <div>Active Points: <strong>{touches.length}</strong> · Max Observed: <strong>{maxObserved}</strong> · Reported maxTouchPoints: <strong>{navigator.maxTouchPoints || 0}</strong></div>
          <button type="button" onClick={() => { setTouches([]); setMaxObserved(0); setTrails([]); }} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-sans">Reset</button>
        </div>

        <div
          ref={areaRef}
          className="relative h-80 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-slate-900 text-white touch-none select-none overflow-hidden flex items-center justify-center"
          onTouchStart={syncTouches}
          onTouchMove={syncTouches}
          onTouchEnd={syncTouches}
          onTouchCancel={syncTouches}
        >
          {touches.length === 0 && <span className="text-slate-400">Place multiple fingers here on a touch-capable screen</span>}
          <svg className="absolute inset-0 w-full h-full pointer-events-none">
            {trails.map((p, idx) => <circle key={idx} cx={p.x} cy={p.y} r="2" fill={p.color} opacity="0.7" />)}
            {touches.map((t, idx) => {
              const col = TOUCH_COLORS[idx % TOUCH_COLORS.length];
              return (
                <g key={t.id}>
                  <circle cx={t.x} cy={t.y} r="28" fill={col} fillOpacity="0.3" stroke={col} strokeWidth="2.5" />
                  <text x={t.x} y={t.y + 4} textAnchor="middle" fontSize="11" fill="#ffffff" fontWeight="bold">#{t.id} ({t.x},{t.y})</text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1016 SCREEN DEAD PIXEL CHECKER
// =========================================================================
const DeadPixelCheckerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const SLIDES = [
    {name: 'Pure Black', hex: '#000000'},
    {name: 'Pure White', hex: '#ffffff'},
    {name: 'Pure Red', hex: '#ff0000'},
    {name: 'Pure Green', hex: '#00ff00'},
    {name: 'Pure Blue', hex: '#0000ff'},
    {name: 'Neutral Grey', hex: '#808080'},
  ];
  const [idx, setIdx] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [brightnessPct, setBrightnessPct] = useState(100);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Dead pixel detection is manual visual inspection: software cannot inspect physical subpixels on your display panel.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          {SLIDES.map((s, i) => (
            <button key={s.name} type="button" onClick={() => setIdx(i)} className={`px-3 py-1.5 rounded-lg border font-medium ${idx === i ? 'ring-2 ring-blue-500 border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>
              {s.name}
            </button>
          ))}
          <button type="button" onClick={() => setFullscreen(true)} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold ml-auto">Fullscreen Inspection</button>
        </div>

        <label className="block max-w-xs">Visual Brightness Filter ({brightnessPct}%)<input type="range" min={25} max={100} value={brightnessPct} onChange={(e) => setBrightnessPct(Number(e.target.value))} className="w-full mt-1" /></label>

        <div className="h-64 rounded-xl border border-slate-300 dark:border-slate-700 overflow-hidden cursor-pointer" style={{backgroundColor: SLIDES[idx].hex, filter: `brightness(${brightnessPct}%)`}} onClick={() => setIdx((i) => (i + 1) % SLIDES.length)} />

        {fullscreen && (
          <div onClick={() => setIdx((i) => (i + 1) % SLIDES.length)} className="fixed inset-0 z-50 cursor-pointer flex items-end justify-between p-5" style={{backgroundColor: SLIDES[idx].hex, filter: `brightness(${brightnessPct}%)`}}>
            <span className="px-3 py-1.5 rounded bg-black/70 text-white font-mono">Tap screen for next colour ({SLIDES[idx].name})</span>
            <button type="button" onClick={(e) => { e.stopPropagation(); setFullscreen(false); }} className="px-4 py-1.5 rounded bg-rose-600 text-white font-bold">Exit</button>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1017 SCREEN REFRESH RATE ESTIMATOR
// =========================================================================
const RefreshRateEstimatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [running, setRunning] = useState(false);
  const [durationSec, setDurationSec] = useState('3');
  const [stats, setStats] = useState<RefreshRateStats | null>(null);

  useEffect(() => {
    if (!running) return;
    let rafId = 0;
    const stamps: number[] = [];
    const endAt = performance.now() + Math.max(1, Math.min(10, Number(durationSec) || 3)) * 1000;
    const loop = (ts: number) => {
      stamps.push(ts);
      if (ts < endAt) {
        rafId = requestAnimationFrame(loop);
      } else {
        setStats(estimateRefreshRateStats(stamps));
        setRunning(false);
      }
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [running, durationSec]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Estimates browser animation callback rate via requestAnimationFrame. Battery saver, thermal throttling, or browser frame caps may differ from raw panel hardware Hz.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-3 items-center">
          <label className="flex items-center gap-2">Sample Duration (s)
            <select value={durationSec} onChange={(e) => setDurationSec(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              <option value="2">2 seconds</option>
              <option value="3">3 seconds</option>
              <option value="5">5 seconds</option>
            </select>
          </label>
          <button type="button" disabled={running} onClick={() => setRunning(true)} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50">
            {running ? 'Sampling Frames...' : 'Measure Frame Cadence'}
          </button>
        </div>

        {stats && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Estimated FPS</div><div className="text-xl font-bold text-blue-600">{stats.estimatedFps} Hz</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Avg Frame Delta</div><div className="text-lg font-bold">{stats.avgDeltaMs} ms</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Min / Max FPS</div><div className="text-lg font-bold">{stats.minFps} / {stats.maxFps}</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Frame Jitter</div><div className="text-lg font-bold">{stats.jitterMs} ms</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Frames</div><div className="text-lg font-bold">{stats.sampleCount}</div></div>
            </div>
            {stats.frameFpsSeries.length > 2 && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <svg viewBox="0 0 320 75" className="w-full h-24">
                  <polyline
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth="1.5"
                    points={stats.frameFpsSeries.slice(0, 180).map((f, i, a) => `${(i / Math.max(1, a.length - 1)) * 320},${70 - Math.min(65, (f / Math.max(120, stats.maxFps)) * 65)}`).join(' ')}
                  />
                </svg>
              </div>
            )}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1018 SCREEN RESPONSE TEST PATTERN
// =========================================================================
const ResponseTestPatternTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [speed, setSpeed] = useState(4);
  const [running, setRunning] = useState(true);
  const [pos, setPos] = useState(0);

  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let cur = 0;
    const step = () => {
      cur = (cur + speed) % 100;
      setPos(cur);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [running, speed]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Provides moving high-contrast and grayscale transition bars for manual visual motion blur inspection. Does not perform calibrated lab photodiode response-time measurement.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-3 items-center">
          <button type="button" onClick={() => setRunning((r) => !r)} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">{running ? 'Pause Pattern' : 'Resume Pattern'}</button>
          <label className="flex items-center gap-2 flex-1 max-w-xs">Speed ({speed})<input type="range" min={1} max={10} step={0.5} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="w-full" /></label>
        </div>

        <div className="space-y-3">
          <div className="h-16 rounded-lg bg-slate-900 relative overflow-hidden border border-slate-700">
            <div className="absolute top-2 bottom-2 w-10 rounded bg-white" style={{left: `${pos}%`}} />
          </div>
          <div className="h-16 rounded-lg bg-slate-600 relative overflow-hidden border border-slate-700">
            <div className="absolute top-2 bottom-2 w-10 rounded bg-slate-950 border border-slate-400" style={{left: `${(pos + 35) % 100}%`}} />
          </div>
          <div className="h-16 rounded-lg bg-white relative overflow-hidden border border-slate-300">
            <div className="absolute top-2 bottom-2 w-10 rounded bg-cyan-500" style={{left: `${(pos + 65) % 100}%`}} />
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1019 DEVICE SOUND GENERATOR
// =========================================================================
const DeviceSoundGeneratorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [freq, setFreq] = useState(440);
  const [wave, setWave] = useState<OscillatorType>('sine');
  const [volume, setVolume] = useState(0.15);
  const [playing, setPlaying] = useState(false);
  const [sweepEnd, setSweepEnd] = useState('1200');
  const ctxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);

  useEffect(() => () => {
    try { oscRef.current?.stop(); } catch { /* noop */ }
    void ctxRef.current?.close().catch(() => {});
  }, []);

  useEffect(() => {
    if (oscRef.current && ctxRef.current) {
      oscRef.current.frequency.setValueAtTime(freq, ctxRef.current.currentTime);
      oscRef.current.type = wave;
    }
    if (gainRef.current && ctxRef.current) {
      gainRef.current.gain.setValueAtTime(Math.min(0.5, volume), ctxRef.current.currentTime);
    }
  }, [freq, wave, volume]);

  const start = () => {
    const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = wave;
    osc.frequency.value = freq;
    g.gain.value = Math.min(0.5, volume);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start();
    ctxRef.current = ctx;
    oscRef.current = osc;
    gainRef.current = g;
    setPlaying(true);
  };

  const stop = () => {
    try { oscRef.current?.stop(); } catch { /* noop */ }
    void ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    oscRef.current = null;
    gainRef.current = null;
    setPlaying(false);
  };

  const runSweep = () => {
    if (!playing || !oscRef.current || !ctxRef.current) return;
    const endHz = Math.max(20, Math.min(18000, Number(sweepEnd) || 1200));
    oscRef.current.frequency.linearRampToValueAtTime(endHz, ctxRef.current.currentTime + 3);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Audio synthesis begins muted until started and caps default volume to protect your hearing and speakers. Lower headphone volume before testing high frequencies.">
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
          <strong>Hearing Safety Notice:</strong> Start at low volume when wearing earphones. High-amplitude square/sawtooth waves sound louder than sine waves.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label>Frequency ({freq} Hz)<input type="range" min={40} max={12000} step={5} value={freq} onChange={(e) => setFreq(Number(e.target.value))} className="w-full mt-1" /></label>
            <label>Waveform
              <select value={wave} onChange={(e) => setWave(e.target.value as OscillatorType)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="sine">Sine</option>
                <option value="square">Square</option>
                <option value="triangle">Triangle</option>
                <option value="sawtooth">Sawtooth</option>
              </select>
            </label>
            <label>Output Gain ({Math.round(volume * 100)}%, safe cap 50%)<input type="range" min={0.01} max={0.5} step={0.01} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="w-full mt-1" /></label>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <button type="button" onClick={playing ? stop : start} className={`px-5 py-2 rounded-lg text-white font-semibold ${playing ? 'bg-rose-600' : 'bg-blue-600'}`}>{playing ? 'Stop Audio' : 'Play Tone'}</button>
            <input type="number" min={20} max={18000} value={sweepEnd} onChange={(e) => setSweepEnd(e.target.value)} className="w-24 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" disabled={!playing} onClick={runSweep} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40">3s Sweep to {sweepEnd} Hz</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1020 FREQUENCY HEARING TEST (Informal exercise)
// =========================================================================
const TEST_FREQS = [250, 500, 1000, 2000, 4000, 8000, 12000, 15000];

const FrequencyHearingTestTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [selectedHz, setSelectedHz] = useState(1000);
  const [playingHz, setPlayingHz] = useState<number | null>(null);
  const [logs, setLogs] = useState<Array<{hz: number; heard: 'Heard clearly' | 'Faint' | 'Not heard'; ts: string}>>([]);
  const ctxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);

  const stopPlay = () => {
    try { oscRef.current?.stop(); } catch { /* noop */ }
    void ctxRef.current?.close().catch(() => {});
    setPlayingHz(null);
  };

  useEffect(() => () => stopPlay(), []);

  const playTestTone = (hz: number) => {
    stopPlay();
    const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = hz;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    ctxRef.current = ctx;
    oscRef.current = osc;
    setSelectedHz(hz);
    setPlayingHz(hz);
  };

  const logResp = (heard: 'Heard clearly' | 'Faint' | 'Not heard') => {
    stopPlay();
    setLogs((p) => [{hz: selectedHz, heard, ts: new Date().toLocaleTimeString()}, ...p]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
          <strong>Informal Listening Exercise Only:</strong> Uncalibrated device speakers, earphones, and background noise strongly affect results. This is NOT a calibrated audiogram or medical hearing diagnosis.
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            {TEST_FREQS.map((hz) => (
              <button key={hz} type="button" onClick={() => playTestTone(hz)} className={`px-3 py-1.5 rounded-lg border font-mono ${playingHz === hz ? 'bg-blue-600 text-white border-blue-600' : selectedHz === hz ? 'border-blue-500 font-bold' : 'border-slate-300 dark:border-slate-700'}`}>
                {hz >= 1000 ? `${hz / 1000} kHz` : `${hz} Hz`}
              </button>
            ))}
            {playingHz && <button type="button" onClick={stopPlay} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold">Stop</button>}
          </div>
          <div className="flex flex-wrap gap-2 items-center pt-2">
            <span className="font-semibold">Log response for {selectedHz} Hz:</span>
            <button type="button" onClick={() => logResp('Heard clearly')} className="px-3 py-1.5 rounded bg-emerald-600 text-white font-medium">Heard Clearly</button>
            <button type="button" onClick={() => logResp('Faint')} className="px-3 py-1.5 rounded bg-amber-500 text-white font-medium">Faint</button>
            <button type="button" onClick={() => logResp('Not heard')} className="px-3 py-1.5 rounded bg-slate-700 text-white font-medium">Not Heard</button>
          </div>
        </div>

        {logs.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1 font-mono">
            <div className="font-sans font-bold mb-1">Session Log ({logs.length})</div>
            {logs.map((l, i) => (
              <div key={i} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span>{l.hz} Hz — <strong>{l.heard}</strong></span>
                <span className="text-slate-500">{l.ts}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1021 MICROPHONE LEVEL MONITOR (Zero recording / zero persistence)
// =========================================================================
const MicLevelMonitorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [active, setActive] = useState(false);
  const [levelPct, setLevelPct] = useState(0);
  const [peakPct, setPeakPct] = useState(0);
  const [avgPct, setAvgPct] = useState(0);
  const [status, setStatus] = useState('Microphone inactive. No audio is recorded, saved, or transmitted.');
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef(0);

  const stop = () => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    setActive(false);
    setLevelPct(0);
    setStatus('Monitoring stopped.');
  };

  useEffect(() => () => stop(), []);

  const start = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('Microphone API unavailable in this browser.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
      const ctx = new AudioCtx();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      src.connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      streamRef.current = stream;
      ctxRef.current = ctx;
      setActive(true);
      setPeakPct(0);
      setStatus('Live microphone metering active (strictly in-memory AnalyserNode; no recording).');

      let runningAvg = 0;
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        const pct = Math.min(100, Math.round(rms * 280));
        runningAvg = runningAvg * 0.9 + pct * 0.1;
        setLevelPct(pct);
        setAvgPct(Math.round(runningAvg));
        setPeakPct((p) => Math.max(p, pct));
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Microphone permission denied.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Displays relative live signal amplitude in real time using Web Audio AnalyserNode without recording, storing, or transmitting audio.">
      <div className="space-y-4 text-xs">
        <div className="flex gap-2">
          <button type="button" onClick={active ? stop : start} className={`px-4 py-2 rounded-lg text-white font-semibold ${active ? 'bg-rose-600' : 'bg-blue-600'}`}>{active ? 'Stop Monitor' : 'Start Mic Monitor'}</button>
          <button type="button" onClick={() => setPeakPct(0)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Reset Peak</button>
        </div>
        <p className="font-mono text-slate-500">{status}</p>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="h-7 rounded-lg bg-slate-100 dark:bg-slate-950 overflow-hidden border border-slate-200 dark:border-slate-800">
            <div className={`h-full transition-all duration-75 ${levelPct > 80 ? 'bg-rose-500' : levelPct > 50 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{width: `${levelPct}%`}} />
          </div>
          <div className="grid grid-cols-3 gap-3 font-mono">
            <div>Live Relative Level: <strong>{levelPct}%</strong></div>
            <div>Rolling Average: <strong>{avgPct}%</strong></div>
            <div>Session Peak: <strong>{peakPct}%</strong></div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1022 MICROPHONE CHANNEL TESTER
// =========================================================================
const MicChannelTesterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [channelCount, setChannelCount] = useState<number | null>(null);
  const [recording, setRecording] = useState(false);
  const [audioUrl, setAudioUrl] = useState('');
  const [status, setStatus] = useState('Click Refresh Inputs or Record 3s Test Clip.');
  const recRef = useRef<MediaRecorder | null>(null);

  useEffect(() => () => { if (audioUrl) URL.revokeObjectURL(audioUrl); }, [audioUrl]);

  const refreshDevices = async () => {
    try {
      const list = (await navigator.mediaDevices?.enumerateDevices?.()) || [];
      const inputs = list.filter((d) => d.kind === 'audioinput');
      setDevices(inputs);
      if (inputs[0] && !selectedId) setSelectedId(inputs[0].deviceId);
      setStatus(`Found ${inputs.length} audio input device(s). Labels appear after mic permission grant.`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Unable to enumerate devices.');
    }
  };

  const recordClip = async () => {
    try {
      if (audioUrl) { URL.revokeObjectURL(audioUrl); setAudioUrl(''); }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: selectedId ? {deviceId: {exact: selectedId}} : true,
      });
      const track = stream.getAudioTracks()[0];
      const settings = track?.getSettings?.() || {};
      setChannelCount(typeof settings.channelCount === 'number' ? settings.channelCount : null);
      const mr = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      mr.ondataavailable = (ev) => { if (ev.data.size > 0) chunks.push(ev.data); };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, {type: mr.mimeType || 'audio/webm'});
        setAudioUrl(URL.createObjectURL(blob));
        setRecording(false);
        setStatus('Test clip ready below (stored in RAM only).');
      };
      recRef.current = mr;
      mr.start();
      setRecording(true);
      setStatus('Recording local mic test clip... press Stop when ready.');
      await refreshDevices();
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Microphone access failed.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Inspects available browser audio inputs, reported channel count, and provides a manual record/replay test. Browsers may restrict raw multi-mic hardware selection on mobile.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={refreshDevices} className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Refresh Audio Inputs</button>
          <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 max-w-xs">
            {devices.length === 0 && <option value="">Default Microphone</option>}
            {devices.map((d, i) => <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Audio Input ${i + 1}`}</option>)}
          </select>
          <button type="button" onClick={recording ? () => recRef.current?.stop() : recordClip} className={`px-4 py-2 rounded-lg text-white font-semibold ${recording ? 'bg-rose-600' : 'bg-blue-600'}`}>
            {recording ? 'Stop Recording' : 'Record Test Clip'}
          </button>
        </div>
        <div className="font-mono text-slate-600 dark:text-slate-400">
          Reported Channel Count: <strong>{channelCount ?? 'Unknown until activated'}</strong> · {status}
        </div>
        {audioUrl && <audio controls src={audioUrl} className="w-full" />}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1023 SPEAKER LEFT-RIGHT TESTER
// =========================================================================
const SpeakerLeftRightTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [notes, setNotes] = useState('');
  const [activeChannel, setActiveChannel] = useState<string>('Idle');

  const playPan = (label: string, panValue: number | 'mono') => {
    const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = panValue === -1 ? 440 : panValue === 1 ? 587.33 : 523.25;
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.9);
    if (panValue !== 'mono' && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = panValue;
      osc.connect(gain);
      gain.connect(panner);
      panner.connect(ctx.destination);
    } else {
      osc.connect(gain);
      gain.connect(ctx.destination);
    }
    osc.start();
    osc.stop(ctx.currentTime + 0.9);
    setActiveChannel(`Playing ${label}`);
    setTimeout(() => {
      void ctx.close().catch(() => {});
      setActiveChannel('Idle');
    }, 950);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Routes short test tones to Left (-1), Right (+1), Center Stereo (0), or Mono via Web Audio StereoPannerNode.">
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
          <strong>Low-Volume Start:</strong> Keep headphone/speaker volume moderate before testing stereo channels.
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => playPan('Left Channel', -1)} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Test Left</button>
          <button type="button" onClick={() => playPan('Right Channel', 1)} className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold">Test Right</button>
          <button type="button" onClick={() => playPan('Stereo Center', 0)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Test Stereo Both</button>
          <button type="button" onClick={() => playPan('Mono Compare', 'mono')} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Mono Comparison</button>
        </div>
        <div className="font-mono text-slate-500">Status: <strong>{activeChannel}</strong></div>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Observation notes (e.g., left earbud quieter than right, speaker buzz, mono folddown check)..." className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1024 DEVICE SENSOR AVAILABILITY CHECKER
// =========================================================================
const SensorAvailabilityCheckerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [liveStatus, setLiveStatus] = useState<Record<string, string>>({});
  const entries = useMemo(
    () => inspectBrowserSensorApis(window as unknown as Record<string, unknown>, navigator as unknown as Record<string, unknown>),
    []
  );

  const probeEvents = async () => {
    setLiveStatus((p) => ({...p, deviceorientation: 'Listening...', devicemotion: 'Listening...'}));
    const dm = DeviceMotionEvent as unknown as {requestPermission?: () => Promise<string>};
    if (typeof dm?.requestPermission === 'function') {
      try { await dm.requestPermission(); } catch { /* ignore */ }
    }
    let gotOrient = false;
    let gotMotion = false;
    const onO = (e: DeviceOrientationEvent) => {
      if (e.alpha !== null || e.beta !== null || e.gamma !== null) {
        gotOrient = true;
        setLiveStatus((p) => ({...p, deviceorientation: `Receiving values (β=${e.beta?.toFixed(1) ?? 'null'})`}));
      }
    };
    const onM = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (a && (a.x !== null || a.y !== null || a.z !== null)) {
        gotMotion = true;
        setLiveStatus((p) => ({...p, devicemotion: `Receiving values (x=${a.x?.toFixed(1) ?? 'null'})`}));
      }
    };
    window.addEventListener('deviceorientation', onO);
    window.addEventListener('devicemotion', onM);
    setTimeout(() => {
      window.removeEventListener('deviceorientation', onO);
      window.removeEventListener('devicemotion', onM);
      if (!gotOrient) setLiveStatus((p) => ({...p, deviceorientation: 'No live non-null readings arrived within 1.5s'}));
      if (!gotMotion) setLiveStatus((p) => ({...p, devicemotion: 'No live non-null readings arrived within 1.5s'}));
    }, 1500);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Accurately separates API symbol presence from verified live hardware readings. A browser may expose an event constructor even on hardware with no sensor chip.">
      <div className="space-y-4 text-xs">
        <button type="button" onClick={probeEvents} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
          Verify Live Motion &amp; Orientation Readings
        </button>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {entries.map((item) => (
            <div key={item.id} className="p-3.5 space-y-1">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <strong className="text-sm">{item.label}</strong>
                <span className={`px-2 py-0.5 rounded font-mono text-[11px] font-semibold ${item.apiPresent ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>
                  {item.apiPresent ? 'API Symbol Present' : 'Unsupported in Browser'}
                </span>
              </div>
              <div className="text-slate-500">{item.permissionNote} — {item.note}</div>
              {liveStatus[item.id] && <div className="font-mono text-blue-600 dark:text-blue-400">Live Check: {liveStatus[item.id]}</div>}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1025 PHONE TOOLBOX DASHBOARD
// =========================================================================
const PhoneToolboxDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const phoneTools = useMemo(() => TOOLS_BATCH_11.filter((t) => t.suiteId === 'suite-40' && t.componentKey !== 'b11-1025'), []);
  const caps = useMemo(
    () => inspectBrowserSensorApis(window as unknown as Record<string, unknown>, navigator as unknown as Record<string, unknown>),
    []
  );
  const exposedCount = caps.filter((c) => c.apiPresent).length;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Quick launcher for physical phone utilities, measurement tools, lights, sensors, screen checkers, audio tests, plus existing Compass Viewer (#554).">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center justify-between">
          <div>
            <div className="font-bold text-sm">Browser Capability Snapshot</div>
            <div className="text-slate-500 font-mono mt-0.5">{exposedCount} / {caps.length} sensor/hardware APIs present · Max touch points: {navigator.maxTouchPoints || 0}</div>
          </div>
          {onOpenTool && (
            <button type="button" onClick={() => onOpenTool('b6-554-compass-viewer')} className="px-4 py-2 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-semibold">
              Open Compass Viewer (#554)
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {phoneTools.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onOpenTool?.(t.id)}
              className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 hover:border-blue-500 transition space-y-1"
            >
              <div className="flex justify-between items-center gap-2">
                <span className="font-mono text-[10px] text-slate-400">#{t.batchNumber}</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{t.availability}</span>
              </div>
              <div className="font-bold text-sm">{t.name}</div>
              <div className="text-slate-500 line-clamp-2">{t.description}</div>
            </button>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch11PhonePartB(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b11-1014': return <ScreenTouchTesterTool {...props} />;
    case 'b11-1015': return <MultitouchTesterTool {...props} />;
    case 'b11-1016': return <DeadPixelCheckerTool {...props} />;
    case 'b11-1017': return <RefreshRateEstimatorTool {...props} />;
    case 'b11-1018': return <ResponseTestPatternTool {...props} />;
    case 'b11-1019': return <DeviceSoundGeneratorTool {...props} />;
    case 'b11-1020': return <FrequencyHearingTestTool {...props} />;
    case 'b11-1021': return <MicLevelMonitorTool {...props} />;
    case 'b11-1022': return <MicChannelTesterTool {...props} />;
    case 'b11-1023': return <SpeakerLeftRightTool {...props} />;
    case 'b11-1024': return <SensorAvailabilityCheckerTool {...props} />;
    case 'b11-1025': return <PhoneToolboxDashboardTool {...props} />;
    default: return null;
  }
}
