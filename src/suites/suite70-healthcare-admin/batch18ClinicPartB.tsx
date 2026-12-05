import React, {useEffect, useMemo, useState} from 'react';
import {Stethoscope} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbGetAll} from '../../storage/db';
import {escHtml, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {buildHtmlDocumentBlob, GenericCrudRegister, MiniBarSvgChart, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {analyzeClinicOperationsMetrics, calcClinicBillingSummary, type ClinicVisitMetricRow} from './batch18ClinicEngines';

const ShiftHandoverTool: React.FC = () => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string; handoverDate: string; outgoingStaff: string; incomingStaff: string; pendingTasks: string; roomEquipmentStatus: string; ackStatus: string}>('notes', 'b18_cli_handover');
  const [outgoingStaff, setOutgoingStaff] = useState('');
  const [incomingStaff, setIncomingStaff] = useState('');
  const [pendingTasks, setPendingTasks] = useState('');
  const [roomEquipmentStatus, setRoomEquipmentStatus] = useState('All reception & consultation rooms cleared; printer Paper OK');
  const [ackStatus, setAckStatus] = useState('Acknowledged by Incoming Lead');

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Administrative reception & facility shift handover ONLY — must NOT substitute for clinical patient care handover." tone="amber" />
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (!outgoingStaff.trim() || !incomingStaff.trim()) { showToast('Outgoing & incoming staff names required.', 'error'); return; }
        await saveItem({handoverDate: todayYmd(), outgoingStaff, incomingStaff, pendingTasks, roomEquipmentStatus, ackStatus});
        setPendingTasks('');
        showToast('Shift handover recorded.', 'success');
      }} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <label className="space-y-1"><span className="text-slate-500">Outgoing Shift Lead *</span><input value={outgoingStaff} onChange={(e) => setOutgoingStaff(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Incoming Shift Lead *</span><input value={incomingStaff} onChange={(e) => setIncomingStaff(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Acknowledgement</span><select value={ackStatus} onChange={(e) => setAckStatus(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Acknowledged by Incoming Lead</option><option>Pending Sign-Off</option></select></label>
        <label className="space-y-1 sm:col-span-3"><span className="text-slate-500">Pending Administrative Tasks</span><textarea rows={2} value={pendingTasks} onChange={(e) => setPendingTasks(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1 sm:col-span-3"><span className="text-slate-500">Rooms & Equipment Status</span><input value={roomEquipmentStatus} onChange={(e) => setRoomEquipmentStatus(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <div className="sm:col-span-3 flex gap-2">
          <button type="submit" className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Save Handover</button>
          <button type="button" onClick={async () => {
            const bytes = await generateStructuredPdf('Clinic Admin Shift Handover', `${items.length} handover logs`, items.map((h) => ({heading: `${h.handoverDate}: ${h.outgoingStaff} → ${h.incomingStaff}`, lines: [`Status: ${h.ackStatus}`, `Rooms: ${h.roomEquipmentStatus}`, `Pending: ${h.pendingTasks}`]})));
            downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'clinic-shift-handover.pdf');
          }} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Export PDF</button>
          <button type="button" onClick={() => downloadBlob(buildHtmlDocumentBlob('Clinic Shift Handover', `<h1>Clinic Admin Shift Handover</h1>${items.map((h) => `<h3>${escHtml(h.handoverDate)} (${escHtml(h.outgoingStaff)} → ${escHtml(h.incomingStaff)})</h3><p>${escHtml(h.pendingTasks)}</p><p><em>${escHtml(h.ackStatus)}</em></p>`).join('')}`), 'clinic-handover.html')} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">HTML</button>
        </div>
      </form>
      <div className="space-y-2">
        {items.map((h) => (
          <div key={h.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex justify-between">
            <div><div className="font-semibold">{h.handoverDate}: {h.outgoingStaff} → {h.incomingStaff} ({h.ackStatus})</div><div className="text-slate-500">{h.pendingTasks || 'No pending items'}</div></div>
            <button type="button" onClick={() => void removeItem(h.id)} className="text-rose-600">Remove</button>
          </div>
        ))}
      </div>
    </div>
  );
};

const ClinicPerformanceAnalyserTool: React.FC = () => {
  const {showToast} = useApp();
  const [rows, setRows] = useState<ClinicVisitMetricRow[]>([
    {department: 'General Practice', status: 'Completed', checkInHm: '09:00', seenHm: '09:14'},
    {department: 'General Practice', status: 'Cancelled', checkInHm: '09:30', seenHm: '09:30'},
    {department: 'Dental Admin', status: 'Completed', checkInHm: '10:00', seenHm: '10:22'},
    {department: 'Physiotherapy', status: 'Completed', checkInHm: '11:00', seenHm: '11:08'},
  ]);
  const [csvText, setCsvText] = useState('');
  const [department, setDepartment] = useState('General Practice');
  const [status, setStatus] = useState<'Completed' | 'Cancelled' | 'No-Show'>('Completed');
  const [checkInHm, setCheckInHm] = useState('14:00');
  const [seenHm, setSeenHm] = useState('14:15');
  const stats = useMemo(() => analyzeClinicOperationsMetrics(rows), [rows]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Operational scheduling & queue throughput metrics ONLY — NOT a measure of clinical quality or medical outcomes." tone="amber" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
          <input value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="Department" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={status} onChange={(e) => setStatus(e.target.value as ClinicVisitMetricRow['status'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Completed</option><option>Cancelled</option><option>No-Show</option></select>
          <input type="time" value={checkInHm} onChange={(e) => setCheckInHm(e.target.value)} title="Check-In" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="time" value={seenHm} onChange={(e) => setSeenHm(e.target.value)} title="Seen Time" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={() => setRows([...rows, {department, status, checkInHm, seenHm}])} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Entry</button>
        </div>
        <div className="flex gap-2">
          <textarea rows={2} value={csvText} onChange={(e) => setCsvText(e.target.value)} placeholder="CSV import: Department,Completed|Cancelled|No-Show,CheckInHH:MM,SeenHH:MM" className="flex-1 p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={() => {
            const parsed: ClinicVisitMetricRow[] = [];
            for (const line of csvText.split(/\r?\n/)) {
              const p = line.split(',').map((x) => x.trim());
              if (p.length >= 4 && (p[1] === 'Completed' || p[1] === 'Cancelled' || p[1] === 'No-Show')) {
                parsed.push({department: p[0], status: p[1], checkInHm: p[2], seenHm: p[3]});
              }
            }
            if (!parsed.length) { showToast('Invalid CSV format.', 'error'); return; }
            setRows([...rows, ...parsed]);
            setCsvText('');
            showToast(`Imported ${parsed.length} records.`, 'success');
          }} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 self-end">Import CSV</button>
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold">{stats.totalAppointments}</div><div className="font-sans text-slate-500">Total Records</div></div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/30 p-3"><div className="text-xl font-bold">{stats.attendanceRatePct}%</div><div className="font-sans text-emerald-800 dark:text-emerald-200">Attendance Rate</div></div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 p-3"><div className="text-xl font-bold">{stats.cancellationRatePct}%</div><div className="font-sans text-amber-800 dark:text-amber-200">Cancel / No-Show</div></div>
        <div className="rounded-xl border border-blue-200 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-xl font-bold">{stats.avgWaitMin} min</div><div className="font-sans text-blue-800 dark:text-blue-200">Avg Admin Wait</div></div>
      </div>
      {stats.byDepartment.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <MiniBarSvgChart data={stats.byDepartment.map((d) => ({label: d.department, value: d.count}))} unit="appts" />
        </div>
      )}
    </div>
  );
};

const SUITE70_SHORTCUTS: Array<[string, string]> = [
  ['b18-1751-clinic-profile-manager', 'Clinic Profile'],
  ['b18-1752-patient-registration-administration', 'Patient Registration'],
  ['b18-1753-patient-appointment-scheduler', 'Appointment Scheduler'],
  ['b18-1754-doctor-availability-planner', 'Doctor Availability'],
  ['b18-1755-clinic-queue-management-board', 'Queue Board'],
  ['b18-1756-clinic-department-register', 'Departments'],
  ['b18-1757-clinic-staff-roster-planner', 'Staff Roster'],
  ['b18-1758-clinic-room-allocation-planner', 'Room Allocation'],
  ['b18-1759-clinic-equipment-register', 'Equipment Register'],
  ['b18-1760-medical-equipment-maintenance-scheduler', 'Equip Maintenance'],
  ['b18-1761-clinic-inventory-register', 'Clinic Inventory'],
  ['b18-1762-medical-supply-expiry-tracker', 'Supply Expiry'],
  ['b18-1763-clinic-purchase-requisition-manager', 'Purchase Requisitions'],
  ['b18-1764-clinic-billing-record-manager', 'Billing Records'],
  ['b18-1765-clinic-insurance-claim-register', 'Insurance Claims'],
  ['b18-1766-clinic-document-register', 'Clinic Documents'],
  ['b18-1767-clinic-referral-register', 'Referral Register'],
  ['b18-1768-clinic-feedback-register', 'Feedback Register'],
  ['b18-1769-clinic-complaint-management-register', 'Complaint Register'],
  ['b18-1770-clinic-cleaning-schedule-planner', 'Cleaning Schedule'],
  ['b18-1771-clinic-facility-maintenance-register', 'Facility Maintenance'],
  ['b18-1772-clinic-incident-administration-register', 'Incident Admin'],
  ['b18-1773-clinic-shift-handover-builder', 'Shift Handover'],
  ['b18-1774-clinic-operations-performance-analyser', 'Operations Analyser'],
];

const ClinicAdminDashboardTool: React.FC<{onOpenTool?: (id: string) => void}> = ({onOpenTool}) => {
  const [counts, setCounts] = useState({patients: 0, appts: 0, queue: 0, outstandingBilling: 0, openIncidents: 0, pendingMaint: 0});
  useEffect(() => {
    Promise.all([
      dbGetAll<{id: string; kind?: string; status?: string}>('business'),
      dbGetAll<{id: string; kind?: string}>('contacts'),
      dbGetAll<{id: string; kind?: string; billedAmount?: number; paidAmount?: number}>('finance'),
    ]).then(([biz, cts, fin]) => {
      const patients = cts.filter((x) => x.kind === 'b18_cli_patients').length;
      const appts = biz.filter((x) => x.kind === 'b18_cli_appts' && x.status === 'Booked').length;
      const queue = biz.filter((x) => x.kind === 'b18_cli_queue' && x.status === 'Waiting').length;
      const openIncidents = biz.filter((x) => x.kind === 'b18_cli_incidents' && x.status !== 'Closed').length;
      const pendingMaint = biz.filter((x) => x.kind === 'b18_cli_fac_maint' && x.status !== 'Resolved').length;
      const bil = calcClinicBillingSummary(fin.filter((x) => x.kind === 'b18_cli_billing').map((b) => ({billedAmount: Number(b.billedAmount || 0), paidAmount: Number(b.paidAmount || 0)})));
      setCounts({patients, appts, queue, outstandingBilling: bil.totalOutstanding, openIncidents, pendingMaint});
    });
  }, []);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Healthcare administrative dashboard ONLY — non-clinical operational counts; does NOT perform diagnosis or medical triage." tone="amber" />
      <div className="flex items-center gap-2 font-bold text-sm"><Stethoscope className="w-4 h-4 text-teal-600" /> Healthcare Facility Administration Dashboard</div>
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold">{counts.patients}</div><div className="font-sans text-slate-500">Admin Profiles</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold">{counts.appts}</div><div className="font-sans text-slate-500">Booked Appts</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold">{counts.queue}</div><div className="font-sans text-slate-500">Queue Waiting</div></div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 p-3"><div className="text-xl font-bold">{counts.outstandingBilling.toFixed(0)}</div><div className="font-sans text-amber-800 dark:text-amber-200">Billing Due</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold">{counts.pendingMaint}</div><div className="font-sans text-slate-500">Facility Tasks</div></div>
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 p-3"><div className="text-xl font-bold">{counts.openIncidents}</div><div className="font-sans text-rose-800 dark:text-rose-200">Open Incidents</div></div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-semibold text-sm">All Suite 70 Healthcare Administration Tools</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {SUITE70_SHORTCUTS.map(([id, label]) => (
            <button key={id} type="button" onClick={() => onOpenTool?.(id)} className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-left font-medium truncate">
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export function renderBatch18ClinicPartB(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  if (!['b18-1764', 'b18-1765', 'b18-1766', 'b18-1767', 'b18-1768', 'b18-1769', 'b18-1770', 'b18-1771', 'b18-1772', 'b18-1773', 'b18-1774', 'b18-1775'].includes(k)) {
    return null;
  }

  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      {k === 'b18-1764' && (
        <B15PrivacyPinGate configKey="pin_b18_cli_billing" label="Clinic Billing Record Manager" notice="Local billing ledger guarded by optional PIN. Does NOT process live card or bank payments.">
          <GenericCrudRegister
            store="finance"
            kind="b18_cli_billing"
            title="Clinic Billing Record Manager"
            filenamePrefix="clinic-billing"
            fields={[
              {key: 'receiptRef', label: 'Invoice / Receipt Ref', required: true},
              {key: 'patientRef', label: 'Patient Admin Ref #', required: true},
              {key: 'serviceDescription', label: 'Administrative Service Description', required: true},
              {key: 'billedAmount', label: 'Billed Amount', type: 'number', required: true, defaultValue: 120},
              {key: 'paidAmount', label: 'Paid Amount', type: 'number', defaultValue: 120},
              {key: 'billDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
            ]}
            summaryMetrics={(items) => {
              const s = calcClinicBillingSummary(items.map((i) => ({billedAmount: Number(i.billedAmount || 0), paidAmount: Number(i.paidAmount || 0)})));
              return [
                {label: 'Total Billed', value: s.totalBilled.toFixed(2)},
                {label: 'Total Paid', value: s.totalPaid.toFixed(2)},
                {label: 'Outstanding Balance', value: s.totalOutstanding.toFixed(2)},
              ];
            }}
          />
        </B15PrivacyPinGate>
      )}
      {k === 'b18-1765' && (
        <GenericCrudRegister store="finance" kind="b18_cli_claims" title="Clinic Insurance Claim Register" filenamePrefix="clinic-insurance-claims" fields={[
          {key: 'claimRef', label: 'Claim Ref #', required: true},
          {key: 'patientRef', label: 'Patient Admin Ref #', required: true},
          {key: 'insurer', label: 'Insurance Provider', required: true},
          {key: 'submittedDate', label: 'Submission Date', type: 'date', defaultValue: todayYmd()},
          {key: 'claimedAmount', label: 'Claimed Amount', type: 'number', defaultValue: 0},
          {key: 'status', label: 'Claim Status', type: 'select', options: ['Pending', 'Approved', 'Rejected', 'Settled']},
        ]} />
      )}
      {k === 'b18-1766' && (
        <GenericCrudRegister store="business" kind="b18_cli_docs" title="Clinic Document Register" filenamePrefix="clinic-documents" fields={[
          {key: 'docRef', label: 'Document Ref', required: true},
          {key: 'docType', label: 'Type', type: 'select', options: ['Clinic Policy', 'Consent Template', 'Facility Permit', 'SOP Manual', 'Admin Record']},
          {key: 'department', label: 'Department', required: true},
          {key: 'reviewDate', label: 'Review / Expiry Date', type: 'date', defaultValue: todayYmd()},
          {key: 'fileRef', label: 'Local File Path / Ref'},
        ]} />
      )}
      {k === 'b18-1767' && (
        <GenericCrudRegister
          store="business"
          kind="b18_cli_referrals"
          title="Clinic Referral Register"
          filenamePrefix="clinic-referrals"
          notice="Administrative referral log ONLY — does NOT determine medical necessity or triage urgency."
          fields={[
            {key: 'referralRef', label: 'Referral Ref #', required: true},
            {key: 'referralDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
            {key: 'referringParty', label: 'Referring Party / Dept', required: true},
            {key: 'receivingFacility', label: 'Receiving Facility / Specialist', required: true},
            {key: 'followUpDate', label: 'Follow-Up Date', type: 'date', defaultValue: todayYmd()},
            {key: 'status', label: 'Admin Status', type: 'select', options: ['Issued', 'Appointment Booked', 'Completed', 'Cancelled']},
          ]}
        />
      )}
      {k === 'b18-1768' && (
        <GenericCrudRegister store="notes" kind="b18_cli_feedback" title="Clinic Feedback Register" filenamePrefix="clinic-feedback" fields={[
          {key: 'category', label: 'Category', type: 'select', options: ['Reception & Scheduling', 'Waiting Area', 'Billing Clarity', 'Compliment', 'General Suggestion']},
          {key: 'anonymous', label: 'Anonymous Submission', type: 'checkbox'},
          {key: 'submitterNote', label: 'Submitter Name (omit if anonymous)'},
          {key: 'status', label: 'Review Status', type: 'select', options: ['New', 'Reviewed', 'Follow-Up Action Planned']},
          {key: 'details', label: 'Feedback Summary & Action', type: 'textarea', required: true},
        ]} />
      )}
      {k === 'b18-1769' && (
        <GenericCrudRegister store="business" kind="b18_cli_complaints" title="Clinic Complaint Management Register" filenamePrefix="clinic-complaints" fields={[
          {key: 'complaintRef', label: 'Complaint Ref #', required: true},
          {key: 'category', label: 'Category', type: 'select', options: ['Wait Time', 'Communication', 'Billing Dispute', 'Facility Issue', 'Service Concern']},
          {key: 'submittedDate', label: 'Submitted Date', type: 'date', defaultValue: todayYmd()},
          {key: 'assignedStaff', label: 'Investigating Officer', required: true},
          {key: 'status', label: 'Status', type: 'select', options: ['Open', 'Under Review', 'Response Sent', 'Closed']},
          {key: 'resolutionHistory', label: 'Audit & Resolution Notes', type: 'textarea', required: true},
        ]} />
      )}
      {k === 'b18-1770' && (
        <GenericCrudRegister
          store="business"
          kind="b18_cli_cleaning"
          title="Clinic Cleaning Schedule Planner"
          filenamePrefix="clinic-cleaning-schedule"
          notice="Routine housekeeping schedule planner ONLY — does NOT provide clinical infection-control validation or sterilisation certification."
          fields={[
            {key: 'zoneOrRoom', label: 'Room / Area', required: true},
            {key: 'taskName', label: 'Cleaning Task', required: true},
            {key: 'frequency', label: 'Frequency', type: 'select', options: ['Twice Daily', 'Daily', 'Between Sessions', 'Weekly Deep Clean']},
            {key: 'staffMember', label: 'Assigned Staff', required: true},
            {key: 'completedAt', label: 'Last Completed Timestamp', defaultValue: `${todayYmd()} 08:00`},
            {key: 'status', label: 'Status', type: 'select', options: ['Outstanding', 'Completed']},
          ]}
        />
      )}
      {k === 'b18-1771' && (
        <GenericCrudRegister store="business" kind="b18_cli_fac_maint" title="Clinic Facility Maintenance Register" filenamePrefix="clinic-facility-maintenance" fields={[
          {key: 'workOrderRef', label: 'Work Order #', required: true},
          {key: 'location', label: 'Room / Wing', required: true},
          {key: 'issueSummary', label: 'Issue Description', required: true},
          {key: 'priority', label: 'Priority', type: 'select', options: ['Routine', 'Urgent Facility', 'Planned Upgrade']},
          {key: 'repairCost', label: 'Estimated / Actual Cost', type: 'number', defaultValue: 0},
          {key: 'status', label: 'Status', type: 'select', options: ['Reported', 'Assigned', 'Resolved']},
        ]} />
      )}
      {k === 'b18-1772' && (
        <B15PrivacyPinGate configKey="pin_b18_cli_incidents" label="Clinic Incident Administration Register" notice="Protected administrative incident log. Must NOT be used to generate clinical causation, diagnoses, or regulatory notifications automatically.">
          <GenericCrudRegister store="business" kind="b18_cli_incidents" title="Clinic Incident Administration Register" filenamePrefix="clinic-incidents" fields={[
            {key: 'incidentRef', label: 'Incident Ref #', required: true},
            {key: 'incidentDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
            {key: 'location', label: 'Location', required: true},
            {key: 'category', label: 'Admin Category', type: 'select', options: ['Slip / Trip', 'Equipment Fault', 'Admin Record Error', 'Privacy Notice', 'Facility Hazard']},
            {key: 'status', label: 'Review Status', type: 'select', options: ['Logged', 'Admin Review', 'CAPA Assigned', 'Closed']},
            {key: 'auditNotes', label: 'Factual Log & Audit History', type: 'textarea', required: true},
          ]} />
        </B15PrivacyPinGate>
      )}
      {k === 'b18-1773' && <ShiftHandoverTool />}
      {k === 'b18-1774' && <ClinicPerformanceAnalyserTool />}
      {k === 'b18-1775' && <ClinicAdminDashboardTool onOpenTool={props.onOpenTool} />}
    </ToolShell>
  );
}
