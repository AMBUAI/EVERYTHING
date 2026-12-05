export type BmiResult =
  | {ok: true; bmi: number; category: string; formulaNote: string}
  | {ok: false; error: string};

export function calcBmi(weightKg: number, heightCm: number): BmiResult {
  if (!Number.isFinite(weightKg) || weightKg <= 0 || !Number.isFinite(heightCm) || heightCm <= 0) {
    return {ok: false, error: 'Height and weight must be positive numbers.'};
  }
  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);
  let category = 'Normal weight (18.5 – 24.9)';
  if (bmi < 18.5) category = 'Underweight (< 18.5)';
  else if (bmi >= 25 && bmi < 30) category = 'Overweight (25.0 – 29.9)';
  else if (bmi >= 30 && bmi < 35) category = 'Obesity Class I (30.0 – 34.9)';
  else if (bmi >= 35 && bmi < 40) category = 'Obesity Class II (35.0 – 39.9)';
  else if (bmi >= 40) category = 'Obesity Class III (>= 40.0)';
  return {
    ok: true,
    bmi: Number(bmi.toFixed(2)),
    category,
    formulaNote: 'BMI = weight(kg) / height(m)^2. Adult WHO screening thresholds only; does not distinguish lean muscle from body fat or apply to children/teens.',
  };
}

export type BodyFatMethod = 'us_navy' | 'deurenberg';

export function calcBodyFat(input: {
  method: BodyFatMethod;
  sex: 'male' | 'female';
  age: number;
  heightCm: number;
  weightKg: number;
  waistCm?: number;
  neckCm?: number;
  hipCm?: number;
}): {ok: true; bodyFatPct: number; fatMassKg: number; leanMassKg: number; note: string} | {ok: false; error: string} {
  const {method, sex, age, heightCm, weightKg, waistCm = 0, neckCm = 0, hipCm = 0} = input;
  if (!Number.isFinite(heightCm) || heightCm <= 0 || !Number.isFinite(weightKg) || weightKg <= 0) {
    return {ok: false, error: 'Height and weight must be positive.'};
  }
  let pct = NaN;
  let note = '';
  if (method === 'us_navy') {
    if (sex === 'male') {
      if (waistCm <= neckCm || neckCm <= 0) {
        return {ok: false, error: 'For US Navy male formula, waist circumference must exceed neck circumference.'};
      }
      pct = 495 / (1.0324 - 0.19077 * Math.log10(waistCm - neckCm) + 0.15456 * Math.log10(heightCm)) - 450;
      note = 'US Navy circumference formula (male). Tape placement and hydration affect results.';
    } else {
      if (waistCm + hipCm <= neckCm || neckCm <= 0 || hipCm <= 0) {
        return {ok: false, error: 'For US Navy female formula, waist + hip must exceed neck circumference.'};
      }
      pct = 495 / (1.29579 - 0.35004 * Math.log10(waistCm + hipCm - neckCm) + 0.221 * Math.log10(heightCm)) - 450;
      note = 'US Navy circumference formula (female). Anthropometric estimate, not clinical DEXA.';
    }
  } else {
    if (!Number.isFinite(age) || age <= 0) {
      return {ok: false, error: 'Age must be positive for the Deurenberg BMI-based estimate.'};
    }
    const bmi = weightKg / Math.pow(heightCm / 100, 2);
    const sexFlag = sex === 'male' ? 1 : 0;
    pct = 1.2 * bmi + 0.23 * age - 10.8 * sexFlag - 5.4;
    note = 'Deurenberg BMI-based adult estimate: (1.20 * BMI) + (0.23 * Age) - (10.8 * sex) - 5.4.';
  }
  if (!Number.isFinite(pct) || pct < 1 || pct > 75) {
    return {ok: false, error: 'Inputs produced an out-of-range body fat estimate (1%–75%). Please check measurements.'};
  }
  const rounded = Number(pct.toFixed(1));
  const fatMassKg = Number(((weightKg * rounded) / 100).toFixed(2));
  const leanMassKg = Number((weightKg - fatMassKg).toFixed(2));
  return {ok: true, bodyFatPct: rounded, fatMassKg, leanMassKg, note};
}

export type LbmFormula = 'boer' | 'james' | 'hume' | 'bodyfat';

