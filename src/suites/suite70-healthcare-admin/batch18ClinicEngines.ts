import Decimal from 'decimal.js';
import {daysBetweenYmd} from '../../utils/batch14Shared';
import {hmToMinutes} from '../suite69-aviation-maritime/batch18AviationMaritimeEngines';

export function checkDuplicatePatientRef(
  candidate: {id?: string; patientRef: string; phone?: string},
  existing: Array<{id: string; patientRef: string; phone?: string}>
): string | null {
  const ref = candidate.patientRef.trim().toLowerCase();
  const ph = (candidate.phone || '').replace(/\s+/g, '');
  for (const e of existing) {
    if (candidate.id && e.id === candidate.id) continue;
    if (e.patientRef.trim().toLowerCase() === ref) {
      return `Duplicate internal patient reference "${candidate.patientRef}".`;
    }
    if (ph && (e.phone || '').replace(/\s+/g, '') === ph) {
      return `Warning: Phone number "${candidate.phone}" already exists under patient ref ${e.patientRef}.`;
    }
  }
  return null;
}

export function detectClinicSlotOverlap(
  candidate: {id?: string; resourceName: string; dateYmd: string; startHm: string; endHm: string},
  existing: Array<{id: string; resourceName: string; dateYmd: string; startHm: string; endHm: string}>
): string | null {
  const s1 = hmToMinutes(candidate.startHm);
  const e1 = hmToMinutes(candidate.endHm);
  if (!Number.isFinite(s1) || !Number.isFinite(e1) || e1 <= s1) {
    return 'End time must be strictly after start time.';
  }
  const key = candidate.resourceName.trim().toLowerCase();
  const conflict = existing.find((it) => {
    if (candidate.id && it.id === candidate.id) return false;
    if (it.resourceName.trim().toLowerCase() !== key || it.dateYmd !== candidate.dateYmd) return false;
    const s2 = hmToMinutes(it.startHm);
    const e2 = hmToMinutes(it.endHm);
    return Number.isFinite(s2) && Number.isFinite(e2) && s1 < e2 && s2 < e1;
  });
  return conflict ? `Schedule conflict for ${candidate.resourceName} on ${candidate.dateYmd} (${conflict.startHm}–${conflict.endHm}).` : null;
}

export function evaluateInventoryStatus(params: {qtyOnHand: number; reorderThreshold: number; expiryYmd?: string; todayYmd: string}) {
  const lowStock = Number(params.qtyOnHand || 0) <= Number(params.reorderThreshold || 0);
  const daysToExpiry = params.expiryYmd ? daysBetweenYmd(params.todayYmd, params.expiryYmd) : null;
  const expiryState = daysToExpiry === null ? 'None' : daysToExpiry < 0 ? 'Expired' : daysToExpiry <= 30 ? 'Expiring Soon (FEFO Priority)' : 'OK';
  return {lowStock, daysToExpiry, expiryState};
}

export function calcClinicBillingSummary(rows: Array<{billedAmount: number; paidAmount: number}>) {
  let billed = new Decimal(0);
  let paid = new Decimal(0);
  for (const r of rows) {
    billed = billed.plus(Math.max(0, Number(r.billedAmount) || 0));
    paid = paid.plus(Math.max(0, Number(r.paidAmount) || 0));
  }
  const outstanding = Decimal.max(0, billed.minus(paid));
  return {
    totalBilled: Number(billed.toFixed(2)),
    totalPaid: Number(paid.toFixed(2)),
    totalOutstanding: Number(outstanding.toFixed(2)),
  };
}

export interface ClinicVisitMetricRow {
  department: string;
  status: 'Completed' | 'Cancelled' | 'No-Show';
  checkInHm: string;
  seenHm: string;
}

export function analyzeClinicOperationsMetrics(rows: ClinicVisitMetricRow[]) {
  const total = rows.length;
  const completed = rows.filter((r) => r.status === 'Completed');
  const cancelled = rows.filter((r) => r.status === 'Cancelled').length;
  const noShow = rows.filter((r) => r.status === 'No-Show').length;

  const waitTimes = completed
    .map((r) => hmToMinutes(r.seenHm) - hmToMinutes(r.checkInHm))
    .filter((m) => Number.isFinite(m) && m >= 0);

  const avgWaitMin = waitTimes.length > 0 ? Number(new Decimal(waitTimes.reduce((a, b) => a + b, 0)).div(waitTimes.length).toFixed(1)) : 0;
  const attendanceRatePct = total > 0 ? Number(new Decimal(completed.length).div(total).mul(100).toFixed(1)) : 0;
  const cancellationRatePct = total > 0 ? Number(new Decimal(cancelled + noShow).div(total).mul(100).toFixed(1)) : 0;

  const deptCounts = new Map<string, number>();
  for (const r of rows) {
    const d = r.department.trim() || 'General';
    deptCounts.set(d, (deptCounts.get(d) || 0) + 1);
  }
  const byDepartment = Array.from(deptCounts.entries()).map(([department, count]) => ({department, count}));

  return {
    totalAppointments: total,
    completedCount: completed.length,
    cancelledCount: cancelled,
    noShowCount: noShow,
    attendanceRatePct,
    cancellationRatePct,
    avgWaitMin,
    byDepartment,
  };
}
