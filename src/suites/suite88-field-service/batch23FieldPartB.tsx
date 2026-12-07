import React, {useMemo, useRef, useState} from 'react';
import {Bell, Download, Eraser, Plus, Trash2, Upload, Wrench} from 'lucide-react';
import {
  createSharedReminderB14,
  escHtml,
  makeB14Id,
  readFileAsDataUrlSafe,
  todayYmd,
} from '../../utils/batch14Shared';
import {
  buildHtmlDocumentBlob,
  GenericCrudRegister,
  MiniBarSvgChart,
  SuiteNotice,
  useLocalKindStore,
} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  addDaysYmd,
  analyseFieldSla,
  calcRepairCost,
  calcSparePartBalance,
} from './batch23FieldEngines';

export function renderBatch23FieldPartB({tool, onOpenTool}: ToolComponentProps): React.ReactElement | null {
  const k = tool.componentKey;
  if (k === 'b23-2213') return <RepairDiagnosisFaultRegister />;
  if (k === 'b23-2214') return <RepairPartsRequirementPlanner />;
  if (k === 'b23-2215') return <SparePartsInventoryManager />;
  if (k === 'b23-2216') return <RepairLabourMaterialCostCalculator />;
  if (k === 'b23-2217') return <FieldServiceQuotationGenerator />;
  if (k === 'b23-2218') return <FieldServiceInvoiceGenerator />;
  if (k === 'b23-2219') return <ServiceCompletionCertificateGenerator />;
  if (k === 'b23-2220') return <CustomerSignatureRegister />;
  if (k === 'b23-2221') return <FieldInspectionChecklistBuilder />;
  if (k === 'b23-2222') return <PreventiveMaintenanceScheduler />;
  if (k === 'b23-2223') return <FieldServiceSlaTracker />;
  if (k === 'b23-2224') return <CustomerFeedbackManager />;
  if (k === 'b23-2225') return <FieldServiceDashboard onOpenTool={onOpenTool} />;
  return null;
}

function RepairDiagnosisFaultRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fs_diagnosis"
      title="Repair Diagnosis & Fault Register"
      filenamePrefix="fs-fault-register"
      notice="Structured technician observation log only: records user-reported symptoms, observed faults, diagnostic measurements, and suspected causes. Does NOT assert automated diagnosis."
      noticeTone="amber"
      fields={[
        {key: 'faultRef', label: 'Log Ref', required: true, placeholder: 'FLT-2213-01'},
        {key: 'equipmentSerial', label: 'Equipment Serial #', required: true, placeholder: 'SN-CH-99402'},
        {key: 'symptoms', label: 'Reported Symptoms', required: true, placeholder: 'High head pressure cutout after 10 min'},
        {key: 'observedFault', label: 'Observed Fault / Code', required: true, placeholder: 'Condenser fan #2 stalled'},
        {key: 'suspectedCause', label: 'Technician Hypothesis (Manual)', placeholder: 'Failed motor run capacitor'},
        {key: 'status', label: 'Verification Status', type: 'select', options: ['Logged Observation', 'Technician Inspecting', 'Verified on Site', 'Resolved']},
      ]}
      summaryMetrics={(items) => [{label: 'Fault Logs', value: items.length}]}
    />
  );
}

function RepairPartsRequirementPlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fs_parts_req"
      title="Repair Parts Requirement Planner"
      filenamePrefix="fs-parts-requirements"
      notice="Plan required replacement parts per work order, automatically highlighting shortages against stock available."
      noticeTone="blue"
      fields={[
        {key: 'jobRef', label: 'Work Order / Job #', required: true, placeholder: 'WO-8812'},
        {key: 'partCode', label: 'Part Code / Name', required: true, placeholder: 'CAP-15UF-450V'},
        {key: 'qtyRequired', label: 'Qty Required', type: 'number', required: true, defaultValue: 2},
        {key: 'qtyAvailable', label: 'Qty Available', type: 'number', required: true, defaultValue: 0},
        {key: 'supplierRef', label: 'Supplier Ref', placeholder: 'RS Components / UK-HVAC'},
        {key: 'status', label: 'Procurement Status', type: 'select', options: ['Needed', 'Ordered', 'Allocated', 'Installed']},
      ]}
      validateBeforeSave={(draft) => {
        if (Number(draft.qtyRequired || 0) <= 0) return 'Qty Required must be greater than zero.';
        if (Number(draft.qtyAvailable || 0) < 0) return 'Qty Available cannot be negative.';
        return null;
      }}
      extraBadges={(item) => {
        const shortfall = Math.max(0, Number(item.qtyRequired || 0) - Number(item.qtyAvailable || 0));
        return shortfall > 0 ? (
          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 font-semibold">
            Shortage: {shortfall}
          </span>
        ) : (
          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 font-semibold">
            Ready
          </span>
        );
      }}
      summaryMetrics={(items) => [
        {label: 'Part Lines', value: items.length},
        {label: 'Total Shortfall Units', value: items.reduce((s, i) => s + Math.max(0, Number(i.qtyRequired || 0) - Number(i.qtyAvailable || 0)), 0)},
      ]}
    />
  );
}

function SparePartsInventoryManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fs_inventory"
      title="Field Service Spare Parts Inventory"
      filenamePrefix="fs-spare-parts-inventory"
      notice="Track spare parts across van bags, vehicles, workshops, and warehouses while preventing negative stock balances."
      noticeTone="blue"
      fields={[
        {key: 'partSku', label: 'Part SKU', required: true, placeholder: 'PRT-VALVE-09'},
        {key: 'partName', label: 'Part Description', required: true, placeholder: 'Solenoid Valve 24V'},
        {key: 'location', label: 'Storage Location', type: 'select', options: ['Technician Bag', 'Service Vehicle', 'Workshop', 'Main Warehouse']},
        {key: 'openingQty', label: 'Opening Stock', type: 'number', defaultValue: 10},
        {key: 'receivedQty', label: 'Stock Received (+)', type: 'number', defaultValue: 0},
        {key: 'issuedQty', label: 'Stock Issued (-)', type: 'number', defaultValue: 0},
        {key: 'reorderLevel', label: 'Min Reorder Level', type: 'number', defaultValue: 3},
      ]}
      validateBeforeSave={(draft) => {
        const res = calcSparePartBalance(
          Number(draft.openingQty || 0),
          Number(draft.receivedQty || 0),
          Number(draft.issuedQty || 0)
        );
        return res.error;
      }}
      extraBadges={(item) => {
        const res = calcSparePartBalance(Number(item.openingQty || 0), Number(item.receivedQty || 0), Number(item.issuedQty || 0));
        const low = res.balance <= Number(item.reorderLevel || 0);
        return (
          <span className={`px-2 py-0.5 rounded font-mono font-semibold ${low ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}`}>
            On Hand: {res.balance}
          </span>
        );
      }}
      summaryMetrics={(items) => [
        {label: 'SKUs Tracked', value: items.length},
        {
          label: 'Total Units On Hand',
          value: items.reduce(
            (s, i) => s + Math.max(0, Number(i.openingQty || 0) + Number(i.receivedQty || 0) - Number(i.issuedQty || 0)),
            0
          ),
        },
      ]}
    />
  );
}

