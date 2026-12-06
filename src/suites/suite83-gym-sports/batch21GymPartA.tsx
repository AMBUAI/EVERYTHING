import React, {useMemo, useState} from 'react';
import {BellPlus, Download, Plus, Trash2} from 'lucide-react';
import {createSharedReminderB14, escHtml, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice, buildHtmlDocumentBlob, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {analyseGymAttendance, calcVolumeAndOneRepMax, detectGymTimeSlotConflict} from './batch21GymEngines';

export function renderBatch21GymPartA({tool}: ToolComponentProps): React.ReactElement | null {
  const k = tool.componentKey;
  if (k === 'b21-2076') return <GymMemberRegister />;
  if (k === 'b21-2077') return <GymPlanManager />;
  if (k === 'b21-2078') return <GymRenewalTracker />;
  if (k === 'b21-2079') return <GymCheckInRegister />;
  if (k === 'b21-2080') return <GymAttendanceAnalytics />;
  if (k === 'b21-2081') return <GymTrainerProfileManager />;
  if (k === 'b21-2082') return <PersonalTrainingScheduler />;
  if (k === 'b21-2083') return <GymWorkoutProgrammeBuilder />;
  if (k === 'b21-2084') return <GymExerciseLibrary />;
  if (k === 'b21-2085') return <GymTrainingProgressTracker />;
  if (k === 'b21-2086') return <GymFitnessAssessmentRegister />;
  if (k === 'b21-2087') return <GymPtPackageManager />;
  if (k === 'b21-2088') return <GymClassScheduleManager />;
  return null;
}

function GymMemberRegister() {
  return (
    <B15PrivacyPinGate
      configKey="b21_gym_member_pin"
      label="Gym Member Registration Manager"
      notice="Protected locally with an optional privacy PIN to safeguard member contacts and emergency contact records."
    >
      <GenericCrudRegister
        store="business"
        kind="b21_gym_member"
        title="Gym Member Registration Manager"
        filenamePrefix="gym-members"
        fields={[
          {key: 'memberId', label: 'Member ID', required: true, placeholder: 'GYM-2026-0192'},
          {key: 'fullName', label: 'Full Name', required: true, placeholder: 'Siddharth Rao'},
          {key: 'contact', label: 'Phone / Email Ref', required: true, placeholder: '+91-98xxx-3321', maskDisplay: true},
          {key: 'emergencyContact', label: 'Emergency Contact', required: true, placeholder: 'Meena Rao (+91-98xxx)', maskDisplay: true},
          {key: 'joinDate', label: 'Join Date', type: 'date', defaultValue: todayYmd()},
          {key: 'category', label: 'Membership Tier', type: 'select', options: ['All Access', 'Strength & Gym Floor', 'Court & Racquet', 'Student', 'Corporate']},
          {key: 'status', label: 'Status', type: 'select', options: ['Active', 'Frozen', 'Expired', 'Cancelled']},
        ]}
        validateBeforeSave={(draft, existing) => {
          const mid = String(draft.memberId || '').trim().toUpperCase();
          if (existing.some((x) => String(x.memberId || '').trim().toUpperCase() === mid)) {
            return `Member ID "${mid}" already exists.`;
          }
          return null;
        }}
      />
    </B15PrivacyPinGate>
  );
}

function GymPlanManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_gym_plan"
      title="Gym Membership Plan Manager"
      filenamePrefix="gym-plans"
      fields={[
        {key: 'planCode', label: 'Plan Code', required: true, placeholder: 'PLAN-ANNUAL-PRO'},
        {key: 'planName', label: 'Plan Title', required: true, placeholder: 'Annual All-Access + Sauna'},
        {key: 'durationDays', label: 'Duration (Days)', type: 'number', defaultValue: 365},
        {key: 'price', label: 'Plan Fee', type: 'number', defaultValue: 480},
        {key: 'includedZones', label: 'Included Zones', required: true, placeholder: 'Weights, Cardio, Turf, Group Studios'},
        {key: 'freezeRule', label: 'Freeze / Hold Rule', placeholder: 'Up to 30 freeze days per cycle'},
      ]}
      validateBeforeSave={(draft) => (Number(draft.durationDays || 0) <= 0 ? 'Plan duration must be at least 1 day.' : null)}
    />
  );
}

