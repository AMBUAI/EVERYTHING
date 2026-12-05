import Decimal from 'decimal.js';
import {daysBetweenYmd} from '../../utils/batch14Shared';

export type ImpactLevel = 'High' | 'Medium' | 'Low';
export type UrgencyLevel = 'High' | 'Medium' | 'Low';

export interface PriorityResult {
  priority: 'P1 - Critical' | 'P2 - High' | 'P3 - Medium' | 'P4 - Low';
  responseMinutes: number;
  resolutionHours: number;
  escalation: string;
}

export function classifyIncidentPriority(impact: ImpactLevel, urgency: UrgencyLevel): PriorityResult {
  if (impact === 'High' && urgency === 'High') {
    return {priority: 'P1 - Critical', responseMinutes: 15, resolutionHours: 4, escalation: 'Immediate Major Incident Lead & Infra On-Call'};
  }
  if ((impact === 'High' && urgency === 'Medium') || (impact === 'Medium' && urgency === 'High')) {
    return {priority: 'P2 - High', responseMinutes: 30, resolutionHours: 8, escalation: 'L2 Service Desk Lead within 30 mins'};
  }
  if (
    (impact === 'High' && urgency === 'Low') ||
    (impact === 'Medium' && urgency === 'Medium') ||
    (impact === 'Low' && urgency === 'High')
  ) {
    return {priority: 'P3 - Medium', responseMinutes: 120, resolutionHours: 24, escalation: 'Standard L1/L2 Support Queue'};
  }
  return {priority: 'P4 - Low', responseMinutes: 480, resolutionHours: 72, escalation: 'Scheduled Queue / Self-Service Guidance'};
}

export interface TechnicianTaskInput {
  technician: string;
  estHours: number;
  status: string;
}

export interface TechnicianWorkloadRow {
  technician: string;
  activeCount: number;
  activeHours: number;
  overloaded: boolean;
}

export function analyzeTechnicianWorkload(
  tasks: TechnicianTaskInput[],
  dailyCapacityHours = 8
): TechnicianWorkloadRow[] {
  const map = new Map<string, {count: number; hours: Decimal}>();
  for (const t of tasks) {
    if (t.status === 'Resolved' || t.status === 'Closed') continue;
    const name = t.technician.trim() || 'Unassigned';
    const cur = map.get(name) || {count: 0, hours: new Decimal(0)};
    cur.count += 1;
    cur.hours = cur.hours.plus(Math.max(0, Number(t.estHours || 0)));
    map.set(name, cur);
  }
  return Array.from(map.entries()).map(([technician, v]) => {
    const activeHours = Number(v.hours.toFixed(2));
    return {
      technician,
      activeCount: v.count,
      activeHours,
      overloaded: activeHours > dailyCapacityHours,
    };
  });
}

export interface SlaTicketInput {
  ticketRef: string;
  priority: string;
  targetResponseMin: number;
  actualResponseMin: number;
  targetResolutionHr: number;
  actualResolutionHr: number;
}

export function evaluateSlaTargets<T extends SlaTicketInput>(rows: T[]) {
  const evaluated = rows.map((r) => {
    const responseMet = r.actualResponseMin <= r.targetResponseMin;
    const resolutionMet = r.actualResolutionHr <= r.targetResolutionHr;
    return {
      ...r,
      responseMet,
      resolutionMet,
      overallMet: responseMet && resolutionMet,
    };
  });
  const total = evaluated.length;
  const responsePassed = evaluated.filter((e) => e.responseMet).length;
  const resolutionPassed = evaluated.filter((e) => e.resolutionMet).length;
  const overallPassed = evaluated.filter((e) => e.overallMet).length;
  return {
    rows: evaluated,
    total,
    responseRatePct: total > 0 ? Number(new Decimal(responsePassed).div(total).times(100).toFixed(1)) : 0,
    resolutionRatePct: total > 0 ? Number(new Decimal(resolutionPassed).div(total).times(100).toFixed(1)) : 0,
    overallRatePct: total > 0 ? Number(new Decimal(overallPassed).div(total).times(100).toFixed(1)) : 0,
  };
}

