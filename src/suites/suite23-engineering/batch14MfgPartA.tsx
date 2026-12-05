import React, {useEffect, useMemo, useState} from 'react';
import {AlertTriangle, CheckCircle2, ClipboardCheck, Download, Plus, Trash2, Wrench} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {buildCsv, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {
  calculateOee,
  calculateProductionCapacity,
  calculateProductionWaste,
  calculateYieldFpyRty,
  detectMachineScheduleOverlaps,
  explodeBomRequirements,
  type BomLineItem,
  type MachineScheduleJob,
} from './batch14MfgEngines';

export interface MfgOrderRec {
  id: string;
  kind: 'b14_mfg_order';
  orderNo: string;
  productName: string;
  plannedQty: number;
  inProgressQty: number;
  completedQty: number;
  dueDate: string;
  priority: 'Low' | 'Normal' | 'High' | 'Urgent';
  status: 'Planned' | 'In Progress' | 'Paused' | 'Completed';
}

export interface MfgScheduleRec extends MachineScheduleJob {
  kind: 'b14_mfg_sched';
  operator: string;
}

export interface MfgOutputRec {
  id: string;
  kind: 'b14_mfg_output';
  dateYmd: string;
  shift: string;
  lineOrMachine: string;
  targetQty: number;
  actualQty: number;
}

export interface MfgDowntimeRec {
  id: string;
  kind: 'b14_mfg_down';
  dateYmd: string;
  machine: string;
  category: 'Planned' | 'Unplanned';
  durationMin: number;
  reason: string;
}

export interface MfgMaintTaskRec {
  id: string;
  kind: 'b14_mfg_pm';
  machine: string;
  taskName: string;
  triggerType: 'Calendar Days' | 'Operating Hours' | 'Production Cycles';
  intervalVal: number;
  currentReading: number;
  nextDueReadingOrDate: string;
  completedCount: number;
}

export interface MfgServiceRec {
  id: string;
  kind: 'b14_mfg_service';
  machine: string;
  serviceDate: string;
  technician: string;
  partsUsed: string;
  downtimeHrs: number;
  notes: string;
}

export interface MfgBomRec {
  id: string;
  kind: 'b14_mfg_bom';
  productName: string;
  lines: BomLineItem[];
}

// ============================================================================
// #1326 Production Order Manager
// ============================================================================
const ProductionOrderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [orders, setOrders] = useState<MfgOrderRec[]>([]);
  const [orderNo, setOrderNo] = useState('WO-2026-001');
  const [productName, setProductName] = useState('');
  const [plannedQty, setPlannedQty] = useState('100');
  const [dueDate, setDueDate] = useState(todayYmd());
  const [priority, setPriority] = useState<MfgOrderRec['priority']>('Normal');
  const [query, setQuery] = useState('');

  useEffect(() => {
    dbGetAll<MfgOrderRec>('business').then((all) => setOrders(all.filter((x) => x.kind === 'b14_mfg_order').reverse()));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => !q || [o.orderNo, o.productName, o.status, o.priority].some((v) => v.toLowerCase().includes(q)));
  }, [orders, query]);

  const addOrder = async () => {
    if (!orderNo.trim() || !productName.trim()) {
      showToast('Enter work order # and product name.', 'error');
      return;
    }
    const rec: MfgOrderRec = {
      id: makeB14Id('wo'),
      kind: 'b14_mfg_order',
      orderNo: orderNo.trim(),
      productName: productName.trim(),
      plannedQty: Math.max(1, Number(plannedQty) || 1),
      inProgressQty: 0,
      completedQty: 0,
      dueDate,
      priority,
      status: 'Planned',
    };
    await dbPut('business', rec);
    setOrders((p) => [rec, ...p]);
    setOrderNo((prev) => prev.replace(/(\d+)$/, (m) => String(Number(m) + 1).padStart(m.length, '0')));
    setProductName('');
    showToast('Production order created.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
          <label>Order # *<input value={orderNo} onChange={(e) => setOrderNo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="col-span-2">Product / Part *<input value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="CNC Aluminum Housing" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Planned Qty<input type="number" min={1} value={plannedQty} onChange={(e) => setPlannedQty(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Due Date<input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={addOrder} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center justify-center gap-1"><Plus className="w-3.5 h-3.5" /> Add WO</button>
        </div>

        <div className="flex flex-wrap gap-2">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search work orders..." className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <select value={priority} onChange={(e) => setPriority(e.target.value as MfgOrderRec['priority'])} className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            {['Low', 'Normal', 'High', 'Urgent'].map((p) => <option key={p} value={p}>New Priority: {p}</option>)}
          </select>
          <button type="button" onClick={() => downloadText(buildCsv(['OrderNo', 'Product', 'Planned', 'Completed', 'DueDate', 'Priority', 'Status'], filtered.map((o) => [o.orderNo, o.productName, o.plannedQty, o.completedQty, o.dueDate, o.priority, o.status])), 'production-orders.csv', 'text/csv')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Export CSV</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {filtered.length === 0 ? <div className="p-6 text-center text-slate-500">No production orders created yet.</div> : filtered.map((o) => (
            <div key={o.id} className="p-3.5 flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className="font-semibold"><span className="font-mono text-blue-600 dark:text-blue-400">{o.orderNo}</span> · {o.productName} <span className="font-mono text-slate-500">({o.completedQty}/{o.plannedQty})</span></div>
                <div className="text-slate-500 font-mono">Due {o.dueDate} · Priority: {o.priority}</div>
              </div>
              <div className="flex items-center gap-2">
                <input type="number" min={0} max={o.plannedQty} value={o.completedQty} onChange={async (e) => { const c = Math.max(0, Number(e.target.value) || 0); const up = {...o, completedQty: c, status: c >= o.plannedQty ? 'Completed' as const : o.status}; await dbPut('business', up); setOrders((p) => p.map((x) => (x.id === o.id ? up : x))); }} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" title="Completed qty" />
                <select value={o.status} onChange={async (e) => { const up = {...o, status: e.target.value as MfgOrderRec['status']}; await dbPut('business', up); setOrders((p) => p.map((x) => (x.id === o.id ? up : x))); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {['Planned', 'In Progress', 'Paused', 'Completed'].map((s) => <option key={s}>{s}</option>)}
                </select>
                <button type="button" onClick={async () => { await dbDelete('business', o.id); setOrders((p) => p.filter((x) => x.id !== o.id)); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1327 Production Schedule Planner
// ============================================================================
const ProductionScheduleTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [jobs, setJobs] = useState<MfgScheduleRec[]>([]);
  const [jobName, setJobName] = useState('');
  const [machine, setMachine] = useState('CNC-Mill-01');
  const [shiftDate, setShiftDate] = useState(todayYmd());
  const [startHm, setStartHm] = useState('08:00');
  const [endHm, setEndHm] = useState('12:00');
  const [operator, setOperator] = useState('');

  useEffect(() => {
    dbGetAll<MfgScheduleRec>('business').then((all) => setJobs(all.filter((x) => x.kind === 'b14_mfg_sched')));
  }, []);

  const conflicts = useMemo(() => detectMachineScheduleOverlaps(jobs), [jobs]);

  const addJob = async () => {
    if (!jobName.trim() || !machine.trim()) {
      showToast('Enter job name and machine.', 'error');
      return;
    }
    if (endHm <= startHm) {
      showToast('Finish time must be after start time.', 'error');
      return;
    }
    const rec: MfgScheduleRec = {
      id: makeB14Id('sch'),
      kind: 'b14_mfg_sched',
      jobName: jobName.trim(),
      machine: machine.trim(),
      shiftDate,
      startHm,
      endHm,
      operator: operator.trim() || 'Shop Team',
    };
    await dbPut('business', rec);
    setJobs((p) => [...p, rec]);
    setJobName('');
    showToast('Job scheduled.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
          <label>Job / WO *<input value={jobName} onChange={(e) => setJobName(e.target.value)} placeholder="Bracket Batch #4" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Machine *<input value={machine} onChange={(e) => setMachine(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Date<input type="date" value={shiftDate} onChange={(e) => setShiftDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Start<input type="time" value={startHm} onChange={(e) => setStartHm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Finish<input type="time" value={endHm} onChange={(e) => setEndHm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={addJob} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Schedule Job</button>
        </div>

        {conflicts.length > 0 && (
          <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3 space-y-1 text-rose-800 dark:text-rose-200">
            <div className="font-bold flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" /> Machine Schedule Overlap Detected ({conflicts.length})</div>
            {conflicts.map((c, i) => <div key={i}>{c.message}</div>)}
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm">Machine Timeline View (00:00 – 24:00)</h3>
          {jobs.length === 0 ? <div className="text-slate-500 py-4 text-center">No scheduled jobs yet.</div> : jobs.map((j) => {
            const [sh, sm] = j.startHm.split(':').map(Number);
            const [eh, em] = j.endHm.split(':').map(Number);
            const leftPct = ((sh * 60 + sm) / 1440) * 100;
            const widthPct = Math.max(2, (((eh * 60 + em) - (sh * 60 + sm)) / 1440) * 100);
            const hasConflict = conflicts.some((c) => c.jobAId === j.id || c.jobBId === j.id);
            return (
              <div key={j.id} className="space-y-1 border-b border-slate-100 dark:border-slate-800 pb-2">
                <div className="flex justify-between items-center">
                  <span><strong className="font-mono">{j.machine}</strong> · {j.shiftDate} · {j.jobName} ({j.startHm}–{j.endHm})</span>
                  <button type="button" onClick={async () => { await dbDelete('business', j.id); setJobs((p) => p.filter((x) => x.id !== j.id)); }} className="text-rose-600">Delete</button>
                </div>
                <div className="relative h-4 rounded bg-slate-100 dark:bg-slate-950 overflow-hidden">
                  <div className={`absolute top-0 bottom-0 rounded ${hasConflict ? 'bg-rose-500' : 'bg-blue-600'}`} style={{left: `${leftPct}%`, width: `${widthPct}%`}} />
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
// #1328 Production Capacity Calculator
// ============================================================================
const ProductionCapacityTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [machines, setMachines] = useState('4');
  const [shifts, setShifts] = useState('2');
  const [hoursPerShift, setHoursPerShift] = useState('8');
  const [downtimeMin, setDowntimeMin] = useState('30');
  const [unitsPerHr, setUnitsPerHr] = useState('45');
  const [effPct, setEffPct] = useState('88');

  const res = useMemo(
    () =>
      calculateProductionCapacity({
        machines: Number(machines),
        shiftsPerDay: Number(shifts),
        hoursPerShift: Number(hoursPerShift),
        plannedDowntimeMinPerShift: Number(downtimeMin),
        unitsPerMachineHour: Number(unitsPerHr),
        efficiencyPct: Number(effPct),
      }),
    [machines, shifts, hoursPerShift, downtimeMin, unitsPerHr, effPct]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
          <label>Machines / Lines<input type="number" min={1} value={machines} onChange={(e) => setMachines(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Shifts / Day<input type="number" min={1} value={shifts} onChange={(e) => setShifts(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Hours / Shift<input type="number" min={0.5} step="0.5" value={hoursPerShift} onChange={(e) => setHoursPerShift(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Planned Changeover/PM (min/shift)<input type="number" min={0} value={downtimeMin} onChange={(e) => setDowntimeMin(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Rated Output (units/hr/machine)<input type="number" min={0} value={unitsPerHr} onChange={(e) => setUnitsPerHr(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Efficiency Factor (%)<input type="number" min={1} max={150} value={effPct} onChange={(e) => setEffPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Theoretical Machine Hrs/Day: <strong>{res.theoreticalHoursPerDay} h</strong></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Net Operating Hrs/Day: <strong>{res.netOperatingHoursPerDay} h</strong></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Theoretical Max Output: <strong>{res.theoreticalUnitsPerDay.toLocaleString()} u/day</strong></div>
            <div className="p-3 rounded bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">Adjusted Effective Capacity: <strong className="text-base">{res.adjustedUnitsPerDay.toLocaleString()} u/day</strong></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1329 Production Output Tracker
// ============================================================================
const ProductionOutputTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [rows, setRows] = useState<MfgOutputRec[]>([]);
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [shift, setShift] = useState('Shift A');
  const [lineOrMachine, setLineOrMachine] = useState('Line 1');
  const [targetQty, setTargetQty] = useState('250');
  const [actualQty, setActualQty] = useState('238');

  useEffect(() => {
    dbGetAll<MfgOutputRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b14_mfg_output').reverse()));
  }, []);

  const addOutput = async () => {
    const rec: MfgOutputRec = {
      id: makeB14Id('out'),
      kind: 'b14_mfg_output',
      dateYmd,
      shift: shift.trim() || 'Shift A',
      lineOrMachine: lineOrMachine.trim() || 'Line 1',
      targetQty: Math.max(0, Number(targetQty) || 0),
      actualQty: Math.max(0, Number(actualQty) || 0),
    };
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    showToast('Shift output logged.', 'success');
  };

  const recent = rows.slice(0, 12).reverse();
  const maxQ = Math.max(1, ...recent.map((r) => Math.max(r.targetQty, r.actualQty)));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
          <label>Date<input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Shift<input value={shift} onChange={(e) => setShift(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Line / Machine<input value={lineOrMachine} onChange={(e) => setLineOrMachine(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Target Qty<input type="number" min={0} value={targetQty} onChange={(e) => setTargetQty(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Actual Qty<input type="number" min={0} value={actualQty} onChange={(e) => setActualQty(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={addOutput} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Log Output</button>
        </div>

        {recent.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="font-bold text-sm mb-2">Recent Output vs Target</div>
            <svg viewBox="0 0 560 150" className="w-full h-36 bg-slate-50 dark:bg-slate-950 rounded border border-slate-200 dark:border-slate-800">
              {recent.map((r, i) => {
                const slot = 500 / recent.length;
                const x = 30 + i * slot;
                const hT = (r.targetQty / maxQ) * 110;
                const hA = (r.actualQty / maxQ) * 110;
                return (
                  <g key={r.id}>
                    <rect x={x} y={130 - hT} width={Math.max(6, slot * 0.35)} height={hT} fill="#94a3b8" opacity={0.5} />
                    <rect x={x + Math.max(6, slot * 0.35) + 2} y={130 - hA} width={Math.max(6, slot * 0.35)} height={hA} fill={r.actualQty >= r.targetQty ? '#10b981' : '#3b82f6'} />
                  </g>
                );
              })}
            </svg>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {rows.length === 0 ? <div className="p-6 text-center text-slate-500">No production output logged yet.</div> : rows.map((r) => {
            const variance = r.actualQty - r.targetQty;
            const pct = r.targetQty > 0 ? ((variance / r.targetQty) * 100).toFixed(1) : '0.0';
            return (
              <div key={r.id} className="p-3 flex justify-between items-center font-mono">
                <span>{r.dateYmd} · <span className="font-sans font-semibold">{r.shift} ({r.lineOrMachine})</span> · Actual <strong>{r.actualQty}</strong> / Target {r.targetQty} ({variance >= 0 ? '+' : ''}{variance}, {pct}%)</span>
                <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600 font-sans">Delete</button>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1330 Manufacturing Downtime Register
// ============================================================================
const ManufacturingDowntimeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [rows, setRows] = useState<MfgDowntimeRec[]>([]);
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [machine, setMachine] = useState('Press-02');
  const [category, setCategory] = useState<'Planned' | 'Unplanned'>('Unplanned');
  const [durationMin, setDurationMin] = useState('45');
  const [reason, setReason] = useState('');

  useEffect(() => {
    dbGetAll<MfgDowntimeRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b14_mfg_down').reverse()));
  }, []);

  const summary = useMemo(() => {
    const planned = rows.filter((r) => r.category === 'Planned').reduce((s, r) => s + r.durationMin, 0);
    const unplanned = rows.filter((r) => r.category === 'Unplanned').reduce((s, r) => s + r.durationMin, 0);
    return {planned, unplanned, total: planned + unplanned};
  }, [rows]);

  const addDowntime = async () => {
    if (!machine.trim() || !reason.trim()) {
      showToast('Enter machine ID and downtime reason.', 'error');
      return;
    }
    const rec: MfgDowntimeRec = {
      id: makeB14Id('dtn'),
      kind: 'b14_mfg_down',
      dateYmd,
      machine: machine.trim(),
      category,
      durationMin: Math.max(1, Number(durationMin) || 1),
      reason: reason.trim(),
    };
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setReason('');
    showToast('Downtime event recorded.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-3 gap-3 font-mono">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Planned Stop: <strong>{summary.planned} min</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400">Unplanned Stop: <strong>{summary.unplanned} min</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Total Downtime: <strong>{(summary.total / 60).toFixed(2)} hrs</strong></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
          <label>Date<input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Machine<input value={machine} onChange={(e) => setMachine(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Category
            <select value={category} onChange={(e) => setCategory(e.target.value as 'Planned' | 'Unplanned')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="Unplanned">Unplanned</option>
              <option value="Planned">Planned</option>
            </select>
          </label>
          <label>Duration (min)<input type="number" min={1} value={durationMin} onChange={(e) => setDurationMin(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Root Reason *<input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Sensor trip / Tool change" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <button type="button" onClick={addDowntime} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Log Stop</button>
        </div>

        <div className="flex justify-end">
          <button type="button" onClick={() => downloadText(buildCsv(['Date', 'Machine', 'Category', 'DurationMin', 'Reason'], rows.map((r) => [r.dateYmd, r.machine, r.category, r.durationMin, r.reason])), 'downtime-register.csv', 'text/csv')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Export CSV</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {rows.length === 0 ? <div className="p-6 text-center text-slate-500">No downtime events logged yet.</div> : rows.map((r) => (
            <div key={r.id} className="p-3 flex justify-between items-center">
              <span><strong className="font-mono">{r.machine}</strong> ({r.dateYmd}) · <span className={r.category === 'Unplanned' ? 'text-rose-600 font-semibold' : 'text-slate-500'}>{r.category}</span> · {r.durationMin} min — {r.reason}</span>
              <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1331 Overall Equipment Effectiveness Calculator
// ============================================================================
const OeeCalculatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [plannedMin, setPlannedMin] = useState('480');
  const [downtimeMin, setDowntimeMin] = useState('45');
  const [idealCycleSec, setIdealCycleSec] = useState('12');
  const [totalCount, setTotalCount] = useState('2000');
  const [goodCount, setGoodCount] = useState('1940');

  const res = useMemo(
    () =>
      calculateOee({
        plannedProductionMin: Number(plannedMin),
        downtimeMin: Number(downtimeMin),
        idealCycleSecPerUnit: Number(idealCycleSec),
        totalCount: Number(totalCount),
        goodCount: Number(goodCount),
      }),
    [plannedMin, downtimeMin, idealCycleSec, totalCount, goodCount]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="OEE = Availability × Performance × Quality. Availability = Run Time ÷ Planned Time; Performance = (Ideal Cycle Time × Total Count) ÷ Run Time; Quality = Good Count ÷ Total Count.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
          <label>Planned Time (min)<input type="number" min={1} value={plannedMin} onChange={(e) => setPlannedMin(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Downtime Loss (min)<input type="number" min={0} value={downtimeMin} onChange={(e) => setDowntimeMin(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Ideal Cycle (sec/unit)<input type="number" min={0.1} step="0.1" value={idealCycleSec} onChange={(e) => setIdealCycleSec(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Total Parts Produced<input type="number" min={0} value={totalCount} onChange={(e) => setTotalCount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Good Parts Count<input type="number" min={0} value={goodCount} onChange={(e) => setGoodCount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        {!res.ok ? <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div> : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 font-mono">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Availability: <strong className="text-base">{res.availabilityPct}%</strong> <div className="text-[11px] text-slate-500">Run {res.runTimeMin} min</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Performance: <strong className="text-base">{res.performancePct}%</strong></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Quality: <strong className="text-base">{res.qualityPct}%</strong></div>
              <div className="p-3 rounded bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">Composite OEE: <strong className="text-lg">{res.oeePct}%</strong></div>
            </div>
            {res.performancePct > 100 && (
              <div className="font-sans text-amber-700 dark:text-amber-300">Note: Performance exceeds 100% — verify whether Ideal Cycle Time ({idealCycleSec}s) reflects actual bottleneck nameplate speed.</div>
            )}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1332 Machine Maintenance Scheduler
// ============================================================================
const MaintenanceSchedulerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [tasks, setTasks] = useState<MfgMaintTaskRec[]>([]);
  const [machine, setMachine] = useState('Lathe-03');
  const [taskName, setTaskName] = useState('Spindle Bearing Lubrication');
  const [triggerType, setTriggerType] = useState<MfgMaintTaskRec['triggerType']>('Operating Hours');
  const [intervalVal, setIntervalVal] = useState('250');
  const [currentReading, setCurrentReading] = useState('260');
  const [nextDue, setNextDue] = useState('250');

  useEffect(() => {
    dbGetAll<MfgMaintTaskRec>('business').then((all) => setTasks(all.filter((x) => x.kind === 'b14_mfg_pm')));
  }, []);

  const addTask = async () => {
    if (!machine.trim() || !taskName.trim()) return;
    const rec: MfgMaintTaskRec = {
      id: makeB14Id('pm'),
      kind: 'b14_mfg_pm',
      machine: machine.trim(),
      taskName: taskName.trim(),
      triggerType,
      intervalVal: Math.max(1, Number(intervalVal) || 1),
      currentReading: Math.max(0, Number(currentReading) || 0),
      nextDueReadingOrDate: nextDue.trim(),
      completedCount: 0,
    };
    await dbPut('business', rec);
    setTasks((p) => [rec, ...p]);
    showToast('Maintenance schedule saved.', 'success');
  };

  const today = todayYmd();
  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
          <label>Machine<input value={machine} onChange={(e) => setMachine(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="col-span-2">Maintenance Task<input value={taskName} onChange={(e) => setTaskName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Trigger
            <select value={triggerType} onChange={(e) => { const t = e.target.value as MfgMaintTaskRec['triggerType']; setTriggerType(t); setNextDue(t === 'Calendar Days' ? todayYmd() : '250'); }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="Operating Hours">Operating Hours</option>
              <option value="Production Cycles">Production Cycles</option>
              <option value="Calendar Days">Calendar Days</option>
            </select>
          </label>
          <label>Next Due ({triggerType === 'Calendar Days' ? 'YYYY-MM-DD' : 'Meter'})<input value={nextDue} onChange={(e) => setNextDue(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={addTask} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Add Schedule</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {tasks.length === 0 ? <div className="p-6 text-center text-slate-500">No preventive schedules saved yet.</div> : tasks.map((t) => {
            const overdue = t.triggerType === 'Calendar Days' ? t.nextDueReadingOrDate <= today : t.currentReading >= Number(t.nextDueReadingOrDate);
            return (
              <div key={t.id} className="p-3.5 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <div className="font-semibold"><span className="font-mono text-blue-600 dark:text-blue-400">{t.machine}</span> · {t.taskName} {overdue && <span className="ml-2 px-2 py-0.5 rounded bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 font-mono">DUE / OVERDUE</span>}</div>
                  <div className="text-slate-500 font-mono">Trigger: {t.triggerType} (every {t.intervalVal}) · Next Due: {t.nextDueReadingOrDate} · Completed {t.completedCount}×</div>
                </div>
                <div className="flex items-center gap-2">
                  {t.triggerType !== 'Calendar Days' && (
                    <input type="number" value={t.currentReading} onChange={async (e) => { const up = {...t, currentReading: Number(e.target.value) || 0}; await dbPut('business', up); setTasks((p) => p.map((x) => (x.id === t.id ? up : x))); }} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" title="Current meter" />
                  )}
                  <button type="button" onClick={async () => {
                    const next = t.triggerType === 'Calendar Days'
                      ? new Date(Date.now() + t.intervalVal * 86400000).toISOString().slice(0, 10)
                      : String(t.currentReading + t.intervalVal);
                    const up = {...t, nextDueReadingOrDate: next, completedCount: t.completedCount + 1};
                    await dbPut('business', up);
                    setTasks((p) => p.map((x) => (x.id === t.id ? up : x)));
                  }} className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold">Mark Serviced</button>
                  <button type="button" onClick={async () => { await dbDelete('business', t.id); setTasks((p) => p.filter((x) => x.id !== t.id)); }} className="text-rose-600">Delete</button>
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
// #1333 Machine Service History Register
// ============================================================================
const ServiceHistoryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [rows, setRows] = useState<MfgServiceRec[]>([]);
  const [machine, setMachine] = useState('');
  const [serviceDate, setServiceDate] = useState(todayYmd());
  const [technician, setTechnician] = useState('');
  const [partsUsed, setPartsUsed] = useState('');
  const [downtimeHrs, setDowntimeHrs] = useState('1.5');
  const [notes, setNotes] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    dbGetAll<MfgServiceRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b14_mfg_service').reverse()));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => !q || [r.machine, r.technician, r.partsUsed, r.notes].some((v) => v.toLowerCase().includes(q)));
  }, [rows, query]);

  const addService = async () => {
    if (!machine.trim() || !notes.trim()) {
      showToast('Enter machine ID and repair notes.', 'error');
      return;
    }
    const rec: MfgServiceRec = {
      id: makeB14Id('srv'),
      kind: 'b14_mfg_service',
      machine: machine.trim(),
      serviceDate,
      technician: technician.trim() || 'Maintenance Tech',
      partsUsed: partsUsed.trim() || 'None',
      downtimeHrs: Math.max(0, Number(downtimeHrs) || 0),
      notes: notes.trim(),
    };
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setPartsUsed('');
    setNotes('');
    showToast('Service record saved.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <label>Machine ID *<input value={machine} onChange={(e) => setMachine(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Date<input type="date" value={serviceDate} onChange={(e) => setServiceDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Technician<input value={technician} onChange={(e) => setTechnician(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Parts Replaced<input value={partsUsed} onChange={(e) => setPartsUsed(e.target.value)} placeholder="V-Belt, Seal Kit" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Downtime (hrs)<input type="number" step="0.1" min={0} value={downtimeHrs} onChange={(e) => setDowntimeHrs(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Service / repair procedure notes *..." className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={addService} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Add Service Entry</button>
            <button type="button" onClick={() => downloadText(buildCsv(['Machine', 'Date', 'Tech', 'Parts', 'DowntimeHrs', 'Notes'], filtered.map((r) => [r.machine, r.serviceDate, r.technician, r.partsUsed, r.downtimeHrs, r.notes])), 'service-history.csv', 'text/csv')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">CSV</button>
          </div>
        </div>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by machine, part, or tech..." className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {filtered.length === 0 ? <div className="p-6 text-center text-slate-500">No service logs found.</div> : filtered.map((r) => (
            <div key={r.id} className="p-3.5 flex justify-between gap-2">
              <div>
                <div className="font-semibold"><span className="font-mono text-blue-600 dark:text-blue-400">{r.machine}</span> · {r.serviceDate} · {r.technician} ({r.downtimeHrs}h down)</div>
                <div className="text-slate-500">Parts: {r.partsUsed} · {r.notes}</div>
              </div>
              <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600 shrink-0">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1334 Preventive Maintenance Checklist Builder
// ============================================================================
const PmChecklistTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [machineName, setMachineName] = useState('CNC Vertical Mill #2');
  const [inspector, setInspector] = useState('Lead Technician');
  const [items, setItems] = useState<Array<{id: string; check: string; status: 'Pending' | 'Pass' | 'Fail' | 'Attention'; note: string}>>([
    {id: '1', check: 'Check hydraulic oil level & sight glass', status: 'Pass', note: ''},
    {id: '2', check: 'Inspect way wipers & coolant concentration', status: 'Pending', note: ''},
    {id: '3', check: 'Verify emergency stop & guard interlocks', status: 'Pending', note: ''},
  ]);
  const [newItem, setNewItem] = useState('');

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
            <label>Machine / Line<input value={machineName} onChange={(e) => setMachineName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Inspector<input value={inspector} onChange={(e) => setInspector(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <div className="flex gap-2">
              <button type="button" onClick={() => window.print()} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 print:hidden">Print Sheet</button>
              <button type="button" onClick={() => downloadText(buildCsv(['Machine', 'Inspector', 'Date', 'Checkpoint', 'Status', 'Notes'], items.map((i) => [machineName, inspector, todayYmd(), i.check, i.status, i.note])), 'pm-inspection.csv', 'text/csv')} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Export CSV</button>
            </div>
          </div>

          <div className="flex gap-2">
            <input value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder="Add inspection checkpoint..." className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={() => { if (!newItem.trim()) return; setItems((p) => [...p, {id: makeB14Id('pmi'), check: newItem.trim(), status: 'Pending', note: ''}]); setNewItem(''); }} className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">+ Add Check</button>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 border rounded-lg border-slate-200 dark:border-slate-800">
            {items.map((it) => (
              <div key={it.id} className="p-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium flex-1 min-w-[200px]">{it.check}</span>
                <select value={it.status} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, status: e.target.value as typeof it.status} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {['Pending', 'Pass', 'Attention', 'Fail'].map((s) => <option key={s}>{s}</option>)}
                </select>
                <input value={it.note} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, note: e.target.value} : x)))} placeholder="Observation..." className="w-40 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1335 Manufacturing Bill of Materials Manager
// ============================================================================
const BomManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [boms, setBoms] = useState<MfgBomRec[]>([]);
  const [productName, setProductName] = useState('Gearbox Assembly GX-200');
  const [targetBuild, setTargetBuild] = useState('25');
  const [lines, setLines] = useState<BomLineItem[]>([
    {id: makeB14Id('boml'), parentAssembly: 'Main Housing', componentSku: 'ALU-CAST-01', componentName: 'Aluminum Housing Casting', qtyPerParent: 1, unit: 'pcs', scrapPct: 2, subassemblyMultiplier: 1},
    {id: makeB14Id('boml'), parentAssembly: 'Gear Subassembly', componentSku: 'BRG-6204', componentName: '6204 Ball Bearing', qtyPerParent: 2, unit: 'pcs', scrapPct: 1, subassemblyMultiplier: 2},
  ]);

  useEffect(() => {
    dbGetAll<MfgBomRec>('business').then((all) => setBoms(all.filter((x) => x.kind === 'b14_mfg_bom')));
  }, []);

  const exploded = useMemo(() => explodeBomRequirements(lines, Number(targetBuild)), [lines, targetBuild]);

  const saveBom = async () => {
    if (!productName.trim() || !lines.length) return;
    const rec: MfgBomRec = {id: makeB14Id('bom'), kind: 'b14_mfg_bom', productName: productName.trim(), lines};
    await dbPut('business', rec);
    setBoms((p) => [rec, ...p.filter((x) => x.productName !== rec.productName)]);
    showToast('BOM saved locally.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
            <label>Finished Product Name<input value={productName} onChange={(e) => setProductName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Target Build Qty<input type="number" min={1} value={targetBuild} onChange={(e) => setTargetBuild(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <div className="flex gap-2">
              <button type="button" onClick={saveBom} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Save BOM</button>
              <button type="button" onClick={() => downloadText(buildCsv(['SKU', 'Component', 'Unit', 'NetReq', 'GrossWithScrap'], exploded.map((e) => [e.componentSku, e.componentName, e.unit, e.netRequired, e.grossWithScrap])), 'bom-rollup.csv', 'text/csv')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">CSV</button>
            </div>
          </div>

          <div className="space-y-2">
            {lines.map((l) => (
              <div key={l.id} className="grid grid-cols-12 gap-1.5 items-center">
                <input value={l.parentAssembly} onChange={(e) => setLines((p) => p.map((x) => (x.id === l.id ? {...x, parentAssembly: e.target.value} : x)))} placeholder="Subassembly" className="col-span-2 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input value={l.componentSku} onChange={(e) => setLines((p) => p.map((x) => (x.id === l.id ? {...x, componentSku: e.target.value} : x)))} placeholder="SKU" className="col-span-2 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input value={l.componentName} onChange={(e) => setLines((p) => p.map((x) => (x.id === l.id ? {...x, componentName: e.target.value} : x)))} placeholder="Component" className="col-span-3 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" step="0.01" value={l.qtyPerParent} onChange={(e) => setLines((p) => p.map((x) => (x.id === l.id ? {...x, qtyPerParent: Number(e.target.value)} : x)))} title="Qty per subassembly" className="col-span-1 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" step="1" value={l.subassemblyMultiplier ?? 1} onChange={(e) => setLines((p) => p.map((x) => (x.id === l.id ? {...x, subassemblyMultiplier: Number(e.target.value)} : x)))} title="Subassemblies / finished unit" className="col-span-1 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input value={l.unit} onChange={(e) => setLines((p) => p.map((x) => (x.id === l.id ? {...x, unit: e.target.value} : x)))} className="col-span-1 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" step="0.5" value={l.scrapPct} onChange={(e) => setLines((p) => p.map((x) => (x.id === l.id ? {...x, scrapPct: Number(e.target.value)} : x)))} title="Scrap %" className="col-span-1 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <button type="button" onClick={() => setLines((p) => p.filter((x) => x.id !== l.id))} className="col-span-1 text-rose-600 font-bold">×</button>
              </div>
            ))}
            <button type="button" onClick={() => setLines((p) => [...p, {id: makeB14Id('boml'), parentAssembly: 'Top', componentSku: 'COMP-NEW', componentName: 'Fastener M6', qtyPerParent: 4, unit: 'pcs', scrapPct: 5, subassemblyMultiplier: 1}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Component Line</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
          <div className="font-bold text-sm mb-2">Scaled Material Roll-Up for {targetBuild} × {productName}</div>
          <table className="w-full text-left font-mono">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800 font-sans text-slate-500"><th className="py-1.5">SKU</th><th>Component</th><th>Net Req</th><th>Gross (incl. scrap)</th></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {exploded.map((e) => <tr key={e.componentSku}><td className="py-1.5">{e.componentSku}</td><td className="font-sans">{e.componentName}</td><td>{e.netRequired} {e.unit}</td><td><strong>{e.grossWithScrap} {e.unit}</strong></td></tr>)}
            </tbody>
          </table>
        </div>

        {boms.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {boms.map((b) => <button key={b.id} type="button" onClick={() => { setProductName(b.productName); setLines(b.lines); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">{b.productName}</button>)}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1336 Material Requirement Planner (MRP)
// ============================================================================
const MrpPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [buildQty, setBuildQty] = useState('50');
  const [rows, setRows] = useState([
    {id: '1', sku: 'ALU-CAST-01', name: 'Housing Casting', perUnitGross: 1.02, onHand: 18, onOrder: 10},
    {id: '2', sku: 'BRG-6204', name: '6204 Bearing', perUnitGross: 4.04, onHand: 220, onOrder: 0},
    {id: '3', sku: 'BOLT-M6', name: 'Socket Bolt M6×20', perUnitGross: 8.4, onHand: 150, onOrder: 100},
  ]);

  const plan = useMemo(
    () =>
      rows.map((r) => {
        const required = Number(((Number(buildQty) || 0) * r.perUnitGross).toFixed(2));
        const available = r.onHand + r.onOrder;
        const shortage = Math.max(0, Number((required - available).toFixed(2)));
        return {...r, required, available, shortage};
      }),
    [rows, buildQty]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <label className="flex items-center gap-2">Planned Production Build Qty:<input type="number" min={1} value={buildQty} onChange={(e) => setBuildQty(e.target.value)} className="w-28 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <button type="button" onClick={() => downloadText(buildCsv(['SKU', 'Material', 'Required', 'OnHand', 'OnOrder', 'ShortageToOrder'], plan.map((p) => [p.sku, p.name, p.required, p.onHand, p.onOrder, p.shortage])), 'mrp-shortages.csv', 'text/csv')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Export MRP CSV</button>
          </div>
          <div className="space-y-2">
            {rows.map((r) => (
              <div key={r.id} className="grid grid-cols-12 gap-2 items-center">
                <input value={r.sku} onChange={(e) => setRows((p) => p.map((x) => (x.id === r.id ? {...x, sku: e.target.value} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input value={r.name} onChange={(e) => setRows((p) => p.map((x) => (x.id === r.id ? {...x, name: e.target.value} : x)))} className="col-span-4 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" step="0.01" value={r.perUnitGross} onChange={(e) => setRows((p) => p.map((x) => (x.id === r.id ? {...x, perUnitGross: Number(e.target.value)} : x)))} title="Qty per build unit" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" value={r.onHand} onChange={(e) => setRows((p) => p.map((x) => (x.id === r.id ? {...x, onHand: Number(e.target.value)} : x)))} title="On-hand stock" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" value={r.onOrder} onChange={(e) => setRows((p) => p.map((x) => (x.id === r.id ? {...x, onOrder: Number(e.target.value)} : x)))} title="On-order stock" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </div>
            ))}
            <button type="button" onClick={() => setRows((p) => [...p, {id: makeB14Id('mrp'), sku: 'MAT-NEW', name: 'New Material', perUnitGross: 1, onHand: 0, onOrder: 0}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Material</button>
          </div>

          <div className="overflow-x-auto pt-2">
            <table className="w-full text-left font-mono">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 font-sans text-slate-500"><th className="py-1.5">SKU</th><th>Material</th><th>Required</th><th>Available (Hand+PO)</th><th>Shortage / Buy</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {plan.map((p) => (
                  <tr key={p.id}><td className="py-1.5">{p.sku}</td><td className="font-sans">{p.name}</td><td>{p.required}</td><td>{p.available}</td><td className={p.shortage > 0 ? 'text-rose-600 font-bold' : 'text-emerald-600 font-bold'}>{p.shortage > 0 ? `SHORT ${p.shortage}` : 'OK'}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1337 Production Waste Calculator
// ============================================================================
const ProductionWasteTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [unit, setUnit] = useState('kg');
  const [inputQty, setInputQty] = useState('1200');
  const [goodQty, setGoodQty] = useState('1115');
  const [scrapQty, setScrapQty] = useState('72');

  const res = useMemo(() => calculateProductionWaste({inputQty: Number(inputQty), goodOutputQty: Number(goodQty), scrapQty: Number(scrapQty)}), [inputQty, goodQty, scrapQty]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Unit<input value={unit} onChange={(e) => setUnit(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Material Input<input type="number" min={0.01} step="0.1" value={inputQty} onChange={(e) => setInputQty(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Good Output<input type="number" min={0} step="0.1" value={goodQty} onChange={(e) => setGoodQty(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Scrap / Rejects<input type="number" min={0} step="0.1" value={scrapQty} onChange={(e) => setScrapQty(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30">Scrap Rate: <strong className="text-base">{res.scrapPctOfInput}%</strong></div>
            <div className="p-3 rounded bg-emerald-50 dark:bg-emerald-950/30">Good Output Yield: <strong className="text-base">{res.goodYieldPct}%</strong></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Unaccounted Loss / Balance Gap: <strong>{res.unaccountedGap} {unit}</strong></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1338 Manufacturing Yield Calculator (FPY & RTY)
// ============================================================================
const ManufacturingYieldTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [stages, setStages] = useState([
    {id: '1', name: 'Machining', unitsStarted: 500, unitsPassedFirstPass: 485},
    {id: '2', name: 'Surface Coating', unitsStarted: 485, unitsPassedFirstPass: 472},
    {id: '3', name: 'Final Assembly & Test', unitsStarted: 472, unitsPassedFirstPass: 465},
  ]);

  const res = useMemo(() => calculateYieldFpyRty(stages), [stages]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="First Pass Yield (FPY) = Units Passed Without Rework ÷ Units Started. Rolled Throughput Yield (RTY) = Product of each sequential step's FPY.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          {stages.map((st, idx) => (
            <div key={st.id} className="grid grid-cols-12 gap-2 items-center">
              <input value={st.name} onChange={(e) => setStages((p) => p.map((x) => (x.id === st.id ? {...x, name: e.target.value} : x)))} className="col-span-5 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" min={1} value={st.unitsStarted} onChange={(e) => setStages((p) => p.map((x) => (x.id === st.id ? {...x, unitsStarted: Number(e.target.value)} : x)))} title="Units started" className="col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="number" min={0} value={st.unitsPassedFirstPass} onChange={(e) => setStages((p) => p.map((x) => (x.id === st.id ? {...x, unitsPassedFirstPass: Number(e.target.value)} : x)))} title="Passed first pass" className="col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="button" onClick={() => setStages((p) => p.filter((_, i) => i !== idx))} className="col-span-1 text-rose-600 font-bold">×</button>
            </div>
          ))}
          <button type="button" onClick={() => setStages((p) => [...p, {id: makeB14Id('st'), name: `Step ${p.length + 1}`, unitsStarted: 450, unitsPassedFirstPass: 440}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Process Step</button>
        </div>

        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 font-mono">
            <div className="flex flex-wrap gap-2">
              {res.stageFpyPcts.map((s, i) => (
                <div key={i} className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">{s.name}: <strong>{s.fpyPct}% FPY</strong></div>
              ))}
            </div>
            <div className="p-3 rounded bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">
              Rolled Throughput Yield (RTY = Π FPYᵢ): <strong className="text-base">{res.rtyPct}%</strong>
            </div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

export function renderBatch14MfgPartA(props: ToolComponentProps): React.ReactNode {
  switch (props.tool.componentKey) {
    case 'b14-1326': return <ProductionOrderTool {...props} />;
    case 'b14-1327': return <ProductionScheduleTool {...props} />;
    case 'b14-1328': return <ProductionCapacityTool {...props} />;
    case 'b14-1329': return <ProductionOutputTool {...props} />;
    case 'b14-1330': return <ManufacturingDowntimeTool {...props} />;
    case 'b14-1331': return <OeeCalculatorTool {...props} />;
    case 'b14-1332': return <MaintenanceSchedulerTool {...props} />;
    case 'b14-1333': return <ServiceHistoryTool {...props} />;
    case 'b14-1334': return <PmChecklistTool {...props} />;
    case 'b14-1335': return <BomManagerTool {...props} />;
    case 'b14-1336': return <MrpPlannerTool {...props} />;
    case 'b14-1337': return <ProductionWasteTool {...props} />;
    case 'b14-1338': return <ManufacturingYieldTool {...props} />;
    default: return null;
  }
}

export {CheckCircle2, ClipboardCheck, Wrench};