function GymRenewalTracker() {
  const {showToast} = useApp();
  const [remMember, setRemMember] = useState('GYM-2026-0192');
  const [remDate, setRemDate] = useState(todayYmd());

  return (
    <GenericCrudRegister
      store="business"
      kind="b21_gym_renewal"
      title="Gym Membership Renewal Tracker"
      filenamePrefix="gym-renewals"
      headerActions={
        <div className="flex items-center gap-1.5">
          <input value={remMember} onChange={(e) => setRemMember(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs w-28" />
          <input type="date" value={remDate} onChange={(e) => setRemDate(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs" />
          <button
            type="button"
            onClick={async () => {
              await createSharedReminderB14({
                title: `Gym Membership Renewal: ${remMember}`,
                date: remDate,
                description: 'Suite 83 Membership Renewal Follow-Up',
              });
              showToast('Added renewal alert to Shared Reminder Center.', 'success');
            }}
            className="h-8 px-2.5 rounded-lg bg-slate-900 text-white dark:bg-slate-700 inline-flex items-center gap-1 text-xs"
          >
            <BellPlus className="w-3.5 h-3.5" /> Add Reminder
          </button>
        </div>
      }
      fields={[
        {key: 'memberId', label: 'Member ID', required: true, placeholder: 'GYM-2026-0192'},
        {key: 'planName', label: 'Plan', required: true, placeholder: 'Quarterly Strength'},
        {key: 'startDate', label: 'Start Date', type: 'date', defaultValue: todayYmd()},
        {key: 'expiryDate', label: 'Expiry Date', type: 'date', defaultValue: todayYmd()},
        {key: 'fee', label: 'Renewal Fee Paid', type: 'number', defaultValue: 140},
        {key: 'status', label: 'Status', type: 'select', options: ['Active', 'Expiring Soon', 'Renewed', 'Expired']},
      ]}
      validateBeforeSave={(draft) => (String(draft.expiryDate || '') < String(draft.startDate || '') ? 'Expiry date cannot precede start date.' : null)}
      extraBadges={(it) => {
        const exp = String(it.expiryDate || '') < todayYmd();
        return <span className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${exp ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}`}>{exp ? 'EXPIRED' : 'ACTIVE'}</span>;
      }}
    />
  );
}

function GymCheckInRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_gym_checkin"
      title="Gym Member Check-in Register"
      filenamePrefix="gym-checkins"
      notice="Manual & QR reference check-in log ONLY. Does NOT integrate automatically with biometric turnstiles, RFID readers, or physical door controllers."
      fields={[
        {key: 'memberId', label: 'Member ID / Pass Ref', required: true, placeholder: 'GYM-2026-0192'},
        {key: 'memberName', label: 'Member Name', required: true, placeholder: 'Siddharth Rao'},
        {key: 'date', label: 'Date', type: 'date', defaultValue: todayYmd()},
        {key: 'checkInTime', label: 'Check-In Time', type: 'time', defaultValue: '07:15'},
        {key: 'checkOutTime', label: 'Check-Out Time', type: 'time', defaultValue: '08:30'},
        {key: 'zone', label: 'Primary Zone', type: 'select', options: ['Main Gym Floor', 'Cardio Deck', 'Group Studio', 'Squash / Tennis Courts', 'Pool & Recovery']},
      ]}
    />
  );
}

function GymAttendanceAnalytics() {
  const {items} = useLocalKindStore<{id: string; kind: string; date?: string; checkInTime?: string; memberId?: string}>('business', 'b21_gym_checkin');
  const [csvPaste, setCsvPaste] = useState('');

  const combined = useMemo(() => {
    const extra: Array<{date?: string; checkInTime?: string; memberId?: string}> = [];
    for (const line of csvPaste.split(/\r?\n/)) {
      const [date, checkInTime, memberId] = line.split(',').map((s) => s.trim());
      if (date && checkInTime) extra.push({date, checkInTime, memberId});
    }
    return [...items, ...extra];
  }, [items, csvPaste]);

  const stats = useMemo(() => analyseGymAttendance(combined), [combined]);

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {[
          ['Total Logged Visits', stats.totalCheckins],
          ['Unique Active Members', stats.uniqueMembers],
          ['Active Days Tracked', stats.dailyBars.length],
        ].map(([l, v]) => (
          <div key={String(l)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-lg font-bold font-mono">{v}</div>
            <div className="text-[11px] text-slate-500">{l}</div>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="font-semibold">Check-Ins by Hour of Day</div>
        {stats.hourlyBars.length ? <MiniBarSvgChart data={stats.hourlyBars} unit="visits" /> : <p className="text-slate-500">Log check-ins in #2079 or paste CSV (`YYYY-MM-DD,HH:MM,MEM-ID`) below.</p>}
        <textarea rows={3} value={csvPaste} onChange={(e) => setCsvPaste(e.target.value)} placeholder={`Optional CSV lines: ${todayYmd()},07:15,GYM-01`} className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
      </div>
    </div>
  );
}

function GymTrainerProfileManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_gym_trainer"
      title="Gym Trainer Profile Manager"
      filenamePrefix="gym-trainers"
      fields={[
        {key: 'trainerId', label: 'Trainer ID', required: true, placeholder: 'TRN-07'},
        {key: 'trainerName', label: 'Trainer Name', required: true, placeholder: 'Vikram Singh'},
        {key: 'certifications', label: 'Certifications', required: true, placeholder: 'CSCS, Level 3 PT, Kettlebell Coach'},
        {key: 'specialities', label: 'Specialities', placeholder: 'Powerlifting, Mobility, Sprint Mechanics'},
        {key: 'availability', label: 'Shift Window', placeholder: 'Mon–Sat · 06:00–14:00'},
        {key: 'maxClients', label: 'Client Capacity Cap', type: 'number', defaultValue: 18},
      ]}
    />
  );
}

function PersonalTrainingScheduler() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_gym_pt_schedule"
      title="Personal Training Appointment Scheduler"
      filenamePrefix="pt-appointments"
      notice="Prevents booking overlapping Personal Training time slots for the same trainer on the same date."
      noticeTone="blue"
      fields={[
        {key: 'memberName', label: 'Member Name', required: true, placeholder: 'Siddharth Rao'},
        {key: 'trainerName', label: 'Trainer Name', required: true, placeholder: 'Vikram Singh'},
        {key: 'date', label: 'Session Date', type: 'date', defaultValue: todayYmd()},
        {key: 'startTime', label: 'Start Time', type: 'time', defaultValue: '07:00'},
        {key: 'endTime', label: 'End Time', type: 'time', defaultValue: '08:00'},
        {key: 'focus', label: 'Session Focus', placeholder: 'Lower body strength & squat technique'},
        {key: 'status', label: 'Status', type: 'select', options: ['Scheduled', 'Confirmed', 'Completed', 'Cancelled']},
      ]}
      validateBeforeSave={(draft, existing) => {
        if (String(draft.status) === 'Cancelled') return null;
        return detectGymTimeSlotConflict(
          'trainerName',
          {
            resourceValue: String(draft.trainerName || ''),
            date: String(draft.date || ''),
            startTime: String(draft.startTime || ''),
            endTime: String(draft.endTime || ''),
          },
          existing.filter((x) => String(x.status) !== 'Cancelled')
        );
      }}
    />
  );
}

interface WorkoutRow {
  day: string;
  exercise: string;
  sets: number;
  reps: string;
  restSec: number;
  notes: string;
}

function GymWorkoutProgrammeBuilder() {
  const {showToast} = useApp();
  const [planName, setPlanName] = useState('4-Day Upper/Lower Strength Split');
  const [memberRef, setMemberRef] = useState('Siddharth Rao (GYM-2026-0192)');
  const [rows, setRows] = useState<WorkoutRow[]>([
    {day: 'Day 1 (Upper)', exercise: 'Barbell Bench Press', sets: 4, reps: '6–8', restSec: 120, notes: 'RPE 8, controlled eccentric'},
    {day: 'Day 1 (Upper)', exercise: 'Weighted Pull-Ups', sets: 3, reps: '8–10', restSec: 90, notes: 'Full dead-hang stretch'},
    {day: 'Day 2 (Lower)', exercise: 'Back Squat', sets: 4, reps: '5–6', restSec: 150, notes: 'Add 2.5kg when 4x6 hit'},
  ]);

  const exportHtml = () => {
    const tr = rows.map((r) => `<tr><td>${escHtml(r.day)}</td><td>${escHtml(r.exercise)}</td><td>${r.sets}</td><td>${escHtml(r.reps)}</td><td>${r.restSec}s</td><td>${escHtml(r.notes)}</td></tr>`).join('');
    const html = `<h1>${escHtml(planName)}</h1><p class="muted">Athlete / Member: ${escHtml(memberRef)} · Generated ${escHtml(todayYmd())}</p><table><thead><tr><th>Day</th><th>Exercise</th><th>Sets</th><th>Reps</th><th>Rest</th><th>Progression Notes</th></tr></thead><tbody>${tr}</tbody></table>`;
    downloadBlob(buildHtmlDocumentBlob(planName, html), `workout-programme-${todayYmd()}.html`);
  };

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      planName,
      `Member: ${memberRef} · ${todayYmd()}`,
      [{heading: 'Structured Exercises', lines: rows.map((r) => `${r.day} | ${r.exercise} — ${r.sets}×${r.reps} (Rest ${r.restSec}s) · ${r.notes}`)}]
    );
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `workout-programme-${todayYmd()}.pdf`);
    showToast('Workout programme PDF exported.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1"><span className="text-[11px] text-slate-500">Programme Title</span><input value={planName} onChange={(e) => setPlanName(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="text-[11px] text-slate-500">Member / Athlete</span><input value={memberRef} onChange={(e) => setMemberRef(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        <div className="space-y-2">
          {rows.map((r, idx) => (
            <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
              <input value={r.day} onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? {...x, day: e.target.value} : x)))} placeholder="Day" className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input value={r.exercise} onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? {...x, exercise: e.target.value} : x)))} placeholder="Exercise" className="sm:col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" min={1} value={r.sets} onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? {...x, sets: Number(e.target.value || 1)} : x)))} placeholder="Sets" className="sm:col-span-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input value={r.reps} onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? {...x, reps: e.target.value} : x)))} placeholder="Reps" className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="number" min={0} value={r.restSec} onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? {...x, restSec: Number(e.target.value || 0)} : x)))} placeholder="Rest s" className="sm:col-span-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input value={r.notes} onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? {...x, notes: e.target.value} : x)))} placeholder="Progression notes" className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button type="button" onClick={() => setRows((p) => p.filter((_, i) => i !== idx))} className="sm:col-span-1 text-rose-600 justify-self-end"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button type="button" onClick={() => setRows((p) => [...p, {day: 'Day 3', exercise: '', sets: 3, reps: '10', restSec: 90, notes: ''}])} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add Exercise</button>
          <div className="flex gap-2">
            <button type="button" onClick={exportHtml} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> HTML</button>
            <button type="button" onClick={() => void exportPdf()} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> PDF Plan</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function GymExerciseLibrary() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_gym_exercises"
      title="Gym Exercise Library Manager"
      filenamePrefix="gym-exercises"
      fields={[
        {key: 'exerciseName', label: 'Exercise Name', required: true, placeholder: 'Romanian Deadlift (RDL)'},
        {key: 'muscleGroup', label: 'Primary Muscle Group', type: 'select', options: ['Chest', 'Back', 'Quads & Glutes', 'Hamstrings', 'Shoulders', 'Arms', 'Core / Conditioning']},
        {key: 'equipment', label: 'Equipment', required: true, placeholder: 'Barbell / Dumbbells'},
        {key: 'difficulty', label: 'Level', type: 'select', options: ['Beginner', 'Intermediate', 'Advanced']},
        {key: 'coachingCues', label: 'Coaching Cues & Form Notes', type: 'textarea', placeholder: 'Hinge hips back, soft knees, keep bar close to shins.'},
      ]}
    />
  );
}

function GymTrainingProgressTracker() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_gym_progress"
      title="Gym Training Progress Tracker"
      filenamePrefix="gym-training-progress"
      fields={[
        {key: 'memberRef', label: 'Member Ref', required: true, placeholder: 'GYM-2026-0192'},
        {key: 'logDate', label: 'Session Date', type: 'date', defaultValue: todayYmd()},
        {key: 'exercise', label: 'Exercise', required: true, placeholder: 'Back Squat'},
        {key: 'weightKg', label: 'Load (kg / lb)', type: 'number', defaultValue: 100},
        {key: 'reps', label: 'Reps / Set', type: 'number', defaultValue: 5},
        {key: 'sets', label: 'Sets', type: 'number', defaultValue: 4},
        {key: 'notes', label: 'Personal Best / RPE Notes', placeholder: 'Clean depth, RPE 8.5'},
      ]}
      extraBadges={(it) => {
        const res = calcVolumeAndOneRepMax(Number(it.weightKg || 0), Number(it.reps || 0), Number(it.sets || 0));
        return <span className="px-1.5 py-0.5 rounded font-mono text-[10px] bg-blue-100 text-blue-800">Vol {res.volumeLoad} · Est 1RM {res.estOneRm}</span>;
      }}
    />
  );
}

function GymFitnessAssessmentRegister() {
  return (
    <B15PrivacyPinGate
      configKey="b21_gym_assessment_pin"
      label="Gym Member Fitness Assessment Register"
      notice="Protected locally with an optional privacy PIN for member physical measurements and fitness benchmarks."
    >
      <GenericCrudRegister
        store="business"
        kind="b21_gym_assessments"
        title="Gym Member Fitness Assessment Register"
        filenamePrefix="gym-fitness-assessments"
        notice="Stores user-entered body measurements and physical performance benchmarks ONLY. Does NOT diagnose medical or cardiovascular conditions."
        fields={[
          {key: 'memberId', label: 'Member ID', required: true, placeholder: 'GYM-2026-0192'},
          {key: 'assessDate', label: 'Assessment Date', type: 'date', defaultValue: todayYmd()},
          {key: 'bodyWeightKg', label: 'Body Weight (kg)', type: 'number', defaultValue: 74.5},
          {key: 'restingHrBpm', label: 'Observed Resting HR (bpm)', type: 'number', defaultValue: 64},
          {key: 'mobilityTest', label: 'Flexibility / Mobility Notes', placeholder: 'Overhead squat pass; sit-and-reach +4cm'},
          {key: 'cardioBenchmark', label: 'Endurance Benchmark', placeholder: '2km row in 8:12'},
          {key: 'coachSummary', label: 'Trainer Goal Notes', type: 'textarea', placeholder: 'Build aerobic base + 10kg squat progression over 8 weeks'},
        ]}
      />
    </B15PrivacyPinGate>
  );
}

function GymPtPackageManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_gym_pt_packages"
      title="Gym Personal Training Package Manager"
      filenamePrefix="gym-pt-packages"
      fields={[
        {key: 'packageCode', label: 'Package Ref', required: true, placeholder: 'PT-12-2026-09'},
        {key: 'memberId', label: 'Member ID', required: true, placeholder: 'GYM-2026-0192'},
        {key: 'trainerName', label: 'Assigned Trainer', required: true, placeholder: 'Vikram Singh'},
        {key: 'totalSessions', label: 'Purchased Sessions', type: 'number', defaultValue: 12},
        {key: 'usedSessions', label: 'Completed Sessions', type: 'number', defaultValue: 4},
        {key: 'price', label: 'Package Fee', type: 'number', defaultValue: 540},
        {key: 'expiryDate', label: 'Expiry Date', type: 'date', defaultValue: todayYmd()},
      ]}
      validateBeforeSave={(draft) => {
        if (Number(draft.totalSessions || 0) <= 0) return 'Purchased sessions must be at least 1.';
        if (Number(draft.usedSessions || 0) < 0 || Number(draft.usedSessions || 0) > Number(draft.totalSessions || 0)) {
          return 'Completed sessions cannot exceed purchased sessions.';
        }
        return null;
      }}
      extraBadges={(it) => {
        const rem = Math.max(0, Number(it.totalSessions || 0) - Number(it.usedSessions || 0));
        return <span className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${rem === 0 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>{rem} sessions left</span>;
      }}
    />
  );
}

function GymClassScheduleManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_gym_classes"
      title="Gym Class Schedule Manager"
      filenamePrefix="gym-class-schedule"
      fields={[
        {key: 'classCode', label: 'Class Code', required: true, placeholder: 'CLS-HIIT-07'},
        {key: 'classTitle', label: 'Class Title', required: true, placeholder: 'Morning Kettlebell HIIT'},
        {key: 'instructor', label: 'Instructor', required: true, placeholder: 'Anjali Verma'},
        {key: 'studioZone', label: 'Studio / Zone', required: true, placeholder: 'Studio A'},
        {key: 'date', label: 'Date', type: 'date', defaultValue: todayYmd()},
        {key: 'startTime', label: 'Start Time', type: 'time', defaultValue: '07:00'},
        {key: 'maxCapacity', label: 'Max Capacity', type: 'number', defaultValue: 20},
      ]}
      validateBeforeSave={(draft) => (Number(draft.maxCapacity || 0) <= 0 ? 'Max class capacity must be at least 1.' : null)}
    />
  );
}