function RepairLabourMaterialCostCalculator() {
  const [labourHours, setLabourHours] = useState(3.5);
  const [hourlyRate, setHourlyRate] = useState(85);
  const [parts, setParts] = useState<Array<{id: string; name: string; qty: number; unitCost: number}>>([
    {id: 'p1', name: 'Run Capacitor 15uF', qty: 2, unitCost: 18.5},
    {id: 'p2', name: 'Contactor 32A', qty: 1, unitCost: 42},
  ]);
  const [travelFee, setTravelFee] = useState(45);
  const [extraCharges, setExtraCharges] = useState(15);
  const [taxRatePct, setTaxRatePct] = useState(20);

  const res = useMemo(
    () => calcRepairCost({labourHours, hourlyRate, parts, travelFee, extraCharges, taxRatePct}),
    [labourHours, hourlyRate, parts, travelFee, extraCharges, taxRatePct]
  );

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="Formula: Subtotal = (Labour Hours × Hourly Rate) + Σ(Part Qty × Unit Cost) + Travel Fee + Extras; Grand Total = Subtotal × (1 + Tax% / 100)."
        tone="blue"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <label className="space-y-1">
            <span className="font-semibold">Labour Hours</span>
            <input type="number" step="0.25" min={0} value={labourHours} onChange={(e) => setLabourHours(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold">Hourly Rate</span>
            <input type="number" step="1" min={0} value={hourlyRate} onChange={(e) => setHourlyRate(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold">Travel Fee</span>
            <input type="number" step="1" min={0} value={travelFee} onChange={(e) => setTravelFee(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold">Extra Charges</span>
            <input type="number" step="1" min={0} value={extraCharges} onChange={(e) => setExtraCharges(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold">Tax Rate (%)</span>
            <input type="number" step="0.5" min={0} value={taxRatePct} onChange={(e) => setTaxRatePct(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
        </div>

        <div className="space-y-2 pt-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Parts & Materials</span>
            <button
              type="button"
              onClick={() => setParts((p) => [...p, {id: makeB14Id('prt'), name: 'New Part', qty: 1, unitCost: 10}])}
              className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
            >
              <Plus className="w-3 h-3" /> Add Part
            </button>
          </div>
          {parts.map((p) => (
            <div key={p.id} className="grid grid-cols-12 gap-2 items-center">
              <input value={p.name} onChange={(e) => setParts((prev) => prev.map((x) => (x.id === p.id ? {...x, name: e.target.value} : x)))} className="col-span-6 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" min={0} value={p.qty} onChange={(e) => setParts((prev) => prev.map((x) => (x.id === p.id ? {...x, qty: Number(e.target.value) || 0} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" min={0} step="0.01" value={p.unitCost} onChange={(e) => setParts((prev) => prev.map((x) => (x.id === p.id ? {...x, unitCost: Number(e.target.value) || 0} : x)))} className="col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button type="button" onClick={() => setParts((prev) => prev.filter((x) => x.id !== p.id))} className="col-span-1 text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.labourCost.toFixed(2)}</div><div className="text-[11px] text-slate-500">Labour</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.partsCost.toFixed(2)}</div><div className="text-[11px] text-slate-500">Parts</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.subtotal.toFixed(2)}</div><div className="text-[11px] text-slate-500">Pre-Tax Subtotal</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.taxAmount.toFixed(2)}</div><div className="text-[11px] text-slate-500">Tax ({taxRatePct}%)</div></div>
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold font-mono text-blue-700 dark:text-blue-300">{res.grandTotal.toFixed(2)}</div><div className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">Grand Total</div></div>
      </div>
    </div>
  );
}

function ServiceDocGenerator({mode}: {mode: 'quote' | 'invoice'}) {
  const {showToast} = useApp();
  const [docNo, setDocNo] = useState(mode === 'quote' ? 'QT-2217-01' : 'INV-2218-01');
  const [customer, setCustomer] = useState('Apex Cold Storage Ltd');
  const [jobRef, setJobRef] = useState('WO-8812');
  const [status, setStatus] = useState(mode === 'quote' ? 'Pending Customer Approval' : 'Issued');
  const [taxPct, setTaxPct] = useState(20);
  const [lines, setLines] = useState<Array<{id: string; desc: string; qty: number; rate: number}>>([
    {id: 'l1', desc: 'On-site Field Diagnostic & Repair Labour', qty: 3, rate: 85},
    {id: 'l2', desc: 'Replacement Condenser Fan Capacitor & Contactor', qty: 1, rate: 79},
    {id: 'l3', desc: 'Service Vehicle Call-Out Fee', qty: 1, rate: 45},
  ]);

  const totals = useMemo(() => {
    const subtotal = lines.reduce((s, l) => s + l.qty * l.rate, 0);
    const tax = subtotal * (taxPct / 100);
    return {subtotal, tax, total: subtotal + tax};
  }, [lines, taxPct]);

  const titleLabel = mode === 'quote' ? 'Field Service Quotation' : 'Field Service Invoice';

  const exportDocHtml = () => {
    const html = `
      <h1>${titleLabel} #${escHtml(docNo)}</h1>
      <p class="muted">Customer: ${escHtml(customer)} · Job Ref: ${escHtml(jobRef)} · Status: ${escHtml(status)}</p>
      <table>
        <thead><tr><th>Description</th><th>Qty</th><th>Unit Rate</th><th>Line Total</th></tr></thead>
        <tbody>
          ${lines.map((l) => `<tr><td>${escHtml(l.desc)}</td><td>${l.qty}</td><td>${l.rate.toFixed(2)}</td><td>${(l.qty * l.rate).toFixed(2)}</td></tr>`).join('')}
        </tbody>
      </table>
      <p><strong>Subtotal:</strong> ${totals.subtotal.toFixed(2)}<br/><strong>Tax (${taxPct}%):</strong> ${totals.tax.toFixed(2)}<br/><strong>Total:</strong> ${totals.total.toFixed(2)}</p>
    `;
    downloadBlob(buildHtmlDocumentBlob(`${titleLabel} ${docNo}`, html), `${docNo.toLowerCase()}.html`);
    showToast('HTML exported.', 'success');
  };

  const exportDocPdf = async () => {
    const bytes = await generateStructuredPdf(`${titleLabel}: ${docNo}`, `${customer} · ${status}`, [
      {heading: 'Document Details', lines: [`Ref: ${docNo}`, `Customer: ${customer}`, `Job Ref: ${jobRef}`, `Status: ${status}`]},
      {heading: 'Line Items', lines: lines.map((l) => `${l.desc} | Qty ${l.qty} × ${l.rate.toFixed(2)} = ${(l.qty * l.rate).toFixed(2)}`)},
      {heading: 'Totals', lines: [`Subtotal: ${totals.subtotal.toFixed(2)}`, `Tax (${taxPct}%): ${totals.tax.toFixed(2)}`, `Grand Total: ${totals.total.toFixed(2)}`]},
    ]);
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `${docNo.toLowerCase()}.pdf`);
    showToast('PDF exported.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input value={docNo} onChange={(e) => setDocNo(e.target.value)} placeholder="Doc #" className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="Customer" className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 sm:col-span-2" />
          <input value={jobRef} onChange={(e) => setJobRef(e.target.value)} placeholder="Job Ref" className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {mode === 'quote'
              ? ['Pending Customer Approval', 'Approved', 'Declined', 'Expired'].map((o) => <option key={o}>{o}</option>)
              : ['Draft', 'Issued', 'Paid', 'Overdue'].map((o) => <option key={o}>{o}</option>)}
          </select>
        </div>
        {lines.map((l) => (
          <div key={l.id} className="grid grid-cols-12 gap-2 items-center">
            <input value={l.desc} onChange={(e) => setLines((p) => p.map((x) => (x.id === l.id ? {...x, desc: e.target.value} : x)))} className="col-span-6 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" min={0} value={l.qty} onChange={(e) => setLines((p) => p.map((x) => (x.id === l.id ? {...x, qty: Number(e.target.value) || 0} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" min={0} step="0.01" value={l.rate} onChange={(e) => setLines((p) => p.map((x) => (x.id === l.id ? {...x, rate: Number(e.target.value) || 0} : x)))} className="col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={() => setLines((p) => p.filter((x) => x.id !== l.id))} className="col-span-1 text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setLines((p) => [...p, {id: makeB14Id('ln'), desc: 'Service Item', qty: 1, rate: 50}])} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" /> Add Line
            </button>
            <label className="inline-flex items-center gap-1.5">
              <span>Tax %</span>
              <input type="number" value={taxPct} onChange={(e) => setTaxPct(Number(e.target.value) || 0)} className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
          </div>
          <div className="font-mono font-bold text-sm">Total: {totals.total.toFixed(2)}</div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={exportDocPdf} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5"><Download className="w-4 h-4" /> Export PDF</button>
          <button type="button" onClick={exportDocHtml} className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">Export HTML</button>
        </div>
      </div>
    </div>
  );
}

function FieldServiceQuotationGenerator() {
  return <ServiceDocGenerator mode="quote" />;
}
function FieldServiceInvoiceGenerator() {
  return <ServiceDocGenerator mode="invoice" />;
}

function ServiceCompletionCertificateGenerator() {
  const {showToast} = useApp();
  const [certRef, setCertRef] = useState('SCC-2219-01');
  const [customer, setCustomer] = useState('Apex Cold Storage Ltd');
  const [equipment, setEquipment] = useState('Carrier 30XA Chiller (SN-CH-99402)');
  const [technician, setTechnician] = useState('Rohan Deshmukh');
  const [completedDate, setCompletedDate] = useState(todayYmd());
  const [summary, setSummary] = useState('Replaced faulty condenser fan run capacitor and verified steady cooling load across 45-minute run test.');

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(`Customer Service Completion Certificate`, `Certificate ${certRef} · ${completedDate}`, [
      {heading: 'Service Verification', lines: [`Customer: ${customer}`, `Equipment: ${equipment}`, `Technician: ${technician}`, `Completion Date: ${completedDate}`]},
      {heading: 'Work Completed', lines: [summary]},
      {heading: 'Sign-off', lines: ['Customer Representative Signature: ______________________', 'Technician Signature: ______________________']},
    ]);
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `${certRef.toLowerCase()}.pdf`);
    showToast('Completion certificate PDF downloaded.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input value={certRef} onChange={(e) => setCertRef(e.target.value)} placeholder="Certificate Ref" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input type="date" value={completedDate} onChange={(e) => setCompletedDate(e.target.value)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="Customer Name" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={technician} onChange={(e) => setTechnician(e.target.value)} placeholder="Technician" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={equipment} onChange={(e) => setEquipment(e.target.value)} placeholder="Equipment / Serial #" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 sm:col-span-2" />
        </div>
        <textarea rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={exportPdf} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5"><Download className="w-4 h-4" /> Export Certificate PDF</button>
          <button
            type="button"
            onClick={() => {
              const html = `<h1>Service Completion Certificate (${escHtml(certRef)})</h1><p>Customer: ${escHtml(customer)}<br/>Equipment: ${escHtml(equipment)}<br/>Technician: ${escHtml(technician)}<br/>Date: ${escHtml(completedDate)}</p><p>${escHtml(summary)}</p>`;
              downloadBlob(buildHtmlDocumentBlob(certRef, html), `${certRef.toLowerCase()}.html`);
              showToast('Certificate HTML downloaded.', 'success');
            }}
            className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
          >
            Export HTML
          </button>
        </div>
      </div>
    </div>
  );
}

function CustomerSignatureRegister() {
  const {showToast} = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const sigs = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b23_fs_signatures');

  const [jobRef, setJobRef] = useState('WO-8812');
  const [signerName, setSignerName] = useState('');
  const [statement, setStatement] = useState('I confirm field repair work was completed and inspected.');
  const [uploadedSig, setUploadedSig] = useState('');
  const [hasStroke, setHasStroke] = useState(false);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * e.currentTarget.width,
      y: ((e.clientY - rect.top) / rect.height) * e.currentTarget.height,
    };
  };

  const clearCanvas = () => {
    const c = canvasRef.current;
    if (c) {
      const ctx = c.getContext('2d');
      ctx?.clearRect(0, 0, c.width, c.height);
    }
    setHasStroke(false);
    setUploadedSig('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signerName.trim()) {
      showToast('Customer signer name is required.', 'error');
      return;
    }
    let dataUrl = uploadedSig;
    if (!dataUrl && canvasRef.current && hasStroke) {
      dataUrl = canvasRef.current.toDataURL('image/png');
    }
    if (!dataUrl) {
      showToast('Draw a signature on the pad or upload a signature image.', 'error');
      return;
    }
    await sigs.saveItem({
      jobRef: jobRef.trim() || 'JOB',
      signerName: signerName.trim(),
      statement: statement.trim(),
      signedDate: new Date().toISOString().slice(0, 16).replace('T', ' '),
      signaturePng: dataUrl,
    });
    setSignerName('');
    clearCanvas();
    showToast('Customer signature recorded locally.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Capture handwritten customer acknowledgement signatures on the interactive touch/mouse pad or attach a signature image locally." tone="blue" />
      <form onSubmit={handleSave} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input value={jobRef} onChange={(e) => setJobRef(e.target.value)} placeholder="Job / Work Order Ref" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={signerName} onChange={(e) => setSignerName(e.target.value)} placeholder="Customer Signer Full Name *" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>
        <input value={statement} onChange={(e) => setStatement(e.target.value)} placeholder="Acknowledgement statement" className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Touch / Pointer Signature Pad</span>
            <div className="flex items-center gap-2">
              <label className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1 cursor-pointer">
                <Upload className="w-3 h-3" /> Upload Image
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      setUploadedSig(await readFileAsDataUrlSafe(f, 1024 * 1024));
                      showToast('Signature image attached.', 'success');
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'Upload failed', 'error');
                    }
                  }}
                />
              </label>
              <button type="button" onClick={clearCanvas} className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1">
                <Eraser className="w-3 h-3" /> Clear
              </button>
            </div>
          </div>
          {uploadedSig ? (
            <img src={uploadedSig} alt="Uploaded signature" className="max-h-32 border border-slate-300 rounded-lg bg-white p-2" />
          ) : (
            <canvas
              ref={canvasRef}
              width={640}
              height={160}
              onPointerDown={(e) => {
                drawingRef.current = true;
                const ctx = e.currentTarget.getContext('2d');
                if (ctx) {
                  const p = getPos(e);
                  ctx.strokeStyle = '#0f172a';
                  ctx.lineWidth = 2.5;
                  ctx.lineCap = 'round';
                  ctx.beginPath();
                  ctx.moveTo(p.x, p.y);
                  setHasStroke(true);
                }
              }}
              onPointerMove={(e) => {
                if (!drawingRef.current) return;
                const ctx = e.currentTarget.getContext('2d');
                if (ctx) {
                  const p = getPos(e);
                  ctx.lineTo(p.x, p.y);
                  ctx.stroke();
                }
              }}
              onPointerUp={() => { drawingRef.current = false; }}
              onPointerLeave={() => { drawingRef.current = false; }}
              className="w-full h-36 rounded-lg border border-slate-300 bg-white touch-none cursor-crosshair"
            />
          )}
        </div>
        <button type="submit" className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Save Customer Signature</button>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {sigs.items.map((s) => (
          <div key={s.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold">{String(s.signerName)} · {String(s.jobRef)}</span>
              <button type="button" onClick={() => void sigs.removeItem(s.id)} className="text-rose-600 hover:underline">Delete</button>
            </div>
            <p className="text-[11px] text-slate-500">{String(s.signedDate)} — {String(s.statement)}</p>
            {typeof s.signaturePng === 'string' && s.signaturePng && (
              <img src={s.signaturePng} alt={`Signature of ${String(s.signerName)}`} className="max-h-20 border border-slate-200 rounded bg-white p-1" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function FieldInspectionChecklistBuilder() {
  const {showToast} = useApp();
  const [title, setTitle] = useState('HVAC Chiller Commissioning Checklist');
  const [items, setItems] = useState<Array<{id: string; check: string; status: 'Pass' | 'Fail' | 'NA'}>>([
    {id: 'c1', check: 'Main isolator locked off & voltage verified zero before work', status: 'Pass'},
    {id: 'c2', check: 'Refrigerant circuit leak test clear', status: 'Pass'},
    {id: 'c3', check: 'Condenser airflow unobstructed & drains clear', status: 'NA'},
  ]);
  const [newCheck, setNewCheck] = useState('');

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(title, `Inspection Checklist (${items.length} items)`, [
      {heading: 'Check Items', lines: items.map((i, idx) => `${idx + 1}. [${i.status}] ${i.check}`)},
    ]);
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'field-inspection-checklist.pdf');
    showToast('Checklist PDF downloaded.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" />
        <div className="flex gap-2">
          <input value={newCheck} onChange={(e) => setNewCheck(e.target.value)} placeholder="Add inspection check item..." className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button
            type="button"
            onClick={() => {
              if (!newCheck.trim()) return;
              setItems((p) => [...p, {id: makeB14Id('chk'), check: newCheck.trim(), status: 'NA'}]);
              setNewCheck('');
            }}
            className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold"
          >
            Add
          </button>
        </div>
        <div className="space-y-2">
          {items.map((it) => (
            <div key={it.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
              <span className="flex-1">{it.check}</span>
              <div className="flex items-center gap-1.5">
                {(['Pass', 'Fail', 'NA'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setItems((p) => p.map((x) => (x.id === it.id ? {...x, status: st} : x)))}
                    className={`h-7 px-2.5 rounded border font-semibold ${it.status === st ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}
                  >
                    {st}
                  </button>
                ))}
                <button type="button" onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))} className="text-rose-600 px-1"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
        <button type="button" onClick={exportPdf} className="h-9 px-4 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold inline-flex items-center gap-1.5">
          <Download className="w-4 h-4" /> Export Checklist PDF
        </button>
      </div>
    </div>
  );
}

function PreventiveMaintenanceScheduler() {
  const {showToast} = useApp();
  const pm = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b23_fs_pm');
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fs_pm"
      title="Field Service Preventive Maintenance Scheduler"
      filenamePrefix="fs-preventive-maintenance"
      notice="Configure recurring calendar day intervals or operating-hour thresholds for field equipment and push due services to Notification Center reminders."
      noticeTone="blue"
      fields={[
        {key: 'assetRef', label: 'Equipment / Serial #', required: true, placeholder: 'SN-CH-99402'},
        {key: 'customerName', label: 'Customer Site', required: true, placeholder: 'Apex Cold Storage'},
        {key: 'lastServiceDate', label: 'Last Service Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'intervalDays', label: 'Interval (Days)', type: 'number', required: true, defaultValue: 90},
        {key: 'usageHoursThreshold', label: 'Usage Hours Threshold', type: 'number', defaultValue: 500},
        {key: 'taskScope', label: 'PM Task Summary', placeholder: 'Quarterly filter clean & pressure test'},
      ]}
      extraBadges={(item) => {
        const nextDue = addDaysYmd(String(item.lastServiceDate || todayYmd()), Number(item.intervalDays || 90));
        return (
          <button
            type="button"
            onClick={async () => {
              await createSharedReminderB14({
                title: `PM Due: ${String(item.assetRef)}`,
                date: nextDue,
                description: `${String(item.customerName)} — ${String(item.taskScope || 'Preventive maintenance')}`,
              });
              showToast(`Reminder created for ${nextDue}.`, 'success');
            }}
            className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-300 font-semibold inline-flex items-center gap-1"
          >
            <Bell className="w-3 h-3" /> Due {nextDue}
          </button>
        );
      }}
      summaryMetrics={(items) => [
        {label: 'PM Schedules', value: items.length},
        {
          label: 'Total Tracked Assets',
          value: pm.items.length,
        },
      ]}
    />
  );
}

function FieldServiceSlaTracker() {
  const [responseTarget, setResponseTarget] = useState(60);
  const [resolutionTarget, setResolutionTarget] = useState(240);
  const [records, setRecords] = useState<Array<{id: string; ref: string; responseMin: number; resolutionMin: number}>>([
    {id: 'r1', ref: 'SR-2201', responseMin: 35, resolutionMin: 180},
    {id: 'r2', ref: 'SR-2202', responseMin: 55, resolutionMin: 210},
    {id: 'r3', ref: 'SR-2203', responseMin: 90, resolutionMin: 310},
  ]);
  const [newRef, setNewRef] = useState('');
  const [newResp, setNewResp] = useState('45');
  const [newRes, setNewRes] = useState('190');

  const analysis = useMemo(
    () =>
      analyseFieldSla(
        records.map((r) => ({id: r.id, responseMinutes: r.responseMin, resolutionMinutes: r.resolutionMin})),
        responseTarget,
        resolutionTarget
      ),
    [records, responseTarget, resolutionTarget]
  );

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <label className="space-y-1">
            <span className="font-semibold">Response Target (min)</span>
            <input type="number" min={1} value={responseTarget} onChange={(e) => setResponseTarget(Number(e.target.value) || 60)} className="w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold">Resolution Target (min)</span>
            <input type="number" min={1} value={resolutionTarget} onChange={(e) => setResolutionTarget(Number(e.target.value) || 240)} className="w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <input value={newRef} onChange={(e) => setNewRef(e.target.value)} placeholder="Job Ref" className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 self-end" />
          <input type="number" value={newResp} onChange={(e) => setNewResp(e.target.value)} placeholder="Resp (m)" className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 self-end" />
          <button
            type="button"
            onClick={() => {
              if (!newRef.trim()) return;
              setRecords((p) => [...p, {id: makeB14Id('sla'), ref: newRef.trim(), responseMin: Number(newResp) || 0, resolutionMin: Number(newRes) || 0}]);
              setNewRef('');
            }}
            className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold self-end"
          >
            Add Job ({newRes}m res)
          </button>
        </div>
        <input type="number" value={newRes} onChange={(e) => setNewRes(e.target.value)} placeholder="Resolution Minutes for Next Entry" className="w-full sm:w-56 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{analysis.responseCompliancePct}%</div><div className="text-[11px] text-slate-500">Response SLA Met</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{analysis.resolutionCompliancePct}%</div><div className="text-[11px] text-slate-500">Resolution SLA Met</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{analysis.avgResponseMin}m</div><div className="text-[11px] text-slate-500">Avg Response</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{analysis.avgResolutionMin}m</div><div className="text-[11px] text-slate-500">Avg Resolution</div></div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <MiniBarSvgChart
          data={records.map((r) => ({
            label: r.ref,
            value: r.resolutionMin,
            color: r.resolutionMin <= resolutionTarget ? '#16a34a' : '#dc2626',
          }))}
          unit="min"
        />
      </div>
    </div>
  );
}

function CustomerFeedbackManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fs_feedback"
      title="Field Service Customer Feedback Manager"
      filenamePrefix="fs-customer-feedback"
      notice="Record customer post-service 1–5 ratings, feedback comments, linked job numbers, and follow-up actions."
      noticeTone="blue"
      fields={[
        {key: 'jobRef', label: 'Job / Work Order #', required: true, placeholder: 'WO-8812'},
        {key: 'customerName', label: 'Customer Name', required: true, placeholder: 'Apex Cold Storage'},
        {key: 'rating', label: 'Rating (1–5)', type: 'number', required: true, defaultValue: 5},
        {key: 'followUpAction', label: 'Follow-Up Action', type: 'select', options: ['None Required', 'Manager Callback', 'Quality Re-Inspection', 'Closed']},
        {key: 'comments', label: 'Customer Comments', type: 'textarea', hideInTable: true},
      ]}
      validateBeforeSave={(draft) => {
        const r = Number(draft.rating);
        if (r < 1 || r > 5) return 'Rating must be between 1 and 5.';
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Feedback Entries', value: items.length},
        {
          label: 'Avg Rating',
          value: items.length ? (items.reduce((s, i) => s + Number(i.rating || 0), 0) / items.length).toFixed(2) : '—',
        },
      ]}
    />
  );
}

const SUITE_88_SHORTCUTS: Array<[string, string]> = [
  ['b23-2201-field-service-customer-register', '2201 · Customer Register'],
  ['b23-2202-field-service-request-manager', '2202 · Service Request Manager'],
  ['b23-2203-field-technician-profile-manager', '2203 · Technician Profile Manager'],
  ['b23-2204-field-technician-assignment-planner', '2204 · Technician Assignment Planner'],
  ['b23-2205-field-service-dispatch-board', '2205 · Service Dispatch Board'],
  ['b23-2206-field-service-appointment-scheduler', '2206 · Appointment Scheduler'],
  ['b23-2207-field-service-route-planner', '2207 · Field Route Planner'],
  ['b23-2208-field-technician-daily-work-planner', '2208 · Daily Work Planner'],
  ['b23-2209-field-service-job-card-generator', '2209 · Job Card Generator'],
  ['b23-2210-field-service-work-order-manager', '2210 · Work Order Manager'],
  ['b23-2211-equipment-service-history-register', '2211 · Equipment Service History'],
  ['b23-2212-equipment-warranty-claim-tracker', '2212 · Warranty Claim Tracker'],
  ['b23-2213-repair-diagnosis-and-fault-register', '2213 · Diagnosis & Fault Register'],
  ['b23-2214-repair-parts-requirement-planner', '2214 · Parts Requirement Planner'],
  ['b23-2215-field-service-spare-parts-inventory', '2215 · Spare Parts Inventory'],
  ['b23-2216-repair-labour-and-material-cost-calculator', '2216 · Repair Cost Calculator'],
  ['b23-2217-field-service-quotation-generator', '2217 · Quotation Generator'],
  ['b23-2218-field-service-invoice-generator', '2218 · Service Invoice Generator'],
  ['b23-2219-customer-service-completion-certificate-generator', '2219 · Completion Certificate'],
  ['b23-2220-field-service-customer-signature-register', '2220 · Customer Signature Pad'],
  ['b23-2221-field-service-inspection-checklist-builder', '2221 · Inspection Checklist'],
  ['b23-2222-field-service-preventive-maintenance-scheduler', '2222 · Preventive Maintenance'],
  ['b23-2223-field-service-sla-performance-tracker', '2223 · SLA Performance Tracker'],
  ['b23-2224-field-service-customer-feedback-manager', '2224 · Customer Feedback Manager'],
];

function FieldServiceDashboard({onOpenTool}: {onOpenTool?: (toolId: string) => void}) {
  const customers = useLocalKindStore<{id: string; kind: string}>('business', 'b23_fs_customer');
  const requests = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b23_fs_request');
  const techs = useLocalKindStore<{id: string; kind: string}>('business', 'b23_fs_tech');
  const workOrders = useLocalKindStore<{id: string; kind: string}>('business', 'b23_fs_workorder');

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-2xl font-bold font-mono">{customers.items.length}</div>
          <div className="text-[11px] text-slate-500">Registered Customers</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-2xl font-bold font-mono">{requests.items.filter((i) => i.status !== 'Completed').length}</div>
          <div className="text-[11px] text-slate-500">Open Service Requests</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-2xl font-bold font-mono">{techs.items.length}</div>
          <div className="text-[11px] text-slate-500">Field Technicians</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-2xl font-bold font-mono">{workOrders.items.length}</div>
          <div className="text-[11px] text-slate-500">Work Orders</div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <h3 className="font-semibold mb-3 inline-flex items-center gap-1.5">
          <Wrench className="w-4 h-4 text-blue-600" /> Field Service & Repair Suite Shortcuts (#2201–#2224)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {SUITE_88_SHORTCUTS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onOpenTool?.(id)}
              className="text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-400 hover:bg-blue-50/50 dark:hover:bg-blue-950/20 font-medium transition-colors"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
