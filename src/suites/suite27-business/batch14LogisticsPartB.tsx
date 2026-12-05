import React, {useEffect, useMemo, useRef, useState} from 'react';
import {AlertTriangle, BarChart3, CheckCircle2, ClipboardList, Download, FileCheck, FileText, MapPin, ShieldAlert, Truck} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {buildCsv, daysBetweenYmd, makeB14Id, readFileAsDataUrlSafe, todayYmd} from '../../utils/batch14Shared';
import {generateStructuredPdf} from './batch09BizEngines';
import {
  calculateEoq,
  calculateInventoryTurnover,
  calculateReorderPoint,
  computeStopSequenceStats,
  forecastDemandMovingAverage,
  nearestNeighborOrderStops,
  scoreSupplierWeighted,
  type RouteStop,
} from './batch14LogisticsEngines';
import type {
  LogBinRec,
  LogBolRec,
  LogDispatchRec,
  LogReceivingRec,
  LogShipmentRec,
} from './batch14LogisticsPartA';

export interface LogOrderPipelineRec {
  id: string;
  kind: 'b14_log_order';
  orderNo: string;
  customer: string;
  dueDate: string;
  stage: 'Received' | 'Processing' | 'Picking' | 'Packing' | 'Dispatched';
  notes: string;
}

export interface LogLeadTimeRec {
  id: string;
  kind: 'b14_log_lead';
  supplier: string;
  poRef: string;
  orderDate: string;
  promisedDays: number;
  deliveryDate: string;
}

export interface LogSupplierScoreRec {
  id: string;
  kind: 'b14_log_score';
  supplier: string;
  onTimePct: number;
  defectFreePct: number;
  costScorePct: number;
  wDelivery: number;
  wQuality: number;
  wCost: number;
  notes: string;
}

export interface LogPrRec {
  id: string;
  kind: 'b14_log_pr';
  prNo: string;
  requester: string;
  department: string;
  itemSummary: string;
  qty: number;
  estTotal: number;
  priority: 'Standard' | 'Urgent' | 'Critical';
  approvalStatus: 'Draft' | 'Submitted' | 'Approved' | 'Rejected';
  justification: string;
  createdDate: string;
}

export interface LogPodRec {
  id: string;
  kind: 'b14_log_pod';
  shipmentNo: string;
  recipientName: string;
  deliveredAt: string;
  condition: 'Good Condition' | 'Partial / Short' | 'Damaged Packaging';
  notes: string;
  signatureDataUrl?: string;
  photoDataUrl?: string;
}

// ============================================================================
// #1314 Packing List Generator
// ============================================================================
interface PackingCarton {
  id: string;
  cartonNo: string;
  contents: string;
  units: number;
  netKg: number;
  grossKg: number;
  dimsCm: string;
}

const PackingListTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [packRef, setPackRef] = useState('PL-2026-001');
  const [orderRef, setOrderRef] = useState('SO-1092');
  const [shipTo, setShipTo] = useState('Summit Distribution Center');
  const [cartons, setCartons] = useState<PackingCarton[]>([
    {id: makeB14Id('ctn'), cartonNo: 'CTN-01', contents: 'Modular Brackets (24/box)', units: 24, netKg: 14.2, grossKg: 15.0, dimsCm: '50×40×30'},
  ]);

  const totals = useMemo(
    () => ({
      cartons: cartons.length,
      units: cartons.reduce((s, c) => s + (Number(c.units) || 0), 0),
      netKg: cartons.reduce((s, c) => s + (Number(c.netKg) || 0), 0),
      grossKg: cartons.reduce((s, c) => s + (Number(c.grossKg) || 0), 0),
    }),
    [cartons]
  );

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `PACKING LIST ${packRef}`,
      `Order: ${orderRef} | Consignee: ${shipTo}`,
      [
        {
          heading: 'Package Schedule',
          lines: [
            ...cartons.map((c) => `${c.cartonNo}: ${c.contents} | Units: ${c.units} | Net: ${c.netKg}kg | Gross: ${c.grossKg}kg | ${c.dimsCm}cm`),
            `TOTALS: ${totals.cartons} cartons | ${totals.units} units | Net ${totals.netKg.toFixed(2)} kg | Gross ${totals.grossKg.toFixed(2)} kg`,
          ],
        },
      ],
      'Packing List created offline in EVERYTHING'
    );
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), `${packRef}.pdf`);
    showToast('Packing List PDF downloaded.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label>Packing List #<input value={packRef} onChange={(e) => setPackRef(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Order Reference<input value={orderRef} onChange={(e) => setOrderRef(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Ship To<input value={shipTo} onChange={(e) => setShipTo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <div className="space-y-2">
            {cartons.map((c) => (
              <div key={c.id} className="grid grid-cols-12 gap-2 items-center">
                <input value={c.cartonNo} onChange={(e) => setCartons((p) => p.map((x) => (x.id === c.id ? {...x, cartonNo: e.target.value} : x)))} placeholder="Carton" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input value={c.contents} onChange={(e) => setCartons((p) => p.map((x) => (x.id === c.id ? {...x, contents: e.target.value} : x)))} placeholder="Contents" className="col-span-4 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" min={0} value={c.units} onChange={(e) => setCartons((p) => p.map((x) => (x.id === c.id ? {...x, units: Number(e.target.value)} : x)))} placeholder="Units" className="col-span-1 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" min={0} step="0.1" value={c.netKg} onChange={(e) => setCartons((p) => p.map((x) => (x.id === c.id ? {...x, netKg: Number(e.target.value)} : x)))} placeholder="Net" className="col-span-1 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" min={0} step="0.1" value={c.grossKg} onChange={(e) => setCartons((p) => p.map((x) => (x.id === c.id ? {...x, grossKg: Number(e.target.value)} : x)))} placeholder="Gross" className="col-span-1 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input value={c.dimsCm} onChange={(e) => setCartons((p) => p.map((x) => (x.id === c.id ? {...x, dimsCm: e.target.value} : x)))} placeholder="L×W×H" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <button type="button" onClick={() => setCartons((p) => p.filter((x) => x.id !== c.id))} className="col-span-1 text-rose-600 font-bold">×</button>
              </div>
            ))}
            <button type="button" onClick={() => setCartons((p) => [...p, {id: makeB14Id('ctn'), cartonNo: `CTN-0${p.length + 1}`, contents: 'Packaged Goods', units: 10, netKg: 8, grossKg: 8.6, dimsCm: '40×30×30'}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Carton</button>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 flex flex-wrap justify-between items-center gap-2 font-mono">
            <span>{totals.cartons} cartons · {totals.units} units · Net {totals.netKg.toFixed(2)} kg · Gross {totals.grossKg.toFixed(2)} kg</span>
            <div className="flex gap-2 font-sans">
              <button type="button" onClick={exportPdf} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Export PDF</button>
              <button type="button" onClick={() => downloadText(buildCsv(['Carton', 'Contents', 'Units', 'NetKg', 'GrossKg', 'DimsCm'], cartons.map((c) => [c.cartonNo, c.contents, c.units, c.netKg, c.grossKg, c.dimsCm])), `${packRef}.csv`, 'text/csv')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Export CSV</button>
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1315 Order Fulfilment Tracker
// ============================================================================
const OrderFulfilmentTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {showToast} = useApp();
  const [orders, setOrders] = useState<LogOrderPipelineRec[]>([]);
  const [orderNo, setOrderNo] = useState('ORD-2026-001');
  const [customer, setCustomer] = useState('');
  const [dueDate, setDueDate] = useState(todayYmd());
  const [stage, setStage] = useState<LogOrderPipelineRec['stage']>('Received');
  const [notes, setNotes] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    dbGetAll<LogOrderPipelineRec>('business').then((all) => setOrders(all.filter((x) => x.kind === 'b14_log_order').reverse()));
  }, []);

  const today = todayYmd();
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => !q || [o.orderNo, o.customer, o.stage, o.notes].some((v) => v.toLowerCase().includes(q)));
  }, [orders, query]);

  const addOrder = async () => {
    if (!orderNo.trim() || !customer.trim()) {
      showToast('Enter order number and customer.', 'error');
      return;
    }
    const rec: LogOrderPipelineRec = {
      id: makeB14Id('ord'),
      kind: 'b14_log_order',
      orderNo: orderNo.trim(),
      customer: customer.trim(),
      dueDate,
      stage,
      notes: notes.trim(),
    };
    await dbPut('business', rec);
    setOrders((p) => [rec, ...p]);
    setOrderNo((prev) => prev.replace(/(\d+)$/, (m) => String(Number(m) + 1).padStart(m.length, '0')));
    setCustomer('');
    setNotes('');
    showToast('Order added to pipeline.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap justify-between gap-2">
          <button type="button" onClick={() => onOpenTool?.('b9-817-customer-order-manager')} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Customer Order Manager (#817)</button>
          <button type="button" onClick={() => downloadText(buildCsv(['OrderNo', 'Customer', 'DueDate', 'Stage', 'Notes'], filtered.map((o) => [o.orderNo, o.customer, o.dueDate, o.stage, o.notes])), 'order-fulfilment.csv', 'text/csv')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Export CSV</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
          <label>Order # *<input value={orderNo} onChange={(e) => setOrderNo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Customer *<input value={customer} onChange={(e) => setCustomer(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Target Dispatch Date<input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Stage
            <select value={stage} onChange={(e) => setStage(e.target.value as LogOrderPipelineRec['stage'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {['Received', 'Processing', 'Picking', 'Packing', 'Dispatched'].map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <button type="button" onClick={addOrder} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Add Order</button>
        </div>

        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search order #, customer, stage..." className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-slate-500">No fulfilment orders recorded yet.</div>
          ) : (
            filtered.map((o) => {
              const overdue = o.stage !== 'Dispatched' && o.dueDate < today;
              return (
                <div key={o.id} className="p-3.5 flex flex-wrap justify-between items-center gap-2">
                  <div>
                    <div className="font-semibold flex items-center gap-2">
                      <span className="font-mono text-blue-600 dark:text-blue-400">{o.orderNo}</span>
                      <span>{o.customer}</span>
                      {overdue && <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 text-[11px] font-mono">OVERDUE</span>}
                    </div>
                    <div className="text-slate-500 font-mono">Target Date: {o.dueDate}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select value={o.stage} onChange={async (e) => { const up = {...o, stage: e.target.value as LogOrderPipelineRec['stage']}; await dbPut('business', up); setOrders((p) => p.map((x) => (x.id === o.id ? up : x))); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                      {['Received', 'Processing', 'Picking', 'Packing', 'Dispatched'].map((s) => <option key={s}>{s}</option>)}
                    </select>
                    <button type="button" onClick={async () => { await dbDelete('business', o.id); setOrders((p) => p.filter((x) => x.id !== o.id)); }} className="text-rose-600">Delete</button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1316 Supplier Lead Time Analyser
// ============================================================================
const SupplierLeadTimeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {showToast} = useApp();
  const [rows, setRows] = useState<LogLeadTimeRec[]>([]);
  const [supplier, setSupplier] = useState('');
  const [poRef, setPoRef] = useState('PO-2026-011');
  const [orderDate, setOrderDate] = useState('2026-10-01');
  const [promisedDays, setPromisedDays] = useState('10');
  const [deliveryDate, setDeliveryDate] = useState('2026-10-12');

  useEffect(() => {
    dbGetAll<LogLeadTimeRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b14_log_lead')));
  }, []);

  const statsBySupplier = useMemo(() => {
    const map = new Map<string, {days: number[]; onTime: number}>();
    for (const r of rows) {
      const d = Math.max(0, daysBetweenYmd(r.orderDate, r.deliveryDate));
      const cur = map.get(r.supplier) || {days: [], onTime: 0};
      cur.days.push(d);
      if (d <= r.promisedDays) cur.onTime++;
      map.set(r.supplier, cur);
    }
    return Array.from(map.entries()).map(([sup, v]) => {
      const avg = v.days.reduce((s, x) => s + x, 0) / v.days.length;
      return {
        supplier: sup,
        count: v.days.length,
        min: Math.min(...v.days),
        max: Math.max(...v.days),
        avg: Number(avg.toFixed(1)),
        onTimePct: Number(((v.onTime / v.days.length) * 100).toFixed(1)),
      };
    });
  }, [rows]);

  const addLead = async () => {
    if (!supplier.trim()) {
      showToast('Enter supplier name.', 'error');
      return;
    }
    if (deliveryDate < orderDate) {
      showToast('Delivery date cannot precede order date.', 'error');
      return;
    }
    const rec: LogLeadTimeRec = {
      id: makeB14Id('lead'),
      kind: 'b14_log_lead',
      supplier: supplier.trim(),
      poRef: poRef.trim(),
      orderDate,
      promisedDays: Math.max(0, Number(promisedDays) || 0),
      deliveryDate,
    };
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setSupplier('');
    showToast('Delivery lead record saved.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex justify-between">
          <button type="button" onClick={() => onOpenTool?.('b9-811-supplier-database')} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Supplier Database (#811)</button>
          <button type="button" onClick={() => downloadText(buildCsv(['Supplier', 'Deliveries', 'MinDays', 'MaxDays', 'AvgDays', 'OnTimePct'], statsBySupplier.map((s) => [s.supplier, s.count, s.min, s.max, s.avg, s.onTimePct])), 'supplier-lead-times.csv', 'text/csv')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Export Summary CSV</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
          <label>Supplier *<input value={supplier} onChange={(e) => setSupplier(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>PO Ref<input value={poRef} onChange={(e) => setPoRef(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Order Date<input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Delivered Date<input type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Promised (d)<input type="number" min={0} value={promisedDays} onChange={(e) => setPromisedDays(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={addLead} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Add Record</button>
        </div>

        {statsBySupplier.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
            <h3 className="font-bold text-sm mb-2">Supplier Benchmark</h3>
            <table className="w-full text-left font-mono">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 font-sans text-slate-500"><th className="py-1.5">Supplier</th><th>Orders</th><th>Min (d)</th><th>Avg (d)</th><th>Max (d)</th><th>On-Time %</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {statsBySupplier.map((s) => (
                  <tr key={s.supplier}><td className="py-1.5 font-sans font-semibold">{s.supplier}</td><td>{s.count}</td><td>{s.min}</td><td><strong>{s.avg}</strong></td><td>{s.max}</td><td>{s.onTimePct}%</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {rows.length === 0 ? <div className="p-6 text-center text-slate-500">No supplier deliveries logged yet.</div> : rows.map((r) => (
            <div key={r.id} className="p-3 flex justify-between items-center font-mono">
              <span><strong className="font-sans">{r.supplier}</strong> ({r.poRef}) · {r.orderDate} → {r.deliveryDate} · Actual: <strong>{daysBetweenYmd(r.orderDate, r.deliveryDate)} d</strong> (Promised {r.promisedDays} d)</span>
              <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600 font-sans">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1317 Reorder Point Calculator
// ============================================================================
const ReorderPointTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [mode, setMode] = useState<'fixed' | 'variability'>('fixed');
  const [avgDaily, setAvgDaily] = useState('25');
  const [leadDays, setLeadDays] = useState('7');
  const [fixedSafety, setFixedSafety] = useState('60');
  const [stdDaily, setStdDaily] = useState('5');
  const [stdLead, setStdLead] = useState('1.5');
  const [zScore, setZScore] = useState('1.65');

  const res = useMemo(
    () =>
      calculateReorderPoint({
        mode,
        avgDailyDemand: Number(avgDaily),
        leadTimeDays: Number(leadDays),
        fixedSafetyStock: Number(fixedSafety),
        demandStdDevDaily: Number(stdDaily),
        leadTimeStdDevDays: Number(stdLead),
        zScore: Number(zScore),
      }),
    [mode, avgDaily, leadDays, fixedSafety, stdDaily, stdLead, zScore]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="ROP = (Average Daily Demand × Lead Time) + Safety Stock. In statistical variability mode, Safety Stock = Z × √(L·σ_d² + d̄²·σ_L²).">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap justify-between gap-2">
          <div className="flex gap-2">
            <button type="button" onClick={() => setMode('fixed')} className={`px-3 py-1.5 rounded-lg border font-medium ${mode === 'fixed' ? 'bg-blue-600 text-white border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>Fixed Safety Stock</button>
            <button type="button" onClick={() => setMode('variability')} className={`px-3 py-1.5 rounded-lg border font-medium ${mode === 'variability' ? 'bg-blue-600 text-white border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>Service-Level (Z-Score) Mode</button>
          </div>
          <button type="button" onClick={() => onOpenTool?.('b9-814-inventory-stock-register')} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Stock Register (#814)</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
          <label>Avg Daily Demand (units/day)<input type="number" min={0} step="0.1" value={avgDaily} onChange={(e) => setAvgDaily(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Lead Time (days)<input type="number" min={0} step="0.5" value={leadDays} onChange={(e) => setLeadDays(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          {mode === 'fixed' ? (
            <label>Safety Stock (units)<input type="number" min={0} value={fixedSafety} onChange={(e) => setFixedSafety(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          ) : (
            <>
              <label>Demand Std Dev (σ_d / day)<input type="number" min={0} step="0.1" value={stdDaily} onChange={(e) => setStdDaily(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Lead Time Std Dev (σ_L days)<input type="number" min={0} step="0.1" value={stdLead} onChange={(e) => setStdLead(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Service Level Z (95%=1.65, 99%=2.33)<input type="number" min={0} step="0.01" value={zScore} onChange={(e) => setZScore(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </>
          )}
        </div>

        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Lead-Time Demand: <strong>{res.leadTimeDemand} units</strong></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Safety Stock: <strong>{res.safetyStock} units</strong></div>
            <div className="p-3 rounded bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">Reorder Point (Ceiling): <strong className="text-base">{res.reorderPoint} units</strong></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1318 Economic Order Quantity Calculator
// ============================================================================
const EoqTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [demand, setDemand] = useState('2400');
  const [orderCost, setOrderCost] = useState('50');
  const [holdCost, setHoldCost] = useState('4.5');

  const res = useMemo(
    () => calculateEoq({annualDemand: Number(demand), orderingCostPerOrder: Number(orderCost), holdingCostPerUnitYear: Number(holdCost)}),
    [demand, orderCost, holdCost]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Annual Demand D (units/yr)<input type="number" min={1} value={demand} onChange={(e) => setDemand(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Ordering Cost S ($ / order)<input type="number" min={0.01} step="0.5" value={orderCost} onChange={(e) => setOrderCost(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Annual Holding Cost H ($ / unit·yr)<input type="number" min={0.01} step="0.1" value={holdCost} onChange={(e) => setHoldCost(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        {!res.ok ? (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 font-mono">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">Wilson EOQ: <strong className="text-base">{Math.round(res.eoq)} units</strong> <div className="text-[11px] text-slate-500">({res.eoq})</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Orders / Year: <strong>{res.ordersPerYear}</strong></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Order Cycle: <strong>{res.cycleDays} days</strong></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Total Order+Hold Cost: <strong>${res.totalRelevantCost.toFixed(2)}</strong></div>
            </div>
            <div className="text-slate-500 font-sans">Formula: EOQ = √(2·D·S / H). Assumes constant steady demand, fixed unit cost (no volume price breaks), instant replenishment, and no stockouts.</div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1319 Stock Demand Forecaster
// ============================================================================
const StockDemandForecastTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [seriesText, setSeriesText] = useState('120, 134, 128, 145, 152, 148, 160, 172');
  const [windowSize, setWindowSize] = useState('3');

  const values = useMemo(
    () =>
      seriesText
        .split(/[\s,;]+/)
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n >= 0),
    [seriesText]
  );

  const res = useMemo(() => forecastDemandMovingAverage(values, Number(windowSize)), [values, windowSize]);
  const maxVal = Math.max(1, ...values, res.smaForecast, res.wmaForecast);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <label className="sm:col-span-3">Historical Period Demand (oldest → newest, comma/space separated)
              <input value={seriesText} onChange={(e) => setSeriesText(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
            <label>Moving Window (periods)
              <input type="number" min={1} max={Math.max(1, values.length)} value={windowSize} onChange={(e) => setWindowSize(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
          </div>

          {!res.ok ? (
            <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
                <div className="p-3 rounded bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">Next Period SMA: <strong className="text-base">{res.smaForecast}</strong></div>
                <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Next Period Linear-Weighted WMA: <strong className="text-base">{res.wmaForecast}</strong></div>
                <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Historical SMA MAE: <strong>{res.maeSma !== null ? res.maeSma : 'N/A'}</strong></div>
              </div>
              <svg viewBox="0 0 560 160" className="w-full h-40 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2">
                {values.map((v, i) => {
                  const x = 30 + (i * 460) / Math.max(1, values.length);
                  const h = (v / maxVal) * 110;
                  return <rect key={i} x={x} y={130 - h} width={Math.max(10, 320 / values.length)} height={h} fill="#3b82f6" fillOpacity={0.7} rx={2} />;
                })}
                <rect x={30 + (values.length * 460) / Math.max(1, values.length)} y={130 - (res.wmaForecast / maxVal) * 110} width={Math.max(12, 320 / values.length)} height={(res.wmaForecast / maxVal) * 110} fill="#10b981" rx={2} />
              </svg>
              <p className="text-slate-500"><strong>Statistical Estimate Disclaimer:</strong> Moving averages smooth past demand only and do not model seasonal spikes, marketing promotions, or supply disruptions.</p>
            </>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1320 Inventory Turnover Analyser
// ============================================================================
const InventoryTurnoverTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [cogs, setCogs] = useState('480000');
  const [begInv, setBegInv] = useState('92000');
  const [endInv, setEndInv] = useState('68000');
  const [periodDays, setPeriodDays] = useState('365');

  const res = useMemo(
    () => calculateInventoryTurnover({cogs: Number(cogs), beginningInventory: Number(begInv), endingInventory: Number(endInv), periodDays: Number(periodDays)}),
    [cogs, begInv, endInv, periodDays]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Cost of Goods Sold (COGS)<input type="number" min={0} value={cogs} onChange={(e) => setCogs(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Beginning Inventory Value<input type="number" min={0} value={begInv} onChange={(e) => setBegInv(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Ending Inventory Value<input type="number" min={0} value={endInv} onChange={(e) => setEndInv(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Period Length (days)<input type="number" min={1} value={periodDays} onChange={(e) => setPeriodDays(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 font-mono">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Average Inventory: <strong>${res.averageInventory.toLocaleString()}</strong></div>
              <div className="p-3 rounded bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">Inventory Turnover: <strong className="text-base">{res.turnoverRatio}×</strong></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Days Inventory Outstanding (DIO): <strong className="text-base">{res.daysInventoryOutstanding} days</strong></div>
            </div>
            <p className="font-sans text-slate-500"><strong>Accounting Basis:</strong> Use consistent cost-basis valuation (FIFO/weighted-average) for both COGS and beginning/ending inventory rather than retail selling value.</p>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1321 Supplier Performance Scorecard
// ============================================================================
const SupplierScorecardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [scores, setScores] = useState<LogSupplierScoreRec[]>([]);
  const [supplier, setSupplier] = useState('');
  const [onTimePct, setOnTimePct] = useState('94');
  const [defectFreePct, setDefectFreePct] = useState('98');
  const [costScorePct, setCostScorePct] = useState('85');
  const [wDelivery, setWDelivery] = useState('40');
  const [wQuality, setWQuality] = useState('40');
  const [wCost, setWCost] = useState('20');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<LogSupplierScoreRec>('business').then((all) => setScores(all.filter((x) => x.kind === 'b14_log_score')));
  }, []);

  const preview = useMemo(
    () =>
      scoreSupplierWeighted({
        onTimePct: Number(onTimePct),
        defectFreePct: Number(defectFreePct),
        costScorePct: Number(costScorePct),
        wDelivery: Number(wDelivery),
        wQuality: Number(wQuality),
        wCost: Number(wCost),
      }),
    [onTimePct, defectFreePct, costScorePct, wDelivery, wQuality, wCost]
  );

  const addScore = async () => {
    if (!supplier.trim() || !preview.ok) {
      showToast(preview.error || 'Enter supplier name.', 'error');
      return;
    }
    const rec: LogSupplierScoreRec = {
      id: makeB14Id('sup'),
      kind: 'b14_log_score',
      supplier: supplier.trim(),
      onTimePct: Number(onTimePct),
      defectFreePct: Number(defectFreePct),
      costScorePct: Number(costScorePct),
      wDelivery: Number(wDelivery),
      wQuality: Number(wQuality),
      wCost: Number(wCost),
      notes: notes.trim(),
    };
    await dbPut('business', rec);
    setScores((p) => [rec, ...p]);
    setSupplier('');
    setNotes('');
    showToast('Supplier scorecard saved.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <label>Supplier Name *<input value={supplier} onChange={(e) => setSupplier(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>On-Time Delivery (%)<input type="number" min={0} max={100} value={onTimePct} onChange={(e) => setOnTimePct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Defect-Free Quality (%)<input type="number" min={0} max={100} value={defectFreePct} onChange={(e) => setDefectFreePct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Cost Competitiveness (%)<input type="number" min={0} max={100} value={costScorePct} onChange={(e) => setCostScorePct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 items-end">
            <label>Weight: Delivery<input type="number" min={0} value={wDelivery} onChange={(e) => setWDelivery(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Weight: Quality<input type="number" min={0} value={wQuality} onChange={(e) => setWQuality(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Weight: Cost<input type="number" min={0} value={wCost} onChange={(e) => setWCost(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <button type="button" onClick={addScore} className="h-8 px-4 rounded-lg bg-blue-600 text-white font-semibold">Save Score ({preview.ok ? `${preview.weightedScore}%` : '—'})</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {scores.length === 0 ? <div className="p-6 text-center text-slate-500">No supplier scorecards saved yet.</div> : scores.map((s) => {
            const w = scoreSupplierWeighted(s).weightedScore;
            return (
              <div key={s.id} className="p-3.5 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <div className="font-bold text-sm">{s.supplier} — <span className="font-mono text-blue-600 dark:text-blue-400">{w}% Weighted</span></div>
                  <div className="font-mono text-slate-500">Raw: On-Time {s.onTimePct}% (w={s.wDelivery}) · Quality {s.defectFreePct}% (w={s.wQuality}) · Cost {s.costScorePct}% (w={s.wCost})</div>
                </div>
                <button type="button" onClick={async () => { await dbDelete('business', s.id); setScores((p) => p.filter((x) => x.id !== s.id)); }} className="text-rose-600">Delete</button>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1322 Purchase Requisition Manager
// ============================================================================
const PurchaseRequisitionTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {showToast} = useApp();
  const [prs, setPrs] = useState<LogPrRec[]>([]);
  const [prNo, setPrNo] = useState('PR-2026-001');
  const [requester, setRequester] = useState('');
  const [department, setDepartment] = useState('Warehouse');
  const [itemSummary, setItemSummary] = useState('');
  const [qty, setQty] = useState('10');
  const [estTotal, setEstTotal] = useState('450');
  const [priority, setPriority] = useState<LogPrRec['priority']>('Standard');
  const [justification, setJustification] = useState('');

  useEffect(() => {
    dbGetAll<LogPrRec>('business').then((all) => setPrs(all.filter((x) => x.kind === 'b14_log_pr').reverse()));
  }, []);

  const addPr = async () => {
    if (!prNo.trim() || !itemSummary.trim()) {
      showToast('Enter PR number and requested items.', 'error');
      return;
    }
    const rec: LogPrRec = {
      id: makeB14Id('pr'),
      kind: 'b14_log_pr',
      prNo: prNo.trim(),
      requester: requester.trim() || 'Operations',
      department: department.trim(),
      itemSummary: itemSummary.trim(),
      qty: Math.max(1, Number(qty) || 1),
      estTotal: Math.max(0, Number(estTotal) || 0),
      priority,
      approvalStatus: 'Submitted',
      justification: justification.trim(),
      createdDate: todayYmd(),
    };
    await dbPut('business', rec);
    setPrs((p) => [rec, ...p]);
    setPrNo((prev) => prev.replace(/(\d+)$/, (m) => String(Number(m) + 1).padStart(m.length, '0')));
    setItemSummary('');
    setJustification('');
    showToast('Purchase requisition saved.', 'success');
  };

  const exportPrPdf = async (pr: LogPrRec) => {
    const bytes = await generateStructuredPdf(
      `PURCHASE REQUISITION ${pr.prNo}`,
      `Date: ${pr.createdDate} | Status: ${pr.approvalStatus} | Priority: ${pr.priority}`,
      [
        {heading: 'Requester', lines: [`Name: ${pr.requester}`, `Department: ${pr.department}`]},
        {heading: 'Requested Goods / Services', lines: [`Items: ${pr.itemSummary}`, `Quantity: ${pr.qty}`, `Estimated Spend: $${pr.estTotal.toFixed(2)}`]},
        {heading: 'Business Justification', lines: [pr.justification || 'Operational replenishment']},
      ],
      'Internal Purchase Requisition created offline in EVERYTHING'
    );
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), `${pr.prNo}.pdf`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex justify-between">
          <button type="button" onClick={() => onOpenTool?.('b9-804-purchase-order-generator')} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Convert to PO (#804)</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <label>PR # *<input value={prNo} onChange={(e) => setPrNo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Requester<input value={requester} onChange={(e) => setRequester(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Department<input value={department} onChange={(e) => setDepartment(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Priority
              <select value={priority} onChange={(e) => setPriority(e.target.value as LogPrRec['priority'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {['Standard', 'Urgent', 'Critical'].map((p) => <option key={p}>{p}</option>)}
              </select>
            </label>
            <label className="sm:col-span-2">Requested Items *<input value={itemSummary} onChange={(e) => setItemSummary(e.target.value)} placeholder="Pallet Wrap Rolls + Labels" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Qty<input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Est Cost ($)<input type="number" min={0} value={estTotal} onChange={(e) => setEstTotal(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input value={justification} onChange={(e) => setJustification(e.target.value)} placeholder="Justification / stockout impact..." className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={addPr} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Submit Requisition</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {prs.length === 0 ? <div className="p-6 text-center text-slate-500">No purchase requisitions logged yet.</div> : prs.map((p) => (
            <div key={p.id} className="p-3.5 flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className="font-semibold"><span className="font-mono text-blue-600 dark:text-blue-400">{p.prNo}</span> · {p.itemSummary} (Qty {p.qty}, ${p.estTotal.toFixed(2)})</div>
                <div className="text-slate-500">{p.requester} ({p.department}) · {p.priority} · {p.justification}</div>
              </div>
              <div className="flex items-center gap-2">
                <select value={p.approvalStatus} onChange={async (e) => { const up = {...p, approvalStatus: e.target.value as LogPrRec['approvalStatus']}; await dbPut('business', up); setPrs((prev) => prev.map((x) => (x.id === p.id ? up : x))); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {['Draft', 'Submitted', 'Approved', 'Rejected'].map((s) => <option key={s}>{s}</option>)}
                </select>
                <button type="button" onClick={() => exportPrPdf(p)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">PDF</button>
                <button type="button" onClick={async () => { await dbDelete('business', p.id); setPrs((prev) => prev.filter((x) => x.id !== p.id)); }} className="text-rose-600">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1323 Delivery Route Stop Planner
// ============================================================================
const RouteStopPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [stops, setStops] = useState<RouteStop[]>([
    {id: makeB14Id('stp'), label: 'Depot Start', address: '100 Harbor Logistics Way', lat: 51.5074, lon: -0.1278, notes: 'Load at 07:30'},
    {id: makeB14Id('stp'), label: 'Stop A — Retail Hub', address: '22 High Street', lat: 51.5155, lon: -0.0922, notes: 'Dock 2'},
    {id: makeB14Id('stp'), label: 'Stop B — Tech Park', address: '8 Innovation Rd', lat: 51.4816, lon: -0.1909, notes: 'Call on arrival'},
  ]);
  const [label, setLabel] = useState('');
  const [address, setAddress] = useState('');
  const [latStr, setLatStr] = useState('');
  const [lonStr, setLonStr] = useState('');

  const stats = useMemo(() => computeStopSequenceStats(stops), [stops]);

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= stops.length) return;
    setStops((p) => {
      const next = [...p];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span><strong>Local Heuristic Sequence Planner:</strong> Computes straight-line Haversine distances from entered coordinates and orders via nearest-neighbour heuristic. Does <strong>not</strong> perform live road/traffic routing or geocoding.</span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
          <label>Stop Label *<input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Customer Name" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Address / Notes<input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street / Bay" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Latitude (opt.)<input type="number" step="0.0001" value={latStr} onChange={(e) => setLatStr(e.target.value)} placeholder="51.50" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Longitude (opt.)<input type="number" step="0.0001" value={lonStr} onChange={(e) => setLonStr(e.target.value)} placeholder="-0.12" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={() => { if (!label.trim()) return; const lat = latStr.trim() ? Number(latStr) : null; const lon = lonStr.trim() ? Number(lonStr) : null; setStops((p) => [...p, {id: makeB14Id('stp'), label: label.trim(), address: address.trim(), lat: Number.isFinite(lat as number) ? lat : null, lon: Number.isFinite(lon as number) ? lon : null, notes: ''}]); setLabel(''); setAddress(''); setLatStr(''); setLonStr(''); }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Add Stop</button>
        </div>

        <div className="flex flex-wrap justify-between items-center gap-2">
          <div className="font-mono">Stops: <strong>{stops.length}</strong> · Straight-Line Total: <strong>{stats.totalStraightLineKm} km</strong>{stats.missingCoordCount > 0 ? ` (${stats.missingCoordCount} without coordinates)` : ''}</div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setStops((p) => nearestNeighborOrderStops(p))} className="px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-semibold">Nearest-Neighbour Reorder</button>
            <button type="button" onClick={() => downloadText(buildCsv(['Seq', 'Label', 'Address', 'Lat', 'Lon', 'LegStraightKm'], stops.map((s, i) => [i + 1, s.label, s.address, s.lat ?? '', s.lon ?? '', stats.legDistancesKm[i] ?? ''])), 'delivery-stop-manifest.csv', 'text/csv')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {stops.map((s, i) => (
            <div key={s.id} className="p-3 flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className="font-semibold"><span className="font-mono text-blue-600 dark:text-blue-400">#{i + 1}</span> {s.label}</div>
                <div className="text-slate-500">{s.address || 'No address'} {s.lat !== null && s.lon !== null ? `(${s.lat}, ${s.lon})` : ''} {stats.legDistancesKm[i] !== null && i > 0 ? `· Leg: ${stats.legDistancesKm[i]} km straight-line` : ''}</div>
              </div>
              <div className="flex gap-1.5">
                <button type="button" onClick={() => move(i, -1)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">↑</button>
                <button type="button" onClick={() => move(i, 1)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">↓</button>
                <button type="button" onClick={() => setStops((p) => p.filter((x) => x.id !== s.id))} className="px-2 py-1 text-rose-600">Remove</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1324 Proof of Delivery Record
// ============================================================================
const ProofOfDeliveryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [pods, setPods] = useState<LogPodRec[]>([]);
  const [shipmentNo, setShipmentNo] = useState('SHP-2026-001');
  const [recipientName, setRecipientName] = useState('');
  const [condition, setCondition] = useState<LogPodRec['condition']>('Good Condition');
  const [notes, setNotes] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasSig, setHasSig] = useState(false);

  useEffect(() => {
    dbGetAll<LogPodRec>('business').then((all) => setPods(all.filter((x) => x.kind === 'b14_log_pod').reverse()));
  }, []);

  const clearCanvas = () => {
    const cv = sigCanvasRef.current;
    if (!cv) return;
    cv.getContext('2d')?.clearRect(0, 0, cv.width, cv.height);
    setHasSig(false);
  };

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cv = sigCanvasRef.current!;
    const rect = cv.getBoundingClientRect();
    return {x: ((e.clientX - rect.left) / rect.width) * cv.width, y: ((e.clientY - rect.top) / rect.height) * cv.height};
  };

  const savePod = async () => {
    if (!shipmentNo.trim() || !recipientName.trim()) {
      showToast('Enter shipment ID and recipient name.', 'error');
      return;
    }
    const sigUrl = hasSig && sigCanvasRef.current ? sigCanvasRef.current.toDataURL('image/png') : undefined;
    const rec: LogPodRec = {
      id: makeB14Id('pod'),
      kind: 'b14_log_pod',
      shipmentNo: shipmentNo.trim(),
      recipientName: recipientName.trim(),
      deliveredAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      condition,
      notes: notes.trim(),
      signatureDataUrl: sigUrl,
      photoDataUrl: photoDataUrl || undefined,
    };
    await dbPut('business', rec);
    setPods((p) => [rec, ...p]);
    setRecipientName('');
    setNotes('');
    setPhotoDataUrl('');
    clearCanvas();
    showToast('Local POD record saved.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span><strong>Local Delivery Log:</strong> Records entered here are stored locally on your device as an internal receipt log—they do not perform cryptographic e-signature verification or carrier-API POD confirmation.</span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label>Shipment ID *<input value={shipmentNo} onChange={(e) => setShipmentNo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Recipient Signatory Name *<input value={recipientName} onChange={(e) => setRecipientName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Condition
              <select value={condition} onChange={(e) => setCondition(e.target.value as LogPodRec['condition'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {['Good Condition', 'Partial / Short', 'Damaged Packaging'].map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between mb-1"><span>Recipient Signature Pad</span><button type="button" onClick={clearCanvas} className="text-blue-600 hover:underline">Clear</button></div>
              <canvas
                ref={sigCanvasRef}
                width={380}
                height={120}
                onPointerDown={(e) => {
                  const ctx = sigCanvasRef.current?.getContext('2d');
                  if (!ctx) return;
                  drawingRef.current = true;
                  const p = getPos(e);
                  ctx.strokeStyle = '#1e293b';
                  ctx.lineWidth = 2.2;
                  ctx.lineCap = 'round';
                  ctx.beginPath();
                  ctx.moveTo(p.x, p.y);
                }}
                onPointerMove={(e) => {
                  if (!drawingRef.current) return;
                  const ctx = sigCanvasRef.current?.getContext('2d');
                  if (!ctx) return;
                  const p = getPos(e);
                  ctx.lineTo(p.x, p.y);
                  ctx.stroke();
                  setHasSig(true);
                }}
                onPointerUp={() => { drawingRef.current = false; }}
                onPointerLeave={() => { drawingRef.current = false; }}
                className="w-full h-28 border border-slate-300 dark:border-slate-700 rounded bg-white touch-none cursor-crosshair"
              />
            </div>
            <div className="space-y-2">
              <label className="block">Delivery Notes<textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <label className="block">Optional Photo Attachment (&lt;2 MB)<input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { setPhotoDataUrl(await readFileAsDataUrlSafe(f)); } catch (err) { showToast(err instanceof Error ? err.message : 'Photo error', 'error'); } }} className="w-full mt-1" /></label>
            </div>
          </div>
          <button type="button" onClick={savePod} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Save Proof of Delivery</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {pods.length === 0 ? <div className="p-6 text-center text-slate-500">No POD records saved yet.</div> : pods.map((p) => (
            <div key={p.id} className="p-3.5 flex flex-wrap justify-between gap-3">
              <div className="space-y-1">
                <div className="font-semibold"><span className="font-mono text-blue-600 dark:text-blue-400">{p.shipmentNo}</span> · Signed by {p.recipientName} <span className="text-slate-500 font-mono">({p.deliveredAt})</span></div>
                <div className="text-slate-500">{p.condition}{p.notes ? ` · ${p.notes}` : ''}</div>
                <div className="flex flex-wrap gap-2 mt-1">
                  {p.signatureDataUrl && <img src={p.signatureDataUrl} alt="Signature" className="h-12 bg-white border border-slate-200 rounded p-1" />}
                  {p.photoDataUrl && <img src={p.photoDataUrl} alt="POD attachment" className="h-16 rounded border border-slate-200 object-cover" />}
                </div>
              </div>
              <button type="button" onClick={async () => { await dbDelete('business', p.id); setPods((prev) => prev.filter((x) => x.id !== p.id)); }} className="text-rose-600 self-start">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1325 Logistics Operations Dashboard
// ============================================================================
const LogisticsDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [counts, setCounts] = useState({
    shipments: 0,
    inTransit: 0,
    bins: 0,
    receivingIssues: 0,
    dispatches: 0,
    overdueOrders: 0,
    prsPending: 0,
    pods: 0,
    suppliers: 0,
    bolDrafts: 0,
  });
  const [rawBackup, setRawBackup] = useState<unknown[]>([]);

  useEffect(() => {
    dbGetAll<Record<string, unknown>>('business').then((all) => {
      const logItems = all.filter((x) => typeof x.kind === 'string' && x.kind.startsWith('b14_log_'));
      setRawBackup(logItems);
      const shipments = logItems.filter((x): x is LogShipmentRec & Record<string, unknown> => x.kind === 'b14_log_shipment');
      const recvs = logItems.filter((x): x is LogReceivingRec & Record<string, unknown> => x.kind === 'b14_log_recv');
      const orders = logItems.filter((x): x is LogOrderPipelineRec & Record<string, unknown> => x.kind === 'b14_log_order');
      const prs = logItems.filter((x): x is LogPrRec & Record<string, unknown> => x.kind === 'b14_log_pr');
      const today = todayYmd();
      setCounts({
        shipments: shipments.length,
        inTransit: shipments.filter((s) => s.status === 'In Transit' || s.status === 'Dispatched').length,
        bins: logItems.filter((x): x is LogBinRec & Record<string, unknown> => x.kind === 'b14_log_bin').length,
        receivingIssues: recvs.filter((r) => r.damagedQty > 0 || r.receivedQty !== r.expectedQty).length,
        dispatches: logItems.filter((x): x is LogDispatchRec & Record<string, unknown> => x.kind === 'b14_log_disp').length,
        overdueOrders: orders.filter((o) => o.stage !== 'Dispatched' && o.dueDate < today).length,
        prsPending: prs.filter((p) => p.approvalStatus === 'Submitted' || p.approvalStatus === 'Draft').length,
        pods: logItems.filter((x): x is LogPodRec & Record<string, unknown> => x.kind === 'b14_log_pod').length,
        suppliers: logItems.filter((x): x is LogSupplierScoreRec & Record<string, unknown> => x.kind === 'b14_log_score').length,
        bolDrafts: logItems.filter((x): x is LogBolRec & Record<string, unknown> => x.kind === 'b14_log_bol').length,
      });
    });
  }, []);

  const shortcuts: Array<[string, string]> = [
    ['b14-1301-shipment-register', 'Shipment Register (#1301)'],
    ['b14-1305-freight-cost-calculator', 'Freight Cost (#1305)'],
    ['b14-1308-container-load-planner', 'Container Planner (#1308)'],
    ['b14-1309-pallet-loading-planner', 'Pallet Planner (#1309)'],
    ['b14-1310-warehouse-bin-location-manager', 'Warehouse Bins (#1310)'],
    ['b14-1311-warehouse-receiving-register', 'Receiving (#1311)'],
    ['b14-1315-order-fulfilment-tracker', 'Fulfilment (#1315)'],
    ['b14-1317-reorder-point-calculator', 'Reorder Point (#1317)'],
    ['b14-1318-economic-order-quantity-calculator', 'EOQ Calculator (#1318)'],
    ['b14-1322-purchase-requisition-manager', 'Requisitions (#1322)'],
    ['b14-1323-delivery-route-stop-planner', 'Route Stops (#1323)'],
    ['b14-1324-proof-of-delivery-record', 'POD Capture (#1324)'],
  ];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="font-sans text-slate-500">Shipments</div><strong className="text-lg">{counts.shipments}</strong> ({counts.inTransit} active)</div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="font-sans text-slate-500">Warehouse Bins</div><strong className="text-lg">{counts.bins}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="font-sans text-slate-500">Receiving Alerts</div><strong className="text-lg">{counts.receivingIssues}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="font-sans text-slate-500">Overdue Orders</div><strong className="text-lg">{counts.overdueOrders}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="font-sans text-slate-500">POD / Draft BoLs</div><strong className="text-lg">{counts.pods} / {counts.bolDrafts}</strong></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">Supply Chain &amp; Warehouse Shortcuts</h3>
            <button type="button" onClick={() => downloadText(JSON.stringify({exportedAt: new Date().toISOString(), recordCount: rawBackup.length, records: rawBackup}, null, 2), `logistics-backup-${todayYmd()}.json`, 'application/json')} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5"><Download className="w-3.5 h-3.5" /> Export Logistics Backup JSON ({rawBackup.length})</button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {shortcuts.map(([id, label]) => (
              <button key={id} type="button" onClick={() => onOpenTool?.(id)} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-left font-medium hover:bg-slate-50 dark:hover:bg-slate-800">{label}</button>
            ))}
          </div>
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2 text-[11px] text-slate-500">
            <span>Related Commercial &amp; Stock Tools:</span>
            <button type="button" onClick={() => onOpenTool?.('b9-814-inventory-stock-register')} className="text-blue-600 hover:underline">Stock Register (#814)</button>
            <button type="button" onClick={() => onOpenTool?.('b9-804-purchase-order-generator')} className="text-blue-600 hover:underline">Purchase Orders (#804)</button>
            <button type="button" onClick={() => onOpenTool?.('b9-811-supplier-database')} className="text-blue-600 hover:underline">Supplier Directory (#811)</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch14LogisticsPartB(props: ToolComponentProps): React.ReactNode {
  switch (props.tool.componentKey) {
    case 'b14-1314': return <PackingListTool {...props} />;
    case 'b14-1315': return <OrderFulfilmentTool {...props} />;
    case 'b14-1316': return <SupplierLeadTimeTool {...props} />;
    case 'b14-1317': return <ReorderPointTool {...props} />;
    case 'b14-1318': return <EoqTool {...props} />;
    case 'b14-1319': return <StockDemandForecastTool {...props} />;
    case 'b14-1320': return <InventoryTurnoverTool {...props} />;
    case 'b14-1321': return <SupplierScorecardTool {...props} />;
    case 'b14-1322': return <PurchaseRequisitionTool {...props} />;
    case 'b14-1323': return <RouteStopPlannerTool {...props} />;
    case 'b14-1324': return <ProofOfDeliveryTool {...props} />;
    case 'b14-1325': return <LogisticsDashboardTool {...props} />;
    default: return null;
  }
}

export {BarChart3, CheckCircle2, ClipboardList, FileCheck, FileText, MapPin, ShieldAlert, Truck};
