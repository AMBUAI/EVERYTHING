import Decimal from 'decimal.js';

export interface InterviewSlot {
  id: string;
  candidateName: string;
  interviewer: string;
  dateYmd: string;
  startHm: string;
  durationMin: number;
}

function hmToMin(hm: string): number {
  const [h, m] = hm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return NaN;
  return h * 60 + m;
}

export function detectInterviewConflicts(slots: InterviewSlot[]): Array<{slotAId: string; slotBId: string; message: string}> {
  const conflicts: Array<{slotAId: string; slotBId: string; message: string}> = [];
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i];
      const b = slots[j];
      if (a.dateYmd !== b.dateYmd) continue;
      const aStart = hmToMin(a.startHm);
      const bStart = hmToMin(b.startHm);
      if (Number.isNaN(aStart) || Number.isNaN(bStart)) continue;
      const aEnd = aStart + Math.max(15, a.durationMin);
      const bEnd = bStart + Math.max(15, b.durationMin);
      if (aStart < bEnd && bStart < aEnd) {
        const sameInterviewer = a.interviewer.trim().toLowerCase() === b.interviewer.trim().toLowerCase();
        const sameCandidate = a.candidateName.trim().toLowerCase() === b.candidateName.trim().toLowerCase();
        if (sameInterviewer || sameCandidate) {
          conflicts.push({
            slotAId: a.id,
            slotBId: b.id,
            message: `${a.dateYmd} overlap (${sameInterviewer ? `Interviewer: ${a.interviewer}` : `Candidate: ${a.candidateName}`}): ${a.startHm} & ${b.startHm}`,
          });
        }
      }
    }
  }
  return conflicts;
}

export function computeWeightedScorecard(
  criteria: Array<{name: string; weight: number; score: number; maxScore: number}>
): {ok: boolean; error?: string; weightedPct: number; weightedAvgOutOf5: number} {
  if (!criteria.length) return {ok: false, error: 'Add at least one evaluation criterion.', weightedPct: 0, weightedAvgOutOf5: 0};
  let sumW = 0;
  let sumWeightedRatio = 0;
  for (const c of criteria) {
    if (!Number.isFinite(c.weight) || c.weight < 0 || !Number.isFinite(c.score) || c.score < 0 || !Number.isFinite(c.maxScore) || c.maxScore <= 0 || c.score > c.maxScore) {
      return {ok: false, error: `Invalid weight or score for "${c.name}".`, weightedPct: 0, weightedAvgOutOf5: 0};
    }
    sumW += c.weight;
    sumWeightedRatio += (c.score / c.maxScore) * c.weight;
  }
  if (sumW <= 0) return {ok: false, error: 'Weights must sum to a positive number.', weightedPct: 0, weightedAvgOutOf5: 0};
  const pct = (sumWeightedRatio / sumW) * 100;
  return {
    ok: true,
    weightedPct: Number(pct.toFixed(2)),
    weightedAvgOutOf5: Number(((pct / 100) * 5).toFixed(2)),
  };
}

export interface SkillRequirement {
  skill: string;
  requiredLevel: number;
}

export interface EmployeeSkillRow {
  employee: string;
  levels: Record<string, number>;
}

export function analyzeSkillsGap(
  requirements: SkillRequirement[],
  employees: EmployeeSkillRow[]
): {
  coverageByEmployee: Array<{employee: string; metCount: number; totalCount: number; gaps: Array<{skill: string; current: number; required: number; gap: number}>}>;
  coverageBySkill: Array<{skill: string; metCount: number; totalStaff: number; coveragePct: number}>;
} {
  const coverageByEmployee = employees.map((emp) => {
    const gaps: Array<{skill: string; current: number; required: number; gap: number}> = [];
    let metCount = 0;
    for (const req of requirements) {
      const current = emp.levels[req.skill] ?? 0;
      if (current >= req.requiredLevel) {
        metCount++;
      } else {
        gaps.push({skill: req.skill, current, required: req.requiredLevel, gap: req.requiredLevel - current});
      }
    }
    return {employee: emp.employee, metCount, totalCount: requirements.length, gaps};
  });

  const coverageBySkill = requirements.map((req) => {
    const metCount = employees.filter((e) => (e.levels[req.skill] ?? 0) >= req.requiredLevel).length;
    const totalStaff = employees.length;
    return {
      skill: req.skill,
      metCount,
      totalStaff,
      coveragePct: totalStaff > 0 ? Number(((metCount / totalStaff) * 100).toFixed(1)) : 0,
    };
  });

  return {coverageByEmployee, coverageBySkill};
}

