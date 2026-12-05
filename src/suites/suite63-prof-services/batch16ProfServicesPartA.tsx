import React, {useMemo, useState} from 'react';
import {Download, Plus, Trash2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {buildCsv, escHtml, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {GenericCrudRegister, SuiteNotice, buildHtmlDocumentBlob, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {calcBillableHoursSummary, calcServiceProposalTotals, type BillableTimeEntry, type ServiceLineInput} from './batch16ProfServicesEngines';

const RequirementFormBuilderTool: React.FC = () => {
  const {showToast} = useApp();
  const [fields, setFields] = useState<Array<{id: string; label: string; type: 'text' | 'select' | 'date' | 'file-ref'; optionsCsv: string}>>([
    {id: 'f1', label: 'Primary Business Objective', type: 'text', optionsCsv: ''},
    {id: 'f2', label: 'Target Launch Window', type: 'select', optionsCsv: 'Immediate (30d),Quarterly (90d),6 Months'},
    {id: 'f3', label: 'Desired Go-Live Date', type: 'date', optionsCsv: ''},
    {id: 'f4', label: 'Reference Brief File Name / Link', type: 'file-ref', optionsCsv: ''},
  ]);
  const [newLabel, setNewLabel] = useState('');
  const [newType, setNewType] = useState<'text' | 'select' | 'date' | 'file-ref'>('text');
  const [newOpts, setNewOpts] = useState('');
  const [clientName, setClientName] = useState('Acme Corp');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const {items: submissions, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string; clientName: string; dateYmd: string; payloadJson: string}>('business', 'b16_ps_req_resp');

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="font-semibold">1. Configure Intake Form Fields</div>
        <div className="flex flex-wrap gap-2">
          <input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="Field Question / Label" className="flex-1 min-w-[180px] h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={newType} onChange={(e) => setNewType(e.target.value as typeof newType)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="text">Text</option><option value="select">Select Options</option><option value="date">Date</option><option value="file-ref">File Reference</option>
          </select>
          {newType === 'select' && <input value={newOpts} onChange={(e) => setNewOpts(e.target.value)} placeholder="Opt1,Opt2,Opt3" className="w-44 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />}
          <button type="button" onClick={() => { if (!newLabel.trim()) return; setFields([...fields, {id: makeB14Id('qf'), label: newLabel.trim(), type: newType, optionsCsv: newOpts}]); setNewLabel(''); setNewOpts(''); }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold"><Plus className="w-3.5 h-3.5 inline" /> Add Field</button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="font-semibold">2. Collect Client Response</div>
        <label className="block space-y-1"><span className="text-slate-500">Client / Project Name</span><input value={clientName} onChange={(e) => setClientName(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {fields.map((f) => (
            <div key={f.id} className="space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-300 font-medium">{f.label}</span>
                <button type="button" onClick={() => setFields(fields.filter((x) => x.id !== f.id))} className="text-rose-500">Remove</button>
              </div>
              {f.type === 'select' ? (
                <select value={answers[f.label] || ''} onChange={(e) => setAnswers({...answers, [f.label]: e.target.value})} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="">-- Select --</option>
                  {f.optionsCsv.split(',').map((o) => <option key={o.trim()}>{o.trim()}</option>)}
                </select>
              ) : (
                <input type={f.type === 'date' ? 'date' : 'text'} value={answers[f.label] || ''} onChange={(e) => setAnswers({...answers, [f.label]: e.target.value})} placeholder={f.type === 'file-ref' ? 'e.g. brand-brief-v2.pdf' : ''} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              )}
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { if (!clientName.trim()) return; void saveItem({clientName: clientName.trim(), dateYmd: todayYmd(), payloadJson: JSON.stringify(answers)}); setAnswers({}); showToast('Client requirement response saved.', 'success'); }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Save Response</button>
          <button type="button" onClick={() => downloadText(buildCsv(['Client', 'Date', 'Responses JSON'], submissions.map((s) => [s.clientName, s.dateYmd, s.payloadJson])), 'client-requirements.csv', 'text/csv')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Export Responses CSV</button>
        </div>
      </div>

      {submissions.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-semibold">Recorded Submissions ({submissions.length})</div>
          {submissions.map((s) => (
            <div key={s.id} className="flex justify-between items-start gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
              <div><div className="font-semibold">{s.clientName} ({s.dateYmd})</div><div className="font-mono text-slate-500">{s.payloadJson}</div></div>
              <button type="button" onClick={() => void removeItem(s.id)} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const ProposalAndSowTool: React.FC<{docKind: 'proposal' | 'sow'}> = ({docKind}) => {
  const [title, setTitle] = useState(docKind === 'proposal' ? 'Digital Transformation Advisory Proposal' : 'Statement of Work — Phase 1 Discovery');
  const [client, setClient] = useState('Northwind Logistics');
  const [timeline, setTimeline] = useState('Weeks 1–6 (Kickoff, Audit, Blueprint, Handover)');
  const [scope, setScope] = useState('Stakeholder workshops, workflow mapping, and architecture blueprint delivery.');
  const [assumptions, setAssumptions] = useState('Client provides timely stakeholder access and existing SOP documents.');
  const [exclusions, setExclusions] = useState('Third-party software licensing and live hardware procurement are excluded.');
  const [lines, setLines] = useState<ServiceLineInput[]>([
    {id: 'l1', description: 'Discovery & Process Audit', qty: 24, rate: 150, discountPct: 0, taxPct: 10},
    {id: 'l2', description: 'Implementation Roadmap & Presentation', qty: 12, rate: 165, discountPct: 5, taxPct: 10},
  ]);

  const totals = useMemo(() => calcServiceProposalTotals(lines), [lines]);

  return (
    <div className="space-y-4 text-xs">
      <div className="flex items-center gap-2">
        <span className="px-2.5 py-1 rounded-md bg-amber-100 text-amber-900 font-semibold">Draft Review — Not a legally executed contract</span>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Document Title</span><input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Client Name</span><input value={client} onChange={(e) => setClient(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="sm:col-span-2 space-y-1"><span className="text-slate-500">Timeline / Milestones</span><input value={timeline} onChange={(e) => setTimeline(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="sm:col-span-2 space-y-1"><span className="text-slate-500">Scope & Responsibilities</span><textarea rows={2} value={scope} onChange={(e) => setScope(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Assumptions</span><textarea rows={2} value={assumptions} onChange={(e) => setAssumptions(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Explicit Exclusions</span><textarea rows={2} value={exclusions} onChange={(e) => setExclusions(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex justify-between items-center">
          <span className="font-semibold">Line Items & Fee Breakdown</span>
          <button type="button" onClick={() => setLines([...lines, {id: makeB14Id('sl'), description: 'Consulting Task', qty: 1, rate: 120, discountPct: 0, taxPct: 0}])} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700"><Plus className="w-3.5 h-3.5 inline" /> Add Item</button>
        </div>
        {lines.map((l, idx) => (
          <div key={l.id} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-center">
            <input value={l.description} onChange={(e) => { const cp = [...lines]; cp[idx] = {...l, description: e.target.value}; setLines(cp); }} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" min={0} value={l.qty} onChange={(e) => { const cp = [...lines]; cp[idx] = {...l, qty: Number(e.target.value)}; setLines(cp); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" placeholder="Qty" />
            <input type="number" min={0} value={l.rate} onChange={(e) => { const cp = [...lines]; cp[idx] = {...l, rate: Number(e.target.value)}; setLines(cp); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" placeholder="Rate" />
            <input type="number" min={0} max={100} value={l.taxPct ?? 0} onChange={(e) => { const cp = [...lines]; cp[idx] = {...l, taxPct: Number(e.target.value)}; setLines(cp); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" placeholder="Tax %" />
            <button type="button" onClick={() => setLines(lines.filter((x) => x.id !== l.id))} className="text-rose-600 text-right">Remove</button>
          </div>
        ))}
        <div className="flex flex-wrap justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-800 gap-2">
          <div className="font-mono">Subtotal: {totals.subtotal.toFixed(2)} · Disc: {totals.discountTotal.toFixed(2)} · Tax: {totals.taxTotal.toFixed(2)} · <strong className="text-sm">Total: {totals.grandTotal.toFixed(2)}</strong></div>
          <div className="flex gap-2">
            <button type="button" onClick={async () => {
              const pdf = await generateStructuredPdf(title, `Client: ${client} · Status: Draft Review`, [
                {heading: 'Scope & Timeline', lines: [scope, `Timeline: ${timeline}`]},
                {heading: 'Assumptions & Exclusions', lines: [`Assumptions: ${assumptions}`, `Exclusions: ${exclusions}`]},
                {heading: 'Pricing Summary', lines: [...lines.map((l) => `${l.description}: ${l.qty} × ${l.rate}`), `Grand Total: ${totals.grandTotal.toFixed(2)}`]},
              ]);
              downloadBlob(new Blob([pdf as BlobPart], {type: 'application/pdf'}), `${docKind}-draft.pdf`);
            }} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold"><Download className="w-3 h-3 inline mr-1" /> Export PDF</button>
            <button type="button" onClick={() => {
              const html = buildHtmlDocumentBlob(title, `<h1>${escHtml(title)}</h1><p class="muted">Client: ${escHtml(client)} · Status: Draft Review</p><h2>Scope</h2><p>${escHtml(scope)}</p><h2>Timeline</h2><p>${escHtml(timeline)}</p><h2>Assumptions & Exclusions</h2><p>${escHtml(assumptions)}<br/>${escHtml(exclusions)}</p><h2>Total: ${totals.grandTotal.toFixed(2)}</h2>`);
              downloadBlob(html, `${docKind}-draft.html`);
            }} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700">Export HTML</button>
          </div>
        </div>
      </div>
    </div>
  );
};

const BillableHoursTool: React.FC = () => {
  const [entries, setEntries] = useState<BillableTimeEntry[]>([
    {id: 'e1', roleOrTier: 'Principal Consultant', minutes: 95, hourlyRate: 180, billable: true},
    {id: 'e2', roleOrTier: 'Analyst', minutes: 140, hourlyRate: 95, billable: true},
    {id: 'e3', roleOrTier: 'Internal Sync', minutes: 35, hourlyRate: 0, billable: false},
  ]);
  const [incMin, setIncMin] = useState<1 | 6 | 15 | 30>(15);
  const [mode, setMode] = useState<'nearest' | 'up' | 'none'>('nearest');
  const [role, setRole] = useState('Senior Advisor');
  const [mins, setMins] = useState(65);
  const [rate, setRate] = useState(140);
  const [billable, setBillable] = useState(true);
  const sum = useMemo(() => calcBillableHoursSummary(entries, incMin, mode), [entries, incMin, mode]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-end">
        <label className="space-y-1"><span className="text-slate-500">Rounding Increment</span><select value={incMin} onChange={(e) => setIncMin(Number(e.target.value) as 1 | 6 | 15 | 30)} className="block h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value={1}>Exact (1 min)</option><option value={6}>6 min (0.1h)</option><option value={15}>15 min (0.25h)</option><option value={30}>30 min (0.5h)</option></select></label>
        <label className="space-y-1"><span className="text-slate-500">Rule</span><select value={mode} onChange={(e) => setMode(e.target.value as 'nearest' | 'up' | 'none')} className="block h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="nearest">Nearest</option><option value="up">Round Up</option><option value="none">Unrounded</option></select></label>
        <input value={role} onChange={(e) => setRole(e.target.value)} placeholder="Role / Tier" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input type="number" min={0} value={mins} onChange={(e) => setMins(Number(e.target.value))} placeholder="Minutes" className="w-24 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <input type="number" min={0} value={rate} onChange={(e) => setRate(Number(e.target.value))} placeholder="Rate/hr" className="w-24 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <label className="h-9 flex items-center gap-1 px-2"><input type="checkbox" checked={billable} onChange={(e) => setBillable(e.target.checked)} /> Billable</label>
        <button type="button" onClick={() => setEntries([...entries, {id: makeB14Id('bh'), roleOrTier: role, minutes: mins, hourlyRate: rate, billable}])} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Entry</button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{sum.unroundedHours}h</div><div className="font-sans text-slate-500">Unrounded ({sum.unroundedAmount.toFixed(2)})</div></div>
        <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold">{sum.roundedHours}h</div><div className="font-sans text-slate-600">Rounded ({sum.roundedAmount.toFixed(2)})</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{sum.nonBillableHours}h</div><div className="font-sans text-slate-500">Non-Billable</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{(sum.roundedAmount - sum.unroundedAmount).toFixed(2)}</div><div className="font-sans text-slate-500">Rounding Delta</div></div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
        {entries.map((e) => (
          <div key={e.id} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800 font-mono">
            <span className="font-sans">{e.roleOrTier} · {e.minutes}m · {e.billable ? `@ ${e.hourlyRate}/hr` : 'Non-billable'}</span>
            <button type="button" onClick={() => setEntries(entries.filter((x) => x.id !== e.id))} className="text-rose-600 font-sans">Delete</button>
          </div>
        ))}
      </div>
    </div>
  );
};

export function renderBatch16ProfServicesPartA(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  if (!['b16-1576', 'b16-1577', 'b16-1578', 'b16-1579', 'b16-1580', 'b16-1581', 'b16-1582', 'b16-1583', 'b16-1584', 'b16-1585', 'b16-1586', 'b16-1587'].includes(k)) return null;
  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      {k === 'b16-1576' && (
        <GenericCrudRegister store="business" kind="b16_ps_engagement" title="Client Engagement Register" filenamePrefix="client-engagements" fields={[
          {key: 'engagementCode', label: 'Code', required: true},
          {key: 'clientName', label: 'Client Name', required: true},
          {key: 'projectName', label: 'Engagement / Matter', required: true},
          {key: 'leadOwner', label: 'Engagement Lead', required: true},
          {key: 'startDate', label: 'Start Date', type: 'date', defaultValue: todayYmd()},
          {key: 'status', label: 'Stage', type: 'select', options: ['Discovery', 'Active', 'On Hold', 'Closing', 'Completed']},
        ]} />
      )}
      {k === 'b16-1577' && (
        <GenericCrudRegister store="business" kind="b16_ps_onboarding" title="Client Onboarding Workspace" filenamePrefix="client-onboarding" fields={[
          {key: 'clientName', label: 'Client', required: true},
          {key: 'taskTitle', label: 'Onboarding Step (KYC/NDA/Access/Kickoff)', required: true},
          {key: 'owner', label: 'Owner', required: true},
          {key: 'dueDate', label: 'Due Date', type: 'date', defaultValue: todayYmd()},
          {key: 'status', label: 'Completion', type: 'select', options: ['Pending', 'In Progress', 'Waiting on Client', 'Completed']},
        ]} />
      )}
      {k === 'b16-1578' && <RequirementFormBuilderTool />}
      {k === 'b16-1579' && (
        <GenericCrudRegister store="notes" kind="b16_ps_meeting" title="Client Meeting Register" filenamePrefix="client-meetings" fields={[
          {key: 'clientName', label: 'Client / Project', required: true},
          {key: 'meetingDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
          {key: 'attendees', label: 'Attendees', required: true},
          {key: 'decisions', label: 'Key Decisions', type: 'textarea', required: true},
          {key: 'actionItems', label: 'Follow-up Actions', type: 'textarea', hideInTable: true},
        ]} />
      )}
      {k === 'b16-1580' && (
        <GenericCrudRegister store="business" kind="b16_ps_catalogue" title="Professional Service Catalogue" filenamePrefix="service-catalogue" fields={[
          {key: 'serviceCode', label: 'SKU / Code', required: true},
          {key: 'serviceName', label: 'Service Offering', required: true},
          {key: 'pricingModel', label: 'Billing Model', type: 'select', options: ['Hourly', 'Fixed Package', 'Monthly Retainer', 'Day Rate']},
          {key: 'standardRate', label: 'Standard Rate', type: 'number', defaultValue: 150},
          {key: 'typicalScope', label: 'Scope Template', type: 'textarea', hideInTable: true},
        ]} />
      )}
      {k === 'b16-1581' && <ProposalAndSowTool docKind="proposal" />}
      {k === 'b16-1582' && <ProposalAndSowTool docKind="sow" />}
      {k === 'b16-1583' && (
        <GenericCrudRegister store="business" kind="b16_ps_scope_change" title="Project Scope Change Register" filenamePrefix="scope-changes" fields={[
          {key: 'changeNo', label: 'CR #', required: true},
          {key: 'project', label: 'Client / Project', required: true},
          {key: 'reason', label: 'Change Description & Reason', required: true},
          {key: 'costImpact', label: 'Fee Impact', type: 'number', defaultValue: 0},
          {key: 'daysImpact', label: 'Schedule Impact (Days)', type: 'number', defaultValue: 0},
          {key: 'approval', label: 'Approval Status', type: 'select', options: ['Proposed', 'Client Reviewing', 'Approved', 'Declined']},
        ]} />
      )}
      {k === 'b16-1584' && (
        <GenericCrudRegister store="business" kind="b16_ps_milestone" title="Project Milestone Acceptance Register" filenamePrefix="milestone-acceptance" fields={[
          {key: 'project', label: 'Client / Project', required: true},
          {key: 'milestone', label: 'Milestone Title', required: true},
          {key: 'dueDate', label: 'Target Date', type: 'date', defaultValue: todayYmd()},
          {key: 'acceptedDate', label: 'Acceptance Date', type: 'date'},
          {key: 'signOffBy', label: 'Client Reviewer Name'},
          {key: 'status', label: 'Status', type: 'select', options: ['Planned', 'Submitted', 'Revisions Requested', 'Accepted']},
        ]} />
      )}
      {k === 'b16-1585' && (
        <GenericCrudRegister store="business" kind="b16_ps_deliverable" title="Client Deliverable Register" filenamePrefix="client-deliverables" fields={[
          {key: 'project', label: 'Project', required: true},
          {key: 'deliverableName', label: 'Deliverable Name', required: true},
          {key: 'version', label: 'Version', defaultValue: 'v1.0'},
          {key: 'dueDate', label: 'Due Date', type: 'date', defaultValue: todayYmd()},
          {key: 'owner', label: 'Lead Author'},
          {key: 'status', label: 'Status', type: 'select', options: ['Drafting', 'Internal QA', 'Sent to Client', 'Approved']},
        ]} />
      )}
      {k === 'b16-1586' && (
        <GenericCrudRegister store="business" kind="b16_ps_timesheet" title="Professional Timesheet Manager" filenamePrefix="prof-timesheets" fields={[
          {key: 'dateYmd', label: 'Work Date', type: 'date', required: true, defaultValue: todayYmd()},
          {key: 'clientProject', label: 'Client / Project', required: true},
          {key: 'consultant', label: 'Team Member', required: true},
          {key: 'hours', label: 'Hours', type: 'number', required: true, defaultValue: 1.5},
          {key: 'hourlyRate', label: 'Billing Rate', type: 'number', defaultValue: 150},
          {key: 'billable', label: 'Billable?', type: 'checkbox', defaultValue: true, placeholder: 'Billable'},
          {key: 'taskNote', label: 'Task Summary', required: true},
        ]} summaryMetrics={(items) => {
          const billHrs = items.filter((i) => i.billable).reduce((s, i) => s + Number(i.hours || 0), 0);
          const nonBill = items.filter((i) => !i.billable).reduce((s, i) => s + Number(i.hours || 0), 0);
          return [{label: 'Billable Hours', value: billHrs.toFixed(2)}, {label: 'Non-Billable', value: nonBill.toFixed(2)}];
        }} />
      )}
      {k === 'b16-1587' && <BillableHoursTool />}
    </ToolShell>
  );
}