export function checkActiveAssetAssignment(
  candidate: {assetTag: string; status: string},
  existing: Array<{id?: string; assetTag: string; status: string}>
): string | null {
  if (candidate.status !== 'Checked Out' && candidate.status !== 'Loaned Out') return null;
  const norm = candidate.assetTag.trim().toUpperCase();
  const conflict = existing.find(
    (e) =>
      e.assetTag.trim().toUpperCase() === norm &&
      (e.status === 'Checked Out' || e.status === 'Loaned Out')
  );
  return conflict ? `Asset ${candidate.assetTag} is already active (${conflict.status}). Mark returned first.` : null;
}

export function calcLicenceUtilization(purchasedSeats: number, assignedSeats: number) {
  const p = Math.max(0, Math.floor(purchasedSeats));
  const a = Math.max(0, Math.floor(assignedSeats));
  const available = p - a;
  const utilizationPct = p > 0 ? Number(new Decimal(a).div(p).times(100).toFixed(1)) : a > 0 ? 100 : 0;
  return {
    purchasedSeats: p,
    assignedSeats: a,
    availableSeats: available,
    overAllocated: a > p,
    utilizationPct,
  };
}

const SECRET_PATTERN =
  /\b(password|passwd|pwd|secret|snmp\s*community|community\s*string|api[_-]?key|access[_-]?token|bearer\s+[a-z0-9._-]+|private\s*key)\b|-----begin\s+(rsa|ec|openssh|pgp|private)\s+key-----/i;

export function validateNetworkRecordNoSecrets(record: Record<string, unknown>): string | null {
  for (const [key, val] of Object.entries(record)) {
    const text = String(val ?? '');
    if (SECRET_PATTERN.test(text)) {
      return `Security Guard: Do NOT store passwords, private keys, SNMP strings, or API tokens (detected in "${key}"). Metadata inventory only.`;
    }
  }
  return null;
}

export function detectMaintenanceOverlap(
  candidate: {systemName: string; dateYmd: string; startHm: string; endHm: string},
  existing: Array<{id?: string; systemName: string; dateYmd: string; startHm: string; endHm: string}>
): string | null {
  const toMin = (hm: string) => {
    const [h, m] = hm.split(':').map(Number);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
  };
  const s = toMin(candidate.startHm);
  const e = toMin(candidate.endHm);
  if (e <= s) return 'End time must be after start time.';
  const sys = candidate.systemName.trim().toUpperCase();
  const conflict = existing.find((ex) => {
    if (ex.systemName.trim().toUpperCase() !== sys || ex.dateYmd !== candidate.dateYmd) return false;
    return Math.max(s, toMin(ex.startHm)) < Math.min(e, toMin(ex.endHm));
  });
  return conflict ? `Maintenance window overlaps with existing ${conflict.startHm}–${conflict.endHm} slot on ${candidate.systemName}.` : null;
}

export function evaluateBackupVerification(
  logs: Array<{systemName: string; verifiedDate: string; outcome: string}>,
  todayYmdStr: string
) {
  const total = logs.length;
  const passed = logs.filter((l) => l.outcome === 'Verified OK').length;
  const failed = logs.filter((l) => l.outcome === 'Verification Failed').length;
  const stale = logs.filter((l) => daysBetweenYmd(l.verifiedDate || todayYmdStr, todayYmdStr) > 30).length;
  return {
    total,
    passed,
    failed,
    staleOver30d: stale,
    passRatePct: total > 0 ? Number(new Decimal(passed).div(total).times(100).toFixed(1)) : 0,
  };
}

export function calcDowntimeAvailability(
  incidents: Array<{serviceName: string; downtimeMinutes: number}>,
  periodHours = 720
) {
  const totalPeriodMinutes = new Decimal(Math.max(1, periodHours)).times(60);
  const totalDowntimeMinutes = incidents.reduce(
    (acc, cur) => acc.plus(Math.max(0, Number(cur.downtimeMinutes || 0))),
    new Decimal(0)
  );
  const clampedDown = Decimal.min(totalDowntimeMinutes, totalPeriodMinutes);
  const uptimeMinutes = totalPeriodMinutes.minus(clampedDown);
  const availabilityPct = Number(uptimeMinutes.div(totalPeriodMinutes).times(100).toFixed(4));
  return {
    totalDowntimeMinutes: Number(totalDowntimeMinutes.toFixed(1)),
    totalDowntimeHours: Number(totalDowntimeMinutes.div(60).toFixed(2)),
    availabilityPct,
  };
}
