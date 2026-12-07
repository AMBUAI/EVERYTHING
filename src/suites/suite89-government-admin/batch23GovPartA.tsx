import React, {useState} from 'react';
import {Bell, Download, Plus, Trash2} from 'lucide-react';
import {createSharedReminderB14, escHtml, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {buildHtmlDocumentBlob, GenericCrudRegister, SuiteNotice} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {addWorkingDaysYmd} from './batch23GovEngines';

const GOV_DISCLAIMER =
  'Administrative record-management tool only. Does NOT impersonate official government portals, issue official government certificates, or submit applications externally.';

export function renderBatch23GovPartA({tool}: ToolComponentProps): React.ReactElement | null {
  const k = tool.componentKey;
  if (k === 'b23-2226') return <GovDepartmentDirectoryManager />;
  if (k === 'b23-2227') return <PublicOfficeEmployeeDirectory />;
  if (k === 'b23-2228') return <GovFileMovementRegister />;
  if (k === 'b23-2229') return <GovCorrespondenceInwardRegister />;
  if (k === 'b23-2230') return <GovCorrespondenceOutwardRegister />;
  if (k === 'b23-2231') return <PublicGrievanceIntakeManager />;
  if (k === 'b23-2232') return <PublicGrievanceResolutionTracker />;
  if (k === 'b23-2233') return <GovApplicationWorkflowManager />;
  if (k === 'b23-2234') return <PublicServiceChecklistBuilder />;
  if (k === 'b23-2235') return <GovServiceDeadlineTracker />;
  if (k === 'b23-2236') return <GovMeetingProceedingsRegister />;
  if (k === 'b23-2237') return <GovResolutionDecisionRegister />;
  return null;
}

function GovDepartmentDirectoryManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_gov_dept"
      title="Government Department Directory Manager"
      filenamePrefix="gov-department-directory"
      notice={GOV_DISCLAIMER}
      noticeTone="blue"
      fields={[
        {key: 'deptCode', label: 'Department Code', required: true, placeholder: 'DEPT-PW-01'},
        {key: 'deptName', label: 'Department / Office Name', required: true, placeholder: 'Municipal Public Works Dept'},
        {key: 'jurisdiction', label: 'Jurisdiction / Division', placeholder: 'District North'},
        {key: 'headOfficer', label: 'Department Head', placeholder: 'Director R. Menon'},
        {key: 'contactRef', label: 'Office Desk / Ext', placeholder: 'Desk-104 / ext 210'},
        {key: 'officeAddress', label: 'Office Location', placeholder: 'Civic Annex Building, Floor 2'},
      ]}
      validateBeforeSave={(draft, existing) => {
        const code = String(draft.deptCode || '').trim().toUpperCase();
        if (existing.some((x) => String(x.deptCode || '').trim().toUpperCase() === code)) {
          return `Department Code "${code}" already exists.`;
        }
        return null;
      }}
      summaryMetrics={(items) => [{label: 'Registered Departments', value: items.length}]}
    />
  );
}

function PublicOfficeEmployeeDirectory() {
  return (
    <B15PrivacyPinGate
      configKey="b23_gov_emp_pin"
      label="Public Office Employee Directory"
      notice="Protected locally with an optional privacy PIN to safeguard staff IDs and masked contact channels."
    >
      <GenericCrudRegister
        store="business"
        kind="b23_gov_employee"
        title="Public Office Employee Directory"
        filenamePrefix="gov-employee-directory"
        notice={GOV_DISCLAIMER}
        noticeTone="blue"
        fields={[
          {key: 'empId', label: 'Employee ID', required: true, placeholder: 'GOV-EMP-412'},
          {key: 'fullName', label: 'Official Name', required: true, placeholder: 'S. Venkatraman'},
          {key: 'designation', label: 'Designation / Role', required: true, placeholder: 'Section Officer'},
          {key: 'department', label: 'Department', required: true, placeholder: 'Revenue & Land Records'},
          {key: 'contactRef', label: 'Contact Ref', placeholder: '+91 98100 00412', maskDisplay: true},
          {key: 'status', label: 'Duty Status', type: 'select', options: ['Active', 'Deputation', 'On Leave', 'Retired']},
        ]}
        validateBeforeSave={(draft, existing) => {
          const id = String(draft.empId || '').trim().toUpperCase();
          if (existing.some((x) => String(x.empId || '').trim().toUpperCase() === id)) {
            return `Employee ID "${id}" already exists.`;
          }
          return null;
        }}
        summaryMetrics={(items) => [
          {label: 'Officials Listed', value: items.length},
          {label: 'Active', value: items.filter((i) => i.status === 'Active').length},
        ]}
      />
    </B15PrivacyPinGate>
  );
}

function GovFileMovementRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_gov_file_move"
      title="Government File Movement Register"
      filenamePrefix="gov-file-movements"
      notice={`Track physical/internal office file dak transfers, responsible desks, forwarding dates, and closure state. ${GOV_DISCLAIMER}`}
      noticeTone="blue"
      fields={[
        {key: 'fileRef', label: 'File Reference #', required: true, placeholder: 'FILE-2026/PW/089'},
        {key: 'subject', label: 'File Subject', required: true, placeholder: 'Drainage Repair Sanction'},
        {key: 'fromOffice', label: 'Origin Office', required: true, placeholder: 'Engineering Cell'},
        {key: 'currentOffice', label: 'Current Desk / Office', required: true, placeholder: 'Accounts & Audit'},
        {key: 'handler', label: 'Handling Official', placeholder: 'A. Kulkarni'},
        {key: 'forwardDate', label: 'Forwarding Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'status', label: 'Closure Status', type: 'select', options: ['In Transit', 'Under Review', 'Pending Sign-Off', 'Closed / Archived']},
        {key: 'pendingActions', label: 'Pending Actions', type: 'textarea', hideInTable: true},
      ]}
      summaryMetrics={(items) => [
        {label: 'Tracked Files', value: items.length},
        {label: 'Pending Closure', value: items.filter((i) => i.status !== 'Closed / Archived').length},
      ]}
    />
  );
}

function GovCorrespondenceInwardRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_gov_inward"
      title="Government Correspondence Inward Register"
      filenamePrefix="gov-inward-dak"
      notice={GOV_DISCLAIMER}
      noticeTone="slate"
      fields={[
        {key: 'diaryNo', label: 'Inward Diary #', required: true, placeholder: 'INW-2026-105'},
        {key: 'receivedDate', label: 'Date Received', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'sender', label: 'Sender / Agency', required: true, placeholder: 'State Water Authority'},
        {key: 'subject', label: 'Subject Summary', required: true, placeholder: 'Quarterly compliance circular'},
        {key: 'assignedDept', label: 'Assigned Section', required: true, placeholder: 'Operations Wing'},
        {key: 'actionStatus', label: 'Action Status', type: 'select', options: ['Received', 'Assigned', 'Actioned', 'Filed']},
      ]}
      validateBeforeSave={(draft, existing) => {
        const no = String(draft.diaryNo || '').trim().toUpperCase();
        if (existing.some((x) => String(x.diaryNo || '').trim().toUpperCase() === no)) {
          return `Inward Diary # "${no}" already exists.`;
        }
        return null;
      }}
      summaryMetrics={(items) => [{label: 'Inward Entries', value: items.length}]}
    />
  );
}

function GovCorrespondenceOutwardRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_gov_outward"
      title="Government Correspondence Outward Register"
      filenamePrefix="gov-outward-dispatch"
      notice={GOV_DISCLAIMER}
      noticeTone="slate"
      fields={[
        {key: 'dispatchNo', label: 'Outward Dispatch #', required: true, placeholder: 'OUT-2026-308'},
        {key: 'dispatchDate', label: 'Dispatch Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'recipient', label: 'Recipient / Office', required: true, placeholder: 'District Collectorate'},
        {key: 'subject', label: 'Subject Summary', required: true, placeholder: 'Action Taken Report Q3'},
        {key: 'dispatchMode', label: 'Mode', type: 'select', options: ['Speed Post', 'Official Courier', 'Inter-Office Dak', 'Authorised Email']},
        {key: 'deliveryRef', label: 'Tracking / Receipt Ref', placeholder: 'SP-8849201'},
      ]}
      validateBeforeSave={(draft, existing) => {
        const no = String(draft.dispatchNo || '').trim().toUpperCase();
        if (existing.some((x) => String(x.dispatchNo || '').trim().toUpperCase() === no)) {
          return `Outward Dispatch # "${no}" already exists.`;
        }
        return null;
      }}
      summaryMetrics={(items) => [{label: 'Outward Dispatches', value: items.length}]}
    />
  );
}

