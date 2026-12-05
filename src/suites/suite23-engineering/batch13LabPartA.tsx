import React, {useMemo, useState} from 'react';
import {AlertCircle, AlertTriangle, CheckCircle2, Download} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {buildCsv} from '../suite17-health/batch12PetEngines';
import {
  AVOGADRO,
  SI_PREFIXES,
  analyzeSigFigs,
  balanceChemicalEquation,
  calculateExperimentalError,
  computeCombinedUncertainty,
  computeStoichiometryFromBalanced,
  concToM,
  convertSiPrefix,
  gToMass,
  lToVol,
  mToConc,
  massToG,
  parseHydrateFormula,
  propagateBinaryUncertainty,
  propagatePowerUncertainty,
  roundToSigFigs,
  sigFigArithmetic,
  solveDilutionC1V1,
  solvePhPoh,
  volToL,
  type ConcUnit,
  type MassUnit,
  type VolUnit,
} from './batch13LabEngines';

// ============================================================================
// 1276. SCIENTIFIC SIGNIFICANT FIGURES CALCULATOR
// ============================================================================
const SigFigsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [valStr, setValStr] = useState('0.00450');
  const [roundSf, setRoundSf] = useState(2);
  const [opA, setOpA] = useState('12.34');
  const [op, setOp] = useState<'+' | '-' | '*' | '/'>('*');
  const [opB, setOpB] = useState('2.1');

  const analysis = useMemo(() => analyzeSigFigs(valStr), [valStr]);
  const arith = useMemo(() => sigFigArithmetic(opA, op, opB), [opA, op, opB]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="font-bold text-sm">Significant Figure Counter &amp; Rounder</h3>
            <div className="grid grid-cols-3 gap-2">
              <label className="col-span-2">Measurement Input
                <input value={valStr} onChange={(e) => setValStr(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </label>
              <label>Round to SF
                <input type="number" min={1} max={15} value={roundSf} onChange={(e) => setRoundSf(Math.max(1, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </label>
            </div>
            {!analysis.ok ? (
              <div className="text-rose-600">{analysis.error}</div>
            ) : (
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 space-y-1.5 font-mono">
                <div className="grid grid-cols-2 gap-2">
                  <div>Sig Figs: <strong className="text-blue-600 text-base">{analysis.sigFigs}</strong></div>
                  <div>Decimal Places: <strong>{analysis.decimalPlaces}</strong></div>
                  <div>Rounded ({roundSf} SF): <strong>{roundToSigFigs(analysis.numericValue, roundSf)}</strong></div>
                  <div>Sci Notation: <strong>{analysis.scientific}</strong></div>
                </div>
                <ul className="font-sans text-[11px] text-slate-600 dark:text-slate-400 pt-1 border-t border-slate-200 dark:border-slate-800 space-y-0.5">
                  {analysis.explanation.map((ex, i) => <li key={i}>• {ex}</li>)}
                </ul>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="font-bold text-sm">Sig-Fig Arithmetic</h3>
            <div className="grid grid-cols-5 gap-2">
              <input value={opA} onChange={(e) => setOpA(e.target.value)} className="col-span-2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <select value={op} onChange={(e) => setOp(e.target.value as '+' | '-' | '*' | '/')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-center">
                <option value="+">+</option>
                <option value="-">−</option>
                <option value="*">×</option>
                <option value="/">÷</option>
              </select>
              <input value={opB} onChange={(e) => setOpB(e.target.value)} className="col-span-2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
            {!arith.ok ? (
              <div className="text-rose-600">{arith.error}</div>
            ) : (
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
                <div>Exact Unrounded: <strong>{arith.exact}</strong></div>
                <div>Reported Result: <strong className="text-blue-600 text-base">{arith.rounded}</strong> ({arith.scientific})</div>
                <div className="font-sans text-[11px] text-slate-500 pt-1">{arith.ruleApplied}</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1277. MEASUREMENT UNCERTAINTY CALCULATOR
// ============================================================================
const MeasurementUncertaintyTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [a, setA] = useState('25.4');
  const [ua, setUa] = useState('0.2');
  const [op, setOp] = useState<'+' | '-' | '*' | '/'>('*');
  const [b, setB] = useState('4.10');
  const [ub, setUb] = useState('0.05');
  const [powX, setPowX] = useState('3.50');
  const [powUx, setPowUx] = useState('0.04');
  const [powN, setPowN] = useState('2');
  const [trialsStr, setTrialsStr] = useState('10.12, 10.15, 10.09, 10.14, 10.11');
  const [resStep, setResStep] = useState('0.01');
  const [specTol, setSpecTol] = useState('0.05');

  const bin = useMemo(() => propagateBinaryUncertainty({a: Number(a), ua: Number(ua), b: Number(b), ub: Number(ub), op}), [a, ua, b, ub, op]);
  const pwr = useMemo(() => propagatePowerUncertainty(Number(powX), Number(powUx), Number(powN)), [powX, powUx, powN]);
  const trials = useMemo(() => trialsStr.split(/[\s,;]+/).map(Number).filter((n) => Number.isFinite(n)), [trialsStr]);
  const comb = useMemo(() => computeCombinedUncertainty(trials, Number(resStep), Number(specTol)), [trials, resStep, specTol]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-slate-600 dark:text-slate-400">
          Assumes uncorrelated, independent standard uncertainties using root-sum-of-squares (GUM linear first-order propagation). Rectangular Type B bounds are divided by √12 (digital resolution) and √3 (tolerance).
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="font-bold text-sm">Binary Propagation (A ± ΔA) op (B ± ΔB)</h3>
            <div className="grid grid-cols-5 gap-2">
              <label>A<input type="number" value={a} onChange={(e) => setA(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>±ΔA<input type="number" min={0} value={ua} onChange={(e) => setUa(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Op<select value={op} onChange={(e) => setOp(e.target.value as '+' | '-' | '*' | '/')} className="w-full h-8 px-1 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"><option value="+">+</option><option value="-">−</option><option value="*">×</option><option value="/">÷</option></select></label>
              <label>B<input type="number" value={b} onChange={(e) => setB(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>±ΔB<input type="number" min={0} value={ub} onChange={(e) => setUb(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            {!bin.ok ? <div className="text-rose-600">{bin.error}</div> : (
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
                <div>Quadrature: <strong className="text-blue-600">{bin.result.toPrecision(5)} ± {bin.absUncertainty.toPrecision(4)}</strong></div>
                <div>Relative: <strong>{(bin.relUncertainty * 100).toFixed(3)}%</strong> · Worst-case sum bound: <strong>±{bin.worstCaseAbs.toPrecision(4)}</strong></div>
              </div>
            )}

            <h3 className="font-bold text-sm pt-2 border-t border-slate-200 dark:border-slate-800">Power Law (x ± Δx)ⁿ</h3>
            <div className="grid grid-cols-3 gap-2">
              <label>x<input type="number" value={powX} onChange={(e) => setPowX(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>±Δx<input type="number" min={0} value={powUx} onChange={(e) => setPowUx(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Power n<input type="number" value={powN} onChange={(e) => setPowN(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            {pwr.ok && <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono">z = <strong>{pwr.result.toPrecision(5)} ± {pwr.absUncertainty.toPrecision(4)}</strong> ({pwr.pctUncertainty.toFixed(3)}%)</div>}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="font-bold text-sm">Combined Type A (Replicates) + Type B (Instrument)</h3>
            <label className="block">Repeated Observations (comma/space separated)
              <textarea value={trialsStr} onChange={(e) => setTrialsStr(e.target.value)} rows={2} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label>Resolution Step (d)<input type="number" min={0} step="0.001" value={resStep} onChange={(e) => setResStep(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Instrument Tolerance (±a)<input type="number" min={0} step="0.001" value={specTol} onChange={(e) => setSpecTol(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
              <div>Mean (n={comb.n}): <strong>{comb.mean.toPrecision(6)}</strong></div>
              <div>Type A (s/√n): <strong>{comb.uTypeA.toPrecision(4)}</strong> · Type B: <strong>{comb.uTypeB.toPrecision(4)}</strong></div>
              <div>Combined u_c: <strong>{comb.uCombined.toPrecision(4)}</strong> · Expanded U (k=2): <strong className="text-blue-600">±{comb.uExpandedK2.toPrecision(4)}</strong></div>
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1278. EXPERIMENTAL ERROR CALCULATOR
// ============================================================================
const ExperimentalErrorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [refVal, setRefVal] = useState('9.80665');
  const [obsStr, setObsStr] = useState('9.78, 9.83, 9.75, 9.81');
  const [trialA, setTrialA] = useState('14.2');
  const [trialB, setTrialB] = useState('14.9');

  const obs = useMemo(() => obsStr.split(/[\s,;]+/).map(Number).filter((n) => Number.isFinite(n)), [obsStr]);
  const res = useMemo(() => calculateExperimentalError(obs, Number(refVal)), [obs, refVal]);
  const pctDiff = (() => {
    const a = Number(trialA), b = Number(trialB);
    const denom = (Math.abs(a) + Math.abs(b)) / 2;
    return denom > 0 ? (Math.abs(a - b) / denom) * 100 : null;
  })();

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Measured vs Accepted Reference Value</h3>
            <label className="block">Accepted / Theoretical Value<input type="number" step="any" value={refVal} onChange={(e) => setRefVal(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="block">Measured Observations (comma/space separated)<textarea value={obsStr} onChange={(e) => setObsStr(e.target.value)} rows={2} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            {res.ok && (
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">
                Mean Measured: <strong>{res.meanMeasured.toPrecision(6)}</strong> · Mean % Error: <strong className="text-blue-600">{res.meanPctError !== null ? `${res.meanPctError.toFixed(4)}%` : 'Undefined (ref=0)'}</strong>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Two-Trial Percentage Difference</h3>
            <div className="grid grid-cols-2 gap-2">
              <label>Trial 1<input type="number" step="any" value={trialA} onChange={(e) => setTrialA(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Trial 2<input type="number" step="any" value={trialB} onChange={(e) => setTrialB(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">
              % Difference = |A − B| / ((|A| + |B|)/2) × 100 = <strong className="text-emerald-600">{pctDiff !== null ? `${pctDiff.toFixed(4)}%` : 'Undefined'}</strong>
            </div>
          </div>
        </div>

        {res.ok && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
            <table className="w-full text-left font-mono">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-1">Obs #</th><th>Measured</th><th>Signed Error</th><th>Abs Error</th><th>Relative</th><th>% Error</th></tr></thead>
              <tbody>
                {res.rows.map((r) => (
                  <tr key={r.idx} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="py-1">{r.idx}</td><td>{r.measured}</td><td>{r.signedError >= 0 ? `+${r.signedError.toPrecision(4)}` : r.signedError.toPrecision(4)}</td><td>{r.absError.toPrecision(4)}</td>
                    <td>{r.relError !== null ? r.relError.toPrecision(4) : '—'}</td><td className="font-bold text-blue-600">{r.pctError !== null ? `${r.pctError.toFixed(4)}%` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1280. SCIENTIFIC UNIT PREFIX CONVERTER
// ============================================================================
const SiPrefixConverterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [valStr, setValStr] = useState('250');
  const [baseUnit, setBaseUnit] = useState('m');
  const [fromExp, setFromExp] = useState(-9); // nano
  const [toExp, setToExp] = useState(-6); // micro

  const res = useMemo(() => convertSiPrefix(valStr, fromExp, toExp), [valStr, fromExp, toExp]);
  const fromSym = SI_PREFIXES.find((p) => p.exp === fromExp)?.symbol ?? '';
  const toSym = SI_PREFIXES.find((p) => p.exp === toExp)?.symbol ?? '';

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Value<input value={valStr} onChange={(e) => setValStr(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Scientific Base Unit
            <select value={baseUnit} onChange={(e) => setBaseUnit(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {['m', 'g', 'L', 's', 'mol', 'A', 'V', 'Hz', 'J', 'W', 'Pa', 'Ω', 'F'].map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
          </label>
          <label>From Prefix
            <select value={fromExp} onChange={(e) => setFromExp(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {SI_PREFIXES.map((p) => <option key={p.exp} value={p.exp}>{p.name} ({p.symbol || 'base'}) 10^{p.exp}</option>)}
            </select>
          </label>
          <label>To Prefix
            <select value={toExp} onChange={(e) => setToExp(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {SI_PREFIXES.map((p) => <option key={p.exp} value={p.exp}>{p.name} ({p.symbol || 'base'}) 10^{p.exp}</option>)}
            </select>
          </label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white p-5 font-mono">
          {!res.ok ? <span className="text-rose-400">{res.error}</span> : (
            <div className="space-y-1">
              <div className="text-slate-400">{valStr} {fromSym}{baseUnit} =</div>
              <div className="text-2xl font-bold text-emerald-400">{res.decimalStr} {toSym}{baseUnit}</div>
              <div className="text-slate-300">Scientific: {res.scientificStr} {toSym}{baseUnit} (Scale factor: 10^{res.factorExp})</div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 font-mono">
          {SI_PREFIXES.map((p) => {
            const conv = convertSiPrefix(valStr, fromExp, p.exp);
            return (
              <div key={p.exp} className={`p-2 rounded border ${p.exp === toExp ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'}`}>
                <div className="text-[10px] text-slate-500">{p.name} (10^{p.exp})</div>
                <div className="font-bold truncate">{conv.ok ? `${conv.decimalStr} ${p.symbol}${baseUnit}` : '—'}</div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1281. MOLAR MASS CALCULATOR
// ============================================================================
const MolarMassTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [formula, setFormula] = useState('CuSO4·5H2O');
  const parsed = useMemo(() => parseHydrateFormula(formula), [formula]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {['H2O', 'NaCl', 'C6H12O6', 'Ca(OH)2', 'CuSO4·5H2O', 'Fe(NH4)2(SO4)2·6H2O'].map((f) => (
              <button key={f} type="button" onClick={() => setFormula(f)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-mono hover:bg-slate-50 dark:hover:bg-slate-800">{f}</button>
            ))}
          </div>
          <label className="block font-semibold">Chemical Formula (supports parentheses &amp; hydrate dot · or .)
            <input value={formula} onChange={(e) => setFormula(e.target.value)} className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base" />
          </label>
          {!parsed.ok ? <div className="text-rose-600 font-medium">{parsed.error}</div> : (
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-slate-950 text-white font-mono flex justify-between items-center">
                <span>Molar Mass ({formula})</span>
                <strong className="text-2xl text-emerald-400">{parsed.molarMass.toFixed(4)} g/mol</strong>
              </div>
              <table className="w-full text-left font-mono">
                <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-1">Element</th><th>Atoms</th><th>Atomic Mass</th><th>Subtotal (g/mol)</th><th>Mass %</th></tr></thead>
                <tbody>
                  {parsed.breakdown.map((b) => (
                    <tr key={b.symbol} className="border-b border-slate-100 dark:border-slate-800/60">
                      <td className="py-1.5 font-sans"><strong>{b.symbol}</strong> ({b.name})</td>
                      <td>{b.count}</td><td>{b.atomicMass.toFixed(4)}</td><td>{b.subtotal.toFixed(4)}</td><td className="font-bold text-blue-600">{b.massPct.toFixed(2)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1282. MOLE & MASS CONVERTER
// ============================================================================
const MoleMassTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [formula, setFormula] = useState('NaOH');
  const [customMw, setCustomMw] = useState('');
  const [direction, setDirection] = useState<'massToMole' | 'moleToMass'>('massToMole');
  const [massVal, setMassVal] = useState('4.0');
  const [massUnit, setMassUnit] = useState<MassUnit>('g');
  const [moleVal, setMoleVal] = useState('0.1');
  const [moleScale, setMoleScale] = useState<'mol' | 'mmol' | 'µmol'>('mol');

  const parsedFormula = useMemo(() => parseHydrateFormula(formula), [formula]);
  const mw = customMw.trim() ? Number(customMw) : parsedFormula.ok ? parsedFormula.molarMass : 0;

  const result = useMemo(() => {
    if (!Number.isFinite(mw) || mw <= 0) return {ok: false as const, error: 'Provide a valid formula or positive molar mass.'};
    if (direction === 'massToMole') {
      const mv = Number(massVal);
      if (!Number.isFinite(mv) || mv < 0) return {ok: false as const, error: 'Mass must be ≥ 0.'};
      const g = massToG(mv, massUnit);
      const mol = g / mw;
      return {ok: true as const, grams: g, mol, particles: mol * AVOGADRO};
    }
    const nv = Number(moleVal);
    if (!Number.isFinite(nv) || nv < 0) return {ok: false as const, error: 'Moles must be ≥ 0.'};
    const mol = moleScale === 'mol' ? nv : moleScale === 'mmol' ? nv * 1e-3 : nv * 1e-6;
    const grams = mol * mw;
    return {ok: true as const, grams, mol, particles: mol * AVOGADRO};
  }, [mw, direction, massVal, massUnit, moleVal, moleScale]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Chemical Formula<input value={formula} onChange={(e) => setFormula(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Custom Molar Mass (g/mol override)<input type="number" step="any" value={customMw} onChange={(e) => setCustomMw(e.target.value)} placeholder={parsedFormula.ok ? parsedFormula.molarMass.toFixed(3) : 'g/mol'} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Direction
            <select value={direction} onChange={(e) => setDirection(e.target.value as 'massToMole' | 'moleToMass')} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="massToMole">Mass → Moles &amp; Particles</option>
              <option value="moleToMass">Moles → Mass &amp; Particles</option>
            </select>
          </label>
          {direction === 'massToMole' ? (
            <label className="sm:col-span-3">Sample Mass
              <div className="flex gap-2 mt-1">
                <input type="number" step="any" value={massVal} onChange={(e) => setMassVal(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <select value={massUnit} onChange={(e) => setMassUnit(e.target.value as MassUnit)} className="w-24 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>kg</option><option>g</option><option>mg</option><option>µg</option></select>
              </div>
            </label>
          ) : (
            <label className="sm:col-span-3">Amount of Substance
              <div className="flex gap-2 mt-1">
                <input type="number" step="any" value={moleVal} onChange={(e) => setMoleVal(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <select value={moleScale} onChange={(e) => setMoleScale(e.target.value as 'mol' | 'mmol' | 'µmol')} className="w-24 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>mol</option><option>mmol</option><option>µmol</option></select>
              </div>
            </label>
          )}
        </div>

        {!result.ok ? <div className="text-rose-600">{result.error}</div> : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Molar Mass</div><div className="text-lg font-bold mt-1">{mw.toFixed(4)} g/mol</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Mass</div><div className="text-lg font-bold text-blue-600 mt-1">{result.grams.toPrecision(5)} g</div><div className="text-[11px] text-slate-400">{(result.grams * 1000).toPrecision(4)} mg</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Moles</div><div className="text-lg font-bold text-emerald-600 mt-1">{result.mol.toPrecision(5)} mol</div><div className="text-[11px] text-slate-400">{(result.mol * 1000).toPrecision(4)} mmol</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Entities (N = n·Nₐ)</div><div className="text-lg font-bold mt-1">{result.particles.toExponential(4)}</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1283. MOLARITY CALCULATOR
// ============================================================================
const MolarityCalculatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [solveFor, setSolveFor] = useState<'M' | 'mass' | 'vol'>('M');
  const [formula, setFormula] = useState('NaCl');
  const [concVal, setConcVal] = useState('0.5');
  const [concUnit, setConcUnit] = useState<ConcUnit>('M');
  const [massVal, setMassVal] = useState('29.22');
  const [massUnit, setMassUnit] = useState<MassUnit>('g');
  const [volVal, setVolVal] = useState('1000');
  const [volUnit, setVolUnit] = useState<VolUnit>('mL');

  const parsed = useMemo(() => parseHydrateFormula(formula), [formula]);
  const mw = parsed.ok ? parsed.molarMass : 0;

  const solved = useMemo(() => {
    if (mw <= 0) return {ok: false as const, error: 'Enter a valid chemical formula.'};
    const M_val = concToM(Number(concVal), concUnit);
    const m_g = massToG(Number(massVal), massUnit);
    const V_L = volToL(Number(volVal), volUnit);
    if (solveFor === 'M') {
      if (V_L <= 0 || m_g < 0) return {ok: false as const, error: 'Volume must be > 0 and mass ≥ 0.'};
      const outM = (m_g / mw) / V_L;
      return {ok: true as const, label: 'Molarity', valueStr: `${mToConc(outM, concUnit).toPrecision(5)} ${concUnit}`, detail: `${outM.toPrecision(5)} mol/L (${(m_g / mw).toPrecision(5)} mol in ${V_L} L)`};
    }
    if (solveFor === 'mass') {
      if (M_val < 0 || V_L < 0) return {ok: false as const, error: 'Molarity and volume must be ≥ 0.'};
      const outG = M_val * V_L * mw;
      return {ok: true as const, label: 'Required Mass', valueStr: `${gToMass(outG, massUnit).toPrecision(5)} ${massUnit}`, detail: `${outG.toFixed(4)} g (${(M_val * V_L).toPrecision(5)} mol)`};
    }
    if (M_val <= 0 || m_g < 0) return {ok: false as const, error: 'Molarity must be > 0 and mass ≥ 0.'};
    const outL = (m_g / mw) / M_val;
    return {ok: true as const, label: 'Final Volume', valueStr: `${lToVol(outL, volUnit).toPrecision(5)} ${volUnit}`, detail: `${outL.toPrecision(5)} L`};
  }, [solveFor, mw, concVal, concUnit, massVal, massUnit, volVal, volUnit]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>Solve For
            <select value={solveFor} onChange={(e) => setSolveFor(e.target.value as 'M' | 'mass' | 'vol')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="M">Solve Molarity (M = m / (MW · V))</option>
              <option value="mass">Solve Solute Mass (m = M · V · MW)</option>
              <option value="vol">Solve Final Volume (V = m / (MW · M))</option>
            </select>
          </label>
          <label>Solute Formula (MW: {mw > 0 ? `${mw.toFixed(3)} g/mol` : 'Invalid'})
            <input value={formula} onChange={(e) => setFormula(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          {solveFor !== 'M' && (
            <label>Molarity<div className="flex gap-1 mt-1"><input type="number" step="any" value={concVal} onChange={(e) => setConcVal(e.target.value)} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><select value={concUnit} onChange={(e) => setConcUnit(e.target.value as ConcUnit)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>M</option><option>mM</option><option>µM</option></select></div></label>
          )}
          {solveFor !== 'mass' && (
            <label>Solute Mass<div className="flex gap-1 mt-1"><input type="number" step="any" value={massVal} onChange={(e) => setMassVal(e.target.value)} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><select value={massUnit} onChange={(e) => setMassUnit(e.target.value as MassUnit)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>g</option><option>mg</option><option>µg</option><option>kg</option></select></div></label>
          )}
          {solveFor !== 'vol' && (
            <label>Final Volume<div className="flex gap-1 mt-1"><input type="number" step="any" value={volVal} onChange={(e) => setVolVal(e.target.value)} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><select value={volUnit} onChange={(e) => setVolUnit(e.target.value as VolUnit)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>L</option><option>mL</option><option>µL</option></select></div></label>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white p-5 font-mono">
          {!solved.ok ? <span className="text-rose-400">{solved.error}</span> : (
            <div>
              <div className="text-slate-400">{solved.label}</div>
              <div className="text-3xl font-bold text-emerald-400 mt-1">{solved.valueStr}</div>
              <div className="text-slate-300 mt-1">{solved.detail}</div>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1284. DILUTION CALCULATOR (C1V1 = C2V2)
// ============================================================================
const DilutionCalculatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [solveFor, setSolveFor] = useState<'v1' | 'c2' | 'v2' | 'c1'>('v1');
  const [c1, setC1] = useState('5');
  const [c1Unit, setC1Unit] = useState<ConcUnit>('M');
  const [v1, setV1] = useState('10');
  const [v1Unit, setV1Unit] = useState<VolUnit>('mL');
  const [c2, setC2] = useState('100');
  const [c2Unit, setC2Unit] = useState<ConcUnit>('mM');
  const [v2, setV2] = useState('250');
  const [v2Unit, setV2Unit] = useState<VolUnit>('mL');

  const res = useMemo(() => solveDilutionC1V1({
    solveFor,
    c1: Number(c1), c1Unit, v1: Number(v1), v1Unit, c2: Number(c2), c2Unit, v2: Number(v2), v2Unit,
  }), [solveFor, c1, c1Unit, v1, v1Unit, c2, c2Unit, v2, v2Unit]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <label className="block font-semibold">Solve Missing Variable (C₁V₁ = C₂V₂)
            <select value={solveFor} onChange={(e) => setSolveFor(e.target.value as 'v1' | 'c2' | 'v2' | 'c1')} className="w-full sm:w-80 h-9 px-2 mt-1 block rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="v1">V₁ — Stock Aliquot Volume Needed</option>
              <option value="c2">C₂ — Final Diluted Concentration</option>
              <option value="v2">V₂ — Target Final Volume</option>
              <option value="c1">C₁ — Required Stock Concentration</option>
            </select>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label>C₁ (Stock Conc){solveFor === 'c1' ? <div className="mt-1 p-2 rounded bg-blue-50 dark:bg-blue-950/30 font-mono font-bold">Solving</div> : <div className="flex gap-1 mt-1"><input type="number" step="any" value={c1} onChange={(e) => setC1(e.target.value)} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><select value={c1Unit} onChange={(e) => setC1Unit(e.target.value as ConcUnit)} className="h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>M</option><option>mM</option><option>µM</option></select></div>}</label>
            <label>V₁ (Stock Vol){solveFor === 'v1' ? <div className="mt-1 p-2 rounded bg-blue-50 dark:bg-blue-950/30 font-mono font-bold">Solving</div> : <div className="flex gap-1 mt-1"><input type="number" step="any" value={v1} onChange={(e) => setV1(e.target.value)} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><select value={v1Unit} onChange={(e) => setV1Unit(e.target.value as VolUnit)} className="h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>L</option><option>mL</option><option>µL</option></select></div>}</label>
            <label>C₂ (Final Conc){solveFor === 'c2' ? <div className="mt-1 p-2 rounded bg-blue-50 dark:bg-blue-950/30 font-mono font-bold">Solving</div> : <div className="flex gap-1 mt-1"><input type="number" step="any" value={c2} onChange={(e) => setC2(e.target.value)} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><select value={c2Unit} onChange={(e) => setC2Unit(e.target.value as ConcUnit)} className="h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>M</option><option>mM</option><option>µM</option></select></div>}</label>
            <label>V₂ (Final Vol){solveFor === 'v2' ? <div className="mt-1 p-2 rounded bg-blue-50 dark:bg-blue-950/30 font-mono font-bold">Solving</div> : <div className="flex gap-1 mt-1"><input type="number" step="any" value={v2} onChange={(e) => setV2(e.target.value)} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><select value={v2Unit} onChange={(e) => setV2Unit(e.target.value as VolUnit)} className="h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>L</option><option>mL</option><option>µL</option></select></div>}</label>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white p-5 font-mono space-y-1">
          {!res.ok ? <span className="text-rose-400">{res.error}</span> : (
            <>
              <div className="text-slate-400">Solved {solveFor.toUpperCase()}</div>
              <div className="text-3xl font-bold text-emerald-400">{res.solvedValue.toPrecision(5)} {res.solvedUnit}</div>
              <div className="text-slate-300">Stock Aliquot (V₁): <strong>{lToVol(res.aliquotL, v2Unit).toPrecision(4)} {v2Unit}</strong> + Diluent: <strong>{lToVol(res.diluentL, v2Unit).toPrecision(4)} {v2Unit}</strong> = {lToVol(res.finalL, v2Unit).toPrecision(4)} {v2Unit}</div>
            </>
          )}
        </div>
        <div className="text-[11px] text-slate-500">Assumes dilute ideal volume additivity without mixing contraction and temperature equilibrium.</div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1285. SOLUTION PREPARATION PLANNER
// ============================================================================
const SolutionPrepPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sourceMode, setSourceMode] = useState<'solid' | 'stock'>('solid');
  const [soluteName, setSoluteName] = useState('Tris Base (C4H11NO3)');
  const [formula, setFormula] = useState('C4H11NO3');
  const [targetConc, setTargetConc] = useState('50');
  const [targetConcUnit, setTargetConcUnit] = useState<ConcUnit>('mM');
  const [targetVol, setTargetVol] = useState('500');
  const [targetVolUnit, setTargetVolUnit] = useState<VolUnit>('mL');
  const [stockConc, setStockConc] = useState('1');
  const [stockUnit, setStockUnit] = useState<ConcUnit>('M');

  const parsed = useMemo(() => parseHydrateFormula(formula), [formula]);
  const mw = parsed.ok ? parsed.molarMass : 0;
  const targetM = concToM(Number(targetConc), targetConcUnit);
  const targetL = volToL(Number(targetVol), targetVolUnit);
  const solidGrams = targetM * targetL * mw;
  const dilution = useMemo(() => solveDilutionC1V1({
    solveFor: 'v1', c1: Number(stockConc), c1Unit: stockUnit, v1: 0, v1Unit: targetVolUnit, c2: Number(targetConc), c2Unit: targetConcUnit, v2: Number(targetVol), v2Unit: targetVolUnit,
  }), [stockConc, stockUnit, targetVolUnit, targetConc, targetConcUnit, targetVol]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Calculation aid only — not a laboratory safety approval or chemical compatibility verification. Always verify official Safety Data Sheets (SDS), fume-hood requirements, and institutional PPE SOPs before handling reagents.</span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Preparation Method
            <select value={sourceMode} onChange={(e) => setSourceMode(e.target.value as 'solid' | 'stock')} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="solid">From Solid Reagent</option>
              <option value="stock">From Concentrated Stock Solution</option>
            </select>
          </label>
          <label>Reagent Label<input value={soluteName} onChange={(e) => setSoluteName(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          {sourceMode === 'solid' ? (
            <label>Formula (MW {mw > 0 ? mw.toFixed(2) : 'Invalid'} g/mol)<input value={formula} onChange={(e) => setFormula(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          ) : (
            <label>Stock Conc<div className="flex gap-1 mt-1"><input type="number" step="any" value={stockConc} onChange={(e) => setStockConc(e.target.value)} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><select value={stockUnit} onChange={(e) => setStockUnit(e.target.value as ConcUnit)} className="h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>M</option><option>mM</option><option>µM</option></select></div></label>
          )}
          <label>Target Conc<div className="flex gap-1 mt-1"><input type="number" step="any" value={targetConc} onChange={(e) => setTargetConc(e.target.value)} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><select value={targetConcUnit} onChange={(e) => setTargetConcUnit(e.target.value as ConcUnit)} className="h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>M</option><option>mM</option><option>µM</option></select></div></label>
          <label>Target Volume<div className="flex gap-1 mt-1"><input type="number" step="any" value={targetVol} onChange={(e) => setTargetVol(e.target.value)} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><select value={targetVolUnit} onChange={(e) => setTargetVolUnit(e.target.value as VolUnit)} className="h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>L</option><option>mL</option><option>µL</option></select></div></label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Generated Bench Preparation Steps</h3>
          {sourceMode === 'solid' ? (
            mw <= 0 ? <p className="text-rose-600">Enter a valid chemical formula for solid weighing.</p> : (
              <ol className="list-decimal pl-5 space-y-1.5 text-slate-700 dark:text-slate-300">
                <li>Measure approximately <strong>{(Number(targetVol) * 0.75).toFixed(1)} {targetVolUnit}</strong> of solvent (e.g., deionised water) into a clean vessel with stir bar.</li>
                <li>Weigh <strong className="font-mono text-blue-600">{solidGrams.toFixed(4)} g</strong> ({(solidGrams * 1000).toFixed(2)} mg) of <strong>{soluteName}</strong> on an analytical balance.</li>
                <li>Transfer quantitatively and stir until fully dissolved. Adjust pH/temperature if required by your protocol.</li>
                <li>Transfer to a volumetric flask and bring to final mark of <strong className="font-mono">{targetVol} {targetVolUnit}</strong>. Mix by inversion and label with concentration, date, and hazard info.</li>
              </ol>
            )
          ) : !dilution.ok ? <p className="text-rose-600">{dilution.error}</p> : (
            <ol className="list-decimal pl-5 space-y-1.5 text-slate-700 dark:text-slate-300">
              <li>Add <strong className="font-mono text-blue-600">{lToVol(dilution.diluentL, targetVolUnit).toPrecision(4)} {targetVolUnit}</strong> of diluent to the preparation vessel first (always add acid/concentrate to water/diluent where exothermic).</li>
              <li>Pipette <strong className="font-mono text-emerald-600">{lToVol(dilution.aliquotL, targetVolUnit).toPrecision(4)} {targetVolUnit}</strong> of <strong>{stockConc} {stockUnit}</strong> {soluteName} stock into the diluent.</li>
              <li>Mix thoroughly and verify final volume is <strong className="font-mono">{targetVol} {targetVolUnit}</strong> ({targetConc} {targetConcUnit}).</li>
            </ol>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1286. pH & pOH CALCULATOR
// ============================================================================
const PhPohCalculatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<'pH' | 'pOH' | 'H' | 'OH'>('pH');
  const [valStr, setValStr] = useState('3.2');
  const res = useMemo(() => solvePhPoh(mode, Number(valStr)), [mode, valStr]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-amber-900 dark:text-amber-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Idealised dilute aqueous 25 °C model (Kw = 1.0 × 10⁻¹⁴, activity coefficients assumed ≈ 1). Does NOT measure actual sample pH or account for temperature shifts, ionic strength, or polyprotic equilibria.</span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>Input Parameter
            <select value={mode} onChange={(e) => setMode(e.target.value as 'pH' | 'pOH' | 'H' | 'OH')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="pH">pH (−log₁₀[H⁺])</option>
              <option value="pOH">pOH (−log₁₀[OH⁻])</option>
              <option value="H">[H⁺] Concentration (mol/L)</option>
              <option value="OH">[OH⁻] Concentration (mol/L)</option>
            </select>
          </label>
          <label>Value (e.g. 3.2 or 1e-4)
            <input value={valStr} onChange={(e) => setValStr(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
        </div>

        {!res.ok ? <div className="text-rose-600">{res.error}</div> : (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">pH</div><div className="text-2xl font-bold text-blue-600 mt-1">{res.pH.toFixed(3)}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">pOH</div><div className="text-2xl font-bold mt-1">{res.pOH.toFixed(3)}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">[H⁺] (M)</div><div className="text-base font-bold mt-1">{res.hConc.toExponential(3)}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">[OH⁻] (M)</div><div className="text-base font-bold mt-1">{res.ohConc.toExponential(3)}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Classification</div><div className="text-lg font-bold text-emerald-600 mt-1 font-sans">{res.classification}</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1287. CHEMICAL EQUATION BALANCER
// ============================================================================
const ChemicalEquationBalancerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [eqStr, setEqStr] = useState('Fe + O2 -> Fe2O3');
  const res = useMemo(() => balanceChemicalEquation(eqStr), [eqStr]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {['Fe + O2 -> Fe2O3', 'C3H8 + O2 -> CO2 + H2O', 'KMnO4 + HCl -> KCl + MnCl2 + H2O + Cl2', 'Al + H2SO4 -> Al2(SO4)3 + H2'].map((ex) => (
              <button key={ex} type="button" onClick={() => setEqStr(ex)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-mono hover:bg-slate-50 dark:hover:bg-slate-800">{ex}</button>
            ))}
          </div>
          <label className="block font-semibold">Chemical Equation (use -&gt; or = between sides)
            <input value={eqStr} onChange={(e) => setEqStr(e.target.value)} className="w-full h-10 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base" />
          </label>
          {!res.ok ? (
            <div className="rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-3 text-rose-700 dark:text-rose-200">{res.error}</div>
          ) : (
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-slate-950 text-white font-mono space-y-1">
                <div className="text-slate-400">Balanced Equation (Exact Integer Coefficients)</div>
                <div className="text-xl font-bold text-emerald-400">{res.balancedString}</div>
                <div className="text-[11px] flex items-center gap-1.5 text-slate-300 pt-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{res.userAlreadyBalanced ? 'Entered coefficients already balance all atoms.' : 'Entered coefficients adjusted to conserve mass.'}</span>
                </div>
              </div>
              <table className="w-full text-left font-mono">
                <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-1">Element</th><th>Entered LHS</th><th>Entered RHS</th><th>Balanced Total (Each Side)</th></tr></thead>
                <tbody>
                  {res.atomAudit.map((a) => (
                    <tr key={a.element} className="border-b border-slate-100 dark:border-slate-800/60">
                      <td className="py-1 font-bold">{a.element}</td><td>{a.userLhs}</td><td>{a.userRhs}</td><td className="text-emerald-600 font-bold">{a.balancedSideCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1288. STOICHIOMETRY CALCULATOR
// ============================================================================
const StoichiometryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [eqStr, setEqStr] = useState('2 H2 + O2 -> 2 H2O');
  const [refIdx, setRefIdx] = useState(0);
  const [amount, setAmount] = useState('10');
  const [unit, setUnit] = useState<'g' | 'mol'>('g');

  const res = useMemo(() => computeStoichiometryFromBalanced({
    equationStr: eqStr, refSpeciesIndex: refIdx, amount: Number(amount), unit,
  }), [eqStr, refIdx, amount, unit]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
          <label className="sm:col-span-2">Reaction Equation (auto-balanced)<input value={eqStr} onChange={(e) => setEqStr(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Known Species
            <select value={refIdx} onChange={(e) => setRefIdx(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {res.ok && res.rows.map((r, i) => <option key={r.formula + i} value={i}>{r.side}: {r.coeff} {r.formula}</option>)}
            </select>
          </label>
          <label>Known Quantity
            <div className="flex gap-1 mt-1"><input type="number" min={0} step="any" value={amount} onChange={(e) => setAmount(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><select value={unit} onChange={(e) => setUnit(e.target.value as 'g' | 'mol')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>g</option><option>mol</option></select></div>
          </label>
        </div>

        {!res.ok ? <div className="text-rose-600">{res.error}</div> : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 overflow-x-auto">
            <div className="flex justify-between items-center">
              <div className="font-mono font-bold text-sm">Balanced: {res.balancedString}</div>
              <button type="button" onClick={() => downloadText(buildCsv(['Role', 'Formula', 'Coeff', 'MW (g/mol)', 'Moles', 'Mass (g)'], res.rows.map((r) => [r.side, r.formula, r.coeff, r.molarMass.toFixed(4), r.moles.toPrecision(5), r.massG.toPrecision(5)])), 'stoichiometry.csv', 'text/csv')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> CSV</button>
            </div>
            <table className="w-full text-left font-mono">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-1">Role</th><th>Formula</th><th>Coeff</th><th>MW (g/mol)</th><th>Moles (mol)</th><th>Mass (g)</th></tr></thead>
              <tbody>
                {res.rows.map((r, idx) => (
                  <tr key={r.formula + idx} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="py-1.5 font-sans">{r.side}</td><td className="font-bold">{r.formula}</td><td>{r.coeff}</td><td>{r.molarMass.toFixed(3)}</td><td className="text-blue-600 font-bold">{r.moles.toPrecision(5)}</td><td className="text-emerald-600 font-bold">{r.massG.toPrecision(5)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export function renderBatch13LabPartA(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b13-1276': return <SigFigsTool {...props} />;
    case 'b13-1277': return <MeasurementUncertaintyTool {...props} />;
    case 'b13-1278': return <ExperimentalErrorTool {...props} />;
    case 'b13-1280': return <SiPrefixConverterTool {...props} />;
    case 'b13-1281': return <MolarMassTool {...props} />;
    case 'b13-1282': return <MoleMassTool {...props} />;
    case 'b13-1283': return <MolarityCalculatorTool {...props} />;
    case 'b13-1284': return <DilutionCalculatorTool {...props} />;
    case 'b13-1285': return <SolutionPrepPlannerTool {...props} />;
    case 'b13-1286': return <PhPohCalculatorTool {...props} />;
    case 'b13-1287': return <ChemicalEquationBalancerTool {...props} />;
    case 'b13-1288': return <StoichiometryTool {...props} />;
    default: return null;
  }
}
