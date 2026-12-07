import React, {useMemo, useState} from 'react';
import {Download, Plus, Trash2} from 'lucide-react';
import {buildCsv, makeB14Id} from '../../utils/batch14Shared';
import {GenericCrudRegister, SuiteNotice} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcDyeRecipe,
  calcFabricConsumption,
  calcFabricGsm,
  calcYarnRequirement,
  compareColoursLab,
  convertFabricLengthWeight,
  convertYarnCount,
  type YarnUnit,
} from './batch23TextileEngines';

export function renderBatch23TextilePartA({tool}: ToolComponentProps): React.ReactElement | null {
  const k = tool.componentKey;
  if (k === 'b23-2276') return <TextileFabricCatalogueManager />;
  if (k === 'b23-2277') return <FabricConsumptionCalculator />;
  if (k === 'b23-2278') return <FabricGsmCalculator />;
  if (k === 'b23-2279') return <FabricLengthWeightConverter />;
  if (k === 'b23-2280') return <TextileYarnCountConverter />;
  if (k === 'b23-2281') return <YarnRequirementCalculator />;
  if (k === 'b23-2282') return <TextileDyeRecipeCalculator />;
  if (k === 'b23-2283') return <TextileColourBatchRegister />;
  if (k === 'b23-2284') return <TextileColourComparisonWorkspace />;
  if (k === 'b23-2285') return <GarmentMeasurementChartBuilder />;
  if (k === 'b23-2286') return <GarmentSizeGradingCalculator />;
  if (k === 'b23-2287') return <GarmentPatternPieceRegister />;
  return null;
}

function TextileFabricCatalogueManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_tex_fabric_cat"
      title="Textile Fabric Catalogue Manager"
      filenamePrefix="textile-fabric-catalogue"
      notice="Maintain fabric SKU references, fibre composition, weave/knit construction, width, GSM weight, supplier, and stock locally."
      noticeTone="blue"
      fields={[
        {key: 'fabricCode', label: 'Fabric Code', required: true, placeholder: 'FAB-COT-180'},
        {key: 'fabricName', label: 'Fabric Name', required: true, placeholder: 'Combed Cotton Single Jersey'},
        {key: 'composition', label: 'Composition', required: true, placeholder: '100% Combed Cotton'},
        {key: 'widthCm', label: 'Width (cm)', type: 'number', defaultValue: 165},
        {key: 'gsm', label: 'GSM (g/m²)', type: 'number', defaultValue: 180},
        {key: 'colour', label: 'Shade / Colour', placeholder: 'Navy Blue'},
        {key: 'stockMetres', label: 'Stock (Metres)', type: 'number', defaultValue: 450},
      ]}
      validateBeforeSave={(draft, existing) => {
        const c = String(draft.fabricCode || '').trim().toUpperCase();
        if (existing.some((x) => String(x.fabricCode || '').trim().toUpperCase() === c)) {
          return `Fabric Code "${c}" already exists.`;
        }
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Catalogued Fabrics', value: items.length},
        {label: 'Total Stock (m)', value: items.reduce((s, i) => s + Number(i.stockMetres || 0), 0).toLocaleString()},
      ]}
    />
  );
}

