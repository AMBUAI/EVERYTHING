// Pure TypeScript Engines for Batch 08 Education & Learning (#701-#725)

export interface GradeBoundary {
  label: string;
  minPct: number;
}

export const DEFAULT_GRADE_BOUNDARIES: GradeBoundary[] = [
  {label: 'A+', minPct: 90},
  {label: 'A', minPct: 80},
  {label: 'B+', minPct: 70},
  {label: 'B', minPct: 60},
  {label: 'C', minPct: 50},
  {label: 'D', minPct: 40},
  {label: 'F', minPct: 0},
];

export interface SubjectMarkInput {
  id: string;
  name: string;
  obtained: number;
  max: number;
  passPct?: number;
}

export interface GradeSubjectResult {
  id: string;
  name: string;
  obtained: number;
  max: number;
  percentage: number;
  grade: string;
  passed: boolean;
}

export interface GradeSummaryResult {
  subjects: GradeSubjectResult[];
  totalObtained: number;
  totalMax: number;
  overallPercentage: number;
  overallGrade: string;
  allPassed: boolean;
}

export function resolveGradeLabel(pct: number, boundaries: GradeBoundary[] = DEFAULT_GRADE_BOUNDARIES): string {
  const sorted = [...boundaries].sort((a, b) => b.minPct - a.minPct);
  for (const b of sorted) {
    if (pct >= b.minPct) return b.label;
  }
  return sorted[sorted.length - 1]?.label || 'F';
}

export function calcGradesSummary(
  items: SubjectMarkInput[],
  boundaries: GradeBoundary[] = DEFAULT_GRADE_BOUNDARIES,
  defaultPassPct = 40
): {ok: true; result: GradeSummaryResult} | {ok: false; error: string} {
  if (items.length === 0) return {ok: false, error: 'Add at least one subject.'};
  const subjects: GradeSubjectResult[] = [];
  let totalObtained = 0;
  let totalMax = 0;

  for (const item of items) {
    if (!Number.isFinite(item.max) || item.max <= 0) {
      return {ok: false, error: `Max marks for "${item.name || 'Subject'}" must be greater than 0.`};
    }
    if (!Number.isFinite(item.obtained) || item.obtained < 0 || item.obtained > item.max) {
      return {ok: false, error: `Marks obtained for "${item.name || 'Subject'}" must be between 0 and ${item.max}.`};
    }
    const pct = (item.obtained / item.max) * 100;
    const passThreshold = item.passPct ?? defaultPassPct;
    const passed = pct >= passThreshold;
    const grade = resolveGradeLabel(pct, boundaries);
    subjects.push({
      id: item.id,
      name: item.name.trim() || 'Subject',
      obtained: item.obtained,
      max: item.max,
      percentage: Number(pct.toFixed(2)),
      grade,
      passed,
    });
    totalObtained += item.obtained;
    totalMax += item.max;
  }

  const overallPercentage = totalMax > 0 ? (totalObtained / totalMax) * 100 : 0;
  const allPassed = subjects.every((s) => s.passed);
  const overallGrade = resolveGradeLabel(overallPercentage, boundaries);

  return {
    ok: true,
    result: {
      subjects,
      totalObtained: Number(totalObtained.toFixed(2)),
      totalMax: Number(totalMax.toFixed(2)),
      overallPercentage: Number(overallPercentage.toFixed(2)),
      overallGrade,
      allPassed,
    },
  };
}

// #702 & #703 CGPA <-> Percentage with explicit user-selectable formulas
export interface CgpaFormulaPreset {
  id: string;
  label: string;
  scaleMax: number;
  multiplier: number;
  offset: number;
  note: string;
}

export const CGPA_PRESETS: CgpaFormulaPreset[] = [
  {id: 'cbse-95', label: '× 9.5 (10-point scale common)', scaleMax: 10, multiplier: 9.5, offset: 0, note: 'Common 10-point board rule: Percentage = CGPA × 9.5'},
  {id: 'scale10-10', label: '× 10.0 (Direct 10-point)', scaleMax: 10, multiplier: 10, offset: 0, note: 'Direct 10-point conversion: Percentage = CGPA × 10'},
  {id: 'vtu-offset', label: '(CGPA - 0.75) × 10', scaleMax: 10, multiplier: 10, offset: -7.5, note: 'Offset rule: Percentage = (CGPA × 10) - 7.5'},
  {id: 'scale4-25', label: '× 25.0 (4-point scale)', scaleMax: 4, multiplier: 25, offset: 0, note: 'Linear 4-point mapping: Percentage = GPA × 25'},
];

