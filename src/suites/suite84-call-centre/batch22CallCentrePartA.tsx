import React, {useMemo, useState} from 'react';
import {AlertCircle, Bell, Clock, Download, Filter} from 'lucide-react';
import {createSharedReminderB14, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {useApp} from '../../storage/settingsContext';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {analyseResponseTimes, calcBusinessHoursSla} from './batch22CallCentreEngines';

export function renderBatch22CallCentrePartA({tool}: ToolComponentProps): React.ReactElement | null {
  const k = tool.componentKey;
  if (k === 'b22-2101') return <AgentProfileManager />;
  if (k === 'b22-2102') return <TeamDepartmentOrganiser />;
  if (k === 'b22-2103') return <SupportTicketIntakeManager />;
  if (k === 'b22-2104') return <TicketClassificationManager />;
  if (k === 'b22-2105') return <TicketAssignmentPlanner />;
  if (k === 'b22-2106') return <TicketQueueBoard />;
  if (k === 'b22-2107') return <CustomerSupportSlaCalculator />;
  if (k === 'b22-2108') return <ResponseTimeAnalyser />;
  if (k === 'b22-2109') return <ResolutionTracker />;
  if (k === 'b22-2110') return <EscalationWorkflowManager />;
  if (k === 'b22-2111') return <ComplaintManagementWorkspace />;
  if (k === 'b22-2112') return <CallbackScheduler />;
  return null;
}

function AgentProfileManager() {
  return (
    <B15PrivacyPinGate
      configKey="b22_cc_agent_pin"
      label="Call Centre Agent Profile Manager"
      notice="Protected locally with an optional privacy PIN to safeguard agent employee IDs, contact info, and staffing status."
    >
      <GenericCrudRegister
        store="business"
        kind="b22_cc_agent"
        title="Call Centre Agent Profile Manager"
        filenamePrefix="cc-agent-profiles"
        notice="Stores agent roles, skills, languages, and active statuses locally. Avoid entering live passwords or payroll secrets."
        noticeTone="blue"
        fields={[
          {key: 'empRef', label: 'Employee / Agent ID', required: true, placeholder: 'AGT-101'},
          {key: 'fullName', label: 'Agent Name', required: true, placeholder: 'Priya Nair'},
          {key: 'role', label: 'Role', type: 'select', options: ['L1 Agent', 'L2 Specialist', 'Team Lead', 'QA Analyst', 'Supervisor']},
          {key: 'team', label: 'Assigned Team / Dept', placeholder: 'Billing & Refunds'},
          {key: 'skills', label: 'Skills / Channels', placeholder: 'Voice, Live Chat, Escalations'},
          {key: 'languages', label: 'Languages', placeholder: 'English, Hindi, Tamil'},
          {key: 'contactRef', label: 'Work Ext / Email Ref', placeholder: 'ext-4012', maskDisplay: true},
          {key: 'status', label: 'Status', type: 'select', options: ['Active', 'Training', 'On Leave', 'Inactive']},
        ]}
        validateBeforeSave={(draft, existing) => {
          const id = String(draft.empRef || '').trim().toUpperCase();
          if (existing.some((x) => String(x.empRef || '').trim().toUpperCase() === id)) {
            return `Agent ID "${id}" already exists.`;
          }
          return null;
        }}
        summaryMetrics={(items) => [
          {label: 'Total Agents', value: items.length},
          {label: 'Active Roster', value: items.filter((i) => i.status === 'Active').length},
          {label: 'Leads / Supervisors', value: items.filter((i) => ['Team Lead', 'Supervisor'].includes(String(i.role))).length},
        ]}
      />
    </B15PrivacyPinGate>
  );
}

function TeamDepartmentOrganiser() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_cc_team"
      title="Call Centre Team & Department Organiser"
      filenamePrefix="cc-teams-depts"
      notice="Organise support queues, responsibilities, team leads, assigned agent rosters, and structural changes."
      noticeTone="slate"
      fields={[
        {key: 'teamCode', label: 'Team / Queue Code', required: true, placeholder: 'QUEUE-BILLING'},
        {key: 'department', label: 'Department', required: true, placeholder: 'Billing & Subscriptions'},
        {key: 'teamLead', label: 'Team Lead / Manager', required: true, placeholder: 'Daniel Brooks'},
        {key: 'assignedAgents', label: 'Assigned Agent IDs', placeholder: 'AGT-101, AGT-104, AGT-109'},
        {key: 'responsibilities', label: 'Scope & Responsibilities', type: 'textarea', placeholder: 'Invoice disputes, chargebacks, plan upgrades'},
        {key: 'historyNote', label: 'Membership Change Note', placeholder: '2026-12: Added 2 bilingual agents'},
        {key: 'status', label: 'Team Status', type: 'select', options: ['Operational', 'Onboarding', 'Restructuring', 'Archived']},
      ]}
      validateBeforeSave={(draft, existing) => {
        const code = String(draft.teamCode || '').trim().toUpperCase();
        if (existing.some((x) => String(x.teamCode || '').trim().toUpperCase() === code)) {
          return `Team code "${code}" already exists.`;
        }
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Teams / Queues', value: items.length},
        {label: 'Operational', value: items.filter((i) => i.status === 'Operational').length},
      ]}
    />
  );
}

