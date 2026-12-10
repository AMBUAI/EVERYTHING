import React, {useEffect, useMemo, useState} from 'react';
import {Globe, RefreshCw, WifiOff} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useOnlineStatus} from '../../hooks/useOnlineStatus';
import {dbGetById, dbPut} from '../../storage/db';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcBreakEven,
  calcDiscount,
  calcGst,
  calcProfitLoss,
  calcTax,
  convertCurrencyAmount,
  OFFLINE_FX_RATES_USD,
  OFFLINE_FX_SNAPSHOT_DATE,
} from './financeEngines';

const safeCalc = <T,>(fn: () => T): {ok: true; data: T} | {ok: false; error: string} => {
  try {
    return {ok: true, data: fn()};
  } catch (e) {
    return {ok: false, error: e instanceof Error ? e.message : 'Invalid input.'};
  }
};

// 293. Currency Converter
export const B3CurrencyConverterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const isOnline = useOnlineStatus();
  const codes = Object.keys(OFFLINE_FX_RATES_USD);
  const [amount, setAmount] = useState('100');
  const [from, setFrom] = useState('USD');
  const [to, setTo] = useState('EUR');
  const [liveConsent, setLiveConsent] = useState(false);
  const [liveRate, setLiveRate] = useState<{rate: number; date: string} | null>(null);
  const [liveErr, setLiveErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLiveRate(null);
    setLiveErr('');
  }, [from, to]);

  const offlineRes = useMemo(
    () =>
      safeCalc(() =>
        convertCurrencyAmount(
          amount,
          OFFLINE_FX_RATES_USD[from].ratePerUsd,
          OFFLINE_FX_RATES_USD[to].ratePerUsd
        )
      ),
    [amount, from, to]
  );

  const fetchLiveEcb = async () => {
    if (!liveConsent) return;
    if (!isOnline) {
      setLiveErr('You are currently offline. Offline reference rates remain active above.');
      return;
    }
    if (from === to) { setLiveRate({rate: 1, date: new Date().toISOString().slice(0, 10)}); return; }
    setBusy(true); setLiveErr('');
    try {
      const r = await fetch(`https://api.frankfurter.app/latest?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
      if (!r.ok) throw new Error('Live rate unavailable for this currency pair.');
      const data = await r.json();
      const rate = data.rates?.[to];
      if (typeof rate !== 'number') throw new Error('Currency pair not supported by ECB Frankfurter.');
      setLiveRate({rate, date: data.date});
    } catch (e) {
      setLiveErr(e instanceof Error ? e.message : 'Network error.');
    } finally {
      setBusy(false);
    }
  };

  const displayOutput = liveRate
    ? safeCalc(() => convertCurrencyAmount(amount, 1, liveRate.rate))
    : offlineRes;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={displayOutput.ok ? displayOutput.data : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Amount<input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>From
            <select value={from} onChange={(e) => setFrom(e.target.value)} className="w-full h-10 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {codes.map((c) => <option key={c} value={c}>{c} — {OFFLINE_FX_RATES_USD[c].name}</option>)}
            </select>
          </label>
          <label>To
            <select value={to} onChange={(e) => setTo(e.target.value)} className="w-full h-10 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {codes.map((c) => <option key={c} value={c}>{c} — {OFFLINE_FX_RATES_USD[c].name}</option>)}
            </select>
          </label>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono">
          {!displayOutput.ok ? (
            <p className="text-rose-600">{displayOutput.error}</p>
          ) : (
            <div className="space-y-1">
              <div className="text-2xl font-bold text-blue-600">{amount || '0'} {from} = {displayOutput.data} {to}</div>
              <div className="text-[11px] text-slate-500">
                Source: {liveRate ? `Live ECB via Frankfurter (${liveRate.date}) · 1 ${from} = ${liveRate.rate} ${to}` : `Offline Reference Snapshot (${OFFLINE_FX_SNAPSHOT_DATE})`}
              </div>
            </div>
          )}
        </div>

        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={liveConsent} onChange={(e) => setLiveConsent(e.target.checked)} />
            <span>Allow opt-in online lookup to `api.frankfurter.app` (ECB reference rates) for this currency pair.</span>
          </label>
          <div className="flex gap-2">
            <button type="button" disabled={!liveConsent || busy || !isOnline} onClick={fetchLiveEcb} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-40 inline-flex items-center gap-1.5">
              {isOnline ? <Globe className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {busy ? 'Fetching...' : isOnline ? 'Fetch Live ECB Rate' : 'Offline Mode'}
            </button>
            <button type="button" onClick={() => { const prev = from; setFrom(to); setTo(prev); }} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold inline-flex items-center gap-1">
              <RefreshCw className="w-3.5 h-3.5" /> Swap
            </button>
          </div>
          {liveErr && <p className="text-rose-600">{liveErr}</p>}
          <p className="text-[11px] text-slate-500">Reference mid-market rates only; banks and payment providers apply conversion spreads and fees.</p>
        </div>
      </div>
    </ToolShell>
  );
};

// 294. Discount Calculator
export const B3DiscountTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [price, setPrice] = useState('149.99');
  const [discountPct, setDiscountPct] = useState('25');
  const [extraTaxPct, setExtraTaxPct] = useState('0');

  const res = useMemo(() => safeCalc(() => {
    const d = calcDiscount(price, discountPct);
    const t = calcTax(d.finalPrice, extraTaxPct || '0', 'exclusive');
    return {...d, ...t};
  }), [price, discountPct, extraTaxPct]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.ok ? res.data.totalAmount : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Original Price<input type="number" value={price} onChange={(e) => setPrice(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Discount (%)<input type="number" value={discountPct} onChange={(e) => setDiscountPct(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Optional Post-Discount Tax (%)<input type="number" value={extraTaxPct} onChange={(e) => setExtraTaxPct(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {!res.ok ? <p className="text-rose-600">{res.error}</p> : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">You Save</div><div className="text-lg font-bold text-emerald-600">{res.data.savings}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Sale Price (Pre-Tax)</div><div className="text-lg font-bold">{res.data.finalPrice}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Final Payable (incl. Tax)</div><div className="text-lg font-bold text-blue-600">{res.data.totalAmount}</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 295. Tax Calculator
export const B3TaxTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [amount, setAmount] = useState('1000');
  const [ratePct, setRatePct] = useState('15');
  const [mode, setMode] = useState<'exclusive' | 'inclusive'>('exclusive');
  const res = useMemo(() => safeCalc(() => calcTax(amount, ratePct, mode)), [amount, ratePct, mode]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.ok ? res.data.totalAmount : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Amount<input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Tax Rate (%)<input type="number" step="0.1" value={ratePct} onChange={(e) => setRatePct(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Pricing Mode
            <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} className="w-full h-10 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="exclusive">Add Tax (Exclusive)</option>
              <option value="inclusive">Extract Tax (Inclusive)</option>
            </select>
          </label>
        </div>
        {!res.ok ? <p className="text-rose-600">{res.error}</p> : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Base (Pre-Tax)</div><div className="text-lg font-bold">{res.data.preTax}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Tax Amount</div><div className="text-lg font-bold">{res.data.taxAmount}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Gross Total</div><div className="text-lg font-bold text-blue-600">{res.data.totalAmount}</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 296. GST Calculator
export const B3GstTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [amount, setAmount] = useState('1000');
  const [ratePct, setRatePct] = useState('18');
  const [mode, setMode] = useState<'exclusive' | 'inclusive'>('exclusive');
  const [supplyType, setSupplyType] = useState<'intra-state' | 'inter-state'>('intra-state');

  const res = useMemo(() => safeCalc(() => calcGst(amount, ratePct, mode, supplyType)), [amount, ratePct, mode, supplyType]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <span className="font-semibold">GST Slabs:</span>
          {['0', '5', '12', '18', '28'].map((slab) => (
            <button key={slab} type="button" onClick={() => setRatePct(slab)} className={`px-3 py-1 rounded border font-mono ${ratePct === slab ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>
              {slab}%
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Amount<input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Custom Rate (%)<input type="number" step="0.1" value={ratePct} onChange={(e) => setRatePct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Mode
            <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="exclusive">GST Exclusive (+GST)</option>
              <option value="inclusive">GST Inclusive (Extract)</option>
            </select>
          </label>
          <label>Supply Type
            <select value={supplyType} onChange={(e) => setSupplyType(e.target.value as typeof supplyType)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="intra-state">Intra-State (CGST + SGST)</option>
              <option value="inter-state">Inter-State (IGST)</option>
            </select>
          </label>
        </div>
        {!res.ok ? <p className="text-rose-600">{res.error}</p> : (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Taxable Base</div><div className="font-bold text-base">{res.data.preGst}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">CGST</div><div className="font-bold text-base">{res.data.cgst}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">SGST</div><div className="font-bold text-base">{res.data.sgst}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">IGST</div><div className="font-bold text-base">{res.data.igst}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Invoice Total</div><div className="font-bold text-base text-blue-600">{res.data.totalAmount}</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 297. Profit and Loss Calculator
export const B3ProfitLossTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [cost, setCost] = useState('60');
  const [sell, setSell] = useState('100');
  const res = useMemo(() => safeCalc(() => calcProfitLoss(cost, sell)), [cost, sell]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>Cost Price<input type="number" value={cost} onChange={(e) => setCost(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Selling Price<input type="number" value={sell} onChange={(e) => setSell(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {!res.ok ? <p className="text-rose-600">{res.error}</p> : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">{res.data.isProfit ? 'Net Profit' : 'Net Loss'}</div><div className={`text-xl font-bold ${res.data.isProfit ? 'text-emerald-600' : 'text-rose-600'}`}>{res.data.profitOrLoss}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Markup % (vs Cost)</div><div className="text-xl font-bold">{res.data.markupPct}%</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Gross Margin % (vs Price)</div><div className="text-xl font-bold">{res.data.marginPct}%</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 298. Break-Even Calculator
export const B3BreakEvenTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [fixedCosts, setFixedCosts] = useState('5000');
  const [variableCostPerUnit, setVariableCostPerUnit] = useState('12');
  const [sellingPricePerUnit, setSellingPricePerUnit] = useState('30');

  const res = useMemo(() => calcBreakEven({fixedCosts, variableCostPerUnit, sellingPricePerUnit}), [fixedCosts, variableCostPerUnit, sellingPricePerUnit]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Fixed Costs<input type="number" value={fixedCosts} onChange={(e) => setFixedCosts(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Variable Cost / Unit<input type="number" value={variableCostPerUnit} onChange={(e) => setVariableCostPerUnit(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Selling Price / Unit<input type="number" value={sellingPricePerUnit} onChange={(e) => setSellingPricePerUnit(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 text-rose-800 dark:bg-rose-950/30 dark:text-rose-300 font-semibold">{res.error}</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Contribution Margin / Unit</div><div className="text-lg font-bold">{res.contributionPerUnit}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Break-Even Units</div><div className="text-lg font-bold text-blue-600">{res.breakEvenUnitsCeil} ({res.breakEvenUnitsExact})</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Break-Even Revenue</div><div className="text-lg font-bold">{res.breakEvenRevenue}</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 299. Budget Planner (IndexedDB 'toolState' -> b3_budget_state)
interface BudgetCategory { id: string; name: string; planned: number; actual: number; }
interface BudgetState { id: string; monthlyIncome: number; categories: BudgetCategory[]; updatedAt: number; }

const DEFAULT_CATEGORIES: BudgetCategory[] = [
  {id: 'cat_housing', name: 'Housing & Utilities', planned: 1500, actual: 1450},
  {id: 'cat_food', name: 'Groceries & Dining', planned: 600, actual: 540},
  {id: 'cat_transport', name: 'Transport & Fuel', planned: 300, actual: 260},
  {id: 'cat_savings', name: 'Savings & Investments', planned: 800, actual: 800},
];

export const B3BudgetPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [income, setIncome] = useState(4000);
  const [categories, setCategories] = useState<BudgetCategory[]>(DEFAULT_CATEGORIES);
  const [newName, setNewName] = useState('');
  const [newPlan, setNewPlan] = useState(200);
  const [newActual, setNewActual] = useState(0);

  useEffect(() => {
    dbGetById<BudgetState>('toolState', 'b3_budget_state').then((rec) => {
      if (rec) {
        setIncome(rec.monthlyIncome ?? 4000);
        if (Array.isArray(rec.categories) && rec.categories.length > 0) setCategories(rec.categories);
      }
    });
  }, []);

  const persist = async (nextIncome: number, nextCats: BudgetCategory[]) => {
    setIncome(nextIncome);
    setCategories(nextCats);
    await dbPut('toolState', {id: 'b3_budget_state', monthlyIncome: nextIncome, categories: nextCats, updatedAt: Date.now()});
  };

  const totalPlanned = categories.reduce((s, c) => s + (Number(c.planned) || 0), 0);
  const totalActual = categories.reduce((s, c) => s + (Number(c.actual) || 0), 0);
  const remaining = income - totalActual;

  const addCategory = () => {
    if (!newName.trim()) return;
    persist(income, [...categories, {id: `cat_${Date.now()}`, name: newName.trim(), planned: newPlan, actual: newActual}]);
    setNewName(''); setNewPlan(200); setNewActual(0);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <label className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <span className="text-slate-500 block">Monthly Income</span>
            <input type="number" value={income} onChange={(e) => persist(Number(e.target.value) || 0, categories)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold" />
          </label>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Total Planned</div><div className="text-base font-bold mt-1">{totalPlanned.toFixed(2)}</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Total Actual Spent</div><div className="text-base font-bold mt-1">{totalActual.toFixed(2)}</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Remaining Cashflow</div><div className={`text-base font-bold mt-1 ${remaining >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{remaining.toFixed(2)}</div></div>
        </div>

        <div className="space-y-2.5">
          {categories.map((cat) => {
            const pct = cat.planned > 0 ? Math.min(100, (cat.actual / cat.planned) * 100) : cat.actual > 0 ? 100 : 0;
            const variance = cat.planned - cat.actual;
            return (
              <div key={cat.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <strong>{cat.name}</strong>
                  <div className="flex flex-wrap items-center gap-2 font-mono">
                    <label>Plan: <input type="number" value={cat.planned} onChange={(e) => persist(income, categories.map((x) => (x.id === cat.id ? {...x, planned: Number(e.target.value) || 0} : x)))} className="w-24 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                    <label>Actual: <input type="number" value={cat.actual} onChange={(e) => persist(income, categories.map((x) => (x.id === cat.id ? {...x, actual: Number(e.target.value) || 0} : x)))} className="w-24 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                    <span className={variance >= 0 ? 'text-emerald-600' : 'text-rose-600'}>{variance >= 0 ? `+${variance.toFixed(0)} left` : `${Math.abs(variance).toFixed(0)} over`}</span>
                    <button type="button" onClick={() => persist(income, categories.filter((x) => x.id !== cat.id))} className="text-rose-600 px-1.5">×</button>
                  </div>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div className={`h-full ${variance >= 0 ? 'bg-blue-600' : 'bg-rose-500'}`} style={{width: `${pct}%`}} />
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-2 items-center pt-2 border-t border-slate-200 dark:border-slate-800">
          <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New category..." className="flex-1 min-w-[150px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="number" value={newPlan} onChange={(e) => setNewPlan(Number(e.target.value))} placeholder="Planned" className="w-24 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input type="number" value={newActual} onChange={(e) => setNewActual(Number(e.target.value))} placeholder="Actual" className="w-24 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={addCategory} className="px-4 h-9 rounded-lg bg-blue-600 text-white font-semibold">Add Category</button>
          <button
            type="button"
            onClick={() => downloadText(['Category,Planned,Actual,Variance', ...categories.map((c) => `"${c.name}",${c.planned},${c.actual},${(c.planned - c.actual).toFixed(2)}`)].join('\n'), 'budget-plan.csv', 'text/csv')}
            className="px-3 h-9 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
          >
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => downloadText(JSON.stringify({monthlyIncome: income, categories}, null, 2), 'budget-plan.json', 'application/json')}
            className="px-3 h-9 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
          >
            Export JSON
          </button>
        </div>
      </div>
    </ToolShell>
  );
};

// 300. Net Worth Calculator (IndexedDB 'toolState' -> b3_networth_state)
interface NetWorthItem {
  id: string;
  side: 'asset' | 'liability';
  category: string;
  label: string;
  amount: number;
}
interface NetWorthState { id: string; items: NetWorthItem[]; updatedAt: number; }

const DEFAULT_NW_ITEMS: NetWorthItem[] = [
  {id: 'nw1', side: 'asset', category: 'Cash & Bank', label: 'Checking & Emergency Fund', amount: 18500},
  {id: 'nw2', side: 'asset', category: 'Investments', label: 'Index Portfolio', amount: 64000},
  {id: 'nw3', side: 'liability', category: 'Loans', label: 'Auto Loan', amount: 9200},
  {id: 'nw4', side: 'liability', category: 'Credit Cards', label: 'Current Statement Balance', amount: 850},
];

export const B3NetWorthTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<NetWorthItem[]>(DEFAULT_NW_ITEMS);
  const [side, setSide] = useState<'asset' | 'liability'>('asset');
  const [category, setCategory] = useState('Bank');
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('1000');

  useEffect(() => {
    dbGetById<NetWorthState>('toolState', 'b3_networth_state').then((rec) => {
      if (rec?.items && rec.items.length > 0) setItems(rec.items);
    });
  }, []);

  const persist = async (next: NetWorthItem[]) => {
    setItems(next);
    await dbPut('toolState', {id: 'b3_networth_state', items: next, updatedAt: Date.now()});
  };

  const assets = items.filter((i) => i.side === 'asset');
  const liabilities = items.filter((i) => i.side === 'liability');
  const totalAssets = assets.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const totalLiab = liabilities.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const netWorth = totalAssets - totalLiab;

  const addItem = () => {
    if (!label.trim()) return;
    persist([...items, {id: `nw_${Date.now()}`, side, category, label: label.trim(), amount: Math.max(0, Number(amount) || 0)}]);
    setLabel('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Total Assets</div><div className="text-xl font-bold text-emerald-600">{totalAssets.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Total Liabilities</div><div className="text-xl font-bold text-rose-600">{totalLiab.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Net Worth</div><div className={`text-xl font-bold ${netWorth >= 0 ? 'text-blue-600' : 'text-rose-600'}`}>{netWorth.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</div></div>
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <select value={side} onChange={(e) => { const s = e.target.value as 'asset' | 'liability'; setSide(s); setCategory(s === 'asset' ? 'Bank' : 'Loans'); }} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="asset">Asset (+)</option>
            <option value="liability">Liability (-)</option>
          </select>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {side === 'asset'
              ? ['Cash & Bank', 'Investments', 'Property', 'Retirement', 'Other Asset'].map((c) => <option key={c} value={c}>{c}</option>)
              : ['Mortgage', 'Loans', 'Credit Cards', 'Taxes Due', 'Other Liability'].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <input type="text" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Account or item description" className="flex-1 min-w-[160px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-28 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={addItem} className="px-4 h-9 rounded-lg bg-blue-600 text-white font-semibold">Add Entry</button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {([['Assets', assets, totalAssets, 'text-emerald-600'], ['Liabilities', liabilities, totalLiab, 'text-rose-600']] as const).map(([title, list, sum, cls]) => (
            <div key={title} className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-2">
              <div className={`font-bold ${cls}`}>{title} ({list.length})</div>
              {list.map((it) => {
                const share = sum > 0 ? ((it.amount / sum) * 100).toFixed(1) : '0.0';
                return (
                  <div key={it.id} className="flex justify-between items-center py-1.5 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <span className="text-[10px] font-mono uppercase text-slate-400 mr-1.5">[{it.category}]</span>
                      <strong>{it.label}</strong>
                    </div>
                    <div className="flex items-center gap-2 font-mono">
                      <span>{it.amount.toFixed(2)} ({share}%)</span>
                      <button type="button" onClick={() => persist(items.filter((x) => x.id !== it.id))} className="text-rose-600">×</button>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => downloadText(['Side,Category,Label,Amount', ...items.map((i) => `${i.side},"${i.category}","${i.label}",${i.amount}`)].join('\n'), 'net-worth.csv', 'text/csv')}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
          >
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => downloadText(JSON.stringify({totalAssets, totalLiabilities: totalLiab, netWorth, items}, null, 2), 'net-worth.json', 'application/json')}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
          >
            Export JSON
          </button>
        </div>
      </div>
    </ToolShell>
  );
};