export function convertCgpaToPercentage(
  cgpa: number,
  scaleMax: number,
  multiplier: number,
  offset = 0
): {ok: true; percentage: number; clamped: boolean; formulaText: string} | {ok: false; error: string} {
  if (!Number.isFinite(cgpa) || !Number.isFinite(scaleMax) || !Number.isFinite(multiplier) || !Number.isFinite(offset)) {
    return {ok: false, error: 'Enter valid numeric values.'};
  }
  if (scaleMax <= 0 || multiplier <= 0) return {ok: false, error: 'Scale maximum and multiplier must be positive.'};
  if (cgpa < 0 || cgpa > scaleMax) return {ok: false, error: `CGPA must be between 0 and ${scaleMax}.`};
  const raw = cgpa * multiplier + offset;
  const clamped = raw < 0 || raw > 100;
  const percentage = Math.max(0, Math.min(100, raw));
  const offsetSign = offset === 0 ? '' : offset > 0 ? ` + ${offset}` : ` - ${Math.abs(offset)}`;
  return {
    ok: true,
    percentage: Number(percentage.toFixed(2)),
    clamped,
    formulaText: `(${cgpa} × ${multiplier})${offsetSign} = ${percentage.toFixed(2)}%`,
  };
}

export function convertPercentageToCgpa(
  percentage: number,
  scaleMax: number,
  divisor: number,
  offsetBeforeDivide = 0
): {ok: true; cgpa: number; formulaText: string} | {ok: false; error: string} {
  if (!Number.isFinite(percentage) || !Number.isFinite(scaleMax) || !Number.isFinite(divisor) || !Number.isFinite(offsetBeforeDivide)) {
    return {ok: false, error: 'Enter valid numeric values.'};
  }
  if (scaleMax <= 0 || divisor <= 0) return {ok: false, error: 'Scale max and divisor must be positive.'};
  if (percentage < 0 || percentage > 100) return {ok: false, error: 'Percentage must be between 0 and 100.'};
  const raw = (percentage + offsetBeforeDivide) / divisor;
  const cgpa = Math.max(0, Math.min(scaleMax, raw));
  const off = offsetBeforeDivide === 0 ? `${percentage}` : `(${percentage} ${offsetBeforeDivide >= 0 ? '+' : '-'} ${Math.abs(offsetBeforeDivide)})`;
  return {
    ok: true,
    cgpa: Number(cgpa.toFixed(3)),
    formulaText: `${off} / ${divisor} = ${cgpa.toFixed(3)} / ${scaleMax}`,
  };
}

// #706 Study Timetable Slot Overlap Detector
export type WeekdayKey = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export interface TimetableSlot {
  id: string;
  day: WeekdayKey;
  subject: string;
  startTime: string;
  endTime: string;
  color: string;
  notes?: string;
}

export interface TimetableOverlap {
  day: WeekdayKey;
  aId: string;
  bId: string;
  aSubject: string;
  bSubject: string;
  overlapMinutes: number;
}

