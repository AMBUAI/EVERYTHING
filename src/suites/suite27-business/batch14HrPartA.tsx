import React, {useEffect, useMemo, useState} from 'react';
import {AlertTriangle, Calendar, CheckCircle2, Download, FileText, Lock, Plus, Trash2, Unlock, Users} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbDelete, dbGetAll, dbGetById, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {buildCsv, buildIcsEvent, makeB14Id, sha256Hex, todayYmd} from '../../utils/batch14Shared';
import {generateStructuredPdf} from './batch09BizEngines';
import {
  analyzeSkillsGap,
  calculateOvertimeBreakdown,
  computeWeightedScorecard,
  detectInterviewConflicts,
  detectRosterConflicts,
  generateRotationRoster,
  type InterviewSlot,
} from './batch14HrEngines';

// ============================================================================
// Optional Local SHA-256 Privacy PIN Gate (shared across #1351, #1370, #1375)
// ============================================================================
interface HrPinConfig {
  id: string;
  pinHash: string;
  enabled: boolean;
}

export const HrPrivacyPinGate: React.FC<{label: string; children: React.ReactNode}> = ({label, children}) => {
  const {showToast} = useApp();
  const [cfg, setCfg] = useState<HrPinConfig | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [newPin, setNewPin] = useState('');

  useEffect(() => {
    dbGetById<HrPinConfig>('toolState', 'b14_hr_pin_config').then((c) => {
      setCfg(c);
      setUnlocked(!c || !c.enabled);
      setLoaded(true);
    });
  }, []);

  if (!loaded) return <div className="p-4 text-xs text-slate-500">Checking local privacy guard...</div>;

  if (!unlocked && cfg?.enabled) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 max-w-md space-y-3 text-xs">
        <div className="flex items-center gap-2 font-bold text-sm"><Lock className="w-4 h-4 text-amber-600" /> {label} — Local Privacy Lock</div>
        <p className="text-slate-500">Personal HR records remain strictly on this device. Enter your local HR PIN to view or edit records.</p>
        <div className="flex gap-2">
          <input type="password" value={pinInput} onChange={(e) => setPinInput(e.target.value)} placeholder="Enter local HR PIN" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={async () => { const h = await sha256Hex(pinInput); if (h === cfg.pinHash) { setUnlocked(true); setPinInput(''); } else { showToast('Incorrect PIN.', 'error'); } }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Unlock</button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-slate-600 dark:text-slate-400">
          <strong>Local-First Privacy:</strong> Stored locally on this device (excluded from global search). Multi-user access requires server-side authentication.
        </span>
        <div className="flex items-center gap-1.5">
          {!cfg?.enabled ? (
            <>
              <input type="password" value={newPin} onChange={(e) => setNewPin(e.target.value)} placeholder="Optional PIN (4+ chars)" className="w-36 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
              <button type="button" onClick={async () => { if (newPin.length < 4) { showToast('Use at least 4 characters.', 'error'); return; } const next: HrPinConfig = {id: 'b14_hr_pin_config', pinHash: await sha256Hex(newPin), enabled: true}; await dbPut('toolState', next); setCfg(next); setNewPin(''); showToast('Local HR PIN lock enabled.', 'success'); }} className="h-7 px-2.5 rounded bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900 font-medium inline-flex items-center gap-1"><Lock className="w-3 h-3" /> Enable Lock</button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => setUnlocked(false)} className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Lock className="w-3 h-3" /> Lock Now</button>
              <button type="button" onClick={async () => { await dbDelete('toolState', 'b14_hr_pin_config'); setCfg(null); showToast('Local PIN removed.', 'info'); }} className="h-7 px-2.5 rounded border border-rose-300 text-rose-600 inline-flex items-center gap-1"><Unlock className="w-3 h-3" /> Disable PIN</button>
            </>
          )}
        </div>
      </div>
      {children}
    </div>
  );
};

// ============================================================================
// Shared HR Record Interfaces
// ============================================================================
export interface HrEmployeeRec {
  id: string;
  kind: 'b14_hr_emp';
  empNo: string;
  fullName: string;
  department: string;
  roleTitle: string;
  startDate: string;
  workEmail: string;
  customFields: string;
  documentRefs: string;
  status: 'Active' | 'On Leave' | 'Exited';
}

export interface HrVacancyRec {
  id: string;
  kind: 'b14_hr_vacancy';
  reqNo: string;
  title: string;
  department: string;
  location: string;
  openDate: string;
  closeDate: string;
  status: 'Open' | 'Interviewing' | 'Offer Extended' | 'Closed';
}

export interface HrApplicantRec {
  id: string;
  kind: 'b14_hr_applicant';
  name: string;
  vacancyRef: string;
  stage: 'Applied' | 'Screening' | 'Interview' | 'Final Review' | 'Offer' | 'Archived';
  notes: string;
  appliedDate: string;
}

export interface HrTrainingRec {
  id: string;
  kind: 'b14_hr_training';
  programme: string;
  participant: string;
  completedDate: string;
  certRef: string;
  expiryDate: string;
}

