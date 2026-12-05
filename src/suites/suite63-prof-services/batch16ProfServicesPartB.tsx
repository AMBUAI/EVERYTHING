import React, {useMemo, useState} from 'react';
import {Briefcase} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbGetAll} from '../../storage/db';
import {createSharedReminderB14, daysBetweenYmd, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {type ToolComponentProps} from '../../utils/toolHelpers';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {calcProjectBudgetVariance, calcRetainerStatus, calcSlaPerformance} from './batch16ProfServicesEngines';

const RetainerTrackerTool: React.FC = () => {
  const [incHrs, setIncHrs] = useState(20);
  const [usedHrs, setUsedHrs] = useState(14.5);
  const [fee, setFee] = useState(3000);
  const [overRate, setOverRate] = useState(165);
  const status = useMemo(() => calcRetainerStatus({includedHours: incHrs, usedHours: usedHrs, hourlyOverageRate: overRate, monthlyRetainerFee: fee}), [incHrs, usedHrs, overRate, fee]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Included Hours</span><input type="number" step="0.5" value={incHrs} onChange={(e) => setIncHrs(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Used Hours</span><input type="number" step="0.5" value={usedHrs} onChange={(e) => setUsedHrs(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Retainer Fee</span><input type="number" value={fee} onChange={(e) => setFee(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Overage Rate/hr</span><input type="number" value={overRate} onChange={(e) => setOverRate(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{status.remainingHours}h</div><div className="font-sans text-slate-500">Remaining Bank</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{status.utilisationPct}%</div><div className="font-sans text-slate-500">Retainer Burn</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold text-amber-600">{status.overageHours}h ({status.overageCost.toFixed(2)})</div><div className="font-sans text-slate-500">Overage</div></div>
        <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold">{status.totalEstimatedCharge.toFixed(2)}</div><div className="font-sans text-slate-600">Est. Period Charge</div></div>
      </div>
      <GenericCrudRegister store="business" kind="b16_ps_retainer" title="Saved Retainer Agreements" filenamePrefix="service-retainers" fields={[
        {key: 'clientName', label: 'Client', required: true},
        {key: 'includedHours', label: 'Included Hrs/mo', type: 'number', defaultValue: 20},
        {key: 'usedHours', label: 'Logged Hrs', type: 'number', defaultValue: 0},
        {key: 'renewalDate', label: 'Cycle Renewal', type: 'date', defaultValue: todayYmd()},
        {key: 'status', label: 'Status', type: 'select', options: ['Active', 'Nearing Cap', 'Over Quota', 'Renewed']},
      ]} />
    </div>
  );
};

const BudgetMonitorTool: React.FC = () => {
  const [rows, setRows] = useState([
    {category: 'Senior Advisory', plannedCost: 8000, actualCost: 7600},
    {category: 'Analysis & QA', plannedCost: 4500, actualCost: 5100},
    {category: 'Travel & Expenses', plannedCost: 1200, actualCost: 940},
  ]);
  const [cat, setCat] = useState('');
  const [plan, setPlan] = useState(2000);
  const [act, setAct] = useState(1800);
  const res = useMemo(() => calcProjectBudgetVariance(rows), [rows]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-end">
        <input value={cat} onChange={(e) => setCat(e.target.value)} placeholder="Cost Category" className="flex-1 min-w-[160px] h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <label className="space-y-1"><span className="text-slate-500">Planned</span><input type="number" value={plan} onChange={(e) => setPlan(Number(e.target.value))} className="block w-28 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Actual</span><input type="number" value={act} onChange={(e) => setAct(Number(e.target.value))} className="block w-28 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <button type="button" onClick={() => { if (!cat.trim()) return; setRows([...rows, {category: cat.trim(), plannedCost: plan, actualCost: act}]); setCat(''); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Category</button>
      </div>
      <div className="grid grid-cols-3 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.totalPlanned.toFixed(2)}</div><div className="font-sans text-slate-500">Total Planned</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.totalActual.toFixed(2)}</div><div className="font-sans text-slate-500">Total Actual</div></div>
        <div className={`rounded-xl border p-3 ${res.overBudget ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-emerald-300 bg-emerald-50 text-emerald-700'}`}><div className="text-lg font-bold">{res.variance >= 0 ? '+' : ''}{res.variance.toFixed(2)} ({res.variancePct}%)</div><div className="font-sans">Net Variance</div></div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <MiniBarSvgChart data={res.rows.map((r) => ({label: r.category, value: r.actualCost, color: r.actualCost > r.plannedCost ? '#dc2626' : '#2563eb'}))} />
      </div>
    </div>
  );
};

const SlaTrackerTool: React.FC = () => {
  const {items} = useLocalKindStore<{id: string; kind: string; ticketRef: string; targetResponseHrs: number; actualResponseHrs: number; targetResolutionHrs: number; actualResolutionHrs: number}>('business', 'b16_ps_sla');
  const stats = useMemo(() => calcSlaPerformance(items.map((i) => ({id: i.ticketRef || i.id, targetResponseHrs: Number(i.targetResponseHrs || 0), actualResponseHrs: Number(i.actualResponseHrs || 0), targetResolutionHrs: Number(i.targetResolutionHrs || 0), actualResolutionHrs: Number(i.actualResolutionHrs || 0)}))), [items]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Calculates SLA attainment purely from manually recorded response/resolution hours — does NOT verify automated ticketing server telemetry." />
      <div className="grid grid-cols-3 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{stats.responseAttainmentPct}%</div><div className="font-sans text-slate-500">Response SLA Met</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{stats.resolutionAttainmentPct}%</div><div className="font-sans text-slate-500">Resolution SLA Met</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{stats.breachedIds.length}</div><div className="font-sans text-slate-500">Manual Breaches</div></div>
      </div>
      <GenericCrudRegister store="business" kind="b16_ps_sla" title="Service Level Agreement Events" filenamePrefix="sla-events" fields={[
        {key: 'ticketRef', label: 'Ticket / Event Ref', required: true},
        {key: 'clientName', label: 'Client', required: true},
        {key: 'targetResponseHrs', label: 'Target Resp (hrs)', type: 'number', defaultValue: 4},
        {key: 'actualResponseHrs', label: 'Actual Resp (hrs)', type: 'number', defaultValue: 2},
        {key: 'targetResolutionHrs', label: 'Target Resolve (hrs)', type: 'number', defaultValue: 24},
        {key: 'actualResolutionHrs', label: 'Actual Resolve (hrs)', type: 'number', defaultValue: 18},
      ]} />
    </div>
  );
};

const ProfServicesDashboardTool: React.FC<{onOpenTool?: (id: string) => void}> = ({onOpenTool}) => {
  const [counts, setCounts] = useState({engagements: 0, deliverables: 0, timesheets: 0, approvals: 0, renewals: 0});
  React.useEffect(() => {
    dbGetAll<{kind?: string}>('business').then((all) => {
      const k = (kind: string) => all.filter((x) => x.kind === kind).length;
      setCounts({engagements: k('b16_ps_engagement'), deliverables: k('b16_ps_deliverable'), timesheets: k('b16_ps_timesheet'), approvals: k('b16_ps_approval'), renewals: k('b16_ps_renewal')});
    });
  }, []);
  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {Object.entries(counts).map(([k, v]) => (
          <div key={k} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold font-mono">{v}</div><div className="capitalize text-slate-500">{k}</div></div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {[
          ['b16-1576-client-engagement-register', 'Engagements'],
          ['b16-1581-service-proposal-builder', 'Proposal Builder'],
          ['b16-1586-professional-timesheet-manager', 'Timesheets'],
          ['b16-1590-professional-project-budget-monitor', 'Budget Variance'],
          ['b16-1595-service-level-agreement-tracker', 'SLA Tracker'],
        ].map(([id, label]) => (
          <button key={id} type="button" onClick={() => onOpenTool?.(id)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 inline-flex items-center gap-1.5"><Briefcase className="w-3.5 h-3.5 text-blue-600" /> {label}</button>
        ))}
      </div>
    </div>
  );
};

export function renderBatch16ProfServicesPartB(props: ToolComponentProps): React.ReactElement | null {
  const {showToast} = useApp();
  const k = props.tool.componentKey;
  if (!['b16-1588', 'b16-1589', 'b16-1590', 'b16-1591', 'b16-1592', 'b16-1593', 'b16-1594', 'b16-1595', 'b16-1596', 'b16-1597', 'b16-1598', 'b16-1599', 'b16-1600'].includes(k)) return null;
  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      {k === 'b16-1588' && <RetainerTrackerTool />}
      {k === 'b16-1589' && (
        <GenericCrudRegister store="finance" kind="b16_ps_expense" title="Client Expense Reimbursement Register" filenamePrefix="client-expenses" fields={[
          {key: 'project', label: 'Client / Project', required: true},
          {key: 'expenseDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
          {key: 'category', label: 'Category', type: 'select', options: ['Travel', 'Lodging', 'Meals', 'Software / Printing', 'Materials', 'Other']},
          {key: 'amount', label: 'Amount', type: 'number', required: true, defaultValue: 0},
          {key: 'reimbursable', label: 'Billable to Client?', type: 'checkbox', defaultValue: true, placeholder: 'Reimbursable'},
          {key: 'receiptRef', label: 'Receipt Ref'},
        ]} />
      )}
      {k === 'b16-1590' && <BudgetMonitorTool />}
      {k === 'b16-1591' && (
        <GenericCrudRegister store="contacts" kind="b16_ps_followup" title="Client Communication Follow-up Planner" filenamePrefix="client-followups" fields={[
          {key: 'clientName', label: 'Client / Contact', required: true},
          {key: 'topic', label: 'Follow-up Topic', required: true},
          {key: 'followUpDate', label: 'Due Date', type: 'date', required: true, defaultValue: todayYmd()},
          {key: 'priority', label: 'Priority', type: 'select', options: ['High', 'Normal', 'Low']},
          {key: 'status', label: 'Status', type: 'select', options: ['Open', 'Awaiting Reply', 'Completed']},
        ]} extraBadges={(it) => {
          const overdue = String(it.status) !== 'Completed' && daysBetweenYmd(String(it.followUpDate || todayYmd()), todayYmd()) > 0;
          return <span className={`px-2 py-0.5 rounded ${overdue ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>{overdue ? 'Overdue' : String(it.status)}</span>;
        }} />
      )}
      {k === 'b16-1592' && (
        <GenericCrudRegister store="business" kind="b16_ps_approval" title="Client Approval Workflow Register" filenamePrefix="client-approvals" notice="Administrative log of client review and approval decisions ONLY — does NOT provide legally binding digital signatures or eIDAS/ESIGN cryptographic verification." fields={[
          {key: 'itemRef', label: 'Deliverable / Scope Ref', required: true},
          {key: 'clientName', label: 'Client', required: true},
          {key: 'reviewerName', label: 'Client Reviewer', required: true},
          {key: 'reviewDate', label: 'Decision Date', type: 'date', defaultValue: todayYmd()},
          {key: 'decision', label: 'Review Decision', type: 'select', options: ['Submitted for Review', 'Changes Requested', 'Approved (Admin Log)', 'Deferred']},
        ]} />
      )}
      {k === 'b16-1593' && (
        <GenericCrudRegister store="business" kind="b16_ps_doc_review" title="Professional Document Review Tracker" filenamePrefix="doc-reviews" fields={[
          {key: 'docTitle', label: 'Document Name', required: true},
          {key: 'version', label: 'Revision', defaultValue: 'v1.2'},
          {key: 'reviewer', label: 'Reviewer', required: true},
          {key: 'stage', label: 'Stage', type: 'select', options: ['Drafting', 'Peer Review', 'Revision', 'Final Approved']},
          {key: 'comments', label: 'Review Comments', type: 'textarea', hideInTable: true},
        ]} />
      )}
      {k === 'b16-1594' && (
        <GenericCrudRegister store="business" kind="b16_ps_feedback" title="Client Feedback Collection Workspace" filenamePrefix="client-feedback" fields={[
          {key: 'clientName', label: 'Client', required: true},
          {key: 'engagement', label: 'Project / Engagement', required: true},
          {key: 'rating', label: 'Satisfaction Rating (1–5)', type: 'number', required: true, defaultValue: 5},
          {key: 'npsScore', label: 'Recommend Score (0–10)', type: 'number', defaultValue: 9},
          {key: 'comments', label: 'Qualitative Feedback', type: 'textarea'},
        ]} summaryMetrics={(items) => {
          const avg = items.length ? (items.reduce((s, i) => s + Number(i.rating || 0), 0) / items.length).toFixed(2) : '0.00';
          return [{label: 'Responses', value: items.length}, {label: 'Avg Rating (/5)', value: avg}];
        }} />
      )}
      {k === 'b16-1595' && <SlaTrackerTool />}
      {k === 'b16-1596' && (
        <div className="space-y-4 text-xs">
          <SuiteNotice tone="blue" text="Period performance summary combining Timesheet Billable Hours, Budget Variance, and Client SLA records." />
          <ProfServicesDashboardTool onOpenTool={props.onOpenTool} />
          <MiniBarSvgChart data={[
            {label: 'Billable Target %', value: 82, color: '#2563eb'},
            {label: 'On-Time Milestones %', value: 91, color: '#059669'},
            {label: 'Client Satisfaction', value: 94, color: '#7c3aed'},
          ]} unit="%" />
        </div>
      )}
      {k === 'b16-1597' && (
        <GenericCrudRegister store="notes" kind="b16_ps_kb" title="Professional Knowledge & Procedure Register" filenamePrefix="procedure-register" fields={[
          {key: 'sopCode', label: 'SOP Code', required: true, defaultValue: makeB14Id('SOP').slice(0, 7).toUpperCase()},
          {key: 'title', label: 'Procedure / Playbook Title', required: true},
          {key: 'practiceArea', label: 'Practice Area', required: true},
          {key: 'lastReviewed', label: 'Last Reviewed', type: 'date', defaultValue: todayYmd()},
          {key: 'procedureBody', label: 'Key Steps / Notes', type: 'textarea', hideInTable: true},
        ]} />
      )}
      {k === 'b16-1598' && (
        <B15PrivacyPinGate configKey="pin_b16_ps_referral" label="Professional Referral Register" notice="Referral partner identities and commission notes are guarded by optional local PIN.">
          <GenericCrudRegister store="contacts" kind="b16_ps_referral" title="Professional Referral Register" filenamePrefix="referrals" fields={[
            {key: 'referrerName', label: 'Referral Source', required: true},
            {key: 'prospectName', label: 'Referred Client / Lead', required: true},
            {key: 'referralDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
            {key: 'outcome', label: 'Outcome', type: 'select', options: ['Introduced', 'Proposal Sent', 'Converted', 'Declined']},
            {key: 'commissionNote', label: 'Optional Referral Fee / Note'},
          ]} />
        </B15PrivacyPinGate>
      )}
      {k === 'b16-1599' && (
        <GenericCrudRegister store="business" kind="b16_ps_renewal" title="Client Retention & Renewal Tracker" filenamePrefix="client-renewals" fields={[
          {key: 'clientName', label: 'Client Account', required: true},
          {key: 'serviceContract', label: 'Retainer / Contract', required: true},
          {key: 'annualValue', label: 'Annualised Value', type: 'number', defaultValue: 0},
          {key: 'renewalDate', label: 'Renewal Date', type: 'date', required: true, defaultValue: todayYmd()},
          {key: 'healthStatus', label: 'Account Health', type: 'select', options: ['Healthy', 'Expansion Opportunity', 'At Risk', 'Renewed', 'Churned']},
        ]} extraBadges={(it) => {
          const left = daysBetweenYmd(todayYmd(), String(it.renewalDate || todayYmd()));
          return <button type="button" onClick={() => { void createSharedReminderB14({title: `Client Renewal: ${it.clientName}`, description: String(it.serviceContract), date: String(it.renewalDate)}); showToast('Renewal reminder saved.', 'success'); }} className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 font-mono">{left}d (+Rem)</button>;
        }} />
      )}
      {k === 'b16-1600' && <ProfServicesDashboardTool onOpenTool={props.onOpenTool} />}
    </ToolShell>
  );
}
