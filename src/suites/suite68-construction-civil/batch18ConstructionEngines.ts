import Decimal from 'decimal.js';
import {daysBetweenYmd} from '../../utils/batch14Shared';

export interface WbsNodeInput {
  id: string;
  code: string;
  title: string;
  parentCode: string;
  level: 'Phase' | 'Activity' | 'Sub-Activity';
  durationDays: number;
  orderIndex: number;
}

export interface WbsHierarchyResult {
  ok: boolean;
  error?: string;
  totalDurationDays: number;
  phaseTotals: Array<{code: string; title: string; durationDays: number; childrenCount: number}>;
  ordered: Array<WbsNodeInput & {depth: number}>;
}

export function buildWbsHierarchy(nodes: WbsNodeInput[]): WbsHierarchyResult {
  const seen = new Set<string>();
  for (const n of nodes) {
    const c = n.code.trim().toUpperCase();
    if (!c) return {ok: false, error: 'Activity code cannot be empty.', totalDurationDays: 0, phaseTotals: [], ordered: []};
    if (seen.has(c)) return {ok: false, error: `Duplicate WBS activity code: ${n.code}`, totalDurationDays: 0, phaseTotals: [], ordered: []};
    seen.add(c);
  }
  const byCode = new Map(nodes.map((n) => [n.code.trim().toUpperCase(), n]));
  const sorted = [...nodes].sort((a, b) => a.orderIndex - b.orderIndex || a.code.localeCompare(b.code));
  const ordered: Array<WbsNodeInput & {depth: number}> = sorted.map((n) => {
    let depth = 0;
    let cur = n.parentCode.trim().toUpperCase();
    const visited = new Set<string>([n.code.trim().toUpperCase()]);
    while (cur && byCode.has(cur) && !visited.has(cur) && depth < 5) {
      visited.add(cur);
      depth++;
      cur = byCode.get(cur)!.parentCode.trim().toUpperCase();
    }
    return {...n, depth};
  });

  const phases = sorted.filter((n) => !n.parentCode.trim() || n.level === 'Phase');
  const phaseTotals = phases.map((p) => {
    const pCode = p.code.trim().toUpperCase();
    const children = sorted.filter((c) => c.parentCode.trim().toUpperCase() === pCode);
    const childSum = children.reduce((acc, c) => acc + Math.max(0, Number(c.durationDays) || 0), 0);
    return {
      code: p.code,
      title: p.title,
      durationDays: children.length > 0 ? childSum : Math.max(0, Number(p.durationDays) || 0),
      childrenCount: children.length,
    };
  });
  const totalDurationDays = phaseTotals.length > 0
    ? phaseTotals.reduce((acc, p) => acc + p.durationDays, 0)
    : sorted.reduce((acc, n) => acc + Math.max(0, Number(n.durationDays) || 0), 0);

  return {ok: true, totalDurationDays, phaseTotals, ordered};
}

export interface BoqItemInput {
  id: string;
  section: string;
  itemCode: string;
  description: string;
  unit: string;
  quantity: number;
  rate: number;
}

export interface BoqCalculationResult {
  lineItems: Array<BoqItemInput & {amount: number}>;
  sectionSubtotals: Array<{section: string; subtotal: number; itemCount: number}>;
  grandTotal: number;
}

export function calcBoqTotals(items: BoqItemInput[]): BoqCalculationResult {
  const secMap = new Map<string, {subtotal: Decimal; count: number}>();
  let grand = new Decimal(0);
  const lineItems = items.map((it) => {
    const amt = new Decimal(Math.max(0, Number(it.quantity) || 0)).mul(Math.max(0, Number(it.rate) || 0));
    grand = grand.plus(amt);
    const sec = it.section.trim() || 'General';
    const prev = secMap.get(sec) || {subtotal: new Decimal(0), count: 0};
    secMap.set(sec, {subtotal: prev.subtotal.plus(amt), count: prev.count + 1});
    return {...it, amount: Number(amt.toFixed(2))};
  });
  const sectionSubtotals = Array.from(secMap.entries()).map(([section, data]) => ({
    section,
    subtotal: Number(data.subtotal.toFixed(2)),
    itemCount: data.count,
  }));
  return {lineItems, sectionSubtotals, grandTotal: Number(grand.toFixed(2))};
}

