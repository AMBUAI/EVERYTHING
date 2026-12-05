import React, {useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {formatNumber, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  areaToSquareMeters,
  calcCropPopulation,
  calcCropYield,
  calcDripFlow,
  calcFertilizerBlend,
  calcFertilizerRequirement,
  calcHarvestLoss,
  calcIrrigationVolume,
  calcPolygonAreaShoelace,
  calcRainwaterHarvest,
  calcSeedRate,
  calcSoilBulkDensity,
  calcWaterTankCapacity,
  type FertilizerBlendComponent,
} from './batch08AgriEngines';

// =========================================================================
// #751 CROP PLANT POPULATION CALCULATOR
// =========================================================================
const CropPopulationB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [area, setArea] = useState('2.5');
  const [unit, setUnit] = useState<'m2' | 'ha' | 'acre'>('ha');
  const [rowCm, setRowCm] = useState('75');
  const [plantCm, setPlantCm] = useState('25');

  const res = useMemo(() => calcCropPopulation(Number(area), unit, Number(rowCm), Number(plantCm)), [area, unit, rowCm, plantCm]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Pure geometric stand spacing calculation (Area / (Row Spacing × In-Row Spacing)).">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div><label className="block mb-1">Field Area</label><div className="flex gap-1"><input type="number" step="any" value={area} onChange={(e) => setArea(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><select value={unit} onChange={(e) => setUnit(e.target.value as 'm2' | 'ha' | 'acre')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"><option value="ha">ha</option><option value="acre">acre</option><option value="m2">m²</option></select></div></div>
          <label>Row Spacing (cm)<input type="number" step="any" value={rowCm} onChange={(e) => setRowCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>In-Row Plant Spacing (cm)<input type="number" step="any" value={plantCm} onChange={(e) => setPlantCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Total Plants</div><div className="text-xl font-bold mt-1">{res.plantsTotal.toLocaleString()}</div><div className="text-[11px] text-slate-400">Field: {res.areaM2.toLocaleString()} m²</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Plants per Hectare</div><div className="text-xl font-bold mt-1">{res.plantsPerHa.toLocaleString()} /ha</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Area per Plant</div><div className="text-xl font-bold mt-1">{res.areaPerPlantM2.toFixed(4)} m²</div></div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #752 SEED RATE CALCULATOR
// =========================================================================
const SeedRateB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [areaHa, setAreaHa] = useState('2');
  const [targetPop, setTargetPop] = useState('250');
  const [weightMode, setWeightMode] = useState<'tsw' | 'seedsPerKg'>('tsw');
  const [weightValue, setWeightValue] = useState('42');
  const [germPct, setGermPct] = useState('92');
  const [estPct, setEstPct] = useState('85');

  const res = useMemo(() => calcSeedRate({
    areaHa: Number(areaHa),
    targetPlantsPerM2: Number(targetPop),
    weightMode,
    weightValue: Number(weightValue),
    germinationPct: Number(germPct),
    establishmentPct: Number(estPct),
  }), [areaHa, targetPop, weightMode, weightValue, germPct, estPct]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Seed rates vary by soil tilth, sowing depth, and local agronomy guidance; verify germination test results on seed bags.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
          <label>Field Area (ha)<input type="number" step="any" value={areaHa} onChange={(e) => setAreaHa(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Target Stand (plants/m²)<input type="number" step="any" value={targetPop} onChange={(e) => setTargetPop(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <div>
            <label className="block mb-1">Seed Weight Metric</label>
            <div className="flex gap-1">
              <input type="number" step="any" value={weightValue} onChange={(e) => setWeightValue(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <select value={weightMode} onChange={(e) => setWeightMode(e.target.value as 'tsw' | 'seedsPerKg')} className="h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="tsw">TSW (g/1000)</option><option value="seedsPerKg">Seeds/kg</option>
              </select>
            </div>
          </div>
          <label>Germination (%)<input type="number" min={1} max={100} value={germPct} onChange={(e) => setGermPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Field Establishment (%)<input type="number" min={1} max={100} value={estPct} onChange={(e) => setEstPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Seed Rate</div><div className="text-xl font-bold mt-1">{res.kgPerHa} kg/ha</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Total Seed Needed</div><div className="text-xl font-bold mt-1">{res.requiredKg} kg</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Effective Survival Factor</div><div className="text-xl font-bold mt-1">{(res.pureLiveSeedFactor * 100).toFixed(1)}%</div></div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #753 FERTILIZER REQUIREMENT & #754 FERTILIZER NUTRIENT MIX
// =========================================================================
const FertilizerRequirementB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [targetKgHa, setTargetKgHa] = useState('120');
  const [gradePct, setGradePct] = useState('46');
  const [areaHa, setAreaHa] = useState('3.5');

  const res = useMemo(() => calcFertilizerRequirement(Number(targetKgHa), Number(gradePct), Number(areaHa)), [targetKgHa, gradePct, areaHa]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Rates should follow soil laboratory testing and local crop extension guidance rather than generic targets.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Target Nutrient Rate (kg/ha)<input type="number" step="any" value={targetKgHa} onChange={(e) => setTargetKgHa(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Product Nutrient Grade (%)<input type="number" step="any" value={gradePct} onChange={(e) => setGradePct(e.target.value)} placeholder="e.g. 46 for Urea N" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Field Area (ha)<input type="number" step="any" value={areaHa} onChange={(e) => setAreaHa(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Product Rate</div><div className="text-xl font-bold mt-1">{res.fertilizerKgPerHa} kg/ha</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Total Product for {areaHa} ha</div><div className="text-xl font-bold mt-1">{res.totalFertilizerKg} kg</div></div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

const FertilizerMixB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<FertilizerBlendComponent[]>([
    {id: 'f1', name: 'Urea (46-0-0)', massKg: 100, nPct: 46, p2o5Pct: 0, k2oPct: 0, otherLabel: 'S', otherPct: 0},
    {id: 'f2', name: 'DAP (18-46-0)', massKg: 100, nPct: 18, p2o5Pct: 46, k2oPct: 0, otherLabel: 'S', otherPct: 0},
    {id: 'f3', name: 'MOP (0-0-60)', massKg: 50, nPct: 0, p2o5Pct: 0, k2oPct: 60, otherLabel: 'S', otherPct: 0},
  ]);

  const res = useMemo(() => calcFertilizerBlend(items), [items]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Bag grades follow N–P₂O₅–K₂O oxide convention plus optional custom secondary/micronutrients (e.g. S, Zn). Elemental equivalents use P = P₂O₅ × 0.4364 and K = K₂O × 0.8301. Verify chemical compatibility before physical blending.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center"><h3 className="font-bold text-sm">Fertilizer Blend Sources</h3><button type="button" onClick={() => setItems((p) => [...p, {id: String(Date.now()), name: 'Custom Source', massKg: 50, nPct: 10, p2o5Pct: 10, k2oPct: 10, otherLabel: 'S', otherPct: 0}])} className="px-3 py-1 rounded bg-blue-600 text-white">+ Add Source</button></div>
          <div className="space-y-2">
            {items.map((it) => (
              <div key={it.id} className="grid grid-cols-2 sm:grid-cols-8 gap-1.5 items-center font-mono">
                <input value={it.name} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, name: e.target.value} : x)))} className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-sans" />
                <label className="flex items-center gap-1">kg<input type="number" step="any" value={it.massKg} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, massKg: Number(e.target.value)} : x)))} className="w-full h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                <label className="flex items-center gap-1">N%<input type="number" step="any" value={it.nPct} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, nPct: Number(e.target.value)} : x)))} className="w-full h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                <label className="flex items-center gap-1">P₂O₅%<input type="number" step="any" value={it.p2o5Pct} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, p2o5Pct: Number(e.target.value)} : x)))} className="w-full h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                <label className="flex items-center gap-1">K₂O%<input type="number" step="any" value={it.k2oPct} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, k2oPct: Number(e.target.value)} : x)))} className="w-full h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                <input value={it.otherLabel || ''} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, otherLabel: e.target.value} : x)))} placeholder="Other (S)" className="h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-sans" />
                <div className="flex items-center gap-1"><label className="flex items-center gap-1 flex-1">%<input type="number" step="any" value={it.otherPct ?? 0} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, otherPct: Number(e.target.value)} : x)))} className="w-full h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>{items.length > 1 && <button type="button" onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))} className="text-rose-600">×</button>}</div>
              </div>
            ))}
          </div>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Effective Blend Grade</div><div className="text-xl font-bold mt-1">{res.blendRatioStr}</div><div className="text-[11px] text-slate-400">Batch: {res.totalMassKg} kg</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Oxide &amp; Other Nutrients</div><div className="font-bold mt-1">N: {res.totalN} kg · P₂O₅: {res.totalP2O5} kg · K₂O: {res.totalK2O} kg</div>{res.otherTotals.length > 0 && <div className="text-[11px] text-blue-600 dark:text-blue-400 mt-1">{res.otherTotals.map((o) => `${o.label}: ${o.kg} kg`).join(' · ')}</div>}</div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Elemental Equivalents</div><div className="font-bold mt-1">P: {res.elementalP} kg · K: {res.elementalK} kg</div></div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #755 FIELD AREA MEASURER (Connected Shape Sections + Shoelace Polygon Vertices)
