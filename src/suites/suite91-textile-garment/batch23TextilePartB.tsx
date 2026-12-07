import React, {useMemo, useState} from 'react';
import {Bell, Download, Plus, Scissors, Trash2, Upload} from 'lucide-react';
import {buildCsv, createSharedReminderB14, makeB14Id, readFileAsDataUrlSafe, todayYmd} from '../../utils/batch14Shared';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  analyseLineBalance,
  calcGarmentCosting,
  calcTextileCapacity,
  packRectangularLayout,
  type RectPatternPiece,
} from './batch23TextileEngines';

export function renderBatch23TextilePartB({tool, onOpenTool}: ToolComponentProps): React.ReactElement | null {
  const k = tool.componentKey;
  if (k === 'b23-2288') return <PatternLayoutPlanner mode="layout" />;
  if (k === 'b23-2289') return <PatternLayoutPlanner mode="marker" />;
  if (k === 'b23-2290') return <GarmentCuttingOrderManager />;
  if (k === 'b23-2291') return <GarmentProductionOrderManager />;
  if (k === 'b23-2292') return <GarmentBomBuilder />;
  if (k === 'b23-2293') return <SewingOperationPlanner />;
  if (k === 'b23-2294') return <ProductionLineBalancingCalculator />;
  if (k === 'b23-2295') return <TextileProductionCapacityCalculator />;
  if (k === 'b23-2296') return <GarmentQualityInspectionRegister />;
  if (k === 'b23-2297') return <TextileDefectCatalogueManager />;
  if (k === 'b23-2298') return <FashionCollectionSeasonPlanner />;
  if (k === 'b23-2299') return <GarmentCostingSellingPriceCalculator />;
  if (k === 'b23-2300') return <TextileGarmentDashboard onOpenTool={onOpenTool} />;
  return null;
}

const PIECE_PALETTE = ['#2563eb', '#0d9488', '#7c3aed', '#d97706', '#db2777', '#059669'];