export interface TakeoffInput {
  elementGroup: string;
  mode: 'length' | 'area' | 'volume';
  length: number;
  width: number;
  height: number;
  count: number;
  wastagePct: number;
  unitLabel: string;
}

export interface TakeoffResult {
  ok: boolean;
  error?: string;
  netQuantity: number;
  wastageQuantity: number;
  grossQuantity: number;
  unitLabel: string;
  assumptions: string;
}

export function calcMaterialTakeoff(input: TakeoffInput): TakeoffResult {
  const l = Math.max(0, Number(input.length) || 0);
  const w = Math.max(0, Number(input.width) || 0);
  const h = Math.max(0, Number(input.height) || 0);
  const c = Math.max(1, Number(input.count) || 1);
  const waste = Math.max(0, Math.min(100, Number(input.wastagePct) || 0));
  if (l <= 0) return {ok: false, error: 'Length must be greater than zero.', netQuantity: 0, wastageQuantity: 0, grossQuantity: 0, unitLabel: input.unitLabel, assumptions: ''};
  let perUnit = new Decimal(l);
  if (input.mode === 'area') perUnit = perUnit.mul(Math.max(0.0001, w));
  if (input.mode === 'volume') perUnit = perUnit.mul(Math.max(0.0001, w)).mul(Math.max(0.0001, h));
  const net = perUnit.mul(c);
  const wastage = net.mul(waste).div(100);
  const gross = net.plus(wastage);
  return {
    ok: true,
    netQuantity: Number(net.toFixed(3)),
    wastageQuantity: Number(wastage.toFixed(3)),
    grossQuantity: Number(gross.toFixed(3)),
    unitLabel: input.unitLabel,
    assumptions: `Uniform ${input.mode} geometry (${c} identical element${c > 1 ? 's' : ''}) plus ${waste}% configurable wastage allowance; site tolerances not included.`,
  };
}

export interface LabourEstimateInput {
  trade: string;
  workQuantity: number;
  productivityUnitsPerHour: number;
  hourlyRate: number;
  actualHoursWorked?: number;
}

export interface LabourEstimateResult {
  ok: boolean;
  error?: string;
  estimatedWorkerHours: number;
  estimatedCost: number;
  actualHours: number;
  actualCost: number;
  hoursVariance: number;
  costVariance: number;
  assumptions: string;
}

export function calcLabourEstimate(input: LabourEstimateInput): LabourEstimateResult {
  const qty = Number(input.workQuantity);
  const prod = Number(input.productivityUnitsPerHour);
  const rate = Math.max(0, Number(input.hourlyRate) || 0);
  if (!Number.isFinite(qty) || qty < 0 || !Number.isFinite(prod) || prod <= 0) {
    return {
      ok: false,
      error: 'Work quantity must be non-negative and productivity rate must be > 0.',
      estimatedWorkerHours: 0,
      estimatedCost: 0,
      actualHours: 0,
      actualCost: 0,
      hoursVariance: 0,
      costVariance: 0,
      assumptions: '',
    };
  }
  const estHrs = new Decimal(qty).div(prod);
  const estCost = estHrs.mul(rate);
  const actHrs = new Decimal(Math.max(0, Number(input.actualHoursWorked) || 0));
  const actCost = actHrs.mul(rate);
  return {
    ok: true,
    estimatedWorkerHours: Number(estHrs.toFixed(2)),
    estimatedCost: Number(estCost.toFixed(2)),
    actualHours: Number(actHrs.toFixed(2)),
    actualCost: Number(actCost.toFixed(2)),
    hoursVariance: Number(actHrs.minus(estHrs).toFixed(2)),
    costVariance: Number(actCost.minus(estCost).toFixed(2)),
    assumptions: `Assumes steady output of ${prod} units/worker-hour for ${input.trade || 'trade'} at ${rate.toFixed(2)}/hr without weather or rework interruptions.`,
  };
}