function SupportTicketIntakeManager() {
  return (
    <B15PrivacyPinGate
      configKey="b22_cc_tickets_pin"
      label="Customer Support Ticket Intake Manager"
      notice="Customer contact identifiers are masked in tables and optionally guarded by a local privacy PIN."
    >
      <GenericCrudRegister
        store="business"
        kind="b22_cc_tickets"
        title="Customer Support Ticket Intake Manager"
        filenamePrefix="cc-support-tickets"
        notice="Logs support tickets locally with unique Ticket # validation and feeds Queue Board (#2106) and Assignment (#2105)."
        noticeTone="blue"
        fields={[
          {key: 'ticketNo', label: 'Ticket Number', required: true, placeholder: 'TCK-2026-4012'},
          {key: 'customerRef', label: 'Customer Name / Ref', required: true, placeholder: 'C-8841 / Maya Patel', maskDisplay: true},
          {key: 'channel', label: 'Channel', type: 'select', options: ['Phone', 'Email', 'Live Chat', 'Messaging', 'Social']},
          {key: 'category', label: 'Issue Category', required: true, placeholder: 'Technical Fault / Billing'},
          {key: 'priority', label: 'Priority', type: 'select', options: ['Critical', 'High', 'Medium', 'Low']},
          {key: 'assignedAgent', label: 'Assigned Agent', placeholder: 'Unassigned'},
          {key: 'department', label: 'Department', placeholder: 'Technical Tier 1'},
          {key: 'submittedDate', label: 'Submission Date', type: 'date', defaultValue: todayYmd()},
          {key: 'status', label: 'Status', type: 'select', options: ['Open', 'In Progress', 'Escalated', 'Waiting Customer', 'Resolved', 'Closed']},
          {key: 'description', label: 'Issue Description', type: 'textarea', required: true, placeholder: 'Customer cannot complete 2FA SMS reset...'},
        ]}
        validateBeforeSave={(draft, existing) => {
          const no = String(draft.ticketNo || '').trim().toUpperCase();
          if (existing.some((x) => String(x.ticketNo || '').trim().toUpperCase() === no)) {
            return `Ticket number "${no}" already exists.`;
          }
          return null;
        }}
        summaryMetrics={(items) => [
          {label: 'Total Tickets', value: items.length},
          {label: 'Open / Active', value: items.filter((i) => !['Resolved', 'Closed'].includes(String(i.status))).length},
          {label: 'Critical / High', value: items.filter((i) => ['Critical', 'High'].includes(String(i.priority))).length},
          {label: 'Resolved / Closed', value: items.filter((i) => ['Resolved', 'Closed'].includes(String(i.status))).length},
        ]}
      />
    </B15PrivacyPinGate>
  );
}

function TicketClassificationManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_cc_taxonomy"
      title="Support Ticket Classification Manager"
      filenamePrefix="cc-ticket-classifications"
      notice="Configure ticket taxonomies, urgency defaults, product references, and automated routing rules."
      noticeTone="slate"
      fields={[
        {key: 'ruleCode', label: 'Rule / Taxonomy Code', required: true, placeholder: 'CAT-BILL-01'},
        {key: 'categoryName', label: 'Category', required: true, placeholder: 'Billing & Refunds'},
        {key: 'issueType', label: 'Issue Sub-Type', required: true, placeholder: 'Duplicate Charge'},
        {key: 'productRef', label: 'Product / Service Ref', placeholder: 'Pro Subscription'},
        {key: 'defaultUrgency', label: 'Default Priority', type: 'select', options: ['Critical', 'High', 'Medium', 'Low']},
        {key: 'routingQueue', label: 'Target Queue / Team', required: true, placeholder: 'QUEUE-BILLING'},
        {key: 'slaResponseMin', label: 'Target Response (min)', type: 'number', defaultValue: 30},
        {key: 'routingNotes', label: 'Routing Criteria', placeholder: 'Keywords: double charge, refund, invoice error'},
      ]}
      validateBeforeSave={(draft, existing) => {
        const code = String(draft.ruleCode || '').trim().toUpperCase();
        if (existing.some((x) => String(x.ruleCode || '').trim().toUpperCase() === code)) {
          return `Rule code "${code}" already exists.`;
        }
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Classification Rules', value: items.length},
        {label: 'Critical/High Defaults', value: items.filter((i) => ['Critical', 'High'].includes(String(i.defaultUrgency))).length},
      ]}
    />
  );
}

