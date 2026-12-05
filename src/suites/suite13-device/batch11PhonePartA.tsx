import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  buildMotionCsv,
  computeBubbleTiltAngles,
  computeProtractorAngles,
  computeRulerPxPerMm,
  computeShakeDelta,
  playShortToneBeep,
  validateCustomVibratePattern,
  type MotionSample,
} from './batch11PhoneEngines';

function uid(prefix: string): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return `${prefix}_${Date.now().toString(36)}_${arr[0].toString(36)}`;
}

async function requestIosMotionPermissionIfNeeded(): Promise<{ok: boolean; message?: string}> {
  const dm = DeviceMotionEvent as unknown as {requestPermission?: () => Promise<string>};
  const doEvt = DeviceOrientationEvent as unknown as {requestPermission?: () => Promise<string>};
  try {
    if (typeof dm?.requestPermission === 'function') {
      const r = await dm.requestPermission();
      if (r !== 'granted') return {ok: false, message: 'Motion sensor permission was denied.'};
    }
    if (typeof doEvt?.requestPermission === 'function') {
      const r = await doEvt.requestPermission();
      if (r !== 'granted') return {ok: false, message: 'Orientation sensor permission was denied.'};
    }
    return {ok: true};
  } catch (e) {
    return {ok: false, message: e instanceof Error ? e.message : 'Sensor permission prompt failed.'};
  }
}

