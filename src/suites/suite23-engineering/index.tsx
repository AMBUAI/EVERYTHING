import React, {useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {formatNumber, type ToolComponentProps} from '../../utils/toolHelpers';
import {calculateMolarMass} from '../suite16-education/elements';
import {renderBatch08SciPartA} from './batch08SciPartA';
import {renderBatch08SciPartB} from './batch08SciPartB';
import {renderBatch13LabPartA} from './batch13LabPartA';
import {renderBatch13LabPartB} from './batch13LabPartB';
import {renderBatch14MfgPartA} from './batch14MfgPartA';
import {renderBatch14MfgPartB} from './batch14MfgPartB';

const RESISTOR_COLORS = [
  {name: 'Black', hex: '#111827', digit: 0, mult: 1, tol: '—', ppm: '250 ppm/K'},
  {name: 'Brown', hex: '#78350f', digit: 1, mult: 10, tol: '±1%', ppm: '100 ppm/K'},
  {name: 'Red', hex: '#dc2626', digit: 2, mult: 100, tol: '±2%', ppm: '50 ppm/K'},
  {name: 'Orange', hex: '#ea580c', digit: 3, mult: 1000, tol: '—', ppm: '15 ppm/K'},
  {name: 'Yellow', hex: '#eab308', digit: 4, mult: 10000, tol: '—', ppm: '25 ppm/K'},
  {name: 'Green', hex: '#16a34a', digit: 5, mult: 100000, tol: '±0.5%', ppm: '20 ppm/K'},
  {name: 'Blue', hex: '#2563eb', digit: 6, mult: 1000000, tol: '±0.25%', ppm: '10 ppm/K'},
  {name: 'Violet', hex: '#7c3aed', digit: 7, mult: 10000000, tol: '±0.1%', ppm: '5 ppm/K'},
  {name: 'Grey', hex: '#64748b', digit: 8, mult: 1, tol: '±0.05%', ppm: '1 ppm/K'},
  {name: 'White', hex: '#f8fafc', digit: 9, mult: 1, tol: '—', ppm: '—'},
];

const TOL_BANDS = [
  {name: 'Gold (±5%)', hex: '#d97706', label: '±5%'},
  {name: 'Silver (±10%)', hex: '#cbd5e1', label: '±10%'},
  {name: 'Brown (±1%)', hex: '#78350f', label: '±1%'},
  {name: 'Red (±2%)', hex: '#dc2626', label: '±2%'},
  {name: 'Green (±0.5%)', hex: '#16a34a', label: '±0.5%'},
  {name: 'Blue (±0.25%)', hex: '#2563eb', label: '±0.25%'},
  {name: 'Violet (±0.1%)', hex: '#7c3aed', label: '±0.1%'},
];

const AWG_TABLE: Array<[number, number, number, string]> = [
  [10, 2.588, 3.277, '30 A (Power)'],
  [12, 2.053, 5.211, '20 A (Branch)'],
  [14, 1.628, 8.286, '15 A (Lighting)'],
  [16, 1.291, 13.17, '10 A (Cord)'],
  [18, 1.024, 20.95, '7 A (Signal/Low V)'],
  [20, 0.812, 33.31, '5 A (Hookup)'],
  [22, 0.644, 52.96, '3 A (Breadboard)'],
  [24, 0.511, 84.22, '2 A (Cat5/6/USB)'],
  [26, 0.405, 133.9, '1 A (Ribbon/PCB)'],
  [28, 0.321, 212.9, '0.6 A (Fine wire)'],
  [30, 0.255, 338.6, '0.3 A (Wire wrap)'],
];

const ElectronicsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [v, setV] = useState('12');
  const [r, setR] = useState('470');
  const [bandCount, setBandCount] = useState<4 | 5 | 6>(4);
  const [b1, setB1] = useState(4); // Yellow
  const [b2, setB2] = useState(7); // Violet
  const [b3, setB3] = useState(0); // Black (5/6 band 3rd digit)
  const [bm, setBm] = useState(1); // Multiplier Brown x10
  const [bt, setBt] = useState(0); // Tolerance Gold
  const [btcr, setBtcr] = useState(1); // Tempco Brown 100ppm
  const [indB1, setIndB1] = useState(1);
  const [indB2, setIndB2] = useState(0);
  const [indBm, setIndBm] = useState(1);
  const [vin, setVin] = useState('12');
  const [r1, setR1] = useState('10000');
  const [r2, setR2] = useState('4700');
  const [vsLed, setVsLed] = useState('5');
  const [vfLed, setVfLed] = useState('2.0');
  const [ifLedMa, setIfLedMa] = useState('20');

  const [capCode, setCapCode] = useState('104');
  const [batMah, setBatMah] = useState('3000');
  const [loadMa, setLoadMa] = useState('150');
  const [vp, setVp] = useState('230');
  const [npRatio, setNpRatio] = useState('10');
  const [nsRatio, setNsRatio] = useState('1');
  const [rSerA, setRSerA] = useState('1000');
  const [rSerB, setRSerB] = useState('2200');
  const [v3p, setV3p] = useState('400');
  const [i3p, setI3p] = useState('16');
  const [selectedAwg, setSelectedAwg] = useState(22);

  const currentA = Number(r) > 0 ? Number(v) / Number(r) : 0;
  const powerW = Number(v) * currentA;
  const sigDigits = bandCount === 4
    ? RESISTOR_COLORS[b1].digit * 10 + RESISTOR_COLORS[b2].digit
    : RESISTOR_COLORS[b1].digit * 100 + RESISTOR_COLORS[b2].digit * 10 + RESISTOR_COLORS[b3].digit;
  const resOhms = sigDigits * RESISTOR_COLORS[bm].mult;
  const indUh = (RESISTOR_COLORS[indB1].digit * 10 + RESISTOR_COLORS[indB2].digit) * RESISTOR_COLORS[indBm].mult;
  const vout = Number(r1) + Number(r2) > 0 ? Number(vin) * (Number(r2) / (Number(r1) + Number(r2))) : 0;
  const ledR = Number(ifLedMa) > 0 ? (Number(vsLed) - Number(vfLed)) / (Number(ifLedMa) / 1000) : 0;
  const capPf = /^\d{3}$/.test(capCode.trim()) ? Number(capCode.slice(0, 2)) * Math.pow(10, Number(capCode[2])) : NaN;
  const rA = Number(rSerA), rB = Number(rSerB);
  const rParallel = rA > 0 && rB > 0 ? (rA * rB) / (rA + rB) : 0;
  const batHrs = Number(loadMa) > 0 ? (Number(batMah) / Number(loadMa)) * 0.85 : 0;
  const vsTx = Number(npRatio) > 0 ? Number(vp) * (Number(nsRatio) / Number(npRatio)) : 0;
  const p3Phase = Math.sqrt(3) * Number(v3p) * Number(i3p) * 0.85;
  const awgInfo = AWG_TABLE.find(([g]) => g === selectedAwg) || AWG_TABLE[6];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Ohm&apos;s Law, Power &amp; Series/Parallel R</h3>
          <div className="grid grid-cols-2 gap-2">
            <label>Voltage V (V)<input type="number" value={v} onChange={(e) => setV(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Resistance R (Ω)<input type="number" value={r} onChange={(e) => setR(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Ra (Ω)<input type="number" value={rSerA} onChange={(e) => setRSerA(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Rb (Ω)<input type="number" value={rSerB} onChange={(e) => setRSerB(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-0.5">
            <div>I: <strong>{(currentA * 1000).toFixed(2)} mA</strong> · P: <strong>{powerW.toFixed(4)} W</strong></div>
            <div>Series: <strong>{(rA + rB).toFixed(1)} Ω</strong> · Parallel: <strong>{rParallel.toFixed(1)} Ω</strong></div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">4/5/6-Band Resistor, Inductor &amp; Cap EIA</h3>
            <div className="flex gap-1">
              {([4, 5, 6] as const).map((cnt) => (
                <button key={cnt} type="button" onClick={() => setBandCount(cnt)} className={`px-2 py-0.5 rounded border font-mono ${bandCount === cnt ? 'bg-blue-600 text-white border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>{cnt}-Band</button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2 py-1.5 px-3 rounded bg-amber-100 dark:bg-amber-900/30 w-fit">
            <span className="w-4 h-6 rounded-sm" style={{backgroundColor: RESISTOR_COLORS[b1].hex}} />
            <span className="w-4 h-6 rounded-sm" style={{backgroundColor: RESISTOR_COLORS[b2].hex}} />
            {bandCount >= 5 && <span className="w-4 h-6 rounded-sm" style={{backgroundColor: RESISTOR_COLORS[b3].hex}} />}
            <span className="w-4 h-6 rounded-sm" style={{backgroundColor: RESISTOR_COLORS[bm].hex}} />
            <span className="w-4 h-6 rounded-sm" style={{backgroundColor: TOL_BANDS[bt].hex}} />
            {bandCount === 6 && <span className="w-4 h-6 rounded-sm" style={{backgroundColor: RESISTOR_COLORS[btcr].hex}} />}
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            <select value={b1} onChange={(e) => setB1(Number(e.target.value))} className="h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{RESISTOR_COLORS.map((c, i) => <option key={c.name} value={i}>{c.name} ({c.digit})</option>)}</select>
            <select value={b2} onChange={(e) => setB2(Number(e.target.value))} className="h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{RESISTOR_COLORS.map((c, i) => <option key={c.name} value={i}>{c.name} ({c.digit})</option>)}</select>
            {bandCount >= 5 && <select value={b3} onChange={(e) => setB3(Number(e.target.value))} className="h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{RESISTOR_COLORS.map((c, i) => <option key={c.name} value={i}>{c.name} ({c.digit})</option>)}</select>}
            <select value={bm} onChange={(e) => setBm(Number(e.target.value))} className="h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{RESISTOR_COLORS.slice(0, 8).map((c, i) => <option key={c.name} value={i}>{c.name} (×{c.mult})</option>)}</select>
            <select value={bt} onChange={(e) => setBt(Number(e.target.value))} className="h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{TOL_BANDS.map((c, i) => <option key={c.name} value={i}>{c.name}</option>)}</select>
            {bandCount === 6 && <select value={btcr} onChange={(e) => setBtcr(Number(e.target.value))} className="h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{RESISTOR_COLORS.slice(0, 9).map((c, i) => <option key={c.name} value={i}>{c.name} ({c.ppm})</option>)}</select>}
          </div>
          <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono font-bold">
            {resOhms >= 1e6 ? `${resOhms / 1e6} MΩ` : resOhms >= 1000 ? `${resOhms / 1000} kΩ` : `${resOhms} Ω`} {TOL_BANDS[bt].label}{bandCount === 6 ? ` · ${RESISTOR_COLORS[btcr].ppm}` : ''}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
            <span>Inductor (µH):</span>
            <select value={indB1} onChange={(e) => setIndB1(Number(e.target.value))} className="h-7 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{RESISTOR_COLORS.map((c, i) => <option key={c.name} value={i}>{c.digit} {c.name}</option>)}</select>
            <select value={indB2} onChange={(e) => setIndB2(Number(e.target.value))} className="h-7 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{RESISTOR_COLORS.map((c, i) => <option key={c.name} value={i}>{c.digit} {c.name}</option>)}</select>
            <select value={indBm} onChange={(e) => setIndBm(Number(e.target.value))} className="h-7 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{RESISTOR_COLORS.slice(0, 5).map((c, i) => <option key={c.name} value={i}>×{c.mult}</option>)}</select>
            <strong className="font-mono">{indUh >= 1000 ? `${indUh / 1000} mH` : `${indUh} µH`}</strong>
          </div>
          <div className="flex items-center gap-2">
            <span>Cap EIA:</span>
            <input value={capCode} onChange={(e) => setCapCode(e.target.value)} className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <span className="font-mono">{Number.isFinite(capPf) ? `${capPf} pF = ${(capPf / 1000).toFixed(3)} nF` : '3 digits (e.g. 104)'}</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Voltage Divider &amp; Transformer</h3>
          <div className="grid grid-cols-3 gap-2">
            <label>Vin<input type="number" value={vin} onChange={(e) => setVin(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>R1 (Ω)<input type="number" value={r1} onChange={(e) => setR1(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>R2 (Ω)<input type="number" value={r2} onChange={(e) => setR2(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono">Vout = <strong>{vout.toFixed(3)} V</strong></div>
          <div className="grid grid-cols-3 gap-2 pt-1">
            <label>Vp (V)<input type="number" value={vp} onChange={(e) => setVp(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Np<input type="number" value={npRatio} onChange={(e) => setNpRatio(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Ns<input type="number" value={nsRatio} onChange={(e) => setNsRatio(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="font-mono">Transformer Vs = <strong>{vsTx.toFixed(2)} V</strong></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">LED Sizer, Battery Runtime, 3-Phase &amp; Interactive AWG</h3>
          <div className="grid grid-cols-3 gap-2">
            <label>Supply (V)<input type="number" value={vsLed} onChange={(e) => setVsLed(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>LED Vf (V)<input type="number" step="0.1" value={vfLed} onChange={(e) => setVfLed(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>If (mA)<input type="number" value={ifLedMa} onChange={(e) => setIfLedMa(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            <label>Bat mAh<input type="number" value={batMah} onChange={(e) => setBatMah(e.target.value)} className="w-full h-8 px-1 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Load mA<input type="number" value={loadMa} onChange={(e) => setLoadMa(e.target.value)} className="w-full h-8 px-1 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>3Φ V<input type="number" value={v3p} onChange={(e) => setV3p(e.target.value)} className="w-full h-8 px-1 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>3Φ A<input type="number" value={i3p} onChange={(e) => setI3p(e.target.value)} className="w-full h-8 px-1 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-0.5 text-[11px]">
            <div>LED R: <strong>{Math.max(0, ledR).toFixed(1)} Ω</strong> · Battery (~85%): <strong>{batHrs.toFixed(1)} hrs</strong></div>
            <div>3-Phase Power (PF 0.85): <strong>{(p3Phase / 1000).toFixed(2)} kW</strong></div>
            <div className="flex items-center gap-2 pt-1">
              <span>AWG Lookup:</span>
              <select value={selectedAwg} onChange={(e) => setSelectedAwg(Number(e.target.value))} className="h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                {AWG_TABLE.map(([g]) => <option key={g} value={g}>AWG {g}</option>)}
              </select>
              <span>Ø {awgInfo[1]} mm · {awgInfo[2]} Ω/km · {awgInfo[3]}</span>
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const MechanicalTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [t1, setT1] = useState('16');
  const [t2, setT2] = useState('48');
  const [rpm1, setRpm1] = useState('1800');
  const [powerW, setPowerW] = useState('1500');
  const [rho, setRho] = useState('1000');
  const [vel, setVel] = useState('2.5');
  const [diam, setDiam] = useState('0.05');
  const [visc, setVisc] = useState('0.001');

  const [hydBar, setHydBar] = useState('150');
  const [pistonMm, setPistonMm] = useState('50');
  const [springK, setSpringK] = useState('2500');
  const [springXmm, setSpringXmm] = useState('40');
  const [headM, setHeadM] = useState('10');
  const [beamMode, setBeamMode] = useState<'simply' | 'cantilever'>('simply');
  const [beamLoadN, setBeamLoadN] = useState('1000');
  const [beamSpanM, setBeamSpanM] = useState('2');
  const [beamE_Gpa, setBeamE_Gpa] = useState('200'); // Steel ~200 GPa
  const [beamI_cm4, setBeamI_cm4] = useState('150'); // Second moment of area
  const [wheelDiaMm, setWheelDiaMm] = useState('200');

  const ratio = Number(t1) > 0 ? Number(t2) / Number(t1) : 1;
  const rpmOut = ratio > 0 ? Number(rpm1) / ratio : 0;
  const omega = (2 * Math.PI * rpmOut) / 60;
  const torqueNm = omega > 0 ? Number(powerW) / omega : 0;
  const linearMs = (Math.PI * (Number(wheelDiaMm) / 1000) * rpmOut) / 60;
  const reynolds = Number(visc) > 0 ? (Number(rho) * Number(vel) * Number(diam)) / Number(visc) : 0;
  const hydAreaM2 = Math.PI * Math.pow(Number(pistonMm) / 2000, 2);
  const hydForceN = Number(hydBar) * 1e5 * hydAreaM2;
  const springF = Number(springK) * (Number(springXmm) / 1000);
  const headKpa = (Number(rho) * 9.80665 * Number(headM)) / 1000;
  const E_Pa = Number(beamE_Gpa) * 1e9;
  const I_m4 = Number(beamI_cm4) * 1e-8;
  const denom = (beamMode === 'simply' ? 48 : 3) * E_Pa * I_m4;
  const beamDeflectMm = denom > 0 ? ((Number(beamLoadN) * Math.pow(Number(beamSpanM), 3)) / denom) * 1000 : 0;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Gear Ratio, RPM, Torque &amp; Linear Speed</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <label>Driver Teeth<input type="number" value={t1} onChange={(e) => setT1(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Driven Teeth<input type="number" value={t2} onChange={(e) => setT2(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Input RPM<input type="number" value={rpm1} onChange={(e) => setRpm1(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Shaft Power (W)<input type="number" value={powerW} onChange={(e) => setPowerW(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Pulley/Wheel Ø mm<input type="number" value={wheelDiaMm} onChange={(e) => setWheelDiaMm(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">
            MA Ratio: <strong>{ratio.toFixed(2)}:1</strong> · Output: <strong>{rpmOut.toFixed(1)} RPM</strong> · Torque: <strong>{torqueNm.toFixed(2)} N·m</strong> · Linear: <strong>{linearMs.toFixed(2)} m/s</strong> ({(linearMs * 3.6).toFixed(1)} km/h)
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Pipe Reynolds Number &amp; Fluid Head</h3>
          <div className="grid grid-cols-2 gap-2">
            <label>Density ρ (kg/m³)<input type="number" value={rho} onChange={(e) => setRho(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Velocity v (m/s)<input type="number" value={vel} onChange={(e) => setVel(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Diameter D (m)<input type="number" step="0.01" value={diam} onChange={(e) => setDiam(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Head Height h (m)<input type="number" value={headM} onChange={(e) => setHeadM(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">Re = <strong>{Math.round(reynolds).toLocaleString()}</strong> ({reynolds < 2300 ? 'Laminar' : reynolds <= 4000 ? 'Transitional' : 'Turbulent'}) · Head P = <strong>{headKpa.toFixed(2)} kPa</strong></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Hydraulic Cylinder &amp; Hooke&apos;s Spring</h3>
          <div className="grid grid-cols-2 gap-2">
            <label>Pressure (bar)<input type="number" value={hydBar} onChange={(e) => setHydBar(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Bore Dia (mm)<input type="number" value={pistonMm} onChange={(e) => setPistonMm(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Spring Rate k (N/m)<input type="number" value={springK} onChange={(e) => setSpringK(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Deflection x (mm)<input type="number" value={springXmm} onChange={(e) => setSpringXmm(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">Hydraulic: <strong>{(hydForceN / 1000).toFixed(2)} kN</strong> · Spring: <strong>{springF.toFixed(1)} N</strong> ({(0.5 * springF * (Number(springXmm) / 1000)).toFixed(3)} J)</div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">Euler-Bernoulli Beam Deflection</h3>
            <select value={beamMode} onChange={(e) => setBeamMode(e.target.value as 'simply' | 'cantilever')} className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="simply">Simply Supported (FL³/48EI)</option>
              <option value="cantilever">Cantilever End Load (FL³/3EI)</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label>Point Load F (N)<input type="number" value={beamLoadN} onChange={(e) => setBeamLoadN(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Span L (m)<input type="number" step="0.1" value={beamSpanM} onChange={(e) => setBeamSpanM(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Modulus E (GPa)<input type="number" value={beamE_Gpa} onChange={(e) => setBeamE_Gpa(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Moment I (cm⁴)<input type="number" value={beamI_cm4} onChange={(e) => setBeamI_cm4(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">Max Deflection δ = <strong>{beamDeflectMm.toFixed(3)} mm</strong></div>
        </div>
        <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-slate-600 dark:text-slate-400">
          <strong>Assumptions &amp; Limitations:</strong> Gear/shaft torque neglects frictional mesh losses; Reynolds &amp; hydrostatic head assume Newtonian, steady, incompressible flow; Euler-Bernoulli beam equations assume small elastic deflections, uniform cross-section, and negligible shear deformation.
        </div>
      </div>
    </ToolShell>
  );
};

const ThermoChemTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [pKpa, setPKpa] = useState('101.325');
  const [vL, setVL] = useState('22.414');
  const [tC, setTC] = useState('0');
  const [massG, setMassG] = useState('1000');
  const [cp, setCp] = useState('4.184');
  const [dT, setDT] = useState('25');
  const [chem, setChem] = useState('Na2CO3');

  const [kCond, setKCond] = useState('205'); // Aluminum W/mK
  const [areaM2, setAreaM2] = useState('0.04');
  const [thickM] = useState('0.01');
  const [alphaExp] = useState('12e-6');
  const [len0M, setLen0M] = useState('10');

  const [reactA, setReactA] = useState('H2');
  const [massA, setMassA] = useState('10');
  const [coeffA, setCoeffA] = useState('2');
  const [reactB, setReactB] = useState('O2');
  const [massB, setMassB] = useState('64');
  const [coeffB, setCoeffB] = useState('1');
  const [prodC, setProdC] = useState('H2O');
  const [coeffC, setCoeffC] = useState('2');

  const nMoles = (Number(pKpa) * Number(vL)) / (8.3144626 * (Number(tC) + 273.15));
  const qHeat = Number(massG) * Number(cp) * Number(dT);
  const condWatts = Number(thickM) > 0 ? (Number(kCond) * Number(areaM2) * Number(dT)) / Number(thickM) : 0;
  const deltaLmm = Number(alphaExp) * Number(len0M) * Number(dT) * 1000;
  const molar = useMemo(() => {
    try { return calculateMolarMass(chem).total.toFixed(4); } catch { return 'Invalid'; }
  }, [chem]);

  const stoich = useMemo(() => {
    try {
      const mwA = calculateMolarMass(reactA).total;
      const mwB = calculateMolarMass(reactB).total;
      const mwC = calculateMolarMass(prodC).total;
      const molA = Number(massA) / mwA;
      const molB = Number(massB) / mwB;
      const rxnA = molA / Math.max(0.0001, Number(coeffA));
      const rxnB = molB / Math.max(0.0001, Number(coeffB));
      const limiting = rxnA <= rxnB ? reactA : reactB;
      const rxnExt = Math.min(rxnA, rxnB);
      const prodMoles = rxnExt * Number(coeffC);
      const yieldG = prodMoles * mwC;
      return {ok: true as const, molA, molB, limiting, prodMoles, yieldG};
    } catch {
      return {ok: false as const};
    }
  }, [reactA, massA, coeffA, reactB, massB, coeffB, prodC, coeffC]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Ideal Gas Law (PV = nRT) &amp; Molar Mass</h3>
          <div className="grid grid-cols-3 gap-2">
            <label>P (kPa)<input type="number" value={pKpa} onChange={(e) => setPKpa(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>V (L)<input type="number" value={vL} onChange={(e) => setVL(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>T (°C)<input type="number" value={tC} onChange={(e) => setTC(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono">Moles n = <strong>{formatNumber(nMoles, 5)} mol</strong></div>
          <div className="flex items-center gap-2">
            <span>Formula:</span>
            <input value={chem} onChange={(e) => setChem(e.target.value)} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <strong className="font-mono">{molar} g/mol</strong>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Specific Heat (Q = mcΔT), Conduction &amp; Expansion</h3>
          <div className="grid grid-cols-3 gap-2">
            <label>Mass (g)<input type="number" value={massG} onChange={(e) => setMassG(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>c (J/g·K)<input type="number" step="0.001" value={cp} onChange={(e) => setCp(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>ΔT (K)<input type="number" value={dT} onChange={(e) => setDT(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>k (W/mK)<input type="number" value={kCond} onChange={(e) => setKCond(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Area (m²)<input type="number" step="0.01" value={areaM2} onChange={(e) => setAreaM2(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>L₀ (m)<input type="number" value={len0M} onChange={(e) => setLen0M(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-0.5">
            <div>Q = <strong>{(qHeat / 1000).toFixed(3)} kJ</strong> · Conduction = <strong>{formatNumber(condWatts, 5)} W</strong></div>
            <div>Linear ΔL (α={alphaExp}): <strong>{deltaLmm.toFixed(3)} mm</strong></div>
          </div>
        </div>

        <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Stoichiometry: Limiting Reactant &amp; Theoretical Yield</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <label>Reactant A (Coeff {coeffA})
              <div className="flex gap-1 mt-1">
                <input value={coeffA} onChange={(e) => setCoeffA(e.target.value)} className="w-12 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input value={reactA} onChange={(e) => setReactA(e.target.value)} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </div>
            </label>
            <label>Mass A (g)<input type="number" value={massA} onChange={(e) => setMassA(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Reactant B (Coeff {coeffB})
              <div className="flex gap-1 mt-1">
                <input value={coeffB} onChange={(e) => setCoeffB(e.target.value)} className="w-12 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input value={reactB} onChange={(e) => setReactB(e.target.value)} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </div>
            </label>
            <label>Mass B (g)<input type="number" value={massB} onChange={(e) => setMassB(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span>Product C:</span>
            <input value={coeffC} onChange={(e) => setCoeffC(e.target.value)} className="w-12 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={prodC} onChange={(e) => setProdC(e.target.value)} className="w-28 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            {stoich.ok ? (
              <span className="font-mono">
                {reactA}: <strong>{stoich.molA.toFixed(3)} mol</strong> · {reactB}: <strong>{stoich.molB.toFixed(3)} mol</strong> · Limiting: <strong>{stoich.limiting}</strong> · Theoretical Yield ({prodC}): <strong>{stoich.yieldG.toFixed(2)} g</strong> ({stoich.prodMoles.toFixed(3)} mol)
              </span>
            ) : <span className="text-rose-600">Enter valid chemical formulas (e.g. H2, O2, H2O, Na2CO3)</span>}
          </div>
        </div>
        <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-slate-600 dark:text-slate-400">
          <strong>Assumptions &amp; Limitations:</strong> Ideal gas assumes compressibility factor Z ≈ 1 (low pressure / non-cryogenic); Q = mcΔT assumes constant specific heat without phase changes; stoichiometry assumes complete 100% theoretical conversion with balanced integer coefficients.
        </div>
      </div>
    </ToolShell>
  );
};

const GDT_SYMBOLS: Array<[string, string, string]> = [
  ['⌖', 'Position', 'True position zone relative to datums'],
  ['⊥', 'Perpendicularity', '90° orientation relative to datum'],
  ['∥', 'Parallelism', 'Equidistant orientation to datum'],
  ['∠', 'Angularity', 'Specified angle relative to datum'],
  ['⌒', 'Profile of a Line/Surface', '3D/2D contour tolerance envelope'],
  ['○', 'Circularity (Roundness)', 'Cross-section radial tolerance'],
  ['⌭', 'Cylindricity', 'Full cylindrical surface tolerance'],
  ['⏤', 'Straightness', 'Line element or axis straightness'],
  ['⏥', 'Flatness', 'Surface coplanar tolerance zone'],
  ['◎', 'Concentricity', 'Coaxial median point tolerance'],
  ['↗', 'Circular Runout', 'Single-plane rotational variation'],
  ['⌰', 'Total Runout', 'Full-surface rotational variation'],
];

const OpticsMfgTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [fLen, setFLen] = useState('50');
  const [doDist, setDoDist] = useState('200');
  const [p1, setP1] = useState('1');
  const [p2, setP2] = useState('100');
  const [nom] = useState('25.00');
  const [tol] = useState('0.15');
  const [freqMhz, setFreqMhz] = useState('100');
  const [auDist, setAuDist] = useState('5.2');
  const [scaleN, setScaleN] = useState('50');
  const [drawMm, setDrawMm] = useState('42');
  const [stackInput, setStackInput] = useState('25.00 ± 0.15\n12.50 ± 0.10\n8.00 ± 0.05');

  const di = Number(doDist) !== Number(fLen) ? 1 / (1 / Number(fLen) - 1 / Number(doDist)) : Infinity;
  const mag = Number(doDist) > 0 ? -di / Number(doDist) : 0;
  const dbGain = Number(p1) > 0 && Number(p2) > 0 ? 10 * Math.log10(Number(p2) / Number(p1)) : 0;
  const lambdaM = Number(freqMhz) > 0 ? 299792458 / (Number(freqMhz) * 1e6) : 0;
  const keplerYrs = Math.pow(Math.max(0, Number(auDist)), 1.5);
  const lyDist = Number(auDist) / 63241.077;

  const stackSummary = useMemo(() => {
    const dims = stackInput.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
      const m = l.match(/^(-?\d+(?:\.\d+)?)\s*(?:\+\/-|±)\s*(\d+(?:\.\d+)?)$/);
      return m ? {nom: Number(m[1]), tol: Number(m[2])} : null;
    }).filter((x): x is {nom: number; tol: number} => x !== null);
    const totalNom = dims.reduce((s, d) => s + d.nom, 0);
    const worstCase = dims.reduce((s, d) => s + d.tol, 0);
    const rss = Math.sqrt(dims.reduce((s, d) => s + d.tol * d.tol, 0));
    return {count: dims.length, totalNom, worstCase, rss};
  }, [stackInput]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Thin Lens &amp; Wavelength (λ = c/f)</h3>
          <div className="grid grid-cols-3 gap-2">
            <label>Focal f (mm)<input type="number" value={fLen} onChange={(e) => setFLen(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Object d₀ (mm)<input type="number" value={doDist} onChange={(e) => setDoDist(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>RF Freq (MHz)<input type="number" value={freqMhz} onChange={(e) => setFreqMhz(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">Image dᵢ = <strong>{formatNumber(di, 5)} mm</strong> · M = <strong>{mag.toFixed(3)}×</strong> · λ = <strong>{lambdaM.toFixed(3)} m</strong></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Decibels, Kepler Period &amp; Drawing Scale</h3>
          <div className="grid grid-cols-4 gap-2">
            <label>P₁ (W)<input type="number" value={p1} onChange={(e) => setP1(e.target.value)} className="w-full h-8 px-1 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>P₂ (W)<input type="number" value={p2} onChange={(e) => setP2(e.target.value)} className="w-full h-8 px-1 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Orbit AU<input type="number" step="0.1" value={auDist} onChange={(e) => setAuDist(e.target.value)} className="w-full h-8 px-1 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Scale 1:N<input type="number" value={scaleN} onChange={(e) => setScaleN(e.target.value)} className="w-full h-8 px-1 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-0.5">
            <div>Gain: <strong>{dbGain.toFixed(2)} dB</strong> · Orbital T: <strong>{keplerYrs.toFixed(2)} yr</strong> ({lyDist.toExponential(2)} ly)</div>
            <div className="flex items-center gap-2">
              <span>Draw mm:</span>
              <input type="number" value={drawMm} onChange={(e) => setDrawMm(e.target.value)} className="w-14 h-6 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
              <span>Actual = <strong>{(Number(drawMm) * Number(scaleN) / 1000).toFixed(3)} m</strong> · Single: {(Number(nom) - Number(tol)).toFixed(2)}–{(Number(nom) + Number(tol)).toFixed(2)}</span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">1D Tolerance Stack Calculator (Worst-Case &amp; RSS)</h3>
          <textarea value={stackInput} onChange={(e) => setStackInput(e.target.value)} rows={4} placeholder="Format: nominal ± tolerance (one per line)" className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-0.5">
            <div>Dimensions: <strong>{stackSummary.count}</strong> · Nominal Sum: <strong>{stackSummary.totalNom.toFixed(3)} mm</strong></div>
            <div>Worst-Case: <strong>±{stackSummary.worstCase.toFixed(3)} mm</strong> · RSS (Statistical): <strong>±{stackSummary.rss.toFixed(3)} mm</strong></div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">GD&amp;T Geometric Characteristic Reference (ASME Y14.5)</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto font-mono">
            {GDT_SYMBOLS.map(([sym, name, desc]) => (
              <div key={name} className="p-1.5 rounded bg-slate-50 dark:bg-slate-950 flex items-start gap-2">
                <span className="text-base font-bold leading-none">{sym}</span>
                <div><div className="font-sans font-semibold">{name}</div><div className="text-[10px] text-slate-500 font-sans">{desc}</div></div>
              </div>
            ))}
          </div>
        </div>
        <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-slate-600 dark:text-slate-400">
          <strong>Assumptions &amp; Limitations:</strong> Thin-lens formula uses the paraxial small-angle approximation in air/vacuum without spherical or chromatic aberration; RSS statistical stackup assumes independent normally distributed (±3σ) tolerances; Kepler period assumes negligible secondary mass.
        </div>
      </div>
    </ToolShell>
  );
};

export default function Suite23Engineering(props: ToolComponentProps) {
  const b8A = renderBatch08SciPartA(props);
  if (b8A) return b8A;
  const b8B = renderBatch08SciPartB(props);
  if (b8B) return b8B;
  const b13 = renderBatch13LabPartA(props) ?? renderBatch13LabPartB(props);
  if (b13) return b13;
  const b14 = renderBatch14MfgPartA(props) ?? renderBatch14MfgPartB(props);
  if (b14) return b14;
  switch (props.tool.componentKey) {
    case 's23-electronics': return <ElectronicsTool {...props} />;
    case 's23-mechanical': return <MechanicalTool {...props} />;
    case 's23-thermochem': return <ThermoChemTool {...props} />;
    case 's23-optics': return <OpticsMfgTool {...props} />;
    default: return <ElectronicsTool {...props} />;
  }
}
