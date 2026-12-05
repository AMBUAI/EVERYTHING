import React, {useEffect, useMemo, useState} from 'react';
import {AlertTriangle, Download, FileText, ShieldCheck} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {buildCsv, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {
  calculateCuttingSpeedAndFeed,
  calculateProcessCapability,
  calculateToleranceStackUp,
  computeCChart,
  computeDefectPareto,
  computePChart,
  computeXbarRChart,
  generateBoltHoleCircle,
  traceLotGenealogy,
  type GenealogyLink,
  type SpcChartPoint,
  type ToleranceStackContributor,
} from './batch14MfgEngines';
import type {MfgDowntimeRec, MfgMaintTaskRec, MfgOrderRec} from './batch14MfgPartA';

export interface MfgBatchRec {
  id: string;
  kind: 'b14_mfg_batch';
  batchLotId: string;
  productName: string;
  qty: number;
  prodDate: string;
  linkedWo: string;
  qcStatus: 'Pending QC' | 'Released' | 'On Hold' | 'Rejected';
}

export interface MfgDefectRec {
  id: string;
  kind: 'b14_mfg_defect';
  defectType: string;
  severity: 'Minor' | 'Major' | 'Critical';
  qty: number;
  batchId: string;
  dateYmd: string;
}

export interface MfgSparePartRec {
  id: string;
  kind: 'b14_mfg_spare';
  partNo: string;
  partName: string;
  machines: string;
  qty: number;
  reorderAt: number;
  bin: string;
}

// ============================================================================
// #1339 Batch Production Register
// ============================================================================
const BatchProductionTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [batches, setBatches] = useState<MfgBatchRec[]>([]);
  const [batchLotId, setBatchLotId] = useState('LOT-2026-001');
  const [productName, setProductName] = useState('');
  const [qty, setQty] = useState('200');
  const [prodDate, setProdDate] = useState(todayYmd());
  const [linkedWo, setLinkedWo] = useState('WO-2026-001');
  const [qcStatus, setQcStatus] = useState<MfgBatchRec['qcStatus']>('Pending QC');

  useEffect(() => {
    dbGetAll<MfgBatchRec>('business').then((all) => setBatches(all.filter((x) => x.kind === 'b14_mfg_batch').reverse()));
  }, []);

  const addBatch = async () => {
    if (!batchLotId.trim() || !productName.trim()) {
      showToast('Enter batch lot ID and product name.', 'error');
      return;
    }
    const rec: MfgBatchRec = {
      id: makeB14Id('bat'),
      kind: 'b14_mfg_batch',
      batchLotId: batchLotId.trim(),
      productName: productName.trim(),
      qty: Math.max(1, Number(qty) || 1),
      prodDate,
      linkedWo: linkedWo.trim(),
      qcStatus,
    };
    await dbPut('business', rec);
    setBatches((p) => [rec, ...p]);
    setBatchLotId((prev) => prev.replace(/(\d+)$/, (m) => String(Number(m) + 1).padStart(m.length, '0')));
    setProductName('');
    showToast('Production batch logged.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
          <label>Batch / Lot ID *<input value={batchLotId} onChange={(e) => setBatchLotId(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="col-span-2">Product *<input value={productName} onChange={(e) => setProductName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Qty<input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Work Order<input value={linkedWo} onChange={(e) => setLinkedWo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={addBatch} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Add Batch</button>
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => downloadText(buildCsv(['LotID', 'Product', 'Qty', 'Date', 'WorkOrder', 'QCStatus'], batches.map((b) => [b.batchLotId, b.productName, b.qty, b.prodDate, b.linkedWo, b.qcStatus])), 'batch-register.csv', 'text/csv')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Export CSV</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {batches.length === 0 ? <div className="p-6 text-center text-slate-500">No production batches recorded yet.</div> : batches.map((b) => (
            <div key={b.id} className="p-3.5 flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className="font-semibold"><span className="font-mono text-blue-600 dark:text-blue-400">{b.batchLotId}</span> · {b.productName} ({b.qty} units)</div>
                <div className="text-slate-500 font-mono">{b.prodDate} · WO: {b.linkedWo}</div>
              </div>
              <div className="flex items-center gap-2">
                <select value={b.qcStatus} onChange={async (e) => { const up = {...b, qcStatus: e.target.value as MfgBatchRec['qcStatus']}; await dbPut('business', up); setBatches((p) => p.map((x) => (x.id === b.id ? up : x))); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {['Pending QC', 'Released', 'On Hold', 'Rejected'].map((s) => <option key={s}>{s}</option>)}
                </select>
                <button type="button" onClick={async () => { await dbDelete('business', b.id); setBatches((p) => p.filter((x) => x.id !== b.id)); }} className="text-rose-600">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1340 Batch Traceability Manager
// ============================================================================
const BatchTraceabilityTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [links, setLinks] = useState<Array<GenealogyLink & {kind: 'b14_mfg_trace'}>>([]);
  const [inputLot, setInputLot] = useState('RAW-AL-904');
  const [outputBatch, setOutputBatch] = useState('LOT-2026-001');
  const [materialName, setMaterialName] = useState('6061 Aluminum Bar');
  const [qtyUsed, setQtyUsed] = useState('45 kg');
  const [traceQuery, setTraceQuery] = useState('RAW-AL-904');

  useEffect(() => {
    dbGetAll<GenealogyLink & {kind: string}>('business').then((all) =>
      setLinks(all.filter((x): x is GenealogyLink & {kind: 'b14_mfg_trace'} => x.kind === 'b14_mfg_trace'))
    );
  }, []);

  const trace = useMemo(() => traceLotGenealogy(links, traceQuery), [links, traceQuery]);

  const addLink = async () => {
    if (!inputLot.trim() || !outputBatch.trim()) return;
    const rec = {
      id: makeB14Id('trc'),
      kind: 'b14_mfg_trace' as const,
      inputLot: inputLot.trim(),
      outputBatch: outputBatch.trim(),
      materialName: materialName.trim() || 'Input Material',
      qtyUsed: qtyUsed.trim(),
      dateYmd: todayYmd(),
    };
    await dbPut('business', rec);
    setLinks((p) => [rec, ...p]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2.5 items-end">
          <label>Input Lot / Sub-Batch<input value={inputLot} onChange={(e) => setInputLot(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Output Batch<input value={outputBatch} onChange={(e) => setOutputBatch(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Material Name<input value={materialName} onChange={(e) => setMaterialName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Qty Consumed<input value={qtyUsed} onChange={(e) => setQtyUsed(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={addLink} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Link Lots</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <label className="block font-semibold">Trace Lot or Batch ID (Forward Impact &amp; Backward Origin)
            <input value={traceQuery} onChange={(e) => setTraceQuery(e.target.value)} placeholder="Enter raw lot or finished batch..." className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">
              <div className="font-sans font-semibold text-slate-500 mb-1">Backward Source Lots (Where did this come from?)</div>
              {trace.backwardSourceLots.length ? trace.backwardSourceLots.join(' → ') : 'None found'}
            </div>
            <div className="p-3 rounded bg-blue-50 dark:bg-blue-950/30">
              <div className="font-sans font-semibold text-slate-500 mb-1">Forward Affected Batches (Where did this go?)</div>
              {trace.forwardAffectedBatches.length ? trace.forwardAffectedBatches.join(' → ') : 'None found'}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {links.length === 0 ? <div className="p-6 text-center text-slate-500">No lot genealogy links stored yet.</div> : links.map((l) => (
            <div key={l.id} className="p-3 flex justify-between items-center font-mono">
              <span><strong>{l.inputLot}</strong> ({l.materialName}, {l.qtyUsed}) → <strong>{l.outputBatch}</strong> ({l.dateYmd})</span>
              <button type="button" onClick={async () => { await dbDelete('business', l.id); setLinks((p) => p.filter((x) => x.id !== l.id)); }} className="text-rose-600 font-sans">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1341 Quality Inspection Checklist
// ============================================================================
const QualityChecklistTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [lotRef, setLotRef] = useState('LOT-2026-001');
  const [inspector, setInspector] = useState('QC Lead');
  const [checks, setChecks] = useState<Array<{id: string; spec: string; result: 'Pass' | 'Fail' | 'N/A'; reading: string}>>([
    {id: '1', spec: 'Critical Bore Ø 25.00 ± 0.05 mm', result: 'Pass', reading: '25.02 mm'},
    {id: '2', spec: 'Surface Roughness Ra <= 1.6 µm', result: 'Pass', reading: '1.1 µm'},
    {id: '3', spec: 'Visual Deburr & Chamfer Check', result: 'N/A', reading: ''},
  ]);
  const [newSpec, setNewSpec] = useState('');

  const passCount = checks.filter((c) => c.result === 'Pass').length;
  const failCount = checks.filter((c) => c.result === 'Fail').length;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
            <label>Batch / Part Ref<input value={lotRef} onChange={(e) => setLotRef(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Inspector<input value={inspector} onChange={(e) => setInspector(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <div className="flex gap-2">
              <button type="button" onClick={() => window.print()} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 print:hidden">Print</button>
              <button type="button" onClick={() => downloadText(buildCsv(['Lot', 'Inspector', 'Date', 'Checkpoint', 'Result', 'Measured'], checks.map((c) => [lotRef, inspector, todayYmd(), c.spec, c.result, c.reading])), `qc-${lotRef}.csv`, 'text/csv')} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Export CSV</button>
            </div>
          </div>
          <div className="flex gap-2">
            <input value={newSpec} onChange={(e) => setNewSpec(e.target.value)} placeholder="Add QC specification checkpoint..." className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={() => { if (!newSpec.trim()) return; setChecks((p) => [...p, {id: makeB14Id('qc'), spec: newSpec.trim(), result: 'Pass', reading: ''}]); setNewSpec(''); }} className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700">+ Add</button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border rounded-lg border-slate-200 dark:border-slate-800">
            {checks.map((c) => (
              <div key={c.id} className="p-2.5 flex flex-wrap items-center gap-2 justify-between">
                <span className="flex-1 min-w-[200px] font-medium">{c.spec}</span>
                <input value={c.reading} onChange={(e) => setChecks((p) => p.map((x) => (x.id === c.id ? {...x, reading: e.target.value} : x)))} placeholder="Measured value" className="w-36 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <select value={c.result} onChange={(e) => setChecks((p) => p.map((x) => (x.id === c.id ? {...x, result: e.target.value as typeof c.result} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="Pass">Pass</option>
                  <option value="Fail">Fail</option>
                  <option value="N/A">N/A</option>
                </select>
              </div>
            ))}
          </div>
          <div className="font-mono p-2.5 rounded bg-slate-50 dark:bg-slate-950">Summary: <strong className="text-emerald-600">{passCount} Pass</strong> · <strong className={failCount > 0 ? 'text-rose-600' : ''}>{failCount} Fail</strong></div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1342 Defect Classification Register
// ============================================================================
const DefectRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [rows, setRows] = useState<MfgDefectRec[]>([]);
  const [defectType, setDefectType] = useState('Surface Scratch');
  const [severity, setSeverity] = useState<MfgDefectRec['severity']>('Minor');
  const [qty, setQty] = useState('6');
  const [batchId, setBatchId] = useState('LOT-2026-001');

  useEffect(() => {
    dbGetAll<MfgDefectRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b14_mfg_defect').reverse()));
  }, []);

  const pareto = useMemo(() => computeDefectPareto(rows), [rows]);

  const addDefect = async () => {
    if (!defectType.trim()) return;
    const rec: MfgDefectRec = {
      id: makeB14Id('def'),
      kind: 'b14_mfg_defect',
      defectType: defectType.trim(),
      severity,
      qty: Math.max(1, Number(qty) || 1),
      batchId: batchId.trim(),
      dateYmd: todayYmd(),
    };
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    showToast('Defect logged.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2.5 items-end">
          <label>Defect Type<input value={defectType} onChange={(e) => setDefectType(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Severity
            <select value={severity} onChange={(e) => setSeverity(e.target.value as MfgDefectRec['severity'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="Minor">Minor</option>
              <option value="Major">Major</option>
              <option value="Critical">Critical</option>
            </select>
          </label>
          <label>Qty<input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Batch ID<input value={batchId} onChange={(e) => setBatchId(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={addDefect} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Log Defect</button>
        </div>

        {pareto.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-bold text-sm">Pareto Ranking by Defect Type</div>
            {pareto.map((p) => (
              <div key={p.defectType} className="space-y-1">
                <div className="flex justify-between font-mono"><span>{p.defectType}</span><span>{p.qty} ({p.pct}% | Cum {p.cumulativePct}%)</span></div>
                <div className="h-2.5 rounded bg-slate-100 dark:bg-slate-950 overflow-hidden"><div className="h-full bg-amber-500" style={{width: `${p.pct}%`}} /></div>
              </div>
            ))}
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {rows.length === 0 ? <div className="p-6 text-center text-slate-500">No defects logged yet.</div> : rows.map((r) => (
            <div key={r.id} className="p-3 flex justify-between items-center">
              <span><strong>{r.defectType}</strong> ({r.severity}) · Qty {r.qty} · Batch <span className="font-mono">{r.batchId}</span> ({r.dateYmd})</span>
              <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1343 Statistical Process Control (SPC) Chart Builder
// ============================================================================
const SpcSvgChart: React.FC<{title: string; points: SpcChartPoint[]}> = ({title, points}) => {
  const vals = points.flatMap((p) => [p.value, p.ucl, p.lcl]);
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
  const span = Math.max(1e-6, maxV - minV);
  const pad = span * 0.12;
  const lo = minV - pad;
  const hi = maxV + pad;
  const yOf = (v: number) => 140 - ((v - lo) / (hi - lo)) * 115;
  const xOf = (i: number) => 40 + (i * 490) / Math.max(1, points.length - 1);
  const poly = points.map((p, i) => `${xOf(i)},${yOf(p.value)}`).join(' ');

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
      <div className="flex flex-wrap justify-between items-center">
        <strong className="text-sm">{title}</strong>
        <span className="font-mono text-[11px] text-slate-500">UCL {points[0]?.ucl} · CL {points[0]?.cl} · LCL {points[0]?.lcl}</span>
      </div>
      <svg viewBox="0 0 560 160" className="w-full h-44 bg-slate-50 dark:bg-slate-950 rounded border border-slate-200 dark:border-slate-800">
        {points.length > 0 && (
          <>
            <line x1={35} y1={yOf(points[0].cl)} x2={535} y2={yOf(points[0].cl)} stroke="#10b981" strokeWidth={1.5} />
            <polyline fill="none" stroke="#ef4444" strokeWidth={1.2} strokeDasharray="4 3" points={points.map((p, i) => `${xOf(i)},${yOf(p.ucl)}`).join(' ')} />
            <polyline fill="none" stroke="#ef4444" strokeWidth={1.2} strokeDasharray="4 3" points={points.map((p, i) => `${xOf(i)},${yOf(p.lcl)}`).join(' ')} />
            <polyline fill="none" stroke="#2563eb" strokeWidth={2} points={poly} />
            {points.map((p, i) => (
              <circle key={p.index} cx={xOf(i)} cy={yOf(p.value)} r={p.outOfControl ? 5 : 3.2} fill={p.outOfControl ? '#dc2626' : '#2563eb'} />
            ))}
          </>
        )}
      </svg>
    </div>
  );
};

const SpcChartTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [chartType, setChartType] = useState<'xbar_r' | 'p' | 'c'>('xbar_r');
  const [xrText, setXrText] = useState('10.02, 10.05, 9.98, 10.01\n10.00, 10.03, 10.04, 9.99\n10.06, 10.01, 10.02, 10.03\n10.14, 10.16, 10.12, 10.15\n9.99, 10.01, 10.00, 9.98');
  const [pText, setPText] = useState('100, 2\n100, 4\n100, 1\n100, 9\n100, 3');
  const [cText, setCText] = useState('3, 5, 2, 4, 12, 3, 4');

  const xrRes = useMemo(() => {
    const subs = xrText.split('\n').map((ln) => ln.trim()).filter(Boolean).map((ln) => ln.split(/[\s,;]+/).map(Number));
    return computeXbarRChart(subs);
  }, [xrText]);

  const pRes = useMemo(() => {
    const samples = pText.split('\n').map((ln) => ln.trim()).filter(Boolean).map((ln) => {
      const [inspected, defective] = ln.split(/[\s,;]+/).map(Number);
      return {inspected, defective};
    });
    return computePChart(samples);
  }, [pText]);

  const cRes = useMemo(() => {
    const counts = cText.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean).map(Number);
    return computeCChart(counts);
  }, [cText]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          {([['xbar_r', 'X-bar & R (Subgroups n=2..10)'], ['p', 'p-Chart (Fraction Defective)'], ['c', 'c-Chart (Defect Count / Unit)']] as const).map(([k, lbl]) => (
            <button key={k} type="button" onClick={() => setChartType(k)} className={`px-3 py-1.5 rounded-lg border font-medium ${chartType === k ? 'bg-blue-600 text-white border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>{lbl}</button>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          {chartType === 'xbar_r' && (
            <label className="block">Subgroup Measurements (one subgroup per line, 2–10 comma-separated measurements each):
              <textarea rows={5} value={xrText} onChange={(e) => setXrText(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
          )}
          {chartType === 'p' && (
            <label className="block">Inspection Samples (one per line: inspected_count, defective_count):
              <textarea rows={5} value={pText} onChange={(e) => setPText(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
          )}
          {chartType === 'c' && (
            <label className="block">Defect Counts per Inspection Unit (comma or space separated):
              <textarea rows={3} value={cText} onChange={(e) => setCText(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
          )}
        </div>

        {chartType === 'xbar_r' && (xrRes.ok ? (
          <div className="space-y-4">
            <SpcSvgChart title={`X-bar Chart (n=${xrRes.subgroupSize}, X̿=${xrRes.xDoubleBar})`} points={xrRes.xChart} />
            <SpcSvgChart title={`Range (R) Chart (R̄=${xrRes.rBar})`} points={xrRes.rChart} />
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400">
              Out-of-control points (red dots, outside ±3σ ASTM limits): {xrRes.xChart.filter((p) => p.outOfControl).map((p) => `#${p.index}`).join(', ') || 'None'}. Note: X-bar/R constants assume rational constant-size subgroups and independent normal variation.
            </div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{xrRes.error}</div>)}

        {chartType === 'p' && (pRes.ok ? (
          <div className="space-y-2">
            <SpcSvgChart title={`p-Chart (p̄=${pRes.pBar})`} points={pRes.points} />
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400">
              Out-of-control samples: {pRes.points.filter((p) => p.outOfControl).map((p) => `#${p.index}`).join(', ') || 'None'}. Assumes binomial attribute sampling.
            </div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{pRes.error}</div>)}

        {chartType === 'c' && (cRes.ok ? (
          <div className="space-y-2">
            <SpcSvgChart title={`c-Chart (c̄=${cRes.cBar})`} points={cRes.points} />
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400">
              Out-of-control units: {cRes.points.filter((p) => p.outOfControl).map((p) => `#${p.index}`).join(', ') || 'None'}. Assumes Poisson defect arrivals across constant inspection area/unit size.
            </div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{cRes.error}</div>)}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1344 Process Capability Calculator (Cp / Cpk)
// ============================================================================
const ProcessCapabilityTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [lsl, setLsl] = useState('9.90');
  const [usl, setUsl] = useState('10.10');
  const [dataText, setDataText] = useState('10.01, 10.02, 9.98, 10.00, 10.03, 9.99, 10.01, 10.04, 9.97, 10.00, 10.02, 9.99, 10.01, 10.00, 9.98');

  const values = useMemo(() => dataText.split(/[\s,;]+/).map((s) => Number(s.trim())).filter(Number.isFinite), [dataText]);
  const res = useMemo(() => calculateProcessCapability({values, lsl: Number(lsl), usl: Number(usl)}), [values, lsl, usl]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Uses sample standard deviation s (N-1 denominator). Cp = (USL - LSL)/(6s); Cpk = min((USL - x̄)/(3s), (x̄ - LSL)/(3s)).">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label>Lower Spec Limit (LSL)<input type="number" step="0.001" value={lsl} onChange={(e) => setLsl(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Upper Spec Limit (USL)<input type="number" step="0.001" value={usl} onChange={(e) => setUsl(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <label className="block">Sample Measurements (comma/space/newline separated)
            <textarea rows={3} value={dataText} onChange={(e) => setDataText(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
        </div>

        {!res.ok ? <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div> : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 font-mono">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">n = <strong>{res.n}</strong> · x̄ = <strong>{res.mean}</strong></div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">σ (sample): <strong>{res.sigma}</strong></div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Cp: <strong>{res.cp}</strong></div>
              <div className="p-2.5 rounded bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">Cpk: <strong className="text-base">{res.cpk}</strong></div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Out of Spec: <strong>{res.outOfSpecCount}</strong></div>
            </div>
            <div className="font-sans text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg p-3 space-y-1">
              {res.warnings.map((w, i) => <div key={i}>• {w}</div>)}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1345 Tolerance Stack-Up Calculator
// ============================================================================
const ToleranceStackUpTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [unit, setUnit] = useState('mm');
  const [items, setItems] = useState<ToleranceStackContributor[]>([
    {id: '1', label: 'Housing Cavity Length (+)', direction: 1, nominal: 50.0, plusTol: 0.15, minusTol: 0.10},
    {id: '2', label: 'Spacer Washer (-)', direction: -1, nominal: 4.5, plusTol: 0.05, minusTol: 0.05},
    {id: '3', label: 'Gear Stack Width (-)', direction: -1, nominal: 45.0, plusTol: 0.12, minusTol: 0.08},
  ]);

  const res = useMemo(() => calculateToleranceStackUp(items), [items]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex justify-between items-center">
            <span className="font-bold text-sm">Signed 1D Dimension Chain</span>
            <select value={unit} onChange={(e) => setUnit(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              <option value="mm">mm</option>
              <option value="in">in</option>
            </select>
          </div>
          <div className="space-y-2">
            {items.map((it) => (
              <div key={it.id} className="grid grid-cols-12 gap-1.5 items-center">
                <input value={it.label} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, label: e.target.value} : x)))} className="col-span-4 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <select value={it.direction} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, direction: Number(e.target.value) as 1 | -1} : x)))} className="col-span-2 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                  <option value={1}>+ Add</option>
                  <option value={-1}>- Subtract</option>
                </select>
                <input type="number" step="0.01" value={it.nominal} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, nominal: Number(e.target.value)} : x)))} title="Nominal" className="col-span-2 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" step="0.01" min={0} value={it.plusTol} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, plusTol: Number(e.target.value)} : x)))} title="+Tol" className="col-span-2 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" step="0.01" min={0} value={it.minusTol} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, minusTol: Number(e.target.value)} : x)))} title="-Tol" className="col-span-1 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <button type="button" onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))} className="col-span-1 text-rose-600 font-bold">×</button>
              </div>
            ))}
            <button type="button" onClick={() => setItems((p) => [...p, {id: makeB14Id('tol'), label: 'Part Dimension', direction: 1, nominal: 10, plusTol: 0.05, minusTol: 0.05}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Dimension</button>
          </div>
        </div>

        {res.ok && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 font-mono">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Nominal Gap/Dim: <strong>{res.nominalResult} {unit}</strong></div>
              <div className="p-3 rounded bg-amber-50 dark:bg-amber-950/30">Worst-Case: <strong>{res.worstCaseMin} to {res.worstCaseMax} {unit}</strong> <div className="text-[11px]">(+{res.worstCasePlus} / -{res.worstCaseMinus})</div></div>
              <div className="p-3 rounded bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">Statistical RSS: <strong>{res.rssMin} to {res.rssMax} {unit}</strong> <div className="text-[11px]">({res.meanShiftResult} ± {res.rssHalfBand})</div></div>
            </div>
            <div className="space-y-1.5 font-sans">
              <div className="font-semibold">Contributor Share (Worst-Case vs RSS Variance)</div>
              {res.contributors.map((c, i) => (
                <div key={i} className="space-y-0.5">
                  <div className="flex justify-between font-mono text-[11px]"><span>{c.label} (±{c.halfBand} {unit})</span><span>WC {c.wcSharePct}% · RSS Var {c.rssVarianceSharePct}%</span></div>
                  <div className="h-2 rounded bg-slate-100 dark:bg-slate-950 overflow-hidden"><div className="h-full bg-blue-600" style={{width: `${c.rssVarianceSharePct}%`}} /></div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1346 Cutting Speed and Feed Calculator
// ============================================================================
const CuttingSpeedFeedTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [unitSystem, setUnitSystem] = useState<'metric' | 'imperial'>('metric');
  const [dia, setDia] = useState('12');
  const [vc, setVc] = useState('120');
  const [flutes, setFlutes] = useState('4');
  const [fz, setFz] = useState('0.05');

  const res = useMemo(
    () => calculateCuttingSpeedAndFeed({unitSystem, toolDiameter: Number(dia), surfaceSpeed: Number(vc), flutes: Number(flutes), chipLoadPerTooth: Number(fz)}),
    [unitSystem, dia, vc, flutes, fz]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span><strong>Planning Reference Only:</strong> Always verify toolmaker catalog charts, machine spindle power/rigidity limits, workholding, and radial/axial engagement before machining.</span>
        </div>

        <div className="flex gap-2">
          <button type="button" onClick={() => { setUnitSystem('metric'); setDia('12'); setVc('120'); setFz('0.05'); }} className={`px-3 py-1.5 rounded-lg border font-medium ${unitSystem === 'metric' ? 'bg-blue-600 text-white border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>Metric (mm, m/min)</button>
          <button type="button" onClick={() => { setUnitSystem('imperial'); setDia('0.5'); setVc('400'); setFz('0.002'); }} className={`px-3 py-1.5 rounded-lg border font-medium ${unitSystem === 'imperial' ? 'bg-blue-600 text-white border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>Imperial (in, SFM)</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Tool Diameter ({unitSystem === 'metric' ? 'mm' : 'in'})<input type="number" step="0.01" min={0.01} value={dia} onChange={(e) => setDia(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Surface Speed ({unitSystem === 'metric' ? 'Vc m/min' : 'SFM'})<input type="number" min={1} value={vc} onChange={(e) => setVc(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Flutes (z)<input type="number" min={1} value={flutes} onChange={(e) => setFlutes(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Chip Load / Tooth ({unitSystem === 'metric' ? 'mm' : 'in'})<input type="number" step="0.001" min={0.0001} value={fz} onChange={(e) => setFz(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">Spindle Speed: <strong className="text-lg">{res.spindleRpm.toLocaleString()} RPM</strong></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Linear Feed Rate: <strong className="text-base">{res.feedRate} {res.feedUnit}</strong></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Conservative Plunge (40%): <strong>{res.plungeFeedEst} {res.feedUnit}</strong></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1347 CNC Coordinate Reference Calculator
// ============================================================================
const CncCoordinateTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [cx, setCx] = useState('30');
  const [cy, setCy] = useState('40');
  const [offX, setOffX] = useState('125.5');
  const [offY, setOffY] = useState('-45.0');
  const [pcdDia, setPcdDia] = useState('100');
  const [holeCount, setHoleCount] = useState('6');
  const [startAngle, setStartAngle] = useState('0');

  const r = Math.hypot(Number(cx), Number(cy));
  const thetaDeg = (Math.atan2(Number(cy), Number(cx)) * 180) / Math.PI;
  const holes = useMemo(
    () => generateBoltHoleCircle({centerX: Number(cx) || 0, centerY: Number(cy) || 0, pcdRadius: Math.max(0, Number(pcdDia) / 2), holeCount: Number(holeCount) || 6, startAngleDeg: Number(startAngle) || 0}),
    [cx, cy, pcdDia, holeCount, startAngle]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span><strong>Geometric Coordinate Reference Only:</strong> Generates pure Euclidean/polar coordinates and bolt-hole positions; does not emit controller-specific G-code or toolpath safety retracts.</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
            <h3 className="font-bold text-sm">Cartesian ↔ Polar &amp; Work Offset Shift</h3>
            <div className="grid grid-cols-2 gap-2">
              <label>Part X<input type="number" step="0.1" value={cx} onChange={(e) => setCx(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Part Y<input type="number" step="0.1" value={cy} onChange={(e) => setCy(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>G54 Origin X Shift<input type="number" step="0.1" value={offX} onChange={(e) => setOffX(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>G54 Origin Y Shift<input type="number" step="0.1" value={offY} onChange={(e) => setOffY(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
              <div>Polar: R = <strong>{r.toFixed(4)}</strong> · θ = <strong>{thetaDeg.toFixed(2)}°</strong></div>
              <div>Machine Coords (Origin + Part): X = <strong>{(Number(offX) + Number(cx)).toFixed(4)}</strong> · Y = <strong>{(Number(offY) + Number(cy)).toFixed(4)}</strong></div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
            <h3 className="font-bold text-sm">Bolt-Hole Circle Generator (Center = Part X, Y)</h3>
            <div className="grid grid-cols-3 gap-2">
              <label>Pitch Circle Ø<input type="number" min={1} value={pcdDia} onChange={(e) => setPcdDia(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Hole Count<input type="number" min={1} max={36} value={holeCount} onChange={(e) => setHoleCount(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Start Angle (°)<input type="number" value={startAngle} onChange={(e) => setStartAngle(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 font-mono">
              {holes.map((h) => (
                <div key={h.index} className="py-1 flex justify-between"><span>Hole #{h.index} ({h.angleDeg}°)</span><strong>X {h.x} · Y {h.y}</strong></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1348 Workshop Job Card Generator
// ============================================================================
const WorkshopJobCardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [jobId, setJobId] = useState('JC-2026-001');
  const [partTitle, setPartTitle] = useState('Precision Mounting Plate');
  const [operator, setOperator] = useState('M. Patel');
  const [dueDate, setDueDate] = useState(todayYmd());
  const [materials, setMaterials] = useState('6061-T6 Plate 150×100×12mm');
  const [status, setStatus] = useState('In Progress');
  const [steps, setSteps] = useState(['1. Saw stock to rough blank', '2. Face mill datum A & profile', '3. Drill & ream 4× Ø8H7 holes', '4. Deburr & QC check']);

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `WORKSHOP JOB CARD ${jobId}`,
      `${partTitle} | Operator: ${operator} | Due: ${dueDate} | Status: ${status}`,
      [
        {heading: 'Materials & Stock', lines: [materials]},
        {heading: 'Operation Routing', lines: steps},
      ],
      'Workshop Job Traveller created offline in EVERYTHING'
    );
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), `${jobId}.pdf`);
    showToast('Job Card PDF exported.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <label>Job Card #<input value={jobId} onChange={(e) => setJobId(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Part / Task Title<input value={partTitle} onChange={(e) => setPartTitle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Assigned Operator<input value={operator} onChange={(e) => setOperator(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Due Date<input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label className="sm:col-span-2">Required Materials<input value={materials} onChange={(e) => setMaterials(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Status
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {['Queued', 'In Progress', 'QC Check', 'Complete'].map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
          </div>
          <label className="block">Task Steps (one per line)
            <textarea rows={4} value={steps.join('\n')} onChange={(e) => setSteps(e.target.value.split('\n'))} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <div className="flex gap-2">
            <button type="button" onClick={exportPdf} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5"><FileText className="w-3.5 h-3.5" /> Export PDF</button>
            <button type="button" onClick={() => window.print()} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 print:hidden">Print Card</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1349 Industrial Spare Parts Register
// ============================================================================
const SparePartsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [parts, setParts] = useState<MfgSparePartRec[]>([]);
  const [partNo, setPartNo] = useState('MRO-BRG-01');
  const [partName, setPartName] = useState('');
  const [machines, setMachines] = useState('Lathe-03, Mill-01');
  const [qty, setQty] = useState('6');
  const [reorderAt, setReorderAt] = useState('3');
  const [bin, setBin] = useState('MRO-C2');

  useEffect(() => {
    dbGetAll<MfgSparePartRec>('business').then((all) => setParts(all.filter((x) => x.kind === 'b14_mfg_spare')));
  }, []);

  const addPart = async () => {
    if (!partNo.trim() || !partName.trim()) {
      showToast('Enter part number and name.', 'error');
      return;
    }
    const rec: MfgSparePartRec = {
      id: makeB14Id('spr'),
      kind: 'b14_mfg_spare',
      partNo: partNo.trim(),
      partName: partName.trim(),
      machines: machines.trim(),
      qty: Math.max(0, Number(qty) || 0),
      reorderAt: Math.max(0, Number(reorderAt) || 0),
      bin: bin.trim(),
    };
    await dbPut('business', rec);
    setParts((p) => [rec, ...p]);
    setPartName('');
    showToast('Spare part saved.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
          <label>Part # *<input value={partNo} onChange={(e) => setPartNo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="col-span-2">Part Name *<input value={partName} onChange={(e) => setPartName(e.target.value)} placeholder="Spindle Drive Belt" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Machines<input value={machines} onChange={(e) => setMachines(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Qty / Min<div className="flex gap-1 mt-1"><input type="number" value={qty} onChange={(e) => setQty(e.target.value)} className="w-1/2 h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" value={reorderAt} onChange={(e) => setReorderAt(e.target.value)} className="w-1/2 h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
          <button type="button" onClick={addPart} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Add Part</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {parts.length === 0 ? <div className="p-6 text-center text-slate-500">No industrial spare parts catalogued yet.</div> : parts.map((p) => (
            <div key={p.id} className="p-3.5 flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className="font-semibold"><span className="font-mono text-blue-600 dark:text-blue-400">{p.partNo}</span> · {p.partName} {p.qty <= p.reorderAt && <span className="ml-2 px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-mono">LOW STOCK</span>}</div>
                <div className="text-slate-500">Machines: {p.machines} · Bin: {p.bin} · On Hand: <strong>{p.qty}</strong> (Reorder ≤ {p.reorderAt})</div>
              </div>
              <button type="button" onClick={async () => { await dbDelete('business', p.id); setParts((prev) => prev.filter((x) => x.id !== p.id)); }} className="text-rose-600">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1350 Manufacturing Operations Dashboard
// ============================================================================
const ManufacturingDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [stats, setStats] = useState({orders: 0, downtimeHrs: 0, overduePm: 0, defects: 0, batches: 0, lowSpares: 0});
  const [rawBackup, setRawBackup] = useState<unknown[]>([]);

  useEffect(() => {
    dbGetAll<Record<string, unknown>>('business').then((all) => {
      const mfg = all.filter((x) => typeof x.kind === 'string' && x.kind.startsWith('b14_mfg_'));
      setRawBackup(mfg);
      const orders = mfg.filter((x): x is MfgOrderRec & Record<string, unknown> => x.kind === 'b14_mfg_order');
      const down = mfg.filter((x): x is MfgDowntimeRec & Record<string, unknown> => x.kind === 'b14_mfg_down');
      const pms = mfg.filter((x): x is MfgMaintTaskRec & Record<string, unknown> => x.kind === 'b14_mfg_pm');
      const defs = mfg.filter((x): x is MfgDefectRec & Record<string, unknown> => x.kind === 'b14_mfg_defect');
      const bats = mfg.filter((x): x is MfgBatchRec & Record<string, unknown> => x.kind === 'b14_mfg_batch');
      const spares = mfg.filter((x): x is MfgSparePartRec & Record<string, unknown> => x.kind === 'b14_mfg_spare');
      const today = todayYmd();
      setStats({
        orders: orders.length,
        downtimeHrs: Number((down.reduce((s, d) => s + d.durationMin, 0) / 60).toFixed(1)),
        overduePm: pms.filter((t) => (t.triggerType === 'Calendar Days' ? t.nextDueReadingOrDate <= today : t.currentReading >= Number(t.nextDueReadingOrDate))).length,
        defects: defs.reduce((s, d) => s + d.qty, 0),
        batches: bats.length,
        lowSpares: spares.filter((p) => p.qty <= p.reorderAt).length,
      });
    });
  }, []);

  const links: Array<[string, string]> = [
    ['b14-1326-production-order-manager', 'Production Orders (#1326)'],
    ['b14-1327-production-schedule-planner', 'Schedule Planner (#1327)'],
    ['b14-1331-overall-equipment-effectiveness-calculator', 'OEE Calculator (#1331)'],
    ['b14-1332-machine-maintenance-scheduler', 'PM Scheduler (#1332)'],
    ['b14-1335-manufacturing-bill-of-materials-manager', 'BOM Manager (#1335)'],
    ['b14-1336-material-requirement-planner', 'MRP Planner (#1336)'],
    ['b14-1340-batch-traceability-manager', 'Lot Traceability (#1340)'],
    ['b14-1342-defect-classification-register', 'Defect Pareto (#1342)'],
    ['b14-1343-statistical-process-control-chart-builder', 'SPC Charts (#1343)'],
    ['b14-1344-process-capability-calculator', 'Cp / Cpk (#1344)'],
    ['b14-1345-tolerance-stack-up-calculator', 'Tolerance Stack (#1345)'],
    ['b14-1346-cutting-speed-and-feed-calculator', 'Speeds & Feeds (#1346)'],
  ];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 font-mono">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="font-sans text-slate-500">Work Orders</div><strong className="text-lg">{stats.orders}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="font-sans text-slate-500">Downtime Logged</div><strong className="text-lg">{stats.downtimeHrs} h</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="font-sans text-slate-500">Overdue PMs</div><strong className="text-lg">{stats.overduePm}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="font-sans text-slate-500">Logged Defects</div><strong className="text-lg">{stats.defects}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="font-sans text-slate-500">Lots / Batches</div><strong className="text-lg">{stats.batches}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="font-sans text-slate-500">Low Spares</div><strong className="text-lg">{stats.lowSpares}</strong></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">Manufacturing &amp; Quality Shortcuts</h3>
            <button type="button" onClick={() => downloadText(JSON.stringify({exportedAt: new Date().toISOString(), recordCount: rawBackup.length, records: rawBackup}, null, 2), `manufacturing-backup-${todayYmd()}.json`, 'application/json')} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5"><Download className="w-3.5 h-3.5" /> Backup Manufacturing JSON ({rawBackup.length})</button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {links.map(([id, lbl]) => (
              <button key={id} type="button" onClick={() => onOpenTool?.(id)} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-left font-medium hover:bg-slate-50 dark:hover:bg-slate-800">{lbl}</button>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch14MfgPartB(props: ToolComponentProps): React.ReactNode {
  switch (props.tool.componentKey) {
    case 'b14-1339': return <BatchProductionTool {...props} />;
    case 'b14-1340': return <BatchTraceabilityTool {...props} />;
    case 'b14-1341': return <QualityChecklistTool {...props} />;
    case 'b14-1342': return <DefectRegisterTool {...props} />;
    case 'b14-1343': return <SpcChartTool {...props} />;
    case 'b14-1344': return <ProcessCapabilityTool {...props} />;
    case 'b14-1345': return <ToleranceStackUpTool {...props} />;
    case 'b14-1346': return <CuttingSpeedFeedTool {...props} />;
    case 'b14-1347': return <CncCoordinateTool {...props} />;
    case 'b14-1348': return <WorkshopJobCardTool {...props} />;
    case 'b14-1349': return <SparePartsTool {...props} />;
    case 'b14-1350': return <ManufacturingDashboardTool {...props} />;
    default: return null;
  }
}

export {AlertTriangle, ShieldCheck};
