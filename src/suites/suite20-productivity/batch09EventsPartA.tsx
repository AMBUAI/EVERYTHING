import React, {useEffect, useMemo, useRef, useState} from 'react';
import jsQR from 'jsqr';
import {PDFDocument, StandardFonts, rgb} from 'pdf-lib';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {parseCsvRfc4180, serializeCsvRfc4180} from '../suite15-files/batch09FileDataEngines';
import {generateStructuredPdf, toWinAnsiSafe} from '../suite27-business/batch09BizEngines';
import {
  analyzeEquipmentList,
  analyzeRunOfShowProgramme,
  assignGuestToTable,
  checkInEventGuest,
  detectVolunteerOverlaps,
  summarizeEventBudget,
  summarizeRsvpStatuses,
  type EventBudgetCategory,
  type EventEquipmentItem,
  type EventExpenseItem,
  type EventGuestRecord,
  type RsvpStatus,
  type RunOfShowSegment,
  type SeatingTablePlan,
  type VolunteerShiftEntry,
} from './batch09EventsEngines';

export function genEventId(prefix: string): string {
  const arr = new Uint32Array(2);
  crypto.getRandomValues(arr);
  return `${prefix}_${Date.now().toString(36)}_${arr[0].toString(36)}`;
}

export const todayYmdLocal = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const inputCls =
  'w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100';
const btnPrimaryCls =
  'h-10 px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-40';
const btnGhostCls =
  'h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800';

export interface EventPlannerRec {
  id: string;
  kind: 'b9_event';
  name: string;
  dateYmd: string;
  startTime: string;
  endTime: string;
  venue: string;
  organiser: string;
  description: string;
  notes: string;
  updatedAt: number;
}

export interface EventBudgetCatRec extends EventBudgetCategory {
  kind: 'b9_event_budget';
}

export interface EventExpenseRec extends EventExpenseItem {
  kind: 'b9_event_expense';
}

export interface EventSupplierRec {
  id: string;
  kind: 'b9_event_supplier';
  eventId: string;
  category: string;
  vendorName: string;
  contact: string;
  quotedPrice: number;
  bookingStatus: 'Enquired' | 'Quoted' | 'Booked' | 'Paid' | 'Cancelled';
  notes: string;
}

export interface EventRosRec extends RunOfShowSegment {
  kind: 'b9_event_ros';
}

export interface EventVolunteerRec extends VolunteerShiftEntry {
  kind: 'b9_event_volunteer';
}

export interface EventEquipmentRec extends EventEquipmentItem {
  kind: 'b9_event_equipment';
}

export type EventChecklistPhase = 'Before Event' | 'Event Day' | 'During Event' | 'After Event';

export interface EventChecklistRec {
  id: string;
  kind: 'b9_event_checklist';
  eventId: string;
  phase: EventChecklistPhase;
  title: string;
  deadlineYmd: string;
  assignee: string;
  done: boolean;
}

export interface EventChecklistTemplateRec {
  id: string;
  kind: 'b9_event_checklist_tpl';
  name: string;
  items: Array<{phase: EventChecklistPhase; title: string; assignee: string}>;
}

export interface EventSeatingDoc {
  id: string;
  kind: 'b9_event_seating';
  eventId: string;
  tables: SeatingTablePlan[];
}

