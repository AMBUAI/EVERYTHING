import React, {useEffect, useMemo, useRef, useState} from 'react';
import {AlertCircle, AlertTriangle, ArrowUpRight, Bell, Download, Plus, Trash2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  buildCsv,
  buildSimpleIcs,
  computeNextDueDateYmd,
  createSharedReminder,
  makeB12Id,
  readFileAsDataUrlSafe,
  todayYmd,
} from '../suite17-health/batch12PetEngines';
import {
  balanceChemicalEquation,
  buildSerialDilutionSeries,
  computeLimitingReactant,
  computeReplicateStats,
  convertLabTemperature,
  fitScientificRegression,
  type RegressionModelType,
} from './batch13LabEngines';

// ============================================================================
// 1289. LIMITING REACTANT CALCULATOR
// ============================================================================
const LimitingReactantTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [eqStr, setEqStr] = useState('2 H2 + O2 -> 2 H2O');
  const bal = useMemo(() => balanceChemicalEquation(eqStr), [eqStr]);
  const [inputs, setInputs] = useState<Array<{amount: string; unit: 'g' | 'mol'}>>([
    {amount: '10', unit: 'g'},
    {amount: '64', unit: 'g'},
  ]);

  const syncedInputs = useMemo(() => {
    const cnt = bal.ok ? bal.reactants.length : 0;
    return Array.from({length: cnt}, (_, i) => ({
      amount: Number(inputs[i]?.amount ?? '10'),
      unit: inputs[i]?.unit ?? 'g',
    }));
  }, [bal, inputs]);

  const res = useMemo(() => computeLimitingReactant({
    equationStr: eqStr,
    reactantInputs: syncedInputs,
  }), [eqStr, syncedInputs]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <label className="block font-semibold">Chemical Equation (auto-balanced)
            <input value={eqStr} onChange={(e) => setEqStr(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          {bal.ok && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {bal.reactants.map((r, i) => (
                <label key={r.formula + i} className="block">
                  <strong>{r.formula}</strong> (Coeff {r.balancedCoeff}, {r.molarMass.toFixed(2)} g/mol)
                  <div className="flex gap-1 mt-1">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={inputs[i]?.amount ?? '10'}
                      onChange={(e) => {
                        const val = e.target.value;
                        setInputs((prev) => {
                          const copy = [...prev];
                          copy[i] = {amount: val, unit: copy[i]?.unit ?? 'g'};
                          return copy;
                        });
                      }}
                      className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                    />
                    <select
                      value={inputs[i]?.unit ?? 'g'}
                      onChange={(e) => {
                        const u = e.target.value as 'g' | 'mol';
                        setInputs((prev) => {
                          const copy = [...prev];
                          copy[i] = {amount: copy[i]?.amount ?? '10', unit: u};
                          return copy;
                        });
                      }}
                      className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="g">g</option>
                      <option value="mol">mol</option>
                    </select>
                  </div>
                </label>
              ))}
            </div>
          )}
        </div>

        {!res.ok ? <div className="text-rose-600">{res.error}</div> : (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white p-4 font-mono">
              <div className="text-slate-400">Balanced: {res.balancedString}</div>
              <div className="text-lg font-bold text-amber-400 mt-1">Limiting Reactant: {res.limitingFormula} (Reaction Extent: {res.reactionExtentMol.toPrecision(5)} mol)</div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto space-y-2">
                <h3 className="font-bold text-sm">Reactant Consumption &amp; Excess</h3>
                <table className="w-full text-left font-mono">
                  <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-1">Reactant</th><th>Start (mol)</th><th>Used (mol)</th><th>Excess Left</th></tr></thead>
                  <tbody>
                    {res.reactantSummary.map((rs, idx) => (
                      <tr key={rs.formula + idx} className="border-b border-slate-100 dark:border-slate-800/60">
                        <td className="py-1 font-bold">{rs.formula} {rs.isLimiting && <span className="text-[10px] text-amber-600">(Limiting)</span>}</td>
                        <td>{rs.startMol.toPrecision(4)}</td>
                        <td>{rs.consumedMol.toPrecision(4)}</td>
                        <td className="text-blue-600">{rs.isLimiting ? '0 (Exhausted)' : `${rs.excessMol.toPrecision(4)} mol (${rs.excessG.toPrecision(4)} g)`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto space-y-2">
                <h3 className="font-bold text-sm">Theoretical Product Yields</h3>
                <table className="w-full text-left font-mono">
                  <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-1">Product</th><th>MW</th><th>Yield (mol)</th><th>Yield (g)</th></tr></thead>
                  <tbody>
                    {res.productYields.map((py, idx) => (
                      <tr key={py.formula + idx} className="border-b border-slate-100 dark:border-slate-800/60">
                        <td className="py-1 font-bold">{py.formula}</td>
                        <td>{py.molarMass.toFixed(3)}</td>
                        <td>{py.yieldMol.toPrecision(5)}</td>
                        <td className="text-emerald-600 font-bold">{py.yieldG.toPrecision(5)} g</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1290. THEORETICAL YIELD CALCULATOR
// ============================================================================
const TheoreticalYieldTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [eqStr, setEqStr] = useState('CaCO3 -> CaO + CO2');
  const bal = useMemo(() => balanceChemicalEquation(eqStr), [eqStr]);
  const [reactIdx, setReactIdx] = useState(0);
  const [prodIdx, setProdIdx] = useState(0);
  const [amount, setAmount] = useState('50');
  const [unit, setUnit] = useState<'g' | 'mol'>('g');

  const calc = useMemo(() => {
    if (!bal.ok) return {ok: false as const, error: bal.error};
    const r = bal.reactants[reactIdx] || bal.reactants[0];
    const p = bal.products[prodIdx] || bal.products[0];
    if (!r || !p) return {ok: false as const, error: 'Equation needs reactants and products.'};
    const val = Number(amount);
    if (!Number.isFinite(val) || val < 0) return {ok: false as const, error: 'Amount must be ≥ 0.'};
    const rMol = unit === 'mol' ? val : val / r.molarMass;
    const pMol = (rMol / r.balancedCoeff) * p.balancedCoeff;
    const pGrams = pMol * p.molarMass;
    return {ok: true as const, r, p, rMol, pMol, pGrams, balancedString: bal.balancedString};
  }, [bal, reactIdx, prodIdx, amount, unit]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
          <label className="sm:col-span-2">Reaction Equation<input value={eqStr} onChange={(e) => setEqStr(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Limiting Reactant
            <select value={reactIdx} onChange={(e) => setReactIdx(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {bal.ok && bal.reactants.map((r, i) => <option key={r.formula + i} value={i}>{r.balancedCoeff} {r.formula}</option>)}
            </select>
          </label>
          <label>Target Product
            <select value={prodIdx} onChange={(e) => setProdIdx(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {bal.ok && bal.products.map((p, i) => <option key={p.formula + i} value={i}>{p.balancedCoeff} {p.formula}</option>)}
            </select>
          </label>
          <label className="sm:col-span-2">Reactant Quantity
            <div className="flex gap-1 mt-1"><input type="number" min={0} step="any" value={amount} onChange={(e) => setAmount(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><select value={unit} onChange={(e) => setUnit(e.target.value as 'g' | 'mol')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>g</option><option>mol</option></select></div>
          </label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white p-5 font-mono space-y-1">
          {!calc.ok ? <span className="text-rose-400">{calc.error}</span> : (
            <>
              <div className="text-slate-400">{calc.balancedString}</div>
              <div className="text-3xl font-bold text-emerald-400">{calc.pGrams.toPrecision(5)} g ({calc.pMol.toPrecision(5)} mol {calc.p.formula})</div>
              <div className="text-slate-300 text-[11px]">Formula: n({calc.p.formula}) = n({calc.r.formula}) × ({calc.p.balancedCoeff}/{calc.r.balancedCoeff}); mass = n × {calc.p.molarMass.toFixed(3)} g/mol. Assumes complete 100% conversion.</div>
            </>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1291. PERCENTAGE YIELD CALCULATOR
// ============================================================================
const PercentageYieldTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [actual, setActual] = useState('21.8');
  const [theoretical, setTheoretical] = useState('28.0');
  const [unit, setUnit] = useState<'g' | 'mg' | 'kg' | 'mol' | 'mmol'>('g');

  const a = Number(actual);
  const t = Number(theoretical);
  const valid = Number.isFinite(a) && Number.isFinite(t) && a >= 0 && t > 0;
  const pct = valid ? (a / t) * 100 : 0;
  const loss = valid ? t - a : 0;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Actual Isolated Yield<input type="number" step="any" value={actual} onChange={(e) => setActual(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Theoretical Yield<input type="number" step="any" value={theoretical} onChange={(e) => setTheoretical(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Compatible Unit (both values)
            <select value={unit} onChange={(e) => setUnit(e.target.value as 'g' | 'mg' | 'kg' | 'mol' | 'mmol')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>g</option><option>mg</option><option>kg</option><option>mol</option><option>mmol</option></select>
          </label>
        </div>

        {!valid ? (
          <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-3 text-rose-700 dark:text-rose-200">Actual yield must be ≥ 0 and theoretical yield must be &gt; 0.</div>
        ) : (
          <div className="space-y-3">
            {pct > 100 && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-amber-900 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span><strong>Yield &gt; 100% Flagged ({pct.toFixed(2)}%):</strong> Impossible by conservation of mass in pure synthesis. Check for residual solvent/moisture, unreacted starting material, side products, or weighing/calculation error.</span>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Percentage Yield</div><div className={`text-3xl font-bold mt-1 ${pct > 100 ? 'text-amber-600' : 'text-emerald-600'}`}>{pct.toFixed(2)}%</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Yield Difference</div><div className="text-2xl font-bold mt-1">{loss >= 0 ? `${loss.toPrecision(4)} ${unit} loss` : `+${Math.abs(loss).toPrecision(4)} ${unit} excess`}</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Formula</div><div className="text-sm font-bold mt-2">({a} / {t}) × 100</div></div>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1292. LAB DILUTION SERIES PLANNER
// ============================================================================
const DilutionSeriesTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [initialConc, setInitialConc] = useState('1000');
  const [concUnit, setConcUnit] = useState('µg/mL');
  const [dilutionFactor, setDilutionFactor] = useState('2');
  const [transferVol, setTransferVol] = useState('100');
  const [volUnit, setVolUnit] = useState('µL');
  const [stages, setStages] = useState('8');

  const rows = useMemo(() => buildSerialDilutionSeries({
    initialConc: Number(initialConc),
    concUnit,
    dilutionFactor: Number(dilutionFactor),
    transferVol: Number(transferVol),
    volUnit,
    stages: Number(stages),
  }), [initialConc, concUnit, dilutionFactor, transferVol, volUnit, stages]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-3">
          <label>Stock Conc<input type="number" step="any" value={initialConc} onChange={(e) => setInitialConc(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Conc Unit<input value={concUnit} onChange={(e) => setConcUnit(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Step Factor (DF)<input type="number" min={1.1} step="0.5" value={dilutionFactor} onChange={(e) => setDilutionFactor(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Transfer Vol<input type="number" step="any" value={transferVol} onChange={(e) => setTransferVol(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Vol Unit<select value={volUnit} onChange={(e) => setVolUnit(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>µL</option><option>mL</option></select></label>
          <label>Stages (1–24)<input type="number" min={1} max={24} value={stages} onChange={(e) => setStages(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 overflow-x-auto">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">Serial Dilution Bench Sheet</h3>
            <button type="button" onClick={() => downloadText(buildCsv(['Tube', `Conc (${concUnit})`, 'Cumulative DF', `Transfer (${volUnit})`, `Diluent (${volUnit})`, `Total (${volUnit})`], rows.map((r) => [r.tube, r.conc.toPrecision(5), `1:${r.cumulativeDf}`, r.transferVol, r.diluentVol, r.totalVol])), 'serial-dilution-plan.csv', 'text/csv')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> CSV</button>
          </div>
          {rows.length === 0 ? <p className="text-rose-600">Dilution factor must be &gt; 1, with positive concentrations and volumes.</p> : (
            <table className="w-full text-left font-mono">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-1">Tube</th><th>Resulting Conc ({concUnit})</th><th>Cumulative DF</th><th>Transfer Vol</th><th>Pre-filled Diluent</th><th>Total Vol</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.tube} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="py-1.5 font-bold">#{r.tube}</td>
                    <td className="text-blue-600 font-bold">{r.conc.toPrecision(5)}</td>
                    <td>1 : {r.cumulativeDf.toLocaleString()}</td>
                    <td>{r.transferVol} {volUnit} {r.tube === 1 ? '(from stock)' : `(from #${r.tube - 1})`}</td>
                    <td>{r.diluentVol.toPrecision(4)} {volUnit}</td>
                    <td>{r.totalVol.toPrecision(4)} {volUnit}</td>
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
// 1293. LAB SAMPLE REGISTER
// ============================================================================
interface LabSampleItem {
  id: string;
  kind: 'b13_lab_sample';
  sampleCode: string;
  matrix: string;
  collectedYmd: string;
  location: string;
  custodian: string;
  status: 'Active' | 'In Assay' | 'Depleted' | 'Disposed';
  customNote: string;
}

const LabSampleRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [samples, setSamples] = useState<LabSampleItem[]>([]);
  const [sampleCode, setSampleCode] = useState('SMP-2026-001');
  const [matrix, setMatrix] = useState('Aqueous Buffer / DNA Extract');
  const [collectedYmd, setCollectedYmd] = useState(todayYmd());
  const [location, setLocation] = useState('Freezer -80°C · Rack B3');
  const [custodian, setCustodian] = useState('Research Lead');
  const [status, setStatus] = useState<LabSampleItem['status']>('Active');
  const [customNote, setCustomNote] = useState('Aliquot 1.5 mL');
  const [filter, setFilter] = useState('');

  useEffect(() => {
    dbGetAll<LabSampleItem & {kind: string}>('toolState').then((all) =>
      setSamples(all.filter((x) => x.kind === 'b13_lab_sample') as LabSampleItem[])
    );
  }, []);

  const visible = samples.filter((s) => `${s.sampleCode} ${s.matrix} ${s.location} ${s.custodian}`.toLowerCase().includes(filter.toLowerCase()));

  const addSample = async () => {
    if (!sampleCode.trim()) return;
    const item: LabSampleItem = {id: makeB12Id('smp'), kind: 'b13_lab_sample', sampleCode: sampleCode.trim(), matrix: matrix.trim(), collectedYmd, location: location.trim(), custodian: custodian.trim(), status, customNote: customNote.trim()};
    await dbPut('toolState', item);
    setSamples((p) => [item, ...p]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Sample ID<input value={sampleCode} onChange={(e) => setSampleCode(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Matrix / Description<input value={matrix} onChange={(e) => setMatrix(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Collection Date<input type="date" value={collectedYmd} onChange={(e) => setCollectedYmd(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Storage Location<input value={location} onChange={(e) => setLocation(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Custodian<input value={custodian} onChange={(e) => setCustodian(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Status<select value={status} onChange={(e) => setStatus(e.target.value as LabSampleItem['status'])} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Active</option><option>In Assay</option><option>Depleted</option><option>Disposed</option></select></label>
          <label>Custom Fields / Notes<input value={customNote} onChange={(e) => setCustomNote(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="flex items-end"><button type="button" onClick={addSample} className="w-full h-8 rounded bg-blue-600 text-white font-semibold">Register Sample</button></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 overflow-x-auto">
          <div className="flex flex-wrap gap-2 justify-between items-center">
            <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search ID, matrix, freezer location..." className="h-8 px-2.5 w-64 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="flex gap-2">
              <button type="button" onClick={() => downloadText(buildCsv(['Sample ID', 'Matrix', 'Collected', 'Location', 'Custodian', 'Status', 'Notes'], samples.map((s) => [s.sampleCode, s.matrix, s.collectedYmd, s.location, s.custodian, s.status, s.customNote])), 'lab-samples.csv', 'text/csv')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
              <button type="button" onClick={() => downloadText(JSON.stringify(samples, null, 2), 'lab-samples.json', 'application/json')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export JSON</button>
            </div>
          </div>
          {visible.length === 0 ? <p className="text-slate-500">No samples recorded yet.</p> : (
            <table className="w-full text-left font-mono">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-1">ID</th><th>Matrix</th><th>Collected</th><th>Location</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {visible.map((s) => (
                  <tr key={s.id} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="py-1.5 font-bold">{s.sampleCode}</td>
                    <td className="font-sans">{s.matrix} <span className="text-slate-400">({s.customNote})</span></td>
                    <td>{s.collectedYmd}</td><td className="font-sans">{s.location}</td><td>{s.status}</td>
                    <td><button type="button" onClick={async () => { await dbDelete('toolState', s.id); setSamples((p) => p.filter((x) => x.id !== s.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button></td>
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
// 1294. LAB EXPERIMENT LOGBOOK (LOCAL ELN)
// ============================================================================
interface LabElnEntry {
  id: string;
  kind: 'b13_lab_eln';
  title: string;
  objective: string;
  protocol: string;
  observations: string;
  conclusion: string;
  attachmentName?: string;
  attachmentDataUrl?: string;
  timestampIso: string;
}

const LabExperimentLogbookTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [entries, setEntries] = useState<LabElnEntry[]>([]);
  const [title, setTitle] = useState('Titration Assay #04');
  const [objective, setObjective] = useState('Determine molarity of unknown acetic acid sample.');
  const [protocol, setProtocol] = useState('Standardise 0.100 M NaOH against KHP; titrate 25.0 mL analyte in triplicate.');
  const [observations, setObservations] = useState('Mean titre: 24.35 mL ± 0.05 mL (phenolphthalein endpoint).');
  const [conclusion, setConclusion] = useState('Calculated analyte concentration: 0.0974 M.');
  const [attName, setAttName] = useState('');
  const [attUrl, setAttUrl] = useState('');
  const [attErr, setAttErr] = useState('');

  useEffect(() => {
    dbGetAll<LabElnEntry & {kind: string}>('toolState').then((all) =>
      setEntries(all.filter((x) => x.kind === 'b13_lab_eln').sort((a, b) => b.timestampIso.localeCompare(a.timestampIso)) as LabElnEntry[])
    );
  }, []);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await readFileAsDataUrlSafe(file, 2 * 1024 * 1024);
      setAttName(file.name);
      setAttUrl(url);
      setAttErr('');
    } catch (err) {
      setAttErr(err instanceof Error ? err.message : 'Attachment too large.');
    }
  };

  const saveEntry = async () => {
    if (!title.trim()) return;
    const item: LabElnEntry = {
      id: makeB12Id('eln'),
      kind: 'b13_lab_eln',
      title: title.trim(),
      objective: objective.trim(),
      protocol: protocol.trim(),
      observations: observations.trim(),
      conclusion: conclusion.trim(),
      attachmentName: attName || undefined,
      attachmentDataUrl: attUrl || undefined,
      timestampIso: new Date().toISOString(),
    };
    await dbPut('toolState', item);
    setEntries((p) => [item, ...p]);
    setAttName('');
    setAttUrl('');
  };

  const exportMarkdown = (en: LabElnEntry) =>
    downloadText(`# ${en.title}\nTimestamp: ${en.timestampIso}\n\n## Objective\n${en.objective}\n\n## Procedure\n${en.protocol}\n\n## Observations\n${en.observations}\n\n## Results / Conclusion\n${en.conclusion}\n`, `${en.title.toLowerCase().replace(/\s+/g, '-')}.md`, 'text/markdown');

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label>Experiment Title<input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Objective / Hypothesis<input value={objective} onChange={(e) => setObjective(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label>Procedure / Parameters<textarea value={protocol} onChange={(e) => setProtocol(e.target.value)} rows={3} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Observations / Raw Notes<textarea value={observations} onChange={(e) => setObservations(e.target.value)} rows={3} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Results &amp; Conclusions<textarea value={conclusion} onChange={(e) => setConclusion(e.target.value)} rows={3} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2">
              <span>Optional Attachment (≤ 2 MB):</span>
              <input type="file" onChange={handleFile} className="text-[11px]" />
              {attName && <span className="font-mono text-emerald-600">{attName}</span>}
            </label>
            <button type="button" onClick={saveEntry} className="h-8 px-4 rounded bg-blue-600 text-white font-semibold">Timestamp &amp; Save Entry</button>
          </div>
          {attErr && <p className="text-rose-600">{attErr}</p>}
        </div>

        <div className="space-y-3">
          {entries.length === 0 ? <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-slate-500">No ELN entries saved yet.</div> : entries.map((en) => (
            <div key={en.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div><strong className="text-sm">{en.title}</strong> <span className="ml-2 font-mono text-[11px] text-slate-400">{new Date(en.timestampIso).toLocaleString()}</span></div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => exportMarkdown(en)} className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700">Markdown</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', en.id); setEntries((p) => p.filter((x) => x.id !== en.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
              <p><strong>Objective:</strong> {en.objective}</p>
              <p><strong>Observations:</strong> {en.observations}</p>
              <p><strong>Conclusion:</strong> {en.conclusion}</p>
              {en.attachmentName && <p className="text-slate-500 font-mono">Attachment: {en.attachmentName}</p>}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1295. LAB EQUIPMENT CALIBRATION REGISTER
// ============================================================================
interface LabCalibrationItem {
  id: string;
  kind: 'b13_lab_calibration';
  equipmentId: string;
  instrumentType: string;
  serialNumber: string;
  referenceValue: string;
  lastCalYmd: string;
  intervalDays: number;
  nextDueYmd: string;
}

const LabCalibrationRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<LabCalibrationItem[]>([]);
  const [equipmentId, setEquipmentId] = useState('BAL-AN-02');
  const [instrumentType, setInstrumentType] = useState('Analytical Balance (0.1 mg)');
  const [serialNumber, setSerialNumber] = useState('SN-88412A');
  const [referenceValue, setReferenceValue] = useState('100.0000 g Class E2 mass');
  const [lastCalYmd, setLastCalYmd] = useState(todayYmd());
  const [intervalDays, setIntervalDays] = useState('180');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    dbGetAll<LabCalibrationItem & {kind: string}>('toolState').then((all) =>
      setItems(all.filter((x) => x.kind === 'b13_lab_calibration') as LabCalibrationItem[])
    );
  }, []);

  const addItem = async () => {
    const iv = Math.max(1, Number(intervalDays) || 180);
    const nextDueYmd = computeNextDueDateYmd(lastCalYmd, iv);
    const item: LabCalibrationItem = {id: makeB12Id('cal'), kind: 'b13_lab_calibration', equipmentId: equipmentId.trim(), instrumentType, serialNumber: serialNumber.trim(), referenceValue: referenceValue.trim(), lastCalYmd, intervalDays: iv, nextDueYmd};
    await dbPut('toolState', item);
    setItems((p) => [item, ...p]);
  };

  const today = todayYmd();

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-amber-900 dark:text-amber-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Calibration tracking register only — this application does NOT perform physical calibration, zeroing, or NIST-traceable instrument certification.</span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
          <label>Equipment ID<input value={equipmentId} onChange={(e) => setEquipmentId(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Instrument Type<input value={instrumentType} onChange={(e) => setInstrumentType(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Serial #<input value={serialNumber} onChange={(e) => setSerialNumber(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Reference Standard<input value={referenceValue} onChange={(e) => setReferenceValue(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Last Calibration<input type="date" value={lastCalYmd} onChange={(e) => setLastCalYmd(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Interval (days)<div className="flex gap-2 mt-1"><input type="number" min={1} value={intervalDays} onChange={(e) => setIntervalDays(e.target.value)} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><button type="button" onClick={addItem} className="flex-1 h-8 rounded bg-blue-600 text-white font-semibold">Add Record</button></div></label>
        </div>

        {notice && <div className="text-emerald-600 font-medium">{notice}</div>}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center"><h3 className="font-bold text-sm">Calibration Schedule ({items.length})</h3><button type="button" onClick={() => downloadText(buildCsv(['Equipment ID', 'Type', 'Serial', 'Reference', 'Last Cal', 'Next Due'], items.map((i) => [i.equipmentId, i.instrumentType, i.serialNumber, i.referenceValue, i.lastCalYmd, i.nextDueYmd])), 'calibration-register.csv', 'text/csv')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">CSV</button></div>
          {items.map((it) => {
            const overdue = it.nextDueYmd < today;
            return (
              <div key={it.id} className="py-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800/60">
                <div>
                  <span className="font-mono font-bold mr-2">{it.equipmentId}</span>
                  <strong>{it.instrumentType}</strong> <span className="text-slate-500">({it.serialNumber}) · Ref: {it.referenceValue}</span>
                  <div className="font-mono text-[11px] mt-0.5">Last: {it.lastCalYmd} → Next Due: <strong className={overdue ? 'text-rose-600' : 'text-emerald-600'}>{it.nextDueYmd} ({overdue ? 'OVERDUE' : 'CURRENT'})</strong></div>
                </div>
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => downloadText(buildSimpleIcs(`Calibrate ${it.equipmentId}`, it.nextDueYmd, '09:00', `${it.instrumentType} (${it.referenceValue})`), `${it.equipmentId}-cal.ics`, 'text/calendar')} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">.ics</button>
                  <button type="button" onClick={async () => { await createSharedReminder({title: `Calibrate ${it.equipmentId}`, description: `${it.instrumentType} — ${it.referenceValue}`, date: it.nextDueYmd}); setNotice(`Added reminder for ${it.equipmentId} (${it.nextDueYmd}).`); }} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Bell className="w-3 h-3" /> Remind</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1296. LAB INVENTORY MANAGER
// ============================================================================
interface LabInventoryItem {
  id: string;
  kind: 'b13_lab_inventory';
  name: string;
  casLot: string;
  quantity: number;
  unit: string;
  minStock: number;
  location: string;
  expiryYmd: string;
  hazard: 'Non-Hazardous' | 'Irritant' | 'Flammable' | 'Corrosive' | 'Oxidizer' | 'Toxic';
}

const LabInventoryManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<LabInventoryItem[]>([]);
  const [name, setName] = useState('Ethanol 96% AR');
  const [casLot, setCasLot] = useState('CAS 64-17-5 · Lot A44');
  const [quantity, setQuantity] = useState('2.5');
  const [unit, setUnit] = useState('L');
  const [minStock, setMinStock] = useState('1.0');
  const [location, setLocation] = useState('Flammables Cabinet 1');
  const [expiryYmd, setExpiryYmd] = useState('2027-06-30');
  const [hazard, setHazard] = useState<LabInventoryItem['hazard']>('Flammable');

  useEffect(() => {
    dbGetAll<LabInventoryItem & {kind: string}>('toolState').then((all) =>
      setItems(all.filter((x) => x.kind === 'b13_lab_inventory') as LabInventoryItem[])
    );
  }, []);

  const addItem = async () => {
    if (!name.trim()) return;
    const item: LabInventoryItem = {id: makeB12Id('inv'), kind: 'b13_lab_inventory', name: name.trim(), casLot: casLot.trim(), quantity: Math.max(0, Number(quantity) || 0), unit, minStock: Math.max(0, Number(minStock) || 0), location: location.trim(), expiryYmd, hazard};
    await dbPut('toolState', item);
    setItems((p) => [item, ...p]);
  };

  const today = todayYmd();

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Hazard labels are visual inventory flags only. Consult official manufacturer Safety Data Sheets (SDS) and institutional EHS segregation rules before storing or handling hazardous reagents.</span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Reagent / Supply<input value={name} onChange={(e) => setName(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>CAS / Lot Ref<input value={casLot} onChange={(e) => setCasLot(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Qty &amp; Unit<div className="flex gap-1 mt-1"><input type="number" step="any" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="w-2/3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input value={unit} onChange={(e) => setUnit(e.target.value)} className="w-1/3 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
          <label>Min Stock Alert<input type="number" step="any" value={minStock} onChange={(e) => setMinStock(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Storage Location<input value={location} onChange={(e) => setLocation(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Expiry Date<input type="date" value={expiryYmd} onChange={(e) => setExpiryYmd(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>GHS Classification<select value={hazard} onChange={(e) => setHazard(e.target.value as LabInventoryItem['hazard'])} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Non-Hazardous</option><option>Irritant</option><option>Flammable</option><option>Corrosive</option><option>Oxidizer</option><option>Toxic</option></select></label>
          <div className="flex items-end"><button type="button" onClick={addItem} className="w-full h-8 rounded bg-blue-600 text-white font-semibold">Add to Inventory</button></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center"><h3 className="font-bold text-sm">Reagent Stock ({items.length})</h3><button type="button" onClick={() => downloadText(buildCsv(['Name', 'CAS/Lot', 'Qty', 'Unit', 'Min Stock', 'Location', 'Expiry', 'Hazard'], items.map((i) => [i.name, i.casLot, i.quantity, i.unit, i.minStock, i.location, i.expiryYmd, i.hazard])), 'lab-inventory.csv', 'text/csv')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">CSV</button></div>
          {items.map((it) => {
            const low = it.quantity <= it.minStock;
            const exp = it.expiryYmd && it.expiryYmd < today;
            return (
              <div key={it.id} className="py-2 flex flex-wrap justify-between items-center gap-2 border-b border-slate-100 dark:border-slate-800/60">
                <div>
                  <strong className="text-sm">{it.name}</strong> <span className="font-mono text-[11px] text-slate-400">{it.casLot}</span>
                  <div className="text-[11px] mt-0.5 space-x-2">
                    <span className="font-mono font-bold">{it.quantity} {it.unit}</span>
                    <span>· {it.location} · Exp {it.expiryYmd}</span>
                    {it.hazard !== 'Non-Hazardous' && <strong className="text-amber-600">[HAZARD: {it.hazard} — Consult SDS]</strong>}
                    {low && <strong className="text-rose-600">[LOW STOCK]</strong>}
                    {exp && <strong className="text-rose-600">[EXPIRED]</strong>}
                  </div>
                </div>
                <button type="button" onClick={async () => { await dbDelete('toolState', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1297. LAB TEMPERATURE CONVERSION & LOG
// ============================================================================
interface LabTempEntry {id: string; kind: 'b13_lab_temp'; equipment: string; tempC: number; minC: number; maxC: number; timestampIso: string}

const LabTemperatureLogTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [val, setVal] = useState('-80');
  const [unit, setUnit] = useState<'C' | 'F' | 'K'>('C');
  const [equipment, setEquipment] = useState('ULT Freezer -80°C');
  const [minC, setMinC] = useState('-85');
  const [maxC, setMaxC] = useState('-75');
  const [logs, setLogs] = useState<LabTempEntry[]>([]);

  useEffect(() => {
    dbGetAll<LabTempEntry & {kind: string}>('toolState').then((all) =>
      setLogs(all.filter((x) => x.kind === 'b13_lab_temp').sort((a, b) => a.timestampIso.localeCompare(b.timestampIso)) as LabTempEntry[])
    );
  }, []);

  const conv = useMemo(() => convertLabTemperature(Number(val), unit), [val, unit]);

  const addLog = async () => {
    if (!conv.ok) return;
    const item: LabTempEntry = {id: makeB12Id('tmp'), kind: 'b13_lab_temp', equipment: equipment.trim(), tempC: conv.C, minC: Number(minC), maxC: Number(maxC), timestampIso: new Date().toISOString()};
    await dbPut('toolState', item);
    setLogs((p) => [...p, item]);
  };

  const chartPts = useMemo(() => {
    if (logs.length === 0) return '';
    const temps = logs.map((l) => l.tempC);
    const minT = Math.min(...temps) - 2;
    const maxT = Math.max(...temps) + 2;
    const span = Math.max(1, maxT - minT);
    return logs.map((l, i) => {
      const x = logs.length === 1 ? 180 : 20 + (i / (logs.length - 1)) * 320;
      const y = 80 - ((l.tempC - minT) / span) * 60;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
  }, [logs]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-amber-900 dark:text-amber-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Manual temperature entry log only — does NOT read live USB, Bluetooth, or network temperature probes.</span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
          <label>Temperature<div className="flex gap-1 mt-1"><input type="number" step="any" value={val} onChange={(e) => setVal(e.target.value)} className="w-2/3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><select value={unit} onChange={(e) => setUnit(e.target.value as 'C' | 'F' | 'K')} className="w-1/3 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>C</option><option>F</option><option>K</option></select></div></label>
          <label>Unit / Chamber<input value={equipment} onChange={(e) => setEquipment(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Min Alert (°C)<input type="number" value={minC} onChange={(e) => setMinC(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Max Alert (°C)<input type="number" value={maxC} onChange={(e) => setMaxC(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <div className="flex items-end"><button type="button" onClick={addLog} disabled={!conv.ok} className="w-full h-8 rounded bg-blue-600 text-white font-semibold disabled:opacity-40">Log Manual Reading</button></div>
        </div>

        {!conv.ok ? <div className="text-rose-600 font-semibold">{conv.error}</div> : (
          <div className="grid grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Celsius</div><div className="text-2xl font-bold text-blue-600">{conv.C.toFixed(2)} °C</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Fahrenheit</div><div className="text-2xl font-bold">{conv.F.toFixed(2)} °F</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Kelvin</div><div className="text-2xl font-bold text-emerald-600">{conv.K.toFixed(2)} K</div></div>
          </div>
        )}

        {logs.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-between items-center"><h3 className="font-bold text-sm">Manual Reading Trend</h3><button type="button" onClick={() => downloadText(buildCsv(['Timestamp', 'Unit', 'Temp C', 'Min C', 'Max C'], logs.map((l) => [l.timestampIso, l.equipment, l.tempC.toFixed(2), l.minC, l.maxC])), 'lab-temp-log.csv', 'text/csv')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">CSV</button></div>
            <svg viewBox="0 0 360 95" className="w-full h-24 bg-slate-50 dark:bg-slate-950 rounded">
              <polyline fill="none" stroke="#2563eb" strokeWidth="2" points={chartPts} />
            </svg>
            <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 font-mono">
              {logs.map((l) => {
                const exc = l.tempC < l.minC || l.tempC > l.maxC;
                return (
                  <div key={l.id} className="py-1 flex justify-between">
                    <span>{new Date(l.timestampIso).toLocaleString()} · {l.equipment}: <strong className={exc ? 'text-rose-600' : 'text-emerald-600'}>{l.tempC.toFixed(2)} °C {exc ? '(EXCURSION)' : ''}</strong></span>
                    <button type="button" onClick={async () => { await dbDelete('toolState', l.id); setLogs((p) => p.filter((x) => x.id !== l.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// 1298. SCIENTIFIC GRAPH & REGRESSION WORKSPACE
// ============================================================================
const RegressionWorkspaceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dataText, setDataText] = useState('1, 2.1\n2, 4.05\n3, 5.95\n4, 8.2\n5, 9.9\n6, 12.15');
  const [model, setModel] = useState<RegressionModelType>('linear');
  const [xLabel, setXLabel] = useState('Concentration (µM)');
  const [yLabel, setYLabel] = useState('Absorbance (AU)');
  const [evalX, setEvalX] = useState('3.5');
  const svgRef = useRef<SVGSVGElement | null>(null);

  const points = useMemo(() => {
    return dataText.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
      const [xs, ys] = line.split(/[,\t;\s]+/).map(Number);
      return Number.isFinite(xs) && Number.isFinite(ys) ? {x: xs, y: ys} : null;
    }).filter((p): p is {x: number; y: number} => p !== null);
  }, [dataText]);

  const fit = useMemo(() => fitScientificRegression(points, model), [points, model]);

  const plotData = useMemo(() => {
    if (points.length === 0) return null;
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const padX = (maxX - minX) * 0.1 || 1;
    const padY = (maxY - minY) * 0.12 || 1;
    const x0 = minX - padX, x1 = maxX + padX;
    const y0 = minY - padY, y1 = maxY + padY;
    const mapX = (x: number) => 52 + ((x - x0) / (x1 - x0)) * 390;
    const mapY = (y: number) => 225 - ((y - y0) / (y1 - y0)) * 195;

    let curvePts = '';
    if (fit.ok) {
      const samples: string[] = [];
      for (let i = 0; i <= 50; i++) {
        const px = x0 + (i / 50) * (x1 - x0);
        if (model === 'log' && px <= 0) continue;
        const py = fit.predict(px);
        if (Number.isFinite(py)) samples.push(`${mapX(px).toFixed(1)},${mapY(py).toFixed(1)}`);
      }
      curvePts = samples.join(' ');
    }
    return {x0, x1, y0, y1, mapX, mapY, curvePts};
  }, [points, fit, model]);

  const exportPng = () => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const svgStr = new XMLSerializer().serializeToString(svgEl);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 960;
      c.height = 540;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((blob) => { if (blob) downloadBlob(blob, 'scientific-regression.png'); }, 'image/png');
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgStr)}`;
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
            <label className="block font-semibold">X, Y Data Pairs (CSV / Space / Tab per line)
              <textarea value={dataText} onChange={(e) => setDataText(e.target.value)} rows={7} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
            <label className="block">Regression Model
              <select value={model} onChange={(e) => setModel(e.target.value as RegressionModelType)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="linear">Linear (y = mx + b)</option>
                <option value="quad">Quadratic (ax² + bx + c)</option>
                <option value="cubic">Cubic (ax³ + bx² + cx + d)</option>
                <option value="exp">Exponential (a·e^(bx))</option>
                <option value="log">Logarithmic (a + b·ln(x))</option>
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label>X Axis<input value={xLabel} onChange={(e) => setXLabel(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <label>Y Axis<input value={yLabel} onChange={(e) => setYLabel(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => { if (svgRef.current) downloadText(new XMLSerializer().serializeToString(svgRef.current), 'scientific-regression.svg', 'image/svg+xml'); }} className="flex-1 h-8 rounded border border-slate-300 dark:border-slate-700">Export SVG</button>
              <button type="button" onClick={exportPng} className="flex-1 h-8 rounded border border-slate-300 dark:border-slate-700">Export PNG</button>
            </div>
          </div>

          <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            {!fit.ok ? <div className="text-rose-600">{fit.error}</div> : (
              <div className="p-3 rounded-lg bg-slate-950 text-white font-mono flex flex-wrap justify-between gap-2">
                <span><strong>{fit.equation}</strong></span>
                <span className="text-emerald-400">R² = {fit.r2.toFixed(5)} · RMSE = {fit.rmse.toPrecision(4)}</span>
              </div>
            )}
            {plotData && (
              <svg ref={svgRef} viewBox="0 0 480 270" className="w-full bg-white rounded border border-slate-200">
                <line x1="52" y1="225" x2="442" y2="225" stroke="#64748b" strokeWidth="1.5" />
                <line x1="52" y1="30" x2="52" y2="225" stroke="#64748b" strokeWidth="1.5" />
                <text x="247" y="255" textAnchor="middle" fontSize="11" fill="#334155">{xLabel}</text>
                <text x="16" y="130" textAnchor="middle" transform="rotate(-90 16 130)" fontSize="11" fill="#334155">{yLabel}</text>
                {plotData.curvePts && <polyline fill="none" stroke="#2563eb" strokeWidth="2" points={plotData.curvePts} />}
                {points.map((p, i) => (
                  <circle key={i} cx={plotData.mapX(p.x)} cy={plotData.mapY(p.y)} r="4" fill="#dc2626" />
                ))}
              </svg>
            )}
            {fit.ok && (
              <div className="flex flex-wrap items-center gap-2 font-mono">
                <span>Predict at X =</span>
                <input type="number" step="any" value={evalX} onChange={(e) => setEvalX(e.target.value)} className="w-24 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <span>→ Ŷ = <strong className="text-blue-600">{fit.predict(Number(evalX)).toPrecision(5)}</strong></span>
              </div>
            )}
          </div>
        </div>

        {fit.ok && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
            <div className="font-bold mb-2">Residuals Table</div>
            <table className="w-full text-left font-mono">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-1">X</th><th>Observed Y</th><th>Fitted Ŷ</th><th>Residual (Y − Ŷ)</th></tr></thead>
              <tbody>
                {fit.residuals.map((r, i) => (
                  <tr key={i} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="py-1">{r.x}</td><td>{r.y}</td><td>{r.yHat.toPrecision(5)}</td><td>{r.residual >= 0 ? `+${r.residual.toPrecision(4)}` : r.residual.toPrecision(4)}</td>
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
// 1299. RESEARCH DATA TABLE BUILDER
// ============================================================================
const ResearchDataTableTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [tableTitle, setTableTitle] = useState('Assay Replicate Readings');
  const [cols, setCols] = useState<Array<{name: string; unit: string}>>([
    {name: 'Rep 1', unit: 'AU'},
    {name: 'Rep 2', unit: 'AU'},
    {name: 'Rep 3', unit: 'AU'},
  ]);
  const [rows, setRows] = useState<Array<{obsId: string; cells: string[]}>>([
    {obsId: 'Std-01', cells: ['0.142', '0.145', '0.140']},
    {obsId: 'Std-02', cells: ['0.289', '0.294', '0.286']},
    {obsId: 'Sample-A', cells: ['0.214', '0.219', '0.211']},
  ]);

  const addColumn = () => {
    setCols((p) => [...p, {name: `Rep ${p.length + 1}`, unit: 'AU'}]);
    setRows((p) => p.map((r) => ({...r, cells: [...r.cells, '0']})));
  };

  const toMarkdown = () => {
    const headers = ['Observation ID', ...cols.map((c) => `${c.name} (${c.unit})`), 'Mean', 'SD', '%RSD'];
    const sep = headers.map(() => '---');
    const body = rows.map((r) => {
      const st = computeReplicateStats(r.cells.map(Number));
      return [r.obsId, ...r.cells, st.mean.toFixed(4), st.sd.toFixed(4), `${st.rsdPct.toFixed(2)}%`];
    });
    return [headers, sep, ...body].map((row) => `| ${row.join(' | ')} |`).join('\n');
  };

  const toLatex = () => {
    const colSpec = `l${'r'.repeat(cols.length + 3)}`;
    const header = ['Obs ID', ...cols.map((c) => `${c.name} (${c.unit})`), 'Mean', 'SD', '\\%RSD'].join(' & ');
    const lines = rows.map((r) => {
      const st = computeReplicateStats(r.cells.map(Number));
      return [r.obsId, ...r.cells, st.mean.toFixed(4), st.sd.toFixed(4), `${st.rsdPct.toFixed(2)}\\%`].join(' & ') + ' \\\\';
    });
    return `\\begin{tabular}{${colSpec}}\n\\hline\n${header} \\\\\n\\hline\n${lines.join('\n')}\n\\hline\n\\end{tabular}`;
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 justify-between items-center">
          <input value={tableTitle} onChange={(e) => setTableTitle(e.target.value)} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold" />
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={addColumn} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Replicate Col</button>
            <button type="button" onClick={() => setRows((p) => [...p, {obsId: `Obs-${p.length + 1}`, cells: cols.map(() => '0')}])} className="h-8 px-2.5 rounded bg-blue-600 text-white font-semibold">+ Row</button>
            <button type="button" onClick={() => downloadText(buildCsv(['Observation ID', ...cols.map((c) => `${c.name} (${c.unit})`), 'Mean', 'SD', '%RSD'], rows.map((r) => { const st = computeReplicateStats(r.cells.map(Number)); return [r.obsId, ...r.cells, st.mean.toFixed(4), st.sd.toFixed(4), st.rsdPct.toFixed(2)]; })), 'research-data.csv', 'text/csv')} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">CSV</button>
            <button type="button" onClick={() => downloadText(JSON.stringify({tableTitle, cols, rows}, null, 2), 'research-data.json', 'application/json')} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">JSON</button>
            <button type="button" onClick={() => downloadText(toMarkdown(), 'research-table.md', 'text/markdown')} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">Markdown</button>
            <button type="button" onClick={() => downloadText(toLatex(), 'research-table.tex', 'text/plain')} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">LaTeX</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
          <table className="w-full text-left font-mono min-w-[660px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-1.5">Obs ID</th>
                {cols.map((c, ci) => (
                  <th key={ci} className="p-1">
                    <input value={c.name} onChange={(e) => setCols((p) => p.map((x, i) => i === ci ? {...x, name: e.target.value} : x))} className="w-16 bg-transparent font-bold" />
                    <input value={c.unit} onChange={(e) => setCols((p) => p.map((x, i) => i === ci ? {...x, unit: e.target.value} : x))} className="w-10 text-[10px] bg-transparent text-slate-400" />
                  </th>
                ))}
                <th>Mean</th><th>SD (s)</th><th>%RSD</th><th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => {
                const st = computeReplicateStats(r.cells.map(Number));
                return (
                  <tr key={ri} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="py-1"><input value={r.obsId} onChange={(e) => setRows((p) => p.map((x, i) => i === ri ? {...x, obsId: e.target.value} : x))} className="w-24 h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></td>
                    {r.cells.map((cell, ci) => (
                      <td key={ci} className="p-1"><input type="number" step="any" value={cell} onChange={(e) => setRows((p) => p.map((x, i) => i === ri ? {...x, cells: x.cells.map((v, j) => j === ci ? e.target.value : v)} : x))} className="w-20 h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></td>
                    ))}
                    <td className="font-bold text-blue-600">{st.mean.toFixed(4)}</td>
                    <td>{st.sd.toFixed(4)}</td>
                    <td className="text-emerald-600">{st.rsdPct.toFixed(2)}%</td>
                    <td><button type="button" onClick={() => setRows((p) => p.filter((_, i) => i !== ri))} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button></td>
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
// 1300. LABORATORY & RESEARCH DASHBOARD
// ============================================================================
const LabDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [counts, setCounts] = useState({samples: 0, eln: 0, calibrations: 0, overdueCal: 0, inventory: 0, temps: 0});
  const [backupData, setBackupData] = useState<Array<{id: string; kind: string}>>([]);

  useEffect(() => {
    const today = todayYmd();
    dbGetAll<{id: string; kind: string; nextDueYmd?: string}>('toolState').then((all) => {
      const lab = all.filter((x) => typeof x.kind === 'string' && x.kind.startsWith('b13_lab_'));
      setBackupData(lab);
      const cals = lab.filter((x) => x.kind === 'b13_lab_calibration');
      setCounts({
        samples: lab.filter((x) => x.kind === 'b13_lab_sample').length,
        eln: lab.filter((x) => x.kind === 'b13_lab_eln').length,
        calibrations: cals.length,
        overdueCal: cals.filter((c) => c.nextDueYmd && c.nextDueYmd < today).length,
        inventory: lab.filter((x) => x.kind === 'b13_lab_inventory').length,
        temps: lab.filter((x) => x.kind === 'b13_lab_temp').length,
      });
    });
  }, []);

  const links = [
    {id: 'b13-1276-scientific-significant-figures-calculator', label: 'Significant Figures'},
    {id: 'b13-1277-measurement-uncertainty-calculator', label: 'Measurement Uncertainty'},
    {id: 'b13-1281-molar-mass-calculator', label: 'Molar Mass Calculator'},
    {id: 'b13-1284-dilution-calculator', label: 'Dilution (C1V1=C2V2)'},
    {id: 'b13-1287-chemical-equation-balancer', label: 'Equation Balancer'},
    {id: 'b13-1289-limiting-reactant-calculator', label: 'Limiting Reactant'},
    {id: 'b13-1293-lab-sample-register', label: 'Sample Register'},
    {id: 'b13-1294-lab-experiment-logbook', label: 'Experiment Logbook (ELN)'},
    {id: 'b13-1295-lab-equipment-calibration-register', label: 'Calibration Register'},
    {id: 'b13-1298-scientific-graph-regression-workspace', label: 'Graph & Regression'},
    {id: 'math-statistics', label: 'Statistics Analyser (#074)'},
    {id: 'math-std-dev', label: 'Standard Deviation (#049)'},
  ];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Registered Samples</div><div className="text-2xl font-bold mt-1">{counts.samples}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">ELN Experiments</div><div className="text-2xl font-bold mt-1">{counts.eln}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Calibrations (Overdue)</div><div className={`text-2xl font-bold mt-1 ${counts.overdueCal > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{counts.calibrations} ({counts.overdueCal})</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Reagents &amp; Temp Logs</div><div className="text-2xl font-bold mt-1">{counts.inventory + counts.temps}</div></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">Laboratory &amp; Research Workspace</h3>
            <button type="button" onClick={() => downloadText(JSON.stringify(backupData, null, 2), 'lab-research-backup.json', 'application/json')} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Backup All Local Lab Records (JSON)</button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {links.map((lk) => (
              <button key={lk.id} type="button" onClick={() => onOpenTool?.(lk.id)} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-500 flex items-center justify-between text-left font-medium">
                <span>{lk.label}</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch13LabPartB(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b13-1289': return <LimitingReactantTool {...props} />;
    case 'b13-1290': return <TheoreticalYieldTool {...props} />;
    case 'b13-1291': return <PercentageYieldTool {...props} />;
    case 'b13-1292': return <DilutionSeriesTool {...props} />;
    case 'b13-1293': return <LabSampleRegisterTool {...props} />;
    case 'b13-1294': return <LabExperimentLogbookTool {...props} />;
    case 'b13-1295': return <LabCalibrationRegisterTool {...props} />;
    case 'b13-1296': return <LabInventoryManagerTool {...props} />;
    case 'b13-1297': return <LabTemperatureLogTool {...props} />;
    case 'b13-1298': return <RegressionWorkspaceTool {...props} />;
    case 'b13-1299': return <ResearchDataTableTool {...props} />;
    case 'b13-1300': return <LabDashboardTool {...props} />;
    default: return null;
  }
}