export interface RotationShiftEntry {
  id: string;
  employee: string;
  dayIndex: number; // 0..totalDays-1
  shiftCode: string; // e.g. D, E, N, OFF
  startMinFromMidnight: number;
  durationMin: number;
}

export function generateRotationRoster(params: {
  employees: string[];
  patternTokens: string[];
  weeks: number;
  shiftTimes: Record<string, {startHm: string; durationHrs: number}>;
}): RotationShiftEntry[] {
  const totalDays = Math.max(1, Math.min(8, Math.round(params.weeks))) * 7;
  const pattern = params.patternTokens.length ? params.patternTokens : ['D', 'D', 'D', 'D', 'D', 'OFF', 'OFF'];
  const entries: RotationShiftEntry[] = [];
  params.employees.forEach((emp, empIdx) => {
    const offset = empIdx * Math.max(1, Math.floor(pattern.length / Math.max(1, params.employees.length)));
    for (let d = 0; d < totalDays; d++) {
      const token = pattern[(d + offset) % pattern.length].trim().toUpperCase();
      if (token === 'OFF' || token === '-' || !token) continue;
      const spec = params.shiftTimes[token] || {startHm: '09:00', durationHrs: 8};
      const startMin = hmToMin(spec.startHm);
      entries.push({
        id: `${emp}_${d}`,
        employee: emp,
        dayIndex: d,
        shiftCode: token,
        startMinFromMidnight: Number.isFinite(startMin) ? startMin : 540,
        durationMin: Math.max(60, Math.round((spec.durationHrs || 8) * 60)),
      });
    }
  });
  return entries;
}

export function detectRosterConflicts(
  entries: RotationShiftEntry[],
  minRestHours = 11
): Array<{employee: string; dayIndex: number; message: string}> {
  const minRestMin = Math.max(0, minRestHours) * 60;
  const byEmp = new Map<string, RotationShiftEntry[]>();
  for (const e of entries) {
    const arr = byEmp.get(e.employee) || [];
    arr.push(e);
    byEmp.set(e.employee, arr);
  }
  const conflicts: Array<{employee: string; dayIndex: number; message: string}> = [];
  for (const [emp, list] of byEmp.entries()) {
    const sorted = [...list].sort((a, b) => a.dayIndex * 1440 + a.startMinFromMidnight - (b.dayIndex * 1440 + b.startMinFromMidnight));
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const cur = sorted[i];
      const prevEndAbs = prev.dayIndex * 1440 + prev.startMinFromMidnight + prev.durationMin;
      const curStartAbs = cur.dayIndex * 1440 + cur.startMinFromMidnight;
      const gap = curStartAbs - prevEndAbs;
      if (gap < 0) {
        conflicts.push({employee: emp, dayIndex: cur.dayIndex, message: `${emp}: Day ${cur.dayIndex + 1} (${cur.shiftCode}) overlaps previous shift (${prev.shiftCode})`});
      } else if (gap < minRestMin) {
        conflicts.push({
          employee: emp,
          dayIndex: cur.dayIndex,
          message: `${emp}: Only ${(gap / 60).toFixed(1)}h rest before Day ${cur.dayIndex + 1} (${cur.shiftCode}), below ${minRestHours}h minimum`,
        });
      }
    }
  }
  return conflicts;
}

export function calculateOvertimeBreakdown(params: {
  hourlyRate: number;
  regularHours: number;
  weekdayOtHours: number;
  weekdayOtMultiplier: number;
  weekendOtHours: number;
  weekendOtMultiplier: number;
  holidayOtHours: number;
  holidayOtMultiplier: number;
}): {
  ok: boolean;
  error?: string;
  regularPay: number;
  weekdayOtPay: number;
  weekendOtPay: number;
  holidayOtPay: number;
  totalHours: number;
  totalOtHours: number;
  totalPay: number;
} {
  const vals = Object.values(params);
  if (vals.some((v) => !Number.isFinite(v) || v < 0)) {
    return {ok: false, error: 'All hours, rate, and multipliers must be zero or positive.', regularPay: 0, weekdayOtPay: 0, weekendOtPay: 0, holidayOtPay: 0, totalHours: 0, totalOtHours: 0, totalPay: 0};
  }
  const r = new Decimal(params.hourlyRate);
  const regularPay = r.mul(params.regularHours);
  const weekdayOtPay = r.mul(params.weekdayOtHours).mul(params.weekdayOtMultiplier);
  const weekendOtPay = r.mul(params.weekendOtHours).mul(params.weekendOtMultiplier);
  const holidayOtPay = r.mul(params.holidayOtHours).mul(params.holidayOtMultiplier);
  const totalPay = regularPay.add(weekdayOtPay).add(weekendOtPay).add(holidayOtPay);

  return {
    ok: true,
    regularPay: regularPay.toDecimalPlaces(2).toNumber(),
    weekdayOtPay: weekdayOtPay.toDecimalPlaces(2).toNumber(),
    weekendOtPay: weekendOtPay.toDecimalPlaces(2).toNumber(),
    holidayOtPay: holidayOtPay.toDecimalPlaces(2).toNumber(),
    totalHours: Number((params.regularHours + params.weekdayOtHours + params.weekendOtHours + params.holidayOtHours).toFixed(2)),
    totalOtHours: Number((params.weekdayOtHours + params.weekendOtHours + params.holidayOtHours).toFixed(2)),
    totalPay: totalPay.toDecimalPlaces(2).toNumber(),
  };
}

