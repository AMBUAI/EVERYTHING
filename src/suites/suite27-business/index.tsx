import React, {useEffect, useRef, useState} from 'react';
import JsBarcode from 'jsbarcode';
import {Printer} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch09BizPartA} from './batch09BizPartA';
import {renderBatch09BizPartB} from './batch09BizPartB';
import {renderBatch10LegalPartA} from './batch10LegalPartA';
import {renderBatch10LegalPartB} from './batch10LegalPartB';
import {renderBatch14LogisticsPartA} from './batch14LogisticsPartA';
import {renderBatch14LogisticsPartB} from './batch14LogisticsPartB';
import {renderBatch14HrPartA} from './batch14HrPartA';
import {renderBatch14HrPartB} from './batch14HrPartB';
import {renderBatch15InsurancePartA} from './batch15InsurancePartA';
import {renderBatch15InsurancePartB} from './batch15InsurancePartB';
import {renderBatch15RetailPartA} from './batch15RetailPartA';
import {renderBatch15RetailPartB} from './batch15RetailPartB';
import {renderBatch15HospitalityPartA} from './batch15HospitalityPartA';
import {renderBatch15HospitalityPartB} from './batch15HospitalityPartB';

const CommercialDocsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [docType, setDocType] = useState('Invoice');
  const [docNum, setDocNum] = useState('INV-2026-001');
  const [client, setClient] = useState('Acme Industries');
  const [taxPct, setTaxPct] = useState('10');
  const [lines, setLines] = useState([{desc: 'Consulting Services', qty: 10, price: 120}]);

  const subtotal = lines.reduce((s, l) => s + l.qty * l.price, 0);
  const tax = subtotal * (Number(taxPct) / 100);
  const total = subtotal + tax;

  const nextDocNum = () => {
    setDocNum((prev) => prev.replace(/(\d+)$/, (m) => String(Number(m) + 1).padStart(m.length, '0')));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 print:hidden">
            <select value={docType} onChange={(e) => setDocType(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {['Invoice', 'Quotation', 'Receipt', 'Purchase Order', 'Delivery Note', 'Expense Claim'].map((t) => <option key={t}>{t}</option>)}
            </select>
            <input value={docNum} onChange={(e) => setDocNum(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={nextDocNum} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 font-medium">Next #</button>
            <input value={client} onChange={(e) => setClient(e.target.value)} placeholder="Client / Claimant Name" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" value={taxPct} onChange={(e) => setTaxPct(e.target.value)} placeholder="Tax %" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>

          <div className="space-y-2">
            {lines.map((l, i) => (
              <div key={i} className="grid grid-cols-12 gap-2">
                <input value={l.desc} onChange={(e) => setLines((p) => p.map((x, idx) => (idx === i ? {...x, desc: e.target.value} : x)))} className="col-span-6 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" value={l.qty} onChange={(e) => setLines((p) => p.map((x, idx) => (idx === i ? {...x, qty: Number(e.target.value)} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" value={l.price} onChange={(e) => setLines((p) => p.map((x, idx) => (idx === i ? {...x, price: Number(e.target.value)} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <div className="col-span-2 flex items-center justify-end font-mono font-bold">${(l.qty * l.price).toFixed(2)}</div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex gap-2 print:hidden">
              <button type="button" onClick={() => setLines((p) => [...p, {desc: 'Item', qty: 1, price: 50}])} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">+ Line</button>
              <button type="button" onClick={() => window.print()} className="px-3 py-1.5 rounded bg-blue-600 text-white inline-flex items-center gap-1"><Printer className="w-3.5 h-3.5" /> Print / PDF</button>
              <button type="button" onClick={() => downloadText(JSON.stringify({docType, docNum, client, lines, subtotal, tax, total}, null, 2), `${docNum}.json`, 'application/json')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export JSON</button>
            </div>
            <div className="font-mono text-right">
              <div>Subtotal: ${subtotal.toFixed(2)} · Tax: ${tax.toFixed(2)}</div>
              <div className="text-base font-bold">Total ({docType}): ${total.toFixed(2)}</div>
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

interface InvItem { id: string; kind: 'inventory'; sku: string; name: string; qty: number; reorderAt: number; }

const InventorySkuTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<InvItem[]>([]);
  const [sku, setSku] = useState('SKU-ELEC-001');
  const [name, setName] = useState('USB-C Hub');
  const [qty, setQty] = useState('24');
  const [reorderAt, setReorderAt] = useState('10');
  const [demandYr, setDemandYr] = useState('1200');
  const [orderCost, setOrderCost] = useState('45');
  const [holdCost, setHoldCost] = useState('6');
  const [maxDaily, setMaxDaily] = useState('8');
  const [avgDaily, setAvgDaily] = useState('4');
  const [leadDays, setLeadDays] = useState('7');
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    dbGetAll<InvItem>('business').then((all) => setItems(all.filter((x) => x.kind === 'inventory')));
  }, []);

  useEffect(() => {
    if (svgRef.current && sku.trim()) {
      try { JsBarcode(svgRef.current, sku.trim(), {format: 'CODE128', height: 42, displayValue: true}); } catch { /* ignore invalid */ }
    }
  }, [sku]);

  const eoq = Number(holdCost) > 0 ? Math.sqrt((2 * Number(demandYr) * Number(orderCost)) / Number(holdCost)) : 0;
  const safetyStock = Math.max(0, (Number(maxDaily) - Number(avgDaily)) * Number(leadDays));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
          <label>SKU<input value={sku} onChange={(e) => setSku(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Item Name<input value={name} onChange={(e) => setName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Qty<input type="number" value={qty} onChange={(e) => setQty(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Reorder Point<input type="number" value={reorderAt} onChange={(e) => setReorderAt(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={async () => { const it: InvItem = {id: `inv_${Date.now()}`, kind: 'inventory', sku, name, qty: Number(qty), reorderAt: Number(reorderAt)}; await dbPut('business', it); setItems((p) => [it, ...p]); }} className="h-9 px-3 rounded bg-blue-600 text-white font-medium">Add Stock</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">EOQ (√2DS/H) &amp; Safety Stock Calculator</h3>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            <label>Annual Demand<input type="number" value={demandYr} onChange={(e) => setDemandYr(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Order Cost ($)<input type="number" value={orderCost} onChange={(e) => setOrderCost(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Holding $/u/yr<input type="number" value={holdCost} onChange={(e) => setHoldCost(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Max Daily<input type="number" value={maxDaily} onChange={(e) => setMaxDaily(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Avg Daily<input type="number" value={avgDaily} onChange={(e) => setAvgDaily(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Lead Days<input type="number" value={leadDays} onChange={(e) => setLeadDays(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">EOQ Optimal Order: <strong>{Math.round(eoq)} units</strong> · Safety Stock: <strong>{Math.round(safetyStock)} units</strong> · Suggested Reorder Point: <strong>{Math.round(Number(avgDaily) * Number(leadDays) + safetyStock)} units</strong></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white p-3 flex justify-center"><svg ref={svgRef} /></div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {items.map((it) => (
            <div key={it.id} className="p-3 flex justify-between items-center font-mono">
              <span><strong>{it.sku}</strong> · {it.name} · Qty: {it.qty} {it.qty <= it.reorderAt ? '(REORDER)' : ''}</span>
              <button type="button" onClick={async () => { await dbDelete('business', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-600 hover:underline">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

interface TimesheetRow {
  day: string;
  start: string;
  end: string;
  breakMin: number;
}

const DEFAULT_TIMESHEET: TimesheetRow[] = [
  {day: 'Mon', start: '09:00', end: '17:30', breakMin: 30},
  {day: 'Tue', start: '09:00', end: '17:30', breakMin: 30},
  {day: 'Wed', start: '09:00', end: '18:00', breakMin: 30},
  {day: 'Thu', start: '09:00', end: '17:30', breakMin: 30},
  {day: 'Fri', start: '09:00', end: '17:00', breakMin: 30},
  {day: 'Sat', start: '', end: '', breakMin: 0},
  {day: 'Sun', start: '', end: '', breakMin: 0},
];

function calcRowHours(row: TimesheetRow): number {
  if (!row.start || !row.end) return 0;
  const [sh, sm] = row.start.split(':').map(Number);
  const [eh, em] = row.end.split(':').map(Number);
  if ([sh, sm, eh, em].some(Number.isNaN)) return 0;
  let mins = eh * 60 + em - (sh * 60 + sm);
  if (mins < 0) mins += 1440;
  return Math.max(0, (mins - (Number(row.breakMin) || 0)) / 60);
}

const BizOpsHrTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [cost, setCost] = useState('45');
  const [sell, setSell] = useState('75');
  const [fixedCost, setFixedCost] = useState('6000');
  const [salesAmt, setSalesAmt] = useState('25000');
  const [commRate, setCommRate] = useState('8');
  const [optH, setOptH] = useState('4');
  const [mostH, setMostH] = useState('8');
  const [pessH, setPessH] = useState('18');
  const [hours, setHours] = useState('42.5');
  const [rate, setRate] = useState('32');
  const [leaveAccrued, setLeaveAccrued] = useState('18');
  const [leaveUsed, setLeaveUsed] = useState('5.5');
  const [miles, setMiles] = useState('142');
  const [mileRate, setMileRate] = useState('0.67');
  const [shiftText, setShiftText] = useState('Mon–Fri: 09:00–17:30 (Alex)\nSat: 10:00–16:00 (Sam)');
  const [timesheet, setTimesheet] = useState<TimesheetRow[]>(DEFAULT_TIMESHEET);

  const profit = Number(sell) - Number(cost);
  const markup = Number(cost) > 0 ? (profit / Number(cost)) * 100 : 0;
  const margin = Number(sell) > 0 ? (profit / Number(sell)) * 100 : 0;
  const breakEvenUnits = profit > 0 ? Math.ceil(Number(fixedCost) / profit) : 0;
  const commission = (Number(salesAmt) * Number(commRate)) / 100;
  const pertExpected = (Number(optH) + 4 * Number(mostH) + Number(pessH)) / 6;
  const pertStd = (Number(pessH) - Number(optH)) / 6;
  const pay = Number(hours) <= 40 ? Number(hours) * Number(rate) : 40 * Number(rate) + (Number(hours) - 40) * Number(rate) * 1.5;
  const mileageTotal = Number(miles) * Number(mileRate);

  const tsDailyHours = timesheet.map(calcRowHours);
  const tsTotalHours = tsDailyHours.reduce((s, h) => s + h, 0);
  const tsRegularHours = Math.min(40, tsTotalHours);
  const tsOvertimeHours = Math.max(0, tsTotalHours - 40);
  const tsGrossPay = tsRegularHours * Number(rate) + tsOvertimeHours * Number(rate) * 1.5;

  const exportTimesheetCsv = () => {
    const csv = [
      'Day,Start,End,BreakMin,NetHours',
      ...timesheet.map((r, i) => `${r.day},${r.start || '-'},${r.end || '-'},${r.breakMin},${tsDailyHours[i].toFixed(2)}`),
      `Total,,,,${tsTotalHours.toFixed(2)}`,
      `Regular (<=40h),,,,${tsRegularHours.toFixed(2)}`,
      `Overtime (>40h),,,,${tsOvertimeHours.toFixed(2)}`,
    ].join('\n');
    downloadText(csv, 'weekly-timesheet.csv', 'text/csv');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Margin, Break-Even &amp; Commission</h3>
            <div className="grid grid-cols-3 gap-1.5">
              <label>Cost ($)<input type="number" value={cost} onChange={(e) => setCost(e.target.value)} className="w-full h-8 px-1.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Price ($)<input type="number" value={sell} onChange={(e) => setSell(e.target.value)} className="w-full h-8 px-1.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Fixed ($)<input type="number" value={fixedCost} onChange={(e) => setFixedCost(e.target.value)} className="w-full h-8 px-1.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono">Markup: <strong>{markup.toFixed(1)}%</strong> · Margin: <strong>{margin.toFixed(1)}%</strong> · Break-even: <strong>{breakEvenUnits} u</strong></div>
            <div className="grid grid-cols-2 gap-1.5">
              <label>Sales ($)<input type="number" value={salesAmt} onChange={(e) => setSalesAmt(e.target.value)} className="w-full h-8 px-1.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Comm (%)<input type="number" value={commRate} onChange={(e) => setCommRate(e.target.value)} className="w-full h-8 px-1.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono">Commission: <strong>${commission.toFixed(2)}</strong></div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">PERT Estimate &amp; Project Cost</h3>
            <div className="grid grid-cols-3 gap-1.5">
              <label>Opt (h)<input type="number" value={optH} onChange={(e) => setOptH(e.target.value)} className="w-full h-8 px-1.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Likely<input type="number" value={mostH} onChange={(e) => setMostH(e.target.value)} className="w-full h-8 px-1.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Pess<input type="number" value={pessH} onChange={(e) => setPessH(e.target.value)} className="w-full h-8 px-1.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono">PERT: <strong>{pertExpected.toFixed(2)}h</strong> ± {pertStd.toFixed(2)}h · Est Cost (@${rate}/h): <strong>${(pertExpected * Number(rate)).toFixed(2)}</strong></div>
            <h4 className="font-bold pt-1">Shift Schedule Planner</h4>
            <textarea value={shiftText} onChange={(e) => setShiftText(e.target.value)} rows={3} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Payroll, Leave Balance &amp; Mileage Claim</h3>
            <div className="grid grid-cols-2 gap-1.5">
              <label>Weekly Hours<input type="number" step="0.5" value={hours} onChange={(e) => setHours(e.target.value)} className="w-full h-8 px-1.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Hourly Rate ($)<input type="number" value={rate} onChange={(e) => setRate(e.target.value)} className="w-full h-8 px-1.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Leave Accrued (d)<input type="number" step="0.5" value={leaveAccrued} onChange={(e) => setLeaveAccrued(e.target.value)} className="w-full h-8 px-1.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Leave Used (d)<input type="number" step="0.5" value={leaveUsed} onChange={(e) => setLeaveUsed(e.target.value)} className="w-full h-8 px-1.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Miles/km<input type="number" value={miles} onChange={(e) => setMiles(e.target.value)} className="w-full h-8 px-1.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Rate ($/mi)<input type="number" step="0.01" value={mileRate} onChange={(e) => setMileRate(e.target.value)} className="w-full h-8 px-1.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-0.5">
              <div>Gross Pay (1.5× OT): <strong>${pay.toFixed(2)}</strong></div>
              <div>Leave Remaining: <strong>{(Number(leaveAccrued) - Number(leaveUsed)).toFixed(1)} days</strong></div>
              <div>Mileage Claim: <strong>${mileageTotal.toFixed(2)}</strong></div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">7-Day Weekly Timesheet Grid (Mon–Sun)</h3>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setHours(tsTotalHours.toFixed(2))} className="px-3 py-1 rounded border border-blue-400 text-blue-600 font-medium">Apply {tsTotalHours.toFixed(2)}h to Payroll</button>
              <button type="button" onClick={exportTimesheetCsv} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 font-medium">Export Timesheet CSV</button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-sans">
                  <th className="py-1.5 pr-2">Day</th>
                  <th className="py-1.5 px-2">Start</th>
                  <th className="py-1.5 px-2">End</th>
                  <th className="py-1.5 px-2">Break (min)</th>
                  <th className="py-1.5 pl-2 text-right">Net Hours</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {timesheet.map((row, idx) => (
                  <tr key={row.day}>
                    <td className="py-1.5 pr-2 font-sans font-semibold">{row.day}</td>
                    <td className="py-1.5 px-2">
                      <input type="time" value={row.start} onChange={(e) => setTimesheet((p) => p.map((x, i) => (i === idx ? {...x, start: e.target.value} : x)))} className="h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    </td>
                    <td className="py-1.5 px-2">
                      <input type="time" value={row.end} onChange={(e) => setTimesheet((p) => p.map((x, i) => (i === idx ? {...x, end: e.target.value} : x)))} className="h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    </td>
                    <td className="py-1.5 px-2">
                      <input type="number" min={0} max={240} value={row.breakMin} onChange={(e) => setTimesheet((p) => p.map((x, i) => (i === idx ? {...x, breakMin: Number(e.target.value)} : x)))} className="w-20 h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    </td>
                    <td className="py-1.5 pl-2 text-right font-bold">{tsDailyHours[idx].toFixed(2)} h</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono flex flex-wrap gap-4">
            <span>Total: <strong>{tsTotalHours.toFixed(2)} h</strong></span>
            <span>Regular (≤40h): <strong>{tsRegularHours.toFixed(2)} h</strong></span>
            <span>Overtime (&gt;40h): <strong>{tsOvertimeHours.toFixed(2)} h</strong></span>
            <span>Timesheet Gross (@${rate}/h): <strong>${tsGrossPay.toFixed(2)}</strong></span>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

interface MeetingRec { id: string; kind: 'meeting'; title: string; notes: string; owner: string; }

const MeetingsCrmTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [recs, setRecs] = useState<MeetingRec[]>([]);
  const [title, setTitle] = useState('');
  const [owner, setOwner] = useState('');
  const [notes, setNotes] = useState('');
  const [bizStart, setBizStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [bizEnd, setBizEnd] = useState(() => new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
  const [seqPrefix, setSeqPrefix] = useState('DOC-2026-');
  const [seqStart, setSeqStart] = useState('1');
  const [seqCount, setSeqCount] = useState('5');

  useEffect(() => {
    dbGetAll<MeetingRec>('business').then((all) => setRecs(all.filter((x) => x.kind === 'meeting')));
  }, []);

  const bizDays = (() => {
    const s = new Date(`${bizStart}T00:00:00Z`), e = new Date(`${bizEnd}T00:00:00Z`);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return 0;
    let c = 0;
    for (let d = new Date(s); d <= e; d.setUTCDate(d.getUTCDate() + 1)) {
      const w = d.getUTCDay();
      if (w !== 0 && w !== 6) c++;
    }
    return c;
  })();

  const seqNumbers = Array.from({length: Math.min(50, Math.max(1, Number(seqCount)))}, (_, i) => `${seqPrefix}${String(Number(seqStart) + i).padStart(4, '0')}`);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Business Days Calculator (Mon–Fri)</h3>
            <div className="flex gap-2 items-center">
              <input type="date" value={bizStart} onChange={(e) => setBizStart(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <span>to</span>
              <input type="date" value={bizEnd} onChange={(e) => setBizEnd(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <strong className="font-mono text-sm">{bizDays} workdays</strong>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Sequential Document Number Batch</h3>
            <div className="flex gap-2">
              <input value={seqPrefix} onChange={(e) => setSeqPrefix(e.target.value)} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="number" value={seqStart} onChange={(e) => setSeqStart(e.target.value)} className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="number" min={1} max={50} value={seqCount} onChange={(e) => setSeqCount(e.target.value)} className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
            <div className="font-mono text-[11px] p-2 rounded bg-slate-50 dark:bg-slate-950">{seqNumbers.join(' · ')}</div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Meeting / Client Follow-up Title" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="Owner / Client Name" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Agenda items, minutes, next actions..." className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex gap-2">
            <button type="button" onClick={async () => { if (!title.trim()) return; const r: MeetingRec = {id: `mtg_${Date.now()}`, kind: 'meeting', title, owner, notes}; await dbPut('business', r); setRecs((p) => [r, ...p]); setTitle(''); setOwner(''); setNotes(''); }} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-medium">Save Minutes</button>
            <button type="button" onClick={() => downloadText(['Title,Owner,Notes', ...recs.map((r) => `"${r.title.replace(/"/g, '""')}","${r.owner.replace(/"/g, '""')}","${r.notes.replace(/"/g, '""')}"`)].join('\n'), 'business-report.csv', 'text/csv')} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {recs.map((r) => (
            <div key={r.id} className="p-3 flex justify-between gap-3">
              <div><div className="font-bold">{r.title} ({r.owner})</div><div className="text-slate-500 mt-0.5">{r.notes}</div></div>
              <button type="button" onClick={async () => { await dbDelete('business', r.id); setRecs((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600 shrink-0">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

export default function Suite27Business(props: ToolComponentProps) {
  const b15InsA = renderBatch15InsurancePartA(props);
  if (b15InsA) return b15InsA;
  const b15InsB = renderBatch15InsurancePartB(props);
  if (b15InsB) return b15InsB;
  const b15RetA = renderBatch15RetailPartA(props);
  if (b15RetA) return b15RetA;
  const b15RetB = renderBatch15RetailPartB(props);
  if (b15RetB) return b15RetB;
  const b15HospA = renderBatch15HospitalityPartA(props);
  if (b15HospA) return b15HospA;
  const b15HospB = renderBatch15HospitalityPartB(props);
  if (b15HospB) return b15HospB;
  const b14LogA = renderBatch14LogisticsPartA(props);
  if (b14LogA) return b14LogA;
  const b14LogB = renderBatch14LogisticsPartB(props);
  if (b14LogB) return b14LogB;
  const b14HrA = renderBatch14HrPartA(props);
  if (b14HrA) return b14HrA;
  const b14HrB = renderBatch14HrPartB(props);
  if (b14HrB) return b14HrB;
  const b10a = renderBatch10LegalPartA(props);
  if (b10a) return b10a;
  const b10b = renderBatch10LegalPartB(props);
  if (b10b) return b10b;
  const b9a = renderBatch09BizPartA(props);
  if (b9a) return b9a;
  const b9b = renderBatch09BizPartB(props);
  if (b9b) return b9b;
  switch (props.tool.componentKey) {
    case 's27-docs': return <CommercialDocsTool {...props} />;
    case 's27-inventory': return <InventorySkuTool {...props} />;
    case 's27-ops': return <BizOpsHrTool {...props} />;
    case 's27-meetings': return <MeetingsCrmTool {...props} />;
    default: return <CommercialDocsTool {...props} />;
  }
}
