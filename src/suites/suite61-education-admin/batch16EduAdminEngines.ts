import Decimal from 'decimal.js';

// ============================================================================
// 1527. Enrolment Duplicate Guard
// ============================================================================
export interface EduEnrolmentInput {
  id: string;
  studentId: string;
  session: string;
  classOrCourse: string;
  section?: string;
}

export function checkDuplicateEnrolment(
  existing: EduEnrolmentInput[],
  candidate: Omit<EduEnrolmentInput, 'id'>,
  excludeId?: string
): {duplicate: boolean; match?: EduEnrolmentInput} {
  const sId = candidate.studentId.trim().toLowerCase();
  const ses = candidate.session.trim().toLowerCase();
  const cls = candidate.classOrCourse.trim().toLowerCase();
  const match = existing.find(
    (e) =>
      e.id !== excludeId &&
      e.studentId.trim().toLowerCase() === sId &&
      e.session.trim().toLowerCase() === ses &&
      e.classOrCourse.trim().toLowerCase() === cls
  );
  return {duplicate: Boolean(match), match};
}

// ============================================================================
// 1529. Classroom Timetable Conflict Detector
// ============================================================================
export interface TimetableSlotRec {
  id: string;
  dayOfWeek: string;
  periodLabel: string;
  classSection: string;
  subject: string;
  teacher: string;
  room: string;
}

export interface TimetableConflict {
  type: 'Teacher Clash' | 'Room Clash' | 'Class Clash';
  dayOfWeek: string;
  periodLabel: string;
  resource: string;
  slotIds: [string, string];
}

export function detectTimetableConflicts(slots: TimetableSlotRec[]): TimetableConflict[] {
  const conflicts: TimetableConflict[] = [];
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i];
      const b = slots[j];
      if (a.dayOfWeek !== b.dayOfWeek || a.periodLabel.trim().toLowerCase() !== b.periodLabel.trim().toLowerCase()) continue;
      if (a.teacher && b.teacher && a.teacher.trim().toLowerCase() === b.teacher.trim().toLowerCase()) {
        conflicts.push({type: 'Teacher Clash', dayOfWeek: a.dayOfWeek, periodLabel: a.periodLabel, resource: a.teacher, slotIds: [a.id, b.id]});
      }
      if (a.room && b.room && a.room.trim().toLowerCase() === b.room.trim().toLowerCase()) {
        conflicts.push({type: 'Room Clash', dayOfWeek: a.dayOfWeek, periodLabel: a.periodLabel, resource: a.room, slotIds: [a.id, b.id]});
      }
      if (a.classSection && b.classSection && a.classSection.trim().toLowerCase() === b.classSection.trim().toLowerCase()) {
        conflicts.push({type: 'Class Clash', dayOfWeek: a.dayOfWeek, periodLabel: a.periodLabel, resource: a.classSection, slotIds: [a.id, b.id]});
      }
    }
  }
  return conflicts;
}

// ============================================================================
// 1530. Teacher Subject Allocation Workload Auditor
// ============================================================================
export interface TeacherAllocationRec {
  id: string;
  teacher: string;
  subject: string;
  classSection: string;
  weeklyPeriods: number;
}

export function auditTeacherAllocations(
  allocations: TeacherAllocationRec[],
  requiredPairs: Array<{subject: string; classSection: string}>,
  maxPeriodsPerTeacher = 28
): {
  teacherLoads: Array<{teacher: string; totalPeriods: number; subjects: number; overloaded: boolean}>;
  unassignedSubjects: Array<{subject: string; classSection: string}>;
  overlappingPairs: Array<{subject: string; classSection: string; teachers: string[]}>;
} {
  const byTeacher = new Map<string, {total: number; count: number}>();
  const byPair = new Map<string, string[]>();
  for (const a of allocations) {
    const t = a.teacher.trim();
    if (!t) continue;
    const prev = byTeacher.get(t) || {total: 0, count: 0};
    byTeacher.set(t, {total: prev.total + Math.max(0, Number(a.weeklyPeriods || 0)), count: prev.count + 1});
    const pk = `${a.subject.trim().toLowerCase()}||${a.classSection.trim().toLowerCase()}`;
    const list = byPair.get(pk) || [];
    list.push(t);
    byPair.set(pk, list);
  }
  const teacherLoads = Array.from(byTeacher.entries()).map(([teacher, v]) => ({
    teacher,
    totalPeriods: v.total,
    subjects: v.count,
    overloaded: v.total > maxPeriodsPerTeacher,
  }));
  const unassignedSubjects = requiredPairs.filter(
    (req) => !byPair.has(`${req.subject.trim().toLowerCase()}||${req.classSection.trim().toLowerCase()}`)
  );
  const overlappingPairs: Array<{subject: string; classSection: string; teachers: string[]}> = [];
  for (const [k, teachers] of byPair.entries()) {
    if (teachers.length > 1) {
      const [subject, classSection] = k.split('||');
      overlappingPairs.push({subject, classSection, teachers});
    }
  }
  return {teacherLoads, unassignedSubjects, overlappingPairs};
}