function TicketAssignmentPlanner() {
  const {showToast} = useApp();
  const {items: tickets, saveItem: saveTicket} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_cc_tickets');
  const {items: agents} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_cc_agent');
  const [selectedAgent, setSelectedAgent] = useState('');

  const workload = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of agents) counts.set(String(a.fullName || a.empRef), 0);
    for (const t of tickets) {
      if (['Resolved', 'Closed'].includes(String(t.status))) continue;
      const ag = String(t.assignedAgent || '').trim();
      if (ag && ag !== 'Unassigned') counts.set(ag, (counts.get(ag) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([label, value]) => ({label, value, color: value > 6 ? '#dc2626' : '#2563eb'}));
  }, [tickets, agents]);

  const activeTickets = tickets.filter((t) => !['Resolved', 'Closed'].includes(String(t.status)));
  const agentNames = agents.filter((a) => a.status === 'Active').map((a) => String(a.fullName || a.empRef));

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Reads tickets from #2103 and active agents from #2101 locally to balance queue assignments and prevent overload." tone="blue" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-semibold text-sm">Active Agent Workload</h3>
          {workload.length === 0 ? (
            <p className="text-slate-500">Add agents in #2101 or assign tickets below to visualise workload.</p>
          ) : (
            <MiniBarSvgChart data={workload} unit="open" />
          )}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-semibold text-sm">Assign Agent Target</h3>
          <input
            type="text"
            list="cc-agent-options"
            value={selectedAgent}
            onChange={(e) => setSelectedAgent(e.target.value)}
            placeholder="Choose or type agent name..."
            className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <datalist id="cc-agent-options">
            {agentNames.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
          <p className="text-slate-500">Select an agent above, then click Assign next to any active ticket below.</p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="py-2 pr-3">Ticket #</th>
              <th className="py-2 pr-3">Priority</th>
              <th className="py-2 pr-3">Category</th>
              <th className="py-2 pr-3">Current Agent</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {activeTickets.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 text-center text-slate-500">
                  No open tickets in #2103 yet.
                </td>
              </tr>
            ) : (
              activeTickets.map((t) => (
                <tr key={t.id}>
                  <td className="py-2 pr-3 font-mono font-medium">{String(t.ticketNo || '—')}</td>
                  <td className="py-2 pr-3">{String(t.priority || 'Medium')}</td>
                  <td className="py-2 pr-3">{String(t.category || '—')}</td>
                  <td className="py-2 pr-3">{String(t.assignedAgent || 'Unassigned')}</td>
                  <td className="py-2 pr-3">{String(t.status || 'Open')}</td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        if (!selectedAgent.trim()) {
                          showToast('Enter or choose an agent name first.', 'error');
                          return;
                        }
                        await saveTicket({...t, assignedAgent: selectedAgent.trim(), status: t.status === 'Open' ? 'In Progress' : t.status});
                        showToast(`Assigned ${String(t.ticketNo)} to ${selectedAgent.trim()}.`, 'success');
                      }}
                      className="px-2.5 py-1 rounded bg-blue-600 text-white font-medium"
                    >
                      Assign
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TicketQueueBoard() {
  const {items: tickets} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_cc_tickets');
  const [statusFilter, setStatusFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'date_desc' | 'priority'>('date_desc');

  const priorityRank: Record<string, number> = {Critical: 0, High: 1, Medium: 2, Low: 3};

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tickets
      .filter((t) => (statusFilter === 'All' ? true : String(t.status) === statusFilter))
      .filter((t) => (priorityFilter === 'All' ? true : String(t.priority) === priorityFilter))
      .filter((t) => {
        if (!q) return true;
        return [t.ticketNo, t.category, t.assignedAgent, t.department, t.description].some((v) =>
          String(v || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'priority') {
          return (priorityRank[String(a.priority)] ?? 9) - (priorityRank[String(b.priority)] ?? 9);
        }
        return String(b.submittedDate || '').localeCompare(String(a.submittedDate || ''));
      });
  }, [tickets, statusFilter, priorityFilter, query, sortBy]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center">
        <Filter className="w-4 h-4 text-slate-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search ticket #, agent, dept..."
          className="flex-1 min-w-[180px] h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
        />
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
          {['All', 'Open', 'In Progress', 'Escalated', 'Waiting Customer', 'Resolved', 'Closed'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
          {['All', 'Critical', 'High', 'Medium', 'Low'].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value as 'date_desc' | 'priority')} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
          <option value="date_desc">Sort: Newest Date</option>
          <option value="priority">Sort: Highest Priority</option>
        </select>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
        <div className="mb-2 font-semibold text-slate-600 dark:text-slate-300">Showing {rows.length} of {tickets.length} ticket(s)</div>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="py-2 pr-3">Ticket #</th>
              <th className="py-2 pr-3">Submitted</th>
              <th className="py-2 pr-3">Priority</th>
              <th className="py-2 pr-3">Department</th>
              <th className="py-2 pr-3">Agent</th>
              <th className="py-2 pr-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((t) => (
              <tr key={t.id}>
                <td className="py-2 pr-3 font-mono font-medium">{String(t.ticketNo || '—')}</td>
                <td className="py-2 pr-3">{String(t.submittedDate || '—')}</td>
                <td className="py-2 pr-3 font-medium">{String(t.priority || '—')}</td>
                <td className="py-2 pr-3">{String(t.department || '—')}</td>
                <td className="py-2 pr-3">{String(t.assignedAgent || 'Unassigned')}</td>
                <td className="py-2 pr-3">{String(t.status || '—')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CustomerSupportSlaCalculator() {
  const [createdIso, setCreatedIso] = useState(`${todayYmd()}T16:30`);
  const [respMin, setRespMin] = useState(60);
  const [resHours, setResHours] = useState(8);
  const [mode, setMode] = useState<'business_hours' | '24x7'>('business_hours');
  const [workStartHour, setWorkStartHour] = useState(9);
  const [workEndHour, setWorkEndHour] = useState(17);
  const [skipWeekends, setSkipWeekends] = useState(true);
  const [holidaysRaw, setHolidaysRaw] = useState('');

  const result = useMemo(
    () =>
      calcBusinessHoursSla({
        createdIso,
        responseTargetMinutes: respMin,
        resolutionTargetMinutes: resHours * 60,
        mode,
        workStartHour,
        workEndHour,
        skipWeekends,
        holidaysYmd: holidaysRaw.split(/[\s,;]+/).filter(Boolean),
      }),
    [createdIso, respMin, resHours, mode, workStartHour, workEndHour, skipWeekends, holidaysRaw]
  );

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Computes response and resolution deadlines based strictly on your configured operating calendar and target SLAs." tone="blue" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Ticket Created (Local Date/Time)</span>
          <input type="datetime-local" value={createdIso} onChange={(e) => setCreatedIso(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Response Target (minutes)</span>
          <input type="number" min={1} value={respMin} onChange={(e) => setRespMin(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Resolution Target (working hours)</span>
          <input type="number" min={1} step="0.5" value={resHours} onChange={(e) => setResHours(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Operating Calendar</span>
          <select value={mode} onChange={(e) => setMode(e.target.value as 'business_hours' | '24x7')} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="business_hours">Business Hours Only</option>
            <option value="24x7">24x7 Continuous Clock</option>
          </select>
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Workday Start Hour (0–23)</span>
          <input type="number" min={0} max={23} value={workStartHour} onChange={(e) => setWorkStartHour(Number(e.target.value))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Workday End Hour (1–24)</span>
          <input type="number" min={1} max={24} value={workEndHour} onChange={(e) => setWorkEndHour(Number(e.target.value))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </label>
        <label className="flex items-center gap-2 pt-4">
          <input type="checkbox" checked={skipWeekends} onChange={(e) => setSkipWeekends(e.target.checked)} />
          <span>Exclude Saturdays & Sundays</span>
        </label>
        <label className="space-y-1 block sm:col-span-2">
          <span className="font-medium text-slate-600 dark:text-slate-400">Holiday Dates (YYYY-MM-DD, comma-separated)</span>
          <input type="text" value={holidaysRaw} onChange={(e) => setHolidaysRaw(e.target.value)} placeholder="2026-12-25, 2027-01-01" className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </label>
      </div>

      {!result.businessWindowValid && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-3 text-rose-700 dark:text-rose-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> Workday End Hour must be greater than Start Hour for business-hours mode.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-slate-500 flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> First Response Due (UTC / Local)</div>
          <div className="mt-1 font-mono font-bold text-sm">{new Date(result.responseDueIso).toLocaleString()}</div>
          <div className="text-[11px] text-slate-500 font-mono">{result.responseDueIso}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-slate-500 flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> Resolution Due (UTC / Local)</div>
          <div className="mt-1 font-mono font-bold text-sm">{new Date(result.resolutionDueIso).toLocaleString()}</div>
          <div className="text-[11px] text-slate-500 font-mono">{result.resolutionDueIso}</div>
        </div>
      </div>
      <div className="text-[11px] text-slate-500">Calendar rule applied: {result.assumptions}</div>
    </div>
  );
}

function ResponseTimeAnalyser() {
  const [rawInput, setRawInput] = useState(
    'TCK-101, 2026-12-01T09:00:00Z, 2026-12-01T09:12:00Z, 2026-12-01T11:30:00Z\n' +
      'TCK-102, 2026-12-01T10:15:00Z, 2026-12-01T10:45:00Z, 2026-12-01T14:15:00Z\n' +
      'TCK-103, 2026-12-01T11:00:00Z, 2026-12-01T11:08:00Z, 2026-12-01T12:00:00Z'
  );

  const summary = useMemo(() => {
    const samples = rawInput
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => l.split(',').map((c) => c.trim()))
      .filter((parts) => parts.length >= 3)
      .map(([id, createdAt, firstResponseAt, resolvedAt]) => ({id, createdAt, firstResponseAt, resolvedAt}));
    return analyseResponseTimes(samples);
  }, [rawInput]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-sm">Paste Ticket Timestamp Lines (ID, Created ISO, First Response ISO, Resolved ISO)</h3>
          <button
            type="button"
            onClick={() =>
              downloadText(
                ['TicketID,FirstResponseMin,ResolutionHours', ...summary.rows.map((r) => `${r.id},${r.firstResponseMin},${r.resolutionHours ?? ''}`)].join('\n'),
                'cc-response-times.csv',
                'text/csv'
              )
            }
            className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
          >
            <Download className="w-3 h-3" /> CSV
          </button>
        </div>
        <textarea rows={5} value={rawInput} onChange={(e) => setRawInput(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {[
          {label: 'Valid Tickets', value: summary.count},
          {label: 'Avg 1st Resp (min)', value: summary.avgFirstResponseMin},
          {label: 'Median 1st Resp (min)', value: summary.medianFirstResponseMin},
          {label: 'Min / Max (min)', value: `${summary.minFirstResponseMin} / ${summary.maxFirstResponseMin}`},
          {label: 'Avg Resolution (hr)', value: summary.avgResolutionHours},
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-lg font-bold font-mono">{m.value}</div>
            <div className="text-[11px] text-slate-500">{m.label}</div>
          </div>
        ))}
      </div>

      {summary.rows.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <MiniBarSvgChart data={summary.rows.slice(0, 12).map((r) => ({label: r.id, value: r.firstResponseMin}))} unit="min" />
        </div>
      )}
    </div>
  );
}

function ResolutionTracker() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_cc_resolutions"
      title="Customer Support Resolution Tracker"
      filenamePrefix="cc-resolutions"
      notice="Track investigation stages, actions taken, responsible agent, and verified closure outcomes."
      noticeTone="slate"
      fields={[
        {key: 'ticketNo', label: 'Ticket #', required: true, placeholder: 'TCK-2026-4012'},
        {key: 'stage', label: 'Resolution Stage', type: 'select', options: ['Diagnosis', 'Fix Applied', 'Awaiting Confirmation', 'Closed - Resolved', 'Closed - Workaround']},
        {key: 'responsibleAgent', label: 'Responsible Agent', required: true, placeholder: 'Priya Nair'},
        {key: 'rootCause', label: 'Root Cause Summary', placeholder: 'SMS carrier delay on OTP gateway'},
        {key: 'actionsTaken', label: 'Actions Taken', type: 'textarea', required: true, placeholder: 'Switched OTP route to backup provider and verified login.'},
        {key: 'closureDate', label: 'Closure Date', type: 'date', defaultValue: todayYmd()},
      ]}
      summaryMetrics={(items) => [
        {label: 'Tracked Resolutions', value: items.length},
        {label: 'Closed Resolved', value: items.filter((i) => String(i.stage).startsWith('Closed')).length},
      ]}
    />
  );
}

function EscalationWorkflowManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_cc_escalations"
      title="Customer Escalation Workflow Manager"
      filenamePrefix="cc-escalations"
      notice="Log Tier 1 -> Tier 2 -> Tier 3 / Management escalations, trigger criteria, target deadlines, and handover notes."
      noticeTone="amber"
      fields={[
        {key: 'escRef', label: 'Escalation Ref', required: true, placeholder: 'ESC-901'},
        {key: 'ticketNo', label: 'Linked Ticket #', required: true, placeholder: 'TCK-2026-4012'},
        {key: 'fromTier', label: 'From Tier', type: 'select', options: ['Tier 1 (Frontline)', 'Tier 2 (Specialist)', 'Billing Desk']},
        {key: 'toTier', label: 'Escalated To', type: 'select', options: ['Tier 2 (Specialist)', 'Tier 3 (Engineering)', 'Supervisor / Legal', 'Vendor Support']},
        {key: 'triggerReason', label: 'Trigger Condition', required: true, placeholder: 'SLA breach < 30m / VIP request / Repeat outage'},
        {key: 'deadlineDate', label: 'Action Deadline', type: 'date', defaultValue: todayYmd()},
        {key: 'status', label: 'Escalation Status', type: 'select', options: ['Open', 'Investigating', 'Resolved', 'Returned to L1']},
        {key: 'historyNotes', label: 'Handover & Escalation Log', type: 'textarea', placeholder: '2026-12-02 14:00 escalated by T1 after log capture.'},
      ]}
      validateBeforeSave={(draft, existing) => {
        const ref = String(draft.escRef || '').trim().toUpperCase();
        if (existing.some((x) => String(x.escRef || '').trim().toUpperCase() === ref)) {
          return `Escalation Ref "${ref}" already exists.`;
        }
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Escalations Logged', value: items.length},
        {label: 'Open / Investigating', value: items.filter((i) => ['Open', 'Investigating'].includes(String(i.status))).length},
      ]}
    />
  );
}

function ComplaintManagementWorkspace() {
  return (
    <B15PrivacyPinGate
      configKey="b22_cc_complaints_pin"
      label="Customer Complaint Management Workspace"
      notice="Protected locally with an optional privacy PIN to safeguard sensitive customer complaint logs and investigation notes."
    >
      <GenericCrudRegister
        store="business"
        kind="b22_cc_complaints"
        title="Customer Complaint Management Workspace"
        filenamePrefix="cc-complaints"
        notice="Record formal complaints, investigation owners, interim responses, and final resolution outcomes."
        noticeTone="amber"
        fields={[
          {key: 'complaintId', label: 'Complaint ID', required: true, placeholder: 'CMP-2026-114'},
          {key: 'customerRef', label: 'Customer Ref / Name', required: true, placeholder: 'C-5102', maskDisplay: true},
          {key: 'category', label: 'Complaint Category', type: 'select', options: ['Service Quality', 'Billing Error', 'Agent Conduct', 'Delayed Resolution', 'Product Defect', 'Privacy / Other']},
          {key: 'owner', label: 'Assigned Investigator', required: true, placeholder: 'Nadia Khan'},
          {key: 'receivedDate', label: 'Received Date', type: 'date', defaultValue: todayYmd()},
          {key: 'status', label: 'Status', type: 'select', options: ['Received', 'Under Investigation', 'Awaiting Customer', 'Upheld - Resolved', 'Closed - No Fault']},
          {key: 'investigationNotes', label: 'Investigation & Outcome Notes', type: 'textarea', required: true, placeholder: 'Reviewed call recording ref #881 and issued credit memo.'},
        ]}
        validateBeforeSave={(draft, existing) => {
          const cid = String(draft.complaintId || '').trim().toUpperCase();
          if (existing.some((x) => String(x.complaintId || '').trim().toUpperCase() === cid)) {
            return `Complaint ID "${cid}" already exists.`;
          }
          return null;
        }}
        summaryMetrics={(items) => [
          {label: 'Total Complaints', value: items.length},
          {label: 'Active Investigations', value: items.filter((i) => ['Received', 'Under Investigation', 'Awaiting Customer'].includes(String(i.status))).length},
        ]}
      />
    </B15PrivacyPinGate>
  );
}

function CallbackScheduler() {
  const {showToast} = useApp();
  const [remDate, setRemDate] = useState(todayYmd());
  const [remTitle, setRemTitle] = useState('Customer Callback Follow-up');

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center justify-between">
        <div className="font-medium text-slate-700 dark:text-slate-200">Quick Callback Reminder in Notification Center</div>
        <div className="flex flex-wrap gap-2 items-center">
          <input type="text" value={remTitle} onChange={(e) => setRemTitle(e.target.value)} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={remDate} onChange={(e) => setRemDate(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button
            type="button"
            onClick={async () => {
              await createSharedReminderB14({
                title: remTitle.trim() || 'Customer Callback',
                date: remDate,
                description: 'Scheduled via Call Centre Callback Scheduler (#2112)',
              });
              showToast('Callback reminder added.', 'success');
            }}
            className="h-8 px-3 rounded bg-blue-600 text-white font-semibold inline-flex items-center gap-1"
          >
            <Bell className="w-3.5 h-3.5" /> Add Reminder
          </button>
        </div>
      </div>

      <GenericCrudRegister
        store="business"
        kind="b22_cc_callbacks"
        title="Customer Callback Scheduler"
        filenamePrefix="cc-callbacks"
        notice="Schedule customer callbacks with preferred time windows, assigned agents, and overlap guards for the same agent/date/time."
        noticeTone="blue"
        fields={[
          {key: 'cbRef', label: 'Callback Ref', required: true, placeholder: 'CB-304'},
          {key: 'customerRef', label: 'Customer Ref', required: true, placeholder: 'C-8841', maskDisplay: true},
          {key: 'assignedAgent', label: 'Assigned Agent', required: true, placeholder: 'Priya Nair'},
          {key: 'callbackDate', label: 'Date', type: 'date', required: true, defaultValue: todayYmd()},
          {key: 'windowTime', label: 'Preferred Time', type: 'time', required: true, defaultValue: '14:30'},
          {key: 'reason', label: 'Callback Reason', required: true, placeholder: 'Confirm billing adjustment'},
          {key: 'status', label: 'Status', type: 'select', options: ['Scheduled', 'Attempted - No Answer', 'Completed', 'Cancelled']},
        ]}
        validateBeforeSave={(draft, existing) => {
          const overlap = existing.find(
            (x) =>
              x.status === 'Scheduled' &&
              String(x.assignedAgent || '').trim().toLowerCase() === String(draft.assignedAgent || '').trim().toLowerCase() &&
              String(x.callbackDate) === String(draft.callbackDate) &&
              String(x.windowTime) === String(draft.windowTime)
          );
          if (overlap && draft.status === 'Scheduled') {
            return `${String(draft.assignedAgent)} already has callback ${String(overlap.cbRef)} scheduled at ${String(draft.windowTime)}.`;
          }
          return null;
        }}
        summaryMetrics={(items) => [
          {label: 'Total Callbacks', value: items.length},
          {label: 'Scheduled Pending', value: items.filter((i) => i.status === 'Scheduled').length},
        ]}
      />
    </div>
  );
}
