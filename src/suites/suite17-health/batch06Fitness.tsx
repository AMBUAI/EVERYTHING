import React, {useEffect, useMemo, useState} from 'react';
import {AlertCircle, Pause, Play, Plus, RotateCcw, Trash2, ArrowUp, ArrowDown} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbGetById, dbPut} from '../../storage/db';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcBmi,
  calcBodyFat,
  calcDailyCalorieNeeds,
  calcHeartRateZones,
  calcIdealWeightReferences,
  calcLeanBodyMass,
  calcMacroDistribution,
  calcMetCalorieBurn,
  calcOneRepMax,
  calcProteinTarget,
  calcRunningPace,
  calcSleepScheduleConsistency,
  calcSleepSegmentsDuration,
  calcTargetHeartRate,
  calcWalkingDistance,
  formatMinutesSeconds,
  type BodyFatMethod,
  type CalorieFormula,
  type HrMaxFormula,
  type LbmFormula,
  type OneRmFormula,
  type SleepSegment,
} from './fitnessEngines';

function newUid(prefix: string): string {
  const r = new Uint32Array(1);
  crypto.getRandomValues(r);
  return `${prefix}_${Date.now()}_${r[0].toString(36)}`;
}

const WellnessDisclaimer: React.FC<{text?: string}> = ({text}) => (
  <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
    <span>
      {text ||
        'Informational fitness and general wellness tool only — not medical diagnosis, clinical prescription, or individualized health advice. Personal logs stay locally in browser IndexedDB.'}
    </span>
  </div>
);

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