// =========================================================================
// #1001 BUBBLE LEVEL
// =========================================================================
const BubbleLevelTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [active, setActive] = useState(false);
  const [rawBeta, setRawBeta] = useState<number | null>(null);
  const [rawGamma, setRawGamma] = useState<number | null>(null);
  const [zeroBeta, setZeroBeta] = useState(0);
  const [zeroGamma, setZeroGamma] = useState(0);
  const [sensitivity, setSensitivity] = useState('1.0');
  const [audioBeep, setAudioBeep] = useState(false);
  const [vibrateAlert, setVibrateAlert] = useState(false);
  const [status, setStatus] = useState('Tap "Enable Orientation Sensor" to start reading live device tilt.');
  const wasLevelRef = useRef(false);

  const tilt = useMemo(
    () => computeBubbleTiltAngles(rawBeta ?? 0, rawGamma ?? 0, zeroBeta, zeroGamma, Number(sensitivity) || 1),
    [rawBeta, rawGamma, zeroBeta, zeroGamma, sensitivity]
  );

  useEffect(() => {
    if (!active) return;
    let gotReading = false;
    const onOrient = (e: DeviceOrientationEvent) => {
      if (typeof e.beta === 'number' && typeof e.gamma === 'number') {
        gotReading = true;
        setRawBeta(e.beta);
        setRawGamma(e.gamma);
        setStatus('Receiving live DeviceOrientationEvent readings.');
      }
    };
    window.addEventListener('deviceorientation', onOrient);
    const timer = setTimeout(() => {
      if (!gotReading) {
        setStatus('No live orientation events arrived. Desktop browsers or devices without an accelerometer/gyroscope cannot report physical tilt.');
      }
    }, 1800);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('deviceorientation', onOrient);
    };
  }, [active]);

  useEffect(() => {
    if (rawBeta === null || rawGamma === null) return;
    if (tilt.isLevel && !wasLevelRef.current) {
      if (audioBeep) playShortToneBeep(1046, 0.08, 0.08);
      if (vibrateAlert && 'vibrate' in navigator) navigator.vibrate(50);
    }
    wasLevelRef.current = tilt.isLevel;
  }, [tilt.isLevel, rawBeta, rawGamma, audioBeep, vibrateAlert]);

  const start = async () => {
    const p = await requestIosMotionPermissionIfNeeded();
    if (!p.ok) {
      setStatus(p.message || 'Permission denied.');
      return;
    }
    setActive(true);
  };

  const bx = Math.max(-54, Math.min(54, tilt.rollDeg * 1.4));
  const by = Math.max(-54, Math.min(54, tilt.pitchDeg * 1.4));

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Camera bumps, protective cases, and uneven edges affect physical phone flatness. Use Zero Calibration on a known flat reference surface before precision checks."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center">
          <button type="button" onClick={active ? () => setActive(false) : start} className={`px-4 py-2 rounded-lg font-semibold text-white ${active ? 'bg-rose-600' : 'bg-blue-600'}`}>
            {active ? 'Stop Sensor' : 'Enable Orientation Sensor'}
          </button>
          <button type="button" disabled={rawBeta === null} onClick={() => { if (rawBeta !== null && rawGamma !== null) { setZeroBeta(rawBeta); setZeroGamma(rawGamma); } }} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40">
            Set Zero Calibration
          </button>
          <button type="button" onClick={() => { setZeroBeta(0); setZeroGamma(0); }} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">
            Reset Zero
          </button>
          <label className="flex items-center gap-1.5 ml-auto">
            Level Tolerance (°)
            <select value={sensitivity} onChange={(e) => setSensitivity(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              <option value="0.5">±0.5° (Fine)</option>
              <option value="1.0">±1.0° (Standard)</option>
              <option value="2.0">±2.0° (Coarse)</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap gap-4 px-1">
          <label className="inline-flex items-center gap-2"><input type="checkbox" checked={audioBeep} onChange={(e) => setAudioBeep(e.target.checked)} /> Tone alert when level</label>
          <label className="inline-flex items-center gap-2"><input type="checkbox" checked={vibrateAlert} onChange={(e) => setVibrateAlert(e.target.checked)} /> Vibrate pulse when level</label>
        </div>

        <p className="text-slate-600 dark:text-slate-400 font-mono">{status}</p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col items-center gap-4">
            <div className="text-[11px] font-mono text-slate-500">Horizontal Tube</div>
            <div className="w-full max-w-[240px] h-8 rounded-full border-2 border-slate-300 dark:border-slate-700 bg-emerald-50 dark:bg-slate-950 relative overflow-hidden">
              <div className="absolute left-1/2 top-0 bottom-0 w-8 -ml-4 border-x border-slate-400/60" />
              <div className={`w-7 h-7 rounded-full absolute top-0 transition-transform ${Math.abs(tilt.rollDeg) <= (Number(sensitivity) || 1) ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{left: `calc(50% - 14px + ${Math.max(-96, Math.min(96, tilt.rollDeg * 2))}px)`}} />
            </div>

            <div className="flex items-center gap-6">
              <div className="w-8 h-36 rounded-full border-2 border-slate-300 dark:border-slate-700 bg-emerald-50 dark:bg-slate-950 relative overflow-hidden">
                <div className="absolute top-1/2 left-0 right-0 h-8 -mt-4 border-y border-slate-400/60" />
                <div className={`w-7 h-7 rounded-full absolute left-0 ${Math.abs(tilt.pitchDeg) <= (Number(sensitivity) || 1) ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{top: `calc(50% - 14px + ${Math.max(-52, Math.min(52, tilt.pitchDeg * 1.3))}px)`}} />
              </div>

              <svg width="160" height="160" viewBox="-80 -80 160 160">
                <circle cx="0" cy="0" r="72" fill="none" stroke="currentColor" className="text-slate-300 dark:text-slate-700" strokeWidth="3" />
                <circle cx="0" cy="0" r="18" fill="none" stroke="currentColor" className="text-slate-400" strokeWidth="1.5" strokeDasharray="3 3" />
                <line x1="-72" y1="0" x2="72" y2="0" stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
                <line x1="0" y1="-72" x2="0" y2="72" stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
                <circle cx={bx} cy={by} r="13" fill={rawBeta === null ? '#94a3b8' : tilt.isLevel ? '#10b981' : '#f59e0b'} />
              </svg>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 font-mono">
            <div className="text-sm font-sans font-bold">Live Angle Readouts</div>
            <div>Pitch (Front/Back β): <strong>{rawBeta === null ? 'Waiting for sensor...' : `${tilt.pitchDeg.toFixed(1)}°`}</strong></div>
            <div>Roll (Left/Right γ): <strong>{rawGamma === null ? 'Waiting for sensor...' : `${tilt.rollDeg.toFixed(1)}°`}</strong></div>
            <div>Combined Tilt: <strong>{rawBeta === null ? '—' : `${tilt.totalTiltDeg.toFixed(1)}°`}</strong></div>
            <div>Zero Offset: <strong>β {zeroBeta.toFixed(1)}° / γ {zeroGamma.toFixed(1)}°</strong></div>
            <div className={`p-2 rounded text-center font-sans font-semibold ${rawBeta === null ? 'bg-slate-100 dark:bg-slate-800' : tilt.isLevel ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'}`}>
              {rawBeta === null ? 'Sensor inactive / waiting' : tilt.isLevel ? 'LEVEL (within tolerance)' : 'TILTED'}
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1002 DIGITAL RULER
// =========================================================================
const DigitalRulerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [unit, setUnit] = useState<'cm' | 'mm' | 'in'>('cm');
  const [orientation, setOrientation] = useState<'horizontal' | 'vertical'>('horizontal');
  const [lengthMm, setLengthMm] = useState('120');
  const [calMode, setCalMode] = useState<'css-default' | 'credit-card' | 'known-length'>('css-default');
  const [measuredPx, setMeasuredPx] = useState('323.5');
  const [knownValue, setKnownValue] = useState('85.6');
  const [knownUnit, setKnownUnit] = useState<'mm' | 'cm' | 'in'>('mm');
  const [markerMm, setMarkerMm] = useState('42');

  const cal = useMemo(
    () => computeRulerPxPerMm({mode: calMode, measuredPx: Number(measuredPx), knownValue: Number(knownValue), knownUnit}),
    [calMode, measuredPx, knownValue, knownUnit]
  );

  const pxPerMm = cal.ok ? cal.pxPerMm : 96 / 25.4;
  const maxMm = Math.max(20, Math.min(350, Number(lengthMm) || 120));
  const totalPx = Math.round(maxMm * pxPerMm);
  const ticks = Array.from({length: Math.floor(maxMm) + 1}, (_, i) => i);

  const fmtVal = (mm: number) => {
    if (unit === 'mm') return `${mm.toFixed(1)} mm`;
    if (unit === 'cm') return `${(mm / 10).toFixed(2)} cm`;
    return `${(mm / 25.4).toFixed(3)} in`;
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Web browsers do not directly expose exact physical screen PPI. Measurements remain approximate (~96 CSS px/inch) until calibrated against a physical ruler or standard 85.6 × 53.98 mm ID/bank card."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Unit
            <select value={unit} onChange={(e) => setUnit(e.target.value as 'cm' | 'mm' | 'in')} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="cm">Centimetres (cm)</option>
              <option value="mm">Millimetres (mm)</option>
              <option value="in">Inches (in)</option>
            </select>
          </label>
          <label>Orientation
            <select value={orientation} onChange={(e) => setOrientation(e.target.value as 'horizontal' | 'vertical')} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="horizontal">Horizontal</option>
              <option value="vertical">Vertical</option>
            </select>
          </label>
          <label>Ruler Span (mm)
            <input type="number" min={20} max={350} value={lengthMm} onChange={(e) => setLengthMm(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label>Calibration Mode
            <select value={calMode} onChange={(e) => setCalMode(e.target.value as 'css-default' | 'credit-card' | 'known-length')} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="css-default">Default CSS (Approx)</option>
              <option value="credit-card">Standard Card (85.6 mm)</option>
              <option value="known-length">Known Measurement</option>
            </select>
          </label>
        </div>

        {calMode !== 'css-default' && (
          <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/60 dark:bg-blue-950/20 p-4 space-y-3">
            <div className="font-bold">Physical Screen Calibration</div>
            <p className="text-slate-600 dark:text-slate-300">
              {calMode === 'credit-card'
                ? 'Hold a standard bank/ID card (85.6 mm wide) against the blue calibration bar below and adjust the pixel slider until they match.'
                : 'Measure the blue calibration bar with a physical ruler and enter its actual length.'}
            </p>
            <div className="flex flex-wrap gap-3 items-center">
              <label className="flex-1 min-w-[200px]">
                Bar Width ({measuredPx} CSS px)
                <input type="range" min={120} max={600} step={0.5} value={measuredPx} onChange={(e) => setMeasuredPx(e.target.value)} className="w-full mt-1" />
              </label>
              {calMode === 'known-length' && (
                <>
                  <input type="number" step="0.1" value={knownValue} onChange={(e) => setKnownValue(e.target.value)} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  <select value={knownUnit} onChange={(e) => setKnownUnit(e.target.value as 'mm' | 'cm' | 'in')} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="mm">mm</option>
                    <option value="cm">cm</option>
                    <option value="in">in</option>
                  </select>
                </>
              )}
            </div>
            <div className="h-6 rounded bg-blue-600 text-white text-[10px] font-mono flex items-center justify-center" style={{width: `${Math.min(600, Math.max(20, Number(measuredPx) || 323))}px`, maxWidth: '100%'}}>
              Calibration Reference Bar ({measuredPx} px)
            </div>
            {!cal.ok && <div className="text-rose-600">{cal.error}</div>}
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2 font-mono">
            <span>Scale: <strong>{pxPerMm.toFixed(3)} px/mm</strong> ({cal.ok && cal.calibrated ? 'Calibrated' : 'Un-calibrated CSS approx'})</span>
            <span>Readout Marker: <strong className="text-blue-600">{fmtVal(Number(markerMm) || 0)}</strong></span>
          </div>
          <label className="block">
            Slide Measurement Marker (mm)
            <input type="range" min={0} max={maxMm} step={0.5} value={markerMm} onChange={(e) => setMarkerMm(e.target.value)} className="w-full mt-1" />
          </label>

          <div className="overflow-auto border border-slate-200 dark:border-slate-800 rounded-lg bg-amber-50 dark:bg-slate-950 p-3">
            {orientation === 'horizontal' ? (
              <div className="relative h-20 select-none" style={{width: `${totalPx}px`}}>
                {ticks.map((mm) => {
                  const major = unit === 'in' ? mm % 25 === 0 : mm % 10 === 0;
                  const mid = mm % 5 === 0;
                  return (
                    <div key={mm} className="absolute top-0 border-l border-slate-700 dark:border-slate-300" style={{left: `${mm * pxPerMm}px`, height: major ? '38px' : mid ? '26px' : '15px'}}>
                      {major && <span className="absolute top-10 -left-2 text-[10px] font-mono text-slate-700 dark:text-slate-200">{unit === 'cm' ? mm / 10 : unit === 'mm' ? mm : (mm / 25.4).toFixed(0)}</span>}
                    </div>
                  );
                })}
                <div className="absolute top-0 bottom-0 w-0.5 bg-blue-600" style={{left: `${Math.min(maxMm, Math.max(0, Number(markerMm) || 0)) * pxPerMm}px`}} />
              </div>
            ) : (
              <div className="relative w-28 select-none" style={{height: `${totalPx}px`}}>
                {ticks.map((mm) => {
                  const major = unit === 'in' ? mm % 25 === 0 : mm % 10 === 0;
                  const mid = mm % 5 === 0;
                  return (
                    <div key={mm} className="absolute left-0 border-t border-slate-700 dark:border-slate-300" style={{top: `${mm * pxPerMm}px`, width: major ? '44px' : mid ? '28px' : '16px'}}>
                      {major && <span className="absolute left-12 -top-2 text-[10px] font-mono text-slate-700 dark:text-slate-200">{unit === 'cm' ? mm / 10 : unit === 'mm' ? mm : (mm / 25.4).toFixed(0)}</span>}
                    </div>
                  );
                })}
                <div className="absolute left-0 right-0 h-0.5 bg-blue-600" style={{top: `${Math.min(maxMm, Math.max(0, Number(markerMm) || 0)) * pxPerMm}px`}} />
              </div>
            )}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1003 DIGITAL PROTRACTOR
// =========================================================================
const DigitalProtractorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<'180' | '360'>('180');
  const [baseAngle, setBaseAngle] = useState(0);
  const [armAngle, setArmAngle] = useState(45);
  const [dragging, setDragging] = useState<'base' | 'arm' | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const angles = useMemo(() => computeProtractorAngles(baseAngle, armAngle), [baseAngle, armAngle]);

  const updatePointerAngle = (clientX: number, clientY: number, target: 'base' | 'arm') => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = mode === '180' ? rect.top + rect.height * 0.8 : rect.top + rect.height / 2;
    const rad = Math.atan2(clientY - cy, clientX - cx);
    let deg = Number(((rad * 180) / Math.PI).toFixed(1));
    if (mode === '180') {
      // Top half [-180..0] mapped cleanly to 0..180 from right baseline
      const mapped = ((360 - ((deg + 360) % 360)) % 360);
      deg = mapped > 180 ? 0 : mapped;
    } else {
      deg = (deg + 360) % 360;
    }
    if (target === 'base') setBaseAngle(deg);
    else setArmAngle(deg);
  };

  const toRad = (deg: number) => (mode === '180' ? (-deg * Math.PI) / 180 : (deg * Math.PI) / 180);
  const cySvg = mode === '180' ? 210 : 150;
  const r = 115;
  const bx = 150 + r * Math.cos(toRad(baseAngle));
  const by = cySvg + r * Math.sin(toRad(baseAngle));
  const ax = 150 + r * Math.cos(toRad(armAngle));
  const ay = cySvg + r * Math.sin(toRad(armAngle));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Drag either handle on the protractor or use fine sliders to measure clockwise, anticlockwise, and acute/obtuse angles in 180° or 360° modes.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <button type="button" onClick={() => setMode('180')} className={`px-3 py-1.5 rounded-lg border font-medium ${mode === '180' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border-slate-300 dark:border-slate-700'}`}>0–180° Mode</button>
          <button type="button" onClick={() => setMode('360')} className={`px-3 py-1.5 rounded-lg border font-medium ${mode === '360' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border-slate-300 dark:border-slate-700'}`}>0–360° Full Circle</button>
          <button type="button" onClick={() => { setBaseAngle(0); setArmAngle(45); }} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Reset (0° / 45°)</button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex justify-center">
            <svg
              ref={svgRef}
              width="300"
              height={mode === '180' ? 240 : 300}
              viewBox={`0 0 300 ${mode === '180' ? 240 : 300}`}
              className="touch-none select-none"
              onPointerMove={(e) => { if (dragging) updatePointerAngle(e.clientX, e.clientY, dragging); }}
              onPointerUp={() => setDragging(null)}
              onPointerLeave={() => setDragging(null)}
            >
              <circle cx="150" cy={cySvg} r={r} fill="none" stroke="currentColor" className="text-slate-300 dark:text-slate-700" strokeWidth="2" />
              {Array.from({length: mode === '180' ? 19 : 36}, (_, idx) => {
                const deg = idx * 10;
                const rad = toRad(deg);
                return (
                  <g key={deg}>
                    <line x1={150 + (r - 8) * Math.cos(rad)} y1={cySvg + (r - 8) * Math.sin(rad)} x2={150 + r * Math.cos(rad)} y2={cySvg + r * Math.sin(rad)} stroke="currentColor" className="text-slate-400" strokeWidth="1.5" />
                    {deg % 30 === 0 && (
                      <text x={150 + (r - 22) * Math.cos(rad)} y={cySvg + (r - 22) * Math.sin(rad) + 3} textAnchor="middle" fontSize="9" fill="currentColor" className="text-slate-500 font-mono">{deg}°</text>
                    )}
                  </g>
                );
              })}
              <line x1="150" y1={cySvg} x2={bx} y2={by} stroke="#64748b" strokeWidth="3" />
              <line x1="150" y1={cySvg} x2={ax} y2={ay} stroke="#2563eb" strokeWidth="3" />
              <circle cx={bx} cy={by} r="10" fill="#64748b" className="cursor-grab" onPointerDown={() => setDragging('base')} />
              <circle cx={ax} cy={ay} r="10" fill="#2563eb" className="cursor-grab" onPointerDown={() => setDragging('arm')} />
              <circle cx="150" cy={cySvg} r="4" fill="#0f172a" />
            </svg>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="grid grid-cols-3 gap-2 font-mono">
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Smallest Δ</div><div className="text-lg font-bold">{angles.acuteOrObtuseDeg}°</div></div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Clockwise</div><div className="text-lg font-bold">{angles.clockwiseDeg}°</div></div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Anticlockwise</div><div className="text-lg font-bold">{angles.anticlockwiseDeg}°</div></div>
            </div>
            <label className="block">
              Baseline Arm ({baseAngle.toFixed(1)}°)
              <input type="range" min={0} max={mode === '180' ? 180 : 360} step={0.5} value={baseAngle} onChange={(e) => setBaseAngle(Number(e.target.value))} className="w-full mt-1" />
            </label>
            <label className="block">
              Measure Arm ({armAngle.toFixed(1)}°)
              <input type="range" min={0} max={mode === '180' ? 180 : 360} step={0.5} value={armAngle} onChange={(e) => setArmAngle(Number(e.target.value))} className="w-full mt-1" />
            </label>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1004 MAGNIFYING GLASS (Camera-based digital/hardware zoom)
// =========================================================================
const MagnifyingGlassTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [zoom, setZoom] = useState(2);
  const [brightness, setBrightness] = useState(105);
  const [contrast, setContrast] = useState(110);
  const [frozenUrl, setFrozenUrl] = useState('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [focusSupported, setFocusSupported] = useState(false);
  const [focusMode, setFocusMode] = useState<'continuous' | 'manual'>('continuous');
  const [status, setStatus] = useState('Click "Start Magnifier Camera" to open the rear camera.');

  useEffect(() => () => { stream?.getTracks().forEach((t) => t.stop()); }, [stream]);

  const startCamera = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('Camera API (navigator.mediaDevices.getUserMedia) is unavailable in this browser.');
        return;
      }
      const s = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}});
      setStream(s);
      if (videoRef.current) {
        videoRef.current.srcObject = s;
        await videoRef.current.play();
      }
      const track = s.getVideoTracks()[0];
      const caps = (track?.getCapabilities?.() || {}) as {torch?: boolean; focusMode?: string[]};
      setTorchSupported(Boolean(caps.torch));
      setFocusSupported(Array.isArray(caps.focusMode) && caps.focusMode.length > 0);
      setStatus('Live magnifier active. Digital CSS scale zoom is applied; optical zoom requires hardware lens support.');
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Camera access denied or no camera available.');
    }
  };

  const stopCamera = () => {
    stream?.getTracks().forEach((t) => t.stop());
    setStream(null);
    setTorchOn(false);
    setStatus('Camera stopped.');
  };

  const toggleTorch = async () => {
    const track = stream?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({advanced: [{torch: next} as MediaTrackConstraintSet]});
      setTorchOn(next);
    } catch {
      setStatus('Unable to toggle torch constraint on this camera.');
    }
  };

  const toggleFocus = async () => {
    const track = stream?.getVideoTracks()[0];
    if (!track || !focusSupported) return;
    const next = focusMode === 'continuous' ? 'manual' : 'continuous';
    try {
      await track.applyConstraints({advanced: [{focusMode: next} as MediaTrackConstraintSet]});
      setFocusMode(next);
    } catch {
      setStatus('Focus constraint rejected by browser driver.');
    }
  };

  const freezeOrCapture = (downloadIt: boolean) => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
    const sw = v.videoWidth / zoom;
    const sh = v.videoHeight / zoom;
    const sx = (v.videoWidth - sw) / 2;
    const sy = (v.videoHeight - sh) / 2;
    ctx.drawImage(v, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    if (downloadIt) {
      canvas.toBlob((blob) => { if (blob) downloadBlob(blob, `magnifier-${Date.now()}.png`); }, 'image/png');
    } else {
      setFrozenUrl(canvas.toDataURL('image/png'));
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Provides digital camera magnification, brightness/contrast filters, freeze frame, and snapshot download. Digital zoom crops and scales sensor pixels and is distinct from optical telephoto lenses.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={stream ? stopCamera : startCamera} className={`px-4 py-2 rounded-lg text-white font-semibold ${stream ? 'bg-rose-600' : 'bg-blue-600'}`}>
            {stream ? 'Stop Camera' : 'Start Magnifier Camera'}
          </button>
          {stream && (
            <>
              <button type="button" onClick={() => (frozenUrl ? setFrozenUrl('') : freezeOrCapture(false))} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">
                {frozenUrl ? 'Unfreeze Live' : 'Freeze Frame'}
              </button>
              <button type="button" onClick={() => freezeOrCapture(true)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">
                Capture Image
              </button>
              {torchSupported && (
                <button type="button" onClick={toggleTorch} className={`px-3 py-2 rounded-lg font-medium ${torchOn ? 'bg-amber-500 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>
                  {torchOn ? 'Torch On' : 'Torch Off'}
                </button>
              )}
              {focusSupported && (
                <button type="button" onClick={toggleFocus} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">
                  Focus: {focusMode}
                </button>
              )}
            </>
          )}
        </div>

        <p className="text-slate-600 dark:text-slate-400 font-mono">{status}</p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <label>Digital Zoom ({zoom.toFixed(1)}×)<input type="range" min={1} max={6} step={0.2} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full mt-1" /></label>
          <label>Brightness ({brightness}%)<input type="range" min={60} max={200} step={5} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="w-full mt-1" /></label>
          <label>Contrast ({contrast}%)<input type="range" min={70} max={200} step={5} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="w-full mt-1" /></label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-black overflow-hidden aspect-video max-h-[380px] flex items-center justify-center relative">
          {frozenUrl ? (
            <img src={frozenUrl} alt="Frozen magnified frame" className="w-full h-full object-contain" />
          ) : (
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-cover"
              style={{transform: `scale(${zoom})`, filter: `brightness(${brightness}%) contrast(${contrast}%)`}}
            />
          )}
          {!stream && !frozenUrl && <span className="absolute text-slate-400">Camera inactive — press Start Magnifier Camera</span>}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1005 FLASHLIGHT CONTROLLER
// =========================================================================
const FlashlightControllerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [torchOn, setTorchOn] = useState(false);
  const [mode, setMode] = useState<'steady' | 'flash' | 'strobe' | 'sos'>('steady');
  const [rateMs, setRateMs] = useState('400');
  const [strobeHz, setStrobeHz] = useState('6');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [brightnessExposed, setBrightnessExposed] = useState(false);
  const [status, setStatus] = useState('Camera LED torch stays off until you turn it on.');

  useEffect(() => () => { stream?.getTracks().forEach((t) => t.stop()); }, [stream]);

  useEffect(() => {
    if (!torchOn || !stream || mode === 'steady') return;
    const track = stream.getVideoTracks()[0];
    if (!track) return;
    let cancelled = false;
    let step = 0;
    const sosPattern = [200, 200, 200, 200, 200, 500, 550, 200, 550, 200, 550, 500, 200, 200, 200, 200, 200, 1000];
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (cancelled) return;
      const isOn = step % 2 === 0;
      try {
        await track.applyConstraints({advanced: [{torch: isOn} as MediaTrackConstraintSet]});
      } catch {
        // ignore intermittent hardware reject
      }
      const strobeHalfMs = Math.max(40, Math.round(500 / Math.max(1, Math.min(12, Number(strobeHz) || 6))));
      const wait =
        mode === 'sos'
          ? sosPattern[step % sosPattern.length]
          : mode === 'strobe'
            ? strobeHalfMs
            : Math.max(120, Number(rateMs) || 400);
      step++;
      timer = setTimeout(tick, wait);
    };
    void tick();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      track.applyConstraints({advanced: [{torch: true} as MediaTrackConstraintSet]}).catch(() => {});
    };
  }, [torchOn, stream, mode, rateMs, strobeHz]);

  const toggleTorch = async () => {
    if (torchOn && stream) {
      stream.getTracks().forEach((t) => t.stop());
      setStream(null);
      setTorchOn(false);
      setStatus('Torch turned off.');
      return;
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('Browser lacks MediaDevices API. Native Android Camera2 TorchMode integration is needed on unsupported browsers.');
        return;
      }
      const s = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}});
      const track = s.getVideoTracks()[0];
      const caps = (track.getCapabilities?.() || {}) as {torch?: boolean; brightness?: unknown};
      if (!caps.torch) {
        s.getTracks().forEach((t) => t.stop());
        setStatus('Hardware torch capability is unavailable in this browser/device. Native Android CameraManager.setTorchMode() is required for direct LED control.');
        return;
      }
      setBrightnessExposed(Boolean(caps.brightness));
      await track.applyConstraints({advanced: [{torch: true} as MediaTrackConstraintSet]});
      setStream(s);
      setTorchOn(true);
      setStatus('Hardware rear camera LED torch enabled.');
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Camera permission denied or no rear torch available.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Uses rear camera MediaTrackConstraints ({torch: true}) where supported by the browser. Most browsers do not expose stepped torch brightness; use Screen Colour Light (#1007) if hardware torch is unavailable.">
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
          <strong>Battery & Thermal Notice:</strong> Keeping the camera LED active continuously consumes battery power and can warm the camera module.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap gap-2 items-center">
            <button type="button" onClick={toggleTorch} className={`px-5 py-2.5 rounded-lg text-white font-semibold ${torchOn ? 'bg-rose-600' : 'bg-blue-600'}`}>
              {torchOn ? 'Turn Torch OFF' : 'Turn Torch ON'}
            </button>
            <select value={mode} onChange={(e) => setMode(e.target.value as 'steady' | 'flash' | 'strobe' | 'sos')} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="steady">Steady Light</option>
              <option value="flash">Timed Flash</option>
              <option value="strobe">Strobe Mode (Hz)</option>
              <option value="sos">SOS Morse Pattern</option>
            </select>
            {mode === 'flash' && (
              <label className="flex items-center gap-2">Interval (ms)<input type="number" min={120} max={3000} value={rateMs} onChange={(e) => setRateMs(e.target.value)} className="w-24 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            )}
            {mode === 'strobe' && (
              <label className="flex items-center gap-2">Strobe Rate ({strobeHz} Hz)<input type="range" min={1} max={12} step={1} value={strobeHz} onChange={(e) => setStrobeHz(e.target.value)} className="w-28" /></label>
            )}
          </div>
          <div className="font-mono text-slate-600 dark:text-slate-400">{status}</div>
          <div className="text-[11px] text-slate-500">Torch Brightness Control Exposed: <strong>{brightnessExposed ? 'Yes' : 'Not exposed by browser Web API (on/off only)'}</strong></div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1006 STROBE LIGHT GENERATOR
// =========================================================================
const StrobeLightTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [acknowledged, setAcknowledged] = useState(false);
  const [running, setRunning] = useState(false);
  const [hz, setHz] = useState('4');
  const [dutyPct, setDutyPct] = useState('50');
  const [color, setColor] = useState('#ffffff');
  const [lit, setLit] = useState(false);

  useEffect(() => {
    if (!running) {
      setLit(false);
      return;
    }
    const freq = Math.max(0.5, Math.min(20, Number(hz) || 4));
    const periodMs = 1000 / freq;
    const onMs = Math.max(20, (periodMs * Math.max(10, Math.min(90, Number(dutyPct) || 50))) / 100);
    const offMs = Math.max(20, periodMs - onMs);
    let active = true;
    let state = true;
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      if (!active) return;
      setLit(state);
      timer = setTimeout(step, state ? onMs : offMs);
      state = !state;
    };
    step();
    return () => {
      active = false;
      clearTimeout(timer);
      setLit(false);
    };
  }, [running, hz, dutyPct]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-4 rounded-xl border-2 border-rose-400 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 space-y-2">
          <div className="font-bold text-sm">PHOTOSENSITIVITY &amp; SEIZURE SAFETY WARNING</div>
          <p>Flashing strobe lights may trigger seizures in individuals with photosensitive epilepsy or cause discomfort, eye strain, and headaches. Flashing never starts automatically.</p>
          <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
            <input type="checkbox" checked={acknowledged} onChange={(e) => { setAcknowledged(e.target.checked); if (!e.target.checked) setRunning(false); }} />
            I understand the flashing light risk and wish to enable controls
          </label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <label>Frequency (0.5–20 Hz)<input type="number" min={0.5} max={20} step={0.5} value={hz} onChange={(e) => setHz(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>On Duty Cycle ({dutyPct}%)<input type="range" min={10} max={90} value={dutyPct} onChange={(e) => setDutyPct(e.target.value)} className="w-full mt-2" /></label>
          <label>Flash Colour<input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="w-full h-9 p-1 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="flex gap-2">
            <button type="button" disabled={!acknowledged || running} onClick={() => setRunning(true)} className="flex-1 h-9 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-40">Start</button>
            <button type="button" onClick={() => setRunning(false)} className="flex-1 h-9 rounded-lg bg-rose-600 text-white font-bold">EMERGENCY STOP</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 h-56 flex items-center justify-center relative" style={{backgroundColor: lit ? color : '#0f172a'}}>
          {running ? (
            <button type="button" onClick={() => setRunning(false)} className="px-5 py-2.5 rounded-lg bg-rose-600 text-white font-bold shadow-lg">
              EMERGENCY STOP STROBE
            </button>
          ) : (
            <span className="text-slate-400">Strobe stopped</span>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1007 SCREEN COLOUR LIGHT
// =========================================================================
const ScreenColourLightTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [color, setColor] = useState('#ffffff');
  const [opacity, setOpacity] = useState(100);
  const [fullscreen, setFullscreen] = useState(false);

  const presets = [
    {label: 'Pure White', hex: '#ffffff'},
    {label: 'Warm White', hex: '#ffdfb0'},
    {label: 'Soft Red (Night)', hex: '#dc2626'},
    {label: 'Green', hex: '#16a34a'},
    {label: 'Blue', hex: '#2563eb'},
  ];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Turns your screen into a coloured soft-light source. Browser security prevents changing physical display backlight nit levels directly, so opacity controls emitted brightness over black.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          {presets.map((p) => (
            <button key={p.label} type="button" onClick={() => setColor(p.hex)} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-medium flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full border border-slate-400" style={{backgroundColor: p.hex}} />
              {p.label}
            </button>
          ))}
          <label className="flex items-center gap-2 ml-2">Custom<input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="w-8 h-8 rounded" /></label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-4 items-center">
          <label className="flex-1 min-w-[200px]">
            Emitted Brightness ({opacity}%)
            <input type="range" min={5} max={100} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="w-full mt-1" />
          </label>
          <button type="button" onClick={() => setFullscreen(true)} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            Enter Full-Screen Light
          </button>
        </div>

        <div className="h-44 rounded-xl border border-slate-300 dark:border-slate-700 bg-black overflow-hidden">
          <div className="w-full h-full" style={{backgroundColor: color, opacity: opacity / 100}} />
        </div>

        {fullscreen && (
          <div onClick={() => setFullscreen(false)} className="fixed inset-0 z-50 bg-black cursor-pointer">
            <div className="w-full h-full flex items-end justify-center p-6" style={{backgroundColor: color, opacity: opacity / 100}}>
              <span className="px-4 py-2 rounded-lg bg-slate-900/80 text-white text-xs font-semibold">Tap anywhere to exit screen light</span>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1008 DEVICE SHAKE DETECTOR
// =========================================================================
const DeviceShakeDetectorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [listening, setListening] = useState(false);
  const [threshold, setThreshold] = useState('14');
  const [count, setCount] = useState(0);
  const [lastDelta, setLastDelta] = useState(0);
  const [liveAccel, setLiveAccel] = useState<{ax: number; ay: number; az: number} | null>(null);
  const [feedbackVibrate, setFeedbackVibrate] = useState(false);
  const [feedbackSound, setFeedbackSound] = useState(false);
  const [status, setStatus] = useState('Idle. Press Start Shake Detection to listen while this tab is active.');
  const prevAccRef = useRef<{ax: number; ay: number; az: number} | null>(null);
  const lastShakeAtRef = useRef(0);

  useEffect(() => {
    if (!listening) return;
    let received = false;
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.acceleration ?? e.accelerationIncludingGravity;
      if (!a || (a.x === null && a.y === null && a.z === null)) return;
      received = true;
      const cur = {ax: a.x || 0, ay: a.y || 0, az: a.z || 0};
      const delta = computeShakeDelta(cur.ax, cur.ay, cur.az, prevAccRef.current);
      prevAccRef.current = cur;
      setLiveAccel(cur);
      setLastDelta(delta);
      const thr = Math.max(2, Number(threshold) || 14);
      const now = Date.now();
      if (delta >= thr && now - lastShakeAtRef.current > 450) {
        lastShakeAtRef.current = now;
        setCount((c) => c + 1);
        if (feedbackVibrate && 'vibrate' in navigator) navigator.vibrate(60);
        if (feedbackSound) playShortToneBeep(880, 0.07, 0.08);
      }
    };
    window.addEventListener('devicemotion', onMotion);
    const t = setTimeout(() => {
      if (!received) setStatus('No devicemotion sensor events detected. Desktop hardware usually lacks accelerometer sensors.');
    }, 1800);
    return () => {
      clearTimeout(t);
      window.removeEventListener('devicemotion', onMotion);
    };
  }, [listening, threshold, feedbackVibrate, feedbackSound]);

  const toggle = async () => {
    if (listening) {
      setListening(false);
      setStatus('Stopped shake detection.');
      return;
    }
    const p = await requestIosMotionPermissionIfNeeded();
    if (!p.ok) {
      setStatus(p.message || 'Permission denied.');
      return;
    }
    prevAccRef.current = null;
    setListening(true);
    setStatus('Listening for active-tab devicemotion shakes...');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Listens only while explicitly started in an active foreground tab; browsers do not permit background shake monitoring.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center">
          <button type="button" onClick={toggle} className={`px-4 py-2 rounded-lg text-white font-semibold ${listening ? 'bg-rose-600' : 'bg-blue-600'}`}>
            {listening ? 'Stop Detection' : 'Start Shake Detection'}
          </button>
          <button type="button" onClick={() => setCount(0)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Reset Counter</button>
          <label className="flex items-center gap-2">Sensitivity Threshold (m/s²)
            <input type="number" min={2} max={50} value={threshold} onChange={(e) => setThreshold(e.target.value)} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
        </div>
        <div className="flex flex-wrap gap-4 px-1">
          <label className="inline-flex items-center gap-2"><input type="checkbox" checked={feedbackVibrate} onChange={(e) => setFeedbackVibrate(e.target.checked)} /> Vibrate on shake</label>
          <label className="inline-flex items-center gap-2"><input type="checkbox" checked={feedbackSound} onChange={(e) => setFeedbackSound(e.target.checked)} /> Tone on shake</label>
        </div>
        <p className="font-mono text-slate-500">{status}</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Detected Shakes</div><div className="text-3xl font-bold mt-1">{count}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Latest Acceleration Δ</div><div className="text-3xl font-bold mt-1">{lastDelta.toFixed(1)} m/s²</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500">Live X / Y / Z (m/s²)</div>
            <div className="text-sm font-bold mt-2">
              {liveAccel ? `${liveAccel.ax.toFixed(2)} / ${liveAccel.ay.toFixed(2)} / ${liveAccel.az.toFixed(2)}` : 'Waiting for sensor'}
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1009 TILT ANGLE METER
// =========================================================================
const TiltAngleMeterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [active, setActive] = useState(false);
  const [rawBeta, setRawBeta] = useState<number | null>(null);
  const [rawGamma, setRawGamma] = useState<number | null>(null);
  const [zeroBeta, setZeroBeta] = useState(0);
  const [zeroGamma, setZeroGamma] = useState(0);
  const [status, setStatus] = useState('Press Start Tilt Meter to begin orientation readings.');

  const tilt = useMemo(() => computeBubbleTiltAngles(rawBeta ?? 0, rawGamma ?? 0, zeroBeta, zeroGamma, 0.5), [rawBeta, rawGamma, zeroBeta, zeroGamma]);

  useEffect(() => {
    if (!active) return;
    let seen = false;
    const onOrient = (e: DeviceOrientationEvent) => {
      if (typeof e.beta === 'number' && typeof e.gamma === 'number') {
        seen = true;
        setRawBeta(e.beta);
        setRawGamma(e.gamma);
        setStatus('Live tilt angle streaming.');
      }
    };
    window.addEventListener('deviceorientation', onOrient);
    const t = setTimeout(() => {
      if (!seen) setStatus('No orientation sensor events arrived. Unsupported hardware or browser privacy setting.');
    }, 1800);
    return () => { clearTimeout(t); window.removeEventListener('deviceorientation', onOrient); };
  }, [active]);

  const start = async () => {
    const p = await requestIosMotionPermissionIfNeeded();
    if (!p.ok) { setStatus(p.message || 'Permission denied'); return; }
    setActive(true);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Measures live pitch (vertical β) and roll (horizontal γ) relative to Earth gravity or your custom zero-reference angle.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={active ? () => setActive(false) : start} className={`px-4 py-2 rounded-lg text-white font-semibold ${active ? 'bg-rose-600' : 'bg-blue-600'}`}>
            {active ? 'Stop Meter' : 'Start Tilt Meter'}
          </button>
          <button type="button" disabled={rawBeta === null} onClick={() => { if (rawBeta !== null && rawGamma !== null) { setZeroBeta(rawBeta); setZeroGamma(rawGamma); } }} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40">Calibrate Zero Here</button>
          <button type="button" onClick={() => { setZeroBeta(0); setZeroGamma(0); }} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Reset Reference</button>
        </div>
        <p className="font-mono text-slate-500">{status}</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex justify-center">
            <svg width="180" height="180" viewBox="-90 -90 180 180">
              <circle cx="0" cy="0" r="80" fill="none" stroke="currentColor" className="text-slate-300 dark:text-slate-700" strokeWidth="2" />
              <g transform={`rotate(${tilt.rollDeg})`}>
                <line x1="-68" y1="0" x2="68" y2="0" stroke="#2563eb" strokeWidth="4" strokeLinecap="round" />
                <polygon points="0,-14 6,0 -6,0" fill="#2563eb" />
              </g>
              <circle cx="0" cy="0" r="4" fill="#0f172a" />
            </svg>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 font-mono">
            <div>Horizontal Roll (γ): <strong>{rawGamma === null ? 'Unavailable / Waiting' : `${tilt.rollDeg.toFixed(1)}°`}</strong></div>
            <div>Vertical Pitch (β): <strong>{rawBeta === null ? 'Unavailable / Waiting' : `${tilt.pitchDeg.toFixed(1)}°`}</strong></div>
            <div>Magnitude: <strong>{rawBeta === null ? '—' : `${tilt.totalTiltDeg.toFixed(1)}°`}</strong></div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1010 MAGNETIC FIELD METER
// =========================================================================
const MagneticFieldMeterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [running, setRunning] = useState(false);
  const [reading, setReading] = useState<{x: number; y: number; z: number; mag: number} | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const [status, setStatus] = useState('Press Start Magnetometer to attempt Generic Sensor Magnetometer readings.');
  const sensorRef = useRef<{stop?: () => void} | null>(null);

  useEffect(() => () => { sensorRef.current?.stop?.(); }, []);

  const start = () => {
    const win = window as unknown as {Magnetometer?: new (opts?: {frequency?: number}) => {x?: number; y?: number; z?: number; start: () => void; stop: () => void; addEventListener: (ev: string, fn: (e?: unknown) => void) => void}};
    if (typeof win.Magnetometer !== 'function') {
      setStatus('Magnetometer Generic Sensor API is not exposed by this browser. Native Android SensorManager (TYPE_MAGNETIC_FIELD) integration is required for real µT magnetometer readings.');
      return;
    }
    try {
      const mag = new win.Magnetometer({frequency: 10});
      sensorRef.current = mag;
      mag.addEventListener('reading', () => {
        const x = mag.x ?? 0, y = mag.y ?? 0, z = mag.z ?? 0;
        const m = Math.hypot(x, y, z);
        setReading({x, y, z, mag: m});
        setHistory((p) => [...p.slice(-59), Number(m.toFixed(1))]);
        setStatus('Receiving live Magnetometer (µT) readings.');
      });
      mag.addEventListener('error', (err) => {
        const msg = (err as {error?: {message?: string}})?.error?.message || 'Magnetometer blocked or hardware unavailable.';
        setStatus(`Sensor error: ${msg}. Native Android integration is required if blocked by browser security policy.`);
        setRunning(false);
      });
      mag.start();
      setRunning(true);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Unable to start Magnetometer.');
    }
  };

  const stop = () => {
    sensorRef.current?.stop?.();
    sensorRef.current = null;
    setRunning(false);
    setStatus('Stopped magnetometer listener.');
  };

  const maxChart = Math.max(100, ...history);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Attempts genuine X/Y/Z microtesla (µT) readings via the browser Magnetometer API. Values are never simulated when unsupported or blocked.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={running ? stop : start} className={`px-4 py-2 rounded-lg text-white font-semibold ${running ? 'bg-rose-600' : 'bg-blue-600'}`}>
            {running ? 'Stop Magnetometer' : 'Start Magnetometer'}
          </button>
          <button type="button" onClick={() => setHistory([])} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Reset History</button>
        </div>
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono">{status}</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">X (µT)</div><div className="text-lg font-bold">{reading ? reading.x.toFixed(1) : '—'}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Y (µT)</div><div className="text-lg font-bold">{reading ? reading.y.toFixed(1) : '—'}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Z (µT)</div><div className="text-lg font-bold">{reading ? reading.z.toFixed(1) : '—'}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Magnitude</div><div className="text-lg font-bold">{reading ? `${reading.mag.toFixed(1)} µT` : '—'}</div></div>
        </div>
        {history.length > 1 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <svg viewBox="0 0 300 80" className="w-full h-24">
              <polyline fill="none" stroke="#2563eb" strokeWidth="2" points={history.map((v, i) => `${(i / Math.max(1, history.length - 1)) * 300},${75 - (v / maxChart) * 65}`).join(' ')} />
            </svg>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1011 COMPASS CALIBRATION GUIDE
// =========================================================================
const CompassCalibrationGuideTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [testing, setTesting] = useState(false);
  const [orient, setOrient] = useState<{alpha: number | null; beta: number | null; gamma: number | null; absolute: boolean} | null>(null);

  useEffect(() => {
    if (!testing) return;
    const onOrient = (e: DeviceOrientationEvent) => {
      setOrient({alpha: e.alpha, beta: e.beta, gamma: e.gamma, absolute: e.absolute});
    };
    window.addEventListener('deviceorientation', onOrient);
    return () => window.removeEventListener('deviceorientation', onOrient);
  }, [testing]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Web apps cannot directly alter Android/iOS OS magnetometer calibration tables. Follow the physical figure-8 motion away from magnetic interference and verify orientation readings below or in Compass Viewer (#554).">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={async () => { const p = await requestIosMotionPermissionIfNeeded(); if (p.ok) setTesting((t) => !t); }} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            {testing ? 'Stop Orientation Retest' : 'Run Live Orientation Check'}
          </button>
          {onOpenTool && (
            <button type="button" onClick={() => onOpenTool('b6-554-compass-viewer')} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">
              Open Compass Viewer (#554) →
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Figure-8 Calibration Steps</h3>
            <ol className="list-decimal pl-5 space-y-1 text-slate-600 dark:text-slate-300">
              <li>Step away from speakers, laptop lids, magnetic phone cases, steel desks, or power bricks.</li>
              <li>Hold the phone comfortably and trace a smooth 3D figure-8 loop in the air 3–4 times while rotating wrists slowly.</li>
              <li>Check whether live alpha heading stabilises without sudden erratic jumps.</li>
            </ol>
            <svg viewBox="0 0 220 90" className="w-full h-24 mt-2">
              <path d="M 55 45 C 55 15, 100 15, 110 45 C 120 75, 165 75, 165 45 C 165 15, 120 15, 110 45 C 100 75, 55 75, 55 45 Z" fill="none" stroke="#2563eb" strokeWidth="3" strokeDasharray="6 4" />
              <text x="110" y="85" textAnchor="middle" fontSize="10" fill="currentColor" className="text-slate-500">Rotate gently through 3D Figure-8 motion</text>
            </svg>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 font-mono">
            <div className="font-sans font-bold text-sm">Live Orientation Inspection</div>
            <div>Heading α: <strong>{orient?.alpha !== null && orient?.alpha !== undefined ? `${orient.alpha.toFixed(1)}°` : 'Not received'}</strong></div>
            <div>Pitch β: <strong>{orient?.beta !== null && orient?.beta !== undefined ? `${orient.beta.toFixed(1)}°` : 'Not received'}</strong></div>
            <div>Roll γ: <strong>{orient?.gamma !== null && orient?.gamma !== undefined ? `${orient.gamma.toFixed(1)}°` : 'Not received'}</strong></div>
            <div>Absolute Flag: <strong>{orient ? (orient.absolute ? 'Yes (Earth frame)' : 'Relative / unconfirmed') : '—'}</strong></div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1012 DEVICE MOTION RECORDER
// =========================================================================
const DeviceMotionRecorderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [state, setState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [samples, setSamples] = useState<MotionSample[]>([]);
  const [sessions, setSessions] = useState<Array<{id: string; startedAt: string; count: number; csv: string}>>([]);
  const startMsRef = useRef(0);
  const latestOrientRef = useRef<{a: number | null; b: number | null; g: number | null}>({a: null, b: null, g: null});

  useEffect(() => {
    if (state !== 'recording') return;
    const onOrient = (e: DeviceOrientationEvent) => {
      latestOrientRef.current = {a: e.alpha, b: e.beta, g: e.gamma};
    };
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.acceleration ?? e.accelerationIncludingGravity;
      const r = e.rotationRate;
      const now = Date.now();
      const s: MotionSample = {
        timestampIso: new Date(now).toISOString(),
        elapsedMs: now - startMsRef.current,
        ax: a?.x ?? null,
        ay: a?.y ?? null,
        az: a?.z ?? null,
        rotAlpha: r?.alpha ?? null,
        rotBeta: r?.beta ?? null,
        rotGamma: r?.gamma ?? null,
        orientAlpha: latestOrientRef.current.a,
        orientBeta: latestOrientRef.current.b,
        orientGamma: latestOrientRef.current.g,
      };
      setSamples((p) => [...p.slice(-499), s]);
    };
    window.addEventListener('deviceorientation', onOrient);
    window.addEventListener('devicemotion', onMotion);
    return () => {
      window.removeEventListener('deviceorientation', onOrient);
      window.removeEventListener('devicemotion', onMotion);
    };
  }, [state]);

  const startRec = async () => {
    const p = await requestIosMotionPermissionIfNeeded();
    if (!p.ok) return;
    if (state === 'idle') {
      startMsRef.current = Date.now();
      setSamples([]);
    }
    setState('recording');
  };

  const stopAndSave = () => {
    setState('idle');
    if (samples.length > 0) {
      const csv = buildMotionCsv(samples);
      setSessions((p) => [{id: uid('mot'), startedAt: samples[0].timestampIso, count: samples.length, csv}, ...p]);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Records foreground device acceleration, rotationRate, and orientation channels with timestamps. Unavailable channels are explicitly marked 'unavailable' in exported CSV.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          {state !== 'recording' ? (
            <button type="button" onClick={startRec} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">{state === 'paused' ? 'Resume' : 'Start Recording'}</button>
          ) : (
            <button type="button" onClick={() => setState('paused')} className="px-4 py-2 rounded-lg bg-amber-500 text-white font-semibold">Pause</button>
          )}
          <button type="button" disabled={state === 'idle' && samples.length === 0} onClick={stopAndSave} className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold disabled:opacity-40">Stop &amp; Save Session</button>
          <button type="button" disabled={samples.length === 0} onClick={() => downloadText(buildMotionCsv(samples), `motion-log-${Date.now()}.csv`, 'text/csv')} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40">Export Current CSV</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 font-mono space-y-2">
          <div>Status: <strong>{state.toUpperCase()}</strong> · Captured Samples: <strong>{samples.length}</strong></div>
          {samples.length > 0 && (
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 overflow-x-auto text-[11px]">
              Latest: ax={samples[samples.length - 1].ax?.toFixed(2) ?? 'unavailable'} ay={samples[samples.length - 1].ay?.toFixed(2) ?? 'unavailable'} az={samples[samples.length - 1].az?.toFixed(2) ?? 'unavailable'} | α={samples[samples.length - 1].orientAlpha?.toFixed(1) ?? 'unavailable'}
            </div>
          )}
        </div>

        {sessions.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold">Recorded Sessions ({sessions.length})</h3>
            {sessions.map((s) => (
              <div key={s.id} className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="font-mono">{s.startedAt} ({s.count} samples)</span>
                <button type="button" onClick={() => downloadText(s.csv, `motion-${s.id}.csv`, 'text/csv')} className="text-blue-600 hover:underline">Download CSV</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1013 VIBRATION TESTER
// =========================================================================
const VibrationTesterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [customRaw, setCustomRaw] = useState('120, 80, 120, 80, 300');
  const [status, setStatus] = useState('');
  const supported = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

  const trigger = (pattern: number[]) => {
    if (!supported) {
      setStatus('Web Vibration API (navigator.vibrate) is not supported in this browser (e.g. iOS Safari or desktop browsers).');
      return;
    }
    const ok = navigator.vibrate(pattern);
    setStatus(ok ? `Triggered pattern [${pattern.join(', ')}] ms.` : 'Browser declined vibration call (may require mobile hardware or user settings).');
  };

  const runCustom = () => {
    const res = validateCustomVibratePattern(customRaw);
    if (!res.ok) { setStatus(res.error); return; }
    trigger(res.pattern);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Web Vibration API triggers timed on/off pulses in milliseconds. Browsers do not expose physical vibration motor intensity/amplitude control.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => trigger([80])} className="px-3.5 py-2 rounded-lg bg-blue-600 text-white font-semibold">Short Pulse (80ms)</button>
          <button type="button" onClick={() => trigger([450])} className="px-3.5 py-2 rounded-lg bg-blue-600 text-white font-semibold">Long Pulse (450ms)</button>
          <button type="button" onClick={() => trigger([120, 100, 120, 100, 120])} className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Repeating Triple</button>
          <button type="button" onClick={() => { if (supported) navigator.vibrate(0); setStatus('Stopped active vibration.'); }} className="px-3.5 py-2 rounded-lg bg-rose-600 text-white font-semibold">Stop Vibration</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center">
          <input value={customRaw} onChange={(e) => setCustomRaw(e.target.value)} placeholder="Comma-separated ms (on,off,on...)" className="flex-1 min-w-[200px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={runCustom} className="h-9 px-4 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-semibold">Run Custom Pattern</button>
        </div>
        <div className="font-mono text-slate-600 dark:text-slate-400">API Support: <strong>{supported ? 'Supported' : 'Unsupported in this browser'}</strong> {status && `· ${status}`}</div>
      </div>
    </ToolShell>
  );
};

export function renderBatch11PhonePartA(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b11-1001': return <BubbleLevelTool {...props} />;
    case 'b11-1002': return <DigitalRulerTool {...props} />;
    case 'b11-1003': return <DigitalProtractorTool {...props} />;
    case 'b11-1004': return <MagnifyingGlassTool {...props} />;
    case 'b11-1005': return <FlashlightControllerTool {...props} />;
    case 'b11-1006': return <StrobeLightTool {...props} />;
    case 'b11-1007': return <ScreenColourLightTool {...props} />;
    case 'b11-1008': return <DeviceShakeDetectorTool {...props} />;
    case 'b11-1009': return <TiltAngleMeterTool {...props} />;
    case 'b11-1010': return <MagneticFieldMeterTool {...props} />;
    case 'b11-1011': return <CompassCalibrationGuideTool {...props} />;
    case 'b11-1012': return <DeviceMotionRecorderTool {...props} />;
    case 'b11-1013': return <VibrationTesterTool {...props} />;
    default: return null;
  }
}
