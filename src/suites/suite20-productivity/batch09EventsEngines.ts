import Decimal from 'decimal.js';

export type RsvpStatus = 'Invited' | 'Accepted' | 'Declined' | 'Maybe' | 'No response';

export interface EventGuestRecord {
  id: string;
  kind: 'b9_event_guest';
  eventId: string;
  name: string;
  contact: string;
  category: string;
  rsvpStatus: RsvpStatus;
  checkedIn: boolean;
  checkedInAt?: string;
  notes: string;
}

export function summarizeRsvpStatuses(guests: Array<{rsvpStatus: RsvpStatus}>): {
  total: number;
  invited: number;
  accepted: number;
  declined: number;
  maybe: number;
  noResponse: number;
} {
  const counts = {total: guests.length, invited: 0, accepted: 0, declined: 0, maybe: 0, noResponse: 0};
  for (const g of guests) {
    if (g.rsvpStatus === 'Invited') counts.invited++;
    else if (g.rsvpStatus === 'Accepted') counts.accepted++;
    else if (g.rsvpStatus === 'Declined') counts.declined++;
    else if (g.rsvpStatus === 'Maybe') counts.maybe++;
    else counts.noResponse++;
  }
  return counts;
}

export function checkInEventGuest(
  guest: EventGuestRecord,
  nowIso = new Date().toISOString()
): {ok: boolean; duplicate: boolean; message: string; updated: EventGuestRecord} {
  if (guest.checkedIn) {
    return {
      ok: false,
      duplicate: true,
      message: `Duplicate check-in blocked: ${guest.name} already checked in at ${guest.checkedInAt || 'an earlier time'}.`,
      updated: guest,
    };
  }
  const updated: EventGuestRecord = {...guest, checkedIn: true, checkedInAt: nowIso};
  return {
    ok: true,
    duplicate: false,
    message: `${guest.name} checked in at ${nowIso}.`,
    updated,
  };
}

export interface SeatingTablePlan {
  id: string;
  name: string;
  capacity: number;
  guestIds: string[];
}

export function assignGuestToTable(
  tables: SeatingTablePlan[],
  guestId: string,
  targetTableId: string,
  allowMove = false
): {ok: boolean; error?: string; tables: SeatingTablePlan[]} {
  const target = tables.find((t) => t.id === targetTableId);
  if (!target) return {ok: false, error: 'Target table not found.', tables};

  const currentTable = tables.find((t) => t.guestIds.includes(guestId));
  if (currentTable && currentTable.id === targetTableId) {
    return {ok: false, error: `Guest is already assigned to "${currentTable.name}".`, tables};
  }
  if (currentTable && !allowMove) {
    return {
      ok: false,
      error: `Duplicate seating prevented: guest is already seated at "${currentTable.name}". Remove or enable move first.`,
      tables,
    };
  }
  if (target.guestIds.length >= target.capacity) {
    return {
      ok: false,
      error: `Table "${target.name}" is at full capacity (${target.capacity} seats).`,
      tables,
    };
  }

  const next = tables.map((t) => {
    const cleaned = allowMove ? t.guestIds.filter((id) => id !== guestId) : [...t.guestIds];
    if (t.id === targetTableId) return {...t, guestIds: [...cleaned, guestId]};
    return {...t, guestIds: cleaned};
  });
  return {ok: true, tables: next};
}

export interface EventBudgetCategory {
  id: string;
  eventId: string;
  category: string;
  allocated: number;
  estimated: number;
}

export interface EventExpenseItem {
  id: string;
  eventId: string;
  category: string;
  description: string;
  amount: number;
  dateYmd: string;
  paymentStatus: 'Paid' | 'Pending' | 'Deposit';
  notes: string;
}