function useEventPicker() {
  const [events, setEvents] = useState<EventPlannerRec[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>('');

  const reloadEvents = async () => {
    const all = await dbGetAll<{id: string; kind?: string}>('toolState');
    const list = all
      .filter((x): x is EventPlannerRec => x.kind === 'b9_event')
      .sort((a, b) => a.dateYmd.localeCompare(b.dateYmd));
    setEvents(list);
    setSelectedEventId((prev) => {
      if (prev && list.some((e) => e.id === prev)) return prev;
      return list[0]?.id || 'default-event';
    });
  };

  useEffect(() => {
    void reloadEvents();
  }, []);

  return {events, selectedEventId, setSelectedEventId, reloadEvents};
}

// #876 Event Planner
const EventPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [events, setEvents] = useState<EventPlannerRec[]>([]);
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [calMonth, setCalMonth] = useState<string>(todayYmdLocal().slice(0, 7));
  const [editId, setEditId] = useState<string>('');
  const [name, setName] = useState('');
  const [dateYmd, setDateYmd] = useState(todayYmdLocal());
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('17:00');
  const [venue, setVenue] = useState('');
  const [organiser, setOrganiser] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [msg, setMsg] = useState('');

  const load = async () => {
    const all = await dbGetAll<{id: string; kind?: string}>('toolState');
    setEvents(
      all
        .filter((x): x is EventPlannerRec => x.kind === 'b9_event')
        .sort((a, b) => a.dateYmd.localeCompare(b.dateYmd))
    );
  };

  useEffect(() => {
    void load();
  }, []);

  const resetForm = () => {
    setEditId('');
    setName('');
    setDateYmd(todayYmdLocal());
    setStartTime('09:00');
    setEndTime('17:00');
    setVenue('');
    setOrganiser('');
    setDescription('');
    setNotes('');
  };

  const saveEvent = async () => {
    if (!name.trim() || !dateYmd) {
      setMsg('Event name and date are required.');
      return;
    }
    const rec: EventPlannerRec = {
      id: editId || genEventId('ev'),
      kind: 'b9_event',
      name: name.trim(),
      dateYmd,
      startTime,
      endTime,
      venue: venue.trim(),
      organiser: organiser.trim(),
      description: description.trim(),
      notes: notes.trim(),
      updatedAt: Date.now(),
    };
    await dbPut('toolState', rec);
    setMsg(editId ? 'Event updated locally.' : 'Event saved to local register.');
    resetForm();
    await load();
  };

  const startEdit = (ev: EventPlannerRec) => {
    setEditId(ev.id);
    setName(ev.name);
    setDateYmd(ev.dateYmd);
    setStartTime(ev.startTime);
    setEndTime(ev.endTime);
    setVenue(ev.venue);
    setOrganiser(ev.organiser);
    setDescription(ev.description);
    setNotes(ev.notes);
  };

  const removeEvent = async (id: string) => {
    await dbDelete('toolState', id);
    if (editId === id) resetForm();
    await load();
  };

  const calendarCells = useMemo(() => {
    const [yrStr, moStr] = calMonth.split('-');
    const yr = Number(yrStr) || 2026;
    const mo = (Number(moStr) || 1) - 1;
    const firstDay = new Date(Date.UTC(yr, mo, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(yr, mo + 1, 0)).getUTCDate();
    const cells: Array<{day: number | null; ymd: string; items: EventPlannerRec[]}> = [];
    for (let i = 0; i < firstDay; i++) cells.push({day: null, ymd: '', items: []});
    for (let d = 1; d <= daysInMonth; d++) {
      const ymd = `${yr}-${String(mo + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({day: d, ymd, items: events.filter((e) => e.dateYmd === ymd)});
    }
    return cells;
  }, [calMonth, events]);

  const shiftMonth = (delta: number) => {
    const [y, m] = calMonth.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
    setCalMonth(`${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">{editId ? 'Edit Event' : 'Create Event'}</h3>
            <div className="flex gap-2">
              <button
                onClick={() => setViewMode('list')}
                className={viewMode === 'list' ? btnPrimaryCls : btnGhostCls}
              >
                List View ({events.length})
              </button>
              <button
                onClick={() => setViewMode('calendar')}
                className={viewMode === 'calendar' ? btnPrimaryCls : btnGhostCls}
              >
                Calendar Grid
              </button>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Event Name *</label>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Annual Community Summit" className={inputCls} />
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Date *</label>
              <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className={`${inputCls} font-mono`} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Start</label>
                <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={`${inputCls} font-mono`} />
              </div>
              <div>
                <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">End</label>
                <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className={`${inputCls} font-mono`} />
              </div>
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Venue / Location</label>
              <input value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="Town Hall Main Auditorium" className={inputCls} />
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Organiser</label>
              <input value={organiser} onChange={(e) => setOrganiser(e.target.value)} placeholder="Organising Committee" className={inputCls} />
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Description</label>
              <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Brief overview" className={inputCls} />
            </div>
            <div className="sm:col-span-2">
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Notes</label>
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Access instructions, dress code, or prep notes" className={inputCls} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => void saveEvent()} className={btnPrimaryCls}>
              {editId ? 'Update Event' : 'Save Event'}
            </button>
            {editId && (
              <button onClick={resetForm} className={btnGhostCls}>
                Cancel Edit
              </button>
            )}
            {msg && <span className="text-slate-600 dark:text-slate-300">{msg}</span>}
          </div>
        </div>

        {viewMode === 'list' ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <h4 className="font-semibold mb-3">Saved Events ({events.length})</h4>
            {events.length === 0 ? (
              <p className="text-slate-500">No events planned yet. Create an event above to link guests, budgets, seating, and schedules.</p>
            ) : (
              <div className="space-y-2">
                {events.map((ev) => (
                  <div key={ev.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="font-semibold text-sm">{ev.name}</div>
                      <div className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {ev.dateYmd} · {ev.startTime || '--:--'}–{ev.endTime || '--:--'} {ev.venue ? `· ${ev.venue}` : ''}
                      </div>
                      {(ev.organiser || ev.description) && (
                        <div className="text-slate-600 dark:text-slate-300">
                          {ev.organiser ? `Organiser: ${ev.organiser}` : ''}{ev.organiser && ev.description ? ' — ' : ''}{ev.description}
                        </div>
                      )}
                      {ev.notes && <div className="text-slate-500">{ev.notes}</div>}
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => startEdit(ev)} className={btnGhostCls}>Edit</button>
                      <button onClick={() => void removeEvent(ev.id)} className={btnGhostCls}>Delete</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <button onClick={() => shiftMonth(-1)} className={btnGhostCls}>Prev Month</button>
              <div className="font-mono font-semibold text-sm">{calMonth}</div>
              <button onClick={() => shiftMonth(1)} className={btnGhostCls}>Next Month</button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center font-semibold text-slate-500">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="py-1">{d}</div>)}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {calendarCells.map((cell, idx) => (
                <div
                  key={idx}
                  className="min-h-[78px] p-1.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50"
                >
                  {cell.day !== null && (
                    <>
                      <div className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-400">{cell.day}</div>
                      <div className="mt-1 space-y-1">
                        {cell.items.map((ev) => (
                          <button
                            key={ev.id}
                            onClick={() => startEdit(ev)}
                            className="w-full text-left px-1.5 py-0.5 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[10px] truncate"
                            title={`${ev.name} (${ev.startTime})`}
                          >
                            {ev.startTime} {ev.name}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #877 Event Guest Register
const EventGuestRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {events, selectedEventId, setSelectedEventId} = useEventPicker();
  const [guests, setGuests] = useState<EventGuestRecord[]>([]);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [category, setCategory] = useState('General');
  const [rsvpStatus, setRsvpStatus] = useState<RsvpStatus>('Invited');
  const [notes, setNotes] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const loadGuests = async () => {
    const all = await dbGetAll<{id: string; kind?: string}>('toolState');
    setGuests(all.filter((x): x is EventGuestRecord => x.kind === 'b9_event_guest'));
  };

  useEffect(() => {
    void loadGuests();
  }, []);

  const scoped = useMemo(() => {
    return guests
      .filter((g) => g.eventId === selectedEventId)
      .filter((g) => catFilter === 'All' || g.category === catFilter)
      .filter((g) => {
        const q = search.trim().toLowerCase();
        return !q || g.name.toLowerCase().includes(q) || g.contact.toLowerCase().includes(q) || g.notes.toLowerCase().includes(q);
      });
  }, [guests, selectedEventId, catFilter, search]);

  const categories = useMemo(
    () => Array.from(new Set(guests.filter((g) => g.eventId === selectedEventId).map((g) => g.category).filter(Boolean))),
    [guests, selectedEventId]
  );

  const addGuest = async () => {
    if (!name.trim()) {
      setStatusMsg('Guest name is required.');
      return;
    }
    const rec: EventGuestRecord = {
      id: genEventId('gst'),
      kind: 'b9_event_guest',
      eventId: selectedEventId || 'default-event',
      name: name.trim(),
      contact: contact.trim(),
      category: category.trim() || 'General',
      rsvpStatus,
      checkedIn: false,
      notes: notes.trim(),
    };
    await dbPut('toolState', rec);
    setName('');
    setContact('');
    setNotes('');
    setStatusMsg('Guest added.');
    await loadGuests();
  };

  const importCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const rows = parseCsvRfc4180(text);
    if (rows.length < 2) {
      setStatusMsg('CSV needs a header row and at least one guest row.');
      return;
    }
    const hdr = rows[0].map((h) => h.trim().toLowerCase());
    const idxName = hdr.findIndex((h) => h.includes('name'));
    const idxContact = hdr.findIndex((h) => h.includes('contact') || h.includes('email') || h.includes('phone'));
    const idxCat = hdr.findIndex((h) => h.includes('cat'));
    const idxRsvp = hdr.findIndex((h) => h.includes('rsvp') || h.includes('status'));
    const idxNotes = hdr.findIndex((h) => h.includes('note'));
    if (idxName < 0) {
      setStatusMsg('CSV must include a Name column.');
      return;
    }
    let added = 0;
    for (const r of rows.slice(1)) {
      const n = (r[idxName] || '').trim();
      if (!n) continue;
      const rawRsvp = idxRsvp >= 0 ? (r[idxRsvp] || '').trim() : 'Invited';
      const validRsvp: RsvpStatus = (['Invited', 'Accepted', 'Declined', 'Maybe', 'No response'] as const).includes(
        rawRsvp as RsvpStatus
      )
        ? (rawRsvp as RsvpStatus)
        : 'Invited';
      await dbPut('toolState', {
        id: genEventId('gst'),
        kind: 'b9_event_guest',
        eventId: selectedEventId || 'default-event',
        name: n,
        contact: idxContact >= 0 ? (r[idxContact] || '').trim() : '',
        category: idxCat >= 0 && r[idxCat]?.trim() ? r[idxCat].trim() : 'General',
        rsvpStatus: validRsvp,
        checkedIn: false,
        notes: idxNotes >= 0 ? (r[idxNotes] || '').trim() : '',
      } satisfies EventGuestRecord);
      added++;
    }
    setStatusMsg(`Imported ${added} guest(s) from CSV.`);
    e.target.value = '';
    await loadGuests();
  };

  const exportCsv = () => {
    const csv = serializeCsvRfc4180([
      ['ID', 'Name', 'Contact', 'Category', 'RSVP Status', 'Checked In', 'Checked In At', 'Notes'],
      ...scoped.map((g) => [
        g.id,
        g.name,
        g.contact,
        g.category,
        g.rsvpStatus,
        g.checkedIn ? 'Yes' : 'No',
        g.checkedInAt || '',
        g.notes,
      ]),
    ]);
    downloadText(csv, `event-guests-${selectedEventId}.csv`, 'text/csv;charset=utf-8');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Active Event</label>
              <select value={selectedEventId} onChange={(e) => setSelectedEventId(e.target.value)} className={inputCls}>
                {events.length === 0 && <option value="default-event">Default Unlinked Event</option>}
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>{ev.name} ({ev.dateYmd})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Search Guests</label>
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, contact, notes" className={inputCls} />
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Filter Category</label>
              <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className={inputCls}>
                <option value="All">All Categories</option>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-5 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Guest Name *" className={inputCls} />
            <input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Email or Phone" className={inputCls} />
            <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category (VIP / Family / Speaker)" className={inputCls} />
            <select value={rsvpStatus} onChange={(e) => setRsvpStatus(e.target.value as RsvpStatus)} className={inputCls}>
              {(['Invited', 'Accepted', 'Declined', 'Maybe', 'No response'] as const).map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Dietary / Notes" className={inputCls} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => void addGuest()} className={btnPrimaryCls}>Add Guest</button>
            <label className={`${btnGhostCls} inline-flex items-center cursor-pointer`}>
              Import CSV
              <input type="file" accept=".csv,text/csv" onChange={(e) => void importCsv(e)} className="hidden" />
            </label>
            <button onClick={exportCsv} disabled={scoped.length === 0} className={btnGhostCls}>Export CSV</button>
            {statusMsg && <span className="text-slate-600 dark:text-slate-300">{statusMsg}</span>}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3">Contact</th>
                <th className="py-2 pr-3">Category</th>
                <th className="py-2 pr-3">RSVP</th>
                <th className="py-2 pr-3">Attendance</th>
                <th className="py-2 pr-3">Notes</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {scoped.length === 0 ? (
                <tr><td colSpan={7} className="py-4 text-slate-500">No guests match this event/filter.</td></tr>
              ) : (
                scoped.map((g) => (
                  <tr key={g.id} className="border-b border-slate-100 dark:border-slate-800/70">
                    <td className="py-2 pr-3 font-medium">{g.name}</td>
                    <td className="py-2 pr-3">{g.contact || '-'}</td>
                    <td className="py-2 pr-3">{g.category}</td>
                    <td className="py-2 pr-3">{g.rsvpStatus}</td>
                    <td className="py-2 pr-3 font-mono">{g.checkedIn ? 'Checked in' : 'Not checked in'}</td>
                    <td className="py-2 pr-3 text-slate-500">{g.notes || '-'}</td>
                    <td className="py-2">
                      <button
                        onClick={async () => {
                          await dbDelete('toolState', g.id);
                          await loadGuests();
                        }}
                        className="text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

// #878 Event RSVP Manager
const EventRsvpManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {events, selectedEventId, setSelectedEventId} = useEventPicker();
  const [guests, setGuests] = useState<EventGuestRecord[]>([]);

  const load = async () => {
    const all = await dbGetAll<{id: string; kind?: string}>('toolState');
    setGuests(all.filter((x): x is EventGuestRecord => x.kind === 'b9_event_guest'));
  };

  useEffect(() => {
    void load();
  }, []);

  const scoped = useMemo(() => guests.filter((g) => g.eventId === selectedEventId), [guests, selectedEventId]);
  const summary = useMemo(() => summarizeRsvpStatuses(scoped), [scoped]);

  const updateRsvp = async (guest: EventGuestRecord, nextStatus: RsvpStatus) => {
    await dbPut('toolState', {...guest, rsvpStatus: nextStatus});
    await load();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-[240px]">
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Event</label>
              <select value={selectedEventId} onChange={(e) => setSelectedEventId(e.target.value)} className={inputCls}>
                {events.length === 0 && <option value="default-event">Default Unlinked Event</option>}
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>{ev.name} ({ev.dateYmd})</option>
                ))}
              </select>
            </div>
            <p className="text-slate-500">
              Local RSVP register only — this tool records responses manually and does not send automated email or SMS invitations.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-2">
            {[
              ['Total', summary.total],
              ['Invited', summary.invited],
              ['Accepted', summary.accepted],
              ['Declined', summary.declined],
              ['Maybe', summary.maybe],
              ['No Response', summary.noResponse],
            ].map(([label, val]) => (
              <div key={String(label)} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">{label}</div>
                <div className="text-lg font-mono font-semibold tabular-nums">{val}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          {scoped.length === 0 ? (
            <p className="text-slate-500">No guests registered for this event yet. Add guests in Event Guest Register (#877).</p>
          ) : (
            scoped.map((g) => (
              <div key={g.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold">{g.name}</div>
                  <div className="text-slate-500">{g.category} {g.contact ? `· ${g.contact}` : ''}</div>
                </div>
                <select
                  aria-label={`RSVP status for ${g.name}`}
                  value={g.rsvpStatus}
                  onChange={(e) => void updateRsvp(g, e.target.value as RsvpStatus)}
                  className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {(['Invited', 'Accepted', 'Declined', 'Maybe', 'No response'] as const).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            ))
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #879 Event Check-In Register (HYBRID)
const EventCheckInRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {events, selectedEventId, setSelectedEventId} = useEventPicker();
  const [guests, setGuests] = useState<EventGuestRecord[]>([]);
  const [query, setQuery] = useState('');
  const [banner, setBanner] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const load = async () => {
    const all = await dbGetAll<{id: string; kind?: string}>('toolState');
    setGuests(all.filter((x): x is EventGuestRecord => x.kind === 'b9_event_guest'));
  };

  useEffect(() => {
    void load();
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const scoped = useMemo(() => {
    const q = query.trim().toLowerCase();
    return guests
      .filter((g) => g.eventId === selectedEventId)
      .filter((g) => !q || g.name.toLowerCase().includes(q) || g.id.toLowerCase().includes(q) || g.contact.toLowerCase().includes(q));
  }, [guests, selectedEventId, query]);

  const handleCheckIn = async (guest: EventGuestRecord) => {
    const res = checkInEventGuest(guest);
    setBanner(res.message);
    if (res.ok) {
      await dbPut('toolState', res.updated);
      await load();
    }
  };

  const resetCheckIn = async (guest: EventGuestRecord) => {
    await dbPut('toolState', {...guest, checkedIn: false, checkedInAt: undefined});
    setBanner(`Cleared check-in status for ${guest.name}.`);
    await load();
  };

  const processQrPayload = async (raw: string) => {
    let targetId = raw.trim();
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.guestId) targetId = String(parsed.guestId);
    } catch {
      // plain string ID or guest name fallback
    }
    const match = guests.find(
      (g) => g.eventId === selectedEventId && (g.id === targetId || g.name.toLowerCase() === targetId.toLowerCase())
    );
    if (!match) {
      setBanner(`Scanned QR code ("${targetId}") did not match a registered guest for this event.`);
      return;
    }
    await handleCheckIn(match);
  };

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  };

  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setBanner('Camera access is unavailable in this browser; use manual check-in or QR image upload.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}});
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const tick = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(img.data, img.width, img.height);
            if (code?.data) {
              stopCamera();
              void processQrPayload(code.data);
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Camera permission was declined.');
      stopCamera();
    }
  };

  const scanQrImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej(new Error('Could not decode image file.'));
        img.src = url;
      });
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, c.width, c.height);
      const code = jsQR(data.data, data.width, data.height);
      if (!code?.data) setBanner('No QR code detected in selected image.');
      else await processQrPayload(code.data);
    } finally {
      URL.revokeObjectURL(url);
      e.target.value = '';
    }
  };

  const checkedCount = scoped.filter((g) => g.checkedIn).length;

  const exportAttendanceCsv = () => {
    const csv = serializeCsvRfc4180([
      ['Guest ID', 'Name', 'Category', 'RSVP', 'Checked In', 'Check-In Timestamp'],
      ...scoped.map((g) => [g.id, g.name, g.category, g.rsvpStatus, g.checkedIn ? 'Yes' : 'No', g.checkedInAt || '']),
    ]);
    downloadText(csv, `attendance-${selectedEventId}.csv`, 'text/csv;charset=utf-8');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Event</label>
              <select value={selectedEventId} onChange={(e) => setSelectedEventId(e.target.value)} className={inputCls}>
                {events.length === 0 && <option value="default-event">Default Unlinked Event</option>}
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>{ev.name} ({ev.dateYmd})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Find Guest by Name / ID</label>
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Type guest name or badge ID..." className={inputCls} />
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-slate-500">Checked In</span>
              <span className="font-mono font-semibold text-base tabular-nums">{checkedCount} / {scoped.length}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {!cameraActive ? (
              <button onClick={() => void startCamera()} className={btnPrimaryCls}>Optional Camera QR Check-In</button>
            ) : (
              <button onClick={stopCamera} className={btnGhostCls}>Stop Camera</button>
            )}
            <label className={`${btnGhostCls} inline-flex items-center cursor-pointer`}>
              Scan Badge QR Image
              <input type="file" accept="image/*" onChange={(e) => void scanQrImageFile(e)} className="hidden" />
            </label>
            <button onClick={exportAttendanceCsv} disabled={scoped.length === 0} className={btnGhostCls}>
              Export Attendance CSV
            </button>
          </div>

          {cameraActive && (
            <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 max-w-sm">
              <video ref={videoRef} className="w-full" muted playsInline />
              <canvas ref={canvasRef} className="hidden" />
            </div>
          )}

          {banner && (
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-medium">
              {banner}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          {scoped.length === 0 ? (
            <p className="text-slate-500">No matching guests for this event.</p>
          ) : (
            scoped.map((g) => (
              <div key={g.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold">{g.name} <span className="font-mono text-slate-400">({g.id})</span></div>
                  <div className="text-slate-500 font-mono tabular-nums">
                    {g.category} · RSVP: {g.rsvpStatus} {g.checkedIn ? `· Checked in at ${g.checkedInAt}` : ''}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => void handleCheckIn(g)}
                    className={g.checkedIn ? btnGhostCls : btnPrimaryCls}
                  >
                    {g.checkedIn ? 'Checked In (Verify)' : 'Check In'}
                  </button>
                  {g.checkedIn && (
                    <button onClick={() => void resetCheckIn(g)} className={btnGhostCls}>Reset</button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #880 Event Seating Plan Builder
const EventSeatingPlanTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {events, selectedEventId, setSelectedEventId} = useEventPicker();
  const [guests, setGuests] = useState<EventGuestRecord[]>([]);
  const [tables, setTables] = useState<SeatingTablePlan[]>([]);
  const [newTableName, setNewTableName] = useState('Table 1');
  const [newTableCap, setNewTableCap] = useState(8);
  const [assignGuestPick, setAssignGuestPick] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');

  const loadData = async (evId: string) => {
    const all = await dbGetAll<{id: string; kind?: string; eventId?: string}>('toolState');
    setGuests(all.filter((x): x is EventGuestRecord => x.kind === 'b9_event_guest' && x.eventId === evId));
    const doc = all.find((x): x is EventSeatingDoc => x.kind === 'b9_event_seating' && x.eventId === evId);
    setTables(doc?.tables || []);
  };

  useEffect(() => {
    if (selectedEventId) void loadData(selectedEventId);
  }, [selectedEventId]);

  const persistTables = async (next: SeatingTablePlan[]) => {
    setTables(next);
    await dbPut('toolState', {
      id: `seat_${selectedEventId}`,
      kind: 'b9_event_seating',
      eventId: selectedEventId,
      tables: next,
    } satisfies EventSeatingDoc);
  };

  const assignedSet = useMemo(() => new Set(tables.flatMap((t) => t.guestIds)), [tables]);
  const unassignedGuests = useMemo(() => guests.filter((g) => !assignedSet.has(g.id)), [guests, assignedSet]);
  const guestMap = useMemo(() => new Map(guests.map((g) => [g.id, g])), [guests]);

  const addTable = async () => {
    if (!newTableName.trim()) return;
    const cap = Math.max(1, Math.min(100, Math.floor(Number(newTableCap) || 6)));
    await persistTables([...tables, {id: genEventId('tbl'), name: newTableName.trim(), capacity: cap, guestIds: []}]);
    setNewTableName(`Table ${tables.length + 2}`);
    setMsg('Table added.');
  };

  const seatGuest = async (guestId: string, tableId: string, allowMove: boolean) => {
    if (!guestId) return;
    const res = assignGuestToTable(tables, guestId, tableId, allowMove);
    if (!res.ok) {
      setMsg(res.error || 'Could not assign guest.');
      return;
    }
    setMsg('');
    await persistTables(res.tables);
  };

  const unseatGuest = async (tableId: string, guestId: string) => {
    const next = tables.map((t) => (t.id === tableId ? {...t, guestIds: t.guestIds.filter((id) => id !== guestId)} : t));
    await persistTables(next);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Event</label>
              <select value={selectedEventId} onChange={(e) => setSelectedEventId(e.target.value)} className={inputCls}>
                {events.length === 0 && <option value="default-event">Default Unlinked Event</option>}
                {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.name} ({ev.dateYmd})</option>)}
              </select>
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">New Table Name</label>
              <input value={newTableName} onChange={(e) => setNewTableName(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Capacity (Seats)</label>
              <input type="number" min={1} max={100} value={newTableCap} onChange={(e) => setNewTableCap(Number(e.target.value))} className={`${inputCls} font-mono`} />
            </div>
            <button onClick={() => void addTable()} className={btnPrimaryCls}>Add Table</button>
          </div>
          {msg && <div className="p-2.5 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300">{msg}</div>}
        </div>

        <div className="grid lg:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h4 className="font-semibold">Unassigned Guests ({unassignedGuests.length})</h4>
            <p className="text-slate-500">Drag a guest onto any table card, or pick directly inside a table below.</p>
            <div className="space-y-1.5 max-h-96 overflow-y-auto">
              {unassignedGuests.map((g) => (
                <div
                  key={g.id}
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData('text/plain', JSON.stringify({guestId: g.id, move: false}))}
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-grab active:cursor-grabbing flex items-center justify-between"
                >
                  <span className="font-medium">{g.name}</span>
                  <span className="text-slate-500">{g.category}</span>
                </div>
              ))}
              {unassignedGuests.length === 0 && <p className="text-slate-500">All registered event guests are seated.</p>}
            </div>
          </div>

          <div className="lg:col-span-2 grid sm:grid-cols-2 gap-3">
            {tables.map((t) => (
              <div
                key={t.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  try {
                    const data = JSON.parse(e.dataTransfer.getData('text/plain'));
                    if (data?.guestId) void seatGuest(data.guestId, t.id, Boolean(data.move));
                  } catch {
                    // ignore non-guest drop
                  }
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-sm">{t.name}</div>
                    <div className="font-mono text-slate-500 tabular-nums">{t.guestIds.length} / {t.capacity} seats filled</div>
                  </div>
                  <button
                    onClick={() => void persistTables(tables.filter((x) => x.id !== t.id))}
                    className="text-rose-600 hover:underline"
                  >
                    Remove Table
                  </button>
                </div>

                <div className="flex gap-2">
                  <select
                    aria-label={`Assign guest to ${t.name}`}
                    value={assignGuestPick[t.id] || ''}
                    onChange={(e) => setAssignGuestPick((p) => ({...p, [t.id]: e.target.value}))}
                    className={inputCls}
                  >
                    <option value="">Select unassigned guest...</option>
                    {unassignedGuests.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                  <button
                    onClick={() => {
                      const gid = assignGuestPick[t.id];
                      if (gid) void seatGuest(gid, t.id, false);
                    }}
                    disabled={!assignGuestPick[t.id] || t.guestIds.length >= t.capacity}
                    className={btnGhostCls}
                  >
                    Assign
                  </button>
                </div>

                <div className="space-y-1.5">
                  {t.guestIds.map((gid) => {
                    const g = guestMap.get(gid);
                    return (
                      <div
                        key={gid}
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData('text/plain', JSON.stringify({guestId: gid, move: true}))}
                        className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-800 flex items-center justify-between"
                      >
                        <span>{g ? g.name : gid}</span>
                        <button onClick={() => void unseatGuest(t.id, gid)} className="text-slate-500 hover:text-rose-600">
                          Unseat
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
            {tables.length === 0 && (
              <div className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-slate-500">
                Add tables above to arrange event seating.
              </div>
            )}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #881 Event Budget Allocator
const EventBudgetAllocatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {events, selectedEventId, setSelectedEventId} = useEventPicker();
  const [budgets, setBudgets] = useState<EventBudgetCatRec[]>([]);
  const [expenses, setExpenses] = useState<EventExpenseRec[]>([]);
  const [category, setCategory] = useState('Venue');
  const [allocated, setAllocated] = useState(1000);
  const [estimated, setEstimated] = useState(900);

  const load = async () => {
    const all = await dbGetAll<{id: string; kind?: string}>('toolState');
    setBudgets(all.filter((x): x is EventBudgetCatRec => x.kind === 'b9_event_budget'));
    setExpenses(all.filter((x): x is EventExpenseRec => x.kind === 'b9_event_expense'));
  };

  useEffect(() => {
    void load();
  }, []);

  const scopedCats = useMemo(() => budgets.filter((b) => b.eventId === selectedEventId), [budgets, selectedEventId]);
  const scopedExp = useMemo(() => expenses.filter((e) => e.eventId === selectedEventId), [expenses, selectedEventId]);
  const summary = useMemo(() => summarizeEventBudget(scopedCats, scopedExp), [scopedCats, scopedExp]);

  const addBudgetRow = async () => {
    if (!category.trim()) return;
    await dbPut('toolState', {
      id: genEventId('ebg'),
      kind: 'b9_event_budget',
      eventId: selectedEventId,
      category: category.trim(),
      allocated: Math.max(0, Number(allocated) || 0),
      estimated: Math.max(0, Number(estimated) || 0),
    } satisfies EventBudgetCatRec);
    await load();
  };

  const exportCsv = () => {
    const csv = serializeCsvRfc4180([
      ['Category', 'Allocated', 'Estimated', 'Actual (from Expense Register)', 'Variance'],
      ...summary.rows.map((r) => [r.category, String(r.allocated), String(r.estimated), String(r.actual), String(r.variance)]),
    ]);
    downloadText(csv, `event-budget-${selectedEventId}.csv`, 'text/csv;charset=utf-8');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Event</label>
              <select value={selectedEventId} onChange={(e) => setSelectedEventId(e.target.value)} className={inputCls}>
                {events.length === 0 && <option value="default-event">Default Unlinked Event</option>}
                {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.name} ({ev.dateYmd})</option>)}
              </select>
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Event Budget Category</label>
              <input value={category} onChange={(e) => setCategory(e.target.value)} list="b9-ev-cats" className={inputCls} />
              <datalist id="b9-ev-cats">
                {['Venue', 'Catering', 'Decoration', 'Transport', 'Equipment', 'Audio/Visual', 'Printing'].map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Allocated</label>
              <input type="number" min={0} step="0.01" value={allocated} onChange={(e) => setAllocated(Number(e.target.value))} className={`${inputCls} font-mono`} />
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Estimated</label>
              <input type="number" min={0} step="0.01" value={estimated} onChange={(e) => setEstimated(Number(e.target.value))} className={`${inputCls} font-mono`} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => void addBudgetRow()} className={btnPrimaryCls}>Add Budget Line</button>
            <button onClick={exportCsv} disabled={summary.rows.length === 0} className={btnGhostCls}>Export CSV</button>
            <span className="text-slate-500">Actual expenses roll in automatically from Event Expense Register (#882).</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Total Allocated</div>
              <div className="text-base font-mono font-semibold tabular-nums">{summary.totalAllocated.toFixed(2)}</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Total Estimated</div>
              <div className="text-base font-mono font-semibold tabular-nums">{summary.totalEstimated.toFixed(2)}</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Actual Recorded (#882)</div>
              <div className="text-base font-mono font-semibold tabular-nums">{summary.totalActual.toFixed(2)}</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Remaining vs Allocated</div>
              <div className={`text-base font-mono font-semibold tabular-nums ${summary.remainingVsAllocated < 0 ? 'text-rose-600' : ''}`}>
                {summary.remainingVsAllocated.toFixed(2)}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 pr-3">Category</th>
                <th className="py-2 pr-3 text-right">Allocated</th>
                <th className="py-2 pr-3 text-right">Estimated</th>
                <th className="py-2 pr-3 text-right">Actual</th>
                <th className="py-2 pr-3 text-right">Variance</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {scopedCats.map((cat) => {
                const row = summary.rows.find((r) => r.category === cat.category);
                return (
                  <tr key={cat.id} className="border-b border-slate-100 dark:border-slate-800/70">
                    <td className="py-2 pr-3 font-medium">{cat.category}</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">{(row?.allocated ?? cat.allocated).toFixed(2)}</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">{(row?.estimated ?? cat.estimated).toFixed(2)}</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">{(row?.actual ?? 0).toFixed(2)}</td>
                    <td className={`py-2 pr-3 text-right font-mono tabular-nums ${(row?.variance ?? 0) < 0 ? 'text-rose-600' : ''}`}>
                      {(row?.variance ?? 0).toFixed(2)}
                    </td>
                    <td className="py-2">
                      <button onClick={async () => {await dbDelete('toolState', cat.id); await load();}} className="text-rose-600 hover:underline">
                        Remove
                      </button>
                    </td>
                  </tr>
                );
              })}
              {scopedCats.length === 0 && (
                <tr><td colSpan={6} className="py-4 text-slate-500">No budget categories added for this event.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

// #882 Event Expense Register
const EventExpenseRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {events, selectedEventId, setSelectedEventId} = useEventPicker();
  const [expenses, setExpenses] = useState<EventExpenseRec[]>([]);
  const [category, setCategory] = useState('Venue');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState(0);
  const [dateYmd, setDateYmd] = useState(todayYmdLocal());
  const [paymentStatus, setPaymentStatus] = useState<'Paid' | 'Pending' | 'Deposit'>('Paid');
  const [notes, setNotes] = useState('');

  const load = async () => {
    const all = await dbGetAll<{id: string; kind?: string}>('toolState');
    setExpenses(all.filter((x): x is EventExpenseRec => x.kind === 'b9_event_expense'));
  };

  useEffect(() => {
    void load();
  }, []);

  const scoped = useMemo(() => expenses.filter((e) => e.eventId === selectedEventId), [expenses, selectedEventId]);
  const totalAmount = useMemo(() => scoped.reduce((s, x) => s + (Number(x.amount) || 0), 0), [scoped]);

  const addExpense = async () => {
    if (!description.trim() || amount < 0) return;
    await dbPut('toolState', {
      id: genEventId('eex'),
      kind: 'b9_event_expense',
      eventId: selectedEventId,
      category: category.trim() || 'Other',
      description: description.trim(),
      amount: Number(amount) || 0,
      dateYmd,
      paymentStatus,
      notes: notes.trim(),
    } satisfies EventExpenseRec);
    setDescription('');
    setAmount(0);
    setNotes('');
    await load();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <select value={selectedEventId} onChange={(e) => setSelectedEventId(e.target.value)} className={inputCls}>
              {events.length === 0 && <option value="default-event">Default Unlinked Event</option>}
              {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
            </select>
            <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category (Venue/Catering)" className={inputCls} />
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Expense Description *" className={inputCls} />
            <input type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(Number(e.target.value))} placeholder="Amount" className={`${inputCls} font-mono`} />
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className={`${inputCls} font-mono`} />
            <select value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value as EventExpenseRec['paymentStatus'])} className={inputCls}>
              <option value="Paid">Paid</option>
              <option value="Deposit">Deposit</option>
              <option value="Pending">Pending</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <button onClick={() => void addExpense()} className={btnPrimaryCls}>Record Event Expense</button>
              <button
                onClick={() => downloadText(
                  serializeCsvRfc4180([
                    ['Date', 'Category', 'Description', 'Amount', 'Status', 'Notes'],
                    ...scoped.map((e) => [e.dateYmd, e.category, e.description, String(e.amount), e.paymentStatus, e.notes]),
                  ]),
                  `event-expenses-${selectedEventId}.csv`,
                  'text/csv;charset=utf-8'
                )}
                disabled={scoped.length === 0}
                className={btnGhostCls}
              >
                Export CSV
              </button>
            </div>
            <div className="font-mono font-semibold tabular-nums">Event Total: {totalAmount.toFixed(2)}</div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          {scoped.map((e) => (
            <div key={e.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold">{e.description}</div>
                <div className="text-slate-500 font-mono tabular-nums">{e.dateYmd} · {e.category} · {e.paymentStatus}</div>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono font-semibold tabular-nums">{e.amount.toFixed(2)}</span>
                <button onClick={async () => {await dbDelete('toolState', e.id); await load();}} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
          {scoped.length === 0 && <p className="text-slate-500">No expenses logged for this event yet.</p>}
        </div>
      </div>
    </ToolShell>
  );
};

// #883 Event Supplier Directory
const EventSupplierDirectoryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {events, selectedEventId, setSelectedEventId} = useEventPicker();
  const [items, setItems] = useState<EventSupplierRec[]>([]);
  const [vendorName, setVendorName] = useState('');
  const [category, setCategory] = useState('Catering');
  const [contact, setContact] = useState('');
  const [quotedPrice, setQuotedPrice] = useState(0);
  const [bookingStatus, setBookingStatus] = useState<EventSupplierRec['bookingStatus']>('Enquired');
  const [notes, setNotes] = useState('');

  const load = async () => {
    const all = await dbGetAll<{id: string; kind?: string}>('toolState');
    setItems(all.filter((x): x is EventSupplierRec => x.kind === 'b9_event_supplier'));
  };

  useEffect(() => {
    void load();
  }, []);

  const scoped = useMemo(() => items.filter((x) => x.eventId === selectedEventId), [items, selectedEventId]);

  const addSupplier = async () => {
    if (!vendorName.trim()) return;
    await dbPut('toolState', {
      id: genEventId('esp'),
      kind: 'b9_event_supplier',
      eventId: selectedEventId,
      category: category.trim() || 'Other',
      vendorName: vendorName.trim(),
      contact: contact.trim(),
      quotedPrice: Math.max(0, Number(quotedPrice) || 0),
      bookingStatus,
      notes: notes.trim(),
    } satisfies EventSupplierRec);
    setVendorName('');
    setContact('');
    setQuotedPrice(0);
    setNotes('');
    await load();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <select value={selectedEventId} onChange={(e) => setSelectedEventId(e.target.value)} className={inputCls}>
              {events.length === 0 && <option value="default-event">Default Unlinked Event</option>}
              {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
            </select>
            <input value={vendorName} onChange={(e) => setVendorName(e.target.value)} placeholder="Vendor / Supplier *" className={inputCls} />
            <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Service Category" className={inputCls} />
            <input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Contact Name / Phone" className={inputCls} />
            <input type="number" min={0} step="0.01" value={quotedPrice} onChange={(e) => setQuotedPrice(Number(e.target.value))} placeholder="Quoted Price" className={`${inputCls} font-mono`} />
            <select value={bookingStatus} onChange={(e) => setBookingStatus(e.target.value as EventSupplierRec['bookingStatus'])} className={inputCls}>
              {(['Enquired', 'Quoted', 'Booked', 'Paid', 'Cancelled'] as const).map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Terms / setup window notes" className={`${inputCls} max-w-md`} />
            <button onClick={() => void addSupplier()} className={btnPrimaryCls}>Add Event Supplier</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          {scoped.map((s) => (
            <div key={s.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-semibold">{s.vendorName} · <span className="text-slate-500">{s.category}</span></div>
                <div className="text-slate-500">{s.contact || 'No contact'} · Quote: <span className="font-mono">{s.quotedPrice.toFixed(2)}</span></div>
                {s.notes && <div className="text-slate-600 dark:text-slate-300 mt-0.5">{s.notes}</div>}
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={s.bookingStatus}
                  onChange={async (e) => {
                    await dbPut('toolState', {...s, bookingStatus: e.target.value as EventSupplierRec['bookingStatus']});
                    await load();
                  }}
                  className="h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {(['Enquired', 'Quoted', 'Booked', 'Paid', 'Cancelled'] as const).map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
                <button onClick={async () => {await dbDelete('toolState', s.id); await load();}} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
          {scoped.length === 0 && <p className="text-slate-500">No event suppliers linked yet.</p>}
        </div>
      </div>
    </ToolShell>
  );
};

// #884 Event Run-Of-Show Builder
const EventRunOfShowTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {events, selectedEventId, setSelectedEventId} = useEventPicker();
  const [segments, setSegments] = useState<EventRosRec[]>([]);
  const [title, setTitle] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [owner, setOwner] = useState('');
  const [dependencies, setDependencies] = useState('');
  const [description, setDescription] = useState('');

  const load = async () => {
    const all = await dbGetAll<{id: string; kind?: string}>('toolState');
    setSegments(all.filter((x): x is EventRosRec => x.kind === 'b9_event_ros'));
  };

  useEffect(() => {
    void load();
  }, []);

  const scoped = useMemo(() => segments.filter((s) => s.eventId === selectedEventId), [segments, selectedEventId]);
  const analysis = useMemo(() => analyzeRunOfShowProgramme(scoped), [scoped]);

  const addSegment = async () => {
    if (!title.trim() || !startTime) return;
    await dbPut('toolState', {
      id: genEventId('ros'),
      kind: 'b9_event_ros',
      eventId: selectedEventId,
      title: title.trim(),
      startTime,
      durationMinutes: Math.max(1, Math.floor(Number(durationMinutes) || 15)),
      owner: owner.trim(),
      dependencies: dependencies.trim(),
      description: description.trim(),
    } satisfies EventRosRec);
    setTitle('');
    setDescription('');
    setDependencies('');
    await load();
  };

  const exportPdf = async () => {
    const evName = events.find((e) => e.id === selectedEventId)?.name || selectedEventId;
    const bytes = await generateStructuredPdf(
      `Run-Of-Show Programme: ${evName}`,
      `Final Calculated End Time: ${analysis.finalEndTime}`,
      [
        {
          heading: 'Chronological Programme',
          lines: analysis.sorted.map(
            (s) =>
              `${s.startTime} - ${s.endTimeFormatted} (${s.durationMinutes}m) | ${s.title}${s.owner ? ` [Owner: ${s.owner}]` : ''}${s.dependencies ? ` (Dep: ${s.dependencies})` : ''}${s.description ? ` — ${s.description}` : ''}`
          ),
        },
      ]
    );
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), `run-of-show-${selectedEventId}.pdf`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <select value={selectedEventId} onChange={(e) => setSelectedEventId(e.target.value)} className={inputCls}>
              {events.length === 0 && <option value="default-event">Default Unlinked Event</option>}
              {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
            </select>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Segment Title *" className={inputCls} />
            <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={`${inputCls} font-mono`} />
            <input type="number" min={1} value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))} placeholder="Minutes" className={`${inputCls} font-mono`} />
            <input value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="Presenter / Cue Owner" className={inputCls} />
            <input value={dependencies} onChange={(e) => setDependencies(e.target.value)} placeholder="Dependencies" className={inputCls} />
          </div>
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Segment description / stage & AV notes" className={inputCls} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <button onClick={() => void addSegment()} className={btnPrimaryCls}>Add Programme Cue</button>
              <button onClick={() => void exportPdf()} disabled={analysis.sorted.length === 0} className={btnGhostCls}>Export PDF</button>
            </div>
            <div className="font-mono font-semibold tabular-nums">
              Segments: {analysis.sorted.length} · End Time: {analysis.finalEndTime}
            </div>
          </div>

          {analysis.overlaps.length > 0 && (
            <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 space-y-1">
              <div className="font-semibold">Schedule Overlap Conflicts Detected:</div>
              {analysis.overlaps.map((o, idx) => (
                <div key={idx}>"{o.a.title}" overlaps "{o.b.title}" by {o.overlapMinutes} min.</div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          {analysis.sorted.map((seg) => (
            <div key={seg.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <div className="font-mono font-semibold tabular-nums">
                  {seg.startTime} – {seg.endTimeFormatted} ({seg.durationMinutes} min) · <span className="font-sans">{seg.title}</span>
                </div>
                <div className="text-slate-500">
                  {seg.owner ? `Owner: ${seg.owner}` : 'No owner assigned'}{seg.dependencies ? ` · Depends on: ${seg.dependencies}` : ''}
                </div>
                {seg.description && <div className="text-slate-600 dark:text-slate-300 mt-0.5">{seg.description}</div>}
              </div>
              <button onClick={async () => {await dbDelete('toolState', seg.id); await load();}} className="text-rose-600 hover:underline">Remove</button>
            </div>
          ))}
          {analysis.sorted.length === 0 && <p className="text-slate-500">No programme cues added yet.</p>}
        </div>
      </div>
    </ToolShell>
  );
};

// #885 Event Volunteer Scheduler
const EventVolunteerSchedulerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {events, selectedEventId, setSelectedEventId} = useEventPicker();
  const [shifts, setShifts] = useState<EventVolunteerRec[]>([]);
  const [volunteer, setVolunteer] = useState('');
  const [task, setTask] = useState('');
  const [dateYmd, setDateYmd] = useState(todayYmdLocal());
  const [startTime, setStartTime] = useState('08:30');
  const [endTime, setEndTime] = useState('12:30');
  const [location, setLocation] = useState('Main Desk');
  const [contact, setContact] = useState('');

  const load = async () => {
    const all = await dbGetAll<{id: string; kind?: string}>('toolState');
    setShifts(all.filter((x): x is EventVolunteerRec => x.kind === 'b9_event_volunteer'));
  };

  useEffect(() => {
    void load();
  }, []);

  const scoped = useMemo(() => shifts.filter((s) => s.eventId === selectedEventId), [shifts, selectedEventId]);
  const overlaps = useMemo(() => detectVolunteerOverlaps(scoped), [scoped]);

  const addShift = async () => {
    if (!volunteer.trim() || !task.trim()) return;
    await dbPut('toolState', {
      id: genEventId('evl'),
      kind: 'b9_event_volunteer',
      eventId: selectedEventId,
      volunteer: volunteer.trim(),
      task: task.trim(),
      dateYmd,
      startTime,
      endTime,
      location: location.trim(),
      contact: contact.trim(),
      status: 'Assigned',
    } satisfies EventVolunteerRec);
    setVolunteer('');
    setTask('');
    await load();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid sm:grid-cols-3 lg:grid-cols-4 gap-2">
            <select value={selectedEventId} onChange={(e) => setSelectedEventId(e.target.value)} className={inputCls}>
              {events.length === 0 && <option value="default-event">Default Unlinked Event</option>}
              {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
            </select>
            <input value={volunteer} onChange={(e) => setVolunteer(e.target.value)} placeholder="Volunteer Name *" className={inputCls} />
            <input value={task} onChange={(e) => setTask(e.target.value)} placeholder="Assigned Role / Task *" className={inputCls} />
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Station / Location" className={inputCls} />
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className={`${inputCls} font-mono`} />
            <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={`${inputCls} font-mono`} />
            <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className={`${inputCls} font-mono`} />
            <input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Contact" className={inputCls} />
          </div>
          <button onClick={() => void addShift()} className={btnPrimaryCls}>Assign Volunteer Shift</button>

          {overlaps.length > 0 && (
            <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 space-y-1">
              <div className="font-semibold">Volunteer Shift Overlap Warnings:</div>
              {overlaps.map((o, idx) => (
                <div key={idx}>{o.a.volunteer}: "{o.a.task}" and "{o.b.task}" overlap by {o.overlapMinutes} min.</div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          {scoped.map((sh) => (
            <div key={sh.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-semibold">{sh.volunteer} — {sh.task}</div>
                <div className="text-slate-500 font-mono tabular-nums">{sh.dateYmd} · {sh.startTime}–{sh.endTime} · {sh.location}</div>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={sh.status}
                  onChange={async (e) => {
                    await dbPut('toolState', {...sh, status: e.target.value as EventVolunteerRec['status']});
                    await load();
                  }}
                  className="h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="Assigned">Assigned</option>
                  <option value="Confirmed">Confirmed</option>
                  <option value="Completed">Completed</option>
                </select>
                <button onClick={async () => {await dbDelete('toolState', sh.id); await load();}} className="text-rose-600 hover:underline">Remove</button>
              </div>
            </div>
          ))}
          {scoped.length === 0 && <p className="text-slate-500">No volunteer shifts assigned yet.</p>}
        </div>
      </div>
    </ToolShell>
  );
};

// #886 Event Equipment Checklist
const EventEquipmentChecklistTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {events, selectedEventId, setSelectedEventId} = useEventPicker();
  const [items, setItems] = useState<EventEquipmentRec[]>([]);
  const [item, setItem] = useState('');
  const [requiredQty, setRequiredQty] = useState(2);
  const [availableQty, setAvailableQty] = useState(2);
  const [location, setLocation] = useState('Stage');

  const load = async () => {
    const all = await dbGetAll<{id: string; kind?: string}>('toolState');
    setItems(all.filter((x): x is EventEquipmentRec => x.kind === 'b9_event_equipment'));
  };

  useEffect(() => {
    void load();
  }, []);

  const scoped = useMemo(() => items.filter((x) => x.eventId === selectedEventId), [items, selectedEventId]);
  const analysis = useMemo(() => analyzeEquipmentList(scoped), [scoped]);

  const addItem = async () => {
    if (!item.trim()) return;
    await dbPut('toolState', {
      id: genEventId('eeq'),
      kind: 'b9_event_equipment',
      eventId: selectedEventId,
      item: item.trim(),
      requiredQty: Math.max(0, Number(requiredQty) || 0),
      availableQty: Math.max(0, Number(availableQty) || 0),
      location: location.trim() || 'Main',
      packed: false,
      returned: false,
    } satisfies EventEquipmentRec);
    setItem('');
    await load();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid sm:grid-cols-5 gap-2">
            <select value={selectedEventId} onChange={(e) => setSelectedEventId(e.target.value)} className={inputCls}>
              {events.length === 0 && <option value="default-event">Default Unlinked Event</option>}
              {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
            </select>
            <input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Equipment Item *" className={inputCls} />
            <input type="number" min={0} value={requiredQty} onChange={(e) => setRequiredQty(Number(e.target.value))} placeholder="Required Qty" className={`${inputCls} font-mono`} />
            <input type="number" min={0} value={availableQty} onChange={(e) => setAvailableQty(Number(e.target.value))} placeholder="Available Qty" className={`${inputCls} font-mono`} />
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Location" className={inputCls} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button onClick={() => void addItem()} className={btnPrimaryCls}>Add Equipment</button>
            <div className="font-mono tabular-nums text-slate-500">
              Packed: {analysis.packedCount}/{analysis.totalCount} · Shortages: {analysis.shortages.length} · Unreturned: {analysis.unreturned.length}
            </div>
          </div>

          {analysis.shortages.length > 0 && (
            <div className="p-3 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">
              Shortages: {analysis.shortages.map((s) => `${s.item} (short ${s.deficit})`).join(', ')}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          {scoped.map((eq) => (
            <div key={eq.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-semibold">{eq.item} <span className="text-slate-500">({eq.location})</span></div>
                <div className="font-mono tabular-nums text-slate-500">
                  Required: {eq.requiredQty} · Available: {eq.availableQty}
                  {eq.requiredQty > eq.availableQty && <span className="text-rose-600 ml-2">Shortage: {eq.requiredQty - eq.availableQty}</span>}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={eq.packed}
                    onChange={async (e) => {await dbPut('toolState', {...eq, packed: e.target.checked}); await load();}}
                  />
                  Packed
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={eq.returned}
                    onChange={async (e) => {await dbPut('toolState', {...eq, returned: e.target.checked}); await load();}}
                  />
                  Returned
                </label>
                <button onClick={async () => {await dbDelete('toolState', eq.id); await load();}} className="text-rose-600 hover:underline">Remove</button>
              </div>
            </div>
          ))}
          {scoped.length === 0 && <p className="text-slate-500">No equipment tracked for this event yet.</p>}
        </div>
      </div>
    </ToolShell>
  );
};

// #887 Event Checklist Builder
const EventChecklistBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {events, selectedEventId, setSelectedEventId} = useEventPicker();
  const [tasks, setTasks] = useState<EventChecklistRec[]>([]);
  const [templates, setTemplates] = useState<EventChecklistTemplateRec[]>([]);
  const [phase, setPhase] = useState<EventChecklistPhase>('Before Event');
  const [title, setTitle] = useState('');
  const [deadlineYmd, setDeadlineYmd] = useState(todayYmdLocal());
  const [assignee, setAssignee] = useState('');
  const [templateName, setTemplateName] = useState('');

  const load = async () => {
    const all = await dbGetAll<{id: string; kind?: string}>('toolState');
    setTasks(all.filter((x): x is EventChecklistRec => x.kind === 'b9_event_checklist'));
    setTemplates(all.filter((x): x is EventChecklistTemplateRec => x.kind === 'b9_event_checklist_tpl'));
  };

  useEffect(() => {
    void load();
  }, []);

  const scoped = useMemo(() => tasks.filter((t) => t.eventId === selectedEventId), [tasks, selectedEventId]);

  const addTask = async () => {
    if (!title.trim()) return;
    await dbPut('toolState', {
      id: genEventId('eck'),
      kind: 'b9_event_checklist',
      eventId: selectedEventId,
      phase,
      title: title.trim(),
      deadlineYmd,
      assignee: assignee.trim(),
      done: false,
    } satisfies EventChecklistRec);
    setTitle('');
    await load();
  };

  const saveTemplate = async () => {
    if (!templateName.trim() || scoped.length === 0) return;
    await dbPut('toolState', {
      id: genEventId('ect'),
      kind: 'b9_event_checklist_tpl',
      name: templateName.trim(),
      items: scoped.map((t) => ({phase: t.phase, title: t.title, assignee: t.assignee})),
    } satisfies EventChecklistTemplateRec);
    setTemplateName('');
    await load();
  };

  const applyTemplate = async (tpl: EventChecklistTemplateRec) => {
    for (const it of tpl.items) {
      await dbPut('toolState', {
        id: genEventId('eck'),
        kind: 'b9_event_checklist',
        eventId: selectedEventId,
        phase: it.phase,
        title: it.title,
        deadlineYmd: todayYmdLocal(),
        assignee: it.assignee,
        done: false,
      } satisfies EventChecklistRec);
    }
    await load();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid sm:grid-cols-5 gap-2">
            <select value={selectedEventId} onChange={(e) => setSelectedEventId(e.target.value)} className={inputCls}>
              {events.length === 0 && <option value="default-event">Default Unlinked Event</option>}
              {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
            </select>
            <select value={phase} onChange={(e) => setPhase(e.target.value as EventChecklistPhase)} className={inputCls}>
              {(['Before Event', 'Event Day', 'During Event', 'After Event'] as const).map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Checklist Task *" className={inputCls} />
            <input type="date" value={deadlineYmd} onChange={(e) => setDeadlineYmd(e.target.value)} className={`${inputCls} font-mono`} />
            <input value={assignee} onChange={(e) => setAssignee(e.target.value)} placeholder="Assignee" className={inputCls} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => void addTask()} className={btnPrimaryCls}>Add Checklist Item</button>
            <input value={templateName} onChange={(e) => setTemplateName(e.target.value)} placeholder="Template name to save..." className={`${inputCls} max-w-[200px]`} />
            <button onClick={() => void saveTemplate()} disabled={!templateName.trim() || scoped.length === 0} className={btnGhostCls}>
              Save as Reusable Template
            </button>
          </div>
          {templates.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <span className="text-slate-500">Saved Templates:</span>
              {templates.map((tpl) => (
                <button key={tpl.id} onClick={() => void applyTemplate(tpl)} className={btnGhostCls}>
                  Apply "{tpl.name}" ({tpl.items.length})
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="grid md:grid-cols-2 gap-3">
          {(['Before Event', 'Event Day', 'During Event', 'After Event'] as const).map((ph) => {
            const phItems = scoped.filter((t) => t.phase === ph);
            return (
              <div key={ph} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <div className="font-semibold">{ph} ({phItems.filter((i) => i.done).length}/{phItems.length})</div>
                {phItems.map((it) => (
                  <div key={it.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={it.done}
                        onChange={async (e) => {await dbPut('toolState', {...it, done: e.target.checked}); await load();}}
                      />
                      <span className={it.done ? 'line-through text-slate-400' : ''}>{it.title}</span>
                    </label>
                    <div className="flex items-center gap-2 text-slate-500">
                      <span className="font-mono">{it.deadlineYmd}</span>
                      {it.assignee && <span>· {it.assignee}</span>}
                      <button onClick={async () => {await dbDelete('toolState', it.id); await load();}} className="text-rose-600 hover:underline">×</button>
                    </div>
                  </div>
                ))}
                {phItems.length === 0 && <p className="text-slate-500">No tasks in this phase.</p>}
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// #888 Event Certificate Generator
const EventCertificateGeneratorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [recipient, setRecipient] = useState('Aarav Sharma');
  const [eventTitle, setEventTitle] = useState('Community Tech Workshop 2026');
  const [achievement, setAchievement] = useState('Certificate of Participation');
  const [dateYmd, setDateYmd] = useState(todayYmdLocal());
  const [issuer, setIssuer] = useState('Organising Committee');
  const [certNumber, setCertNumber] = useState('CERT-2026-001');
  const [signerText, setSignerText] = useState('Program Coordinator');
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawing, setDrawing] = useState(false);

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = sigCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const rect = c.getBoundingClientRect();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    setDrawing(true);
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing) return;
    const c = sigCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const rect = c.getBoundingClientRect();
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const clearSignature = () => {
    const c = sigCanvasRef.current;
    if (!c) return;
    c.getContext('2d')?.clearRect(0, 0, c.width, c.height);
  };

  const exportCertificatePdf = async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([841.89, 595.28]);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const regular = await doc.embedFont(StandardFonts.Helvetica);

    page.drawRectangle({x: 28, y: 28, width: 785.89, height: 539.28, borderColor: rgb(0.15, 0.22, 0.35), borderWidth: 2});
    page.drawRectangle({x: 38, y: 38, width: 765.89, height: 519.28, borderColor: rgb(0.75, 0.8, 0.88), borderWidth: 0.8});

    const centerText = (txt: string, yPos: number, size: number, font = regular, color = rgb(0.1, 0.14, 0.22)) => {
      const safe = toWinAnsiSafe(txt);
      const w = font.widthOfTextAtSize(safe, size);
      page.drawText(safe, {x: (841.89 - w) / 2, y: yPos, size, font, color});
    };

    centerText(achievement.toUpperCase(), 470, 26, bold);
    centerText('THIS ACKNOWLEDGES THAT', 420, 11, regular, rgb(0.4, 0.45, 0.52));
    centerText(recipient || 'Recipient Name', 368, 30, bold, rgb(0.06, 0.1, 0.18));
    centerText(`attended and contributed to ${eventTitle}`, 320, 14, regular);
    centerText(`Issued on ${dateYmd} by ${issuer}${certNumber ? ` | Ref: ${certNumber}` : ''}`, 275, 11, regular, rgb(0.35, 0.4, 0.48));

    const sigCanvas = sigCanvasRef.current;
    if (sigCanvas) {
      const pngUrl = sigCanvas.toDataURL('image/png');
      const pngBytes = await fetch(pngUrl).then((r) => r.arrayBuffer());
      const embedded = await doc.embedPng(pngBytes);
      page.drawImage(embedded, {x: 345, y: 120, width: 150, height: 50});
    }
    page.drawLine({start: {x: 310, y: 112}, end: {x: 530, y: 112}, thickness: 1, color: rgb(0.3, 0.35, 0.42)});
    centerText(signerText || issuer, 94, 10, regular);
    centerText('User-generated certificate - not an independently verified credential', 52, 8, regular, rgb(0.5, 0.55, 0.62));

    const bytes = await doc.save();
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), `certificate-${recipient || 'event'}.pdf`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Recipient Name</label>
              <input value={recipient} onChange={(e) => setRecipient(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Event Name</label>
              <input value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Achievement / Title</label>
              <input value={achievement} onChange={(e) => setAchievement(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Date</label>
              <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className={`${inputCls} font-mono`} />
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Issuer / Organisation</label>
              <input value={issuer} onChange={(e) => setIssuer(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Certificate # (Optional)</label>
              <input value={certNumber} onChange={(e) => setCertNumber(e.target.value)} className={`${inputCls} font-mono`} />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Draw Optional Signature</label>
              <canvas
                ref={sigCanvasRef}
                width={300}
                height={70}
                onPointerDown={startDraw}
                onPointerMove={moveDraw}
                onPointerUp={() => setDrawing(false)}
                onPointerLeave={() => setDrawing(false)}
                className="border border-slate-200 dark:border-slate-700 rounded-lg bg-white touch-none"
              />
            </div>
            <div className="space-y-2">
              <label className="block font-medium text-slate-600 dark:text-slate-400">Signature Label</label>
              <input value={signerText} onChange={(e) => setSignerText(e.target.value)} className={inputCls} />
              <div className="flex gap-2">
                <button onClick={clearSignature} className={btnGhostCls}>Clear Drawn Signature</button>
                <button onClick={() => void exportCertificatePdf()} className={btnPrimaryCls}>Download Landscape PDF</button>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border-2 border-slate-800 dark:border-slate-200 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
          <div className="uppercase tracking-widest text-xs text-slate-500">{issuer}</div>
          <div className="text-xl font-bold tracking-wide">{achievement}</div>
          <div className="text-slate-500">Presented to</div>
          <div className="text-2xl font-bold">{recipient || 'Recipient Name'}</div>
          <div className="text-sm text-slate-700 dark:text-slate-300">for participation in {eventTitle}</div>
          <div className="font-mono text-slate-500">{dateYmd}{certNumber ? ` · Ref: ${certNumber}` : ''}</div>
          <div className="pt-4 text-[11px] text-slate-400">User-generated certificate — not an independently verified credential.</div>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch09EventsPartA(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b9-876': return <EventPlannerTool {...props} />;
    case 'b9-877': return <EventGuestRegisterTool {...props} />;
    case 'b9-878': return <EventRsvpManagerTool {...props} />;
    case 'b9-879': return <EventCheckInRegisterTool {...props} />;
    case 'b9-880': return <EventSeatingPlanTool {...props} />;
    case 'b9-881': return <EventBudgetAllocatorTool {...props} />;
    case 'b9-882': return <EventExpenseRegisterTool {...props} />;
    case 'b9-883': return <EventSupplierDirectoryTool {...props} />;
    case 'b9-884': return <EventRunOfShowTool {...props} />;
    case 'b9-885': return <EventVolunteerSchedulerTool {...props} />;
    case 'b9-886': return <EventEquipmentChecklistTool {...props} />;
    case 'b9-887': return <EventChecklistBuilderTool {...props} />;
    case 'b9-888': return <EventCertificateGeneratorTool {...props} />;
    default: return null;
  }
}