export interface PayrollLine {
  id: string;
  label: string;
  amount: number;
}

export function calculatePayrollWorksheet(params: {
  baseSalary: number;
  overtimePay: number;
  allowances: PayrollLine[];
  deductions: PayrollLine[];
}): {
  ok: boolean;
  error?: string;
  totalAllowances: number;
  grossPay: number;
  totalDeductions: number;
  netPay: number;
} {
  if (!Number.isFinite(params.baseSalary) || params.baseSalary < 0 || !Number.isFinite(params.overtimePay) || params.overtimePay < 0) {
    return {ok: false, error: 'Base salary and overtime pay must be non-negative.', totalAllowances: 0, grossPay: 0, totalDeductions: 0, netPay: 0};
  }
  let allowancesSum = new Decimal(0);
  for (const a of params.allowances) {
    if (!Number.isFinite(a.amount) || a.amount < 0) return {ok: false, error: `Invalid allowance "${a.label}".`, totalAllowances: 0, grossPay: 0, totalDeductions: 0, netPay: 0};
    allowancesSum = allowancesSum.add(a.amount);
  }
  let deductionsSum = new Decimal(0);
  for (const d of params.deductions) {
    if (!Number.isFinite(d.amount) || d.amount < 0) return {ok: false, error: `Invalid deduction "${d.label}".`, totalAllowances: 0, grossPay: 0, totalDeductions: 0, netPay: 0};
    deductionsSum = deductionsSum.add(d.amount);
  }
  const gross = new Decimal(params.baseSalary).add(params.overtimePay).add(allowancesSum);
  const net = gross.sub(deductionsSum);
  return {
    ok: true,
    totalAllowances: allowancesSum.toDecimalPlaces(2).toNumber(),
    grossPay: gross.toDecimalPlaces(2).toNumber(),
    totalDeductions: deductionsSum.toDecimalPlaces(2).toNumber(),
    netPay: net.toDecimalPlaces(2).toNumber(),
  };
}

export interface SalaryComponent {
  id: string;
  name: string;
  category: 'Earning' | 'Benefit' | 'Deduction';
  mode: 'fixed' | 'pct_of_base';
  value: number;
}

export function calculateSalaryStructure(basePay: number, components: SalaryComponent[]): {
  ok: boolean;
  error?: string;
  items: Array<{id: string; name: string; category: SalaryComponent['category']; amount: number; pctOfCtc: number}>;
  grossCash: number;
  employerBenefits: number;
  totalDeductions: number;
  totalCtc: number;
  estimatedNetCash: number;
} {
  if (!Number.isFinite(basePay) || basePay <= 0) {
    return {ok: false, error: 'Base pay must be positive.', items: [], grossCash: 0, employerBenefits: 0, totalDeductions: 0, totalCtc: 0, estimatedNetCash: 0};
  }
  const base = new Decimal(basePay);
  let extraEarnings = new Decimal(0);
  let benefits = new Decimal(0);
  let deductions = new Decimal(0);

  const computed = components.map((c) => {
    const val = new Decimal(Math.max(0, Number(c.value) || 0));
    const amt = c.mode === 'pct_of_base' ? base.mul(val).div(100) : val;
    if (c.category === 'Earning') extraEarnings = extraEarnings.add(amt);
    else if (c.category === 'Benefit') benefits = benefits.add(amt);
    else deductions = deductions.add(amt);
    return {id: c.id, name: c.name, category: c.category, amount: amt};
  });

  const grossCash = base.add(extraEarnings);
  const totalCtc = grossCash.add(benefits);
  const estimatedNetCash = grossCash.sub(deductions);

  return {
    ok: true,
    items: computed.map((c) => ({
      id: c.id,
      name: c.name,
      category: c.category,
      amount: c.amount.toDecimalPlaces(2).toNumber(),
      pctOfCtc: totalCtc.gt(0) ? Number(c.amount.div(totalCtc).mul(100).toFixed(1)) : 0,
    })),
    grossCash: grossCash.toDecimalPlaces(2).toNumber(),
    employerBenefits: benefits.toDecimalPlaces(2).toNumber(),
    totalDeductions: deductions.toDecimalPlaces(2).toNumber(),
    totalCtc: totalCtc.toDecimalPlaces(2).toNumber(),
    estimatedNetCash: estimatedNetCash.toDecimalPlaces(2).toNumber(),
  };
}

