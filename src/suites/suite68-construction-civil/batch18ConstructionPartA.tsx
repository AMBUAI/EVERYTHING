import React, {useMemo, useState} from 'react';
import {Download, Plus, Trash2, Upload} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {buildCsv, escHtml, makeB14Id, readFileAsDataUrlSafe, todayYmd} from '../../utils/batch14Shared';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {buildHtmlDocumentBlob, GenericCrudRegister, MiniBarSvgChart, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {
  buildWbsHierarchy,
  calcBoqTotals,
  calcGanttSchedule,
  calcLabourEstimate,
  calcMaterialTakeoff,
  calcPaymentCertificate,
  calcProgressSummary,
  calcRetentionSummary,
  detectEquipmentOverlaps,
  type BoqItemInput,
  type WbsNodeInput,
} from './batch18ConstructionEngines';

const WbsBuilderTool: React.FC = () => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string} & WbsNodeInput>('business', 'b18_con_wbs');
  const [code, setCode] = useState('1.1');
  const [title, setTitle] = useState('');
  const [parentCode, setParentCode] = useState('1');
  const [level, setLevel] = useState<'Phase' | 'Activity' | 'Sub-Activity'>('Activity');
  const [durationDays, setDurationDays] = useState(5);

  const hierarchy = useMemo(() => buildWbsHierarchy(items), [items]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !title.trim()) {
      showToast('Activity code and title are required.', 'error');
      return;
    }
    const candidate = [...items, {id: 'tmp', kind: 'b18_con_wbs', code: code.trim(), title: title.trim(), parentCode: parentCode.trim(), level, durationDays, orderIndex: items.length}];
    const check = buildWbsHierarchy(candidate);
    if (!check.ok) {
      showToast(check.error || 'Invalid WBS item.', 'error');
      return;
    }
    await saveItem({code: code.trim(), title: title.trim(), parentCode: parentCode.trim(), level, durationDays, orderIndex: items.length});
    setTitle('');
    showToast('WBS activity saved.', 'success');
  };

  const moveRow = async (idx: number, dir: -1 | 1) => {
    const ordered = hierarchy.ordered;
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= ordered.length) return;
    const a = ordered[idx];
    const b = ordered[swapIdx];
    await saveItem({...a, orderIndex: swapIdx});
    await saveItem({...b, orderIndex: idx});
  };

  return (
    <div className="space-y-4 text-xs">
      <form onSubmit={handleAdd} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
        <label className="space-y-1"><span className="text-slate-500">WBS Code *</span><input value={code} onChange={(e) => setCode(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1 sm:col-span-2"><span className="text-slate-500">Activity Title *</span><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Excavation & Footings" className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Parent Code</span><input value={parentCode} onChange={(e) => setParentCode(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Level</span><select value={level} onChange={(e) => setLevel(e.target.value as WbsNodeInput['level'])} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Phase</option><option>Activity</option><option>Sub-Activity</option></select></label>
        <div className="flex gap-1.5 items-end">
          <label className="flex-1 space-y-1"><span className="text-slate-500">Days</span><input type="number" min={0} value={durationDays} onChange={(e) => setDurationDays(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="submit" className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold"><Plus className="w-4 h-4" /></button>
        </div>
      </form>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <span className="font-semibold text-sm">WBS Tree — Total Estimated Duration: <span className="font-mono text-blue-600">{hierarchy.totalDurationDays} days</span></span>
          <button type="button" onClick={() => downloadText(buildCsv(['Code', 'Level', 'Parent', 'Title', 'DurationDays'], hierarchy.ordered.map((r) => [r.code, r.level, r.parentCode, r.title, r.durationDays])), 'construction-wbs.csv', 'text/csv')} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3 h-3" /> CSV</button>
        </div>
        {hierarchy.ordered.map((r, idx) => (
          <div key={r.id} className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800" style={{paddingLeft: `${r.depth * 20}px`}}>
            <div>
              <span className="font-mono font-bold mr-2">{r.code}</span>
              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] mr-2">{r.level}</span>
              <span className="font-medium">{r.title}</span>
            </div>
            <div className="flex items-center gap-2 font-mono">
              <span>{r.durationDays}d</span>
              <button type="button" onClick={() => void moveRow(idx, -1)} className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700">↑</button>
              <button type="button" onClick={() => void moveRow(idx, 1)} className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700">↓</button>
              <button type="button" onClick={() => void removeItem(r.id)} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const BoqBuilderTool: React.FC = () => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string} & BoqItemInput>('finance', 'b18_con_boq');
  const {items: snaps, saveItem: saveSnap} = useLocalKindStore<{id: string; kind: string; revLabel: string; total: number; createdDate: string}>('finance', 'b18_con_boq_rev');
  const [section, setSection] = useState('Substructure');
  const [itemCode, setItemCode] = useState('B-101');
  const [description, setDescription] = useState('');
  const [unit, setUnit] = useState('m3');
  const [quantity, setQuantity] = useState(25);
  const [rate, setRate] = useState(140);
  const calc = useMemo(() => calcBoqTotals(items), [items]);

  const handleSaveSnapshot = async () => {
    await saveSnap({revLabel: `Rev-${snaps.length + 1}`, total: calc.grandTotal, createdDate: todayYmd()});
    showToast('BOQ revision snapshot saved.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (!description.trim()) { showToast('Description is required.', 'error'); return; }
        await saveItem({section, itemCode, description, unit, quantity, rate});
        setDescription('');
        showToast('BOQ line added.', 'success');
      }} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
        <label className="space-y-1"><span className="text-slate-500">Section</span><input value={section} onChange={(e) => setSection(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Code</span><input value={itemCode} onChange={(e) => setItemCode(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1 sm:col-span-2"><span className="text-slate-500">Item Description *</span><input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ready-mix C30 concrete pour" className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Qty & Unit</span><div className="flex gap-1"><input type="number" step="any" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} className="w-20 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input value={unit} onChange={(e) => setUnit(e.target.value)} className="w-14 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div></label>
        <div className="flex gap-1.5 items-end">
          <label className="flex-1 space-y-1"><span className="text-slate-500">Rate</span><input type="number" step="any" value={rate} onChange={(e) => setRate(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="submit" className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add</button>
        </div>
      </form>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div className="font-bold text-sm font-mono">BOQ Grand Total: {calc.grandTotal.toFixed(2)}</div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => void handleSaveSnapshot()} className="h-8 px-2.5 rounded border border-blue-300 text-blue-700">Save Snapshot</button>
            <button type="button" onClick={() => downloadText(buildCsv(['Section', 'Code', 'Description', 'Unit', 'Qty', 'Rate', 'Amount'], calc.lineItems.map((i) => [i.section, i.itemCode, i.description, i.unit, i.quantity, i.rate, i.amount])), 'boq.csv', 'text/csv')} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">CSV</button>
            <button type="button" onClick={async () => {
              const bytes = await generateStructuredPdf('Bill of Quantities', `Grand Total: ${calc.grandTotal.toFixed(2)}`, calc.lineItems.map((l) => ({heading: `${l.section} — ${l.itemCode}`, lines: [`${l.description}`, `Qty ${l.quantity} ${l.unit} @ ${l.rate} = ${l.amount.toFixed(2)}`]})));
              downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'boq.pdf');
            }} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">PDF</button>
            <button type="button" onClick={() => downloadBlob(buildHtmlDocumentBlob('Bill of Quantities', `<h1>Bill of Quantities</h1><table><tr><th>Section</th><th>Code</th><th>Description</th><th>Qty</th><th>Rate</th><th>Amount</th></tr>${calc.lineItems.map((l) => `<tr><td>${escHtml(l.section)}</td><td>${escHtml(l.itemCode)}</td><td>${escHtml(l.description)}</td><td>${l.quantity} ${escHtml(l.unit)}</td><td>${l.rate}</td><td>${l.amount.toFixed(2)}</td></tr>`).join('')}</table><p><strong>Grand Total: ${calc.grandTotal.toFixed(2)}</strong></p>`), 'boq.html')} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">HTML</button>
          </div>
        </div>
        {calc.sectionSubtotals.length > 0 && <MiniBarSvgChart data={calc.sectionSubtotals.map((s) => ({label: s.section, value: s.subtotal}))} />}
        {snaps.length > 0 && (
          <div className="text-[11px] text-slate-500">Revision History: {snaps.map((s) => `${s.revLabel} (${s.createdDate}: ${Number(s.total).toFixed(2)})`).join(' | ')}</div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-1.5">Section</th><th>Code</th><th>Description</th><th>Qty</th><th>Rate</th><th>Amount</th><th /></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {calc.lineItems.map((l) => (
                <tr key={l.id}><td className="py-1.5">{l.section}</td><td className="font-mono">{l.itemCode}</td><td>{l.description}</td><td className="font-mono">{l.quantity} {l.unit}</td><td className="font-mono">{l.rate}</td><td className="font-mono font-bold">{l.amount.toFixed(2)}</td><td className="text-right"><button type="button" onClick={() => void removeItem(l.id)} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const MaterialTakeoffTool: React.FC = () => {
  const [elementGroup, setElementGroup] = useState('Slab Level 1');
  const [mode, setMode] = useState<'length' | 'area' | 'volume'>('volume');
  const [length, setLength] = useState(12);
  const [width, setWidth] = useState(8);
  const [height, setHeight] = useState(0.2);
  const [count, setCount] = useState(2);
  const [wastagePct, setWastagePct] = useState(7.5);
  const [unitLabel, setUnitLabel] = useState('m3');
  const res = useMemo(() => calcMaterialTakeoff({elementGroup, mode, length, width, height, count, wastagePct, unitLabel}), [elementGroup, mode, length, width, height, count, wastagePct, unitLabel]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Building Element</span><input value={elementGroup} onChange={(e) => setElementGroup(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Dimension Mode</span><select value={mode} onChange={(e) => setMode(e.target.value as 'length' | 'area' | 'volume')} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="length">Length</option><option value="area">Area (L×W)</option><option value="volume">Volume (L×W×H)</option></select></label>
        <label className="space-y-1"><span className="text-slate-500">Length</span><input type="number" step="any" value={length} onChange={(e) => setLength(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Width</span><input type="number" step="any" value={width} onChange={(e) => setWidth(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Height / Thickness</span><input type="number" step="any" value={height} onChange={(e) => setHeight(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Element Count</span><input type="number" min={1} value={count} onChange={(e) => setCount(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Wastage (%)</span><input type="number" step="any" value={wastagePct} onChange={(e) => setWastagePct(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Unit</span><input value={unitLabel} onChange={(e) => setUnitLabel(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {!res.ok ? <div className="text-rose-600">{res.error}</div> : (
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.netQuantity} {res.unitLabel}</div><div className="font-sans text-slate-500">Net Quantity</div></div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 p-3"><div className="text-lg font-bold">{res.wastageQuantity} {res.unitLabel}</div><div className="font-sans text-amber-800 dark:text-amber-300">Wastage ({wastagePct}%)</div></div>
            <div className="rounded-xl border border-blue-200 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold">{res.grossQuantity} {res.unitLabel}</div><div className="font-sans text-blue-800 dark:text-blue-300">Gross Order Quantity</div></div>
          </div>
          <SuiteNotice text={res.assumptions} tone="slate" />
        </div>
      )}
    </div>
  );
};

const LabourEstimatorTool: React.FC = () => {
  const [trade, setTrade] = useState('Carpentry / Formwork');
  const [workQuantity, setWorkQuantity] = useState(240);
  const [productivity, setProductivity] = useState(3.2);
  const [hourlyRate, setHourlyRate] = useState(32);
  const [actualHours, setActualHours] = useState(82);
  const res = useMemo(() => calcLabourEstimate({trade, workQuantity, productivityUnitsPerHour: productivity, hourlyRate, actualHoursWorked: actualHours}), [trade, workQuantity, productivity, hourlyRate, actualHours]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Trade Category</span><input value={trade} onChange={(e) => setTrade(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Work Qty</span><input type="number" step="any" value={workQuantity} onChange={(e) => setWorkQuantity(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Units / Worker-Hr</span><input type="number" step="any" value={productivity} onChange={(e) => setProductivity(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Hourly Rate</span><input type="number" step="any" value={hourlyRate} onChange={(e) => setHourlyRate(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Actual Hrs (Compare)</span><input type="number" step="any" value={actualHours} onChange={(e) => setActualHours(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
      </div>
      {!res.ok ? <div className="text-rose-600">{res.error}</div> : (
        <div className="space-y-2">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.estimatedWorkerHours} hrs</div><div className="font-sans text-slate-500">Estimated Hours</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.estimatedCost.toFixed(2)}</div><div className="font-sans text-slate-500">Estimated Cost</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.actualCost.toFixed(2)}</div><div className="font-sans text-slate-500">Actual Cost</div></div>
            <div className={`rounded-xl border p-3 ${res.hoursVariance > 0 ? 'border-rose-300 bg-rose-50 text-rose-800' : 'border-emerald-300 bg-emerald-50 text-emerald-800'}`}><div className="text-lg font-bold">{res.hoursVariance > 0 ? `+${res.hoursVariance}` : res.hoursVariance} hrs</div><div className="font-sans">Hours Variance</div></div>
          </div>
          <SuiteNotice text={res.assumptions} tone="slate" />
        </div>
      )}
    </div>
  );
};

const ScheduleBuilderTool: React.FC = () => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string; taskCode: string; title: string; startDate: string; durationDays: number; baselineDurationDays: number; dependsOnCode: string; completedPct: number}>('business', 'b18_con_sched');
  const [taskCode, setTaskCode] = useState('T-01');
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState(todayYmd());
  const [durationDays, setDurationDays] = useState(5);
  const [baselineDurationDays, setBaselineDurationDays] = useState(5);
  const [dependsOnCode, setDependsOnCode] = useState('');
  const [completedPct, setCompletedPct] = useState(0);

  const computed = useMemo(() => calcGanttSchedule(items, todayYmd()), [items]);
  const maxSpan = Math.max(10, ...computed.map((r) => r.startOffsetDays + r.durationDays));

  return (
    <div className="space-y-4 text-xs">
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (!title.trim() || !taskCode.trim()) { showToast('Task code & title are required.', 'error'); return; }
        await saveItem({taskCode: taskCode.trim(), title: title.trim(), startDate, durationDays, baselineDurationDays, dependsOnCode: dependsOnCode.trim(), completedPct});
        setTitle('');
        showToast('Schedule task saved.', 'success');
      }} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-7 gap-2 items-end">
        <label className="space-y-1"><span className="text-slate-500">Code *</span><input value={taskCode} onChange={(e) => setTaskCode(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1 sm:col-span-2"><span className="text-slate-500">Task Name *</span><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Site Mobilisation" className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Start Date</span><input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Days (Base)</span><div className="flex gap-1"><input type="number" min={1} value={durationDays} onChange={(e) => setDurationDays(Number(e.target.value))} className="w-12 h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" min={1} value={baselineDurationDays} onChange={(e) => setBaselineDurationDays(Number(e.target.value))} className="w-12 h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
        <label className="space-y-1"><span className="text-slate-500">Dep / %</span><div className="flex gap-1"><input value={dependsOnCode} onChange={(e) => setDependsOnCode(e.target.value)} placeholder="T-01" className="w-14 h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" min={0} max={100} value={completedPct} onChange={(e) => setCompletedPct(Number(e.target.value))} className="w-12 h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
        <button type="submit" className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Task</button>
      </form>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="font-semibold text-sm">Gantt-Style Schedule Timeline ({computed.length} tasks)</div>
        {computed.length > 0 && (
          <svg viewBox={`0 0 640 ${computed.length * 28 + 20}`} className="w-full h-auto">
            {computed.map((r, idx) => {
              const y = 8 + idx * 28;
              const x = 160 + Math.round((r.startOffsetDays / maxSpan) * 440);
              const w = Math.max(8, Math.round((r.durationDays / maxSpan) * 440));
              return (
                <g key={r.id}>
                  <text x="4" y={y + 13} fontSize="10" fill="currentColor" className="text-slate-700 dark:text-slate-300">{r.taskCode} {r.title.slice(0, 18)}</text>
                  <rect x={x} y={y + 2} width={w} height="15" rx="3" fill={r.isOverdue ? '#e11d48' : r.completedPct >= 100 ? '#10b981' : '#2563eb'} />
                  <text x={x + w + 4} y={y + 13} fontSize="9" fill="currentColor" className="font-mono text-slate-500">{r.computedStartDate}→{r.computedEndDate} ({r.completedPct}%)</text>
                </g>
              );
            })}
          </svg>
        )}
        {computed.map((r) => (
          <div key={r.id} className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800">
            <span><strong className="font-mono">{r.taskCode}</strong> {r.title} <span className="text-slate-500 font-mono">({r.computedStartDate} to {r.computedEndDate}, ΔBase: {r.baselineVarianceDays >= 0 ? `+${r.baselineVarianceDays}` : r.baselineVarianceDays}d)</span></span>
            <div className="flex items-center gap-2">
              {r.isOverdue && <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">Overdue</span>}
              <button type="button" onClick={() => void removeItem(r.id)} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const ProgressMeasurementTool: React.FC = () => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string; item: string; period: string; plannedQty: number; completedQty: number; photoDataUrl?: string}>('business', 'b18_con_prog');
  const [item, setItem] = useState('');
  const [period, setPeriod] = useState(todayYmd().slice(0, 7));
  const [plannedQty, setPlannedQty] = useState(100);
  const [completedQty, setCompletedQty] = useState(45);
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const summary = useMemo(() => calcProgressSummary(items), [items]);

  return (
    <div className="space-y-4 text-xs">
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (!item.trim()) { showToast('Work item is required.', 'error'); return; }
        await saveItem({item: item.trim(), period, plannedQty, completedQty, photoDataUrl});
        setItem('');
        setPhotoDataUrl('');
        showToast('Progress measurement logged.', 'success');
      }} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
        <label className="space-y-1 sm:col-span-2"><span className="text-slate-500">Work Package / Item *</span><input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Blockwork Level 2" className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Period</span><input value={period} onChange={(e) => setPeriod(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Planned Qty</span><input type="number" step="any" value={plannedQty} onChange={(e) => setPlannedQty(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Completed Qty</span><input type="number" step="any" value={completedQty} onChange={(e) => setCompletedQty(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <div className="flex gap-1.5 items-end">
          <label className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Photo
            <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try { setPhotoDataUrl(await readFileAsDataUrlSafe(f)); showToast('Photo attached.', 'success'); } catch (err) { showToast(String(err), 'error'); }
            }} />
          </label>
          <button type="submit" className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Save</button>
        </div>
      </form>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="font-bold text-sm font-mono">Overall Physical Progress: {summary.overallPct}%</div>
        {summary.rows.length > 0 && <MiniBarSvgChart data={summary.rows.map((r) => ({label: r.item, value: r.pctComplete}))} unit="%" />}
        {items.map((it) => (
          <div key={it.id} className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              {it.photoDataUrl && <img src={it.photoDataUrl} alt={it.item} className="w-10 h-10 object-cover rounded border" />}
              <span><strong>{it.item}</strong> ({it.period}) — {it.completedQty}/{it.plannedQty}</span>
            </div>
            <button type="button" onClick={() => void removeItem(it.id)} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        ))}
      </div>
    </div>
  );
};

const DailySiteDiaryTool: React.FC = () => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string; diaryDate: string; siteLocation: string; workforceCount: number; equipmentSummary: string; workPerformed: string; delaysAndDeliveries: string; weatherNote: string; photoDataUrl?: string}>('notes', 'b18_con_diary');
  const [diaryDate, setDiaryDate] = useState(todayYmd());
  const [siteLocation, setSiteLocation] = useState('Block A');
  const [workforceCount, setWorkforceCount] = useState(18);
  const [equipmentSummary, setEquipmentSummary] = useState('1× Crane, 2× Excavators');
  const [workPerformed, setWorkPerformed] = useState('');
  const [delaysAndDeliveries, setDelaysAndDeliveries] = useState('Delivered 12t rebar');
  const [weatherNote, setWeatherNote] = useState('Clear / Dry (site supervisor entry)');
  const [photoDataUrl, setPhotoDataUrl] = useState('');

  return (
    <div className="space-y-4 text-xs">
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (!workPerformed.trim()) { showToast('Work performed summary is required.', 'error'); return; }
        await saveItem({diaryDate, siteLocation, workforceCount, equipmentSummary, workPerformed, delaysAndDeliveries, weatherNote, photoDataUrl});
        setWorkPerformed('');
        setPhotoDataUrl('');
        showToast('Site diary entry saved.', 'success');
      }} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <label className="space-y-1"><span className="text-slate-500">Date</span><input type="date" value={diaryDate} onChange={(e) => setDiaryDate(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Location</span><input value={siteLocation} onChange={(e) => setSiteLocation(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Workforce Count</span><input type="number" value={workforceCount} onChange={(e) => setWorkforceCount(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Equipment Active</span><input value={equipmentSummary} onChange={(e) => setEquipmentSummary(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Deliveries & Delays</span><input value={delaysAndDeliveries} onChange={(e) => setDelaysAndDeliveries(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">User Weather Note</span><input value={weatherNote} onChange={(e) => setWeatherNote(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1 sm:col-span-3"><span className="text-slate-500">Work Completed *</span><textarea rows={2} value={workPerformed} onChange={(e) => setWorkPerformed(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <div className="sm:col-span-3 flex flex-wrap gap-2">
          <label className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Attach Site Photo
            <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try { setPhotoDataUrl(await readFileAsDataUrlSafe(f)); showToast('Photo attached.', 'success'); } catch (err) { showToast(String(err), 'error'); }
            }} />
          </label>
          <button type="submit" className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Save Daily Log</button>
          <button type="button" onClick={async () => {
            const bytes = await generateStructuredPdf('Daily Site Diary', `${items.length} logs`, items.map((d) => ({heading: `${d.diaryDate} — ${d.siteLocation}`, lines: [`Workforce: ${d.workforceCount} | Weather: ${d.weatherNote}`, `Equipment: ${d.equipmentSummary}`, `Work: ${d.workPerformed}`, `Deliveries/Delays: ${d.delaysAndDeliveries}`]})));
            downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'site-diary.pdf');
          }} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Export PDF</button>
        </div>
      </form>
      <div className="space-y-2">
        {items.map((d) => (
          <div key={d.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex justify-between gap-3">
            <div className="space-y-1">
              <div className="font-semibold">{d.diaryDate} — {d.siteLocation} (Crew: {d.workforceCount})</div>
              <div className="text-slate-600 dark:text-slate-300">{d.workPerformed}</div>
              <div className="text-slate-500 text-[11px]">Weather: {d.weatherNote} | Equipment: {d.equipmentSummary}</div>
              {d.photoDataUrl && <img src={d.photoDataUrl} alt={d.siteLocation} className="w-24 h-16 object-cover rounded border mt-1" />}
            </div>
            <button type="button" onClick={() => void removeItem(d.id)} className="text-rose-600 self-start"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        ))}
      </div>
    </div>
  );
};

const PaymentCertificateTool: React.FC = () => {
  const {showToast} = useApp();
  const [certNo, setCertNo] = useState('IPC-03');
  const [contractor, setContractor] = useState('Apex Civil Contractors');
  const [gross, setGross] = useState(145000);
  const [previous, setPrevious] = useState(92000);
  const [deductions, setDeductions] = useState(2500);
  const [retentionPct, setRetentionPct] = useState(5);
  const res = useMemo(() => calcPaymentCertificate({grossWorkToDate: gross, previousCertified: previous, deductions, retentionPct}), [gross, previous, deductions, retentionPct]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text={res.statusNotice} tone="amber" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Certificate Ref</span><input value={certNo} onChange={(e) => setCertNo(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1 sm:col-span-2"><span className="text-slate-500">Contractor</span><input value={contractor} onChange={(e) => setContractor(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Gross Value To Date</span><input type="number" step="any" value={gross} onChange={(e) => setGross(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Previously Certified Net</span><input type="number" step="any" value={previous} onChange={(e) => setPrevious(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Deductions / Retention %</span><div className="flex gap-1"><input type="number" step="any" value={deductions} onChange={(e) => setDeductions(Number(e.target.value))} className="w-24 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" step="any" value={retentionPct} onChange={(e) => setRetentionPct(Number(e.target.value))} className="w-20 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.retentionAmount.toFixed(2)}</div><div className="font-sans text-slate-500">Retention Held</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.netCumulativeCertified.toFixed(2)}</div><div className="font-sans text-slate-500">Net Cumulative</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.previousCertified.toFixed(2)}</div><div className="font-sans text-slate-500">Less Previous</div></div>
        <div className="rounded-xl border border-blue-200 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold">{res.currentNetPayable.toFixed(2)}</div><div className="font-sans text-blue-800 dark:text-blue-200">Current Draft Payable</div></div>
      </div>
      <button type="button" onClick={async () => {
        const bytes = await generateStructuredPdf(`DRAFT Payment Certificate ${certNo}`, res.statusNotice, [{heading: contractor, lines: [`Gross: ${res.grossWorkToDate.toFixed(2)}`, `Retention (${retentionPct}%): -${res.retentionAmount.toFixed(2)}`, `Deductions: -${res.deductions.toFixed(2)}`, `Net Cumulative: ${res.netCumulativeCertified.toFixed(2)}`, `Previous Certified: -${res.previousCertified.toFixed(2)}`, `CURRENT DRAFT PAYABLE: ${res.currentNetPayable.toFixed(2)}`]}]);
        downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `${certNo}-draft.pdf`);
        showToast('Draft payment certificate PDF downloaded.', 'success');
      }} className="h-9 px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">Download Draft Certificate PDF</button>
    </div>
  );
};

export function renderBatch18ConstructionPartA(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  if (!['b18-1701', 'b18-1702', 'b18-1703', 'b18-1704', 'b18-1705', 'b18-1706', 'b18-1707', 'b18-1708', 'b18-1709', 'b18-1710', 'b18-1711', 'b18-1712', 'b18-1713'].includes(k)) {
    return null;
  }

  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      {k === 'b18-1701' && (
        <GenericCrudRegister store="business" kind="b18_con_projects" title="Construction Project Register" filenamePrefix="construction-projects" fields={[
          {key: 'projectRef', label: 'Project Ref', required: true, defaultValue: makeB14Id('PRJ').slice(0, 10).toUpperCase()},
          {key: 'projectName', label: 'Project Name', required: true},
          {key: 'clientName', label: 'Client / Employer', required: true},
          {key: 'contractorName', label: 'Main Contractor'},
          {key: 'startDate', label: 'Start Date', type: 'date', defaultValue: todayYmd()},
          {key: 'targetEndDate', label: 'Target End', type: 'date', defaultValue: todayYmd()},
          {key: 'status', label: 'Status', type: 'select', options: ['Pre-Construction', 'Active', 'Practical Completion', 'Defects Liability', 'Closed']},
        ]} />
      )}
      {k === 'b18-1702' && <WbsBuilderTool />}
      {k === 'b18-1703' && <BoqBuilderTool />}
      {k === 'b18-1704' && <MaterialTakeoffTool />}
      {k === 'b18-1705' && <LabourEstimatorTool />}
      {k === 'b18-1706' && (
        <GenericCrudRegister
          store="business"
          kind="b18_con_equip"
          title="Construction Equipment Allocation Planner"
          filenamePrefix="equipment-allocations"
          fields={[
            {key: 'equipmentName', label: 'Equipment / Plant', required: true},
            {key: 'capacity', label: 'Capacity / Spec'},
            {key: 'projectRef', label: 'Project / Zone', required: true},
            {key: 'startDate', label: 'Assign Date', type: 'date', required: true, defaultValue: todayYmd()},
            {key: 'endDate', label: 'Return Date', type: 'date', required: true, defaultValue: todayYmd()},
            {key: 'dailyUseHours', label: 'Planned Hrs/Day', type: 'number', defaultValue: 8},
          ]}
          validateBeforeSave={(draft, existing) => {
            if (String(draft.endDate) < String(draft.startDate)) return 'Return date must be on or after assign date.';
            const overlaps = detectEquipmentOverlaps(
              {equipmentName: String(draft.equipmentName), startDate: String(draft.startDate), endDate: String(draft.endDate)},
              existing.map((e) => ({id: e.id, equipmentName: String(e.equipmentName || ''), startDate: String(e.startDate || ''), endDate: String(e.endDate || '')}))
            );
            return overlaps.length > 0 ? `Schedule overlap detected for ${draft.equipmentName} (${overlaps[0].startDate}–${overlaps[0].endDate}).` : null;
          }}
          summaryMetrics={(items) => [
            {label: 'Active Allocations', value: items.length},
            {label: 'Avg Planned Hrs/Day', value: items.length ? (items.reduce((a, b) => a + Number(b.dailyUseHours || 0), 0) / items.length).toFixed(1) : '0'},
          ]}
        />
      )}
      {k === 'b18-1707' && <ScheduleBuilderTool />}
      {k === 'b18-1708' && <ProgressMeasurementTool />}
      {k === 'b18-1709' && <DailySiteDiaryTool />}
      {k === 'b18-1710' && (
        <GenericCrudRegister store="business" kind="b18_con_si" title="Construction Site Instruction Register" filenamePrefix="site-instructions" fields={[
          {key: 'siRef', label: 'Instruction Ref', required: true},
          {key: 'issuedBy', label: 'Issuing Party', required: true},
          {key: 'receivedBy', label: 'Receiving Party', required: true},
          {key: 'linkedActivity', label: 'Linked WBS / Zone'},
          {key: 'issueDate', label: 'Issue Date', type: 'date', defaultValue: todayYmd()},
          {key: 'ackDate', label: 'Ack Date', type: 'date'},
          {key: 'status', label: 'Status', type: 'select', options: ['Open', 'Acknowledged', 'Completed']},
          {key: 'description', label: 'Instruction Details & Action Log', type: 'textarea', required: true},
        ]} />
      )}
      {k === 'b18-1711' && (
        <GenericCrudRegister store="finance" kind="b18_con_vo" title="Construction Variation Order Manager" filenamePrefix="variation-orders" fields={[
          {key: 'voRef', label: 'Variation Ref', required: true},
          {key: 'scopeDelta', label: 'Scope Change Summary', required: true},
          {key: 'originalQty', label: 'Original Qty', type: 'number', defaultValue: 0},
          {key: 'revisedQty', label: 'Revised Qty', type: 'number', defaultValue: 0},
          {key: 'costImpact', label: 'Cost Impact (+/-)', type: 'number', required: true, defaultValue: 0},
          {key: 'scheduleImpactDays', label: 'Schedule Days (+/-)', type: 'number', defaultValue: 0},
          {key: 'status', label: 'Status', type: 'select', options: ['Submitted', 'Approved', 'Rejected']},
          {key: 'approvalRef', label: 'Approval Reference'},
        ]} />
      )}
      {k === 'b18-1712' && <PaymentCertificateTool />}
      {k === 'b18-1713' && (
        <GenericCrudRegister
          store="finance"
          kind="b18_con_ret"
          title="Construction Retention Money Tracker"
          filenamePrefix="retention-ledger"
          fields={[
            {key: 'contractRef', label: 'Subcontract / IPC Ref', required: true},
            {key: 'retentionPct', label: 'Retention %', type: 'number', defaultValue: 5},
            {key: 'retainedAmount', label: 'Retained Amount', type: 'number', required: true, defaultValue: 0},
            {key: 'releasedAmount', label: 'Released Amount', type: 'number', defaultValue: 0},
            {key: 'releaseCondition', label: 'Release Milestone / DLP Date', defaultValue: '50% Practical Completion / 50% Final'},
            {key: 'targetReleaseDate', label: 'Expected Release', type: 'date', defaultValue: todayYmd()},
          ]}
          summaryMetrics={(items) => {
            const s = calcRetentionSummary(items.map((i) => ({retainedAmount: Number(i.retainedAmount || 0), releasedAmount: Number(i.releasedAmount || 0)})));
            return [
              {label: 'Total Retained', value: s.totalRetained.toFixed(2)},
              {label: 'Total Released', value: s.totalReleased.toFixed(2)},
              {label: 'Outstanding Held', value: s.outstandingBalance.toFixed(2)},
            ];
          }}
        />
      )}
    </ToolShell>
  );
}