// #501 BMI Calculator
const BmiCalculatorB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [unit, setUnit] = useState<'metric' | 'imperial'>('metric');
  const [weightKg, setWeightKg] = useState('72');
  const [heightCm, setHeightCm] = useState('175');
  const [weightLb, setWeightLb] = useState('158');
  const [feet, setFeet] = useState('5');
  const [inches, setInches] = useState('9');

  const kg = unit === 'metric' ? Number(weightKg) : Number(weightLb) * 0.45359237;
  const cm = unit === 'metric' ? Number(heightCm) : (Number(feet) * 12 + Number(inches)) * 2.54;
  const res = calcBmi(kg, cm);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <WellnessDisclaimer />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex gap-2">
            {(['metric', 'imperial'] as const).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setUnit(u)}
                className={`px-3 py-1.5 rounded-lg border font-medium capitalize ${
                  unit === u ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                {u === 'metric' ? 'Metric (kg / cm)' : 'Imperial (lb / ft·in)'}
              </button>
            ))}
          </div>
          {unit === 'metric' ? (
            <div className="grid grid-cols-2 gap-3">
              <label>Weight (kg)<input type="number" step="0.1" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Height (cm)<input type="number" step="0.1" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              <label>Weight (lb)<input type="number" step="0.5" value={weightLb} onChange={(e) => setWeightLb(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Feet<input type="number" value={feet} onChange={(e) => setFeet(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Inches<input type="number" value={inches} onChange={(e) => setInches(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
          )}
          {res.ok ? (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 space-y-1.5">
              <div className="text-2xl font-bold font-mono text-blue-600">{res.bmi}</div>
              <div className="font-semibold text-sm">{res.category}</div>
              <div className="text-slate-500">{res.formulaNote}</div>
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #502 Body Fat Estimator
const BodyFatEstimatorB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [method, setMethod] = useState<BodyFatMethod>('us_navy');
  const [sex, setSex] = useState<'male' | 'female'>('male');
  const [age, setAge] = useState('30');
  const [heightCm, setHeightCm] = useState('175');
  const [weightKg, setWeightKg] = useState('75');
  const [waistCm, setWaistCm] = useState('84');
  const [neckCm, setNeckCm] = useState('38');
  const [hipCm, setHipCm] = useState('96');

  const res = calcBodyFat({
    method,
    sex,
    age: Number(age),
    heightCm: Number(heightCm),
    weightKg: Number(weightKg),
    waistCm: Number(waistCm),
    neckCm: Number(neckCm),
    hipCm: Number(hipCm),
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <WellnessDisclaimer text="Anthropometric estimates (US Navy circumference or Deurenberg BMI) carry typical error margins of ±3–6%. They are not clinical body-composition scans." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label>Formula
              <select value={method} onChange={(e) => setMethod(e.target.value as BodyFatMethod)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="us_navy">US Navy Circumference</option>
                <option value="deurenberg">Deurenberg BMI Formula</option>
              </select>
            </label>
            <label>Sex
              <select value={sex} onChange={(e) => setSex(e.target.value as 'male' | 'female')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="male">Male</option>
                <option value="female">Female</option>
              </select>
            </label>
            <label>Height (cm)<input type="number" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Weight (kg)<input type="number" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            {method === 'us_navy' ? (
              <>
                <label>Waist (cm)<input type="number" step="0.5" value={waistCm} onChange={(e) => setWaistCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
                <label>Neck (cm)<input type="number" step="0.5" value={neckCm} onChange={(e) => setNeckCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
                {sex === 'female' && <label>Hip (cm)<input type="number" step="0.5" value={hipCm} onChange={(e) => setHipCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>}
              </>
            ) : (
              <label>Age (yrs)<input type="number" value={age} onChange={(e) => setAge(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            )}
          </div>
          {res.ok ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Est. Body Fat</div><div className="text-xl font-bold text-blue-600">{res.bodyFatPct}%</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Fat Mass</div><div className="text-xl font-bold">{res.fatMassKg} kg</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Lean Mass</div><div className="text-xl font-bold">{res.leanMassKg} kg</div></div>
              <div className="sm:col-span-3 font-sans text-slate-500">{res.note}</div>
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #503 Lean Body Mass Calculator
const LeanBodyMassB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [formula, setFormula] = useState<LbmFormula>('boer');
  const [sex, setSex] = useState<'male' | 'female'>('male');
  const [weightKg, setWeightKg] = useState('75');
  const [heightCm, setHeightCm] = useState('176');
  const [bodyFatPct, setBodyFatPct] = useState('18');

  const res = calcLeanBodyMass({
    formula,
    sex,
    weightKg: Number(weightKg),
    heightCm: Number(heightCm),
    bodyFatPct: Number(bodyFatPct),
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <WellnessDisclaimer />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label>Formula
              <select value={formula} onChange={(e) => setFormula(e.target.value as LbmFormula)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="boer">Boer (1984)</option>
                <option value="james">James</option>
                <option value="hume">Hume (1966)</option>
                <option value="bodyfat">From Body Fat %</option>
              </select>
            </label>
            <label>Sex
              <select value={sex} onChange={(e) => setSex(e.target.value as 'male' | 'female')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="male">Male</option>
                <option value="female">Female</option>
              </select>
            </label>
            <label>Weight (kg)<input type="number" step="0.1" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            {formula === 'bodyfat' ? (
              <label>Body Fat (%)<input type="number" step="0.5" value={bodyFatPct} onChange={(e) => setBodyFatPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            ) : (
              <label>Height (cm)<input type="number" step="0.5" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            )}
          </div>
          {res.ok ? (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
              <div className="text-slate-500 font-sans">Formula: {res.formulaUsed}</div>
              <div className="text-xl font-bold text-blue-600">{res.lbmKg} kg <span className="text-slate-500 text-sm">({(res.lbmKg * 2.20462).toFixed(1)} lb)</span></div>
              <div className="text-slate-500 font-sans">General anthropometric estimate; body frame, hydration, and muscularity vary across individuals.</div>
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #504 Ideal Weight Reference Calculator
const IdealWeightRefB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sex, setSex] = useState<'male' | 'female'>('male');
  const [heightCm, setHeightCm] = useState('175');
  const res = calcIdealWeightReferences(sex, Number(heightCm));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <WellnessDisclaimer text="Historical mathematical weight reference equations (Devine, Robinson, Miller, Hamwi) ignore muscle mass, bone density, and individual health context. Never treat these as medical targets." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label>Reference Sex
              <select value={sex} onChange={(e) => setSex(e.target.value as 'male' | 'female')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="male">Male</option>
                <option value="female">Female</option>
              </select>
            </label>
            <label>Height (cm)<input type="number" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          {res.ok ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Devine (1974)</div><div className="text-lg font-bold">{res.devineKg} kg</div><div className="text-[11px] text-slate-400">{(res.devineKg * 2.20462).toFixed(1)} lb</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Robinson (1983)</div><div className="text-lg font-bold">{res.robinsonKg} kg</div><div className="text-[11px] text-slate-400">{(res.robinsonKg * 2.20462).toFixed(1)} lb</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Miller (1983)</div><div className="text-lg font-bold">{res.millerKg} kg</div><div className="text-[11px] text-slate-400">{(res.millerKg * 2.20462).toFixed(1)} lb</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Hamwi (1964)</div><div className="text-lg font-bold">{res.hamwiKg} kg</div><div className="text-[11px] text-slate-400">{(res.hamwiKg * 2.20462).toFixed(1)} lb</div></div>
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #505 Daily Calorie Need Estimator
const DailyCalorieEstimatorB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [formula, setFormula] = useState<CalorieFormula>('mifflin');
  const [sex, setSex] = useState<'male' | 'female'>('male');
  const [age, setAge] = useState('29');
  const [heightCm, setHeightCm] = useState('175');
  const [weightKg, setWeightKg] = useState('72');
  const [activityFactor, setActivityFactor] = useState('1.55');

  const res = calcDailyCalorieNeeds({
    formula,
    sex,
    age: Number(age),
    heightCm: Number(heightCm),
    weightKg: Number(weightKg),
    activityFactor: Number(activityFactor),
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <WellnessDisclaimer text="BMR and TDEE equations estimate average resting and daily expenditure and can vary by ±10–20% individually due to genetics, NEAT, and lean body mass." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <label>Formula
              <select value={formula} onChange={(e) => setFormula(e.target.value as CalorieFormula)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="mifflin">Mifflin-St Jeor (1990)</option>
                <option value="harris">Revised Harris-Benedict (1984)</option>
              </select>
            </label>
            <label>Sex
              <select value={sex} onChange={(e) => setSex(e.target.value as 'male' | 'female')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="male">Male</option>
                <option value="female">Female</option>
              </select>
            </label>
            <label>Age (yrs)<input type="number" value={age} onChange={(e) => setAge(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Height (cm)<input type="number" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Weight (kg)<input type="number" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Activity Level
              <select value={activityFactor} onChange={(e) => setActivityFactor(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="1.2">Sedentary (1.2)</option>
                <option value="1.375">Lightly Active 1–3d/wk (1.375)</option>
                <option value="1.55">Moderately Active 3–5d/wk (1.55)</option>
                <option value="1.725">Very Active 6–7d/wk (1.725)</option>
                <option value="1.9">Extra Active / Physical Job (1.9)</option>
              </select>
            </label>
          </div>
          {res.ok ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
              <div className="p-4 rounded bg-slate-50 dark:bg-slate-950">
                <div className="text-slate-500 font-sans">Estimated Basal Metabolic Rate (BMR)</div>
                <div className="text-2xl font-bold mt-1">{res.bmr} kcal/day</div>
                <div className="text-[11px] text-slate-400 font-sans mt-1">Using {res.formulaName}</div>
              </div>
              <div className="p-4 rounded bg-blue-50 dark:bg-blue-950/30">
                <div className="text-slate-600 dark:text-slate-300 font-sans">Estimated Total Daily Expenditure (TDEE)</div>
                <div className="text-2xl font-bold text-blue-600 mt-1">{res.tdee} kcal/day</div>
                <div className="text-[11px] text-slate-500 font-sans mt-1">BMR × {activityFactor} activity factor</div>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #506 Macronutrient Distributor
const MacronutrientDistributorB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [calories, setCalories] = useState('2200');
  const [proteinPct, setProteinPct] = useState('30');
  const [carbsPct, setCarbsPct] = useState('40');
  const [fatPct, setFatPct] = useState('30');

  const res = calcMacroDistribution({
    calories: Number(calories),
    proteinPct: Number(proteinPct),
    carbsPct: Number(carbsPct),
    fatPct: Number(fatPct),
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <WellnessDisclaimer />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => { setProteinPct('30'); setCarbsPct('40'); setFatPct('30'); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Balanced 30/40/30</button>
            <button type="button" onClick={() => { setProteinPct('35'); setCarbsPct('35'); setFatPct('30'); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Higher Protein 35/35/30</button>
            <button type="button" onClick={() => { setProteinPct('25'); setCarbsPct('55'); setFatPct('20'); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Endurance 25/55/20</button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label>Calorie Target (kcal)<input type="number" value={calories} onChange={(e) => setCalories(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Protein (%)<input type="number" value={proteinPct} onChange={(e) => setProteinPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Carbs (%)<input type="number" value={carbsPct} onChange={(e) => setCarbsPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Fat (%)<input type="number" value={fatPct} onChange={(e) => setFatPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          {res.ok ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Protein (4 kcal/g)</div><div className="text-xl font-bold text-emerald-600">{res.proteinG} g</div><div className="text-slate-400">{res.proteinKcal} kcal</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Carbohydrates (4 kcal/g)</div><div className="text-xl font-bold text-blue-600">{res.carbsG} g</div><div className="text-slate-400">{res.carbsKcal} kcal</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Fat (9 kcal/g)</div><div className="text-xl font-bold text-amber-600">{res.fatG} g</div><div className="text-slate-400">{res.fatKcal} kcal</div></div>
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #507 Protein Intake Calculator
const ProteinIntakeB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [unit, setUnit] = useState<'kg' | 'lb'>('kg');
  const [weight, setWeight] = useState('72');
  const [factor, setFactor] = useState('1.6');

  const weightKg = unit === 'kg' ? Number(weight) : Number(weight) * 0.45359237;
  const res = calcProteinTarget(weightKg, Number(factor));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <WellnessDisclaimer text="Calculates arithmetic protein targets from your chosen g/kg factor. Consult a clinician/dietitian before altering intake if you have renal, hepatic, or medical dietary conditions." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label>Body Weight
              <div className="flex gap-1 mt-1">
                <input type="number" step="0.5" value={weight} onChange={(e) => setWeight(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <select value={unit} onChange={(e) => setUnit(e.target.value as 'kg' | 'lb')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="kg">kg</option><option value="lb">lb</option></select>
              </div>
            </label>
            <label>Target Multiplier (g/kg)
              <input type="number" step="0.1" value={factor} onChange={(e) => setFactor(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
            <div className="flex flex-col justify-end gap-1">
              <div className="flex flex-wrap gap-1">
                {[['0.8', 'General RDA'], ['1.2', 'Active'], ['1.6', 'Strength'], ['2.0', 'High']].map(([f, lbl]) => (
                  <button key={f} type="button" onClick={() => setFactor(f)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">{lbl} ({f})</button>
                ))}
              </div>
            </div>
          </div>
          {res.ok ? (
            <div className="p-4 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
              <div className="text-xl font-bold text-blue-600">{res.dailyGrams} g/day</div>
              <div>≈ {res.perThreeMealsGrams} g across 3 meals · Weight: {weightKg.toFixed(1)} kg × {factor} g/kg</div>
              <div className="text-slate-500 font-sans pt-1">{res.note}</div>
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #508 Water Intake Log
interface WaterRecord {
  id: string;
  kind: 'b6_water_log';
  dateYmd: string;
  drinkName: string;
  amountMl: number;
  createdAt: number;
}

const WaterIntakeLogB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [logs, setLogs] = useState<WaterRecord[]>([]);
  const [drinkName, setDrinkName] = useState('Water');
  const [amount, setAmount] = useState('250');
  const [unit, setUnit] = useState<'ml' | 'l' | 'oz'>('ml');
  const [targetMl, setTargetMl] = useState('2000');

  useEffect(() => {
    dbGetAll<WaterRecord>('health').then((all) =>
      setLogs(all.filter((x) => x.kind === 'b6_water_log').sort((a, b) => b.createdAt - a.createdAt))
    );
    dbGetById<{id: string; targetMl: number}>('health', 'b6_water_target').then((t) => {
      if (t?.targetMl) setTargetMl(String(t.targetMl));
    });
  }, []);

  const addEntry = async (customName?: string, customMl?: number) => {
    const raw = customMl ?? (unit === 'ml' ? Number(amount) : unit === 'l' ? Number(amount) * 1000 : Number(amount) * 29.5735);
    if (!Number.isFinite(raw) || raw <= 0) return;
    const item: WaterRecord = {
      id: newUid('wlog'),
      kind: 'b6_water_log',
      dateYmd: todayYmd(),
      drinkName: (customName ?? drinkName).trim() || 'Water',
      amountMl: Math.round(raw),
      createdAt: Date.now(),
    };
    await dbPut('health', item);
    setLogs((p) => [item, ...p]);
  };

  const todayTotalMl = logs.filter((l) => l.dateYmd === todayYmd()).reduce((s, l) => s + l.amountMl, 0);
  const tgt = Math.max(1, Number(targetMl) || 2000);
  const pct = Math.min(100, Math.round((todayTotalMl / tgt) * 100));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <WellnessDisclaimer text="Hydration needs vary widely with climate, body size, activity, and health status. Set your own optional daily target below." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-slate-500">Today ({todayYmd()})</div>
              <div className="text-2xl font-bold font-mono text-blue-600">{todayTotalMl} mL <span className="text-sm text-slate-500">/ {tgt} mL ({pct}%)</span></div>
            </div>
            <label className="flex items-center gap-2">Optional Daily Target (mL)
              <input
                type="number"
                value={targetMl}
                onChange={(e) => {
                  setTargetMl(e.target.value);
                  void dbPut('health', {id: 'b6_water_target', targetMl: Math.max(100, Number(e.target.value) || 2000)});
                }}
                className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </label>
          </div>
          <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-blue-600" style={{width: `${pct}%`}} /></div>
          <div className="flex flex-wrap gap-1.5">
            {[['Water 250 mL', 250], ['Bottle 500 mL', 500], ['Tea 200 mL', 200], ['Coffee 180 mL', 180]].map(([lbl, ml]) => (
              <button key={lbl} type="button" onClick={() => addEntry(String(lbl), Number(ml))} className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 font-medium">+ {lbl}</button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={drinkName} onChange={(e) => setDrinkName(e.target.value)} placeholder="Beverage" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" step="0.1" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={unit} onChange={(e) => setUnit(e.target.value as 'ml' | 'l' | 'oz')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="ml">mL</option><option value="l">L</option><option value="oz">fl oz</option>
            </select>
            <button type="button" onClick={() => addEntry()} className="h-9 px-3 rounded bg-blue-600 text-white font-medium">Log Drink</button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-60 overflow-y-auto">
            {logs.map((l) => (
              <div key={l.id} className="py-2 flex justify-between items-center">
                <span><strong>{l.drinkName}</strong> · <span className="font-mono">{l.amountMl} mL</span> · <span className="text-slate-400">{l.dateYmd} {new Date(l.createdAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}</span></span>
                <button type="button" onClick={async () => { await dbDelete('health', l.id); setLogs((p) => p.filter((x) => x.id !== l.id)); }} className="text-rose-600">Delete</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #509 Hydration Reminder Planner
const HydrationReminderPlannerB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [wakeTime, setWakeTime] = useState('07:00');
  const [sleepTime, setSleepTime] = useState('22:30');
  const [intervalMin, setIntervalMin] = useState('90');
  const [paused, setPaused] = useState(false);
  const [completedSlots, setCompletedSlots] = useState<string[]>([]);
  const [notifStatus, setNotifStatus] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  useEffect(() => {
    dbGetById<{id: string; wakeTime: string; sleepTime: string; intervalMin: string; completedSlots: string[]; paused: boolean}>('health', 'b6_hydration_plan').then((p) => {
      if (p) {
        setWakeTime(p.wakeTime);
        setSleepTime(p.sleepTime);
        setIntervalMin(p.intervalMin);
        setCompletedSlots(p.completedSlots || []);
        setPaused(Boolean(p.paused));
      }
    });
  }, []);

  const persist = (nextCompleted: string[], nextPaused = paused) => {
    void dbPut('health', {id: 'b6_hydration_plan', wakeTime, sleepTime, intervalMin, completedSlots: nextCompleted, paused: nextPaused});
  };

  const scheduleSlots = useMemo(() => {
    const [wh, wm] = wakeTime.split(':').map(Number);
    const [sh, sm] = sleepTime.split(':').map(Number);
    const start = (wh || 7) * 60 + (wm || 0);
    let end = (sh || 22) * 60 + (sm || 30);
    if (end <= start) end += 1440;
    const step = Math.max(15, Number(intervalMin) || 90);
    const list: string[] = [];
    for (let t = start; t <= end && list.length < 32; t += step) {
      const m = t % 1440;
      list.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
    }
    return list;
  }, [wakeTime, sleepTime, intervalMin]);

  const requestNotif = async () => {
    if (typeof Notification === 'undefined') {
      setNotifStatus('unsupported');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifStatus(perm);
    if (perm === 'granted') {
      new Notification('Hydration Reminder Enabled', {body: `Scheduled every ${intervalMin} min between ${wakeTime} and ${sleepTime} while app is active.`});
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <WellnessDisclaimer text="Browser notifications depend on user permission and only fire reliably while the browser tab/app remains open; background alarms require native mobile OS scheduling." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <label>Wake Time<input type="time" value={wakeTime} onChange={(e) => setWakeTime(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Wind-down Time<input type="time" value={sleepTime} onChange={(e) => setSleepTime(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Interval (min)<input type="number" min={15} step={15} value={intervalMin} onChange={(e) => setIntervalMin(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <div className="flex flex-col justify-end gap-1.5">
              <button type="button" onClick={() => { const np = !paused; setPaused(np); persist(completedSlots, np); }} className={`h-9 px-3 rounded font-medium ${paused ? 'bg-amber-600 text-white' : 'bg-emerald-600 text-white'}`}>
                {paused ? 'Reminders Paused' : 'Plan Active'}
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span>Browser Notification Permission: <strong className="font-mono">{notifStatus}</strong></span>
            <div className="flex gap-2">
              <button type="button" onClick={requestNotif} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-medium">Enable / Test Browser Notification</button>
              <button type="button" onClick={() => { setCompletedSlots([]); persist([], paused); }} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Reset Check-ins</button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
            {scheduleSlots.map((slot) => {
              const done = completedSlots.includes(slot);
              return (
                <button
                  key={slot}
                  type="button"
                  onClick={() => {
                    const next = done ? completedSlots.filter((s) => s !== slot) : [...completedSlots, slot];
                    setCompletedSlots(next);
                    persist(next);
                  }}
                  className={`p-2.5 rounded-lg border font-mono text-left flex justify-between items-center ${
                    done ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-400' : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <span>{slot}</span>
                  <span>{done ? 'Done' : 'Tap'}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #510 Step Goal Tracker
interface StepRecord {
  id: string;
  kind: 'b6_step_log';
  dateYmd: string;
  steps: number;
  target: number;
}

const StepGoalTrackerB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [stepsInput, setStepsInput] = useState('6500');
  const [target, setTarget] = useState('8000');
  const [records, setRecords] = useState<StepRecord[]>([]);

  useEffect(() => {
    dbGetAll<StepRecord>('health').then((all) =>
      setRecords(all.filter((x) => x.kind === 'b6_step_log').sort((a, b) => b.dateYmd.localeCompare(a.dateYmd)))
    );
    dbGetById<{id: string; target: number}>('health', 'b6_step_target').then((t) => {
      if (t?.target) setTarget(String(t.target));
    });
  }, []);

  const saveStep = async () => {
    const st = Math.max(0, Math.round(Number(stepsInput) || 0));
    const tg = Math.max(100, Math.round(Number(target) || 8000));
    const item: StepRecord = {id: `b6step_${dateYmd}`, kind: 'b6_step_log', dateYmd, steps: st, target: tg};
    await dbPut('health', item);
    await dbPut('health', {id: 'b6_step_target', target: tg});
    setRecords((p) => [item, ...p.filter((x) => x.id !== item.id)].sort((a, b) => b.dateYmd.localeCompare(a.dateYmd)));
  };

  const best = records.reduce((m, r) => (r.steps > m ? r.steps : m), 0);
  const weekAvg = records.length ? Math.round(records.slice(0, 7).reduce((s, r) => s + r.steps, 0) / Math.min(7, records.length)) : 0;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <WellnessDisclaimer text="Web browsers cannot automatically read background hardware step counters. Enter daily steps manually from your watch or phone health app." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <label>Date<input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Steps Completed<input type="number" value={stepsInput} onChange={(e) => setStepsInput(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Daily Target<input type="number" value={target} onChange={(e) => setTarget(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <div className="flex items-end"><button type="button" onClick={saveStep} className="w-full h-9 rounded bg-blue-600 text-white font-medium">Save Day</button></div>
          </div>
          <div className="grid grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Recent 7-Day Avg</div><div className="text-lg font-bold">{weekAvg.toLocaleString()}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Personal Best</div><div className="text-lg font-bold text-emerald-600">{best.toLocaleString()}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Days Logged</div><div className="text-lg font-bold">{records.length}</div></div>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {records.map((r) => {
              const pct = Math.min(100, Math.round((r.steps / Math.max(1, r.target)) * 100));
              return (
                <div key={r.id} className="py-2 space-y-1">
                  <div className="flex justify-between font-mono">
                    <span><strong>{r.dateYmd}</strong> · {r.steps.toLocaleString()} / {r.target.toLocaleString()} ({pct}%)</span>
                    <button type="button" onClick={async () => { await dbDelete('health', r.id); setRecords((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600 font-sans">Delete</button>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className={`h-full ${pct >= 100 ? 'bg-emerald-500' : 'bg-blue-600'}`} style={{width: `${pct}%`}} /></div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #511 Walking Distance Calculator
const WalkingDistanceB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [steps, setSteps] = useState('8000');
  const [strideUnit, setStrideUnit] = useState<'cm' | 'in'>('cm');
  const [strideVal, setStrideVal] = useState('74');

  const strideMeters = strideUnit === 'cm' ? Number(strideVal) / 100 : Number(strideVal) * 0.0254;
  const res = calcWalkingDistance(Number(steps), strideMeters);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label>Step Count<input type="number" value={steps} onChange={(e) => setSteps(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Stride Length
              <input type="number" step="0.5" value={strideVal} onChange={(e) => setStrideVal(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
            <label>Stride Unit
              <select value={strideUnit} onChange={(e) => setStrideUnit(e.target.value as 'cm' | 'in')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="cm">Centimeters (cm)</option>
                <option value="in">Inches (in)</option>
              </select>
            </label>
          </div>
          {res.ok ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Kilometers</div><div className="text-xl font-bold text-blue-600">{res.kilometers} km</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Miles</div><div className="text-xl font-bold">{res.miles} mi</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Meters</div><div className="text-xl font-bold">{res.meters} m</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Feet</div><div className="text-xl font-bold">{res.feet} ft</div></div>
              <div className="col-span-full font-sans text-slate-500">Assumption: uniform stride of {strideMeters.toFixed(3)} m/step ({steps} × {strideMeters.toFixed(3)} m).</div>
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #512 Running Pace Calculator
const RunningPaceB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dist, setDist] = useState('5');
  const [distUnit, setDistUnit] = useState<'km' | 'mi'>('km');
  const [hrs, setHrs] = useState('0');
  const [mins, setMins] = useState('25');
  const [secs, setSecs] = useState('0');

  const distKm = distUnit === 'km' ? Number(dist) : Number(dist) * 1.609344;
  const totalSec = Number(hrs) * 3600 + Number(mins) * 60 + Number(secs);
  const res = calcRunningPace(distKm, totalSec);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <label>Distance<input type="number" step="0.1" value={dist} onChange={(e) => setDist(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Unit
              <select value={distUnit} onChange={(e) => setDistUnit(e.target.value as 'km' | 'mi')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="km">km</option><option value="mi">miles</option>
              </select>
            </label>
            <label>Hours<input type="number" min={0} value={hrs} onChange={(e) => setHrs(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Minutes<input type="number" min={0} max={59} value={mins} onChange={(e) => setMins(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Seconds<input type="number" min={0} max={59} value={secs} onChange={(e) => setSecs(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          {res.ok ? (
            <div className="space-y-3 font-mono">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Pace (km)</div><div className="text-lg font-bold text-blue-600">{res.paceMinPerKm}</div></div>
                <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Pace (mi)</div><div className="text-lg font-bold">{res.paceMinPerMi}</div></div>
                <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Speed</div><div className="text-lg font-bold">{res.speedKmh} km/h</div></div>
                <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Speed (mph)</div><div className="text-lg font-bold">{res.speedMph} mph</div></div>
              </div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">
                <div className="font-sans font-semibold mb-1.5">Constant-Pace Finish Estimates (Mathematical Projection)</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {res.predictions.map((p) => (
                    <div key={p.label} className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="text-slate-500 font-sans">{p.label}</div>
                      <div className="font-bold">{p.predictedTime}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #513 Calorie Burn Estimator
const MET_PRESETS: Array<{label: string; met: number}> = [
  {label: 'Walking (moderate, 5 km/h)', met: 3.5},
  {label: 'Brisk Walking (6.4 km/h)', met: 5.0},
  {label: 'Cycling (moderate leisure)', met: 6.8},
  {label: 'Running (8 km/h)', met: 8.3},
  {label: 'Running (11 km/h)', met: 11.0},
  {label: 'Swimming (laps, moderate)', met: 5.8},
  {label: 'Strength Training (vigorous)', met: 6.0},
  {label: 'Yoga / Mobility', met: 2.5},
];

const CalorieBurnEstimatorB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [met, setMet] = useState('6.8');
  const [weightKg, setWeightKg] = useState('72');
  const [minutes, setMinutes] = useState('45');

  const res = calcMetCalorieBurn(Number(met), Number(weightKg), Number(minutes));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <WellnessDisclaimer text="Uses Compendium MET formula: (MET × 3.5 × weight_kg / 200) × minutes. Actual burn varies significantly with effort, fitness level, terrain, and resting metabolism." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <label className="sm:col-span-2">Activity Preset
              <select onChange={(e) => setMet(e.target.value)} value={met} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {MET_PRESETS.map((p) => <option key={p.label} value={String(p.met)}>{p.label} ({p.met} MET)</option>)}
              </select>
            </label>
            <label>Custom MET<input type="number" step="0.1" value={met} onChange={(e) => setMet(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Duration (min)<input type="number" value={minutes} onChange={(e) => setMinutes(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Weight (kg)<input type="number" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          {res.ok ? (
            <div className="grid grid-cols-2 gap-3 font-mono">
              <div className="p-4 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Estimated Session Burn</div><div className="text-2xl font-bold text-blue-600">{res.kcal} kcal</div></div>
              <div className="p-4 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Hourly Rate</div><div className="text-2xl font-bold">{res.kcalPerHour} kcal/hr</div></div>
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #514 Workout Planner & #515 Workout Logbook Shared Types
export interface WorkoutPlanTemplate {
  id: string;
  kind: 'b6_workout_plan';
  title: string;
  dayLabel: string;
  exercises: Array<{name: string; sets: number; reps: string; restSec: number}>;
  updatedAt: number;
}

export interface WorkoutSessionLog {
  id: string;
  kind: 'b6_workout_log';
  dateYmd: string;
  title: string;
  durationMin: number;
  notes: string;
  entries: Array<{exercise: string; sets: number; reps: number; weightKg: number}>;
  createdAt: number;
}

const WorkoutPlannerB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [plans, setPlans] = useState<WorkoutPlanTemplate[]>([]);
  const [title, setTitle] = useState('Upper Body Strength');
  const [dayLabel, setDayLabel] = useState('Monday');
  const [exName, setExName] = useState('Barbell Bench Press');
  const [exSets, setExSets] = useState('4');
  const [exReps, setExReps] = useState('8');
  const [exRest, setExRest] = useState('90');
  const [draftExercises, setDraftExercises] = useState<WorkoutPlanTemplate['exercises']>([
    {name: 'Barbell Bench Press', sets: 4, reps: '8', restSec: 90},
    {name: 'Seated Cable Row', sets: 3, reps: '10', restSec: 75},
  ]);

  useEffect(() => {
    dbGetAll<WorkoutPlanTemplate>('health').then((all) =>
      setPlans(all.filter((x) => x.kind === 'b6_workout_plan').sort((a, b) => b.updatedAt - a.updatedAt))
    );
  }, []);

  const addExerciseToDraft = () => {
    if (!exName.trim()) return;
    setDraftExercises((p) => [...p, {name: exName.trim(), sets: Math.max(1, Number(exSets) || 3), reps: exReps.trim() || '10', restSec: Math.max(0, Number(exRest) || 60)}]);
    setExName('');
  };

  const savePlan = async () => {
    if (!title.trim() || draftExercises.length === 0) return;
    const item: WorkoutPlanTemplate = {
      id: newUid('wplan'),
      kind: 'b6_workout_plan',
      title: title.trim(),
      dayLabel: dayLabel.trim() || 'Day 1',
      exercises: draftExercises,
      updatedAt: Date.now(),
    };
    await dbPut('health', item);
    setPlans((p) => [item, ...p]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">Create Workout Template</h3>
            {onOpenTool && (
              <button type="button" onClick={() => onOpenTool('b6-515-workout-logbook')} className="text-blue-600 hover:underline font-medium">
                Open Workout Logbook →
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Plan Name (e.g. Push Day)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={dayLabel} onChange={(e) => setDayLabel(e.target.value)} placeholder="Schedule Day (e.g. Monday / Day A)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <input value={exName} onChange={(e) => setExName(e.target.value)} placeholder="Exercise" className="col-span-2 sm:col-span-2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" min={1} value={exSets} onChange={(e) => setExSets(e.target.value)} placeholder="Sets" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={exReps} onChange={(e) => setExReps(e.target.value)} placeholder="Reps" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <div className="flex gap-1">
              <input type="number" min={0} value={exRest} onChange={(e) => setExRest(e.target.value)} placeholder="Rest s" className="w-20 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="button" onClick={addExerciseToDraft} className="flex-1 h-9 px-2 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium">+</button>
            </div>
          </div>
          <div className="space-y-1">
            {draftExercises.map((ex, i) => (
              <div key={`${ex.name}-${i}`} className="p-2 rounded bg-slate-50 dark:bg-slate-950 flex justify-between items-center font-mono">
                <span><strong>{ex.name}</strong> — {ex.sets} × {ex.reps} · Rest {ex.restSec}s</span>
                <button type="button" onClick={() => setDraftExercises((p) => p.filter((_, idx) => idx !== i))} className="text-rose-600 font-sans">Remove</button>
              </div>
            ))}
          </div>
          <button type="button" onClick={savePlan} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Save Workout Plan</button>
        </div>

        <div className="space-y-2">
          <h3 className="font-bold text-sm">Saved Templates ({plans.length})</h3>
          {plans.map((pl) => (
            <div key={pl.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex justify-between items-center">
                <div><strong className="text-sm">{pl.title}</strong> <span className="text-slate-500">· {pl.dayLabel}</span></div>
                <button type="button" onClick={async () => { await dbDelete('health', pl.id); setPlans((p) => p.filter((x) => x.id !== pl.id)); }} className="text-rose-600">Delete</button>
              </div>
              <div className="font-mono text-[11px] space-y-0.5 text-slate-600 dark:text-slate-300">
                {pl.exercises.map((e, idx) => <div key={idx}>{idx + 1}. {e.name}: {e.sets} sets × {e.reps} reps (rest {e.restSec}s)</div>)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #515 Workout Logbook
const WorkoutLogbookB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [plans, setPlans] = useState<WorkoutPlanTemplate[]>([]);
  const [logs, setLogs] = useState<WorkoutSessionLog[]>([]);
  const [title, setTitle] = useState('Strength Session');
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [durationMin, setDurationMin] = useState('45');
  const [notes, setNotes] = useState('');
  const [entries, setEntries] = useState<WorkoutSessionLog['entries']>([{exercise: 'Squat', sets: 3, reps: 8, weightKg: 80}]);

  useEffect(() => {
    dbGetAll<WorkoutPlanTemplate | WorkoutSessionLog>('health').then((all) => {
      setPlans(all.filter((x): x is WorkoutPlanTemplate => x.kind === 'b6_workout_plan'));
      setLogs(all.filter((x): x is WorkoutSessionLog => x.kind === 'b6_workout_log').sort((a, b) => b.createdAt - a.createdAt));
    });
  }, []);

  const loadPlan = (planId: string) => {
    const p = plans.find((x) => x.id === planId);
    if (!p) return;
    setTitle(p.title);
    setEntries(p.exercises.map((e) => ({exercise: e.name, sets: e.sets, reps: parseInt(e.reps, 10) || 10, weightKg: 0})));
  };

  const saveSession = async () => {
    if (!title.trim() || entries.length === 0) return;
    const log: WorkoutSessionLog = {
      id: newUid('wlog'),
      kind: 'b6_workout_log',
      dateYmd,
      title: title.trim(),
      durationMin: Math.max(1, Number(durationMin) || 30),
      notes: notes.trim(),
      entries,
      createdAt: Date.now(),
    };
    await dbPut('health', log);
    setLogs((p) => [log, ...p]);
    setNotes('');
  };

  const totalVolumeKg = (s: WorkoutSessionLog) => s.entries.reduce((acc, e) => acc + e.sets * e.reps * e.weightKg, 0);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          {plans.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">Import from Workout Planner (#514):</span>
              <select onChange={(e) => loadPlan(e.target.value)} defaultValue="" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="" disabled>Select saved plan...</option>
                {plans.map((p) => <option key={p.id} value={p.id}>{p.title} ({p.dayLabel})</option>)}
              </select>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Session title" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="number" value={durationMin} onChange={(e) => setDurationMin(e.target.value)} placeholder="Duration min" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div className="space-y-2">
            {entries.map((row, idx) => (
              <div key={idx} className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-center">
                <input value={row.exercise} onChange={(e) => setEntries((p) => p.map((x, i) => (i === idx ? {...x, exercise: e.target.value} : x)))} placeholder="Exercise" className="col-span-2 sm:col-span-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" value={row.sets} onChange={(e) => setEntries((p) => p.map((x, i) => (i === idx ? {...x, sets: Number(e.target.value)} : x)))} placeholder="Sets" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" value={row.reps} onChange={(e) => setEntries((p) => p.map((x, i) => (i === idx ? {...x, reps: Number(e.target.value)} : x)))} placeholder="Reps" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" step="0.5" value={row.weightKg} onChange={(e) => setEntries((p) => p.map((x, i) => (i === idx ? {...x, weightKg: Number(e.target.value)} : x)))} placeholder="kg" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <button type="button" onClick={() => setEntries((p) => p.filter((_, i) => i !== idx))} className="text-rose-600 text-left">Remove</button>
              </div>
            ))}
            <button type="button" onClick={() => setEntries((p) => [...p, {exercise: '', sets: 3, reps: 10, weightKg: 0}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Exercise Row</button>
          </div>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Session notes (optional)" className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={saveSession} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Log Workout Session</button>
        </div>

        <div className="space-y-2">
          <h3 className="font-bold text-sm">Logged Sessions ({logs.length})</h3>
          {logs.map((l) => (
            <div key={l.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
              <div className="flex justify-between items-center">
                <div><strong>{l.title}</strong> · <span className="font-mono text-slate-500">{l.dateYmd} · {l.durationMin} min · Volume {totalVolumeKg(l).toLocaleString()} kg</span></div>
                <button type="button" onClick={async () => { await dbDelete('health', l.id); setLogs((p) => p.filter((x) => x.id !== l.id)); }} className="text-rose-600">Delete</button>
              </div>
              <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                {l.entries.map((e, i) => <span key={i} className="mr-3">{e.exercise} ({e.sets}×{e.reps}@{e.weightKg}kg)</span>)}
              </div>
              {l.notes && <div className="text-slate-500">{l.notes}</div>}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #516 Rep Max Estimator
const RepMaxEstimatorB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [weight, setWeight] = useState('80');
  const [reps, setReps] = useState('5');
  const [unit, setUnit] = useState<'kg' | 'lb'>('kg');
  const [formula, setFormula] = useState<OneRmFormula>('epley');
  const res = calcOneRepMax(Number(weight), Number(reps), formula);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <WellnessDisclaimer text="Mathematical estimate only — not a recommendation to test an unassisted 1-rep max lift." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label>Load Lifted<input type="number" step="0.5" value={weight} onChange={(e) => setWeight(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Unit
              <select value={unit} onChange={(e) => setUnit(e.target.value as 'kg' | 'lb')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="kg">kg</option><option value="lb">lb</option></select>
            </label>
            <label>Reps Completed (1–30)<input type="number" min={1} max={30} value={reps} onChange={(e) => setReps(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Formula
              <select value={formula} onChange={(e) => setFormula(e.target.value as OneRmFormula)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="epley">Epley</option><option value="brzycki">Brzycki</option><option value="lombardi">Lombardi</option><option value="oconner">O’Conner</option>
              </select>
            </label>
          </div>
          {res.ok ? (
            <>
              <div className="p-4 rounded bg-slate-50 dark:bg-slate-950 font-mono">Estimated 1RM ({formula}): <strong className="text-xl text-blue-600">{res.oneRm} {unit}</strong></div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 font-mono">
                {res.table.map((row) => (
                  <div key={row.reps} className="p-2 rounded border border-slate-200 dark:border-slate-800 text-center">
                    <div className="text-slate-500">{row.reps}RM ({row.pct}%)</div>
                    <div className="font-bold">{row.load} {unit}</div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #517 Exercise Rest Timer
const ExerciseRestTimerB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [presetSec, setPresetSec] = useState(90);
  const [leftSec, setLeftSec] = useState(90);
  const [running, setRunning] = useState(false);
  const [setNum, setSetNum] = useState(1);

  const ding = () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate([150, 80, 150]);
      const ctx = new AudioContext();
      const o = ctx.createOscillator();
      o.frequency.value = 880;
      o.connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.2);
      o.onended = () => ctx.close();
    } catch {}
  };

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setLeftSec((s) => {
        if (s <= 1) {
          setRunning(false);
          ding();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  const pick = (s: number) => {
    setRunning(false);
    setPresetSec(s);
    setLeftSec(s);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-4 text-xs">
        <div className="text-slate-500">Current Set: <strong className="font-mono text-sm text-slate-900 dark:text-white">Set {setNum}</strong></div>
        <div className="font-mono text-5xl font-bold tabular-nums text-blue-600">{formatMinutesSeconds(leftSec)}</div>
        <div className="flex flex-wrap justify-center gap-2">
          {[30, 60, 90, 120, 180].map((s) => (
            <button key={s} type="button" onClick={() => pick(s)} className={`px-3 py-1.5 rounded-lg border font-mono ${presetSec === s ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>{s}s</button>
          ))}
        </div>
        <div className="flex justify-center gap-2">
          <button type="button" onClick={() => setRunning((r) => !r)} className="px-5 py-2.5 rounded-xl bg-blue-600 text-white font-semibold flex items-center gap-2">
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />} {running ? 'Pause' : 'Start Rest'}
          </button>
          <button type="button" onClick={() => { setRunning(false); setLeftSec(presetSec); }} className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 flex items-center gap-1.5">
            <RotateCcw className="w-4 h-4" /> Reset
          </button>
          <button type="button" onClick={() => { setSetNum((n) => n + 1); setRunning(false); setLeftSec(presetSec); }} className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white font-semibold">
            Next Set (+1)
          </button>
        </div>
      </div>
    </ToolShell>
  );
};

// #518 Heart Rate Zone Reference
const HeartRateZoneRefB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [age, setAge] = useState('30');
  const [formula, setFormula] = useState<HrMaxFormula>('tanaka');
  const [restingHr, setRestingHr] = useState('');

  const rhr = restingHr.trim() ? Number(restingHr) : undefined;
  const res = calcHeartRateZones(Number(age), formula, rhr);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <WellnessDisclaimer text="Age-predicted heart rate zones are general estimates — individual HRmax, cardiac conditions, and medications (such as beta-blockers) substantially shift safe heart rate responses." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label>Age (yrs)<input type="number" value={age} onChange={(e) => setAge(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>HRmax Formula
              <select value={formula} onChange={(e) => setFormula(e.target.value as HrMaxFormula)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="tanaka">Tanaka (208 − 0.7×age)</option>
                <option value="fox">Fox (220 − age)</option>
                <option value="gulati">Gulati (206 − 0.88×age)</option>
              </select>
            </label>
            <label>Optional Resting HR (bpm for Karvonen)<input type="number" value={restingHr} onChange={(e) => setRestingHr(e.target.value)} placeholder="Leave blank for %HRmax" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          {res.ok ? (
            <div className="space-y-2">
              <div className="font-mono">Est. HRmax: <strong>{res.hrMax} bpm</strong> · Method: <strong>{res.methodUsed}</strong></div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                {res.zones.map((z) => (
                  <div key={z.zone} className="p-3 flex justify-between items-center font-mono">
                    <span><strong>{z.zone}</strong> · <span className="font-sans">{z.label}</span> ({z.pctRange})</span>
                    <strong className="text-blue-600">{z.minBpm} – {z.maxBpm} bpm</strong>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #519 Target Heart Rate Calculator
const TargetHeartRateB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [hrMax, setHrMax] = useState('187');
  const [restingHr, setRestingHr] = useState('60');
  const [minPct, setMinPct] = useState('65');
  const [maxPct, setMaxPct] = useState('80');
  const [useKarvonen, setUseKarvonen] = useState(true);

  const res = calcTargetHeartRate({
    hrMax: Number(hrMax),
    minPct: Number(minPct),
    maxPct: Number(maxPct),
    restingHr: Number(restingHr),
    useKarvonen,
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <WellnessDisclaimer text="Medications and cardiovascular conditions alter heart rate limits; never override physician guidance with formula outputs." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label>HRmax (bpm)<input type="number" value={hrMax} onChange={(e) => setHrMax(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Resting HR (bpm)<input type="number" value={restingHr} onChange={(e) => setRestingHr(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Lower %<input type="number" value={minPct} onChange={(e) => setMinPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Upper %<input type="number" value={maxPct} onChange={(e) => setMaxPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={useKarvonen} onChange={(e) => setUseKarvonen(e.target.checked)} />
            Use Karvonen Heart Rate Reserve (accounts for Resting HR)
          </label>
          {res.ok ? (
            <div className="p-4 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
              <div className="text-2xl font-bold text-blue-600">{res.minBpm} – {res.maxBpm} bpm</div>
              <div className="text-slate-500 font-sans">{res.formulaNote}</div>
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #520 Flexibility Session Planner
interface FlexRoutine {
  id: string;
  kind: 'b6_flex_routine';
  title: string;
  stretches: Array<{name: string; seconds: number; note: string}>;
  updatedAt: number;
}

const FlexibilityPlannerB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [routines, setRoutines] = useState<FlexRoutine[]>([]);
  const [title, setTitle] = useState('Morning Mobility');
  const [stretches, setStretches] = useState<FlexRoutine['stretches']>([
    {name: 'Cat-Cow Spine Flow', seconds: 45, note: 'Slow breathing'},
    {name: 'Hip Flexor Stretch (L/R)', seconds: 60, note: '30s per side'},
  ]);
  const [sName, setSName] = useState('');
  const [sSec, setSSec] = useState('30');
  const [sNote, setSNote] = useState('');

  useEffect(() => {
    dbGetAll<FlexRoutine>('health').then((all) =>
      setRoutines(all.filter((x) => x.kind === 'b6_flex_routine').sort((a, b) => b.updatedAt - a.updatedAt))
    );
  }, []);

  const move = (idx: number, dir: -1 | 1) => {
    const nxt = idx + dir;
    if (nxt < 0 || nxt >= stretches.length) return;
    const copy = [...stretches];
    const tmp = copy[idx];
    copy[idx] = copy[nxt];
    copy[nxt] = tmp;
    setStretches(copy);
  };

  const totalMin = Math.round(stretches.reduce((s, x) => s + x.seconds, 0) / 60);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <WellnessDisclaimer text="This planner organizes personal stretching sequences only; it does not evaluate injuries or prescribe clinical rehabilitation." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex justify-between items-center">
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" />
            <span className="font-mono text-slate-500">Total ~{totalMin} min ({stretches.length} stretches)</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={sName} onChange={(e) => setSName(e.target.value)} placeholder="Stretch name" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" min={5} value={sSec} onChange={(e) => setSSec(e.target.value)} placeholder="Seconds" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={sNote} onChange={(e) => setSNote(e.target.value)} placeholder="Cue / note" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={() => { if (!sName.trim()) return; setStretches((p) => [...p, {name: sName.trim(), seconds: Math.max(5, Number(sSec) || 30), note: sNote.trim()}]); setSName(''); setSNote(''); }} className="h-9 px-3 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium">+ Add Stretch</button>
          </div>
          <div className="space-y-1">
            {stretches.map((st, idx) => (
              <div key={idx} className="p-2 rounded bg-slate-50 dark:bg-slate-950 flex justify-between items-center gap-2">
                <span><strong>{idx + 1}. {st.name}</strong> · <span className="font-mono">{st.seconds}s</span> {st.note ? `· ${st.note}` : ''}</span>
                <div className="flex gap-1">
                  <button type="button" onClick={() => move(idx, -1)} className="p-1 rounded border border-slate-300 dark:border-slate-700"><ArrowUp className="w-3 h-3" /></button>
                  <button type="button" onClick={() => move(idx, 1)} className="p-1 rounded border border-slate-300 dark:border-slate-700"><ArrowDown className="w-3 h-3" /></button>
                  <button type="button" onClick={() => setStretches((p) => p.filter((_, i) => i !== idx))} className="p-1 text-rose-600"><Trash2 className="w-3 h-3" /></button>
                </div>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={async () => {
              if (!title.trim() || stretches.length === 0) return;
              const it: FlexRoutine = {id: newUid('flex'), kind: 'b6_flex_routine', title: title.trim(), stretches, updatedAt: Date.now()};
              await dbPut('health', it);
              setRoutines((p) => [it, ...p]);
            }}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold"
          >
            Save Routine Locally
          </button>
        </div>

        <div className="space-y-2">
          {routines.map((r) => (
            <div key={r.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex justify-between items-center">
              <span><strong>{r.title}</strong> · {r.stretches.length} stretches ({Math.round(r.stretches.reduce((s, x) => s + x.seconds, 0) / 60)} min)</span>
              <button type="button" onClick={async () => { await dbDelete('health', r.id); setRoutines((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #521 Exercise Repetition Counter
const RepCounterB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [exercise, setExercise] = useState('Push-Ups');
  const [targetReps, setTargetReps] = useState('12');
  const [currentReps, setCurrentReps] = useState(0);
  const [history, setHistory] = useState<number[]>([]);
  const [savedMsg, setSavedMsg] = useState('');

  const finishSet = () => {
    if (currentReps <= 0) return;
    setHistory((p) => [...p, currentReps]);
    setCurrentReps(0);
  };

  const saveToLogbook = async () => {
    const setsList = history.length > 0 ? history : currentReps > 0 ? [currentReps] : [];
    if (setsList.length === 0) return;
    const avgReps = Math.round(setsList.reduce((s, v) => s + v, 0) / setsList.length);
    const log: WorkoutSessionLog = {
      id: newUid('wlog'),
      kind: 'b6_workout_log',
      dateYmd: todayYmd(),
      title: `${exercise || 'Repetition'} Session`,
      durationMin: Math.max(5, setsList.length * 3),
      notes: `Logged from Rep Counter (${setsList.join(', ')} reps)`,
      entries: [{exercise: exercise || 'Exercise', sets: setsList.length, reps: avgReps, weightKg: 0}],
      createdAt: Date.now(),
    };
    await dbPut('health', log);
    setSavedMsg(`Saved ${setsList.length} sets (${setsList.reduce((s, v) => s + v, 0)} total reps) to Workout Logbook (#515).`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <WellnessDisclaimer text="Manual tap-based rep counter — does not use camera pose detection or motion sensors to auto-count reps." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 text-center">
          <div className="grid grid-cols-2 gap-3 text-left">
            <label>Exercise Name<input value={exercise} onChange={(e) => setExercise(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Target Reps / Set<input type="number" min={1} value={targetReps} onChange={(e) => setTargetReps(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="font-mono text-6xl font-bold text-blue-600">{currentReps}</div>
          <div className="text-slate-500">Target: {targetReps} reps · Completed Sets: {history.length}</div>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => setCurrentReps((c) => c + 1)} className="px-6 py-3 rounded-xl bg-emerald-600 text-white font-bold text-sm flex items-center gap-1"><Plus className="w-4 h-4" /> +1 Rep</button>
            <button type="button" onClick={() => setCurrentReps((c) => Math.max(0, c - 1))} className="px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold">-1 Undo</button>
            <button type="button" onClick={finishSet} className="px-4 py-3 rounded-xl bg-blue-600 text-white font-semibold">Complete Set</button>
            <button type="button" onClick={() => { setCurrentReps(0); setHistory([]); setSavedMsg(''); }} className="px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700">Reset All</button>
          </div>
          {history.length > 0 && (
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono flex flex-wrap items-center justify-between gap-2">
              <span>Sets: {history.map((r, i) => `S${i + 1}:${r}`).join(' · ')} (Total: {history.reduce((a, b) => a + b, 0)})</span>
              <button type="button" onClick={saveToLogbook} className="px-3 py-1 rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-sans font-semibold">Save to Workout Logbook</button>
            </div>
          )}
          {savedMsg && <div className="text-emerald-600 font-medium">{savedMsg}</div>}
        </div>
      </div>
    </ToolShell>
  );
};

// #522 Fitness Progress Photograph Log
interface ProgressPhotoRecord {
  id: string;
  kind: 'b6_progress_photo';
  dateYmd: string;
  note: string;
  dataUrl: string;
  createdAt: number;
}

const ProgressPhotoLogB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [photos, setPhotos] = useState<ProgressPhotoRecord[]>([]);
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [note, setNote] = useState('');
  const [compareA, setCompareA] = useState('');
  const [compareB, setCompareB] = useState('');

  useEffect(() => {
    dbGetAll<ProgressPhotoRecord>('health').then((all) => {
      const list = all.filter((x) => x.kind === 'b6_progress_photo').sort((a, b) => b.createdAt - a.createdAt);
      setPhotos(list);
      if (list[0]) setCompareB(list[0].id);
      if (list[1]) setCompareA(list[1].id);
    });
  }, []);

  const handleUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      const item: ProgressPhotoRecord = {
        id: newUid('pphoto'),
        kind: 'b6_progress_photo',
        dateYmd,
        note: note.trim(),
        dataUrl,
        createdAt: Date.now(),
      };
      await dbPut('health', item);
      setPhotos((p) => [item, ...p]);
      setNote('');
    };
    reader.readAsDataURL(file);
  };

  const photoA = photos.find((p) => p.id === compareA);
  const photoB = photos.find((p) => p.id === compareB);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <WellnessDisclaimer text="Privacy Notice: Photos uploaded here are stored locally inside your browser's IndexedDB only and are never transmitted or uploaded to any external server. Consider device-lock security." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional weight / milestone note" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="file" accept="image/*" onChange={(e) => handleUpload(e.target.files?.[0])} className="text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded file:border-0 file:bg-blue-600 file:text-white" />
          </div>
          {photos.length >= 2 && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 space-y-2">
              <div className="font-bold">Side-by-Side Comparison</div>
              <div className="grid grid-cols-2 gap-3">
                <select value={compareA} onChange={(e) => setCompareA(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                  {photos.map((p) => <option key={p.id} value={p.id}>{p.dateYmd} {p.note ? `(${p.note})` : ''}</option>)}
                </select>
                <select value={compareB} onChange={(e) => setCompareB(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                  {photos.map((p) => <option key={p.id} value={p.id}>{p.dateYmd} {p.note ? `(${p.note})` : ''}</option>)}
                </select>
                {photoA && <img src={photoA.dataUrl} alt={photoA.dateYmd} className="w-full max-h-64 object-contain rounded-lg border border-slate-200 dark:border-slate-800" />}
                {photoB && <img src={photoB.dataUrl} alt={photoB.dateYmd} className="w-full max-h-64 object-contain rounded-lg border border-slate-200 dark:border-slate-800" />}
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {photos.map((p) => (
              <div key={p.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-2 space-y-1">
                <img src={p.dataUrl} alt={p.dateYmd} className="w-full h-32 object-cover rounded" />
                <div className="font-mono font-bold">{p.dateYmd}</div>
                {p.note && <div className="text-slate-500 truncate">{p.note}</div>}
                <button type="button" onClick={async () => { await dbDelete('health', p.id); setPhotos((x) => x.filter((i) => i.id !== p.id)); }} className="text-rose-600">Delete</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #523 Sleep Duration Calculator
const SleepDurationCalcB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [segments, setSegments] = useState<SleepSegment[]>([{startTime: '23:15', endTime: '06:45', awakeBreakMinutes: 15}]);
  const res = calcSleepSegmentsDuration(segments);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <WellnessDisclaimer text="Calculates elapsed clock time across overnight intervals and naps minus awake breaks; does not assess sleep stages or clinical sleep quality." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          {segments.map((seg, i) => (
            <div key={i} className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
              <label>Sleep Start<input type="time" value={seg.startTime} onChange={(e) => setSegments((p) => p.map((x, idx) => (idx === i ? {...x, startTime: e.target.value} : x)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Wake Time<input type="time" value={seg.endTime} onChange={(e) => setSegments((p) => p.map((x, idx) => (idx === i ? {...x, endTime: e.target.value} : x)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Awake Break (min)<input type="number" min={0} value={seg.awakeBreakMinutes || 0} onChange={(e) => setSegments((p) => p.map((x, idx) => (idx === i ? {...x, awakeBreakMinutes: Number(e.target.value)} : x)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <button type="button" disabled={segments.length === 1} onClick={() => setSegments((p) => p.filter((_, idx) => idx !== i))} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 text-rose-600 disabled:opacity-40">Remove</button>
            </div>
          ))}
          <button type="button" onClick={() => setSegments((p) => [...p, {startTime: '14:00', endTime: '14:25', awakeBreakMinutes: 0}])} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">+ Add Sleep Segment / Nap</button>
          {res.ok ? (
            <div className="p-4 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
              <div className="text-2xl font-bold text-blue-600">{res.formattedNet} net sleep</div>
              <div>Gross in-bed span: {res.grossMinutes} min · Awake breaks subtracted: {res.awakeBreakMinutes} min</div>
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #524 Sleep Schedule Planner
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SleepSchedulePlannerB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [schedule, setSchedule] = useState<Array<{day: string; bedtime: string; wakeTime: string}>>(() =>
    DAYS.map((day) => ({day, bedtime: '23:00', wakeTime: '07:00'}))
  );

  useEffect(() => {
    dbGetById<{id: string; schedule: Array<{day: string; bedtime: string; wakeTime: string}>}>('health', 'b6_sleep_schedule').then((d) => {
      if (d?.schedule) setSchedule(d.schedule);
    });
  }, []);

  const updateRow = (idx: number, patch: Partial<{bedtime: string; wakeTime: string}>) => {
    const next = schedule.map((r, i) => (i === idx ? {...r, ...patch} : r));
    setSchedule(next);
    void dbPut('health', {id: 'b6_sleep_schedule', schedule: next});
  };

  const stats = calcSleepScheduleConsistency(schedule);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <WellnessDisclaimer text="Personal schedule planner only — does not diagnose or treat insomnia or sleep disorders." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Avg Planned Sleep</div><div className="text-lg font-bold">{(stats.avgDurationMin / 60).toFixed(1)} h</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Bedtime Spread</div><div className="text-lg font-bold">{stats.bedtimeSpreadMin} min</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Consistency Score</div><div className="text-lg font-bold text-emerald-600">{stats.consistencyScore}/100</div></div>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {schedule.map((row, idx) => (
              <div key={row.day} className="py-2 grid grid-cols-3 gap-2 items-center font-mono">
                <strong className="font-sans">{row.day}</strong>
                <input type="time" value={row.bedtime} onChange={(e) => updateRow(idx, {bedtime: e.target.value})} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="time" value={row.wakeTime} onChange={(e) => updateRow(idx, {wakeTime: e.target.value})} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #525 Wellness Journal
interface WellnessEntry {
  id: string;
  kind: 'b6_wellness_journal';
  dateYmd: string;
  moodScore: number;
  energyScore: number;
  sleepHours: number;
  activity: string;
  notes: string;
  createdAt: number;
}

const WellnessJournalB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [entries, setEntries] = useState<WellnessEntry[]>([]);
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [moodScore, setMoodScore] = useState('4');
  const [energyScore, setEnergyScore] = useState('4');
  const [sleepHours, setSleepHours] = useState('7.5');
  const [activity, setActivity] = useState('30m Walk');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<WellnessEntry>('health').then((all) =>
      setEntries(all.filter((x) => x.kind === 'b6_wellness_journal').sort((a, b) => b.createdAt - a.createdAt))
    );
  }, []);

  const addEntry = async () => {
    const it: WellnessEntry = {
      id: newUid('wjourn'),
      kind: 'b6_wellness_journal',
      dateYmd,
      moodScore: Math.min(5, Math.max(1, Number(moodScore) || 3)),
      energyScore: Math.min(5, Math.max(1, Number(energyScore) || 3)),
      sleepHours: Math.max(0, Number(sleepHours) || 0),
      activity: activity.trim(),
      notes: notes.trim(),
      createdAt: Date.now(),
    };
    await dbPut('health', it);
    setEntries((p) => [it, ...p]);
    setNotes('');
  };

  const avgMood = entries.length ? (entries.reduce((s, e) => s + e.moodScore, 0) / entries.length).toFixed(1) : '—';
  const avgEnergy = entries.length ? (entries.reduce((s, e) => s + e.energyScore, 0) / entries.length).toFixed(1) : '—';
  const avgSleep = entries.length ? (entries.reduce((s, e) => s + e.sleepHours, 0) / entries.length).toFixed(1) : '—';

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <WellnessDisclaimer text="Private reflection log stored solely in browser IndexedDB. Displays averages of your entries without mental or physical health diagnoses." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <label>Date<input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Mood (1–5)<input type="number" min={1} max={5} value={moodScore} onChange={(e) => setMoodScore(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Energy (1–5)<input type="number" min={1} max={5} value={energyScore} onChange={(e) => setEnergyScore(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Sleep (hrs)<input type="number" step="0.5" value={sleepHours} onChange={(e) => setSleepHours(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Activity<input value={activity} onChange={(e) => setActivity(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Daily reflection notes..." className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={addEntry} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Save Journal Entry</button>
        </div>
        <div className="grid grid-cols-3 gap-3 font-mono">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500 font-sans">Avg Mood</div><div className="text-lg font-bold">{avgMood}/5</div></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500 font-sans">Avg Energy</div><div className="text-lg font-bold">{avgEnergy}/5</div></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500 font-sans">Avg Sleep</div><div className="text-lg font-bold">{avgSleep}h</div></div>
        </div>
        <div className="space-y-2">
          {entries.map((e) => (
            <div key={e.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex justify-between gap-2">
              <div className="space-y-0.5">
                <div className="font-mono"><strong>{e.dateYmd}</strong> · Mood {e.moodScore}/5 · Energy {e.energyScore}/5 · Sleep {e.sleepHours}h {e.activity ? `· ${e.activity}` : ''}</div>
                {e.notes && <div className="text-slate-600 dark:text-slate-300">{e.notes}</div>}
              </div>
              <button type="button" onClick={async () => { await dbDelete('health', e.id); setEntries((p) => p.filter((x) => x.id !== e.id)); }} className="text-rose-600 shrink-0">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch06FitnessTool(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b6-501': return <BmiCalculatorB6 {...props} />;
    case 'b6-502': return <BodyFatEstimatorB6 {...props} />;
    case 'b6-503': return <LeanBodyMassB6 {...props} />;
    case 'b6-504': return <IdealWeightRefB6 {...props} />;
    case 'b6-505': return <DailyCalorieEstimatorB6 {...props} />;
    case 'b6-506': return <MacronutrientDistributorB6 {...props} />;
    case 'b6-507': return <ProteinIntakeB6 {...props} />;
    case 'b6-508': return <WaterIntakeLogB6 {...props} />;
    case 'b6-509': return <HydrationReminderPlannerB6 {...props} />;
    case 'b6-510': return <StepGoalTrackerB6 {...props} />;
    case 'b6-511': return <WalkingDistanceB6 {...props} />;
    case 'b6-512': return <RunningPaceB6 {...props} />;
    case 'b6-513': return <CalorieBurnEstimatorB6 {...props} />;
    case 'b6-514': return <WorkoutPlannerB6 {...props} />;
    case 'b6-515': return <WorkoutLogbookB6 {...props} />;
    case 'b6-516': return <RepMaxEstimatorB6 {...props} />;
    case 'b6-517': return <ExerciseRestTimerB6 {...props} />;
    case 'b6-518': return <HeartRateZoneRefB6 {...props} />;
    case 'b6-519': return <TargetHeartRateB6 {...props} />;
    case 'b6-520': return <FlexibilityPlannerB6 {...props} />;
    case 'b6-521': return <RepCounterB6 {...props} />;
    case 'b6-522': return <ProgressPhotoLogB6 {...props} />;
    case 'b6-523': return <SleepDurationCalcB6 {...props} />;
    case 'b6-524': return <SleepSchedulePlannerB6 {...props} />;
    case 'b6-525': return <WellnessJournalB6 {...props} />;
    default: return null;
  }
}
