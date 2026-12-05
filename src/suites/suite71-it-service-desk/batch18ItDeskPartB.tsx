import React, {useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {createSharedReminderB14, daysBetweenYmd, escHtml, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {buildHtmlDocumentBlob, GenericCrudRegister, MiniBarSvgChart, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {
  calcDowntimeAvailability,
  detectMaintenanceOverlap,
  evaluateBackupVerification,
  validateNetworkRecordNoSecrets,
} from './batch18ItDeskEngines';

const TroubleshootingProcedureTool: React.FC = () => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string; title: string; symptom: string; stepsJson: string}>('business', 'b18_it_runbooks');
  const [title, setTitle] = useState('VPN Tunnel Drops After Sleep');
  const [symptom, setSymptom] = useState('Remote users lose corporate DNS resolution after laptop wake.');
  const [steps, setSteps] = useState<Array<{stepNo: number; action: string; passCheck: string; escalateOnFail: string}>>([
    {stepNo: 1, action: 'Verify physical Wi-Fi / internet connectivity and DNS ping.', passCheck: 'Internet reachable', escalateOnFail: 'Run ISP/Wi-Fi local adapter reset'},
    {stepNo: 2, action: 'Restart local VPN client tunnel service and re-authenticate SSO.', passCheck: 'Corporate intranet resolves', escalateOnFail: 'Collect client diagnostic log & escalate to L2 Network'},
  ]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1"><span className="text-slate-500">Runbook Title</span><input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="text-slate-500">Target Symptom</span><input value={symptom} onChange={(e) => setSymptom(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        {steps.map((st, idx) => (
          <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center border-t border-slate-100 dark:border-slate-800 pt-2">
            <span className="sm:col-span-1 font-mono font-bold">#{idx + 1}</span>
            <input value={st.action} onChange={(e) => { const n = [...steps]; n[idx].action = e.target.value; setSteps(n); }} placeholder="Diagnostic Action" className="sm:col-span-5 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={st.passCheck} onChange={(e) => { const n = [...steps]; n[idx].passCheck = e.target.value; setSteps(n); }} placeholder="Expected Pass" className="sm:col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={st.escalateOnFail} onChange={(e) => { const n = [...steps]; n[idx].escalateOnFail = e.target.value; setSteps(n); }} placeholder="Escalation on Fail" className="sm:col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setSteps([...steps, {stepNo: steps.length + 1, action: '', passCheck: '', escalateOnFail: ''}])} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">+ Add Step</button>
          <button type="button" onClick={async () => {
            await saveItem({title, symptom, stepsJson: JSON.stringify(steps)});
            showToast('Troubleshooting procedure saved.', 'success');
          }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Save Runbook</button>
          <button type="button" onClick={async () => {
            const bytes = await generateStructuredPdf(title, symptom, [{
              heading: 'Diagnostic Steps',
              lines: steps.map((s, i) => `Step ${i + 1}: ${s.action} | Pass: ${s.passCheck} | Fail: ${s.escalateOnFail}`),
            }]);
            downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'it-troubleshooting-runbook.pdf');
          }} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Export PDF</button>
          <button type="button" onClick={() => {
            const html = `<h1>${escHtml(title)}</h1><p>${escHtml(symptom)}</p><ol>${steps.map((s) => `<li><strong>${escHtml(s.action)}</strong> — Pass: ${escHtml(s.passCheck)} | Fail: ${escHtml(s.escalateOnFail)}</li>`).join('')}</ol>`;
            downloadBlob(buildHtmlDocumentBlob(title, html), 'it-runbook.html');
          }} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">HTML Export</button>
        </div>
      </div>
      {items.map((it) => (
        <div key={it.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex justify-between items-center">
          <span><strong>{it.title}</strong> — {it.symptom}</span>
          <button type="button" onClick={() => void removeItem(it.id)} className="text-rose-600">Remove</button>
        </div>
      ))}
    </div>
  );
};

const BackupVerificationTool: React.FC = () => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string; systemName: string; verifiedDate: string; outcome: string; checksumOrNote: string}>('business', 'b18_it_backup_verify');
  const [systemName, setSystemName] = useState('Core ERP Database');
  const [verifiedDate, setVerifiedDate] = useState(todayYmd());
  const [outcome, setOutcome] = useState('Verified OK');
  const [checksumOrNote, setChecksumOrNote] = useState('Test restore to staging VM passed checksum & row counts.');

  const stats = useMemo(() => evaluateBackupVerification(items, todayYmd()), [items]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Manual backup restore verification register ONLY — does NOT trigger server backups or connect to live backup agents. Verify restore integrity directly on infrastructure." tone="amber" />
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (!systemName.trim()) { showToast('System name required.', 'error'); return; }
        await saveItem({systemName, verifiedDate, outcome, checksumOrNote});
        showToast('Verification record saved.', 'success');
      }} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
        <label className="space-y-1"><span className="text-slate-500">System / Dataset *</span><input value={systemName} onChange={(e) => setSystemName(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Drill Date</span><input type="date" value={verifiedDate} onChange={(e) => setVerifiedDate(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Outcome</span><select value={outcome} onChange={(e) => setOutcome(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Verified OK</option><option>Partial Restore</option><option>Verification Failed</option></select></label>
        <label className="space-y-1"><span className="text-slate-500">Verification Note</span><input value={checksumOrNote} onChange={(e) => setChecksumOrNote(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <div className="sm:col-span-4"><button type="submit" className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Record Verification Drill</button></div>
      </form>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Total Drills</div><div className="text-lg font-bold font-mono">{stats.total}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Pass Rate</div><div className="text-lg font-bold font-mono text-emerald-600">{stats.passRatePct}%</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Failures</div><div className="text-lg font-bold font-mono text-rose-600">{stats.failed}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Stale (&gt;30d)</div><div className="text-lg font-bold font-mono text-amber-600">{stats.staleOver30d}</div></div>
      </div>
      {items.map((it) => (
        <div key={it.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex justify-between items-center">
          <span><strong>{it.systemName}</strong> ({it.verifiedDate}) — {it.outcome} · {it.checksumOrNote}</span>
          <button type="button" onClick={() => void removeItem(it.id)} className="text-rose-600">Remove</button>
        </div>
      ))}
    </div>
  );
};

const DowntimeOutageTool: React.FC = () => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string; serviceName: string; incidentDate: string; downtimeMinutes: number; rootCause: string; postmortemStatus: string}>('business', 'b18_it_outages');
  const [periodHours, setPeriodHours] = useState(720);
  const [serviceName, setServiceName] = useState('Primary File & Identity Cluster');
  const [incidentDate, setIncidentDate] = useState(todayYmd());
  const [downtimeMinutes, setDowntimeMinutes] = useState(25);
  const [rootCause, setRootCause] = useState('Core switch power module failover delay');
  const [postmortemStatus, setPostmortemStatus] = useState('RCA Completed');

  const avail = useMemo(() => calcDowntimeAvailability(items, periodHours), [items, periodHours]);

  return (
    <div className="space-y-4 text-xs">
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (!serviceName.trim()) { showToast('Service name required.', 'error'); return; }
        await saveItem({serviceName, incidentDate, downtimeMinutes, rootCause, postmortemStatus});
        showToast('Outage logged.', 'success');
      }} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
        <label className="space-y-1"><span className="text-slate-500">Service *</span><input value={serviceName} onChange={(e) => setServiceName(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Date</span><input type="date" value={incidentDate} onChange={(e) => setIncidentDate(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Downtime (min)</span><input type="number" value={downtimeMinutes} onChange={(e) => setDowntimeMinutes(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Root Cause</span><input value={rootCause} onChange={(e) => setRootCause(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Postmortem</span><select value={postmortemStatus} onChange={(e) => setPostmortemStatus(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Investigating</option><option>RCA Draft</option><option>RCA Completed</option></select></label>
        <div className="sm:col-span-5 flex flex-wrap justify-between items-center gap-2">
          <label className="flex items-center gap-2">Reference Window (hrs): <input type="number" value={periodHours} onChange={(e) => setPeriodHours(Math.max(1, Number(e.target.value)))} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <button type="submit" className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Log Outage</button>
        </div>
      </form>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Incidents</div><div className="text-lg font-bold font-mono">{items.length}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Total Downtime</div><div className="text-lg font-bold font-mono text-rose-600">{avail.totalDowntimeMinutes}m</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Availability</div><div className="text-lg font-bold font-mono text-emerald-600">{avail.availabilityPct}%</div></div>
        </div>
        {items.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-semibold">Downtime Minutes by Outage</div>
            <MiniBarSvgChart unit="m" data={items.map((it) => ({label: it.serviceName.slice(0, 12), value: Number(it.downtimeMinutes || 0), color: '#e11d48'}))} />
          </div>
        )}
      </div>
      {items.map((it) => (
        <div key={it.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex justify-between items-center">
          <span><strong>{it.serviceName}</strong> ({it.incidentDate}) — {it.downtimeMinutes} min · {it.rootCause} [{it.postmortemStatus}]</span>
          <button type="button" onClick={() => void removeItem(it.id)} className="text-rose-600">Remove</button>
        </div>
      ))}
    </div>
  );
};

const ItServiceDashboardTool: React.FC<{onOpenTool?: (id: string) => void}> = ({onOpenTool}) => {
  const {items: tickets} = useLocalKindStore('business', 'b18_it_tickets');
  const {items: assets} = useLocalKindStore('business', 'b18_it_assets');
  const {items: licences} = useLocalKindStore('business', 'b18_it_licences');
  const {items: backups} = useLocalKindStore('business', 'b18_it_backup_verify');
  const {items: outages} = useLocalKindStore('business', 'b18_it_outages');

  const shortcuts: Array<[string, string]> = [
    ['b18-1776-it-support-ticket-manager', '1776 Support Tickets'],
    ['b18-1777-it-incident-priority-classifier', '1777 Priority Classifier'],
    ['b18-1778-it-service-request-catalogue', '1778 Service Catalogue'],
    ['b18-1779-it-service-request-workflow-manager', '1779 Request Workflow'],
    ['b18-1780-it-support-technician-assignment-planner', '1780 Technician Workload'],
    ['b18-1781-it-service-level-target-tracker', '1781 SLA Target Tracker'],
    ['b18-1782-it-asset-register', '1782 IT Asset Register'],
    ['b18-1783-it-asset-assignment-manager', '1783 Asset Assignments'],
    ['b18-1784-it-asset-warranty-tracker', '1784 Warranty Tracker'],
    ['b18-1785-it-software-licence-register', '1785 Software Licences'],
    ['b18-1786-software-installation-register', '1786 Software Installs'],
    ['b18-1787-it-device-maintenance-register', '1787 Device Maintenance'],
    ['b18-1788-it-device-loan-register', '1788 Device Loans'],
    ['b18-1789-it-network-equipment-register', '1789 Network Equipment'],
    ['b18-1790-it-network-change-register', '1790 Network Changes'],
    ['b18-1791-it-change-approval-workflow', '1791 Change Approval (CAB)'],
    ['b18-1792-it-backup-schedule-register', '1792 Backup Schedules'],
    ['b18-1793-it-backup-verification-log', '1793 Backup Verification'],
    ['b18-1794-it-system-maintenance-window-planner', '1794 Maintenance Windows'],
    ['b18-1795-it-knowledge-base-article-manager', '1795 Knowledge Base'],
    ['b18-1796-it-troubleshooting-procedure-builder', '1796 Runbook Builder'],
    ['b18-1797-it-downtime-and-outage-register', '1797 Downtime & Outages'],
    ['b18-1798-it-vendor-support-contract-register', '1798 Vendor Contracts'],
    ['b18-1799-it-asset-disposal-register', '1799 Asset Disposal'],
  ];

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Local IT Service Desk & Asset Management workspace ONLY — metadata inventory, never stores passwords/private keys or executes live CLI commands." tone="blue" />
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Tickets</div><div className="text-xl font-bold font-mono">{tickets.length}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">IT Assets</div><div className="text-xl font-bold font-mono">{assets.length}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Software Licences</div><div className="text-xl font-bold font-mono">{licences.length}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Backup Checks</div><div className="text-xl font-bold font-mono">{backups.length}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Outage Logs</div><div className="text-xl font-bold font-mono">{outages.length}</div></div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-semibold text-sm">Suite 71 Tools (1776–1799)</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {shortcuts.map(([id, label]) => (
            <button key={id} type="button" onClick={() => onOpenTool?.(id)} className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-left font-medium truncate">
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export function renderBatch18ItDeskPartB(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  const {showToast} = useApp();
  if (!['b18-1789', 'b18-1790', 'b18-1791', 'b18-1792', 'b18-1793', 'b18-1794', 'b18-1795', 'b18-1796', 'b18-1797', 'b18-1798', 'b18-1799', 'b18-1800'].includes(k)) {
    return null;
  }

  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      {k === 'b18-1789' && (
        <B15PrivacyPinGate configKey="pin_b18_it_network" label="IT Network Equipment Register" notice="STRICT METADATA INVENTORY ONLY — NEVER enter passwords, private keys, SNMP community strings, or API tokens. Protected by local PIN.">
          <GenericCrudRegister
            store="business"
            kind="b18_it_network_equip"
            title="IT Network Equipment Register"
            filenamePrefix="it-network-equipment"
            notice="Security Guard active: Passwords, private keys, SNMP strings, and API tokens are strictly blocked from saving."
            fields={[
              {key: 'hostname', label: 'Device Hostname / Label', required: true},
              {key: 'role', label: 'Role', type: 'select', options: ['Core Switch', 'Access Switch', 'Router / Gateway', 'Firewall', 'Wireless AP', 'Rack UPS']},
              {key: 'location', label: 'Rack / IDF Location', required: true},
              {key: 'mgmtVlan', label: 'Management Subnet / VLAN Label'},
              {key: 'firmwareVer', label: 'Firmware Version'},
              {key: 'supportEnd', label: 'Support End Date', type: 'date', defaultValue: todayYmd()},
              {key: 'notes', label: 'Port / Topology Notes (No Secrets)', type: 'textarea'},
            ]}
            validateBeforeSave={(draft) => validateNetworkRecordNoSecrets(draft)}
          />
        </B15PrivacyPinGate>
      )}
      {k === 'b18-1790' && (
        <GenericCrudRegister
          store="business"
          kind="b18_it_net_changes"
          title="IT Network Change Register"
          filenamePrefix="it-network-changes"
          notice="Administrative change register ONLY — does NOT execute live router/switch CLI or firewall rules."
          fields={[
            {key: 'changeRef', label: 'Net Change Ref #', required: true},
            {key: 'deviceSegment', label: 'Affected Segment / Device', required: true},
            {key: 'changeDate', label: 'Change Date', type: 'date', defaultValue: todayYmd()},
            {key: 'riskLevel', label: 'Risk Level', type: 'select', options: ['Low (Standard)', 'Medium', 'High', 'Emergency']},
            {key: 'rollbackPlan', label: 'Rollback Plan', required: true},
            {key: 'status', label: 'Status', type: 'select', options: ['Planned', 'Approved', 'Implemented', 'Rolled Back']},
          ]}
          validateBeforeSave={(draft) => validateNetworkRecordNoSecrets(draft)}
        />
      )}
      {k === 'b18-1791' && (
        <GenericCrudRegister
          store="business"
          kind="b18_it_cab"
          title="IT Change Approval Workflow (CAB)"
          filenamePrefix="it-change-approvals"
          fields={[
            {key: 'crNumber', label: 'Change Request #', required: true},
            {key: 'changeTitle', label: 'Change Summary', required: true},
            {key: 'changeType', label: 'Change Type', type: 'select', options: ['Standard (Pre-Approved)', 'Normal (CAB Review)', 'Emergency']},
            {key: 'cabDecision', label: 'Approval Status', type: 'select', options: ['Peer Review', 'CAB Pending', 'CAB Approved', 'Implemented - PIR OK', 'Deferred / Rejected']},
            {key: 'approver', label: 'CAB Chair / Approver'},
            {key: 'implementationWindow', label: 'Target Window'},
            {key: 'pirNotes', label: 'Test & Post-Implementation Review Notes', type: 'textarea'},
          ]}
        />
      )}
      {k === 'b18-1792' && (
        <GenericCrudRegister
          store="business"
          kind="b18_it_backup_sched"
          title="IT Backup Schedule Register"
          filenamePrefix="it-backup-schedules"
          notice="Backup policy planner & register ONLY — does NOT execute automated backups or mount live storage targets."
          fields={[
            {key: 'systemName', label: 'Protected System / Database', required: true},
            {key: 'frequency', label: 'Frequency', type: 'select', options: ['Hourly Incremental', 'Daily Nightly', 'Weekly Full', 'Monthly Archive']},
            {key: 'storageTarget', label: 'Target Repository Label', required: true},
            {key: 'retentionDays', label: 'Retention (days)', type: 'number', defaultValue: 30},
            {key: 'rpoRto', label: 'RPO / RTO Target', defaultValue: 'RPO 4h / RTO 2h'},
            {key: 'owner', label: 'Backup Owner'},
          ]}
        />
      )}
      {k === 'b18-1793' && <BackupVerificationTool />}
      {k === 'b18-1794' && (
        <GenericCrudRegister
          store="business"
          kind="b18_it_maint_win"
          title="IT System Maintenance Window Planner"
          filenamePrefix="it-maintenance-windows"
          fields={[
            {key: 'systemName', label: 'System / Service', required: true},
            {key: 'dateYmd', label: 'Maintenance Date', type: 'date', required: true, defaultValue: todayYmd()},
            {key: 'startHm', label: 'Window Start (HH:MM)', type: 'time', required: true, defaultValue: '01:00'},
            {key: 'endHm', label: 'Window End (HH:MM)', type: 'time', required: true, defaultValue: '03:00'},
            {key: 'impactNote', label: 'Expected User Impact', defaultValue: 'Brief service restart (~5 min)'},
            {key: 'status', label: 'Status', type: 'select', options: ['Scheduled', 'Notice Sent', 'Completed', 'Cancelled']},
          ]}
          validateBeforeSave={(draft, existing) =>
            detectMaintenanceOverlap(
              {systemName: String(draft.systemName || ''), dateYmd: String(draft.dateYmd || ''), startHm: String(draft.startHm || ''), endHm: String(draft.endHm || '')},
              existing.map((e) => ({id: e.id, systemName: String(e.systemName || ''), dateYmd: String(e.dateYmd || ''), startHm: String(e.startHm || ''), endHm: String(e.endHm || '')}))
            )
          }
        />
      )}
      {k === 'b18-1795' && (
        <GenericCrudRegister
          store="business"
          kind="b18_it_kb"
          title="IT Knowledge Base Article Manager"
          filenamePrefix="it-knowledge-base"
          fields={[
            {key: 'articleId', label: 'KB Article ID', required: true},
            {key: 'title', label: 'Article Title', required: true},
            {key: 'category', label: 'Category', type: 'select', options: ['Networking & VPN', 'Workstation OS', 'Identity & MFA', 'Printing & Peripherals', 'Software How-To']},
            {key: 'audience', label: 'Audience', type: 'select', options: ['End-User Self-Service', 'L1 Service Desk', 'L2 Systems Admin']},
            {key: 'reviewedDate', label: 'Last Reviewed', type: 'date', defaultValue: todayYmd()},
            {key: 'body', label: 'Symptoms & Resolution Steps', type: 'textarea', required: true},
          ]}
        />
      )}
      {k === 'b18-1796' && <TroubleshootingProcedureTool />}
      {k === 'b18-1797' && <DowntimeOutageTool />}
      {k === 'b18-1798' && (
        <GenericCrudRegister
          store="finance"
          kind="b18_it_vendor_contracts"
          title="IT Vendor Support Contract Register"
          filenamePrefix="it-vendor-contracts"
          fields={[
            {key: 'vendorName', label: 'Vendor / MSP', required: true},
            {key: 'contractRef', label: 'Contract #', required: true},
            {key: 'coverageScope', label: 'Supported Systems', required: true},
            {key: 'annualFee', label: 'Annual Cost ($)', type: 'number', defaultValue: 4800},
            {key: 'expiryDate', label: 'Contract End Date', type: 'date', required: true, defaultValue: todayYmd()},
            {key: 'noticeDays', label: 'Cancellation Notice (days)', type: 'number', defaultValue: 60},
          ]}
          extraBadges={(it) => {
            const d = daysBetweenYmd(todayYmd(), String(it.expiryDate || todayYmd()));
            return (
              <button type="button" onClick={() => { void createSharedReminderB14({title: `Vendor Contract: ${it.vendorName}`, description: String(it.contractRef || ''), date: String(it.expiryDate || todayYmd())}); showToast('Contract reminder created.', 'success'); }} className={`px-2 py-0.5 rounded font-mono ${d <= Number(it.noticeDays || 30) ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}`}>
                {d}d (+Rem)
              </button>
            );
          }}
        />
      )}
      {k === 'b18-1799' && (
        <GenericCrudRegister
          store="business"
          kind="b18_it_disposal"
          title="IT Asset Disposal Register"
          filenamePrefix="it-asset-disposal"
          notice="Administrative decommissioning register ONLY — does NOT perform cryptographic drive erasure. Always wipe media physically prior to release."
          fields={[
            {key: 'assetTag', label: 'Decommissioned Asset Tag', required: true},
            {key: 'disposalDate', label: 'Disposal Date', type: 'date', defaultValue: todayYmd()},
            {key: 'method', label: 'Disposal Method', type: 'select', options: ['Certified E-Waste Recycler', 'Vendor Buyback', 'Internal Salvage', 'Charitable Donation']},
            {key: 'wipeMethod', label: 'Media Wipe / Destruction Note', required: true, defaultValue: 'NIST 800-88 Purge Verified'},
            {key: 'certificateRef', label: 'Recycler Certificate Ref'},
            {key: 'wipeConfirmed', label: 'Data Wipe Verified Confirmed', type: 'checkbox', defaultValue: false},
            {key: 'status', label: 'Disposal Status', type: 'select', options: ['Pending Wipe Verification', 'Finalised Disposed']},
          ]}
          validateBeforeSave={(draft) => {
            if (draft.status === 'Finalised Disposed' && !draft.wipeConfirmed) {
              return 'Cannot mark Finalised Disposed until "Data Wipe Verified Confirmed" is checked.';
            }
            return null;
          }}
        />
      )}
      {k === 'b18-1800' && <ItServiceDashboardTool onOpenTool={props.onOpenTool} />}
    </ToolShell>
  );
}