function PatternLayoutPlanner({mode}: {mode: 'layout' | 'marker'}) {
  const [rollWidthCm, setRollWidthCm] = useState(150);
  const [endLossCm, setEndLossCm] = useState(mode === 'marker' ? 12 : 0);
  const [shrinkagePct, setShrinkagePct] = useState(mode === 'marker' ? 3 : 0);
  const [pieces, setPieces] = useState<RectPatternPiece[]>([
    {id: 'r1', label: 'Front Panel', widthCm: 56, heightCm: 72, qty: 2},
    {id: 'r2', label: 'Back Panel', widthCm: 56, heightCm: 74, qty: 2},
    {id: 'r3', label: 'Sleeve', widthCm: 42, heightCm: 28, qty: 4},
    {id: 'r4', label: 'Collar / Placket', widthCm: 44, heightCm: 14, qty: 2},
  ]);

  const packed = useMemo(() => packRectangularLayout(pieces, rollWidthCm), [pieces, rollWidthCm]);
  const adjustedLengthCm = Number(
    ((packed.totalLengthCm + Math.max(0, endLossCm)) * (1 + Math.max(0, shrinkagePct) / 100)).toFixed(1)
  );
  const svgHeight = Math.max(120, Math.round(packed.totalLengthCm * 1.4) + 20);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text={
          mode === 'marker'
            ? 'Approximate Rectangular Block Nesting: packs rectangular bounding boxes onto your fabric roll width. Does NOT compute true irregular polygon CAD marker nesting.'
            : 'Shelf-packs rectangular pattern blocks within the fabric roll width to estimate layout length and area efficiency.'
        }
        tone="amber"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
          <label className="space-y-1"><span className="font-semibold">Usable Roll Width (cm)</span><input type="number" min={20} value={rollWidthCm} onChange={(e) => setRollWidthCm(Number(e.target.value) || 150)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          {mode === 'marker' && (
            <>
              <label className="space-y-1"><span className="font-semibold">End-Loss Allowance (cm)</span><input type="number" min={0} value={endLossCm} onChange={(e) => setEndLossCm(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <label className="space-y-1"><span className="font-semibold">Shrinkage Buffer (%)</span><input type="number" step="0.5" min={0} value={shrinkagePct} onChange={(e) => setShrinkagePct(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            </>
          )}
          <button
            type="button"
            onClick={() => setPieces((p) => [...p, {id: makeB14Id('pc'), label: 'Pocket / Trim', widthCm: 20, heightCm: 22, qty: 2}])}
            className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center justify-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add Block
          </button>
        </div>

        {pieces.map((pc) => (
          <div key={pc.id} className="grid grid-cols-12 gap-2 items-center">
            <input value={pc.label} onChange={(e) => setPieces((p) => p.map((x) => (x.id === pc.id ? {...x, label: e.target.value} : x)))} className="col-span-5 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" min={1} value={pc.widthCm} onChange={(e) => setPieces((p) => p.map((x) => (x.id === pc.id ? {...x, widthCm: Number(e.target.value) || 1} : x)))} title="Width cm" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" min={1} value={pc.heightCm} onChange={(e) => setPieces((p) => p.map((x) => (x.id === pc.id ? {...x, heightCm: Number(e.target.value) || 1} : x)))} title="Height cm" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" min={1} value={pc.qty} onChange={(e) => setPieces((p) => p.map((x) => (x.id === pc.id ? {...x, qty: Number(e.target.value) || 1} : x)))} title="Qty" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={() => setPieces((p) => p.filter((x) => x.id !== pc.id))} className="col-span-1 text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-xl font-bold font-mono">{packed.totalLengthM} m ({packed.totalLengthCm} cm)</div><div className="text-[11px] text-slate-500">Packed Marker Length</div></div>
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-3.5"><div className="text-xl font-bold font-mono text-blue-700 dark:text-blue-300">{packed.efficiencyPct}%</div><div className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">Rectangular Marker Efficiency</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-xl font-bold font-mono">{(adjustedLengthCm / 100).toFixed(2)} m</div><div className="text-[11px] text-slate-500">Adjusted Length (+Allowances)</div></div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
        <div className="text-[11px] text-slate-500 mb-2">Fabric Roll Visual Preview (Width: {packed.rollWidthCm} cm × Length: {packed.totalLengthCm} cm)</div>
        <svg viewBox={`0 0 ${packed.rollWidthCm * 3} ${Math.max(120, packed.totalLengthCm * 3)}`} style={{maxHeight: `${Math.min(460, svgHeight)}px`}} className="w-full border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 rounded">
          {packed.placements.map((pl, idx) => (
            <g key={pl.id}>
              <rect
                x={pl.xCm * 3 + 1}
                y={pl.yCm * 3 + 1}
                width={Math.max(2, pl.wCm * 3 - 2)}
                height={Math.max(2, pl.hCm * 3 - 2)}
                fill={PIECE_PALETTE[idx % PIECE_PALETTE.length]}
                fillOpacity="0.22"
                stroke={PIECE_PALETTE[idx % PIECE_PALETTE.length]}
                strokeWidth="1.5"
              />
              <text x={pl.xCm * 3 + 5} y={pl.yCm * 3 + 14} fontSize="10" fill="currentColor" className="text-slate-800 dark:text-slate-100">
                {pl.label} ({pl.wCm}×{pl.hCm})
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

function GarmentCuttingOrderManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_tex_cutting"
      title="Garment Cutting Order Manager"
      filenamePrefix="garment-cutting-orders"
      notice="Track cutting room lays, ply/layer counts, marker ratios, and automatically totalled cut garment counts."
      noticeTone="blue"
      fields={[
        {key: 'cutOrderNo', label: 'Cut Order #', required: true, placeholder: 'CUT-2026-88'},
        {key: 'styleCode', label: 'Garment Style', required: true, placeholder: 'ST-POLO-04'},
        {key: 'layersCount', label: 'Fabric Layers / Plies', type: 'number', required: true, defaultValue: 60},
        {key: 'garmentsPerMarker', label: 'Garments / Marker', type: 'number', required: true, defaultValue: 4},
        {key: 'cutDate', label: 'Cut Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'status', label: 'Cutting Stage', type: 'select', options: ['Planned', 'Spreading', 'Cut & Bundled', 'Issued to Sewing']},
      ]}
      extraBadges={(item) => (
        <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-mono font-semibold">
          Cut Pcs: {Number(item.layersCount || 0) * Number(item.garmentsPerMarker || 0)}
        </span>
      )}
      summaryMetrics={(items) => [
        {label: 'Cutting Orders', value: items.length},
        {label: 'Total Garments Cut', value: items.reduce((s, i) => s + Number(i.layersCount || 0) * Number(i.garmentsPerMarker || 0), 0).toLocaleString()},
      ]}
    />
  );
}

function GarmentProductionOrderManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_tex_prod_order"
      title="Garment Production Order Manager"
      filenamePrefix="garment-production-orders"
      notice="Track active buyer production orders, target quantities, completed output, due dates, and factory floor statuses."
      noticeTone="blue"
      fields={[
        {key: 'poNumber', label: 'PO / Batch #', required: true, placeholder: 'PO-2291-01'},
        {key: 'styleCode', label: 'Style Code', required: true, placeholder: 'ST-POLO-04'},
        {key: 'buyer', label: 'Buyer / Brand', required: true, placeholder: 'Nordic Apparel AB'},
        {key: 'orderQty', label: 'Order Qty', type: 'number', required: true, defaultValue: 1200},
        {key: 'completedQty', label: 'Completed Qty', type: 'number', defaultValue: 450},
        {key: 'deliveryDate', label: 'Ex-Factory Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'stage', label: 'Production Stage', type: 'select', options: ['Pre-Production', 'Cutting', 'Sewing', 'Washing & Finishing', 'Packing', 'Shipped']},
      ]}
      summaryMetrics={(items) => [
        {label: 'Production Orders', value: items.length},
        {label: 'Total Ordered Units', value: items.reduce((s, i) => s + Number(i.orderQty || 0), 0).toLocaleString()},
      ]}
    />
  );
}

function GarmentBomBuilder() {
  const {showToast} = useApp();
  const [garmentQty, setGarmentQty] = useState(500);
  const [items, setItems] = useState([
    {id: 'b1', category: 'Main Fabric', desc: '180 GSM Pique Cotton (m)', perUnit: 1.35, wastagePct: 5, unitCost: 3.4},
    {id: 'b2', category: 'Trim', desc: 'Collar Rib Knitted Set (pcs)', perUnit: 1, wastagePct: 2, unitCost: 0.65},
    {id: 'b3', category: 'Thread', desc: 'Spun Poly Sewing Thread (cones)', perUnit: 0.04, wastagePct: 5, unitCost: 2.1},
    {id: 'b4', category: 'Buttons', desc: '18L Pearl 4-Hole Buttons (pcs)', perUnit: 3, wastagePct: 3, unitCost: 0.04},
  ]);

  const rows = useMemo(
    () =>
      items.map((it) => {
        const grossQty = garmentQty * it.perUnit * (1 + it.wastagePct / 100);
        const lineCost = grossQty * it.unitCost;
        return {...it, grossQty: Number(grossQty.toFixed(2)), lineCost: Number(lineCost.toFixed(2))};
      }),
    [items, garmentQty]
  );
  const totalBomCost = rows.reduce((s, r) => s + r.lineCost, 0);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2">
            <span className="font-semibold">Batch Garment Qty:</span>
            <input type="number" min={1} value={garmentQty} onChange={(e) => setGarmentQty(Number(e.target.value) || 1)} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <div className="flex gap-2">
            <button type="button" onClick={() => setItems((p) => [...p, {id: makeB14Id('bm'), category: 'Label', desc: 'Woven Care & Size Label', perUnit: 1, wastagePct: 2, unitCost: 0.08}])} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add Component</button>
            <button
              type="button"
              onClick={() => {
                downloadText(buildCsv(['Category', 'Description', 'Per Garment', 'Wastage %', 'Gross Qty', 'Unit Cost', 'Total Cost'], rows.map((r) => [r.category, r.desc, r.perUnit, r.wastagePct, r.grossQty, r.unitCost, r.lineCost])), 'garment-bom.csv', 'text/csv;charset=utf-8');
                showToast('BOM CSV exported.', 'success');
              }}
              className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 font-semibold"
            >
              CSV
            </button>
            <button
              type="button"
              onClick={async () => {
                const bytes = await generateStructuredPdf(`Garment Bill of Materials`, `Batch Qty: ${garmentQty} pcs`, [
                  {heading: 'BOM Materials', lines: rows.map((r) => `${r.category} · ${r.desc} | Gross ${r.grossQty} × ${r.unitCost} = ${r.lineCost}`)},
                  {heading: 'Total', lines: [`Total Batch Material Cost: ${totalBomCost.toFixed(2)}`, `Per Garment Material Cost: ${(totalBomCost / Math.max(1, garmentQty)).toFixed(2)}`]},
                ]);
                downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'garment-bom.pdf');
                showToast('BOM PDF exported.', 'success');
              }}
              className="h-8 px-3 rounded bg-blue-600 text-white font-semibold inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> PDF
            </button>
          </div>
        </div>
        {rows.map((r) => (
          <div key={r.id} className="grid grid-cols-12 gap-2 items-center">
            <input value={r.desc} onChange={(e) => setItems((p) => p.map((x) => (x.id === r.id ? {...x, desc: e.target.value} : x)))} className="col-span-5 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" step="0.01" value={r.perUnit} onChange={(e) => setItems((p) => p.map((x) => (x.id === r.id ? {...x, perUnit: Number(e.target.value) || 0} : x)))} title="Per Unit" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" step="0.01" value={r.unitCost} onChange={(e) => setItems((p) => p.map((x) => (x.id === r.id ? {...x, unitCost: Number(e.target.value) || 0} : x)))} title="Unit Cost" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="col-span-2 font-mono text-right">{r.grossQty} ({r.lineCost.toFixed(2)})</div>
            <button type="button" onClick={() => setItems((p) => p.filter((x) => x.id !== r.id))} className="col-span-1 text-rose-600 text-right"><Trash2 className="w-3.5 h-3.5 inline" /></button>
          </div>
        ))}
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between font-bold font-mono text-sm">
          <span>Per Garment: {(totalBomCost / Math.max(1, garmentQty)).toFixed(2)}</span>
          <span>Total BOM Cost: {totalBomCost.toFixed(2)}</span>
        </div>
      </div>
    </div>
  );
}

function SewingOperationPlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_tex_sewing_ops"
      title="Garment Sewing Operation Planner"
      filenamePrefix="sewing-operation-bulletins"
      notice="Sequence garment sewing operations, machine types, operators, and Standard Allowed Minutes (SAM)."
      noticeTone="blue"
      fields={[
        {key: 'opSeq', label: 'Seq #', type: 'number', required: true, defaultValue: 10},
        {key: 'styleCode', label: 'Style Code', required: true, placeholder: 'ST-POLO-04'},
        {key: 'operationName', label: 'Operation Name', required: true, placeholder: 'Placket Attach & Box Stitch'},
        {key: 'machineType', label: 'Machine Type', type: 'select', options: ['Single Needle Lockstitch', '3-Thread Overlock', '4-Thread Overlock', '5-Thread Overlock', 'Flatlock', 'Buttonhole / Bar-Tack', 'Manual Press']},
        {key: 'samMin', label: 'SAM (Minutes)', type: 'number', required: true, defaultValue: 0.85},
        {key: 'operator', label: 'Assigned Operator', placeholder: 'Line A — Op #4'},
      ]}
      summaryMetrics={(items) => [
        {label: 'Operations', value: items.length},
        {label: 'Cumulative SAM (min)', value: items.reduce((s, i) => s + Number(i.samMin || 0), 0).toFixed(2)},
      ]}
    />
  );
}

function ProductionLineBalancingCalculator() {
  const [targetHourly, setTargetHourly] = useState(80);
  const [ops, setOps] = useState([
    {id: 'o1', name: 'Shoulder Join', samMin: 0.55, workstations: 1},
    {id: 'o2', name: 'Collar & Placket', samMin: 1.35, workstations: 2},
    {id: 'o3', name: 'Sleeve Attach', samMin: 0.72, workstations: 1},
    {id: 'o4', name: 'Side Seam & Hem', samMin: 0.88, workstations: 2},
  ]);

  const res = useMemo(() => analyseLineBalance(ops, targetHourly), [ops, targetHourly]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2">
            <span className="font-semibold">Target Output / Hour (pcs):</span>
            <input type="number" min={1} value={targetHourly} onChange={(e) => setTargetHourly(Number(e.target.value) || 1)} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <button type="button" onClick={() => setOps((p) => [...p, {id: makeB14Id('op'), name: 'Final Inspection', samMin: 0.5, workstations: 1}])} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add Operation</button>
        </div>
        {ops.map((op) => (
          <div key={op.id} className="grid grid-cols-12 gap-2 items-center">
            <input value={op.name} onChange={(e) => setOps((p) => p.map((x) => (x.id === op.id ? {...x, name: e.target.value} : x)))} className="col-span-6 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" step="0.05" min={0.05} value={op.samMin} onChange={(e) => setOps((p) => p.map((x) => (x.id === op.id ? {...x, samMin: Number(e.target.value) || 0.1} : x)))} title="SAM min" className="col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" min={1} value={op.workstations} onChange={(e) => setOps((p) => p.map((x) => (x.id === op.id ? {...x, workstations: Number(e.target.value) || 1} : x)))} title="Workstations" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={() => setOps((p) => p.filter((x) => x.id !== op.id))} className="col-span-1 text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.totalSam}m</div><div className="text-[11px] text-slate-500">Total Garment SAM</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.taktTimeMin}m</div><div className="text-[11px] text-slate-500">Takt Time / pc</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.bottleneckTimeMin}m</div><div className="text-[11px] text-slate-500">Bottleneck: {res.bottleneckName}</div></div>
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold font-mono text-blue-700 dark:text-blue-300">{res.lineEfficiencyPct}%</div><div className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">Line Efficiency</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.lineHourlyCapacity} pcs/h</div><div className="text-[11px] text-slate-500">Max Line Output</div></div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <MiniBarSvgChart
          data={res.cycleTimes.map((c) => ({
            label: `${c.name} (×${c.workstations})`,
            value: c.effectiveTimeMin,
            color: c.effectiveTimeMin > res.taktTimeMin ? '#dc2626' : '#2563eb',
          }))}
          unit="min"
        />
      </div>
    </div>
  );
}

function TextileProductionCapacityCalculator() {
  const [machines, setMachines] = useState(24);
  const [outputHr, setOutputHr] = useState(18);
  const [effPct, setEffPct] = useState(82);
  const [shiftHours, setShiftHours] = useState(8);
  const [days, setDays] = useState(26);

  const res = useMemo(
    () => calcTextileCapacity(machines, outputHr, effPct, shiftHours, days),
    [machines, outputHr, effPct, shiftHours, days]
  );

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
        <label className="space-y-1"><span className="font-semibold">Machines / Stations</span><input type="number" min={1} value={machines} onChange={(e) => setMachines(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">100% Output / Hr</span><input type="number" step="0.5" min={0} value={outputHr} onChange={(e) => setOutputHr(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Efficiency (%)</span><input type="number" min={0} max={100} value={effPct} onChange={(e) => setEffPct(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Shift Hours / Day</span><input type="number" step="0.5" min={0} value={shiftHours} onChange={(e) => setShiftHours(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Working Days</span><input type="number" min={1} value={days} onChange={(e) => setDays(Number(e.target.value) || 1)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{res.dailyOutput.toLocaleString()}</div><div className="text-[11px] text-slate-500">Daily Effective Output (units/m)</div></div>
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4"><div className="text-2xl font-bold font-mono text-blue-700 dark:text-blue-300">{res.periodOutput.toLocaleString()}</div><div className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">{days}-Day Total Capacity</div></div>
      </div>
    </div>
  );
}

function GarmentQualityInspectionRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_tex_qc"
      title="Garment Quality Inspection Register"
      filenamePrefix="garment-qc-inspections"
      notice="Record lot inspections, defective piece counts, computed defect rates %, AQL limits, and final pass/fail disposition."
      noticeTone="blue"
      fields={[
        {key: 'inspRef', label: 'Inspection Lot #', required: true, placeholder: 'QC-2296-01'},
        {key: 'poNumber', label: 'PO / Style', required: true, placeholder: 'PO-2291-01'},
        {key: 'inspectedQty', label: 'Sample / Inspected Qty', type: 'number', required: true, defaultValue: 80},
        {key: 'defectiveQty', label: 'Defective Qty', type: 'number', required: true, defaultValue: 2},
        {key: 'maxDefectPct', label: 'Max Defect Limit (%)', type: 'number', defaultValue: 2.5},
        {key: 'inspector', label: 'QC Inspector', required: true, placeholder: 'N. Khatun'},
        {key: 'capaNotes', label: 'Defect Summary / CAPA', type: 'textarea', hideInTable: true},
      ]}
      validateBeforeSave={(draft) => {
        if (Number(draft.inspectedQty || 0) <= 0) return 'Inspected Qty must be positive.';
        if (Number(draft.defectiveQty || 0) < 0) return 'Defective Qty cannot be negative.';
        return null;
      }}
      extraBadges={(item) => {
        const rate = (Number(item.defectiveQty || 0) / Math.max(1, Number(item.inspectedQty || 1))) * 100;
        const pass = rate <= Number(item.maxDefectPct ?? 2.5);
        return (
          <span className={`px-2 py-0.5 rounded font-mono font-semibold ${pass ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
            {rate.toFixed(2)}% ({pass ? 'PASS' : 'FAIL'})
          </span>
        );
      }}
      summaryMetrics={(items) => [{label: 'QC Inspections', value: items.length}]}
    />
  );
}

function TextileDefectCatalogueManager() {
  const {showToast} = useApp();
  const defs = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b23_tex_defects');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [severity, setSeverity] = useState('Major');
  const [action, setAction] = useState('');
  const [photo, setPhoto] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) {
      showToast('Defect code and name are required.', 'error');
      return;
    }
    await defs.saveItem({defectCode: code.trim(), defectName: name.trim(), severity, correctiveAction: action.trim(), photoUrl: photo});
    setCode('');
    setName('');
    setAction('');
    setPhoto('');
    showToast('Defect standard saved locally.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <form onSubmit={handleSave} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Defect Code (DEF-01) *" className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Defect Name *" className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={severity} onChange={(e) => setSeverity(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option>Critical</option><option>Major</option><option>Minor</option>
          </select>
          <label className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center justify-center gap-1 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> {photo ? 'Photo Ready' : 'Reference Photo'}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try { setPhoto(await readFileAsDataUrlSafe(f, 1024 * 1024)); } catch (err) { showToast(err instanceof Error ? err.message : 'Image error', 'error'); }
              }}
            />
          </label>
        </div>
        <input value={action} onChange={(e) => setAction(e.target.value)} placeholder="Standard Corrective / Repair Action" className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <button type="submit" className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Add Defect Standard</button>
      </form>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {defs.items.map((d) => (
          <div key={d.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex gap-3 items-start justify-between">
            <div className="space-y-1">
              <div className="font-semibold"><span className="font-mono">{String(d.defectCode)}</span> · {String(d.defectName)} <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{String(d.severity)}</span></div>
              <p className="text-[11px] text-slate-500">{String(d.correctiveAction || 'No action noted')}</p>
            </div>
            <div className="flex items-center gap-2">
              {typeof d.photoUrl === 'string' && d.photoUrl && <img src={d.photoUrl} alt={String(d.defectName)} className="w-12 h-12 object-cover rounded border border-slate-200" />}
              <button type="button" onClick={() => void defs.removeItem(d.id)} className="text-rose-600 hover:underline">Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function FashionCollectionSeasonPlanner() {
  const {showToast} = useApp();
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_tex_collection"
      title="Fashion Collection & Season Planner"
      filenamePrefix="fashion-collection-planner"
      notice="Organise seasonal capsule launches, target style counts, launch dates, and milestone reminders."
      noticeTone="blue"
      fields={[
        {key: 'seasonCode', label: 'Season / Drop Code', required: true, placeholder: 'AW-2026-CAPSULE'},
        {key: 'collectionName', label: 'Collection Theme', required: true, placeholder: 'Coastal Linen Heritage'},
        {key: 'targetStyles', label: 'Target Style Count', type: 'number', defaultValue: 18},
        {key: 'launchDate', label: 'Launch Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'status', label: 'Stage', type: 'select', options: ['Concept', 'Sampling & Tech Pack', 'Pre-Production', 'Bulk Production', 'Launched']},
      ]}
      extraBadges={(item) => (
        <button
          type="button"
          onClick={async () => {
            await createSharedReminderB14({
              title: `Collection Launch: ${String(item.collectionName)}`,
              date: String(item.launchDate || todayYmd()),
              description: `${String(item.seasonCode)} (${String(item.targetStyles)} styles)`,
            });
            showToast('Season milestone reminder saved.', 'success');
          }}
          className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-semibold inline-flex items-center gap-1"
        >
          <Bell className="w-3 h-3" /> Remind
        </button>
      )}
      summaryMetrics={(items) => [{label: 'Planned Collections', value: items.length}]}
    />
  );
}

function GarmentCostingSellingPriceCalculator() {
  const {showToast} = useApp();
  const [styleRef, setStyleRef] = useState('ST-POLO-04');
  const [fabricCost, setFabricCost] = useState(4.6);
  const [trimsCost, setTrimsCost] = useState(1.15);
  const [cmLabourCost, setCmLabourCost] = useState(2.2);
  const [washFinishCost, setWashFinishCost] = useState(0.55);
  const [packagingCost, setPackagingCost] = useState(0.35);
  const [overheadCost, setOverheadCost] = useState(0.85);
  const [marginPct, setMarginPct] = useState(35);

  const res = useMemo(
    () => calcGarmentCosting({fabricCost, trimsCost, cmLabourCost, washFinishCost, packagingCost, overheadCost, marginPct}),
    [fabricCost, trimsCost, cmLabourCost, washFinishCost, packagingCost, overheadCost, marginPct]
  );

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(`Garment Costing Sheet: ${styleRef}`, `Markup: ${marginPct}%`, [
      {heading: 'Unit Cost Breakdown', lines: [`Fabric: ${fabricCost}`, `Trims: ${trimsCost}`, `CM / Sewing Labour: ${cmLabourCost}`, `Washing & Finishing: ${washFinishCost}`, `Packaging: ${packagingCost}`, `Factory Overhead: ${overheadCost}`]},
      {heading: 'Pricing Summary', lines: [`Total Unit Cost: ${res.unitCost}`, `Target Selling Price: ${res.sellingPrice}`, `Unit Gross Margin: ${res.profitPerUnit}`]},
    ]);
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `${styleRef.toLowerCase()}-costing.pdf`);
    showToast('Costing PDF exported.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label className="space-y-1"><span className="font-semibold">Style Reference</span><input value={styleRef} onChange={(e) => setStyleRef(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="font-semibold">Fabric Cost</span><input type="number" step="0.05" min={0} value={fabricCost} onChange={(e) => setFabricCost(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Trims & Accessories</span><input type="number" step="0.05" min={0} value={trimsCost} onChange={(e) => setTrimsCost(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">CM / Sewing Labour</span><input type="number" step="0.05" min={0} value={cmLabourCost} onChange={(e) => setCmLabourCost(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Washing / Finishing</span><input type="number" step="0.05" min={0} value={washFinishCost} onChange={(e) => setWashFinishCost(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Packaging</span><input type="number" step="0.05" min={0} value={packagingCost} onChange={(e) => setPackagingCost(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Overhead</span><input type="number" step="0.05" min={0} value={overheadCost} onChange={(e) => setOverheadCost(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="font-semibold">Target Markup (%)</span><input type="number" step="1" min={0} value={marginPct} onChange={(e) => setMarginPct(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-2xl font-bold font-mono">{res.unitCost.toFixed(2)}</div><div className="text-[11px] text-slate-500">Total Garment Cost</div></div>
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4"><div className="text-2xl font-bold font-mono text-blue-700 dark:text-blue-300">{res.sellingPrice.toFixed(2)}</div><div className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">Target Selling Price</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between">
          <div><div className="text-2xl font-bold font-mono">{res.profitPerUnit.toFixed(2)}</div><div className="text-[11px] text-slate-500">Unit Margin</div></div>
          <button type="button" onClick={exportPdf} className="h-9 px-3 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> PDF</button>
        </div>
      </div>
    </div>
  );
}

const SUITE_91_SHORTCUTS: Array<[string, string]> = [
  ['b23-2276-textile-fabric-catalogue-manager', '2276 · Fabric Catalogue Manager'],
  ['b23-2277-fabric-consumption-calculator', '2277 · Fabric Consumption Calc'],
  ['b23-2278-fabric-gsm-calculator', '2278 · Fabric GSM Calculator'],
  ['b23-2279-fabric-length-and-weight-converter', '2279 · Length & Weight Converter'],
  ['b23-2280-textile-yarn-count-converter', '2280 · Yarn Count Converter'],
  ['b23-2281-yarn-requirement-calculator', '2281 · Yarn Requirement Calc'],
  ['b23-2282-textile-dye-recipe-calculator', '2282 · Dye Recipe Calculator'],
  ['b23-2283-textile-colour-batch-register', '2283 · Colour Batch Register'],
  ['b23-2284-textile-colour-comparison-workspace', '2284 · Colour Comparison ΔE'],
  ['b23-2285-garment-measurement-chart-builder', '2285 · Measurement Spec Chart'],
  ['b23-2286-garment-size-grading-calculator', '2286 · Size Grading Calculator'],
  ['b23-2287-garment-pattern-piece-register', '2287 · Pattern Piece Register'],
  ['b23-2288-garment-pattern-layout-planner', '2288 · Pattern Layout Planner'],
  ['b23-2289-fabric-cutting-marker-planner', '2289 · Cutting Marker Planner'],
  ['b23-2290-garment-cutting-order-manager', '2290 · Cutting Order Manager'],
  ['b23-2291-garment-production-order-manager', '2291 · Production Order Manager'],
  ['b23-2292-garment-bill-of-materials-builder', '2292 · Garment BOM Builder'],
  ['b23-2293-garment-sewing-operation-planner', '2293 · Sewing Operation Planner'],
  ['b23-2294-garment-production-line-balancing-calculator', '2294 · Line Balancing Calc'],
  ['b23-2295-textile-production-capacity-calculator', '2295 · Production Capacity Calc'],
  ['b23-2296-garment-quality-inspection-register', '2296 · Quality Inspection Log'],
  ['b23-2297-textile-defect-catalogue-manager', '2297 · Defect Catalogue Manager'],
  ['b23-2298-fashion-collection-and-season-planner', '2298 · Collection & Season Plan'],
  ['b23-2299-garment-costing-and-selling-price-calculator', '2299 · Garment Costing & Price'],
];

function TextileGarmentDashboard({onOpenTool}: {onOpenTool?: (toolId: string) => void}) {
  const fabrics = useLocalKindStore<{id: string; kind: string}>('business', 'b23_tex_fabric_cat');
  const pos = useLocalKindStore<{id: string; kind: string}>('business', 'b23_tex_prod_order');
  const cuts = useLocalKindStore<{id: string; kind: string}>('business', 'b23_tex_cutting');
  const qcs = useLocalKindStore<{id: string; kind: string}>('business', 'b23_tex_qc');

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-2xl font-bold font-mono">{fabrics.items.length}</div><div className="text-[11px] text-slate-500">Catalogued Fabrics</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-2xl font-bold font-mono">{pos.items.length}</div><div className="text-[11px] text-slate-500">Production Orders</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-2xl font-bold font-mono">{cuts.items.length}</div><div className="text-[11px] text-slate-500">Cutting Orders</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-2xl font-bold font-mono">{qcs.items.length}</div><div className="text-[11px] text-slate-500">QC Inspections</div></div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <h3 className="font-semibold mb-3 inline-flex items-center gap-1.5">
          <Scissors className="w-4 h-4 text-blue-600" /> Textile, Garment & Fashion Shortcuts (#2276–#2299)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {SUITE_91_SHORTCUTS.map(([id, label]) => (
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