// ============================================================================
// #1351 Employee Profile Manager
// ============================================================================
const EmployeeProfileTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [rows, setRows] = useState<HrEmployeeRec[]>([]);
  const [empNo, setEmpNo] = useState('EMP-001');
  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('Operations');
  const [roleTitle, setRoleTitle] = useState('');
  const [startDate, setStartDate] = useState(todayYmd());
  const [workEmail, setWorkEmail] = useState('');
  const [documentRefs, setDocumentRefs] = useState('');
  const [customFields, setCustomFields] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    dbGetAll<HrEmployeeRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b14_hr_emp')));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => !q || [r.empNo, r.fullName, r.department, r.roleTitle].some((v) => v.toLowerCase().includes(q)));
  }, [rows, query]);

  const addEmp = async () => {
    if (!fullName.trim() || !empNo.trim()) {
      showToast('Enter employee ID and full name.', 'error');
      return;
    }
    const rec: HrEmployeeRec = {
      id: makeB14Id('emp'),
      kind: 'b14_hr_emp',
      empNo: empNo.trim(),
      fullName: fullName.trim(),
      department: department.trim(),
      roleTitle: roleTitle.trim() || 'Specialist',
      startDate,
      workEmail: workEmail.trim(),
      customFields: customFields.trim(),
      documentRefs: documentRefs.trim(),
      status: 'Active',
    };
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setEmpNo((prev) => prev.replace(/(\d+)$/, (m) => String(Number(m) + 1).padStart(m.length, '0')));
    setFullName('');
    setWorkEmail('');
    setDocumentRefs('');
    setCustomFields('');
    showToast('Employee profile saved locally.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <HrPrivacyPinGate label="Employee Profile Directory">
        <div className="space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <label>Employee ID *<input value={empNo} onChange={(e) => setEmpNo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Full Name *<input value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <label>Department<input value={department} onChange={(e) => setDepartment(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <label>Job Title<input value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <label>Start Date<input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Work Contact<input value={workEmail} onChange={(e) => setWorkEmail(e.target.value)} placeholder="name@company.local" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input value={customFields} onChange={(e) => setCustomFields(e.target.value)} placeholder="Configurable fields (e.g. Site=North, Shift=Day, Grade=L3)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input value={documentRefs} onChange={(e) => setDocumentRefs(e.target.value)} placeholder="Document refs (Contract ID, NDA ref)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div className="flex justify-between gap-2">
              <button type="button" onClick={() => downloadText(buildCsv(['EmpNo', 'Name', 'Department', 'Title', 'StartDate', 'Status', 'CustomFields', 'DocRefs'], filtered.map((r) => [r.empNo, r.fullName, r.department, r.roleTitle, r.startDate, r.status, r.customFields, r.documentRefs])), 'employee-directory.csv', 'text/csv')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Export CSV</button>
              <button type="button" onClick={addEmp} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Save Profile</button>
            </div>
          </div>

          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter local employees by name, ID, department..." className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
            {filtered.length === 0 ? <div className="p-6 text-center text-slate-500">No employee profiles saved locally.</div> : filtered.map((r) => (
              <div key={r.id} className="p-3.5 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <div className="font-semibold"><span className="font-mono text-blue-600 dark:text-blue-400">{r.empNo}</span> · {r.fullName} — {r.roleTitle} ({r.department})</div>
                  <div className="text-slate-500">Start: {r.startDate}{r.customFields ? ` · ${r.customFields}` : ''}{r.documentRefs ? ` · Docs: ${r.documentRefs}` : ''}</div>
                </div>
                <div className="flex items-center gap-2">
                  <select value={r.status} onChange={async (e) => { const up = {...r, status: e.target.value as HrEmployeeRec['status']}; await dbPut('business', up); setRows((p) => p.map((x) => (x.id === r.id ? up : x))); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    {['Active', 'On Leave', 'Exited'].map((s) => <option key={s}>{s}</option>)}
                  </select>
                  <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Delete</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </HrPrivacyPinGate>
    </ToolShell>
  );
};

// ============================================================================
// #1352 Job Description Builder
// ============================================================================
const JobDescriptionTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [roleTitle, setRoleTitle] = useState('Supply Chain Coordinator');
  const [department, setDepartment] = useState('Logistics & Operations');
  const [location, setLocation] = useState('Hybrid — Central Hub');
  const [summary, setSummary] = useState('Coordinate inbound receiving schedules, freight documentation, and warehouse stock accuracy.');
  const [responsibilities, setResponsibilities] = useState('- Manage carrier bookings and consignment notes\n- Audit inventory variances and lead-time metrics\n- Coordinate dock receiving & dispatch teams');
  const [qualifications, setQualifications] = useState('- 2+ years logistics/inventory coordination experience\n- Proficiency with warehouse bin tracking and spreadsheets\n- Strong written communication skills');

  const mdText = `# ${roleTitle}\n**Department:** ${department}  \n**Location:** ${location}\n\n## Role Summary\n${summary}\n\n## Key Responsibilities\n${responsibilities}\n\n## Required Skills & Qualifications\n${qualifications}\n`;

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      roleTitle,
      `Department: ${department} | Location: ${location}`,
      [
        {heading: 'Role Summary', lines: [summary]},
        {heading: 'Key Responsibilities', lines: responsibilities.split('\n').filter(Boolean)},
        {heading: 'Required Skills & Qualifications', lines: qualifications.split('\n').filter(Boolean)},
      ],
      'Job Description generated offline in EVERYTHING'
    );
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), `${roleTitle.toLowerCase().replace(/\s+/g, '-')}-jd.pdf`);
    showToast('Job description PDF exported.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={mdText}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label>Role Title<input value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Department<input value={department} onChange={(e) => setDepartment(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Work Location<input value={location} onChange={(e) => setLocation(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <label className="block">Role Summary<textarea rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label>Responsibilities<textarea rows={5} value={responsibilities} onChange={(e) => setResponsibilities(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Skills &amp; Qualifications<textarea rows={5} value={qualifications} onChange={(e) => setQualifications(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={exportPdf} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5"><FileText className="w-3.5 h-3.5" /> Export PDF</button>
            <button type="button" onClick={() => downloadText(mdText, `${roleTitle.toLowerCase().replace(/\s+/g, '-')}-jd.md`, 'text/markdown')} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export Markdown</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1353 Job Vacancy Manager
// ============================================================================
const JobVacancyTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [rows, setRows] = useState<HrVacancyRec[]>([]);
  const [reqNo, setReqNo] = useState('JOB-2026-001');
  const [title, setTitle] = useState('');
  const [department, setDepartment] = useState('Engineering');
  const [location, setLocation] = useState('Remote');
  const [openDate, setOpenDate] = useState(todayYmd());
  const [closeDate, setCloseDate] = useState(todayYmd());
  const [statusFilter, setStatusFilter] = useState('All');

  useEffect(() => {
    dbGetAll<HrVacancyRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b14_hr_vacancy')));
  }, []);

  const filtered = useMemo(() => rows.filter((r) => statusFilter === 'All' || r.status === statusFilter), [rows, statusFilter]);

  const addVacancy = async () => {
    if (!title.trim() || !reqNo.trim()) return;
    const rec: HrVacancyRec = {
      id: makeB14Id('vac'),
      kind: 'b14_hr_vacancy',
      reqNo: reqNo.trim(),
      title: title.trim(),
      department: department.trim(),
      location: location.trim(),
      openDate,
      closeDate,
      status: 'Open',
    };
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setReqNo((prev) => prev.replace(/(\d+)$/, (m) => String(Number(m) + 1).padStart(m.length, '0')));
    setTitle('');
    showToast('Vacancy saved.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
          <label>Job Req # *<input value={reqNo} onChange={(e) => setReqNo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="col-span-2">Role Title *<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="CNC Machinist" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Department<input value={department} onChange={(e) => setDepartment(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Closing Date<input type="date" value={closeDate} onChange={(e) => setCloseDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={addVacancy} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Add Opening</button>
        </div>

        <div className="flex justify-between">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option value="All">All Statuses ({rows.length})</option>
            {['Open', 'Interviewing', 'Offer Extended', 'Closed'].map((s) => <option key={s}>{s}</option>)}
          </select>
          <button type="button" onClick={() => downloadText(buildCsv(['ReqNo', 'Title', 'Department', 'Location', 'OpenDate', 'CloseDate', 'Status'], filtered.map((r) => [r.reqNo, r.title, r.department, r.location, r.openDate, r.closeDate, r.status])), 'job-vacancies.csv', 'text/csv')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Export CSV</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {filtered.length === 0 ? <div className="p-6 text-center text-slate-500">No job vacancies listed yet.</div> : filtered.map((r) => (
            <div key={r.id} className="p-3.5 flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className="font-semibold"><span className="font-mono text-blue-600 dark:text-blue-400">{r.reqNo}</span> · {r.title} ({r.department})</div>
                <div className="text-slate-500 font-mono">Open {r.openDate} → Close {r.closeDate} · {r.location}</div>
              </div>
              <div className="flex items-center gap-2">
                <select value={r.status} onChange={async (e) => { const up = {...r, status: e.target.value as HrVacancyRec['status']}; await dbPut('business', up); setRows((p) => p.map((x) => (x.id === r.id ? up : x))); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {['Open', 'Interviewing', 'Offer Extended', 'Closed'].map((s) => <option key={s}>{s}</option>)}
                </select>
                <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1354 Applicant Tracking Register
// ============================================================================
const ApplicantTrackingTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [rows, setRows] = useState<HrApplicantRec[]>([]);
  const [name, setName] = useState('');
  const [vacancyRef, setVacancyRef] = useState('JOB-2026-001');
  const [stage, setStage] = useState<HrApplicantRec['stage']>('Applied');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<HrApplicantRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b14_hr_applicant').reverse()));
  }, []);

  const addApp = async () => {
    if (!name.trim()) return;
    const rec: HrApplicantRec = {
      id: makeB14Id('app'),
      kind: 'b14_hr_applicant',
      name: name.trim(),
      vacancyRef: vacancyRef.trim(),
      stage,
      notes: notes.trim(),
      appliedDate: todayYmd(),
    };
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setName('');
    setNotes('');
    showToast('Applicant recorded locally.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label>Candidate Name *<input value={name} onChange={(e) => setName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Vacancy Ref<input value={vacancyRef} onChange={(e) => setVacancyRef(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Stage
              <select value={stage} onChange={(e) => setStage(e.target.value as HrApplicantRec['stage'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {['Applied', 'Screening', 'Interview', 'Final Review', 'Offer', 'Archived'].map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Interview notes, portfolio links..." className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={addApp} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Add Applicant</button>
            <button type="button" onClick={() => downloadText(buildCsv(['Candidate', 'Vacancy', 'Stage', 'AppliedDate', 'Notes'], rows.map((r) => [r.name, r.vacancyRef, r.stage, r.appliedDate, r.notes])), 'applicants.csv', 'text/csv')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">CSV</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {rows.length === 0 ? <div className="p-6 text-center text-slate-500">No applicants saved locally.</div> : rows.map((r) => (
            <div key={r.id} className="p-3.5 flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className="font-semibold">{r.name} <span className="font-mono text-blue-600 dark:text-blue-400">({r.vacancyRef})</span></div>
                <div className="text-slate-500">{r.appliedDate}{r.notes ? ` · ${r.notes}` : ''}</div>
              </div>
              <div className="flex items-center gap-2">
                <select value={r.stage} onChange={async (e) => { const up = {...r, stage: e.target.value as HrApplicantRec['stage']}; await dbPut('business', up); setRows((p) => p.map((x) => (x.id === r.id ? up : x))); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {['Applied', 'Screening', 'Interview', 'Final Review', 'Offer', 'Archived'].map((s) => <option key={s}>{s}</option>)}
                </select>
                <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1355 Candidate Interview Scheduler
// ============================================================================
const InterviewSchedulerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [slots, setSlots] = useState<Array<InterviewSlot & {kind: 'b14_hr_interview'; location: string}>>([]);
  const [candidateName, setCandidateName] = useState('');
  const [interviewer, setInterviewer] = useState('Hiring Lead');
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [startHm, setStartHm] = useState('10:00');
  const [durationMin, setDurationMin] = useState('45');
  const [location, setLocation] = useState('Room B / Video Call');

  useEffect(() => {
    dbGetAll<InterviewSlot & {kind: string; location: string}>('business').then((all) =>
      setSlots(all.filter((x): x is InterviewSlot & {kind: 'b14_hr_interview'; location: string} => x.kind === 'b14_hr_interview'))
    );
  }, []);

  const conflicts = useMemo(() => detectInterviewConflicts(slots), [slots]);

  const addSlot = async () => {
    if (!candidateName.trim() || !interviewer.trim()) return;
    const rec = {
      id: makeB14Id('int'),
      kind: 'b14_hr_interview' as const,
      candidateName: candidateName.trim(),
      interviewer: interviewer.trim(),
      dateYmd,
      startHm,
      durationMin: Math.max(15, Number(durationMin) || 45),
      location: location.trim(),
    };
    await dbPut('business', rec);
    setSlots((p) => [...p, rec]);
    setCandidateName('');
    showToast('Interview slot scheduled.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
          <label>Candidate *<input value={candidateName} onChange={(e) => setCandidateName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Interviewer *<input value={interviewer} onChange={(e) => setInterviewer(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Date<input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Start<input type="time" value={startHm} onChange={(e) => setStartHm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Duration (min)<input type="number" min={15} step={15} value={durationMin} onChange={(e) => setDurationMin(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={addSlot} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Schedule</button>
        </div>

        {conflicts.length > 0 && (
          <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3 text-rose-800 dark:text-rose-200 space-y-1">
            <div className="font-bold">Interview Time Conflicts ({conflicts.length})</div>
            {conflicts.map((c, i) => <div key={i}>• {c.message}</div>)}
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {slots.length === 0 ? <div className="p-6 text-center text-slate-500">No interviews scheduled yet.</div> : slots.map((s) => (
            <div key={s.id} className="p-3.5 flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className="font-semibold">{s.candidateName} — Interviewer: {s.interviewer}</div>
                <div className="text-slate-500 font-mono">{s.dateYmd} · {s.startHm} ({s.durationMin} min) · {s.location}</div>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => downloadText(buildIcsEvent({title: `Interview: ${s.candidateName}`, dateYmd: s.dateYmd, startTimeHm: s.startHm, durationMinutes: s.durationMin, location: s.location, description: `Interviewer: ${s.interviewer}`}), `interview-${s.candidateName.toLowerCase().replace(/\s+/g, '-')}.ics`, 'text/calendar')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> .ICS</button>
                <button type="button" onClick={async () => { await dbDelete('business', s.id); setSlots((p) => p.filter((x) => x.id !== s.id)); }} className="text-rose-600">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1356 Interview Evaluation Scorecard
// ============================================================================
const InterviewScorecardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [candidate, setCandidate] = useState('Jordan Lee');
  const [role, setRole] = useState('Operations Analyst');
  const [criteria, setCriteria] = useState([
    {id: '1', name: 'Technical / Role Competency', weight: 40, score: 4.5, maxScore: 5, note: 'Strong Excel & ERP modeling'},
    {id: '2', name: 'Problem Solving & Case Study', weight: 35, score: 4.0, maxScore: 5, note: 'Structured root-cause walkthrough'},
    {id: '3', name: 'Collaboration & Communication', weight: 25, score: 4.5, maxScore: 5, note: 'Clear cross-team examples'},
  ]);

  const res = useMemo(() => computeWeightedScorecard(criteria), [criteria]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label>Candidate Name<input value={candidate} onChange={(e) => setCandidate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Role<input value={role} onChange={(e) => setRole(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <div className="space-y-2">
            {criteria.map((c) => (
              <div key={c.id} className="grid grid-cols-12 gap-2 items-center">
                <input value={c.name} onChange={(e) => setCriteria((p) => p.map((x) => (x.id === c.id ? {...x, name: e.target.value} : x)))} className="col-span-4 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" min={0} value={c.weight} onChange={(e) => setCriteria((p) => p.map((x) => (x.id === c.id ? {...x, weight: Number(e.target.value)} : x)))} title="Weight" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" min={0} max={c.maxScore} step="0.5" value={c.score} onChange={(e) => setCriteria((p) => p.map((x) => (x.id === c.id ? {...x, score: Number(e.target.value)} : x)))} title="Score (out of 5)" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input value={c.note} onChange={(e) => setCriteria((p) => p.map((x) => (x.id === c.id ? {...x, note: e.target.value} : x)))} placeholder="Evidence notes..." className="col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <button type="button" onClick={() => setCriteria((p) => p.filter((x) => x.id !== c.id))} className="col-span-1 text-rose-600 font-bold">×</button>
              </div>
            ))}
            <button type="button" onClick={() => setCriteria((p) => [...p, {id: makeB14Id('cr'), name: 'Criterion', weight: 20, score: 4, maxScore: 5, note: ''}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Criterion</button>
          </div>
          {res.ok ? (
            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 font-mono flex justify-between items-center">
              <span>{candidate} ({role}) Weighted Score:</span>
              <strong className="text-base">{res.weightedAvgOutOf5} / 5.00 ({res.weightedPct}%)</strong>
            </div>
          ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1357 Candidate Comparison Workspace
// ============================================================================
const CandidateComparisonTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [criteria, setCriteria] = useState(['Domain Experience (1-5)', 'Technical Test (1-5)', 'Project Ownership (1-5)']);
  const [candidates, setCandidates] = useState([
    {id: '1', label: 'Candidate A', qualificationNote: '4 yrs warehouse ops + SQL', scores: [4, 5, 4]},
    {id: '2', label: 'Candidate B', qualificationNote: '6 yrs manufacturing QC', scores: [5, 3, 5]},
  ]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-slate-600 dark:text-slate-400">
          <strong>Fair Evaluation Standard:</strong> Side-by-side comparison strictly uses job-relevant skills, qualifications, and structured rubric ratings entered by reviewers. No automated hiring selection or protected-characteristic scoring is performed.
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto space-y-3">
          <div className="flex justify-between">
            <button type="button" onClick={() => setCandidates((p) => [...p, {id: makeB14Id('cand'), label: `Candidate ${String.fromCharCode(65 + p.length)}`, qualificationNote: '', scores: criteria.map(() => 3)}])} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">+ Add Candidate</button>
            <button type="button" onClick={() => setCriteria((p) => [...p, `Criterion ${p.length + 1} (1-5)`])} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">+ Add Criterion</button>
          </div>
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="py-2 pr-2">Candidate</th>
                <th className="py-2 px-2">Entered Qualifications</th>
                {criteria.map((c, ci) => <th key={ci} className="py-2 px-2">{c}</th>)}
                <th className="py-2 pl-2 text-right">Avg</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {candidates.map((cand) => {
                const avg = cand.scores.length ? (cand.scores.reduce((s, x) => s + x, 0) / cand.scores.length).toFixed(2) : '0';
                return (
                  <tr key={cand.id}>
                    <td className="py-2 pr-2"><input value={cand.label} onChange={(e) => setCandidates((p) => p.map((x) => (x.id === cand.id ? {...x, label: e.target.value} : x)))} className="w-28 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" /></td>
                    <td className="py-2 px-2"><input value={cand.qualificationNote} onChange={(e) => setCandidates((p) => p.map((x) => (x.id === cand.id ? {...x, qualificationNote: e.target.value} : x)))} className="w-44 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></td>
                    {criteria.map((_, ci) => (
                      <td key={ci} className="py-2 px-2"><input type="number" min={1} max={5} value={cand.scores[ci] ?? 3} onChange={(e) => setCandidates((p) => p.map((x) => (x.id === cand.id ? {...x, scores: criteria.map((__, idx) => (idx === ci ? Number(e.target.value) : (x.scores[idx] ?? 3)))} : x)))} className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></td>
                    ))}
                    <td className="py-2 pl-2 text-right font-mono font-bold">{avg} / 5</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1358 Employee Onboarding & #1359 Offboarding Checklists
// ============================================================================
const OnboardingOffboardingTool: React.FC<ToolComponentProps & {mode: 'onboard' | 'offboard'}> = ({tool, onBack, onSelectSuite, mode}) => {
  const [employee, setEmployee] = useState('Alex Rivera');
  const [effectiveDate, setEffectiveDate] = useState(todayYmd());
  const [tasks, setTasks] = useState(() =>
    mode === 'onboard'
      ? [
          {id: '1', task: 'Verify signed employment contract & ID', owner: 'HR Ops', due: todayYmd(), done: true},
          {id: '2', task: 'Provision workstation, badge & desk setup', owner: 'IT Admin', due: todayYmd(), done: false},
          {id: '3', task: 'Complete safety orientation & team intro', owner: 'Line Manager', due: todayYmd(), done: false},
        ]
      : [
          {id: '1', task: 'Collect laptop, keys & facility access badge', owner: 'Facilities', due: todayYmd(), done: false},
          {id: '2', task: 'Manually revoke email, SSO, VPN & repo access in admin console', owner: 'IT Security Admin', due: todayYmd(), done: false},
          {id: '3', task: 'Conduct exit interview & confirm final payroll settlement', owner: 'HR Ops', due: todayYmd(), done: false},
        ]
  );
  const [newTask, setNewTask] = useState('');

  const doneCount = tasks.filter((t) => t.done).length;
  const pct = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        {mode === 'offboard' && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span><strong>Manual Admin Action Required:</strong> This offline checklist tracks tasks only—it does not connect to SSO/IAM providers or automatically revoke system accounts.</span>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
            <label>Employee Name<input value={employee} onChange={(e) => setEmployee(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>{mode === 'onboard' ? 'Start Date' : 'Last Working Date'}<input type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <div className="font-mono text-right">Progress: <strong>{doneCount}/{tasks.length} ({pct}%)</strong></div>
          </div>
          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-emerald-600 transition-all" style={{width: `${pct}%`}} /></div>

          <div className="flex gap-2">
            <input value={newTask} onChange={(e) => setNewTask(e.target.value)} placeholder="Add checklist task..." className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={() => { if (!newTask.trim()) return; setTasks((p) => [...p, {id: makeB14Id('tsk'), task: newTask.trim(), owner: 'HR', due: effectiveDate, done: false}]); setNewTask(''); }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">+ Add Task</button>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 border rounded-lg border-slate-200 dark:border-slate-800">
            {tasks.map((t) => (
              <label key={t.id} className="p-2.5 flex items-center justify-between gap-2 cursor-pointer">
                <div className="flex items-center gap-2.5">
                  <input type="checkbox" checked={t.done} onChange={(e) => setTasks((p) => p.map((x) => (x.id === t.id ? {...x, done: e.target.checked} : x)))} />
                  <span className={t.done ? 'line-through text-slate-400' : 'font-medium'}>{t.task}</span>
                </div>
                <span className="text-slate-500 font-mono">{t.owner} · {t.due}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1360 Employee Training Register
// ============================================================================
const EmployeeTrainingTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [rows, setRows] = useState<HrTrainingRec[]>([]);
  const [programme, setProgramme] = useState('Forklift Safety Certification');
  const [participant, setParticipant] = useState('');
  const [completedDate, setCompletedDate] = useState(todayYmd());
  const [certRef, setCertRef] = useState('CERT-2026-01');
  const [expiryDate, setExpiryDate] = useState('2027-12-01');

  useEffect(() => {
    dbGetAll<HrTrainingRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b14_hr_training').reverse()));
  }, []);

  const today = todayYmd();
  const addTraining = async () => {
    if (!programme.trim() || !participant.trim()) return;
    const rec: HrTrainingRec = {
      id: makeB14Id('trn'),
      kind: 'b14_hr_training',
      programme: programme.trim(),
      participant: participant.trim(),
      completedDate,
      certRef: certRef.trim(),
      expiryDate,
    };
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setParticipant('');
    showToast('Training record saved.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
          <label className="col-span-2">Training / Course *<input value={programme} onChange={(e) => setProgramme(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Participant *<input value={participant} onChange={(e) => setParticipant(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Completed<input type="date" value={completedDate} onChange={(e) => setCompletedDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Renewal / Expiry<input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={addTraining} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Add Record</button>
        </div>

        <div className="flex justify-end">
          <button type="button" onClick={() => downloadText(buildCsv(['Programme', 'Participant', 'Completed', 'CertRef', 'Expiry'], rows.map((r) => [r.programme, r.participant, r.completedDate, r.certRef, r.expiryDate])), 'training-register.csv', 'text/csv')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Export CSV</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {rows.length === 0 ? <div className="p-6 text-center text-slate-500">No training records stored yet.</div> : rows.map((r) => (
            <div key={r.id} className="p-3.5 flex justify-between items-center gap-2">
              <div>
                <div className="font-semibold">{r.participant} — {r.programme} {r.expiryDate && r.expiryDate <= today && <span className="ml-2 px-2 py-0.5 rounded bg-rose-100 text-rose-700 font-mono">EXPIRED</span>}</div>
                <div className="text-slate-500 font-mono">Done: {r.completedDate} · Expires: {r.expiryDate || 'N/A'} · Ref: {r.certRef}</div>
              </div>
              <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1361 Employee Skills Matrix
// ============================================================================
const SkillsMatrixTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [reqs, setReqs] = useState([
    {skill: 'Forklift Op', requiredLevel: 3},
    {skill: 'ERP Dispatch', requiredLevel: 3},
    {skill: 'First Aid', requiredLevel: 2},
  ]);
  const [staff, setStaff] = useState<Array<{employee: string; levels: Record<string, number>}>>([
    {employee: 'A. Chen', levels: {'Forklift Op': 4, 'ERP Dispatch': 3, 'First Aid': 2}},
    {employee: 'R. Patel', levels: {'Forklift Op': 2, 'ERP Dispatch': 4, 'First Aid': 1}},
    {employee: 'S. Silva', levels: {'Forklift Op': 3, 'ERP Dispatch': 2, 'First Aid': 3}},
  ]);

  const analysis = useMemo(() => analyzeSkillsGap(reqs, staff), [reqs, staff]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto space-y-3">
          <div className="flex justify-between items-center">
            <span className="font-bold text-sm">Proficiency Scale (0 = None, 1 = Novice, 2 = Competent, 3 = Proficient, 4 = Expert)</span>
            <button type="button" onClick={() => setStaff((p) => [...p, {employee: `Staff ${p.length + 1}`, levels: {}}])} className="px-3 py-1 rounded bg-blue-600 text-white font-semibold">+ Add Employee</button>
          </div>
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="py-2">Employee</th>
                {reqs.map((r, ri) => (
                  <th key={ri} className="py-2 px-2">
                    <div>{r.skill}</div>
                    <div className="text-[11px] text-slate-500 font-mono">Target ≥ {r.requiredLevel}</div>
                  </th>
                ))}
                <th className="py-2 pl-2">Gaps</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {staff.map((emp, ei) => {
                const cov = analysis.coverageByEmployee[ei];
                return (
                  <tr key={ei}>
                    <td className="py-2 pr-2"><input value={emp.employee} onChange={(e) => setStaff((p) => p.map((x, idx) => (idx === ei ? {...x, employee: e.target.value} : x)))} className="w-28 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" /></td>
                    {reqs.map((r) => {
                      const val = emp.levels[r.skill] ?? 0;
                      const gap = val < r.requiredLevel;
                      return (
                        <td key={r.skill} className="py-2 px-2">
                          <input type="number" min={0} max={4} value={val} onChange={(e) => setStaff((p) => p.map((x, idx) => (idx === ei ? {...x, levels: {...x.levels, [r.skill]: Number(e.target.value)}} : x)))} className={`w-16 h-8 px-2 rounded border font-mono ${gap ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/30' : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950'}`} />
                        </td>
                      );
                    })}
                    <td className="py-2 pl-2 font-mono">{cov.gaps.length === 0 ? <span className="text-emerald-600">All Met</span> : cov.gaps.map((g) => `${g.skill} (-${g.gap})`).join(', ')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 font-mono">
            {analysis.coverageBySkill.map((s) => (
              <span key={s.skill} className="px-2.5 py-1 rounded bg-slate-50 dark:bg-slate-950">{s.skill}: <strong>{s.coveragePct}%</strong> coverage</span>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1362 Workforce Shift Rotation Planner
// ============================================================================
const ShiftRotationTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [employeesText, setEmployeesText] = useState('Alex, Priya, Sam');
  const [patternText, setPatternText] = useState('D, D, E, E, N, OFF, OFF');
  const [weeks, setWeeks] = useState('2');
  const [minRestHrs, setMinRestHrs] = useState('11');

  const roster = useMemo(
    () =>
      generateRotationRoster({
        employees: employeesText.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean),
        patternTokens: patternText.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean),
        weeks: Number(weeks),
        shiftTimes: {
          D: {startHm: '06:00', durationHrs: 8},
          E: {startHm: '14:00', durationHrs: 8},
          N: {startHm: '22:00', durationHrs: 8},
        },
      }),
    [employeesText, patternText, weeks]
  );

  const conflicts = useMemo(() => detectRosterConflicts(roster, Number(minRestHrs)), [roster, minRestHrs]);
  const employees = employeesText.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
  const totalDays = Math.max(1, Math.min(8, Math.round(Number(weeks) || 1))) * 7;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex justify-between">
          <button type="button" onClick={() => onOpenTool?.('b9-818-work-shift-scheduler')} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Individual Shift Roster (#818)</button>
          <button type="button" onClick={() => downloadText(buildCsv(['Employee', 'Day', 'ShiftCode'], roster.map((r) => [r.employee, `Day ${r.dayIndex + 1}`, r.shiftCode])), 'shift-rotation.csv', 'text/csv')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Export CSV</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <label>Staff List (comma separated)<input value={employeesText} onChange={(e) => setEmployeesText(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Cycle Pattern (D=06:00, E=14:00, N=22:00, OFF)<input value={patternText} onChange={(e) => setPatternText(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Weeks (1–8)<input type="number" min={1} max={8} value={weeks} onChange={(e) => setWeeks(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Min Rest Gap (hrs)<input type="number" min={0} max={24} value={minRestHrs} onChange={(e) => setMinRestHrs(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        {conflicts.length > 0 && (
          <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3 text-rose-800 dark:text-rose-200 space-y-1">
            <div className="font-bold">Rest-Gap / Overlap Warnings ({conflicts.length})</div>
            {conflicts.slice(0, 6).map((c, i) => <div key={i}>• {c.message}</div>)}
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
          <table className="w-full text-left font-mono">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="py-1.5 pr-3 font-sans">Employee</th>
                {Array.from({length: totalDays}, (_, d) => <th key={d} className="py-1.5 px-1.5 text-center">D{d + 1}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {employees.map((emp) => (
                <tr key={emp}>
                  <td className="py-1.5 pr-3 font-sans font-semibold">{emp}</td>
                  {Array.from({length: totalDays}, (_, d) => {
                    const hit = roster.find((r) => r.employee === emp && r.dayIndex === d);
                    return <td key={d} className="py-1.5 px-1.5 text-center">{hit ? <span className="px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">{hit.shiftCode}</span> : <span className="text-slate-400">—</span>}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1363 Overtime Calculator
// ============================================================================
const OvertimeCalculatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [currency, setCurrency] = useState('$');
  const [rate, setRate] = useState('28');
  const [regHrs, setRegHrs] = useState('40');
  const [wkdyHrs, setWkdyHrs] = useState('6');
  const [wkdyMult, setWkdyMult] = useState('1.5');
  const [wkndHrs, setWkndHrs] = useState('4');
  const [wkndMult, setWkndMult] = useState('2.0');
  const [holHrs, setHolHrs] = useState('0');
  const [holMult, setHolMult] = useState('2.5');

  const res = useMemo(
    () =>
      calculateOvertimeBreakdown({
        hourlyRate: Number(rate),
        regularHours: Number(regHrs),
        weekdayOtHours: Number(wkdyHrs),
        weekdayOtMultiplier: Number(wkdyMult),
        weekendOtHours: Number(wkndHrs),
        weekendOtMultiplier: Number(wkndMult),
        holidayOtHours: Number(holHrs),
        holidayOtMultiplier: Number(holMult),
      }),
    [rate, regHrs, wkdyHrs, wkdyMult, wkndHrs, wkndMult, holHrs, holMult]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start justify-between gap-2 text-amber-900 dark:text-amber-200">
          <span><strong>User-Configured Multipliers Only:</strong> Computes pay strictly from the multipliers you enter without assuming local statutory labour laws or union rules.</span>
          <button type="button" onClick={() => onOpenTool?.('b9-821-work-hours-calculator')} className="px-2.5 py-1 rounded border border-amber-400 shrink-0 font-semibold">Work Hours Calc (#821)</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Currency<input value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Base Hourly Rate<input type="number" min={0} step="0.5" value={rate} onChange={(e) => setRate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Regular Hours (1.0×)<input type="number" min={0} step="0.5" value={regHrs} onChange={(e) => setRegHrs(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <div />
          <label>Weekday OT Hours<input type="number" min={0} step="0.5" value={wkdyHrs} onChange={(e) => setWkdyHrs(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Weekday Multiplier (×)<input type="number" min={0} step="0.1" value={wkdyMult} onChange={(e) => setWkdyMult(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Weekend OT Hours<input type="number" min={0} step="0.5" value={wkndHrs} onChange={(e) => setWkndHrs(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Weekend Multiplier (×)<input type="number" min={0} step="0.1" value={wkndMult} onChange={(e) => setWkndMult(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Holiday OT Hours<input type="number" min={0} step="0.5" value={holHrs} onChange={(e) => setHolHrs(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Holiday Multiplier (×)<input type="number" min={0} step="0.1" value={holMult} onChange={(e) => setHolMult(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        {res.ok && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Regular: <strong>{currency}{res.regularPay.toFixed(2)}</strong></div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Weekday OT: <strong>{currency}{res.weekdayOtPay.toFixed(2)}</strong></div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Weekend OT: <strong>{currency}{res.weekendOtPay.toFixed(2)}</strong></div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Holiday OT: <strong>{currency}{res.holidayOtPay.toFixed(2)}</strong></div>
            <div className="p-2.5 rounded bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">Total ({res.totalHours}h): <strong className="text-base">{currency}{res.totalPay.toFixed(2)}</strong></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export function renderBatch14HrPartA(props: ToolComponentProps): React.ReactNode {
  switch (props.tool.componentKey) {
    case 'b14-1351': return <EmployeeProfileTool {...props} />;
    case 'b14-1352': return <JobDescriptionTool {...props} />;
    case 'b14-1353': return <JobVacancyTool {...props} />;
    case 'b14-1354': return <ApplicantTrackingTool {...props} />;
    case 'b14-1355': return <InterviewSchedulerTool {...props} />;
    case 'b14-1356': return <InterviewScorecardTool {...props} />;
    case 'b14-1357': return <CandidateComparisonTool {...props} />;
    case 'b14-1358': return <OnboardingOffboardingTool {...props} mode="onboard" />;
    case 'b14-1359': return <OnboardingOffboardingTool {...props} mode="offboard" />;
    case 'b14-1360': return <EmployeeTrainingTool {...props} />;
    case 'b14-1361': return <SkillsMatrixTool {...props} />;
    case 'b14-1362': return <ShiftRotationTool {...props} />;
    case 'b14-1363': return <OvertimeCalculatorTool {...props} />;
    default: return null;
  }
}

export {CheckCircle2, Download, Plus, Trash2, Users};