function toMins(hhmm: string): number | null {
  const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function detectTimetableOverlaps(slots: TimetableSlot[]): TimetableOverlap[] {
  const days: WeekdayKey[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const overlaps: TimetableOverlap[] = [];
  for (const day of days) {
    const daySlots = slots
      .filter((s) => s.day === day)
      .map((s) => {
        const start = toMins(s.startTime);
        const end = toMins(s.endTime);
        return start !== null && end !== null && end > start ? {...s, start, end} : null;
      })
      .filter((x): x is TimetableSlot & {start: number; end: number} => x !== null)
      .sort((a, b) => a.start - b.start);

    for (let i = 0; i < daySlots.length; i++) {
      for (let j = i + 1; j < daySlots.length; j++) {
        if (daySlots[j].start < daySlots[i].end) {
          const overlapEnd = Math.min(daySlots[i].end, daySlots[j].end);
          overlaps.push({
            day,
            aId: daySlots[i].id,
            bId: daySlots[j].id,
            aSubject: daySlots[i].subject,
            bSubject: daySlots[j].subject,
            overlapMinutes: overlapEnd - daySlots[j].start,
          });
        }
      }
    }
  }
  return overlaps;
}

export function calcSessionDurationMinutes(startTime: string, endTime: string): number {
  const s = toMins(startTime);
  const e = toMins(endTime);
  if (s === null || e === null) return 0;
  return e >= s ? e - s : (24 * 60 - s) + e;
}

// #714 Answer Sheet Scorer
export interface AnswerSheetScoreReport {
  totalQuestions: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  rawScore: number;
  maxScore: number;
  percentage: number;
  details: Array<{questionNo: number; key: string; response: string; status: 'correct' | 'incorrect' | 'unanswered'; points: number}>;
}

export function scoreAnswerSheet(
  keyAnswers: string[],
  studentAnswers: string[],
  marksPerCorrect = 1,
  negativePerWrong = 0
): {ok: true; report: AnswerSheetScoreReport} | {ok: false; error: string} {
  if (keyAnswers.length === 0) return {ok: false, error: 'Provide at least one answer key entry.'};
  if (marksPerCorrect <= 0) return {ok: false, error: 'Marks per correct answer must be positive.'};
  if (negativePerWrong < 0) return {ok: false, error: 'Negative mark deduction cannot be negative (enter positive magnitude, e.g. 0.25).'};

  let correct = 0;
  let incorrect = 0;
  let unanswered = 0;
  let rawScore = 0;
  const details: AnswerSheetScoreReport['details'] = [];

  for (let i = 0; i < keyAnswers.length; i++) {
    const k = (keyAnswers[i] || '').trim().toUpperCase();
    const r = (studentAnswers[i] || '').trim().toUpperCase();
    if (!r || r === '-' || r === '_') {
      unanswered++;
      details.push({questionNo: i + 1, key: k, response: '—', status: 'unanswered', points: 0});
    } else if (k && r === k) {
      correct++;
      rawScore += marksPerCorrect;
      details.push({questionNo: i + 1, key: k, response: r, status: 'correct', points: marksPerCorrect});
    } else {
      incorrect++;
      rawScore -= negativePerWrong;
      details.push({questionNo: i + 1, key: k, response: r, status: 'incorrect', points: -negativePerWrong});
    }
  }

  const maxScore = keyAnswers.length * marksPerCorrect;
  const percentage = maxScore > 0 ? (rawScore / maxScore) * 100 : 0;

  return {
    ok: true,
    report: {
      totalQuestions: keyAnswers.length,
      correct,
      incorrect,
      unanswered,
      rawScore: Number(rawScore.toFixed(2)),
      maxScore: Number(maxScore.toFixed(2)),
      percentage: Number(percentage.toFixed(2)),
      details,
    },
  };
}

// #716 Book Reading Time Estimator
export interface ReadingEstimateResult {
  totalWords: number;
  totalMinutes: number;
  totalHours: number;
  daysToFinish: number;
  estimatedCompletionYmd: string;
  assumptionText: string;
}

export function estimateBookReadingTime(params: {
  mode: 'words' | 'pages';
  count: number;
  wordsPerPage: number;
  wpm: number;
  dailyMinutes: number;
  startYmd: string;
}): {ok: true; result: ReadingEstimateResult} | {ok: false; error: string} {
  if (params.count <= 0) return {ok: false, error: 'Book length must be positive.'};
  if (params.wpm <= 0) return {ok: false, error: 'Reading speed (WPM) must be positive.'};
  if (params.dailyMinutes <= 0) return {ok: false, error: 'Daily reading time must be positive.'};
  if (params.mode === 'pages' && params.wordsPerPage <= 0) return {ok: false, error: 'Assumed words per page must be positive.'};

  const totalWords = params.mode === 'words' ? Math.round(params.count) : Math.round(params.count * params.wordsPerPage);
  const totalMinutes = totalWords / params.wpm;
  const totalHours = totalMinutes / 60;
  const daysToFinish = Math.max(1, Math.ceil(totalMinutes / params.dailyMinutes));

  const startMs = Date.parse(`${params.startYmd}T00:00:00Z`);
  const completionDate = Number.isFinite(startMs)
    ? new Date(startMs + (daysToFinish - 1) * 86400000).toISOString().slice(0, 10)
    : params.startYmd;

  const assumptionText =
    params.mode === 'pages'
      ? `Assumes ${params.wordsPerPage} words/page (${totalWords.toLocaleString()} words total) at ${params.wpm} WPM for ${params.dailyMinutes} min/day.`
      : `Based on ${totalWords.toLocaleString()} words at ${params.wpm} WPM for ${params.dailyMinutes} min/day.`;

  return {
    ok: true,
    result: {
      totalWords,
      totalMinutes: Number(totalMinutes.toFixed(1)),
      totalHours: Number(totalHours.toFixed(2)),
      daysToFinish,
      estimatedCompletionYmd: completionDate,
      assumptionText,
    },
  };
}

// #720 Readable math formatter
export function formatReadableFormula(expr: string): string {
  const supMap: Record<string, string> = {'0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '+': '⁺'};
  const subMap: Record<string, string> = {'0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉'};
  return expr
    .replace(/\^([0-9+-]+)/g, (_, s: string) => s.split('').map((c) => supMap[c] || c).join(''))
    .replace(/_([0-9]+)/g, (_, s: string) => s.split('').map((c) => subMap[c] || c).join(''))
    .replace(/\*/g, ' · ')
    .replace(/\bsqrt\b/gi, '√')
    .replace(/\bpi\b/gi, 'π')
    .replace(/\btheta\b/gi, 'θ')
    .replace(/\balpha\b/gi, 'α')
    .replace(/\bbeta\b/gi, 'β')
    .replace(/\bgamma\b/gi, 'γ')
    .replace(/\bdelta\b/gi, 'Δ')
    .replace(/\blambda\b/gi, 'λ')
    .replace(/\bomega\b/gi, 'ω')
    .replace(/\bsigma\b/gi, 'σ')
    .replace(/\bmu\b/gi, 'μ')
    .replace(/<=/g, '≤')
    .replace(/>=/g, '≥')
    .replace(/!=/g, '≠');
}

// #722 Unit Dimension Analyser over SI 7 Base Dimensions: [L, M, T, I, Θ, N, J]
export interface SiDimensionVector {
  L: number; // Length (m)
  M: number; // Mass (kg)
  T: number; // Time (s)
  I: number; // Electric Current (A)
  Theta: number; // Thermodynamic Temp (K)
  N: number; // Amount of substance (mol)
  J: number; // Luminous intensity (cd)
}

const ZERO_DIM: SiDimensionVector = {L: 0, M: 0, T: 0, I: 0, Theta: 0, N: 0, J: 0};

const UNIT_DIMENSION_TABLE: Record<string, SiDimensionVector> = {
  // Base dimensions
  'L': {L: 1, M: 0, T: 0, I: 0, Theta: 0, N: 0, J: 0},
  'M': {L: 0, M: 1, T: 0, I: 0, Theta: 0, N: 0, J: 0},
  'T': {L: 0, M: 0, T: 1, I: 0, Theta: 0, N: 0, J: 0},
  'I': {L: 0, M: 0, T: 0, I: 1, Theta: 0, N: 0, J: 0},
  'THETA': {L: 0, M: 0, T: 0, I: 0, Theta: 1, N: 0, J: 0},
  'Θ': {L: 0, M: 0, T: 0, I: 0, Theta: 1, N: 0, J: 0},
  'N': {L: 0, M: 0, T: 0, I: 0, Theta: 0, N: 1, J: 0},
  'J': {L: 0, M: 0, T: 0, I: 0, Theta: 0, N: 0, J: 1},
  '1': {...ZERO_DIM},
  // SI units & common derived units
  'm': {L: 1, M: 0, T: 0, I: 0, Theta: 0, N: 0, J: 0},
  'km': {L: 1, M: 0, T: 0, I: 0, Theta: 0, N: 0, J: 0},
  'cm': {L: 1, M: 0, T: 0, I: 0, Theta: 0, N: 0, J: 0},
  'mm': {L: 1, M: 0, T: 0, I: 0, Theta: 0, N: 0, J: 0},
  'kg': {L: 0, M: 1, T: 0, I: 0, Theta: 0, N: 0, J: 0},
  'g': {L: 0, M: 1, T: 0, I: 0, Theta: 0, N: 0, J: 0},
  's': {L: 0, M: 0, T: 1, I: 0, Theta: 0, N: 0, J: 0},
  'min': {L: 0, M: 0, T: 1, I: 0, Theta: 0, N: 0, J: 0},
  'h': {L: 0, M: 0, T: 1, I: 0, Theta: 0, N: 0, J: 0},
  'A': {L: 0, M: 0, T: 0, I: 1, Theta: 0, N: 0, J: 0},
  'K': {L: 0, M: 0, T: 0, I: 0, Theta: 1, N: 0, J: 0},
  'mol': {L: 0, M: 0, T: 0, I: 0, Theta: 0, N: 1, J: 0},
  'cd': {L: 0, M: 0, T: 0, I: 0, Theta: 0, N: 0, J: 1},
  // Derived units
  'Hz': {L: 0, M: 0, T: -1, I: 0, Theta: 0, N: 0, J: 0},
  'Force': {L: 1, M: 1, T: -2, I: 0, Theta: 0, N: 0, J: 0},
  'force': {L: 1, M: 1, T: -2, I: 0, Theta: 0, N: 0, J: 0},
  'Energy': {L: 2, M: 1, T: -2, I: 0, Theta: 0, N: 0, J: 0},
  'energy': {L: 2, M: 1, T: -2, I: 0, Theta: 0, N: 0, J: 0},
  'Joule': {L: 2, M: 1, T: -2, I: 0, Theta: 0, N: 0, J: 0},
  'W': {L: 2, M: 1, T: -3, I: 0, Theta: 0, N: 0, J: 0},
  'Pa': {L: -1, M: 1, T: -2, I: 0, Theta: 0, N: 0, J: 0},
  'C': {L: 0, M: 0, T: 1, I: 1, Theta: 0, N: 0, J: 0},
  'V': {L: 2, M: 1, T: -3, I: -1, Theta: 0, N: 0, J: 0},
  'Ohm': {L: 2, M: 1, T: -3, I: -2, Theta: 0, N: 0, J: 0},
  'F': {L: -2, M: -1, T: 4, I: 2, Theta: 0, N: 0, J: 0},
  'velocity': {L: 1, M: 0, T: -1, I: 0, Theta: 0, N: 0, J: 0},
  'v': {L: 1, M: 0, T: -1, I: 0, Theta: 0, N: 0, J: 0},
  'acceleration': {L: 1, M: 0, T: -2, I: 0, Theta: 0, N: 0, J: 0},
  'a': {L: 1, M: 0, T: -2, I: 0, Theta: 0, N: 0, J: 0},
  'Area': {L: 2, M: 0, T: 0, I: 0, Theta: 0, N: 0, J: 0},
  'Volume': {L: 3, M: 0, T: 0, I: 0, Theta: 0, N: 0, J: 0},
  'Density': {L: -3, M: 1, T: 0, I: 0, Theta: 0, N: 0, J: 0},
};

function addDims(a: SiDimensionVector, b: SiDimensionVector, sign = 1): SiDimensionVector {
  return {
    L: a.L + sign * b.L,
    M: a.M + sign * b.M,
    T: a.T + sign * b.T,
    I: a.I + sign * b.I,
    Theta: a.Theta + sign * b.Theta,
    N: a.N + sign * b.N,
    J: a.J + sign * b.J,
  };
}

function scaleDim(a: SiDimensionVector, k: number): SiDimensionVector {
  return {
    L: a.L * k,
    M: a.M * k,
    T: a.T * k,
    I: a.I * k,
    Theta: a.Theta * k,
    N: a.N * k,
    J: a.J * k,
  };
}

export function sameDims(a: SiDimensionVector, b: SiDimensionVector): boolean {
  return a.L === b.L && a.M === b.M && a.T === b.T && a.I === b.I && a.Theta === b.Theta && a.N === b.N && a.J === b.J;
}

export function formatDimFormula(d: SiDimensionVector): string {
  const entries: Array<[string, number]> = [
    ['L', d.L], ['M', d.M], ['T', d.T], ['I', d.I], ['Θ', d.Theta], ['N', d.N], ['J', d.J],
  ];
  const nonZero = entries.filter(([, e]) => e !== 0);
  if (nonZero.length === 0) return '[Dimensionless: 1]';
  return `[${nonZero.map(([k, e]) => (e === 1 ? k : `${k}^${e}`)).join(' · ')}]`;
}

export function formatSiBaseUnits(d: SiDimensionVector): string {
  const entries: Array<[string, number]> = [
    ['m', d.L], ['kg', d.M], ['s', d.T], ['A', d.I], ['K', d.Theta], ['mol', d.N], ['cd', d.J],
  ];
  const nonZero = entries.filter(([, e]) => e !== 0);
  if (nonZero.length === 0) return '1 (dimensionless)';
  return nonZero.map(([u, e]) => (e === 1 ? u : `${u}^${e}`)).join(' · ');
}

const KNOWN_QUANTITIES: Array<{name: string; dim: SiDimensionVector}> = [
  {name: 'Dimensionless', dim: {L: 0, M: 0, T: 0, I: 0, Theta: 0, N: 0, J: 0}},
  {name: 'Length', dim: {L: 1, M: 0, T: 0, I: 0, Theta: 0, N: 0, J: 0}},
  {name: 'Area', dim: {L: 2, M: 0, T: 0, I: 0, Theta: 0, N: 0, J: 0}},
  {name: 'Volume', dim: {L: 3, M: 0, T: 0, I: 0, Theta: 0, N: 0, J: 0}},
  {name: 'Mass', dim: {L: 0, M: 1, T: 0, I: 0, Theta: 0, N: 0, J: 0}},
  {name: 'Density', dim: {L: -3, M: 1, T: 0, I: 0, Theta: 0, N: 0, J: 0}},
  {name: 'Time', dim: {L: 0, M: 0, T: 1, I: 0, Theta: 0, N: 0, J: 0}},
  {name: 'Frequency', dim: {L: 0, M: 0, T: -1, I: 0, Theta: 0, N: 0, J: 0}},
  {name: 'Velocity / Speed', dim: {L: 1, M: 0, T: -1, I: 0, Theta: 0, N: 0, J: 0}},
  {name: 'Acceleration', dim: {L: 1, M: 0, T: -2, I: 0, Theta: 0, N: 0, J: 0}},
  {name: 'Momentum / Impulse', dim: {L: 1, M: 1, T: -1, I: 0, Theta: 0, N: 0, J: 0}},
  {name: 'Force (Newton, N)', dim: {L: 1, M: 1, T: -2, I: 0, Theta: 0, N: 0, J: 0}},
  {name: 'Pressure / Stress (Pascal, Pa)', dim: {L: -1, M: 1, T: -2, I: 0, Theta: 0, N: 0, J: 0}},
  {name: 'Energy / Work / Torque (Joule, J)', dim: {L: 2, M: 1, T: -2, I: 0, Theta: 0, N: 0, J: 0}},
  {name: 'Power (Watt, W)', dim: {L: 2, M: 1, T: -3, I: 0, Theta: 0, N: 0, J: 0}},
  {name: 'Electric Charge (Coulomb, C)', dim: {L: 0, M: 0, T: 1, I: 1, Theta: 0, N: 0, J: 0}},
  {name: 'Electric Potential / Voltage (Volt, V)', dim: {L: 2, M: 1, T: -3, I: -1, Theta: 0, N: 0, J: 0}},
  {name: 'Electrical Resistance (Ohm, Ω)', dim: {L: 2, M: 1, T: -3, I: -2, Theta: 0, N: 0, J: 0}},
  {name: 'Capacitance (Farad, F)', dim: {L: -2, M: -1, T: 4, I: 2, Theta: 0, N: 0, J: 0}},
];

export function analyzeDimensionalExpression(raw: string):
  | {
      ok: true;
      mode: 'expression' | 'equation';
      dimension: SiDimensionVector;
      dimFormula: string;
      siBase: string;
      matchedQuantity: string;
      consistent: boolean;
      steps: string[];
    }
  | {ok: false; error: string} {
  const input = raw.trim();
  if (!input) return {ok: false, error: 'Enter a dimensional or unit expression (e.g. "M * L / T^2" or "kg * m / s^2 = Force").'};

  const steps: string[] = [];
  const evalSide = (expr: string): SiDimensionVector => {
    const tokens: string[] = [];
    let i = 0;
    while (i < expr.length) {
      const ch = expr[i];
      if (/\s/.test(ch)) { i++; continue; }
      if ('+-*/^()'.includes(ch)) { tokens.push(ch); i++; continue; }
      if (ch === '·') { tokens.push('*'); i++; continue; }
      if (/[0-9-]/.test(ch) && (ch !== '-' || tokens[tokens.length - 1] === '^')) {
        let num = ch;
        i++;
        while (i < expr.length && /[0-9]/.test(expr[i])) num += expr[i++];
        tokens.push(num);
        continue;
      }
      if (/[a-zA-ZΘ_]/.test(ch)) {
        let sym = ch;
        i++;
        while (i < expr.length && /[a-zA-Z0-9_]/.test(expr[i])) sym += expr[i++];
        tokens.push(sym);
        continue;
      }
      throw new Error(`Unsupported symbol "${ch}" in expression.`);
    }

    let pos = 0;
    const peek = () => tokens[pos];
    const next = () => tokens[pos++];

    const parseAdd = (): SiDimensionVector => {
      let left = parseMul();
      while (peek() === '+' || peek() === '-') {
        const op = next();
        const right = parseMul();
        if (!sameDims(left, right)) {
          throw new Error(`Dimensional inconsistency at "${op}": cannot add/subtract ${formatDimFormula(left)} and ${formatDimFormula(right)}.`);
        }
        steps.push(`Checked ${op} homogeneity: ${formatDimFormula(left)} matches ${formatDimFormula(right)}`);
      }
      return left;
    };

    const parseMul = (): SiDimensionVector => {
      let left = parsePow();
      while (peek() === '*' || peek() === '/') {
        const op = next();
        const right = parsePow();
        left = addDims(left, right, op === '*' ? 1 : -1);
      }
      return left;
    };

    const parsePow = (): SiDimensionVector => {
      const base = parseAtom();
      if (peek() === '^') {
        next();
        const expTok = next();
        if (!expTok || !/^-?\d+$/.test(expTok)) {
          throw new Error('Dimension exponents must be integers (e.g. T^-2 or L^2).');
        }
        return scaleDim(base, Number(expTok));
      }
      return base;
    };

    const parseAtom = (): SiDimensionVector => {
      const t = next();
      if (!t) throw new Error('Unexpected end of dimensional expression.');
      if (t === '(') {
        const inner = parseAdd();
        if (next() !== ')') throw new Error('Missing closing parenthesis ")".');
        return inner;
      }
      if (/^\d+$/.test(t)) return {...ZERO_DIM};
      const found = UNIT_DIMENSION_TABLE[t];
      if (!found) {
        throw new Error(`Unknown unit or dimension symbol "${t}". Supported: L, M, T, I, Theta, N, J, m, kg, s, A, K, mol, cd, Hz, Force, Energy, W, Pa, C, V, Ohm, F, velocity, acceleration, Area, Volume, Density.`);
      }
      return {...found};
    };

    const res = parseAdd();
    if (pos < tokens.length) throw new Error(`Unexpected token "${tokens[pos]}".`);
    return res;
  };

  try {
    if (input.includes('=')) {
      const sides = input.split('=');
      if (sides.length !== 2) return {ok: false, error: 'Use at most one "=" to compare LHS and RHS.'};
      const lhs = evalSide(sides[0]);
      const rhs = evalSide(sides[1]);
      steps.push(`LHS = ${formatDimFormula(lhs)} (${formatSiBaseUnits(lhs)})`);
      steps.push(`RHS = ${formatDimFormula(rhs)} (${formatSiBaseUnits(rhs)})`);
      const consistent = sameDims(lhs, rhs);
      if (!consistent) {
        return {ok: false, error: `Equation is dimensionally inconsistent: LHS ${formatDimFormula(lhs)} ≠ RHS ${formatDimFormula(rhs)}.`};
      }
      const match = KNOWN_QUANTITIES.find((k) => sameDims(k.dim, lhs))?.name || 'Custom Derived Dimension';
      return {
        ok: true,
        mode: 'equation',
        dimension: lhs,
        dimFormula: formatDimFormula(lhs),
        siBase: formatSiBaseUnits(lhs),
        matchedQuantity: match,
        consistent: true,
        steps,
      };
    }

    const dim = evalSide(input);
    steps.push(`Reduced expression to ${formatDimFormula(dim)}`);
    const match = KNOWN_QUANTITIES.find((k) => sameDims(k.dim, dim))?.name || 'Custom Derived Dimension';
    return {
      ok: true,
      mode: 'expression',
      dimension: dim,
      dimFormula: formatDimFormula(dim),
      siBase: formatSiBaseUnits(dim),
      matchedQuantity: match,
      consistent: true,
      steps,
    };
  } catch (e) {
    return {ok: false, error: e instanceof Error ? e.message : 'Invalid dimensional expression.'};
  }
}
