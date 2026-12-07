import React, {useMemo, useState} from 'react';
import {Bell, Fish, Plus, Trash2} from 'lucide-react';
import {addDaysYmd} from '../suite88-field-service/batch23FieldEngines';
import {createSharedReminderB14, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {useApp} from '../../storage/settingsContext';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {
  analyseWaterQualitySeries,
  calcAerationPlan,
  calcFisheriesProfit,
  calcPondVolume,
  calcWaterExchange,
} from './batch23FishEngines';

export function renderBatch23FishPartB({tool, onOpenTool}: ToolComponentProps): React.ReactElement | null {
  const k = tool.componentKey;
  if (k === 'b23-2263') return <FishMortalityRegister />;
  if (k === 'b23-2264') return <AquacultureWaterQualityLog />;
  if (k === 'b23-2265') return <WaterQualityTrendAnalyser />;
  if (k === 'b23-2266') return <PondWaterVolumeCalculator />;
  if (k === 'b23-2267') return <AquacultureWaterExchangeCalculator />;
  if (k === 'b23-2268') return <AerationRuntimePlanner />;
  if (k === 'b23-2269') return <FishFarmElectricityCostCalculator />;
  if (k === 'b23-2270') return <DiseaseObservationRegister />;
  if (k === 'b23-2271') return <FishFarmTreatmentLog />;
  if (k === 'b23-2272') return <AquacultureEquipmentMaintenanceRegister />;
  if (k === 'b23-2273') return <FishHarvestSalesRegister />;
  if (k === 'b23-2274') return <FisheriesProductionProfitCalculator />;
  if (k === 'b23-2275') return <FisheriesDashboard onOpenTool={onOpenTool} />;
  return null;
}

function FishMortalityRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fish_mortality"
      title="Fish Mortality Register"
      filenamePrefix="fish-mortality-register"
      notice="Log daily fish mortalities per pond or cage with observed circumstances for farm records and survival analysis."
      noticeTone="slate"
      fields={[
        {key: 'logDate', label: 'Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'pondId', label: 'Pond / Cage ID', required: true, placeholder: 'POND-A1'},
        {key: 'deadCount', label: 'Mortality Count', type: 'number', required: true, defaultValue: 12},
        {key: 'avgSizeG', label: 'Approx Avg Weight (g)', type: 'number', defaultValue: 120},
        {key: 'notes', label: 'Observed Circumstances', placeholder: 'Post-transfer handling stress'},
      ]}
      validateBeforeSave={(draft) => (Number(draft.deadCount || 0) < 0 ? 'Mortality count cannot be negative.' : null)}
      summaryMetrics={(items) => [
        {label: 'Mortality Entries', value: items.length},
        {label: 'Total Dead Count', value: items.reduce((s, i) => s + Number(i.deadCount || 0), 0).toLocaleString()},
      ]}
    />
  );
}

function AquacultureWaterQualityLog() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fish_water_quality"
      title="Aquaculture Water Quality Log"
      filenamePrefix="aquaculture-water-quality"
      notice="Manual field-test log ONLY: enter actual measured thermometer, pH meter, dissolved oxygen, salinity, or test-kit readings locally."
      noticeTone="amber"
      fields={[
        {key: 'measureDate', label: 'Measurement Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'pondId', label: 'Pond / Tank Ref', required: true, placeholder: 'POND-A1'},
        {key: 'tempC', label: 'Temp (°C)', type: 'number', defaultValue: 27.5},
        {key: 'ph', label: 'pH', type: 'number', defaultValue: 7.6},
        {key: 'doMgL', label: 'Dissolved O₂ (mg/L)', type: 'number', defaultValue: 5.8},
        {key: 'salinityPpt', label: 'Salinity (ppt)', type: 'number', defaultValue: 0},
        {key: 'ammoniaMgL', label: 'TAN Ammonia (mg/L)', type: 'number', defaultValue: 0.1},
        {key: 'nitriteMgL', label: 'Nitrite (mg/L)', type: 'number', defaultValue: 0.05},
      ]}
      summaryMetrics={(items) => [{label: 'Manual Water Logs', value: items.length}]}
    />
  );
}

