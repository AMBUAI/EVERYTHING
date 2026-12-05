import React, {useMemo, useState} from 'react';
import {AlertTriangle, Download} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbGetAll} from '../../storage/db';
import {buildCsv, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {GenericCrudRegister, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {
  allocateExamRoomSeating,
  auditTeacherAllocations,
  calcFeeStructureTotals,
  checkDuplicateEnrolment,
  consolidateAttendance,
  detectExamScheduleConflicts,
  detectInvigilatorConflicts,
  detectTimetableConflicts,
  groupFeeArrears,
} from './batch16EduAdminEngines';

const FeeStructureTool: React.FC = () => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string; classGroup: string; feeCategory: string; instalment: string; amount: number; optional: boolean; dueDate: string}>('study', 'b16_edu_fee_struct');
  const [cls, setCls] = useState('Grade 10');
  const [cat, setCat] = useState('Tuition Fee');
  const [inst, setInst] = useState('Term 1');
  const [amt, setAmt] = useState(1200);
  const [opt, setOpt] = useState(false);
  const [due, setDue] = useState(todayYmd());

  const filtered = items.filter((i) => !cls || i.classGroup.toLowerCase().includes(cls.toLowerCase()));
  const totals = useMemo(() => calcFeeStructureTotals(filtered.map((f) => ({category: f.feeCategory, amount: f.amount, optional: f.optional}))), [filtered]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5">
        <input value={cls} onChange={(e) => setCls(e.target.value)} placeholder="Class / Program" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input value={cat} onChange={(e) => setCat(e.target.value)} placeholder="Fee Head" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input value={inst} onChange={(e) => setInst(e.target.value)} placeholder="Instalment" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input type="number" min={0} value={amt} onChange={(e) => setAmt(Number(e.target.value))} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <label className="flex items-center gap-1.5 px-2"><input type="checkbox" checked={opt} onChange={(e) => setOpt(e.target.checked)} /> Optional</label>
        <div className="col-span-2 sm:col-span-6 flex flex-wrap gap-2">
          <button type="button" onClick={() => { if (!cat.trim()) return; void saveItem({classGroup: cls, feeCategory: cat, instalment: inst, amount: amt, optional: opt, dueDate: due}); showToast('Fee item added.', 'success'); }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Add Fee Component</button>
          <button type="button" onClick={async () => {
            const pdf = await generateStructuredPdf(`Fee Schedule — ${cls || 'All'}`, `Mandatory: ${totals.mandatoryTotal} · Optional: ${totals.optionalSelectedTotal} · Total: ${totals.grandTotal}`, [{heading: 'Components', lines: filtered.map((f) => `${f.instalment} | ${f.feeCategory} | ${f.amount} (${f.optional ? 'Optional' : 'Mandatory'}) | Due ${f.dueDate}`)}]);
            downloadBlob(new Blob([pdf as BlobPart], {type: 'application/pdf'}), 'fee-schedule.pdf');
          }} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Printable PDF</button>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{totals.mandatoryTotal.toFixed(2)}</div><div className="font-sans text-slate-500">Mandatory Total</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{totals.optionalSelectedTotal.toFixed(2)}</div><div className="font-sans text-slate-500">Optional Charges</div></div>
        <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold">{totals.grandTotal.toFixed(2)}</div><div className="font-sans text-slate-600">Combined Schedule</div></div>
      </div>
      {filtered.map((f) => (
        <div key={f.id} className="flex justify-between items-center p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <span><strong>{f.classGroup}</strong> · {f.instalment} · {f.feeCategory} ({f.optional ? 'Optional' : 'Mandatory'}) · Due {f.dueDate}</span>
          <div className="flex gap-3 font-mono"><span>{f.amount.toFixed(2)}</span><button type="button" onClick={() => void removeItem(f.id)} className="text-rose-600 font-sans">Delete</button></div>
        </div>
      ))}
    </div>
  );
};

const FeeArrearsTool: React.FC = () => {
  const [groupBy, setGroupBy] = useState<'classSection' | 'session' | 'feeCategory'>('classSection');
  const [entries, setEntries] = useState<Array<{id: string; studentId: string; studentName: string; classSection: string; session: string; feeCategory: string; dueDate: string; billedAmount: number; paidAmount: number}>>([]);
  React.useEffect(() => {
    dbGetAll<{id: string; kind?: string; studentId?: string; studentName?: string; classSection?: string; session?: string; feeCategory?: string; dueDate?: string; billedAmount?: number; paidAmount?: number}>('finance').then((all) => {
      setEntries(all.filter((x) => x.kind === 'b16_edu_fee_coll').map((x) => ({
        id: x.id,
        studentId: String(x.studentId || ''),
        studentName: String(x.studentName || ''),
        classSection: String(x.classSection || 'General'),
        session: String(x.session || '2026-27'),
        feeCategory: String(x.feeCategory || 'Tuition'),
        dueDate: String(x.dueDate || ''),
        billedAmount: Number(x.billedAmount || 0),
        paidAmount: Number(x.paidAmount || 0),
      })));
    });
  }, []);
  const grouped = useMemo(() => groupFeeArrears(entries, groupBy, todayYmd()), [entries, groupBy]);
  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice tone="blue" text="Aggregates unpaid student balances from the Student Fee Collection Register (#1532) without exposing individual student street addresses in summary exports." />
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as 'classSection' | 'session' | 'feeCategory')} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
          <option value="classSection">Group by Class / Section</option>
          <option value="session">Group by Academic Session</option>
          <option value="feeCategory">Group by Fee Category</option>
        </select>
        <button type="button" onClick={() => downloadText(buildCsv(['Group', 'Students', 'Billed', 'Paid', 'Outstanding', 'Overdue Rows'], grouped.map((g) => [g.groupKey, g.studentCount, g.billedTotal, g.paidTotal, g.outstandingTotal, g.overdueCount])), 'fee-arrears-summary.csv', 'text/csv')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Export Privacy-Safe CSV</button>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
        {grouped.length === 0 ? <div className="text-slate-500">No outstanding fee balances found in Fee Collection Register.</div> : (
          <table className="w-full text-left border-collapse">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-2 pr-3">Group</th><th className="py-2 pr-3">Students</th><th className="py-2 pr-3">Billed</th><th className="py-2 pr-3">Paid</th><th className="py-2 pr-3">Outstanding</th><th className="py-2">Overdue Entries</th></tr></thead>
            <tbody>
              {grouped.map((g) => (
                <tr key={g.groupKey} className="border-b border-slate-100 dark:border-slate-800 font-mono">
                  <td className="py-2 pr-3 font-sans font-semibold">{g.groupKey}</td>
                  <td className="py-2 pr-3">{g.studentCount}</td>
                  <td className="py-2 pr-3">{g.billedTotal.toFixed(2)}</td>
                  <td className="py-2 pr-3">{g.paidTotal.toFixed(2)}</td>
                  <td className="py-2 pr-3 font-bold text-rose-600">{g.outstandingTotal.toFixed(2)}</td>
                  <td className="py-2">{g.overdueCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

const AttendanceConsolidatorTool: React.FC = () => {
  const {items, saveItem} = useLocalKindStore<{id: string; kind: string; studentId: string; studentName: string; dateYmd: string; status: 'Present' | 'Absent' | 'Late' | 'Excused'}>('study', 'b16_edu_attendance');
  const [sid, setSid] = useState('ST-101');
  const [sname, setSname] = useState('Maya Lin');
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [status, setStatus] = useState<'Present' | 'Absent' | 'Late' | 'Excused'>('Present');
  const [expectedDaysRaw, setExpectedDaysRaw] = useState(todayYmd());

  const summary = useMemo(
    () => consolidateAttendance(items, expectedDaysRaw.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean)),
    [items, expectedDaysRaw]
  );

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <input value={sid} onChange={(e) => setSid(e.target.value)} placeholder="Student ID" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input value={sname} onChange={(e) => setSname(e.target.value)} placeholder="Student Name" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
          {['Present', 'Absent', 'Late', 'Excused'].map((o) => <option key={o}>{o}</option>)}
        </select>
        <button type="button" onClick={() => void saveItem({studentId: sid, studentName: sname, dateYmd, status})} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Log Entry</button>
        <label className="col-span-2 sm:col-span-5 space-y-1">
          <span className="text-slate-500">Expected School Calendar Dates (comma-separated YYYY-MM-DD to detect missing registers)</span>
          <input value={expectedDaysRaw} onChange={(e) => setExpectedDaysRaw(e.target.value)} className="w-full h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
      </div>
      {summary.missingDates.length > 0 && (
        <SuiteNotice text={`Missing attendance registers for calendar date(s): ${summary.missingDates.join(', ')}`} />
      )}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-2 pr-3">ID</th><th className="py-2 pr-3">Student</th><th className="py-2 pr-3">Present</th><th className="py-2 pr-3">Absent</th><th className="py-2 pr-3">Late</th><th className="py-2 pr-3">Excused</th><th className="py-2">Attendance %</th></tr></thead>
          <tbody>
            {summary.studentSummaries.map((s) => (
              <tr key={s.studentId} className="border-b border-slate-100 dark:border-slate-800 font-mono">
                <td className="py-1.5 pr-3">{s.studentId}</td>
                <td className="py-1.5 pr-3 font-sans">{s.studentName}</td>
                <td className="py-1.5 pr-3">{s.present}</td>
                <td className="py-1.5 pr-3">{s.absent}</td>
                <td className="py-1.5 pr-3">{s.late}</td>
                <td className="py-1.5 pr-3">{s.excused}</td>
                <td className="py-1.5 font-bold">{s.ratePct}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const ExamRoomPlannerTool: React.FC = () => {
  const [roomsRaw, setRoomsRaw] = useState('Hall A:4\nHall B:4');
  const [candRaw, setCandRaw] = useState('101,Ava,Sec-A\n102,Ben,Sec-A\n103,Cara,Sec-B\n104,Dan,Sec-B\n105,Eli,Sec-A\n106,Fay,Sec-B');
  const [interleave, setInterleave] = useState(true);

  const plan = useMemo(() => {
    const rooms = roomsRaw.split(/\r?\n/).map((l) => l.split(':')).filter((p) => p[0]?.trim()).map((p) => ({roomName: p[0].trim(), capacity: Number(p[1] || 0)}));
    const candidates = candRaw.split(/\r?\n/).map((l) => l.split(',')).filter((p) => p[0]?.trim()).map((p) => ({rollNo: p[0].trim(), name: (p[1] || '').trim(), cohort: (p[2] || 'General').trim()}));
    return allocateExamRoomSeating(candidates, rooms, interleave);
  }, [roomsRaw, candRaw, interleave]);

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block space-y-1"><span className="font-medium text-slate-500">Rooms (RoomName:Capacity per line)</span><textarea rows={4} value={roomsRaw} onChange={(e) => setRoomsRaw(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" /></label>
        <label className="block space-y-1"><span className="font-medium text-slate-500">Candidates (RollNo,Name,Cohort per line)</span><textarea rows={4} value={candRaw} onChange={(e) => setCandRaw(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" /></label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2"><input type="checkbox" checked={interleave} onChange={(e) => setInterleave(e.target.checked)} /> Alternate cohorts across adjacent seats</label>
        <button type="button" onClick={() => downloadText(buildCsv(['Room', 'Seat', 'Roll No', 'Name', 'Cohort'], plan.assignments.map((a) => [a.roomName, a.seatNo, a.rollNo, a.name, a.cohort])), 'exam-seating-plan.csv', 'text/csv')} className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3 h-3" /> Export Seating CSV</button>
      </div>
      {plan.unassigned.length > 0 && (
        <SuiteNotice text={`${plan.unassigned.length} candidate(s) remain unassigned due to room capacity: ${plan.unassigned.map((u) => u.rollNo).join(', ')}`} />
      )}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-1.5 pr-3">Room</th><th className="py-1.5 pr-3">Seat #</th><th className="py-1.5 pr-3">Roll No</th><th className="py-1.5 pr-3">Candidate</th><th className="py-1.5">Cohort</th></tr></thead>
          <tbody>
            {plan.assignments.map((a) => (
              <tr key={`${a.roomName}-${a.seatNo}`} className="border-b border-slate-100 dark:border-slate-800 font-mono">
                <td className="py-1.5 pr-3 font-sans">{a.roomName}</td>
                <td className="py-1.5 pr-3">{a.seatNo}</td>
                <td className="py-1.5 pr-3">{a.rollNo}</td>
                <td className="py-1.5 pr-3 font-sans">{a.name}</td>
                <td className="py-1.5 font-sans">{a.cohort}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export function renderBatch16EduAdminPartA(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  if (!['b16-1526', 'b16-1527', 'b16-1528', 'b16-1529', 'b16-1530', 'b16-1531', 'b16-1532', 'b16-1533', 'b16-1534', 'b16-1535', 'b16-1536', 'b16-1537', 'b16-1538'].includes(k)) return null;

  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      {k === 'b16-1526' && (
        <GenericCrudRegister
          store="study"
          kind="b16_edu_admission"
          title="Student Admission Register"
          filenamePrefix="student-admissions"
          fields={[
            {key: 'admissionNo', label: 'Admission No', required: true},
            {key: 'studentName', label: 'Student Name', required: true},
            {key: 'programClass', label: 'Class / Program', required: true},
            {key: 'admissionDate', label: 'Admission Date', type: 'date', defaultValue: todayYmd()},
            {key: 'guardianContact', label: 'Guardian Phone/Email'},
            {key: 'docsVerified', label: 'Docs Verified', type: 'select', options: ['Pending', 'Verified', 'Incomplete']},
            {key: 'status', label: 'Status', type: 'select', options: ['Admitted', 'Provisional', 'Waitlisted', 'Withdrawn']},
          ]}
        />
      )}
      {k === 'b16-1527' && (
        <GenericCrudRegister
          store="study"
          kind="b16_edu_enrolment"
          title="Student Enrolment Manager"
          filenamePrefix="student-enrolments"
          notice="Automatically prevents duplicate active enrolment for the same Student ID + Academic Session + Class/Course."
          validateBeforeSave={(draft, existing) => {
            const res = checkDuplicateEnrolment(
              existing.map((e) => ({id: e.id, studentId: String(e.studentId || ''), session: String(e.session || ''), classOrCourse: String(e.classOrCourse || '')})),
              {studentId: String(draft.studentId || ''), session: String(draft.session || ''), classOrCourse: String(draft.classOrCourse || '')}
            );
            return res.duplicate ? 'Duplicate enrolment detected for this student, session, and class.' : null;
          }}
          fields={[
            {key: 'studentId', label: 'Student ID', required: true},
            {key: 'studentName', label: 'Student Name', required: true},
            {key: 'session', label: 'Academic Session', required: true, defaultValue: '2026-27'},
            {key: 'classOrCourse', label: 'Class / Course', required: true},
            {key: 'section', label: 'Section'},
            {key: 'status', label: 'Status', type: 'select', options: ['Enrolled', 'Transferred', 'Completed', 'Dropped']},
          ]}
        />
      )}
      {k === 'b16-1528' && (
        <GenericCrudRegister
          store="study"
          kind="b16_edu_section"
          title="Class Section Allocation Planner"
          filenamePrefix="section-allocations"
          fields={[
            {key: 'classGrade', label: 'Class / Grade', required: true},
            {key: 'sectionName', label: 'Section', required: true, placeholder: 'Section A'},
            {key: 'capacity', label: 'Room Capacity', type: 'number', required: true, defaultValue: 35},
            {key: 'allocatedCount', label: 'Allocated Students', type: 'number', defaultValue: 30},
            {key: 'classTeacher', label: 'Class Advisor'},
            {key: 'roomNo', label: 'Home Room'},
          ]}
          extraBadges={(it) => {
            const cap = Number(it.capacity || 0);
            const cur = Number(it.allocatedCount || 0);
            return <span className={`px-2 py-0.5 rounded font-mono ${cur > cap ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>{cur}/{cap}</span>;
          }}
        />
      )}
      {k === 'b16-1529' && (
        <TimetableCrudWithConflictCheck />
      )}
      {k === 'b16-1530' && (
        <TeacherAllocationWithAudit />
      )}
      {k === 'b16-1531' && <FeeStructureTool />}
      {k === 'b16-1532' && (
        <GenericCrudRegister
          store="finance"
          kind="b16_edu_fee_coll"
          title="Student Fee Collection Register"
          filenamePrefix="fee-collections"
          fields={[
            {key: 'receiptNo', label: 'Receipt / Ref', required: true},
            {key: 'studentId', label: 'Student ID', required: true},
            {key: 'studentName', label: 'Student Name', required: true},
            {key: 'classSection', label: 'Class/Section', required: true},
            {key: 'session', label: 'Session', defaultValue: '2026-27'},
            {key: 'feeCategory', label: 'Fee Category', defaultValue: 'Tuition'},
            {key: 'billedAmount', label: 'Billed Amount', type: 'number', required: true, defaultValue: 0},
            {key: 'paidAmount', label: 'Paid Amount', type: 'number', required: true, defaultValue: 0},
            {key: 'dueDate', label: 'Due Date', type: 'date', defaultValue: todayYmd()},
          ]}
          extraBadges={(it) => {
            const bal = Math.max(0, Number(it.billedAmount || 0) - Number(it.paidAmount || 0));
            return <span className={`px-2 py-0.5 rounded font-mono ${bal <= 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>{bal <= 0 ? 'Paid' : `Due ${bal.toFixed(2)}`}</span>;
          }}
        />
      )}
      {k === 'b16-1533' && <FeeArrearsTool />}
      {k === 'b16-1534' && (
        <B15PrivacyPinGate configKey="pin_b16_edu_scholarship" label="Scholarship & Financial Assistance" notice="Contains confidential financial-aid records protected locally by optional PIN.">
          <GenericCrudRegister
            store="finance"
            kind="b16_edu_scholarship"
            title="Scholarship & Financial Assistance Register"
            filenamePrefix="scholarships"
            fields={[
              {key: 'applicationId', label: 'Ref ID', required: true},
              {key: 'studentId', label: 'Student ID', required: true},
              {key: 'schemeName', label: 'Scholarship / Aid Scheme', required: true},
              {key: 'awardAmount', label: 'Award / Concession', type: 'number', defaultValue: 0},
              {key: 'docsChecked', label: 'Eligibility Docs', type: 'select', options: ['Pending Review', 'Verified', 'Missing Docs']},
              {key: 'status', label: 'Approval Status', type: 'select', options: ['Applied', 'Under Review', 'Approved', 'Disbursed', 'Declined']},
            ]}
          />
        </B15PrivacyPinGate>
      )}
      {k === 'b16-1535' && <AttendanceConsolidatorTool />}
      {k === 'b16-1536' && <ExamScheduleWithConflicts />}
      {k === 'b16-1537' && <ExamRoomPlannerTool />}
      {k === 'b16-1538' && <InvigilatorWithConflicts />}
    </ToolShell>
  );
}

const TimetableCrudWithConflictCheck: React.FC = () => {
  const {items} = useLocalKindStore<{id: string; kind: string; dayOfWeek: string; periodLabel: string; classSection: string; subject: string; teacher: string; room: string}>('study', 'b16_edu_timetable');
  const conflicts = useMemo(() => detectTimetableConflicts(items), [items]);
  return (
    <div className="space-y-3 text-xs">
      {conflicts.length > 0 && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-3 text-rose-800 dark:text-rose-200 space-y-1">
          <div className="font-semibold flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" /> {conflicts.length} Timetable Conflict(s) Detected:</div>
          {conflicts.map((c, idx) => <div key={idx}>{c.type}: {c.resource} on {c.dayOfWeek} ({c.periodLabel})</div>)}
        </div>
      )}
      <GenericCrudRegister
        store="study"
        kind="b16_edu_timetable"
        title="Classroom Timetable Manager"
        filenamePrefix="classroom-timetable"
        fields={[
          {key: 'dayOfWeek', label: 'Day', type: 'select', options: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], required: true},
          {key: 'periodLabel', label: 'Period / Slot', required: true, placeholder: 'P1 (09:00-09:45)'},
          {key: 'classSection', label: 'Class & Section', required: true},
          {key: 'subject', label: 'Subject', required: true},
          {key: 'teacher', label: 'Teacher', required: true},
          {key: 'room', label: 'Room', required: true},
        ]}
      />
    </div>
  );
};

const TeacherAllocationWithAudit: React.FC = () => {
  const {items} = useLocalKindStore<{id: string; kind: string; teacher: string; subject: string; classSection: string; weeklyPeriods: number}>('study', 'b16_edu_teacher_alloc');
  const audit = useMemo(() => auditTeacherAllocations(items, [], 25), [items]);
  return (
    <div className="space-y-3 text-xs">
      {audit.teacherLoads.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-wrap gap-3">
          {audit.teacherLoads.map((t) => (
            <span key={t.teacher} className={`px-2.5 py-1 rounded-lg border ${t.overloaded ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-slate-200 dark:border-slate-700'}`}>
              <strong>{t.teacher}</strong>: {t.totalPeriods} periods/wk ({t.subjects} subjects)
            </span>
          ))}
        </div>
      )}
      <GenericCrudRegister
        store="study"
        kind="b16_edu_teacher_alloc"
        title="Teacher Subject Allocation Manager"
        filenamePrefix="teacher-allocations"
        fields={[
          {key: 'teacher', label: 'Teacher Name', required: true},
          {key: 'subject', label: 'Subject', required: true},
          {key: 'classSection', label: 'Class/Section', required: true},
          {key: 'weeklyPeriods', label: 'Periods / Week', type: 'number', required: true, defaultValue: 5},
        ]}
      />
    </div>
  );
};

const ExamScheduleWithConflicts: React.FC = () => {
  const {items} = useLocalKindStore<{id: string; kind: string; dateYmd: string; startTime: string; endTime: string; classCohort: string; subject: string; room: string}>('study', 'b16_edu_exam_sched');
  const conflicts = useMemo(() => detectExamScheduleConflicts(items), [items]);
  return (
    <div className="space-y-3 text-xs">
      {conflicts.length > 0 && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-3 text-rose-800 dark:text-rose-200">
          <strong>Exam Clashes ({conflicts.length}):</strong> {conflicts.map((c) => c.reason).join(' | ')}
        </div>
      )}
      <GenericCrudRegister
        store="study"
        kind="b16_edu_exam_sched"
        title="Examination Schedule Builder"
        filenamePrefix="exam-schedule"
        fields={[
          {key: 'dateYmd', label: 'Exam Date', type: 'date', required: true, defaultValue: todayYmd()},
          {key: 'startTime', label: 'Start Time', type: 'time', required: true, defaultValue: '09:30'},
          {key: 'endTime', label: 'End Time', type: 'time', required: true, defaultValue: '12:30'},
          {key: 'classCohort', label: 'Class / Cohort', required: true},
          {key: 'subject', label: 'Subject / Paper', required: true},
          {key: 'room', label: 'Room / Hall', required: true},
        ]}
      />
    </div>
  );
};

const InvigilatorWithConflicts: React.FC = () => {
  const {items} = useLocalKindStore<{id: string; kind: string; staffName: string; dateYmd: string; startTime: string; endTime: string; room: string}>('study', 'b16_edu_invigilator');
  const conflicts = useMemo(() => detectInvigilatorConflicts(items), [items]);
  return (
    <div className="space-y-3 text-xs">
      {conflicts.length > 0 && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-3 text-rose-800 dark:text-rose-200">
          <strong>Invigilator Double-Bookings:</strong> {conflicts.map((c) => `${c.staffName} on ${c.dateYmd}`).join(', ')}
        </div>
      )}
      <GenericCrudRegister
        store="study"
        kind="b16_edu_invigilator"
        title="Examination Invigilator Scheduler"
        filenamePrefix="invigilator-roster"
        fields={[
          {key: 'staffName', label: 'Invigilator Staff', required: true},
          {key: 'dateYmd', label: 'Date', type: 'date', required: true, defaultValue: todayYmd()},
          {key: 'startTime', label: 'Start Time', type: 'time', required: true, defaultValue: '09:00'},
          {key: 'endTime', label: 'End Time', type: 'time', required: true, defaultValue: '12:30'},
          {key: 'room', label: 'Exam Hall / Room', required: true},
        ]}
      />
    </div>
  );
};
