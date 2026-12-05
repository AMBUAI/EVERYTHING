import React, {useEffect, useMemo, useState} from 'react';
import {CheckSquare, Download, FileText, Plus, ShoppingBag, Trash2} from 'lucide-react';
import Decimal from 'decimal.js';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {buildCsv, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {B15Notice, listB15Audit, recordB15Audit, type B15AuditEntry} from '../../utils/batch15Shared';
import {generateStructuredPdf} from './batch09BizEngines';
import {calcRetailConversionAndBasket, calcStocktakeVariance, reconcileCashDrawer} from './batch15RetailEngines';
import {RETAIL_DISCLAIMER, type RetailCampaignRec, type RetailReturnRec, type RetailSaleRec, type RetailVariantRec} from './batch15RetailPartA';

// ============================================================================
// #1464 Retail Sales Target Tracker
// ============================================================================
interface TargetRec { id: string; kind: 'b15_ret_target'; periodLabel: string; targetRevenue: number; daysTotal: number; daysElapsed: number; actualRevenue: number; }
const SalesTargetTrackerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [targets, setTargets] = useState<TargetRec[]>([]);
  const [sales, setSales] = useState<RetailSaleRec[]>([]);
  const [periodLabel, setPeriodLabel] = useState('December Store Goal');
  const [targetRevenue, setTargetRevenue] = useState('30000');
  const [daysTotal, setDaysTotal] = useState('31');
  const [daysElapsed, setDaysElapsed] = useState('10');

  const reload = async () => {
    const all = await dbGetAll<TargetRec | RetailSaleRec>('business');
    setTargets(all.filter((x): x is TargetRec => x.kind === 'b15_ret_target'));
    setSales(all.filter((x): x is RetailSaleRec => x.kind === 'b15_ret_sale'));
  };
  useEffect(() => { void reload(); }, []);

  const posRevenue = sales.reduce((s, x) => s.plus(x.grandTotal), new Decimal(0)).toNumber();

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
          <label>Goal Period<input value={periodLabel} onChange={(e) => setPeriodLabel(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Target Revenue<input type="number" value={targetRevenue} onChange={(e) => setTargetRevenue(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Total Days<input type="number" min={1} value={daysTotal} onChange={(e) => setDaysTotal(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Elapsed Days<input type="number" min={1} value={daysElapsed} onChange={(e) => setDaysElapsed(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={async () => { await dbPut('business', {id: makeB14Id('rtgt'), kind: 'b15_ret_target', periodLabel, targetRevenue: Math.max(1, Number(targetRevenue) || 1), daysTotal: Math.max(1, Number(daysTotal) || 30), daysElapsed: Math.max(1, Number(daysElapsed) || 1), actualRevenue: posRevenue}); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Save Target (Sync POS)</button>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {targets.map((t) => {
            const pct = Math.min(100, (t.actualRevenue / t.targetRevenue) * 100);
            const remDays = Math.max(1, t.daysTotal - t.daysElapsed);
            const reqPerDay = Math.max(0, t.targetRevenue - t.actualRevenue) / remDays;
            return (
              <div key={t.id} className="p-3 space-y-1.5">
                <div className="flex justify-between items-center">
                  <strong>{t.periodLabel}</strong>
                  <div className="flex items-center gap-3 font-mono">
                    <span>{t.actualRevenue.toFixed(2)} / {t.targetRevenue.toFixed(2)} ({pct.toFixed(1)}%) · Needed: {reqPerDay.toFixed(2)}/day</span>
                    <button type="button" onClick={async () => { await dbDelete('business', t.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </div>
                <div className="w-full h-2 rounded bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-blue-600" style={{width: `${pct}%`}} /></div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1465 Retail Daily Closing Worksheet & #1466 Cash Drawer Reconciliation Tool
// ============================================================================
const DailyClosingAndCashDrawerTool: React.FC<ToolComponentProps & {mode: 'closing' | 'drawer'}> = ({tool, onBack, onSelectSuite, mode}) => {
  const [denoms, setDenoms] = useState([
    {label: '$100 Notes', value: 100, count: 2},
    {label: '$50 Notes', value: 50, count: 4},
    {label: '$20 Notes', value: 20, count: 8},
    {label: '$10 Notes', value: 10, count: 5},
    {label: '$5 Notes', value: 5, count: 6},
    {label: '$1 Coins/Notes', value: 1, count: 15},
  ]);
  const [openingFloat, setOpeningFloat] = useState('200');
  const [cashSales, setCashSales] = useState('455');
  const [cardSales, setCardSales] = useState('1280');
  const [cashRefunds, setCashRefunds] = useState('25');
  const [paidOuts, setPaidOuts] = useState('0');
  const [managerName, setManagerName] = useState('Store Supervisor');

  const drawerRes = useMemo(() => reconcileCashDrawer(denoms, Number(openingFloat) || 0, Number(cashSales) || 0, Number(cashRefunds) || 0, Number(paidOuts) || 0), [denoms, openingFloat, cashSales, cashRefunds, paidOuts]);
  const netDaySales = new Decimal(Number(cashSales) || 0).plus(Number(cardSales) || 0).sub(Number(cashRefunds) || 0).toDecimalPlaces(2).toNumber();

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <label>Opening Float<input type="number" step="0.01" value={openingFloat} onChange={(e) => setOpeningFloat(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Cash Sales<input type="number" step="0.01" value={cashSales} onChange={(e) => setCashSales(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            {mode === 'closing' && <label>Card / Non-Cash Sales<input type="number" step="0.01" value={cardSales} onChange={(e) => setCardSales(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>}
            <label>Cash Refunds<input type="number" step="0.01" value={cashRefunds} onChange={(e) => setCashRefunds(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Petty Cash Paid Out<input type="number" step="0.01" value={paidOuts} onChange={(e) => setPaidOuts(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            {denoms.map((d, idx) => (
              <label key={d.label}>{d.label}<input type="number" min={0} value={d.count} onChange={(e) => setDenoms((p) => p.map((x, i) => (i === idx ? {...x, count: Math.max(0, Number(e.target.value) || 0)} : x)))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            ))}
          </div>
          <div className={`p-3 rounded-lg font-mono border ${drawerRes.status === 'Balanced' ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300' : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300'}`}>
            Counted Till: <strong>{drawerRes.countedCash.toFixed(2)}</strong> · Expected Cash: <strong>{drawerRes.expectedCash.toFixed(2)}</strong> · Variance: <strong>{drawerRes.variance.toFixed(2)} ({drawerRes.status})</strong>
            {mode === 'closing' && ` · Total Store Net Sales: ${netDaySales.toFixed(2)}`}
          </div>
          <div className="flex flex-wrap justify-between items-center gap-2">
            <input value={managerName} onChange={(e) => setManagerName(e.target.value)} placeholder="Closing Sign-off" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => { const bytes = await generateStructuredPdf(mode === 'closing' ? 'Retail Daily Closing Z-Sheet' : 'Cash Drawer Reconciliation', `Date: ${todayYmd()} · Sign-off: ${managerName}`, [{heading: 'Totals', lines: [`Counted Till: ${drawerRes.countedCash.toFixed(2)}`, `Expected Till: ${drawerRes.expectedCash.toFixed(2)}`, `Variance: ${drawerRes.variance.toFixed(2)} (${drawerRes.status})`, `Net Day Sales: ${netDaySales.toFixed(2)}`]}]); downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `${mode}-sheet.pdf`); }} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> Export PDF</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1467 Shift Handover, #1468 Store Opening Checklist, #1469 Closing Checklist
// ============================================================================
interface ShiftHandoverRec { id: string; kind: 'b15_ret_shift'; date: string; outgoing: string; incoming: string; floatVerified: number; notes: string; }
interface StoreCheckRec { id: string; kind: 'b15_ret_open' | 'b15_ret_close'; task: string; done: boolean; signedBy: string; date: string; }
const HandoverAndChecklistsTool: React.FC<ToolComponentProps & {mode: 'shift' | 'open' | 'close'}> = ({tool, onBack, onSelectSuite, mode}) => {
  const [handovers, setHandovers] = useState<ShiftHandoverRec[]>([]);
  const [checks, setChecks] = useState<StoreCheckRec[]>([]);
  const [outgoing, setOutgoing] = useState('');
  const [incoming, setIncoming] = useState('');
  const [floatAmt, setFloatAmt] = useState('200');
  const [notes, setNotes] = useState('');
  const [taskInput, setTaskInput] = useState('');
  const [signedBy, setSignedBy] = useState('Duty Manager');

  const checkKind = mode === 'open' ? 'b15_ret_open' : 'b15_ret_close';
  const reload = async () => {
    const all = await dbGetAll<ShiftHandoverRec | StoreCheckRec>('business');
    setHandovers(all.filter((x): x is ShiftHandoverRec => x.kind === 'b15_ret_shift'));
    setChecks(all.filter((x): x is StoreCheckRec => x.kind === checkKind));
  };
  useEffect(() => { void reload(); }, [checkKind]);

  const loadDefaults = async () => {
    const list = mode === 'open'
      ? ['Unlock main shutters & disarm alarm', 'Count register opening float ($200)', 'Verify POS terminal paper roll', 'Turn on display lighting & signage', 'Inspect emergency exit clearance']
      : ['Close all open POS carts/holds', 'Count cash drawer & safe drop', 'Run card terminal end-of-day batch note', 'Sweep sales floor & restock key shelves', 'Lock entrances & set alarm'];
    for (const t of list) {
      await dbPut('business', {id: makeB14Id('chk'), kind: checkKind, task: t, done: false, signedBy, date: todayYmd()});
    }
    await reload();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        {mode === 'shift' ? (
          <>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
              <label>Outgoing Cashier *<input value={outgoing} onChange={(e) => setOutgoing(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <label>Incoming Cashier *<input value={incoming} onChange={(e) => setIncoming(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <label>Verified Float<input type="number" value={floatAmt} onChange={(e) => setFloatAmt(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Open Holds / Issues<input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <button type="button" onClick={async () => { if (!outgoing.trim() || !incoming.trim()) return; await dbPut('business', {id: makeB14Id('shft'), kind: 'b15_ret_shift', date: todayYmd(), outgoing, incoming, floatVerified: Number(floatAmt) || 0, notes}); setOutgoing(''); setIncoming(''); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Log Handover</button>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              {handovers.map((h) => (
                <div key={h.id} className="p-3 flex justify-between">
                  <span>{h.date} · <strong>{h.outgoing} → {h.incoming}</strong> · Float: {h.floatVerified.toFixed(2)} {h.notes && `· ${h.notes}`}</span>
                  <button type="button" onClick={async () => { await dbDelete('business', h.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              {checks.length === 0 && <button type="button" onClick={loadDefaults} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-medium">Load Standard {mode === 'open' ? 'Opening' : 'Closing'} SOP</button>}
              <input value={taskInput} onChange={(e) => setTaskInput(e.target.value)} placeholder="Add checklist step..." className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input value={signedBy} onChange={(e) => setSignedBy(e.target.value)} placeholder="Staff sign-off" className="w-36 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button type="button" onClick={async () => { if (!taskInput.trim()) return; await dbPut('business', {id: makeB14Id('chk'), kind: checkKind, task: taskInput.trim(), done: false, signedBy, date: todayYmd()}); setTaskInput(''); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add</button>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {checks.map((c) => (
                <div key={c.id} className="py-2 flex justify-between items-center">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={c.done} onChange={async () => { await dbPut('business', {...c, done: !c.done}); await reload(); }} />
                    <span className={c.done ? 'line-through text-slate-400' : ''}>{c.task}</span>
                  </label>
                  <button type="button" onClick={async () => { await dbDelete('business', c.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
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
// #1470 Footfall Counter, #1471 Conversion Rate, #1472 Basket Size Analyser
// ============================================================================
interface FootfallRec { id: string; kind: 'b15_ret_foot'; date: string; hourLabel: string; count: number; }
const FootfallConversionBasketTool: React.FC<ToolComponentProps & {tab: 'footfall' | 'conversion' | 'basket'}> = ({tool, onBack, onSelectSuite, tab}) => {
  const [logs, setLogs] = useState<FootfallRec[]>([]);
  const [liveCount, setLiveCount] = useState(0);
  const [revenue, setRevenue] = useState('2450');
  const [transactions, setTransactions] = useState('54');
  const [unitsSold, setUnitsSold] = useState('128');
  const [footfall, setFootfall] = useState('180');

  const reload = async () => {
    const all = await dbGetAll<FootfallRec | RetailSaleRec>('business');
    const fl = all.filter((x): x is FootfallRec => x.kind === 'b15_ret_foot');
    setLogs(fl);
    const s = all.filter((x): x is RetailSaleRec => x.kind === 'b15_ret_sale');
    if (s.length > 0 && fl.length > 0) {
      setTransactions(String(s.length));
      setRevenue(s.reduce((acc, row) => acc + row.grandTotal, 0).toFixed(2));
      setUnitsSold(String(s.reduce((acc, row) => acc + row.lines.reduce((u, ln) => u + ln.qty, 0), 0)));
      setFootfall(String(fl.reduce((acc, row) => acc + row.count, 0)));
    }
  };
  useEffect(() => { void reload(); }, []);

  const kpi = calcRetailConversionAndBasket({revenue: Number(revenue) || 0, transactions: Number(transactions) || 0, unitsSold: Number(unitsSold) || 0, footfall: Number(footfall) || 0});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice text="Manual store visitor tallies only — does not connect to door sensors, people-counting cameras, or external analytics trackers." />
        {tab === 'footfall' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="text-3xl font-black font-mono">{liveCount}</div>
              <button type="button" onClick={() => setLiveCount((c) => c + 1)} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">+1 Visitor</button>
              <button type="button" onClick={() => setLiveCount((c) => Math.max(0, c - 1))} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">-1</button>
              <button type="button" onClick={async () => { await dbPut('business', {id: makeB14Id('foot'), kind: 'b15_ret_foot', date: todayYmd(), hourLabel: `${new Date().getHours()}:00`, count: liveCount}); setLiveCount(0); await reload(); }} className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold">Save Session Count</button>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {logs.map((l) => (
                <div key={l.id} className="py-2 flex justify-between font-mono">
                  <span>{l.date} ({l.hourLabel}) · <strong>{l.count} visitors</strong></span>
                  <button type="button" onClick={async () => { await dbDelete('business', l.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <label>Total Revenue<input type="number" step="0.01" value={revenue} onChange={(e) => setRevenue(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Transactions<input type="number" value={transactions} onChange={(e) => setTransactions(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Units Sold<input type="number" value={unitsSold} onChange={(e) => setUnitsSold(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Visitor Footfall<input type="number" value={footfall} onChange={(e) => setFootfall(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200">Conversion Rate: <div className="text-lg font-bold">{kpi.conversionPct}%</div></div>
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200">ATV (Avg Ticket): <div className="text-lg font-bold">{kpi.atv.toFixed(2)}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">UPT (Units/Basket): <div className="text-lg font-bold">{kpi.upt.toFixed(2)}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Sales / Visitor: <div className="text-lg font-bold">{kpi.salesPerVisitor.toFixed(2)}</div></div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1473 Retail Stocktake Worksheet (Strict Non-Destructive Variance Diff)
// ============================================================================
const StocktakeWorksheetTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [variants, setVariants] = useState<RetailVariantRec[]>([]);
  const [countedMap, setCountedMap] = useState<Record<string, number>>({});

  useEffect(() => {
    dbGetAll<RetailVariantRec>('business').then((all) => {
      const vars = all.filter((x) => x.kind === 'b15_ret_var');
      setVariants(vars);
      const init: Record<string, number> = {};
      vars.forEach((v) => { init[v.id] = v.stockQty; });
      setCountedMap(init);
    });
  }, []);

  const result = useMemo(() => calcStocktakeVariance(variants.map((v) => ({
    sku: v.variantSku,
    name: `${v.baseProduct} (${v.label})`,
    unitCost: v.costPrice,
    expectedQty: v.stockQty,
    countedQty: countedMap[v.id] ?? v.stockQty,
  }))), [variants, countedMap]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice text="Non-destructive count sheet: calculates unit and shrinkage variances without automatically overwriting inventory stock records (#814 / #1451)." />
        <div className="flex flex-wrap justify-between items-center gap-2 font-mono p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <span>Items: {result.rows.length} · Value Variance: <strong className={result.totalValueVariance < 0 ? 'text-rose-600' : 'text-emerald-600'}>{result.totalValueVariance.toFixed(2)}</strong> · Shrinkage: <strong>{result.shrinkagePct}%</strong></span>
          <button type="button" onClick={() => downloadText(buildCsv(['SKU', 'Name', 'Expected', 'Counted', 'Unit Variance', 'Value Variance'], result.rows.map((r) => [r.sku, r.name, r.expectedQty, r.countedQty, r.unitVariance, r.valueVariance])), 'stocktake-variance.csv', 'text/csv')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Export CSV</button>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {variants.length === 0 ? <p className="p-4 text-slate-500">Create variants in #1451 Retail Product Variant Manager to populate your physical count sheet.</p> : variants.map((v, i) => {
            const row = result.rows[i];
            return (
              <div key={v.id} className="p-3 flex flex-wrap justify-between items-center gap-2 font-mono">
                <span><strong>{v.variantSku}</strong> · {v.baseProduct} (Sys: {v.stockQty})</span>
                <div className="flex items-center gap-3">
                  <label>Counted: <input type="number" min={0} value={countedMap[v.id] ?? v.stockQty} onChange={(e) => setCountedMap((p) => ({...p, [v.id]: Math.max(0, Number(e.target.value) || 0)}))} className="w-16 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                  <strong className={row.unitVariance < 0 ? 'text-rose-600' : row.unitVariance > 0 ? 'text-emerald-600' : 'text-slate-500'}>Var: {row.unitVariance} ({row.valueVariance.toFixed(2)})</strong>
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
// #1474 Retail Store Performance Comparison
// ============================================================================
interface StoreBenchRec { id: string; kind: 'b15_ret_bench'; label: string; revenue: number; sqm: number; staffHours: number; marginPct: number; }
const StoreComparisonTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<StoreBenchRec[]>([]);
  const [label, setLabel] = useState('Flagship Store');
  const [revenue, setRevenue] = useState('45000');
  const [sqm, setSqm] = useState('120');
  const [staffHours, setStaffHours] = useState('320');
  const [marginPct, setMarginPct] = useState('48');

  const reload = async () => {
    const all = await dbGetAll<StoreBenchRec>('business');
    setRows(all.filter((x) => x.kind === 'b15_ret_bench'));
  };
  useEffect(() => { void reload(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>Store / Period<input value={label} onChange={(e) => setLabel(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Revenue<input type="number" value={revenue} onChange={(e) => setRevenue(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Floor m²<input type="number" min={1} value={sqm} onChange={(e) => setSqm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Staff Hours<input type="number" min={1} value={staffHours} onChange={(e) => setStaffHours(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Margin %<input type="number" value={marginPct} onChange={(e) => setMarginPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={async () => { if (!label.trim()) return; await dbPut('business', {id: makeB14Id('rben'), kind: 'b15_ret_bench', label: label.trim(), revenue: Number(revenue) || 0, sqm: Math.max(1, Number(sqm) || 1), staffHours: Math.max(1, Number(staffHours) || 1), marginPct: Number(marginPct) || 0}); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Store</button>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono">
          {rows.map((r) => (
            <div key={r.id} className="p-3 flex justify-between items-center">
              <span><strong>{r.label}</strong> · Rev: {r.revenue.toFixed(0)} · Rev/m²: <strong>{(r.revenue / r.sqm).toFixed(2)}</strong> · Rev/StaffHr: <strong>{(r.revenue / r.staffHours).toFixed(2)}</strong> · Margin: {r.marginPct}%</span>
              <button type="button" onClick={async () => { await dbDelete('business', r.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1475 Retail Operations Dashboard
// ============================================================================
const RetailDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [variants, setVariants] = useState<RetailVariantRec[]>([]);
  const [sales, setSales] = useState<RetailSaleRec[]>([]);
  const [returns, setReturns] = useState<RetailReturnRec[]>([]);
  const [campaigns, setCampaigns] = useState<RetailCampaignRec[]>([]);
  const [audit, setAudit] = useState<B15AuditEntry[]>([]);

  useEffect(() => {
    dbGetAll<RetailVariantRec | RetailSaleRec | RetailReturnRec | RetailCampaignRec>('business').then((all) => {
      setVariants(all.filter((x): x is RetailVariantRec => x.kind === 'b15_ret_var'));
      setSales(all.filter((x): x is RetailSaleRec => x.kind === 'b15_ret_sale'));
      setReturns(all.filter((x): x is RetailReturnRec => x.kind === 'b15_ret_return'));
      setCampaigns(all.filter((x): x is RetailCampaignRec => x.kind === 'b15_ret_camp'));
    });
    listB15Audit('business', 'retail').then(setAudit);
  }, []);

  const grossRev = sales.reduce((s, x) => s.plus(x.grandTotal), new Decimal(0)).toFixed(2);
  const returnVal = returns.reduce((s, x) => s.plus(x.refundAmount), new Decimal(0)).toFixed(2);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice text={RETAIL_DISCLAIMER} />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">POS Sales Recorded</div><div className="text-lg font-bold text-emerald-600">{grossRev} ({sales.length})</div></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Returns Logged</div><div className="text-lg font-bold text-amber-600">{returnVal} ({returns.length})</div></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Active Variants</div><div className="text-lg font-bold">{variants.length}</div></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Scheduled Campaigns</div><div className="text-lg font-bold text-blue-600">{campaigns.length}</div></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex justify-between items-center">
          <span className="font-bold flex items-center gap-1.5"><ShoppingBag className="w-4 h-4 text-blue-600" /> Retail Suite JSON Export</span>
          <button type="button" onClick={() => downloadText(JSON.stringify({exportedAt: new Date().toISOString(), variants, sales, returns, campaigns}, null, 2), 'retail-ops-backup.json', 'application/json')} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Backup JSON</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
          <h4 className="font-bold">Retail Audit Trail ({audit.length})</h4>
          {audit.slice(0, 8).map((a) => <div key={a.id} className="font-mono text-[11px] text-slate-500">[{a.timestamp.slice(0, 16)}] {a.action.toUpperCase()} · {a.summary}</div>)}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch15RetailPartB(props: ToolComponentProps): React.ReactNode {
  switch (props.tool.componentKey) {
    case 'b15-1464': return <SalesTargetTrackerTool {...props} />;
    case 'b15-1465': return <DailyClosingAndCashDrawerTool {...props} mode="closing" />;
    case 'b15-1466': return <DailyClosingAndCashDrawerTool {...props} mode="drawer" />;
    case 'b15-1467': return <HandoverAndChecklistsTool {...props} mode="shift" />;
    case 'b15-1468': return <HandoverAndChecklistsTool {...props} mode="open" />;
    case 'b15-1469': return <HandoverAndChecklistsTool {...props} mode="close" />;
    case 'b15-1470': return <FootfallConversionBasketTool {...props} tab="footfall" />;
    case 'b15-1471': return <FootfallConversionBasketTool {...props} tab="conversion" />;
    case 'b15-1472': return <FootfallConversionBasketTool {...props} tab="basket" />;
    case 'b15-1473': return <StocktakeWorksheetTool {...props} />;
    case 'b15-1474': return <StoreComparisonTool {...props} />;
    case 'b15-1475': return <RetailDashboardTool {...props} />;
    default: return null;
  }
}
