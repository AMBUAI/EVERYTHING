import React, {useMemo, useState} from 'react';
import {Download, Plus, Trash2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbGetAll} from '../../storage/db';
import {createSharedReminderB14, daysBetweenYmd, makeB14Id, readFileAsDataUrlSafe, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {GenericCrudRegister, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {calcLeaseEscalationSchedule, calcRentArrearsAgeing} from './batch16PropertyEngines';

const RentalArrearsTool: React.FC = () => {
  const [rows, setRows] = useState<Array<{id: string; tenantName: string; unitLabel: string; dueDateYmd: string; billedAmount: number; paidAmount: number}>>([]);
  const [asOf, setAsOf] = useState(todayYmd());
  React.useEffect(() => {
    dbGetAll<{id: string; kind?: string; tenantName?: string; unitLabel?: string; dueDateYmd?: string; billedAmount?: number; paidAmount?: number}>('finance').then((all) => {
      setRows(all.filter((r) => r.kind === 'b16_prop_rent_ledger').map((r) => ({
        id: r.id,
        tenantName: String(r.tenantName || ''),
        unitLabel: String(r.unitLabel || ''),
        dueDateYmd: String(r.dueDateYmd || todayYmd()),
        billedAmount: Number(r.billedAmount || 0),
        paidAmount: Number(r.paidAmount || 0),
      })));
    });
  }, []);
  const summary = useMemo(() => calcRentArrearsAgeing(rows, asOf), [rows, asOf]);
  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice tone="blue" text="Reads unpaid balances from Rent Collection Ledger (#1555) and buckets overdue charges into 0–30, 31–60, 61–90, and 90+ days as of the reference date." />
      <label className="inline-flex items-center gap-2">
        <span className="font-medium text-slate-500">As-of Reference Date:</span>
        <input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
      </label>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
        {[
          ['Total Due', summary.totalOutstanding],
          ['0–30 Days', summary.bucket0to30],
          ['31–60 Days', summary.bucket31to60],
          ['61–90 Days', summary.bucket61to90],
          ['90+ Days', summary.bucket90Plus],
        ].map(([label, val]) => (
          <div key={String(label)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-lg font-bold">{Number(val).toFixed(2)}</div>
            <div className="font-sans text-slate-500">{String(label)}</div>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
        {summary.rows.length === 0 ? <div className="text-slate-500">No open rental arrears recorded in Rent Collection Ledger.</div> : (
          <table className="w-full text-left border-collapse">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-1.5 pr-3">Tenant / Unit</th><th className="py-1.5 pr-3">Due Date</th><th className="py-1.5 pr-3">Balance</th><th className="py-1.5 pr-3">Days Overdue</th><th className="py-1.5">Bucket</th></tr></thead>
            <tbody>
              {summary.rows.map((r) => (
                <tr key={r.id} className="border-b border-slate-100 dark:border-slate-800 font-mono">
                  <td className="py-1.5 pr-3 font-sans">{r.tenantName} ({r.unitLabel})</td>
                  <td className="py-1.5 pr-3">{r.dueDateYmd}</td>
                  <td className="py-1.5 pr-3 font-bold text-rose-600">{r.balance.toFixed(2)}</td>
                  <td className="py-1.5 pr-3">{r.daysOverdue}</td>
                  <td className="py-1.5">{r.bucket}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

const LeaseEscalationTool: React.FC = () => {
  const [baseRent, setBaseRent] = useState(2500);
  const [startDate, setStartDate] = useState(todayYmd());
  const [years, setYears] = useState(5);
  const [escType, setEscType] = useState<'percentage' | 'fixed'>('percentage');
  const [escVal, setEscVal] = useState(5);
  const [stepYears, setStepYears] = useState(1);

  const res = useMemo(() => calcLeaseEscalationSchedule({baseMonthlyRent: baseRent, startDateYmd: startDate, years, escalationType: escType, escalationValue: escVal, stepIntervalYears: stepYears}), [baseRent, startDate, years, escType, escVal, stepYears]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Base Monthly Rent</span><input type="number" value={baseRent} onChange={(e) => setBaseRent(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Lease Start</span><input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Lease Term (Years)</span><input type="number" min={1} max={30} value={years} onChange={(e) => setYears(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Escalation Type</span><select value={escType} onChange={(e) => setEscType(e.target.value as 'percentage' | 'fixed')} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="percentage">Percentage (%)</option><option value="fixed">Fixed Amount / mo</option></select></label>
        <label className="space-y-1"><span className="text-slate-500">Step Value ({escType === 'percentage' ? '%' : 'Currency'})</span><input type="number" step="any" value={escVal} onChange={(e) => setEscVal(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Every N Years</span><input type="number" min={1} value={stepYears} onChange={(e) => setStepYears(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
      </div>
      {!res.ok ? <div className="text-rose-600">{res.error}</div> : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 overflow-x-auto">
          <div className="font-semibold">Cumulative Commitment ({years} yrs): <span className="font-mono text-blue-600">{res.totalLeaseCommitment.toFixed(2)}</span></div>
          <table className="w-full text-left border-collapse font-mono">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-sans"><th className="py-1.5 pr-3">Year</th><th className="py-1.5 pr-3">Effective From</th><th className="py-1.5 pr-3">Monthly Rent</th><th className="py-1.5 pr-3">Annual Rent</th><th className="py-1.5">Cum. +%</th></tr></thead>
            <tbody>
              {res.schedule.map((row) => (
                <tr key={row.periodNumber} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="py-1.5 pr-3">Yr {row.periodNumber}</td>
                  <td className="py-1.5 pr-3">{row.startDateYmd}</td>
                  <td className="py-1.5 pr-3 font-bold">{row.monthlyRent.toFixed(2)}</td>
                  <td className="py-1.5 pr-3">{row.annualRent.toFixed(2)}</td>
                  <td className="py-1.5">+{row.cumulativeIncreasePct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

const ConditionReportTool: React.FC = () => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string; unitName: string; reportDate: string; areaName: string; component: string; condition: string; notes: string; photoDataUrl?: string}>('business', 'b16_prop_condition');
  const [unitName, setUnitName] = useState('Unit 3B');
  const [areaName, setAreaName] = useState('Living Room');
  const [component, setComponent] = useState('Walls & Paint');
  const [condition, setCondition] = useState('Good');
  const [notes, setNotes] = useState('Clean, minor scuff near door');
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <input value={unitName} onChange={(e) => setUnitName(e.target.value)} placeholder="Property / Unit" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input value={areaName} onChange={(e) => setAreaName(e.target.value)} placeholder="Room / Zone" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input value={component} onChange={(e) => setComponent(e.target.value)} placeholder="Fixture / Component" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <select value={condition} onChange={(e) => setCondition(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
          {['New / Excellent', 'Good', 'Fair / Wear', 'Damaged', 'Needs Repair'].map((o) => <option key={o}>{o}</option>)}
        </select>
        <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Condition remarks" className="col-span-2 sm:col-span-3 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <label className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 flex items-center justify-center cursor-pointer bg-slate-50 dark:bg-slate-950">
          {photoDataUrl ? 'Photo Attached' : 'Attach Photo (≤2MB)'}
          <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try { setPhotoDataUrl(await readFileAsDataUrlSafe(f)); } catch (err) { showToast(err instanceof Error ? err.message : 'File error', 'error'); }
          }} />
        </label>
        <div className="col-span-2 sm:col-span-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => { void saveItem({unitName, reportDate: todayYmd(), areaName, component, condition, notes, photoDataUrl}); setPhotoDataUrl(''); showToast('Condition entry saved.', 'success'); }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold"><Plus className="w-3.5 h-3.5 inline" /> Add Area Item</button>
          <button type="button" onClick={async () => {
            const pdf = await generateStructuredPdf(`Property Condition Report — ${unitName}`, `Generated ${todayYmd()} · ${items.length} entries`, [{heading: 'Inspection Observations', lines: items.map((i) => `${i.unitName} | ${i.areaName} — ${i.component}: ${i.condition} (${i.notes}) ${i.photoDataUrl ? '[Photo Stored Locally]' : ''}`)}]);
            downloadBlob(new Blob([pdf as BlobPart], {type: 'application/pdf'}), 'property-condition-report.pdf');
          }} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Printable PDF</button>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {items.map((it) => (
          <div key={it.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex gap-3 justify-between">
            <div className="space-y-1">
              <div className="font-semibold">{it.unitName} · {it.areaName} ({it.component})</div>
              <div>Condition: <strong>{it.condition}</strong> · {it.reportDate}</div>
              <div className="text-slate-500">{it.notes}</div>
            </div>
            <div className="flex flex-col items-end gap-2 shrink-0">
              {it.photoDataUrl && <img src={it.photoDataUrl} alt="Inspection attachment" className="w-14 h-14 object-cover rounded border" />}
              <button type="button" onClick={() => void removeItem(it.id)} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export function renderBatch16PropertyPartA(props: ToolComponentProps): React.ReactElement | null {
  const {showToast} = useApp();
  const k = props.tool.componentKey;
  if (!['b16-1551', 'b16-1552', 'b16-1553', 'b16-1554', 'b16-1555', 'b16-1556', 'b16-1557', 'b16-1558', 'b16-1559', 'b16-1560', 'b16-1561', 'b16-1562'].includes(k)) return null;
  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      {k === 'b16-1551' && (
        <GenericCrudRegister
          store="business"
          kind="b16_prop_portfolio"
          title="Property Portfolio Register"
          filenamePrefix="property-portfolio"
          fields={[
            {key: 'propertyCode', label: 'Property Code', required: true, defaultValue: makeB14Id('P').slice(0, 6).toUpperCase()},
            {key: 'propertyName', label: 'Building / Property Name', required: true},
            {key: 'propertyType', label: 'Type', type: 'select', options: ['Residential Block', 'Commercial Office', 'Retail Space', 'Warehouse', 'Mixed-Use']},
            {key: 'cityAddress', label: 'Address / Location', required: true},
            {key: 'totalUnits', label: 'Unit Count', type: 'number', defaultValue: 1},
            {key: 'ownerEntity', label: 'Owner / Landlord'},
          ]}
        />
      )}
      {k === 'b16-1552' && (
        <GenericCrudRegister
          store="business"
          kind="b16_prop_unit"
          title="Property Unit Register"
          filenamePrefix="property-units"
          fields={[
            {key: 'propertyName', label: 'Property', required: true},
            {key: 'unitLabel', label: 'Unit / Suite No', required: true},
            {key: 'floor', label: 'Floor', defaultValue: '1'},
            {key: 'areaSqM', label: 'Floor Area (sq m)', type: 'number', required: true, defaultValue: 65},
            {key: 'monthlyRent', label: 'Target Monthly Rent', type: 'number', defaultValue: 1500},
            {key: 'status', label: 'Occupancy Status', type: 'select', options: ['Occupied', 'Vacant', 'Maintenance', 'Reserved']},
          ]}
        />
      )}
      {k === 'b16-1553' && (
        <B15PrivacyPinGate configKey="pin_b16_prop_tenant" label="Tenant Register" notice="Personal tenant contact and deposit records guarded by optional local PIN lock.">
          <GenericCrudRegister
            store="contacts"
            kind="b16_prop_tenant"
            title="Tenant Register"
            filenamePrefix="tenant-register"
            fields={[
              {key: 'tenantName', label: 'Tenant Full Name', required: true},
              {key: 'unitLabel', label: 'Assigned Unit', required: true},
              {key: 'phone', label: 'Phone'},
              {key: 'email', label: 'Email'},
              {key: 'idLast4', label: 'Govt ID Last 4 (Masked)', maskDisplay: true},
              {key: 'depositHeld', label: 'Security Deposit Held', type: 'number', defaultValue: 0},
              {key: 'status', label: 'Status', type: 'select', options: ['Active', 'Notice Given', 'Moved Out']},
            ]}
          />
        </B15PrivacyPinGate>
      )}
      {k === 'b16-1554' && (
        <GenericCrudRegister
          store="business"
          kind="b16_prop_tenancy"
          title="Tenancy Agreement Register"
          filenamePrefix="tenancy-agreements"
          notice="Administrative record of tenancy dates and terms only — does not constitute legal advice or enforceable e-signatures."
          fields={[
            {key: 'leaseRef', label: 'Agreement Ref', required: true},
            {key: 'tenantName', label: 'Tenant', required: true},
            {key: 'unitLabel', label: 'Property / Unit', required: true},
            {key: 'startDate', label: 'Start Date', type: 'date', defaultValue: todayYmd()},
            {key: 'endDate', label: 'End Date', type: 'date', required: true, defaultValue: todayYmd()},
            {key: 'monthlyRent', label: 'Contract Monthly Rent', type: 'number', defaultValue: 1500},
            {key: 'status', label: 'Status', type: 'select', options: ['Active', 'Renewal Due', 'Expired', 'Terminated']},
          ]}
          extraBadges={(it) => {
            const left = daysBetweenYmd(todayYmd(), String(it.endDate || todayYmd()));
            return <span className={`px-2 py-0.5 rounded font-mono ${left <= 30 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'}`}>{left}d left</span>;
          }}
        />
      )}
      {k === 'b16-1555' && (
        <GenericCrudRegister
          store="finance"
          kind="b16_prop_rent_ledger"
          title="Rent Collection Ledger"
          filenamePrefix="rent-ledger"
          fields={[
            {key: 'receiptNo', label: 'Receipt / Invoice Ref', required: true},
            {key: 'tenantName', label: 'Tenant Name', required: true},
            {key: 'unitLabel', label: 'Unit', required: true},
            {key: 'dueDateYmd', label: 'Due Date', type: 'date', required: true, defaultValue: todayYmd()},
            {key: 'billedAmount', label: 'Billed Rent + Charges', type: 'number', required: true, defaultValue: 1500},
            {key: 'paidAmount', label: 'Amount Received', type: 'number', required: true, defaultValue: 0},
            {key: 'paidDate', label: 'Last Payment Date', type: 'date'},
          ]}
          extraBadges={(it) => {
            const bal = Math.max(0, Number(it.billedAmount || 0) - Number(it.paidAmount || 0));
            return <span className={`px-2 py-0.5 rounded font-mono ${bal <= 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{bal <= 0 ? 'Paid' : `Bal ${bal.toFixed(2)}`}</span>;
          }}
        />
      )}
      {k === 'b16-1556' && <RentalArrearsTool />}
      {k === 'b16-1557' && <LeaseEscalationTool />}
      {k === 'b16-1558' && (
        <GenericCrudRegister
          store="business"
          kind="b16_prop_inspection_sched"
          title="Property Inspection Scheduler"
          filenamePrefix="inspection-schedule"
          fields={[
            {key: 'propertyUnit', label: 'Property / Unit', required: true},
            {key: 'inspectionType', label: 'Type', type: 'select', options: ['Move-In', 'Routine Quarterly', 'Move-Out', 'Safety Audit', 'Maintenance Follow-up']},
            {key: 'scheduledDate', label: 'Inspection Date', type: 'date', required: true, defaultValue: todayYmd()},
            {key: 'inspector', label: 'Inspector / Manager', required: true},
            {key: 'status', label: 'Status', type: 'select', options: ['Scheduled', 'Confirmed', 'Completed', 'Rescheduled']},
          ]}
          extraBadges={(it) => (
            <button
              type="button"
              onClick={() => {
                void createSharedReminderB14({title: `Property Inspection: ${it.propertyUnit}`, description: `${it.inspectionType} by ${it.inspector}`, date: String(it.scheduledDate)});
                showToast('Reminder scheduled.', 'success');
              }}
              className="px-2 py-0.5 rounded bg-blue-100 text-blue-700"
            >
              +Reminder
            </button>
          )}
        />
      )}
      {k === 'b16-1559' && <ConditionReportTool />}
      {k === 'b16-1560' && (
        <GenericCrudRegister
          store="business"
          kind="b16_prop_defect"
          title="Property Defect Register"
          filenamePrefix="property-defects"
          fields={[
            {key: 'defectCode', label: 'Defect Ref', required: true},
            {key: 'unitArea', label: 'Property / Unit / Area', required: true},
            {key: 'description', label: 'Defect Description', required: true},
            {key: 'severity', label: 'Severity', type: 'select', options: ['Critical', 'High', 'Medium', 'Low']},
            {key: 'workOrderRef', label: 'Linked Work Order Ref'},
            {key: 'status', label: 'Status', type: 'select', options: ['Open', 'Assigned', 'In Repair', 'Resolved', 'Verified']},
          ]}
        />
      )}
      {k === 'b16-1561' && (
        <GenericCrudRegister
          store="business"
          kind="b16_prop_workorder"
          title="Facility Work Order Manager"
          filenamePrefix="facility-work-orders"
          fields={[
            {key: 'woNumber', label: 'Work Order #', required: true},
            {key: 'location', label: 'Building / Area', required: true},
            {key: 'taskTitle', label: 'Work Description', required: true},
            {key: 'vendorOrTech', label: 'Assignee / Contractor', required: true},
            {key: 'priority', label: 'Priority', type: 'select', options: ['Emergency', 'Urgent', 'Routine', 'Scheduled']},
            {key: 'dueDate', label: 'Target Date', type: 'date', defaultValue: todayYmd()},
            {key: 'status', label: 'Status', type: 'select', options: ['Open', 'Dispatched', 'In Progress', 'Completed', 'Closed']},
          ]}
        />
      )}
      {k === 'b16-1562' && (
        <GenericCrudRegister
          store="finance"
          kind="b16_prop_maint_cost"
          title="Facility Maintenance Cost Register"
          filenamePrefix="maintenance-costs"
          fields={[
            {key: 'woRef', label: 'Work Order / Asset Ref', required: true},
            {key: 'propertyUnit', label: 'Property / Unit', required: true},
            {key: 'dateYmd', label: 'Expense Date', type: 'date', defaultValue: todayYmd()},
            {key: 'costType', label: 'Cost Category', type: 'select', options: ['Labour', 'Materials / Parts', 'External Service', 'Emergency Callout']},
            {key: 'amount', label: 'Amount', type: 'number', required: true, defaultValue: 0},
            {key: 'vendor', label: 'Vendor / Supplier'},
          ]}
          summaryMetrics={(items) => [
            {label: 'Entries', value: items.length},
            {label: 'Total Spend', value: items.reduce((s, i) => s + Number(i.amount || 0), 0).toFixed(2)},
          ]}
        />
      )}
    </ToolShell>
  );
}
