import React, {useEffect, useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch15BankingPartA} from './batch15BankingPartA';
import {renderBatch15BankingPartB} from './batch15BankingPartB';
import {
  B3CompoundInterestTool,
  B3DownPaymentTool,
  B3InflationTool,
  B3LoanAffordabilityTool,
  B3LoanEmiTool,
  B3LumpSumTool,
  B3MortgageTool,
  B3RecurringDepositTool,
  B3RepaymentScheduleTool,
  B3SavingsGoalTool,
  B3SimpleInterestTool,
  B3SipReturnTool,
} from './batch03LoansInvest';
import {
  B3BreakEvenTool,
  B3BudgetPlannerTool,
  B3CurrencyConverterTool,
  B3DiscountTool,
  B3GstTool,
  B3NetWorthTool,
  B3ProfitLossTool,
  B3TaxTool,
} from './batch03MoneyTrackers';

const LoanEmiTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [principal, setPrincipal] = useState(250000);
  const [rate, setRate] = useState(6.5);
  const [years, setYears] = useState(15);

  const months = Math.max(1, Math.round(years * 12));
  const r = rate / 100 / 12;
  const emi = r === 0 ? principal / months : (principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
  const totalPay = emi * months;
  const totalInt = totalPay - principal;

  const schedule = useMemo(() => {
    const rows: Array<{m: number; pmt: number; int: number; prin: number; bal: number}> = [];
    let bal = principal;
    for (let m = 1; m <= Math.min(months, 360); m++) {
      const intP = bal * r;
      const prinP = emi - intP;
      bal = Math.max(0, bal - prinP);
      rows.push({m, pmt: emi, int: intP, prin: prinP, bal});
    }
    return rows;
  }, [principal, r, emi, months]);

  const exportCsv = () => {
    const csv = ['Month,Payment,Interest,Principal,Balance', ...schedule.map((s) => `${s.m},${s.pmt.toFixed(2)},${s.int.toFixed(2)},${s.prin.toFixed(2)},${s.bal.toFixed(2)}`)].join('\n');
    downloadText(csv, 'amortization.csv', 'text/csv');
  };

  const flatTotalInt = principal * (rate / 100) * years;
  const flatEmi = (principal + flatTotalInt) / months;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Compares standard reducing-balance EMI against flat-rate quoting.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div><label>Principal Amount</label><input type="number" value={principal} onChange={(e) => setPrincipal(Number(e.target.value))} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Annual Interest Rate (%)</label><input type="number" step="0.1" value={rate} onChange={(e) => setRate(Number(e.target.value))} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Tenure (Years)</label><input type="number" value={years} onChange={(e) => setYears(Number(e.target.value))} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Reducing Monthly EMI</div><div className="text-lg font-bold">{emi.toLocaleString(undefined, {maximumFractionDigits: 2})}</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Reducing Interest</div><div className="text-lg font-bold">{totalInt.toLocaleString(undefined, {maximumFractionDigits: 2})}</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Total Repayment</div><div className="text-lg font-bold">{totalPay.toLocaleString(undefined, {maximumFractionDigits: 2})}</div></div>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs">
          Flat Rate Comparison ({rate}% flat): Monthly {flatEmi.toLocaleString(undefined, {maximumFractionDigits: 2})} · Flat Interest {flatTotalInt.toLocaleString(undefined, {maximumFractionDigits: 2})} (+{(flatTotalInt - totalInt).toLocaleString(undefined, {maximumFractionDigits: 0})} extra vs reducing)
        </div>
        <button type="button" onClick={exportCsv} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">Export Amortization CSV</button>
      </div>
    </ToolShell>
  );
};

const InvestmentCalcTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [monthlySip, setMonthlySip] = useState(500);
  const [lump, setLump] = useState(10000);
  const [annualRate, setAnnualRate] = useState(8);
  const [years, setYears] = useState(10);
  const [inflation, setInflation] = useState(3);
  const [monthlyExp, setMonthlyExp] = useState(2500);
  const [emMonths, setEmMonths] = useState(6);

  const months = years * 12;
  const r = annualRate / 100 / 12;
  const fvLump = lump * Math.pow(1 + annualRate / 100, years);
  const simpleLump = lump * (1 + (annualRate / 100) * years);
  const fvSip = r === 0 ? monthlySip * months : monthlySip * ((Math.pow(1 + r, months) - 1) / r) * (1 + r);
  const totalNominal = fvLump + fvSip;
  const realValue = totalNominal / Math.pow(1 + inflation / 100, years);
  const invested = lump + monthlySip * months;
  const cagr = invested > 0 ? (Math.pow(totalNominal / invested, 1 / Math.max(1, years)) - 1) * 100 : 0;
  const emGoal = monthlyExp * emMonths;
  const emTimeMonths = monthlySip > 0 ? Math.ceil(Math.max(0, emGoal - lump) / monthlySip) : 0;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Projections illustrate mathematical compounding at assumed rates, not guaranteed market returns.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          <div><label>Initial Lumpsum</label><input type="number" value={lump} onChange={(e) => setLump(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Monthly SIP/Save</label><input type="number" value={monthlySip} onChange={(e) => setMonthlySip(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Return %</label><input type="number" step="0.5" value={annualRate} onChange={(e) => setAnnualRate(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Years</label><input type="number" value={years} onChange={(e) => setYears(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Inflation %</label><input type="number" step="0.5" value={inflation} onChange={(e) => setInflation(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Total Invested</div><div className="font-bold text-base">{invested.toLocaleString()}</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Compound Value</div><div className="font-bold text-base text-emerald-600">{totalNominal.toLocaleString(undefined, {maximumFractionDigits: 0})}</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Inflation-Adjusted</div><div className="font-bold text-base">{realValue.toLocaleString(undefined, {maximumFractionDigits: 0})}</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Effective CAGR</div><div className="font-bold text-base">{cagr.toFixed(2)}%</div></div>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs space-y-2">
          <div>Lumpsum Simple vs Compound: Simple = <strong>{simpleLump.toLocaleString(undefined, {maximumFractionDigits: 0})}</strong> vs Compound = <strong>{fvLump.toLocaleString(undefined, {maximumFractionDigits: 0})}</strong> (+{(fvLump - simpleLump).toLocaleString(undefined, {maximumFractionDigits: 0})} compounding gain)</div>
          <div className="flex flex-wrap gap-3 items-center pt-1 font-sans">
            <span>Emergency Fund:</span>
            <label>Monthly Essentials <input type="number" value={monthlyExp} onChange={(e) => setMonthlyExp(Number(e.target.value))} className="w-24 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" /></label>
            <label>Months <input type="number" min={1} max={24} value={emMonths} onChange={(e) => setEmMonths(Number(e.target.value))} className="w-16 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" /></label>
            <span className="font-mono">Target: <strong>{emGoal.toLocaleString()}</strong> ({emTimeMonths === 0 ? 'Funded' : `${emTimeMonths} months at current savings`})</span>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const BusinessPricingTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [cost, setCost] = useState(60);
  const [price, setPrice] = useState(100);
  const [taxRate, setTaxRate] = useState(18);
  const [fixedCosts, setFixedCosts] = useState(2000);
  const [invLines, setInvLines] = useState('Consulting Hours:8:125\nAudit Report:1:450');
  const [regHours, setRegHours] = useState(40);
  const [otHours, setOtHours] = useState(6);
  const [baseRate, setBaseRate] = useState(30);

  const profit = price - cost;
  const marginPct = price > 0 ? (profit / price) * 100 : 0;
  const markupPct = cost > 0 ? (profit / cost) * 100 : 0;
  const breakEvenUnits = profit > 0 ? Math.ceil(fixedCosts / profit) : Infinity;
  const gstExclusive = price + (price * taxRate) / 100;
  const gstInclusiveBase = price / (1 + taxRate / 100);
  const invSubtotal = invLines.split(/\r?\n/).reduce((s, ln) => {
    const [, q, u] = ln.split(':');
    return s + (Number(q) || 0) * (Number(u) || 0);
  }, 0);
  const otPay = regHours * baseRate + otHours * baseRate * 1.5;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div><label>Unit Cost</label><input type="number" value={cost} onChange={(e) => setCost(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Selling Price</label><input type="number" value={price} onChange={(e) => setPrice(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Tax / GST %</label><input type="number" value={taxRate} onChange={(e) => setTaxRate(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Fixed Costs</label><input type="number" value={fixedCosts} onChange={(e) => setFixedCosts(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono text-xs">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Margin: <strong>{marginPct.toFixed(2)}%</strong> · Markup: <strong>{markupPct.toFixed(2)}%</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Break-Even Units: <strong>{Number.isFinite(breakEvenUnits) ? breakEvenUnits : 'Unprofitable'}</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">+GST Total: <strong>{gstExclusive.toFixed(2)}</strong> · Pre-GST: <strong>{gstInclusiveBase.toFixed(2)}</strong></div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
          <div className="space-y-2">
            <div className="font-semibold">Quick Invoice Line Total (`Name:Qty:Price`)</div>
            <textarea rows={3} value={invLines} onChange={(e) => setInvLines(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <div className="font-mono">Subtotal: <strong>{invSubtotal.toFixed(2)}</strong> · With {taxRate}% Tax: <strong>{(invSubtotal * (1 + taxRate / 100)).toFixed(2)}</strong></div>
          </div>
          <div className="space-y-2">
            <div className="font-semibold">Pay-Period & Overtime Calculator (1.5× OT)</div>
            <div className="grid grid-cols-3 gap-2">
              <div><label>Reg Hrs</label><input type="number" value={regHours} onChange={(e) => setRegHours(Number(e.target.value))} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
              <div><label>OT Hrs</label><input type="number" value={otHours} onChange={(e) => setOtHours(Number(e.target.value))} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
              <div><label>Rate/Hr</label><input type="number" value={baseRate} onChange={(e) => setBaseRate(Number(e.target.value))} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
            </div>
            <div className="font-mono pt-1">Gross Pay: <strong>{otPay.toFixed(2)}</strong> (Overtime share: {(otHours * baseRate * 1.5).toFixed(2)})</div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

interface FinTx { id: string; kind: 'expense' | 'income' | 'asset' | 'liability' | 'sub'; label: string; amount: number; date: string; }

const FinanceTrackersTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<FinTx[]>([]);
  const [kind, setKind] = useState<FinTx['kind']>('expense');
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState(25);

  const load = async () => {
    const list = await dbGetAll<FinTx>('finance');
    setItems(list.sort((a, b) => b.date.localeCompare(a.date)));
  };
  useEffect(() => { load(); }, []);

  const add = async () => {
    if (!label.trim()) return;
    await dbPut('finance', {id: `tx_${Date.now()}`, kind, label: label.trim(), amount, date: new Date().toISOString().slice(0, 10)});
    setLabel('');
    load();
  };

  const income = items.filter((i) => i.kind === 'income').reduce((s, i) => s + i.amount, 0);
  const expense = items.filter((i) => i.kind === 'expense').reduce((s, i) => s + i.amount, 0);
  const assets = items.filter((i) => i.kind === 'asset').reduce((s, i) => s + i.amount, 0);
  const liabilities = items.filter((i) => i.kind === 'liability').reduce((s, i) => s + i.amount, 0);
  const subs = items.filter((i) => i.kind === 'sub').reduce((s, i) => s + i.amount, 0);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Cashflow Net: <strong>{(income - expense).toFixed(2)}</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Net Worth: <strong className="text-blue-600">{(assets - liabilities).toFixed(2)}</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Monthly Subs: <strong>{subs.toFixed(2)}</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Annualized Subs: <strong>{(subs * 12).toFixed(2)}</strong></div>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <select value={kind} onChange={(e) => setKind(e.target.value as FinTx['kind'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="expense">Expense (-)</option>
            <option value="income">Income (+)</option>
            <option value="sub">Recurring Sub (/mo)</option>
            <option value="asset">Asset (Net Worth +)</option>
            <option value="liability">Liability (Net Worth -)</option>
          </select>
          <input type="text" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Description (e.g. Savings, Mortgage, Cloud)" className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="number" value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="w-24 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={add} className="px-4 h-9 rounded bg-blue-600 text-white font-semibold">Add</button>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {items.map((it) => (
            <div key={it.id} className="py-2 flex justify-between items-center">
              <span>{it.date} · <span className="uppercase text-[10px] font-mono text-slate-500">[{it.kind}]</span> <strong>{it.label}</strong></span>
              <div className="flex items-center gap-3 font-mono">
                <span>{it.amount.toFixed(2)}</span>
                <button type="button" onClick={async () => { await dbDelete('finance', it.id); load(); }} className="text-slate-400 hover:text-rose-600">×</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

function simDebtPayoff(debts: Array<{bal: number; apr: number; min: number}>, extraMonthly: number, method: 'snowball' | 'avalanche') {
  const list = debts.map((d) => ({...d}));
  let months = 0, totalInt = 0;
  while (list.some((d) => d.bal > 0.01) && months < 600) {
    months++;
    let pool = extraMonthly;
    list.sort((a, b) => (method === 'snowball' ? a.bal - b.bal : b.apr - a.apr));
    for (const d of list) {
      if (d.bal <= 0) continue;
      const interest = (d.bal * (d.apr / 100)) / 12;
      totalInt += interest;
      d.bal += interest;
      const pmt = Math.min(d.bal, d.min);
      d.bal -= pmt;
    }
    for (const d of list) {
      if (d.bal <= 0 || pool <= 0) continue;
      const apply = Math.min(d.bal, pool);
      d.bal -= apply;
      pool -= apply;
    }
  }
  return {months, totalInt};
}

const EverydayMoneyTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [bill, setBill] = useState(120);
  const [tipPct, setTipPct] = useState(15);
  const [people, setPeople] = useState(3);
  const [hourly, setHourly] = useState(35);
  const [fxAmount, setFxAmount] = useState(100);
  const [fxRate, setFxRate] = useState(0.92);
  const [extraDebtPay, setExtraDebtPay] = useState(200);
  const [debtRows, setDebtRows] = useState('Card A:2400:22:75\nAuto Loan:8500:6.5:210\nPersonal:1200:14:50');

  const parsedDebts = debtRows.split(/\r?\n/).map((ln) => {
    const [, b, a, m] = ln.split(':');
    return {bal: Number(b) || 0, apr: Number(a) || 0, min: Number(m) || 0};
  }).filter((d) => d.bal > 0);
  const snow = simDebtPayoff(parsedDebts, extraDebtPay, 'snowball');
  const aval = simDebtPayoff(parsedDebts, extraDebtPay, 'avalanche');

  const tip = (bill * tipPct) / 100;
  const perPerson = (bill + tip) / Math.max(1, people);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Offline currency uses your manual exchange rate. Use Suite 29 Live Currency Rates for live ECB rates when online.">
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="text-sm font-bold">Bill & Tip Splitter</h3>
            <div><label>Bill</label><input type="number" value={bill} onChange={(e) => setBill(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
            <div><label>Tip %</label><input type="number" value={tipPct} onChange={(e) => setTipPct(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
            <div><label>People</label><input type="number" min={1} value={people} onChange={(e) => setPeople(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
            <div className="pt-1 font-mono">Total: <strong>{(bill + tip).toFixed(2)}</strong> · Per person: <strong>{perPerson.toFixed(2)}</strong></div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="text-sm font-bold">Salary Converter</h3>
            <div><label>Hourly Wage (40h/wk, 52wk)</label><input type="number" value={hourly} onChange={(e) => setHourly(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
            <div className="font-mono space-y-1 pt-2">
              <div>Weekly: <strong>{(hourly * 40).toLocaleString()}</strong></div>
              <div>Monthly: <strong>{((hourly * 2080) / 12).toLocaleString(undefined, {maximumFractionDigits: 0})}</strong></div>
              <div>Annual: <strong>{(hourly * 2080).toLocaleString()}</strong></div>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="text-sm font-bold">Offline Currency (Manual Rate)</h3>
            <div><label>Amount</label><input type="number" value={fxAmount} onChange={(e) => setFxAmount(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
            <div><label>Custom Rate</label><input type="number" step="0.01" value={fxRate} onChange={(e) => setFxRate(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
            <div className="font-mono pt-1">Converted: <strong className="text-base">{(fxAmount * fxRate).toFixed(2)}</strong></div>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold">Debt Payoff Planner (Snowball vs Avalanche, `Name:Bal:APR%:Min`)</h3>
            <label>Extra Monthly $: <input type="number" min={0} value={extraDebtPay} onChange={(e) => setExtraDebtPay(Number(e.target.value))} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <textarea rows={3} value={debtRows} onChange={(e) => setDebtRows(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Snowball (lowest balance first): <strong>{snow.months} mo</strong> · Interest: <strong>{snow.totalInt.toFixed(0)}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Avalanche (highest APR first): <strong>{aval.months} mo</strong> · Interest: <strong>{aval.totalInt.toFixed(0)}</strong></div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const Suite11View: React.FC<ToolComponentProps> = (props) => {
  const b15A = renderBatch15BankingPartA(props);
  if (b15A) return b15A;
  const b15B = renderBatch15BankingPartB(props);
  if (b15B) return b15B;
  switch (props.tool.componentKey) {
    case 's11-loans': return <LoanEmiTool {...props} />;
    case 's11-invest': return <InvestmentCalcTool {...props} />;
    case 's11-pricing': return <BusinessPricingTool {...props} />;
    case 's11-trackers': return <FinanceTrackersTool {...props} />;
    case 's11-everyday': return <EverydayMoneyTool {...props} />;
    // Batch 03 (Tools 281–300)
    case 's11-b3-simple-int': return <B3SimpleInterestTool {...props} />;
    case 's11-b3-compound-int': return <B3CompoundInterestTool {...props} />;
    case 's11-b3-emi': return <B3LoanEmiTool {...props} />;
    case 's11-b3-repay-sched': return <B3RepaymentScheduleTool {...props} />;
    case 's11-b3-affordability': return <B3LoanAffordabilityTool {...props} />;
    case 's11-b3-mortgage': return <B3MortgageTool {...props} />;
    case 's11-b3-down-pmt': return <B3DownPaymentTool {...props} />;
    case 's11-b3-savings-goal': return <B3SavingsGoalTool {...props} />;
    case 's11-b3-rd': return <B3RecurringDepositTool {...props} />;
    case 's11-b3-sip': return <B3SipReturnTool {...props} />;
    case 's11-b3-lump-sum': return <B3LumpSumTool {...props} />;
    case 's11-b3-inflation': return <B3InflationTool {...props} />;
    case 's11-b3-currency': return <B3CurrencyConverterTool {...props} />;
    case 's11-b3-discount': return <B3DiscountTool {...props} />;
    case 's11-b3-tax': return <B3TaxTool {...props} />;
    case 's11-b3-gst': return <B3GstTool {...props} />;
    case 's11-b3-profit-loss': return <B3ProfitLossTool {...props} />;
    case 's11-b3-break-even': return <B3BreakEvenTool {...props} />;
    case 's11-b3-budget': return <B3BudgetPlannerTool {...props} />;
    case 's11-b3-net-worth': return <B3NetWorthTool {...props} />;
    default: return <LoanEmiTool {...props} />;
  }
};

export default Suite11View;