// =========================================================================
interface FieldShapeSection {
  id: string;
  shape: 'rectangle' | 'triangle' | 'trapezoid';
  a: number;
  b: number;
  h: number;
}

const FieldAreaB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<'polygon' | 'shapes'>('polygon');
  const [verticesText, setVerticesText] = useState('0,0\n120,0\n140,85\n20,95');
  const [sections, setSections] = useState<FieldShapeSection[]>([
    {id: 'sec1', shape: 'rectangle', a: 120, b: 80, h: 0},
    {id: 'sec2', shape: 'trapezoid', a: 80, b: 50, h: 35},
  ]);

  const polyRes = useMemo(() => {
    const verts = verticesText
      .split('\n')
      .map((l) => l.trim().split(/[,\s]+/).map(Number))
      .filter((p) => p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]))
      .map(([x, y]) => ({x, y}));
    return {verts, calc: calcPolygonAreaShoelace(verts)};
  }, [verticesText]);

  const sectionArea = (sec: FieldShapeSection): number => {
    if (sec.shape === 'rectangle') return Math.max(0, sec.a * sec.b);
    if (sec.shape === 'triangle') return Math.max(0, 0.5 * sec.a * sec.h);
    return Math.max(0, 0.5 * (sec.a + sec.b) * sec.h);
  };
  const shapeM2 = sections.reduce((sum, s) => sum + sectionArea(s), 0);
  const m2 = mode === 'polygon' ? (polyRes.calc.ok ? polyRes.calc.areaSqUnits : 0) : shapeM2;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Approximate planar geometry estimate only — NOT a replacement for a certified boundary or topographic land survey. Polygon mode applies Shoelace coordinates (m); Connected Sections sums rectangles, triangles, and trapezoids.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setMode('polygon')} className={`px-3 py-1.5 rounded-lg border font-medium ${mode === 'polygon' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>Polygon Coordinates (m)</button>
          <button type="button" onClick={() => setMode('shapes')} className={`px-3 py-1.5 rounded-lg border font-medium ${mode === 'shapes' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>Connected Shape Sections</button>
        </div>
        {mode === 'polygon' ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <label className="block font-medium">Vertices x,y (meters, one corner per line)
              <textarea value={verticesText} onChange={(e) => setVerticesText(e.target.value)} rows={5} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
            {!polyRes.calc.ok && <div className="text-rose-600">{polyRes.calc.error}</div>}
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
            <div className="flex justify-between items-center">
              <span className="font-bold">Connected Plot Sections ({sections.length})</span>
              <button type="button" onClick={() => setSections((p) => [...p, {id: String(Date.now()), shape: 'triangle', a: 40, b: 30, h: 25}])} className="px-3 py-1 rounded bg-blue-600 text-white font-medium">+ Add Section</button>
            </div>
            {sections.map((sec, idx) => (
              <div key={sec.id} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-center p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono">
                <select value={sec.shape} onChange={(e) => setSections((p) => p.map((x) => (x.id === sec.id ? {...x, shape: e.target.value as FieldShapeSection['shape']} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-sans">
                  <option value="rectangle">Rectangle</option>
                  <option value="triangle">Triangle</option>
                  <option value="trapezoid">Trapezoid</option>
                </select>
                <label className="flex items-center gap-1">
                  {sec.shape === 'rectangle' ? 'L(m)' : sec.shape === 'triangle' ? 'Base(m)' : 'Base1(m)'}
                  <input type="number" step="any" value={sec.a} onChange={(e) => setSections((p) => p.map((x) => (x.id === sec.id ? {...x, a: Number(e.target.value)} : x)))} className="w-full h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                </label>
                {sec.shape !== 'triangle' ? (
                  <label className="flex items-center gap-1">
                    {sec.shape === 'rectangle' ? 'W(m)' : 'Base2(m)'}
                    <input type="number" step="any" value={sec.b} onChange={(e) => setSections((p) => p.map((x) => (x.id === sec.id ? {...x, b: Number(e.target.value)} : x)))} className="w-full h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                  </label>
                ) : <div />}
                {sec.shape !== 'rectangle' ? (
                  <label className="flex items-center gap-1">
                    H(m)
                    <input type="number" step="any" value={sec.h} onChange={(e) => setSections((p) => p.map((x) => (x.id === sec.id ? {...x, h: Number(e.target.value)} : x)))} className="w-full h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                  </label>
                ) : <div />}
                <div className="text-right font-semibold">#{idx + 1}: {sectionArea(sec).toFixed(1)} m²</div>
                {sections.length > 1 && <button type="button" onClick={() => setSections((p) => p.filter((x) => x.id !== sec.id))} className="text-rose-600 font-sans">Remove</button>}
              </div>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Square Meters</div><div className="text-lg font-bold mt-1">{formatNumber(m2, 2)} m²</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Hectares</div><div className="text-lg font-bold mt-1">{(m2 / 10000).toFixed(4)} ha</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Acres</div><div className="text-lg font-bold mt-1">{(m2 / 4046.8564).toFixed(4)} ac</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Square Feet</div><div className="text-lg font-bold mt-1">{formatNumber(m2 / 0.09290304, 1)} ft²</div></div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #756 IRRIGATION, #757 DRIP FLOW, #758 TANK, #759 RAINWATER, #760 RAIN INTENSITY
// =========================================================================
const IrrigationRequirementB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [areaVal, setAreaVal] = useState('1.5');
  const [areaUnit, setAreaUnit] = useState<'m2' | 'ha' | 'acre'>('ha');
  const [depthMm, setDepthMm] = useState('25');
  const [effPct, setEffPct] = useState('80');

  const res = useMemo(() => calcIrrigationVolume(areaToSquareMeters(Number(areaVal), areaUnit), Number(depthMm), Number(effPct)), [areaVal, areaUnit, depthMm, effPct]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Estimated application volume from user inputs only — does not determine crop-specific water needs without local crop evapotranspiration, soil, and climate data.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div><label className="block mb-1">Field Area</label><div className="flex gap-1"><input type="number" step="any" value={areaVal} onChange={(e) => setAreaVal(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><select value={areaUnit} onChange={(e) => setAreaUnit(e.target.value as 'm2' | 'ha' | 'acre')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"><option value="ha">ha</option><option value="acre">acre</option><option value="m2">m²</option></select></div></div>
          <label>Application Depth (mm)<input type="number" step="any" value={depthMm} onChange={(e) => setDepthMm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>System Efficiency (%)<input type="number" min={1} max={100} value={effPct} onChange={(e) => setEffPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Net Volume</div><div className="text-xl font-bold mt-1">{res.netVolumeM3.toLocaleString()} m³</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Gross Volume Required</div><div className="text-xl font-bold mt-1">{res.grossVolumeM3.toLocaleString()} m³</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Gross Litres</div><div className="text-xl font-bold mt-1">{res.grossLiters.toLocaleString()} L</div></div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

const DripFlowB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [emitters, setEmitters] = useState('450');
  const [lph, setLph] = useState('2.2');
  const [mins, setMins] = useState('60');
  const [targetLiters, setTargetLiters] = useState('1500');
  const res = useMemo(() => calcDripFlow(Number(emitters), Number(lph), Number(mins)), [emitters, lph, mins]);
  const estDurationHours = res.ok && res.totalFlowLph > 0 && Number(targetLiters) > 0 ? Number(targetLiters) / res.totalFlowLph : null;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Calculates total drip zone discharge (L/h), applied volume for a run duration, and estimated irrigation time required for a target water volume.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Emitter Count<input type="number" step="1" value={emitters} onChange={(e) => setEmitters(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Flow per Emitter (L/h)<input type="number" step="any" value={lph} onChange={(e) => setLph(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Run Duration (min)<input type="number" step="any" value={mins} onChange={(e) => setMins(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Target Volume (L, opt)<input type="number" step="any" value={targetLiters} onChange={(e) => setTargetLiters(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Total Flow Rate</div><div className="text-xl font-bold mt-1">{res.totalFlowLph.toFixed(1)} L/h</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Total Volume (L)</div><div className="text-xl font-bold mt-1">{res.totalLiters.toFixed(1)} L</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Cubic Meters</div><div className="text-xl font-bold mt-1">{res.totalM3.toFixed(3)} m³</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Est. Duration for {targetLiters || 0} L</div><div className="text-lg font-bold mt-1">{estDurationHours !== null ? `${Math.floor(estDurationHours)}h ${Math.round((estDurationHours % 1) * 60)}m` : '—'}</div></div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

const WaterTankCapacityB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [shape, setShape] = useState<'rect' | 'cyl_v' | 'cyl_h'>('cyl_v');
  const [a, setA] = useState('2.5');
  const [b, setB] = useState('1.5');
  const [c, setC] = useState('2.0');
  const [fillH, setFillH] = useState('');

  const res = useMemo(() => {
    if (shape === 'rect') return calcWaterTankCapacity({shape: 'rect', lengthM: Number(a), widthM: Number(b), heightM: Number(c)});
    if (shape === 'cyl_v') return calcWaterTankCapacity({shape: 'cyl_v', radiusM: Number(b), heightM: Number(c)});
    return calcWaterTankCapacity({shape: 'cyl_h', radiusM: Number(b), lengthM: Number(a), fillHeightM: fillH.trim() ? Number(fillH) : undefined});
  }, [shape, a, b, c, fillH]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          {([['cyl_v', 'Vertical Cylinder'], ['rect', 'Rectangular Tank'], ['cyl_h', 'Horizontal Cylinder']] as const).map(([s, lbl]) => (
            <button key={s} type="button" onClick={() => setShape(s)} className={`px-3 py-1.5 rounded-lg border font-medium ${shape === s ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>{lbl}</button>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          {shape !== 'cyl_v' && <label>Length (m)<input type="number" step="any" value={a} onChange={(e) => setA(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>}
          <label>{shape === 'rect' ? 'Width (m)' : 'Radius R (m)'}<input type="number" step="any" value={b} onChange={(e) => setB(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          {shape !== 'cyl_h' ? (
            <label>Height (m)<input type="number" step="any" value={c} onChange={(e) => setC(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          ) : (
            <label>Optional Fill Depth (m, blank=full)<input type="number" step="any" value={fillH} onChange={(e) => setFillH(e.target.value)} placeholder={`Max ${(Number(b) * 2).toFixed(2)} m`} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          )}
        </div>
        {res.ok ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Cubic Meters</div><div className="text-xl font-bold mt-1">{res.volumeM3.toFixed(3)} m³</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Litres</div><div className="text-xl font-bold mt-1">{Math.round(res.liters).toLocaleString()} L</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">US Gallons</div><div className="text-xl font-bold mt-1">{Math.round(res.usGallons).toLocaleString()} gal</div></div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

const RainwaterHarvestingB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [roofM2, setRoofM2] = useState('140');
  const [rainMm, setRainMm] = useState('650');
  const [coeff, setCoeff] = useState('0.85');
  const res = useMemo(() => calcRainwaterHarvest(Number(roofM2), Number(rainMm), Number(coeff)), [roofM2, rainMm, coeff]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Estimated potential yield only — NOT an actual measured rainwater collection. 1 mm rainfall over 1 m² equals 1 litre gross before runoff losses and first-flush diversion.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {[['Metal Sheet (0.90)', '0.90'], ['Concrete/Tile (0.80)', '0.80'], ['Gravel Roof (0.60)', '0.60']].map(([lbl, c]) => (
            <button key={lbl} type="button" onClick={() => setCoeff(c)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-mono">{lbl}</button>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Catchment Footprint (m²)<input type="number" step="any" value={roofM2} onChange={(e) => setRoofM2(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Rainfall Depth (mm)<input type="number" step="any" value={rainMm} onChange={(e) => setRainMm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Runoff Coefficient (0–1)<input type="number" step="0.01" min={0.05} max={1} value={coeff} onChange={(e) => setCoeff(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Estimated Collectable Litres</div><div className="text-xl font-bold mt-1">{Math.round(res.collectedLiters).toLocaleString()} L</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Estimated Collectable m³</div><div className="text-xl font-bold mt-1">{res.collectedM3.toFixed(2)} m³</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Gross Incident Rainfall</div><div className="text-xl font-bold mt-1">{Math.round(res.grossLiters).toLocaleString()} L</div></div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

const RainfallIntensityB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [depthMm, setDepthMm] = useState('32');
  const [mins, setMins] = useState('45');
  const d = Number(depthMm), m = Number(mins);
  const valid = d >= 0 && m > 0;
  const mmPerH = valid ? d / (m / 60) : 0;
  const tier = mmPerH < 2.5 ? 'Light' : mmPerH < 7.6 ? 'Moderate' : mmPerH < 50 ? 'Heavy' : 'Violent / Cloudburst';

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>Measured Rainfall Depth (mm)<input type="number" step="any" value={depthMm} onChange={(e) => setDepthMm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Duration (minutes)<input type="number" step="any" value={mins} onChange={(e) => setMins(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {valid ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">mm / hour</div><div className="text-xl font-bold mt-1">{mmPerH.toFixed(2)}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">cm / hour</div><div className="text-xl font-bold mt-1">{(mmPerH / 10).toFixed(3)}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">in / hour</div><div className="text-xl font-bold mt-1">{(mmPerH / 25.4).toFixed(3)}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Category</div><div className="text-sm font-bold mt-1">{tier}</div></div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">Duration must be &gt; 0 and rainfall ≥ 0.</div>}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #761 CROP YIELD, #762 HARVEST LOSS, #763 SOIL BULK DENSITY
// =========================================================================
const CropYieldB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sampleAreaM2, setSampleAreaM2] = useState('10');
  const [sampleKg, setSampleKg] = useState('5.8');
  const [fieldHa, setFieldHa] = useState('4.5');
  const res = useMemo(() => calcCropYield(Number(sampleAreaM2), Number(sampleKg), Number(fieldHa)), [sampleAreaM2, sampleKg, fieldHa]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Assumes uniform crop density and moisture content across the sampled quadrat and field.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Sample Area (m²)<input type="number" step="any" value={sampleAreaM2} onChange={(e) => setSampleAreaM2(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Sample Harvest Weight (kg)<input type="number" step="any" value={sampleKg} onChange={(e) => setSampleKg(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Total Field Area (ha)<input type="number" step="any" value={fieldHa} onChange={(e) => setFieldHa(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Yield (kg/ha)</div><div className="text-lg font-bold mt-1">{Math.round(res.kgPerHa).toLocaleString()}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Yield (t/ha)</div><div className="text-lg font-bold mt-1">{res.tonnesPerHa.toFixed(2)}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Projected Total kg</div><div className="text-lg font-bold mt-1">{Math.round(res.projectedTotalKg).toLocaleString()}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Projected Tonnes</div><div className="text-lg font-bold mt-1">{res.projectedTotalTonnes.toFixed(2)} t</div></div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

const HarvestLossB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [expected, setExpected] = useState('12000');
  const [lost, setLost] = useState('960');
  const [unit, setUnit] = useState('kg');
  const [sampleAreaM2, setSampleAreaM2] = useState('');
  const [fieldAreaHa, setFieldAreaHa] = useState('');
  const res = useMemo(() => calcHarvestLoss(Number(expected), Number(lost)), [expected, lost]);
  const sArea = Number(sampleAreaM2), fHa = Number(fieldAreaHa);
  const scaledFieldLoss = res.ok && sArea > 0 && fHa > 0 ? (Number(lost) / sArea) * 10000 * fHa : null;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Compares measured or quadrat-sampled harvest loss against expected crop quantity. Optionally provide sample area (m²) and total field area (ha) to scale sample loss to field total.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
          <label>Expected Quantity<input type="number" step="any" value={expected} onChange={(e) => setExpected(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Measured Loss<input type="number" step="any" value={lost} onChange={(e) => setLost(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Unit<input value={unit} onChange={(e) => setUnit(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Sample Area m² (opt)<input type="number" step="any" value={sampleAreaM2} onChange={(e) => setSampleAreaM2(e.target.value)} placeholder="Whole field" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Total Field ha (opt)<input type="number" step="any" value={fieldAreaHa} onChange={(e) => setFieldAreaHa(e.target.value)} placeholder="e.g. 2.5" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Harvest Loss %</div><div className="text-xl font-bold mt-1">{res.lossPct.toFixed(2)}%</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Net Recovered</div><div className="text-xl font-bold mt-1">{formatNumber(res.netQty, 4)} {unit}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Recovered %</div><div className="text-xl font-bold mt-1">{(100 - res.lossPct).toFixed(2)}%</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Scaled Field Loss</div><div className="text-lg font-bold mt-1">{scaledFieldLoss !== null ? `${formatNumber(scaledFieldLoss, 2)} ${unit}` : `${formatNumber(Number(lost), 2)} ${unit}`}</div></div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

const SoilBulkDensityB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dryMassG, setDryMassG] = useState('135');
  const [volCm3, setVolCm3] = useState('100');
  const res = useMemo(() => calcSoilBulkDensity(Number(dryMassG), Number(volCm3)), [dryMassG, volCm3]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Formula: ρb = Oven-Dry Mass / Core Volume. Porosity assumes standard mineral particle density ≈ 2.65 g/cm³. Do not diagnose overall soil health from a single bulk density value — consult local agronomy labs.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>Oven-Dry Soil Mass (g)<input type="number" step="any" value={dryMassG} onChange={(e) => setDryMassG(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Core Sample Volume (cm³)<input type="number" step="any" value={volCm3} onChange={(e) => setVolCm3(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Bulk Density (g/cm³)</div><div className="text-xl font-bold mt-1">{res.gPerCm3.toFixed(3)} g/cm³</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Bulk Density (kg/m³)</div><div className="text-xl font-bold mt-1">{Math.round(res.kgPerM3).toLocaleString()} kg/m³</div></div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Est. Total Porosity</div><div className="text-xl font-bold mt-1">{res.estPorosityPct.toFixed(1)}%</div></div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono">
              ρb = M_dry / V_core = {dryMassG} g / {volCm3} cm³ = {res.gPerCm3.toFixed(3)} g/cm³
            </div>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

export function renderBatch08AgriPartA(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b8-751': return <CropPopulationB8Tool {...props} />;
    case 'b8-752': return <SeedRateB8Tool {...props} />;
    case 'b8-753': return <FertilizerRequirementB8Tool {...props} />;
    case 'b8-754': return <FertilizerMixB8Tool {...props} />;
    case 'b8-755': return <FieldAreaB8Tool {...props} />;
    case 'b8-756': return <IrrigationRequirementB8Tool {...props} />;
    case 'b8-757': return <DripFlowB8Tool {...props} />;
    case 'b8-758': return <WaterTankCapacityB8Tool {...props} />;
    case 'b8-759': return <RainwaterHarvestingB8Tool {...props} />;
    case 'b8-760': return <RainfallIntensityB8Tool {...props} />;
    case 'b8-761': return <CropYieldB8Tool {...props} />;
    case 'b8-762': return <HarvestLossB8Tool {...props} />;
    case 'b8-763': return <SoilBulkDensityB8Tool {...props} />;
    default: return null;
  }
}
