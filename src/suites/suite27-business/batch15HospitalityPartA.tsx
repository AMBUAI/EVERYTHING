import React, {useEffect, useMemo, useState} from 'react';
import {AlertTriangle, Bell, Calendar, Download, FileText, Plus, Printer, Trash2} from 'lucide-react';
import Decimal from 'decimal.js';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {buildCsv, buildIcsEvent, createSharedReminderB14, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {B15Notice, B15PrivacyPinGate, maskIdentifier, recordB15Audit} from '../../utils/batch15Shared';
import {generateStructuredPdf} from './batch09BizEngines';
import {
  calcDishPlateCost,
  calcKitchenPrepNeeds,
  classifyMenuEngineering,
  detectReservationConflicts,
  scaleCommercialRecipe,
  sortFefoFoodStock,
  type CommercialIngredientInput,
  type DiningTableInput,
  type FoodBatchInput,
  type MenuEngItemInput,
  type PlateIngredientInput,
  type PrepItemInput,
  type ResoInput,
} from './batch15HospitalityEngines';

export const HOSP_DISCLAIMER =
  'Internal hospitality & kitchen administration tools. Figures, schedules, allergens, and sanitation logs are local records only and do not constitute certified POS, payment-processing, or regulatory food-safety compliance certification.';

export interface HospMenuRec {
  id: string;
  kind: 'b15_hosp_menu';
  name: string;
  course: string;
  price: number;
  allergens: string;
  dietary: string;
  available: boolean;
}

export interface HospTableRec extends DiningTableInput {
  kind: 'b15_hosp_table';
  zone: string;
  shape: '2-Top' | '4-Top' | '6-Top' | 'Booth' | 'Bar';
  x: number;
  y: number;
  status: 'Available' | 'Seated' | 'Ordered' | 'Mains Served' | 'Check Requested' | 'Cleaning';
  covers: number;
  seatedAt: string;
}

export interface HospResoRec extends ResoInput {
  kind: 'b15_hosp_reso';
  notes: string;
}

export interface HospWaitRec {
  id: string;
  kind: 'b15_hosp_wait';
  guestName: string;
  partySize: number;
  quotedMin: number;
  addedAtIso: string;
  preference: string;
  status: 'Waiting' | 'Seated' | 'Cancelled';
}

export interface HospFoodBatchRec extends FoodBatchInput {
  kind: 'b15_hosp_batch';
}

// ============================================================================
// #1476 Restaurant Menu Manager
// ============================================================================
const MenuManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [items, setItems] = useState<HospMenuRec[]>([]);
  const [name, setName] = useState('');
  const [course, setCourse] = useState('Mains');
  const [price, setPrice] = useState('22');
  const [allergens, setAllergens] = useState('Gluten, Dairy');
  const [dietary, setDietary] = useState('Standard');

  const reload = async () => {
    const all = await dbGetAll<HospMenuRec>('business');
    setItems(all.filter((x) => x.kind === 'b15_hosp_menu'));
  };
  useEffect(() => { void reload(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice text={HOSP_DISCLAIMER} tone="slate" />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>Dish Name<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Pan-Seared Salmon" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Course<select value={course} onChange={(e) => setCourse(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{['Starters', 'Mains', 'Sides', 'Desserts', 'Beverages'].map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
          <label>Menu Price<input type="number" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Allergens<input value={allergens} onChange={(e) => setAllergens(e.target.value)} placeholder="Fish, Nuts" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Dietary<select value={dietary} onChange={(e) => setDietary(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{['Standard', 'Vegetarian', 'Vegan', 'Gluten-Free', 'Halal'].map((d) => <option key={d} value={d}>{d}</option>)}</select></label>
          <button type="button" onClick={async () => {
            if (!name.trim()) return;
            await dbPut('business', {id: makeB14Id('menu'), kind: 'b15_hosp_menu', name: name.trim(), course, price: Math.max(0, Number(price) || 0), allergens: allergens.trim() || 'None', dietary, available: true});
            await recordB15Audit({store: 'business', domain: 'hospitality', toolId: tool.id, action: 'create', summary: `Added menu dish: ${name.trim()}`});
            setName('');
            await reload();
            showToast('Dish added to menu.', 'success');
          }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Dish</button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={async () => {
            const active = items.filter((i) => i.available);
            const grouped = ['Starters', 'Mains', 'Sides', 'Desserts', 'Beverages']
              .map((c) => ({heading: c, lines: active.filter((x) => x.course === c).map((x) => `${x.name} — ${x.price.toFixed(2)} [${x.dietary}] · Allergens: ${x.allergens}`)}))
              .filter((g) => g.lines.length > 0);
            const bytes = await generateStructuredPdf('House Menu', `Active Menu Items (${active.length}) · ${todayYmd()}`, grouped.length ? grouped : [{heading: 'Menu', lines: ['No active dishes saved.']}]);
            downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'restaurant-menu.pdf');
          }} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> Export Menu PDF</button>
          <button type="button" onClick={() => downloadText(buildCsv(['Course', 'Dish', 'Price', 'Dietary', 'Allergens', 'Status'], items.map((i) => [i.course, i.name, i.price.toFixed(2), i.dietary, i.allergens, i.available ? 'Active' : '86d / Sold Out'])), 'menu-items.csv', 'text/csv')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Export CSV</button>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {items.length === 0 ? <div className="p-4 text-slate-500">No dishes yet. Add starters, mains, desserts, or beverages above.</div> : items.map((it) => (
            <div key={it.id} className="p-3 flex flex-wrap justify-between items-center gap-2">
              <div>
                <span className="font-bold">{it.name}</span> <span className="text-slate-500">({it.course} · {it.dietary})</span>
                <div className="text-slate-500">Allergens: {it.allergens}</div>
              </div>
              <div className="flex items-center gap-2 font-mono">
                <span className="font-bold">{it.price.toFixed(2)}</span>
                <button type="button" onClick={async () => { await dbPut('business', {...it, available: !it.available}); await reload(); }} className={`px-2 py-0.5 rounded font-sans font-semibold ${it.available ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300' : 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300'}`}>
                  {it.available ? 'Available' : '86d (Sold Out)'}
                </button>
                <button type="button" onClick={async () => { await dbDelete('business', it.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1477 Menu Item Costing Calculator (AP vs EP Yield)
// ============================================================================
const MenuCostingTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dishName, setDishName] = useState('Grilled Ribeye Plate');
  const [prepGarnish, setPrepGarnish] = useState('0.85');
  const [targetFcPct, setTargetFcPct] = useState('28');
  const [ings, setIngs] = useState<PlateIngredientInput[]>([
    {name: 'Ribeye Steak (kg)', qty: 0.25, unitCost: 24.0, yieldPct: 85},
    {name: 'Baby Potatoes (kg)', qty: 0.2, unitCost: 2.2, yieldPct: 90},
    {name: 'Asparagus (kg)', qty: 0.08, unitCost: 6.5, yieldPct: 70},
  ]);

  const res = useMemo(() => calcDishPlateCost(ings, Number(prepGarnish) || 0, Number(targetFcPct) || 30), [ings, prepGarnish, targetFcPct]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label>Dish Name<input value={dishName} onChange={(e) => setDishName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Prep &amp; Garnish Cost<input type="number" step="0.05" value={prepGarnish} onChange={(e) => setPrepGarnish(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Target Food Cost %<input type="number" min={5} max={90} value={targetFcPct} onChange={(e) => setTargetFcPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="space-y-2">
            {ings.map((ing, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <input value={ing.name} onChange={(e) => setIngs((p) => p.map((x, i) => (i === idx ? {...x, name: e.target.value} : x)))} className="col-span-4 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" step="0.01" value={ing.qty} onChange={(e) => setIngs((p) => p.map((x, i) => (i === idx ? {...x, qty: Number(e.target.value)} : x)))} placeholder="EP Qty" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" step="0.01" value={ing.unitCost} onChange={(e) => setIngs((p) => p.map((x, i) => (i === idx ? {...x, unitCost: Number(e.target.value)} : x)))} placeholder="AP $/u" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" min={1} max={100} value={ing.yieldPct} onChange={(e) => setIngs((p) => p.map((x, i) => (i === idx ? {...x, yieldPct: Number(e.target.value)} : x)))} placeholder="Yield %" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <div className="col-span-1 text-right font-mono font-bold">{res.ingredients[idx]?.lineCost.toFixed(2)}</div>
                <button type="button" onClick={() => setIngs((p) => p.filter((_, i) => i !== idx))} className="col-span-1 text-rose-600 flex justify-end"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
            <button type="button" onClick={() => setIngs((p) => [...p, {name: 'Sauce / Herb', qty: 0.05, unitCost: 8, yieldPct: 95}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add Ingredient</button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 font-mono">
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Ingredients (AP adj.): <strong>{res.ingredientCost.toFixed(2)}</strong></div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Total Plate Cost: <strong>{res.totalPlateCost.toFixed(2)}</strong></div>
            <div className="p-2.5 rounded bg-blue-50 dark:bg-blue-950/30">Suggested Price (@{res.targetFoodCostPct}%): <strong>{res.suggestedMenuPrice.toFixed(2)}</strong></div>
            <div className="p-2.5 rounded bg-emerald-50 dark:bg-emerald-950/30">Plate Gross Profit: <strong>{res.grossProfitAtSuggested.toFixed(2)}</strong></div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1478 Menu Profitability Analyser (Kasavana & Smith Matrix + SVG Quadrant)
// ============================================================================
const MenuEngineeringTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<MenuEngItemInput[]>([
    {id: '1', name: 'Signature Burger', unitsSold: 185, sellingPrice: 18, plateCost: 4.9},
    {id: '2', name: 'Margherita Pizza', unitsSold: 220, sellingPrice: 15, plateCost: 5.5},
    {id: '3', name: 'Truffle Risotto', unitsSold: 42, sellingPrice: 28, plateCost: 6.2},
    {id: '4', name: 'Poached Pear Salad', unitsSold: 28, sellingPrice: 14, plateCost: 6.8},
    {id: '5', name: 'Grilled Salmon', unitsSold: 130, sellingPrice: 27, plateCost: 8.5},
  ]);

  const res = useMemo(() => classifyMenuEngineering(items), [items]);
  const maxMix = Math.max(10, ...res.items.map((x) => x.mixPct * 1.15));
  const maxMargin = Math.max(10, ...res.items.map((x) => x.unitMargin * 1.15));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
          <div className="p-3 rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30">Stars: <strong>{res.counts.Star}</strong></div>
          <div className="p-3 rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30">Plowhorses: <strong>{res.counts.Plowhorse}</strong></div>
          <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30">Puzzles: <strong>{res.counts.Puzzle}</strong></div>
          <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30">Dogs: <strong>{res.counts.Dog}</strong></div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-between items-center">
              <strong>Dish Sales &amp; Cost Inputs</strong>
              <button type="button" onClick={() => setItems((p) => [...p, {id: makeB14Id('me'), name: 'New Dish', unitsSold: 50, sellingPrice: 20, plateCost: 6}])} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Dish</button>
            </div>
            {items.map((it, idx) => (
              <div key={it.id} className="grid grid-cols-12 gap-1.5 items-center">
                <input value={it.name} onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? {...x, name: e.target.value} : x)))} className="col-span-4 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" min={0} value={it.unitsSold} onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? {...x, unitsSold: Number(e.target.value)} : x)))} title="Units Sold" className="col-span-2 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" step="0.1" value={it.sellingPrice} onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? {...x, sellingPrice: Number(e.target.value)} : x)))} title="Menu Price" className="col-span-2 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" step="0.1" value={it.plateCost} onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? {...x, plateCost: Number(e.target.value)} : x)))} title="Plate Cost" className="col-span-2 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <span className="col-span-1 text-center font-bold">{res.items[idx]?.category}</span>
                <button type="button" onClick={() => setItems((p) => p.filter((_, i) => i !== idx))} className="col-span-1 text-rose-600 flex justify-end"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            ))}
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono">
              Avg Weighted Margin: <strong>{res.avgWeightedMargin.toFixed(2)}</strong> · Popularity Threshold (70% Rule): <strong>{res.popularityThresholdPct.toFixed(1)}%</strong>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <strong>Menu Engineering Quadrant Matrix (Mix % vs Unit Margin)</strong>
            <svg viewBox="0 0 360 220" className="w-full h-56 bg-slate-50 dark:bg-slate-950 rounded border border-slate-200 dark:border-slate-800">
              {(() => {
                const vx = 30 + (res.popularityThresholdPct / maxMix) * 300;
                const vy = 190 - (res.avgWeightedMargin / maxMargin) * 165;
                return (
                  <>
                    <line x1={vx} y1={15} x2={vx} y2={195} stroke="#94a3b8" strokeDasharray="4 3" />
                    <line x1={25} y1={vy} x2={345} y2={vy} stroke="#94a3b8" strokeDasharray="4 3" />
                    <text x="38" y="28" fontSize="9" fill="#d97706">PUZZLES (High Margin / Low Pop)</text>
                    <text x={vx + 8} y="28" fontSize="9" fill="#059669">STARS (High Margin / High Pop)</text>
                    <text x="38" y="208" fontSize="9" fill="#dc2626">DOGS</text>
                    <text x={vx + 8} y="208" fontSize="9" fill="#2563eb">PLOWHORSES</text>
                    {res.items.map((it) => {
                      const cx = 30 + (it.mixPct / maxMix) * 300;
                      const cy = 190 - (Math.max(0, it.unitMargin) / maxMargin) * 165;
                      const fill = it.category === 'Star' ? '#10b981' : it.category === 'Plowhorse' ? '#3b82f6' : it.category === 'Puzzle' ? '#f59e0b' : '#ef4444';
                      return (
                        <g key={it.id}>
                          <circle cx={cx} cy={cy} r={5} fill={fill} />
                          <text x={cx + 7} y={cy + 3} fontSize="8" fill="#475569">{it.name.slice(0, 14)}</text>
                        </g>
                      );
                    })}
                  </>
                );
              })()}
            </svg>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1479 Restaurant Recipe Production Scaler
// ============================================================================
const CommercialRecipeScalerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [recipeName, setRecipeName] = useState('House Tomato Marinara Base');
  const [basePortions, setBasePortions] = useState('10');
  const [targetPortions, setTargetPortions] = useState('60');
  const [yieldPct, setYieldPct] = useState('88');
  const [ings, setIngs] = useState<CommercialIngredientInput[]>([
    {name: 'Crushed Plum Tomatoes', qty: 2400, unit: 'g', unitCost: 0.0025, potent: false},
    {name: 'Extra Virgin Olive Oil', qty: 180, unit: 'ml', unitCost: 0.012, potent: false},
    {name: 'Dried Chili Flakes', qty: 12, unit: 'g', unitCost: 0.04, potent: true},
    {name: 'Fresh Basil', qty: 60, unit: 'g', unitCost: 0.03, potent: false},
  ]);

  const scaled = useMemo(() => scaleCommercialRecipe(ings, Number(basePortions) || 1, Number(targetPortions) || 1, Number(yieldPct) || 100), [ings, basePortions, targetPortions, yieldPct]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <label>Batch Recipe<input value={recipeName} onChange={(e) => setRecipeName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Base Portions<input type="number" min={1} value={basePortions} onChange={(e) => setBasePortions(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Target Portions<input type="number" min={1} value={targetPortions} onChange={(e) => setTargetPortions(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Cooking Yield %<input type="number" min={20} max={100} value={yieldPct} onChange={(e) => setYieldPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          {ings.map((ing, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
              <input value={ing.name} onChange={(e) => setIngs((p) => p.map((x, i) => (i === idx ? {...x, name: e.target.value} : x)))} className="col-span-4 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" step="0.1" value={ing.qty} onChange={(e) => setIngs((p) => p.map((x, i) => (i === idx ? {...x, qty: Number(e.target.value)} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input value={ing.unit} onChange={(e) => setIngs((p) => p.map((x, i) => (i === idx ? {...x, unit: e.target.value} : x)))} className="col-span-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <label className="col-span-2 flex items-center gap-1"><input type="checkbox" checked={Boolean(ing.potent)} onChange={(e) => setIngs((p) => p.map((x, i) => (i === idx ? {...x, potent: e.target.checked} : x)))} /> Spice/Leavener</label>
              <div className="col-span-3 font-mono font-bold text-right">
                {scaled.lines[idx]?.displayQty} {scaled.lines[idx]?.potentAlert ? '⚠ Check spice scale' : ''}
              </div>
            </div>
          ))}
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono flex flex-wrap justify-between gap-2">
            <span>Yield-Adjusted Multiplier: <strong>{scaled.effectiveMultiplier}×</strong> · Total Batch Cost: <strong>{scaled.totalBatchCost.toFixed(2)}</strong> · Cost/Portion: <strong>{scaled.costPerPortion.toFixed(2)}</strong></span>
            <button type="button" onClick={() => setIngs((p) => [...p, {name: 'Sea Salt', qty: 18, unit: 'g', unitCost: 0.002, potent: true}])} className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 font-sans">+ Add Line</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1480 Kitchen Preparation Sheet Generator
// ============================================================================
const PrepSheetTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<(PrepItemInput & {kind: 'b15_hosp_prep'})[]>([]);
  const [station, setStation] = useState('Grill');
  const [item, setItem] = useState('');
  const [parLevel, setParLevel] = useState('20');
  const [onHand, setOnHand] = useState('6');
  const [unit, setUnit] = useState('portions');

  const reload = async () => {
    const all = await dbGetAll<PrepItemInput & {kind: 'b15_hosp_prep'}>('business');
    setItems(all.filter((x) => x.kind === 'b15_hosp_prep'));
  };
  useEffect(() => { void reload(); }, []);

  const prepSummary = useMemo(() => calcKitchenPrepNeeds(items), [items]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>Station<select value={station} onChange={(e) => setStation(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{['Grill', 'Sauté', 'Garde Manger', 'Pastry', 'Fry'].map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
          <label>Prep Item<input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Herb Butter" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Par Level<input type="number" min={0} value={parLevel} onChange={(e) => setParLevel(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>On Hand<input type="number" min={0} value={onHand} onChange={(e) => setOnHand(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Unit<input value={unit} onChange={(e) => setUnit(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <button type="button" onClick={async () => {
            if (!item.trim()) return;
            await dbPut('business', {id: makeB14Id('prep'), kind: 'b15_hosp_prep', station, item: item.trim(), parLevel: Math.max(0, Number(parLevel) || 0), onHand: Math.max(0, Number(onHand) || 0), unit});
            setItem('');
            await reload();
          }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Prep Item</button>
        </div>

        <div className="flex justify-between items-center">
          <span className="font-mono">Items Requiring Prep: <strong>{prepSummary.totalItemsNeedingPrep}</strong></span>
          <button type="button" onClick={async () => {
            const blocks = Object.entries(prepSummary.byStation).map(([st, list]) => ({
              heading: st,
              lines: list.map((x) => `${x.item}: Par ${x.parLevel} ${x.unit} | On-Hand ${x.onHand} -> PREP NEEDED: ${x.prepNeeded} ${x.unit}`),
            }));
            const bytes = await generateStructuredPdf('Kitchen Station Prep Sheet', `Shift Date: ${todayYmd()}`, blocks.length ? blocks : [{heading: 'Prep', lines: ['No items added.']}]);
            downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'kitchen-prep-sheet.pdf');
          }} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> Export Station Prep PDF</button>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {items.map((x) => {
            const need = Math.max(0, x.parLevel - x.onHand);
            return (
              <div key={x.id} className="p-3 flex justify-between items-center font-mono">
                <span><strong>[{x.station}]</strong> {x.item} · Par {x.parLevel} · On-hand {x.onHand} · <strong className={need > 0 ? 'text-amber-600' : 'text-emerald-600'}>Prep {need} {x.unit}</strong></span>
                <button type="button" onClick={async () => { await dbDelete('business', x.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1481 Kitchen Order Ticket Builder
// ============================================================================
const KotBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [tableNo, setTableNo] = useState('Table 4');
  const [covers, setCovers] = useState('4');
  const [serverName, setServerName] = useState('Elena');
  const [courseStage, setCourseStage] = useState<'FIRE IMMEDIATELY' | 'HOLD COURSE 2'>('FIRE IMMEDIATELY');
  const [allergyAlert, setAllergyAlert] = useState('SEVERE NUT ALLERGY - SEAT 2');
  const [lines, setLines] = useState([
    {qty: 2, dish: 'Pan-Seared Salmon', mods: 'Sauce on side'},
    {qty: 1, dish: 'Truffle Risotto', mods: 'Extra parmesan'},
  ]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 print:hidden">
          <div className="grid grid-cols-2 gap-2">
            <label>Table / Check<input value={tableNo} onChange={(e) => setTableNo(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Covers<input type="number" min={1} value={covers} onChange={(e) => setCovers(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Server<input value={serverName} onChange={(e) => setServerName(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Course Instruction<select value={courseStage} onChange={(e) => setCourseStage(e.target.value as 'FIRE IMMEDIATELY' | 'HOLD COURSE 2')} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="FIRE IMMEDIATELY">FIRE IMMEDIATELY</option><option value="HOLD COURSE 2">HOLD COURSE 2</option></select></label>
          </div>
          <label className="block">Allergy Callout<input value={allergyAlert} onChange={(e) => setAllergyAlert(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-rose-300 bg-white dark:bg-slate-950" /></label>
          {lines.map((l, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-1.5">
              <input type="number" min={1} value={l.qty} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? {...x, qty: Number(e.target.value)} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input value={l.dish} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? {...x, dish: e.target.value} : x)))} className="col-span-5 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input value={l.mods} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? {...x, mods: e.target.value} : x)))} className="col-span-4 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button type="button" onClick={() => setLines((p) => p.filter((_, i) => i !== idx))} className="col-span-1 text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
          <div className="flex gap-2">
            <button type="button" onClick={() => setLines((p) => [...p, {qty: 1, dish: 'Side Salad', mods: 'No dressing'}])} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">+ Add Item</button>
            <button type="button" onClick={() => window.print()} className="px-3 py-1.5 rounded bg-blue-600 text-white inline-flex items-center gap-1"><Printer className="w-3.5 h-3.5" /> Print Ticket</button>
          </div>
        </div>

        <div className="rounded-xl border-2 border-slate-800 dark:border-slate-300 bg-white text-slate-900 p-4 font-mono space-y-2 max-w-sm">
          <div className="text-center font-bold border-b border-dashed border-slate-400 pb-2">
            <div>*** KITCHEN ORDER TICKET ***</div>
            <div>{tableNo} · {covers} Covers · Server: {serverName}</div>
            <div>{new Date().toISOString().slice(11, 16)} · {courseStage}</div>
          </div>
          {allergyAlert.trim() && (
            <div className="p-2 bg-rose-100 border border-rose-500 text-rose-900 font-bold text-center">
              !!! {allergyAlert} !!!
            </div>
          )}
          <div className="space-y-1.5">
            {lines.map((l, idx) => (
              <div key={idx} className="border-b border-dotted border-slate-300 pb-1">
                <div className="font-bold text-sm">{l.qty}x {l.dish}</div>
                {l.mods && <div className="pl-4 text-xs">&gt;&gt; {l.mods}</div>}
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1482 Table Service Status Board & #1483 Restaurant Table Layout Planner
// ============================================================================
const TableBoardAndLayoutTool: React.FC<ToolComponentProps & {mode: 'board' | 'layout'}> = ({tool, onBack, onSelectSuite, mode}) => {
  const [tables, setTables] = useState<HospTableRec[]>([]);
  const [name, setName] = useState('T-01');
  const [seats, setSeats] = useState('4');
  const [shape, setShape] = useState<HospTableRec['shape']>('4-Top');
  const [zone, setZone] = useState('Main Dining');
  const [selectedId, setSelectedId] = useState<string>('');

  const reload = async () => {
    const all = await dbGetAll<HospTableRec>('business');
    const found = all.filter((x) => x.kind === 'b15_hosp_table');
    setTables(found);
    if (!selectedId && found.length > 0) setSelectedId(found[0].id);
  };
  useEffect(() => { void reload(); }, []);

  const totalSeats = tables.reduce((s, t) => s + t.seats, 0);
  const selected = tables.find((t) => t.id === selectedId);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
          <label>Table ID/Name<input value={name} onChange={(e) => setName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Seats<input type="number" min={1} max={24} value={seats} onChange={(e) => setSeats(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Type<select value={shape} onChange={(e) => setShape(e.target.value as HospTableRec['shape'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{(['2-Top', '4-Top', '6-Top', 'Booth', 'Bar'] as const).map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
          <label>Zone<select value={zone} onChange={(e) => setZone(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{['Main Dining', 'Patio', 'Private Room', 'Bar Counter'].map((z) => <option key={z} value={z}>{z}</option>)}</select></label>
          <button type="button" onClick={async () => {
            if (!name.trim()) return;
            const idx = tables.length;
            const x = 40 + (idx % 5) * 95;
            const y = 40 + Math.floor(idx / 5) * 85;
            const rec: HospTableRec = {id: makeB14Id('tbl'), kind: 'b15_hosp_table', name: name.trim(), seats: Math.max(1, Number(seats) || 2), shape, zone, x, y, status: 'Available', covers: 0, seatedAt: ''};
            await dbPut('business', rec);
            setName(`T-${String(idx + 2).padStart(2, '0')}`);
            await reload();
          }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Table</button>
        </div>

        <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono flex flex-wrap justify-between gap-2">
          <span>Total Tables: <strong>{tables.length}</strong> · Total Seating Capacity: <strong>{totalSeats} covers</strong> · Occupied: <strong>{tables.filter((t) => t.status !== 'Available' && t.status !== 'Cleaning').length}</strong></span>
          {mode === 'layout' && (
            <button type="button" onClick={() => downloadText(JSON.stringify(tables, null, 2), 'floorplan-layout.json', 'application/json')} className="px-2.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 font-sans">Export Floorplan JSON</button>
          )}
        </div>

        {mode === 'layout' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            {selected && (
              <div className="flex flex-wrap gap-3 items-center font-mono">
                <span>Selected: <strong>{selected.name}</strong></span>
                <label className="flex items-center gap-1">X:<input type="range" min={25} max={470} value={selected.x} onChange={async (e) => { await dbPut('business', {...selected, x: Number(e.target.value)}); await reload(); }} /></label>
                <label className="flex items-center gap-1">Y:<input type="range" min={25} max={240} value={selected.y} onChange={async (e) => { await dbPut('business', {...selected, y: Number(e.target.value)}); await reload(); }} /></label>
              </div>
            )}
            <svg viewBox="0 0 540 280" className="w-full h-72 bg-slate-50 dark:bg-slate-950 rounded border border-slate-200 dark:border-slate-800">
              {tables.map((t) => {
                const fill = t.status === 'Available' ? '#d1fae5' : t.status === 'Cleaning' ? '#fef3c7' : '#dbeafe';
                const stroke = t.id === selectedId ? '#2563eb' : '#475569';
                return (
                  <g key={t.id} onClick={() => setSelectedId(t.id)} className="cursor-pointer">
                    <rect x={t.x} y={t.y} width={68} height={46} rx={t.shape === 'Bar' ? 20 : 6} fill={fill} stroke={stroke} strokeWidth={t.id === selectedId ? 2.5 : 1.2} />
                    <text x={t.x + 34} y={t.y + 20} textAnchor="middle" fontSize="10" fontWeight="bold" fill="#0f172a">{t.name}</text>
                    <text x={t.x + 34} y={t.y + 34} textAnchor="middle" fontSize="8" fill="#334155">{t.seats}p · {t.zone.slice(0, 8)}</text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {tables.map((t) => (
            <div key={t.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
              <div className="flex justify-between items-center">
                <strong>{t.name} ({t.seats} seats · {t.zone})</strong>
                <button type="button" onClick={async () => { await dbDelete('business', t.id); await reload(); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
              <select value={t.status} onChange={async (e) => {
                const st = e.target.value as HospTableRec['status'];
                await dbPut('business', {...t, status: st, seatedAt: st === 'Seated' ? new Date().toISOString().slice(11, 16) : st === 'Available' ? '' : t.seatedAt, covers: st === 'Available' ? 0 : t.covers || t.seats});
                await reload();
              }} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {(['Available', 'Seated', 'Ordered', 'Mains Served', 'Check Requested', 'Cleaning'] as const).map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              {t.seatedAt && <div className="text-[11px] font-mono text-slate-500">Seated @ {t.seatedAt} · Covers: {t.covers}</div>}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1484 Restaurant Reservation Register
// ============================================================================
const ReservationRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [resos, setResos] = useState<HospResoRec[]>([]);
  const [tables, setTables] = useState<HospTableRec[]>([]);
  const [guestName, setGuestName] = useState('');
  const [date, setDate] = useState(todayYmd());
  const [timeStart, setTimeStart] = useState('19:00');
  const [durationMin, setDurationMin] = useState('90');
  const [partySize, setPartySize] = useState('4');
  const [tableId, setTableId] = useState('');
  const [notes, setNotes] = useState('');

  const reload = async () => {
    const all = await dbGetAll<HospResoRec | HospTableRec>('business');
    setResos(all.filter((x): x is HospResoRec => x.kind === 'b15_hosp_reso').sort((a, b) => `${a.date} ${a.timeStart}`.localeCompare(`${b.date} ${b.timeStart}`)));
    const tbls = all.filter((x): x is HospTableRec => x.kind === 'b15_hosp_table');
    setTables(tbls);
    if (!tableId && tbls.length > 0) setTableId(tbls[0].id);
  };
  useEffect(() => { void reload(); }, []);

  const conflicts = useMemo(() => detectReservationConflicts(resos, tables), [resos, tables]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>Guest Name<input value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Patel Party" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Time<input type="time" value={timeStart} onChange={(e) => setTimeStart(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Covers<input type="number" min={1} value={partySize} onChange={(e) => setPartySize(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Table<select value={tableId} onChange={(e) => setTableId(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="">Unassigned</option>{tables.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.seats}p)</option>)}</select></label>
          <button type="button" onClick={async () => {
            if (!guestName.trim()) return;
            await dbPut('business', {id: makeB14Id('reso'), kind: 'b15_hosp_reso', guestName: guestName.trim(), date, timeStart, durationMin: Math.max(30, Number(durationMin) || 90), partySize: Math.max(1, Number(partySize) || 2), tableId, status: 'Confirmed', notes});
            await recordB15Audit({store: 'business', domain: 'hospitality', toolId: tool.id, action: 'create', summary: `Booked table for ${guestName.trim()} (${partySize} covers)`});
            setGuestName('');
            await reload();
            showToast('Reservation saved.', 'success');
          }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Booking</button>
        </div>

        {conflicts.length > 0 && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-3 space-y-1 text-rose-800 dark:text-rose-200">
            <strong>Booking / Capacity Alerts:</strong>
            {conflicts.map((c, i) => <div key={i} className="flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {c.message}</div>)}
          </div>
        )}

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {resos.map((r) => (
            <div key={r.id} className="p-3 flex flex-wrap justify-between items-center gap-2">
              <div><strong>{r.date} {r.timeStart}</strong> · {r.guestName} ({r.partySize} covers) · {tables.find((t) => t.id === r.tableId)?.name || 'Unassigned'}</div>
              <div className="flex items-center gap-2">
                <select value={r.status} onChange={async (e) => { await dbPut('business', {...r, status: e.target.value}); await reload(); }} className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {['Confirmed', 'Seated', 'Completed', 'Cancelled', 'No-Show'].map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <button type="button" onClick={() => downloadText(buildIcsEvent({title: `Table Booking: ${r.guestName} (${r.partySize}p)`, dateYmd: r.date, startTimeHm: r.timeStart, durationMinutes: r.durationMin, description: r.notes || 'Restaurant Reservation'}), `reservation-${r.id}.ics`, 'text/calendar')} className="text-blue-600"><Calendar className="w-4 h-4" /></button>
                <button type="button" onClick={async () => { await dbDelete('business', r.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1485 Restaurant Waitlist Manager
// ============================================================================
const WaitlistManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [waitlist, setWaitlist] = useState<HospWaitRec[]>([]);
  const [guestName, setGuestName] = useState('');
  const [partySize, setPartySize] = useState('2');
  const [quotedMin, setQuotedMin] = useState('20');
  const [preference, setPreference] = useState('Patio / Booth');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const reload = async () => {
    const all = await dbGetAll<HospWaitRec>('business');
    setWaitlist(all.filter((x) => x.kind === 'b15_hosp_wait'));
  };
  useEffect(() => {
    void reload();
    const t = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
          <label>Walk-In Name<input value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Guest Name" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Party Size<input type="number" min={1} value={partySize} onChange={(e) => setPartySize(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Quoted Wait (min)<input type="number" min={5} value={quotedMin} onChange={(e) => setQuotedMin(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Preference<input value={preference} onChange={(e) => setPreference(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <button type="button" onClick={async () => {
            if (!guestName.trim()) return;
            await dbPut('business', {id: makeB14Id('wait'), kind: 'b15_hosp_wait', guestName: guestName.trim(), partySize: Math.max(1, Number(partySize) || 2), quotedMin: Math.max(5, Number(quotedMin) || 15), addedAtIso: new Date().toISOString(), preference, status: 'Waiting'});
            setGuestName('');
            await reload();
          }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Walk-In</button>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {waitlist.map((w) => {
            const elapsed = Math.max(0, Math.round((nowMs - new Date(w.addedAtIso).getTime()) / 60000));
            return (
              <div key={w.id} className="p-3 flex flex-wrap justify-between items-center gap-2">
                <div><strong>{w.guestName}</strong> ({w.partySize}p) · {w.preference} · <span className="font-mono">Elapsed {elapsed}m / Quoted {w.quotedMin}m</span></div>
                <div className="flex items-center gap-2">
                  {w.status === 'Waiting' ? (
                    <>
                      <button type="button" onClick={async () => { await dbPut('business', {...w, status: 'Seated'}); await reload(); }} className="px-2.5 py-1 rounded bg-emerald-600 text-white font-medium">Seat Party</button>
                      <button type="button" onClick={async () => { await dbPut('business', {...w, status: 'Cancelled'}); await reload(); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Cancel</button>
                    </>
                  ) : <span className="font-mono font-semibold">{w.status}</span>}
                  <button type="button" onClick={async () => { await dbDelete('business', w.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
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
// #1486 Restaurant Guest Preference Register (PIN-Guarded)
// ============================================================================
interface GuestPrefRec { id: string; kind: 'b15_hosp_guest'; guestName: string; phoneMasked: string; allergies: string; favouriteTable: string; celebrationNotes: string; }
const GuestPreferenceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [guests, setGuests] = useState<GuestPrefRec[]>([]);
  const [guestName, setGuestName] = useState('');
  const [phone, setPhone] = useState('');
  const [allergies, setAllergies] = useState('None');
  const [favouriteTable, setFavouriteTable] = useState('Booth 2');
  const [celebrationNotes, setCelebrationNotes] = useState('');

  const reload = async () => {
    const all = await dbGetAll<GuestPrefRec>('business');
    setGuests(all.filter((x) => x.kind === 'b15_hosp_guest'));
  };
  useEffect(() => { void reload(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <B15PrivacyPinGate configKey="b15_hosp_guest_pin" label="Guest Dietary & Preference Register" notice="Guest dietary & preference notes remain strictly in browser IndexedDB with phone numbers automatically masked.">
        <div className="space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
            <label>Guest Name<input value={guestName} onChange={(e) => setGuestName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Contact Phone<input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Auto-masked" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Allergies<input value={allergies} onChange={(e) => setAllergies(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-rose-300 bg-white dark:bg-slate-950" /></label>
            <label>Fav Table<input value={favouriteTable} onChange={(e) => setFavouriteTable(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Notes<input value={celebrationNotes} onChange={(e) => setCelebrationNotes(e.target.value)} placeholder="Still water, Oct anniversary" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <button type="button" onClick={async () => {
              if (!guestName.trim()) return;
              await dbPut('business', {id: makeB14Id('gst'), kind: 'b15_hosp_guest', guestName: guestName.trim(), phoneMasked: maskIdentifier(phone, 4), allergies, favouriteTable, celebrationNotes});
              setGuestName('');
              setPhone('');
              await reload();
            }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Save Profile</button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            {guests.map((g) => (
              <div key={g.id} className="p-3 flex justify-between items-center">
                <div><strong>{g.guestName}</strong> ({g.phoneMasked}) · Table: {g.favouriteTable} · <span className="text-rose-600 font-semibold">Allergies: {g.allergies}</span>{g.celebrationNotes ? ` · ${g.celebrationNotes}` : ''}</div>
                <button type="button" onClick={async () => { await dbDelete('business', g.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
        </div>
      </B15PrivacyPinGate>
    </ToolShell>
  );
};

// ============================================================================
// #1487 Food Inventory Consumption Tracker
// ============================================================================
const FoodConsumptionTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [itemName, setItemName] = useState('Atlantic Salmon Fillet (kg)');
  const [opening, setOpening] = useState('14.0');
  const [deliveries, setDeliveries] = useState('25.0');
  const [closing, setClosing] = useState('9.5');
  const [waste, setWaste] = useState('1.2');
  const [theoreticalUsed, setTheoreticalUsed] = useState('26.5');

  const actualUsed = new Decimal(Number(opening) || 0).plus(Number(deliveries) || 0).sub(Number(closing) || 0).sub(Number(waste) || 0).toDecimalPlaces(2).toNumber();
  const variance = new Decimal(actualUsed).sub(Number(theoreticalUsed) || 0).toDecimalPlaces(2).toNumber();

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
          <label>Ingredient<input value={itemName} onChange={(e) => setItemName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Opening Stock<input type="number" step="0.1" value={opening} onChange={(e) => setOpening(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Deliveries<input type="number" step="0.1" value={deliveries} onChange={(e) => setDeliveries(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Closing Count<input type="number" step="0.1" value={closing} onChange={(e) => setClosing(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Logged Waste<input type="number" step="0.1" value={waste} onChange={(e) => setWaste(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Theoretical Sales Usage<input type="number" step="0.1" value={theoreticalUsed} onChange={(e) => setTheoreticalUsed(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono">
          Actual Kitchen Usage: <strong>{actualUsed.toFixed(2)}</strong> · Theoretical Recipe Usage: <strong>{Number(theoreticalUsed).toFixed(2)}</strong> · Unexplained Yield Variance: <strong className={Math.abs(variance) > 1 ? 'text-rose-600' : 'text-emerald-600'}>{variance > 0 ? `+${variance.toFixed(2)} (Over-portioning / Shrinkage)` : variance.toFixed(2)}</strong>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1488 Food Expiry & Rotation Planner (FEFO + Opened-On Shelf Life)
// ============================================================================
const FoodExpiryFefoTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [batches, setBatches] = useState<HospFoodBatchRec[]>([]);
  const [itemName, setItemName] = useState('');
  const [qty, setQty] = useState('4');
  const [unit, setUnit] = useState('L');
  const [storage, setStorage] = useState('Walk-In Chiller');
  const [baseExpiryDate, setBaseExpiryDate] = useState(todayYmd());
  const [openedDate, setOpenedDate] = useState('');
  const [openedShelfLifeDays, setOpenedShelfLifeDays] = useState('3');

  const reload = async () => {
    const all = await dbGetAll<HospFoodBatchRec>('business');
    setBatches(all.filter((x) => x.kind === 'b15_hosp_batch'));
  };
  useEffect(() => { void reload(); }, []);

  const sorted = useMemo(() => sortFefoFoodStock(batches, todayYmd()), [batches]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>Ingredient Batch<input value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Heavy Cream 35%" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Qty &amp; Unit<div className="flex gap-1 mt-1"><input type="number" step="0.1" value={qty} onChange={(e) => setQty(e.target.value)} className="w-1/2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input value={unit} onChange={(e) => setUnit(e.target.value)} className="w-1/2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div></label>
          <label>Zone<select value={storage} onChange={(e) => setStorage(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{['Walk-In Chiller', 'Freezer', 'Dry Store', 'Prep Line'].map((z) => <option key={z} value={z}>{z}</option>)}</select></label>
          <label>Pack Expiry<input type="date" value={baseExpiryDate} onChange={(e) => setBaseExpiryDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Opened On / +Days<div className="flex gap-1 mt-1"><input type="date" value={openedDate} onChange={(e) => setOpenedDate(e.target.value)} className="w-2/3 h-9 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" min={1} value={openedShelfLifeDays} onChange={(e) => setOpenedShelfLifeDays(e.target.value)} className="w-1/3 h-9 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
          <button type="button" onClick={async () => {
            if (!itemName.trim()) return;
            await dbPut('business', {id: makeB14Id('fbat'), kind: 'b15_hosp_batch', itemName: itemName.trim(), qty: Math.max(0.1, Number(qty) || 1), unit, storage, baseExpiryDate, openedDate: openedDate || undefined, openedShelfLifeDays: openedDate ? Math.max(1, Number(openedShelfLifeDays) || 3) : undefined});
            setItemName('');
            await reload();
          }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Batch</button>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {sorted.map((b) => (
            <div key={b.id} className="p-3 flex flex-wrap justify-between items-center gap-2">
              <div>
                <strong>{b.itemName}</strong> ({b.qty} {b.unit} · {b.storage}) · Effective Expiry: <strong className="font-mono">{b.effectiveExpiry}</strong> ({b.daysLeft}d) · <span className={b.fefoStatus === 'Expired' ? 'text-rose-600 font-bold' : b.fefoStatus === 'Use First' ? 'text-amber-600 font-bold' : 'text-emerald-600'}>{b.fefoStatus}</span>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={async () => { await createSharedReminderB14({title: `Kitchen FEFO Alert: ${b.itemName}`, description: `Use/inspect ${b.storage} batch.`, date: b.effectiveExpiry, time: '08:00'}); showToast('Added shared kitchen reminder.', 'success'); }} className="text-blue-600"><Bell className="w-4 h-4" /></button>
                <button type="button" onClick={async () => { await dbDelete('business', b.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch15HospitalityPartA(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b15-1476': return <MenuManagerTool {...props} />;
    case 'b15-1477': return <MenuCostingTool {...props} />;
    case 'b15-1478': return <MenuEngineeringTool {...props} />;
    case 'b15-1479': return <CommercialRecipeScalerTool {...props} />;
    case 'b15-1480': return <PrepSheetTool {...props} />;
    case 'b15-1481': return <KotBuilderTool {...props} />;
    case 'b15-1482': return <TableBoardAndLayoutTool {...props} mode="board" />;
    case 'b15-1483': return <TableBoardAndLayoutTool {...props} mode="layout" />;
    case 'b15-1484': return <ReservationRegisterTool {...props} />;
    case 'b15-1485': return <WaitlistManagerTool {...props} />;
    case 'b15-1486': return <GuestPreferenceTool {...props} />;
    case 'b15-1487': return <FoodConsumptionTool {...props} />;
    case 'b15-1488': return <FoodExpiryFefoTool {...props} />;
    default: return null;
  }
}
