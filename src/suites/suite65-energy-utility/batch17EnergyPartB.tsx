import React, {useMemo, useState} from 'react';
import {Zap} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbGetAll} from '../../storage/db';
import {todayYmd} from '../../utils/batch14Shared';
import {type ToolComponentProps} from '../../utils/toolHelpers';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice} from '../../utils/batch16Shared';
import {
  calcElectricityEmissions,
  calcGeneratorFuelAndRuntime,
  calcPowerFactorValues,
  calcThreePhasePower,
  calcTieredUtilityBill,
} from './batch17EnergyEngines';

const GeneratorTools: React.FC<{mode: 'fuel' | 'runtime'}> = ({mode}) => {
  const [tankL, setTankL] = useState(250);
  const [reservePct, setReservePct] = useState(15);
  const [burnRate, setBurnRate] = useState(12.5);
  const [plannedHrs, setPlannedHrs] = useState(10);
  const res = useMemo(() => calcGeneratorFuelAndRuntime({tankLitres: tankL, reservePct, burnRateLitresPerHr: burnRate}), [tankL, reservePct, burnRate]);
  const neededFuel = Number((plannedHrs * burnRate).toFixed(2));
  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Tank Capacity (L)</span><input type="number" value={tankL} onChange={(e) => setTankL(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Safety Reserve (%)</span><input type="number" value={reservePct} onChange={(e) => setReservePct(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Burn Rate (L/hr @ load)</span><input type="number" step="0.5" value={burnRate} onChange={(e) => setBurnRate(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        {mode === 'fuel' && <label className="space-y-1"><span className="text-slate-500">Planned Runtime (hrs)</span><input type="number" step="0.5" value={plannedHrs} onChange={(e) => setPlannedHrs(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.usableLitres} L</div><div className="font-sans text-slate-500">Usable Fuel (ex. {reservePct}% reserve)</div></div>
        <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold">{res.runtimeHours} hrs</div><div className="font-sans text-slate-600">Est Safe Runtime</div></div>
        {mode === 'fuel' && <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{neededFuel} L</div><div className="font-sans text-slate-500">Fuel Needed for {plannedHrs}h</div></div>}
      </div>
    </div>
  );
};

const PowerFactorAndThreePhaseTool: React.FC<{mode: 'pf' | '3p'}> = ({mode}) => {
  const [kw, setKw] = useState(45);
  const [pf, setPf] = useState(0.85);
  const [pfMode, setPfMode] = useState<'lagging' | 'leading'>('lagging');
  const [vl, setVl] = useState(400);
  const [il, setIl] = useState(65);
  const pfRes = useMemo(() => calcPowerFactorValues({realPowerKw: kw, powerFactor: pf, mode: pfMode}), [kw, pf, pfMode]);
  const tpRes = useMemo(() => calcThreePhasePower({lineVoltageV: vl, lineCurrentA: il, powerFactor: pf}), [vl, il, pf]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice tone="blue" text={mode === 'pf' ? 'Lagging (inductive) returns positive +kVAR and +θ; Leading (capacitive) returns negative −kVAR and −θ.' : 'Assumes balanced three-phase sinusoidal load: S = √3 · V_L · I_L, P = S · PF.'} />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        {mode === 'pf' ? (
          <>
            <label className="space-y-1"><span className="text-slate-500">Real Power P (kW)</span><input type="number" step="any" value={kw} onChange={(e) => setKw(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Power Factor (0–1]</span><input type="number" step="0.01" value={pf} onChange={(e) => setPf(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Sign Convention</span><select value={pfMode} onChange={(e) => setPfMode(e.target.value as 'lagging' | 'leading')} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="lagging">Lagging (Inductive +kVAR)</option><option value="leading">Leading (Capacitive -kVAR)</option></select></label>
          </>
        ) : (
          <>
            <label className="space-y-1"><span className="text-slate-500">Line-to-Line Voltage (V)</span><input type="number" step="any" value={vl} onChange={(e) => setVl(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Line Current (A)</span><input type="number" step="any" value={il} onChange={(e) => setIl(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Power Factor (0–1]</span><input type="number" step="0.01" value={pf} onChange={(e) => setPf(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </>
        )}
      </div>
      {mode === 'pf' ? (
        !pfRes.ok ? <div className="text-rose-600">{pfRes.error}</div> : (
          <div className="grid grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{pfRes.apparentKva} kVA</div><div className="font-sans text-slate-500">Apparent Power (S)</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{pfRes.reactiveKvar} kVAR</div><div className="font-sans text-slate-500">Reactive Power (Q)</div></div>
            <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold">{pfRes.phaseAngleDeg}°</div><div className="font-sans text-slate-600">Phase Angle θ</div></div>
          </div>
        )
      ) : (
        !tpRes.ok ? <div className="text-rose-600">{tpRes.error}</div> : (
          <div className="grid grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold">{tpRes.realPowerKw} kW</div><div className="font-sans text-slate-600">Active Power (P)</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{tpRes.apparentPowerKva} kVA</div><div className="font-sans text-slate-500">Apparent Power (S)</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{tpRes.reactivePowerKvar} kVAR</div><div className="font-sans text-slate-500">Reactive Power (Q)</div></div>
          </div>
        )
      )}
    </div>
  );
};

const CarbonAndWaterTools: React.FC<{mode: 'carbon' | 'waterBill' | 'multiCompare'}> = ({mode}) => {
  const [kwh, setKwh] = useState(500);
  const [factor, setFactor] = useState(0.41);
  const em = useMemo(() => calcElectricityEmissions(kwh, factor), [kwh, factor]);

  const [m3, setM3] = useState(28);
  const [wFixed, setWFixed] = useState(12);
  const wBill = useMemo(() => calcTieredUtilityBill({
    unitsConsumed: m3,
    fixedStandingCharge: wFixed,
    taxPct: 5,
    slabs: [{upToUnits: 10, ratePerUnit: 1.4, label: 'Lifeline (0–10 m³)'}, {upToUnits: 25, ratePerUnit: 2.2, label: 'Standard (11–25 m³)'}, {upToUnits: null, ratePerUnit: 3.4, label: 'High Band (25+ m³)'}],
  }), [m3, wFixed]);

  const [elecSpend, setElecSpend] = useState(145);
  const [waterSpend, setWaterSpend] = useState(48);
  const [gasSpend, setGasSpend] = useState(64);

  return (
    <div className="space-y-4 text-xs">
      {mode === 'carbon' && (
        <>
          <SuiteNotice tone="blue" text="Grid intensity defaults to ~0.41 kgCO2e/kWh (2025 indicative mixed-grid reference). Replace with your regional utility's published factor." />
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 gap-3">
            <label className="space-y-1"><span className="text-slate-500">Electricity (kWh)</span><input type="number" value={kwh} onChange={(e) => setKwh(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Grid Factor (kgCO2e/kWh)</span><input type="number" step="0.01" value={factor} onChange={(e) => setFactor(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-2 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{em.kgCo2e} kg CO2e</div><div className="font-sans text-slate-500">Scope 2 Estimate</div></div>
            <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold">{em.metricTonnesCo2e} t CO2e</div><div className="font-sans text-slate-600">Metric Tonnes</div></div>
          </div>
        </>
      )}
      {mode === 'waterBill' && (
        <>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 gap-3">
            <label className="space-y-1"><span className="text-slate-500">Water Consumed (m³)</span><input type="number" value={m3} onChange={(e) => setM3(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Service Standing Charge</span><input type="number" value={wFixed} onChange={(e) => setWFixed(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-4 font-mono">
            <div className="text-lg font-bold">Total Estimated Water Bill: {wBill.totalBill.toFixed(2)}</div>
            <div className="font-sans text-slate-600 mt-1">{wBill.tierRows.map((t) => `${t.label}: ${t.units} m³ = ${t.amount}`).join(' · ')}</div>
          </div>
        </>
      )}
      {mode === 'multiCompare' && (
        <>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-3 gap-3">
            <label className="space-y-1"><span className="text-slate-500">Electricity Spend</span><input type="number" value={elecSpend} onChange={(e) => setElecSpend(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Water Spend</span><input type="number" value={waterSpend} onChange={(e) => setWaterSpend(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Gas Spend</span><input type="number" value={gasSpend} onChange={(e) => setGasSpend(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <MiniBarSvgChart data={[
              {label: 'Electricity', value: elecSpend, color: '#2563eb'},
              {label: 'Gas / Heating', value: gasSpend, color: '#f59e0b'},
              {label: 'Water', value: waterSpend, color: '#06b6d4'},
            ]} />
          </div>
        </>
      )}
    </div>
  );
};

const EnergyDashboardTool: React.FC<{onOpenTool?: (id: string) => void}> = ({onOpenTool}) => {
  const [counts, setCounts] = useState({elecMeters: 0, appliances: 0, waterMeters: 0, gasMeters: 0, budgets: 0});
  React.useEffect(() => {
    Promise.all([dbGetAll('environment'), dbGetAll('finance')]).then(([e, f]) => {
      const k = (arr: Array<{kind?: string}>, kind: string) => arr.filter((x) => x.kind === kind).length;
      setCounts({elecMeters: k(e, 'b17_eng_elec_meter'), appliances: k(e, 'b17_eng_appliance'), waterMeters: k(e, 'b17_eng_water_meter'), gasMeters: k(e, 'b17_eng_gas_meter'), budgets: k(f, 'b17_eng_budget')});
    });
  }, []);
  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {Object.entries(counts).map(([k, v]) => (
          <div key={k} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold font-mono">{v}</div><div className="capitalize text-slate-500">{k}</div></div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {[
          ['b17-1627-electricity-bill-breakdown-analyser', 'Electricity Bill'],
          ['b17-1632-solar-panel-output-estimator', 'Solar PV Estimator'],
          ['b17-1633-solar-panel-string-configuration-calculator', 'String Sizing'],
          ['b17-1641-power-factor-calculator', 'Power Factor'],
          ['b17-1642-three-phase-power-calculator', '3-Phase Power'],
        ].map(([id, label]) => (
          <button key={id} type="button" onClick={() => onOpenTool?.(id)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 inline-flex items-center gap-1.5"><Zap className="w-3.5 h-3.5 text-amber-500" /> {label}</button>
        ))}
      </div>
    </div>
  );
};

export function renderBatch17EnergyPartB(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  if (!['b17-1638', 'b17-1639', 'b17-1640', 'b17-1641', 'b17-1642', 'b17-1643', 'b17-1644', 'b17-1645', 'b17-1646', 'b17-1647', 'b17-1648', 'b17-1649', 'b17-1650'].includes(k)) return null;
  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      {k === 'b17-1638' && <GeneratorTools mode="fuel" />}
      {k === 'b17-1639' && <GeneratorTools mode="runtime" />}
      {k === 'b17-1640' && (
        <GenericCrudRegister store="environment" kind="b17_eng_load_sched" title="Electrical Load Schedule Builder" filenamePrefix="electrical-load-schedule" fields={[
          {key: 'circuitId', label: 'Circuit / Panel Ref', required: true},
          {key: 'loadDescription', label: 'Equipment / Circuit Description', required: true},
          {key: 'connectedKw', label: 'Connected Load (kW)', type: 'number', required: true, defaultValue: 3.5},
          {key: 'demandFactor', label: 'Demand Factor (0.1–1.0)', type: 'number', defaultValue: 0.8},
        ]} summaryMetrics={(items) => {
          const conn = items.reduce((s, i) => s + Number(i.connectedKw || 0), 0);
          const dem = items.reduce((s, i) => s + Number(i.connectedKw || 0) * Number(i.demandFactor || 1), 0);
          return [{label: 'Connected kW', value: conn.toFixed(2)}, {label: 'Diversified Demand kW', value: dem.toFixed(2)}];
        }} />
      )}
      {k === 'b17-1641' && <PowerFactorAndThreePhaseTool mode="pf" />}
      {k === 'b17-1642' && <PowerFactorAndThreePhaseTool mode="3p" />}
      {k === 'b17-1643' && <CarbonAndWaterTools mode="carbon" />}
      {k === 'b17-1644' && (
        <GenericCrudRegister store="environment" kind="b17_eng_water_meter" title="Water Meter Reading Register" filenamePrefix="water-meters" fields={[
          {key: 'meterId', label: 'Water Meter ID', required: true},
          {key: 'readingDate', label: 'Reading Date', type: 'date', required: true, defaultValue: todayYmd()},
          {key: 'prevM3', label: 'Previous Reading (m³)', type: 'number', defaultValue: 410},
          {key: 'currM3', label: 'Current Reading (m³)', type: 'number', required: true, defaultValue: 434},
        ]} extraBadges={(it) => <span className="px-2 py-0.5 rounded bg-cyan-100 text-cyan-800 font-mono">{Math.max(0, Number(it.currM3 || 0) - Number(it.prevM3 || 0))} m³</span>} />
      )}
      {k === 'b17-1645' && <CarbonAndWaterTools mode="waterBill" />}
      {k === 'b17-1646' && (
        <GenericCrudRegister store="environment" kind="b17_eng_water_leak" title="Water Leak Observation Log" filenamePrefix="water-leak-log" notice="Manual observation log for suspected drips, overnight meter movement, or plumbing inspections — does NOT automatically detect pipe leaks." fields={[
          {key: 'location', label: 'Fixture / Valve / Zone', required: true},
          {key: 'observedDate', label: 'Observed Date', type: 'date', defaultValue: todayYmd()},
          {key: 'severity', label: 'Severity', type: 'select', options: ['Minor Drip', 'Continuous Leak', 'Overnight Meter Creep', 'Resolved']},
          {key: 'estLossLph', label: 'Est Loss (L/hr)', type: 'number', defaultValue: 0},
          {key: 'notes', label: 'Repair Notes', type: 'textarea', hideInTable: true},
        ]} />
      )}
      {k === 'b17-1647' && (
        <GenericCrudRegister store="environment" kind="b17_eng_gas_meter" title="Gas Meter Consumption Register" filenamePrefix="gas-consumption" notice="Applies configurable m³-to-kWh conversion factor (typical ≈ 10.55–11.2 kWh/m³ depending on calorific value)." fields={[
          {key: 'meterId', label: 'Gas Meter ID', required: true},
          {key: 'readingDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
          {key: 'volumeM3', label: 'Consumed Volume (m³)', type: 'number', required: true, defaultValue: 85},
          {key: 'convFactor', label: 'kWh / m³ Factor', type: 'number', defaultValue: 10.8},
        ]} extraBadges={(it) => <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-mono">{(Number(it.volumeM3 || 0) * Number(it.convFactor || 10.8)).toFixed(1)} kWh</span>} />
      )}
      {k === 'b17-1648' && (
        <GenericCrudRegister store="finance" kind="b17_eng_budget" title="Utility Budget Forecast Planner" filenamePrefix="utility-budgets" fields={[
          {key: 'monthLabel', label: 'Period (YYYY-MM)', required: true, defaultValue: todayYmd().slice(0, 7)},
          {key: 'utilityType', label: 'Utility', type: 'select', options: ['Electricity', 'Water', 'Gas', 'District Heating', 'All Combined']},
          {key: 'forecastAmount', label: 'Forecast Budget', type: 'number', required: true, defaultValue: 250},
          {key: 'actualAmount', label: 'Actual Billed', type: 'number', defaultValue: 0},
        ]} extraBadges={(it) => {
          const diff = Number(it.actualAmount || 0) - Number(it.forecastAmount || 0);
          return <span className={`px-2 py-0.5 rounded font-mono ${diff > 0 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>{diff > 0 ? `+${diff.toFixed(2)} over` : `${diff.toFixed(2)} vs plan`}</span>;
        }} />
      )}
      {k === 'b17-1649' && <CarbonAndWaterTools mode="multiCompare" />}
      {k === 'b17-1650' && <EnergyDashboardTool onOpenTool={props.onOpenTool} />}
    </ToolShell>
  );
}
