import React, {useEffect, useMemo, useState} from 'react';
import {Download, FileText, Landmark, Plus, Trash2} from 'lucide-react';
import Decimal from 'decimal.js';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {buildCsv, createSharedReminderB14, daysBetweenYmd, escHtml, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {B15Notice, B15PrivacyPinGate, listB15Audit, maskIdentifier, recordB15Audit, type B15AuditEntry} from '../../utils/batch15Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {
  calcBankReconciliationSummary,
  calcCreditUtilisation,
  calcFixedDepositMaturity,
  calcRecurringDepositValue,
  reconcileLoanStatement,
  simulateCreditCardPayoff,
} from './batch15BankingEngines';
import {BANKING_DISCLAIMER, type BankAccountRec, type ChequeRec, type StandingInstrRec} from './batch15BankingPartA';

// ============================================================================
// #1439 Interest Credit Register
// ============================================================================
interface InterestCreditRec { id: string; kind: 'b15_bank_int'; accountLabel: string; date: string; grossAmount: number; taxWithheld: number; fiscalYear: string; }
const InterestCreditTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<InterestCreditRec[]>([]);
  const [acct, setAcct] = useState('High-Yield Savings');
  const [date, setDate] = useState(todayYmd());
  const [gross, setGross] = useState('120');
  const [taxWithheld, setTaxWithheld] = useState('12');

  const reload = async () => {
    const all = await dbGetAll<InterestCreditRec>('finance');
    setRows(all.filter((x) => x.kind === 'b15_bank_int').sort((a, b) => b.date.localeCompare(a.date)));
  };
  useEffect(() => { void reload(); }, []);

  const totalGross = rows.reduce((s, r) => s.plus(r.grossAmount), new Decimal(0));
  const totalTax = rows.reduce((s, r) => s.plus(r.taxWithheld), new Decimal(0));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-3 gap-3 font-mono">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Gross Interest: <strong className="text-emerald-600">{totalGross.toFixed(2)}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Tax / TDS Withheld: <strong className="text-amber-600">{totalTax.toFixed(2)}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Net Credited: <strong>{totalGross.sub(totalTax).toFixed(2)}</strong></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
          <label>Account<input value={acct} onChange={(e) => setAcct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Credit Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Gross Interest<input type="number" step="0.01" value={gross} onChange={(e) => setGross(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Tax Withheld<input type="number" step="0.01" value={taxWithheld} onChange={(e) => setTaxWithheld(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={async () => { await dbPut('finance', {id: makeB14Id('intc'), kind: 'b15_bank_int', accountLabel: acct, date, grossAmount: Math.max(0, Number(gross) || 0), taxWithheld: Math.max(0, Number(taxWithheld) || 0), fiscalYear: date.slice(0, 4)}); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Log Interest</button>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {rows.map((r) => (
            <div key={r.id} className="p-3 flex justify-between font-mono">
              <span>{r.date} · {r.accountLabel} · Gross: {r.grossAmount.toFixed(2)} · Tax: {r.taxWithheld.toFixed(2)} · Net: {(r.grossAmount - r.taxWithheld).toFixed(2)}</span>
              <button type="button" onClick={async () => { await dbDelete('finance', r.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1440 Fixed Deposit Register
// ============================================================================
export interface FixedDepositRec { id: string; kind: 'b15_bank_fd'; bankName: string; fdRef: string; principal: number; ratePct: number; startDate: string; maturityDate: string; compounds: 1 | 2 | 4 | 12; autoRenew: boolean; status: 'Active' | 'Matured' | 'Closed'; }
const FixedDepositRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [fds, setFds] = useState<FixedDepositRec[]>([]);
  const [bankName, setBankName] = useState('');
  const [fdRef, setFdRef] = useState('');
  const [principal, setPrincipal] = useState('10000');
  const [ratePct, setRatePct] = useState('6.75');
  const [startDate, setStartDate] = useState(todayYmd());
  const [maturityDate, setMaturityDate] = useState('2027-12-03');
  const [compounds, setCompounds] = useState<1 | 2 | 4 | 12>(4);

  const reload = async () => {
    const all = await dbGetAll<FixedDepositRec>('finance');
    setFds(all.filter((x) => x.kind === 'b15_bank_fd').sort((a, b) => a.maturityDate.localeCompare(b.maturityDate)));
  };
  useEffect(() => { void reload(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice tone="slate" text="Tracks active Fixed Deposits locally with maturity reminders. For pure what-if compounding math, also see Compound Interest Calculator (#282)." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>Bank *<input value={bankName} onChange={(e) => setBankName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>FD Ref # (masked)<input value={fdRef} onChange={(e) => setFdRef(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Principal<input type="number" value={principal} onChange={(e) => setPrincipal(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Rate % p.a.<input type="number" step="0.05" value={ratePct} onChange={(e) => setRatePct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Maturity Date<input type="date" value={maturityDate} onChange={(e) => setMaturityDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={async () => { if (!bankName.trim()) return; await dbPut('finance', {id: makeB14Id('fd'), kind: 'b15_bank_fd', bankName: bankName.trim(), fdRef: fdRef.trim() || '0000', principal: Math.max(0, Number(principal) || 0), ratePct: Math.max(0, Number(ratePct) || 0), startDate, maturityDate, compounds, autoRenew: false, status: 'Active'}); setBankName(''); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add FD</button>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {fds.map((f) => {
            const days = Math.max(1, daysBetweenYmd(f.startDate, f.maturityDate));
            const est = calcFixedDepositMaturity(f.principal, f.ratePct, days, f.compounds);
            const left = daysBetweenYmd(todayYmd(), f.maturityDate);
            return (
              <div key={f.id} className="p-3 flex flex-wrap justify-between items-center gap-2">
                <div><strong>{f.bankName}</strong> ({maskIdentifier(f.fdRef)}) · Principal: {f.principal.toFixed(2)} @ {f.ratePct}% · Est Maturity: <strong>{est.maturityValue.toFixed(2)}</strong> · Matures: {f.maturityDate} ({left}d left)</div>
                <div className="flex gap-2">
                  <button type="button" onClick={async () => { await createSharedReminderB14({title: `FD Maturity: ${f.bankName}`, description: `Principal ${f.principal} matures ${f.maturityDate}`, date: f.maturityDate}); showToast('Maturity reminder saved.', 'success'); }} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Remind</button>
                  <button type="button" onClick={async () => { await dbDelete('finance', f.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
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
// #1441 Recurring Deposit Register
// ============================================================================
export interface RecurringDepositRec { id: string; kind: 'b15_bank_rd'; bankName: string; monthlyAmount: number; ratePct: number; totalMonths: number; paidMonths: number; maturityDate: string; }
const RecurringDepositRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rds, setRds] = useState<RecurringDepositRec[]>([]);
  const [bankName, setBankName] = useState('');
  const [monthlyAmount, setMonthlyAmount] = useState('500');
  const [ratePct, setRatePct] = useState('6.5');
  const [totalMonths, setTotalMonths] = useState('24');
  const [paidMonths, setPaidMonths] = useState('6');
  const [maturityDate, setMaturityDate] = useState('2028-06-01');

  const reload = async () => {
    const all = await dbGetAll<RecurringDepositRec>('finance');
    setRds(all.filter((x) => x.kind === 'b15_bank_rd'));
  };
  useEffect(() => { void reload(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice tone="slate" text="Persistent Recurring Deposit account ledger tracking paid vs remaining instalments. Also see stateless Recurring Deposit Calculator (#289)." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>Bank *<input value={bankName} onChange={(e) => setBankName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Monthly Deposit<input type="number" value={monthlyAmount} onChange={(e) => setMonthlyAmount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Rate %<input type="number" step="0.1" value={ratePct} onChange={(e) => setRatePct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Total Months<input type="number" min={1} value={totalMonths} onChange={(e) => setTotalMonths(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Paid Months<input type="number" min={0} value={paidMonths} onChange={(e) => setPaidMonths(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={async () => { if (!bankName.trim()) return; await dbPut('finance', {id: makeB14Id('rd'), kind: 'b15_bank_rd', bankName: bankName.trim(), monthlyAmount: Math.max(0, Number(monthlyAmount) || 0), ratePct: Math.max(0, Number(ratePct) || 0), totalMonths: Math.max(1, Number(totalMonths) || 12), paidMonths: Math.max(0, Number(paidMonths) || 0), maturityDate}); setBankName(''); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add RD</button>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {rds.map((r) => {
            const proj = calcRecurringDepositValue(r.monthlyAmount, r.ratePct, r.totalMonths);
            return (
              <div key={r.id} className="p-3 flex flex-wrap justify-between items-center gap-2">
                <div><strong>{r.bankName}</strong> · {r.monthlyAmount.toFixed(2)}/mo · Paid <strong>{r.paidMonths}/{r.totalMonths}</strong> months · Projected Maturity: <strong>{proj.maturityValue.toFixed(2)}</strong></div>
                <div className="flex gap-2">
                  <button type="button" onClick={async () => { await dbPut('finance', {...r, paidMonths: Math.min(r.totalMonths, r.paidMonths + 1)}); await reload(); }} className="px-2 py-1 rounded bg-emerald-600 text-white">+1 Paid</button>
                  <button type="button" onClick={async () => { await dbDelete('finance', r.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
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
// #1442 Loan Account Register
// ============================================================================
interface LoanAcctRec { id: string; kind: 'b15_bank_loan'; lender: string; loanName: string; loanRef: string; principal: number; ratePct: number; emiAmount: number; tenureMonths: number; paidMonths: number; }
const LoanAccountRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [loans, setLoans] = useState<LoanAcctRec[]>([]);
  const [lender, setLender] = useState('');
  const [loanName, setLoanName] = useState('Equipment Loan');
  const [principal, setPrincipal] = useState('50000');
  const [ratePct, setRatePct] = useState('7.5');
  const [tenureMonths, setTenureMonths] = useState('60');

  const reload = async () => {
    const all = await dbGetAll<LoanAcctRec>('finance');
    setLoans(all.filter((x) => x.kind === 'b15_bank_loan'));
  };
  useEffect(() => { void reload(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>Lender *<input value={lender} onChange={(e) => setLender(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Loan Label<input value={loanName} onChange={(e) => setLoanName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Principal<input type="number" value={principal} onChange={(e) => setPrincipal(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Rate %<input type="number" step="0.1" value={ratePct} onChange={(e) => setRatePct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Tenure (mo)<input type="number" min={1} value={tenureMonths} onChange={(e) => setTenureMonths(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={async () => {
            if (!lender.trim()) return;
            const p = Number(principal) || 0; const r = (Number(ratePct) || 0) / 1200; const m = Math.max(1, Number(tenureMonths) || 12);
            const emi = r === 0 ? p / m : (p * r * Math.pow(1 + r, m)) / (Math.pow(1 + r, m) - 1);
            await dbPut('finance', {id: makeB14Id('loan'), kind: 'b15_bank_loan', lender: lender.trim(), loanName, loanRef: `LN-${Date.now().toString().slice(-4)}`, principal: p, ratePct: Number(ratePct) || 0, emiAmount: Number(emi.toFixed(2)), tenureMonths: m, paidMonths: 0});
            setLender(''); await reload();
          }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Loan</button>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {loans.map((l) => (
            <div key={l.id} className="p-3 flex flex-wrap justify-between items-center gap-2">
              <div><strong>{l.loanName}</strong> ({l.lender} · {maskIdentifier(l.loanRef)}) · Principal: {l.principal.toFixed(2)} @ {l.ratePct}% · EMI: <strong>{l.emiAmount.toFixed(2)}</strong> · Paid {l.paidMonths}/{l.tenureMonths} mo</div>
              <div className="flex gap-2">
                <button type="button" onClick={async () => { await dbPut('finance', {...l, paidMonths: Math.min(l.tenureMonths, l.paidMonths + 1)}); await reload(); }} className="px-2 py-1 rounded bg-emerald-600 text-white">+1 Paid</button>
                <button type="button" onClick={async () => { await dbDelete('finance', l.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1443 Loan Statement Reconciliation Tool
// ============================================================================
const LoanReconciliationTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [principal, setPrincipal] = useState('25000');
  const [ratePct, setRatePct] = useState('8.0');
  const [tenureMonths, setTenureMonths] = useState('36');
  const [entriesText, setEntriesText] = useState('1,783.41,166.67\n2,783.41,162.56\n3,808.41,175.00');

  const parsedActuals = useMemo(() => entriesText.split('\n').map((l) => l.trim()).filter(Boolean).map((line) => {
    const [m, tot, intr] = line.split(',').map((s) => Number(s.trim()));
    return {month: m || 1, totalPaid: tot || 0, interestCharged: intr || 0};
  }), [entriesText]);

  const res = useMemo(() => reconcileLoanStatement(Number(principal) || 0, Number(ratePct) || 0, Number(tenureMonths) || 12, parsedActuals), [principal, ratePct, tenureMonths, parsedActuals]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <label>Principal<input type="number" value={principal} onChange={(e) => setPrincipal(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Annual Rate %<input type="number" step="0.1" value={ratePct} onChange={(e) => setRatePct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Tenure (Months)<input type="number" value={tenureMonths} onChange={(e) => setTenureMonths(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <label className="block">Actual Bank Statement Lines (`Month#, TotalCharged, InterestCharged` per line)
            <textarea rows={4} value={entriesText} onChange={(e) => setEntriesText(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <div className="font-mono">Expected EMI: <strong>{res.expectedEmi.toFixed(2)}</strong> · Net Statement Variance: <strong className={Math.abs(res.totalVariance) > 0.5 ? 'text-rose-600' : 'text-emerald-600'}>{res.totalVariance.toFixed(2)}</strong></div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono">
          {res.rows.map((r) => (
            <div key={r.month} className="p-3 flex justify-between">
              <span>Month {r.month}: Stmt {r.statementInstallment.toFixed(2)} vs Expected {r.expectedInstallment.toFixed(2)} (Interest var: {r.interestVariance.toFixed(2)})</span>
              <strong className={Math.abs(r.variance) > 0.05 ? 'text-rose-600' : 'text-emerald-600'}>Diff: {r.variance.toFixed(2)}</strong>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1444 Credit Card Statement Organiser, #1445 Payment Planner, #1446 Utilisation Tracker
// ============================================================================
export interface CreditCardRec { id: string; kind: 'b15_bank_cc'; cardLabel: string; last4: string; balance: number; creditLimit: number; aprPct: number; minDue: number; dueDate: string; status: 'Due' | 'Partial' | 'Paid'; }
const CreditCardSuiteTool: React.FC<ToolComponentProps & {tab: 'statements' | 'payoff' | 'utilisation'}> = ({tool, onBack, onSelectSuite, tab}) => {
  const {showToast} = useApp();
  const [cards, setCards] = useState<CreditCardRec[]>([]);
  const [cardLabel, setCardLabel] = useState('');
  const [last4, setLast4] = useState('');
  const [balance, setBalance] = useState('1400');
  const [creditLimit, setCreditLimit] = useState('5000');
  const [aprPct, setAprPct] = useState('21.9');
  const [minDue, setMinDue] = useState('45');
  const [dueDate, setDueDate] = useState(todayYmd());
  const [extraPayment, setExtraPayment] = useState('300');

  const reload = async () => {
    const all = await dbGetAll<CreditCardRec>('finance');
    setCards(all.filter((x) => x.kind === 'b15_bank_cc').sort((a, b) => a.dueDate.localeCompare(b.dueDate)));
  };
  useEffect(() => { void reload(); }, []);

  const mapped = cards.map((c) => ({id: c.id, name: `${c.cardLabel} (****${c.last4})`, balance: c.balance, limit: c.creditLimit, aprPct: c.aprPct, minDue: c.minDue}));
  const util = useMemo(() => calcCreditUtilisation(mapped), [mapped]);
  const aval = useMemo(() => simulateCreditCardPayoff(mapped, Number(extraPayment) || 0, 'avalanche'), [mapped, extraPayment]);
  const snow = useMemo(() => simulateCreditCardPayoff(mapped, Number(extraPayment) || 0, 'snowball'), [mapped, extraPayment]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice text="Last 4 digits ONLY — never enter full card numbers, CVV codes, or expiry PINs. Utilisation thresholds (10%/30%/50%) are educational guidelines, not bureau credit-score formulas." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-7 gap-2 items-end">
          <label className="col-span-2 sm:col-span-1">Card Name *<input value={cardLabel} onChange={(e) => setCardLabel(e.target.value)} placeholder="Rewards Visa" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Last 4 Digits<input maxLength={4} value={last4} onChange={(e) => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="1234" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Balance<input type="number" value={balance} onChange={(e) => setBalance(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Limit<input type="number" value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>APR %<input type="number" step="0.1" value={aprPct} onChange={(e) => setAprPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Due Date<input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={async () => {
            if (!cardLabel.trim()) return;
            const digits = last4.trim() || '0000';
            if (!/^\d{4}$/.test(digits)) { showToast('Enter exactly 4 trailing digits only.', 'error'); return; }
            await dbPut('finance', {id: makeB14Id('cc'), kind: 'b15_bank_cc', cardLabel: cardLabel.trim(), last4: digits, balance: Math.max(0, Number(balance) || 0), creditLimit: Math.max(1, Number(creditLimit) || 1), aprPct: Math.max(0, Number(aprPct) || 0), minDue: Math.max(0, Number(minDue) || 25), dueDate, status: 'Due'});
            setCardLabel(''); setLast4(''); await reload();
          }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Card</button>
        </div>

        {tab === 'utilisation' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 font-mono">
            <div>Aggregate Utilisation: <strong>{util.aggregatePct}%</strong> ({util.totalBalance.toFixed(2)} / {util.totalLimit.toFixed(2)})</div>
            {util.perCard.map((c) => (
              <div key={c.id} className="space-y-1">
                <div className="flex justify-between"><span>{c.name}</span><span>{c.pct}% · {c.band}</span></div>
                <div className="w-full h-2 rounded bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className={`h-full ${c.pct > 50 ? 'bg-rose-500' : c.pct > 30 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{width: `${Math.min(100, c.pct)}%`}} /></div>
              </div>
            ))}
          </div>
        )}

        {tab === 'payoff' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <label className="flex items-center gap-2">Extra Monthly Budget above Minimums: <input type="number" min={0} value={extraPayment} onChange={(e) => setExtraPayment(e.target.value)} className="w-28 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Avalanche (Highest APR first): <strong>{aval.months} mo</strong> · Est. Interest: <strong>{aval.totalInterest.toFixed(2)}</strong></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Snowball (Lowest Balance first): <strong>{snow.months} mo</strong> · Est. Interest: <strong>{snow.totalInterest.toFixed(2)}</strong></div>
            </div>
          </div>
        )}

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {cards.map((c) => (
            <div key={c.id} className="p-3 flex flex-wrap justify-between items-center gap-2">
              <div><strong>{c.cardLabel}</strong> (****{c.last4}) · Bal: {c.balance.toFixed(2)} / {c.creditLimit.toFixed(2)} · APR {c.aprPct}% · Due {c.dueDate}</div>
              <div className="flex gap-2">
                <select value={c.status} onChange={async (e) => { await dbPut('finance', {...c, status: e.target.value as CreditCardRec['status']}); await reload(); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{(['Due', 'Partial', 'Paid'] as const).map((s) => <option key={s} value={s}>{s}</option>)}</select>
                <button type="button" onClick={async () => { await dbDelete('finance', c.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1447 Bank Account Reconciliation Report
// ============================================================================
const ReconReportTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [accountName, setAccountName] = useState('Main Operating Checking (****4821)');
  const [periodEnd, setPeriodEnd] = useState(todayYmd());
  const [bookBalance, setBookBalance] = useState('12450.00');
  const [bankBalance, setBankBalance] = useState('12915.00');
  const [depositsInTransit, setDepositsInTransit] = useState('350.00');
  const [outstandingCheques, setOutstandingCheques] = useState('830.00');
  const [unrecCredits, setUnrecCredits] = useState('0');
  const [unrecFees, setUnrecFees] = useState('15.00');

  const summary = useMemo(() => calcBankReconciliationSummary({
    bookBalance: Number(bookBalance) || 0,
    bankStatementBalance: Number(bankBalance) || 0,
    depositsInTransit: Number(depositsInTransit) || 0,
    outstandingCheques: Number(outstandingCheques) || 0,
    unrecordedBankCredits: Number(unrecCredits) || 0,
    unrecordedBankFees: Number(unrecFees) || 0,
  }), [bookBalance, bankBalance, depositsInTransit, outstandingCheques, unrecCredits, unrecFees]);

  const lines = [
    `Account: ${accountName} | Statement Period Ending: ${periodEnd}`,
    `Bank Statement Balance: ${Number(bankBalance).toFixed(2)} + Deposits in Transit: ${Number(depositsInTransit).toFixed(2)} - Outstanding Cheques: ${Number(outstandingCheques).toFixed(2)} = Adjusted Bank: ${summary.adjustedBank.toFixed(2)}`,
    `Book Ledger Balance: ${Number(bookBalance).toFixed(2)} + Unrecorded Credits: ${Number(unrecCredits).toFixed(2)} - Unrecorded Fees: ${Number(unrecFees).toFixed(2)} = Adjusted Book: ${summary.adjustedBook.toFixed(2)}`,
    `Reconciled Difference: ${summary.reconciledDifference.toFixed(2)} (${summary.isBalanced ? 'BALANCED' : 'UNBALANCED'})`,
  ];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <label className="col-span-2">Account Label (masked)<input value={accountName} onChange={(e) => setAccountName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Period End<input type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Book Balance<input type="number" step="0.01" value={bookBalance} onChange={(e) => setBookBalance(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Bank Balance<input type="number" step="0.01" value={bankBalance} onChange={(e) => setBankBalance(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>+ Deposits in Transit<input type="number" step="0.01" value={depositsInTransit} onChange={(e) => setDepositsInTransit(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>- Outstanding Cheques<input type="number" step="0.01" value={outstandingCheques} onChange={(e) => setOutstandingCheques(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>- Bank Fees Unposted<input type="number" step="0.01" value={unrecFees} onChange={(e) => setUnrecFees(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className={`p-3 rounded-lg font-mono border ${summary.isBalanced ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 text-emerald-800 dark:text-emerald-200' : 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 text-rose-800 dark:text-rose-200'}`}>
            Adjusted Bank: <strong>{summary.adjustedBank.toFixed(2)}</strong> · Adjusted Book: <strong>{summary.adjustedBook.toFixed(2)}</strong> · Variance: <strong>{summary.reconciledDifference.toFixed(2)}</strong>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={async () => { const bytes = await generateStructuredPdf('Bank Account Reconciliation Statement', `As of ${periodEnd}`, [{heading: 'Summary', lines}]); downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'bank-reconciliation-report.pdf'); }} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> Export PDF</button>
            <button type="button" onClick={() => downloadText(`<!doctype html><html><body style="font-family:sans-serif;padding:24px"><h2>Bank Reconciliation Report</h2>${lines.map((l) => `<p>${escHtml(l)}</p>`).join('')}</body></html>`, 'bank-reconciliation.html', 'text/html')} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export HTML</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1448 Multi-Currency Account Register
// ============================================================================
interface MultiCurrencyAcctRec { id: string; kind: 'b15_bank_mc'; accountName: string; bank: string; currency: string; nativeBalance: number; fxRateToBase: number; rateDate: string; }
const MultiCurrencyRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [baseCurrency, setBaseCurrency] = useState('USD');
  const [accts, setAccts] = useState<MultiCurrencyAcctRec[]>([]);
  const [accountName, setAccountName] = useState('');
  const [bank, setBank] = useState('');
  const [currency, setCurrency] = useState('EUR');
  const [nativeBalance, setNativeBalance] = useState('4200');
  const [fxRate, setFxRate] = useState('1.08');

  const reload = async () => {
    const all = await dbGetAll<MultiCurrencyAcctRec>('finance');
    setAccts(all.filter((x) => x.kind === 'b15_bank_mc'));
  };
  useEffect(() => { void reload(); }, []);

  const totalBase = accts.reduce((s, a) => s.plus(new Decimal(a.nativeBalance).mul(a.fxRateToBase)), new Decimal(0)).toFixed(2);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice text="Uses manually entered snapshot exchange rates for consolidated reporting — clearly distinct from live market FX feeds. See #293 Currency Converter for live ECB opt-in rates." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>Account *<input value={accountName} onChange={(e) => setAccountName(e.target.value)} placeholder="Euro Operating" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Bank<input value={bank} onChange={(e) => setBank(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Currency<input maxLength={4} value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono uppercase" /></label>
          <label>Native Balance<input type="number" step="0.01" value={nativeBalance} onChange={(e) => setNativeBalance(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>FX Rate → {baseCurrency}<input type="number" step="0.0001" value={fxRate} onChange={(e) => setFxRate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={async () => { if (!accountName.trim()) return; await dbPut('finance', {id: makeB14Id('mc'), kind: 'b15_bank_mc', accountName: accountName.trim(), bank, currency: currency || 'EUR', nativeBalance: Number(nativeBalance) || 0, fxRateToBase: Math.max(0.0001, Number(fxRate) || 1), rateDate: todayYmd()}); setAccountName(''); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Account</button>
        </div>
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono flex justify-between items-center">
          <label>Base Currency: <input maxLength={4} value={baseCurrency} onChange={(e) => setBaseCurrency(e.target.value.toUpperCase())} className="w-16 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 uppercase" /></label>
          <span>Consolidated Snapshot Total: <strong>{baseCurrency} {totalBase}</strong></span>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {accts.map((a) => (
            <div key={a.id} className="p-3 flex justify-between font-mono">
              <span><strong>{a.accountName}</strong> ({a.currency} {a.nativeBalance.toFixed(2)} @ {a.fxRateToBase} on {a.rateDate})</span>
              <div className="flex gap-3"><strong>{baseCurrency} {(a.nativeBalance * a.fxRateToBase).toFixed(2)}</strong><button type="button" onClick={async () => { await dbDelete('finance', a.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button></div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1449 Financial Document Vault
// ============================================================================
interface FinDocRec { id: string; kind: 'b15_bank_doc'; title: string; docCategory: 'Bank Statement' | 'Tax Record' | 'Loan Agreement' | 'FD Receipt' | 'Audit Schedule'; refNo: string; storageLoc: string; docDate: string; }
const FinancialDocumentVaultTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [docs, setDocs] = useState<FinDocRec[]>([]);
  const [title, setTitle] = useState('');
  const [docCategory, setDocCategory] = useState<FinDocRec['docCategory']>('Bank Statement');
  const [refNo, setRefNo] = useState('');
  const [storageLoc, setStorageLoc] = useState('Encrypted USB / Fireproof Cabinet');
  const [docDate, setDocDate] = useState(todayYmd());

  const reload = async () => {
    const all = await dbGetAll<FinDocRec>('finance');
    setDocs(all.filter((x) => x.kind === 'b15_bank_doc').sort((a, b) => b.docDate.localeCompare(a.docDate)));
  };
  useEffect(() => { void reload(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <B15PrivacyPinGate configKey="b15_bank_pin_cfg" label="Financial Document Vault" notice={BANKING_DISCLAIMER}>
        <div className="space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
            <label>Document Title *<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="FY2025 Tax Return / Q4 Statement" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Category<select value={docCategory} onChange={(e) => setDocCategory(e.target.value as FinDocRec['docCategory'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{(['Bank Statement', 'Tax Record', 'Loan Agreement', 'FD Receipt', 'Audit Schedule'] as const).map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
            <label>Ref # (masked)<input value={refNo} onChange={(e) => setRefNo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Storage Location<input value={storageLoc} onChange={(e) => setStorageLoc(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <button type="button" onClick={async () => { if (!title.trim()) return; await dbPut('finance', {id: makeB14Id('fdoc'), kind: 'b15_bank_doc', title: title.trim(), docCategory, refNo, storageLoc, docDate}); setTitle(''); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center justify-center gap-1"><Plus className="w-3.5 h-3.5" /> Index</button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            {docs.map((d) => (
              <div key={d.id} className="p-3 flex justify-between items-center">
                <div><strong>{d.title}</strong> ({d.docCategory}) · Ref: {maskIdentifier(d.refNo)} · Stored: {d.storageLoc} · {d.docDate}</div>
                <button type="button" onClick={async () => { await dbDelete('finance', d.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
        </div>
      </B15PrivacyPinGate>
    </ToolShell>
  );
};

// ============================================================================
// #1450 Banking Administration Dashboard
// ============================================================================
const BankingDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [accounts, setAccounts] = useState<BankAccountRec[]>([]);
  const [cheques, setCheques] = useState<ChequeRec[]>([]);
  const [fds, setFds] = useState<FixedDepositRec[]>([]);
  const [cards, setCards] = useState<CreditCardRec[]>([]);
  const [mandates, setMandates] = useState<StandingInstrRec[]>([]);
  const [audit, setAudit] = useState<B15AuditEntry[]>([]);

  useEffect(() => {
    dbGetAll<BankAccountRec | ChequeRec | FixedDepositRec | CreditCardRec | StandingInstrRec>('finance').then((all) => {
      setAccounts(all.filter((x): x is BankAccountRec => x.kind === 'b15_bank_acct'));
      setCheques(all.filter((x): x is ChequeRec => x.kind === 'b15_bank_cheque'));
      setFds(all.filter((x): x is FixedDepositRec => x.kind === 'b15_bank_fd'));
      setCards(all.filter((x): x is CreditCardRec => x.kind === 'b15_bank_cc'));
      setMandates(all.filter((x): x is StandingInstrRec => x.kind === 'b15_bank_si' || x.kind === 'b15_bank_dd'));
    });
    listB15Audit('finance', 'banking').then(setAudit);
  }, []);

  const totalCash = accounts.reduce((s, a) => s.plus(a.currentBalance), new Decimal(0)).toFixed(2);
  const uncleared = cheques.filter((c) => c.status === 'Issued').length;
  const maturingFds = fds.filter((f) => daysBetweenYmd(todayYmd(), f.maturityDate) <= 30).length;
  const cardDue = cards.filter((c) => c.status !== 'Paid').reduce((s, c) => s.plus(c.balance), new Decimal(0)).toFixed(2);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <B15PrivacyPinGate configKey="b15_bank_pin_cfg" label="Banking Operations Hub" notice={BANKING_DISCLAIMER}>
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Tracked Accounts Total</div><div className="text-lg font-bold text-emerald-600">{totalCash}</div></div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Uncleared Cheques</div><div className="text-lg font-bold text-amber-600">{uncleared}</div></div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">FDs Maturing ≤ 30d</div><div className="text-lg font-bold text-blue-600">{maturingFds}</div></div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Unpaid Card Balances</div><div className="text-lg font-bold text-rose-600">{cardDue}</div></div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-center gap-2">
            <span className="font-bold flex items-center gap-1.5"><Landmark className="w-4 h-4 text-blue-600" /> Active Mandates: {mandates.filter((m) => m.status === 'Active').length} · Masked JSON Backup</span>
            <button type="button" onClick={() => downloadText(JSON.stringify({exportedAt: new Date().toISOString(), accounts: accounts.map((a) => ({...a, maskedOrRawId: maskIdentifier(a.maskedOrRawId)})), fds, cards: cards.map((c) => ({...c, last4: c.last4})), mandates}, null, 2), 'banking-admin-backup.json', 'application/json')} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Export Backup</button>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <h4 className="font-bold">Audit History ({audit.length})</h4>
            {audit.length === 0 ? <p className="text-slate-500">No banking changes logged yet.</p> : audit.slice(0, 8).map((a) => (
              <div key={a.id} className="font-mono text-[11px] text-slate-500">[{a.timestamp.slice(0, 16)}] {a.action.toUpperCase()} · {a.summary}</div>
            ))}
          </div>
        </div>
      </B15PrivacyPinGate>
    </ToolShell>
  );
};

export function renderBatch15BankingPartB(props: ToolComponentProps): React.ReactNode {
  switch (props.tool.componentKey) {
    case 'b15-1439': return <InterestCreditTool {...props} />;
    case 'b15-1440': return <FixedDepositRegisterTool {...props} />;
    case 'b15-1441': return <RecurringDepositRegisterTool {...props} />;
    case 'b15-1442': return <LoanAccountRegisterTool {...props} />;
    case 'b15-1443': return <LoanReconciliationTool {...props} />;
    case 'b15-1444': return <CreditCardSuiteTool {...props} tab="statements" />;
    case 'b15-1445': return <CreditCardSuiteTool {...props} tab="payoff" />;
    case 'b15-1446': return <CreditCardSuiteTool {...props} tab="utilisation" />;
    case 'b15-1447': return <ReconReportTool {...props} />;
    case 'b15-1448': return <MultiCurrencyRegisterTool {...props} />;
    case 'b15-1449': return <FinancialDocumentVaultTool {...props} />;
    case 'b15-1450': return <BankingDashboardTool {...props} />;
    default: return null;
  }
}