// ============================================================================
// 1531–1533. School Fee Structure, Payments & Arrears Grouping
// ============================================================================
export interface FeeLineInput {
  category: string;
  amount: number;
  optional?: boolean;
  selected?: boolean;
}

export function calcFeeStructureTotals(items: FeeLineInput[]): {
  mandatoryTotal: number;
  optionalSelectedTotal: number;
  grandTotal: number;
} {
  let mand = new Decimal(0);
  let opt = new Decimal(0);
  for (const it of items) {
    const val = Math.max(0, Number(it.amount || 0));
    if (it.optional) {
      if (it.selected !== false) opt = opt.add(val);
    } else {
      mand = mand.add(val);
    }
  }
  return {
    mandatoryTotal: mand.toDecimalPlaces(2).toNumber(),
    optionalSelectedTotal: opt.toDecimalPlaces(2).toNumber(),
    grandTotal: mand.add(opt).toDecimalPlaces(2).toNumber(),
  };
}

export interface FeeLedgerEntry {
  id: string;
  studentId: string;
  studentName: string;
  classSection: string;
  session: string;
  feeCategory: string;
  dueDate: string;
  billedAmount: number;
  paidAmount: number;
}

export function groupFeeArrears(
  entries: FeeLedgerEntry[],
  groupBy: 'classSection' | 'session' | 'feeCategory',
  asOfYmd: string
): Array<{groupKey: string; studentCount: number; billedTotal: number; paidTotal: number; outstandingTotal: number; overdueCount: number}> {
  const map = new Map<string, {students: Set<string>; billed: Decimal; paid: Decimal; overdue: number}>();
  for (const e of entries) {
    const out = new Decimal(Math.max(0, e.billedAmount)).sub(Math.max(0, e.paidAmount));
    if (out.lte(0)) continue;
    const key = (e[groupBy] || 'Unspecified').trim();
    const cur = map.get(key) || {students: new Set<string>(), billed: new Decimal(0), paid: new Decimal(0), overdue: 0};
    cur.students.add(e.studentId || e.studentName);
    cur.billed = cur.billed.add(Math.max(0, e.billedAmount));
    cur.paid = cur.paid.add(Math.max(0, e.paidAmount));
    if (e.dueDate && e.dueDate < asOfYmd) cur.overdue += 1;
    map.set(key, cur);
  }
  return Array.from(map.entries()).map(([groupKey, v]) => ({
    groupKey,
    studentCount: v.students.size,
    billedTotal: v.billed.toDecimalPlaces(2).toNumber(),
    paidTotal: v.paid.toDecimalPlaces(2).toNumber(),
    outstandingTotal: Decimal.max(0, v.billed.sub(v.paid)).toDecimalPlaces(2).toNumber(),
    overdueCount: v.overdue,
  }));
}

// ============================================================================
// 1535. Attendance Consolidator
// ============================================================================
export interface AttendanceLogRow {
  studentId: string;
  studentName: string;
  dateYmd: string;
  status: 'Present' | 'Absent' | 'Late' | 'Excused';
}