export function summarizeEventBudget(
  categories: EventBudgetCategory[],
  expenses: EventExpenseItem[]
): {
  totalAllocated: number;
  totalEstimated: number;
  totalActual: number;
  remainingVsAllocated: number;
  rows: Array<{category: string; allocated: number; estimated: number; actual: number; variance: number}>;
} {
  let totalAllocated = new Decimal(0);
  let totalEstimated = new Decimal(0);
  let totalActual = new Decimal(0);

  const actualByCat = new Map<string, Decimal>();
  for (const exp of expenses) {
    const amt = Number.isFinite(exp.amount) ? new Decimal(exp.amount) : new Decimal(0);
    const key = exp.category.trim().toLowerCase();
    actualByCat.set(key, (actualByCat.get(key) || new Decimal(0)).add(amt));
    totalActual = totalActual.add(amt);
  }

  const rows = categories.map((c) => {
    const alloc = Number.isFinite(c.allocated) ? new Decimal(c.allocated) : new Decimal(0);
    const est = Number.isFinite(c.estimated) ? new Decimal(c.estimated) : new Decimal(0);
    const act = actualByCat.get(c.category.trim().toLowerCase()) || new Decimal(0);
    totalAllocated = totalAllocated.add(alloc);
    totalEstimated = totalEstimated.add(est);
    return {
      category: c.category,
      allocated: alloc.toDecimalPlaces(2).toNumber(),
      estimated: est.toDecimalPlaces(2).toNumber(),
      actual: act.toDecimalPlaces(2).toNumber(),
      variance: alloc.sub(act).toDecimalPlaces(2).toNumber(),
    };
  });

  return {
    totalAllocated: totalAllocated.toDecimalPlaces(2).toNumber(),
    totalEstimated: totalEstimated.toDecimalPlaces(2).toNumber(),
    totalActual: totalActual.toDecimalPlaces(2).toNumber(),
    remainingVsAllocated: totalAllocated.sub(totalActual).toDecimalPlaces(2).toNumber(),
    rows,
  };
}

export interface RunOfShowSegment {
  id: string;
  eventId: string;
  title: string;
  startTime: string;
  durationMinutes: number;
  owner: string;
  description: string;
  dependencies: string;
}