export function calcLeanBodyMass(input: {
  formula: LbmFormula;
  sex: 'male' | 'female';
  weightKg: number;
  heightCm: number;
  bodyFatPct?: number;
}): {ok: true; lbmKg: number; formulaUsed: string} | {ok: false; error: string} {
  const {formula, sex, weightKg, heightCm, bodyFatPct} = input;
  if (!Number.isFinite(weightKg) || weightKg <= 0 || !Number.isFinite(heightCm) || heightCm <= 0) {
    return {ok: false, error: 'Weight and height must be positive.'};
  }
  let lbm = 0;
  let label = '';
  if (formula === 'boer') {
    lbm = sex === 'male' ? 0.407 * weightKg + 0.267 * heightCm - 19.2 : 0.252 * weightKg + 0.473 * heightCm - 48.3;
    label = 'Boer (1984)';
  } else if (formula === 'james') {
    lbm =
      sex === 'male'
        ? 1.1 * weightKg - 128 * Math.pow(weightKg / heightCm, 2)
        : 1.07 * weightKg - 148 * Math.pow(weightKg / heightCm, 2);
    label = 'James';
  } else if (formula === 'hume') {
    lbm = sex === 'male' ? 0.3281 * weightKg + 0.33929 * heightCm - 29.5336 : 0.29569 * weightKg + 0.41813 * heightCm - 43.2933;
    label = 'Hume (1966)';
  } else {
    if (bodyFatPct === undefined || !Number.isFinite(bodyFatPct) || bodyFatPct < 1 || bodyFatPct >= 80) {
      return {ok: false, error: 'Enter a valid body fat % between 1 and 79.'};
    }
    lbm = weightKg * (1 - bodyFatPct / 100);
    label = 'Weight × (1 − Body Fat %)';
  }
  if (!Number.isFinite(lbm) || lbm <= 0) {
    return {ok: false, error: 'Formula produced an invalid lean body mass for these inputs.'};
  }
  return {ok: true, lbmKg: Number(lbm.toFixed(2)), formulaUsed: label};
}

export function calcIdealWeightReferences(sex: 'male' | 'female', heightCm: number): {
  ok: true;
  devineKg: number;
  robinsonKg: number;
  millerKg: number;
  hamwiKg: number;
  note: string;
} | {ok: false; error: string} {
  if (!Number.isFinite(heightCm) || heightCm < 120 || heightCm > 250) {
    return {ok: false, error: 'Height should be between 120 cm and 250 cm for classical adult formulas.'};
  }
  const inchesOver5Ft = Math.max(0, heightCm / 2.54 - 60);
  const devineKg = (sex === 'male' ? 50 : 45.5) + 2.3 * inchesOver5Ft;
  const robinsonKg = (sex === 'male' ? 52 : 49) + (sex === 'male' ? 1.9 : 1.7) * inchesOver5Ft;
  const millerKg = (sex === 'male' ? 56.2 : 53.1) + (sex === 'male' ? 1.41 : 1.36) * inchesOver5Ft;
  const hamwiKg = (sex === 'male' ? 48 : 45.5) + (sex === 'male' ? 2.7 : 2.2) * inchesOver5Ft;
  return {
    ok: true,
    devineKg: Number(devineKg.toFixed(1)),
    robinsonKg: Number(robinsonKg.toFixed(1)),
    millerKg: Number(millerKg.toFixed(1)),
    hamwiKg: Number(hamwiKg.toFixed(1)),
    note: 'Mathematical reference equations developed historically for clinical dosing estimates — not personalized medical weight targets.',
  };
}

export type CalorieFormula = 'mifflin' | 'harris';

export function calcDailyCalorieNeeds(input: {
  formula: CalorieFormula;
  sex: 'male' | 'female';
  age: number;
  heightCm: number;
  weightKg: number;
  activityFactor: number;
}): {ok: true; bmr: number; tdee: number; formulaName: string} | {ok: false; error: string} {
  const {formula, sex, age, heightCm, weightKg, activityFactor} = input;
  if (age <= 0 || heightCm <= 0 || weightKg <= 0 || activityFactor <= 0) {
    return {ok: false, error: 'Age, height, weight, and activity multiplier must be positive.'};
  }
  let bmr = 0;
  let formulaName = '';
  if (formula === 'mifflin') {
    bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161);
    formulaName = 'Mifflin-St Jeor (1990)';
  } else {
    bmr =
      sex === 'male'
        ? 88.362 + 13.397 * weightKg + 4.799 * heightCm - 5.677 * age
        : 447.593 + 9.247 * weightKg + 3.098 * heightCm - 4.33 * age;
    formulaName = 'Revised Harris-Benedict (1984)';
  }
  const tdee = bmr * activityFactor;
  return {ok: true, bmr: Math.round(bmr), tdee: Math.round(tdee), formulaName};
}

