import React, {useEffect, useMemo, useState} from 'react';
import {PDFDocument, StandardFonts, rgb} from 'pdf-lib';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {csprngShuffle, sm2NextReview, type Sm2State} from './educationEngines';
import {
  CGPA_PRESETS,
  DEFAULT_GRADE_BOUNDARIES,
  calcGradesSummary,
  calcSessionDurationMinutes,
  convertCgpaToPercentage,
  convertPercentageToCgpa,
  detectTimetableOverlaps,
  type GradeBoundary,
  type SubjectMarkInput,
  type TimetableSlot,
  type WeekdayKey,
} from './batch08EduEngines';

function uid(prefix: string): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return `${prefix}_${Date.now().toString(36)}_${arr[0].toString(36)}`;
}

// =========================================================================
// #701 GRADE CALCULATOR
// =========================================================================
interface GradeSavedRecord {
  id: string;
  kind: 'b8_grade_record';
  label: string;
  subjects: SubjectMarkInput[];
  boundaries: GradeBoundary[];
  passPct: number;
  overallPercentage: number;
  overallGrade: string;
  updatedAt: number;
}

const GradeCalculatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [label, setLabel] = useState('Semester 1');
  const [passPct, setPassPct] = useState('40');
  const [subjects, setSubjects] = useState<SubjectMarkInput[]>([
    {id: 's1', name: 'Mathematics', obtained: 86, max: 100},
    {id: 's2', name: 'Physics', obtained: 78, max: 100},
    {id: 's3', name: 'English', obtained: 82, max: 100},
  ]);
  const [boundaries, setBoundaries] = useState<GradeBoundary[]>(DEFAULT_GRADE_BOUNDARIES);
  const [saved, setSaved] = useState<GradeSavedRecord[]>([]);

  useEffect(() => {
    dbGetAll<GradeSavedRecord>('study').then((all) => setSaved(all.filter((x) => x.kind === 'b8_grade_record')));
  }, []);

  const computed = useMemo(
    () => calcGradesSummary(subjects, boundaries, Number(passPct) || 40),
    [subjects, boundaries, passPct]
  );

  const saveSnapshot = async () => {
    if (!computed.ok) return;
    const rec: GradeSavedRecord = {
      id: uid('b8grade'),
      kind: 'b8_grade_record',
      label: label.trim() || 'Grade Sheet',
      subjects,
      boundaries,
      passPct: Number(passPct) || 40,
      overallPercentage: computed.result.overallPercentage,
      overallGrade: computed.result.overallGrade,
      updatedAt: Date.now(),
    };
    await dbPut('study', rec);
    setSaved((p) => [rec, ...p]);
    showToast('Grade summary saved locally', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Computes subject percentages, total marks, pass/fail checks, and letter grades from custom boundaries.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2 items-end justify-between">
            <div className="flex flex-wrap gap-2">
              <label>Term / Label<input value={label} onChange={(e) => setLabel(e.target.value)} className="block h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <label>Default Pass %<input type="number" min={0} max={100} value={passPct} onChange={(e) => setPassPct(e.target.value)} className="block w-24 h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setSubjects((p) => [...p, {id: uid('sub'), name: `Subject ${p.length + 1}`, obtained: 75, max: 100}])} className="h-8 px-3 rounded bg-slate-100 dark:bg-slate-800 font-medium">+ Subject</button>
              <button type="button" onClick={saveSnapshot} disabled={!computed.ok} className="h-8 px-3 rounded bg-blue-600 text-white font-medium disabled:opacity-50">Save Summary</button>
            </div>
          </div>

          <div className="space-y-1.5">
            {subjects.map((s) => (
              <div key={s.id} className="grid grid-cols-12 gap-2 items-center">
                <input value={s.name} onChange={(e) => setSubjects((p) => p.map((x) => (x.id === s.id ? {...x, name: e.target.value} : x)))} placeholder="Subject" className="col-span-5 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" value={s.obtained} onChange={(e) => setSubjects((p) => p.map((x) => (x.id === s.id ? {...x, obtained: Number(e.target.value)} : x)))} placeholder="Obtained" className="col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" value={s.max} onChange={(e) => setSubjects((p) => p.map((x) => (x.id === s.id ? {...x, max: Number(e.target.value)} : x)))} placeholder="Max" className="col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <button type="button" onClick={() => setSubjects((p) => p.filter((x) => x.id !== s.id))} className="col-span-1 text-rose-600 font-medium">Del</button>
              </div>
            ))}
          </div>
        </div>

        {!computed.ok ? (
          <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{computed.error}</div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Marks</div><div className="text-base font-bold">{computed.result.totalObtained} / {computed.result.totalMax}</div></div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Overall %</div><div className="text-base font-bold">{computed.result.overallPercentage}%</div></div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Overall Grade</div><div className="text-base font-bold">{computed.result.overallGrade}</div></div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Status</div><div className={`text-base font-bold ${computed.result.allPassed ? 'text-emerald-600' : 'text-rose-600'}`}>{computed.result.allPassed ? 'PASS' : 'FAIL'}</div></div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-1.5">Subject</th><th>Marks</th><th>%</th><th>Grade</th><th>Result</th></tr></thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                  {computed.result.subjects.map((s) => (
                    <tr key={s.id}>
                      <td className="py-1.5 font-sans font-medium">{s.name}</td>
                      <td>{s.obtained} / {s.max}</td>
                      <td>{s.percentage}%</td>
                      <td className="font-bold">{s.grade}</td>
                      <td className={s.passed ? 'text-emerald-600' : 'text-rose-600'}>{s.passed ? 'Pass' : 'Fail'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center"><h3 className="font-bold text-sm">Custom Grade Boundaries (Min %)</h3><button type="button" onClick={() => setBoundaries(DEFAULT_GRADE_BOUNDARIES)} className="text-blue-600 hover:underline">Reset Default</button></div>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
            {boundaries.map((b, idx) => (
              <div key={idx} className="p-2 rounded border border-slate-200 dark:border-slate-800 space-y-1">
                <input value={b.label} onChange={(e) => setBoundaries((p) => p.map((x, i) => (i === idx ? {...x, label: e.target.value} : x)))} className="w-full h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold" />
                <input type="number" value={b.minPct} onChange={(e) => setBoundaries((p) => p.map((x, i) => (i === idx ? {...x, minPct: Number(e.target.value)} : x)))} className="w-full h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </div>
            ))}
          </div>
        </div>

        {saved.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Saved Grade Records ({saved.length})</h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {saved.map((rec) => (
                <div key={rec.id} className="py-2 flex items-center justify-between gap-2">
                  <div><strong>{rec.label}</strong> · <span className="font-mono">{rec.overallPercentage}% ({rec.overallGrade})</span></div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => { setLabel(rec.label); setSubjects(rec.subjects); setBoundaries(rec.boundaries); setPassPct(String(rec.passPct)); }} className="text-blue-600 hover:underline">Load</button>
                    <button type="button" onClick={async () => { await dbDelete('study', rec.id); setSaved((p) => p.filter((x) => x.id !== rec.id)); }} className="text-rose-600 hover:underline">Delete</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #702 CGPA TO PERCENTAGE & #703 PERCENTAGE TO CGPA
// =========================================================================
interface CgpaPresetRecord {
  id: string;
  kind: 'b8_cgpa_preset';
  institution: string;
  scaleMax: number;
  multiplier: number;
  offset: number;
}

const CgpaConversionTool: React.FC<ToolComponentProps & {direction: 'cgpaToPct' | 'pctToCgpa'}> = ({tool, onBack, onSelectSuite, direction}) => {
  const {showToast} = useApp();
  const [presetId, setPresetId] = useState(CGPA_PRESETS[0].id);
  const [scaleMax, setScaleMax] = useState('10');
  const [multiplier, setMultiplier] = useState('9.5');
  const [offset, setOffset] = useState('0');
  const [inputVal, setInputVal] = useState(direction === 'cgpaToPct' ? '8.4' : '82');
  const [instName, setInstName] = useState('');
  const [savedPresets, setSavedPresets] = useState<CgpaPresetRecord[]>([]);

  useEffect(() => {
    dbGetAll<CgpaPresetRecord>('study').then((all) => setSavedPresets(all.filter((x) => x.kind === 'b8_cgpa_preset')));
  }, []);

  const applyPreset = (id: string) => {
    setPresetId(id);
    const p = CGPA_PRESETS.find((x) => x.id === id);
    if (p) {
      setScaleMax(String(p.scaleMax));
      setMultiplier(String(p.multiplier));
      setOffset(String(p.offset));
    }
  };

  const result = useMemo(() => {
    const val = Number(inputVal), maxS = Number(scaleMax), mult = Number(multiplier), off = Number(offset);
    if (direction === 'cgpaToPct') return convertCgpaToPercentage(val, maxS, mult, off);
    return convertPercentageToCgpa(val, maxS, mult, -off);
  }, [direction, inputVal, scaleMax, multiplier, offset]);

  const saveInstPreset = async () => {
    if (!instName.trim()) return;
    const rec: CgpaPresetRecord = {
      id: uid('cgpap'),
      kind: 'b8_cgpa_preset',
      institution: instName.trim(),
      scaleMax: Number(scaleMax) || 10,
      multiplier: Number(multiplier) || 9.5,
      offset: Number(offset) || 0,
    };
    await dbPut('study', rec);
    setSavedPresets((p) => [rec, ...p]);
    setInstName('');
    showToast('Institution rule saved locally', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Uses only explicit user-selected conversion rules; institutions define their own official CGPA/percentage equivalence policies.">
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/20 text-amber-800 dark:text-amber-300">
          Conversion multipliers vary across universities and boards. Verify and adjust the multiplier and offset to match your institution&apos;s official grading rule.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <label className="sm:col-span-2">Formula Preset
              <select value={presetId} onChange={(e) => applyPreset(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {CGPA_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </label>
            <label>Scale Max<input type="number" step="0.5" value={scaleMax} onChange={(e) => setScaleMax(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>{direction === 'cgpaToPct' ? 'Multiplier' : 'Divisor'}<input type="number" step="0.1" value={multiplier} onChange={(e) => setMultiplier(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label>{direction === 'cgpaToPct' ? 'Enter CGPA / GPA' : 'Enter Percentage (%)'}
              <input type="number" step="0.01" value={inputVal} onChange={(e) => setInputVal(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm font-bold" />
            </label>
            <label>Offset (optional, e.g. -7.5)
              <input type="number" step="0.1" value={offset} onChange={(e) => setOffset(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
          </div>
          {result.ok ? (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
              <div className="text-xl font-bold text-blue-600 dark:text-blue-400">
                {'percentage' in result ? `${result.percentage}%` : `${result.cgpa} / ${scaleMax}`}
              </div>
              <div className="text-slate-500">Formula applied: {result.formulaText}</div>
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-600">{result.error}</div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Save Custom Institution Settings</h3>
          <div className="flex gap-2">
            <input value={instName} onChange={(e) => setInstName(e.target.value)} placeholder="Institution / University name" className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={saveInstPreset} className="h-8 px-3 rounded bg-blue-600 text-white font-medium">Save Rule</button>
          </div>
          {savedPresets.map((sp) => (
            <div key={sp.id} className="py-1.5 flex items-center justify-between border-t border-slate-100 dark:border-slate-800">
              <span><strong>{sp.institution}</strong> · Scale {sp.scaleMax}, Factor {sp.multiplier}, Offset {sp.offset}</span>
              <div className="flex gap-2">
                <button type="button" onClick={() => { setScaleMax(String(sp.scaleMax)); setMultiplier(String(sp.multiplier)); setOffset(String(sp.offset)); }} className="text-blue-600 hover:underline">Apply</button>
                <button type="button" onClick={async () => { await dbDelete('study', sp.id); setSavedPresets((p) => p.filter((x) => x.id !== sp.id)); }} className="text-rose-600 hover:underline">Del</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #704 EXAM MARKSHEET GENERATOR
// =========================================================================
interface MarksheetRecord {
  id: string;
  kind: 'b8_marksheet';
  studentName: string;
  className: string;
  rollNo: string;
  examTitle: string;
  overallPct: number;
  overallGrade: string;
  createdAt: number;
}

const ExamMarksheetTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [studentName, setStudentName] = useState('Aarav Sharma');
  const [className, setClassName] = useState('Grade 12 - Science');
  const [rollNo, setRollNo] = useState('2026-042');
  const [examTitle, setExamTitle] = useState('Mid-Term Self-Record');
  const [subjects, setSubjects] = useState<SubjectMarkInput[]>([
    {id: 'm1', name: 'Mathematics', obtained: 91, max: 100},
    {id: 'm2', name: 'Physics', obtained: 84, max: 100},
    {id: 'm3', name: 'Chemistry', obtained: 88, max: 100},
  ]);

  const summary = useMemo(() => calcGradesSummary(subjects), [subjects]);

  const exportPdf = async () => {
    if (!summary.ok) return;
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const regular = await doc.embedFont(StandardFonts.Helvetica);

    page.drawText(examTitle || 'Personal Exam Marksheet', {x: 48, y: 780, size: 18, font: bold, color: rgb(0.1, 0.15, 0.25)});
    page.drawText('USER-GENERATED PERSONAL RECORD — NOT AN OFFICIAL ACADEMIC TRANSCRIPT', {x: 48, y: 760, size: 8.5, font: bold, color: rgb(0.65, 0.2, 0.15)});
    page.drawText(`Student: ${studentName}   |   Class: ${className}   |   Roll No: ${rollNo}`, {x: 48, y: 734, size: 10.5, font: regular});

    let y = 698;
    page.drawText('Subject', {x: 48, y, size: 10, font: bold});
    page.drawText('Obtained', {x: 270, y, size: 10, font: bold});
    page.drawText('Max', {x: 345, y, size: 10, font: bold});
    page.drawText('%', {x: 410, y, size: 10, font: bold});
    page.drawText('Grade', {x: 465, y, size: 10, font: bold});
    page.drawText('Result', {x: 515, y, size: 10, font: bold});
    y -= 18;

    for (const s of summary.result.subjects) {
      page.drawText(s.name.slice(0, 32), {x: 48, y, size: 10, font: regular});
      page.drawText(String(s.obtained), {x: 270, y, size: 10, font: regular});
      page.drawText(String(s.max), {x: 345, y, size: 10, font: regular});
      page.drawText(`${s.percentage}%`, {x: 410, y, size: 10, font: regular});
      page.drawText(s.grade, {x: 465, y, size: 10, font: bold});
      page.drawText(s.passed ? 'PASS' : 'FAIL', {x: 515, y, size: 10, font: regular});
      y -= 18;
    }

    y -= 14;
    page.drawText(
      `Total: ${summary.result.totalObtained} / ${summary.result.totalMax}   |   Overall: ${summary.result.overallPercentage}%   |   Grade: ${summary.result.overallGrade}   |   Status: ${summary.result.allPassed ? 'PASS' : 'FAIL'}`,
      {x: 48, y, size: 11, font: bold}
    );

    const bytes = await doc.save();
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), `marksheet_${(studentName || 'student').replace(/\W+/g, '_')}.pdf`);

    const rec: MarksheetRecord = {
      id: uid('ms'),
      kind: 'b8_marksheet',
      studentName,
      className,
      rollNo,
      examTitle,
      overallPct: summary.result.overallPercentage,
      overallGrade: summary.result.overallGrade,
      createdAt: Date.now(),
    };
    await dbPut('study', rec);
    showToast('Marksheet PDF exported & saved locally', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Builds a clean printable personal marksheet PDF. Marked explicitly as a user-generated personal document.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2">
          <label>Student Name<input value={studentName} onChange={(e) => setStudentName(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Class / Course<input value={className} onChange={(e) => setClassName(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Roll / ID Number<input value={rollNo} onChange={(e) => setRollNo(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Exam Title<input value={examTitle} onChange={(e) => setExamTitle(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">Subject Marks</h3>
            <div className="flex gap-2">
              <button type="button" onClick={() => setSubjects((p) => [...p, {id: uid('ms'), name: `Subject ${p.length + 1}`, obtained: 75, max: 100}])} className="px-3 py-1 rounded bg-slate-100 dark:bg-slate-800 font-medium">+ Add Subject</button>
              <button type="button" onClick={exportPdf} disabled={!summary.ok} className="px-3 py-1 rounded bg-blue-600 text-white font-medium disabled:opacity-50">Export PDF</button>
            </div>
          </div>
          {subjects.map((s) => (
            <div key={s.id} className="grid grid-cols-12 gap-2 items-center">
              <input value={s.name} onChange={(e) => setSubjects((p) => p.map((x) => (x.id === s.id ? {...x, name: e.target.value} : x)))} className="col-span-6 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" value={s.obtained} onChange={(e) => setSubjects((p) => p.map((x) => (x.id === s.id ? {...x, obtained: Number(e.target.value)} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="number" value={s.max} onChange={(e) => setSubjects((p) => p.map((x) => (x.id === s.id ? {...x, max: Number(e.target.value)} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="button" onClick={() => setSubjects((p) => p.filter((x) => x.id !== s.id))} className="col-span-2 text-rose-600">Remove</button>
            </div>
          ))}
        </div>

        {summary.ok && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 print:border-black">
            <div className="flex justify-between items-start border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="text-base font-bold">{examTitle}</div>
                <div className="text-slate-500">{studentName} · {className} · Roll #{rollNo}</div>
              </div>
              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold">USER-GENERATED PERSONAL RECORD</span>
            </div>
            <div className="grid grid-cols-3 gap-2 font-mono">
              <div>Total: <strong>{summary.result.totalObtained} / {summary.result.totalMax}</strong></div>
              <div>Overall: <strong>{summary.result.overallPercentage}%</strong></div>
              <div>Grade: <strong>{summary.result.overallGrade} ({summary.result.allPassed ? 'PASS' : 'FAIL'})</strong></div>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #705 EXAM COUNTDOWN PLANNER
// =========================================================================
interface ExamCountdownItem {
  id: string;
  kind: 'b8_exam_countdown';
  subject: string;
  dateTime: string;
  notes: string;
  completed: boolean;
}

const ExamCountdownTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<ExamCountdownItem[]>([]);
  const [subject, setSubject] = useState('');
  const [dateTime, setDateTime] = useState(() => `${new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)}T09:00`);
  const [notes, setNotes] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    dbGetAll<ExamCountdownItem>('study').then((all) => setItems(all.filter((x) => x.kind === 'b8_exam_countdown')));
    const t = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);

  const add = async () => {
    if (!subject.trim()) return;
    const item: ExamCountdownItem = {id: uid('exam'), kind: 'b8_exam_countdown', subject: subject.trim(), dateTime, notes: notes.trim(), completed: false};
    await dbPut('study', item);
    setItems((p) => [...p, item].sort((a, b) => a.dateTime.localeCompare(b.dateTime)));
    setSubject(''); setNotes('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Exam subject / paper" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="datetime-local" value={dateTime} onChange={(e) => setDateTime(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Preparation notes / syllabus" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={add} className="h-9 px-3 rounded bg-blue-600 text-white font-medium">Add Exam</button>
        </div>

        <div className="space-y-2">
          {items.length === 0 ? (
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 text-center">No exams added yet. Add your upcoming exams above.</div>
          ) : items.map((it) => {
            const targetMs = Date.parse(it.dateTime);
            const diffHrs = Number.isFinite(targetMs) ? (targetMs - nowMs) / 3600000 : 0;
            const days = Math.floor(Math.abs(diffHrs) / 24);
            const hrs = Math.floor(Math.abs(diffHrs) % 24);
            return (
              <div key={it.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input type="checkbox" checked={it.completed} onChange={async () => { const u = {...it, completed: !it.completed}; await dbPut('study', u); setItems((p) => p.map((x) => (x.id === u.id ? u : x))); }} className="mt-1" />
                  <div>
                    <div className={`font-bold text-sm ${it.completed ? 'line-through text-slate-400' : ''}`}>{it.subject}</div>
                    <div className="text-slate-500 font-mono">{it.dateTime.replace('T', ' ')}{it.notes ? ` · ${it.notes}` : ''}</div>
                  </div>
                </label>
                <div className="flex items-center gap-3">
                  <span className={`px-2.5 py-1 rounded font-mono font-bold ${diffHrs >= 0 ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'}`}>
                    {diffHrs >= 0 ? `${days}d ${hrs}h remaining` : `${days}d ago`}
                  </span>
                  <button type="button" onClick={async () => { await dbDelete('study', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-600 hover:underline">Delete</button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #706 STUDY TIMETABLE BUILDER
// =========================================================================
interface TimetableRecord extends TimetableSlot {
  kind: 'b8_timetable_slot';
}
const DAYS: WeekdayKey[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const StudyTimetableTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [slots, setSlots] = useState<TimetableRecord[]>([]);
  const [day, setDay] = useState<WeekdayKey>('Mon');
  const [subject, setSubject] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:30');
  const [color, setColor] = useState('#2563eb');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<TimetableRecord>('study').then((all) => setSlots(all.filter((x) => x.kind === 'b8_timetable_slot')));
  }, []);

  const overlaps = useMemo(() => detectTimetableOverlaps(slots), [slots]);

  const add = async () => {
    if (!subject.trim()) return;
    const item: TimetableRecord = {id: uid('tt'), kind: 'b8_timetable_slot', day, subject: subject.trim(), startTime, endTime, color, notes: notes.trim()};
    await dbPut('study', item);
    setSlots((p) => [...p, item]);
    setSubject(''); setNotes('');
  };

  const exportCsv = () => {
    const header = 'Day,Start,End,Subject,Notes';
    const rows = slots.map((s) => `"${s.day}","${s.startTime}","${s.endTime}","${s.subject.replace(/"/g, '""')}","${(s.notes || '').replace(/"/g, '""')}"`);
    downloadText([header, ...rows].join('\n'), 'study-timetable.csv', 'text/csv;charset=utf-8');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Weekly timetable with automatic per-day time overlap detection and local CSV/JSON/Print export.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end print:hidden">
          <label>Day<select value={day} onChange={(e) => setDay(e.target.value as WeekdayKey)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{DAYS.map((d) => <option key={d}>{d}</option>)}</select></label>
          <label>Subject<input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Calculus" className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Start<input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>End<input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Color<input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="w-full h-8 p-0.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <button type="button" onClick={add} className="h-8 px-3 rounded bg-blue-600 text-white font-medium">Add Slot</button>
        </div>

        {overlaps.length > 0 && (
          <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 space-y-1">
            <strong>Time Overlap Warning ({overlaps.length}):</strong>
            {overlaps.map((o, i) => (
              <div key={i}>{o.day}: &ldquo;{o.aSubject}&rdquo; overlaps &ldquo;{o.bSubject}&rdquo; by {o.overlapMinutes} min</div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-2 print:hidden">
          <button type="button" onClick={() => window.print()} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-medium">Print Timetable</button>
          <button type="button" onClick={exportCsv} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-medium">Export CSV</button>
          <button type="button" onClick={() => downloadText(JSON.stringify(slots, null, 2), 'study-timetable.json', 'application/json')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-medium">Export JSON</button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2">
          {DAYS.map((d) => {
            const list = slots.filter((s) => s.day === d).sort((a, b) => a.startTime.localeCompare(b.startTime));
            return (
              <div key={d} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 space-y-2">
                <div className="font-bold text-center border-b border-slate-100 dark:border-slate-800 pb-1">{d}</div>
                {list.length === 0 ? <div className="text-[11px] text-slate-400 text-center py-2">Free</div> : list.map((s) => (
                  <div key={s.id} className="p-2 rounded-lg border-l-4 bg-slate-50 dark:bg-slate-950 space-y-0.5" style={{borderLeftColor: s.color}}>
                    <div className="font-semibold">{s.subject}</div>
                    <div className="font-mono text-[10px] text-slate-500">{s.startTime}–{s.endTime}</div>
                    <button type="button" onClick={async () => { await dbDelete('study', s.id); setSlots((p) => p.filter((x) => x.id !== s.id)); }} className="text-[10px] text-rose-600 print:hidden">Del</button>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #707 STUDY SESSION TRACKER
// =========================================================================
interface StudySessionRec {
  id: string;
  kind: 'b8_study_session';
  subject: string;
  dateYmd: string;
  startTime: string;
  endTime: string;
  minutes: number;
  notes: string;
}

const StudySessionTrackerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sessions, setSessions] = useState<StudySessionRec[]>([]);
  const [subject, setSubject] = useState('');
  const [dateYmd, setDateYmd] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('14:00');
  const [endTime, setEndTime] = useState('15:30');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<StudySessionRec>('study').then((all) => setSessions(all.filter((x) => x.kind === 'b8_study_session').sort((a, b) => b.dateYmd.localeCompare(a.dateYmd))));
  }, []);

  const todayYmd = new Date().toISOString().slice(0, 10);
  const weekAgoYmd = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
  const todayMins = sessions.filter((s) => s.dateYmd === todayYmd).reduce((a, b) => a + b.minutes, 0);
  const weekMins = sessions.filter((s) => s.dateYmd >= weekAgoYmd).reduce((a, b) => a + b.minutes, 0);
  const bySubject = useMemo(() => {
    const map = new Map<string, number>();
    sessions.forEach((s) => map.set(s.subject, (map.get(s.subject) || 0) + s.minutes));
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [sessions]);

  const add = async () => {
    if (!subject.trim()) return;
    const minutes = calcSessionDurationMinutes(startTime, endTime);
    if (minutes <= 0) return;
    const rec: StudySessionRec = {id: uid('ss'), kind: 'b8_study_session', subject: subject.trim(), dateYmd, startTime, endTime, minutes, notes: notes.trim()};
    await dbPut('study', rec);
    setSessions((p) => [rec, ...p]);
    setSubject(''); setNotes('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Today</div><div className="text-lg font-bold">{(todayMins / 60).toFixed(1)} hrs ({todayMins}m)</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Last 7 Days</div><div className="text-lg font-bold">{(weekMins / 60).toFixed(1)} hrs</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Total Sessions</div><div className="text-lg font-bold">{sessions.length}</div></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-6 gap-2 items-end">
          <label>Subject<input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Date<input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Start<input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>End<input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Notes<input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Topic covered" className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <button type="button" onClick={add} className="h-8 px-3 rounded bg-blue-600 text-white font-medium">Log ({calcSessionDurationMinutes(startTime, endTime)}m)</button>
        </div>
        {bySubject.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2">
            {bySubject.map(([sub, mins]) => (
              <span key={sub} className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono">{sub}: <strong>{(mins / 60).toFixed(1)}h</strong></span>
            ))}
          </div>
        )}
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {sessions.map((s) => (
            <div key={s.id} className="p-3 flex justify-between items-center gap-2">
              <div><strong>{s.subject}</strong> · <span className="font-mono text-slate-500">{s.dateYmd} ({s.startTime}–{s.endTime}, {s.minutes} min)</span>{s.notes ? ` — ${s.notes}` : ''}</div>
              <button type="button" onClick={async () => { await dbDelete('study', s.id); setSessions((p) => p.filter((x) => x.id !== s.id)); }} className="text-rose-600">Del</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #708 POMODORO STUDY TIMER
// =========================================================================
interface PomodoroHistoryRec {
  id: string;
  kind: 'b8_pomodoro_history';
  phase: 'focus' | 'short' | 'long';
  minutes: number;
  subject: string;
  completedAt: string;
}

const PomodoroStudyTimerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [focusMin, setFocusMin] = useState(25);
  const [shortMin, setShortMin] = useState(5);
  const [longMin, setLongMin] = useState(15);
  const [phase, setPhase] = useState<'focus' | 'short' | 'long'>('focus');
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [subject, setSubject] = useState('General Study');
  const [completedFocusCount, setCompletedFocusCount] = useState(0);
  const [history, setHistory] = useState<PomodoroHistoryRec[]>([]);

  useEffect(() => {
    dbGetAll<PomodoroHistoryRec>('study').then((all) => setHistory(all.filter((x) => x.kind === 'b8_pomodoro_history').reverse()));
  }, []);

  const playChime = () => {
    if (!soundEnabled || typeof window === 'undefined') return;
    const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.value = 660;
    g.gain.value = 0.06;
    osc.connect(g).connect(ctx.destination);
    osc.start();
    setTimeout(() => { osc.stop(); ctx.close().catch(() => {}); }, 350);
  };

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          playChime();
          const mins = phase === 'focus' ? focusMin : phase === 'short' ? shortMin : longMin;
          const rec: PomodoroHistoryRec = {id: uid('pomo'), kind: 'b8_pomodoro_history', phase, minutes: mins, subject, completedAt: new Date().toISOString()};
          void dbPut('study', rec).then(() => setHistory((h) => [rec, ...h]));
          if (phase === 'focus') setCompletedFocusCount((c) => c + 1);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, phase, focusMin, shortMin, longMin, subject]);

  const switchPhase = (nextPhase: 'focus' | 'short' | 'long') => {
    setRunning(false);
    setPhase(nextPhase);
    setSecondsLeft((nextPhase === 'focus' ? focusMin : nextPhase === 'short' ? shortMin : longMin) * 60);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Configurable Pomodoro timer with optional Web Audio chime and separate local study session history.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-4">
          <div className="flex justify-center gap-2">
            {([['focus', `Focus (${focusMin}m)`], ['short', `Short Break (${shortMin}m)`], ['long', `Long Break (${longMin}m)`]] as const).map(([p, lbl]) => (
              <button key={p} type="button" onClick={() => switchPhase(p)} className={`px-3 py-1.5 rounded-lg font-medium border ${phase === p ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-200 dark:border-slate-700'}`}>{lbl}</button>
            ))}
          </div>
          <div className="text-5xl font-mono font-extrabold tabular-nums">
            {String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:{String(secondsLeft % 60).padStart(2, '0')}
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => setRunning((r) => !r)} className="px-5 py-2 rounded-lg bg-blue-600 text-white font-semibold">{running ? 'Pause' : 'Start'}</button>
            <button type="button" onClick={() => switchPhase(phase)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Reset</button>
          </div>
          <div className="text-slate-500 font-mono">Focus sessions completed this sitting: <strong>{completedFocusCount}</strong></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2 items-center">
          <label>Subject<input value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Focus (m)<input type="number" min={1} value={focusMin} onChange={(e) => { const v = Math.max(1, Number(e.target.value)); setFocusMin(v); if (phase === 'focus' && !running) setSecondsLeft(v * 60); }} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Short (m)<input type="number" min={1} value={shortMin} onChange={(e) => setShortMin(Math.max(1, Number(e.target.value)))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Long (m)<input type="number" min={1} value={longMin} onChange={(e) => setLongMin(Math.max(1, Number(e.target.value)))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="flex items-center gap-2 pt-4 cursor-pointer"><input type="checkbox" checked={soundEnabled} onChange={(e) => setSoundEnabled(e.target.checked)} /> End Chime</label>
        </div>
        {history.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
            <h3 className="font-bold text-sm">Study Timer History ({history.length})</h3>
            {history.slice(0, 12).map((h) => (
              <div key={h.id} className="flex justify-between font-mono text-[11px] py-1 border-b border-slate-100 dark:border-slate-800">
                <span>{h.phase.toUpperCase()} · {h.subject} ({h.minutes}m)</span>
                <span className="text-slate-400">{new Date(h.completedAt).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #709 FLASHCARD CREATOR & #710 FLASHCARD REVISION SCHEDULER (SHARED DECKS)
// =========================================================================
export interface B8FlashcardItem {
  id: string;
  question: string;
  answer: string;
  category: string;
  tags: string[];
  sm2: Sm2State;
  reviewsCount: number;
  correctCount: number;
}

export interface B8FlashcardDeck {
  id: string;
  kind: 'b8_flashcard_deck';
  title: string;
  cards: B8FlashcardItem[];
  updatedAt: number;
}

const FlashcardCreatorB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [decks, setDecks] = useState<B8FlashcardDeck[]>([]);
  const [activeId, setActiveId] = useState('');
  const [deckTitle, setDeckTitle] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [category, setCategory] = useState('General');
  const [tags, setTags] = useState('');
  const [studyOrder, setStudyOrder] = useState<B8FlashcardItem[]>([]);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    dbGetAll<B8FlashcardDeck>('study').then((all) => {
      const f = all.filter((x) => x.kind === 'b8_flashcard_deck');
      setDecks(f);
      if (f[0]) {
        setActiveId(f[0].id);
        setStudyOrder(f[0].cards);
      }
    });
  }, []);

  const activeDeck = decks.find((d) => d.id === activeId);

  const createDeck = async () => {
    if (!deckTitle.trim()) return;
    const d: B8FlashcardDeck = {id: uid('b8deck'), kind: 'b8_flashcard_deck', title: deckTitle.trim(), cards: [], updatedAt: Date.now()};
    await dbPut('study', d);
    setDecks((p) => [d, ...p]);
    setActiveId(d.id);
    setStudyOrder([]);
    setDeckTitle('');
    showToast('Flashcard deck created', 'success');
  };

  const addCard = async () => {
    if (!activeDeck || !question.trim() || !answer.trim()) return;
    const card: B8FlashcardItem = {
      id: uid('fc'),
      question: question.trim(),
      answer: answer.trim(),
      category: category.trim() || 'General',
      tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
      sm2: {repetitions: 0, intervalDays: 1, easeFactor: 2.5, nextReviewAt: Date.now()},
      reviewsCount: 0,
      correctCount: 0,
    };
    const updated: B8FlashcardDeck = {...activeDeck, cards: [...activeDeck.cards, card], updatedAt: Date.now()};
    await dbPut('study', updated);
    setDecks((p) => p.map((d) => (d.id === updated.id ? updated : d)));
    setStudyOrder(updated.cards);
    setQuestion(''); setAnswer('');
  };

  const shuffleDeck = () => {
    if (!activeDeck) return;
    setStudyOrder(csprngShuffle(activeDeck.cards));
    setIdx(0);
    setFlipped(false);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Decks saved here sync automatically with the Flashcard Revision Scheduler (#710) via IndexedDB.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <select value={activeId} onChange={(e) => { const d = decks.find((x) => x.id === e.target.value); setActiveId(e.target.value); setStudyOrder(d?.cards || []); setIdx(0); setFlipped(false); }} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            {decks.length === 0 && <option value="">No decks yet</option>}
            {decks.map((d) => <option key={d.id} value={d.id}>{d.title} ({d.cards.length} cards)</option>)}
          </select>
          <input value={deckTitle} onChange={(e) => setDeckTitle(e.target.value)} placeholder="New deck title" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <button type="button" onClick={createDeck} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-medium">Create Deck</button>
          {activeDeck && activeDeck.cards.length > 1 && (
            <button type="button" onClick={shuffleDeck} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Shuffle (CSPRNG)</button>
          )}
        </div>

        {activeDeck && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <h3 className="font-bold text-sm">Add Card to {activeDeck.title}</h3>
              <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Question / Prompt" className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} rows={2} placeholder="Answer / Explanation" className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <div className="grid grid-cols-2 gap-2">
                <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Tags (comma sep)" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <button type="button" onClick={addCard} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-medium">Add Flashcard</button>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="font-bold text-sm">Flip Study Preview</h3>
              {studyOrder.length === 0 ? <div className="text-slate-500">Add cards to preview.</div> : (
                <>
                  <button type="button" onClick={() => setFlipped((f) => !f)} className="w-full min-h-[120px] p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-1 cursor-pointer">
                    <span className="text-[10px] uppercase text-slate-400">{flipped ? 'Answer' : `Question (${idx + 1}/${studyOrder.length})`}</span>
                    <span className="text-sm font-bold">{flipped ? studyOrder[idx].answer : studyOrder[idx].question}</span>
                  </button>
                  <div className="flex justify-between">
                    <button type="button" onClick={() => { setIdx((i) => (i - 1 + studyOrder.length) % studyOrder.length); setFlipped(false); }} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">Prev</button>
                    <button type="button" onClick={() => { setIdx((i) => (i + 1) % studyOrder.length); setFlipped(false); }} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">Next</button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const FlashcardSchedulerB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [decks, setDecks] = useState<B8FlashcardDeck[]>([]);
  const [activeId, setActiveId] = useState('');
  const [intervalMult, setIntervalMult] = useState('1.3');
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    dbGetAll<B8FlashcardDeck>('study').then((all) => {
      const f = all.filter((x) => x.kind === 'b8_flashcard_deck');
      setDecks(f);
      if (f[0]) setActiveId(f[0].id);
    });
  }, []);

  const activeDeck = decks.find((d) => d.id === activeId);
  const now = Date.now();
  const dueCards = (activeDeck?.cards || []).filter((c) => c.sm2.nextReviewAt <= now);
  const currentCard = dueCards[0];

  const rate = async (quality: 1 | 3 | 4 | 5) => {
    if (!activeDeck || !currentCard) return;
    const nextSm2 = sm2NextReview(currentCard.sm2, quality, Date.now(), {easyBonus: Math.max(1.0, Number(intervalMult) || 1.3)});
    const updatedCard: B8FlashcardItem = {
      ...currentCard,
      sm2: nextSm2,
      reviewsCount: currentCard.reviewsCount + 1,
      correctCount: currentCard.correctCount + (quality >= 3 ? 1 : 0),
    };
    const updatedDeck: B8FlashcardDeck = {
      ...activeDeck,
      cards: activeDeck.cards.map((c) => (c.id === updatedCard.id ? updatedCard : c)),
      updatedAt: Date.now(),
    };
    await dbPut('study', updatedDeck);
    setDecks((p) => p.map((d) => (d.id === updatedDeck.id ? updatedDeck : d)));
    setFlipped(false);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Schedules decks from Flashcard Creator (#709) using documented SuperMemo SM-2 spacing (EF >= 1.3, 1d -> 6d -> interval * EF).">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-3 items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <select value={activeId} onChange={(e) => { setActiveId(e.target.value); setFlipped(false); }} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {decks.length === 0 && <option value="">Create a deck in #709 Flashcard Creator first</option>}
            {decks.map((d) => <option key={d.id} value={d.id}>{d.title} ({d.cards.filter((c) => c.sm2.nextReviewAt <= now).length} due / {d.cards.length})</option>)}
          </select>
          <label className="flex items-center gap-2">Easy Bonus Multiplier
            <input type="number" step="0.1" min={1} max={2.5} value={intervalMult} onChange={(e) => setIntervalMult(e.target.value)} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
        </div>

        {activeDeck ? (
          currentCard ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-4">
              <div className="font-mono text-slate-500">Due Cards Remaining: {dueCards.length} · Ease {currentCard.sm2.easeFactor}</div>
              <button type="button" onClick={() => setFlipped((f) => !f)} className="w-full min-h-[140px] p-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-base font-semibold cursor-pointer">
                {flipped ? currentCard.answer : currentCard.question}
              </button>
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" onClick={() => rate(1)} className="px-3.5 py-2 rounded-lg border border-rose-300 text-rose-700 dark:text-rose-300 font-medium">Again (1d)</button>
                <button type="button" onClick={() => rate(3)} className="px-3.5 py-2 rounded-lg border border-amber-300 text-amber-700 dark:text-amber-300 font-medium">Hard</button>
                <button type="button" onClick={() => rate(4)} className="px-3.5 py-2 rounded-lg bg-blue-600 text-white font-medium">Good</button>
                <button type="button" onClick={() => rate(5)} className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white font-medium">Easy</button>
              </div>
            </div>
          ) : (
            <div className="p-6 rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/20 text-center space-y-2">
              <div className="font-bold text-sm">All cards in &ldquo;{activeDeck.title}&rdquo; are reviewed for now!</div>
              <div className="text-slate-600 dark:text-slate-300">Total cards: {activeDeck.cards.length}</div>
            </div>
          )
        ) : null}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #711 QUIZ CREATOR & #712 QUIZ PRACTICE PLAYER (SHARED QUIZZES)
// =========================================================================
export interface B8QuizQuestion {
  id: string;
  qType: 'mcq' | 'tf' | 'short';
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

export interface B8QuizDef {
  id: string;
  kind: 'b8_quiz_def';
  title: string;
  timerMinutes: number;
  questions: B8QuizQuestion[];
  updatedAt: number;
}

export interface B8QuizAttempt {
  id: string;
  kind: 'b8_quiz_attempt';
  quizId: string;
  quizTitle: string;
  score: number;
  total: number;
  pct: number;
  dateIso: string;
}

const QuizCreatorB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [quizzes, setQuizzes] = useState<B8QuizDef[]>([]);
  const [activeId, setActiveId] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [timerMinutes, setTimerMinutes] = useState('0');
  const [qType, setQType] = useState<'mcq' | 'tf' | 'short'>('mcq');
  const [prompt, setPrompt] = useState('');
  const [options, setOptions] = useState(['', '', '', '']);
  const [correctIdx, setCorrectIdx] = useState(0);
  const [shortAns, setShortAns] = useState('');
  const [tfAns, setTfAns] = useState('True');
  const [explanation, setExplanation] = useState('');

  useEffect(() => {
    dbGetAll<B8QuizDef>('study').then((all) => {
      const f = all.filter((x) => x.kind === 'b8_quiz_def');
      setQuizzes(f);
      if (f[0]) setActiveId(f[0].id);
    });
  }, []);

  const activeQuiz = quizzes.find((q) => q.id === activeId);

  const createQuiz = async () => {
    if (!newTitle.trim()) return;
    const q: B8QuizDef = {id: uid('b8quiz'), kind: 'b8_quiz_def', title: newTitle.trim(), timerMinutes: Math.max(0, Number(timerMinutes) || 0), questions: [], updatedAt: Date.now()};
    await dbPut('study', q);
    setQuizzes((p) => [q, ...p]);
    setActiveId(q.id);
    setNewTitle('');
    showToast('Quiz created & shared with Quiz Practice Player (#712)', 'success');
  };

  const addQuestion = async () => {
    if (!activeQuiz || !prompt.trim()) return;
    let item: B8QuizQuestion;
    if (qType === 'mcq') {
      const cleanOpts = options.map((o) => o.trim()).filter(Boolean);
      if (cleanOpts.length < 2) return;
      item = {id: uid('qq'), qType, prompt: prompt.trim(), options: cleanOpts, correctAnswer: cleanOpts[correctIdx] || cleanOpts[0], explanation: explanation.trim()};
    } else if (qType === 'tf') {
      item = {id: uid('qq'), qType, prompt: prompt.trim(), options: ['True', 'False'], correctAnswer: tfAns, explanation: explanation.trim()};
    } else {
      if (!shortAns.trim()) return;
      item = {id: uid('qq'), qType, prompt: prompt.trim(), options: [], correctAnswer: shortAns.trim(), explanation: explanation.trim()};
    }
    const updated: B8QuizDef = {...activeQuiz, questions: [...activeQuiz.questions, item], updatedAt: Date.now()};
    await dbPut('study', updated);
    setQuizzes((p) => p.map((x) => (x.id === updated.id ? updated : x)));
    setPrompt(''); setOptions(['', '', '', '']); setShortAns(''); setExplanation('');
  };

  const exportActiveJson = () => {
    if (!activeQuiz) return;
    const slug = activeQuiz.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'quiz';
    downloadText(JSON.stringify(activeQuiz, null, 2), `${slug}.json`, 'application/json;charset=utf-8');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Author custom MCQ, True/False, and Short Answer quizzes locally. Saved or exported quizzes open directly in #712 Quiz Practice Player.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center">
          <select value={activeId} onChange={(e) => setActiveId(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {quizzes.length === 0 && <option value="">No custom quizzes yet</option>}
            {quizzes.map((q) => <option key={q.id} value={q.id}>{q.title} ({q.questions.length} Qs{q.timerMinutes > 0 ? `, ${q.timerMinutes}m` : ''})</option>)}
          </select>
          <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="New quiz title" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="number" min={0} value={timerMinutes} onChange={(e) => setTimerMinutes(e.target.value)} placeholder="Timer min (0=none)" className="w-32 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={createQuiz} className="h-9 px-3 rounded bg-blue-600 text-white font-medium">Create Quiz</button>
          {activeQuiz && (
            <button type="button" onClick={exportActiveJson} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 font-medium">Export JSON</button>
          )}
        </div>

        {activeQuiz && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <div className="flex gap-2">
                {([['mcq', 'Multiple Choice'], ['tf', 'True / False'], ['short', 'Short Answer']] as const).map(([k, lbl]) => (
                  <button key={k} type="button" onClick={() => setQType(k)} className={`px-3 py-1 rounded border ${qType === k ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>{lbl}</button>
                ))}
              </div>
              <span className="font-mono text-slate-500">{activeQuiz.timerMinutes > 0 ? `Optional Timer: ${activeQuiz.timerMinutes} min` : 'Untimed'}</span>
            </div>
            <input value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Question prompt" className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            {qType === 'mcq' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {options.map((o, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input type="radio" checked={correctIdx === idx} onChange={() => setCorrectIdx(idx)} />
                    <input value={o} onChange={(e) => setOptions((p) => p.map((v, i) => (i === idx ? e.target.value : v)))} placeholder={`Option ${idx + 1}`} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  </div>
                ))}
              </div>
            )}
            {qType === 'tf' && (
              <div className="flex gap-4">
                {['True', 'False'].map((v) => (
                  <label key={v} className="flex items-center gap-1.5 cursor-pointer"><input type="radio" checked={tfAns === v} onChange={() => setTfAns(v)} /> {v}</label>
                ))}
              </div>
            )}
            {qType === 'short' && (
              <input value={shortAns} onChange={(e) => setShortAns(e.target.value)} placeholder="Exact expected short answer" className="w-full h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            )}
            <input value={explanation} onChange={(e) => setExplanation(e.target.value)} placeholder="Optional answer explanation" className="w-full h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={addQuestion} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-medium">Add Question ({activeQuiz.questions.length})</button>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const QuizPlayerB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [quizzes, setQuizzes] = useState<B8QuizDef[]>([]);
  const [attempts, setAttempts] = useState<B8QuizAttempt[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [shuffleQs, setShuffleQs] = useState(true);
  const [playQuestions, setPlayQuestions] = useState<B8QuizQuestion[]>([]);
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [remainingSec, setRemainingSec] = useState<number | null>(null);
  const [expiredAutoSubmit, setExpiredAutoSubmit] = useState(false);

  useEffect(() => {
    dbGetAll<B8QuizDef | B8QuizAttempt>('study').then((all) => {
      const qs = all.filter((x): x is B8QuizDef => x.kind === 'b8_quiz_def');
      setQuizzes(qs);
      if (qs[0]) setSelectedId(qs[0].id);
      setAttempts(all.filter((x): x is B8QuizAttempt => x.kind === 'b8_quiz_attempt').reverse());
    });
  }, []);

  const activeQuiz = quizzes.find((q) => q.id === selectedId);

  const finishAttempt = React.useCallback(async (autoExpired = false) => {
    if (!activeQuiz || playQuestions.length === 0) return;
    let score = 0;
    for (const q of playQuestions) {
      const r = (responses[q.id] || '').trim().toLowerCase();
      if (r && r === q.correctAnswer.trim().toLowerCase()) score++;
    }
    const rec: B8QuizAttempt = {
      id: uid('qatt'),
      kind: 'b8_quiz_attempt',
      quizId: activeQuiz.id,
      quizTitle: activeQuiz.title,
      score,
      total: playQuestions.length,
      pct: Math.round((score / playQuestions.length) * 100),
      dateIso: new Date().toISOString(),
    };
    await dbPut('study', rec);
    setAttempts((p) => [rec, ...p]);
    setSubmitted(true);
    setExpiredAutoSubmit(autoExpired);
    if (autoExpired) showToast('Timer expired — quiz submitted automatically.', 'info');
  }, [activeQuiz, playQuestions, responses, showToast]);

  useEffect(() => {
    if (submitted || playQuestions.length === 0 || remainingSec === null || remainingSec <= 0) return;
    const id = window.setTimeout(() => setRemainingSec((s) => (s !== null ? Math.max(0, s - 1) : null)), 1000);
    return () => window.clearTimeout(id);
  }, [submitted, playQuestions.length, remainingSec]);

  useEffect(() => {
    if (!submitted && playQuestions.length > 0 && remainingSec === 0) {
      void finishAttempt(true);
    }
  }, [remainingSec, submitted, playQuestions.length, finishAttempt]);

  const startAttempt = () => {
    if (!activeQuiz || activeQuiz.questions.length === 0) return;
    setPlayQuestions(shuffleQs ? csprngShuffle(activeQuiz.questions) : activeQuiz.questions);
    setResponses({});
    setSubmitted(false);
    setExpiredAutoSubmit(false);
    setRemainingSec(activeQuiz.timerMinutes > 0 ? activeQuiz.timerMinutes * 60 : null);
  };

  const handleImportQuizJson = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const raw = JSON.parse(text) as Partial<B8QuizDef>;
      if (!raw || typeof raw.title !== 'string' || !Array.isArray(raw.questions) || raw.questions.length === 0) {
        showToast('Invalid quiz JSON: must contain title and non-empty questions array.', 'error');
        return;
      }
      const cleanQuestions: B8QuizQuestion[] = [];
      for (const q of raw.questions) {
        if (!q || typeof q.prompt !== 'string' || typeof q.correctAnswer !== 'string') {
          showToast('Invalid quiz JSON question structure.', 'error');
          return;
        }
        const qt = q.qType === 'tf' || q.qType === 'short' ? q.qType : 'mcq';
        const opts = Array.isArray(q.options) ? q.options.map(String) : qt === 'tf' ? ['True', 'False'] : [];
        if (qt === 'mcq' && opts.length < 2) {
          showToast('Invalid MCQ question: needs at least 2 options.', 'error');
          return;
        }
        cleanQuestions.push({
          id: uid('qq'),
          qType: qt,
          prompt: q.prompt.trim(),
          options: opts,
          correctAnswer: q.correctAnswer.trim(),
          explanation: typeof q.explanation === 'string' ? q.explanation.trim() : '',
        });
      }
      const imported: B8QuizDef = {
        id: uid('b8quiz'),
        kind: 'b8_quiz_def',
        title: raw.title.trim(),
        timerMinutes: typeof raw.timerMinutes === 'number' && raw.timerMinutes > 0 ? Math.round(raw.timerMinutes) : 0,
        questions: cleanQuestions,
        updatedAt: Date.now(),
      };
      await dbPut('study', imported);
      setQuizzes((p) => [imported, ...p]);
      setSelectedId(imported.id);
      showToast(`Imported quiz "${imported.title}" (${cleanQuestions.length} Qs)`, 'success');
    } catch {
      showToast('Failed to parse quiz JSON file.', 'error');
    }
  };

  const timerDisplay = remainingSec !== null
    ? `${String(Math.floor(remainingSec / 60)).padStart(2, '0')}:${String(remainingSec % 60).padStart(2, '0')}`
    : null;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Plays user-created quizzes from #711 Quiz Creator or imported JSON quiz files with CSPRNG order shuffling, optional countdown timer, and saved attempt history.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center">
          <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {quizzes.length === 0 && <option value="">Create in #711 or import JSON quiz</option>}
            {quizzes.map((q) => <option key={q.id} value={q.id}>{q.title} ({q.questions.length} Qs{q.timerMinutes > 0 ? `, ${q.timerMinutes}m` : ''})</option>)}
          </select>
          <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={shuffleQs} onChange={(e) => setShuffleQs(e.target.checked)} /> Shuffle Questions</label>
          <button type="button" onClick={startAttempt} disabled={!activeQuiz || activeQuiz.questions.length === 0} className="h-9 px-4 rounded bg-blue-600 text-white font-medium disabled:opacity-50">Start Practice</button>
          <label className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 flex items-center cursor-pointer font-medium">
            Import Quiz JSON
            <input type="file" accept=".json,application/json" className="hidden" onChange={(e) => { void handleImportQuizJson(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {timerDisplay !== null && playQuestions.length > 0 && (
            <span className={`ml-auto font-mono font-bold px-2.5 py-1 rounded ${remainingSec !== null && remainingSec <= 30 && !submitted ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-slate-100 dark:bg-slate-800'}`}>
              Timer: {timerDisplay}
            </span>
          )}
        </div>

        {expiredAutoSubmit && submitted && (
          <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 font-medium">
            Time expired — your answered questions were scored automatically.
          </div>
        )}

        {playQuestions.length > 0 && (
          <div className="space-y-3">
            {playQuestions.map((q, i) => {
              const userAns = responses[q.id] || '';
              const isCorrect = submitted && userAns.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase();
              return (
                <div key={q.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                  <div className="font-semibold">Q{i + 1}. {q.prompt}</div>
                  {q.qType === 'short' ? (
                    <input value={userAns} disabled={submitted} onChange={(e) => setResponses((p) => ({...p, [q.id]: e.target.value}))} placeholder="Your answer" className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {q.options.map((opt) => (
                        <button key={opt} type="button" disabled={submitted} onClick={() => setResponses((p) => ({...p, [q.id]: opt}))} className={`p-2 rounded border text-left ${userAns === opt ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/30 font-semibold' : 'border-slate-200 dark:border-slate-700'}`}>
                          {opt}
                        </button>
                      ))}
                    </div>
                  )}
                  {submitted && (
                    <div className={`p-2 rounded ${isCorrect ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/30 dark:text-rose-300'}`}>
                      {isCorrect ? 'Correct!' : `Incorrect — Correct Answer: ${q.correctAnswer}`}
                      {q.explanation ? ` · ${q.explanation}` : ''}
                    </div>
                  )}
                </div>
              );
            })}
            {!submitted && <button type="button" onClick={() => void finishAttempt(false)} className="px-5 py-2.5 rounded-lg bg-emerald-600 text-white font-semibold">Submit &amp; Score</button>}
          </div>
        )}

        {attempts.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <h3 className="font-bold text-sm">Recent Attempts</h3>
            {attempts.slice(0, 8).map((a) => (
              <div key={a.id} className="flex justify-between font-mono text-[11px] py-1 border-b border-slate-100 dark:border-slate-800">
                <span>{a.quizTitle}: <strong>{a.score}/{a.total} ({a.pct}%)</strong></span>
                <span className="text-slate-400">{new Date(a.dateIso).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #713 MULTIPLE CHOICE ANSWER SHEET GENERATOR
// =========================================================================
const McqAnswerSheetTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [title, setTitle] = useState('Practice Answer Sheet');
  const [qCount, setQCount] = useState(50);
  const [optCount, setOptCount] = useState<4 | 5>(4);
  const [instructions, setInstructions] = useState('Fill one bubble completely per question using dark ink or HB pencil.');
  const optLabels = optCount === 4 ? ['A', 'B', 'C', 'D'] : ['A', 'B', 'C', 'D', 'E'];

  const exportPdf = async () => {
    const doc = await PDFDocument.create();
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const regular = await doc.embedFont(StandardFonts.Helvetica);

    const perCol = 25;
    const colsPerPage = 2;
    const perPage = perCol * colsPerPage;
    const pagesNeeded = Math.max(1, Math.ceil(qCount / perPage));

    for (let p = 0; p < pagesNeeded; p++) {
      const page = doc.addPage([595, 842]);
      page.drawText(title, {x: 42, y: 792, size: 16, font: bold});
      page.drawText('Name: ____________________________   ID/Roll: ________________   Date: ____________', {x: 42, y: 768, size: 9.5, font: regular});
      page.drawText(instructions.slice(0, 95), {x: 42, y: 748, size: 8.5, font: regular, color: rgb(0.35, 0.38, 0.45)});

      for (let i = 0; i < perPage; i++) {
        const qNum = p * perPage + i + 1;
        if (qNum > qCount) break;
        const col = Math.floor(i / perCol);
        const row = i % perCol;
        const baseX = col === 0 ? 48 : 318;
        const y = 710 - row * 26;
        page.drawText(`${String(qNum).padStart(2, '0')}.`, {x: baseX, y: y - 3, size: 9.5, font: bold});
        optLabels.forEach((lbl, oIdx) => {
          const cx = baseX + 42 + oIdx * 34;
          page.drawCircle({x: cx, y, size: 8, borderColor: rgb(0.2, 0.25, 0.35), borderWidth: 1});
          page.drawText(lbl, {x: cx - 3, y: y - 3, size: 7.5, font: regular});
        });
      }
    }

    const bytes = await doc.save();
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), `answer-sheet-${qCount}q.pdf`);
    showToast('Printable bubble sheet PDF generated', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Generates blank printable bubble sheets locally (PDF export only — does not perform optical sheet scanning).">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Sheet Title<input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Question Count (10–200)<input type="number" min={10} max={200} value={qCount} onChange={(e) => setQCount(Math.max(10, Math.min(200, Number(e.target.value) || 10)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Options per Question
            <select value={optCount} onChange={(e) => setOptCount(Number(e.target.value) as 4 | 5)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value={4}>4 (A–D)</option>
              <option value={5}>5 (A–E)</option>
            </select>
          </label>
          <label className="sm:col-span-3">Instructions<input value={instructions} onChange={(e) => setInstructions(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        <button type="button" onClick={exportPdf} className="px-5 py-2.5 rounded-lg bg-blue-600 text-white font-semibold">Generate &amp; Download PDF ({qCount} Questions)</button>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold text-sm">Sheet Layout Preview (First 10 Questions)</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono">
            {Array.from({length: Math.min(10, qCount)}, (_, i) => (
              <div key={i} className="flex items-center gap-3 p-1.5 rounded bg-slate-50 dark:bg-slate-950">
                <span className="w-6 font-bold">{i + 1}.</span>
                {optLabels.map((l) => (
                  <span key={l} className="w-6 h-6 rounded-full border border-slate-400 inline-flex items-center justify-center text-[10px]">{l}</span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch08EduPartA(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b8-701': return <GradeCalculatorTool {...props} />;
    case 'b8-702': return <CgpaConversionTool {...props} direction="cgpaToPct" />;
    case 'b8-703': return <CgpaConversionTool {...props} direction="pctToCgpa" />;
    case 'b8-704': return <ExamMarksheetTool {...props} />;
    case 'b8-705': return <ExamCountdownTool {...props} />;
    case 'b8-706': return <StudyTimetableTool {...props} />;
    case 'b8-707': return <StudySessionTrackerTool {...props} />;
    case 'b8-708': return <PomodoroStudyTimerTool {...props} />;
    case 'b8-709': return <FlashcardCreatorB8Tool {...props} />;
    case 'b8-710': return <FlashcardSchedulerB8Tool {...props} />;
    case 'b8-711': return <QuizCreatorB8Tool {...props} />;
    case 'b8-712': return <QuizPlayerB8Tool {...props} />;
    case 'b8-713': return <McqAnswerSheetTool {...props} />;
    default: return null;
  }
}