export function calculateLeaveLedgerSummary(params: {
  carryoverFromPriorYear: number;
  maxCarryoverCap: number;
  accrualRatePerPeriod: number;
  periodsCompleted: number;
  adjustmentsDays: number;
  usedDays: number;
}): {
  ok: boolean;
  error?: string;
  effectiveCarryover: number;
  accruedYtd: number;
  totalAvailable: number;
  usedDays: number;
  remainingBalance: number;
} {
  const {carryoverFromPriorYear, maxCarryoverCap, accrualRatePerPeriod, periodsCompleted, adjustmentsDays, usedDays} = params;
  if (![carryoverFromPriorYear, maxCarryoverCap, accrualRatePerPeriod, periodsCompleted, adjustmentsDays, usedDays].every(Number.isFinite) || carryoverFromPriorYear < 0 || maxCarryoverCap < 0 || accrualRatePerPeriod < 0 || periodsCompleted < 0 || usedDays < 0) {
    return {ok: false, error: 'Entitlement, accrual, and usage values must be non-negative.', effectiveCarryover: 0, accruedYtd: 0, totalAvailable: 0, usedDays: 0, remainingBalance: 0};
  }
  const effectiveCarryover = Math.min(carryoverFromPriorYear, maxCarryoverCap);
  const accruedYtd = accrualRatePerPeriod * periodsCompleted;
  const totalAvailable = effectiveCarryover + accruedYtd + adjustmentsDays;
  const remainingBalance = totalAvailable - usedDays;
  return {
    ok: true,
    effectiveCarryover: Number(effectiveCarryover.toFixed(2)),
    accruedYtd: Number(accruedYtd.toFixed(2)),
    totalAvailable: Number(totalAvailable.toFixed(2)),
    usedDays: Number(usedDays.toFixed(2)),
    remainingBalance: Number(remainingBalance.toFixed(2)),
  };
}

export interface AttendanceRecordInput {
  employee: string;
  dateYmd: string;
  status: 'Present' | 'Late' | 'Absent' | 'Leave';
  lateMinutes: number;
}

export function analyzeAttendanceRecords(rows: AttendanceRecordInput[], lateThresholdMin = 5): {
  totalLogs: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  leaveCount: number;
  presenceRatePct: number;
  absenceRatePct: number;
  latenessRatePct: number;
  avgLateMinutes: number;
} {
  const totalLogs = rows.length;
  if (!totalLogs) {
    return {totalLogs: 0, presentCount: 0, lateCount: 0, absentCount: 0, leaveCount: 0, presenceRatePct: 0, absenceRatePct: 0, latenessRatePct: 0, avgLateMinutes: 0};
  }
  let presentCount = 0;
  let lateCount = 0;
  let absentCount = 0;
  let leaveCount = 0;
  let lateMinutesSum = 0;
  for (const r of rows) {
    const isLateByThreshold = r.lateMinutes > lateThresholdMin;
    if (r.status === 'Absent') absentCount++;
    else if (r.status === 'Leave') leaveCount++;
    else if (r.status === 'Late' || isLateByThreshold) {
      lateCount++;
      presentCount++;
      lateMinutesSum += Math.max(0, r.lateMinutes);
    } else {
      presentCount++;
    }
  }
  const scheduled = Math.max(1, totalLogs - leaveCount);
  return {
    totalLogs,
    presentCount,
    lateCount,
    absentCount,
    leaveCount,
    presenceRatePct: Number(((presentCount / scheduled) * 100).toFixed(1)),
    absenceRatePct: Number(((absentCount / scheduled) * 100).toFixed(1)),
    latenessRatePct: Number(((lateCount / Math.max(1, presentCount)) * 100).toFixed(1)),
    avgLateMinutes: lateCount > 0 ? Number((lateMinutesSum / lateCount).toFixed(1)) : 0,
  };
}