export function calcMacroDistribution(input: {
  calories: number;
  proteinPct: number;
  carbsPct: number;
  fatPct: number;
}): {
  ok: true;
  proteinG: number;
  carbsG: number;
  fatG: number;
  proteinKcal: number;
  carbsKcal: number;
  fatKcal: number;
} | {ok: false; error: string} {
  const {calories, proteinPct, carbsPct, fatPct} = input;
  if (!Number.isFinite(calories) || calories <= 0) {
    return {ok: false, error: 'Daily calorie target must be greater than 0.'};
  }
  if (proteinPct < 0 || carbsPct < 0 || fatPct < 0) {
    return {ok: false, error: 'Macro percentages cannot be negative.'};
  }
  const sum = Number((proteinPct + carbsPct + fatPct).toFixed(2));
  if (Math.abs(sum - 100) > 0.01) {
    return {ok: false, error: `Macronutrient percentages must sum to 100% (currently ${sum}%).`};
  }
  const proteinKcal = Math.round((calories * proteinPct) / 100);
  const carbsKcal = Math.round((calories * carbsPct) / 100);
  const fatKcal = Math.round((calories * fatPct) / 100);
  return {
    ok: true,
    proteinG: Number((proteinKcal / 4).toFixed(1)),
    carbsG: Number((carbsKcal / 4).toFixed(1)),
    fatG: Number((fatKcal / 9).toFixed(1)),
    proteinKcal,
    carbsKcal,
    fatKcal,
  };
}

export function calcProteinTarget(weightKg: number, factorGPerKg: number): {
  ok: true;
  dailyGrams: number;
  perThreeMealsGrams: number;
  note: string;
} | {ok: false; error: string} {
  if (!Number.isFinite(weightKg) || weightKg <= 0 || !Number.isFinite(factorGPerKg) || factorGPerKg <= 0) {
    return {ok: false, error: 'Body weight and protein factor (g/kg) must be positive.'};
  }
  const dailyGrams = Number((weightKg * factorGPerKg).toFixed(1));
  return {
    ok: true,
    dailyGrams,
    perThreeMealsGrams: Number((dailyGrams / 3).toFixed(1)),
    note: 'General arithmetic target using your selected g/kg factor. Do not use to self-prescribe intake for renal, hepatic, or medical dietary conditions.',
  };
}

export function calcWalkingDistance(steps: number, strideMeters: number): {
  ok: true;
  meters: number;
  kilometers: number;
  miles: number;
  feet: number;
} | {ok: false; error: string} {
  if (!Number.isFinite(steps) || steps < 0 || !Number.isFinite(strideMeters) || strideMeters <= 0) {
    return {ok: false, error: 'Steps must be >= 0 and stride length must be > 0 m.'};
  }
  const meters = steps * strideMeters;
  return {
    ok: true,
    meters: Number(meters.toFixed(1)),
    kilometers: Number((meters / 1000).toFixed(3)),
    miles: Number((meters / 1609.344).toFixed(3)),
    feet: Number((meters * 3.28084).toFixed(1)),
  };
}

