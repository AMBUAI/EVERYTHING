import React, {useMemo, useState} from 'react';
import {AlertTriangle, Download, GraduationCap} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbGetAll} from '../../storage/db';
import {daysBetweenYmd, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {GenericCrudRegister, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {detectTimeWindowOverlaps, evaluatePromotionRuleCheck, evaluateSubjectMark} from './batch16EduAdminEngines';

const MarksAndConsolidatorTool: React.FC<{mode: 'marks' | 'consolidator' | 'reportCard'}> = ({mode}) => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string; studentId: string; studentName: string; term: string; subject: string; obtained: number; maxMarks: number; passPct: number}>('study', 'b16_edu_marks');
  const [studentId, setStudentId] = useState('ST-101');
  const [studentName, setStudentName] = useState('Maya Lin');
  const [term, setTerm] = useState('Term 1');
  const [subject, setSubject] = useState('Mathematics');
  const [obtained, setObtained] = useState(86);
  const [maxMarks, setMaxMarks] = useState(100);
  const [passPct, setPassPct] = useState(40);
  const [selectedStudent, setSelectedStudent] = useState('ST-101');

  const consolidated = useMemo(() => {
    const map = new Map<string, {studentName: string; term: string; subjects: Array<{subject: string; obtained: number; maxMarks: number; grade: string; pct: number; passed: boolean}>}>();
    for (const m of items) {
      const ev = evaluateSubjectMark(m.obtained, m.maxMarks, m.passPct);
      const cur = map.get(m.studentId) || {studentName: m.studentName, term: m.term, subjects: []};
      cur.subjects.push({subject: m.subject, obtained: m.obtained, maxMarks: m.maxMarks, grade: ev.grade, pct: ev.pct, passed: ev.passed});
      map.set(m.studentId, cur);
    }
    return Array.from(map.entries()).map(([sid, v]) => {
      const totObt = v.subjects.reduce((s, x) => s + x.obtained, 0);
      const totMax = v.subjects.reduce((s, x) => s + x.maxMarks, 0);
      const overallPct = totMax > 0 ? Number(((totObt / totMax) * 100).toFixed(2)) : 0;
      const failedCount = v.subjects.filter((x) => !x.passed).length;
      return {studentId: sid, ...v, totObt, totMax, overallPct, failedCount};
    });
  }, [items]);

  const cardTarget = consolidated.find((c) => c.studentId === selectedStudent) || consolidated[0];

  return (
    <div className="space-y-4 text-xs">
      {mode === 'marks' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <input value={studentId} onChange={(e) => setStudentId(e.target.value)} placeholder="Student ID" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={studentName} onChange={(e) => setStudentName(e.target.value)} placeholder="Student Name" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Term" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <label className="space-y-1"><span className="text-slate-500">Obtained</span><input type="number" value={obtained} onChange={(e) => setObtained(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="space-y-1"><span className="text-slate-500">Max Marks</span><input type="number" value={maxMarks} onChange={(e) => setMaxMarks(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="space-y-1"><span className="text-slate-500">Pass %</span><input type="number" value={passPct} onChange={(e) => setPassPct(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <div className="flex items-end">
            <button
              type="button"
              onClick={() => {
                const ev = evaluateSubjectMark(obtained, maxMarks, passPct);
                if (!ev.ok) { showToast(ev.error || 'Invalid marks.', 'error'); return; }
                void saveItem({studentId, studentName, term, subject, obtained, maxMarks, passPct});
                showToast(`Saved ${subject}: ${ev.pct}% (${ev.grade})`, 'success');
              }}
              className="w-full h-9 rounded-lg bg-blue-600 text-white font-semibold"
            >
              Record Marks
            </button>
          </div>
        </div>
      )}

      {mode === 'marks' && items.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-1.5 pr-3">ID / Student</th><th className="py-1.5 pr-3">Term</th><th className="py-1.5 pr-3">Subject</th><th className="py-1.5 pr-3">Score</th><th className="py-1.5 pr-3">Grade</th><th className="py-1.5" /></tr></thead>
            <tbody>
              {items.map((m) => {
                const ev = evaluateSubjectMark(m.obtained, m.maxMarks, m.passPct);
                return (
                  <tr key={m.id} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="py-1.5 pr-3">{m.studentId} — {m.studentName}</td>
                    <td className="py-1.5 pr-3">{m.term}</td>
                    <td className="py-1.5 pr-3">{m.subject}</td>
                    <td className="py-1.5 pr-3 font-mono">{m.obtained}/{m.maxMarks} ({ev.pct}%)</td>
                    <td className="py-1.5 pr-3 font-mono font-bold">{ev.grade}</td>
                    <td className="py-1.5 text-right"><button type="button" onClick={() => void removeItem(m.id)} className="text-rose-600">Delete</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {mode === 'consolidator' && (
        <div className="space-y-3">
          <SuiteNotice tone="blue" text="Consolidates totals strictly from source marks in Marks Entry Register (#1539) without altering stored subject marks." />
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
            {consolidated.length === 0 ? <div className="text-slate-500">Record marks in #1539 Marks Entry Register first to view consolidated results.</div> : (
              <table className="w-full text-left border-collapse">
                <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-2 pr-3">Student ID</th><th className="py-2 pr-3">Name</th><th className="py-2 pr-3">Subjects</th><th className="py-2 pr-3">Total</th><th className="py-2 pr-3">Overall %</th><th className="py-2">Standing</th></tr></thead>
                <tbody>
                  {consolidated.map((c) => (
                    <tr key={c.studentId} className="border-b border-slate-100 dark:border-slate-800 font-mono">
                      <td className="py-2 pr-3">{c.studentId}</td>
                      <td className="py-2 pr-3 font-sans font-semibold">{c.studentName}</td>
                      <td className="py-2 pr-3">{c.subjects.length}</td>
                      <td className="py-2 pr-3">{c.totObt} / {c.totMax}</td>
                      <td className="py-2 pr-3 font-bold">{c.overallPct}%</td>
                      <td className="py-2 font-sans">{c.failedCount === 0 ? 'Pass All Subjects' : `${c.failedCount} Subject(s) Below Pass %`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {mode === 'reportCard' && (
        <div className="space-y-3">
          {!cardTarget ? (
            <SuiteNotice text="No student marks found yet. Enter subject marks in Marks Entry Register (#1539) to generate printable report cards." />
          ) : (
            <>
              <div className="flex flex-wrap gap-2 items-center justify-between">
                <select value={cardTarget.studentId} onChange={(e) => setSelectedStudent(e.target.value)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                  {consolidated.map((c) => <option key={c.studentId} value={c.studentId}>{c.studentId} — {c.studentName}</option>)}
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    const pdf = await generateStructuredPdf(
                      `Academic Report Card — ${cardTarget.studentName}`,
                      `Student ID: ${cardTarget.studentId} · Term: ${cardTarget.term} · Overall: ${cardTarget.overallPct}%`,
                      [{heading: 'Subject Breakdown', lines: cardTarget.subjects.map((s) => `${s.subject}: ${s.obtained}/${s.maxMarks} (${s.pct}%) — Grade ${s.grade} (${s.passed ? 'Pass' : 'Fail'})`)}]
                    );
                    downloadBlob(new Blob([pdf as BlobPart], {type: 'application/pdf'}), `report-card-${cardTarget.studentId}.pdf`);
                  }}
                  className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Export Report Card PDF
                </button>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <div className="font-bold text-base">{cardTarget.studentName} ({cardTarget.studentId}) — {cardTarget.term}</div>
                <div className="text-slate-500">Aggregate: <strong className="font-mono">{cardTarget.totObt}/{cardTarget.totMax} ({cardTarget.overallPct}%)</strong></div>
                {cardTarget.subjects.map((s) => (
                  <div key={s.subject} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800 font-mono">
                    <span className="font-sans">{s.subject}</span>
                    <span>{s.obtained}/{s.maxMarks} · {s.pct}% · Grade {s.grade}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

const PromotionRuleTool: React.FC = () => {
  const [pct, setPct] = useState(72);
  const [att, setAtt] = useState(88);
  const [fails, setFails] = useState(0);
  const check = useMemo(() => evaluatePromotionRuleCheck({overallPct: pct, attendancePct: att, failedSubjects: fails, minPassPct: 40, minAttendancePct: 75, maxAllowedBacklogs: 0}), [pct, att, fails]);
  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text={check.advisoryNote} />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Overall %</span><input type="number" value={pct} onChange={(e) => setPct(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Attendance %</span><input type="number" value={att} onChange={(e) => setAtt(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Failed Subjects Count</span><input type="number" value={fails} onChange={(e) => setFails(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
      </div>
      <div className={`rounded-xl border p-3 font-semibold ${check.eligible ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-rose-300 bg-rose-50 text-rose-800'}`}>
        {check.eligible ? 'Meets Promotion Policy Thresholds (Pending Board Approval)' : `Rule Check Flagged: ${check.reasons.join('; ')}`}
      </div>
      <GenericCrudRegister
        store="study"
        kind="b16_edu_promotion"
        title="Academic Promotion Register"
        filenamePrefix="promotion-register"
        fields={[
          {key: 'studentId', label: 'Student ID', required: true},
          {key: 'studentName', label: 'Student Name', required: true},
          {key: 'fromClass', label: 'From Class', required: true},
          {key: 'toClass', label: 'Target Class', required: true},
          {key: 'decision', label: 'Decision', type: 'select', options: ['Promoted', 'Conditional / Compartment', 'Retained', 'Transferred Out']},
          {key: 'approvedBy', label: 'Approving Authority', required: true},
        ]}
      />
    </div>
  );
};

const ResourceOrDutyOverlapCrud: React.FC<{mode: 'resource' | 'duty'}> = ({mode}) => {
  const kind = mode === 'resource' ? 'b16_edu_booking' : 'b16_edu_duty';
  const {items} = useLocalKindStore<{id: string; kind: string; dateYmd: string; startTime: string; endTime: string; resourceOrStaff: string}>('study', kind);
  const overlaps = useMemo(() => detectTimeWindowOverlaps(items, (it) => String(it.resourceOrStaff || '')), [items]);
  return (
    <div className="space-y-3 text-xs">
      {overlaps.length > 0 && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-3 text-rose-800 dark:text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" /> Overlap Alert: {overlaps.map((o) => `${o.resourceKey} (${o.dateYmd})`).join(', ')}
        </div>
      )}
      <GenericCrudRegister
        store="study"
        kind={kind}
        title={mode === 'resource' ? 'Classroom Resource Booking' : 'Institutional Staff Duty Roster'}
        filenamePrefix={mode === 'resource' ? 'classroom-bookings' : 'staff-duty-roster'}
        fields={[
          {key: 'resourceOrStaff', label: mode === 'resource' ? 'Room / Equipment' : 'Staff Member', required: true},
          {key: 'dateYmd', label: 'Date', type: 'date', required: true, defaultValue: todayYmd()},
          {key: 'startTime', label: 'Start Time', type: 'time', required: true, defaultValue: '10:00'},
          {key: 'endTime', label: 'End Time', type: 'time', required: true, defaultValue: '11:00'},
          {key: 'purpose', label: mode === 'resource' ? 'Class / Activity' : 'Duty Area', required: true},
        ]}
      />
    </div>
  );
};

const EduDashboardTool: React.FC<{onOpenTool?: (id: string) => void}> = ({onOpenTool}) => {
  const [stats, setStats] = useState({admissions: 0, enrolments: 0, feeRows: 0, booksOut: 0, assets: 0});
  React.useEffect(() => {
    Promise.all([dbGetAll('study'), dbGetAll('finance'), dbGetAll('business')]).then(([s, f, b]) => {
      const k = (arr: Array<{kind?: string}>, kind: string) => arr.filter((x) => x.kind === kind).length;
      setStats({
        admissions: k(s, 'b16_edu_admission'),
        enrolments: k(s, 'b16_edu_enrolment'),
        feeRows: k(f, 'b16_edu_fee_coll'),
        booksOut: k(s, 'b16_edu_library'),
        assets: k(b, 'b16_edu_asset'),
      });
    });
  }, []);
  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {Object.entries(stats).map(([k, v]) => (
          <div key={k} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-xl font-bold font-mono">{v}</div>
            <div className="capitalize text-slate-500">{k}</div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {[
          ['b16-1526-student-admission-register', 'Admissions'],
          ['b16-1529-classroom-timetable-manager', 'Timetable'],
          ['b16-1532-student-fee-collection-register', 'Fee Collection'],
          ['b16-1539-marks-entry-register', 'Marks Entry'],
          ['b16-1541-student-report-card-builder', 'Report Cards'],
        ].map(([id, label]) => (
          <button key={id} type="button" onClick={() => onOpenTool?.(id)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 inline-flex items-center gap-1.5">
            <GraduationCap className="w-3.5 h-3.5 text-blue-600" /> {label}
          </button>
        ))}
      </div>
    </div>
  );
};

export function renderBatch16EduAdminPartB(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  if (!['b16-1539', 'b16-1540', 'b16-1541', 'b16-1542', 'b16-1543', 'b16-1544', 'b16-1545', 'b16-1546', 'b16-1547', 'b16-1548', 'b16-1549', 'b16-1550'].includes(k)) return null;
  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      {k === 'b16-1539' && <MarksAndConsolidatorTool mode="marks" />}
      {k === 'b16-1540' && <MarksAndConsolidatorTool mode="consolidator" />}
      {k === 'b16-1541' && <MarksAndConsolidatorTool mode="reportCard" />}
      {k === 'b16-1542' && <PromotionRuleTool />}
      {k === 'b16-1543' && (
        <GenericCrudRegister
          store="study"
          kind="b16_edu_tc"
          title="Student Transfer Certificate Register"
          filenamePrefix="transfer-certificates"
          notice="Generates draft printable transfer certificate records for administrative processing."
          fields={[
            {key: 'tcNumber', label: 'TC Serial No', required: true},
            {key: 'studentId', label: 'Student ID', required: true},
            {key: 'studentName', label: 'Student Name', required: true},
            {key: 'lastClass', label: 'Last Class Attended', required: true},
            {key: 'requestDate', label: 'Request Date', type: 'date', defaultValue: todayYmd()},
            {key: 'status', label: 'Status', type: 'select', options: ['Requested', 'Fee Clearance Pending', 'Approved', 'Issued']},
          ]}
        />
      )}
      {k === 'b16-1544' && (
        <GenericCrudRegister
          store="study"
          kind="b16_edu_library"
          title="School Library Circulation Register"
          filenamePrefix="library-circulation"
          fields={[
            {key: 'bookCode', label: 'Accession / ISBN', required: true},
            {key: 'bookTitle', label: 'Book Title', required: true},
            {key: 'borrowerName', label: 'Student / Staff Name', required: true},
            {key: 'issueDate', label: 'Issue Date', type: 'date', defaultValue: todayYmd()},
            {key: 'dueDate', label: 'Due Date', type: 'date', required: true, defaultValue: todayYmd()},
            {key: 'status', label: 'Circulation Status', type: 'select', options: ['Issued', 'Renewed', 'Returned', 'Lost / Damaged']},
          ]}
          extraBadges={(it) => {
            if (it.status === 'Returned') return <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700">Returned</span>;
            const days = daysBetweenYmd(String(it.dueDate || todayYmd()), todayYmd());
            return days > 0 ? <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700">{days}d Overdue</span> : <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-700">Active</span>;
          }}
        />
      )}
      {k === 'b16-1545' && <ResourceOrDutyOverlapCrud mode="resource" />}
      {k === 'b16-1546' && (
        <GenericCrudRegister
          store="study"
          kind="b16_edu_transport"
          title="School Transport Allocation Register"
          filenamePrefix="school-transport"
          notice="Manual offline transport allocation register (routes, buses, stops, assigned students). Does NOT provide live GPS vehicle tracking."
          fields={[
            {key: 'routeName', label: 'Route Name / No', required: true},
            {key: 'vehicleNo', label: 'Bus / Van ID', required: true},
            {key: 'stopName', label: 'Pickup Stop', required: true},
            {key: 'studentId', label: 'Student ID', required: true},
            {key: 'studentName', label: 'Student Name', required: true},
            {key: 'pickupTime', label: 'Scheduled Pickup', type: 'time', defaultValue: '07:45'},
          ]}
        />
      )}
      {k === 'b16-1547' && (
        <B15PrivacyPinGate configKey="pin_b16_edu_parent_comm" label="Parent Communication Log" notice="Protected locally under optional PIN guard.">
          <GenericCrudRegister
            store="contacts"
            kind="b16_edu_parent_log"
            title="Parent Communication Log"
            filenamePrefix="parent-communications"
            fields={[
              {key: 'studentId', label: 'Student ID', required: true},
              {key: 'parentName', label: 'Parent / Guardian', required: true},
              {key: 'channel', label: 'Channel', type: 'select', options: ['Phone', 'In-Person Meeting', 'Email', 'Notice / Diary']},
              {key: 'dateYmd', label: 'Contact Date', type: 'date', defaultValue: todayYmd()},
              {key: 'followUpDate', label: 'Follow-up Date', type: 'date'},
              {key: 'summary', label: 'Summary', type: 'textarea', required: true},
            ]}
          />
        </B15PrivacyPinGate>
      )}
      {k === 'b16-1548' && <ResourceOrDutyOverlapCrud mode="duty" />}
      {k === 'b16-1549' && (
        <GenericCrudRegister
          store="business"
          kind="b16_edu_asset"
          title="School Asset Inspection Register"
          filenamePrefix="school-asset-inspections"
          fields={[
            {key: 'assetTag', label: 'Asset Tag', required: true},
            {key: 'assetName', label: 'Equipment / Facility', required: true},
            {key: 'location', label: 'Room / Lab', required: true},
            {key: 'inspectionDate', label: 'Inspection Date', type: 'date', defaultValue: todayYmd()},
            {key: 'condition', label: 'Condition', type: 'select', options: ['Good', 'Fair', 'Fault Reported', 'Out of Service']},
            {key: 'actionNotes', label: 'Maintenance Notes', type: 'textarea', hideInTable: true},
          ]}
        />
      )}
      {k === 'b16-1550' && <EduDashboardTool onOpenTool={props.onOpenTool} />}
    </ToolShell>
  );
}