function FabricConsumptionCalculator() {
  const [perGarmentM, setPerGarmentM] = useState(1.45);
  const [qty, setQty] = useState(500);
  const [wastagePct, setWastagePct] = useState(7);

  const res = useMemo(() => calcFabricConsumption(perGarmentM, qty, wastagePct), [perGarmentM, qty, wastagePct]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Calculates net linear consumption (Garment Qty × Metres/Garment) and gross order metres including cutting wastage/shrinkage %." tone="blue" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1"><span className="font-semibold">Consumption / Garment (m)</span><input type="number" step="0.01" min={0} value={perGarmentM} onChange={(e) => setPerGarmentM(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Garment Batch Quantity</span><input type="number" min={0} value={qty} onChange={(e) => setQty(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Cutting Wastage / Allowance (%)</span><input type="number" step="0.5" min={0} value={wastagePct} onChange={(e) => setWastagePct(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{res.netMetres.toLocaleString()} m</div><div className="text-[11px] text-slate-500">Net Fabric Required</div></div>
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4"><div className="text-2xl font-bold font-mono text-blue-700 dark:text-blue-300">{res.grossMetres.toLocaleString()} m</div><div className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">Gross Order Fabric (+{wastagePct}%)</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{res.grossYards.toLocaleString()} yd</div><div className="text-[11px] text-slate-500">Equivalent Gross Yards</div></div>
      </div>
    </div>
  );
}

function FabricGsmCalculator() {
  const [mode, setMode] = useState<'circular_cm' | 'rect_cm' | 'area_m2'>('circular_cm');
  const [weightG, setWeightG] = useState(1.85);
  const [diameterCm, setDiameterCm] = useState(11.2838); // Standard 100 cm² GSM round cutter
  const [widthCm, setWidthCm] = useState(10);
  const [heightCm, setHeightCm] = useState(10);
  const [areaM2, setAreaM2] = useState(0.01);

  const res = useMemo(
    () => calcFabricGsm({sampleWeightG: weightG, mode, diameterCm, widthCm, heightCm, areaM2}),
    [weightG, mode, diameterCm, widthCm, heightCm, areaM2]
  );

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Formula: GSM (g/m²) = Sample Weight (g) ÷ Sample Area (m²); oz/yd² = GSM × 0.02949." tone="blue" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <label className="space-y-1">
          <span className="font-semibold">Swatch Method</span>
          <select value={mode} onChange={(e) => setMode(e.target.value as 'circular_cm' | 'rect_cm' | 'area_m2')} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="circular_cm">Circular GSM Cutter (Diameter cm)</option>
            <option value="rect_cm">Rectangular Swatch (cm × cm)</option>
            <option value="area_m2">Direct Area (m²)</option>
          </select>
        </label>
        <label className="space-y-1"><span className="font-semibold">Sample Weight (g)</span><input type="number" step="0.01" min={0} value={weightG} onChange={(e) => setWeightG(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        {mode === 'circular_cm' && (
          <label className="space-y-1"><span className="font-semibold">Cutter Diameter (cm)</span><input type="number" step="0.01" min={0} value={diameterCm} onChange={(e) => setDiameterCm(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        )}
        {mode === 'rect_cm' && (
          <>
            <label className="space-y-1"><span className="font-semibold">Width (cm)</span><input type="number" step="0.1" min={0} value={widthCm} onChange={(e) => setWidthCm(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label className="space-y-1"><span className="font-semibold">Height (cm)</span><input type="number" step="0.1" min={0} value={heightCm} onChange={(e) => setHeightCm(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </>
        )}
        {mode === 'area_m2' && (
          <label className="space-y-1"><span className="font-semibold">Sample Area (m²)</span><input type="number" step="0.001" min={0} value={areaM2} onChange={(e) => setAreaM2(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{res.areaM2} m²</div><div className="text-[11px] text-slate-500">Swatch Area</div></div>
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4"><div className="text-2xl font-bold font-mono text-blue-700 dark:text-blue-300">{res.gsm} g/m²</div><div className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">Fabric Weight (GSM)</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{res.ozPerYd2} oz/yd²</div><div className="text-[11px] text-slate-500">Ounces per Square Yard</div></div>
      </div>
    </div>
  );
}

function FabricLengthWeightConverter() {
  const [value, setValue] = useState(100);
  const [unit, setUnit] = useState<'m' | 'yd' | 'kg' | 'lb'>('m');
  const [widthCm, setWidthCm] = useState(150);
  const [gsm, setGsm] = useState(200);

  const res = useMemo(() => convertFabricLengthWeight({value, unit, widthCm, gsm}), [value, unit, widthCm, gsm]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label className="space-y-1"><span className="font-semibold">Input Quantity</span><input type="number" step="0.1" min={0} value={value} onChange={(e) => setValue(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1">
          <span className="font-semibold">Input Unit</span>
          <select value={unit} onChange={(e) => setUnit(e.target.value as 'm' | 'yd' | 'kg' | 'lb')} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="m">Metres (m)</option>
            <option value="yd">Yards (yd)</option>
            <option value="kg">Kilograms (kg)</option>
            <option value="lb">Pounds (lb)</option>
          </select>
        </label>
        <label className="space-y-1"><span className="font-semibold">Roll Width (cm)</span><input type="number" min={1} value={widthCm} onChange={(e) => setWidthCm(Number(e.target.value) || 1)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Fabric GSM (g/m²)</span><input type="number" min={1} value={gsm} onChange={(e) => setGsm(Number(e.target.value) || 1)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.metres} m</div><div className="text-[11px] text-slate-500">Metres</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.yards} yd</div><div className="text-[11px] text-slate-500">Yards</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.kg} kg</div><div className="text-[11px] text-slate-500">Kilograms ({res.kgPerMetre} kg/m)</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.lbs} lb</div><div className="text-[11px] text-slate-500">Pounds</div></div>
      </div>
    </div>
  );
}

function TextileYarnCountConverter() {
  const [val, setVal] = useState(30);
  const [unit, setUnit] = useState<YarnUnit>('ne');

  const res = useMemo(() => convertYarnCount(val, unit), [val, unit]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="Standard textile conversion constants: Denier = 9 × Tex; Dtex = 10 × Tex; Metric Count Nm = 1000 / Tex; English Cotton Ne = 590.541 / Tex."
        tone="blue"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1"><span className="font-semibold">Yarn Count Value</span><input type="number" step="0.1" min={0.01} value={val} onChange={(e) => setVal(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1">
          <span className="font-semibold">Input System</span>
          <select value={unit} onChange={(e) => setUnit(e.target.value as YarnUnit)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="ne">Ne (English Cotton)</option>
            <option value="nm">Nm (Metric Count)</option>
            <option value="tex">Tex (g / 1000 m)</option>
            <option value="denier">Denier (g / 9000 m)</option>
            <option value="dtex">Decitex / Dtex (g / 10,000 m)</option>
          </select>
        </label>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.tex}</div><div className="text-[11px] text-slate-500">Tex</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.denier}</div><div className="text-[11px] text-slate-500">Denier</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.dtex}</div><div className="text-[11px] text-slate-500">Dtex</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.nm}</div><div className="text-[11px] text-slate-500">Nm (Metric)</div></div>
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold font-mono text-blue-700 dark:text-blue-300">{res.ne}</div><div className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">Ne (Cotton)</div></div>
      </div>
    </div>
  );
}

function YarnRequirementCalculator() {
  const [fabricWeightKg, setFabricWeightKg] = useState(500);
  const [warpPct, setWarpPct] = useState(55);
  const [wastagePct, setWastagePct] = useState(6);

  const res = useMemo(() => calcYarnRequirement(fabricWeightKg, warpPct, wastagePct), [fabricWeightKg, warpPct, wastagePct]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1"><span className="font-semibold">Target Fabric Weight (kg)</span><input type="number" min={0} value={fabricWeightKg} onChange={(e) => setFabricWeightKg(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Warp Ratio (%)</span><input type="number" min={0} max={100} value={warpPct} onChange={(e) => setWarpPct(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Sizing / Weaving Wastage (%)</span><input type="number" min={0} step="0.5" value={wastagePct} onChange={(e) => setWastagePct(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4"><div className="text-2xl font-bold font-mono text-blue-700 dark:text-blue-300">{res.totalYarnKg} kg</div><div className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">Total Yarn Required</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{res.warpKg} kg</div><div className="text-[11px] text-slate-500">Warp Yarn ({warpPct}%)</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{res.weftKg} kg</div><div className="text-[11px] text-slate-500">Weft Yarn ({Math.max(0, 100 - warpPct)}%)</div></div>
      </div>
    </div>
  );
}

function TextileDyeRecipeCalculator() {
  const [fabricWeightKg, setFabricWeightKg] = useState(50);
  const [liquorRatio, setLiquorRatio] = useState(10);
  const [items, setItems] = useState<Array<{id: string; name: string; basis: 'owf_pct' | 'g_per_l'; rate: number}>>([
    {id: 'd1', name: 'Reactive Dye Component A (User Recipe)', basis: 'owf_pct', rate: 1.5},
    {id: 'd2', name: 'Auxiliary Salt / Electrolyte (User Recipe)', basis: 'g_per_l', rate: 40},
  ]);

  const res = useMemo(() => calcDyeRecipe({fabricWeightKg, liquorRatio, items}), [fabricWeightKg, liquorRatio, items]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="Batch Scaling Calculator ONLY: computes exact weights strictly from user-entered fabric weight, liquor ratio, and user-defined % owf / g/L recipe percentages. Does NOT invent chemical formulations, dye compatibility, or safety instructions."
        tone="amber"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1"><span className="font-semibold">Fabric Batch Weight (kg)</span><input type="number" step="0.1" min={0} value={fabricWeightKg} onChange={(e) => setFabricWeightKg(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="font-semibold">Liquor Ratio (1 : R)</span><input type="number" step="0.5" min={1} value={liquorRatio} onChange={(e) => setLiquorRatio(Number(e.target.value) || 1)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 bg-slate-50 dark:bg-slate-950 flex flex-col justify-center">
            <span className="font-bold font-mono text-sm">{res.waterLitres.toLocaleString()} Litres</span>
            <span className="text-[11px] text-slate-500">Bath Volume ({res.fabricGrams} g fabric)</span>
          </div>
        </div>
        <div className="flex items-center justify-between pt-2">
          <span className="font-semibold">User-Entered Recipe Lines</span>
          <button type="button" onClick={() => setItems((p) => [...p, {id: makeB14Id('dy'), name: 'User Recipe Line', basis: 'owf_pct', rate: 0.5}])} className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Plus className="w-3 h-3" /> Add Line</button>
        </div>
        {items.map((it, idx) => (
          <div key={it.id} className="grid grid-cols-12 gap-2 items-center">
            <input value={it.name} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, name: e.target.value} : x)))} className="col-span-5 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={it.basis} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, basis: e.target.value as 'owf_pct' | 'g_per_l'} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="owf_pct">% owf</option>
              <option value="g_per_l">g / L</option>
            </select>
            <input type="number" step="0.01" min={0} value={it.rate} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, rate: Number(e.target.value) || 0} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="col-span-2 font-mono font-semibold text-right">{res.rows[idx]?.qtyGrams ?? 0} g</div>
            <button type="button" onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))} className="col-span-1 text-rose-600 text-right"><Trash2 className="w-3.5 h-3.5 inline" /></button>
          </div>
        ))}
      </div>
    </div>
  );
}

function TextileColourBatchRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_tex_colour_batch"
      title="Textile Colour Batch Register"
      filenamePrefix="textile-colour-batches"
      notice="Track shade codes, dye lot numbers, Pantone/Lab references, visual inspection status, and buyer approval."
      noticeTone="blue"
      fields={[
        {key: 'shadeCode', label: 'Shade / Batch Ref', required: true, placeholder: 'SHD-NVY-228'},
        {key: 'colourName', label: 'Colour Name', required: true, placeholder: 'Deep Navy #19-4027'},
        {key: 'hexRef', label: 'Hex / Lab Ref', placeholder: '#1B2A4A'},
        {key: 'dyeLot', label: 'Dye Lot #', required: true, placeholder: 'LOT-4091'},
        {key: 'approval', label: 'Approval Status', type: 'select', options: ['Lab Dip Pending', 'Approved for Bulk', 'Shade Variation Hold', 'Rejected']},
      ]}
      summaryMetrics={(items) => [
        {label: 'Colour Batches', value: items.length},
        {label: 'Approved Lots', value: items.filter((i) => i.approval === 'Approved for Bulk').length},
      ]}
    />
  );
}

function TextileColourComparisonWorkspace() {
  const [hex1, setHex1] = useState('#1E3A8A');
  const [hex2, setHex2] = useState('#234296');

  const cmp = useMemo(() => compareColoursLab(hex1, hex2), [hex1, hex2]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Displays side-by-side visual colour swatches along with sRGB Euclidean distance and CIELAB ΔE*ab (CIE76) difference. For lighting-calibrated physical shade matching, evaluate dyed swatches under a D65 light box." tone="blue" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Standard / Master Shade</span>
            <input type="color" value={hex1} onChange={(e) => setHex1(e.target.value)} className="h-8 w-12 rounded border border-slate-300 cursor-pointer" />
          </div>
          <input value={hex1} onChange={(e) => setHex1(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="h-24 rounded-lg border border-slate-200" style={{backgroundColor: hex1}} />
          <div className="font-mono text-[11px] text-slate-500">Lab*: ({cmp.lab1.join(', ')})</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Production Lot Sample</span>
            <input type="color" value={hex2} onChange={(e) => setHex2(e.target.value)} className="h-8 w-12 rounded border border-slate-300 cursor-pointer" />
          </div>
          <input value={hex2} onChange={(e) => setHex2(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="h-24 rounded-lg border border-slate-200" style={{backgroundColor: hex2}} />
          <div className="font-mono text-[11px] text-slate-500">Lab*: ({cmp.lab2.join(', ')})</div>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4"><div className="text-2xl font-bold font-mono text-blue-700 dark:text-blue-300">ΔE = {cmp.deltaE76}</div><div className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">CIELAB ΔE*ab Distance</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{cmp.deltaRgb}</div><div className="text-[11px] text-slate-500">RGB Euclidean Distance</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-base font-bold">{cmp.band}</div><div className="text-[11px] text-slate-500">Perceptibility Band</div></div>
      </div>
    </div>
  );
}

function GarmentMeasurementChartBuilder() {
  const {showToast} = useApp();
  const [styleName, setStyleName] = useState('ST-POLO-04 Classic Pique Polo');
  const [rows, setRows] = useState([
    {id: 'm1', pom: 'Chest (1" below armhole)', tol: '1.0', xs: '48', s: '51', m: '54', l: '57', xl: '60', xxl: '63'},
    {id: 'm2', pom: 'Body Length (HPS)', tol: '1.5', xs: '66', s: '68', m: '70', l: '72', xl: '74', xxl: '76'},
    {id: 'm3', pom: 'Shoulder Width', tol: '0.8', xs: '42', s: '44', m: '46', l: '48', xl: '50', xxl: '52'},
  ]);

  const exportCsv = () => {
    const csv = buildCsv(
      ['POM', 'Tol (+/- cm)', 'XS', 'S', 'M', 'L', 'XL', 'XXL'],
      rows.map((r) => [r.pom, r.tol, r.xs, r.s, r.m, r.l, r.xl, r.xxl])
    );
    downloadText(csv, 'garment-spec-chart.csv', 'text/csv;charset=utf-8');
    showToast('Spec chart CSV exported.', 'success');
  };

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(`Garment Spec Chart: ${styleName}`, 'Points of Measure (cm)', [
      {heading: 'POM Table', lines: rows.map((r) => `${r.pom} (±${r.tol}) | XS:${r.xs} S:${r.s} M:${r.m} L:${r.l} XL:${r.xl} XXL:${r.xxl}`)},
    ]);
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'garment-spec-chart.pdf');
    showToast('Spec chart PDF exported.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <input value={styleName} onChange={(e) => setStyleName(e.target.value)} className="flex-1 min-w-[220px] h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setRows((p) => [...p, {id: makeB14Id('pom'), pom: 'Sleeve Length', tol: '0.8', xs: '20', s: '21', m: '22', l: '23', xl: '24', xxl: '25'}])} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add POM</button>
            <button type="button" onClick={exportCsv} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">CSV</button>
            <button type="button" onClick={exportPdf} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> PDF</button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 pr-2">Point of Measure (cm)</th><th className="py-2 pr-2">Tol ±</th><th className="py-2 pr-1">XS</th><th className="py-2 pr-1">S</th><th className="py-2 pr-1">M</th><th className="py-2 pr-1">L</th><th className="py-2 pr-1">XL</th><th className="py-2 pr-1">XXL</th><th className="py-2"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-1 pr-2"><input value={r.pom} onChange={(e) => setRows((p) => p.map((x) => (x.id === r.id ? {...x, pom: e.target.value} : x)))} className="w-44 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></td>
                  {(['tol', 'xs', 's', 'm', 'l', 'xl', 'xxl'] as const).map((col) => (
                    <td key={col} className="py-1 pr-1">
                      <input value={r[col]} onChange={(e) => setRows((p) => p.map((x) => (x.id === r.id ? {...x, [col]: e.target.value} : x)))} className="w-12 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-center" />
                    </td>
                  ))}
                  <td><button type="button" onClick={() => setRows((p) => p.filter((x) => x.id !== r.id))} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function GarmentSizeGradingCalculator() {
  const [rules, setRules] = useState([
    {id: 'g1', pom: 'Chest Width', baseM: 54, stepCm: 3.0},
    {id: 'g2', pom: 'Waist Width', baseM: 51, stepCm: 3.0},
    {id: 'g3', pom: 'Front Length', baseM: 70, stepCm: 2.0},
    {id: 'g4', pom: 'Sleeve Length', baseM: 22, stepCm: 1.0},
  ]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Applies uniform size-step grading increments symmetrically down/up from the Base M spec across XS (-2) through XXL (+3)." tone="blue" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 overflow-x-auto">
        <button type="button" onClick={() => setRules((p) => [...p, {id: makeB14Id('gr'), pom: 'Shoulder Width', baseM: 46, stepCm: 1.5}])} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add POM Rule</button>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="py-2 pr-2">Point of Measure</th>
              <th className="py-2 pr-2">Base M (cm)</th>
              <th className="py-2 pr-2">Step (+/- cm)</th>
              <th className="py-2 pr-2 font-mono">XS</th>
              <th className="py-2 pr-2 font-mono">S</th>
              <th className="py-2 pr-2 font-mono">M</th>
              <th className="py-2 pr-2 font-mono">L</th>
              <th className="py-2 pr-2 font-mono">XL</th>
              <th className="py-2 pr-2 font-mono">XXL</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rules.map((r) => (
              <tr key={r.id}>
                <td className="py-1.5 pr-2"><input value={r.pom} onChange={(e) => setRules((p) => p.map((x) => (x.id === r.id ? {...x, pom: e.target.value} : x)))} className="w-36 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></td>
                <td className="py-1.5 pr-2"><input type="number" step="0.5" value={r.baseM} onChange={(e) => setRules((p) => p.map((x) => (x.id === r.id ? {...x, baseM: Number(e.target.value) || 0} : x)))} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></td>
                <td className="py-1.5 pr-2"><input type="number" step="0.25" value={r.stepCm} onChange={(e) => setRules((p) => p.map((x) => (x.id === r.id ? {...x, stepCm: Number(e.target.value) || 0} : x)))} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></td>
                {[-2, -1, 0, 1, 2, 3].map((offset) => (
                  <td key={offset} className="py-1.5 pr-2 font-mono">{(r.baseM + offset * r.stepCm).toFixed(1)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function GarmentPatternPieceRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_tex_pattern_pieces"
      title="Garment Pattern Piece Register"
      filenamePrefix="garment-pattern-pieces"
      notice="Document garment pattern blocks, piece codes, cut quantities per garment, seam allowances, and grainline orientation."
      noticeTone="slate"
      fields={[
        {key: 'pieceCode', label: 'Piece Code', required: true, placeholder: 'PTN-FRT-01'},
        {key: 'styleCode', label: 'Garment Style', required: true, placeholder: 'ST-POLO-04'},
        {key: 'pieceName', label: 'Pattern Piece Name', required: true, placeholder: 'Front Bodice'},
        {key: 'cutQty', label: 'Cut Qty / Garment', type: 'number', required: true, defaultValue: 1},
        {key: 'seamAllowanceMm', label: 'Seam Allowance (mm)', type: 'number', defaultValue: 10},
        {key: 'grainline', label: 'Grainline / Notes', placeholder: 'Straight Warp Fold'},
      ]}
      summaryMetrics={(items) => [{label: 'Registered Pattern Pieces', value: items.length}]}
    />
  );
}