export function consolidateAttendance(
  logs: AttendanceLogRow[],
  expectedSchoolDaysYmd: string[]
): {
  studentSummaries: Array<{studentId: string; studentName: string; present: number; absent: number; late: number; excused: number; ratePct: number}>;
  missingDates: string[];
} {
  const byStudent = new Map<string, {name: string; p: number; a: number; l: number; e: number}>();
  const recordedDates = new Set<string>();
  for (const row of logs) {
    if (row.dateYmd) recordedDates.add(row.dateYmd);
    const id = row.studentId.trim();
    if (!id) continue;
    const cur = byStudent.get(id) || {name: row.studentName, p: 0, a: 0, l: 0, e: 0};
    if (row.status === 'Present') cur.p++;
    else if (row.status === 'Absent') cur.a++;
    else if (row.status === 'Late') cur.l++;
    else cur.e++;
    byStudent.set(id, cur);
  }
  const studentSummaries = Array.from(byStudent.entries()).map(([studentId, v]) => {
    const countedTotal = v.p + v.a + v.l; // Excused optional or separate
    const attended = v.p + v.l;
    const ratePct = countedTotal > 0 ? Number(((attended / countedTotal) * 100).toFixed(1)) : 0;
    return {studentId, studentName: v.name, present: v.p, absent: v.a, late: v.l, excused: v.e, ratePct};
  });
  const missingDates = expectedSchoolDaysYmd.filter((d) => !recordedDates.has(d));
  return {studentSummaries, missingDates};
}

// ============================================================================
// 1536–1538. Exam Scheduling, Room Seating Allocation & Invigilator Conflicts
// ============================================================================
export interface ExamSlotRec {
  id: string;
  dateYmd: string;
  startTime: string;
  endTime: string;
  classCohort: string;
  subject: string;
  room: string;
}

function timesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function detectExamScheduleConflicts(exams: ExamSlotRec[]): Array<{type: 'Cohort Clash' | 'Room Clash'; reason: string; ids: [string, string]}> {
  const out: Array<{type: 'Cohort Clash' | 'Room Clash'; reason: string; ids: [string, string]}> = [];
  for (let i = 0; i < exams.length; i++) {
    for (let j = i + 1; j < exams.length; j++) {
      const a = exams[i];
      const b = exams[j];
      if (a.dateYmd !== b.dateYmd) continue;
      if (!timesOverlap(a.startTime, a.endTime, b.startTime, b.endTime)) continue;
      if (a.classCohort && b.classCohort && a.classCohort.trim().toLowerCase() === b.classCohort.trim().toLowerCase()) {
        out.push({type: 'Cohort Clash', reason: `${a.classCohort} has overlapping exams on ${a.dateYmd}`, ids: [a.id, b.id]});
      }
      if (a.room && b.room && a.room.trim().toLowerCase() === b.room.trim().toLowerCase()) {
        out.push({type: 'Room Clash', reason: `Room ${a.room} double-booked on ${a.dateYmd}`, ids: [a.id, b.id]});
      }
    }
  }
  return out;
}

export function allocateExamRoomSeating(
  candidates: Array<{rollNo: string; name: string; cohort: string}>,
  rooms: Array<{roomName: string; capacity: number}>,
  alternateCohorts = true
): {
  assignments: Array<{roomName: string; seatNo: number; rollNo: string; name: string; cohort: string}>;
  unassigned: Array<{rollNo: string; name: string; cohort: string}>;
} {
  let ordered = [...candidates];
  if (alternateCohorts) {
    const groups = new Map<string, Array<{rollNo: string; name: string; cohort: string}>>();
    for (const c of candidates) {
      const k = c.cohort || 'General';
      const arr = groups.get(k) || [];
      arr.push(c);
      groups.set(k, arr);
    }
    const keys = Array.from(groups.keys());
    const interleaved: typeof ordered = [];
    let added = true;
    while (added) {
      added = false;
      for (const k of keys) {
        const next = groups.get(k)?.shift();
        if (next) {
          interleaved.push(next);
          added = true;
        }
      }
    }
    ordered = interleaved;
  }

  const assignments: Array<{roomName: string; seatNo: number; rollNo: string; name: string; cohort: string}> = [];
  let idx = 0;
  for (const r of rooms) {
    const cap = Math.max(0, Math.floor(r.capacity));
    for (let seat = 1; seat <= cap && idx < ordered.length; seat++) {
      const c = ordered[idx++];
      assignments.push({roomName: r.roomName, seatNo: seat, rollNo: c.rollNo, name: c.name, cohort: c.cohort});
    }
  }
  return {assignments, unassigned: ordered.slice(idx)};
}

