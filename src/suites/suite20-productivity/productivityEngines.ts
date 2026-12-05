import Decimal from 'decimal.js';

// =========================================================================
// TIME BLOCKS & OVERLAP DETECTION (427, 438)
// =========================================================================

export function parseTimeToMinutes(hhmm: string): number | null {
  const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function minutesToTimeStr(mins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(mins)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export interface TimeSlotItem {
  id: string;
  label: string;
  startTime: string;
  endTime: string;
}

export interface TimeOverlapPair {
  aId: string;
  aLabel: string;
  bId: string;
  bLabel: string;
  overlapMinutes: number;
}

export function detectTimeOverlaps(items: TimeSlotItem[]): TimeOverlapPair[] {
  const valid = items
    .map((it) => {
      const start = parseTimeToMinutes(it.startTime);
      const end = parseTimeToMinutes(it.endTime);
      return start !== null && end !== null && end > start ? {...it, start, end} : null;
    })
    .filter((x): x is TimeSlotItem & {start: number; end: number} => x !== null)
    .sort((a, b) => a.start - b.start);

  const overlaps: TimeOverlapPair[] = [];
  for (let i = 0; i < valid.length; i++) {
    for (let j = i + 1; j < valid.length; j++) {
      if (valid[j].start < valid[i].end) {
        const overlapEnd = Math.min(valid[i].end, valid[j].end);
        overlaps.push({
          aId: valid[i].id,
          aLabel: valid[i].label,
          bId: valid[j].id,
          bLabel: valid[j].label,
          overlapMinutes: overlapEnd - valid[j].start,
        });
      }
    }
  }
  return overlaps;
}

// =========================================================================
// CALENDAR MONTH GRID & HABIT STREAK ENGINE (429, 435)
// =========================================================================

export function getDaysInMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

export function shiftYmd(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export function calcHabitStreakStats(
  completedDates: string[],
  todayYmd: string
): {currentStreak: number; longestStreak: number; totalCompleted: number} {
  const uniqueSorted = Array.from(new Set(completedDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))).sort();
  if (uniqueSorted.length === 0) {
    return {currentStreak: 0, longestStreak: 0, totalCompleted: 0};
  }
  const set = new Set(uniqueSorted);

  // Longest streak
  let longestStreak = 0;
  let run = 0;
  for (let i = 0; i < uniqueSorted.length; i++) {
    if (i === 0 || shiftYmd(uniqueSorted[i - 1], 1) === uniqueSorted[i]) {
      run++;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
  }

  // Current streak anchored at today or yesterday (if today hasn't been checked yet)
  let anchor = set.has(todayYmd) ? todayYmd : set.has(shiftYmd(todayYmd, -1)) ? shiftYmd(todayYmd, -1) : '';
  let currentStreak = 0;
  while (anchor && set.has(anchor)) {
    currentStreak++;
    anchor = shiftYmd(anchor, -1);
  }

  return {currentStreak, longestStreak, totalCompleted: uniqueSorted.length};
}

export function calcMonthlyCompletionPct(completedDates: string[], year: number, month1To12: number): number {
  const prefix = `${year}-${String(month1To12).padStart(2, '0')}-`;
  const totalDays = getDaysInMonth(year, month1To12);
  const doneInMonth = new Set(completedDates.filter((d) => d.startsWith(prefix))).size;
  return totalDays > 0 ? Number(((doneInMonth / totalDays) * 100).toFixed(1)) : 0;
}

// =========================================================================
// WORKLOAD DISTRIBUTOR (439)
// =========================================================================

export interface WorkloadTaskInput {
  id: string;
  title: string;
  effortHours: number;
  deadlineYmd: string;
}

export interface WorkloadDayPlan {
  dateYmd: string;
  allocations: Array<{taskId: string; title: string; hours: number}>;
  totalHours: number;
  overCapacity: boolean;
}

export function distributeWorkloadPlan(
  tasks: WorkloadTaskInput[],
  startYmd: string,
  dailyCapacityHours: number
): {
  days: WorkloadDayPlan[];
  unallocatedTasks: Array<{taskId: string; title: string; unallocatedHours: number}>;
  overloadedDaysCount: number;
} {
  const cap = Math.max(0.5, dailyCapacityHours || 6);
  const sorted = [...tasks]
    .filter((t) => t.effortHours > 0 && /^\d{4}-\d{2}-\d{2}$/.test(t.deadlineYmd))
    .sort((a, b) => a.deadlineYmd.localeCompare(b.deadlineYmd));

  if (sorted.length === 0) return {days: [], unallocatedTasks: [], overloadedDaysCount: 0};

  const maxDeadline = sorted.reduce((acc, t) => (t.deadlineYmd > acc ? t.deadlineYmd : acc), startYmd);
  const dayList: WorkloadDayPlan[] = [];
  let cur = startYmd;
  let guard = 0;
  while (cur <= maxDeadline && guard < 180) {
    dayList.push({dateYmd: cur, allocations: [], totalHours: 0, overCapacity: false});
    cur = shiftYmd(cur, 1);
    guard++;
  }

  const unallocatedTasks: Array<{taskId: string; title: string; unallocatedHours: number}> = [];
  for (const task of sorted) {
    let remaining = task.effortHours;
    for (const day of dayList) {
      if (day.dateYmd > task.deadlineYmd || remaining <= 0) break;
      const room = Math.max(0, cap - day.totalHours);
      if (room > 0) {
        const take = Math.min(remaining, room);
        day.allocations.push({taskId: task.id, title: task.title, hours: Number(take.toFixed(2))});
        day.totalHours = Number((day.totalHours + take).toFixed(2));
        remaining = Number((remaining - take).toFixed(2));
      }
    }
    if (remaining > 0) {
      unallocatedTasks.push({taskId: task.id, title: task.title, unallocatedHours: remaining});
    }
  }

  for (const d of dayList) {
    d.overCapacity = d.totalHours > cap + 1e-6;
  }

  return {
    days: dayList,
    unallocatedTasks,
    overloadedDaysCount: dayList.filter((d) => d.overCapacity).length,
  };
}

// =========================================================================
// DECISION MATRIX (442)
// =========================================================================

export interface DecisionCriterion {
  id: string;
  name: string;
  weight: number;
}

export interface DecisionOption {
  id: string;
  name: string;
}

export function evaluateDecisionMatrix(
  options: DecisionOption[],
  criteria: DecisionCriterion[],
  scores: Record<string, Record<string, number>>
): Array<{
  optionId: string;
  optionName: string;
  weightedTotal: number;
  normalizedPct: number;
  contributions: Array<{criterionId: string; criterionName: string; rawScore: number; weight: number; weighted: number}>;
}> {
  const maxPossible = criteria.reduce((sum, c) => sum + Math.max(0, c.weight) * 10, 0);
  return options
    .map((opt) => {
      let weightedTotal = 0;
      const contributions = criteria.map((c) => {
        const raw = Number(scores[opt.id]?.[c.id] ?? 0);
        const w = Math.max(0, Number(c.weight) || 0);
        const weighted = raw * w;
        weightedTotal += weighted;
        return {
          criterionId: c.id,
          criterionName: c.name,
          rawScore: raw,
          weight: w,
          weighted: Number(weighted.toFixed(2)),
        };
      });
      return {
        optionId: opt.id,
        optionName: opt.name,
        weightedTotal: Number(weightedTotal.toFixed(2)),
        normalizedPct: maxPossible > 0 ? Number(((weightedTotal / maxPossible) * 100).toFixed(1)) : 0,
        contributions,
      };
    })
    .sort((a, b) => b.weightedTotal - a.weightedTotal);
}

// =========================================================================
// MEETING AVAILABILITY OVERLAP SCHEDULER (443)
// =========================================================================

export interface AvailabilityWindow {
  participant: string;
  startTime: string;
  endTime: string;
}

export function findCommonMeetingSlots(
  windows: AvailabilityWindow[],
  workingStart: string,
  workingEnd: string,
  durationMinutes: number
): Array<{startTime: string; endTime: string; durationMinutes: number}> {
  const ws = parseTimeToMinutes(workingStart);
  const we = parseTimeToMinutes(workingEnd);
  if (ws === null || we === null || we <= ws || durationMinutes <= 0) return [];

  // Group windows per participant (a participant is available in the union of their own windows)
  const byParticipant = new Map<string, Array<{s: number; e: number}>>();
  for (const w of windows) {
    const s = parseTimeToMinutes(w.startTime);
    const e = parseTimeToMinutes(w.endTime);
    const name = w.participant.trim();
    if (!name || s === null || e === null || e <= s) continue;
    const clampedS = Math.max(ws, s);
    const clampedE = Math.min(we, e);
    if (clampedE <= clampedS) continue;
    const list = byParticipant.get(name) || [];
    list.push({s: clampedS, e: clampedE});
    byParticipant.set(name, list);
  }

  const participants = Array.from(byParticipant.values());
  if (participants.length === 0) return [];

  // Intersect availability minute-by-minute cleanly across [ws, we)
  const commonRanges: Array<{s: number; e: number}> = [];
  let currentStart: number | null = null;
  for (let m = ws; m < we; m++) {
    const allAvailable = participants.every((pRanges) => pRanges.some((r) => m >= r.s && m < r.e));
    if (allAvailable && currentStart === null) {
      currentStart = m;
    } else if (!allAvailable && currentStart !== null) {
      commonRanges.push({s: currentStart, e: m});
      currentStart = null;
    }
  }
  if (currentStart !== null) {
    commonRanges.push({s: currentStart, e: we});
  }

  return commonRanges
    .filter((r) => r.e - r.s >= durationMinutes)
    .map((r) => ({
      startTime: minutesToTimeStr(r.s),
      endTime: minutesToTimeStr(r.e),
      durationMinutes: r.e - r.s,
    }));
}

// =========================================================================
// DECIMAL.JS COMMERCIAL / BILLABLE / EXPENSE TOTALS (444–448)
// =========================================================================

export interface CommercialLineItem {
  description: string;
  qty: string;
  unitPrice: string;
}

export function calcCommercialTotals(
  items: CommercialLineItem[],
  discountPct: string,
  taxRatePct: string
): {
  subtotal: string;
  discountAmount: string;
  taxableAmount: string;
  taxAmount: string;
  grandTotal: string;
  lineTotals: string[];
} {
  let subtotal = new Decimal(0);
  const lineTotals = items.map((it) => {
    const q = new Decimal(it.qty || '0');
    const p = new Decimal(it.unitPrice || '0');
    const safeQ = q.isFinite() && q.gte(0) ? q : new Decimal(0);
    const safeP = p.isFinite() && p.gte(0) ? p : new Decimal(0);
    const lt = safeQ.times(safeP);
    subtotal = subtotal.plus(lt);
    return lt.toFixed(2);
  });

  const dPct = new Decimal(discountPct || '0');
  const clampedDisc = dPct.isFinite() ? Decimal.min(100, Decimal.max(0, dPct)) : new Decimal(0);
  const discountAmount = subtotal.times(clampedDisc).dividedBy(100);
  const taxableAmount = subtotal.minus(discountAmount);

  const tPct = new Decimal(taxRatePct || '0');
  const clampedTax = tPct.isFinite() ? Decimal.max(0, tPct) : new Decimal(0);
  const taxAmount = taxableAmount.times(clampedTax).dividedBy(100);
  const grandTotal = taxableAmount.plus(taxAmount);

  return {
    subtotal: subtotal.toFixed(2),
    discountAmount: discountAmount.toFixed(2),
    taxableAmount: taxableAmount.toFixed(2),
    taxAmount: taxAmount.toFixed(2),
    grandTotal: grandTotal.toFixed(2),
    lineTotals,
  };
}

export function calcBillableSummary(
  sessions: Array<{hours: string; rate: string; billable: boolean}>
): {totalHours: string; billableHours: string; nonBillableHours: string; billableAmount: string} {
  let totalH = new Decimal(0);
  let billH = new Decimal(0);
  let nonBillH = new Decimal(0);
  let amount = new Decimal(0);

  for (const s of sessions) {
    const h = new Decimal(s.hours || '0');
    const r = new Decimal(s.rate || '0');
    const safeH = h.isFinite() && h.gte(0) ? h : new Decimal(0);
    const safeR = r.isFinite() && r.gte(0) ? r : new Decimal(0);
    totalH = totalH.plus(safeH);
    if (s.billable) {
      billH = billH.plus(safeH);
      amount = amount.plus(safeH.times(safeR));
    } else {
      nonBillH = nonBillH.plus(safeH);
    }
  }

  return {
    totalHours: totalH.toFixed(2),
    billableHours: billH.toFixed(2),
    nonBillableHours: nonBillH.toFixed(2),
    billableAmount: amount.toFixed(2),
  };
}

export function calcExpenseLogSummary(
  entries: Array<{amount: string; category: string}>
): {totalAmount: string; byCategory: Array<{category: string; amount: string}>} {
  let total = new Decimal(0);
  const map = new Map<string, Decimal>();
  for (const e of entries) {
    const amt = new Decimal(e.amount || '0');
    const safeAmt = amt.isFinite() && amt.gte(0) ? amt : new Decimal(0);
    const cat = e.category.trim() || 'Uncategorized';
    total = total.plus(safeAmt);
    map.set(cat, (map.get(cat) || new Decimal(0)).plus(safeAmt));
  }
  const byCategory = Array.from(map.entries())
    .sort((a, b) => b[1].comparedTo(a[1]))
    .map(([category, val]) => ({category, amount: val.toFixed(2)}));

  return {totalAmount: total.toFixed(2), byCategory};
}

// =========================================================================
// IN-APP WORKFLOW AUTOMATOR (449)
// =========================================================================

export interface WorkflowRule {
  id: string;
  name: string;
  enabled: boolean;
  trigger: 'task_completed' | 'habit_checked' | 'deadline_overdue' | 'manual_run';
  conditionKeyword: string;
  actionType: 'create_note' | 'create_followup_task' | 'increment_counter';
  actionPayload: string;
}

export function matchWorkflowRules(
  rules: WorkflowRule[],
  trigger: WorkflowRule['trigger'],
  eventText: string
): WorkflowRule[] {
  const lower = eventText.toLowerCase();
  return rules.filter((r) => {
    if (!r.enabled || r.trigger !== trigger) return false;
    const kw = r.conditionKeyword.trim().toLowerCase();
    return !kw || lower.includes(kw);
  });
}
