import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowDown, ArrowUp, CalendarPlus, Download, ExternalLink, Plus, RotateCcw, Trash2, Upload,
} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  buildCsv,
  buildSimpleIcs,
  pushSharedExpense,
  readFileAsDataUrlSafe,
  sanitizeAsciiPdf,
  todayYmd,
} from '../suite17-health/batch12PetEngines';
import {PDFDocument, StandardFonts, rgb} from 'pdf-lib';
import {
  calcCraftMaterialCost,
  calcFabricRequirement,
  calcKnittingRows,
  calcKnittingStitches,
  calcPatternScale,
  calcWcagContrast,
  convertCraftLength,
  exportCraftPdf,
  hexToRgbTuple,
  makeCraftId,
  type CraftLengthUnit,
  type FabricPieceInput,
} from './batch12CraftEngines';

const exportSvgToPng = (svgString: string, width: number, height: number, filename: string) => {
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

// #1151 Craft Project Planner
interface CraftProject {
  id: string;
  kind: 'b12_craft_project';
  title: string;
  description?: string;
  category: string;
  startDateYmd?: string;
  deadlineYmd: string;
  progressPct: number;
  budgetAmount: string;
  checklist: Array<{id: string; text: string; done: boolean}>;
  photoDataUrl?: string;
  notes: string;
}

const CraftProjectPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [projects, setProjects] = useState<CraftProject[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Knitting');
  const [startDateYmd, setStartDateYmd] = useState(todayYmd);
  const [deadlineYmd, setDeadlineYmd] = useState(todayYmd);
  const [budgetAmount, setBudgetAmount] = useState('45');
  const [checklistText, setChecklistText] = useState('Main yarn / fabric\nNeedles / hardware\nFinishing supplies');
  const [notes, setNotes] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>();
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<CraftProject>('toolState').then((all) => setProjects(all.filter((x) => x.kind === 'b12_craft_project')));
  }, []);

  const clearForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setCategory('Knitting');
    setStartDateYmd(todayYmd());
    setDeadlineYmd(todayYmd());
    setBudgetAmount('45');
    setChecklistText('Main yarn / fabric\nNeedles / hardware\nFinishing supplies');
    setNotes('');
    setPhotoDataUrl(undefined);
    setErr('');
  };

  const saveProject = async () => {
    if (!title.trim()) { setErr('Please enter a project name.'); return; }
    if (startDateYmd && deadlineYmd && deadlineYmd < startDateYmd) {
      setErr('Deadline date must be on or after the start date.');
      return;
    }
    const existing = editingId ? projects.find((x) => x.id === editingId) : undefined;
    const prevDoneMap = new Map((existing?.checklist || []).map((c) => [c.text.toLowerCase(), c.done]));
    const checklist = checklistText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((text) => ({id: makeCraftId('chk'), text, done: prevDoneMap.get(text.toLowerCase()) || false}));
    const doneCount = checklist.filter((c) => c.done).length;
    const progressPct = checklist.length ? Math.round((doneCount / checklist.length) * 100) : 0;

    const item: CraftProject = {
      id: editingId || makeCraftId('cproj'),
      kind: 'b12_craft_project',
      title: title.trim(),
      description: description.trim(),
      category,
      startDateYmd,
      deadlineYmd,
      progressPct,
      budgetAmount,
      checklist,
      photoDataUrl,
      notes,
    };
    await dbPut('toolState', item);
    setProjects((p) => (editingId ? p.map((x) => (x.id === editingId ? item : x)) : [item, ...p]));
    clearForm();
    showToast(editingId ? 'Craft project updated' : 'Craft project saved');
  };

  const toggleItem = async (proj: CraftProject, chkId: string) => {
    const checklist = proj.checklist.map((c) => (c.id === chkId ? {...c, done: !c.done} : c));
    const doneCount = checklist.filter((c) => c.done).length;
    const progressPct = checklist.length ? Math.round((doneCount / checklist.length) * 100) : proj.progressPct;
    const next = {...proj, checklist, progressPct};
    await dbPut('toolState', next);
    setProjects((p) => p.map((x) => (x.id === proj.id ? next : x)));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">{editingId ? 'Edit Craft Project' : 'New Craft Project'}</h3>
            {editingId && <button type="button" onClick={clearForm} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Cancel Edit</button>}
          </div>
          {err && <div className="p-2 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Project name * (Cable Knit Cardigan)" className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {['Knitting', 'Crochet', 'Sewing', 'Woodworking', 'Resin', 'Beading', 'Paper Craft', 'Candle / Soap', 'Other'].map((c) => <option key={c}>{c}</option>)}
            </select>
            <label className="flex items-center gap-1"><span className="text-[10px] text-slate-500">Start</span><input type="date" value={startDateYmd} onChange={(e) => setStartDateYmd(e.target.value)} className="flex-1 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="flex items-center gap-1"><span className="text-[10px] text-slate-500">Due</span><input type="date" value={deadlineYmd} onChange={(e) => setDeadlineYmd(e.target.value)} className="flex-1 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short project description / goal (gift, custom size, display piece)" className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label>Materials Checklist (1 per line)
              <textarea value={checklistText} onChange={(e) => setChecklistText(e.target.value)} rows={3} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <label>Project Notes
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Pattern ref, needle size, finish..." className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <div className="space-y-2">
              <label className="block">Estimated Budget ($)
                <input type="number" step="0.01" value={budgetAmount} onChange={(e) => setBudgetAmount(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </label>
              <label className="flex items-center gap-2 cursor-pointer px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 w-fit">
                <Upload className="w-3.5 h-3.5" /> Reference Photo
                <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setPhotoDataUrl(await readFileAsDataUrlSafe(f));
                }} />
              </label>
            </div>
          </div>
          <button type="button" onClick={saveProject} className="h-8 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Project' : 'Save Project'}</button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {projects.length === 0 ? (
            <div className="md:col-span-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-slate-500">
              No craft projects saved yet. Create a project with start/deadline dates, checklist, budget, and notes above.
            </div>
          ) : projects.map((p) => (
            <div key={p.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
              <div className="flex justify-between items-start gap-2">
                <div>
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold mr-2">{p.category}</span>
                  <strong className="text-sm">{p.title}</strong>
                  {p.description && <div className="text-slate-600 dark:text-slate-300 mt-0.5">{p.description}</div>}
                  <div className="text-slate-500 mt-0.5 font-mono">{p.startDateYmd ? `Start: ${p.startDateYmd} · ` : ''}Deadline: {p.deadlineYmd} · Budget: ${Number(p.budgetAmount || 0).toFixed(2)}</div>
                </div>
                <span className="font-mono font-bold text-blue-600">{p.progressPct}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div className="h-full bg-blue-600 transition-all" style={{width: `${p.progressPct}%`}} />
              </div>
              {p.photoDataUrl && <img src={p.photoDataUrl} alt={p.title} className="w-full h-28 object-cover rounded-lg border border-slate-200 dark:border-slate-700" />}
              <div className="space-y-1">
                {p.checklist.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={c.done} onChange={() => toggleItem(p, c.id)} />
                    <span className={c.done ? 'line-through text-slate-400' : ''}>{c.text}</span>
                  </label>
                ))}
              </div>
              {p.notes && <p className="text-slate-600 dark:text-slate-300">{p.notes}</p>}
              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={async () => {
                  await pushSharedExpense({description: `Craft Project: ${p.title} (${p.category})`, category: 'Craft Supplies', amount: Number(p.budgetAmount) || 0, dateYmd: todayYmd()});
                  showToast('Pushed to Expense Logbook (#448)');
                }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800">Push Budget (#448)</button>
                <button type="button" onClick={() => downloadText(buildSimpleIcs(`Craft Deadline: ${p.title}`, p.deadlineYmd, p.notes || p.category), `${p.title.toLowerCase().replace(/\s+/g, '-')}.ics`)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1"><CalendarPlus className="w-3 h-3" /> .ics</button>
                <button type="button" onClick={() => {
                  setEditingId(p.id);
                  setTitle(p.title);
                  setDescription(p.description || '');
                  setCategory(p.category);
                  setStartDateYmd(p.startDateYmd || todayYmd());
                  setDeadlineYmd(p.deadlineYmd);
                  setBudgetAmount(p.budgetAmount);
                  setChecklistText(p.checklist.map((c) => c.text).join('\n'));
                  setNotes(p.notes);
                  setPhotoDataUrl(p.photoDataUrl);
                  setErr('');
                }} className="ml-auto text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', p.id); setProjects((prev) => prev.filter((x) => x.id !== p.id)); if (editingId === p.id) clearForm(); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1152 Craft Materials Register
interface CraftMaterialItem {
  id: string;
  kind: 'b12_craft_material';
  name: string;
  category: string;
  swatchHex: string;
  qty: number;
  unit: string;
  unitCost: number;
  minStock: number;
  storageBin: string;
  notes?: string;
}

const CraftMaterialsRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<CraftMaterialItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Yarn');
  const [swatchHex, setSwatchHex] = useState('#3b82f6');
  const [qty, setQty] = useState('4');
  const [unit, setUnit] = useState('skeins');
  const [unitCost, setUnitCost] = useState('7.50');
  const [minStock, setMinStock] = useState('2');
  const [storageBin, setStorageBin] = useState('Shelf A · Bin 2');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<CraftMaterialItem>('toolState').then((all) => setItems(all.filter((x) => x.kind === 'b12_craft_material')));
  }, []);

  const clearForm = () => {
    setEditingId(null);
    setName('');
    setCategory('Yarn');
    setSwatchHex('#3b82f6');
    setQty('4');
    setUnit('skeins');
    setUnitCost('7.50');
    setMinStock('2');
    setStorageBin('Shelf A · Bin 2');
    setNotes('');
    setErr('');
  };

  const saveItem = async () => {
    if (!name.trim()) { setErr('Please enter a material name.'); return; }
    const item: CraftMaterialItem = {
      id: editingId || makeCraftId('cmat'),
      kind: 'b12_craft_material',
      name: name.trim(),
      category,
      swatchHex,
      qty: Number(qty) || 0,
      unit: unit || 'units',
      unitCost: Number(unitCost) || 0,
      minStock: Number(minStock) || 0,
      storageBin,
      notes: notes.trim(),
    };
    await dbPut('toolState', item);
    setItems((p) => (editingId ? p.map((x) => (x.id === editingId ? item : x)) : [item, ...p]));
    clearForm();
  };

  const adjustQty = async (item: CraftMaterialItem, delta: number) => {
    const next = {...item, qty: Math.max(0, Number((item.qty + delta).toFixed(2)))};
    await dbPut('toolState', next);
    setItems((p) => p.map((x) => (x.id === item.id ? next : x)));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">{editingId ? 'Edit Craft Material' : 'Add Craft Material / Stash Item'}</h3>
            <div className="flex gap-2">
              {editingId && <button type="button" onClick={clearForm} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Cancel Edit</button>}
              <button type="button" onClick={() => downloadText(
                buildCsv(['Name', 'Category', 'Hex', 'Qty', 'Unit', 'UnitCost', 'MinStock', 'Bin', 'Notes'], items.map((i) => [i.name, i.category, i.swatchHex, i.qty, i.unit, i.unitCost, i.minStock, i.storageBin, i.notes || ''])),
                'craft-materials.csv'
              )} className="text-blue-600 hover:underline flex items-center gap-1"><Download className="w-3.5 h-3.5" /> CSV</button>
            </div>
          </div>
          {err && <div className="p-2 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">{err}</div>}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Material name * (Merino Worsted)" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {['Yarn', 'Fabric', 'Wood', 'Resin', 'Beads', 'Paper', 'Paint', 'Hardware'].map((c) => <option key={c}>{c}</option>)}
            </select>
            <div className="flex items-center gap-2">
              <input type="color" value={swatchHex} onChange={(e) => setSwatchHex(e.target.value)} className="h-8 w-10 rounded border border-slate-300 dark:border-slate-700" />
              <span className="font-mono">{swatchHex}</span>
            </div>
            <label>Qty<input type="number" step="0.5" value={qty} onChange={(e) => setQty(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Unit<input value={unit} onChange={(e) => setUnit(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Unit Cost ($)<input type="number" step="0.01" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Min Alert<input type="number" step="0.5" value={minStock} onChange={(e) => setMinStock(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={storageBin} onChange={(e) => setStorageBin(e.target.value)} placeholder="Storage bin / shelf" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Dye lot / supplier / brand notes" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={saveItem} className="h-8 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Material' : 'Add Material'}</button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {items.length === 0 ? (
            <div className="md:col-span-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-slate-500">
              No craft materials catalogued yet. Track yarns, fabrics, hardware, storage bins, and low-stock thresholds above.
            </div>
          ) : items.map((it) => {
            const low = it.qty <= it.minStock;
            return (
              <div key={it.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg border border-slate-300 dark:border-slate-700 shrink-0" style={{backgroundColor: it.swatchHex}} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <strong className="truncate">{it.name}</strong>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{it.category}</span>
                    {low && <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-semibold">Low Stock</span>}
                  </div>
                  <div className="text-slate-500 font-mono">
                    {it.qty} {it.unit} · ${it.unitCost.toFixed(2)}/{it.unit} · Bin: {it.storageBin || '—'}
                  </div>
                  {it.notes && <div className="text-slate-500 truncate">{it.notes}</div>}
                </div>
                <div className="flex items-center gap-1 font-mono">
                  <button type="button" onClick={() => adjustQty(it, -1)} className="w-7 h-7 rounded border border-slate-300 dark:border-slate-700">-</button>
                  <button type="button" onClick={() => adjustQty(it, 1)} className="w-7 h-7 rounded border border-slate-300 dark:border-slate-700">+</button>
                  <button type="button" onClick={() => {
                    setEditingId(it.id);
                    setName(it.name);
                    setCategory(it.category);
                    setSwatchHex(it.swatchHex);
                    setQty(String(it.qty));
                    setUnit(it.unit);
                    setUnitCost(String(it.unitCost));
                    setMinStock(String(it.minStock));
                    setStorageBin(it.storageBin);
                    setNotes(it.notes || '');
                    setErr('');
                  }} className="px-1.5 text-blue-600 font-sans hover:underline">Edit</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); if (editingId === it.id) clearForm(); }} className="p-1 text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// #1153 Craft Material Cost Calculator
const CraftMaterialCostCalcTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [materialName, setMaterialName] = useState('Beeswax Flakes / Merino Yarn');
  const [purchaseQty, setPurchaseQty] = useState('1000');
  const [purchasePrice, setPurchasePrice] = useState('42.00');
  const [amountUsed, setAmountUsed] = useState('320');
  const [wastePct, setWastePct] = useState('10');
  const [fixedFees, setFixedFees] = useState('4.50');

  const res = calcCraftMaterialCost({
    materialName,
    purchaseQty: Number(purchaseQty),
    purchasePrice: Number(purchasePrice),
    amountUsed: Number(amountUsed),
    wastePct: Number(wastePct),
    fixedFees: Number(fixedFees),
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">Craft Material Cost &amp; Waste Calculator</h3>
            {onOpenTool && (
              <button type="button" onClick={() => onOpenTool('conv-length')} className="text-blue-600 hover:underline flex items-center gap-1">
                Length Converter (#001) <ExternalLink className="w-3 h-3" />
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <label className="sm:col-span-3">Material Name<input value={materialName} onChange={(e) => setMaterialName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Purchase Pack Qty (g/m/units)<input type="number" step="0.1" value={purchaseQty} onChange={(e) => setPurchaseQty(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Purchase Pack Price ($)<input type="number" step="0.01" value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Amount Used in Project<input type="number" step="0.1" value={amountUsed} onChange={(e) => setAmountUsed(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Waste Allowance (%)<input type="number" step="1" value={wastePct} onChange={(e) => setWastePct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Fixed / Shipping Fees ($)<input type="number" step="0.01" value={fixedFees} onChange={(e) => setFixedFees(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Unit Cost / Consumed</div><div className="text-base font-bold mt-1">${res.unitCost} · {res.amountConsumed}</div></div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Base + Waste</div><div className="text-base font-bold mt-1">${res.baseCost} + ${res.wasteCost}</div></div>
            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30"><div className="text-blue-600">Est. Material Cost</div><div className="text-base font-bold mt-1">${res.estimatedMaterialCost}</div></div>
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30"><div className="text-emerald-700">Remaining Pack Value</div><div className="text-base font-bold mt-1">${res.remainingMaterialValue}</div></div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 space-y-1 font-mono text-[11px]">
            {res.steps.map((s, i) => <div key={i}>{i + 1}. {s}</div>)}
            <div className="text-slate-500 pt-1 font-sans">{res.roundingNote}</div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1154 Fabric Requirement Calculator
const FabricRequirementCalcTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [unit, setUnit] = useState<'cm' | 'in'>('cm');
  const [pieces, setPieces] = useState<FabricPieceInput[]>([
    {name: 'Front / Back Panel', widthCm: 52, lengthCm: 70, qty: 2},
    {name: 'Sleeve', widthCm: 36, lengthCm: 58, qty: 2},
    {name: 'Pocket', widthCm: 18, lengthCm: 20, qty: 2},
  ]);
  const [boltWidthCm, setBoltWidthCm] = useState(140);
  const [seamAllowanceCm, setSeamAllowanceCm] = useState(1.5);
  const [repeatCm, setRepeatCm] = useState(0);

  const res = calcFabricRequirement({
    pieces,
    boltWidthCm,
    seamAllowanceCm,
    repeatCm,
  });

  const disp = (cm: number) => (unit === 'cm' ? cm : convertCraftLength(cm, 'cm', 'in'));
  const toCm = (v: number) => (unit === 'cm' ? v : convertCraftLength(v, 'in', 'cm'));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200">
          Layout Notice: Calculates straight grain-aligned strip requirements from rectangular piece bounds and pattern repeat. Does not guarantee diagonal/bias-cut or directional nap nesting savings.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">Bolt &amp; Allowance Settings</h3>
            <div className="flex items-center gap-2">
              <select value={unit} onChange={(e) => setUnit(e.target.value as 'cm' | 'in')} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                <option value="cm">Metric (cm)</option>
                <option value="in">Imperial (in)</option>
              </select>
              {onOpenTool && (
                <button type="button" onClick={() => onOpenTool('conv-length')} className="text-blue-600 hover:underline flex items-center gap-1">
                  Length Converter (#001) <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label>Bolt Width ({unit})<input type="number" step="0.5" value={disp(boltWidthCm)} onChange={(e) => setBoltWidthCm(toCm(Number(e.target.value)))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Seam Allowance ({unit})<input type="number" step="0.1" value={disp(seamAllowanceCm)} onChange={(e) => setSeamAllowanceCm(toCm(Number(e.target.value)))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Pattern Repeat ({unit})<input type="number" step="0.5" value={disp(repeatCm)} onChange={(e) => setRepeatCm(toCm(Number(e.target.value)))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="space-y-2">
            {pieces.map((p, idx) => (
              <div key={idx} className="grid grid-cols-5 gap-2 items-center">
                <input value={p.name} onChange={(e) => setPieces((prev) => prev.map((x, i) => (i === idx ? {...x, name: e.target.value} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" step="0.5" value={disp(p.widthCm)} onChange={(e) => setPieces((prev) => prev.map((x, i) => (i === idx ? {...x, widthCm: toCm(Number(e.target.value))} : x)))} title={`Width (${unit})`} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" step="0.5" value={disp(p.lengthCm)} onChange={(e) => setPieces((prev) => prev.map((x, i) => (i === idx ? {...x, lengthCm: toCm(Number(e.target.value))} : x)))} title={`Length (${unit})`} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <div className="flex gap-1">
                  <input type="number" min={1} value={p.qty} onChange={(e) => setPieces((prev) => prev.map((x, i) => (i === idx ? {...x, qty: Number(e.target.value)} : x)))} title="Qty" className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  <button type="button" onClick={() => setPieces((prev) => prev.filter((_, i) => i !== idx))} className="px-2 text-rose-600">×</button>
                </div>
              </div>
            ))}
            <button type="button" onClick={() => setPieces((p) => [...p, {name: 'Piece', widthCm: 30, lengthCm: 30, qty: 1}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1"><Plus className="w-3 h-3" /> Add Piece</button>
          </div>
          <div className="grid grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Linear ({unit})</div><div className="text-base font-bold">{disp(res.totalLengthCm)} {unit}</div></div>
            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30"><div className="text-blue-600">Meters Needed</div><div className="text-base font-bold">{res.totalMeters} m</div></div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Yards Needed</div><div className="text-base font-bold">{res.totalYards} yd</div></div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono text-[11px] space-y-1">
            {res.steps.map((s, i) => <div key={i}>{s}</div>)}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1155 Sewing Measurement Worksheet
const SEWING_TEMPLATES: Record<string, Array<{label: string; valueCm: number}>> = {
  Adult: [
    {label: 'Bust / Chest', valueCm: 92},
    {label: 'Waist', valueCm: 76},
    {label: 'Hip', valueCm: 98},
    {label: 'Shoulder Width', valueCm: 41},
    {label: 'Sleeve Length', valueCm: 60},
    {label: 'Inseam', valueCm: 78},
  ],
  Child: [
    {label: 'Chest', valueCm: 64},
    {label: 'Waist', valueCm: 58},
    {label: 'Hip', valueCm: 66},
    {label: 'Back Length', valueCm: 32},
    {label: 'Sleeve Length', valueCm: 42},
  ],
  HomeDecor: [
    {label: 'Window Width', valueCm: 140},
    {label: 'Window Drop', valueCm: 210},
    {label: 'Cushion Width', valueCm: 45},
    {label: 'Cushion Depth', valueCm: 45},
  ],
};

interface SavedSewingSheet {
  id: string;
  kind: 'b12_craft_sewing_sheet';
  personName: string;
  dateYmd: string;
  unit: 'cm' | 'in';
  fields: Array<{label: string; valueCm: number}>;
  notes: string;
}

const SewingMeasurementWorksheetTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [savedSheets, setSavedSheets] = useState<SavedSewingSheet[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [personName, setPersonName] = useState('Tailor Sheet #1');
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [unit, setUnit] = useState<'cm' | 'in'>('cm');
  const [fields, setFields] = useState(SEWING_TEMPLATES.Adult);
  const [notes, setNotes] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<SavedSewingSheet>('toolState').then((all) => setSavedSheets(all.filter((x) => x.kind === 'b12_craft_sewing_sheet')));
  }, []);

  const saveSheet = async () => {
    if (!personName.trim()) { setErr('Please enter a person / project sheet name.'); return; }
    const rec: SavedSewingSheet = {
      id: editingId || makeCraftId('sew'),
      kind: 'b12_craft_sewing_sheet',
      personName: personName.trim(),
      dateYmd,
      unit,
      fields,
      notes: notes.trim(),
    };
    await dbPut('toolState', rec);
    setSavedSheets((p) => (editingId ? p.map((x) => (x.id === editingId ? rec : x)) : [rec, ...p]));
    setEditingId(null);
    setErr('');
    showToast('Measurement sheet saved');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          {err && <div className="p-2 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">{err}</div>}
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div className="flex flex-wrap gap-2 items-center">
              <input value={personName} onChange={(e) => setPersonName(e.target.value)} placeholder="Person / Project name *" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold" />
              <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {Object.keys(SEWING_TEMPLATES).map((k) => (
                <button key={k} type="button" onClick={() => setFields(SEWING_TEMPLATES[k])} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">{k}</button>
              ))}
              <select value={unit} onChange={(e) => setUnit(e.target.value as 'cm' | 'in')} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                <option value="cm">cm</option><option value="in">in</option>
              </select>
              <button type="button" onClick={saveSheet} className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold">{editingId ? 'Update' : 'Save Sheet'}</button>
              {editingId && <button type="button" onClick={() => setEditingId(null)} className="px-2 py-1 rounded border border-slate-300">Cancel</button>}
              <button type="button" onClick={() => downloadText(
                `${personName} (${dateYmd}, ${unit})\n` + fields.map((f) => `${f.label}: ${convertCraftLength(f.valueCm, 'cm', unit)} ${unit}`).join('\n') + (notes ? `\nNotes: ${notes}` : ''),
                'sewing-measurements.txt'
              )} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">TXT</button>
              <button type="button" onClick={async () => {
                const bytes = await exportCraftPdf('Sewing Measurement Worksheet', `${personName} · ${dateYmd}`, [
                  {heading: `Measurements (${unit})`, lines: fields.map((f) => `${f.label}: ${convertCraftLength(f.valueCm, 'cm', unit)} ${unit}`)},
                  ...(notes ? [{heading: 'Notes', lines: [notes]}] : []),
                ]);
                downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), 'sewing-measurements.pdf');
              }} className="px-2.5 py-1 rounded bg-blue-600 text-white font-semibold">PDF</button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {fields.map((f, idx) => (
              <div key={idx} className="flex items-center gap-2 p-2 rounded bg-slate-50 dark:bg-slate-950">
                <span className="flex-1 font-medium">{f.label}</span>
                <input
                  type="number"
                  step="0.5"
                  value={convertCraftLength(f.valueCm, 'cm', unit)}
                  onChange={(e) => {
                    const cm = convertCraftLength(Number(e.target.value), unit, 'cm');
                    setFields((p) => p.map((x, i) => (i === idx ? {...x, valueCm: cm} : x)));
                  }}
                  className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                />
                <span className="font-mono text-slate-500 w-6">{unit}</span>
                <button type="button" onClick={() => setFields((p) => p.filter((_, i) => i !== idx))} className="text-rose-600">×</button>
              </div>
            ))}
          </div>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ease, posture, fit or fabric allowance notes..." className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex gap-2">
            <input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="Add custom measurement label (e.g. Neckline Drop)" className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={() => { if (!newLabel.trim()) return; setFields((p) => [...p, {label: newLabel.trim(), valueCm: 25}]); setNewLabel(''); }} className="h-8 px-3 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium">Add Field</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Saved Measurement Worksheets ({savedSheets.length})</h3>
          {savedSheets.length === 0 ? (
            <div className="p-4 text-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No saved worksheets yet. Click Save Sheet above to store one in IndexedDB.</div>
          ) : savedSheets.map((s) => (
            <div key={s.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 flex justify-between items-center gap-2">
              <div>
                <strong>{s.personName}</strong> · <span className="font-mono">{s.dateYmd}</span> ({s.fields.length} measurements, {s.unit})
                {s.notes && <div className="text-slate-500">{s.notes}</div>}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => {
                  setEditingId(s.id);
                  setPersonName(s.personName);
                  setDateYmd(s.dateYmd);
                  setUnit(s.unit);
                  setFields(s.fields);
                  setNotes(s.notes);
                }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', s.id); setSavedSheets((p) => p.filter((x) => x.id !== s.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1156 Sewing Pattern Scale Calculator
const SewingPatternScaleTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [scaleMode, setScaleMode] = useState<'measure' | 'ratio'>('measure');
  const [originalSize, setOriginalSize] = useState('92');
  const [targetSize, setTargetSize] = useState('102');
  const [originalScale, setOriginalScale] = useState('12');
  const [desiredScale, setDesiredScale] = useState('6');
  const [pieces, setPieces] = useState([
    {name: 'Bodice Front', width: 28, height: 42},
    {name: 'Sleeve Panel', width: 22, height: 56},
  ]);

  const res = scaleMode === 'measure'
    ? calcPatternScale(Number(originalSize), Number(targetSize))
    : calcPatternScale(Number(desiredScale), Number(originalScale)); // e.g. 1:12 -> 1:6 means 200% (12/6)

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <h3 className="font-bold text-sm">Pattern Scaling &amp; Print Resize Factor</h3>
          <div className="flex gap-1.5">
            <button type="button" onClick={() => setScaleMode('measure')} className={`px-2.5 py-1 rounded border ${scaleMode === 'measure' ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>By Measurement</button>
            <button type="button" onClick={() => setScaleMode('ratio')} className={`px-2.5 py-1 rounded border ${scaleMode === 'ratio' ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>By Scale Ratio (1:N)</button>
          </div>
        </div>
        {scaleMode === 'measure' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label>Original Pattern Measurement (cm or in)<input type="number" step="0.1" value={originalSize} onChange={(e) => setOriginalSize(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Desired Target Measurement<input type="number" step="0.1" value={targetSize} onChange={(e) => setTargetSize(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label>Original Scale Denominator (1 : N)<input type="number" step="0.5" value={originalScale} onChange={(e) => setOriginalScale(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Desired Scale Denominator (1 : M)<input type="number" step="0.5" value={desiredScale} onChange={(e) => setDesiredScale(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
        )}
        <div className="grid grid-cols-3 gap-3 font-mono">
          <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30"><div className="text-blue-600">Print / Copy Scale</div><div className="text-lg font-bold">{res.scalePct}%</div></div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Scale Multiplier</div><div className="text-lg font-bold">×{res.ratio}</div></div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Net Change</div><div className="text-lg font-bold">{res.changePct >= 0 ? `+${res.changePct}%` : `${res.changePct}%`}</div></div>
        </div>
        <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="flex justify-between items-center">
            <strong>Pattern Pieces Resulting Dimensions</strong>
            <button type="button" onClick={() => setPieces((p) => [...p, {name: `Piece ${p.length + 1}`, width: 20, height: 25}])} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Piece</button>
          </div>
          {pieces.map((pc, idx) => (
            <div key={idx} className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-center p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono">
              <input value={pc.name} onChange={(e) => setPieces((prev) => prev.map((x, i) => (i === idx ? {...x, name: e.target.value} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-sans" />
              <label className="flex items-center gap-1">W<input type="number" step="0.5" value={pc.width} onChange={(e) => setPieces((prev) => prev.map((x, i) => (i === idx ? {...x, width: Number(e.target.value)} : x)))} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" /></label>
              <label className="flex items-center gap-1">H<input type="number" step="0.5" value={pc.height} onChange={(e) => setPieces((prev) => prev.map((x, i) => (i === idx ? {...x, height: Number(e.target.value)} : x)))} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" /></label>
              <div className="text-blue-600 font-bold">→ {(pc.width * res.ratio).toFixed(2)} × {(pc.height * res.ratio).toFixed(2)}</div>
              {pieces.length > 1 && <button type="button" onClick={() => setPieces((prev) => prev.filter((_, i) => i !== idx))} className="text-rose-600 text-right font-sans">Remove</button>}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1157 Knitting Stitch Calculator
const KnittingStitchCalcTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [stsPerSpan, setStsPerSpan] = useState('22');
  const [spanLen, setSpanLen] = useState('10');
  const [targetWidth, setTargetWidth] = useState('52');
  const [repeatMultiple, setRepeatMultiple] = useState('4');
  const [repeatOffset, setRepeatOffset] = useState('2');
  const [rounding, setRounding] = useState<'nearest' | 'up' | 'down'>('nearest');
  const [unit, setUnit] = useState<'cm' | 'in'>('cm');

  const res = calcKnittingStitches({
    stitchesPerSpan: Number(stsPerSpan),
    spanLen: Number(spanLen),
    targetWidth: Number(targetWidth),
    repeatMultiple: Number(repeatMultiple),
    repeatOffset: Number(repeatOffset),
    rounding,
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-sm">Gauge &amp; Stitch Repeat Cast-On Calculator</h3>
          <select value={unit} onChange={(e) => { const u = e.target.value as 'cm' | 'in'; setUnit(u); setSpanLen(u === 'cm' ? '10' : '4'); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="cm">Metric (10 cm gauge)</option><option value="in">Imperial (4 in gauge)</option>
          </select>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <label>Gauge Stitches per {spanLen} {unit}<input type="number" step="0.5" value={stsPerSpan} onChange={(e) => setStsPerSpan(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Gauge Span ({unit})<input type="number" step="0.5" value={spanLen} onChange={(e) => setSpanLen(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Target Piece Width ({unit})<input type="number" step="0.5" value={targetWidth} onChange={(e) => setTargetWidth(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Stitch Multiple (k×)<input type="number" min={1} value={repeatMultiple} onChange={(e) => setRepeatMultiple(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Plus Edge Offset (+n)<input type="number" min={0} value={repeatOffset} onChange={(e) => setRepeatOffset(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Rounding<select value={rounding} onChange={(e) => setRounding(e.target.value as 'nearest' | 'up' | 'down')} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="nearest">Nearest</option><option value="up">Round Up</option><option value="down">Round Down</option></select></label>
        </div>
        <div className="grid grid-cols-3 gap-3 font-mono">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Raw Stitches</div><div className="text-base font-bold">{res.rawStitches} sts</div></div>
          <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30"><div className="text-blue-600">Adjusted Cast-On</div><div className="text-lg font-bold">{res.roundedStitches} sts</div></div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Actual Knit Width</div><div className="text-base font-bold">{res.finalWidth} {unit}</div></div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1158 Knitting Row Calculator
const KnittingRowCalcTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rowsPerSpan, setRowsPerSpan] = useState('30');
  const [spanLen, setSpanLen] = useState('10');
  const [targetLength, setTargetLength] = useState('42');
  const [shapingDelta, setShapingDelta] = useState('14');

  const res = calcKnittingRows({
    rowsPerSpan: Number(rowsPerSpan),
    spanLen: Number(spanLen),
    targetLength: Number(targetLength),
    shapingDelta: Number(shapingDelta),
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <h3 className="font-bold text-sm">Row Count &amp; Increase/Decrease Shaping Intervals</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Gauge Rows per Span<input type="number" step="0.5" value={rowsPerSpan} onChange={(e) => setRowsPerSpan(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Gauge Span (cm/in)<input type="number" step="0.5" value={spanLen} onChange={(e) => setSpanLen(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Target Piece Length<input type="number" step="0.5" value={targetLength} onChange={(e) => setTargetLength(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Shaping Events Needed<input type="number" min={0} value={shapingDelta} onChange={(e) => setShapingDelta(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        <div className="grid grid-cols-2 gap-3 font-mono">
          <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30"><div className="text-blue-600">Total Rows Needed</div><div className="text-lg font-bold">{res.totalRows} rows</div></div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Shaping Cadence</div><div className="text-lg font-bold">{res.shapingIntervalRows ? `Every ${res.shapingIntervalRows} row(s)` : 'No shaping events'}</div></div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1159 Crochet Pattern Counter
interface CrochetCounterRecord {
  id: string;
  kind: 'b12_crochet_counter';
  name: string;
  rowCount: number;
  targetRows: number;
  stitchCount?: number;
  targetStitches?: number;
  repeatLen: number;
  history: Array<{rowCount: number; stitchCount: number}>;
}

const CrochetCounterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [counters, setCounters] = useState<CrochetCounterRecord[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [targetRows, setTargetRows] = useState('40');
  const [targetStitches, setTargetStitches] = useState('120');
  const [repeatLen, setRepeatLen] = useState('4');
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<CrochetCounterRecord>('toolState').then((all) => setCounters(all.filter((x) => x.kind === 'b12_crochet_counter')));
  }, []);

  const clearForm = () => {
    setEditingId(null);
    setNewName('');
    setTargetRows('40');
    setTargetStitches('120');
    setRepeatLen('4');
    setErr('');
  };

  const saveCounter = async () => {
    if (!newName.trim()) { setErr('Please enter a project / counter name.'); return; }
    const existing = editingId ? counters.find((x) => x.id === editingId) : undefined;
    const item: CrochetCounterRecord = {
      id: editingId || makeCraftId('croc'),
      kind: 'b12_crochet_counter',
      name: newName.trim(),
      rowCount: existing?.rowCount ?? 0,
      targetRows: Math.max(1, Number(targetRows) || 20),
      stitchCount: existing?.stitchCount ?? 0,
      targetStitches: Math.max(1, Number(targetStitches) || 100),
      repeatLen: Math.max(1, Number(repeatLen) || 4),
      history: existing?.history ?? [],
    };
    await dbPut('toolState', item);
    setCounters((p) => (editingId ? p.map((x) => (x.id === editingId ? item : x)) : [item, ...p]));
    clearForm();
  };

  const stepCounter = async (c: CrochetCounterRecord, rowDelta: number, stitchDelta: number) => {
    const prevRows = c.rowCount;
    const prevSts = c.stitchCount ?? 0;
    const nextRows = Math.max(0, prevRows + rowDelta);
    const nextSts = Math.max(0, prevSts + stitchDelta);
    const prevHist = Array.isArray(c.history) ? c.history : [];
    const next: CrochetCounterRecord = {
      ...c,
      rowCount: nextRows,
      stitchCount: nextSts,
      history: [...prevHist.slice(-29), {rowCount: prevRows, stitchCount: prevSts}],
    };
    await dbPut('toolState', next);
    setCounters((p) => p.map((x) => (x.id === c.id ? next : x)));
  };

  const undoCounter = async (c: CrochetCounterRecord) => {
    if (!c.history?.length) return;
    const prevRaw = c.history[c.history.length - 1] as unknown;
    const prevRow = typeof prevRaw === 'number' ? prevRaw : (prevRaw as {rowCount: number}).rowCount;
    const prevSt = typeof prevRaw === 'number' ? (c.stitchCount ?? 0) : (prevRaw as {stitchCount: number}).stitchCount;
    const next: CrochetCounterRecord = {...c, rowCount: prevRow, stitchCount: prevSt, history: c.history.slice(0, -1)};
    await dbPut('toolState', next);
    setCounters((p) => p.map((x) => (x.id === c.id ? next : x)));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          {err && <div className="p-2 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">{err}</div>}
          <div className="flex flex-wrap gap-2 items-end">
            <label className="flex-1 min-w-[160px]">Project / Counter Name *<input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Blanket Rows / Sleeve A" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label className="w-24">Target Rows<input type="number" value={targetRows} onChange={(e) => setTargetRows(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="w-24">Target Sts<input type="number" value={targetStitches} onChange={(e) => setTargetStitches(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="w-24">Repeat Rows<input type="number" value={repeatLen} onChange={(e) => setRepeatLen(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <button type="button" onClick={saveCounter} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update' : 'Add Counter'}</button>
            {editingId && <button type="button" onClick={clearForm} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {counters.length === 0 ? (
            <div className="md:col-span-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-slate-500">
              No crochet or knitting counters created yet. Add a named counter above to track stitches &amp; rows.
            </div>
          ) : counters.map((c) => {
            const repeatPos = (c.rowCount % c.repeatLen) + 1;
            const pct = Math.min(100, Math.round((c.rowCount / c.targetRows) * 100));
            const stCount = c.stitchCount ?? 0;
            const stTarget = c.targetStitches ?? 100;
            return (
              <div key={c.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <div className="flex justify-between items-center">
                  <strong className="text-sm">{c.name}</strong>
                  <span className="font-mono text-slate-500">Repeat row {repeatPos}/{c.repeatLen} · {pct}%</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold text-slate-500 text-center">Rows</div>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => stepCounter(c, -1, 0)} className="w-12 h-14 rounded-xl border border-slate-300 dark:border-slate-700 text-xl font-bold hover:bg-slate-50 dark:hover:bg-slate-800">-</button>
                      <div className="flex-1 text-center font-mono">
                        <div className="text-3xl font-bold">{c.rowCount}</div>
                        <div className="text-[11px] text-slate-500">/ {c.targetRows}</div>
                      </div>
                      <button type="button" onClick={() => stepCounter(c, 1, 0)} className="w-12 h-14 rounded-xl bg-blue-600 text-white text-xl font-bold hover:bg-blue-700">+</button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold text-slate-500 text-center">Stitches</div>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => stepCounter(c, 0, -1)} className="w-12 h-14 rounded-xl border border-slate-300 dark:border-slate-700 text-xl font-bold hover:bg-slate-50 dark:hover:bg-slate-800">-</button>
                      <div className="flex-1 text-center font-mono">
                        <div className="text-3xl font-bold">{stCount}</div>
                        <div className="text-[11px] text-slate-500">/ {stTarget}</div>
                      </div>
                      <button type="button" onClick={() => stepCounter(c, 0, 1)} className="w-12 h-14 rounded-xl bg-emerald-600 text-white text-xl font-bold hover:bg-emerald-700">+</button>
                    </div>
                  </div>
                </div>
                <div className="flex justify-between items-center pt-1 border-t border-slate-100 dark:border-slate-800">
                  <button type="button" disabled={!c.history?.length} onClick={() => undoCounter(c)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40 flex items-center gap-1"><RotateCcw className="w-3 h-3" /> Undo</button>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => {
                      setEditingId(c.id);
                      setNewName(c.name);
                      setTargetRows(String(c.targetRows));
                      setTargetStitches(String(c.targetStitches ?? 120));
                      setRepeatLen(String(c.repeatLen));
                      setErr('');
                    }} className="text-blue-600 hover:underline">Edit</button>
                    <button type="button" onClick={async () => { await dbDelete('toolState', c.id); setCounters((p) => p.filter((x) => x.id !== c.id)); if (editingId === c.id) clearForm(); }} className="text-rose-600 hover:underline">Delete</button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

const colLabel = (idx: number): string => {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  if (idx < 26) return letters[idx];
  return `${letters[Math.floor(idx / 26) - 1]}${letters[idx % 26]}`;
};

// #1160 Beading Pattern Designer
const BeadingPatternDesignerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState(10);
  const [cols, setCols] = useState(16);
  const [beadMm, setBeadMm] = useState('2.0');
  const [palette, setPalette] = useState(['#1e293b', '#2563eb', '#f59e0b', '#e11d48', '#10b981', '#ffffff']);
  const [activeColor, setActiveColor] = useState('#2563eb');
  const [grid, setGrid] = useState<string[]>(() => Array(10 * 16).fill('#ffffff'));
  const [undoStack, setUndoStack] = useState<string[][]>([]);
  const [redoStack, setRedoStack] = useState<string[][]>([]);

  const resizeGrid = (r: number, c: number) => {
    const nr = Math.max(4, Math.min(28, r));
    const nc = Math.max(4, Math.min(36, c));
    setRows(nr);
    setCols(nc);
    setGrid(Array(nr * nc).fill('#ffffff'));
    setUndoStack([]);
    setRedoStack([]);
  };

  const paintCell = (idx: number) => {
    if (grid[idx] === activeColor) return;
    setUndoStack((u) => [...u.slice(-24), grid]);
    setRedoStack([]);
    setGrid((g) => g.map((val, i) => (i === idx ? activeColor : val)));
  };

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    grid.forEach((hex) => map.set(hex, (map.get(hex) || 0) + 1));
    return Array.from(map.entries());
  }, [grid]);

  const buildBeadSvg = () => {
    const cell = 18;
    const padL = 28;
    const padT = 26;
    const w = cols * cell + padL + 16;
    const h = rows * cell + padT + 16;
    const colHdrs = Array.from({length: cols}, (_, c) =>
      `<text x="${padL + c * cell + cell / 2 - 4}" y="17" font-size="9" font-family="monospace" fill="#475569">${colLabel(c)}</text>`
    ).join('');
    const rowHdrs = Array.from({length: rows}, (_, r) =>
      `<text x="6" y="${padT + r * cell + 12}" font-size="9" font-family="monospace" fill="#475569">${r + 1}</text>`
    ).join('');
    const rects = grid.map((hex, i) => {
      const r = Math.floor(i / cols);
      const c = i % cols;
      return `<rect x="${padL + c * cell}" y="${padT + r * cell}" width="${cell - 2}" height="${cell - 2}" rx="4" fill="${hex}" stroke="#94a3b8" stroke-width="1"/>`;
    }).join('');
    return {svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#f8fafc"/>${colHdrs}${rowHdrs}${rects}</svg>`, w, h};
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2 items-center justify-between">
            <div className="flex items-center gap-2">
              <label>Rows <input type="number" value={rows} onChange={(e) => resizeGrid(Number(e.target.value), cols)} className="w-14 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Cols <input type="number" value={cols} onChange={(e) => resizeGrid(rows, Number(e.target.value))} className="w-14 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Bead mm <input value={beadMm} onChange={(e) => setBeadMm(e.target.value)} className="w-14 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <div className="flex flex-wrap gap-1.5 items-center">
              <button type="button" disabled={!undoStack.length} onClick={() => { const prev = undoStack[undoStack.length - 1]; setRedoStack((r) => [...r, grid]); setUndoStack((u) => u.slice(0, -1)); setGrid(prev); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Undo</button>
              <button type="button" disabled={!redoStack.length} onClick={() => { const nxt = redoStack[redoStack.length - 1]; setUndoStack((u) => [...u, grid]); setRedoStack((r) => r.slice(0, -1)); setGrid(nxt); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Redo</button>
              <button type="button" onClick={() => { const {svg} = buildBeadSvg(); downloadText(svg, 'beading-pattern.svg', 'image/svg+xml'); }} className="px-2.5 py-1 rounded bg-blue-600 text-white font-semibold">SVG</button>
              <button type="button" onClick={() => { const {svg, w, h} = buildBeadSvg(); exportSvgToPng(svg, w * 2, h * 2, 'beading-pattern.png'); }} className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold">PNG</button>
              <button type="button" onClick={() => downloadText(buildCsv(['ColorHex', 'BeadCount'], counts), 'bead-tally.csv')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">CSV Tally</button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 items-center">
            <span>Palette:</span>
            {palette.map((hex) => (
              <button key={hex} type="button" onClick={() => setActiveColor(hex)} className={`w-7 h-7 rounded-md border-2 ${activeColor === hex ? 'border-blue-600 scale-110' : 'border-slate-300'}`} style={{backgroundColor: hex}} />
            ))}
            <input type="color" value={activeColor} onChange={(e) => { setActiveColor(e.target.value); if (!palette.includes(e.target.value)) setPalette((p) => [...p, e.target.value]); }} className="h-7 w-9 rounded border border-slate-300" />
            <span className="font-mono text-slate-500 ml-2">Est. Panel: {(cols * Number(beadMm || 2)).toFixed(1)} × {(rows * Number(beadMm || 2)).toFixed(1)} mm</span>
          </div>

          <div className="overflow-x-auto pb-2">
            <div className="inline-block p-2 rounded-lg bg-slate-100 dark:bg-slate-950 font-mono text-[10px]">
              <div className="flex gap-0.5 pl-6 mb-0.5">
                {Array.from({length: cols}, (_, c) => (
                  <div key={c} className="w-5 text-center text-slate-500 font-semibold">{colLabel(c)}</div>
                ))}
              </div>
              {Array.from({length: rows}, (_, r) => (
                <div key={r} className="flex items-center gap-0.5 mb-0.5">
                  <div className="w-5 text-right pr-1 text-slate-500 font-semibold">{r + 1}</div>
                  {Array.from({length: cols}, (_, c) => {
                    const idx = r * cols + c;
                    return (
                      <button key={idx} type="button" onClick={() => paintCell(idx)} className="w-5 h-5 rounded-sm border border-slate-300 dark:border-slate-700" style={{backgroundColor: grid[idx]}} title={`${colLabel(c)}${r + 1}`} />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {counts.map(([hex, n]) => (
              <span key={hex} className="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-slate-200 dark:border-slate-800 font-mono">
                <span className="w-3 h-3 rounded-sm border border-slate-400" style={{backgroundColor: hex}} /> {hex}: <strong>{n}</strong>
              </span>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1161 Craft Colour Palette Builder
const CraftColorPaletteBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [title, setTitle] = useState('Autumn Wool & Linen Palette');
  const [swatches, setSwatches] = useState([
    {name: 'Terracotta', hex: '#c2410c'},
    {name: 'Oatmeal', hex: '#fef3c7'},
    {name: 'Forest Moss', hex: '#166534'},
    {name: 'Slate Navy', hex: '#1e293b'},
  ]);
  const [newName, setNewName] = useState('');
  const [newHex, setNewHex] = useState('#7c3aed');

  const move = (idx: number, dir: -1 | 1) => {
    const j = idx + dir;
    if (j < 0 || j >= swatches.length) return;
    const copy = [...swatches];
    [copy[idx], copy[j]] = [copy[j], copy[idx]];
    setSwatches(copy);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold" />
          <div className="flex gap-2">
            {onOpenTool && (
              <button type="button" onClick={() => onOpenTool('web-layout')} className="text-blue-600 hover:underline flex items-center gap-1">
                WCAG Contrast Tool (Suite 22) <ExternalLink className="w-3 h-3" />
              </button>
            )}
            <button type="button" onClick={() => downloadText(JSON.stringify({title, swatches}, null, 2), 'craft-palette.json', 'application/json')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">JSON</button>
            <button type="button" onClick={() => {
              const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${swatches.length * 100}" height="120">${swatches.map((s, i) => `<rect x="${i * 100}" y="0" width="100" height="90" fill="${s.hex}"/><text x="${i * 100 + 8}" y="110" font-size="11" font-family="sans-serif">${s.hex}</text>`).join('')}</svg>`;
              downloadText(svg, 'craft-palette.svg', 'image/svg+xml');
            }} className="px-2.5 py-1 rounded bg-blue-600 text-white font-semibold">SVG</button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {swatches.map((s, i) => {
            const [r, g, b] = hexToRgbTuple(s.hex);
            const cWhite = calcWcagContrast(s.hex, '#ffffff');
            const cBlack = calcWcagContrast(s.hex, '#000000');
            return (
              <div key={`${s.hex}-${i}`} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center gap-3">
                <div className="w-12 h-12 rounded-lg border border-slate-300 shrink-0" style={{backgroundColor: s.hex}} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold">{s.name}</div>
                  <div className="font-mono text-slate-500">{s.hex} · rgb({r},{g},{b})</div>
                  <div className="font-mono text-[10px] text-slate-500">Contrast vs W: {cWhite}:1 · vs B: {cBlack}:1</div>
                </div>
                <div className="flex flex-col gap-1">
                  <button type="button" onClick={() => move(i, -1)} className="p-0.5 rounded border border-slate-300"><ArrowUp className="w-3 h-3" /></button>
                  <button type="button" onClick={() => move(i, 1)} className="p-0.5 rounded border border-slate-300"><ArrowDown className="w-3 h-3" /></button>
                </div>
                <button type="button" onClick={() => setSwatches((p) => p.filter((_, idx) => idx !== i))} className="text-rose-600">×</button>
              </div>
            );
          })}
        </div>
        <div className="flex gap-2">
          <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Swatch name" className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="color" value={newHex} onChange={(e) => setNewHex(e.target.value)} className="h-8 w-10 rounded border" />
          <button type="button" onClick={() => { setSwatches((p) => [...p, {name: newName.trim() || newHex, hex: newHex}]); setNewName(''); }} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">Add Swatch</button>
        </div>
      </div>
    </ToolShell>
  );
};

// #1162 Paper Craft Layout Planner
interface PaperPanel {
  id: string;
  label: string;
  xMm: number;
  yMm: number;
  wMm: number;
  hMm: number;
  lineStyle: 'cut' | 'fold';
}

interface SavedPaperLayout {
  id: string;
  kind: 'b12_craft_paper_layout';
  title: string;
  sheetPreset: 'A4' | 'Letter' | 'A3' | 'Custom';
  sheetW: number;
  sheetH: number;
  marginMm: number;
  panels: PaperPanel[];
}

const PaperCraftLayoutTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [savedLayouts, setSavedLayouts] = useState<SavedPaperLayout[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [layoutTitle, setLayoutTitle] = useState('Folded Card Template');
  const [sheetPreset, setSheetPreset] = useState<'A4' | 'Letter' | 'A3' | 'Custom'>('A4');
  const [sheetW, setSheetW] = useState(210);
  const [sheetH, setSheetH] = useState(297);
  const [marginMm, setMarginMm] = useState(10);
  const [panels, setPanels] = useState<PaperPanel[]>([
    {id: 'p1', label: 'Card Front', xMm: 20, yMm: 20, wMm: 105, hMm: 148, lineStyle: 'cut'},
    {id: 'p2', label: 'Center Fold', xMm: 20, yMm: 168, wMm: 105, hMm: 100, lineStyle: 'fold'},
  ]);

  useEffect(() => {
    dbGetAll<SavedPaperLayout>('toolState').then((all) => setSavedLayouts(all.filter((x) => x.kind === 'b12_craft_paper_layout')));
  }, []);

  const selectPreset = (p: 'A4' | 'Letter' | 'A3' | 'Custom') => {
    setSheetPreset(p);
    if (p === 'A4') { setSheetW(210); setSheetH(297); }
    else if (p === 'Letter') { setSheetW(215.9); setSheetH(279.4); }
    else if (p === 'A3') { setSheetW(297); setSheetH(420); }
  };

  const buildLayoutSvg = () => {
    const marginRect = `<rect x="${marginMm}" y="${marginMm}" width="${Math.max(1, sheetW - marginMm * 2)}" height="${Math.max(1, sheetH - marginMm * 2)}" fill="none" stroke="#cbd5e1" stroke-dasharray="3 3" stroke-width="1"/>`;
    const body = panels.map((p) => {
      const dash = p.lineStyle === 'fold' ? ' stroke-dasharray="4 2"' : '';
      const stroke = p.lineStyle === 'cut' ? '#2563eb' : '#d97706';
      const fill = p.lineStyle === 'cut' ? '#dbeafe55' : '#fef3c755';
      return `<rect x="${p.xMm}" y="${p.yMm}" width="${p.wMm}" height="${p.hMm}" fill="${fill}" stroke="${stroke}"${dash} stroke-width="1.2"/><text x="${p.xMm + 4}" y="${p.yMm + 10}" font-size="7" font-family="sans-serif" fill="#0f172a">${p.label} (${p.wMm}x${p.hMm}mm)</text>`;
    }).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${sheetW}" height="${sheetH}" viewBox="0 0 ${sheetW} ${sheetH}"><rect width="100%" height="100%" fill="#ffffff"/>${marginRect}${body}</svg>`;
  };

  const exportPdf = async () => {
    const pt = 72 / 25.4;
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const page = doc.addPage([sheetW * pt, sheetH * pt]);
    page.drawRectangle({
      x: marginMm * pt,
      y: marginMm * pt,
      width: (sheetW - marginMm * 2) * pt,
      height: (sheetH - marginMm * 2) * pt,
      borderColor: rgb(0.75, 0.78, 0.82),
      borderWidth: 0.75,
    });
    panels.forEach((p) => {
      const yPdf = (sheetH - p.yMm - p.hMm) * pt;
      page.drawRectangle({
        x: p.xMm * pt,
        y: yPdf,
        width: p.wMm * pt,
        height: p.hMm * pt,
        borderColor: p.lineStyle === 'cut' ? rgb(0.1, 0.25, 0.6) : rgb(0.85, 0.3, 0.1),
        borderWidth: 1,
      });
      page.drawText(sanitizeAsciiPdf(`${p.label} (${p.wMm}x${p.hMm}mm)`), {
        x: (p.xMm + 3) * pt,
        y: yPdf + (p.hMm - 8) * pt,
        size: 8,
        font,
        color: rgb(0.15, 0.2, 0.28),
      });
    });
    const bytes = await doc.save();
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), 'paper-craft-layout.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap gap-2 items-center">
              <input value={layoutTitle} onChange={(e) => setLayoutTitle(e.target.value)} placeholder="Layout title" className="flex-1 min-w-[140px] h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold" />
              <select value={sheetPreset} onChange={(e) => selectPreset(e.target.value as 'A4' | 'Letter' | 'A3' | 'Custom')} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="A4">A4 (210×297mm)</option><option value="Letter">Letter (215.9×279.4mm)</option><option value="A3">A3 (297×420mm)</option><option value="Custom">Custom</option>
              </select>
            </div>
            <div className="flex flex-wrap gap-2 items-center">
              <label>W <input type="number" value={sheetW} onChange={(e) => { setSheetPreset('Custom'); setSheetW(Number(e.target.value)); }} className="w-16 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 font-mono" /></label>
              <label>H <input type="number" value={sheetH} onChange={(e) => { setSheetPreset('Custom'); setSheetH(Number(e.target.value)); }} className="w-16 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 font-mono" /></label>
              <label>Margin <input type="number" value={marginMm} onChange={(e) => setMarginMm(Number(e.target.value))} className="w-14 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 font-mono" /></label>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {panels.map((p, idx) => (
                <div key={p.id} className="grid grid-cols-7 gap-1 items-center p-2 rounded bg-slate-50 dark:bg-slate-950">
                  <input value={p.label} onChange={(e) => setPanels((prev) => prev.map((x, i) => (i === idx ? {...x, label: e.target.value} : x)))} className="col-span-2 h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                  <input type="number" value={p.xMm} onChange={(e) => setPanels((prev) => prev.map((x, i) => (i === idx ? {...x, xMm: Number(e.target.value)} : x)))} title="X mm" className="h-7 px-1 rounded border border-slate-300 dark:border-slate-700 font-mono" />
                  <input type="number" value={p.yMm} onChange={(e) => setPanels((prev) => prev.map((x, i) => (i === idx ? {...x, yMm: Number(e.target.value)} : x)))} title="Y mm" className="h-7 px-1 rounded border border-slate-300 dark:border-slate-700 font-mono" />
                  <input type="number" value={p.wMm} onChange={(e) => setPanels((prev) => prev.map((x, i) => (i === idx ? {...x, wMm: Number(e.target.value)} : x)))} title="W mm" className="h-7 px-1 rounded border border-slate-300 dark:border-slate-700 font-mono" />
                  <input type="number" value={p.hMm} onChange={(e) => setPanels((prev) => prev.map((x, i) => (i === idx ? {...x, hMm: Number(e.target.value)} : x)))} title="H mm" className="h-7 px-1 rounded border border-slate-300 dark:border-slate-700 font-mono" />
                  <div className="flex gap-1 items-center">
                    <button type="button" onClick={() => setPanels((prev) => prev.map((x, i) => (i === idx ? {...x, lineStyle: x.lineStyle === 'cut' ? 'fold' : 'cut'} : x)))} className="px-1 rounded border font-mono text-[10px]">{p.lineStyle}</button>
                    <button type="button" onClick={() => setPanels((prev) => prev.filter((_, i) => i !== idx))} className="text-rose-600 px-1">×</button>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setPanels((p) => [...p, {id: makeCraftId('pnl'), label: 'Panel', xMm: 20, yMm: 20, wMm: 60, hMm: 60, lineStyle: 'cut'}])} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Add Panel</button>
              <button type="button" onClick={async () => {
                const rec: SavedPaperLayout = {id: editingId || makeCraftId('plyt'), kind: 'b12_craft_paper_layout', title: layoutTitle.trim() || 'Paper Layout', sheetPreset, sheetW, sheetH, marginMm, panels};
                await dbPut('toolState', rec);
                setSavedLayouts((p) => (editingId ? p.map((x) => (x.id === editingId ? rec : x)) : [rec, ...p]));
                setEditingId(null);
                showToast('Paper layout saved');
              }} className="px-3 py-1.5 rounded bg-emerald-600 text-white font-semibold">{editingId ? 'Update Layout' : 'Save Layout'}</button>
              <button type="button" onClick={() => downloadText(buildLayoutSvg(), 'paper-craft-layout.svg', 'image/svg+xml')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">SVG</button>
              <button type="button" onClick={() => exportSvgToPng(buildLayoutSvg(), Math.round(sheetW * 3), Math.round(sheetH * 3), 'paper-craft-layout.png')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">PNG</button>
              <button type="button" onClick={exportPdf} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">PDF</button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-center">
            <svg viewBox={`0 0 ${sheetW} ${sheetH}`} className="max-h-96 border border-slate-300 bg-white">
              <rect x={marginMm} y={marginMm} width={Math.max(1, sheetW - marginMm * 2)} height={Math.max(1, sheetH - marginMm * 2)} fill="none" stroke="#cbd5e1" strokeDasharray="3 3" strokeWidth="1" />
              {panels.map((p) => (
                <g key={p.id}>
                  <rect x={p.xMm} y={p.yMm} width={p.wMm} height={p.hMm} fill={p.lineStyle === 'cut' ? '#dbeafe55' : '#fef3c755'} stroke={p.lineStyle === 'cut' ? '#2563eb' : '#d97706'} strokeDasharray={p.lineStyle === 'fold' ? '4 2' : undefined} strokeWidth="1.2" />
                  <text x={p.xMm + 4} y={p.yMm + 10} fontSize="7" fill="#0f172a">{p.label}</text>
                </g>
              ))}
            </svg>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Saved Paper Craft Layouts ({savedLayouts.length})</h3>
          {savedLayouts.length === 0 ? (
            <div className="p-4 text-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No saved paper layouts yet. Click Save Layout above to persist a template.</div>
          ) : savedLayouts.map((l) => (
            <div key={l.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 flex justify-between items-center gap-2">
              <div><strong>{l.title}</strong> · <span className="font-mono">{l.sheetPreset} ({l.sheetW}×{l.sheetH}mm) · {l.panels.length} panel(s)</span></div>
              <div className="flex gap-2">
                <button type="button" onClick={() => { setEditingId(l.id); setLayoutTitle(l.title); setSheetPreset(l.sheetPreset); setSheetW(l.sheetW); setSheetH(l.sheetH); setMarginMm(l.marginMm); setPanels(l.panels); }} className="text-blue-600 hover:underline">Load / Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', l.id); setSavedLayouts((p) => p.filter((x) => x.id !== l.id)); if (editingId === l.id) setEditingId(null); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1163 Origami Instruction Planner
interface OrigamiStep {
  id: string;
  instruction: string;
  foldType: string;
  photoDataUrl?: string;
}

interface SavedOrigamiPlan {
  id: string;
  kind: 'b12_craft_origami';
  modelTitle: string;
  paperSpec: string;
  paperColour: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Complex';
  steps: OrigamiStep[];
}

const OrigamiInstructionPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [savedModels, setSavedModels] = useState<SavedOrigamiPlan[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [modelTitle, setModelTitle] = useState('Custom Modular Box');
  const [paperSpec, setPaperSpec] = useState('15 × 15 cm square (1:1)');
  const [paperColour, setPaperColour] = useState('Indigo / White back');
  const [difficulty, setDifficulty] = useState<'Beginner' | 'Intermediate' | 'Complex'>('Beginner');
  const [printablePreview, setPrintablePreview] = useState(false);
  const [steps, setSteps] = useState<OrigamiStep[]>([
    {id: 'os1', instruction: 'Place paper colour-side down and crease both diagonals.', foldType: 'Valley Fold'},
  ]);
  const [instruction, setInstruction] = useState('');
  const [foldType, setFoldType] = useState('Valley Fold');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>();
  const [err, setErr] = useState('');

  useEffect(() => {
    dbGetAll<SavedOrigamiPlan>('toolState').then((all) => setSavedModels(all.filter((x) => x.kind === 'b12_craft_origami')));
  }, []);

  const buildOrigamiSvg = () => {
    const h = 110 + steps.length * 44;
    const rowsSvg = steps.map((s, i) => `<rect x="20" y="${90 + i * 42}" width="640" height="34" rx="6" fill="#f8fafc" stroke="#cbd5e1"/><text x="32" y="${111 + i * 42}" font-size="11" font-family="sans-serif" fill="#0f172a">#${i + 1} [${s.foldType}] ${s.instruction.slice(0, 75)}</text>`).join('');
    return {
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="680" height="${h}"><rect width="100%" height="100%" fill="#ffffff"/><text x="20" y="34" font-size="18" font-weight="bold" font-family="sans-serif" fill="#0f172a">${modelTitle}</text><text x="20" y="56" font-size="11" font-family="sans-serif" fill="#475569">Paper: ${paperSpec} · Colour: ${paperColour} · Difficulty: ${difficulty}</text>${rowsSvg}</svg>`,
      w: 680,
      h,
    };
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
          Authoring Workspace: Document your own verified origami fold sequences and diagrams without auto-generated or unverified folding instructions.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          {err && <div className="p-2 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={modelTitle} onChange={(e) => setModelTitle(e.target.value)} placeholder="Model title *" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold" />
            <input value={paperSpec} onChange={(e) => setPaperSpec(e.target.value)} placeholder="Paper size & ratio" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={paperColour} onChange={(e) => setPaperColour(e.target.value)} placeholder="Paper colour / gsm" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as 'Beginner' | 'Intermediate' | 'Complex')} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option>Beginner</option><option>Intermediate</option><option>Complex</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <select value={foldType} onChange={(e) => setFoldType(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {['Valley Fold', 'Mountain Fold', 'Squash Fold', 'Reverse Fold', 'Petal Fold', 'Pleat / Sink', 'Note'].map((f) => <option key={f}>{f}</option>)}
            </select>
            <input value={instruction} onChange={(e) => setInstruction(e.target.value)} placeholder="Step instruction..." className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <label className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Photo
              <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) setPhotoDataUrl(await readFileAsDataUrlSafe(f));
              }} />
            </label>
            <button type="button" onClick={() => {
              if (!instruction.trim()) return;
              setSteps((p) => [...p, {id: makeCraftId('ostp'), instruction: instruction.trim(), foldType, photoDataUrl}]);
              setInstruction('');
              setPhotoDataUrl(undefined);
            }} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">Add Step</button>
          </div>
          <div className="space-y-2">
            {steps.map((s, idx) => (
              <div key={s.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-start gap-3">
                <span className="font-mono font-bold text-blue-600">#{idx + 1}</span>
                <div className="flex-1">
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold mr-2">{s.foldType}</span>
                  <span>{s.instruction}</span>
                  {s.photoDataUrl && <img src={s.photoDataUrl} alt={`Step ${idx + 1}`} className="mt-2 h-24 rounded border border-slate-300" />}
                </div>
                <button type="button" onClick={() => setSteps((p) => p.filter((x) => x.id !== s.id))} className="text-rose-600">×</button>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={async () => {
              if (!modelTitle.trim()) { setErr('Please enter an origami model title.'); return; }
              const rec: SavedOrigamiPlan = {id: editingId || makeCraftId('orig'), kind: 'b12_craft_origami', modelTitle: modelTitle.trim(), paperSpec, paperColour, difficulty, steps};
              await dbPut('toolState', rec);
              setSavedModels((p) => (editingId ? p.map((x) => (x.id === editingId ? rec : x)) : [rec, ...p]));
              setEditingId(null);
              setErr('');
              showToast('Origami model saved');
            }} className="px-3 py-1.5 rounded bg-emerald-600 text-white font-semibold">{editingId ? 'Update Model' : 'Save Model'}</button>
            <button type="button" onClick={() => setPrintablePreview((v) => !v)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">{printablePreview ? 'Hide Preview' : 'Printable Preview'}</button>
            <button type="button" onClick={() => downloadText(JSON.stringify({modelTitle, paperSpec, paperColour, difficulty, steps}, null, 2), 'origami-plan.json', 'application/json')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">JSON</button>
            <button type="button" onClick={() => { const {svg} = buildOrigamiSvg(); downloadText(svg, 'origami-sheet.svg', 'image/svg+xml'); }} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">SVG</button>
            <button type="button" onClick={() => { const {svg, w, h} = buildOrigamiSvg(); exportSvgToPng(svg, w * 2, h * 2, 'origami-sheet.png'); }} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">PNG</button>
            <button type="button" onClick={async () => {
              const bytes = await exportCraftPdf(modelTitle, `Paper: ${paperSpec} · Colour: ${paperColour} · Difficulty: ${difficulty}`, [
                {heading: 'Fold Sequence', lines: steps.map((s, i) => `${i + 1}. [${s.foldType}] ${s.instruction}`)},
              ]);
              downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), 'origami-instructions.pdf');
            }} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">PDF</button>
          </div>
        </div>

        {printablePreview && (
          <div className="rounded-xl border border-slate-300 bg-white text-slate-900 p-6 space-y-3">
            <div className="border-b border-slate-300 pb-2">
              <div className="text-base font-bold">{modelTitle}</div>
              <div className="text-[11px] text-slate-600">Paper: {paperSpec} · Colour: {paperColour} · Level: {difficulty}</div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {steps.map((s, i) => (
                <div key={s.id} className="p-2.5 rounded border border-slate-200 space-y-1">
                  <div className="font-bold">Step {i + 1} · {s.foldType}</div>
                  <div>{s.instruction}</div>
                  {s.photoDataUrl && <img src={s.photoDataUrl} alt={`Step ${i + 1}`} className="h-24 rounded border" />}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Saved Origami Sequences ({savedModels.length})</h3>
          {savedModels.length === 0 ? (
            <div className="p-4 text-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">No saved origami sequences yet. Save your custom fold guide above.</div>
          ) : savedModels.map((m) => (
            <div key={m.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 flex justify-between items-center gap-2">
              <div><strong>{m.modelTitle}</strong> · {m.difficulty} · {m.paperSpec} ({m.steps.length} step(s))</div>
              <div className="flex gap-2">
                <button type="button" onClick={() => { setEditingId(m.id); setModelTitle(m.modelTitle); setPaperSpec(m.paperSpec); setPaperColour(m.paperColour); setDifficulty(m.difficulty); setSteps(m.steps); }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', m.id); setSavedModels((p) => p.filter((x) => x.id !== m.id)); if (editingId === m.id) setEditingId(null); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch12CraftPartA(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b12-1151': return <CraftProjectPlannerTool {...props} />;
    case 'b12-1152': return <CraftMaterialsRegisterTool {...props} />;
    case 'b12-1153': return <CraftMaterialCostCalcTool {...props} />;
    case 'b12-1154': return <FabricRequirementCalcTool {...props} />;
    case 'b12-1155': return <SewingMeasurementWorksheetTool {...props} />;
    case 'b12-1156': return <SewingPatternScaleTool {...props} />;
    case 'b12-1157': return <KnittingStitchCalcTool {...props} />;
    case 'b12-1158': return <KnittingRowCalcTool {...props} />;
    case 'b12-1159': return <CrochetCounterTool {...props} />;
    case 'b12-1160': return <BeadingPatternDesignerTool {...props} />;
    case 'b12-1161': return <CraftColorPaletteBuilderTool {...props} />;
    case 'b12-1162': return <PaperCraftLayoutTool {...props} />;
    case 'b12-1163': return <OrigamiInstructionPlannerTool {...props} />;
    default: return null;
  }
}
