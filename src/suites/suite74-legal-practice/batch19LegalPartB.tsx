import React, {useMemo, useState} from 'react';
import {buildCsv, createSharedReminderB14, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {GenericCrudRegister, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcLegalBillingSummary,
  canArchiveLegalMatter,
  computeTrustLedger,
  formatAuthorityCitation,
} from './batch19LegalEngines';

export function renderBatch19LegalPartB({tool, onOpenTool}: ToolComponentProps): React.ReactElement | null {
  const key = tool.componentKey;
  if (key === 'b19-1864') return <AuthorityCitationOrganiser />;
  if (key === 'b19-1865') return <CaseChronologyBuilder />;
  if (key === 'b19-1866') return <ClientCommunicationRegister />;
  if (key === 'b19-1867') return <ConsultationBillingWorksheet />;
  if (key === 'b19-1868') return <TrustAccountRecordOrganiser />;
  if (key === 'b19-1869') return <LegalInvoiceFeeNoteGenerator />;
  if (key === 'b19-1870') return <ExpenseDisbursementRegister />;
  if (key === 'b19-1871') return <LegalRetainerTracker />;
  if (key === 'b19-1872') return <MatterDeadlineTaskManager />;
  if (key === 'b19-1873') return <DocumentDisclosureRegister />;
  if (key === 'b19-1874') return <MatterClosureArchiveManager />;
  if (key === 'b19-1875') return <LegalPracticeDashboard onOpenTool={onOpenTool} />;
  return null;
}

function AuthorityCitationOrganiser() {
  const [style, setStyle] = useState<'OSCOLA-like' | 'Bluebook-like' | 'Plain Structured'>('OSCOLA-like');
  const [authorityType, setAuthorityType] = useState<'Case' | 'Statute' | 'Regulation'>('Case');
  const [title, setTitle] = useState('Cavendish Square Holding BV v Talal El Makdessi');
  const [year, setYear] = useState('2015');
  const [citationRef, setCitationRef] = useState('UKSC 67');
  const [pinpoint, setPinpoint] = useState('para 32');

  const formatted = formatAuthorityCitation({style, authorityType, title, year, citationRef, pinpoint});

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="Formats ONLY authorities and citation fields you manually enter. This tool never invents, predicts, or verifies legal citations."
        tone="amber"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="font-semibold">Citation Style</label>
          <select value={style} onChange={(e) => setStyle(e.target.value as 'OSCOLA-like' | 'Bluebook-like' | 'Plain Structured')} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="OSCOLA-like">OSCOLA-like</option>
            <option value="Bluebook-like">Bluebook-like</option>
            <option value="Plain Structured">Plain Structured</option>
          </select>
        </div>
        <div>
          <label className="font-semibold">Authority Category</label>
          <select value={authorityType} onChange={(e) => setAuthorityType(e.target.value as 'Case' | 'Statute' | 'Regulation')} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="Case">Case</option>
            <option value="Statute">Statute</option>
            <option value="Regulation">Regulation</option>
          </select>
        </div>
        <div><label className="font-semibold">Year</label><input value={year} onChange={(e) => setYear(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div className="sm:col-span-2"><label className="font-semibold">Case / Statute / Regulation Title</label><input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Reporter / Section Ref</label><input value={citationRef} onChange={(e) => setCitationRef(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div className="sm:col-span-3"><label className="font-semibold">Pinpoint / Paragraph / Subsection</label><input value={pinpoint} onChange={(e) => setPinpoint(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 font-serif text-sm">
        {formatted || 'Enter an authority title above to format its citation.'}
      </div>

      <GenericCrudRegister
        store="business"
        kind="b19_legal_citations"
        title="Saved Legal Authority Index"
        filenamePrefix="legal-citations"
        fields={[
          {key: 'matterRef', label: 'Matter Ref', placeholder: 'MAT-2026-104'},
          {key: 'authorityType', label: 'Type', type: 'select', options: ['Case', 'Statute', 'Regulation']},
          {key: 'title', label: 'Authority Title', required: true},
          {key: 'citation', label: 'Verified Citation & Pinpoint', required: true},
        ]}
      />
    </div>
  );
}

function CaseChronologyBuilder() {
  const {showToast} = useApp();
  const {items} = useLocalKindStore<{id: string; kind: string; eventDate: string; matterRef: string; eventDesc: string; sourceDocRef: string; parties: string}>('business', 'b19_legal_chronology');
  const sorted = useMemo(() => [...items].sort((a, b) => String(a.eventDate || '').localeCompare(String(b.eventDate || ''))), [items]);

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      'Case Chronology Timeline',
      'Chronologically ordered evidentiary & factual timeline (administrative preparation aid)',
      [
        {
          heading: 'Timeline Events',
          lines: sorted.map(
            (it) => `${it.eventDate} [${it.matterRef}] (${it.sourceDocRef || 'No doc ref'}): ${it.eventDesc} — Parties: ${it.parties || '—'}`
          ),
        },
      ]
    );
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), 'case-chronology.pdf');
    showToast('Chronology PDF exported.', 'success');
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button type="button" onClick={exportPdf} className="px-3 py-1.5 rounded bg-blue-600 text-white text-xs font-semibold">
          Export Sorted Chronology PDF ({sorted.length} events)
        </button>
      </div>
      <GenericCrudRegister
        store="business"
        kind="b19_legal_chronology"
        title="Legal Case Chronology Builder"
        filenamePrefix="case-chronology"
        fields={[
          {key: 'matterRef', label: 'Matter Ref', required: true, placeholder: 'MAT-2026-104'},
          {key: 'eventDate', label: 'Event Date', type: 'date', required: true, defaultValue: todayYmd()},
          {key: 'eventDesc', label: 'Event Description', required: true, placeholder: 'Written notice of delay served by email'},
          {key: 'sourceDocRef', label: 'Source Doc / Exhibit Ref', placeholder: 'EX-04 / Email p.12'},
          {key: 'parties', label: 'Parties Involved', placeholder: 'Client, Supplier'},
        ]}
      />
    </div>
  );
}

function ClientCommunicationRegister() {
  return (
    <B15PrivacyPinGate
      configKey="b19_legal_comm_pin"
      label="Legal Client Communication Register"
      notice="Protected locally with privacy PIN to safeguard privileged attorney-client communication records."
    >
      <GenericCrudRegister
        store="business"
        kind="b19_legal_comms"
        title="Legal Client Communication Register"
        filenamePrefix="client-communications"
        fields={[
          {key: 'matterRef', label: 'Matter Ref', required: true, placeholder: 'MAT-2026-104'},
          {key: 'commDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
          {key: 'channel', label: 'Channel', type: 'select', options: ['Phone Call', 'Email', 'In-Person Meeting', 'Video Conference', 'Written Letter']},
          {key: 'participants', label: 'Participants', required: true, placeholder: 'S. Nair, Client Director'},
          {key: 'summary', label: 'Summary / Advice Note', type: 'textarea', required: true},
          {key: 'followUpAction', label: 'Follow-Up Action', placeholder: 'Send draft pre-action letter by Friday'},
        ]}
      />
    </B15PrivacyPinGate>
  );
}

function ConsultationBillingWorksheet() {
  const [entries, setEntries] = useState([
    {desc: 'Partner case review & strategy conference', hours: 1.5, hourlyRate: 360},
    {desc: 'Associate legal research & chronology assembly', hours: 3.25, hourlyRate: 210},
  ]);
  const [desc, setDesc] = useState('');
  const [hrs, setHrs] = useState('1.0');
  const [rate, setRate] = useState('250');
  const [fixedFees, setFixedFees] = useState('500');
  const [expenses, setExpenses] = useState('120');
  const [taxPct, setTaxPct] = useState('20');

  const res = calcLegalBillingSummary({
    timeEntries: entries,
    fixedFees: Number(fixedFees || 0),
    billableExpenses: Number(expenses || 0),
    taxPercent: Number(taxPct || 0),
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Time entry activity" className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="number" step="0.25" value={hrs} onChange={(e) => setHrs(e.target.value)} placeholder="Hours" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="number" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="Hourly Rate" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={() => { if (!desc.trim()) return; setEntries((p) => [...p, {desc: desc.trim(), hours: Number(hrs || 0), hourlyRate: Number(rate || 0)}]); setDesc(''); }} className="h-8 rounded bg-blue-600 text-white font-semibold">Add Time Line</button>
        </div>
        {entries.map((e, i) => (
          <div key={`${e.desc}-${i}`} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
            <span>{e.desc} — {e.hours}h × {e.hourlyRate.toFixed(2)} = <strong>{(e.hours * e.hourlyRate).toFixed(2)}</strong></span>
            <button type="button" onClick={() => setEntries((p) => p.filter((_, idx) => idx !== i))} className="text-red-600">Remove</button>
          </div>
        ))}
        <div className="grid grid-cols-3 gap-2 pt-2">
          <label>Fixed Fees<input type="number" value={fixedFees} onChange={(e) => setFixedFees(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Billable Expenses<input type="number" value={expenses} onChange={(e) => setExpenses(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Tax / VAT %<input type="number" value={taxPct} onChange={(e) => setTaxPct(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Time Total</div><div className="text-xl font-bold">{res.timeFeeTotal.toFixed(2)}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Subtotal</div><div className="text-xl font-bold">{res.subtotal.toFixed(2)}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Tax</div><div className="text-xl font-bold">{res.taxAmount.toFixed(2)}</div></div>
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-blue-700 dark:text-blue-300">Grand Total</div><div className="text-xl font-bold">{res.grandTotal.toFixed(2)}</div></div>
      </div>
    </div>
  );
}

function TrustAccountRecordOrganiser() {
  const {items} = useLocalKindStore<{id: string; kind: string; txDate: string; matterRef: string; txType: 'Deposit' | 'Withdrawal'; amount: number}>('business', 'b19_legal_trust_ledger');
  const summary = useMemo(
    () =>
      computeTrustLedger(
        items.map((x) => ({
          id: x.id,
          date: String(x.txDate || ''),
          matterRef: String(x.matterRef || ''),
          txType: x.txType === 'Withdrawal' ? 'Withdrawal' : 'Deposit',
          amount: Number(x.amount || 0),
        }))
      ),
    [items]
  );

  return (
    <B15PrivacyPinGate
      configKey="b19_legal_trust_pin"
      label="Legal Trust Account Record Organiser"
      notice="Protected locally with privacy PIN. Trust recordkeeping aid ONLY."
    >
      <div className="space-y-4">
        <SuiteNotice
          text="TRUST ACCOUNTING CAVEAT: Administrative client-funds record organiser ONLY. Withdrawals causing a negative client ledger balance are blocked below, but this tool is NOT a certified statutory trust/IOLTA accounting system without jurisdiction validation."
          tone="amber"
        />
        <GenericCrudRegister
          store="business"
          kind="b19_legal_trust_ledger"
          title="Client Funds Trust Record Ledger"
          filenamePrefix="legal-trust-ledger"
          fields={[
            {key: 'txDate', label: 'Transaction Date', type: 'date', required: true, defaultValue: todayYmd()},
            {key: 'matterRef', label: 'Matter / Client Ref', required: true, placeholder: 'MAT-2026-104'},
            {key: 'txType', label: 'Type', type: 'select', options: ['Deposit', 'Withdrawal']},
            {key: 'amount', label: 'Amount', type: 'number', required: true, defaultValue: 1000},
            {key: 'txRef', label: 'Bank / Receipt Ref', required: true, placeholder: 'TR-DEP-001'},
            {key: 'purpose', label: 'Purpose / Authority Note', required: true, placeholder: 'Client retainer on account'},
          ]}
          validateBeforeSave={(draft, existing) => {
            const amt = Number(draft.amount || 0);
            if (amt <= 0) return 'Trust ledger amount must be greater than zero.';
            const simulated = [
              ...existing.map((e) => ({
                id: String(e.id),
                date: String(e.txDate || ''),
                matterRef: String(e.matterRef || ''),
                txType: (e.txType === 'Withdrawal' ? 'Withdrawal' : 'Deposit') as 'Deposit' | 'Withdrawal',
                amount: Number(e.amount || 0),
              })),
              {
                id: 'candidate',
                date: String(draft.txDate || todayYmd()),
                matterRef: String(draft.matterRef || ''),
                txType: (draft.txType === 'Withdrawal' ? 'Withdrawal' : 'Deposit') as 'Deposit' | 'Withdrawal',
                amount: amt,
              },
            ].filter((x) => x.matterRef === String(draft.matterRef || ''));
            const simCheck = computeTrustLedger(simulated);
            if (simCheck.hasNegativeViolation) {
              return `Blocked: Withdrawal would cause a negative trust ledger balance on matter "${draft.matterRef}".`;
            }
            return null;
          }}
          summaryMetrics={() => [
            {label: 'Total Deposits', value: summary.totalDeposits.toFixed(2)},
            {label: 'Total Withdrawals', value: summary.totalWithdrawals.toFixed(2)},
            {label: 'Closing Trust Balance', value: summary.closingBalance.toFixed(2)},
          ]}
        />
      </div>
    </B15PrivacyPinGate>
  );
}

function LegalInvoiceFeeNoteGenerator() {
  const {showToast} = useApp();
  const [invoiceNo, setInvoiceNo] = useState('FN-2026-042');
  const [clientName, setClientName] = useState('Mercer Engineering Ltd');
  const [matterRef, setMatterRef] = useState('MAT-2026-104');
  const [profFees, setProfFees] = useState('1850');
  const [disbursements, setDisbursements] = useState('250');
  const [taxRate, setTaxRate] = useState('20');

  const sub = Number(profFees || 0) + Number(disbursements || 0);
  const tax = (Number(profFees || 0) * Number(taxRate || 0)) / 100;
  const total = sub + tax;

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `LEGAL FEE NOTE / INVOICE — ${invoiceNo}`,
      `Client: ${clientName} | Matter: ${matterRef}`,
      [
        {
          heading: 'Fee Breakdown',
          lines: [
            `Professional Legal Fees: ${Number(profFees || 0).toFixed(2)}`,
            `Disbursements: ${Number(disbursements || 0).toFixed(2)}`,
            `Tax on Fees (${taxRate}%): ${tax.toFixed(2)}`,
            `Total Payable: ${total.toFixed(2)}`,
          ],
        },
      ]
    );
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), `fee-note-${invoiceNo}.pdf`);
    showToast('Legal fee note PDF exported.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
        <label>Fee Note #<input value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Client Name<input value={clientName} onChange={(e) => setClientName(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Matter Ref<input value={matterRef} onChange={(e) => setMatterRef(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Professional Fees<input type="number" value={profFees} onChange={(e) => setProfFees(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Disbursements<input type="number" value={disbursements} onChange={(e) => setDisbursements(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Tax % (on Fees)<input type="number" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-center gap-3">
        <div className="font-mono text-sm">Subtotal: {sub.toFixed(2)} | Tax: {tax.toFixed(2)} | <strong>Total Payable: {total.toFixed(2)}</strong></div>
        <button type="button" onClick={exportPdf} className="px-3 py-2 rounded bg-blue-600 text-white font-semibold">Generate Fee Note PDF</button>
      </div>
    </div>
  );
}

function ExpenseDisbursementRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_legal_disbursements"
      title="Legal Expense Disbursement Register"
      filenamePrefix="legal-disbursements"
      fields={[
        {key: 'matterRef', label: 'Matter Ref', required: true, placeholder: 'MAT-2026-104'},
        {key: 'expDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
        {key: 'category', label: 'Disbursement Category', type: 'select', options: ['Court Filing Fee', 'Courier', 'Expert Witness / Search', 'Photocopying', 'Travel / Accommodation']},
        {key: 'amount', label: 'Amount', type: 'number', required: true, defaultValue: 125},
        {key: 'receiptRef', label: 'Receipt / Voucher #', placeholder: 'VCH-302'},
        {key: 'recoverable', label: 'Client Recoverable', type: 'checkbox', defaultValue: true},
      ]}
      summaryMetrics={(items) => [
        {label: 'Disbursements Logged', value: items.length},
        {label: 'Total Disbursement Spend', value: items.reduce((s, i) => s + Number(i.amount || 0), 0).toFixed(2)},
      ]}
    />
  );
}

function LegalRetainerTracker() {
  const {showToast} = useApp();
  const [remTitle, setRemTitle] = useState('Retainer Renewal — MAT-2026-104');
  const [remDate, setRemDate] = useState(todayYmd());

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center text-xs">
        <input value={remTitle} onChange={(e) => setRemTitle(e.target.value)} className="flex-1 min-w-48 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input type="date" value={remDate} onChange={(e) => setRemDate(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <button type="button" onClick={async () => { await createSharedReminderB14({title: remTitle, description: 'Legal Retainer Renewal', date: remDate}); showToast('Retainer reminder created.', 'success'); }} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">Add Renewal Reminder</button>
      </div>
      <GenericCrudRegister
        store="business"
        kind="b19_legal_retainers"
        title="Legal Retainer Agreement Tracker"
        filenamePrefix="legal-retainers"
        fields={[
          {key: 'retainerRef', label: 'Retainer Ref', required: true, placeholder: 'RET-2026-08'},
          {key: 'clientName', label: 'Client Name', required: true, placeholder: 'Mercer Engineering Ltd'},
          {key: 'startDate', label: 'Start Date', type: 'date', defaultValue: todayYmd()},
          {key: 'expiryDate', label: 'Renewal / Expiry Date', type: 'date', defaultValue: todayYmd()},
          {key: 'feeModel', label: 'Fee Structure', type: 'select', options: ['Monthly Fixed', 'Annual Advisory', 'Replenishing Trust Advance']},
          {key: 'retainerValue', label: 'Retainer Value', type: 'number', defaultValue: 2500},
        ]}
      />
    </div>
  );
}

function MatterDeadlineTaskManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_legal_tasks"
      title="Legal Matter Deadline & Task Manager"
      filenamePrefix="legal-deadlines"
      fields={[
        {key: 'matterRef', label: 'Matter Ref', required: true, placeholder: 'MAT-2026-104'},
        {key: 'taskTitle', label: 'Task / Deadline Description', required: true, placeholder: 'Serve Schedule of Loss'},
        {key: 'dueDate', label: 'Due Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'assignee', label: 'Assignee', required: true, placeholder: 'A. Chen'},
        {key: 'dependency', label: 'Predecessor / Dependency', placeholder: 'Witness statements signed'},
        {key: 'status', label: 'Status', type: 'select', options: ['Open', 'In Progress', 'Completed']},
      ]}
    />
  );
}

function DocumentDisclosureRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_legal_disclosure"
      title="Legal Document Disclosure Register"
      filenamePrefix="legal-disclosure"
      fields={[
        {key: 'docNumber', label: 'Disclosure #', required: true, placeholder: 'DISC-0014'},
        {key: 'matterRef', label: 'Matter Ref', required: true, placeholder: 'MAT-2026-104'},
        {key: 'docDate', label: 'Document Date', type: 'date', defaultValue: todayYmd()},
        {key: 'docTitle', label: 'Document Description', required: true, placeholder: '2025-11 Inspection Certificate'},
        {key: 'source', label: 'Custodian / Source', placeholder: 'Client Operations Mailbox'},
        {key: 'privilegeStatus', label: 'Disclosure Status', type: 'select', options: ['Disclosed', 'Withheld — Legal Advice Privilege', 'Withheld — Litigation Privilege', 'Redacted & Disclosed', 'Pending Review']},
      ]}
    />
  );
}

function MatterClosureArchiveManager() {
  const {showToast} = useApp();
  const {items: tasks} = useLocalKindStore<{id: string; kind: string; matterRef: string; status: string}>('business', 'b19_legal_tasks');
  const [matterRef, setMatterRef] = useState('MAT-2026-104');
  const [filesIndexed, setFilesIndexed] = useState(false);
  const [trustCleared, setTrustCleared] = useState(false);
  const [feeNoteDone, setFeeNoteDone] = useState(false);
  const [retentionDate, setRetentionDate] = useState('2033-12-31');

  const openCount = tasks.filter((t) => String(t.matterRef) === matterRef && t.status !== 'Completed').length;
  const gate = canArchiveLegalMatter({
    allFilesIndexed: filesIndexed,
    trustBalanceCleared: trustCleared,
    finalFeeNoteIssued: feeNoteDone,
    openTasksCount: openCount,
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>Matter Reference<input value={matterRef} onChange={(e) => setMatterRef(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Retention Destruction / Review Date<input type="date" value={retentionDate} onChange={(e) => setRetentionDate(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        <div className="space-y-1.5">
          <label className="flex items-center gap-2"><input type="checkbox" checked={filesIndexed} onChange={(e) => setFilesIndexed(e.target.checked)} /> All client originals returned & digital file indexed</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={trustCleared} onChange={(e) => setTrustCleared(e.target.checked)} /> Client trust ledger balance reconciled to zero</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={feeNoteDone} onChange={(e) => setFeeNoteDone(e.target.checked)} /> Final fee note & closure letter dispatched</label>
        </div>
        <div className="text-slate-500">Open Matter Tasks in 1872 for "{matterRef}": <strong>{openCount}</strong></div>
        {!gate.allowed && <div className="text-amber-600 font-semibold">{gate.blockingReason}</div>}
        <button
          type="button"
          onClick={() => {
            if (!gate.allowed) {
              showToast(gate.blockingReason || 'Closure checklist incomplete.', 'error');
              return;
            }
            downloadText(buildCsv(['Matter Ref', 'Archived Date', 'Retention Until', 'Status'], [[matterRef, todayYmd(), retentionDate, 'Archived']]), `archive-cert-${matterRef}.csv`, 'text/csv');
            showToast('Matter closure archive record exported.', 'success');
          }}
          className={`px-3 py-2 rounded font-semibold ${gate.allowed ? 'bg-emerald-600 text-white' : 'bg-slate-300 dark:bg-slate-800 text-slate-500'}`}
        >
          Confirm Matter Archive & Export Closure Record
        </button>
      </div>
    </div>
  );
}

const LEGAL_SHORTCUTS = [
  {id: 'b19-1851-law-firm-client-intake-manager', label: '1851 Client Intake'},
  {id: 'b19-1852-legal-matter-management-workspace', label: '1852 Matters'},
  {id: 'b19-1853-legal-conflict-check-register', label: '1853 Conflict Check'},
  {id: 'b19-1854-legal-case-assignment-manager', label: '1854 Assignments'},
  {id: 'b19-1855-court-hearing-schedule-manager', label: '1855 Court Hearings'},
  {id: 'b19-1856-legal-limitation-date-calculator', label: '1856 Limitation Dates'},
  {id: 'b19-1857-legal-filing-checklist-builder', label: '1857 Filing Checklists'},
  {id: 'b19-1858-court-filing-register', label: '1858 Court Filings'},
  {id: 'b19-1859-legal-document-template-library', label: '1859 Doc Templates'},
  {id: 'b19-1860-legal-document-clause-library', label: '1860 Clause Library'},
  {id: 'b19-1861-legal-document-assembly-workspace', label: '1861 Doc Assembly'},
  {id: 'b19-1862-legal-document-version-control', label: '1862 Doc Versions'},
  {id: 'b19-1863-legal-research-logbook', label: '1863 Research Log'},
  {id: 'b19-1864-legal-authority-citation-organiser', label: '1864 Citations'},
  {id: 'b19-1865-legal-case-chronology-builder', label: '1865 Chronology'},
  {id: 'b19-1866-legal-client-communication-register', label: '1866 Client Comms'},
  {id: 'b19-1867-legal-consultation-billing-worksheet', label: '1867 Billing Sheet'},
  {id: 'b19-1868-legal-trust-account-record-organiser', label: '1868 Trust Ledger'},
  {id: 'b19-1869-legal-invoice-and-fee-note-generator', label: '1869 Fee Notes'},
  {id: 'b19-1870-legal-expense-disbursement-register', label: '1870 Disbursements'},
  {id: 'b19-1871-legal-retainer-agreement-tracker', label: '1871 Retainers'},
  {id: 'b19-1872-legal-matter-deadline-and-task-manager', label: '1872 Deadlines'},
  {id: 'b19-1873-legal-document-disclosure-register', label: '1873 Disclosure'},
  {id: 'b19-1874-legal-matter-closure-and-archive-manager', label: '1874 Matter Archive'},
];

function LegalPracticeDashboard({onOpenTool}: {onOpenTool?: (id: string) => void}) {
  const {items: matters} = useLocalKindStore<{id: string; kind: string; status: string}>('business', 'b19_legal_matter');
  const {items: hearings} = useLocalKindStore<{id: string; kind: string}>('business', 'b19_legal_hearing');
  const {items: tasks} = useLocalKindStore<{id: string; kind: string; status: string}>('business', 'b19_legal_tasks');
  const {items: trust} = useLocalKindStore<{id: string; kind: string; txDate: string; matterRef: string; txType: 'Deposit' | 'Withdrawal'; amount: number}>('business', 'b19_legal_trust_ledger');

  const ledger = useMemo(
    () =>
      computeTrustLedger(
        trust.map((x) => ({
          id: x.id,
          date: String(x.txDate || ''),
          matterRef: String(x.matterRef || ''),
          txType: x.txType === 'Withdrawal' ? 'Withdrawal' : 'Deposit',
          amount: Number(x.amount || 0),
        }))
      ),
    [trust]
  );

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Workflow & practice recordkeeping aid ONLY — outputs are NOT legal advice." tone="amber" />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Active / Total Matters</div><div className="text-2xl font-bold font-mono">{matters.filter((m) => m.status !== 'Closed').length} / {matters.length}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Scheduled Hearings</div><div className="text-2xl font-bold font-mono">{hearings.length}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Open Deadlines</div><div className="text-2xl font-bold font-mono">{tasks.filter((t) => t.status !== 'Completed').length}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Trust Balance Recorded</div><div className="text-2xl font-bold font-mono">{ledger.closingBalance.toFixed(2)}</div></div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-bold text-sm">Suite 74 Quick-Launch Tools (1851–1874)</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {LEGAL_SHORTCUTS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onOpenTool?.(s.id)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-left font-medium hover:border-blue-500 transition-colors"
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