function PublicGrievanceIntakeManager() {
  return (
    <B15PrivacyPinGate
      configKey="b23_gov_grievance_pin"
      label="Public Grievance Intake Manager"
      notice="Protected locally with an optional privacy PIN to safeguard citizen complainant names and masked contact details."
    >
      <GenericCrudRegister
        store="business"
        kind="b23_gov_grievance"
        title="Public Grievance Intake Manager"
        filenamePrefix="gov-grievance-intake"
        notice={GOV_DISCLAIMER}
        noticeTone="amber"
        fields={[
          {key: 'trackingRef', label: 'Tracking Ref #', required: true, placeholder: 'GRV-2026-041'},
          {key: 'citizenName', label: 'Citizen / Complainant', required: true, placeholder: 'M. Sharma'},
          {key: 'citizenContact', label: 'Masked Contact', required: true, placeholder: '+91 98200 11223', maskDisplay: true},
          {key: 'category', label: 'Grievance Category', type: 'select', options: ['Water Supply', 'Sanitation', 'Roads & Streetlights', 'Civic Records', 'Public Welfare', 'Other']},
          {key: 'location', label: 'Ward / Location', required: true, placeholder: 'Ward 14, East Block'},
          {key: 'assignedDept', label: 'Assigned Dept', required: true, placeholder: 'Municipal Engineering'},
          {key: 'status', label: 'Status', type: 'select', options: ['Logged', 'Assigned', 'Under Field Verification', 'Resolved', 'Closed']},
        ]}
        validateBeforeSave={(draft, existing) => {
          const ref = String(draft.trackingRef || '').trim().toUpperCase();
          if (existing.some((x) => String(x.trackingRef || '').trim().toUpperCase() === ref)) {
            return `Grievance Tracking Ref "${ref}" already exists.`;
          }
          return null;
        }}
        summaryMetrics={(items) => [
          {label: 'Total Grievances', value: items.length},
          {label: 'Pending Resolution', value: items.filter((i) => i.status !== 'Resolved' && i.status !== 'Closed').length},
        ]}
      />
    </B15PrivacyPinGate>
  );
}

function PublicGrievanceResolutionTracker() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_gov_grievance_res"
      title="Public Grievance Resolution Tracker"
      filenamePrefix="gov-grievance-resolutions"
      notice={GOV_DISCLAIMER}
      noticeTone="blue"
      fields={[
        {key: 'trackingRef', label: 'Grievance Ref #', required: true, placeholder: 'GRV-2026-041'},
        {key: 'officer', label: 'Actioning Officer', required: true, placeholder: 'Junior Engineer K. Rao'},
        {key: 'actionDate', label: 'Action Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'outcome', label: 'Resolution Stage', type: 'select', options: ['Site Inspected', 'Work Ordered', 'Remediated', 'Citizen Confirmed', 'Closed']},
        {key: 'actionsTaken', label: 'Actions & Findings', type: 'textarea', required: true, hideInTable: true},
      ]}
      summaryMetrics={(items) => [{label: 'Resolution Updates', value: items.length}]}
    />
  );
}

function GovApplicationWorkflowManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_gov_app_workflow"
      title="Government Application Workflow Manager"
      filenamePrefix="gov-application-workflow"
      notice={`Local administrative tracking register only. ${GOV_DISCLAIMER}`}
      noticeTone="amber"
      fields={[
        {key: 'appRef', label: 'Internal File / App Ref', required: true, placeholder: 'APP-2026-881'},
        {key: 'serviceType', label: 'Administrative Service', required: true, placeholder: 'Trade Licence Renewal Desk File'},
        {key: 'stage', label: 'Current Workflow Stage', type: 'select', options: ['Intake Verified', 'Scrutiny', 'Field Check', 'Supervisor Review', 'Decision Recorded']},
        {key: 'docsChecked', label: 'Docs Checklist Complete', type: 'checkbox', defaultValue: false},
        {key: 'reviewer', label: 'Assigned Reviewer', placeholder: 'Desk Officer P. Sen'},
        {key: 'decisionNote', label: 'Decision / Remarks', type: 'textarea', hideInTable: true},
      ]}
      summaryMetrics={(items) => [
        {label: 'Tracked Files', value: items.length},
        {label: 'Docs Verified', value: items.filter((i) => Boolean(i.docsChecked)).length},
      ]}
    />
  );
}

function PublicServiceChecklistBuilder() {
  const {showToast} = useApp();
  const [serviceName, setServiceName] = useState('Building Plan Scrutiny Dossier Checklist');
  const [sourceNote, setSourceNote] = useState('Compiled from Municipal By-Law Manual Rev 2025 (User Verified)');
  const [steps, setSteps] = useState<Array<{id: string; step: string; docRequired: string; done: boolean}>>([
    {id: 's1', step: 'Step 1: Verify property title & tax receipt copy', docRequired: 'Ownership Deed + Receipt', done: true},
    {id: 's2', step: 'Step 2: Attach licensed engineer structural stability form', docRequired: 'Form B Signed', done: false},
    {id: 's3', step: 'Step 3: Record scrutiny fee treasury challan ref', docRequired: 'Challan Receipt', done: false},
  ]);
  const [newStep, setNewStep] = useState('');
  const [newDoc, setNewDoc] = useState('');

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(serviceName, sourceNote, [
      {heading: 'Checklist Steps', lines: steps.map((s) => `[${s.done ? 'X' : ' '}] ${s.step} (Doc: ${s.docRequired || 'None'})`)},
    ]);
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'public-service-checklist.pdf');
    showToast('Checklist PDF exported.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text={`${GOV_DISCLAIMER} Enter steps and fees from your verified agency circulars only.`} tone="amber" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input value={serviceName} onChange={(e) => setServiceName(e.target.value)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" />
          <input value={sourceNote} onChange={(e) => setSourceNote(e.target.value)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input value={newStep} onChange={(e) => setNewStep(e.target.value)} placeholder="Checklist step..." className="sm:col-span-2 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={newDoc} onChange={(e) => setNewDoc(e.target.value)} placeholder="Required document..." className="sm:col-span-2 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button
            type="button"
            onClick={() => {
              if (!newStep.trim()) return;
              setSteps((p) => [...p, {id: makeB14Id('ps'), step: newStep.trim(), docRequired: newDoc.trim(), done: false}]);
              setNewStep('');
              setNewDoc('');
            }}
            className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center justify-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add Step
          </button>
        </div>
        <div className="space-y-2">
          {steps.map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={s.done} onChange={() => setSteps((p) => p.map((x) => (x.id === s.id ? {...x, done: !x.done} : x)))} />
                <span className={s.done ? 'line-through text-slate-400' : ''}>{s.step}</span>
                {s.docRequired && <span className="text-[11px] text-slate-500">({s.docRequired})</span>}
              </label>
              <button type="button" onClick={() => setSteps((p) => p.filter((x) => x.id !== s.id))} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={exportPdf} className="h-9 px-4 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold inline-flex items-center gap-1.5"><Download className="w-4 h-4" /> Export PDF</button>
          <button
            type="button"
            onClick={() => {
              const html = `<h1>${escHtml(serviceName)}</h1><p class="muted">${escHtml(sourceNote)}</p><ul>${steps.map((s) => `<li>[${s.done ? 'X' : ' '}] ${escHtml(s.step)} — <em>${escHtml(s.docRequired)}</em></li>`).join('')}</ul>`;
              downloadBlob(buildHtmlDocumentBlob(serviceName, html), 'public-service-checklist.html');
              showToast('Checklist HTML exported.', 'success');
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

function GovServiceDeadlineTracker() {
  const {showToast} = useApp();
  const [caseRef, setCaseRef] = useState('SVC-2026-19');
  const [startDate, setStartDate] = useState(todayYmd());
  const [workingDays, setWorkingDays] = useState(15);
  const [holidaysText, setHolidaysText] = useState('');

  const dueDate = addWorkingDaysYmd(
    startDate,
    workingDays,
    holidaysText.split(/[,\n]/).map((s) => s.trim()).filter(Boolean)
  );

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Calculate administrative turnaround deadlines by counting working days (Monday–Friday) while excluding custom holiday dates." tone="blue" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1"><span className="font-semibold">Case / File Ref</span><input value={caseRef} onChange={(e) => setCaseRef(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="space-y-1"><span className="font-semibold">Start / Receipt Date</span><input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="font-semibold">Target Working Days</span><input type="number" min={1} value={workingDays} onChange={(e) => setWorkingDays(Number(e.target.value) || 1)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        <label className="block space-y-1">
          <span className="font-semibold">Custom Public Holidays (YYYY-MM-DD comma or line separated)</span>
          <input value={holidaysText} onChange={(e) => setHolidaysText(e.target.value)} placeholder="2026-12-25, 2026-12-26" className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xl font-bold font-mono text-blue-700 dark:text-blue-300">{dueDate}</div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300">Calculated Working-Day Deadline for {caseRef}</div>
          </div>
          <button
            type="button"
            onClick={async () => {
              await createSharedReminderB14({
                title: `Gov Service Deadline: ${caseRef}`,
                date: dueDate,
                description: `${workingDays} working days from ${startDate}`,
              });
              showToast(`Reminder saved for ${dueDate}.`, 'success');
            }}
            className="h-9 px-3.5 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5"
          >
            <Bell className="w-4 h-4" /> Save Deadline Reminder
          </button>
        </div>
      </div>
    </div>
  );
}

function GovMeetingProceedingsRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_gov_meeting"
      title="Government Meeting & Proceedings Register"
      filenamePrefix="gov-meeting-proceedings"
      notice={GOV_DISCLAIMER}
      noticeTone="blue"
      fields={[
        {key: 'meetingRef', label: 'Meeting Ref #', required: true, placeholder: 'MTG-REV-2026-08'},
        {key: 'meetingDate', label: 'Meeting Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'committee', label: 'Committee / Board', required: true, placeholder: 'District Sanitation Committee'},
        {key: 'participants', label: 'Participants', placeholder: 'Commissioner, Medical Officer, Ward Chair'},
        {key: 'agenda', label: 'Agenda Summary', required: true, placeholder: 'Monsoon preparedness review'},
        {key: 'decisions', label: 'Decisions & Action Owners', type: 'textarea', required: true, hideInTable: true},
      ]}
      summaryMetrics={(items) => [{label: 'Proceedings Logged', value: items.length}]}
    />
  );
}

function GovResolutionDecisionRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_gov_resolution"
      title="Government Resolution & Decision Register"
      filenamePrefix="gov-resolutions"
      notice={GOV_DISCLAIMER}
      noticeTone="slate"
      fields={[
        {key: 'resNo', label: 'Resolution #', required: true, placeholder: 'RES-2026-14'},
        {key: 'resDate', label: 'Adoption Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'issuingBody', label: 'Issuing Committee / Office', required: true, placeholder: 'Standing Finance Committee'},
        {key: 'subject', label: 'Subject', required: true, placeholder: 'Streetlight LED Upgrade Approval'},
        {key: 'status', label: 'Implementation Status', type: 'select', options: ['Adopted', 'In Execution', 'Implemented', 'Superseded']},
        {key: 'summary', label: 'Decision Details', type: 'textarea', hideInTable: true},
      ]}
      summaryMetrics={(items) => [{label: 'Resolutions Logged', value: items.length}]}
    />
  );
}