export function formatMinutesSeconds(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function calcRunningPace(distanceKm: number, totalSeconds: number): {
  ok: true;
  paceMinPerKm: string;
  paceMinPerMi: string;
  speedKmh: number;
  speedMph: number;
  predictions: Array<{label: string; distanceKm: number; predictedTime: string}>;
} | {ok: false; error: string} {
  if (!Number.isFinite(distanceKm) || distanceKm <= 0 || !Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return {ok: false, error: 'Distance and elapsed time must both be greater than 0.'};
  }
  const secPerKm = totalSeconds / distanceKm;
  const miles = distanceKm / 1.609344;
  const secPerMi = totalSeconds / miles;
  const speedKmh = distanceKm / (totalSeconds / 3600);
  const speedMph = miles / (totalSeconds / 3600);
  const races = [
    {label: '5K', distanceKm: 5},
    {label: '10K', distanceKm: 10},
    {label: 'Half Marathon', distanceKm: 21.0975},
    {label: 'Marathon', distanceKm: 42.195},
  ];
  return {
    ok: true,
    paceMinPerKm: `${formatMinutesSeconds(secPerKm)} /km`,
    paceMinPerMi: `${formatMinutesSeconds(secPerMi)} /mi`,
    speedKmh: Number(speedKmh.toFixed(2)),
    speedMph: Number(speedMph.toFixed(2)),
    predictions: races.map((r) => ({
      ...r,
      predictedTime: formatMinutesSeconds(secPerKm * r.distanceKm),
    })),
  };
}

export function calcMetCalorieBurn(met: number, weightKg: number, durationMinutes: number): {
  ok: true;
  kcal: number;
  kcalPerHour: number;
} | {ok: false; error: string} {
  if (met <= 0 || weightKg <= 0 || durationMinutes <= 0) {
    return {ok: false, error: 'MET, weight, and duration must be positive.'};
  }
  const perMin = (met * 3.5 * weightKg) / 200;
  return {
    ok: true,
    kcal: Math.round(perMin * durationMinutes),
    kcalPerHour: Math.round(perMin * 60),
  };
}

export type OneRmFormula = 'epley' | 'brzycki' | 'lombardi' | 'oconner';

export function calcOneRepMax(weight: number, reps: number, formula: OneRmFormula): {
  ok: true;
  oneRm: number;
  table: Array<{reps: number; pct: number; load: number}>;
} | {ok: false; error: string} {
  if (!Number.isFinite(weight) || weight <= 0 || !Number.isFinite(reps) || reps < 1 || reps > 30) {
    return {ok: false, error: 'Weight must be > 0 and reps must be between 1 and 30.'};
  }
  let oneRm = weight;
  if (reps > 1) {
    if (formula === 'epley') oneRm = weight * (1 + reps / 30);
    else if (formula === 'brzycki') oneRm = weight * (36 / Math.max(1, 37 - reps));
    else if (formula === 'lombardi') oneRm = weight * Math.pow(reps, 0.1);
    else oneRm = weight * (1 + 0.025 * reps);
  }
  const pctList = [100, 95, 93, 90, 87, 85, 83, 80, 77, 75, 73, 70];
  return {
    ok: true,
    oneRm: Number(oneRm.toFixed(1)),
    table: pctList.map((pct, i) => ({
      reps: i + 1,
      pct,
      load: Number(((oneRm * pct) / 100).toFixed(1)),
    })),
  };
}

export type HrMaxFormula = 'tanaka' | 'fox' | 'gulati';

export function calcHeartRateZones(age: number, formula: HrMaxFormula, restingHr?: number): {
  ok: true;
  hrMax: number;
  methodUsed: string;
  zones: Array<{zone: string; label: string; minBpm: number; maxBpm: number; pctRange: string}>;
} | {ok: false; error: string} {
  if (!Number.isFinite(age) || age < 10 || age > 110) {
    return {ok: false, error: 'Age must be between 10 and 110.'};
  }
  let hrMax = 208 - 0.7 * age;
  if (formula === 'fox') hrMax = 220 - age;
  else if (formula === 'gulati') hrMax = 206 - 0.88 * age;
  const maxRounded = Math.round(hrMax);
  const useKarvonen = restingHr !== undefined && Number.isFinite(restingHr) && restingHr >= 30 && restingHr < maxRounded - 10;
  const defs = [
    ['Z1', 'Very Light / Recovery', 0.5, 0.6],
    ['Z2', 'Light / Aerobic Base', 0.6, 0.7],
    ['Z3', 'Moderate / Tempo', 0.7, 0.8],
    ['Z4', 'Hard / Threshold', 0.8, 0.9],
    ['Z5', 'Maximum Effort', 0.9, 1.0],
  ] as const;

  const zones = defs.map(([zone, label, lo, hi]) => {
    const minBpm = useKarvonen ? Math.round((maxRounded - restingHr!) * lo + restingHr!) : Math.round(maxRounded * lo);
    const maxBpm = useKarvonen ? Math.round((maxRounded - restingHr!) * hi + restingHr!) : Math.round(maxRounded * hi);
    return {
      zone,
      label,
      minBpm,
      maxBpm,
      pctRange: `${Math.round(lo * 100)}–${Math.round(hi * 100)}%`,
    };
  });

  return {
    ok: true,
    hrMax: maxRounded,
    methodUsed: useKarvonen ? 'Karvonen Heart Rate Reserve (HRR)' : '% of estimated HRmax',
    zones,
  };
}

export function calcTargetHeartRate(input: {
  hrMax: number;
  minPct: number;
  maxPct: number;
  restingHr?: number;
  useKarvonen: boolean;
}): {ok: true; minBpm: number; maxBpm: number; formulaNote: string} | {ok: false; error: string} {
  const {hrMax, minPct, maxPct, restingHr = 60, useKarvonen} = input;
  if (hrMax <= 40 || minPct <= 0 || maxPct > 100 || minPct > maxPct) {
    return {ok: false, error: 'Check HRmax (>40) and percentage bounds (0 < min <= max <= 100).'};
  }
  if (useKarvonen) {
    if (restingHr < 30 || restingHr >= hrMax) {
      return {ok: false, error: 'Resting HR must be >= 30 and less than HRmax for Karvonen HRR.'};
    }
    const hrr = hrMax - restingHr;
    return {
      ok: true,
      minBpm: Math.round(hrr * (minPct / 100) + restingHr),
      maxBpm: Math.round(hrr * (maxPct / 100) + restingHr),
      formulaNote: `Karvonen: ((${hrMax} − ${restingHr}) × %) + ${restingHr}`,
    };
  }
  return {
    ok: true,
    minBpm: Math.round(hrMax * (minPct / 100)),
    maxBpm: Math.round(hrMax * (maxPct / 100)),
    formulaNote: `%HRmax: ${hrMax} × %`,
  };
}

export interface SleepSegment {
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  awakeBreakMinutes?: number;
}

function parseHm(hm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function calcSleepSegmentsDuration(segments: SleepSegment[]): {
  ok: true;
  grossMinutes: number;
  awakeBreakMinutes: number;
  netMinutes: number;
  formattedNet: string;
} | {ok: false; error: string} {
  if (segments.length === 0) return {ok: false, error: 'Add at least one sleep interval.'};
  let grossMinutes = 0;
  let awakeBreakMinutes = 0;
  for (const seg of segments) {
    const s = parseHm(seg.startTime);
    const e = parseHm(seg.endTime);
    if (s === null || e === null) return {ok: false, error: 'Invalid time format; use HH:MM.'};
    let span = e - s;
    if (span <= 0) span += 1440; // overnight wrap (e.g., 23:30 -> 07:00)
    const brk = Math.max(0, Math.round(seg.awakeBreakMinutes || 0));
    if (brk > span) return {ok: false, error: 'Awake break minutes cannot exceed the sleep interval length.'};
    grossMinutes += span;
    awakeBreakMinutes += brk;
  }
  const netMinutes = grossMinutes - awakeBreakMinutes;
  const h = Math.floor(netMinutes / 60);
  const m = netMinutes % 60;
  return {
    ok: true,
    grossMinutes,
    awakeBreakMinutes,
    netMinutes,
    formattedNet: `${h}h ${m}m`,
  };
}

export function calcSleepScheduleConsistency(entries: Array<{bedtime: string; wakeTime: string}>): {
  avgDurationMin: number;
  bedtimeSpreadMin: number;
  consistencyScore: number;
} {
  if (entries.length === 0) return {avgDurationMin: 0, bedtimeSpreadMin: 0, consistencyScore: 0};
  const durations: number[] = [];
  const shiftedBeds: number[] = [];
  for (const row of entries) {
    const b = parseHm(row.bedtime);
    const w = parseHm(row.wakeTime);
    if (b === null || w === null) continue;
    const dur = w > b ? w - b : w + 1440 - b;
    durations.push(dur);
    // Normalize bedtime around midnight (e.g. 22:00 -> -120, 01:00 -> +60)
    shiftedBeds.push(b >= 720 ? b - 1440 : b);
  }
  if (durations.length === 0) return {avgDurationMin: 0, bedtimeSpreadMin: 0, consistencyScore: 0};
  const avgDurationMin = Math.round(durations.reduce((s, d) => s + d, 0) / durations.length);
  const spread = Math.max(...shiftedBeds) - Math.min(...shiftedBeds);
  const consistencyScore = Math.max(0, Math.min(100, Math.round(100 - spread * 0.4)));
  return {avgDurationMin, bedtimeSpreadMin: spread, consistencyScore};
}