export function detectInvigilatorConflicts(
  duties: Array<{id: string; staffName: string; dateYmd: string; startTime: string; endTime: string; room: string}>
): Array<{staffName: string; dateYmd: string; ids: [string, string]}> {
  const conflicts: Array<{staffName: string; dateYmd: string; ids: [string, string]}> = [];
  for (let i = 0; i < duties.length; i++) {
    for (let j = i + 1; j < duties.length; j++) {
      const a = duties[i];
      const b = duties[j];
      if (a.dateYmd !== b.dateYmd) continue;
      if (a.staffName.trim().toLowerCase() !== b.staffName.trim().toLowerCase()) continue;
      if (timesOverlap(a.startTime, a.endTime, b.startTime, b.endTime)) {
        conflicts.push({staffName: a.staffName, dateYmd: a.dateYmd, ids: [a.id, b.id]});
      }
    }
  }
  return conflicts;
}

// ============================================================================
// 1539–1542. Marks Validation, Grade Scale, Result Consolidation & Promotion Check
// ============================================================================
export interface GradeBand {
  grade: string;
  minPct: number;
  points: number;
}

export const DEFAULT_GRADE_SCALE: GradeBand[] = [
  {grade: 'A+', minPct: 90, points: 4.0},
  {grade: 'A', minPct: 80, points: 3.7},
  {grade: 'B+', minPct: 70, points: 3.3},
  {grade: 'B', minPct: 60, points: 3.0},
  {grade: 'C', minPct: 50, points: 2.0},
  {grade: 'D', minPct: 40, points: 1.0},
  {grade: 'F', minPct: 0, points: 0.0},
];

export function evaluateSubjectMark(
  obtained: number,
  maxMarks: number,
  passPct = 40,
  scale: GradeBand[] = DEFAULT_GRADE_SCALE
): {ok: boolean; error?: string; pct: number; grade: string; points: number; passed: boolean} {
  if (!Number.isFinite(obtained) || !Number.isFinite(maxMarks) || maxMarks <= 0) {
    return {ok: false, error: 'Max marks must be > 0 and obtained marks finite.', pct: 0, grade: 'N/A', points: 0, passed: false};
  }
  if (obtained < 0 || obtained > maxMarks) {
    return {ok: false, error: `Obtained marks (${obtained}) must be between 0 and ${maxMarks}.`, pct: 0, grade: 'ERR', points: 0, passed: false};
  }
  const pct = Number(((obtained / maxMarks) * 100).toFixed(2));
  const sorted = [...scale].sort((a, b) => b.minPct - a.minPct);
  const band = sorted.find((b) => pct >= b.minPct) || sorted[sorted.length - 1];
  return {
    ok: true,
    pct,
    grade: band?.grade ?? 'N/A',
    points: band?.points ?? 0,
    passed: pct >= passPct,
  };
}

export function evaluatePromotionRuleCheck(params: {
  overallPct: number;
  attendancePct: number;
  failedSubjects: number;
  minPassPct: number;
  minAttendancePct: number;
  maxAllowedBacklogs: number;
}): {eligible: boolean; reasons: string[]; advisoryNote: string} {
  const reasons: string[] = [];
  if (params.overallPct < params.minPassPct) reasons.push(`Overall ${params.overallPct}% is below minimum ${params.minPassPct}%`);
  if (params.attendancePct < params.minAttendancePct) reasons.push(`Attendance ${params.attendancePct}% is below ${params.minAttendancePct}%`);
  if (params.failedSubjects > params.maxAllowedBacklogs) reasons.push(`${params.failedSubjects} failed subjects exceed limit of ${params.maxAllowedBacklogs}`);
  return {
    eligible: reasons.length === 0,
    reasons,
    advisoryNote: 'Rule check indicator only — final academic promotion decisions require authorised faculty/board sign-off.',
  };
}

// ============================================================================
// 1545 & 1548. Resource Booking & Staff Duty Overlap Detectors
// ============================================================================
export function detectTimeWindowOverlaps<T extends {id: string; dateYmd: string; startTime: string; endTime: string}>(
  items: T[],
  keyFn: (item: T) => string
): Array<{resourceKey: string; dateYmd: string; ids: [string, string]}> {
  const overlaps: Array<{resourceKey: string; dateYmd: string; ids: [string, string]}> = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      if (a.dateYmd !== b.dateYmd) continue;
      const ka = keyFn(a).trim().toLowerCase();
      const kb = keyFn(b).trim().toLowerCase();
      if (!ka || ka !== kb) continue;
      if (timesOverlap(a.startTime, a.endTime, b.startTime, b.endTime)) {
        overlaps.push({resourceKey: keyFn(a), dateYmd: a.dateYmd, ids: [a.id, b.id]});
      }
    }
  }
  return overlaps;
}