function parseClockMinutes(hhmm: string): number | null {
  const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function fmtClockMinutes(totalMin: number): string {
  const wrapped = ((totalMin % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}${totalMin >= 1440 ? ' (+1d)' : ''}`;
}

export function analyzeRunOfShowProgramme(segments: RunOfShowSegment[]): {
  sorted: Array<RunOfShowSegment & {startMin: number; endMin: number; endTimeFormatted: string}>;
  overlaps: Array<{a: RunOfShowSegment; b: RunOfShowSegment; overlapMinutes: number}>;
  finalEndTime: string;
} {
  const parsed = segments
    .map((seg) => {
      const startMin = parseClockMinutes(seg.startTime);
      if (startMin === null) return null;
      const dur = Math.max(1, Math.floor(Number(seg.durationMinutes) || 1));
      const endMin = startMin + dur;
      return {...seg, startMin, endMin, endTimeFormatted: fmtClockMinutes(endMin)};
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => a.startMin - b.startMin);

  const overlaps: Array<{a: RunOfShowSegment; b: RunOfShowSegment; overlapMinutes: number}> = [];
  let maxEnd = 0;

  for (let i = 0; i < parsed.length; i++) {
    if (parsed[i].endMin > maxEnd) maxEnd = parsed[i].endMin;
    for (let j = i + 1; j < parsed.length; j++) {
      if (parsed[j].startMin < parsed[i].endMin) {
        const ov = Math.min(parsed[i].endMin, parsed[j].endMin) - parsed[j].startMin;
        if (ov > 0) overlaps.push({a: parsed[i], b: parsed[j], overlapMinutes: ov});
      }
    }
  }

  return {
    sorted: parsed,
    overlaps,
    finalEndTime: parsed.length ? fmtClockMinutes(maxEnd) : '-',
  };
}

export interface VolunteerShiftEntry {
  id: string;
  eventId: string;
  volunteer: string;
  task: string;
  dateYmd: string;
  startTime: string;
  endTime: string;
  location: string;
  contact: string;
  status: 'Assigned' | 'Confirmed' | 'Completed';
}

export function detectVolunteerOverlaps(assignments: VolunteerShiftEntry[]): Array<{
  a: VolunteerShiftEntry;
  b: VolunteerShiftEntry;
  overlapMinutes: number;
}> {
  const byVol = new Map<string, Array<{item: VolunteerShiftEntry; s: number; e: number}>>();
  for (const a of assignments) {
    const sm = parseClockMinutes(a.startTime);
    const em = parseClockMinutes(a.endTime);
    if (sm === null || em === null || !a.dateYmd) continue;
    const dayMs = new Date(`${a.dateYmd}T00:00:00Z`).getTime();
    if (Number.isNaN(dayMs)) continue;
    const base = Math.floor(dayMs / 60000);
    const dur = em <= sm ? em + 1440 - sm : em - sm;
    const key = a.volunteer.trim().toLowerCase();
    if (!key) continue;
    const arr = byVol.get(key) || [];
    arr.push({item: a, s: base + sm, e: base + sm + dur});
    byVol.set(key, arr);
  }
  const out: Array<{a: VolunteerShiftEntry; b: VolunteerShiftEntry; overlapMinutes: number}> = [];
  for (const list of byVol.values()) {
    list.sort((x, y) => x.s - y.s);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (list[j].s < list[i].e) {
          const ov = Math.min(list[i].e, list[j].e) - list[j].s;
          if (ov > 0) out.push({a: list[i].item, b: list[j].item, overlapMinutes: ov});
        }
      }
    }
  }
  return out;
}

export interface EventEquipmentItem {
  id: string;
  eventId: string;
  item: string;
  requiredQty: number;
  availableQty: number;
  location: string;
  packed: boolean;
  returned: boolean;
}

export function analyzeEquipmentList(items: EventEquipmentItem[]): {
  shortages: Array<EventEquipmentItem & {deficit: number}>;
  unreturned: EventEquipmentItem[];
  packedCount: number;
  totalCount: number;
} {
  const shortages = items
    .filter((it) => it.requiredQty > it.availableQty)
    .map((it) => ({...it, deficit: it.requiredQty - it.availableQty}));
  const unreturned = items.filter((it) => it.packed && !it.returned);
  return {
    shortages,
    unreturned,
    packedCount: items.filter((it) => it.packed).length,
    totalCount: items.length,
  };
}

export function findAvailableAppointmentSlots(params: {
  workStart: string;
  workEnd: string;
  durationMinutes: number;
  bufferMinutes: number;
  busyPeriods: Array<{startTime: string; endTime: string}>;
}): {
  ok: boolean;
  error?: string;
  slots: Array<{startTime: string; endTime: string; minutes: number}>;
} {
  const ws = parseClockMinutes(params.workStart);
  const we = parseClockMinutes(params.workEnd);
  if (ws === null || we === null || we <= ws) {
    return {ok: false, error: 'Working hours end must be after start on the same day (HH:MM).', slots: []};
  }
  const dur = Math.max(5, Math.floor(params.durationMinutes));
  const buf = Math.max(0, Math.floor(params.bufferMinutes));

  // Build sorted merged busy intervals expanded by buffer on both sides
  const rawBusy = params.busyPeriods
    .map((b) => {
      const s = parseClockMinutes(b.startTime);
      const e = parseClockMinutes(b.endTime);
      if (s === null || e === null || e <= s) return null;
      return {s: Math.max(ws, s - buf), e: Math.min(we, e + buf)};
    })
    .filter((x): x is {s: number; e: number} => x !== null && x.e > x.s)
    .sort((a, b) => a.s - b.s);

  const merged: Array<{s: number; e: number}> = [];
  for (const cur of rawBusy) {
    if (!merged.length || cur.s > merged[merged.length - 1].e) {
      merged.push({...cur});
    } else {
      merged[merged.length - 1].e = Math.max(merged[merged.length - 1].e, cur.e);
    }
  }

  const freeWindows: Array<{s: number; e: number}> = [];
  let cursor = ws;
  for (const b of merged) {
    if (b.s > cursor) freeWindows.push({s: cursor, e: b.s});
    cursor = Math.max(cursor, b.e);
  }
  if (we > cursor) freeWindows.push({s: cursor, e: we});

  const slots: Array<{startTime: string; endTime: string; minutes: number}> = [];
  for (const win of freeWindows) {
    let slotStart = win.s;
    while (slotStart + dur <= win.e) {
      slots.push({
        startTime: fmtClockMinutes(slotStart),
        endTime: fmtClockMinutes(slotStart + dur),
        minutes: dur,
      });
      slotStart += dur + buf;
    }
  }

  return {ok: true, slots};
}

export function calcPersonalExpiryCountdown(
  expiryYmd: string,
  leadDays = 30,
  todayYmd = new Date().toISOString().slice(0, 10)
): {daysRemaining: number | null; status: 'Expired' | 'Due Soon' | 'Active' | 'Unknown'} {
  if (!expiryYmd) return {daysRemaining: null, status: 'Unknown'};
  const exp = new Date(`${expiryYmd}T00:00:00Z`).getTime();
  const tod = new Date(`${todayYmd}T00:00:00Z`).getTime();
  if (Number.isNaN(exp) || Number.isNaN(tod)) return {daysRemaining: null, status: 'Unknown'};
  const daysRemaining = Math.floor((exp - tod) / 86400000);
  if (daysRemaining < 0) return {daysRemaining, status: 'Expired'};
  if (daysRemaining <= Math.max(0, leadDays)) return {daysRemaining, status: 'Due Soon'};
  return {daysRemaining, status: 'Active'};
}
