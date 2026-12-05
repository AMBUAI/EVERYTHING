import React, {useEffect, useMemo, useState} from 'react';
import {AlertTriangle, Copy, Download, Edit3, ExternalLink, Plus, Trash2, Upload} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {buildCsv, pushSharedExpense, readFileAsDataUrlSafe, todayYmd} from '../suite17-health/batch12PetEngines';
import {
  calcBoardFeetSummary,
  calcCandleMaterials,
  calcHandmadePrice,
  calcResinMaterials,
  calcSoapBatchFromIngredients,
  convertCraftLength,
  exportCraftPdf,
  makeCraftId,
  optimiseWoodCuts1D,
  type CraftLengthUnit,
  type SoapIngredientInput,
  type WoodCutRequest,
} from './batch12CraftEngines';

const exportSvgToPngB = (svgString: string, width: number, height: number, filename: string) => {
  const url = URL.createObjectURL(new Blob([svgString], {type: 'image/svg+xml;charset=utf-8'}));
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob((blob) => {
        if (blob) downloadBlob(blob, filename);
        URL.revokeObjectURL(url);
      }, 'image/png');
    } else {
      URL.revokeObjectURL(url);
    }
  };
  img.onerror = () => URL.revokeObjectURL(url);
  img.src = url;
};

