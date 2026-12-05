import React, {useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {createSharedReminderB14, daysBetweenYmd, escHtml, todayYmd} from '../../utils/batch14Shared';
import {buildHtmlDocumentBlob, GenericCrudRegister, MiniBarSvgChart, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {
  analyzeTechnicianWorkload,
  calcLicenceUtilization,
  checkActiveAssetAssignment,
  classifyIncidentPriority,
  evaluateSlaTargets,
  type ImpactLevel,
  type UrgencyLevel,
} from './batch18ItDeskEngines';

const IncidentClassifierTool: React.FC = () => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string; incidentRef: string; impact: ImpactLevel; urgency: UrgencyLevel; priority: string; responseMin: number; resolutionHr: number}>('business', 'b18_it_priority_log');
  const [incidentRef, setIncidentRef] = useState('INC-2026-041');
  const [impact, setImpact] = useState<ImpactLevel>('High');
  const [urgency, setUrgency] = useState<UrgencyLevel>('Medium');

  const res = useMemo(() => classifyIncidentPriority(impact, urgency), [impact, urgency]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Configurable ITIL-style Impact × Urgency operational priority guide — adapt thresholds to your internal SLA policy; does not replace contractual legal escalation agreements." tone="blue" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Incident Ref</span><input value={incidentRef} onChange={(e) => setIncidentRef(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Business Impact</span><select value={impact} onChange={(e) => setImpact(e.target.value as ImpactLevel)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="High">High (Org-wide / Multi-team)</option><option value="Medium">Medium (Department / Key Workflow)</option><option value="Low">Low (Single User)</option></select></label>
        <label className="space-y-1"><span className="text-slate-500">Urgency</span><select value={urgency} onChange={(e) => setUrgency(e.target.value as UrgencyLevel)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="High">High (Work Stopped)</option><option value="Medium">Medium (Degraded / Workaround)</option><option value="Low">Low (Planned / Minor)</option></select></label>
        <div className="sm:col-span-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] text-slate-500">Classified Priority</div>
            <div className="text-base font-bold text-blue-700 dark:text-blue-400">{res.priority}</div>
            <div className="text-slate-600 dark:text-slate-300">Target Response: <strong>{res.responseMinutes} min</strong> · Target Resolution: <strong>{res.resolutionHours} h</strong> · {res.escalation}</div>
          </div>
          <button type="button" onClick={async () => {
            await saveItem({incidentRef, impact, urgency, priority: res.priority, responseMin: res.responseMinutes, resolutionHr: res.resolutionHours});
            showToast('Classification saved to local log.', 'success');
          }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Log Classification</button>
        </div>
      </div>
      {items.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-semibold">Recent Classifications ({items.length})</div>
          {items.map((it) => (
            <div key={it.id} className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-1.5">
              <span><strong>{it.incidentRef}</strong> · Impact: {it.impact} × Urgency: {it.urgency} → <strong>{it.priority}</strong> ({it.responseMin}m / {it.resolutionHr}h)</span>
              <button type="button" onClick={() => void removeItem(it.id)} className="text-rose-600">Remove</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const TechnicianPlannerTool: React.FC = () => {
  const {items: ticketRows} = useLocalKindStore<{id: string; kind: string; assignedTo?: string; priority?: string; status?: string}>('business', 'b18_it_tickets');
  const [dailyCap, setDailyCap] = useState(8);
  const {items: assignments, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string; technician: string; taskTitle: string; estHours: number; status: string}>('business', 'b18_it_tech_assign');
  const [technician, setTechnician] = useState('Sam Patel');
  const [taskTitle, setTaskTitle] = useState('Workstation OS Patching & VPN Setup');
  const [estHours, setEstHours] = useState(3);
  const [status, setStatus] = useState('Assigned');
  const {showToast} = useApp();

  const merged = [
    ...assignments.map((a) => ({technician: a.technician, estHours: Number(a.estHours || 0), status: a.status})),
    ...ticketRows.map((t) => ({
      technician: String(t.assignedTo || 'Unassigned'),
      estHours: t.priority === 'Critical' ? 4 : t.priority === 'High' ? 2.5 : 1.5,
      status: String(t.status || 'Open'),
    })),
  ];
  const workload = analyzeTechnicianWorkload(merged, dailyCap);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
        <label className="space-y-1"><span className="text-slate-500">Technician</span><input value={technician} onChange={(e) => setTechnician(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1 sm:col-span-2"><span className="text-slate-500">Task / Ticket</span><input value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Est. Hours</span><input type="number" step="0.5" value={estHours} onChange={(e) => setEstHours(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Status</span><select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Assigned</option><option>In Progress</option><option>Resolved</option></select></label>
        <div className="sm:col-span-5 flex flex-wrap justify-between items-center gap-2">
          <label className="flex items-center gap-2">Daily Capacity Threshold (hrs): <input type="number" value={dailyCap} onChange={(e) => setDailyCap(Math.max(1, Number(e.target.value)))} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <button type="button" onClick={async () => {
            await saveItem({technician, taskTitle, estHours, status});
            showToast('Technician assignment saved.', 'success');
          }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Assign Task</button>
        </div>
      </div>

      {workload.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-semibold">Technician Workload Summary</div>
            {workload.map((w) => (
              <div key={w.technician} className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-1.5">
                <span><strong>{w.technician}</strong> ({w.activeCount} active items)</span>
                <span className={`px-2 py-0.5 rounded font-mono ${w.overloaded ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
                  {w.activeHours}h / {dailyCap}h {w.overloaded ? 'OVERLOADED' : 'OK'}
                </span>
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-semibold">Active Workload Hours by Technician</div>
            <MiniBarSvgChart unit="h" data={workload.map((w) => ({label: w.technician, value: w.activeHours, color: w.overloaded ? '#e11d48' : '#2563eb'}))} />
          </div>
        </div>
      )}

      {assignments.map((a) => (
        <div key={a.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex justify-between items-center">
          <span><strong>{a.technician}</strong> — {a.taskTitle} ({a.estHours}h · {a.status})</span>
          <button type="button" onClick={() => void removeItem(a.id)} className="text-rose-600">Remove</button>
        </div>
      ))}
    </div>
  );
};

const SlaTargetTrackerTool: React.FC = () => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string; ticketRef: string; priority: string; targetResponseMin: number; actualResponseMin: number; targetResolutionHr: number; actualResolutionHr: number}>('business', 'b18_it_sla_logs');
  const [ticketRef, setTicketRef] = useState('TKT-1088');
  const [priority, setPriority] = useState('P2 - High');
  const [targetResponseMin, setTargetResponseMin] = useState(30);
  const [actualResponseMin, setActualResponseMin] = useState(22);
  const [targetResolutionHr, setTargetResolutionHr] = useState(8);
  const [actualResolutionHr, setActualResolutionHr] = useState(6.5);

  const summary = useMemo(() => evaluateSlaTargets(items), [items]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Local SLA target tracker only — not a live ticketing webhook or contractual legal SLA enforcement engine." tone="blue" />
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (!ticketRef.trim()) { showToast('Ticket Ref required.', 'error'); return; }
        await saveItem({ticketRef, priority, targetResponseMin, actualResponseMin, targetResolutionHr, actualResolutionHr});
        showToast('SLA record logged.', 'success');
      }} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-3 items-end">
        <label className="space-y-1"><span className="text-slate-500">Ticket Ref *</span><input value={ticketRef} onChange={(e) => setTicketRef(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Priority</span><select value={priority} onChange={(e) => setPriority(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>P1 - Critical</option><option>P2 - High</option><option>P3 - Medium</option><option>P4 - Low</option></select></label>
        <label className="space-y-1"><span className="text-slate-500">Resp Target (m)</span><input type="number" value={targetResponseMin} onChange={(e) => setTargetResponseMin(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Resp Actual (m)</span><input type="number" value={actualResponseMin} onChange={(e) => setActualResponseMin(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Res Target (h)</span><input type="number" step="0.5" value={targetResolutionHr} onChange={(e) => setTargetResolutionHr(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Res Actual (h)</span><input type="number" step="0.5" value={actualResolutionHr} onChange={(e) => setActualResolutionHr(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <div className="col-span-2 sm:col-span-6 flex gap-2">
          <button type="submit" className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Add SLA Measurement</button>
          <button type="button" onClick={async () => {
            const bytes = await generateStructuredPdf('IT SLA Target Compliance Report', `${summary.total} logged tickets`, [{
              heading: `Overall Pass: ${summary.overallRatePct}% | Response: ${summary.responseRatePct}% | Resolution: ${summary.resolutionRatePct}%`,
              lines: summary.rows.map((r) => `${r.ticketRef} (${r.priority}): Resp ${r.actualResponseMin}/${r.targetResponseMin}m, Res ${r.actualResolutionHr}/${r.targetResolutionHr}h -> ${r.overallMet ? 'MET' : 'BREACHED'}`),
            }]);
            downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'it-sla-report.pdf');
          }} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Export PDF</button>
        </div>
      </form>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Measured Tickets</div><div className="text-lg font-bold font-mono">{summary.total}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Response Compliance</div><div className="text-lg font-bold font-mono text-emerald-600">{summary.responseRatePct}%</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Resolution Compliance</div><div className="text-lg font-bold font-mono text-blue-600">{summary.resolutionRatePct}%</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Overall SLA Met</div><div className="text-lg font-bold font-mono">{summary.overallRatePct}%</div></div>
      </div>
      {summary.rows.map((r) => (
        <div key={r.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex justify-between items-center">
          <span><strong>{r.ticketRef}</strong> ({r.priority}) — Resp {r.actualResponseMin}/{r.targetResponseMin}m · Res {r.actualResolutionHr}/{r.targetResolutionHr}h</span>
          <div className="flex items-center gap-2">
            <span className={`px-2 py-0.5 rounded font-semibold ${r.overallMet ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{r.overallMet ? 'SLA MET' : 'BREACHED'}</span>
            <button type="button" onClick={() => void removeItem(r.id)} className="text-rose-600">Remove</button>
          </div>
        </div>
      ))}
    </div>
  );
};

export function renderBatch18ItDeskPartA(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  const {showToast} = useApp();
  if (!['b18-1776', 'b18-1777', 'b18-1778', 'b18-1779', 'b18-1780', 'b18-1781', 'b18-1782', 'b18-1783', 'b18-1784', 'b18-1785', 'b18-1786', 'b18-1787', 'b18-1788'].includes(k)) {
    return null;
  }

  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      {k === 'b18-1776' && (
        <GenericCrudRegister
          store="business"
          kind="b18_it_tickets"
          title="IT Support Ticket Manager"
          filenamePrefix="it-support-tickets"
          fields={[
            {key: 'ticketRef', label: 'Ticket Ref #', required: true},
            {key: 'requester', label: 'Requester / Dept', required: true},
            {key: 'category', label: 'Category', type: 'select', options: ['Hardware', 'Software', 'Network / VPN', 'Access / Identity', 'Email / Collaboration']},
            {key: 'priority', label: 'Priority', type: 'select', options: ['Critical', 'High', 'Medium', 'Low']},
            {key: 'assignedTo', label: 'Assigned Technician'},
            {key: 'status', label: 'Status', type: 'select', options: ['Open', 'In Progress', 'Waiting on User', 'Resolved', 'Closed']},
            {key: 'summary', label: 'Issue & Resolution Summary', type: 'textarea', required: true},
          ]}
          validateBeforeSave={(draft, existing) => {
            const ref = String(draft.ticketRef || '').trim().toUpperCase();
            return existing.some((e) => String(e.ticketRef || '').trim().toUpperCase() === ref) ? `Ticket Ref ${draft.ticketRef} already exists.` : null;
          }}
        />
      )}
      {k === 'b18-1777' && <IncidentClassifierTool />}
      {k === 'b18-1778' && (
        <GenericCrudRegister
          store="business"
          kind="b18_it_catalogue"
          title="IT Service Request Catalogue"
          filenamePrefix="it-service-catalogue"
          fields={[
            {key: 'serviceCode', label: 'Catalogue ID', required: true},
            {key: 'serviceName', label: 'Service Offering', required: true},
            {key: 'category', label: 'Category', type: 'select', options: ['Hardware Provisioning', 'Software Access', 'Network & VPN', 'Account Lifecycle', 'Workspace Setup']},
            {key: 'slaHours', label: 'Expected Fulfilment (hrs)', type: 'number', defaultValue: 24},
            {key: 'approvalsRequired', label: 'Required Approvals', defaultValue: 'Line Manager + IT Lead'},
            {key: 'prerequisites', label: 'Prerequisites / Checklist', type: 'textarea'},
          ]}
          headerActions={
            <button type="button" onClick={() => downloadBlob(buildHtmlDocumentBlob('IT Service Request Catalogue', `<h1>Standard IT Service Catalogue</h1><p>Use the Service Request Workflow Manager (#1779) to process fulfilment stages locally.</p>`), 'it-catalogue-summary.html')} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">HTML Sheet</button>
          }
        />
      )}
      {k === 'b18-1779' && (
        <GenericCrudRegister
          store="business"
          kind="b18_it_sr_workflow"
          title="IT Service Request Workflow Manager"
          filenamePrefix="it-service-requests"
          fields={[
            {key: 'requestRef', label: 'Request #', required: true},
            {key: 'requester', label: 'Requester', required: true},
            {key: 'serviceItem', label: 'Requested Service', required: true},
            {key: 'approver', label: 'Approver Name'},
            {key: 'stage', label: 'Workflow Stage', type: 'select', options: ['Submitted', 'Manager Approval Pending', 'Approved - IT Provisioning', 'Verification', 'Completed', 'Rejected']},
            {key: 'auditNotes', label: 'Fulfilment & Sign-off Notes', type: 'textarea'},
          ]}
        />
      )}
      {k === 'b18-1780' && <TechnicianPlannerTool />}
      {k === 'b18-1781' && <SlaTargetTrackerTool />}
      {k === 'b18-1782' && (
        <GenericCrudRegister
          store="business"
          kind="b18_it_assets"
          title="IT Asset Register"
          filenamePrefix="it-asset-register"
          fields={[
            {key: 'assetTag', label: 'Asset Tag *', required: true},
            {key: 'serialNo', label: 'Manufacturer Serial #'},
            {key: 'assetType', label: 'Category', type: 'select', options: ['Laptop', 'Desktop Workstation', 'Monitor', 'Printer / MFP', 'Mobile / Tablet', 'Server / Rack', 'Peripheral']},
            {key: 'model', label: 'Make & Model', required: true},
            {key: 'purchaseDate', label: 'Purchase Date', type: 'date', defaultValue: todayYmd()},
            {key: 'purchaseCost', label: 'Unit Value ($)', type: 'number', defaultValue: 1200},
            {key: 'status', label: 'Lifecycle Status', type: 'select', options: ['In Stock', 'Assigned', 'In Repair', 'Retired', 'Disposed']},
          ]}
          validateBeforeSave={(draft, existing) => {
            const tag = String(draft.assetTag || '').trim().toUpperCase();
            return existing.some((e) => String(e.assetTag || '').trim().toUpperCase() === tag) ? `Asset Tag ${draft.assetTag} already exists.` : null;
          }}
          summaryMetrics={(items) => [
            {label: 'Total Assets', value: items.length},
            {label: 'Active / Assigned', value: items.filter((i) => i.status === 'Assigned' || i.status === 'In Stock').length},
            {label: 'Book Value ($)', value: items.reduce((a, b) => a + Number(b.purchaseCost || 0), 0).toFixed(2)},
          ]}
        />
      )}
      {k === 'b18-1783' && (
        <GenericCrudRegister
          store="business"
          kind="b18_it_asset_assign"
          title="IT Asset Assignment Manager"
          filenamePrefix="it-asset-assignments"
          fields={[
            {key: 'assetTag', label: 'Asset Tag', required: true},
            {key: 'assignedUser', label: 'Assigned Staff / Dept', required: true},
            {key: 'issueDate', label: 'Issued Date', type: 'date', defaultValue: todayYmd()},
            {key: 'conditionNote', label: 'Handover Condition', defaultValue: 'Good - Charger Included'},
            {key: 'status', label: 'Assignment State', type: 'select', options: ['Checked Out', 'Returned', 'Transferred']},
          ]}
          validateBeforeSave={(draft, existing) =>
            checkActiveAssetAssignment(
              {assetTag: String(draft.assetTag || ''), status: String(draft.status || '')},
              existing.map((e) => ({id: e.id, assetTag: String(e.assetTag || ''), status: String(e.status || '')}))
            )
          }
        />
      )}
      {k === 'b18-1784' && (
        <GenericCrudRegister
          store="business"
          kind="b18_it_warranty"
          title="IT Asset Warranty Tracker"
          filenamePrefix="it-asset-warranties"
          fields={[
            {key: 'assetTag', label: 'Asset Tag', required: true},
            {key: 'vendor', label: 'Vendor / Care Plan', required: true},
            {key: 'coverageType', label: 'Coverage Tier', defaultValue: 'Next-Business-Day On-Site'},
            {key: 'warrantyEnd', label: 'Warranty End Date', type: 'date', required: true, defaultValue: todayYmd()},
            {key: 'supportRef', label: 'Contract / Service Code'},
          ]}
          extraBadges={(it) => {
            const d = daysBetweenYmd(todayYmd(), String(it.warrantyEnd || todayYmd()));
            return (
              <button type="button" onClick={() => { void createSharedReminderB14({title: `IT Warranty Expiry: ${it.assetTag}`, description: String(it.vendor || ''), date: String(it.warrantyEnd || todayYmd())}); showToast('Warranty reminder created.', 'success'); }} className={`px-2 py-0.5 rounded font-mono ${d <= 30 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
                {d}d (+Rem)
              </button>
            );
          }}
        />
      )}
      {k === 'b18-1785' && (
        <GenericCrudRegister
          store="business"
          kind="b18_it_licences"
          title="IT Software Licence Register"
          filenamePrefix="it-software-licences"
          notice="Administrative software entitlement ledger ONLY — do NOT store private activation keys or assume automated vendor audit compliance."
          fields={[
            {key: 'softwareName', label: 'Software / SaaS Product', required: true},
            {key: 'vendor', label: 'Vendor', required: true},
            {key: 'licenceModel', label: 'Model', type: 'select', options: ['Named Seat Subscription', 'Concurrent Floating', 'Perpetual', 'Site / Enterprise', 'Open Source']},
            {key: 'purchasedSeats', label: 'Purchased Seats', type: 'number', required: true, defaultValue: 25},
            {key: 'assignedSeats', label: 'Assigned Seats', type: 'number', required: true, defaultValue: 20},
            {key: 'renewalDate', label: 'Renewal Date', type: 'date', defaultValue: todayYmd()},
            {key: 'annualCost', label: 'Annual Cost ($)', type: 'number', defaultValue: 1500},
          ]}
          extraBadges={(it) => {
            const util = calcLicenceUtilization(Number(it.purchasedSeats || 0), Number(it.assignedSeats || 0));
            return (
              <span className={`px-2 py-0.5 rounded font-mono ${util.overAllocated ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
                {util.utilizationPct}% ({util.overAllocated ? `OVER +${Math.abs(util.availableSeats)}` : `${util.availableSeats} free`})
              </span>
            );
          }}
        />
      )}
      {k === 'b18-1786' && (
        <GenericCrudRegister
          store="business"
          kind="b18_it_installs"
          title="Software Installation Register"
          filenamePrefix="software-installations"
          notice="Manual software installation inventory ONLY — does NOT scan host machines automatically or enforce MDM profiles."
          fields={[
            {key: 'assetTag', label: 'Device Asset Tag', required: true},
            {key: 'softwareName', label: 'Installed Application', required: true},
            {key: 'version', label: 'Version', defaultValue: '2026.1'},
            {key: 'installedDate', label: 'Installed Date', type: 'date', defaultValue: todayYmd()},
            {key: 'entitlementCheck', label: 'Approval Status', type: 'select', options: ['Approved & Licensed', 'Freeware Approved', 'Pending Review', 'Remove / Unauthorised']},
          ]}
          extraBadges={(it) => (
            <span className={`px-2 py-0.5 rounded ${String(it.entitlementCheck || '').includes('Unauthorised') ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-700'}`}>{String(it.entitlementCheck || '')}</span>
          )}
        />
      )}
      {k === 'b18-1787' && (
        <GenericCrudRegister
          store="business"
          kind="b18_it_device_maint"
          title="IT Device Maintenance Register"
          filenamePrefix="it-device-maintenance"
          fields={[
            {key: 'assetTag', label: 'Asset Tag', required: true},
            {key: 'issueSummary', label: 'Repair / Service Summary', required: true},
            {key: 'serviceType', label: 'Type', type: 'select', options: ['Preventive Service', 'Hardware Repair', 'Warranty RMA', 'Battery / Component Swap']},
            {key: 'repairCost', label: 'Cost ($)', type: 'number', defaultValue: 0},
            {key: 'serviceDate', label: 'Service Date', type: 'date', defaultValue: todayYmd()},
            {key: 'status', label: 'Status', type: 'select', options: ['Scheduled', 'At Repair Bench', 'Vendor RMA', 'Returned to Service']},
          ]}
        />
      )}
      {k === 'b18-1788' && (
        <GenericCrudRegister
          store="business"
          kind="b18_it_loans"
          title="IT Device Loan Register"
          filenamePrefix="it-device-loans"
          fields={[
            {key: 'assetTag', label: 'Loaner Asset Tag', required: true},
            {key: 'borrower', label: 'Borrower Name / Dept', required: true},
            {key: 'issueDate', label: 'Checked Out', type: 'date', defaultValue: todayYmd()},
            {key: 'dueDate', label: 'Due Return Date', type: 'date', required: true, defaultValue: todayYmd()},
            {key: 'status', label: 'Loan Status', type: 'select', options: ['Loaned Out', 'Returned', 'Overdue Follow-Up']},
          ]}
          validateBeforeSave={(draft, existing) =>
            checkActiveAssetAssignment(
              {assetTag: String(draft.assetTag || ''), status: String(draft.status || '')},
              existing.map((e) => ({id: e.id, assetTag: String(e.assetTag || ''), status: String(e.status || '')}))
            )
          }
          extraBadges={(it) => {
            const d = daysBetweenYmd(todayYmd(), String(it.dueDate || todayYmd()));
            const active = it.status === 'Loaned Out';
            return <span className={`px-2 py-0.5 rounded font-mono ${active && d < 0 ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-700'}`}>{active ? `${d}d due` : String(it.status)}</span>;
          }}
        />
      )}
    </ToolShell>
  );
}