function WaterQualityTrendAnalyser() {
  const [paramName, setParamName] = useState('Dissolved Oxygen (mg/L)');
  const [minSafe, setMinSafe] = useState(4.5);
  const [maxSafe, setMaxSafe] = useState(12.0);
  const [rawSeries, setRawSeries] = useState('Mon-AM, 5.4\nTue-AM, 5.1\nWed-AM, 4.1\nThu-AM, 4.8\nFri-AM, 5.6');

  const parsed = useMemo(() => {
    const out: Array<{label: string; value: number}> = [];
    for (const line of rawSeries.split('\n')) {
      const parts = line.split(/[,\t]/).map((s) => s.trim());
      if (parts.length >= 2) {
        const val = Number(parts[1]);
        if (Number.isFinite(val)) out.push({label: parts[0], value: val});
      }
    }
    return out;
  }, [rawSeries]);

  const stats = useMemo(() => analyseWaterQualitySeries(parsed, minSafe, maxSafe), [parsed, minSafe, maxSafe]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Analyses ONLY user-entered or pasted CSV measurements against your configured safe range—does not fabricate sensor readings." tone="amber" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1"><span className="font-semibold">Parameter Label</span><input value={paramName} onChange={(e) => setParamName(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="font-semibold">Min Threshold</span><input type="number" step="0.1" value={minSafe} onChange={(e) => setMinSafe(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="font-semibold">Max Threshold</span><input type="number" step="0.1" value={maxSafe} onChange={(e) => setMaxSafe(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        <textarea rows={4} value={rawSeries} onChange={(e) => setRawSeries(e.target.value)} placeholder="Label, Value per line" className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{stats.avg}</div><div className="text-[11px] text-slate-500">Mean ({paramName})</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{stats.min} / {stats.max}</div><div className="text-[11px] text-slate-500">Min / Max</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{stats.count}</div><div className="text-[11px] text-slate-500">Samples Analysed</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className={`text-lg font-bold font-mono ${stats.outOfRangeCount > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{stats.outOfRangeCount}</div><div className="text-[11px] text-slate-500">Out-of-Range Flags</div></div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <MiniBarSvgChart data={stats.evaluated.map((e) => ({label: e.label, value: e.value, color: e.inRange ? '#2563eb' : '#dc2626'}))} />
      </div>
    </div>
  );
}

function PondWaterVolumeCalculator() {
  const [shape, setShape] = useState<'rectangular' | 'circular' | 'trapezoidal'>('rectangular');
  const [lengthM, setLengthM] = useState(50);
  const [widthM, setWidthM] = useState(20);
  const [bottomLengthM, setBottomLengthM] = useState(44);
  const [bottomWidthM, setBottomWidthM] = useState(14);
  const [radiusM, setRadiusM] = useState(6);
  const [depthM, setDepthM] = useState(1.5);

  const res = useMemo(
    () => calcPondVolume({shape, lengthM, widthM, bottomLengthM, bottomWidthM, radiusM, depthM}),
    [shape, lengthM, widthM, bottomLengthM, bottomWidthM, radiusM, depthM]
  );

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label className="space-y-1">
            <span className="font-semibold">Pond Shape</span>
            <select value={shape} onChange={(e) => setShape(e.target.value as 'rectangular' | 'circular' | 'trapezoidal')} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="rectangular">Rectangular (L × W × D)</option>
              <option value="circular">Circular Tank (π × r² × D)</option>
              <option value="trapezoidal">Trapezoidal Sloped Pond</option>
            </select>
          </label>
          {shape === 'circular' ? (
            <label className="space-y-1"><span className="font-semibold">Radius (m)</span><input type="number" step="0.1" min={0} value={radiusM} onChange={(e) => setRadiusM(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          ) : (
            <>
              <label className="space-y-1"><span className="font-semibold">Top Length (m)</span><input type="number" step="0.1" min={0} value={lengthM} onChange={(e) => setLengthM(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <label className="space-y-1"><span className="font-semibold">Top Width (m)</span><input type="number" step="0.1" min={0} value={widthM} onChange={(e) => setWidthM(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            </>
          )}
          <label className="space-y-1"><span className="font-semibold">Water Depth (m)</span><input type="number" step="0.1" min={0} value={depthM} onChange={(e) => setDepthM(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        {shape === 'trapezoidal' && (
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1"><span className="font-semibold">Bottom Length (m)</span><input type="number" step="0.1" min={0} value={bottomLengthM} onChange={(e) => setBottomLengthM(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label className="space-y-1"><span className="font-semibold">Bottom Width (m)</span><input type="number" step="0.1" min={0} value={bottomWidthM} onChange={(e) => setBottomWidthM(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{res.surfaceAreaM2.toLocaleString()} m²</div><div className="text-[11px] text-slate-500">Water Surface Area</div></div>
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4"><div className="text-2xl font-bold font-mono text-blue-700 dark:text-blue-300">{res.volumeM3.toLocaleString()} m³</div><div className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">Total Water Volume</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{res.volumeLitres.toLocaleString()} L</div><div className="text-[11px] text-slate-500">Volume in Litres</div></div>
      </div>
    </div>
  );
}

function AquacultureWaterExchangeCalculator() {
  const [pondVolM3, setPondVolM3] = useState(1500);
  const [exchangePct, setExchangePct] = useState(15);
  const [pumpFlowM3Hr, setPumpFlowM3Hr] = useState(50);

  const res = useMemo(() => calcWaterExchange(pondVolM3, exchangePct, pumpFlowM3Hr), [pondVolM3, exchangePct, pumpFlowM3Hr]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1"><span className="font-semibold">Pond Volume (m³)</span><input type="number" min={0} value={pondVolM3} onChange={(e) => setPondVolM3(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Exchange Rate (%)</span><input type="number" min={0} max={100} value={exchangePct} onChange={(e) => setExchangePct(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Pump Flow Rate (m³/hr)</span><input type="number" min={0} value={pumpFlowM3Hr} onChange={(e) => setPumpFlowM3Hr(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4"><div className="text-2xl font-bold font-mono text-blue-700 dark:text-blue-300">{res.exchangeVolumeM3} m³</div><div className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">Replacement Volume</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{res.exchangeLitres.toLocaleString()} L</div><div className="text-[11px] text-slate-500">Replacement Litres</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{res.pumpHours} hrs</div><div className="text-[11px] text-slate-500">Estimated Pump Runtime</div></div>
      </div>
    </div>
  );
}

function AerationRuntimePlanner() {
  const [units, setUnits] = useState(4);
  const [kw, setKw] = useState(1.5);
  const [hoursDay, setHoursDay] = useState(12);
  const [days, setDays] = useState(30);
  const [rate, setRate] = useState(0.18);

  const res = useMemo(() => calcAerationPlan(units, kw, hoursDay, days, rate), [units, kw, hoursDay, days, rate]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
        <label className="space-y-1"><span className="font-semibold">Aerator Units</span><input type="number" min={0} value={units} onChange={(e) => setUnits(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Power / Unit (kW)</span><input type="number" step="0.1" min={0} value={kw} onChange={(e) => setKw(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Hours / Day</span><input type="number" step="0.5" min={0} max={24} value={hoursDay} onChange={(e) => setHoursDay(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Days</span><input type="number" min={1} value={days} onChange={(e) => setDays(Number(e.target.value) || 1)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Tariff / kWh</span><input type="number" step="0.01" min={0} value={rate} onChange={(e) => setRate(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{res.dailyKwh} kWh</div><div className="text-[11px] text-slate-500">Daily Aeration Energy</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{res.totalKwh.toLocaleString()} kWh</div><div className="text-[11px] text-slate-500">{days}-Day Energy Total</div></div>
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4"><div className="text-2xl font-bold font-mono text-blue-700 dark:text-blue-300">{res.totalCost.toLocaleString()}</div><div className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">Operating Cost</div></div>
      </div>
    </div>
  );
}

function FishFarmElectricityCostCalculator() {
  const [tariff, setTariff] = useState(0.18);
  const [days, setDays] = useState(30);
  const [items, setItems] = useState([
    {id: 'e1', name: 'Paddlewheel Aerators (4×1.5 kW)', kw: 6.0, hoursDay: 12},
    {id: 'e2', name: 'Intake Water Pump (5.5 kW)', kw: 5.5, hoursDay: 4},
    {id: 'e3', name: 'Auto Feeders & Lighting', kw: 0.8, hoursDay: 10},
  ]);

  const rows = useMemo(
    () =>
      items.map((it) => {
        const kwh = it.kw * it.hoursDay * days;
        return {...it, totalKwh: Number(kwh.toFixed(2)), cost: Number((kwh * tariff).toFixed(2))};
      }),
    [items, days, tariff]
  );
  const sumKwh = rows.reduce((s, r) => s + r.totalKwh, 0);
  const sumCost = rows.reduce((s, r) => s + r.cost, 0);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-1.5"><span>Tariff / kWh:</span><input type="number" step="0.01" value={tariff} onChange={(e) => setTariff(Number(e.target.value) || 0)} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="inline-flex items-center gap-1.5"><span>Billing Days:</span><input type="number" min={1} value={days} onChange={(e) => setDays(Number(e.target.value) || 1)} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <button type="button" onClick={() => setItems((p) => [...p, {id: makeB14Id('el'), name: 'Blower / Pump', kw: 2, hoursDay: 6}])} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add Equipment</button>
        </div>
        {items.map((it) => (
          <div key={it.id} className="grid grid-cols-12 gap-2 items-center">
            <input value={it.name} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, name: e.target.value} : x)))} className="col-span-6 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" step="0.1" value={it.kw} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, kw: Number(e.target.value) || 0} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" step="0.5" value={it.hoursDay} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, hoursDay: Number(e.target.value) || 0} : x)))} className="col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))} className="col-span-1 text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{sumKwh.toFixed(1)} kWh</div><div className="text-[11px] text-slate-500">Total Energy ({days} days)</div></div>
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4"><div className="text-2xl font-bold font-mono text-blue-700 dark:text-blue-300">{sumCost.toFixed(2)}</div><div className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">Total Electricity Cost</div></div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <MiniBarSvgChart data={rows.map((r) => ({label: r.name, value: r.cost, color: '#2563eb'}))} />
      </div>
    </div>
  );
}

function DiseaseObservationRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fish_disease_obs"
      title="Aquaculture Disease Observation Register"
      filenamePrefix="fish-disease-observations"
      notice="Farm observation log ONLY: record visual signs, mortality spikes, and aquatic veterinary laboratory sample references. Does NOT diagnose fish diseases."
      noticeTone="amber"
      fields={[
        {key: 'obsDate', label: 'Observation Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'pondId', label: 'Affected Pond / Cage', required: true, placeholder: 'POND-B2'},
        {key: 'species', label: 'Species', required: true, placeholder: 'Rohu / Tilapia'},
        {key: 'signs', label: 'Observed Behaviour / Visual Signs', required: true, placeholder: 'Surface gasping / reduced feeding'},
        {key: 'vetSampleRef', label: 'Vet / Lab Consultation Ref', placeholder: 'VET-2026-019 (Required for diagnosis)'},
      ]}
      summaryMetrics={(items) => [{label: 'Observation Logs', value: items.length}]}
    />
  );
}

function FishFarmTreatmentLog() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fish_treatment"
      title="Fish Farm Treatment & Intervention Log"
      filenamePrefix="fish-treatment-log"
      notice="Compliance record ONLY: log aquatic treatments and withdrawal periods advised by a qualified veterinarian/specialist. Does NOT recommend medication or dosages."
      noticeTone="amber"
      fields={[
        {key: 'treatDate', label: 'Intervention Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'pondId', label: 'Pond / Tank Ref', required: true, placeholder: 'POND-B2'},
        {key: 'prescriberRef', label: 'Vet / Specialist Rx Ref', required: true, placeholder: 'DR-AQ-442'},
        {key: 'intervention', label: 'Approved Intervention Logged', required: true, placeholder: 'Salt bath / Probiotic per vet note'},
        {key: 'withdrawalDays', label: 'Withdrawal Period (Days)', type: 'number', defaultValue: 14},
      ]}
      extraBadges={(item) => {
        const clearYmd = addDaysYmd(String(item.treatDate || todayYmd()), Number(item.withdrawalDays || 0));
        return <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">Clearance: {clearYmd}</span>;
      }}
      summaryMetrics={(items) => [{label: 'Logged Interventions', value: items.length}]}
    />
  );
}

function AquacultureEquipmentMaintenanceRegister() {
  const {showToast} = useApp();
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fish_equip_maint"
      title="Aquaculture Equipment Maintenance Register"
      filenamePrefix="fish-equipment-maintenance"
      notice="Track aerators, water pumps, generators, feeders, and nets along with service intervals and Notification Center reminders."
      noticeTone="blue"
      fields={[
        {key: 'equipId', label: 'Equipment Tag', required: true, placeholder: 'AER-04'},
        {key: 'equipName', label: 'Equipment Name', required: true, placeholder: '2HP Paddlewheel Aerator'},
        {key: 'lastServiceDate', label: 'Last Service', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'intervalDays', label: 'Interval (Days)', type: 'number', defaultValue: 60},
        {key: 'status', label: 'Condition', type: 'select', options: ['Operational', 'Due Service', 'Under Repair', 'Standby']},
      ]}
      extraBadges={(item) => {
        const due = addDaysYmd(String(item.lastServiceDate || todayYmd()), Number(item.intervalDays || 60));
        return (
          <button
            type="button"
            onClick={async () => {
              await createSharedReminderB14({
                title: `Farm Equip Service: ${String(item.equipName)}`,
                date: due,
                description: `Tag: ${String(item.equipId)}`,
              });
              showToast(`Maintenance reminder saved for ${due}.`, 'success');
            }}
            className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-semibold inline-flex items-center gap-1"
          >
            <Bell className="w-3 h-3" /> Due {due}
          </button>
        );
      }}
      summaryMetrics={(items) => [{label: 'Equipment Assets', value: items.length}]}
    />
  );
}

function FishHarvestSalesRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fish_sales"
      title="Fish Harvest & Sales Register"
      filenamePrefix="fish-harvest-sales"
      notice="Log harvested quantities, grades, buyers, unit prices, and total sales value locally."
      noticeTone="blue"
      fields={[
        {key: 'harvestDate', label: 'Harvest Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'pondId', label: 'Pond / Batch', required: true, placeholder: 'POND-A1'},
        {key: 'buyer', label: 'Buyer / Market', required: true, placeholder: 'Metro Fish Wholesale'},
        {key: 'weightKg', label: 'Harvest Weight (kg)', type: 'number', required: true, defaultValue: 1250},
        {key: 'pricePerKg', label: 'Unit Price / kg', type: 'number', required: true, defaultValue: 3.4},
      ]}
      extraBadges={(item) => (
        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono font-semibold">
          Rev: {(Number(item.weightKg || 0) * Number(item.pricePerKg || 0)).toFixed(2)}
        </span>
      )}
      summaryMetrics={(items) => [
        {label: 'Harvest Lots', value: items.length},
        {label: 'Total Weight (kg)', value: items.reduce((s, i) => s + Number(i.weightKg || 0), 0).toLocaleString()},
        {label: 'Total Sales Value', value: items.reduce((s, i) => s + Number(i.weightKg || 0) * Number(i.pricePerKg || 0), 0).toFixed(2)},
      ]}
    />
  );
}

function FisheriesProductionProfitCalculator() {
  const [fingerlingsCost, setFingerlingsCost] = useState(450);
  const [feedCost, setFeedCost] = useState(2100);
  const [labourCost, setLabourCost] = useState(800);
  const [energyCost, setEnergyCost] = useState(420);
  const [equipmentCost, setEquipmentCost] = useState(180);
  const [transportOtherCost, setTransportOtherCost] = useState(150);
  const [harvestedKg, setHarvestedKg] = useState(1400);
  const [salePricePerKg, setSalePricePerKg] = useState(3.8);

  const res = useMemo(
    () =>
      calcFisheriesProfit({
        fingerlingsCost,
        feedCost,
        labourCost,
        energyCost,
        equipmentCost,
        transportOtherCost,
        harvestedKg,
        salePricePerKg,
      }),
    [fingerlingsCost, feedCost, labourCost, energyCost, equipmentCost, transportOtherCost, harvestedKg, salePricePerKg]
  );

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label className="space-y-1"><span className="font-semibold">Seed / Fingerlings</span><input type="number" min={0} value={fingerlingsCost} onChange={(e) => setFingerlingsCost(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Feed Cost</span><input type="number" min={0} value={feedCost} onChange={(e) => setFeedCost(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Labour Cost</span><input type="number" min={0} value={labourCost} onChange={(e) => setLabourCost(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Energy / Power</span><input type="number" min={0} value={energyCost} onChange={(e) => setEnergyCost(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Equipment / Maint</span><input type="number" min={0} value={equipmentCost} onChange={(e) => setEquipmentCost(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Transport / Other</span><input type="number" min={0} value={transportOtherCost} onChange={(e) => setTransportOtherCost(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Harvested Weight (kg)</span><input type="number" min={0} value={harvestedKg} onChange={(e) => setHarvestedKg(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Sale Price / kg</span><input type="number" step="0.1" min={0} value={salePricePerKg} onChange={(e) => setSalePricePerKg(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.totalCost.toLocaleString()}</div><div className="text-[11px] text-slate-500">Total Cost</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.totalRevenue.toLocaleString()}</div><div className="text-[11px] text-slate-500">Total Revenue</div></div>
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold font-mono text-blue-700 dark:text-blue-300">{res.netProfit.toLocaleString()}</div><div className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">Net Profit</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.marginPct}%</div><div className="text-[11px] text-slate-500">Profit Margin</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.breakEvenPricePerKg}/kg</div><div className="text-[11px] text-slate-500">Break-Even Price</div></div>
      </div>
    </div>
  );
}

const SUITE_90_SHORTCUTS: Array<[string, string]> = [
  ['b23-2251-fish-farm-site-register', '2251 · Fish Farm Site Register'],
  ['b23-2252-aquaculture-pond-register', '2252 · Aquaculture Pond Register'],
  ['b23-2253-fish-species-catalogue-manager', '2253 · Fish Species Catalogue'],
  ['b23-2254-fish-stocking-calculator', '2254 · Fish Stocking Calculator'],
  ['b23-2255-fish-stock-population-register', '2255 · Stock Population Register'],
  ['b23-2256-fish-growth-measurement-log', '2256 · Growth Measurement Log'],
  ['b23-2257-fish-growth-rate-calculator', '2257 · Growth Rate Calculator'],
  ['b23-2258-aquaculture-feed-requirement-calculator', '2258 · Feed Requirement Calc'],
  ['b23-2259-fish-feed-inventory-manager', '2259 · Feed Inventory Manager'],
  ['b23-2260-fish-feeding-schedule-planner', '2260 · Feeding Schedule Planner'],
  ['b23-2261-aquaculture-feed-conversion-ratio-calculator', '2261 · FCR Calculator'],
  ['b23-2262-fish-harvest-quantity-calculator', '2262 · Harvest Quantity Calc'],
  ['b23-2263-fish-mortality-register', '2263 · Fish Mortality Register'],
  ['b23-2264-aquaculture-water-quality-log', '2264 · Water Quality Log'],
  ['b23-2265-aquaculture-water-quality-trend-analyser', '2265 · Water Quality Trends'],
  ['b23-2266-pond-water-volume-calculator', '2266 · Pond Water Volume Calc'],
  ['b23-2267-aquaculture-water-exchange-calculator', '2267 · Water Exchange Calc'],
  ['b23-2268-aquaculture-aeration-runtime-planner', '2268 · Aeration Runtime Planner'],
  ['b23-2269-fish-farm-electricity-cost-calculator', '2269 · Farm Electricity Cost'],
  ['b23-2270-aquaculture-disease-observation-register', '2270 · Disease Observation Log'],
  ['b23-2271-fish-farm-treatment-and-intervention-log', '2271 · Treatment & Withdrawal Log'],
  ['b23-2272-aquaculture-equipment-maintenance-register', '2272 · Equipment Maintenance'],
  ['b23-2273-fish-harvest-and-sales-register', '2273 · Harvest & Sales Register'],
  ['b23-2274-fisheries-production-cost-and-profit-calculator', '2274 · Production Profit Calc'],
];

function FisheriesDashboard({onOpenTool}: {onOpenTool?: (toolId: string) => void}) {
  const ponds = useLocalKindStore<{id: string; kind: string}>('business', 'b23_fish_pond');
  const pops = useLocalKindStore<{id: string; kind: string}>('business', 'b23_fish_pop');
  const wqLogs = useLocalKindStore<{id: string; kind: string}>('business', 'b23_fish_water_quality');
  const harvests = useLocalKindStore<{id: string; kind: string}>('business', 'b23_fish_sales');

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-2xl font-bold font-mono">{ponds.items.length}</div><div className="text-[11px] text-slate-500">Registered Ponds</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-2xl font-bold font-mono">{pops.items.length}</div><div className="text-[11px] text-slate-500">Stocked Batches</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-2xl font-bold font-mono">{wqLogs.items.length}</div><div className="text-[11px] text-slate-500">Water Quality Logs</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-2xl font-bold font-mono">{harvests.items.length}</div><div className="text-[11px] text-slate-500">Harvest & Sales Lots</div></div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <h3 className="font-semibold mb-3 inline-flex items-center gap-1.5">
          <Fish className="w-4 h-4 text-blue-600" /> Fisheries & Aquaculture Shortcuts (#2251–#2274)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {SUITE_90_SHORTCUTS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onOpenTool?.(id)}
              className="text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-400 hover:bg-blue-50/50 dark:hover:bg-blue-950/20 font-medium transition-colors"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