// #1164 Candle Material Calculator
const CandleMaterialCalcTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [diameterCm, setDiameterCm] = useState('7.5');
  const [fillHeightCm, setFillHeightCm] = useState('8.0');
  const [quantity, setQuantity] = useState('6');
  const [waxSpecificGravity, setWaxSpecificGravity] = useState('0.86');
  const [fragrancePct, setFragrancePct] = useState('8');
  const [waxCostPerKg, setWaxCostPerKg] = useState('16');
  const [fragranceCostPerKg, setFragranceCostPerKg] = useState('85');

  const res = calcCandleMaterials({
    diameterCm: Number(diameterCm),
    fillHeightCm: Number(fillHeightCm),
    quantity: Number(quantity),
    waxSpecificGravity: Number(waxSpecificGravity),
    fragrancePct: Number(fragrancePct),
    waxCostPerKg: Number(waxCostPerKg),
    fragranceCostPerKg: Number(fragranceCostPerKg),
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Safety Disclaimer: Mass estimates assume your entered vessel cylinder dimensions and wax specific gravity. Always check maximum fragrance load and conduct full burn-wick safety testing per wax manufacturer specifications.</span>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label>Vessel Inner Dia (cm)<input type="number" step="0.1" value={diameterCm} onChange={(e) => setDiameterCm(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Fill Height (cm)<input type="number" step="0.1" value={fillHeightCm} onChange={(e) => setFillHeightCm(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Candle Quantity<input type="number" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Wax Specific Gravity<input type="number" step="0.01" value={waxSpecificGravity} onChange={(e) => setWaxSpecificGravity(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Fragrance Load (%)<input type="number" step="0.5" value={fragrancePct} onChange={(e) => setFragrancePct(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Wax Cost ($/kg)<input type="number" step="0.5" value={waxCostPerKg} onChange={(e) => setWaxCostPerKg(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Fragrance Cost ($/kg)<input type="number" step="0.5" value={fragranceCostPerKg} onChange={(e) => setFragranceCostPerKg(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Vessel Fill Vol [Estimate]</div><div className="text-base font-bold">{res.jarVolumeMl} mL</div></div>
            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30"><div className="text-blue-600">Wax Mass [Estimate]</div><div className="text-base font-bold">{res.totalWaxG} g</div></div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Fragrance Oil [Estimate]</div><div className="text-base font-bold">{res.totalFragranceG} g</div></div>
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30"><div className="text-emerald-700">Batch Cost [Estimate]</div><div className="text-base font-bold">${res.totalCost}</div></div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1165 Soap Batch Cost Calculator
const SoapBatchCostCalcTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [ingredients, setIngredients] = useState<SoapIngredientInput[]>([
    {name: 'Olive Oil Pomace (g)', purchasedQty: 3000, purchasedPrice: 24.0, qtyUsed: 750},
    {name: 'Coconut Oil 76° (g)', purchasedQty: 1000, purchasedPrice: 12.5, qtyUsed: 350},
    {name: 'Sodium Hydroxide Lye (g)', purchasedQty: 1000, purchasedPrice: 9.0, qtyUsed: 155},
    {name: 'Essential Oil Blend (g)', purchasedQty: 100, purchasedPrice: 18.0, qtyUsed: 35},
  ]);
  const [packagingCost, setPackagingCost] = useState('6.00');
  const [overheadCost, setOverheadCost] = useState('4.50');
  const [batchOutputCount, setBatchOutputCount] = useState('12');

  const res = calcSoapBatchFromIngredients({
    ingredients,
    packagingCost: Number(packagingCost),
    overheadCost: Number(overheadCost),
    batchOutputCount: Number(batchOutputCount),
  });

  const exportTxtSummary = () => {
    const lines = [
      'SOAP BATCH COST SUMMARY (ESTIMATE ONLY)',
      ...res.rows.map((r, i) => `${i + 1}. ${r.name}: unit $${r.unitCost}, used = $${r.usedCost}`),
      `Batch Material Cost: $${res.totalBatchMaterialCost}`,
      `Packaging: $${Number(packagingCost || 0).toFixed(2)} | Overhead: $${Number(overheadCost || 0).toFixed(2)}`,
      `Estimated Total Batch Cost: $${res.estimatedTotalCost}`,
      `Cost per Unit (${batchOutputCount} bars): $${res.costPerUnit}`,
    ];
    downloadText(lines.join('\n'), 'soap-batch-cost-summary.txt');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Costing Tool Only: Does not compute chemical saponification (SAP) values, superfatting percentages, or lye safety tolerances. Follow full NaOH/KOH chemical safety PPE and tested soapmaker formulas.</span>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">Ingredient &amp; Batch Cost Breakdown</h3>
            <div className="flex gap-2">
              <button type="button" onClick={() => downloadText(
                buildCsv(['Ingredient', 'Purchased Qty', 'Purchased Price', 'Qty Used', 'Unit Cost', 'Used Cost'], ingredients.map((ing, i) => [ing.name, ing.purchasedQty, ing.purchasedPrice, ing.qtyUsed, res.rows[i]?.unitCost || '0', res.rows[i]?.usedCost || '0'])),
                'soap-batch-cost.csv'
              )} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1"><Download className="w-3 h-3" /> CSV</button>
              <button type="button" onClick={exportTxtSummary} className="px-2.5 py-1 rounded bg-blue-600 text-white font-semibold flex items-center gap-1"><Download className="w-3 h-3" /> Summary TXT</button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="grid grid-cols-12 gap-1.5 text-[11px] font-semibold text-slate-500">
              <span className="col-span-4">Ingredient</span>
              <span className="col-span-2">Pack Qty</span>
              <span className="col-span-2">Pack Price ($)</span>
              <span className="col-span-2">Qty Used</span>
              <span className="col-span-2 text-right">Line Cost</span>
            </div>
            {ingredients.map((ing, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                <input value={ing.name} onChange={(e) => setIngredients((p) => p.map((x, i) => (i === idx ? {...x, name: e.target.value} : x)))} className="col-span-4 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" min={0.01} step="1" value={ing.purchasedQty} onChange={(e) => setIngredients((p) => p.map((x, i) => (i === idx ? {...x, purchasedQty: Number(e.target.value)} : x)))} className="col-span-2 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" min={0} step="0.01" value={ing.purchasedPrice} onChange={(e) => setIngredients((p) => p.map((x, i) => (i === idx ? {...x, purchasedPrice: Number(e.target.value)} : x)))} className="col-span-2 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" min={0} step="0.1" value={ing.qtyUsed} onChange={(e) => setIngredients((p) => p.map((x, i) => (i === idx ? {...x, qtyUsed: Number(e.target.value)} : x)))} className="col-span-2 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <div className="col-span-2 flex items-center justify-end gap-1 font-mono">
                  <strong>${res.rows[idx]?.usedCost || '0.00'}</strong>
                  <button type="button" onClick={() => setIngredients((p) => p.filter((_, i) => i !== idx))} className="text-rose-600 px-1">×</button>
                </div>
              </div>
            ))}
            <button type="button" onClick={() => setIngredients((p) => [...p, {name: 'New Additive', purchasedQty: 500, purchasedPrice: 10, qtyUsed: 50}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1"><Plus className="w-3 h-3" /> Add Ingredient</button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <label>Labels &amp; Packaging ($)<input type="number" step="0.01" value={packagingCost} onChange={(e) => setPackagingCost(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Batch Overhead ($)<input type="number" step="0.01" value={overheadCost} onChange={(e) => setOverheadCost(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Batch Output Count (Bars)<input type="number" min={1} value={batchOutputCount} onChange={(e) => setBatchOutputCount(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Material Cost [Estimate]</div><div className="text-lg font-bold">${res.totalBatchMaterialCost}</div></div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Batch Cost [Estimate]</div><div className="text-lg font-bold">${res.estimatedTotalCost}</div></div>
            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30"><div className="text-blue-600">Cost per Unit [Estimate]</div><div className="text-lg font-bold">${res.costPerUnit}</div></div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1166 Resin Project Material Calculator
const ResinMaterialCalcTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [shape, setShape] = useState<'rectangular' | 'cylinder'>('rectangular');
  const [lengthOrDiaCm, setLengthOrDiaCm] = useState('25');
  const [widthCm, setWidthCm] = useState('18');
  const [depthCm, setDepthCm] = useState('1.2');
  const [density, setDensity] = useState('1.12');
  const [partARatio, setPartARatio] = useState('1');
  const [partBRatio, setPartBRatio] = useState('1');

  const res = calcResinMaterials({
    shape,
    lengthOrDiaCm: Number(lengthOrDiaCm),
    widthCm: Number(widthCm),
    depthCm: Number(depthCm),
    densityGPerCm3: Number(density),
    partARatio: Number(partARatio),
    partBRatio: Number(partBRatio),
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Epoxy Resin Safety: Use proper nitrile gloves and ventilation/respirator PPE. Verify whether your resin manufacturer specifies Part A:B mix ratios by <strong>volume</strong> or by <strong>weight</strong>, as densities differ!</span>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label>Mould Shape<select value={shape} onChange={(e) => setShape(e.target.value as 'rectangular' | 'cylinder')} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="rectangular">Rectangular</option><option value="cylinder">Circular / Cylinder</option></select></label>
            <label>{shape === 'rectangular' ? 'Length (cm)' : 'Diameter (cm)'}<input type="number" step="0.1" value={lengthOrDiaCm} onChange={(e) => setLengthOrDiaCm(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            {shape === 'rectangular' && <label>Width (cm)<input type="number" step="0.1" value={widthCm} onChange={(e) => setWidthCm(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>}
            <label>Pour Depth (cm)<input type="number" step="0.1" value={depthCm} onChange={(e) => setDepthCm(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Mixed Density (g/cm³)<input type="number" step="0.01" value={density} onChange={(e) => setDensity(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Part A Ratio<input type="number" step="0.1" value={partARatio} onChange={(e) => setPartARatio(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Part B Ratio<input type="number" step="0.1" value={partBRatio} onChange={(e) => setPartBRatio(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Volume</div><div className="text-base font-bold">{res.volumeMl} mL</div></div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Est. Weight</div><div className="text-base font-bold">{res.totalWeightG} g</div></div>
            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30"><div className="text-blue-600">Part A Resin</div><div className="text-base font-bold">{res.partAMl} mL / {res.partAG} g</div></div>
            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30"><div className="text-blue-600">Part B Hardener</div><div className="text-base font-bold">{res.partBMl} mL / {res.partBG} g</div></div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1167 DIY Cutting List Generator
interface CutListRow {
  id: string;
  kind: 'b12_craft_cutlist';
  partName: string;
  material: string;
  thicknessMm: number;
  widthMm: number;
  lengthMm: number;
  qty: number;
  edgeGrainNotes: string;
}

const DiyCuttingListTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<CutListRow[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [partName, setPartName] = useState('');
  const [material, setMaterial] = useState('18mm Birch Plywood');
  const [thicknessMm, setThicknessMm] = useState('18');
  const [widthMm, setWidthMm] = useState('400');
  const [lengthMm, setLengthMm] = useState('720');
  const [qty, setQty] = useState('2');
  const [edgeGrainNotes, setEdgeGrainNotes] = useState('Grain lengthwise · Band front edge');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<CutListRow>('toolState').then((all) => setRows(all.filter((x) => x.kind === 'b12_craft_cutlist')));
  }, []);

  const totalPieces = useMemo(() => rows.reduce((s, r) => s + r.qty, 0), [rows]);
  const totalAreaM2 = useMemo(() => rows.reduce((s, r) => s + ((r.widthMm * r.lengthMm) / 1_000_000) * r.qty, 0), [rows]);

  const resetForm = () => {
    setEditingId(null);
    setPartName('');
    setErr('');
  };

  const saveRow = async () => {
    if (!partName.trim()) {
      setErr('Please enter a Part Name.');
      return;
    }
    setErr('');
    const item: CutListRow = {
      id: editingId || makeCraftId('cutl'),
      kind: 'b12_craft_cutlist',
      partName: partName.trim(),
      material,
      thicknessMm: Number(thicknessMm) || 0,
      widthMm: Number(widthMm) || 0,
      lengthMm: Number(lengthMm) || 0,
      qty: Math.max(1, Number(qty) || 1),
      edgeGrainNotes,
    };
    await dbPut('toolState', item);
    setRows((p) => (editingId ? p.map((x) => (x.id === editingId ? item : x)) : [item, ...p]));
    resetForm();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">{editingId ? 'Edit Cutting List Part' : 'Add Cutting List Part'}</h3>
            <div className="flex gap-2">
              <button type="button" onClick={() => downloadText(
                buildCsv(['Part', 'Material', 'Thickness(mm)', 'Width(mm)', 'Length(mm)', 'Qty', 'Notes'], rows.map((r) => [r.partName, r.material, r.thicknessMm, r.widthMm, r.lengthMm, r.qty, r.edgeGrainNotes])),
                'diy-cutting-list.csv'
              )} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">CSV</button>
              <button type="button" onClick={async () => {
                const bytes = await exportCraftPdf('DIY Workshop Cutting List', `${totalPieces} Total Pieces · ${totalAreaM2.toFixed(2)} m2`, [
                  {heading: 'Parts Schedule', lines: rows.map((r) => `${r.qty}x ${r.partName} [${r.material}] ${r.thicknessMm}x${r.widthMm}x${r.lengthMm}mm (${r.edgeGrainNotes})`)},
                ]);
                downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), 'diy-cutting-list.pdf');
              }} className="px-2.5 py-1 rounded bg-blue-600 text-white font-semibold">PDF</button>
            </div>
          </div>
          {err && <div className="p-2 rounded bg-rose-50 text-rose-700">{err}</div>}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            <input value={partName} onChange={(e) => setPartName(e.target.value)} placeholder="Part name (Side Panel)" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={material} onChange={(e) => setMaterial(e.target.value)} placeholder="Material" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Qty" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={edgeGrainNotes} onChange={(e) => setEdgeGrainNotes(e.target.value)} placeholder="Edge/grain notes" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <label>Thickness mm<input type="number" value={thicknessMm} onChange={(e) => setThicknessMm(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Width mm<input type="number" value={widthMm} onChange={(e) => setWidthMm(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Length mm<input type="number" value={lengthMm} onChange={(e) => setLengthMm(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <div className="col-span-3 flex items-end gap-2">
              <button type="button" onClick={saveRow} className="h-8 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Part' : 'Add Part'}</button>
              {editingId && <button type="button" onClick={resetForm} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 font-mono pt-1">
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950">Total Piece Count: <strong>{totalPieces}</strong></div>
            <div className="p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/30">Total Panel Area [Estimate]: <strong>{totalAreaM2.toFixed(2)} m²</strong></div>
          </div>
        </div>
        {rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-slate-500">
            No cutting list parts saved yet. Add parts above to compute total piece count and export CSV/PDF.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            {rows.map((r) => (
              <div key={r.id} className="p-3 flex justify-between items-center gap-2">
                <div>
                  <strong>{r.qty}× {r.partName}</strong> · <span className="text-slate-500">{r.material}</span>
                  <div className="font-mono text-slate-500">{r.thicknessMm} × {r.widthMm} × {r.lengthMm} mm · {r.edgeGrainNotes}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => {
                    setEditingId(r.id); setPartName(r.partName); setMaterial(r.material);
                    setThicknessMm(String(r.thicknessMm)); setWidthMm(String(r.widthMm)); setLengthMm(String(r.lengthMm));
                    setQty(String(r.qty)); setEdgeGrainNotes(r.edgeGrainNotes); setErr('');
                  }} className="text-blue-600"><Edit3 className="w-4 h-4" /></button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1168 DIY Project Material Estimator
interface DiyMatRow {
  id: string;
  kind: 'b12_craft_diy_est';
  item: string;
  category: string;
  dimensions?: string;
  notes?: string;
  qty: number;
  unitCost: number;
  wastePct: number;
}

const DiyProjectEstimatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [rows, setRows] = useState<DiyMatRow[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [item, setItem] = useState('');
  const [category, setCategory] = useState('Lumber');
  const [dimensions, setDimensions] = useState('');
  const [notes, setNotes] = useState('');
  const [qty, setQty] = useState('4');
  const [unitCost, setUnitCost] = useState('14.50');
  const [wastePct, setWastePct] = useState('10');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<DiyMatRow>('toolState').then((all) => setRows(all.filter((x) => x.kind === 'b12_craft_diy_est')));
  }, []);

  const grandTotal = useMemo(() => rows.reduce((s, r) => s + r.qty * r.unitCost * (1 + r.wastePct / 100), 0), [rows]);

  const resetForm = () => {
    setEditingId(null);
    setItem('');
    setDimensions('');
    setNotes('');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">Materials, Fasteners &amp; Consumables Estimator</h3>
            <div className="flex items-center gap-2">
              <strong className="font-mono text-sm">Est. Total: ${grandTotal.toFixed(2)}</strong>
              <button type="button" onClick={async () => {
                await pushSharedExpense({description: `DIY Material Estimate (${rows.length} line items)`, category: 'DIY & Workshop', amount: Number(grandTotal.toFixed(2)), dateYmd: todayYmd()});
                showToast('Pushed to Expense Logbook (#448)');
              }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Push Total to Expenses (#448)</button>
            </div>
          </div>
          {err && <div className="p-2 rounded bg-rose-50 text-rose-700">{err}</div>}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            <input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Item (Pocket Screws 100pk)" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {['Lumber', 'Fasteners', 'Adhesives / Finish', 'Hardware', 'Consumables'].map((c) => <option key={c}>{c}</option>)}
            </select>
            <input value={dimensions} onChange={(e) => setDimensions(e.target.value)} placeholder="Size / Spec (32mm)" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" step="0.5" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Qty" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <div className="flex gap-1">
              <input type="number" step="0.01" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} placeholder="$" className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="number" step="1" value={wastePct} onChange={(e) => setWastePct(e.target.value)} title="Waste %" className="w-14 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
          </div>
          <div className="flex gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (brand, aisle, spare allowance...)" className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => {
              if (!item.trim()) { setErr('Please enter an Item name.'); return; }
              setErr('');
              const row: DiyMatRow = {id: editingId || makeCraftId('dyi'), kind: 'b12_craft_diy_est', item: item.trim(), category, dimensions, notes, qty: Number(qty) || 1, unitCost: Number(unitCost) || 0, wastePct: Number(wastePct) || 0};
              await dbPut('toolState', row);
              setRows((p) => (editingId ? p.map((x) => (x.id === editingId ? row : x)) : [row, ...p]));
              resetForm();
            }} className="h-8 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Line' : 'Add Material Line'}</button>
            {editingId && <button type="button" onClick={resetForm} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>
        {rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-slate-500">
            No DIY estimate line items saved yet. Add materials or hardware above to calculate waste-adjusted project totals.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            {rows.map((r) => (
              <div key={r.id} className="p-3 flex justify-between items-center gap-2">
                <div>
                  <span><strong>{r.item}</strong> [{r.category}]{r.dimensions ? ` · ${r.dimensions}` : ''} · {r.qty} × ${r.unitCost.toFixed(2)} (+{r.wastePct}% waste) = <strong className="font-mono">${(r.qty * r.unitCost * (1 + r.wastePct / 100)).toFixed(2)}</strong></span>
                  {r.notes && <div className="text-slate-500">{r.notes}</div>}
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => {
                    setEditingId(r.id); setItem(r.item); setCategory(r.category); setDimensions(r.dimensions || '');
                    setNotes(r.notes || ''); setQty(String(r.qty)); setUnitCost(String(r.unitCost)); setWastePct(String(r.wastePct)); setErr('');
                  }} className="text-blue-600"><Edit3 className="w-4 h-4" /></button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1169 Woodworking Board Foot Calculator
interface BoardPieceRaw {
  name: string;
  thicknessVal: number;
  widthVal: number;
  lengthVal: number;
  qty: number;
  pricePerBf: number;
}

const BoardFootCalcTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [twUnit, setTwUnit] = useState<CraftLengthUnit>('in');
  const [lenUnit, setLenUnit] = useState<CraftLengthUnit>('ft');
  const [pieces, setPieces] = useState<BoardPieceRaw[]>([
    {name: 'Tabletop Boards (8/4 Walnut)', thicknessVal: 2, widthVal: 8, lengthVal: 8, qty: 4, pricePerBf: 11.5},
    {name: 'Apron Stock (4/4 Walnut)', thicknessVal: 1, widthVal: 4, lengthVal: 6, qty: 2, pricePerBf: 9.25},
  ]);

  const changeTwUnit = (nextU: CraftLengthUnit) => {
    setPieces((prev) => prev.map((p) => ({
      ...p,
      thicknessVal: convertCraftLength(p.thicknessVal, twUnit, nextU),
      widthVal: convertCraftLength(p.widthVal, twUnit, nextU),
    })));
    setTwUnit(nextU);
  };

  const changeLenUnit = (nextU: CraftLengthUnit) => {
    setPieces((prev) => prev.map((p) => ({
      ...p,
      lengthVal: convertCraftLength(p.lengthVal, lenUnit, nextU),
    })));
    setLenUnit(nextU);
  };

  const res = calcBoardFeetSummary(
    pieces.map((p) => ({
      name: p.name,
      thicknessIn: convertCraftLength(p.thicknessVal, twUnit, 'in'),
      widthIn: convertCraftLength(p.widthVal, twUnit, 'in'),
      lengthFt: convertCraftLength(p.lengthVal, lenUnit, 'ft'),
      qty: p.qty,
      pricePerBf: p.pricePerBf,
    }))
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div>
            <h3 className="font-bold text-sm">Lumber Board Feet &amp; Pricing</h3>
            <div className="text-slate-500 font-mono">Formula: (Thickness" × Width" × Length') ÷ 12 × Qty</div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1">T/W Unit:
              <select value={twUnit} onChange={(e) => changeTwUnit(e.target.value as CraftLengthUnit)} className="h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="in">in</option><option value="cm">cm</option><option value="mm">mm</option>
              </select>
            </label>
            <label className="flex items-center gap-1">Len Unit:
              <select value={lenUnit} onChange={(e) => changeLenUnit(e.target.value as CraftLengthUnit)} className="h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="ft">ft</option><option value="in">in</option><option value="m">m</option><option value="cm">cm</option>
              </select>
            </label>
            {onOpenTool && (
              <button type="button" onClick={() => onOpenTool('conv-length')} className="text-blue-600 hover:underline flex items-center gap-1">
                Length Converter (#001) <ExternalLink className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
        <div className="space-y-2">
          <div className="grid grid-cols-7 gap-1.5 text-[10px] text-slate-500 font-semibold">
            <span className="col-span-2">Lumber Description</span>
            <span>Thick ({twUnit})</span>
            <span>Width ({twUnit})</span>
            <span>Length ({lenUnit})</span>
            <span>Qty</span>
            <span>$/BF</span>
          </div>
          {pieces.map((p, idx) => (
            <div key={idx} className="grid grid-cols-7 gap-1.5 items-center">
              <input value={p.name} onChange={(e) => setPieces((prev) => prev.map((x, i) => (i === idx ? {...x, name: e.target.value} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" step="0.25" value={p.thicknessVal} onChange={(e) => setPieces((prev) => prev.map((x, i) => (i === idx ? {...x, thicknessVal: Number(e.target.value) || 0} : x)))} title={`Thick (${twUnit})`} className="h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 font-mono" />
              <input type="number" step="0.25" value={p.widthVal} onChange={(e) => setPieces((prev) => prev.map((x, i) => (i === idx ? {...x, widthVal: Number(e.target.value) || 0} : x)))} title={`Width (${twUnit})`} className="h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 font-mono" />
              <input type="number" step="0.5" value={p.lengthVal} onChange={(e) => setPieces((prev) => prev.map((x, i) => (i === idx ? {...x, lengthVal: Number(e.target.value) || 0} : x)))} title={`Length (${lenUnit})`} className="h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 font-mono" />
              <input type="number" min={1} value={p.qty} onChange={(e) => setPieces((prev) => prev.map((x, i) => (i === idx ? {...x, qty: Number(e.target.value) || 1} : x)))} title="Qty" className="h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 font-mono" />
              <div className="flex gap-1">
                <input type="number" step="0.25" value={p.pricePerBf} onChange={(e) => setPieces((prev) => prev.map((x, i) => (i === idx ? {...x, pricePerBf: Number(e.target.value) || 0} : x)))} title="$/BF" className="w-full h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 font-mono" />
                <button type="button" onClick={() => setPieces((prev) => prev.filter((_, i) => i !== idx))} className="text-rose-600 px-1">×</button>
              </div>
            </div>
          ))}
          <button type="button" onClick={() => setPieces((p) => [...p, {name: 'Board', thicknessVal: convertCraftLength(1, 'in', twUnit), widthVal: convertCraftLength(6, 'in', twUnit), lengthVal: convertCraftLength(8, 'ft', lenUnit), qty: 1, pricePerBf: 7}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1"><Plus className="w-3 h-3" /> Add Lumber Row</button>
        </div>
        <div className="grid grid-cols-2 gap-3 font-mono">
          <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30"><div className="text-blue-600">Total Board Feet [Estimate]</div><div className="text-lg font-bold">{res.totalBoardFeet} BF</div></div>
          <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30"><div className="text-emerald-700">Estimated Lumber Cost</div><div className="text-lg font-bold">${res.totalCost}</div></div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1170 Wood Cutting Optimiser
const WoodCuttingOptimiserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [stockLength, setStockLength] = useState('2400');
  const [trimEnds, setTrimEnds] = useState('15');
  const [kerf, setKerf] = useState('3');
  const [requests, setRequests] = useState<WoodCutRequest[]>([
    {label: 'Shelf', length: 900, qty: 3},
    {label: 'Stile', length: 1100, qty: 2},
    {label: 'Brace', length: 420, qty: 4},
  ]);

  const plan = optimiseWoodCuts1D({
    stockLength: Number(stockLength),
    trimEnds: Number(trimEnds),
    kerf: Number(kerf),
    requests,
  });

  const CUT_COLORS = ['#2563eb', '#059669', '#d97706', '#7c3aed', '#e11d48', '#0891b2'];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <label>Stock Board Length (mm)<input type="number" value={stockLength} onChange={(e) => setStockLength(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Trim Each End (mm)<input type="number" value={trimEnds} onChange={(e) => setTrimEnds(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Blade Kerf (mm)<input type="number" step="0.5" value={kerf} onChange={(e) => setKerf(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="space-y-1.5">
            {requests.map((r, idx) => (
              <div key={idx} className="grid grid-cols-4 gap-2 items-center">
                <input value={r.label} onChange={(e) => setRequests((p) => p.map((x, i) => (i === idx ? {...x, label: e.target.value} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" value={r.length} onChange={(e) => setRequests((p) => p.map((x, i) => (i === idx ? {...x, length: Number(e.target.value)} : x)))} title="Length mm" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <div className="flex gap-1">
                  <input type="number" min={1} value={r.qty} onChange={(e) => setRequests((p) => p.map((x, i) => (i === idx ? {...x, qty: Number(e.target.value)} : x)))} title="Qty" className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  <button type="button" onClick={() => setRequests((p) => p.filter((_, i) => i !== idx))} className="text-rose-600 px-1">×</button>
                </div>
              </div>
            ))}
            <button type="button" onClick={() => setRequests((p) => [...p, {label: 'Part', length: 300, qty: 1}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">Add Cut Piece</button>
          </div>

          {!plan.ok ? (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700">{plan.error}</div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap justify-between items-center gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono">
                <span>Stock Bars Needed: <strong>{plan.totalBars}</strong> · Efficiency: <strong>{plan.efficiencyPct}%</strong> · Offcut: <strong>{plan.totalOffcut} mm</strong></span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-sans font-semibold ${plan.isExactOptimum ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>{plan.algorithmLabel}</span>
              </div>
              {plan.bars.map((bar) => (
                <div key={bar.barIndex} className="space-y-1">
                  <div className="flex justify-between font-mono text-[11px]">
                    <strong>Stock Bar #{bar.barIndex}</strong>
                    <span>Used {bar.usedLength} mm · Offcut {bar.offcutLength} mm</span>
                  </div>
                  <svg viewBox="0 0 1000 32" className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-slate-200 dark:bg-slate-800">
                    {(() => {
                      const usable = Math.max(1, Number(stockLength) - Number(trimEnds) * 2);
                      let cursor = 0;
                      return bar.cuts.map((c, idx) => {
                        const x = (cursor / usable) * 1000;
                        const w = (c.length / usable) * 1000;
                        cursor += c.length + (Number(kerf) || 0);
                        return (
                          <g key={idx}>
                            <rect x={x} y={2} width={Math.max(2, w - 1)} height={28} fill={CUT_COLORS[idx % CUT_COLORS.length]} rx={2} />
                            {w > 55 && <text x={x + 6} y={20} fill="#ffffff" fontSize="11" fontFamily="monospace">{c.label} ({c.length})</text>}
                          </g>
                        );
                      });
                    })()}
                  </svg>
                </div>
              ))}
              <button type="button" onClick={() => downloadText(
                plan.bars.map((b) => `Bar #${b.barIndex}: ${b.cuts.map((c) => `${c.label} ${c.length}mm`).join(' | ')} (Offcut ${b.offcutLength}mm)`).join('\n'),
                'wood-cut-plan.txt'
              )} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Export Cut Summary</button>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #1171 Mosaic Tile Pattern Designer
interface SavedMosaicPattern {
  id: string;
  kind: 'b12_craft_mosaic';
  patternName: string;
  rows: number;
  cols: number;
  grid: string[];
}

const MosaicTileDesignerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [patternName, setPatternName] = useState('Geometric Medallion');
  const [rows, setRows] = useState(12);
  const [cols, setCols] = useState(12);
  const [palette] = useState(['#0f172a', '#2563eb', '#0d9488', '#f59e0b', '#e11d48', '#f8fafc']);
  const [activeHex, setActiveHex] = useState('#0d9488');
  const [mirrorH, setMirrorH] = useState(true);
  const [mirrorV, setMirrorV] = useState(false);
  const [grid, setGrid] = useState<string[]>(() => Array(144).fill('#f8fafc'));
  const [undoStack, setUndoStack] = useState<string[][]>([]);
  const [redoStack, setRedoStack] = useState<string[][]>([]);
  const [savedPatterns, setSavedPatterns] = useState<SavedMosaicPattern[]>([]);

  useEffect(() => {
    dbGetAll<SavedMosaicPattern>('toolState').then((all) => setSavedPatterns(all.filter((x) => x.kind === 'b12_craft_mosaic')));
  }, []);

  const clickTile = (r: number, c: number) => {
    setUndoStack((u) => [...u.slice(-24), grid]);
    setRedoStack([]);
    const targets = new Set<number>([r * cols + c]);
    if (mirrorH) targets.add(r * cols + (cols - 1 - c));
    if (mirrorV) targets.add((rows - 1 - r) * cols + c);
    if (mirrorH && mirrorV) targets.add((rows - 1 - r) * cols + (cols - 1 - c));
    setGrid((g) => g.map((val, idx) => (targets.has(idx) ? activeHex : val)));
  };

  const buildSvg = () =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * 20}" height="${rows * 20}">${grid.map((hex, idx) => `<rect x="${(idx % cols) * 20}" y="${Math.floor(idx / cols) * 20}" width="19" height="19" fill="${hex}"/>`).join('')}</svg>`;

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    grid.forEach((h) => m.set(h, (m.get(h) || 0) + 1));
    return Array.from(m.entries());
  }, [grid]);

  const savePattern = async (nameOverride?: string) => {
    const rec: SavedMosaicPattern = {
      id: makeCraftId('mos'),
      kind: 'b12_craft_mosaic',
      patternName: nameOverride || patternName.trim() || 'Mosaic Pattern',
      rows,
      cols,
      grid: [...grid],
    };
    await dbPut('toolState', rec);
    setSavedPatterns((p) => [rec, ...p]);
    showToast(`Saved "${rec.patternName}"`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2 items-center justify-between">
            <div className="flex flex-wrap gap-2 items-center">
              <input value={patternName} onChange={(e) => setPatternName(e.target.value)} placeholder="Pattern name" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" />
              <label>Rows <input type="number" value={rows} onChange={(e) => { const v = Math.max(4, Math.min(24, Number(e.target.value))); setRows(v); setGrid(Array(v * cols).fill('#f8fafc')); setUndoStack([]); setRedoStack([]); }} className="w-14 h-8 px-1 rounded border font-mono" /></label>
              <label>Cols <input type="number" value={cols} onChange={(e) => { const v = Math.max(4, Math.min(24, Number(e.target.value))); setCols(v); setGrid(Array(rows * v).fill('#f8fafc')); setUndoStack([]); setRedoStack([]); }} className="w-14 h-8 px-1 rounded border font-mono" /></label>
              <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={mirrorH} onChange={(e) => setMirrorH(e.target.checked)} /> Mirror H</label>
              <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={mirrorV} onChange={(e) => setMirrorV(e.target.checked)} /> Mirror V</label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" disabled={!undoStack.length} onClick={() => { const p = undoStack[undoStack.length - 1]; setUndoStack((u) => u.slice(0, -1)); setRedoStack((r) => [...r, grid]); setGrid(p); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Undo</button>
              <button type="button" disabled={!redoStack.length} onClick={() => { const n = redoStack[redoStack.length - 1]; setRedoStack((r) => r.slice(0, -1)); setUndoStack((u) => [...u, grid]); setGrid(n); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Redo</button>
              <button type="button" onClick={() => savePattern()} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-semibold">Save</button>
              <button type="button" onClick={() => savePattern(`${patternName.trim() || 'Mosaic'} (Copy)`)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1"><Copy className="w-3 h-3" /> Duplicate</button>
              <button type="button" onClick={() => downloadText(JSON.stringify({patternName, rows, cols, grid}, null, 2), 'mosaic-pattern.json', 'application/json')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">JSON</button>
              <button type="button" onClick={() => downloadText(buildSvg(), 'mosaic-pattern.svg', 'image/svg+xml')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">SVG</button>
              <button type="button" onClick={() => exportSvgToPngB(buildSvg(), cols * 30, rows * 30, 'mosaic-pattern.png')} className="px-2.5 py-1 rounded bg-blue-600 text-white font-semibold">PNG</button>
            </div>
          </div>
          <div className="flex gap-2 items-center">
            <span>Tile Colour:</span>
            {palette.map((h) => (
              <button key={h} type="button" onClick={() => setActiveHex(h)} className={`w-7 h-7 rounded border-2 ${activeHex === h ? 'border-blue-600 scale-110' : 'border-slate-300'}`} style={{backgroundColor: h}} />
            ))}
          </div>
          <div className="inline-grid gap-0.5 p-2 rounded bg-slate-200 dark:bg-slate-800" style={{gridTemplateColumns: `repeat(${cols}, 22px)`}}>
            {grid.map((hex, i) => (
              <button key={i} type="button" onClick={() => clickTile(Math.floor(i / cols), i % cols)} className="w-[22px] h-[22px] border border-slate-400/50" style={{backgroundColor: hex}} />
            ))}
          </div>
          <div className="flex flex-wrap gap-2 font-mono">
            {counts.map(([h, n]) => <span key={h} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-800 inline-flex items-center gap-1"><span className="w-3 h-3 inline-block border" style={{backgroundColor: h}} /> {h}: {n} tiles</span>)}
          </div>
        </div>
        {savedPatterns.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <strong className="text-sm">Saved Patterns ({savedPatterns.length})</strong>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {savedPatterns.map((pat) => (
                <div key={pat.id} className="py-1.5 flex justify-between items-center gap-2">
                  <span><strong>{pat.patternName}</strong> · <span className="font-mono text-slate-500">{pat.rows}×{pat.cols}</span></span>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => {
                      setPatternName(pat.patternName); setRows(pat.rows); setCols(pat.cols);
                      setGrid(pat.grid); setUndoStack([]); setRedoStack([]);
                    }} className="text-blue-600">Load</button>
                    <button type="button" onClick={async () => { await dbDelete('toolState', pat.id); setSavedPatterns((p) => p.filter((x) => x.id !== pat.id)); }} className="text-rose-600">Del</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1172 DIY Paint Mix Record
interface PaintMixRecord {
  id: string;
  kind: 'b12_craft_paint';
  recipeName: string;
  project?: string;
  basePaint: string;
  baseColour?: string;
  pigments: string;
  addedColour?: string;
  qtyAdded?: string;
  mixingRatio?: string;
  swatchHex: string;
  notes: string;
  photoDataUrl?: string;
}

const DiyPaintMixRecordTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [records, setRecords] = useState<PaintMixRecord[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [recipeName, setRecipeName] = useState('');
  const [project, setProject] = useState('Living Room Accent Shelf');
  const [basePaint, setBasePaint] = useState('Matte Acrylic White (100g)');
  const [baseColour, setBaseColour] = useState('Warm Titanium White');
  const [pigments, setPigments] = useState('Yellow Ochre 4g · Burnt Umber 1.5g');
  const [addedColour, setAddedColour] = useState('Yellow Ochre + Burnt Umber');
  const [qtyAdded, setQtyAdded] = useState('5.5g');
  const [mixingRatio, setMixingRatio] = useState('18:1');
  const [swatchHex, setSwatchHex] = useState('#d4a373');
  const [notes, setNotes] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>();
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<PaintMixRecord>('toolState').then((all) => setRecords(all.filter((x) => x.kind === 'b12_craft_paint')));
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setRecipeName('');
    setNotes('');
    setPhotoDataUrl(undefined);
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200">
          Colour Rendering Notice: Digital HEX swatches depend on screen calibration and cannot match real wet/dry paint undertones. Always keep physical dried test cards for exact reproduction.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          {err && <div className="p-2 rounded bg-rose-50 text-rose-700">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={recipeName} onChange={(e) => setRecipeName(e.target.value)} placeholder="Recipe name (Warm Clay #4)" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={project} onChange={(e) => setProject(e.target.value)} placeholder="Project / Surface" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="flex items-center gap-2">
              <input type="color" value={swatchHex} onChange={(e) => setSwatchHex(e.target.value)} className="h-8 w-10 rounded border" />
              <span className="font-mono">{swatchHex}</span>
            </div>
            <input value={basePaint} onChange={(e) => setBasePaint(e.target.value)} placeholder="Base paint & weight" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={baseColour} onChange={(e) => setBaseColour(e.target.value)} placeholder="Base colour" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={addedColour} onChange={(e) => setAddedColour(e.target.value)} placeholder="Added tint / colour" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={qtyAdded} onChange={(e) => setQtyAdded(e.target.value)} placeholder="Qty added (5.5g / 12 drops)" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={mixingRatio} onChange={(e) => setMixingRatio(e.target.value)} placeholder="Mixing ratio (18:1)" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={pigments} onChange={(e) => setPigments(e.target.value)} placeholder="Pigment drops / grams" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex flex-wrap gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Drying shift / sheen notes" className="flex-1 min-w-[180px] h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <label className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Test Card
              <input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhotoDataUrl(await readFileAsDataUrlSafe(f)); }} />
            </label>
            <button type="button" onClick={async () => {
              if (!recipeName.trim()) { setErr('Please enter a Recipe Name.'); return; }
              setErr('');
              const rec: PaintMixRecord = {id: editingId || makeCraftId('pnt'), kind: 'b12_craft_paint', recipeName: recipeName.trim(), project, basePaint, baseColour, pigments, addedColour, qtyAdded, mixingRatio, swatchHex, notes, photoDataUrl};
              await dbPut('toolState', rec);
              setRecords((p) => (editingId ? p.map((x) => (x.id === editingId ? rec : x)) : [rec, ...p]));
              resetForm();
            }} className="h-8 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Mix' : 'Save Mix'}</button>
            {editingId && <button type="button" onClick={resetForm} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>
        {records.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-slate-500">
            No paint mixing formulas saved yet. Log base colour, tint quantities, ratio, and swatch card photos above.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {records.map((r) => (
              <div key={r.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-lg border shrink-0" style={{backgroundColor: r.swatchHex}} />
                  <div className="flex-1">
                    <strong>{r.recipeName}</strong> {r.project && <span className="text-slate-500">· {r.project}</span>}
                    <div className="text-slate-500">Base: {r.basePaint} ({r.baseColour || '—'})</div>
                    <div className="font-mono text-slate-600 dark:text-slate-300">Added: {r.addedColour || r.pigments} ({r.qtyAdded || '—'}) · Ratio {r.mixingRatio || '—'}</div>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => {
                      setEditingId(r.id); setRecipeName(r.recipeName); setProject(r.project || '');
                      setBasePaint(r.basePaint); setBaseColour(r.baseColour || ''); setPigments(r.pigments);
                      setAddedColour(r.addedColour || ''); setQtyAdded(r.qtyAdded || ''); setMixingRatio(r.mixingRatio || '');
                      setSwatchHex(r.swatchHex); setNotes(r.notes); setPhotoDataUrl(r.photoDataUrl); setErr('');
                    }} className="text-blue-600"><Edit3 className="w-4 h-4" /></button>
                    <button type="button" onClick={async () => { await dbDelete('toolState', r.id); setRecords((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </div>
                {r.notes && <div className="text-slate-500">{r.notes}</div>}
                {r.photoDataUrl && <img src={r.photoDataUrl} alt={r.recipeName} className="w-full h-24 object-cover rounded border" />}
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1173 Craft Instruction Book Builder
interface InstructionStep {
  id: string;
  heading: string;
  text: string;
  photoDataUrl?: string;
  caption?: string;
}

interface InstructionBook {
  id: string;
  kind: 'b12_craft_book';
  title: string;
  author: string;
  notes?: string;
  materials: string[];
  steps: InstructionStep[];
}

const CraftInstructionBookTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [books, setBooks] = useState<InstructionBook[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('Hand-Stitched Leather Wallet');
  const [author, setAuthor] = useState('');
  const [bookNotes, setBookNotes] = useState('');
  const [materialsText, setMaterialsText] = useState('Veg-tan leather 1.5mm\nWaxed linen thread 0.6mm\nHarness needles (2x)');
  const [steps, setSteps] = useState<InstructionStep[]>([
    {id: 'st1', heading: 'Cut Template Pieces', text: 'Score pattern pieces cleanly using a steel straightedge.'},
  ]);
  const [stepHead, setStepHead] = useState('');
  const [stepText, setStepText] = useState('');
  const [stepPhoto, setStepPhoto] = useState<string | undefined>();
  const [stepCaption, setStepCaption] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<InstructionBook>('toolState').then((all) => setBooks(all.filter((x) => x.kind === 'b12_craft_book')));
  }, []);

  const saveBook = async () => {
    if (!title.trim()) {
      setErr('Please enter a Booklet Title.');
      return;
    }
    setErr('');
    const item: InstructionBook = {
      id: editingId || makeCraftId('cbook'),
      kind: 'b12_craft_book',
      title: title.trim(),
      author: author.trim() || 'Workshop Author',
      notes: bookNotes,
      materials: materialsText.split('\n').map((s) => s.trim()).filter(Boolean),
      steps,
    };
    await dbPut('toolState', item);
    setBooks((p) => (editingId ? p.map((x) => (x.id === editingId ? item : x)) : [item, ...p]));
    setEditingId(null);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          {err && <div className="p-2 rounded bg-rose-50 text-rose-700">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Booklet Title" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold" />
            <input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Author / Studio Name" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <input value={bookNotes} onChange={(e) => setBookNotes(e.target.value)} placeholder="Booklet notes / skill tips..." className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <label>Materials List (verbatim lines)<textarea value={materialsText} onChange={(e) => setMaterialsText(e.target.value)} rows={3} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={stepHead} onChange={(e) => setStepHead(e.target.value)} placeholder="Step heading" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={stepText} onChange={(e) => setStepText(e.target.value)} placeholder="Step instructions (preserved verbatim)" className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={stepCaption} onChange={(e) => setStepCaption(e.target.value)} placeholder="Photo caption (optional)" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Attach Step Photo
              <input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setStepPhoto(await readFileAsDataUrlSafe(f)); }} />
            </label>
            <button type="button" onClick={() => {
              if (!stepText.trim()) return;
              setSteps((p) => [...p, {id: makeCraftId('stp'), heading: stepHead.trim() || `Step ${p.length + 1}`, text: stepText.trim(), photoDataUrl: stepPhoto, caption: stepCaption.trim() || undefined}]);
              setStepHead(''); setStepText(''); setStepPhoto(undefined); setStepCaption('');
            }} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Add Step</button>
            <button type="button" onClick={saveBook} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Booklet' : 'Save Booklet'}</button>
            {editingId && <button type="button" onClick={() => setEditingId(null)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
            <button type="button" onClick={async () => {
              const mats = materialsText.split('\n').map((s) => s.trim()).filter(Boolean);
              const bytes = await exportCraftPdf(title, `By ${author || 'Workshop Author'}`, [
                ...(bookNotes.trim() ? [{heading: 'Notes', lines: [bookNotes.trim()]}] : []),
                {heading: 'Materials Required', lines: mats.map((m) => `- ${m}`)},
                {heading: 'Step-by-Step Instructions', lines: steps.map((s, i) => `${i + 1}. ${s.heading}: ${s.text}${s.caption ? ` [Photo: ${s.caption}]` : ''}`)},
              ]);
              downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), 'craft-instruction-book.pdf');
            }} className="px-3 py-1.5 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">Export PDF Booklet</button>
          </div>
          <div className="space-y-1.5 pt-2">
            {steps.map((s, i) => (
              <div key={s.id} className="p-2 rounded bg-slate-50 dark:bg-slate-950 flex justify-between items-start gap-2">
                <div>
                  <strong>{i + 1}. {s.heading}</strong>: {s.text}
                  {s.photoDataUrl && (
                    <div className="mt-1">
                      <img src={s.photoDataUrl} alt={s.caption || s.heading} className="h-16 rounded border" />
                      {s.caption && <div className="text-[10px] text-slate-500 mt-0.5">{s.caption}</div>}
                    </div>
                  )}
                </div>
                <button type="button" onClick={() => setSteps((p) => p.filter((x) => x.id !== s.id))} className="text-rose-600">×</button>
              </div>
            ))}
          </div>
        </div>
        {books.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-slate-500">
            No saved instruction booklets yet. Build your first craft booklet above and export as PDF.
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5">
            <strong className="text-sm">Saved Booklets ({books.length})</strong>
            {books.map((b) => (
              <div key={b.id} className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800 last:border-none">
                <span><strong>{b.title}</strong> by {b.author} ({b.steps.length} steps)</span>
                <div className="flex gap-2">
                  <button type="button" onClick={() => {
                    setEditingId(b.id); setTitle(b.title); setAuthor(b.author); setBookNotes(b.notes || '');
                    setMaterialsText(b.materials.join('\n')); setSteps(b.steps); setErr('');
                  }} className="text-blue-600">Edit</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', b.id); setBooks((p) => p.filter((x) => x.id !== b.id)); }} className="text-rose-600">Del</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1174 Handmade Product Price Calculator
const HandmadeProductPriceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [materialsCost, setMaterialsCost] = useState('14.00');
  const [labourHours, setLabourHours] = useState('2.5');
  const [hourlyRate, setHourlyRate] = useState('22.00');
  const [overheadCost, setOverheadCost] = useState('3.50');
  const [packagingShipping, setPackagingShipping] = useState('4.00');
  const [platformFeePct, setPlatformFeePct] = useState('10');
  const [targetPct, setTargetPct] = useState('40');
  const [mode, setMode] = useState<'markup' | 'margin'>('margin');

  const res = calcHandmadePrice({
    materialsCost: Number(materialsCost),
    labourHours: Number(labourHours),
    hourlyRate: Number(hourlyRate),
    overheadCost: Number(overheadCost),
    packagingShipping: Number(packagingShipping),
    platformFeePct: Number(platformFeePct),
    targetPct: Number(targetPct),
    mode,
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <h3 className="font-bold text-sm">Handmade Goods Cost &amp; Markup vs Margin Pricing</h3>
          <div className="flex gap-1.5">
            <button type="button" onClick={() => setMode('markup')} className={`px-3 py-1 rounded border ${mode === 'markup' ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>Target Markup %</button>
            <button type="button" onClick={() => setMode('margin')} className={`px-3 py-1 rounded border ${mode === 'margin' ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>Target Margin %</button>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Materials ($)<input type="number" step="0.01" value={materialsCost} onChange={(e) => setMaterialsCost(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Labour Hours<input type="number" step="0.25" value={labourHours} onChange={(e) => setLabourHours(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Hourly Rate ($)<input type="number" step="0.5" value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Overhead ($)<input type="number" step="0.5" value={overheadCost} onChange={(e) => setOverheadCost(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Packaging / Shipping ($)<input type="number" step="0.5" value={packagingShipping} onChange={(e) => setPackagingShipping(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Marketplace / Card Fee (%)<input type="number" step="0.5" value={platformFeePct} onChange={(e) => setPlatformFeePct(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Target {mode === 'markup' ? 'Markup' : 'Margin'} (%)<input type="number" step="1" value={targetPct} onChange={(e) => setTargetPct(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">True Base Cost</div><div className="text-base font-bold">${res.baseCost}</div></div>
          <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30"><div className="text-blue-600">Suggested Retail</div><div className="text-lg font-bold">${res.suggestedRetailPrice}</div></div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Net Profit (after fees)</div><div className="text-base font-bold">${res.netProfit}</div></div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Markup / Margin</div><div className="text-sm font-bold">{res.achievedMarkupPct}% / {res.achievedMarginPct}%</div></div>
        </div>
        <div className="text-[11px] text-slate-500">
          Formula Distinction: <strong>Markup</strong> adds a percentage onto Base Cost (`Cost × (1 + r)`), whereas <strong>Gross Margin</strong> measures net profit as a percentage of selling price (`Cost ÷ (1 - r)`). Platform fees (${res.platformFeesAmount}) are backed out on top.
        </div>
      </div>
    </ToolShell>
  );
};

// #1175 Craft Workshop Dashboard
const CraftWorkshopDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [counts, setCounts] = useState({
    projects: 0,
    materials: 0,
    lowStock: 0,
    sewingSheets: 0,
    counters: 0,
    paperLayouts: 0,
    origami: 0,
    cutLists: 0,
    diyEst: 0,
    paints: 0,
    books: 0,
  });

  useEffect(() => {
    dbGetAll<{kind?: string; qty?: number; minStock?: number}>('toolState').then((all) => {
      const mats = all.filter((x) => x.kind === 'b12_craft_material');
      setCounts({
        projects: all.filter((x) => x.kind === 'b12_craft_project').length,
        materials: mats.length,
        lowStock: mats.filter((m) => (m.qty ?? 0) <= (m.minStock ?? 0)).length,
        sewingSheets: all.filter((x) => x.kind === 'b12_craft_sewing_sheet').length,
        counters: all.filter((x) => x.kind === 'b12_crochet_counter').length,
        paperLayouts: all.filter((x) => x.kind === 'b12_craft_paper_layout').length,
        origami: all.filter((x) => x.kind === 'b12_craft_origami').length,
        cutLists: all.filter((x) => x.kind === 'b12_craft_cutlist').length,
        diyEst: all.filter((x) => x.kind === 'b12_craft_diy_est').length,
        paints: all.filter((x) => x.kind === 'b12_craft_paint').length,
        books: all.filter((x) => x.kind === 'b12_craft_book').length,
      });
    });
  }, []);

  const shortcuts = [
    ['b12-1151-craft-project-planner', 'Craft Project Planner (#1151)'],
    ['b12-1152-craft-materials-register', 'Materials Register (#1152)'],
    ['b12-1155-sewing-measurement-sheet', 'Sewing Measurement Sheet (#1155)'],
    ['b12-1159-crochet-pattern-counter', 'Crochet Row Counter (#1159)'],
    ['b12-1160-beading-pattern-designer', 'Beading Designer (#1160)'],
    ['b12-1162-papercraft-layout-tool', 'Papercraft Layout (#1162)'],
    ['b12-1163-origami-diagram-notes', 'Origami Diagram Notes (#1163)'],
    ['b12-1167-diy-cutting-list-generator', 'DIY Cutting List (#1167)'],
    ['b12-1170-wood-cutting-optimiser', 'Wood Cutting Optimiser (#1170)'],
    ['b12-1172-diy-paint-mix-record', 'Paint Mix Records (#1172)'],
    ['b12-1173-craft-instruction-book-builder', 'Instruction Book Builder (#1173)'],
    ['b12-1174-handmade-product-price-calculator', 'Handmade Pricing (#1174)'],
    ['conv-length', 'Length Converter (#001)'],
    ['web-layout', 'WCAG Contrast Checker (Suite 22)'],
  ] as const;

  const cards = [
    {label: 'Craft Projects (#1151)', val: String(counts.projects)},
    {label: 'Materials Inventory (#1152)', val: `${counts.materials} (${counts.lowStock} low)`},
    {label: 'Sewing Sheets (#1155)', val: String(counts.sewingSheets)},
    {label: 'Crochet Counters (#1159)', val: String(counts.counters)},
    {label: 'Papercraft Layouts (#1162)', val: String(counts.paperLayouts)},
    {label: 'Origami Notes (#1163)', val: String(counts.origami)},
    {label: 'Cutting List Parts (#1167)', val: String(counts.cutLists)},
    {label: 'DIY Material Lines (#1168)', val: String(counts.diyEst)},
    {label: 'Paint Mix Formulas (#1172)', val: String(counts.paints)},
    {label: 'Instruction Books (#1173)', val: String(counts.books)},
  ];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 font-mono">
          {cards.map((c) => (
            <div key={c.label} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="text-[11px] text-slate-500">{c.label}</div>
              <div className="text-lg font-bold mt-1">{c.val}</div>
            </div>
          ))}
        </div>
        {onOpenTool && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Workshop &amp; Reference Launchers</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {shortcuts.map(([id, label]) => (
                <button key={id} type="button" onClick={() => onOpenTool(id)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-left font-medium flex justify-between items-center">
                  <span>{label}</span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export function renderBatch12CraftPartB(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b12-1164': return <CandleMaterialCalcTool {...props} />;
    case 'b12-1165': return <SoapBatchCostCalcTool {...props} />;
    case 'b12-1166': return <ResinMaterialCalcTool {...props} />;
    case 'b12-1167': return <DiyCuttingListTool {...props} />;
    case 'b12-1168': return <DiyProjectEstimatorTool {...props} />;
    case 'b12-1169': return <BoardFootCalcTool {...props} />;
    case 'b12-1170': return <WoodCuttingOptimiserTool {...props} />;
    case 'b12-1171': return <MosaicTileDesignerTool {...props} />;
    case 'b12-1172': return <DiyPaintMixRecordTool {...props} />;
    case 'b12-1173': return <CraftInstructionBookTool {...props} />;
    case 'b12-1174': return <HandmadeProductPriceTool {...props} />;
    case 'b12-1175': return <CraftWorkshopDashboardTool {...props} />;
    default: return null;
  }
}
