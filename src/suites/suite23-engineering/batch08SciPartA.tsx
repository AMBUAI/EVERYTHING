import React, {useEffect, useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {useApp} from '../../storage/settingsContext';
import {formatNumber, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  RESISTOR_COLOR_DEFS,
  calcElectricalPower,
  calcTransformerRatio,
  calcVoltageDivider,
  convertBatteryCapacity,
  decodeCapacitorCode,
  decodeResistorBands,
  encodeOhmsToResistorBands,
  estimateBatteryRuntime,
  evaluateResistorNetworkExpression,
  formatOhms,
  solveOhmsLaw,
  solveSimpleCircuit,
  solveWaveEquation,
  calcSoundSpeedInDryAir,
  type CircuitComponentItem,
} from './batch08ScienceEngines';

function uid(prefix: string): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return `${prefix}_${Date.now().toString(36)}_${arr[0].toString(36)}`;
}

export interface B8CircuitProject {
  id: string;
  kind: 'b8_circuit_project';
  name: string;
  mode: 'network' | 'series_parallel';
  expression?: string;
  topology?: 'series' | 'parallel';
  supplyV?: number;
  components?: CircuitComponentItem[];
  updatedAt: number;
}

// =========================================================================
// #726 OHM'S LAW CALCULATOR
// =========================================================================
const OhmsLawB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [vStr, setVStr] = useState('12');
  const [vScale, setVScale] = useState(1);
  const [iStr, setIStr] = useState('');
  const [iScale, setIScale] = useState(0.001);
  const [rStr, setRStr] = useState('470');
  const [rScale, setRScale] = useState(1);

  const res = useMemo(() => {
    const parseOpt = (s: string, scale: number) => {
      if (!s.trim()) return null;
      const n = Number(s);
      return Number.isFinite(n) ? n * scale : NaN;
    };
    return solveOhmsLaw({
      v: parseOpt(vStr, vScale),
      i: parseOpt(iStr, iScale),
      r: parseOpt(rStr, rScale),
    });
  }, [vStr, vScale, iStr, iScale, rStr, rScale]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Formulas: V = I × R, I = V / R, R = V / I, and resistive power P = V × I = I²R. Always verify component wattage ratings and de-energize live circuits before probing.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
          Electrical safety: confirm resistor power dissipation (P = I²R) stays well below the component wattage rating; never touch or measure energized mains circuits without qualified isolation.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-medium mb-1">Voltage (V)</label>
            <div className="flex gap-1.5">
              <input type="number" step="any" value={vStr} onChange={(e) => setVStr(e.target.value)} placeholder="Leave blank to solve" className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <select value={vScale} onChange={(e) => setVScale(Number(e.target.value))} className="h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                <option value={0.001}>mV</option>
                <option value={1}>V</option>
                <option value={1000}>kV</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Current (I)</label>
            <div className="flex gap-1.5">
              <input type="number" step="any" value={iStr} onChange={(e) => setIStr(e.target.value)} placeholder="Leave blank to solve" className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <select value={iScale} onChange={(e) => setIScale(Number(e.target.value))} className="h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                <option value={0.001}>mA</option>
                <option value={1}>A</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Resistance (R)</label>
            <div className="flex gap-1.5">
              <input type="number" step="any" value={rStr} onChange={(e) => setRStr(e.target.value)} placeholder="Leave blank to solve" className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <select value={rScale} onChange={(e) => setRScale(Number(e.target.value))} className="h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                <option value={1}>Ω</option>
                <option value={1000}>kΩ</option>
                <option value={1e6}>MΩ</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { setVStr('5'); setVScale(1); setIStr('20'); setIScale(0.001); setRStr(''); }} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Solve R (5V, 20mA)</button>
          <button type="button" onClick={() => { setVStr('12'); setVScale(1); setIStr(''); setRStr('470'); setRScale(1); }} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Solve I (12V, 470Ω)</button>
          <button type="button" onClick={() => { setVStr(''); setIStr('1.5'); setIScale(1); setRStr('8'); setRScale(1); }} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Solve V (1.5A, 8Ω)</button>
        </div>

        {res.ok ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Voltage</div><div className="text-lg font-bold mt-1">{formatNumber(res.v, 5)} V</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Current</div><div className="text-lg font-bold mt-1">{formatNumber(res.i, 5)} A</div><div className="text-[11px] text-slate-400">{formatNumber(res.i * 1000, 4)} mA</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Resistance</div><div className="text-lg font-bold mt-1">{formatOhms(res.r)}</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Power</div><div className="text-lg font-bold mt-1">{formatNumber(res.powerW, 5)} W</div><div className="text-[11px] text-slate-400">{formatNumber(res.powerW * 1000, 4)} mW</div></div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 font-mono space-y-1">
              {res.steps.map((s, idx) => <div key={idx}>{s}</div>)}
            </div>
          </div>
        ) : (
          <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300">{res.error}</div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #727 ELECTRICAL POWER CALCULATOR
// =========================================================================
const ElectricalPowerB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<'vi' | 'vr' | 'ir'>('vi');
  const [a, setA] = useState('230');
  const [b, setB] = useState('5');

  const res = useMemo(() => calcElectricalPower(mode, Number(a), Number(b)), [mode, a, b]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Computes DC/resistive electrical power (P = V×I, V²/R, I²R). For AC loads with reactive phase shift, multiply apparent VA by cos φ power factor. Always check wire ampacity and breaker thermal limits.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
          Electrical safety: power calculations do not replace conductor ampacity, breaker derating, or thermal insulation checks.
        </div>
        <div className="flex flex-wrap gap-2">
          {([
            ['vi', 'P = V × I (Voltage & Current)'],
            ['vr', 'P = V² / R (Voltage & Resistance)'],
            ['ir', 'P = I² × R (Current & Resistance)'],
          ] as const).map(([m, lbl]) => (
            <button key={m} type="button" onClick={() => setMode(m)} className={`px-3 py-1.5 rounded-lg border font-medium ${mode === m ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-200 dark:border-slate-700'}`}>{lbl}</button>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>{mode === 'ir' ? 'Current I (A)' : 'Voltage V (V)'}
            <input type="number" step="any" value={a} onChange={(e) => setA(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label>{mode === 'vi' ? 'Current I (A)' : 'Resistance R (Ω)'}
            <input type="number" step="any" value={b} onChange={(e) => setB(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
        </div>
        {res.ok ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">mW</div><div className="text-lg font-bold mt-1">{formatNumber(res.milliwatts, 6)}</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Watts (W)</div><div className="text-lg font-bold mt-1">{formatNumber(res.watts, 6)}</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">kW</div><div className="text-lg font-bold mt-1">{formatNumber(res.kilowatts, 6)}</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">MW</div><div className="text-lg font-bold mt-1">{formatNumber(res.megawatts, 6)}</div></div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono">{res.formula} = <strong>{formatNumber(res.watts, 6)} W</strong></div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #728 RESISTOR COLOUR CODE DECODER + REVERSE LOOKUP
// =========================================================================
const ResistorColorCodeB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [tab, setTab] = useState<'decode' | 'encode'>('decode');
  const [bands, setBands] = useState<4 | 5 | 6>(4);
  const [b1, setB1] = useState('yellow');
  const [b2, setB2] = useState('violet');
  const [b3, setB3] = useState('black');
  const [mult, setMult] = useState('brown');
  const [tol, setTol] = useState('gold');
  const [tempco, setTempco] = useState('brown');

  const [targetVal, setTargetVal] = useState('470');
  const [targetScale, setTargetScale] = useState(1);
  const [targetTol, setTargetTol] = useState(5);

  const digits = RESISTOR_COLOR_DEFS.filter((c) => c.digit !== null);
  const mults = RESISTOR_COLOR_DEFS.filter((c) => c.mult !== null);
  const tols = RESISTOR_COLOR_DEFS.filter((c) => c.tolPct !== null);
  const tempcos = RESISTOR_COLOR_DEFS.filter((c) => c.tempcoPpm !== null);

  const decoded = useMemo(() => decodeResistorBands({bands, b1, b2, b3, mult, tol, tempco}), [bands, b1, b2, b3, mult, tol, tempco]);
  const encoded = useMemo(() => encodeOhmsToResistorBands(Number(targetVal) * targetScale, bands, targetTol), [targetVal, targetScale, bands, targetTol]);

  const hexOf = (id: string) => RESISTOR_COLOR_DEFS.find((c) => c.id === id)?.hex || '#ccc';
  const decodeIds = bands === 4 ? [b1, b2, mult, tol] : bands === 5 ? [b1, b2, b3, mult, tol] : [b1, b2, b3, mult, tol, tempco];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap justify-between gap-2">
          <div className="flex gap-1.5">
            <button type="button" onClick={() => setTab('decode')} className={`px-3 py-1.5 rounded-lg border font-medium ${tab === 'decode' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-200 dark:border-slate-700'}`}>Decode Colour Bands</button>
            <button type="button" onClick={() => setTab('encode')} className={`px-3 py-1.5 rounded-lg border font-medium ${tab === 'encode' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-200 dark:border-slate-700'}`}>Reverse Lookup (Ohms → Bands)</button>
          </div>
          <div className="flex gap-1">
            {([4, 5, 6] as const).map((cnt) => (
              <button key={cnt} type="button" onClick={() => setBands(cnt)} className={`px-2.5 py-1 rounded border font-mono ${bands === cnt ? 'bg-blue-600 text-white border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>{cnt}-Band</button>
            ))}
          </div>
        </div>

        {tab === 'decode' ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
              <div className="flex items-center justify-center">
                <div className="flex items-center">
                  <div className="w-10 h-1 bg-slate-400" />
                  <div className="flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-amber-200 dark:bg-amber-900/50 border border-amber-400/50">
                    {decodeIds.map((id, idx) => (
                      <span key={idx} className="w-3.5 h-8 rounded-sm border border-black/20" style={{backgroundColor: hexOf(id)}} title={id} />
                    ))}
                  </div>
                  <div className="w-10 h-1 bg-slate-400" />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                <label>Band 1
                  <select value={b1} onChange={(e) => setB1(e.target.value)} className="w-full h-8 px-1.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    {digits.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.digit})</option>)}
                  </select>
                </label>
                <label>Band 2
                  <select value={b2} onChange={(e) => setB2(e.target.value)} className="w-full h-8 px-1.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    {digits.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.digit})</option>)}
                  </select>
                </label>
                {bands >= 5 && (
                  <label>Band 3
                    <select value={b3} onChange={(e) => setB3(e.target.value)} className="w-full h-8 px-1.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                      {digits.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.digit})</option>)}
                    </select>
                  </label>
                )}
                <label>Multiplier
                  <select value={mult} onChange={(e) => setMult(e.target.value)} className="w-full h-8 px-1.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    {mults.map((c) => <option key={c.id} value={c.id}>{c.name} (×{c.mult})</option>)}
                  </select>
                </label>
                <label>Tolerance
                  <select value={tol} onChange={(e) => setTol(e.target.value)} className="w-full h-8 px-1.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    {tols.map((c) => <option key={c.id} value={c.id}>{c.name} (±{c.tolPct}%)</option>)}
                  </select>
                </label>
                {bands === 6 && (
                  <label>Tempco
                    <select value={tempco} onChange={(e) => setTempco(e.target.value)} className="w-full h-8 px-1.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                      {tempcos.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.tempcoPpm} ppm/K)</option>)}
                    </select>
                  </label>
                )}
              </div>
            </div>

            {decoded.ok && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                  <div className="text-slate-500">Nominal Resistance</div>
                  <div className="text-xl font-bold mt-1">{decoded.formatted} ±{decoded.tolPct}%</div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                  <div className="text-slate-500">Tolerance Min – Max</div>
                  <div className="text-sm font-bold mt-1">{formatOhms(decoded.minOhms)} – {formatOhms(decoded.maxOhms)}</div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                  <div className="text-slate-500">Temp Coefficient</div>
                  <div className="text-sm font-bold mt-1">{decoded.tempcoPpm !== null ? `${decoded.tempcoPpm} ppm/K` : 'N/A (6-band only)'}</div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label>Target Resistance
                <div className="flex gap-1.5 mt-1">
                  <input type="number" step="any" value={targetVal} onChange={(e) => setTargetVal(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  <select value={targetScale} onChange={(e) => setTargetScale(Number(e.target.value))} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                    <option value={1}>Ω</option><option value={1000}>kΩ</option><option value={1e6}>MΩ</option>
                  </select>
                </div>
              </label>
              <label>Tolerance (%)
                <select value={targetTol} onChange={(e) => setTargetTol(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {tols.map((c) => <option key={c.id} value={c.tolPct!}>±{c.tolPct}% ({c.name})</option>)}
                </select>
              </label>
            </div>
            {encoded.ok ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-950">
                  {encoded.bandIds.map((id, i) => (
                    <div key={i} className="flex flex-col items-center gap-1">
                      <span className="w-6 h-8 rounded border border-black/20" style={{backgroundColor: hexOf(id)}} />
                      <span className="text-[10px] font-mono">{encoded.bandNames[i]}</span>
                    </div>
                  ))}
                </div>
                <div className="font-mono text-slate-600 dark:text-slate-300">
                  Encoded value: <strong>{formatOhms(encoded.representedOhms)}</strong> {!encoded.exactMatch && '(nearest standard significant-digit match)'}
                </div>
              </div>
            ) : <div className="text-rose-600">{encoded.error}</div>}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #729 RESISTOR NETWORK CALCULATOR (Series + Parallel + Nested + Shared Save)
// =========================================================================
const ResistorNetworkB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [expr, setExpr] = useState('100 + (220 || 470) + (1k || 1k)');
  const [projName, setProjName] = useState('Divider & Filter Network');
  const [projects, setProjects] = useState<B8CircuitProject[]>([]);

  useEffect(() => {
    dbGetAll<B8CircuitProject>('toolState').then((all) => setProjects(all.filter((x) => x.kind === 'b8_circuit_project' && x.mode === 'network')));
  }, []);

  const res = useMemo(() => evaluateResistorNetworkExpression(expr), [expr]);

  const saveProject = async () => {
    const rec: B8CircuitProject = {
      id: uid('b8circ'),
      kind: 'b8_circuit_project',
      name: projName.trim() || 'Resistor Network',
      mode: 'network',
      expression: expr,
      updatedAt: Date.now(),
    };
    await dbPut('toolState', rec);
    setProjects((p) => [rec, ...p]);
    showToast('Network project saved locally', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation='Use "+" for series, "||" for parallel, parentheses for nested groups, and optional k/M suffixes (e.g. 10k).'>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <label className="block font-medium">Resistor Network Expression
            <input value={expr} onChange={(e) => setExpr(e.target.value)} placeholder="e.g. 100 + (220 || 470)" className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
          </label>
          <div className="flex flex-wrap gap-1.5">
            {['100 + 220 + 470', '1k || 1k', '100 + (220 || 470)', '(1k + 2.2k) || (3.3k + 4.7k)'].map((ex) => (
              <button key={ex} type="button" onClick={() => setExpr(ex)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-mono">{ex}</button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <input value={projName} onChange={(e) => setProjName(e.target.value)} placeholder="Project name" className="flex-1 min-w-[160px] h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={saveProject} className="h-8 px-3 rounded bg-blue-600 text-white font-medium">Save Network</button>
          </div>
        </div>

        {res.ok ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 font-mono">
              <div className="text-slate-500">Equivalent Resistance (R_eq)</div>
              <div className="text-2xl font-bold mt-1">{formatOhms(res.totalOhms)}</div>
              <div className="text-slate-400 mt-0.5">{res.totalOhms.toFixed(4)} Ω exact</div>
            </div>
            {res.steps.length > 0 && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 font-mono space-y-1">
                <div className="font-sans font-bold text-slate-600 dark:text-slate-300">Reduction Steps:</div>
                {res.steps.map((s, i) => <div key={i}>{i + 1}. {s}</div>)}
              </div>
            )}
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>}

        {projects.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5">
            <div className="font-bold">Saved Network Projects</div>
            {projects.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2 p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono">
                <button type="button" onClick={() => { setProjName(p.name); setExpr(p.expression || ''); }} className="text-left hover:underline">
                  <strong>{p.name}</strong>: {p.expression}
                </button>
                <button type="button" onClick={async () => { await dbDelete('toolState', p.id); setProjects((arr) => arr.filter((x) => x.id !== p.id)); }} className="text-rose-600">Del</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #730 CAPACITOR CODE DECODER
// =========================================================================
const CapacitorDecoderB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [code, setCode] = useState('104K');
  const res = useMemo(() => decodeCapacitorCode(code), [code]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Decodes standard 3-digit EIA markings (e.g. 104, 473K) and R-decimal codes (e.g. 4R7). Ambiguous 1- or 2-digit markings are explicitly rejected rather than guessed.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2 items-center">
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. 104, 473K, 222J, 4R7" className="flex-1 min-w-[180px] h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base uppercase" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {['104', '473K', '103J', '221', '4R7', '105M', '22'].map((ex) => (
              <button key={ex} type="button" onClick={() => setCode(ex)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-mono">{ex}</button>
            ))}
          </div>
        </div>
        {res.ok ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Picofarads (pF)</div><div className="text-lg font-bold mt-1">{formatNumber(res.pF, 6)} pF</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Nanofarads (nF)</div><div className="text-lg font-bold mt-1">{formatNumber(res.nF, 6)} nF</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Microfarads (µF)</div><div className="text-lg font-bold mt-1">{formatNumber(res.uF, 6)} µF</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Tolerance</div><div className="text-lg font-bold mt-1">{res.tolerance}</div></div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono">{res.note}</div>
          </div>
        ) : <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #731 SERIES AND PARALLEL CIRCUIT CALCULATOR (Shared Project State)
// =========================================================================
const SeriesParallelCircuitB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [topology, setTopology] = useState<'series' | 'parallel'>('series');
  const [supplyV, setSupplyV] = useState('12');
  const [projName, setProjName] = useState('Bench LED Array');
  const [items, setItems] = useState<CircuitComponentItem[]>([
    {id: 'r1', label: 'R1', ohms: 220},
    {id: 'r2', label: 'R2', ohms: 470},
    {id: 'r3', label: 'R3', ohms: 1000},
  ]);
  const [projects, setProjects] = useState<B8CircuitProject[]>([]);

  useEffect(() => {
    dbGetAll<B8CircuitProject>('toolState').then((all) => setProjects(all.filter((x) => x.kind === 'b8_circuit_project' && x.mode === 'series_parallel')));
  }, []);

  const res = useMemo(() => solveSimpleCircuit(topology, Number(supplyV), items), [topology, supplyV, items]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Calculates ideal series and parallel resistor networks. Always disconnect power and discharge capacitors before measuring resistance in physical circuits.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
          Electrical safety: de-energize circuits before physical resistance measurement and verify power dissipation per resistor (mW) against rated wattage.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex gap-1.5">
              {(['series', 'parallel'] as const).map((t) => (
                <button key={t} type="button" onClick={() => setTopology(t)} className={`px-3 py-1.5 rounded-lg border font-medium capitalize ${topology === t ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>{t}</button>
              ))}
            </div>
            <label className="flex items-center gap-2">Supply Voltage (V):
              <input type="number" step="any" value={supplyV} onChange={(e) => setSupplyV(e.target.value)} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
            <button type="button" onClick={() => setItems((p) => [...p, {id: uid('res'), label: `R${p.length + 1}`, ohms: 100}])} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-medium">+ Add Resistor</button>
          </div>
          <div className="space-y-1.5">
            {items.map((it) => (
              <div key={it.id} className="flex items-center gap-2">
                <input value={it.label} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, label: e.target.value} : x)))} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" step="any" value={it.ohms} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, ohms: Number(e.target.value)} : x)))} className="w-32 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <span className="text-slate-500">Ω</span>
                {items.length > 1 && <button type="button" onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))} className="text-rose-600">Remove</button>}
              </div>
            ))}
          </div>
          <div className="flex gap-2 pt-1">
            <input value={projName} onChange={(e) => setProjName(e.target.value)} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button
              type="button"
              onClick={async () => {
                const rec: B8CircuitProject = {id: uid('b8circ'), kind: 'b8_circuit_project', name: projName.trim() || 'Circuit', mode: 'series_parallel', topology, supplyV: Number(supplyV), components: items, updatedAt: Date.now()};
                await dbPut('toolState', rec);
                setProjects((p) => [rec, ...p]);
                showToast('Circuit saved locally', 'success');
              }}
              className="h-8 px-3 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium"
            >Save Circuit</button>
          </div>
        </div>

        {res.ok ? (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3 font-mono">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Total R</div><div className="text-lg font-bold mt-1">{formatOhms(res.totalOhms)}</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Total Current</div><div className="text-lg font-bold mt-1">{formatNumber(res.totalCurrentA * 1000, 4)} mA</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Total Power</div><div className="text-lg font-bold mt-1">{formatNumber(res.totalPowerW, 4)} W</div></div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
              <table className="w-full text-left font-mono">
                <thead className="bg-slate-50 dark:bg-slate-950 text-[11px]">
                  <tr><th className="p-2.5">Component</th><th className="p-2.5">R</th><th className="p-2.5">Drop (V)</th><th className="p-2.5">Current (mA)</th><th className="p-2.5">Power (mW)</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {res.breakdown.map((b) => (
                    <tr key={b.id}><td className="p-2.5 font-bold">{b.label}</td><td className="p-2.5">{formatOhms(b.ohms)}</td><td className="p-2.5">{b.voltageV.toFixed(3)} V</td><td className="p-2.5">{(b.currentA * 1000).toFixed(3)} mA</td><td className="p-2.5">{(b.powerW * 1000).toFixed(3)} mW</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>}

        {projects.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5">
            <div className="font-bold">Saved Circuits</div>
            {projects.map((p) => (
              <div key={p.id} className="flex justify-between items-center p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono">
                <button type="button" onClick={() => { setProjName(p.name); setTopology(p.topology || 'series'); setSupplyV(String(p.supplyV ?? 12)); if (p.components) setItems(p.components); }} className="hover:underline">
                  <strong>{p.name}</strong> ({p.topology}, {p.supplyV}V, {p.components?.length || 0} R)
                </button>
                <button type="button" onClick={async () => { await dbDelete('toolState', p.id); setProjects((arr) => arr.filter((x) => x.id !== p.id)); }} className="text-rose-600">Del</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #732 VOLTAGE DIVIDER CALCULATOR (Unloaded & Loaded separate)
// =========================================================================
const VoltageDividerB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [vin, setVin] = useState('12');
  const [r1, setR1] = useState('10000');
  const [r2, setR2] = useState('10000');
  const [rLoad, setRLoad] = useState('47000');

  const res = useMemo(() => {
    const rl = rLoad.trim() ? Number(rLoad) : null;
    return calcVoltageDivider(Number(vin), Number(r1), Number(r2), rl);
  }, [vin, r1, r2, rLoad]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Reports ideal unloaded Vout = Vin · R2/(R1+R2) separately from loaded Vout when an external load resistor Rload is present.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Vin (V)<input type="number" step="any" value={vin} onChange={(e) => setVin(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>R1 Top (Ω)<input type="number" step="any" value={r1} onChange={(e) => setR1(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>R2 Bottom (Ω)<input type="number" step="any" value={r2} onChange={(e) => setR2(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Optional Rload (Ω)<input type="number" step="any" value={rLoad} onChange={(e) => setRLoad(e.target.value)} placeholder="Leave empty = unloaded" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        {res.ok ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Unloaded Vout</div><div className="text-xl font-bold mt-1">{res.voutUnloaded.toFixed(4)} V</div><div className="text-[11px] text-slate-400">I_div = {(res.currentUnloadedA * 1000).toFixed(3)} mA</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Loaded Vout</div><div className="text-xl font-bold mt-1">{res.voutLoaded !== null ? `${res.voutLoaded.toFixed(4)} V` : 'No load attached'}</div>{res.rParallelOhms !== null && <div className="text-[11px] text-slate-400">R2 || Rload = {formatOhms(res.rParallelOhms)}</div>}</div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Load Sag</div><div className="text-xl font-bold mt-1">{res.voutLoaded !== null ? `${(res.voutUnloaded - res.voutLoaded).toFixed(4)} V` : '0.0000 V'}</div></div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #733 BATTERY RUNTIME ESTIMATOR
// =========================================================================
const BatteryRuntimeB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [capacityVal, setCapacityVal] = useState('5000');
  const [capacityUnit, setCapacityUnit] = useState<'mAh' | 'Ah' | 'Wh'>('mAh');
  const [batteryVoltageV, setBatteryVoltageV] = useState('3.7');
  const [loadVal, setLoadVal] = useState('250');
  const [loadUnit, setLoadUnit] = useState<'mA' | 'A' | 'W'>('mA');
  const [efficiencyPct, setEfficiencyPct] = useState('85');

  const res = useMemo(() => estimateBatteryRuntime({
    capacityVal: Number(capacityVal),
    capacityUnit,
    batteryVoltageV: Number(batteryVoltageV),
    loadVal: Number(loadVal),
    loadUnit,
    efficiencyPct: Number(efficiencyPct),
  }), [capacityVal, capacityUnit, batteryVoltageV, loadVal, loadUnit, efficiencyPct]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Theoretical estimate only — does not read actual battery health or remaining cell capacity. Real runtime decreases at high C-rates (Peukert effect), cold temperatures, and cell aging.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className="block mb-1">Battery Capacity</label>
            <div className="flex gap-1">
              <input type="number" step="any" value={capacityVal} onChange={(e) => setCapacityVal(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <select value={capacityUnit} onChange={(e) => setCapacityUnit(e.target.value as 'mAh' | 'Ah' | 'Wh')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                <option value="mAh">mAh</option><option value="Ah">Ah</option><option value="Wh">Wh</option>
              </select>
            </div>
          </div>
          <label>Nominal Voltage (V)<input type="number" step="any" value={batteryVoltageV} onChange={(e) => setBatteryVoltageV(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <div>
            <label className="block mb-1">Load Draw</label>
            <div className="flex gap-1">
              <input type="number" step="any" value={loadVal} onChange={(e) => setLoadVal(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <select value={loadUnit} onChange={(e) => setLoadUnit(e.target.value as 'mA' | 'A' | 'W')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                <option value="mA">mA</option><option value="A">A</option><option value="W">W</option>
              </select>
            </div>
          </div>
          <label>Converter Efficiency (%)<input type="number" min={1} max={100} value={efficiencyPct} onChange={(e) => setEfficiencyPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Estimated Runtime</div><div className="text-2xl font-bold mt-1">{res.hours.toFixed(2)} hrs</div><div className="text-[11px] text-slate-400">({Math.floor(res.hours)}h {Math.round((res.hours % 1) * 60)}m)</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Stored Energy</div><div className="text-xl font-bold mt-1">{res.energyWh.toFixed(2)} Wh</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Average Load Power</div><div className="text-xl font-bold mt-1">{res.loadWatts.toFixed(3)} W</div></div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #734 BATTERY CAPACITY CONVERTER
// =========================================================================
const BatteryCapacityB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [val, setVal] = useState('10000');
  const [unit, setUnit] = useState<'mAh' | 'Ah' | 'Wh' | 'kWh'>('mAh');
  const [voltageV, setVoltageV] = useState('3.7');

  const res = useMemo(() => convertBatteryCapacity(Number(val), unit, Number(voltageV)), [val, unit, voltageV]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="mAh/Ah measure electric charge; Wh/kWh measure energy (Wh = Ah × Nominal Voltage). Always check cell nominal voltage (e.g. 3.7 V for Li-ion vs 12 V lead-acid).">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Capacity Value<input type="number" step="any" value={val} onChange={(e) => setVal(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Input Unit
            <select value={unit} onChange={(e) => setUnit(e.target.value as 'mAh' | 'Ah' | 'Wh' | 'kWh')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              <option value="mAh">mAh</option><option value="Ah">Ah</option><option value="Wh">Wh</option><option value="kWh">kWh</option>
            </select>
          </label>
          <label>Nominal Battery Voltage (V)<input type="number" step="any" value={voltageV} onChange={(e) => setVoltageV(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">mAh</div><div className="text-lg font-bold mt-1">{formatNumber(res.mAh, 6)}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Ah</div><div className="text-lg font-bold mt-1">{formatNumber(res.Ah, 6)}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Wh</div><div className="text-lg font-bold mt-1">{formatNumber(res.Wh, 6)}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">kWh</div><div className="text-lg font-bold mt-1">{formatNumber(res.kWh, 6)}</div></div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #735 TRANSFORMER RATIO CALCULATOR
// =========================================================================
const TransformerRatioB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [vp, setVp] = useState('230');
  const [np, setNp] = useState('1000');
  const [ns, setNs] = useState('100');

  const res = useMemo(() => calcTransformerRatio(Number(vp), Number(np), Number(ns)), [vp, np, ns]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Assumes an ideal, lossless AC transformer without core saturation, winding resistance drop, or magnetizing losses. High-voltage and mains-connected transformers pose severe shock and arc hazards.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
          Electrical safety warning: mains-connected transformers involve lethal voltages and fault currents; verify galvanic isolation, fusing, and VA rating per safety standards.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Primary Voltage Vp (V AC)<input type="number" step="any" value={vp} onChange={(e) => setVp(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Primary Turns Np<input type="number" step="1" value={np} onChange={(e) => setNp(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Secondary Turns Ns<input type="number" step="1" value={ns} onChange={(e) => setNs(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Secondary Vs</div><div className="text-xl font-bold mt-1">{res.vs.toFixed(3)} V</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Turns Ratio (Np:Ns)</div><div className="text-lg font-bold mt-1">{res.turnsRatio.toFixed(3)} : 1</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Ideal Ip / Is</div><div className="text-lg font-bold mt-1">{res.idealCurrentRatioIpOverIs.toFixed(4)}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Type</div><div className="text-lg font-bold mt-1">{res.mode}</div></div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #736 WAVELENGTH FREQUENCY CALCULATOR
// =========================================================================
const WavelengthFrequencyB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [speedStr, setSpeedStr] = useState('299792458');
  const [freqStr, setFreqStr] = useState('100000000');
  const [waveStr, setWaveStr] = useState('');

  const res = useMemo(() => solveWaveEquation({
    wavelengthM: waveStr.trim() ? Number(waveStr) : null,
    freqHz: freqStr.trim() ? Number(freqStr) : null,
    speedMs: speedStr.trim() ? Number(speedStr) : null,
  }), [speedStr, freqStr, waveStr]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Leave any one field blank to solve from the remaining two via v = f · λ. Select a wave medium preset or enter any custom wave speed.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setSpeedStr('299792458')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Vacuum Light (299,792,458 m/s)</button>
          <button type="button" onClick={() => setSpeedStr('343')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Sound in Air 20°C (343 m/s)</button>
          <button type="button" onClick={() => setSpeedStr('1480')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Sound in Water (1480 m/s)</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Wave Speed v (m/s)<input type="number" step="any" value={speedStr} onChange={(e) => setSpeedStr(e.target.value)} placeholder="Leave blank to solve" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Frequency f (Hz)<input type="number" step="any" value={freqStr} onChange={(e) => setFreqStr(e.target.value)} placeholder="Leave blank to solve" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Wavelength λ (m)<input type="number" step="any" value={waveStr} onChange={(e) => setWaveStr(e.target.value)} placeholder="Leave blank to solve" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Wavelength λ</div><div className="text-lg font-bold mt-1">{formatNumber(res.wavelengthM, 6)} m</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Frequency f</div><div className="text-lg font-bold mt-1">{formatNumber(res.freqHz, 6)} Hz</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Wave Speed v</div><div className="text-lg font-bold mt-1">{formatNumber(res.speedMs, 6)} m/s</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Period T = 1/f</div><div className="text-lg font-bold mt-1">{res.periodS.toExponential(4)} s</div></div>
          </div>
        ) : <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #737 SOUND WAVELENGTH CALCULATOR
// =========================================================================
const SoundWavelengthB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [freqHz, setFreqHz] = useState('440');
  const [mode, setMode] = useState<'air_temp' | 'custom'>('air_temp');
  const [tempC, setTempC] = useState('20');
  const [customSpeed, setCustomSpeed] = useState('1480');

  const speedMs = mode === 'air_temp' ? calcSoundSpeedInDryAir(Number(tempC) || 0) : Number(customSpeed);
  const f = Number(freqHz);
  const valid = Number.isFinite(f) && f > 0 && Number.isFinite(speedMs) && speedMs > 0;
  const lambda = valid ? speedMs / f : 0;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Dry air approximation uses v ≈ 331.3 + 0.606 × T(°C) m/s.">
      <div className="space-y-4 text-xs">
        <div className="flex gap-2">
          <button type="button" onClick={() => setMode('air_temp')} className={`px-3 py-1.5 rounded-lg border font-medium ${mode === 'air_temp' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>Dry Air by Temperature</button>
          <button type="button" onClick={() => setMode('custom')} className={`px-3 py-1.5 rounded-lg border font-medium ${mode === 'custom' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>Custom Medium Speed</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>Frequency (Hz)<input type="number" step="any" value={freqHz} onChange={(e) => setFreqHz(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          {mode === 'air_temp' ? (
            <label>Air Temperature (°C)<input type="number" step="any" value={tempC} onChange={(e) => setTempC(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          ) : (
            <label>Medium Speed (m/s)<input type="number" step="any" value={customSpeed} onChange={(e) => setCustomSpeed(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          )}
        </div>
        {valid ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Speed of Sound</div><div className="text-lg font-bold mt-1">{speedMs.toFixed(2)} m/s</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Wavelength (m)</div><div className="text-lg font-bold mt-1">{lambda.toFixed(4)} m</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Wavelength (cm)</div><div className="text-lg font-bold mt-1">{(lambda * 100).toFixed(2)} cm</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Half-Wave (λ/2)</div><div className="text-lg font-bold mt-1">{(lambda * 50).toFixed(2)} cm</div></div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">Frequency and sound speed must be positive.</div>}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #738 DENSITY MASS VOLUME SOLVER
// =========================================================================
const DensityMassVolumeB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [solveFor, setSolveFor] = useState<'density' | 'mass' | 'volume'>('density');
  const [rhoVal, setRhoVal] = useState('7850');
  const [rhoUnit, setRhoUnit] = useState<'kg_m3' | 'g_cm3'>('kg_m3');
  const [massVal, setMassVal] = useState('15.7');
  const [massUnit, setMassUnit] = useState<'kg' | 'g'>('kg');
  const [volVal, setVolVal] = useState('2');
  const [volUnit, setVolUnit] = useState<'m3' | 'L' | 'cm3'>('L');

  const out = useMemo(() => {
    const mKg = Number(massVal) * (massUnit === 'kg' ? 1 : 0.001);
    const vM3 = Number(volVal) * (volUnit === 'm3' ? 1 : volUnit === 'L' ? 0.001 : 1e-6);
    const rhoKgM3 = Number(rhoVal) * (rhoUnit === 'kg_m3' ? 1 : 1000);
    if (solveFor === 'density') {
      if (vM3 <= 0 || mKg < 0) return {ok: false as const, error: 'Volume must be > 0 and mass ≥ 0.'};
      const rho = mKg / vM3;
      return {ok: true as const, rho, mKg, vM3, step: `ρ = ${mKg} kg / ${vM3} m³ = ${formatNumber(rho, 6)} kg/m³`};
    }
    if (solveFor === 'mass') {
      if (rhoKgM3 < 0 || vM3 < 0) return {ok: false as const, error: 'Density and volume must be ≥ 0.'};
      const m = rhoKgM3 * vM3;
      return {ok: true as const, rho: rhoKgM3, mKg: m, vM3, step: `m = ${rhoKgM3} kg/m³ × ${vM3} m³ = ${formatNumber(m, 6)} kg`};
    }
    if (rhoKgM3 <= 0 || mKg < 0) return {ok: false as const, error: 'Density must be > 0 and mass ≥ 0.'};
    const v = mKg / rhoKgM3;
    return {ok: true as const, rho: rhoKgM3, mKg, vM3: v, step: `V = ${mKg} kg / ${rhoKgM3} kg/m³ = ${formatNumber(v, 6)} m³`};
  }, [solveFor, rhoVal, rhoUnit, massVal, massUnit, volVal, volUnit]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex gap-2">
          {(['density', 'mass', 'volume'] as const).map((k) => (
            <button key={k} type="button" onClick={() => setSolveFor(k)} className={`px-3 py-1.5 rounded-lg border font-medium capitalize ${solveFor === k ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>Solve {k}</button>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          {solveFor !== 'density' && (
            <div>
              <label className="block mb-1">Density (ρ)</label>
              <div className="flex gap-1">
                <input type="number" step="any" value={rhoVal} onChange={(e) => setRhoVal(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <select value={rhoUnit} onChange={(e) => setRhoUnit(e.target.value as 'kg_m3' | 'g_cm3')} className="h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                  <option value="kg_m3">kg/m³</option><option value="g_cm3">g/cm³</option>
                </select>
              </div>
            </div>
          )}
          {solveFor !== 'mass' && (
            <div>
              <label className="block mb-1">Mass (m)</label>
              <div className="flex gap-1">
                <input type="number" step="any" value={massVal} onChange={(e) => setMassVal(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <select value={massUnit} onChange={(e) => setMassUnit(e.target.value as 'kg' | 'g')} className="h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                  <option value="kg">kg</option><option value="g">g</option>
                </select>
              </div>
            </div>
          )}
          {solveFor !== 'volume' && (
            <div>
              <label className="block mb-1">Volume (V)</label>
              <div className="flex gap-1">
                <input type="number" step="any" value={volVal} onChange={(e) => setVolVal(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <select value={volUnit} onChange={(e) => setVolUnit(e.target.value as 'm3' | 'L' | 'cm3')} className="h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                  <option value="L">L</option><option value="m3">m³</option><option value="cm3">cm³</option>
                </select>
              </div>
            </div>
          )}
        </div>
        {out.ok ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Density</div><div className="text-lg font-bold mt-1">{formatNumber(out.rho, 6)} kg/m³</div><div className="text-[11px] text-slate-400">{(out.rho / 1000).toFixed(4)} g/cm³</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Mass</div><div className="text-lg font-bold mt-1">{formatNumber(out.mKg, 6)} kg</div><div className="text-[11px] text-slate-400">{formatNumber(out.mKg * 1000, 6)} g</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Volume</div><div className="text-lg font-bold mt-1">{formatNumber(out.vM3, 6)} m³</div><div className="text-[11px] text-slate-400">{formatNumber(out.vM3 * 1000, 6)} L</div></div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono">{out.step}</div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{out.error}</div>}
      </div>
    </ToolShell>
  );
};

export function renderBatch08SciPartA(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b8-726': return <OhmsLawB8Tool {...props} />;
    case 'b8-727': return <ElectricalPowerB8Tool {...props} />;
    case 'b8-728': return <ResistorColorCodeB8Tool {...props} />;
    case 'b8-729': return <ResistorNetworkB8Tool {...props} />;
    case 'b8-730': return <CapacitorDecoderB8Tool {...props} />;
    case 'b8-731': return <SeriesParallelCircuitB8Tool {...props} />;
    case 'b8-732': return <VoltageDividerB8Tool {...props} />;
    case 'b8-733': return <BatteryRuntimeB8Tool {...props} />;
    case 'b8-734': return <BatteryCapacityB8Tool {...props} />;
    case 'b8-735': return <TransformerRatioB8Tool {...props} />;
    case 'b8-736': return <WavelengthFrequencyB8Tool {...props} />;
    case 'b8-737': return <SoundWavelengthB8Tool {...props} />;
    case 'b8-738': return <DensityMassVolumeB8Tool {...props} />;
    default: return null;
  }
}
