import React, {useEffect, useMemo, useState} from 'react';
import Decimal from 'decimal.js';
import {AlertCircle, Bell, CheckCircle2, ExternalLink, RotateCw, Star, Trash2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {settleGroupExpenses, type GroupExpenseItem} from '../suite18-travel/travelEngines';
import {
  LAUNDRY_CATEGORY_WEIGHTS_KG,
  advanceChoreRotation,
  calcLaundryLoadWeight,
  calcNextDueDateYmd,
  calcReturnDeadline,
  calcSubscriptionSummary,
  calcTipSplit,
  calcWarrantyExpiry,
  compareUnitPrices,
  evaluateCouponRules,
  evaluateSequentialDiscounts,
  generateRecurringPayments,
  splitBillExact,
  type BillingCycle,
  type ComparableUnit,
} from './everydayEngines';

function newUid(prefix: string): string {
  const r = new Uint32Array(1);
  crypto.getRandomValues(r);
  return `${prefix}_${Date.now()}_${r[0].toString(36)}`;
}

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

function isValidHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function csvCell(v: unknown): string {
  const s = String(v ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

const EverydayNotice: React.FC<{text: string}> = ({text}) => (
  <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
    <span>{text}</span>
  </div>
);

interface ShoppingListItem {
  id: string;
  kind: 'b6_shopping_list';
  listName: string;
  name: string;
  qty: number;
  estPrice: number;
  category: string;
  purchased: boolean;
}

/* #576 Shopping List Manager */
const ShoppingListManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<ShoppingListItem[]>([]);
  const [activeList, setActiveList] = useState('Groceries');
  const [newListName, setNewListName] = useState('');
  const [name, setName] = useState('');
  const [qty, setQty] = useState('1');
  const [estPrice, setEstPrice] = useState('0');
  const [category, setCategory] = useState('Produce');

  const reload = async () => {
    const all = await dbGetAll<Record<string, unknown>>('toolState');
    setItems(all.filter((x) => x.kind === 'b6_shopping_list') as unknown as ShoppingListItem[]);
  };
  useEffect(() => { void reload(); }, []);

  const listNames = useMemo(() => {
    const set = new Set<string>(['Groceries', 'Household', activeList]);
    items.forEach((i) => { if (i.listName) set.add(i.listName); });
    return Array.from(set);
  }, [items, activeList]);

  const visibleItems = useMemo(() => items.filter((i) => (i.listName || 'Groceries') === activeList), [items, activeList]);
  const estTotal = useMemo(
    () => visibleItems.reduce((acc, i) => acc.plus(new Decimal(Number(i.estPrice) || 0).times(Math.max(0, Number(i.qty) || 0))), new Decimal(0)),
    [visibleItems],
  );
  const remainingTotal = useMemo(
    () => visibleItems.filter((i) => !i.purchased).reduce((acc, i) => acc.plus(new Decimal(Number(i.estPrice) || 0).times(Math.max(0, Number(i.qty) || 0))), new Decimal(0)),
    [visibleItems],
  );

  const addItem = async () => {
    if (!name.trim()) return;
    const item: ShoppingListItem = {
      id: newUid('shop'),
      kind: 'b6_shopping_list',
      listName: activeList,
      name: name.trim(),
      qty: Math.max(0.1, Number(qty) || 1),
      estPrice: Math.max(0, Number(estPrice) || 0),
      category: category.trim() || 'General',
      purchased: false,
    };
    await dbPut('toolState', item as unknown as {id: string});
    setName('');
    await reload();
  };

  const toggle = async (item: ShoppingListItem) => {
    await dbPut('toolState', {...item, purchased: !item.purchased} as unknown as {id: string});
    await reload();
  };

  const remove = async (id: string) => {
    await dbDelete('toolState', id);
    await reload();
  };

  const clearPurchased = async () => {
    for (const i of visibleItems) {
      if (i.purchased) await dbDelete('toolState', i.id);
    }
    await reload();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <EverydayNotice text="Items pushed from #535 Grocery List Generator appear automatically in the Groceries list. Estimates are calculated from values you enter." />
        <div className="flex flex-wrap items-center gap-2">
          {listNames.map((ln) => (
            <button
              key={ln}
              type="button"
              onClick={() => setActiveList(ln)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${activeList === ln ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-300 dark:border-slate-700'}`}
            >
              {ln} ({items.filter((i) => (i.listName || 'Groceries') === ln).length})
            </button>
          ))}
          <input value={newListName} onChange={(e) => setNewListName(e.target.value)} placeholder="New list name..." className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs" />
          <button type="button" onClick={() => { if (newListName.trim()) { setActiveList(newListName.trim()); setNewListName(''); } }} className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white text-xs">Switch/Create</button>
        </div>

        <div className="grid sm:grid-cols-5 gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Item name" className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input type="number" step="0.1" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Qty" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input type="number" step="0.01" value={estPrice} onChange={(e) => setEstPrice(e.target.value)} placeholder="Est. unit price" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={addItem} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">Add to {activeList}</button>
          <button type="button" onClick={clearPurchased} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm">Clear Purchased</button>
          <button type="button" onClick={() => downloadText(`${activeList}-shopping-list.txt`, visibleItems.map((i) => `[${i.purchased ? 'x' : ' '}] ${i.name} x${i.qty} (${i.category})`).join('\n'))} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm">Export TXT</button>
        </div>

        <div className="grid sm:grid-cols-3 gap-3 text-sm">
          <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60">Items: <strong>{visibleItems.length}</strong> ({visibleItems.filter((i) => !i.purchased).length} remaining)</div>
          <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60">Estimated Total: <strong>{estTotal.toFixed(2)}</strong></div>
          <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60">Remaining Est.: <strong>{remainingTotal.toFixed(2)}</strong></div>
        </div>

        <div className="space-y-2">
          {visibleItems.length === 0 ? (
            <p className="text-sm text-slate-500">No items in "{activeList}" yet.</p>
          ) : visibleItems.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
              <label className="flex items-center gap-3 cursor-pointer flex-1">
                <input type="checkbox" checked={item.purchased} onChange={() => void toggle(item)} className="w-4 h-4" />
                <span className={item.purchased ? 'line-through text-slate-400 text-sm' : 'text-sm font-medium'}>
                  {item.name} × {item.qty}
                </span>
                <span className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">{item.category}</span>
              </label>
              <span className="text-xs text-slate-500">{new Decimal(Number(item.estPrice) || 0).times(item.qty).toFixed(2)}</span>
              <button type="button" onClick={() => void remove(item.id)} aria-label="Remove item" className="text-rose-500 hover:text-rose-600 p-1"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

/* #577 Price Comparison Calculator */
const PriceComparisonTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [offers, setOffers] = useState([
    {id: '1', seller: 'Store A (Regular)', price: '12.99', qty: '1', notes: 'Standard shipping free'},
    {id: '2', seller: 'Store B (2-Pack)', price: '23.50', qty: '2', notes: 'Local pickup'},
    {id: '3', seller: 'Store C (Club Bulk)', price: '54.00', qty: '5', notes: 'Member pack'},
  ]);

  const evaluated = useMemo(() => {
    const valid = offers.map((o) => {
      const p = Number(o.price);
      const q = Number(o.qty);
      const unit = Number.isFinite(p) && p >= 0 && Number.isFinite(q) && q > 0 ? new Decimal(p).div(q) : null;
      return {...o, unit};
    });
    const nums = valid.filter((v) => v.unit !== null).map((v) => v.unit!.toNumber());
    const minUnit = nums.length ? Math.min(...nums) : null;
    const maxUnit = nums.length ? Math.max(...nums) : null;
    return {valid, minUnit, maxUnit};
  }, [offers]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <EverydayNotice text="Manual seller offers only — this offline tool does not scrape live store listings or check retailer stock." />
        <div className="space-y-2">
          {offers.map((o, idx) => (
            <div key={o.id} className="grid sm:grid-cols-4 gap-2 p-2 rounded-xl border border-slate-200 dark:border-slate-800">
              <input value={o.seller} onChange={(e) => setOffers((prev) => prev.map((x, i) => i === idx ? {...x, seller: e.target.value} : x))} placeholder="Seller / Pack" className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
              <input type="number" step="0.01" value={o.price} onChange={(e) => setOffers((prev) => prev.map((x, i) => i === idx ? {...x, price: e.target.value} : x))} placeholder="Total Price" className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
              <input type="number" step="0.1" value={o.qty} onChange={(e) => setOffers((prev) => prev.map((x, i) => i === idx ? {...x, qty: e.target.value} : x))} placeholder="Units / Items" className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
              <div className="flex items-center gap-2">
                <input value={o.notes} onChange={(e) => setOffers((prev) => prev.map((x, i) => i === idx ? {...x, notes: e.target.value} : x))} placeholder="Notes" className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
                {offers.length > 2 && (
                  <button type="button" onClick={() => setOffers((prev) => prev.filter((_, i) => i !== idx))} className="text-rose-500 p-1"><Trash2 className="w-4 h-4" /></button>
                )}
              </div>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => setOffers((prev) => [...prev, {id: newUid('off'), seller: `Offer ${prev.length + 1}`, price: '10.00', qty: '1', notes: ''}])} className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium">Add Offer</button>

        <div className="space-y-2">
          {evaluated.valid.map((v) => {
            const isBest = v.unit !== null && evaluated.minUnit !== null && Math.abs(v.unit.toNumber() - evaluated.minUnit) < 1e-9;
            const saveVsWorstPct = v.unit !== null && evaluated.maxUnit && evaluated.maxUnit > 0
              ? (((evaluated.maxUnit - v.unit.toNumber()) / evaluated.maxUnit) * 100).toFixed(1)
              : '0.0';
            return (
              <div key={v.id} className={`p-3 rounded-xl border flex flex-wrap justify-between items-center gap-2 ${isBest ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30' : 'border-slate-200 dark:border-slate-800'}`}>
                <div>
                  <span className="font-semibold text-sm">{v.seller || 'Unnamed Offer'}</span>
                  {isBest && <span className="ml-2 text-xs px-2 py-0.5 rounded bg-emerald-600 text-white">Best Unit Value</span>}
                  {v.notes && <div className="text-xs text-slate-500">{v.notes}</div>}
                </div>
                <div className="text-right text-sm">
                  {v.unit !== null ? (
                    <>
                      <div className="font-bold">{v.unit.toFixed(4)} / unit</div>
                      <div className="text-xs text-slate-500">{saveVsWorstPct}% cheaper per unit vs highest offer</div>
                    </>
                  ) : <span className="text-rose-500 text-xs">Invalid price or quantity</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

/* #578 Unit Price Comparator */
const UnitPriceComparatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [offers, setOffers] = useState<Array<{id: string; label: string; price: string; qty: string; unit: ComparableUnit}>>([
    {id: 'u1', label: 'Small Box (400g)', price: '3.60', qty: '400', unit: 'g'},
    {id: 'u2', label: 'Family Bag (1.2kg)', price: '9.00', qty: '1.2', unit: 'kg'},
    {id: 'u3', label: 'Import Pack (16 oz)', price: '4.10', qty: '16', unit: 'oz'},
  ]);
  const res = useMemo(() => compareUnitPrices(offers), [offers]);
  const units: ComparableUnit[] = ['g', 'kg', 'oz', 'lb', 'ml', 'l', 'fl_oz', 'm', 'cm', 'piece', 'pack'];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <div className="space-y-2">
          {offers.map((o, idx) => (
            <div key={o.id} className="grid sm:grid-cols-4 gap-2">
              <input value={o.label} onChange={(e) => setOffers((p) => p.map((x, i) => i === idx ? {...x, label: e.target.value} : x))} placeholder="Label" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
              <input type="number" step="0.01" value={o.price} onChange={(e) => setOffers((p) => p.map((x, i) => i === idx ? {...x, price: e.target.value} : x))} placeholder="Price" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
              <input type="number" step="0.01" value={o.qty} onChange={(e) => setOffers((p) => p.map((x, i) => i === idx ? {...x, qty: e.target.value} : x))} placeholder="Quantity" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
              <div className="flex gap-2">
                <select value={o.unit} onChange={(e) => setOffers((p) => p.map((x, i) => i === idx ? {...x, unit: e.target.value as ComparableUnit} : x))} className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm">
                  {units.map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
                {offers.length > 2 && <button type="button" onClick={() => setOffers((p) => p.filter((_, i) => i !== idx))} className="text-rose-500 p-1"><Trash2 className="w-4 h-4" /></button>}
              </div>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => setOffers((p) => [...p, {id: newUid('u'), label: `Pack ${p.length + 1}`, price: '5.00', qty: '500', unit: p[0]?.unit || 'g'}])} className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium">Add Package</button>

        {!res.ok ? (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm">{res.error}</div>
        ) : (
          <div className="space-y-2">
            <div className="text-xs text-slate-500">Normalized per <strong>{res.baseUnitLabel}</strong></div>
            {res.results.map((r) => (
              <div key={r.id} className={`p-3 rounded-xl border flex justify-between items-center ${r.isBestValue ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30' : 'border-slate-200 dark:border-slate-800'}`}>
                <span className="font-medium text-sm">{r.label} {r.isBestValue && <span className="ml-2 text-xs px-2 py-0.5 rounded bg-emerald-600 text-white">Lowest Unit Cost</span>}</span>
                <span className="font-bold text-sm">{r.pricePerBase} / {res.baseUnitLabel}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

/* #579 Discount Comparison Tool */
const DiscountComparisonTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [priceA, setPriceA] = useState('120');
  const [stepsA, setStepsA] = useState<Array<{type: 'percent' | 'fixed'; value: string}>>([
    {type: 'percent', value: '20'},
    {type: 'percent', value: '10'},
  ]);
  const [priceB, setPriceB] = useState('120');
  const [stepsB, setStepsB] = useState<Array<{type: 'percent' | 'fixed'; value: string}>>([
    {type: 'percent', value: '25'},
    {type: 'fixed', value: '5'},
  ]);

  const evalA = useMemo(() => evaluateSequentialDiscounts(priceA, stepsA), [priceA, stepsA]);
  const evalB = useMemo(() => evaluateSequentialDiscounts(priceB, stepsB), [priceB, stepsB]);

  const renderSide = (
    title: string,
    price: string,
    setPrice: (s: string) => void,
    steps: Array<{type: 'percent' | 'fixed'; value: string}>,
    setSteps: React.Dispatch<React.SetStateAction<Array<{type: 'percent' | 'fixed'; value: string}>>>,
    evalRes: ReturnType<typeof evaluateSequentialDiscounts>,
    isCheaper: boolean,
  ) => (
    <div className={`p-4 rounded-xl border space-y-3 ${isCheaper ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20' : 'border-slate-200 dark:border-slate-800'}`}>
      <div className="flex justify-between items-center">
        <h3 className="font-semibold text-sm">{title}</h3>
        {isCheaper && <span className="text-xs px-2 py-0.5 rounded bg-emerald-600 text-white">Better Final Price</span>}
      </div>
      <label className="block text-xs">Original Price
        <input type="number" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className="mt-1 w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
      </label>
      <div className="space-y-1.5">
        {steps.map((st, idx) => (
          <div key={idx} className="flex gap-2">
            <select value={st.type} onChange={(e) => setSteps((p) => p.map((x, i) => i === idx ? {...x, type: e.target.value as 'percent' | 'fixed'} : x))} className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs">
              <option value="percent">% Off</option>
              <option value="fixed">$ Fixed Off</option>
            </select>
            <input type="number" step="0.01" value={st.value} onChange={(e) => setSteps((p) => p.map((x, i) => i === idx ? {...x, value: e.target.value} : x))} className="flex-1 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs" />
            {steps.length > 1 && <button type="button" onClick={() => setSteps((p) => p.filter((_, i) => i !== idx))} className="text-rose-500 p-1"><Trash2 className="w-3.5 h-3.5" /></button>}
          </div>
        ))}
        <button type="button" onClick={() => setSteps((p) => [...p, {type: 'percent', value: '5'}])} className="text-xs text-indigo-600 font-medium">+ Add Discount Step</button>
      </div>
      {evalRes.ok ? (
        <div className="text-xs space-y-1 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div>Final Price: <strong className="text-base">{evalRes.finalPrice}</strong></div>
          <div>Saved: <strong>{evalRes.totalSavings}</strong> ({evalRes.effectiveDiscountPct}% effective off)</div>
          <ul className="text-slate-500 list-disc pl-4">
            {evalRes.stepsTrace.map((t, i) => <li key={i}>{t}</li>)}
          </ul>
        </div>
      ) : <div className="text-xs text-rose-500">{evalRes.error}</div>}
    </div>
  );

  const aCheaper = evalA.ok && evalB.ok && Number(evalA.finalPrice) < Number(evalB.finalPrice);
  const bCheaper = evalA.ok && evalB.ok && Number(evalB.finalPrice) < Number(evalA.finalPrice);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid md:grid-cols-2 gap-4">
        {renderSide('Offer A', priceA, setPriceA, stepsA, setStepsA, evalA, aCheaper)}
        {renderSide('Offer B', priceB, setPriceB, stepsB, setStepsB, evalB, bCheaper)}
      </div>
    </ToolShell>
  );
};

/* #580 Coupon Savings Calculator */
const CouponSavingsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [eligibleSubtotal, setEligibleSubtotal] = useState('85');
  const [excludedSubtotal, setExcludedSubtotal] = useState('15');
  const [couponType, setCouponType] = useState<'percent' | 'fixed'>('percent');
  const [couponValue, setCouponValue] = useState('20');
  const [minSpend, setMinSpend] = useState('50');
  const [maxCap, setMaxCap] = useState('15');

  const result = useMemo(
    () => evaluateCouponRules({eligibleSubtotal, excludedSubtotal, couponType, couponValue, minSpend, maxCap}),
    [eligibleSubtotal, excludedSubtotal, couponType, couponValue, minSpend, maxCap],
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <EverydayNotice text="Promo rules vary by store; this calculator checks the threshold, exclusion, and cap rules you configure here." />
        <div className="grid sm:grid-cols-3 gap-3 text-xs">
          <label>Eligible Items Subtotal
            <input type="number" step="0.01" value={eligibleSubtotal} onChange={(e) => setEligibleSubtotal(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Excluded Items Subtotal
            <input type="number" step="0.01" value={excludedSubtotal} onChange={(e) => setExcludedSubtotal(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Coupon Type
            <select value={couponType} onChange={(e) => setCouponType(e.target.value as 'percent' | 'fixed')} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm">
              <option value="percent">Percent Off (%)</option>
              <option value="fixed">Fixed Dollar Off</option>
            </select>
          </label>
          <label>Coupon Value
            <input type="number" step="0.01" value={couponValue} onChange={(e) => setCouponValue(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Min Eligible Spend
            <input type="number" step="0.01" value={minSpend} onChange={(e) => setMinSpend(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Max Discount Cap (0 = none)
            <input type="number" step="0.01" value={maxCap} onChange={(e) => setMaxCap(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
        </div>

        <div className={`p-4 rounded-xl border ${result.eligible ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30' : 'border-amber-400 bg-amber-50 dark:bg-amber-950/30'}`}>
          <div className="font-semibold text-sm">{result.eligible ? 'Coupon Eligible' : 'Minimum Spend Not Met'}</div>
          <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">{result.reason}</div>
          <div className="grid sm:grid-cols-2 gap-3 mt-3 text-sm">
            <div>Coupon Discount: <strong>-{result.discountAmount}</strong></div>
            <div>Final Cart Total: <strong>{result.finalTotal}</strong></div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

interface PriceHistoryItem {
  id: string;
  kind: 'b6_price_history';
  product: string;
  seller: string;
  price: number;
  dateYmd: string;
}

/* #581 Price History Notebook */
const PriceHistoryNotebookTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<PriceHistoryItem[]>([]);
  const [product, setProduct] = useState('Noise-Cancelling Headphones');
  const [seller, setSeller] = useState('Store A');
  const [price, setPrice] = useState('249.00');
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [filterProduct, setFilterProduct] = useState('');

  const reload = async () => {
    const all = await dbGetAll<Record<string, unknown>>('toolState');
    setRows(all.filter((x) => x.kind === 'b6_price_history') as unknown as PriceHistoryItem[]);
  };
  useEffect(() => { void reload(); }, []);

  const addEntry = async () => {
    const p = Number(price);
    if (!product.trim() || !Number.isFinite(p) || p < 0) return;
    await dbPut('toolState', {
      id: newUid('ph'),
      kind: 'b6_price_history',
      product: product.trim(),
      seller: seller.trim() || 'Unknown',
      price: p,
      dateYmd: dateYmd || todayYmd(),
    } as unknown as {id: string});
    await reload();
  };

  const filtered = useMemo(
    () => rows
      .filter((r) => !filterProduct.trim() || r.product.toLowerCase().includes(filterProduct.toLowerCase()))
      .sort((a, b) => a.dateYmd.localeCompare(b.dateYmd)),
    [rows, filterProduct],
  );

  const summary = useMemo(() => {
    if (filtered.length === 0) return null;
    const nums = filtered.map((r) => r.price);
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    const first = filtered[0].price;
    const last = filtered[filtered.length - 1].price;
    const pctChange = first > 0 ? (((last - first) / first) * 100).toFixed(1) : '0.0';
    return {min: min.toFixed(2), max: max.toFixed(2), pctChange};
  }, [filtered]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <EverydayNotice text="Manual price log stored locally — does not automatically fetch historical prices from external stores." />
        <div className="grid sm:grid-cols-4 gap-2">
          <input value={product} onChange={(e) => setProduct(e.target.value)} placeholder="Product" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input value={seller} onChange={(e) => setSeller(e.target.value)} placeholder="Seller" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input type="number" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Price" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={addEntry} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">Log Observation</button>
          <input value={filterProduct} onChange={(e) => setFilterProduct(e.target.value)} placeholder="Filter by product..." className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
        </div>

        {summary && (
          <div className="grid sm:grid-cols-3 gap-3 text-sm">
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60">Lowest Seen: <strong>{summary.min}</strong></div>
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60">Highest Seen: <strong>{summary.max}</strong></div>
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60">First → Latest Change: <strong>{summary.pctChange}%</strong></div>
          </div>
        )}

        <div className="space-y-2">
          {filtered.map((r) => (
            <div key={r.id} className="flex justify-between items-center p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-sm">
              <div><strong>{r.product}</strong> · <span className="text-slate-500">{r.seller} ({r.dateYmd})</span></div>
              <div className="flex items-center gap-3">
                <strong>{r.price.toFixed(2)}</strong>
                <button type="button" onClick={() => void dbDelete('toolState', r.id).then(reload)} className="text-rose-500 p-1"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

interface WarrantyItem {
  id: string;
  kind: 'b6_warranty';
  product: string;
  brand: string;
  purchaseYmd: string;
  durationValue: number;
  durationUnit: 'months' | 'years';
  receiptRef: string;
}

/* #582 Warranty Tracker */
const WarrantyTrackerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<WarrantyItem[]>([]);
  const [product, setProduct] = useState('');
  const [brand, setBrand] = useState('');
  const [purchaseYmd, setPurchaseYmd] = useState(todayYmd());
  const [durationValue, setDurationValue] = useState('24');
  const [durationUnit, setDurationUnit] = useState<'months' | 'years'>('months');
  const [receiptRef, setReceiptRef] = useState('');

  const reload = async () => {
    const all = await dbGetAll<Record<string, unknown>>('toolState');
    setItems(all.filter((x) => x.kind === 'b6_warranty') as unknown as WarrantyItem[]);
  };
  useEffect(() => { void reload(); }, []);

  const addWarranty = async () => {
    if (!product.trim()) return;
    await dbPut('toolState', {
      id: newUid('war'),
      kind: 'b6_warranty',
      product: product.trim(),
      brand: brand.trim(),
      purchaseYmd: purchaseYmd || todayYmd(),
      durationValue: Math.max(0, Number(durationValue) || 12),
      durationUnit,
      receiptRef: receiptRef.trim(),
    } as unknown as {id: string});
    setProduct('');
    setReceiptRef('');
    await reload();
  };

  const today = todayYmd();

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <div className="grid sm:grid-cols-3 gap-2 text-xs">
          <label>Product Name
            <input value={product} onChange={(e) => setProduct(e.target.value)} placeholder="Laptop / Washer" className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Brand / Seller
            <input value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Optional" className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Purchase Date
            <input type="date" value={purchaseYmd} onChange={(e) => setPurchaseYmd(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Coverage Length
            <input type="number" value={durationValue} onChange={(e) => setDurationValue(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Unit
            <select value={durationUnit} onChange={(e) => setDurationUnit(e.target.value as 'months' | 'years')} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm">
              <option value="months">Months</option>
              <option value="years">Years</option>
            </select>
          </label>
          <label>Receipt / Serial Ref
            <input value={receiptRef} onChange={(e) => setReceiptRef(e.target.value)} placeholder="INV-1234" className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
        </div>
        <button type="button" onClick={addWarranty} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">Save Warranty</button>

        <div className="space-y-2">
          {items.map((w) => {
            const calc = calcWarrantyExpiry(w.purchaseYmd, w.durationValue, w.durationUnit, today);
            return (
              <div key={w.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-2 text-sm">
                <div>
                  <strong>{w.product}</strong> {w.brand ? `(${w.brand})` : ''}
                  <div className="text-xs text-slate-500">Purchased {w.purchaseYmd} · {w.durationValue} {w.durationUnit} {w.receiptRef ? `· Ref: ${w.receiptRef}` : ''}</div>
                </div>
                <div className="flex items-center gap-2">
                  {calc.ok && (
                    <span className={`text-xs px-2 py-0.5 rounded font-medium ${calc.status === 'Expired' ? 'bg-rose-100 text-rose-700' : calc.status === 'Expiring Soon' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'}`}>
                      {calc.status} · Exp {calc.expiryYmd} ({calc.daysRemaining}d)
                    </span>
                  )}
                  <button type="button" onClick={() => void dbDelete('toolState', w.id).then(reload)} className="text-rose-500 p-1"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

interface PurchaseRecord {
  id: string;
  kind: 'b6_purchase_record';
  product: string;
  purchaseYmd: string;
  price: number;
  seller: string;
  orderRef: string;
  notes: string;
}

/* #583 Purchase Record Organiser */
const PurchaseRecordOrganiserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [records, setRecords] = useState<PurchaseRecord[]>([]);
  const [product, setProduct] = useState('');
  const [purchaseYmd, setPurchaseYmd] = useState(todayYmd());
  const [price, setPrice] = useState('0');
  const [seller, setSeller] = useState('');
  const [orderRef, setOrderRef] = useState('');
  const [notes, setNotes] = useState('');
  const [search, setSearch] = useState('');

  const reload = async () => {
    const all = await dbGetAll<Record<string, unknown>>('toolState');
    setRecords(all.filter((x) => x.kind === 'b6_purchase_record') as unknown as PurchaseRecord[]);
  };
  useEffect(() => { void reload(); }, []);

  const addRecord = async () => {
    if (!product.trim()) return;
    await dbPut('toolState', {
      id: newUid('pur'),
      kind: 'b6_purchase_record',
      product: product.trim(),
      purchaseYmd: purchaseYmd || todayYmd(),
      price: Math.max(0, Number(price) || 0),
      seller: seller.trim() || 'Store',
      orderRef: orderRef.trim(),
      notes: notes.trim(),
    } as unknown as {id: string});
    setProduct('');
    setOrderRef('');
    setNotes('');
    await reload();
  };

  const filtered = useMemo(
    () => records.filter((r) => !search.trim() || [r.product, r.seller, r.orderRef, r.notes].join(' ').toLowerCase().includes(search.toLowerCase())),
    [records, search],
  );

  const exportCsv = () => {
    const lines = ['Product,Date,Price,Seller,OrderRef,Notes'];
    for (const r of filtered) {
      lines.push([r.product, r.purchaseYmd, r.price.toFixed(2), r.seller, r.orderRef, r.notes].map(csvCell).join(','));
    }
    downloadText('purchase-records.csv', lines.join('\n'), 'text/csv');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <div className="grid sm:grid-cols-3 gap-2">
          <input value={product} onChange={(e) => setProduct(e.target.value)} placeholder="Item / Product" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input type="date" value={purchaseYmd} onChange={(e) => setPurchaseYmd(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input type="number" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Price paid" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input value={seller} onChange={(e) => setSeller(e.target.value)} placeholder="Seller" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input value={orderRef} onChange={(e) => setOrderRef(e.target.value)} placeholder="Order / Receipt #" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={addRecord} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">Save Record</button>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search records..." className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <button type="button" onClick={exportCsv} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm">Export CSV</button>
          <button type="button" onClick={() => downloadText('purchase-records.json', JSON.stringify(filtered, null, 2), 'application/json')} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm">Export JSON</button>
        </div>
        <div className="space-y-2">
          {filtered.map((r) => (
            <div key={r.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex justify-between items-center text-sm">
              <div>
                <strong>{r.product}</strong> · {r.seller} ({r.purchaseYmd}) {r.orderRef && <span className="text-xs text-slate-500">#{r.orderRef}</span>}
                {r.notes && <div className="text-xs text-slate-500">{r.notes}</div>}
              </div>
              <div className="flex items-center gap-3">
                <strong>{r.price.toFixed(2)}</strong>
                <button type="button" onClick={() => void dbDelete('toolState', r.id).then(reload)} className="text-rose-500 p-1"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

/* #584 Return Deadline Calculator */
const ReturnDeadlineTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [purchaseYmd, setPurchaseYmd] = useState(todayYmd());
  const [windowDays, setWindowDays] = useState('30');
  const [mode, setMode] = useState<'calendar' | 'business'>('calendar');
  const [refYmd, setRefYmd] = useState(todayYmd());

  const res = useMemo(() => calcReturnDeadline(purchaseYmd, Number(windowDays) || 0, mode, refYmd), [purchaseYmd, windowDays, mode, refYmd]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <EverydayNotice text="Retailer return policies vary (e.g., delivery date vs purchase date, holiday extensions, public holidays). Business-day mode skips Saturdays and Sundays only." />
        <div className="grid sm:grid-cols-4 gap-3 text-xs">
          <label>Purchase / Delivery Date
            <input type="date" value={purchaseYmd} onChange={(e) => setPurchaseYmd(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Return Window (Days)
            <input type="number" value={windowDays} onChange={(e) => setWindowDays(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Day Counting Mode
            <select value={mode} onChange={(e) => setMode(e.target.value as 'calendar' | 'business')} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm">
              <option value="calendar">Calendar Days</option>
              <option value="business">Business Days (Mon–Fri)</option>
            </select>
          </label>
          <label>Check Against Date
            <input type="date" value={refYmd} onChange={(e) => setRefYmd(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
        </div>
        {res.ok ? (
          <div className={`p-4 rounded-xl border ${res.daysRemaining < 0 ? 'border-rose-400 bg-rose-50 dark:bg-rose-950/30' : 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30'}`}>
            <div className="text-sm">Last Return Date: <strong className="text-lg">{res.deadlineYmd}</strong></div>
            <div className="text-xs mt-1">{res.daysRemaining < 0 ? `Expired ${Math.abs(res.daysRemaining)} days ago` : `${res.daysRemaining} days remaining`}</div>
          </div>
        ) : <div className="text-sm text-rose-500">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

interface SubscriptionItem {
  id: string;
  kind: 'b6_subscription';
  name: string;
  amount: string;
  cycle: BillingCycle;
  nextRenewalYmd: string;
  active: boolean;
  notes: string;
}

/* #585 Subscription Tracker */
const SubscriptionTrackerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [subs, setSubs] = useState<SubscriptionItem[]>([]);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('14.99');
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [nextRenewalYmd, setNextRenewalYmd] = useState(todayYmd());
  const [notes, setNotes] = useState('');

  const reload = async () => {
    const all = await dbGetAll<Record<string, unknown>>('toolState');
    setSubs(all.filter((x) => x.kind === 'b6_subscription') as unknown as SubscriptionItem[]);
  };
  useEffect(() => { void reload(); }, []);

  const summary = useMemo(() => calcSubscriptionSummary(subs), [subs]);

  const addSub = async () => {
    if (!name.trim()) return;
    await dbPut('toolState', {
      id: newUid('sub'),
      kind: 'b6_subscription',
      name: name.trim(),
      amount: String(Math.max(0, Number(amount) || 0)),
      cycle,
      nextRenewalYmd: nextRenewalYmd || todayYmd(),
      active: true,
      notes: notes.trim(),
    } as unknown as {id: string});
    setName('');
    setNotes('');
    await reload();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <EverydayNotice text="Manual subscription tracker — does not read bank feeds or automatically charge/cancel external subscriptions." />
        <div className="grid sm:grid-cols-5 gap-2 text-xs">
          <label>Service Name
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Cloud / Gym" className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Amount
            <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Billing Cycle
            <select value={cycle} onChange={(e) => setCycle(e.target.value as BillingCycle)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm">
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="yearly">Yearly</option>
            </select>
          </label>
          <label>Next Renewal
            <input type="date" value={nextRenewalYmd} onChange={(e) => setNextRenewalYmd(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Notes
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Shared / Plan" className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
        </div>
        <button type="button" onClick={addSub} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">Add Subscription</button>

        <div className="grid sm:grid-cols-3 gap-3 text-sm">
          <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60">Active Plans: <strong>{subs.filter((s) => s.active).length}</strong></div>
          <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60">Monthly Equivalent: <strong>{summary.monthlyEquivalent}</strong></div>
          <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60">Annualized Total: <strong>{summary.annualTotal}</strong></div>
        </div>

        <div className="space-y-2">
          {subs.map((s) => (
            <div key={s.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-2 text-sm">
              <div>
                <strong className={!s.active ? 'line-through text-slate-400' : ''}>{s.name}</strong> · {Number(s.amount).toFixed(2)} / {s.cycle}
                <div className="text-xs text-slate-500">Next renewal: {s.nextRenewalYmd} {s.notes ? `· ${s.notes}` : ''}</div>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => void dbPut('toolState', {...s, active: !s.active} as unknown as {id: string}).then(reload)} className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs">
                  {s.active ? 'Pause' : 'Resume'}
                </button>
                <button type="button" onClick={() => void dbDelete('toolState', s.id).then(reload)} className="text-rose-500 p-1"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

/* #586 Recurring Payment Calculator */
const RecurringPaymentTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [amount, setAmount] = useState('25');
  const [cycle, setCycle] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');
  const [startYmd, setStartYmd] = useState('2026-01-01');
  const [endYmd, setEndYmd] = useState('2026-12-31');

  const res = useMemo(() => generateRecurringPayments({amount, cycle, startYmd, endYmd}), [amount, cycle, startYmd, endYmd]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <div className="grid sm:grid-cols-4 gap-3 text-xs">
          <label>Payment Amount
            <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Cycle
            <select value={cycle} onChange={(e) => setCycle(e.target.value as 'daily' | 'weekly' | 'monthly' | 'yearly')} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm">
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
          </label>
          <label>Start Date
            <input type="date" value={startYmd} onChange={(e) => setStartYmd(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>End Date
            <input type="date" value={endYmd} onChange={(e) => setEndYmd(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
        </div>

        {res.ok ? (
          <div className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3 text-sm">
              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60">Occurrences: <strong>{res.occurrenceCount}</strong></div>
              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60">Total Cumulative Spend: <strong>{res.totalAmount}</strong></div>
            </div>
            <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs grid sm:grid-cols-3 gap-2">
              {res.dates.map((d, idx) => <div key={d} className="px-2 py-1 rounded bg-slate-50 dark:bg-slate-900">#{idx + 1}: {d} · {Number(amount || 0).toFixed(2)}</div>)}
            </div>
          </div>
        ) : <div className="text-sm text-rose-500">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

/* #587 Bill Splitter */
const BillSplitterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [subtotal, setSubtotal] = useState('100.00');
  const [taxAmount, setTaxAmount] = useState('8.50');
  const [tipAmount, setTipAmount] = useState('18.00');
  const [mode, setMode] = useState<'equal' | 'percentage' | 'custom'>('equal');
  const [participants, setParticipants] = useState([
    {name: 'Alex', weightOrAmount: '34'},
    {name: 'Sam', weightOrAmount: '33'},
    {name: 'Jordan', weightOrAmount: '33'},
  ]);

  const res = useMemo(() => splitBillExact({subtotal, taxAmount, tipAmount, mode, participants}), [subtotal, taxAmount, tipAmount, mode, participants]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <div className="grid sm:grid-cols-4 gap-3 text-xs">
          <label>Subtotal
            <input type="number" step="0.01" value={subtotal} onChange={(e) => setSubtotal(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Tax
            <input type="number" step="0.01" value={taxAmount} onChange={(e) => setTaxAmount(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Tip
            <input type="number" step="0.01" value={tipAmount} onChange={(e) => setTipAmount(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Split Mode
            <select value={mode} onChange={(e) => setMode(e.target.value as 'equal' | 'percentage' | 'custom')} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm">
              <option value="equal">Equal</option>
              <option value="percentage">Percentage (%)</option>
              <option value="custom">Custom Exact Amount</option>
            </select>
          </label>
        </div>

        <div className="space-y-2">
          {participants.map((p, idx) => (
            <div key={idx} className="flex gap-2 items-center">
              <input value={p.name} onChange={(e) => setParticipants((prev) => prev.map((x, i) => i === idx ? {...x, name: e.target.value} : x))} placeholder="Name" className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
              {mode !== 'equal' && (
                <input type="number" step="0.01" value={p.weightOrAmount} onChange={(e) => setParticipants((prev) => prev.map((x, i) => i === idx ? {...x, weightOrAmount: e.target.value} : x))} placeholder={mode === 'percentage' ? '%' : 'Amount'} className="w-32 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
              )}
              {participants.length > 1 && <button type="button" onClick={() => setParticipants((prev) => prev.filter((_, i) => i !== idx))} className="text-rose-500 p-1"><Trash2 className="w-4 h-4" /></button>}
            </div>
          ))}
          <button type="button" onClick={() => setParticipants((prev) => [...prev, {name: `Person ${prev.length + 1}`, weightOrAmount: '0'}])} className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium">+ Add Person</button>
        </div>

        {res.ok ? (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 text-sm">
            <div className="flex justify-between">
              <span>Grand Total: <strong>{res.grandTotal}</strong></span>
              <span className="text-emerald-600 font-medium">Reconciled Sum: {res.reconciledSum}</span>
            </div>
            {res.shares.map((s, idx) => (
              <div key={idx} className="flex justify-between text-xs py-1 border-t border-slate-100 dark:border-slate-800">
                <span>{s.name}</span>
                <span><strong>{s.amount}</strong> {s.roundingCentDelta !== '0.00' && <span className="text-slate-400">({s.roundingCentDelta} rounding)</span>}</span>
              </div>
            ))}
          </div>
        ) : <div className="text-sm text-rose-500">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

/* #588 Tip Calculator */
const TipCalculatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [bill, setBill] = useState('68.50');
  const [tipMode, setTipMode] = useState<'percent' | 'fixed'>('percent');
  const [tipVal, setTipVal] = useState('18');
  const [people, setPeople] = useState('2');

  const res = useMemo(() => calcTipSplit(bill, tipMode, tipVal, Number(people) || 1), [bill, tipMode, tipVal, people]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {['10', '15', '18', '20', '25'].map((pct) => (
            <button key={pct} type="button" onClick={() => { setTipMode('percent'); setTipVal(pct); }} className={`px-3 py-1.5 rounded-lg text-xs border ${tipMode === 'percent' && tipVal === pct ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-300 dark:border-slate-700'}`}>
              {pct}%
            </button>
          ))}
        </div>
        <div className="grid sm:grid-cols-4 gap-3 text-xs">
          <label>Bill Amount
            <input type="number" step="0.01" value={bill} onChange={(e) => setBill(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Tip Type
            <select value={tipMode} onChange={(e) => setTipMode(e.target.value as 'percent' | 'fixed')} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm">
              <option value="percent">Percent (%)</option>
              <option value="fixed">Fixed Amount</option>
            </select>
          </label>
          <label>Tip Value
            <input type="number" step="0.01" value={tipVal} onChange={(e) => setTipVal(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Split People
            <input type="number" min="1" value={people} onChange={(e) => setPeople(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
        </div>
        {res.ok ? (
          <div className="grid sm:grid-cols-3 gap-3 text-sm">
            <div className="p-4 rounded-xl bg-slate-100 dark:bg-slate-800/60">Tip: <strong>{res.tipAmount}</strong></div>
            <div className="p-4 rounded-xl bg-slate-100 dark:bg-slate-800/60">Total with Tip: <strong>{res.grandTotal}</strong></div>
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-400">Per Person: <strong>{res.perPerson}</strong></div>
          </div>
        ) : <div className="text-sm text-rose-500">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

/* #589 Shared Expense Balancer */
const SharedExpenseBalancerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [membersText, setMembersText] = useState('Alex, Sam, Jordan');
  const [expenses, setExpenses] = useState<Array<GroupExpenseItem & {kind?: 'b6_shared_expense'}>>([]);
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState('45.00');
  const [paidBy, setPaidBy] = useState('Alex');

  const members = useMemo(() => membersText.split(',').map((s) => s.trim()).filter(Boolean), [membersText]);

  const reload = async () => {
    const all = await dbGetAll<Record<string, unknown>>('toolState');
    setExpenses(all.filter((x) => x.kind === 'b6_shared_expense') as unknown as Array<GroupExpenseItem & {kind?: 'b6_shared_expense'}>);
  };
  useEffect(() => { void reload(); }, []);

  const addExpense = async () => {
    if (!desc.trim() || members.length === 0) return;
    await dbPut('toolState', {
      id: newUid('shx'),
      kind: 'b6_shared_expense',
      description: desc.trim(),
      amount: String(Math.max(0, Number(amount) || 0)),
      paidBy: members.includes(paidBy) ? paidBy : members[0],
      participants: members,
    } as unknown as {id: string});
    setDesc('');
    await reload();
  };

  const settlement = useMemo(() => settleGroupExpenses(members, expenses), [members, expenses]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <EverydayNotice text="Settlement planner only — this tool does not transfer money or connect to payment apps." />
        <label className="block text-xs">Household / Group Members (comma-separated)
          <input value={membersText} onChange={(e) => setMembersText(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
        </label>
        <div className="grid sm:grid-cols-3 gap-2">
          <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Expense description (e.g. Wi-Fi bill)" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm">
            {members.map((m) => <option key={m} value={m}>Paid by {m}</option>)}
          </select>
        </div>
        <button type="button" onClick={addExpense} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">Add Shared Expense</button>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1 text-xs">
            <div className="font-semibold text-sm">Member Net Balances (Total {settlement.totalSpend})</div>
            {settlement.balances.map((b) => (
              <div key={b.member} className="flex justify-between py-1 border-t border-slate-100 dark:border-slate-800">
                <span>{b.member}</span>
                <span>Paid {b.paid} / Share {b.share} / Net <strong className={Number(b.net) >= 0 ? 'text-emerald-600' : 'text-rose-500'}>{b.net}</strong></span>
              </div>
            ))}
          </div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1 text-xs">
            <div className="font-semibold text-sm">Suggested Settlements</div>
            {settlement.settlements.length === 0 ? <p className="text-slate-500">All settled!</p> : settlement.settlements.map((s, idx) => (
              <div key={idx} className="py-1 border-t border-slate-100 dark:border-slate-800">
                <strong>{s.from}</strong> pays <strong>{s.to}</strong> <strong>{s.amount}</strong>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          {expenses.map((e) => (
            <div key={e.id} className="flex justify-between items-center text-xs p-2 rounded-lg bg-slate-50 dark:bg-slate-900">
              <span>{e.description} — {Number(e.amount).toFixed(2)} (paid by {e.paidBy})</span>
              <button type="button" onClick={() => void dbDelete('toolState', e.id).then(reload)} className="text-rose-500 p-1"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

interface GiftBudgetItem {
  id: string;
  kind: 'b6_gift_budget';
  recipient: string;
  occasion: string;
  cap: number;
  spent: number;
  purchased: boolean;
}

/* #590 Gift Budget Planner */
const GiftBudgetPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<GiftBudgetItem[]>([]);
  const [recipient, setRecipient] = useState('');
  const [occasion, setOccasion] = useState('Birthday');
  const [cap, setCap] = useState('50');
  const [spent, setSpent] = useState('0');

  const reload = async () => {
    const all = await dbGetAll<Record<string, unknown>>('toolState');
    setRows(all.filter((x) => x.kind === 'b6_gift_budget') as unknown as GiftBudgetItem[]);
  };
  useEffect(() => { void reload(); }, []);

  const totals = useMemo(() => {
    const tCap = rows.reduce((a, r) => a.plus(r.cap), new Decimal(0));
    const tSpent = rows.reduce((a, r) => a.plus(r.spent), new Decimal(0));
    return {cap: tCap.toFixed(2), spent: tSpent.toFixed(2), rem: tCap.minus(tSpent).toFixed(2)};
  }, [rows]);

  const addBudget = async () => {
    if (!recipient.trim()) return;
    await dbPut('toolState', {
      id: newUid('gbd'),
      kind: 'b6_gift_budget',
      recipient: recipient.trim(),
      occasion: occasion.trim() || 'Gift',
      cap: Math.max(0, Number(cap) || 0),
      spent: Math.max(0, Number(spent) || 0),
      purchased: false,
    } as unknown as {id: string});
    setRecipient('');
    await reload();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <div className="grid sm:grid-cols-4 gap-2 text-xs">
          <label>Recipient
            <input value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder="Mom / Alex" className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Occasion
            <input value={occasion} onChange={(e) => setOccasion(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Budget Cap
            <input type="number" step="0.01" value={cap} onChange={(e) => setCap(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Spent So Far
            <input type="number" step="0.01" value={spent} onChange={(e) => setSpent(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
        </div>
        <button type="button" onClick={addBudget} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">Add Recipient Budget</button>

        <div className="grid sm:grid-cols-3 gap-3 text-sm">
          <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60">Total Budget Cap: <strong>{totals.cap}</strong></div>
          <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60">Total Spent: <strong>{totals.spent}</strong></div>
          <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60">Remaining: <strong>{totals.rem}</strong></div>
        </div>

        <div className="space-y-2">
          {rows.map((r) => {
            const rem = new Decimal(r.cap).minus(r.spent);
            return (
              <div key={r.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-2 text-sm">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={r.purchased} onChange={() => void dbPut('toolState', {...r, purchased: !r.purchased} as unknown as {id: string}).then(reload)} />
                  <span className={r.purchased ? 'line-through text-slate-400' : 'font-medium'}>{r.recipient} ({r.occasion})</span>
                </label>
                <div className="flex items-center gap-3 text-xs">
                  <span>Spent {r.spent.toFixed(2)} / Cap {r.cap.toFixed(2)} (Rem <strong className={rem.lt(0) ? 'text-rose-500' : 'text-emerald-600'}>{rem.toFixed(2)}</strong>)</span>
                  <button type="button" onClick={() => void dbDelete('toolState', r.id).then(reload)} className="text-rose-500 p-1"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

interface GiftIdeaItem {
  id: string;
  kind: 'b6_gift_idea';
  recipient: string;
  idea: string;
  occasion: string;
  priceEst: number;
  url: string;
  favorite: boolean;
  notes: string;
}

/* #591 Gift Idea Organiser */
const GiftIdeaOrganiserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [ideas, setIdeas] = useState<GiftIdeaItem[]>([]);
  const [recipient, setRecipient] = useState('');
  const [idea, setIdea] = useState('');
  const [occasion, setOccasion] = useState('Holiday');
  const [priceEst, setPriceEst] = useState('35');
  const [url, setUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  const reload = async () => {
    const all = await dbGetAll<Record<string, unknown>>('toolState');
    setIdeas(all.filter((x) => x.kind === 'b6_gift_idea') as unknown as GiftIdeaItem[]);
  };
  useEffect(() => { void reload(); }, []);

  const addIdea = async () => {
    setError('');
    if (!recipient.trim() || !idea.trim()) { setError('Recipient and gift idea are required.'); return; }
    if (!isValidHttpUrl(url)) { setError('Optional link must start with http:// or https://.'); return; }
    await dbPut('toolState', {
      id: newUid('gid'),
      kind: 'b6_gift_idea',
      recipient: recipient.trim(),
      idea: idea.trim(),
      occasion: occasion.trim() || 'Any',
      priceEst: Math.max(0, Number(priceEst) || 0),
      url: url.trim(),
      favorite: false,
      notes: notes.trim(),
    } as unknown as {id: string});
    setIdea('');
    setUrl('');
    setNotes('');
    await reload();
  };

  const filtered = useMemo(
    () => ideas.filter((i) => !search.trim() || [i.recipient, i.idea, i.occasion, i.notes].join(' ').toLowerCase().includes(search.toLowerCase())),
    [ideas, search],
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <div className="grid sm:grid-cols-3 gap-2 text-xs">
          <input value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder="Recipient" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="Gift idea" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input value={occasion} onChange={(e) => setOccasion(e.target.value)} placeholder="Occasion" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input type="number" step="0.01" value={priceEst} onChange={(e) => setPriceEst(e.target.value)} placeholder="Est. price" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Optional https:// link" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (size, color)" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
        </div>
        {error && <div className="text-xs text-rose-500">{error}</div>}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={addIdea} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">Save Gift Idea</button>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter ideas..." className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
        </div>
        <div className="space-y-2">
          {filtered.map((g) => (
            <div key={g.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex justify-between items-center gap-3 text-sm">
              <div>
                <strong>{g.idea}</strong> — for {g.recipient} ({g.occasion}) · ~{g.priceEst.toFixed(2)}
                {g.notes && <div className="text-xs text-slate-500">{g.notes}</div>}
              </div>
              <div className="flex items-center gap-2">
                {g.url && isValidHttpUrl(g.url) && (
                  <a href={g.url} target="_blank" rel="noopener noreferrer" className="text-indigo-600 hover:underline text-xs flex items-center gap-1">Link <ExternalLink className="w-3 h-3" /></a>
                )}
                <button type="button" onClick={() => void dbPut('toolState', {...g, favorite: !g.favorite} as unknown as {id: string}).then(reload)} className={g.favorite ? 'text-amber-500' : 'text-slate-400'} aria-label="Favorite"><Star className="w-4 h-4" /></button>
                <button type="button" onClick={() => void dbDelete('toolState', g.id).then(reload)} className="text-rose-500 p-1"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

interface SizeProfileItem {
  id: string;
  kind: 'b6_size_profile';
  person: string;
  topSize: string;
  bottomSize: string;
  shoeSize: string;
}

const SIZE_TABLES = {
  tops: [
    ['XS', '34 / 86 cm', 'EU 44', 'UK 34', 'JP S'],
    ['S', '36 / 91 cm', 'EU 46', 'UK 36', 'JP M'],
    ['M', '38–40 / 97–102 cm', 'EU 48–50', 'UK 38–40', 'JP L'],
    ['L', '42–44 / 107–112 cm', 'EU 52–54', 'UK 42–44', 'JP XL'],
    ['XL', '46 / 117 cm', 'EU 56', 'UK 46', 'JP XXL'],
  ],
  footwear: [
    ['US M 7 / W 8.5', 'UK 6', 'EU 40', 'JP 25.0 cm', '25.0 cm'],
    ['US M 8 / W 9.5', 'UK 7', 'EU 41', 'JP 26.0 cm', '26.0 cm'],
    ['US M 9 / W 10.5', 'UK 8', 'EU 42.5', 'JP 27.0 cm', '27.0 cm'],
    ['US M 10 / W 11.5', 'UK 9', 'EU 44', 'JP 28.0 cm', '28.0 cm'],
    ['US M 11 / W 12.5', 'UK 10', 'EU 45', 'JP 29.0 cm', '29.0 cm'],
  ],
  bottoms: [
    ['28 in (71 cm)', 'US 4–6', 'EU 36–44', 'UK 8 / W28'],
    ['30 in (76 cm)', 'US 8', 'EU 38–46', 'UK 10 / W30'],
    ['32 in (81 cm)', 'US 10', 'EU 40–48', 'UK 12 / W32'],
    ['34 in (86 cm)', 'US 12', 'EU 42–50', 'UK 14 / W34'],
  ],
};

/* #592 Size Conversion Reference */
const SizeConversionReferenceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [tab, setTab] = useState<'tops' | 'footwear' | 'bottoms'>('tops');
  const [profiles, setProfiles] = useState<SizeProfileItem[]>([]);
  const [person, setPerson] = useState('');
  const [topSize, setTopSize] = useState('M / EU 48');
  const [bottomSize, setBottomSize] = useState('W32');
  const [shoeSize, setShoeSize] = useState('US 9 / EU 42.5');

  const reload = async () => {
    const all = await dbGetAll<Record<string, unknown>>('toolState');
    setProfiles(all.filter((x) => x.kind === 'b6_size_profile') as unknown as SizeProfileItem[]);
  };
  useEffect(() => { void reload(); }, []);

  const addProfile = async () => {
    if (!person.trim()) return;
    await dbPut('toolState', {id: newUid('sz'), kind: 'b6_size_profile', person: person.trim(), topSize, bottomSize, shoeSize} as unknown as {id: string});
    setPerson('');
    await reload();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <EverydayNotice text="Approximate cross-region sizing reference — garment cuts and brand lasts vary significantly." />
        <div className="flex gap-2">
          {(['tops', 'footwear', 'bottoms'] as const).map((t) => (
            <button key={t} type="button" onClick={() => setTab(t)} className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize border ${tab === t ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-300 dark:border-slate-700'}`}>{t}</button>
          ))}
        </div>
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-xs text-left">
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {SIZE_TABLES[tab].map((row, idx) => (
                <tr key={idx}>{row.map((cell, ci) => <td key={ci} className="px-3 py-2">{cell}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="text-sm font-semibold">Saved Family / Personal Size Cards</div>
          <div className="grid sm:grid-cols-4 gap-2">
            <input value={person} onChange={(e) => setPerson(e.target.value)} placeholder="Name" className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
            <input value={topSize} onChange={(e) => setTopSize(e.target.value)} placeholder="Top size" className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
            <input value={bottomSize} onChange={(e) => setBottomSize(e.target.value)} placeholder="Bottom size" className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
            <input value={shoeSize} onChange={(e) => setShoeSize(e.target.value)} placeholder="Shoe size" className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </div>
          <button type="button" onClick={addProfile} className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium">Save Size Card</button>
          <div className="grid sm:grid-cols-2 gap-2">
            {profiles.map((p) => (
              <div key={p.id} className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex justify-between items-center text-xs">
                <div><strong>{p.person}</strong> — Top: {p.topSize} · Bottom: {p.bottomSize} · Shoe: {p.shoeSize}</div>
                <button type="button" onClick={() => void dbDelete('toolState', p.id).then(reload)} className="text-rose-500 p-1"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export interface WardrobeItem {
  id: string;
  kind: 'b6_wardrobe_item';
  name: string;
  category: string;
  color: string;
  season: string;
  tags: string;
  imageDataUrl?: string;
}

/* #593 Clothing Wardrobe Organiser */
const ClothingWardrobeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<WardrobeItem[]>([]);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Tops');
  const [color, setColor] = useState('Navy');
  const [season, setSeason] = useState('All-Season');
  const [tags, setTags] = useState('casual');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [filterCat, setFilterCat] = useState('All');

  const reload = async () => {
    const all = await dbGetAll<Record<string, unknown>>('toolState');
    setItems(all.filter((x) => x.kind === 'b6_wardrobe_item') as unknown as WardrobeItem[]);
  };
  useEffect(() => { void reload(); }, []);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        setImageDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const addItem = async () => {
    if (!name.trim()) return;
    await dbPut('toolState', {
      id: newUid('wrd'),
      kind: 'b6_wardrobe_item',
      name: name.trim(),
      category,
      color: color.trim(),
      season,
      tags: tags.trim(),
      imageDataUrl: imageDataUrl || undefined,
    } as unknown as {id: string});
    setName('');
    setImageDataUrl('');
    await reload();
  };

  const visible = useMemo(() => items.filter((i) => filterCat === 'All' || i.category === filterCat), [items, filterCat]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <div className="grid sm:grid-cols-3 gap-2 text-xs">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Garment (e.g. Linen Overshirt)" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm">
            {['Tops', 'Bottoms', 'Outerwear', 'Footwear', 'Accessories'].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <input value={color} onChange={(e) => setColor(e.target.value)} placeholder="Color" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <select value={season} onChange={(e) => setSeason(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm">
            {['All-Season', 'Spring/Summer', 'Fall/Winter'].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Tags (work, travel)" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input type="file" accept="image/*" onChange={handleFile} className="text-xs self-center" />
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <button type="button" onClick={addItem} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">Add Garment</button>
          <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm">
            {['All', 'Tops', 'Bottoms', 'Outerwear', 'Footwear', 'Accessories'].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          {visible.map((w) => (
            <div key={w.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {w.imageDataUrl && <img src={w.imageDataUrl} alt={w.name} className="w-12 h-12 rounded-lg object-cover shrink-0" />}
                <div className="text-sm">
                  <strong>{w.name}</strong>
                  <div className="text-xs text-slate-500">{w.category} · {w.color} · {w.season} {w.tags ? `· ${w.tags}` : ''}</div>
                </div>
              </div>
              <button type="button" onClick={() => void dbDelete('toolState', w.id).then(reload)} className="text-rose-500 p-1"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

interface SavedOutfit {
  id: string;
  kind: 'b6_outfit';
  name: string;
  occasion: string;
  season: string;
  itemIds: string[];
  notes: string;
}

/* #594 Outfit Planner */
const OutfitPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [wardrobe, setWardrobe] = useState<WardrobeItem[]>([]);
  const [outfits, setOutfits] = useState<SavedOutfit[]>([]);
  const [name, setName] = useState('');
  const [occasion, setOccasion] = useState('Work');
  const [season, setSeason] = useState('All-Season');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');

  const reload = async () => {
    const all = await dbGetAll<Record<string, unknown>>('toolState');
    setWardrobe(all.filter((x) => x.kind === 'b6_wardrobe_item') as unknown as WardrobeItem[]);
    setOutfits(all.filter((x) => x.kind === 'b6_outfit') as unknown as SavedOutfit[]);
  };
  useEffect(() => { void reload(); }, []);

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  };

  const saveOutfit = async () => {
    if (!name.trim() || selectedIds.length === 0) return;
    await dbPut('toolState', {
      id: newUid('out'),
      kind: 'b6_outfit',
      name: name.trim(),
      occasion,
      season,
      itemIds: selectedIds,
      notes: notes.trim(),
    } as unknown as {id: string});
    setName('');
    setSelectedIds([]);
    setNotes('');
    await reload();
  };

  const itemMap = useMemo(() => new Map(wardrobe.map((w) => [w.id, w])), [wardrobe]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <div className="grid sm:grid-cols-4 gap-2 text-xs">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Outfit name" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input value={occasion} onChange={(e) => setOccasion(e.target.value)} placeholder="Occasion" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input value={season} onChange={(e) => setSeason(e.target.value)} placeholder="Season" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
        </div>

        {wardrobe.length === 0 ? (
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs flex justify-between items-center">
            <span>Add garments in #593 Clothing Wardrobe Organiser first to build outfits.</span>
            {onOpenTool && <button type="button" onClick={() => onOpenTool('b6-593-clothing-wardrobe-organiser')} className="px-3 py-1 rounded-lg bg-indigo-600 text-white">Open Wardrobe</button>}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {wardrobe.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => toggleItem(w.id)}
                className={`px-3 py-1.5 rounded-lg text-xs border ${selectedIds.includes(w.id) ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-300 dark:border-slate-700'}`}
              >
                {w.name} ({w.category})
              </button>
            ))}
          </div>
        )}

        <button type="button" onClick={saveOutfit} disabled={!name.trim() || selectedIds.length === 0} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium disabled:opacity-40">Save Outfit Combo</button>

        <div className="space-y-2">
          {outfits.map((o) => (
            <div key={o.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex justify-between items-start gap-2 text-sm">
              <div>
                <strong>{o.name}</strong> · <span className="text-xs text-slate-500">{o.occasion} · {o.season}</span>
                <div className="text-xs mt-1">{o.itemIds.map((id) => itemMap.get(id)?.name || 'Removed item').join(' + ')}</div>
                {o.notes && <div className="text-xs text-slate-500 mt-0.5">{o.notes}</div>}
              </div>
              <button type="button" onClick={() => void dbDelete('toolState', o.id).then(reload)} className="text-rose-500 p-1"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

/* #595 Laundry Load Calculator */
const LaundryLoadCalculatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [capacityKg, setCapacityKg] = useState('7');
  const [counts, setCounts] = useState<Record<string, number>>({tshirt: 5, jeans: 2, towel: 2, socks_undies: 6});

  const summary = useMemo(() => {
    const items = LAUNDRY_CATEGORY_WEIGHTS_KG.map((cat) => ({qty: counts[cat.id] || 0, unitKg: cat.approxKg}));
    return calcLaundryLoadWeight(items, Number(capacityKg) || 7);
  }, [counts, capacityKg]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <EverydayNotice text="Weights use average dry garment estimates — actual fabric weights vary by material and moisture." />
        <label className="block text-xs max-w-xs">Washer Drum Rated Capacity (kg dry)
          <input type="number" step="0.5" value={capacityKg} onChange={(e) => setCapacityKg(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
        </label>
        <div className="grid sm:grid-cols-2 gap-2">
          {LAUNDRY_CATEGORY_WEIGHTS_KG.map((c) => (
            <div key={c.id} className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
              <span>{c.label}</span>
              <input
                type="number"
                min="0"
                value={counts[c.id] || 0}
                onChange={(e) => setCounts((prev) => ({...prev, [c.id]: Math.max(0, Number(e.target.value) || 0)}))}
                className="w-20 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-transparent text-sm text-right"
              />
            </div>
          ))}
        </div>
        <div className={`p-4 rounded-xl border ${summary.overCapacity ? 'border-rose-400 bg-rose-50 dark:bg-rose-950/30' : 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30'}`}>
          <div className="flex justify-between text-sm font-semibold">
            <span>Estimated Load: {summary.totalKg} kg ({summary.totalLb} lb)</span>
            <span>{summary.capacityPct}% of {capacityKg} kg</span>
          </div>
          <div className="mt-2 h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div className={`h-full ${summary.overCapacity ? 'bg-rose-500' : 'bg-emerald-500'}`} style={{width: `${Math.min(100, summary.capacityPct)}%`}} />
          </div>
          {summary.overCapacity && <div className="text-xs text-rose-600 mt-1">Over rated drum capacity — consider splitting into two loads.</div>}
        </div>
      </div>
    </ToolShell>
  );
};

/* #596 Laundry Cycle Planner */
const LaundryCyclePlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const presets = [
    {label: 'Quick Wash (30m)', min: 30},
    {label: 'Cotton Normal (65m)', min: 65},
    {label: 'Delicates (40m)', min: 40},
    {label: 'Heavy Bedding (95m)', min: 95},
  ];
  const [cycleLabel, setCycleLabel] = useState('Cotton Normal (65m)');
  const [durationMin, setDurationMin] = useState('65');
  const [running, setRunning] = useState(false);
  const [remainingSec, setRemainingSec] = useState(65 * 60);
  const [notifStatus, setNotifStatus] = useState('');

  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => {
      setRemainingSec((s) => {
        if (s <= 1) {
          setRunning(false);
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            new Notification(`Laundry Complete: ${cycleLabel}`);
          }
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [running, cycleLabel]);

  const finishTime = useMemo(() => {
    const dt = new Date(Date.now() + remainingSec * 1000);
    return dt.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
  }, [remainingSec]);

  const requestNotif = async () => {
    if (typeof Notification === 'undefined') { setNotifStatus('Notifications unsupported in this browser.'); return; }
    const p = await Notification.requestPermission();
    setNotifStatus(`Permission: ${p} (foreground browser notifications only).`);
  };

  const minsLeft = Math.floor(remainingSec / 60);
  const secsLeft = remainingSec % 60;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <EverydayNotice text="Foreground browser timer — closing the browser tab or putting the device to deep sleep may pause alerts." />
        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <button key={p.label} type="button" onClick={() => { setRunning(false); setCycleLabel(p.label); setDurationMin(String(p.min)); setRemainingSec(p.min * 60); }} className={`px-3 py-1.5 rounded-lg text-xs border ${cycleLabel === p.label ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-300 dark:border-slate-700'}`}>{p.label}</button>
          ))}
        </div>
        <div className="flex flex-wrap gap-3 items-end text-xs">
          <label>Custom Duration (min)
            <input type="number" min="1" value={durationMin} onChange={(e) => { setRunning(false); setDurationMin(e.target.value); setRemainingSec(Math.max(1, Number(e.target.value) || 1) * 60); }} className="mt-1 w-32 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm block" />
          </label>
          <button type="button" onClick={() => setRunning((r) => !r)} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">{running ? 'Pause' : 'Start Cycle'}</button>
          <button type="button" onClick={() => { setRunning(false); setRemainingSec(Math.max(1, Number(durationMin) || 60) * 60); }} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm">Reset</button>
          <button type="button" onClick={requestNotif} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs flex items-center gap-1"><Bell className="w-3.5 h-3.5" /> Enable Browser Alert</button>
        </div>
        {notifStatus && <div className="text-xs text-slate-500">{notifStatus}</div>}
        <div className="p-6 rounded-xl bg-slate-100 dark:bg-slate-800/60 text-center">
          <div className="text-3xl font-mono font-bold">{String(minsLeft).padStart(2, '0')}:{String(secsLeft).padStart(2, '0')}</div>
          <div className="text-xs text-slate-500 mt-1">Estimated Finish Time: <strong>{finishTime}</strong></div>
        </div>
      </div>
    </ToolShell>
  );
};

interface HomeInventoryItem {
  id: string;
  kind: 'b6_home_inventory';
  item: string;
  room: string;
  category: string;
  qty: number;
  estValue: number;
  purchaseDate: string;
  serial: string;
  photoDataUrl?: string;
}

/* #597 Home Inventory Manager */
const HomeInventoryManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<HomeInventoryItem[]>([]);
  const [item, setItem] = useState('');
  const [room, setRoom] = useState('Living Room');
  const [category, setCategory] = useState('Electronics');
  const [qty, setQty] = useState('1');
  const [estValue, setEstValue] = useState('500');
  const [purchaseDate, setPurchaseDate] = useState(todayYmd());
  const [serial, setSerial] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');

  const reload = async () => {
    const all = await dbGetAll<Record<string, unknown>>('toolState');
    setRows(all.filter((x) => x.kind === 'b6_home_inventory') as unknown as HomeInventoryItem[]);
  };
  useEffect(() => { void reload(); }, []);

  const totalValue = useMemo(() => rows.reduce((a, r) => a.plus(new Decimal(r.estValue).times(r.qty)), new Decimal(0)), [rows]);

  const onPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => { if (typeof r.result === 'string' && r.result.startsWith('data:image/')) setPhotoDataUrl(r.result); };
    r.readAsDataURL(f);
  };

  const addItem = async () => {
    if (!item.trim()) return;
    await dbPut('toolState', {
      id: newUid('hin'),
      kind: 'b6_home_inventory',
      item: item.trim(),
      room: room.trim() || 'Home',
      category,
      qty: Math.max(1, Number(qty) || 1),
      estValue: Math.max(0, Number(estValue) || 0),
      purchaseDate: purchaseDate || todayYmd(),
      serial: serial.trim(),
      photoDataUrl: photoDataUrl || undefined,
    } as unknown as {id: string});
    setItem('');
    setSerial('');
    setPhotoDataUrl('');
    await reload();
  };

  const exportCsv = () => {
    const lines = ['Item,Room,Category,Qty,EstValue,PurchaseDate,Serial'];
    for (const r of rows) {
      lines.push([r.item, r.room, r.category, r.qty, r.estValue.toFixed(2), r.purchaseDate, r.serial].map(csvCell).join(','));
    }
    downloadText('home-inventory.csv', lines.join('\n'), 'text/csv');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <div className="grid sm:grid-cols-3 gap-2 text-xs">
          <input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Item name" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input value={room} onChange={(e) => setRoom(e.target.value)} placeholder="Room" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Qty" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input type="number" step="0.01" value={estValue} onChange={(e) => setEstValue(e.target.value)} placeholder="Est. unit value" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input value={serial} onChange={(e) => setSerial(e.target.value)} placeholder="Serial / Model #" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input type="file" accept="image/*" onChange={onPhoto} className="text-xs self-center sm:col-span-2" />
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <button type="button" onClick={addItem} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">Add Asset</button>
          <button type="button" onClick={exportCsv} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm">Export CSV</button>
          <button type="button" onClick={() => downloadText('home-inventory.json', JSON.stringify(rows, null, 2), 'application/json')} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm">Export JSON</button>
          <span className="ml-auto text-sm font-semibold">Total Estimated Value: {totalValue.toFixed(2)}</span>
        </div>
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex justify-between items-center gap-3 text-sm">
              <div className="flex items-center gap-3">
                {r.photoDataUrl && <img src={r.photoDataUrl} alt={r.item} className="w-10 h-10 rounded object-cover" />}
                <div>
                  <strong>{r.item}</strong> × {r.qty} · {r.room} ({r.category})
                  <div className="text-xs text-slate-500">Purchased {r.purchaseDate} {r.serial ? `· S/N: ${r.serial}` : ''}</div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <strong>{new Decimal(r.estValue).times(r.qty).toFixed(2)}</strong>
                <button type="button" onClick={() => void dbDelete('toolState', r.id).then(reload)} className="text-rose-500 p-1"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

interface MaintenanceTaskItem {
  id: string;
  kind: 'b6_home_maintenance';
  task: string;
  intervalDays: number;
  lastDoneYmd: string;
}

/* #598 Home Maintenance Tracker */
const HomeMaintenanceTrackerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [tasks, setTasks] = useState<MaintenanceTaskItem[]>([]);
  const [task, setTask] = useState('');
  const [intervalDays, setIntervalDays] = useState('90');
  const [lastDoneYmd, setLastDoneYmd] = useState(todayYmd());

  const reload = async () => {
    const all = await dbGetAll<Record<string, unknown>>('toolState');
    setTasks(all.filter((x) => x.kind === 'b6_home_maintenance') as unknown as MaintenanceTaskItem[]);
  };
  useEffect(() => { void reload(); }, []);

  const addTask = async () => {
    if (!task.trim()) return;
    await dbPut('toolState', {
      id: newUid('mnt'),
      kind: 'b6_home_maintenance',
      task: task.trim(),
      intervalDays: Math.max(1, Number(intervalDays) || 30),
      lastDoneYmd: lastDoneYmd || todayYmd(),
    } as unknown as {id: string});
    setTask('');
    await reload();
  };

  const today = todayYmd();

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <div className="grid sm:grid-cols-3 gap-2 text-xs">
          <label>Maintenance Task
            <input value={task} onChange={(e) => setTask(e.target.value)} placeholder="Replace HVAC filter" className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Interval (Days)
            <input type="number" min="1" value={intervalDays} onChange={(e) => setIntervalDays(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
          <label>Last Completed Date
            <input type="date" value={lastDoneYmd} onChange={(e) => setLastDoneYmd(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          </label>
        </div>
        <button type="button" onClick={addTask} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">Add Maintenance Task</button>

        <div className="space-y-2">
          {tasks.map((t) => {
            const nextDue = calcNextDueDateYmd(t.lastDoneYmd, t.intervalDays);
            const overdue = nextDue !== 'Invalid' && nextDue < today;
            return (
              <div key={t.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-2 text-sm">
                <div>
                  <strong>{t.task}</strong> · every {t.intervalDays}d
                  <div className="text-xs text-slate-500">Last done: {t.lastDoneYmd} · Next due: <strong className={overdue ? 'text-rose-500' : 'text-emerald-600'}>{nextDue} {overdue ? '(Overdue)' : ''}</strong></div>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => void dbPut('toolState', {...t, lastDoneYmd: today} as unknown as {id: string}).then(reload)} className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Mark Done Today</button>
                  <button type="button" onClick={() => void dbDelete('toolState', t.id).then(reload)} className="text-rose-500 p-1"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

interface ChoreRotationItem {
  id: string;
  kind: 'b6_chore_rotation';
  chore: string;
  participants: string[];
  currentIndex: number;
  cadence: string;
}

/* #599 Chore Rotation Planner */
const ChoreRotationPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [chores, setChores] = useState<ChoreRotationItem[]>([]);
  const [chore, setChore] = useState('');
  const [membersCsv, setMembersCsv] = useState('Alex, Sam, Jordan');
  const [cadence, setCadence] = useState('Weekly');

  const reload = async () => {
    const all = await dbGetAll<Record<string, unknown>>('toolState');
    setChores(all.filter((x) => x.kind === 'b6_chore_rotation') as unknown as ChoreRotationItem[]);
  };
  useEffect(() => { void reload(); }, []);

  const addChore = async () => {
    const participants = membersCsv.split(',').map((s) => s.trim()).filter(Boolean);
    if (!chore.trim() || participants.length === 0) return;
    await dbPut('toolState', {
      id: newUid('chr'),
      kind: 'b6_chore_rotation',
      chore: chore.trim(),
      participants,
      currentIndex: 0,
      cadence,
    } as unknown as {id: string});
    setChore('');
    await reload();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <div className="grid sm:grid-cols-3 gap-2 text-xs">
          <input value={chore} onChange={(e) => setChore(e.target.value)} placeholder="Chore (e.g. Take out trash)" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <input value={membersCsv} onChange={(e) => setMembersCsv(e.target.value)} placeholder="Participants (comma-separated)" className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
          <select value={cadence} onChange={(e) => setCadence(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm">
            {['Daily', 'Weekly', 'Biweekly', 'Monthly'].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <button type="button" onClick={addChore} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">Add Chore Rotation</button>

        <div className="space-y-2">
          {chores.map((c) => {
            const rot = advanceChoreRotation(c.participants, c.currentIndex);
            return (
              <div key={c.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-2 text-sm">
                <div>
                  <strong>{c.chore}</strong> ({c.cadence})
                  <div className="text-xs text-slate-500">Current turn: <strong className="text-indigo-600 dark:text-indigo-400">{rot.currentPerson}</strong> · Next: {rot.nextPerson}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => void dbPut('toolState', {...c, currentIndex: rot.nextIndex} as unknown as {id: string}).then(reload)} className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs flex items-center gap-1"><RotateCw className="w-3.5 h-3.5" /> Rotate Forward</button>
                  <button type="button" onClick={() => void dbDelete('toolState', c.id).then(reload)} className="text-rose-500 p-1"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

/* #600 Everyday Life Dashboard */
const EverydayLifeDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [counts, setCounts] = useState({
    shoppingPending: 0,
    subsMonthly: '0.00',
    subsActive: 0,
    warrantiesTotal: 0,
    warrantiesExpiring: 0,
    maintenanceDue: 0,
    choresCount: 0,
    mealPlans: 0,
    travelChecklists: 0,
    passports: 0,
    todaySteps: 0,
    workoutCount: 0,
    notesCount: 0,
  });
  const [showWidgets, setShowWidgets] = useState({
    shopping: true,
    home: true,
    foodTravel: true,
    fitnessNotes: true,
  });

  useEffect(() => {
    const load = async () => {
      const [toolStateRows, healthRows, noteRows] = await Promise.all([
        dbGetAll<Record<string, unknown>>('toolState'),
        dbGetAll<Record<string, unknown>>('health'),
        dbGetAll<Record<string, unknown>>('notes'),
      ]);
      const today = todayYmd();
      const shoppingPending = toolStateRows.filter((x) => x.kind === 'b6_shopping_list' && !x.purchased).length;
      const subRows = toolStateRows.filter((x) => x.kind === 'b6_subscription') as Array<{amount: string; cycle: BillingCycle; active: boolean}>;
      const subSummary = calcSubscriptionSummary(subRows);
      const warRows = toolStateRows.filter((x) => x.kind === 'b6_warranty') as unknown as WarrantyItem[];
      const warrantiesExpiring = warRows.filter((w) => {
        const res = calcWarrantyExpiry(w.purchaseYmd, w.durationValue, w.durationUnit, today);
        return res.ok && res.status === 'Expiring Soon';
      }).length;
      const mntRows = toolStateRows.filter((x) => x.kind === 'b6_home_maintenance') as unknown as MaintenanceTaskItem[];
      const maintenanceDue = mntRows.filter((m) => calcNextDueDateYmd(m.lastDoneYmd, m.intervalDays) <= today).length;
      const choresCount = toolStateRows.filter((x) => x.kind === 'b6_chore_rotation').length;
      const mealPlans = toolStateRows.filter((x) => x.kind === 'b6_meal_plan').length;
      const travelChecklists = toolStateRows.filter((x) => x.kind === 'b6_travel_checklist').length;
      const passports = toolStateRows.filter((x) => x.kind === 'b6_passport_reminder').length;
      const todaySteps = healthRows
        .filter((x) => x.kind === 'b6_step_log' && x.date === today)
        .reduce((s, r) => s + (Number(r.steps) || 0), 0);
      const workoutCount = healthRows.filter((x) => x.kind === 'b6_workout_log').length;

      setCounts({
        shoppingPending,
        subsMonthly: subSummary.monthlyEquivalent,
        subsActive: subRows.filter((s) => s.active).length,
        warrantiesTotal: warRows.length,
        warrantiesExpiring,
        maintenanceDue,
        choresCount,
        mealPlans,
        travelChecklists,
        passports,
        todaySteps,
        workoutCount,
        notesCount: noteRows.length,
      });
    };
    void load();
  }, []);

  const jump = (id: string) => onOpenTool?.(id);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2 text-xs">
          {(
            [
              ['shopping', 'Shopping & Bills'],
              ['home', 'Home & Maintenance'],
              ['foodTravel', 'Meals & Travel'],
              ['fitnessNotes', 'Fitness & Notes'],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
              <input type="checkbox" checked={showWidgets[k]} onChange={(e) => setShowWidgets((p) => ({...p, [k]: e.target.checked}))} />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          {showWidgets.shopping && (
            <>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold">Shopping List Pending</div>
                <div className="text-2xl font-bold">{counts.shoppingPending} items</div>
                {onOpenTool && <button type="button" onClick={() => jump('b6-576-shopping-list-manager')} className="text-xs text-indigo-600 hover:underline">Open Shopping List Manager →</button>}
              </div>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold">Active Subscriptions</div>
                <div className="text-2xl font-bold">{counts.subsMonthly} / mo</div>
                <div className="text-xs text-slate-500">{counts.subsActive} active plans</div>
                {onOpenTool && <button type="button" onClick={() => jump('b6-585-subscription-tracker')} className="text-xs text-indigo-600 hover:underline">Open Subscription Tracker →</button>}
              </div>
            </>
          )}

          {showWidgets.home && (
            <>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold">Warranties Tracked</div>
                <div className="text-2xl font-bold">{counts.warrantiesTotal}</div>
                <div className="text-xs text-slate-500">{counts.warrantiesExpiring} expiring within 30 days</div>
                {onOpenTool && <button type="button" onClick={() => jump('b6-582-warranty-tracker')} className="text-xs text-indigo-600 hover:underline">Open Warranty Tracker →</button>}
              </div>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold">Home Maintenance & Chores</div>
                <div className="text-2xl font-bold">{counts.maintenanceDue} due · {counts.choresCount} chores</div>
                <div className="flex gap-3">
                  {onOpenTool && <button type="button" onClick={() => jump('b6-598-home-maintenance-tracker')} className="text-xs text-indigo-600 hover:underline">Maintenance →</button>}
                  {onOpenTool && <button type="button" onClick={() => jump('b6-599-chore-rotation-planner')} className="text-xs text-indigo-600 hover:underline">Chores →</button>}
                </div>
              </div>
            </>
          )}

          {showWidgets.foodTravel && (
            <>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold">Weekly Meal Plans</div>
                <div className="text-2xl font-bold">{counts.mealPlans} entries</div>
                {onOpenTool && <button type="button" onClick={() => jump('b6-533-meal-planner')} className="text-xs text-indigo-600 hover:underline">Open Meal Planner →</button>}
              </div>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold">Travel Readiness</div>
                <div className="text-2xl font-bold">{counts.travelChecklists} checklist items · {counts.passports} passports</div>
                <div className="flex gap-3">
                  {onOpenTool && <button type="button" onClick={() => jump('b6-564-travel-checklist-manager')} className="text-xs text-indigo-600 hover:underline">Checklists →</button>}
                  {onOpenTool && <button type="button" onClick={() => jump('b6-565-passport-expiry-calc')} className="text-xs text-indigo-600 hover:underline">Passports →</button>}
                </div>
              </div>
            </>
          )}

          {showWidgets.fitnessNotes && (
            <>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold">Fitness Today</div>
                <div className="text-2xl font-bold">{counts.todaySteps.toLocaleString()} steps · {counts.workoutCount} workouts</div>
                <div className="flex gap-3">
                  {onOpenTool && <button type="button" onClick={() => jump('b6-510-step-goal-tracker')} className="text-xs text-indigo-600 hover:underline">Steps →</button>}
                  {onOpenTool && <button type="button" onClick={() => jump('b6-515-workout-logbook')} className="text-xs text-indigo-600 hover:underline">Workouts →</button>}
                </div>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold">Personal Notes</div>
                <div className="text-2xl font-bold">{counts.notesCount} saved notes</div>
                {onOpenTool && <button type="button" onClick={() => jump('b5-401-quick-notes')} className="text-xs text-indigo-600 hover:underline">Open Quick Notes →</button>}
              </div>
            </>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch06EverydayTool(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b6-576': return <ShoppingListManagerTool {...props} />;
    case 'b6-577': return <PriceComparisonTool {...props} />;
    case 'b6-578': return <UnitPriceComparatorTool {...props} />;
    case 'b6-579': return <DiscountComparisonTool {...props} />;
    case 'b6-580': return <CouponSavingsTool {...props} />;
    case 'b6-581': return <PriceHistoryNotebookTool {...props} />;
    case 'b6-582': return <WarrantyTrackerTool {...props} />;
    case 'b6-583': return <PurchaseRecordOrganiserTool {...props} />;
    case 'b6-584': return <ReturnDeadlineTool {...props} />;
    case 'b6-585': return <SubscriptionTrackerTool {...props} />;
    case 'b6-586': return <RecurringPaymentTool {...props} />;
    case 'b6-587': return <BillSplitterTool {...props} />;
    case 'b6-588': return <TipCalculatorTool {...props} />;
    case 'b6-589': return <SharedExpenseBalancerTool {...props} />;
    case 'b6-590': return <GiftBudgetPlannerTool {...props} />;
    case 'b6-591': return <GiftIdeaOrganiserTool {...props} />;
    case 'b6-592': return <SizeConversionReferenceTool {...props} />;
    case 'b6-593': return <ClothingWardrobeTool {...props} />;
    case 'b6-594': return <OutfitPlannerTool {...props} />;
    case 'b6-595': return <LaundryLoadCalculatorTool {...props} />;
    case 'b6-596': return <LaundryCyclePlannerTool {...props} />;
    case 'b6-597': return <HomeInventoryManagerTool {...props} />;
    case 'b6-598': return <HomeMaintenanceTrackerTool {...props} />;
    case 'b6-599': return <ChoreRotationPlannerTool {...props} />;
    case 'b6-600': return <EverydayLifeDashboardTool {...props} />;
    default: return null;
  }
}