export interface EquipmentAllocationRecord {
  id: string;
  equipmentName: string;
  startDate: string;
  endDate: string;
  allocatedHoursPerDay?: number;
}

export function detectEquipmentOverlaps(
  candidate: {id?: string; equipmentName: string; startDate: string; endDate: string},
  existing: EquipmentAllocationRecord[]
): EquipmentAllocationRecord[] {
  const key = candidate.equipmentName.trim().toLowerCase();
  return existing.filter((it) => {
    if (candidate.id && it.id === candidate.id) return false;
    if (it.equipmentName.trim().toLowerCase() !== key) return false;
    return it.startDate <= candidate.endDate && candidate.startDate <= it.endDate;
  });
}

export interface ScheduleTaskInput {
  id: string;
  taskCode: string;
  title: string;
  startDate: string;
  durationDays: number;
  dependsOnCode?: string;
  baselineDurationDays?: number;
  completedPct: number;
}

export interface ComputedScheduleTask extends ScheduleTaskInput {
  computedStartDate: string;
  computedEndDate: string;
  isOverdue: boolean;
  baselineVarianceDays: number;
  startOffsetDays: number;
}

function addDaysYmd(ymd: string, delta: number): string {
  const dt = new Date(`${ymd}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return ymd;
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

export function calcGanttSchedule(tasks: ScheduleTaskInput[], referenceYmd: string): ComputedScheduleTask[] {
  const byCode = new Map<string, ScheduleTaskInput>();
  for (const t of tasks) byCode.set(t.taskCode.trim().toUpperCase(), t);

  const computedEndMap = new Map<string, string>();
  const resolveStart = (t: ScheduleTaskInput, seen = new Set<string>()): string => {
    const dep = (t.dependsOnCode || '').trim().toUpperCase();
    if (!dep || !byCode.has(dep) || seen.has(dep)) return t.startDate;
    seen.add(dep);
    if (!computedEndMap.has(dep)) {
      const parent = byCode.get(dep)!;
      const pStart = resolveStart(parent, seen);
      const pEnd = addDaysYmd(pStart, Math.max(1, Number(parent.durationDays) || 1));
      computedEndMap.set(dep, pEnd);
    }
    const parentEnd = computedEndMap.get(dep)!;
    return parentEnd > t.startDate ? parentEnd : t.startDate;
  };

  const rows = tasks.map((t) => {
    const start = resolveStart(t);
    const dur = Math.max(1, Number(t.durationDays) || 1);
    const end = addDaysYmd(start, dur);
    computedEndMap.set(t.taskCode.trim().toUpperCase(), end);
    const isOverdue = t.completedPct < 100 && end < referenceYmd;
    const baseDur = Number(t.baselineDurationDays ?? dur);
    return {
      ...t,
      computedStartDate: start,
      computedEndDate: end,
      isOverdue,
      baselineVarianceDays: dur - baseDur,
      startOffsetDays: 0,
    };
  });

  if (rows.length === 0) return [];
  const minStart = rows.reduce((m, r) => (r.computedStartDate < m ? r.computedStartDate : m), rows[0].computedStartDate);
  return rows.map((r) => ({
    ...r,
    startOffsetDays: Math.max(0, daysBetweenYmd(minStart, r.computedStartDate)),
  }));
}

export interface ProgressLineInput {
  item: string;
  plannedQty: number;
  completedQty: number;
}

export function calcProgressSummary(lines: ProgressLineInput[]) {
  let sumPlanned = 0;
  let sumCompleted = 0;
  const rows = lines.map((l) => {
    const p = Math.max(0, Number(l.plannedQty) || 0);
    const c = Math.max(0, Number(l.completedQty) || 0);
    sumPlanned += p;
    sumCompleted += c;
    const pct = p > 0 ? Number(new Decimal(c).div(p).mul(100).toFixed(1)) : 0;
    return {...l, pctComplete: pct};
  });
  const overallPct = sumPlanned > 0 ? Number(new Decimal(sumCompleted).div(sumPlanned).mul(100).toFixed(1)) : 0;
  return {rows, totalPlanned: sumPlanned, totalCompleted: sumCompleted, overallPct};
}

export interface PaymentCertificateInput {
  grossWorkToDate: number;
  previousCertified: number;
  deductions: number;
  retentionPct: number;
}

export function calcPaymentCertificate(input: PaymentCertificateInput) {
  const gross = new Decimal(Math.max(0, Number(input.grossWorkToDate) || 0));
  const prev = new Decimal(Math.max(0, Number(input.previousCertified) || 0));
  const ded = new Decimal(Math.max(0, Number(input.deductions) || 0));
  const retPct = Math.max(0, Math.min(50, Number(input.retentionPct) || 0));
  const retentionAmount = gross.mul(retPct).div(100);
  const netCumulativeCertified = Decimal.max(0, gross.minus(retentionAmount).minus(ded));
  const currentNetPayable = netCumulativeCertified.minus(prev);
  return {
    grossWorkToDate: Number(gross.toFixed(2)),
    retentionAmount: Number(retentionAmount.toFixed(2)),
    deductions: Number(ded.toFixed(2)),
    netCumulativeCertified: Number(netCumulativeCertified.toFixed(2)),
    previousCertified: Number(prev.toFixed(2)),
    currentNetPayable: Number(currentNetPayable.toFixed(2)),
    statusNotice: 'DRAFT WORKSHEET — Pending formal contract administrator certification & signature.',
  };
}

export function calcRetentionSummary(entries: Array<{retainedAmount: number; releasedAmount: number}>) {
  let retained = new Decimal(0);
  let released = new Decimal(0);
  for (const e of entries) {
    retained = retained.plus(Math.max(0, Number(e.retainedAmount) || 0));
    released = released.plus(Math.max(0, Number(e.releasedAmount) || 0));
  }
  const outstanding = Decimal.max(0, retained.minus(released));
  return {
    totalRetained: Number(retained.toFixed(2)),
    totalReleased: Number(released.toFixed(2)),
    outstandingBalance: Number(outstanding.toFixed(2)),
  };
}

export function calcMaterialVariance(params: {issuedQty: number; returnedQty: number; estimatedQty: number}) {
  const issued = new Decimal(Math.max(0, Number(params.issuedQty) || 0));
  const returned = new Decimal(Math.max(0, Number(params.returnedQty) || 0));
  const est = new Decimal(Math.max(0, Number(params.estimatedQty) || 0));
  const netConsumed = Decimal.max(0, issued.minus(returned));
  const variance = netConsumed.minus(est);
  const variancePct = est.gt(0) ? Number(variance.div(est).mul(100).toFixed(1)) : 0;
  return {
    netConsumed: Number(netConsumed.toFixed(2)),
    variance: Number(variance.toFixed(2)),
    variancePct,
    overEstimate: variance.gt(0),
  };
}

export function calcCostToComplete(params: {
  originalBudget: number;
  approvedVariations: number;
  actualSpendToDate: number;
  estimatedRemainingCost: number;
}) {
  const orig = new Decimal(Math.max(0, Number(params.originalBudget) || 0));
  const vars = new Decimal(Number(params.approvedVariations) || 0);
  const revisedBudget = orig.plus(vars);
  const actual = new Decimal(Math.max(0, Number(params.actualSpendToDate) || 0));
  const etc = new Decimal(Math.max(0, Number(params.estimatedRemainingCost) || 0));
  const eac = actual.plus(etc);
  const budgetVariance = revisedBudget.minus(eac);
  return {
    revisedBudget: Number(revisedBudget.toFixed(2)),
    actualSpendToDate: Number(actual.toFixed(2)),
    estimatedRemainingCost: Number(etc.toFixed(2)),
    projectedFinalCostEac: Number(eac.toFixed(2)),
    budgetVariance: Number(budgetVariance.toFixed(2)),
    overrunRisk: budgetVariance.lt(0),
  };
}
