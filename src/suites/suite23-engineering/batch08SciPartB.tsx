import React, {useMemo, useRef, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {downloadBlob, downloadText, formatNumber, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcCompoundGearTrain,
  calcProjectileTrajectory,
  calcSimplySupportedBeam,
  calcStressStrain,
  sampleSafeMathFunction,
} from './batch08ScienceEngines';

// =========================================================================
// #739 PRESSURE FORCE AREA SOLVER
// =========================================================================
const PressureForceAreaB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [solveFor, setSolveFor] = useState<'pressure' | 'force' | 'area'>('pressure');
  const [pVal, setPVal] = useState('100');
  const [pUnit, setPUnit] = useState<'Pa' | 'kPa' | 'bar' | 'psi'>('kPa');
  const [fVal, setFVal] = useState('5000');
  const [fUnit, setFUnit] = useState<'N' | 'kN'>('N');
  const [aVal, setAVal] = useState('0.05');
  const [aUnit, setAUnit] = useState<'m2' | 'cm2' | 'mm2'>('m2');

  const out = useMemo(() => {
    const pFactor = pUnit === 'Pa' ? 1 : pUnit === 'kPa' ? 1000 : pUnit === 'bar' ? 1e5 : 6894.75729;
    const fFactor = fUnit === 'N' ? 1 : 1000;
    const aFactor = aUnit === 'm2' ? 1 : aUnit === 'cm2' ? 1e-4 : 1e-6;
    const P = Number(pVal) * pFactor;
    const F = Number(fVal) * fFactor;
    const A = Number(aVal) * aFactor;

    if (solveFor === 'pressure') {
      if (A <= 0) return {ok: false as const, error: 'Contact area must be > 0.'};
      const resP = F / A;
      return {ok: true as const, P: resP, F, A, step: `P = ${F} N / ${A} m² = ${formatNumber(resP, 6)} Pa`};
    }
    if (solveFor === 'force') {
      if (A <= 0) return {ok: false as const, error: 'Contact area must be > 0.'};
      const resF = P * A;
      return {ok: true as const, P, F: resF, A, step: `F = ${P} Pa × ${A} m² = ${formatNumber(resF, 6)} N`};
    }
    if (P <= 0) return {ok: false as const, error: 'Pressure must be > 0 to solve area.'};
    const resA = F / P;
    return {ok: true as const, P, F, A: resA, step: `A = ${F} N / ${P} Pa = ${formatNumber(resA, 6)} m²`};
  }, [solveFor, pVal, pUnit, fVal, fUnit, aVal, aUnit]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex gap-2">
          {(['pressure', 'force', 'area'] as const).map((k) => (
            <button key={k} type="button" onClick={() => setSolveFor(k)} className={`px-3 py-1.5 rounded-lg border font-medium capitalize ${solveFor === k ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>Solve {k}</button>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          {solveFor !== 'pressure' && (
            <div><label className="block mb-1">Pressure (P)</label><div className="flex gap-1"><input type="number" step="any" value={pVal} onChange={(e) => setPVal(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><select value={pUnit} onChange={(e) => setPUnit(e.target.value as 'Pa' | 'kPa' | 'bar' | 'psi')} className="h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"><option value="Pa">Pa</option><option value="kPa">kPa</option><option value="bar">bar</option><option value="psi">psi</option></select></div></div>
          )}
          {solveFor !== 'force' && (
            <div><label className="block mb-1">Force (F)</label><div className="flex gap-1"><input type="number" step="any" value={fVal} onChange={(e) => setFVal(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><select value={fUnit} onChange={(e) => setFUnit(e.target.value as 'N' | 'kN')} className="h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"><option value="N">N</option><option value="kN">kN</option></select></div></div>
          )}
          {solveFor !== 'area' && (
            <div><label className="block mb-1">Area (A)</label><div className="flex gap-1"><input type="number" step="any" value={aVal} onChange={(e) => setAVal(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><select value={aUnit} onChange={(e) => setAUnit(e.target.value as 'm2' | 'cm2' | 'mm2')} className="h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"><option value="m2">m²</option><option value="cm2">cm²</option><option value="mm2">mm²</option></select></div></div>
          )}
        </div>
        {out.ok ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Pressure</div><div className="text-lg font-bold mt-1">{formatNumber(out.P / 1000, 5)} kPa</div><div className="text-[11px] text-slate-400">{(out.P / 1e5).toFixed(4)} bar · {(out.P / 6894.757).toFixed(2)} psi</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Force</div><div className="text-lg font-bold mt-1">{formatNumber(out.F, 5)} N</div><div className="text-[11px] text-slate-400">{(out.F / 1000).toFixed(4)} kN</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Area</div><div className="text-lg font-bold mt-1">{formatNumber(out.A, 6)} m²</div><div className="text-[11px] text-slate-400">{formatNumber(out.A * 1e4, 4)} cm²</div></div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono">{out.step}</div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{out.error}</div>}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #740 WORK AND ENERGY CALCULATOR
// =========================================================================
const WorkEnergyB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [forceN, setForceN] = useState('120');
  const [distM, setDistM] = useState('15');
  const [angleDeg, setAngleDeg] = useState('0');
  const [convVal, setConvVal] = useState('4184');
  const [convUnit, setConvUnit] = useState<'J' | 'kJ' | 'cal' | 'kcal' | 'Wh' | 'eV'>('J');

  const workJ = Number(forceN) * Number(distM) * Math.cos((Number(angleDeg) * Math.PI) / 180);
  const unitFactor: Record<'J' | 'kJ' | 'cal' | 'kcal' | 'Wh' | 'eV', number> = {
    J: 1, kJ: 1000, cal: 4.184, kcal: 4184, Wh: 3600, eV: 1.602176634e-19,
  };
  const joulesConv = Number(convVal) * unitFactor[convUnit];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">Mechanical Work (W = F · d · cos θ)</h3>
          <div className="grid grid-cols-3 gap-2">
            <label>Force (N)<input type="number" step="any" value={forceN} onChange={(e) => setForceN(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Distance (m)<input type="number" step="any" value={distM} onChange={(e) => setDistM(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Angle θ (°)<input type="number" step="any" value={angleDeg} onChange={(e) => setAngleDeg(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono">
            <div>Work W = <strong>{formatNumber(workJ, 6)} J</strong> ({(workJ / 1000).toFixed(4)} kJ)</div>
            <div className="text-slate-500 mt-0.5">{(workJ / 4.184).toFixed(2)} cal · {(workJ / 3600).toFixed(5)} Wh</div>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">Energy Unit Converter</h3>
          <div className="flex gap-2">
            <input type="number" step="any" value={convVal} onChange={(e) => setConvVal(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={convUnit} onChange={(e) => setConvUnit(e.target.value as 'J' | 'kJ' | 'cal' | 'kcal' | 'Wh' | 'eV')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              <option value="J">J</option><option value="kJ">kJ</option><option value="cal">cal</option><option value="kcal">kcal</option><option value="Wh">Wh</option><option value="eV">eV</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-1.5 font-mono">
            {(['J', 'kJ', 'cal', 'kcal', 'Wh', 'eV'] as const).map((u) => (
              <div key={u} className="p-2 rounded bg-slate-50 dark:bg-slate-950 flex justify-between"><span>{u}</span><strong>{u === 'eV' ? (joulesConv / unitFactor[u]).toExponential(3) : formatNumber(joulesConv / unitFactor[u], 5)}</strong></div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #741 KINETIC ENERGY & #742 POTENTIAL ENERGY
// =========================================================================
const KineticEnergyB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mass, setMass] = useState('1200');
  const [massUnit, setMassUnit] = useState<'kg' | 'g' | 'lb'>('kg');
  const [vel, setVel] = useState('25');
  const [velUnit, setVelUnit] = useState<'ms' | 'kmh' | 'mph'>('ms');

  const mKg = Number(mass) * (massUnit === 'kg' ? 1 : massUnit === 'g' ? 0.001 : 0.45359237);
  const vMs = Number(vel) * (velUnit === 'ms' ? 1 : velUnit === 'kmh' ? 1 / 3.6 : 0.44704);
  const valid = mKg >= 0 && Number.isFinite(vMs);
  const keJ = 0.5 * mKg * vMs * vMs;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Classical non-relativistic translational kinetic energy KE = ½ m v².">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className="block mb-1">Mass</label><div className="flex gap-1"><input type="number" step="any" value={mass} onChange={(e) => setMass(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><select value={massUnit} onChange={(e) => setMassUnit(e.target.value as 'kg' | 'g' | 'lb')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"><option value="kg">kg</option><option value="g">g</option><option value="lb">lb</option></select></div></div>
          <div><label className="block mb-1">Velocity</label><div className="flex gap-1"><input type="number" step="any" value={vel} onChange={(e) => setVel(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><select value={velUnit} onChange={(e) => setVelUnit(e.target.value as 'ms' | 'kmh' | 'mph')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"><option value="ms">m/s</option><option value="kmh">km/h</option><option value="mph">mph</option></select></div></div>
        </div>
        {valid && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Joules (J)</div><div className="text-lg font-bold mt-1">{formatNumber(keJ, 6)}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Kilojoules (kJ)</div><div className="text-lg font-bold mt-1">{formatNumber(keJ / 1000, 6)}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Kilocalories (kcal)</div><div className="text-lg font-bold mt-1">{formatNumber(keJ / 4184, 5)}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Watt-hours (Wh)</div><div className="text-lg font-bold mt-1">{formatNumber(keJ / 3600, 5)}</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const PotentialEnergyB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [massKg, setMassKg] = useState('75');
  const [heightM, setHeightM] = useState('12');
  const [gMs2, setGMs2] = useState('9.80665');

  const pe = Number(massKg) * Number(gMs2) * Number(heightM);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Near-surface uniform-gravity approximation PE = m · g · h.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {[['Earth (9.80665)', '9.80665'], ['Moon (1.62)', '1.62'], ['Mars (3.72)', '3.72']].map(([lbl, val]) => (
            <button key={lbl} type="button" onClick={() => setGMs2(val)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-mono">{lbl} m/s²</button>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Mass m (kg)<input type="number" step="any" value={massKg} onChange={(e) => setMassKg(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Height Δh (m)<input type="number" step="any" value={heightM} onChange={(e) => setHeightM(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Gravity g (m/s²)<input type="number" step="any" value={gMs2} onChange={(e) => setGMs2(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {Number.isFinite(pe) && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Potential Energy (J)</div><div className="text-xl font-bold mt-1">{formatNumber(pe, 6)} J</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Kilojoules (kJ)</div><div className="text-xl font-bold mt-1">{formatNumber(pe / 1000, 6)} kJ</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Watt-hours (Wh)</div><div className="text-xl font-bold mt-1">{formatNumber(pe / 3600, 6)} Wh</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #743 PROJECTILE MOTION CALCULATOR WITH SVG TRAJECTORY PLOT
// =========================================================================
const ProjectileMotionB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [v0, setV0] = useState('32');
  const [angle, setAngle] = useState('42');
  const [h0, setH0] = useState('1.5');
  const [g, setG] = useState('9.80665');

  const res = useMemo(() => calcProjectileTrajectory(Number(v0), Number(angle), Number(h0), Number(g)), [v0, angle, h0, g]);

  const svgPoly = useMemo(() => {
    if (!res.ok) return {pts: '', maxX: 1, maxY: 1, peakX: 0, peakY: 0};
    const maxX = Math.max(1, res.result.rangeM);
    const maxY = Math.max(1, res.result.maxHeightM);
    const w = 520, h = 200, pad = 24;
    const mapX = (x: number) => pad + (x / maxX) * (w - pad * 2);
    const mapY = (y: number) => h - pad - (y / maxY) * (h - pad * 2);
    const pts = res.result.samples.map((p) => `${mapX(p.x).toFixed(1)},${mapY(p.y).toFixed(1)}`).join(' ');
    const peakSample = res.result.samples.reduce((best, p) => (p.y > best.y ? p : best), res.result.samples[0]);
    return {pts, maxX, maxY, peakX: mapX(peakSample.x), peakY: mapY(peakSample.y)};
  }, [res]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Ideal vacuum trajectory without aerodynamic drag, wind, or Magnus spin.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Initial Speed v₀ (m/s)<input type="number" step="any" value={v0} onChange={(e) => setV0(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Launch Angle θ (°)<input type="number" step="any" value={angle} onChange={(e) => setAngle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Launch Height h₀ (m)<input type="number" step="any" value={h0} onChange={(e) => setH0(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Gravity g (m/s²)<input type="number" step="any" value={g} onChange={(e) => setG(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        {res.ok ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Horizontal Range</div><div className="text-lg font-bold mt-1">{res.result.rangeM.toFixed(2)} m</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Peak Height</div><div className="text-lg font-bold mt-1">{res.result.maxHeightM.toFixed(2)} m</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Flight Time</div><div className="text-lg font-bold mt-1">{res.result.flightTimeS.toFixed(3)} s</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Vx / Vy₀</div><div className="text-sm font-bold mt-1">{res.result.vx.toFixed(2)} / {res.result.vy0.toFixed(2)} m/s</div></div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="font-bold mb-2">Trajectory Curve y(x)</div>
              <svg viewBox="0 0 520 200" className="w-full max-w-2xl h-52 bg-slate-50 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
                <line x1="24" y1="176" x2="496" y2="176" stroke="#94a3b8" strokeWidth="1" />
                <line x1="24" y1="24" x2="24" y2="176" stroke="#94a3b8" strokeWidth="1" />
                <polyline fill="none" stroke="#2563eb" strokeWidth="2.5" points={svgPoly.pts} />
                <circle cx={svgPoly.peakX} cy={svgPoly.peakY} r="4" fill="#dc2626" />
                <text x={svgPoly.peakX + 6} y={Math.max(16, svgPoly.peakY - 4)} fontSize="10" fill="currentColor">Peak {res.result.maxHeightM.toFixed(1)}m</text>
                <text x="435" y="192" fontSize="10" fill="currentColor">Range {res.result.rangeM.toFixed(1)}m</text>
              </svg>
            </div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #744 NEWTON'S SECOND LAW & #745 MOMENTUM CALCULATOR
// =========================================================================
const NewtonSecondLawB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [solveFor, setSolveFor] = useState<'force' | 'mass' | 'accel'>('force');
  const [fN, setFN] = useState('150');
  const [mKg, setMKg] = useState('25');
  const [aMs2, setAMs2] = useState('6');

  const valid = solveFor === 'force' ? Number(mKg) >= 0 : solveFor === 'mass' ? Number(aMs2) !== 0 : Number(mKg) > 0;
  const computedF = solveFor === 'force' ? Number(mKg) * Number(aMs2) : Number(fN);
  const computedM = solveFor === 'mass' ? Number(fN) / Number(aMs2) : Number(mKg);
  const computedA = solveFor === 'accel' ? Number(fN) / Number(mKg) : Number(aMs2);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex gap-2">
          {([['force', 'Solve Net Force (F)'], ['mass', 'Solve Mass (m)'], ['accel', 'Solve Acceleration (a)']] as const).map(([k, lbl]) => (
            <button key={k} type="button" onClick={() => setSolveFor(k)} className={`px-3 py-1.5 rounded-lg border font-medium ${solveFor === k ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>{lbl}</button>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          {solveFor !== 'force' && <label>Net Force F (N)<input type="number" step="any" value={fN} onChange={(e) => setFN(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>}
          {solveFor !== 'mass' && <label>Mass m (kg)<input type="number" step="any" value={mKg} onChange={(e) => setMKg(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>}
          {solveFor !== 'accel' && <label>Acceleration a (m/s²)<input type="number" step="any" value={aMs2} onChange={(e) => setAMs2(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>}
        </div>
        {valid ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Net Force</div><div className="text-lg font-bold mt-1">{formatNumber(computedF, 6)} N</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Mass</div><div className="text-lg font-bold mt-1">{formatNumber(computedM, 6)} kg</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Acceleration</div><div className="text-lg font-bold mt-1">{formatNumber(computedA, 6)} m/s²</div><div className="text-[11px] text-slate-400">{(computedA / 9.80665).toFixed(3)} g</div></div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">Mass must be &gt; 0 and acceleration non-zero when solving mass.</div>}
      </div>
    </ToolShell>
  );
};

const MomentumB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [massKg, setMassKg] = useState('10');
  const [velMs, setVelMs] = useState('12');
  const [forceN, setForceN] = useState('50');
  const [deltaTS, setDeltaTS] = useState('2.5');

  const p = Number(massKg) * Number(velMs);
  const impulseJ = Number(forceN) * Number(deltaTS);
  const deltaV = Number(massKg) > 0 ? impulseJ / Number(massKg) : 0;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Sign indicates 1D vector direction (+ right/forward, − left/reverse). Impulse J = F · Δt = Δp.">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Linear Momentum (p = m · v)</h3>
          <div className="grid grid-cols-2 gap-2">
            <label>Mass (kg)<input type="number" step="any" value={massKg} onChange={(e) => setMassKg(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Signed Velocity (m/s)<input type="number" step="any" value={velMs} onChange={(e) => setVelMs(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono">p = <strong>{formatNumber(p, 6)} kg·m/s</strong> (N·s)</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Impulse (J = F · Δt)</h3>
          <div className="grid grid-cols-2 gap-2">
            <label>Average Force (N)<input type="number" step="any" value={forceN} onChange={(e) => setForceN(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Contact Time Δt (s)<input type="number" step="any" value={deltaTS} onChange={(e) => setDeltaTS(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono">
            Impulse J = <strong>{formatNumber(impulseJ, 6)} N·s</strong> · Δv = <strong>{formatNumber(deltaV, 4)} m/s</strong>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #746 GEAR RATIO, #747 MECHANICAL ADVANTAGE, #748 BEAM, #749 STRESS-STRAIN
// =========================================================================
const GearRatioB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [inputRpm, setInputRpm] = useState('1800');
  const [stages, setStages] = useState<Array<{id: string; driverTeeth: number; drivenTeeth: number}>>([
    {id: 'g1', driverTeeth: 16, drivenTeeth: 48},
    {id: 'g2', driverTeeth: 20, drivenTeeth: 40},
  ]);

  const res = useMemo(() => calcCompoundGearTrain(stages, Number(inputRpm)), [stages, inputRpm]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="External meshed gear pairs reverse rotation at each stage; compound ratio equals the product of driven/driver ratios.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2">Input Speed (RPM):
              <input type="number" step="any" value={inputRpm} onChange={(e) => setInputRpm(e.target.value)} className="w-28 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
            <button type="button" onClick={() => setStages((p) => [...p, {id: String(Date.now()), driverTeeth: 18, drivenTeeth: 36}])} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-medium">+ Add Gear Stage</button>
          </div>
          <div className="space-y-2">
            {stages.map((st, idx) => (
              <div key={st.id} className="flex flex-wrap items-center gap-2 font-mono">
                <span className="w-16 font-bold">Stage {idx + 1}</span>
                <label>Driver T:<input type="number" value={st.driverTeeth} onChange={(e) => setStages((p) => p.map((x) => (x.id === st.id ? {...x, driverTeeth: Number(e.target.value)} : x)))} className="w-20 h-8 px-2 ml-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                <label>Driven T:<input type="number" value={st.drivenTeeth} onChange={(e) => setStages((p) => p.map((x) => (x.id === st.id ? {...x, drivenTeeth: Number(e.target.value)} : x)))} className="w-20 h-8 px-2 ml-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                {stages.length > 1 && <button type="button" onClick={() => setStages((p) => p.filter((x) => x.id !== st.id))} className="text-rose-600">Remove</button>}
              </div>
            ))}
          </div>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Total Gear Ratio</div><div className="text-xl font-bold mt-1">{res.totalRatio.toFixed(3)} : 1</div><div className="text-[11px] text-slate-400">Stages: {res.stageRatios.map((r) => `${r.toFixed(2)}:1`).join(' × ')}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Output Speed</div><div className="text-xl font-bold mt-1">{res.outputRpm.toFixed(2)} RPM</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Rotation Direction</div><div className="text-lg font-bold mt-1">{stages.length % 2 === 1 ? 'Reversed' : 'Same as Input'}</div></div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

const MechanicalAdvantageB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mech, setMech] = useState<'lever' | 'incline' | 'pulley' | 'wheel'>('lever');
  const [a, setA] = useState('1.8');
  const [b, setB] = useState('0.3');
  const [effPct, setEffPct] = useState('85');
  const [loadN, setLoadN] = useState('600');

  const an = Number(a), bn = Number(b), eff = Number(effPct), load = Number(loadN);
  const ima = mech === 'pulley' ? an : bn > 0 ? an / bn : 0;
  const ama = ima * (Math.max(1, Math.min(100, eff)) / 100);
  const effortReqN = ama > 0 ? load / ama : 0;
  const formulaDesc =
    mech === 'lever'
      ? 'IMA = Effort Arm / Load Arm'
      : mech === 'incline'
        ? 'IMA = Ramp Length / Vertical Rise'
        : mech === 'pulley'
          ? 'IMA = Supporting Rope Segments (n)'
          : 'IMA = Wheel Radius / Axle Radius';

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Distinguishes ideal frictionless mechanical advantage (IMA from geometry) from actual mechanical advantage (AMA = IMA × Efficiency) accounting for friction losses.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          {([['lever', 'Lever'], ['incline', 'Inclined Plane'], ['pulley', 'Pulley System'], ['wheel', 'Wheel & Axle']] as const).map(([m, lbl]) => (
            <button key={m} type="button" onClick={() => setMech(m)} className={`px-3 py-1.5 rounded-lg border font-medium ${mech === m ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>{lbl}</button>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>{mech === 'pulley' ? 'Supporting Rope Segments' : mech === 'lever' ? 'Effort Arm (m)' : mech === 'incline' ? 'Ramp Length (m)' : 'Wheel Radius (cm)'}
            <input type="number" step="any" value={a} onChange={(e) => setA(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          {mech !== 'pulley' && (
            <label>{mech === 'lever' ? 'Load Arm (m)' : mech === 'incline' ? 'Vertical Rise (m)' : 'Axle Radius (cm)'}
              <input type="number" step="any" value={b} onChange={(e) => setB(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
          )}
          <label>Efficiency (%)<input type="number" min={1} max={100} value={effPct} onChange={(e) => setEffPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Load Force (N)<input type="number" step="any" value={loadN} onChange={(e) => setLoadN(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Ideal MA (IMA, frictionless)</div><div className="text-xl font-bold mt-1">{ima.toFixed(2)}×</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Actual MA (AMA, w/ efficiency)</div><div className="text-xl font-bold mt-1">{ama.toFixed(2)}×</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Effort Needed</div><div className="text-xl font-bold mt-1">{effortReqN.toFixed(2)} N</div></div>
        </div>
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono">
          Formula: {formulaDesc} · AMA = IMA × (Efficiency / 100) · Effort = Load / AMA
        </div>
      </div>
    </ToolShell>
  );
};

const BeamLoadReferenceB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [loadType, setLoadType] = useState<'center_point' | 'offset_point' | 'udl'>('center_point');
  const [spanL, setSpanL] = useState('6');
  const [loadMag, setLoadMag] = useState('1200');
  const [offsetA, setOffsetA] = useState('2');

  const res = useMemo(() => calcSimplySupportedBeam({loadType, spanL: Number(spanL), loadMag: Number(loadMag), offsetA: Number(offsetA)}), [loadType, spanL, loadMag, offsetA]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Educational/preliminary static reference for determinate simply supported beams. Structural designs require certified engineering verification, load factors, and beam self-weight.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          {([['center_point', 'Center Point Load'], ['offset_point', 'Offset Point Load'], ['udl', 'Uniformly Distributed (UDL)']] as const).map(([m, lbl]) => (
            <button key={m} type="button" onClick={() => setLoadType(m)} className={`px-3 py-1.5 rounded-lg border font-medium ${loadType === m ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>{lbl}</button>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Beam Span L (m)<input type="number" step="any" value={spanL} onChange={(e) => setSpanL(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>{loadType === 'udl' ? 'Uniform Load w (N/m)' : 'Point Load P (N)'}<input type="number" step="any" value={loadMag} onChange={(e) => setLoadMag(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          {loadType === 'offset_point' && <label>Offset from Left a (m)<input type="number" step="any" value={offsetA} onChange={(e) => setOffsetA(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>}
        </div>
        {res.ok ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Left Reaction R1</div><div className="text-lg font-bold mt-1">{res.r1N.toFixed(2)} N</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Right Reaction R2</div><div className="text-lg font-bold mt-1">{res.r2N.toFixed(2)} N</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Max Bending Moment</div><div className="text-lg font-bold mt-1">{res.maxMomentNm.toFixed(2)} N·m</div></div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono">{res.formula}</div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

const StressStrainB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [forceN, setForceN] = useState('25000');
  const [areaMm2, setAreaMm2] = useState('100');
  const [deltaLMm, setDeltaLMm] = useState('0.25');
  const [origLMm, setOrigLMm] = useState('200');

  const res = useMemo(() => calcStressStrain(Number(forceN), Number(areaMm2) * 1e-6, Number(deltaLMm) * 1e-3, Number(origLMm) * 1e-3), [forceN, areaMm2, deltaLMm, origLMm]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Applies linear elastic uniaxial engineering definitions σ = F/A, ε = ΔL/L₀, and E = σ/ε within the proportional limit.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Axial Force F (N)<input type="number" step="any" value={forceN} onChange={(e) => setForceN(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Area A (mm²)<input type="number" step="any" value={areaMm2} onChange={(e) => setAreaMm2(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Elongation ΔL (mm)<input type="number" step="any" value={deltaLMm} onChange={(e) => setDeltaLMm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Original Length L₀ (mm)<input type="number" step="any" value={origLMm} onChange={(e) => setOrigLMm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Engineering Stress (σ)</div><div className="text-xl font-bold mt-1">{(res.stressPa / 1e6).toFixed(2)} MPa</div><div className="text-[11px] text-slate-400">{formatNumber(res.stressPa, 5)} Pa</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Axial Strain (ε)</div><div className="text-xl font-bold mt-1">{res.strain.toFixed(6)}</div><div className="text-[11px] text-slate-400">{(res.strain * 100).toFixed(4)}% · {Math.round(res.strain * 1e6)} µε</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Apparent Modulus E</div><div className="text-xl font-bold mt-1">{res.youngsModulusPa !== null ? `${(res.youngsModulusPa / 1e9).toFixed(2)} GPa` : 'N/A (ε = 0)'}</div></div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #750 SCIENTIFIC GRAPH PLOTTER (Safe Parser, Multi-Curve, Zoom/Pan, Export)
// =========================================================================
const SERIES_COLORS = ['#2563eb', '#dc2626', '#16a34a', '#9333ea'];

const ScientificGraphPlotterB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [series, setSeries] = useState([
    {id: 'f1', expr: 'sin(x)', visible: true, color: SERIES_COLORS[0]},
    {id: 'f2', expr: '0.2 * x^2 - 1', visible: true, color: SERIES_COLORS[1]},
  ]);
  const [ptsText, setPtsText] = useState('0,0\n1,1\n2,0.5\n3.14,0');
  const [xMin, setXMin] = useState(-6);
  const [xMax, setXMax] = useState(6);
  const [yMin, setYMin] = useState(-4);
  const [yMax, setYMax] = useState(4);
  const [xLabel, setXLabel] = useState('x');
  const [yLabel, setYLabel] = useState('y = f(x)');
  const [degMode, setDegMode] = useState(false);
  const [cursorCoord, setCursorCoord] = useState<{x: number; y: number} | null>(null);

  const W = 640, H = 360;

  const plottedSeries = useMemo(() => {
    return series.map((s) => ({
      ...s,
      sampled: s.visible ? sampleSafeMathFunction(s.expr, xMin, xMax, 240, degMode) : null,
    }));
  }, [series, xMin, xMax, degMode]);

  const manualPts = useMemo(() => {
    return ptsText
      .split('\n')
      .map((l) => l.trim().split(/[,\s]+/).map(Number))
      .filter((p) => p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]))
      .map(([x, y]) => ({x, y}));
  }, [ptsText]);

  const toSvgX = (x: number) => ((x - xMin) / (xMax - xMin)) * W;
  const toSvgY = (y: number) => H - ((y - yMin) / (yMax - yMin)) * H;

  const zoom = (factor: number) => {
    const cx = (xMin + xMax) / 2, cy = (yMin + yMax) / 2;
    const hw = ((xMax - xMin) / 2) * factor, hh = ((yMax - yMin) / 2) * factor;
    setXMin(Number((cx - hw).toFixed(3)));
    setXMax(Number((cx + hw).toFixed(3)));
    setYMin(Number((cy - hh).toFixed(3)));
    setYMax(Number((cy + hh).toFixed(3)));
  };

  const pan = (dxFrac: number, dyFrac: number) => {
    const dx = (xMax - xMin) * dxFrac;
    const dy = (yMax - yMin) * dyFrac;
    setXMin(Number((xMin + dx).toFixed(3)));
    setXMax(Number((xMax + dx).toFixed(3)));
    setYMin(Number((yMin + dy).toFixed(3)));
    setYMax(Number((yMax + dy).toFixed(3)));
  };

  const buildPath = (points: Array<{x: number; y: number | null}>) => {
    let d = '';
    let penDown = false;
    for (const p of points) {
      if (p.y === null || p.y < yMin - (yMax - yMin) * 2 || p.y > yMax + (yMax - yMin) * 2) {
        penDown = false;
        continue;
      }
      const sx = toSvgX(p.x).toFixed(1);
      const sy = toSvgY(p.y).toFixed(1);
      d += penDown ? ` L ${sx} ${sy}` : ` M ${sx} ${sy}`;
      penDown = true;
    }
    return d.trim();
  };

  const exportSvg = () => {
    if (!svgRef.current) return;
    downloadText(svgRef.current.outerHTML, 'scientific-graph.svg', 'image/svg+xml');
  };

  const exportPng = () => {
    if (!svgRef.current) return;
    const xml = new XMLSerializer().serializeToString(svgRef.current);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(img, 0, 0);
      canvas.toBlob((blob) => {
        if (blob) downloadBlob(blob, 'scientific-graph.png');
      }, 'image/png');
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  };

  const axisX = toSvgY(0);
  const axisY = toSvgX(0);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Plots expressions safely via a recursive-descent math parser (sin, cos, tan, sqrt, abs, ln, log, exp, ^, pi, e) without eval/Function.">
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-sm">Functions y = f(x)</h3>
              <button type="button" onClick={() => setSeries((p) => p.length >= 4 ? p : [...p, {id: String(Date.now()), expr: 'cos(x)', visible: true, color: SERIES_COLORS[p.length % 4]}])} className="px-2 py-1 rounded bg-blue-600 text-white">+ Add</button>
            </div>
            <div className="space-y-2">
              {series.map((s, idx) => (
                <div key={s.id} className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{backgroundColor: s.color}} />
                    <input value={s.expr} onChange={(e) => setSeries((p) => p.map((x) => (x.id === s.id ? {...x, expr: e.target.value} : x)))} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                    <input type="checkbox" checked={s.visible} onChange={(e) => setSeries((p) => p.map((x) => (x.id === s.id ? {...x, visible: e.target.checked} : x)))} aria-label={`Toggle curve ${idx + 1}`} />
                    {series.length > 1 && <button type="button" onClick={() => setSeries((p) => p.filter((x) => x.id !== s.id))} className="text-rose-600">×</button>}
                  </div>
                  {plottedSeries[idx].sampled && !plottedSeries[idx].sampled.ok && (
                    <div className="text-[10px] text-rose-600">{plottedSeries[idx].sampled.error}</div>
                  )}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1 font-mono">
              <label>xMin<input type="number" step="any" value={xMin} onChange={(e) => setXMin(Number(e.target.value))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <label>xMax<input type="number" step="any" value={xMax} onChange={(e) => setXMax(Number(e.target.value))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <label>yMin<input type="number" step="any" value={yMin} onChange={(e) => setYMin(Number(e.target.value))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <label>yMax<input type="number" step="any" value={yMax} onChange={(e) => setYMax(Number(e.target.value))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <label>X Axis Label<input value={xLabel} onChange={(e) => setXLabel(e.target.value)} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-sans" /></label>
              <label>Y Axis Label<input value={yLabel} onChange={(e) => setYLabel(e.target.value)} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-sans" /></label>
            </div>
            <label className="flex items-center gap-2"><input type="checkbox" checked={degMode} onChange={(e) => setDegMode(e.target.checked)} /> Trigonometric Degree Mode</label>
            <label className="block">Manual Data Points (x,y per line)
              <textarea value={ptsText} onChange={(e) => setPtsText(e.target.value)} rows={3} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
          </div>

          <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => zoom(0.7)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Zoom +</button>
                <button type="button" onClick={() => zoom(1.4)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Zoom −</button>
                <button type="button" onClick={() => pan(-0.2, 0)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">←</button>
                <button type="button" onClick={() => pan(0.2, 0)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">→</button>
                <button type="button" onClick={() => pan(0, 0.2)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">↑</button>
                <button type="button" onClick={() => pan(0, -0.2)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">↓</button>
                <button type="button" onClick={() => { setXMin(-6); setXMax(6); setYMin(-4); setYMax(4); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Reset</button>
              </div>
              <div className="flex gap-1.5">
                <button type="button" onClick={exportSvg} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">SVG</button>
                <button type="button" onClick={exportPng} className="px-2.5 py-1 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium">PNG</button>
              </div>
            </div>

            <svg
              ref={svgRef}
              viewBox={`0 0 ${W} ${H}`}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const rx = (e.clientX - rect.left) / rect.width;
                const ry = (e.clientY - rect.top) / rect.height;
                setCursorCoord({x: xMin + rx * (xMax - xMin), y: yMax - ry * (yMax - yMin)});
              }}
              onMouseLeave={() => setCursorCoord(null)}
              className="w-full h-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 cursor-crosshair"
            >
              {Array.from({length: 9}, (_, i) => {
                const x = ((i + 1) / 10) * W;
                const y = ((i + 1) / 10) * H;
                return (
                  <g key={i}>
                    <line x1={x} y1={0} x2={x} y2={H} stroke="#94a3b8" strokeOpacity="0.2" strokeWidth="1" />
                    <line x1={0} y1={y} x2={W} y2={y} stroke="#94a3b8" strokeOpacity="0.2" strokeWidth="1" />
                  </g>
                );
              })}
              {axisX >= 0 && axisX <= H && <line x1={0} y1={axisX} x2={W} y2={axisX} stroke="#64748b" strokeWidth="1.5" />}
              {axisY >= 0 && axisY <= W && <line x1={axisY} y1={0} x2={axisY} y2={H} stroke="#64748b" strokeWidth="1.5" />}
              {plottedSeries.map((s) =>
                s.sampled && s.sampled.ok ? (
                  <path key={s.id} d={buildPath(s.sampled.points)} fill="none" stroke={s.color} strokeWidth="2.2" />
                ) : null
              )}
              {manualPts.map((pt, idx) => (
                <circle key={idx} cx={toSvgX(pt.x)} cy={toSvgY(pt.y)} r="4" fill="#f59e0b" stroke="#000" strokeWidth="1" />
              ))}
              <text x={W - 10} y={axisX >= 18 && axisX <= H - 14 ? axisX - 6 : H - 10} textAnchor="end" fontSize="11" fontWeight="600" fill="#475569">{xLabel || 'x'}</text>
              <text x={axisY >= 14 && axisY <= W - 60 ? axisY + 6 : 10} y="16" textAnchor="start" fontSize="11" fontWeight="600" fill="#475569">{yLabel || 'y'}</text>
              <text x="6" y={H - 6} fontSize="10" fill="#64748b">{xMin}</text>
              <text x={W - 6} y={H - 6} textAnchor="end" fontSize="10" fill="#64748b">{xMax}</text>
            </svg>
            <div className="font-mono text-slate-500 flex justify-between">
              <span>Range X:[{xMin}, {xMax}] · Y:[{yMin}, {yMax}] · Points: {manualPts.length}</span>
              <span>{cursorCoord ? `Cursor: (${cursorCoord.x.toFixed(3)}, ${cursorCoord.y.toFixed(3)})` : 'Hover plot for coordinates'}</span>
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch08SciPartB(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b8-739': return <PressureForceAreaB8Tool {...props} />;
    case 'b8-740': return <WorkEnergyB8Tool {...props} />;
    case 'b8-741': return <KineticEnergyB8Tool {...props} />;
    case 'b8-742': return <PotentialEnergyB8Tool {...props} />;
    case 'b8-743': return <ProjectileMotionB8Tool {...props} />;
    case 'b8-744': return <NewtonSecondLawB8Tool {...props} />;
    case 'b8-745': return <MomentumB8Tool {...props} />;
    case 'b8-746': return <GearRatioB8Tool {...props} />;
    case 'b8-747': return <MechanicalAdvantageB8Tool {...props} />;
    case 'b8-748': return <BeamLoadReferenceB8Tool {...props} />;
    case 'b8-749': return <StressStrainB8Tool {...props} />;
    case 'b8-750': return <ScientificGraphPlotterB8Tool {...props} />;
    default: return null;
  }
}
