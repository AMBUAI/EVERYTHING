import React, {useEffect, useMemo, useState} from 'react';
import {AlertCircle, Calendar, CheckCircle2, Download, Plus, Search, Trash2, Upload} from 'lucide-react';
import Decimal from 'decimal.js';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {buildCsv, buildIcsEvent, createSharedReminderB14, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {B15Notice, B15PrivacyPinGate, maskIdentifier, recordB15Audit} from '../../utils/batch15Shared';
import {
  convertAmountToWords,
  matchCategoryByRules,
  parseBankStatementCsv,
  reconcileStatements,
  type CategorisationRule,
  type ParsedStatementRow,
} from './batch15BankingEngines';

// ============================================================================
// Shared Banking Record Types (IndexedDB store: 'finance')
// ============================================================================
export interface BankAccountRec {
  id: string;
  kind: 'b15_bank_acct';
  institution: string;
  accountName: string;
  maskedOrRawId: string;
  accountType: 'Checking' | 'Savings' | 'Business' | 'Term Deposit' | 'Multi-Currency' | 'Other';
  currency: string;
  openingBalance: number;
  currentBalance: number;
  fxRateToBase?: number;
  fxUpdatedAt?: string;
}

export interface BankTxRec {
  id: string;
  kind: 'b15_bank_tx';
  accountId: string;
  date: string;
  type: 'Credit' | 'Debit';
  amount: number;
  description: string;
  category: string;
  reference: string;
  source: 'Manual' | 'Statement CSV';
}

export interface BankStmtItemRec {
  id: string;
  kind: 'b15_bank_stmt';
  accountId: string;
  date: string;
  type: 'Credit' | 'Debit';
  amount: number;
  description: string;
  reference: string;
}

export interface BankTransferRec {
  id: string;
  kind: 'b15_bank_xfer';
  fromAccountId: string;
  toAccountId: string;
  date: string;
  amount: number;
  fee: number;
  reference: string;
  notes: string;
}

export interface StandingInstrRec {
  id: string;
  kind: 'b15_bank_si' | 'b15_bank_dd';
  accountId: string;
  payeeOrMerchant: string;
  mandateRef: string;
  amount: number;
  frequency: 'Weekly' | 'Monthly' | 'Quarterly' | 'Annual';
  nextDueDate: string;
  status: 'Active' | 'Paused' | 'Cancelled';
  notes: string;
}

export interface ChequeRec {
  id: string;
  kind: 'b15_bank_cheque';
  direction: 'Issued' | 'Received';
  chequeNo: string;
  accountId: string;
  party: string;
  issueDate: string;
  clearDate: string;
  amount: number;
  status: 'Issued' | 'Cleared' | 'Bounced' | 'Cancelled';
}

export interface BankFeeRec {
  id: string;
  kind: 'b15_bank_fee';
  accountId: string;
  date: string;
  feeType: 'Maintenance' | 'Wire / Transfer' | 'ATM' | 'FX Markup' | 'Overdraft' | 'Other';
  amount: number;
  notes: string;
}

export const BANKING_DISCLAIMER =
  'Offline local administration only. This app never connects to live bank accounts, never requests banking passwords/PINs/OTPs/CVVs, and cannot execute real transfers or cancel mandates.';

// ============================================================================
// #1426 Bank Account Register
// ============================================================================
const BankAccountRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [accounts, setAccounts] = useState<BankAccountRec[]>([]);
  const [revealIds, setRevealIds] = useState(false);
  const [institution, setInstitution] = useState('');
  const [accountName, setAccountName] = useState('');
  const [acctNum, setAcctNum] = useState('');
  const [accountType, setAccountType] = useState<BankAccountRec['accountType']>('Checking');
  const [currency, setCurrency] = useState('USD');
  const [balance, setBalance] = useState('5000');

  const reload = async () => {
    const all = await dbGetAll<BankAccountRec>('finance');
    setAccounts(all.filter((x) => x.kind === 'b15_bank_acct'));
  };
  useEffect(() => { void reload(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <B15PrivacyPinGate configKey="b15_bank_pin_cfg" label="Bank Account Register" notice={BANKING_DISCLAIMER}>
        <div className="space-y-4 text-xs">
          <B15Notice text="Privacy Rule: Enter only a nickname or last 4 digits of an account number. Never store internet banking logins, PINs, or CVVs." />
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-sm">Add Local Account Record</h3>
              <button type="button" onClick={() => setRevealIds((v) => !v)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">{revealIds ? 'Mask Account IDs' : 'Reveal Account IDs'}</button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
              <label>Bank / Institution *<input value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="Metro Bank" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <label>Account Label *<input value={accountName} onChange={(e) => setAccountName(e.target.value)} placeholder="Operating Checking" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <label>Last 4 Digits / Ref<input value={acctNum} onChange={(e) => setAcctNum(e.target.value)} placeholder="4821" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Type<select value={accountType} onChange={(e) => setAccountType(e.target.value as BankAccountRec['accountType'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{(['Checking', 'Savings', 'Business', 'Term Deposit', 'Multi-Currency', 'Other'] as const).map((t) => <option key={t} value={t}>{t}</option>)}</select></label>
              <label>Balance ({currency})<input type="number" step="0.01" value={balance} onChange={(e) => setBalance(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <button type="button" onClick={async () => {
                if (!institution.trim() || !accountName.trim()) { showToast('Enter bank and account label.', 'error'); return; }
                const bal = Number(balance) || 0;
                const rec: BankAccountRec = {id: makeB14Id('bacct'), kind: 'b15_bank_acct', institution: institution.trim(), accountName: accountName.trim(), maskedOrRawId: acctNum.trim() || '0000', accountType, currency: currency.toUpperCase() || 'USD', openingBalance: bal, currentBalance: bal};
                await dbPut('finance', rec);
                await recordB15Audit({store: 'finance', domain: 'banking', toolId: tool.id, action: 'create', summary: `Added account ${rec.accountName} (${maskIdentifier(rec.maskedOrRawId)})`});
                setInstitution(''); setAccountName(''); setAcctNum('');
                await reload();
              }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center justify-center gap-1"><Plus className="w-3.5 h-3.5" /> Add</button>
            </div>
            <div className="flex gap-2 items-center">
              <label>Currency: <input value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} className="w-20 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono uppercase" /></label>
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            {accounts.length === 0 ? <p className="p-4 text-slate-500">No accounts saved yet.</p> : accounts.map((a) => (
              <div key={a.id} className="p-3 flex justify-between items-center gap-2">
                <div>
                  <div className="font-bold">{a.accountName} <span className="font-mono text-slate-400">({revealIds ? a.maskedOrRawId : maskIdentifier(a.maskedOrRawId)})</span></div>
                  <div className="text-slate-500">{a.institution} · {a.accountType} · {a.currency}</div>
                </div>
                <div className="flex items-center gap-3 font-mono">
                  <strong>{a.currency} {a.currentBalance.toFixed(2)}</strong>
                  <button type="button" onClick={async () => { await dbDelete('finance', a.id); await recordB15Audit({store: 'finance', domain: 'banking', toolId: tool.id, action: 'delete', summary: `Deleted account ${a.accountName}`}); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </B15PrivacyPinGate>
    </ToolShell>
  );
};

// ============================================================================
// #1427 Bank Transaction Register
// ============================================================================
const BankTransactionRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [accounts, setAccounts] = useState<BankAccountRec[]>([]);
  const [txns, setTxns] = useState<BankTxRec[]>([]);
  const [accountId, setAccountId] = useState('');
  const [date, setDate] = useState(todayYmd());
  const [type, setType] = useState<'Credit' | 'Debit'>('Debit');
  const [amount, setAmount] = useState('120');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Operations');
  const [reference, setReference] = useState('');

  const reload = async () => {
    const all = await dbGetAll<BankAccountRec | BankTxRec>('finance');
    const a = all.filter((x): x is BankAccountRec => x.kind === 'b15_bank_acct');
    setAccounts(a);
    if (!accountId && a[0]) setAccountId(a[0].id);
    setTxns(all.filter((x): x is BankTxRec => x.kind === 'b15_bank_tx').sort((x, y) => y.date.localeCompare(x.date)));
  };
  useEffect(() => { void reload(); }, []);

  const netCash = txns.filter((t) => !accountId || t.accountId === accountId).reduce((s, t) => (t.type === 'Credit' ? s.plus(t.amount) : s.minus(t.amount)), new Decimal(0));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
            <label>Account<select value={accountId} onChange={(e) => setAccountId(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="">All / Unassigned</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.accountName} ({maskIdentifier(a.maskedOrRawId)})</option>)}</select></label>
            <label>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Type<select value={type} onChange={(e) => setType(e.target.value as 'Credit' | 'Debit')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="Debit">Debit (-)</option><option value="Credit">Credit (+)</option></select></label>
            <label>Amount<input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Category<input value={category} onChange={(e) => setCategory(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <button type="button" onClick={async () => {
              if (!description.trim()) return;
              const rec: BankTxRec = {id: makeB14Id('btx'), kind: 'b15_bank_tx', accountId, date, type, amount: Math.abs(Number(amount) || 0), description: description.trim(), category: category.trim() || 'Uncategorised', reference: reference.trim(), source: 'Manual'};
              await dbPut('finance', rec);
              await recordB15Audit({store: 'finance', domain: 'banking', toolId: tool.id, action: 'create', summary: `${rec.type} ${rec.amount.toFixed(2)} - ${rec.description}`});
              setDescription(''); setReference('');
              await reload();
            }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Entry</button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Merchant / Payee / Description *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Reference / Cheque # (optional)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div className="font-mono text-slate-500">Filtered Ledger Net Flow: <strong className={netCash.gte(0) ? 'text-emerald-600' : 'text-rose-600'}>{netCash.toFixed(2)}</strong> · Entries: {txns.length}</div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {txns.filter((t) => !accountId || t.accountId === accountId).map((t) => (
            <div key={t.id} className="p-3 flex justify-between items-center gap-2">
              <div><span className="font-mono text-slate-400 mr-2">{t.date}</span><strong>{t.description}</strong> · <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{t.category}</span> {t.reference && `· Ref: ${t.reference}`}</div>
              <div className="flex items-center gap-3 font-mono">
                <strong className={t.type === 'Credit' ? 'text-emerald-600' : 'text-rose-600'}>{t.type === 'Credit' ? '+' : '-'}{t.amount.toFixed(2)}</strong>
                <button type="button" onClick={async () => { await dbDelete('finance', t.id); await recordB15Audit({store: 'finance', domain: 'banking', toolId: tool.id, action: 'delete', summary: `Deleted tx ${t.description} (${t.amount})`}); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1428 Bank Statement Importer
// ============================================================================
const BankStatementImporterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [csvText, setCsvText] = useState('Date,Description,Debit,Credit,Reference\n2026-11-28,Office Supplies Ltd,145.50,,POS-8821\n2026-11-29,Client Invoice Payment,,2400.00,WIRE-410\n2026-11-30,Monthly Account Fee,15.00,,FEE-NOV');
  const [dateCol, setDateCol] = useState('0');
  const [descCol, setDescCol] = useState('1');
  const [debitCol, setDebitCol] = useState('2');
  const [creditCol, setCreditCol] = useState('3');
  const [refCol, setRefCol] = useState('4');
  const [hasHeader, setHasHeader] = useState(true);
  const [accounts, setAccounts] = useState<BankAccountRec[]>([]);
  const [accountId, setAccountId] = useState('');
  const [existingSigs, setExistingSigs] = useState<Set<string>>(new Set());

  const reloadExisting = async () => {
    const all = await dbGetAll<BankAccountRec | BankTxRec>('finance');
    const accts = all.filter((x): x is BankAccountRec => x.kind === 'b15_bank_acct');
    setAccounts(accts);
    if (!accountId && accts[0]) setAccountId(accts[0].id);
    const sigs = new Set<string>();
    all.filter((x): x is BankTxRec => x.kind === 'b15_bank_tx').forEach((t) => {
      sigs.add(`${t.date}|${t.type}|${t.amount.toFixed(2)}|${t.description.toLowerCase()}`);
    });
    setExistingSigs(sigs);
  };
  useEffect(() => { void reloadExisting(); }, []);

  const parsed = useMemo(() => parseBankStatementCsv(csvText, {
    dateCol: Number(dateCol) || 0,
    descCol: Number(descCol) || 1,
    debitCol: Number(debitCol),
    creditCol: Number(creditCol),
    refCol: Number(refCol),
    hasHeader,
  }, existingSigs), [csvText, dateCol, descCol, debitCol, creditCol, refCol, hasHeader, existingSigs]);

  const importTarget = async (target: 'statement_only' | 'ledger') => {
    const valid = parsed.rows.filter((r) => !r.duplicate);
    if (!valid.length) { showToast('No non-duplicate rows to import.', 'error'); return; }
    for (const r of valid) {
      if (target === 'statement_only') {
        const st: BankStmtItemRec = {id: makeB14Id('bstm'), kind: 'b15_bank_stmt', accountId, date: r.dateYmd, type: r.type, amount: r.amount, description: r.description, reference: r.reference};
        await dbPut('finance', st);
      } else {
        const tx: BankTxRec = {id: makeB14Id('btx'), kind: 'b15_bank_tx', accountId, date: r.dateYmd, type: r.type, amount: r.amount, description: r.description, category: 'Imported', reference: r.reference, source: 'Statement CSV'};
        await dbPut('finance', tx);
      }
    }
    await recordB15Audit({store: 'finance', domain: 'banking', toolId: tool.id, action: 'import', summary: `Imported ${valid.length} rows into ${target}`});
    showToast(`Imported ${valid.length} non-duplicate statement row(s).`, 'success');
    await reloadExisting();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice text="CSV files are parsed strictly offline in your browser. Preview duplicates and mapped columns before importing to your ledger (#1427) or reconciliation queue (#1429)." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Load CSV File
              <input type="file" accept=".csv,.txt" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCsvText(await f.text()); }} />
            </label>
            <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="">Target Account</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.accountName}</option>)}</select>
          </div>
          <textarea rows={4} value={csvText} onChange={(e) => setCsvText(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 items-center">
            <label>Date Col #<input type="number" min={0} value={dateCol} onChange={(e) => setDateCol(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Desc Col #<input type="number" min={0} value={descCol} onChange={(e) => setDescCol(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Debit Col #<input type="number" min={-1} value={debitCol} onChange={(e) => setDebitCol(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Credit Col #<input type="number" min={-1} value={creditCol} onChange={(e) => setCreditCol(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Ref Col #<input type="number" min={-1} value={refCol} onChange={(e) => setRefCol(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="flex items-center gap-1.5 pt-4"><input type="checkbox" checked={hasHeader} onChange={(e) => setHasHeader(e.target.checked)} /> Header Row</label>
          </div>
          {parsed.errors.length > 0 && <div className="p-2 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700">{parsed.errors.join(' | ')}</div>}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => importTarget('statement_only')} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Import to Reconciliation Queue (#1429)</button>
            <button type="button" onClick={() => importTarget('ledger')} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">Import Directly to Ledger (#1427)</button>
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {parsed.rows.map((r: ParsedStatementRow) => (
            <div key={r.rowNum} className="p-2.5 flex justify-between items-center font-mono">
              <span>{r.dateYmd} · {r.description} {r.duplicate && <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 ml-1">DUPLICATE</span>}</span>
              <strong className={r.type === 'Credit' ? 'text-emerald-600' : 'text-rose-600'}>{r.type === 'Credit' ? '+' : '-'}{r.amount.toFixed(2)}</strong>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1429 Bank Statement Reconciliation Workspace
// ============================================================================
const StatementReconciliationTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [statements, setStatements] = useState<BankStmtItemRec[]>([]);
  const [ledger, setLedger] = useState<BankTxRec[]>([]);
  const [toleranceDays, setToleranceDays] = useState('3');

  useEffect(() => {
    dbGetAll<BankStmtItemRec | BankTxRec>('finance').then((all) => {
      setStatements(all.filter((x): x is BankStmtItemRec => x.kind === 'b15_bank_stmt'));
      setLedger(all.filter((x): x is BankTxRec => x.kind === 'b15_bank_tx'));
    });
  }, []);

  const result = useMemo(() => reconcileStatements(statements, ledger, Math.max(0, Number(toleranceDays) || 3)), [statements, ledger, toleranceDays]);
  const stmtMap = new Map(statements.map((s) => [s.id, s]));
  const ledgerMap = new Map(ledger.map((l) => [l.id, l]));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice text="Non-destructive matching workspace: compares imported statement rows (#1428) against saved transactions (#1427) without altering or deleting either source record." />
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div className="font-mono">Matched: <strong className="text-emerald-600">{result.pairs.filter((p) => p.status === 'Matched').length}</strong> · Unmatched Statement: <strong className="text-amber-600">{result.pairs.filter((p) => p.status !== 'Matched').length}</strong> · Unmatched Ledger: <strong>{result.unmatchedLedgerIds.length}</strong></div>
          <label className="flex items-center gap-2">Date Tolerance (days): <input type="number" min={0} max={30} value={toleranceDays} onChange={(e) => setToleranceDays(e.target.value)} className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {result.pairs.length === 0 ? <p className="p-4 text-slate-500">Import statement rows in #1428 Bank Statement Importer to reconcile against ledger records.</p> : result.pairs.map((p) => {
            const s = stmtMap.get(p.statementId);
            const l = p.ledgerId ? ledgerMap.get(p.ledgerId) : undefined;
            if (!s) return null;
            return (
              <div key={p.statementId} className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div><span className="font-mono text-slate-400 mr-2">{s.date}</span><strong>{s.description}</strong> · <span className="font-mono">{s.type} {s.amount.toFixed(2)}</span></div>
                <div className="flex items-center justify-end gap-2 font-mono">
                  {l ? <span className="text-emerald-600 inline-flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Matched: {l.date} {l.description} (±{p.dayDiff}d)</span> : <span className="text-amber-600 inline-flex items-center gap-1"><AlertCircle className="w-3.5 h-3.5" /> Unmatched on ledger</span>}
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
// #1430 Bank Transaction Categoriser
// ============================================================================
interface StoredCatRule extends CategorisationRule { kind: 'b15_bank_rule'; }
const TransactionCategoriserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [rules, setRules] = useState<StoredCatRule[]>([]);
  const [txns, setTxns] = useState<BankTxRec[]>([]);
  const [keyword, setKeyword] = useState('');
  const [txType, setTxType] = useState<StoredCatRule['txType']>('Debit');
  const [category, setCategory] = useState('Utilities');

  const reload = async () => {
    const all = await dbGetAll<StoredCatRule | BankTxRec>('finance');
    setRules(all.filter((x): x is StoredCatRule => x.kind === 'b15_bank_rule'));
    setTxns(all.filter((x): x is BankTxRec => x.kind === 'b15_bank_tx'));
  };
  useEffect(() => { void reload(); }, []);

  const previewCount = txns.filter((t) => matchCategoryByRules(t.description, t.type, rules) !== null).length;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="Merchant / Keyword contains..." className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={txType} onChange={(e) => setTxType(e.target.value as StoredCatRule['txType'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="Any">Any Type</option><option value="Debit">Debit Only</option><option value="Credit">Credit Only</option></select>
            <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Assign Category" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => { if (!keyword.trim() || !category.trim()) return; await dbPut('finance', {id: makeB14Id('rul'), kind: 'b15_bank_rule', keyword: keyword.trim(), txType, category: category.trim()}); setKeyword(''); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Rule</button>
          </div>
          <div className="flex flex-wrap justify-between items-center pt-2">
            <span className="font-mono text-slate-500">Rules match <strong>{previewCount}</strong> of {txns.length} saved transactions</span>
            <button type="button" onClick={async () => {
              let updated = 0;
              for (const t of txns) {
                const cat = matchCategoryByRules(t.description, t.type, rules);
                if (cat && cat !== t.category) {
                  await dbPut('finance', {...t, category: cat});
                  updated++;
                }
              }
              showToast(`Updated ${updated} transaction category tags.`, 'success');
              await reload();
            }} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold">Apply Rules to Saved Transactions</button>
          </div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {rules.map((r) => (
            <div key={r.id} className="p-3 flex justify-between items-center">
              <div>If <strong>"{r.keyword}"</strong> ({r.txType}) → Category: <strong>{r.category}</strong></div>
              <button type="button" onClick={async () => { await dbDelete('finance', r.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1431 Bank Transaction Search
// ============================================================================
const TransactionSearchTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [txns, setTxns] = useState<BankTxRec[]>([]);
  const [query, setQuery] = useState('');
  const [minAmt, setMinAmt] = useState('');
  const [maxAmt, setMaxAmt] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [typeFilter, setTypeFilter] = useState<'All' | 'Credit' | 'Debit'>('All');

  useEffect(() => {
    dbGetAll<BankTxRec>('finance').then((all) => setTxns(all.filter((x) => x.kind === 'b15_bank_tx').sort((a, b) => b.date.localeCompare(a.date))));
  }, []);

  const matches = useMemo(() => txns.filter((t) => {
    if (typeFilter !== 'All' && t.type !== typeFilter) return false;
    if (fromDate && t.date < fromDate) return false;
    if (toDate && t.date > toDate) return false;
    if (minAmt && t.amount < Number(minAmt)) return false;
    if (maxAmt && t.amount > Number(maxAmt)) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      if (![t.description, t.category, t.reference].some((s) => s.toLowerCase().includes(q))) return false;
    }
    return true;
  }), [txns, query, minAmt, maxAmt, fromDate, toDate, typeFilter]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label className="col-span-2">Keyword<div className="relative mt-1"><Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Description, category, ref..." className="w-full h-9 pl-8 pr-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div></label>
          <label>From<input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>To<input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Min / Max Amt<div className="flex gap-1 mt-1"><input type="number" placeholder="Min" value={minAmt} onChange={(e) => setMinAmt(e.target.value)} className="w-1/2 h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" placeholder="Max" value={maxAmt} onChange={(e) => setMaxAmt(e.target.value)} className="w-1/2 h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
          <div className="flex gap-1">
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as 'All' | 'Credit' | 'Debit')} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="All">All</option><option value="Credit">Credit</option><option value="Debit">Debit</option></select>
            <button type="button" onClick={() => downloadText(buildCsv(['Date', 'Type', 'Amount', 'Category', 'Description', 'Reference'], matches.map((m) => [m.date, m.type, m.amount, m.category, m.description, m.reference])), 'bank-search-results.csv', 'text/csv')} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700"><Download className="w-4 h-4" /></button>
          </div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {matches.map((m) => (
            <div key={m.id} className="p-3 flex justify-between font-mono">
              <span>{m.date} · {m.description} ({m.category})</span>
              <strong className={m.type === 'Credit' ? 'text-emerald-600' : 'text-rose-600'}>{m.type === 'Credit' ? '+' : '-'}{m.amount.toFixed(2)}</strong>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1432 Bank Balance History Tracker (SVG Trend)
// ============================================================================
interface BalanceSnapRec { id: string; kind: 'b15_bank_snap'; accountId: string; date: string; balance: number; }
const BalanceHistoryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [accounts, setAccounts] = useState<BankAccountRec[]>([]);
  const [snaps, setSnaps] = useState<BalanceSnapRec[]>([]);
  const [accountId, setAccountId] = useState('');
  const [date, setDate] = useState(todayYmd());
  const [balance, setBalance] = useState('5250');

  const reload = async () => {
    const all = await dbGetAll<BankAccountRec | BalanceSnapRec>('finance');
    const a = all.filter((x): x is BankAccountRec => x.kind === 'b15_bank_acct');
    setAccounts(a);
    if (!accountId && a[0]) setAccountId(a[0].id);
    setSnaps(all.filter((x): x is BalanceSnapRec => x.kind === 'b15_bank_snap').sort((x, y) => x.date.localeCompare(y.date)));
  };
  useEffect(() => { void reload(); }, []);

  const visible = snaps.filter((s) => !accountId || s.accountId === accountId);
  const maxBal = Math.max(1, ...visible.map((v) => v.balance));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
          <label>Account<select value={accountId} onChange={(e) => setAccountId(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="">All Accounts</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.accountName}</option>)}</select></label>
          <label>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Closing Balance<input type="number" step="0.01" value={balance} onChange={(e) => setBalance(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={async () => { await dbPut('finance', {id: makeB14Id('bsnp'), kind: 'b15_bank_snap', accountId, date, balance: Number(balance) || 0}); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Record Snapshot</button>
        </div>

        {visible.length >= 2 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <svg viewBox="0 0 560 150" className="w-full h-36">
              <polyline
                fill="none"
                stroke="#2563eb"
                strokeWidth="2.5"
                points={visible.map((v, i) => `${20 + (i * 520) / Math.max(1, visible.length - 1)},${130 - (Math.max(0, v.balance) / maxBal) * 110}`).join(' ')}
              />
              {visible.map((v, i) => (
                <circle key={v.id} cx={20 + (i * 520) / Math.max(1, visible.length - 1)} cy={130 - (Math.max(0, v.balance) / maxBal) * 110} r={4} fill="#1d4ed8" />
              ))}
            </svg>
          </div>
        )}
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {visible.map((v) => (
            <div key={v.id} className="p-3 flex justify-between font-mono">
              <span>{v.date} · {v.balance.toFixed(2)}</span>
              <button type="button" onClick={async () => { await dbDelete('finance', v.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1433 Account Transfer Register
// ============================================================================
const AccountTransferTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [accounts, setAccounts] = useState<BankAccountRec[]>([]);
  const [transfers, setTransfers] = useState<BankTransferRec[]>([]);
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [date, setDate] = useState(todayYmd());
  const [amount, setAmount] = useState('1000');
  const [fee, setFee] = useState('0');
  const [reference, setReference] = useState('');

  const reload = async () => {
    const all = await dbGetAll<BankAccountRec | BankTransferRec>('finance');
    const a = all.filter((x): x is BankAccountRec => x.kind === 'b15_bank_acct');
    setAccounts(a);
    if (!fromId && a[0]) setFromId(a[0].id);
    if (!toId && a[1]) setToId(a[1].id);
    setTransfers(all.filter((x): x is BankTransferRec => x.kind === 'b15_bank_xfer').sort((x, y) => y.date.localeCompare(x.date)));
  };
  useEffect(() => { void reload(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice text="Manual inter-account transfer log only — does not initiate bank wires, ACH transfers, or real-time settlement." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>From Account<select value={fromId} onChange={(e) => setFromId(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="">Source</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.accountName}</option>)}</select></label>
          <label>To Account<select value={toId} onChange={(e) => setToId(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="">Destination</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.accountName}</option>)}</select></label>
          <label>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Amount<input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Transfer Fee<input type="number" step="0.01" value={fee} onChange={(e) => setFee(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={async () => { await dbPut('finance', {id: makeB14Id('xfr'), kind: 'b15_bank_xfer', fromAccountId: fromId, toAccountId: toId, date, amount: Math.max(0, Number(amount) || 0), fee: Math.max(0, Number(fee) || 0), reference: reference.trim() || `XFR-${Date.now().toString().slice(-4)}`, notes: ''}); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Log Transfer</button>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {transfers.map((tr) => {
            const fromN = accounts.find((a) => a.id === tr.fromAccountId)?.accountName || 'External/Source';
            const toN = accounts.find((a) => a.id === tr.toAccountId)?.accountName || 'External/Dest';
            return (
              <div key={tr.id} className="p-3 flex justify-between font-mono">
                <span>{tr.date} · <strong>{fromN} → {toN}</strong> · {tr.amount.toFixed(2)} (Fee: {tr.fee.toFixed(2)}) · {tr.reference}</span>
                <button type="button" onClick={async () => { await dbDelete('finance', tr.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1434 Standing Instruction Register & #1435 Direct Debit Register
// ============================================================================
const RecurringBankMandateTool: React.FC<ToolComponentProps & {mode: 'si' | 'dd'}> = ({tool, onBack, onSelectSuite, mode}) => {
  const {showToast} = useApp();
  const kind = mode === 'si' ? 'b15_bank_si' : 'b15_bank_dd';
  const [rows, setRows] = useState<StandingInstrRec[]>([]);
  const [payee, setPayee] = useState('');
  const [mandateRef, setMandateRef] = useState('');
  const [amount, setAmount] = useState('250');
  const [frequency, setFrequency] = useState<StandingInstrRec['frequency']>('Monthly');
  const [nextDueDate, setNextDueDate] = useState(todayYmd());

  const reload = async () => {
    const all = await dbGetAll<StandingInstrRec>('finance');
    setRows(all.filter((x) => x.kind === kind).sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate)));
  };
  useEffect(() => { void reload(); }, [kind]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice text={mode === 'si' ? 'Tracks recurring standing instructions locally. Does not execute automated bank payments.' : 'Tracks merchant direct debit mandates locally. Mandate cancellation must be done directly with your bank/merchant.'} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>{mode === 'si' ? 'Payee *' : 'Merchant *'}<input value={payee} onChange={(e) => setPayee(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Mandate / Ref #<input value={mandateRef} onChange={(e) => setMandateRef(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Amount / Cap<input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Cycle<select value={frequency} onChange={(e) => setFrequency(e.target.value as StandingInstrRec['frequency'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{(['Weekly', 'Monthly', 'Quarterly', 'Annual'] as const).map((f) => <option key={f} value={f}>{f}</option>)}</select></label>
          <label>Next Date<input type="date" value={nextDueDate} onChange={(e) => setNextDueDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={async () => { if (!payee.trim()) return; await dbPut('finance', {id: makeB14Id(mode), kind, accountId: '', payeeOrMerchant: payee.trim(), mandateRef: mandateRef.trim(), amount: Math.max(0, Number(amount) || 0), frequency, nextDueDate, status: 'Active', notes: ''}); setPayee(''); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Record</button>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {rows.map((r) => (
            <div key={r.id} className="p-3 flex flex-wrap justify-between items-center gap-2">
              <div><strong>{r.payeeOrMerchant}</strong> ({r.frequency}) · <span className="font-mono">{r.amount.toFixed(2)}</span> · Next: {r.nextDueDate} · <strong>{r.status}</strong></div>
              <div className="flex gap-2">
                <button type="button" onClick={async () => { await createSharedReminderB14({title: `${mode === 'si' ? 'Standing Instruction' : 'Direct Debit'}: ${r.payeeOrMerchant}`, description: `${r.amount.toFixed(2)} (${r.frequency})`, date: r.nextDueDate}); showToast('Added in-app reminder.', 'success'); }} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Remind</button>
                <button type="button" onClick={() => downloadText(buildIcsEvent({title: `${r.payeeOrMerchant} (${mode.toUpperCase()})`, dateYmd: r.nextDueDate, description: `Amount ${r.amount}`}), `${mode}-${r.id}.ics`, 'text/calendar')} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700"><Calendar className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={async () => { await dbDelete('finance', r.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1436 Cheque Register
// ============================================================================
const ChequeRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [cheques, setCheques] = useState<ChequeRec[]>([]);
  const [direction, setDirection] = useState<ChequeRec['direction']>('Issued');
  const [chequeNo, setChequeNo] = useState('');
  const [party, setParty] = useState('');
  const [issueDate, setIssueDate] = useState(todayYmd());
  const [amount, setAmount] = useState('500');
  const [status, setStatus] = useState<ChequeRec['status']>('Issued');

  const reload = async () => {
    const all = await dbGetAll<ChequeRec>('finance');
    setCheques(all.filter((x) => x.kind === 'b15_bank_cheque').sort((a, b) => b.issueDate.localeCompare(a.issueDate)));
  };
  useEffect(() => { void reload(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>Direction<select value={direction} onChange={(e) => setDirection(e.target.value as ChequeRec['direction'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="Issued">Issued</option><option value="Received">Received</option></select></label>
          <label>Cheque # *<input value={chequeNo} onChange={(e) => setChequeNo(e.target.value)} placeholder="000412" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Payee / Drawer *<input value={party} onChange={(e) => setParty(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Date<input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Amount<input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={async () => { if (!chequeNo.trim() || !party.trim()) return; await dbPut('finance', {id: makeB14Id('chq'), kind: 'b15_bank_cheque', direction, chequeNo: chequeNo.trim(), accountId: '', party: party.trim(), issueDate, clearDate: '', amount: Math.max(0, Number(amount) || 0), status}); setChequeNo(''); setParty(''); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Log Cheque</button>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {cheques.map((c) => (
            <div key={c.id} className="p-3 flex flex-wrap justify-between items-center gap-2">
              <div><span className="font-mono font-bold mr-2">#{c.chequeNo}</span>({c.direction}) · {c.party} · {c.issueDate} · <span className="font-mono font-bold">{c.amount.toFixed(2)}</span></div>
              <div className="flex gap-2">
                <select value={c.status} onChange={async (e) => { await dbPut('finance', {...c, status: e.target.value as ChequeRec['status']}); await reload(); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{(['Issued', 'Cleared', 'Bounced', 'Cancelled'] as const).map((s) => <option key={s} value={s}>{s}</option>)}</select>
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
// #1437 Cheque Amount in Words Converter
// ============================================================================
const ChequeWordsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [amountStr, setAmountStr] = useState('125450.75');
  const [system, setSystem] = useState<'International' | 'Indian'>('International');
  const [preset, setPreset] = useState('USD');
  const [majorUnit, setMajorUnit] = useState('Dollars');
  const [minorUnit, setMinorUnit] = useState('Cents');
  const [appendOnly, setAppendOnly] = useState(true);

  const onPreset = (p: string) => {
    setPreset(p);
    if (p === 'USD') { setMajorUnit('Dollars'); setMinorUnit('Cents'); setSystem('International'); }
    if (p === 'INR') { setMajorUnit('Rupees'); setMinorUnit('Paise'); setSystem('Indian'); }
    if (p === 'GBP') { setMajorUnit('Pounds'); setMinorUnit('Pence'); setSystem('International'); }
    if (p === 'EUR') { setMajorUnit('Euros'); setMinorUnit('Cents'); setSystem('International'); }
  };

  const res = useMemo(() => convertAmountToWords({amountStr, majorUnit, minorUnit, numberingSystem: system, appendOnly}), [amountStr, majorUnit, minorUnit, system, appendOnly]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <label>Amount<input value={amountStr} onChange={(e) => setAmountStr(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Preset<select value={preset} onChange={(e) => onPreset(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="USD">USD ($)</option><option value="INR">INR (₹ Lakhs/Crores)</option><option value="GBP">GBP (£)</option><option value="EUR">EUR (€)</option><option value="CUSTOM">Custom</option></select></label>
            <label>Numbering<select value={system} onChange={(e) => setSystem(e.target.value as 'International' | 'Indian')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="International">International (Millions)</option><option value="Indian">Indian (Lakhs / Crores)</option></select></label>
            <label>Major Unit<input value={majorUnit} onChange={(e) => setMajorUnit(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Minor Unit<input value={minorUnit} onChange={(e) => setMinorUnit(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={appendOnly} onChange={(e) => setAppendOnly(e.target.checked)} /> Append "Only" at end</label>
          {!res.ok ? <div className="text-rose-600 font-semibold">{res.error}</div> : (
            <div className="p-4 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 space-y-2">
              <div className="text-[11px] uppercase tracking-wide text-slate-400">Cheque Writing Preview</div>
              <div className="text-base font-semibold leading-snug">{res.words}</div>
              <div className="font-mono text-sm text-slate-500">Numeric Box: <strong>{res.formattedNumeric}</strong></div>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1438 Bank Fee Analyser
// ============================================================================
const BankFeeAnalyserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [fees, setFees] = useState<BankFeeRec[]>([]);
  const [feeType, setFeeType] = useState<BankFeeRec['feeType']>('Maintenance');
  const [amount, setAmount] = useState('15');
  const [date, setDate] = useState(todayYmd());
  const [notes, setNotes] = useState('');

  const reload = async () => {
    const all = await dbGetAll<BankFeeRec>('finance');
    setFees(all.filter((x) => x.kind === 'b15_bank_fee').sort((a, b) => b.date.localeCompare(a.date)));
  };
  useEffect(() => { void reload(); }, []);

  const totalFees = fees.reduce((s, f) => s.plus(f.amount), new Decimal(0)).toFixed(2);
  const byType = useMemo(() => {
    const m = new Map<string, number>();
    fees.forEach((f) => m.set(f.feeType, (m.get(f.feeType) || 0) + f.amount));
    return Array.from(m.entries());
  }, [fees]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
          <label>Fee Type<select value={feeType} onChange={(e) => setFeeType(e.target.value as BankFeeRec['feeType'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{(['Maintenance', 'Wire / Transfer', 'ATM', 'FX Markup', 'Overdraft', 'Other'] as const).map((t) => <option key={t} value={t}>{t}</option>)}</select></label>
          <label>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Amount<input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={async () => { await dbPut('finance', {id: makeB14Id('bfee'), kind: 'b15_bank_fee', accountId: '', date, feeType, amount: Math.max(0, Number(amount) || 0), notes}); setNotes(''); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Fee</button>
        </div>
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono flex flex-wrap gap-4">
          <span>Total Bank Charges Logged: <strong className="text-rose-600">{totalFees}</strong></span>
          {byType.map(([k, v]) => <span key={k}>{k}: <strong>{v.toFixed(2)}</strong></span>)}
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {fees.map((f) => (
            <div key={f.id} className="p-3 flex justify-between font-mono">
              <span>{f.date} · {f.feeType} · {f.amount.toFixed(2)}</span>
              <button type="button" onClick={async () => { await dbDelete('finance', f.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch15BankingPartA(props: ToolComponentProps): React.ReactNode {
  switch (props.tool.componentKey) {
    case 'b15-1426': return <BankAccountRegisterTool {...props} />;
    case 'b15-1427': return <BankTransactionRegisterTool {...props} />;
    case 'b15-1428': return <BankStatementImporterTool {...props} />;
    case 'b15-1429': return <StatementReconciliationTool {...props} />;
    case 'b15-1430': return <TransactionCategoriserTool {...props} />;
    case 'b15-1431': return <TransactionSearchTool {...props} />;
    case 'b15-1432': return <BalanceHistoryTool {...props} />;
    case 'b15-1433': return <AccountTransferTool {...props} />;
    case 'b15-1434': return <RecurringBankMandateTool {...props} mode="si" />;
    case 'b15-1435': return <RecurringBankMandateTool {...props} mode="dd" />;
    case 'b15-1436': return <ChequeRegisterTool {...props} />;
    case 'b15-1437': return <ChequeWordsTool {...props} />;
    case 'b15-1438': return <BankFeeAnalyserTool {...props} />;
    default: return null;
  }
}
