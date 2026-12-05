import React, {useEffect, useMemo, useState} from 'react';
import {PDFDocument, StandardFonts, rgb} from 'pdf-lib';
import {
  AlertTriangle, ArrowLeft, ArrowRight, Calendar, CheckCircle2, Clock, Download,
  Flame, Play, Plus, RotateCcw, Trash2,
} from 'lucide-react';
import {ConfirmDialog} from '../../components/ui/ConfirmDialog';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {secureRandomId} from './notesEngines';
import {
  calcBillableSummary, calcCommercialTotals, calcExpenseLogSummary,
  calcHabitStreakStats, calcMonthlyCompletionPct, detectTimeOverlaps,
  distributeWorkloadPlan, evaluateDecisionMatrix, findCommonMeetingSlots,
  getDaysInMonth, matchWorkflowRules, parseTimeToMinutes, shiftYmd,
  type CommercialLineItem, type WorkflowRule,
} from './productivityEngines';

function sanitizePdf(s: string): string {
  return s.replace(/[^\x20-\x7E\n\r\t]/g, '?');
}

// =========================================================================
// #426 TASK MANAGER
// =========================================================================
interface TaskRec { id: string; kind: 'b5_task'; title: string; dueDate: string; priority: 'Low' | 'Medium' | 'High'; status: 'Todo' | 'In Progress' | 'Done'; }

const TaskManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [tasks, setTasks] = useState<TaskRec[]>([]);
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [priority, setPriority] = useState<TaskRec['priority']>('Medium');
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [lastDeleted, setLastDeleted] = useState<TaskRec | null>(null);
  const [confirmDel, setConfirmDel] = useState<TaskRec | null>(null);

  useEffect(() => {
    dbGetAll<TaskRec>('tasks').then((all) => setTasks(all.filter((x) => x.kind === 'b5_task')));
  }, []);

  const addTask = async () => {
    if (!title.trim()) return;
    const rec: TaskRec = {id: secureRandomId('tsk'), kind: 'b5_task', title: title.trim(), dueDate, priority, status: 'Todo'};
    await dbPut('tasks', rec);
    setTasks((p) => [rec, ...p]);
    setTitle('');
  };

  const visible = tasks.filter((t) => {
    if (statusFilter !== 'All' && t.status !== statusFilter) return false;
    return !search.trim() || t.title.toLowerCase().includes(search.toLowerCase());
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New task title..." className="sm:col-span-2 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex gap-1.5">
            <select value={priority} onChange={(e) => setPriority(e.target.value as TaskRec['priority'])} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option>High</option><option>Medium</option><option>Low</option>
            </select>
            <button type="button" onClick={addTask} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">Add</button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter tasks..." className="flex-1 h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          {['All', 'Todo', 'In Progress', 'Done'].map((st) => (
            <button key={st} type="button" onClick={() => setStatusFilter(st)} className={`px-2.5 py-1 rounded-lg border ${statusFilter === st ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>{st}</button>
          ))}
          {lastDeleted && (
            <button type="button" onClick={async () => { await dbPut('tasks', lastDeleted); setTasks((p) => [lastDeleted, ...p]); setLastDeleted(null); showToast('Restored task', 'success'); }} className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 flex items-center gap-1"><RotateCcw className="w-3 h-3" /> Undo Delete</button>
          )}
        </div>

        <div className="space-y-2">
          {visible.length === 0 && <div className="p-6 text-center text-slate-400">No tasks match current filter.</div>}
          {visible.map((t) => (
            <div key={t.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className={`font-semibold ${t.status === 'Done' ? 'line-through text-slate-400' : ''}`}>{t.title}</div>
                <div className="text-[11px] text-slate-400">Due {t.dueDate || 'unset'} · {t.priority} Priority</div>
              </div>
              <div className="flex items-center gap-2">
                <select value={t.status} onChange={async (e) => { const upd = {...t, status: e.target.value as TaskRec['status']}; await dbPut('tasks', upd); setTasks((p) => p.map((x) => (x.id === upd.id ? upd : x))); }} className="h-7 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option>Todo</option><option>In Progress</option><option>Done</option>
                </select>
                <button type="button" onClick={() => setConfirmDel(t)} className="text-rose-500 p-1"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
      <ConfirmDialog open={Boolean(confirmDel)} title="Delete Task?" description={`Remove "${confirmDel?.title}"? You can undo immediately afterward if needed.`} danger confirmLabel="Delete" onCancel={() => setConfirmDel(null)} onConfirm={async () => { if (!confirmDel) return; await dbDelete('tasks', confirmDel.id); setLastDeleted(confirmDel); setTasks((p) => p.filter((x) => x.id !== confirmDel.id)); setConfirmDel(null); }} />
    </ToolShell>
  );
};

// =========================================================================
// #427 DAILY PLANNER
// =========================================================================
interface DailyActivity { id: string; kind: 'daily_plan'; dateYmd: string; label: string; startTime: string; endTime: string; done: boolean; }

const DailyPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dateYmd, setDateYmd] = useState(new Date().toISOString().slice(0, 10));
  const [items, setItems] = useState<DailyActivity[]>([]);
  const [label, setLabel] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');

  useEffect(() => {
    dbGetAll<DailyActivity>('tasks').then((all) => setItems(all.filter((x) => x.kind === 'daily_plan')));
  }, []);

  const dayItems = useMemo(() => items.filter((i) => i.dateYmd === dateYmd).sort((a, b) => a.startTime.localeCompare(b.startTime)), [items, dateYmd]);
  const overlaps = useMemo(() => detectTimeOverlaps(dayItems), [dayItems]);

  const addActivity = async () => {
    if (!label.trim()) return;
    const rec: DailyActivity = {id: secureRandomId('dp'), kind: 'daily_plan', dateYmd, label: label.trim(), startTime, endTime, done: false};
    await dbPut('tasks', rec);
    setItems((p) => [...p, rec]);
    setLabel('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center">
          <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Activity..." className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <span>to</span>
          <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={addActivity} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">+ Add</button>
        </div>

        {overlaps.length > 0 && (
          <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Schedule overlap detected: {overlaps.map((o) => `"${o.aLabel}" & "${o.bLabel}" (${o.overlapMinutes} min)`).join('; ')}</span>
          </div>
        )}

        <div className="space-y-2">
          {dayItems.length === 0 && <div className="p-6 text-center text-slate-400">No activities planned for {dateYmd}.</div>}
          {dayItems.map((it) => (
            <div key={it.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-center">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input type="checkbox" checked={it.done} onChange={async () => { const upd = {...it, done: !it.done}; await dbPut('tasks', upd); setItems((p) => p.map((x) => (x.id === upd.id ? upd : x))); }} />
                <span className="font-mono text-slate-500">{it.startTime}–{it.endTime}</span>
                <span className={`font-semibold ${it.done ? 'line-through text-slate-400' : ''}`}>{it.label}</span>
              </label>
              <button type="button" onClick={async () => { await dbDelete('tasks', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-500"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #428 WEEKLY PLANNER
// =========================================================================
const DAYS_7 = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
interface WeeklyItem { id: string; kind: 'weekly_plan'; weekKey: string; day: string; title: string; time: string; done: boolean; }

const WeeklyPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [weekKey, setWeekKey] = useState('2026-W48');
  const [items, setItems] = useState<WeeklyItem[]>([]);
  const [day, setDay] = useState<string>('Mon');
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('10:00');

  useEffect(() => {
    dbGetAll<WeeklyItem>('tasks').then((all) => setItems(all.filter((x) => x.kind === 'weekly_plan')));
  }, []);

  const weekItems = items.filter((i) => i.weekKey === weekKey);
  const completedCount = weekItems.filter((i) => i.done).length;

  const duplicateToNextWeek = async () => {
    const num = Number(weekKey.split('-W')[1] || 1) + 1;
    const nextKey = `${weekKey.split('-W')[0]}-W${String(num).padStart(2, '0')}`;
    const clones = weekItems.map((it) => ({...it, id: secureRandomId('wp'), weekKey: nextKey, done: false}));
    for (const c of clones) await dbPut('tasks', c);
    setItems((p) => [...p, ...clones]);
    setWeekKey(nextKey);
    showToast(`Copied ${clones.length} items to ${nextKey}`, 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center">
          <input value={weekKey} onChange={(e) => setWeekKey(e.target.value)} className="w-28 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <select value={day} onChange={(e) => setDay(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {DAYS_7.map((d) => <option key={d}>{d}</option>)}
          </select>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Activity..." className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={async () => { if (!title.trim()) return; const rec: WeeklyItem = {id: secureRandomId('wp'), kind: 'weekly_plan', weekKey, day, title: title.trim(), time, done: false}; await dbPut('tasks', rec); setItems((p) => [...p, rec]); setTitle(''); }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Add</button>
          <button type="button" onClick={duplicateToNextWeek} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Duplicate to Next Week</button>
        </div>
        <div className="text-slate-500">Week Completion: {completedCount} / {weekItems.length}</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5">
          {DAYS_7.map((d) => (
            <div key={d} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 space-y-2 min-h-[160px]">
              <div className="font-bold text-center pb-1 border-b border-slate-100 dark:border-slate-800">{d}</div>
              {weekItems.filter((i) => i.day === d).map((it) => (
                <div key={it.id} className="p-2 rounded bg-slate-50 dark:bg-slate-950 space-y-1">
                  <label className="flex items-start gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={it.done} onChange={async () => { const upd = {...it, done: !it.done}; await dbPut('tasks', upd); setItems((p) => p.map((x) => (x.id === upd.id ? upd : x))); }} />
                    <span className={it.done ? 'line-through text-slate-400' : ''}><strong>{it.time}</strong> {it.title}</span>
                  </label>
                  <div className="flex justify-between items-center text-[10px]">
                    <select value={it.day} onChange={async (e) => { const upd = {...it, day: e.target.value}; await dbPut('tasks', upd); setItems((p) => p.map((x) => (x.id === upd.id ? upd : x))); }} className="bg-transparent text-blue-600">
                      {DAYS_7.map((opt) => <option key={opt} value={opt}>Move → {opt}</option>)}
                    </select>
                    <button type="button" onClick={async () => { await dbDelete('tasks', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-500">Del</button>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #429 MONTHLY PLANNER
// =========================================================================
interface MonthlyEvent { id: string; kind: 'monthly_event'; dateYmd: string; category: string; title: string; }

const MonthlyPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [events, setEvents] = useState<MonthlyEvent[]>([]);
  const [selDate, setSelDate] = useState(now.toISOString().slice(0, 10));
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Work');
  const [catFilter, setCatFilter] = useState('All');

  useEffect(() => {
    dbGetAll<MonthlyEvent>('tasks').then((all) => setEvents(all.filter((x) => x.kind === 'monthly_event')));
  }, []);

  const daysCount = getDaysInMonth(year, month);
  const startDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const navMonth = (delta: number) => {
    let m = month + delta;
    let y = year;
    if (m < 1) { m = 12; y -= 1; }
    if (m > 12) { m = 1; y += 1; }
    setYear(y); setMonth(m);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => navMonth(-1)} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700"><ArrowLeft className="w-3.5 h-3.5" /></button>
            <span className="font-bold text-sm font-mono">{year}-{String(month).padStart(2, '0')} ({daysCount} days)</span>
            <button type="button" onClick={() => navMonth(1)} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700"><ArrowRight className="w-3.5 h-3.5" /></button>
          </div>
          <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option>All</option><option>Work</option><option>Personal</option><option>Study</option><option>Deadline</option>
          </select>
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="text-center font-bold text-slate-400">{d}</div>)}
          {Array.from({length: startDow}).map((_, i) => <div key={`b_${i}`} />)}
          {Array.from({length: daysCount}, (_, idx) => {
            const dYmd = `${year}-${String(month).padStart(2, '0')}-${String(idx + 1).padStart(2, '0')}`;
            const dayEvs = events.filter((ev) => ev.dateYmd === dYmd && (catFilter === 'All' || ev.category === catFilter));
            return (
              <button key={dYmd} type="button" onClick={() => setSelDate(dYmd)} className={`p-1.5 min-h-[68px] text-left rounded-lg border flex flex-col justify-between ${selDate === dYmd ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'}`}>
                <span className="font-mono font-bold text-[11px]">{idx + 1}</span>
                <div className="space-y-0.5 w-full">
                  {dayEvs.slice(0, 2).map((ev) => <div key={ev.id} className="truncate px-1 py-0.5 rounded bg-blue-100 dark:bg-blue-900/50 text-[10px]">{ev.title}</div>)}
                  {dayEvs.length > 2 && <div className="text-[9px] text-slate-400">+{dayEvs.length - 2} more</div>}
                </div>
              </button>
            );
          })}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold">Events on {selDate}</div>
          <div className="flex flex-wrap gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Event / Task..." className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Work</option><option>Personal</option><option>Study</option><option>Deadline</option></select>
            <button type="button" onClick={async () => { if (!title.trim()) return; const rec: MonthlyEvent = {id: secureRandomId('me'), kind: 'monthly_event', dateYmd: selDate, category, title: title.trim()}; await dbPut('tasks', rec); setEvents((p) => [...p, rec]); setTitle(''); }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Add Event</button>
          </div>
          {events.filter((e) => e.dateYmd === selDate).map((e) => (
            <div key={e.id} className="flex justify-between items-center p-2 rounded bg-slate-50 dark:bg-slate-950">
              <span>[{e.category}] {e.title}</span>
              <button type="button" onClick={async () => { await dbDelete('tasks', e.id); setEvents((p) => p.filter((x) => x.id !== e.id)); }} className="text-rose-500">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #430 KANBAN BOARD (Drag-and-drop + keyboard move controls + custom cols)
// =========================================================================
interface KanbanCard { id: string; kind: 'b5_kanban'; column: string; title: string; priority: string; }

const KanbanBoardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [columns, setColumns] = useState(['Backlog', 'To Do', 'In Progress', 'Review', 'Done']);
  const [cards, setCards] = useState<KanbanCard[]>([]);
  const [title, setTitle] = useState('');
  const [newCol, setNewCol] = useState('');

  useEffect(() => {
    dbGetAll<KanbanCard>('tasks').then((all) => setCards(all.filter((x) => x.kind === 'b5_kanban')));
  }, []);

  const moveCard = async (card: KanbanCard, targetCol: string) => {
    const upd = {...card, column: targetCol};
    await dbPut('tasks', upd);
    setCards((p) => p.map((x) => (x.id === upd.id ? upd : x)));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New card title..." className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <button type="button" onClick={async () => { if (!title.trim()) return; const rec: KanbanCard = {id: secureRandomId('kbcard'), kind: 'b5_kanban', column: columns[0], title: title.trim(), priority: 'Medium'}; await dbPut('tasks', rec); setCards((p) => [rec, ...p]); setTitle(''); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">+ Add Card</button>
          <input value={newCol} onChange={(e) => setNewCol(e.target.value)} placeholder="Custom column..." className="w-36 h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <button type="button" onClick={() => { if (newCol.trim() && !columns.includes(newCol.trim())) { setColumns((p) => [...p, newCol.trim()]); setNewCol(''); } }} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">+ Column</button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {columns.map((col, colIdx) => (
            <div
              key={col}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { const id = e.dataTransfer.getData('text/plain'); const found = cards.find((c) => c.id === id); if (found) void moveCard(found, col); }}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 space-y-2 min-h-[220px]"
            >
              <div className="font-bold flex justify-between items-center"><span>{col}</span><span className="text-slate-400">{cards.filter((c) => c.column === col).length}</span></div>
              {cards.filter((c) => c.column === col).map((c) => (
                <div key={c.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', c.id)} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5 cursor-grab">
                  <div className="font-semibold">{c.title}</div>
                  <div className="flex justify-between items-center text-[10px]">
                    <div className="flex gap-1">
                      <button type="button" disabled={colIdx === 0} onClick={() => moveCard(c, columns[colIdx - 1])} className="px-1.5 py-0.5 border rounded disabled:opacity-30">←</button>
                      <button type="button" disabled={colIdx === columns.length - 1} onClick={() => moveCard(c, columns[colIdx + 1])} className="px-1.5 py-0.5 border rounded disabled:opacity-30">→</button>
                    </div>
                    <button type="button" onClick={async () => { await dbDelete('tasks', c.id); setCards((p) => p.filter((x) => x.id !== c.id)); }} className="text-rose-500">Del</button>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #431 PROJECT MANAGER
// =========================================================================
interface ProjectRec { id: string; kind: 'b5_project'; name: string; description: string; startDate: string; targetDate: string; status: string; priority: string; tasks: Array<{id: string; text: string; done: boolean}>; }

const ProjectManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [projects, setProjects] = useState<ProjectRec[]>([]);
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [targetDate, setTargetDate] = useState('');
  const [newTaskById, setNewTaskById] = useState<Record<string, string>>({});

  useEffect(() => {
    dbGetAll<ProjectRec>('tasks').then((all) => setProjects(all.filter((x) => x.kind === 'b5_project')));
  }, []);

  const addProject = async () => {
    if (!name.trim()) return;
    const rec: ProjectRec = {id: secureRandomId('prj'), kind: 'b5_project', name: name.trim(), description: '', startDate, targetDate, status: 'Active', priority: 'Medium', tasks: []};
    await dbPut('tasks', rec);
    setProjects((p) => [rec, ...p]);
    setName('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Project name..." className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={addProject} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">+ Create Project</button>
        </div>

        <div className="space-y-3">
          {projects.map((prj) => {
            const done = prj.tasks.filter((t) => t.done).length;
            const pct = prj.tasks.length > 0 ? Math.round((done / prj.tasks.length) * 100) : 0;
            return (
              <div key={prj.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                <div className="flex justify-between items-center">
                  <div><span className="font-bold text-sm">{prj.name}</span> <span className="text-slate-400">({prj.startDate} → {prj.targetDate || 'TBD'})</span></div>
                  <div className="flex items-center gap-2"><span className="font-mono font-bold text-emerald-600">{pct}%</span><button type="button" onClick={async () => { await dbDelete('tasks', prj.id); setProjects((p) => p.filter((x) => x.id !== prj.id)); }} className="text-rose-500"><Trash2 className="w-3.5 h-3.5" /></button></div>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-blue-600" style={{width: `${pct}%`}} /></div>
                <div className="flex gap-2">
                  <input value={newTaskById[prj.id] || ''} onChange={(e) => setNewTaskById((p) => ({...p, [prj.id]: e.target.value}))} placeholder="Add deliverable task..." className="flex-1 h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <button type="button" onClick={async () => { const txt = (newTaskById[prj.id] || '').trim(); if (!txt) return; const upd = {...prj, tasks: [...prj.tasks, {id: secureRandomId('pt'), text: txt, done: false}]}; await dbPut('tasks', upd); setProjects((p) => p.map((x) => (x.id === upd.id ? upd : x))); setNewTaskById((p) => ({...p, [prj.id]: ''})); }} className="h-8 px-3 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">+ Task</button>
                </div>
                <div className="space-y-1">
                  {prj.tasks.map((t) => (
                    <label key={t.id} className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={t.done} onChange={async () => { const upd = {...prj, tasks: prj.tasks.map((x) => (x.id === t.id ? {...x, done: !x.done} : x))}; await dbPut('tasks', upd); setProjects((p) => p.map((x) => (x.id === upd.id ? upd : x))); }} />
                      <span className={t.done ? 'line-through text-slate-400' : ''}>{t.text}</span>
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #432 PROJECT TIMELINE BUILDER
// =========================================================================
interface TimelineMilestone { id: string; title: string; startDate: string; endDate: string; dependsOn?: string; }

const ProjectTimelineTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [milestones, setMilestones] = useState<TimelineMilestone[]>([
    {id: 'm1', title: 'Discovery & Scope', startDate: '2026-12-01', endDate: '2026-12-05'},
    {id: 'm2', title: 'Core Build', startDate: '2026-12-06', endDate: '2026-12-15', dependsOn: 'm1'},
  ]);
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState('2026-12-16');
  const [endDate, setEndDate] = useState('2026-12-20');
  const [dependsOn, setDependsOn] = useState('');

  const addMilestone = () => {
    if (!title.trim()) return;
    setMilestones((p) => [...p, {id: secureRandomId('ms'), title: title.trim(), startDate, endDate, dependsOn: dependsOn || undefined}]);
    setTitle('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Visual timeline editor: lays out user-defined dates & dependencies clearly without inventing automated critical-path schedules.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Milestone title" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={dependsOn} onChange={(e) => setDependsOn(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="">No dependency</option>
            {milestones.map((m) => <option key={m.id} value={m.id}>After: {m.title}</option>)}
          </select>
          <button type="button" onClick={addMilestone} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Add Milestone</button>
        </div>

        <div className="flex justify-end"><button type="button" onClick={() => downloadText(JSON.stringify(milestones, null, 2), 'project-timeline.json', 'application/json')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export JSON</button></div>

        <div className="space-y-2 border-l-2 border-blue-500 pl-4">
          {milestones.map((m) => (
            <div key={m.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className="font-bold">{m.title}</div>
                <div className="text-slate-400 font-mono">{m.startDate} → {m.endDate} {m.dependsOn ? `· Depends on ${milestones.find((x) => x.id === m.dependsOn)?.title || m.dependsOn}` : ''}</div>
              </div>
              <button type="button" onClick={() => setMilestones((p) => p.filter((x) => x.id !== m.id))} className="text-rose-500">Remove</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #433 GANTT CHART BUILDER
// =========================================================================
interface GanttTask { id: string; name: string; startDay: number; durationDays: number; progressPct: number; dependency?: string; }

const GanttChartTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [tasks, setTasks] = useState<GanttTask[]>([
    {id: 'g1', name: 'Architecture Design', startDay: 1, durationDays: 4, progressPct: 100},
    {id: 'g2', name: 'Implementation Sprint', startDay: 5, durationDays: 8, progressPct: 60, dependency: 'Architecture Design'},
    {id: 'g3', name: 'Testing & Verification', startDay: 12, durationDays: 4, progressPct: 20, dependency: 'Implementation Sprint'},
  ]);
  const [zoom, setZoom] = useState<'Day' | 'Week' | 'Month'>('Day');
  const [name, setName] = useState('');
  const [startDay, setStartDay] = useState(1);
  const [durationDays, setDurationDays] = useState(3);

  const totalSpan = Math.max(15, ...tasks.map((t) => t.startDay + t.durationDays));
  const pxPerDay = zoom === 'Day' ? 28 : zoom === 'Week' ? 16 : 8;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Task name" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <label>Start Day <input type="number" min={1} value={startDay} onChange={(e) => setStartDay(Math.max(1, Number(e.target.value)))} className="w-16 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Duration <input type="number" min={1} value={durationDays} onChange={(e) => setDurationDays(Math.max(1, Number(e.target.value)))} className="w-16 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <button type="button" onClick={() => { if (!name.trim()) return; setTasks((p) => [...p, {id: secureRandomId('gt'), name: name.trim(), startDay, durationDays, progressPct: 0}]); setName(''); }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Task</button>
          <div className="flex gap-1 ml-auto">
            {(['Day', 'Week', 'Month'] as const).map((z) => (
              <button key={z} type="button" onClick={() => setZoom(z)} className={`px-2.5 py-1.5 rounded border ${zoom === z ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>{z}</button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto space-y-2.5">
          {tasks.map((t) => (
            <div key={t.id} className="flex items-center gap-3 min-w-[560px]">
              <div className="w-44 shrink-0 font-semibold truncate">{t.name} ({t.progressPct}%)</div>
              <div className="relative h-7 rounded bg-slate-100 dark:bg-slate-950 flex-1" style={{minWidth: `${totalSpan * pxPerDay}px`}}>
                <div className="absolute top-1 bottom-1 rounded bg-blue-500/30 border border-blue-600 overflow-hidden" style={{left: `${(t.startDay - 1) * pxPerDay}px`, width: `${t.durationDays * pxPerDay}px`}}>
                  <div className="h-full bg-blue-600" style={{width: `${t.progressPct}%`}} />
                </div>
              </div>
              <input type="range" min={0} max={100} value={t.progressPct} onChange={(e) => setTasks((p) => p.map((x) => (x.id === t.id ? {...x, progressPct: Number(e.target.value)} : x)))} className="w-20" />
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #434 GOAL TRACKER
// =========================================================================
interface GoalRec { id: string; kind: 'b5_goal'; title: string; category: string; targetDate: string; milestones: Array<{id: string; text: string; done: boolean}>; }

const GoalTrackerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [goals, setGoals] = useState<GoalRec[]>([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Learning');
  const [targetDate, setTargetDate] = useState('');
  const [msInput, setMsInput] = useState<Record<string, string>>({});

  useEffect(() => {
    dbGetAll<GoalRec>('tasks').then((all) => setGoals(all.filter((x) => x.kind === 'b5_goal')));
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Goal title" className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="w-32 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={async () => { if (!title.trim()) return; const rec: GoalRec = {id: secureRandomId('gl'), kind: 'b5_goal', title: title.trim(), category: category.trim() || 'Personal', targetDate, milestones: []}; await dbPut('tasks', rec); setGoals((p) => [rec, ...p]); setTitle(''); }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">+ Add Goal</button>
        </div>

        <div className="space-y-3">
          {goals.map((g) => {
            const done = g.milestones.filter((m) => m.done).length;
            const pct = g.milestones.length > 0 ? Math.round((done / g.milestones.length) * 100) : 0;
            return (
              <div key={g.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
                <div className="flex justify-between font-bold">
                  <span>[{g.category}] {g.title} {g.targetDate ? `· Target ${g.targetDate}` : ''}</span>
                  <div className="flex items-center gap-2"><span>{pct}%</span><button type="button" onClick={async () => { await dbDelete('tasks', g.id); setGoals((p) => p.filter((x) => x.id !== g.id)); }} className="text-rose-500">Del</button></div>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-emerald-500" style={{width: `${pct}%`}} /></div>
                <div className="flex gap-2">
                  <input value={msInput[g.id] || ''} onChange={(e) => setMsInput((p) => ({...p, [g.id]: e.target.value}))} placeholder="Add milestone..." className="flex-1 h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <button type="button" onClick={async () => { const txt = (msInput[g.id] || '').trim(); if (!txt) return; const upd = {...g, milestones: [...g.milestones, {id: secureRandomId('gm'), text: txt, done: false}]}; await dbPut('tasks', upd); setGoals((p) => p.map((x) => (x.id === upd.id ? upd : x))); setMsInput((p) => ({...p, [g.id]: ''})); }} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700">+ Milestone</button>
                </div>
                {g.milestones.map((m) => (
                  <label key={m.id} className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={m.done} onChange={async () => { const upd = {...g, milestones: g.milestones.map((x) => (x.id === m.id ? {...x, done: !x.done} : x))}; await dbPut('tasks', upd); setGoals((p) => p.map((x) => (x.id === upd.id ? upd : x))); }} />
                    <span className={m.done ? 'line-through text-slate-400' : ''}>{m.text}</span>
                  </label>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #435 HABIT TRACKER (Missed days genuinely break streaks)
// =========================================================================
interface HabitRec { id: string; kind: 'b5_habit'; name: string; completedDates: string[]; }

const HabitTrackerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [habits, setHabits] = useState<HabitRec[]>([]);
  const [name, setName] = useState('');
  const todayYmd = new Date().toISOString().slice(0, 10);
  const year = Number(todayYmd.slice(0, 4));
  const month = Number(todayYmd.slice(5, 7));

  useEffect(() => {
    dbGetAll<HabitRec>('tasks').then((all) => setHabits(all.filter((x) => x.kind === 'b5_habit')));
  }, []);

  const toggleDay = async (h: HabitRec, ymd: string) => {
    const has = h.completedDates.includes(ymd);
    const nextDates = has ? h.completedDates.filter((d) => d !== ymd) : [...h.completedDates, ymd];
    const upd = {...h, completedDates: nextDates};
    await dbPut('tasks', upd);
    setHabits((p) => p.map((x) => (x.id === upd.id ? upd : x)));
  };

  const last14 = Array.from({length: 14}, (_, i) => shiftYmd(todayYmd, -(13 - i)));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New daily habit (e.g. Read 20 mins)..." className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <button type="button" onClick={async () => { if (!name.trim()) return; const rec: HabitRec = {id: secureRandomId('hab'), kind: 'b5_habit', name: name.trim(), completedDates: []}; await dbPut('tasks', rec); setHabits((p) => [rec, ...p]); setName(''); }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">+ Add Habit</button>
        </div>

        <div className="space-y-3">
          {habits.map((h) => {
            const st = calcHabitStreakStats(h.completedDates, todayYmd);
            const monthPct = calcMonthlyCompletionPct(h.completedDates, year, month);
            return (
              <div key={h.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <div className="font-bold text-sm">{h.name}</div>
                  <div className="flex items-center gap-3 text-[11px]">
                    <span className="flex items-center gap-1 text-amber-600 font-semibold"><Flame className="w-3.5 h-3.5" /> Streak: {st.currentStreak}d</span>
                    <span>Best: {st.longestStreak}d</span>
                    <span>Month: {monthPct}%</span>
                    <button type="button" onClick={async () => { await dbDelete('tasks', h.id); setHabits((p) => p.filter((x) => x.id !== h.id)); }} className="text-rose-500">Del</button>
                  </div>
                </div>
                <div className="grid grid-cols-7 sm:grid-cols-14 gap-1">
                  {last14.map((ymd) => {
                    const checked = h.completedDates.includes(ymd);
                    return (
                      <button key={ymd} type="button" onClick={() => toggleDay(h, ymd)} title={ymd} className={`py-1.5 rounded border text-[10px] font-mono ${checked ? 'bg-emerald-600 text-white border-emerald-600 font-bold' : 'border-slate-200 dark:border-slate-700'}`}>
                        {ymd.slice(8)}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #436 ROUTINE BUILDER
// =========================================================================
interface RoutineRec { id: string; kind: 'b5_routine'; name: string; timeOfDay: string; steps: Array<{id: string; text: string; mins: number; done: boolean}>; }

const RoutineBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [routines, setRoutines] = useState<RoutineRec[]>([]);
  const [name, setName] = useState('');
  const [timeOfDay, setTimeOfDay] = useState('Morning');
  const [stepText, setStepText] = useState<Record<string, string>>({});

  useEffect(() => {
    dbGetAll<RoutineRec>('tasks').then((all) => setRoutines(all.filter((x) => x.kind === 'b5_routine')));
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex gap-2">
          <select value={timeOfDay} onChange={(e) => setTimeOfDay(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"><option>Morning</option><option>Study</option><option>Work</option><option>Evening</option></select>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Routine name..." className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <button type="button" onClick={async () => { if (!name.trim()) return; const rec: RoutineRec = {id: secureRandomId('rt'), kind: 'b5_routine', name: name.trim(), timeOfDay, steps: []}; await dbPut('tasks', rec); setRoutines((p) => [rec, ...p]); setName(''); }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">+ Routine</button>
        </div>
        <div className="space-y-3">
          {routines.map((r) => {
            const totalMins = r.steps.reduce((s, st) => s + st.mins, 0);
            return (
              <div key={r.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
                <div className="flex justify-between font-bold">
                  <span>[{r.timeOfDay}] {r.name} · {totalMins} min total</span>
                  <div className="flex gap-2">
                    <button type="button" onClick={async () => { const upd = {...r, steps: r.steps.map((s) => ({...s, done: false}))}; await dbPut('tasks', upd); setRoutines((p) => p.map((x) => (x.id === upd.id ? upd : x))); }} className="text-blue-600">Reset Steps</button>
                    <button type="button" onClick={async () => { await dbDelete('tasks', r.id); setRoutines((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-500">Del</button>
                  </div>
                </div>
                <div className="flex gap-2">
                  <input value={stepText[r.id] || ''} onChange={(e) => setStepText((p) => ({...p, [r.id]: e.target.value}))} placeholder="Add step (e.g. Stretch 10m)..." className="flex-1 h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <button type="button" onClick={async () => { const txt = (stepText[r.id] || '').trim(); if (!txt) return; const upd = {...r, steps: [...r.steps, {id: secureRandomId('rs'), text: txt, mins: 10, done: false}]}; await dbPut('tasks', upd); setRoutines((p) => p.map((x) => (x.id === upd.id ? upd : x))); setStepText((p) => ({...p, [r.id]: ''})); }} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700">+ Step</button>
                </div>
                {r.steps.map((s, idx) => (
                  <div key={s.id} className="flex justify-between items-center p-1.5 rounded bg-slate-50 dark:bg-slate-950">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={s.done} onChange={async () => { const upd = {...r, steps: r.steps.map((x) => (x.id === s.id ? {...x, done: !x.done} : x))}; await dbPut('tasks', upd); setRoutines((p) => p.map((x) => (x.id === upd.id ? upd : x))); }} />
                      <span className={s.done ? 'line-through text-slate-400' : ''}>{idx + 1}. {s.text} ({s.mins}m)</span>
                    </label>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #437 PRIORITY MATRIX (Eisenhower 4 Quadrants)
// =========================================================================
type Quadrant = 'do' | 'schedule' | 'delegate' | 'eliminate';
interface MatrixTask { id: string; kind: 'b5_eisenhower'; title: string; quadrant: Quadrant; }

const QUADRANTS: Array<{key: Quadrant; label: string; tone: string}> = [
  {key: 'do', label: 'Urgent & Important (Do First)', tone: 'border-rose-300 dark:border-rose-800'},
  {key: 'schedule', label: 'Not Urgent & Important (Schedule)', tone: 'border-blue-300 dark:border-blue-800'},
  {key: 'delegate', label: 'Urgent & Not Important (Delegate)', tone: 'border-amber-300 dark:border-amber-800'},
  {key: 'eliminate', label: 'Neither (Defer / Eliminate)', tone: 'border-slate-300 dark:border-slate-700'},
];

const PriorityMatrixTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<MatrixTask[]>([]);
  const [title, setTitle] = useState('');
  const [quadrant, setQuadrant] = useState<Quadrant>('do');

  useEffect(() => {
    dbGetAll<MatrixTask>('tasks').then((all) => setItems(all.filter((x) => x.kind === 'b5_eisenhower')));
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Task to prioritize..." className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <select value={quadrant} onChange={(e) => setQuadrant(e.target.value as Quadrant)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            {QUADRANTS.map((q) => <option key={q.key} value={q.key}>{q.label}</option>)}
          </select>
          <button type="button" onClick={async () => { if (!title.trim()) return; const rec: MatrixTask = {id: secureRandomId('em'), kind: 'b5_eisenhower', title: title.trim(), quadrant}; await dbPut('tasks', rec); setItems((p) => [rec, ...p]); setTitle(''); }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">+ Add</button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {QUADRANTS.map((q) => (
            <div key={q.key} className={`p-3.5 rounded-xl border-2 bg-white dark:bg-slate-900 space-y-2 ${q.tone}`}>
              <div className="font-bold">{q.label}</div>
              {items.filter((i) => i.quadrant === q.key).map((it) => (
                <div key={it.id} className="p-2 rounded bg-slate-50 dark:bg-slate-950 flex justify-between items-center gap-2">
                  <span>{it.title}</span>
                  <div className="flex items-center gap-1.5">
                    <select value={it.quadrant} onChange={async (e) => { const upd = {...it, quadrant: e.target.value as Quadrant}; await dbPut('tasks', upd); setItems((p) => p.map((x) => (x.id === upd.id ? upd : x))); }} className="h-6 px-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px]">
                      {QUADRANTS.map((o) => <option key={o.key} value={o.key}>{o.key}</option>)}
                    </select>
                    <button type="button" onClick={async () => { await dbDelete('tasks', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-500">Del</button>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #438 TIME BLOCK PLANNER
// =========================================================================
interface TimeBlock { id: string; label: string; category: string; color: string; startTime: string; endTime: string; }

const TimeBlockPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [blocks, setBlocks] = useState<TimeBlock[]>([
    {id: 'tb1', label: 'Deep Focus Writing', category: 'Focus', color: '#2563eb', startTime: '09:00', endTime: '11:00'},
    {id: 'tb2', label: 'Code Review', category: 'Team', color: '#059669', startTime: '11:30', endTime: '12:30'},
  ]);
  const [label, setLabel] = useState('');
  const [startTime, setStartTime] = useState('14:00');
  const [endTime, setEndTime] = useState('15:30');
  const [color, setColor] = useState('#7c3aed');

  const overlaps = useMemo(() => detectTimeOverlaps(blocks), [blocks]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center">
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Block title..." className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
          <button type="button" onClick={() => { if (!label.trim()) return; setBlocks((p) => [...p, {id: secureRandomId('tb'), label: label.trim(), category: 'Custom', color, startTime, endTime}]); setLabel(''); }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Block</button>
        </div>

        {overlaps.length > 0 && (
          <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-200">
            Overlap conflict: {overlaps.map((o) => `${o.aLabel} ↔ ${o.bLabel} (${o.overlapMinutes}m)`).join(', ')}
          </div>
        )}

        <div className="space-y-2">
          {[...blocks].sort((a, b) => a.startTime.localeCompare(b.startTime)).map((b) => {
            const mins = (parseTimeToMinutes(b.endTime) || 0) - (parseTimeToMinutes(b.startTime) || 0);
            return (
              <div key={b.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap justify-between items-center gap-2" style={{borderLeftWidth: '6px', borderLeftColor: b.color}}>
                <div><span className="font-bold">{b.label}</span> <span className="text-slate-400">({Math.max(0, mins)} min)</span></div>
                <div className="flex items-center gap-2">
                  <input type="time" value={b.startTime} onChange={(e) => setBlocks((p) => p.map((x) => (x.id === b.id ? {...x, startTime: e.target.value} : x)))} className="h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input type="time" value={b.endTime} onChange={(e) => setBlocks((p) => p.map((x) => (x.id === b.id ? {...x, endTime: e.target.value} : x)))} className="h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <button type="button" onClick={() => setBlocks((p) => p.filter((x) => x.id !== b.id))} className="text-rose-500">Del</button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #439 WORKLOAD DISTRIBUTOR
// =========================================================================
const WorkloadDistributorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const startYmd = new Date().toISOString().slice(0, 10);
  const [dailyCap, setDailyCap] = useState(6);
  const [tasks, setTasks] = useState([
    {id: 'w1', title: 'Research Report', effortHours: 10, deadlineYmd: shiftYmd(startYmd, 2)},
    {id: 'w2', title: 'Slide Deck', effortHours: 6, deadlineYmd: shiftYmd(startYmd, 3)},
  ]);
  const [title, setTitle] = useState('');
  const [hours, setHours] = useState(4);
  const [deadline, setDeadline] = useState(shiftYmd(startYmd, 3));

  const plan = useMemo(() => distributeWorkloadPlan(tasks, startYmd, dailyCap), [tasks, startYmd, dailyCap]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Produces an editable capacity-based allocation estimate. Over-capacity tasks remain explicitly unallocated rather than silently exceeding your daily cap.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center">
          <label>Daily Capacity (hrs): <input type="number" min={0.5} step={0.5} value={dailyCap} onChange={(e) => setDailyCap(Number(e.target.value))} className="w-16 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Task..." className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="number" min={0.5} step={0.5} value={hours} onChange={(e) => setHours(Number(e.target.value))} className="w-20 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={() => { if (!title.trim()) return; setTasks((p) => [...p, {id: secureRandomId('wt'), title: title.trim(), effortHours: hours, deadlineYmd: deadline}]); setTitle(''); }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Add Task</button>
        </div>

        {plan.unallocatedTasks.length > 0 && (
          <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200">
            <strong>Capacity Warning:</strong> {plan.unallocatedTasks.map((u) => `${u.title} (${u.unallocatedHours}h short before deadline)`).join('; ')}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {plan.days.map((d) => (
            <div key={d.dateYmd} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5">
              <div className="flex justify-between font-bold font-mono"><span>{d.dateYmd}</span><span>{d.totalHours}/{dailyCap}h</span></div>
              {d.allocations.length === 0 ? <div className="text-slate-400">Free capacity</div> : d.allocations.map((a, i) => (
                <div key={i} className="p-1.5 rounded bg-slate-50 dark:bg-slate-950 flex justify-between"><span>{a.title}</span><span className="font-mono">{a.hours}h</span></div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #440 DEADLINE TRACKER
// =========================================================================
interface DeadlineRec { id: string; kind: 'b5_deadline'; title: string; category: string; priority: string; dueYmd: string; done: boolean; }

const DeadlineTrackerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<DeadlineRec[]>([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Work');
  const [dueYmd, setDueYmd] = useState(new Date().toISOString().slice(0, 10));
  const todayYmd = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    dbGetAll<DeadlineRec>('tasks').then((all) => setItems(all.filter((x) => x.kind === 'b5_deadline')));
  }, []);

  const daysDiff = (target: string) => Math.round((Date.parse(`${target}T00:00:00Z`) - Date.parse(`${todayYmd}T00:00:00Z`)) / 86400000);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Deadline description..." className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="w-28 h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <input type="date" value={dueYmd} onChange={(e) => setDueYmd(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <button type="button" onClick={async () => { if (!title.trim()) return; const rec: DeadlineRec = {id: secureRandomId('dl'), kind: 'b5_deadline', title: title.trim(), category: category.trim() || 'General', priority: 'High', dueYmd, done: false}; await dbPut('tasks', rec); setItems((p) => [...p, rec]); setTitle(''); }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">+ Add</button>
        </div>
        <div className="space-y-2">
          {[...items].sort((a, b) => a.dueYmd.localeCompare(b.dueYmd)).map((d) => {
            const rem = daysDiff(d.dueYmd);
            const overdue = !d.done && rem < 0;
            return (
              <div key={d.id} className={`p-3 rounded-xl border flex justify-between items-center ${overdue ? 'border-rose-400 bg-rose-50/60 dark:bg-rose-950/30' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'}`}>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input type="checkbox" checked={d.done} onChange={async () => { const upd = {...d, done: !d.done}; await dbPut('tasks', upd); setItems((p) => p.map((x) => (x.id === upd.id ? upd : x))); }} />
                  <div>
                    <div className={`font-bold ${d.done ? 'line-through text-slate-400' : ''}`}>[{d.category}] {d.title}</div>
                    <div className={`text-[11px] ${overdue ? 'text-rose-600 font-semibold' : 'text-slate-400'}`}>Due {d.dueYmd} · {d.done ? 'Completed' : overdue ? `${Math.abs(rem)} days overdue` : `${rem} days left`}</div>
                  </div>
                </label>
                <button type="button" onClick={async () => { await dbDelete('tasks', d.id); setItems((p) => p.filter((x) => x.id !== d.id)); }} className="text-rose-500">Del</button>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #441 EVENT PLANNER
// =========================================================================
interface EventRec { id: string; kind: 'b5_event'; name: string; dateYmd: string; venue: string; schedule: string; guests: Array<{id: string; name: string; rsvp: 'Pending' | 'Going' | 'Declined'}>; }

const EventPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [events, setEvents] = useState<EventRec[]>([]);
  const [name, setName] = useState('Community Meetup');
  const [dateYmd, setDateYmd] = useState(new Date().toISOString().slice(0, 10));
  const [venue, setVenue] = useState('Main Hall');
  const [guestName, setGuestName] = useState<Record<string, string>>({});

  useEffect(() => {
    dbGetAll<EventRec>('tasks').then((all) => setEvents(all.filter((x) => x.kind === 'b5_event')));
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Event name" className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="Venue" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={async () => { if (!name.trim()) return; const rec: EventRec = {id: secureRandomId('ev'), kind: 'b5_event', name: name.trim(), dateYmd, venue, schedule: '18:00 Welcome\n19:00 Main Session', guests: []}; await dbPut('tasks', rec); setEvents((p) => [rec, ...p]); }} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">+ Create Event</button>
        </div>

        {events.map((ev) => (
          <div key={ev.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <div className="flex justify-between font-bold text-sm">
              <span>{ev.name} ({ev.dateYmd} · {ev.venue})</span>
              <div className="flex gap-2 text-xs font-normal">
                <button type="button" onClick={() => downloadText(JSON.stringify(ev, null, 2), `${ev.name.replace(/\s+/g, '-')}.json`, 'application/json')} className="text-blue-600">Export JSON</button>
                <button type="button" onClick={async () => { await dbDelete('tasks', ev.id); setEvents((p) => p.filter((x) => x.id !== ev.id)); }} className="text-rose-500">Del</button>
              </div>
            </div>
            <textarea value={ev.schedule} onChange={async (e) => { const upd = {...ev, schedule: e.target.value}; await dbPut('tasks', upd); setEvents((p) => p.map((x) => (x.id === upd.id ? upd : x))); }} rows={2} className="w-full p-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950" />
            <div className="flex gap-2">
              <input value={guestName[ev.id] || ''} onChange={(e) => setGuestName((p) => ({...p, [ev.id]: e.target.value}))} placeholder="Add guest..." className="flex-1 h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button type="button" onClick={async () => { const g = (guestName[ev.id] || '').trim(); if (!g) return; const upd = {...ev, guests: [...ev.guests, {id: secureRandomId('g'), name: g, rsvp: 'Pending' as const}]}; await dbPut('tasks', upd); setEvents((p) => p.map((x) => (x.id === upd.id ? upd : x))); setGuestName((p) => ({...p, [ev.id]: ''})); }} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700">+ Guest</button>
            </div>
            <div className="flex flex-wrap gap-2">
              {ev.guests.map((g) => (
                <div key={g.id} className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center gap-2">
                  <span>{g.name}</span>
                  <select value={g.rsvp} onChange={async (e) => { const upd = {...ev, guests: ev.guests.map((x) => (x.id === g.id ? {...x, rsvp: e.target.value as 'Pending' | 'Going' | 'Declined'} : x))}; await dbPut('tasks', upd); setEvents((p) => p.map((x) => (x.id === upd.id ? upd : x))); }} className="bg-transparent text-blue-600 font-semibold">
                    <option>Pending</option><option>Going</option><option>Declined</option>
                  </select>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #442 DECISION MATRIX
// =========================================================================
const DecisionMatrixTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [options, setOptions] = useState([{id: 'o1', name: 'Option A'}, {id: 'o2', name: 'Option B'}]);
  const [criteria, setCriteria] = useState([{id: 'c1', name: 'Cost', weight: 3}, {id: 'c2', name: 'Reliability', weight: 5}]);
  const [scores, setScores] = useState<Record<string, Record<string, number>>>({o1: {c1: 8, c2: 7}, o2: {c1: 5, c2: 9}});

  const results = useMemo(() => evaluateDecisionMatrix(options, criteria, scores), [options, criteria, scores]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Transparent weighted sum formula: Total = Σ (Criterion Weight × Option Score). All weights and scores remain directly editable.">
      <div className="space-y-4 text-xs">
        <div className="flex gap-2">
          <button type="button" onClick={() => setOptions((p) => [...p, {id: secureRandomId('opt'), name: `Option ${p.length + 1}`}])} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">+ Add Option</button>
          <button type="button" onClick={() => setCriteria((p) => [...p, {id: secureRandomId('crit'), name: `Criterion ${p.length + 1}`, weight: 3}])} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">+ Add Criterion</button>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="p-2">Criterion (Weight)</th>
                {options.map((o) => (
                  <th key={o.id} className="p-2"><input value={o.name} onChange={(e) => setOptions((p) => p.map((x) => (x.id === o.id ? {...x, name: e.target.value} : x)))} className="w-28 px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-transparent font-bold" /></th>
                ))}
              </tr>
            </thead>
            <tbody>
              {criteria.map((c) => (
                <tr key={c.id} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="p-2 flex items-center gap-1.5">
                    <input value={c.name} onChange={(e) => setCriteria((p) => p.map((x) => (x.id === c.id ? {...x, name: e.target.value} : x)))} className="w-28 px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-transparent" />
                    <input type="number" min={0} max={10} value={c.weight} onChange={(e) => setCriteria((p) => p.map((x) => (x.id === c.id ? {...x, weight: Number(e.target.value)} : x)))} className="w-12 px-1 py-1 rounded border border-slate-200 dark:border-slate-700 bg-transparent font-mono" />
                  </td>
                  {options.map((o) => (
                    <td key={o.id} className="p-2">
                      <input type="number" min={0} max={10} value={scores[o.id]?.[c.id] ?? 0} onChange={(e) => { const v = Number(e.target.value); setScores((p) => ({...p, [o.id]: {...(p[o.id] || {}), [c.id]: v}})); }} className="w-16 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="space-y-2">
          {results.map((r, i) => (
            <div key={r.optionId} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap justify-between items-center gap-2">
              <div className="font-bold">#{i + 1} {r.optionName}</div>
              <div className="text-slate-500 font-mono">{r.contributions.map((c) => `${c.criterionName}:${c.rawScore}×${c.weight}`).join(' + ')} = <strong className="text-blue-600">{r.weightedTotal} ({r.normalizedPct}%)</strong></div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #443 MEETING SCHEDULER (User-entered windows only; no calendar API)
// =========================================================================
const MeetingSchedulerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [windows, setWindows] = useState([
    {participant: 'Alice', startTime: '09:00', endTime: '13:00'},
    {participant: 'Alice', startTime: '14:30', endTime: '17:30'},
    {participant: 'Bob', startTime: '10:30', endTime: '16:00'},
  ]);
  const [workStart, setWorkStart] = useState('09:00');
  const [workEnd, setWorkEnd] = useState('17:00');
  const [durationMin, setDurationMin] = useState(30);
  const [newP, setNewP] = useState('');
  const [newS, setNewS] = useState('10:00');
  const [newE, setNewE] = useState('12:00');

  const slots = useMemo(() => findCommonMeetingSlots(windows, workStart, workEnd, durationMin), [windows, workStart, workEnd, durationMin]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Computes overlaps strictly from manually entered participant availability windows — no external calendar access or permissions are requested.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center">
          <label>Work Start <input type="time" value={workStart} onChange={(e) => setWorkStart(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Work End <input type="time" value={workEnd} onChange={(e) => setWorkEnd(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Min Duration (min) <input type="number" min={5} value={durationMin} onChange={(e) => setDurationMin(Number(e.target.value))} className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex flex-wrap gap-2">
            <input value={newP} onChange={(e) => setNewP(e.target.value)} placeholder="Participant name" className="flex-1 h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="time" value={newS} onChange={(e) => setNewS(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="time" value={newE} onChange={(e) => setNewE(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={() => { if (newP.trim()) { setWindows((p) => [...p, {participant: newP.trim(), startTime: newS, endTime: newE}]); setNewP(''); } }} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">+ Window</button>
          </div>
          {windows.map((w, i) => (
            <div key={i} className="flex justify-between items-center p-2 rounded bg-slate-50 dark:bg-slate-950">
              <span><strong>{w.participant}</strong>: {w.startTime} – {w.endTime}</span>
              <button type="button" onClick={() => setWindows((p) => p.filter((_, idx) => idx !== i))} className="text-rose-500">Remove</button>
            </div>
          ))}
        </div>

        <div className="p-4 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 space-y-1.5">
          <div className="font-bold text-sm">Matching Overlapping Time Slots ({slots.length})</div>
          {slots.length === 0 ? <div>No overlapping window meets the minimum duration.</div> : slots.map((s, i) => (
            <div key={i} className="font-mono font-semibold">{s.startTime} – {s.endTime} ({s.durationMinutes} min available)</div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #444 PERSONAL WORK LOG
// =========================================================================
interface WorkLogRec { id: string; kind: 'b5_worklog'; dateYmd: string; project: string; activity: string; startTime: string; endTime: string; notes: string; }

const PersonalWorkLogTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [logs, setLogs] = useState<WorkLogRec[]>([]);
  const [dateYmd, setDateYmd] = useState(new Date().toISOString().slice(0, 10));
  const [project, setProject] = useState('Core App');
  const [activity, setActivity] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('11:30');

  useEffect(() => {
    dbGetAll<WorkLogRec>('tasks').then((all) => setLogs(all.filter((x) => x.kind === 'b5_worklog')));
  }, []);

  const hoursFor = (l: WorkLogRec) => {
    const s = parseTimeToMinutes(l.startTime);
    const e = parseTimeToMinutes(l.endTime);
    return s !== null && e !== null && e > s ? (e - s) / 60 : 0;
  };

  const todayHours = logs.filter((l) => l.dateYmd === dateYmd).reduce((sum, l) => sum + hoursFor(l), 0);
  const totalHours = logs.reduce((sum, l) => sum + hoursFor(l), 0);
  const byProject = Object.entries(logs.reduce<Record<string, number>>((acc, l) => { acc[l.project] = (acc[l.project] || 0) + hoursFor(l); return acc; }, {}));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={project} onChange={(e) => setProject(e.target.value)} placeholder="Project" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={activity} onChange={(e) => setActivity(e.target.value)} placeholder="Activity" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex gap-1"><input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="flex-1 h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /><input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="flex-1 h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <button type="button" onClick={async () => { if (!activity.trim()) return; const rec: WorkLogRec = {id: secureRandomId('wl'), kind: 'b5_worklog', dateYmd, project: project.trim() || 'General', activity: activity.trim(), startTime, endTime, notes: ''}; await dbPut('tasks', rec); setLogs((p) => [rec, ...p]); setActivity(''); }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Log Work</button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-lg font-bold font-mono">{todayHours.toFixed(2)}h</div><div className="text-slate-500">Selected Date Total</div></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-lg font-bold font-mono">{totalHours.toFixed(2)}h</div><div className="text-slate-500">All Logged Hours</div></div>
          {byProject.slice(0, 2).map(([prj, hrs]) => (
            <div key={prj} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-lg font-bold font-mono">{hrs.toFixed(2)}h</div><div className="text-slate-500 truncate">{prj}</div></div>
          ))}
        </div>

        <div className="space-y-1.5">
          {logs.map((l) => (
            <div key={l.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-center">
              <span><strong>[{l.project}]</strong> {l.activity} · {l.dateYmd} ({l.startTime}–{l.endTime} · {hoursFor(l).toFixed(2)}h)</span>
              <button type="button" onClick={async () => { await dbDelete('tasks', l.id); setLogs((p) => p.filter((x) => x.id !== l.id)); }} className="text-rose-500">Del</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #445 BILLABLE HOURS TRACKER (Decimal.js)
// =========================================================================
interface BillableSession { id: string; kind: 'b5_billable'; client: string; project: string; hours: string; rate: string; billable: boolean; }

const BillableHoursTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sessions, setSessions] = useState<BillableSession[]>([]);
  const [client, setClient] = useState('Acme Studio');
  const [project, setProject] = useState('Design Retainer');
  const [hours, setHours] = useState('2.5');
  const [rate, setRate] = useState('85');
  const [billable, setBillable] = useState(true);

  useEffect(() => {
    dbGetAll<BillableSession>('finance').then((all) => setSessions(all.filter((x) => x.kind === 'b5_billable')));
  }, []);

  const summary = useMemo(() => calcBillableSummary(sessions), [sessions]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Totals use exact Decimal.js arithmetic and should be reviewed carefully before formal client billing.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-6 gap-2 items-center">
          <input value={client} onChange={(e) => setClient(e.target.value)} placeholder="Client" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={project} onChange={(e) => setProject(e.target.value)} placeholder="Project" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={hours} onChange={(e) => setHours(e.target.value)} placeholder="Hours" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={rate} onChange={(e) => setRate(e.target.value)} placeholder="Hourly Rate" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={billable} onChange={(e) => setBillable(e.target.checked)} /> Billable</label>
          <button type="button" onClick={async () => { const rec: BillableSession = {id: secureRandomId('bh'), kind: 'b5_billable', client, project, hours, rate, billable}; await dbPut('finance', rec); setSessions((p) => [rec, ...p]); }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Add Session</button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-lg font-bold font-mono">{summary.totalHours}h</div><div className="text-slate-500">Total Hours</div></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-lg font-bold font-mono">{summary.billableHours}h</div><div className="text-slate-500">Billable Hours</div></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-lg font-bold font-mono">{summary.nonBillableHours}h</div><div className="text-slate-500">Non-Billable</div></div>
          <div className="p-3 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30"><div className="text-lg font-bold font-mono text-emerald-700 dark:text-emerald-300">${summary.billableAmount}</div><div className="text-slate-500">Estimate (Review Before Billing)</div></div>
        </div>

        <div className="space-y-1.5">
          {sessions.map((s) => (
            <div key={s.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between">
              <span>{s.client} — {s.project} ({s.hours}h @ ${s.rate}/h · {s.billable ? 'Billable' : 'Non-billable'})</span>
              <button type="button" onClick={async () => { await dbDelete('finance', s.id); setSessions((p) => p.filter((x) => x.id !== s.id)); }} className="text-rose-500">Del</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #446 INVOICE GENERATOR & #447 QUOTATION GENERATOR (Decimal.js + pdf-lib)
// =========================================================================
const CommercialDocumentTool: React.FC<ToolComponentProps & {mode: 'invoice' | 'quotation'}> = ({tool, onBack, onSelectSuite, mode}) => {
  const isInv = mode === 'invoice';
  const [sender, setSender] = useState('Studio Example LLC');
  const [customer, setCustomer] = useState('Client Co.');
  const [docNum, setDocNum] = useState(isInv ? 'INV-2026-001' : 'QUO-2026-001');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueOrValidDate, setDueOrValidDate] = useState(shiftYmd(new Date().toISOString().slice(0, 10), 14));
  const [discountPct, setDiscountPct] = useState('0');
  const [taxRatePct, setTaxRatePct] = useState('10');
  const [notes, setNotes] = useState(isInv ? 'Payment due upon receipt unless agreed otherwise.' : 'Quotation valid until date listed above.');
  const [items, setItems] = useState<CommercialLineItem[]>([
    {description: 'Consultation & Implementation', qty: '10', unitPrice: '120.00'},
  ]);

  const totals = useMemo(() => calcCommercialTotals(items, discountPct, taxRatePct), [items, discountPct, taxRatePct]);

  const exportPdf = async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const page = doc.addPage([612, 792]);
    let y = 745;
    page.drawText(sanitizePdf(`${isInv ? 'INVOICE' : 'QUOTATION'} #${docNum}`), {x: 48, y, size: 18, font: bold, color: rgb(0.1, 0.15, 0.25)});
    y -= 24;
    page.drawText(sanitizePdf(`From: ${sender}`), {x: 48, y, size: 10, font});
    page.drawText(sanitizePdf(`To: ${customer}`), {x: 320, y, size: 10, font});
    y -= 16;
    page.drawText(sanitizePdf(`Date: ${issueDate}`), {x: 48, y, size: 10, font});
    page.drawText(sanitizePdf(`${isInv ? 'Due Date' : 'Valid Until'}: ${dueOrValidDate}`), {x: 320, y, size: 10, font});
    y -= 28;
    page.drawText('Description | Qty | Unit Price | Line Total', {x: 48, y, size: 10, font: bold});
    y -= 16;
    items.forEach((it, idx) => {
      if (y < 100) return;
      page.drawText(sanitizePdf(`${it.description}  |  ${it.qty}  |  $${it.unitPrice}  |  $${totals.lineTotals[idx]}`), {x: 48, y, size: 10, font});
      y -= 15;
    });
    y -= 14;
    page.drawText(sanitizePdf(`Subtotal: $${totals.subtotal} | Discount (${discountPct}%): -$${totals.discountAmount} | User Tax (${taxRatePct}%): $${totals.taxAmount}`), {x: 48, y, size: 10, font});
    y -= 18;
    page.drawText(sanitizePdf(`GRAND TOTAL: $${totals.grandTotal}`), {x: 48, y, size: 13, font: bold});
    y -= 24;
    page.drawText(sanitizePdf(`Notes: ${notes}`), {x: 48, y, size: 9, font});
    const bytes = await doc.save();
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), `${docNum.toLowerCase()}.pdf`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Totals are calculated exactly with Decimal.js from user-entered rates. EVERYTHING does not apply jurisdiction-specific tax or legal compliance rules automatically.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input value={sender} onChange={(e) => setSender(e.target.value)} placeholder="Business / Sender" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="Customer Name" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={docNum} onChange={(e) => setDocNum(e.target.value)} placeholder={isInv ? 'Invoice #' : 'Quotation #'} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={dueOrValidDate} onChange={(e) => setDueOrValidDate(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex gap-2">
            <input value={discountPct} onChange={(e) => setDiscountPct(e.target.value)} placeholder="Disc %" className="w-1/2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={taxRatePct} onChange={(e) => setTaxRatePct(e.target.value)} placeholder="Tax %" className="w-1/2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          {items.map((it, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
              <input value={it.description} onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? {...x, description: e.target.value} : x)))} placeholder="Item description" className="col-span-6 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input value={it.qty} onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? {...x, qty: e.target.value} : x)))} placeholder="Qty" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input value={it.unitPrice} onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? {...x, unitPrice: e.target.value} : x)))} placeholder="Unit $" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <span className="col-span-1 font-mono font-semibold">${totals.lineTotals[idx]}</span>
              <button type="button" onClick={() => setItems((p) => p.filter((_, i) => i !== idx))} className="col-span-1 text-rose-500">Del</button>
            </div>
          ))}
          <button type="button" onClick={() => setItems((p) => [...p, {description: '', qty: '1', unitPrice: '0'}])} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">+ Line Item</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-center gap-4">
          <div className="space-y-1 font-mono">
            <div>Subtotal: ${totals.subtotal}</div>
            <div>Discount ({discountPct}%): -${totals.discountAmount}</div>
            <div>User-entered Tax ({taxRatePct}%): ${totals.taxAmount}</div>
            <div className="text-base font-bold text-blue-600">Total: ${totals.grandTotal}</div>
          </div>
          <div className="flex flex-col gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Document notes" className="w-64 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={exportPdf} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold flex items-center justify-center gap-1.5"><Download className="w-4 h-4" /> Export PDF</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #448 EXPENSE LOGBOOK
// =========================================================================
interface ExpenseRec { id: string; kind: 'b5_expense'; dateYmd: string; category: string; amount: string; method: string; description: string; }

const ExpenseLogbookTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [entries, setEntries] = useState<ExpenseRec[]>([]);
  const [dateYmd, setDateYmd] = useState(new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState('Supplies');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('Card');
  const [description, setDescription] = useState('');

  useEffect(() => {
    dbGetAll<ExpenseRec>('finance').then((all) => setEntries(all.filter((x) => x.kind === 'b5_expense')));
  }, []);

  const summary = useMemo(() => calcExpenseLogSummary(entries), [entries]);

  const exportCsv = () => {
    const rows = ['Date,Category,Amount,Payment Method,Description', ...entries.map((e) => `${e.dateYmd},"${e.category}",${e.amount},"${e.method}","${e.description.replace(/"/g, '""')}"`)];
    downloadText(rows.join('\n'), 'expense-logbook.csv', 'text/csv');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Strictly manual local expense tracking — EVERYTHING does not connect to banks or card institutions.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-6 gap-2">
          <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <select value={method} onChange={(e) => setMethod(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Card</option><option>Cash</option><option>Bank Transfer</option></select>
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={async () => { if (!amount.trim()) return; const rec: ExpenseRec = {id: secureRandomId('exp'), kind: 'b5_expense', dateYmd, category, amount, method, description}; await dbPut('finance', rec); setEntries((p) => [rec, ...p]); setAmount(''); setDescription(''); }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Log</button>
        </div>

        <div className="flex flex-wrap justify-between items-center gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="font-bold text-sm font-mono">Total Recorded: ${summary.totalAmount}</div>
          <div className="flex gap-2">
            <button type="button" onClick={exportCsv} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
            <button type="button" onClick={() => downloadText(JSON.stringify(entries, null, 2), 'expense-logbook.json', 'application/json')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export JSON</button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {summary.byCategory.map((c) => <span key={c.category} className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono">{c.category}: ${c.amount}</span>)}
        </div>

        <div className="space-y-1.5">
          {entries.map((e) => (
            <div key={e.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between">
              <span>{e.dateYmd} · <strong>[{e.category}]</strong> {e.description || 'Expense'} ({e.method}) — <span className="font-mono font-bold">${e.amount}</span></span>
              <button type="button" onClick={async () => { await dbDelete('finance', e.id); setEntries((p) => p.filter((x) => x.id !== e.id)); }} className="text-rose-500">Del</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #449 PERSONAL WORKFLOW AUTOMATOR (Strictly in-app only)
// =========================================================================
const WorkflowAutomatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [rules, setRules] = useState<Array<WorkflowRule & {kind: 'b5_workflow'}>>([]);
  const [history, setHistory] = useState<Array<{at: string; ruleName: string; detail: string}>>([]);
  const [name, setName] = useState('Follow-up Note on Study');
  const [trigger, setTrigger] = useState<WorkflowRule['trigger']>('manual_run');
  const [kw, setKw] = useState('');
  const [actionType, setActionType] = useState<WorkflowRule['actionType']>('create_note');
  const [payload, setPayload] = useState('Review completed workflow checklist item.');
  const [testEvent, setTestEvent] = useState('study session complete');

  useEffect(() => {
    dbGetAll<WorkflowRule & {kind: 'b5_workflow'}>('toolState').then((all) => setRules(all.filter((x) => x.kind === 'b5_workflow')));
  }, []);

  const executeRule = async (r: WorkflowRule) => {
    if (r.actionType === 'create_note') {
      await dbPut('notes', {id: secureRandomId('qn'), kind: 'quick_note', title: `[Workflow] ${r.name}`, body: r.actionPayload, createdAt: Date.now(), updatedAt: Date.now()});
    } else if (r.actionType === 'create_followup_task') {
      await dbPut('tasks', {id: secureRandomId('tsk'), kind: 'b5_task', title: r.actionPayload, dueDate: new Date().toISOString().slice(0, 10), priority: 'Medium', status: 'Todo'});
    }
    setHistory((p) => [{at: new Date().toLocaleTimeString(), ruleName: r.name, detail: `${r.actionType}: ${r.actionPayload}`}, ...p]);
  };

  const runMatched = async () => {
    const matched = matchWorkflowRules(rules, trigger, testEvent);
    for (const r of matched) await executeRule(r);
    showToast(`Executed ${matched.length} matching in-app rule(s)`, matched.length > 0 ? 'success' : 'info');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Executes strictly inside EVERYTHING (creating local notes/tasks/logs). Does NOT automate Android OS apps, SMS, or external services.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Rule name" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={trigger} onChange={(e) => setTrigger(e.target.value as WorkflowRule['trigger'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="manual_run">Manual / Event Trigger</option>
            <option value="task_completed">Task Completed Event</option>
            <option value="habit_checked">Habit Checked Event</option>
          </select>
          <input value={kw} onChange={(e) => setKw(e.target.value)} placeholder="Condition keyword (optional)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={actionType} onChange={(e) => setActionType(e.target.value as WorkflowRule['actionType'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="create_note">Create Local Quick Note</option>
            <option value="create_followup_task">Create Follow-up Task</option>
            <option value="increment_counter">Log In-App Execution</option>
          </select>
          <input value={payload} onChange={(e) => setPayload(e.target.value)} placeholder="Action content..." className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={async () => { const rec = {id: secureRandomId('wf'), kind: 'b5_workflow' as const, name, enabled: true, trigger, conditionKeyword: kw, actionType, actionPayload: payload}; await dbPut('toolState', rec); setRules((p) => [rec, ...p]); }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Save Rule</button>
        </div>

        <div className="flex gap-2 items-center">
          <input value={testEvent} onChange={(e) => setTestEvent(e.target.value)} placeholder="Simulated event text..." className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <button type="button" onClick={runMatched} className="h-9 px-4 rounded-lg bg-emerald-600 text-white font-semibold flex items-center gap-1"><Play className="w-3.5 h-3.5" /> Test &amp; Run Matching Rules</button>
        </div>

        <div className="space-y-2">
          {rules.map((r) => (
            <div key={r.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-center">
              <div>
                <div className="font-bold">{r.name}</div>
                <div className="text-slate-400">When {r.trigger} {r.conditionKeyword ? `(contains "${r.conditionKeyword}")` : ''} → {r.actionType}</div>
              </div>
              <div className="flex items-center gap-2">
                <input type="checkbox" checked={r.enabled} onChange={async () => { const upd = {...r, enabled: !r.enabled}; await dbPut('toolState', upd); setRules((p) => p.map((x) => (x.id === upd.id ? upd : x))); }} />
                <button type="button" onClick={async () => { await dbDelete('toolState', r.id); setRules((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-500">Del</button>
              </div>
            </div>
          ))}
        </div>

        {history.length > 0 && (
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-1">
            <div className="font-bold">Execution History</div>
            {history.map((h, i) => <div key={i} className="font-mono text-[11px]">{h.at} — {h.ruleName}: {h.detail}</div>)}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #450 PRODUCTIVITY DASHBOARD
// =========================================================================
const ProductivityDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [tasks, setTasks] = useState<TaskRec[]>([]);
  const [habits, setHabits] = useState<HabitRec[]>([]);
  const [goals, setGoals] = useState<GoalRec[]>([]);
  const [deadlines, setDeadlines] = useState<DeadlineRec[]>([]);
  const [projects, setProjects] = useState<ProjectRec[]>([]);
  const [worklogs, setWorklogs] = useState<WorkLogRec[]>([]);
  const [widgets, setWidgets] = useState({tasks: true, habits: true, deadlines: true, projects: true, work: true});

  useEffect(() => {
    dbGetAll<{id: string; kind?: string}>('tasks').then((all) => {
      setTasks(all.filter((x) => x.kind === 'b5_task') as TaskRec[]);
      setHabits(all.filter((x) => x.kind === 'b5_habit') as HabitRec[]);
      setGoals(all.filter((x) => x.kind === 'b5_goal') as GoalRec[]);
      setDeadlines(all.filter((x) => x.kind === 'b5_deadline') as DeadlineRec[]);
      setProjects(all.filter((x) => x.kind === 'b5_project') as ProjectRec[]);
      setWorklogs(all.filter((x) => x.kind === 'b5_worklog') as WorkLogRec[]);
    });
    dbGetAll<{id: string; widgets: typeof widgets}>('toolState').then((all) => {
      const saved = all.find((x) => x.id === 'b5_dashboard_prefs');
      if (saved?.widgets) setWidgets(saved.widgets);
    });
  }, []);

  const toggleWidget = async (k: keyof typeof widgets) => {
    const next = {...widgets, [k]: !widgets[k]};
    setWidgets(next);
    await dbPut('toolState', {id: 'b5_dashboard_prefs', widgets: next});
  };

  const todayYmd = new Date().toISOString().slice(0, 10);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <span className="font-bold mr-2">Visible Widgets:</span>
          {(['tasks', 'habits', 'deadlines', 'projects', 'work'] as const).map((k) => (
            <label key={k} className="flex items-center gap-1.5 cursor-pointer capitalize">
              <input type="checkbox" checked={widgets[k]} onChange={() => toggleWidget(k)} /> {k}
            </label>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {widgets.tasks && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5">
              <div className="font-bold text-sm flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-blue-600" /> Tasks Summary</div>
              <div>Open: <strong>{tasks.filter((t) => t.status !== 'Done').length}</strong> · Completed: <strong>{tasks.filter((t) => t.status === 'Done').length}</strong></div>
            </div>
          )}
          {widgets.habits && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5">
              <div className="font-bold text-sm flex items-center gap-1.5"><Flame className="w-4 h-4 text-amber-500" /> Habits Today</div>
              <div>{habits.filter((h) => h.completedDates.includes(todayYmd)).length} of {habits.length} habits checked today</div>
            </div>
          )}
          {widgets.deadlines && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5">
              <div className="font-bold text-sm flex items-center gap-1.5"><Calendar className="w-4 h-4 text-rose-500" /> Deadlines</div>
              <div>Pending: <strong>{deadlines.filter((d) => !d.done).length}</strong> · Overdue: <strong className="text-rose-600">{deadlines.filter((d) => !d.done && d.dueYmd < todayYmd).length}</strong></div>
            </div>
          )}
          {widgets.projects && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5">
              <div className="font-bold text-sm">Projects &amp; Goals</div>
              <div>{projects.length} active projects · {goals.length} tracked goals</div>
            </div>
          )}
          {widgets.work && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5">
              <div className="font-bold text-sm flex items-center gap-1.5"><Clock className="w-4 h-4 text-emerald-600" /> Work Logs</div>
              <div>{worklogs.length} sessions recorded across {new Set(worklogs.map((w) => w.project)).size} project(s)</div>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch05ProductivityTool(props: ToolComponentProps): React.ReactNode {
  switch (props.tool.componentKey) {
    case 'b5-426': return <TaskManagerTool {...props} />;
    case 'b5-427': return <DailyPlannerTool {...props} />;
    case 'b5-428': return <WeeklyPlannerTool {...props} />;
    case 'b5-429': return <MonthlyPlannerTool {...props} />;
    case 'b5-430': return <KanbanBoardTool {...props} />;
    case 'b5-431': return <ProjectManagerTool {...props} />;
    case 'b5-432': return <ProjectTimelineTool {...props} />;
    case 'b5-433': return <GanttChartTool {...props} />;
    case 'b5-434': return <GoalTrackerTool {...props} />;
    case 'b5-435': return <HabitTrackerTool {...props} />;
    case 'b5-436': return <RoutineBuilderTool {...props} />;
    case 'b5-437': return <PriorityMatrixTool {...props} />;
    case 'b5-438': return <TimeBlockPlannerTool {...props} />;
    case 'b5-439': return <WorkloadDistributorTool {...props} />;
    case 'b5-440': return <DeadlineTrackerTool {...props} />;
    case 'b5-441': return <EventPlannerTool {...props} />;
    case 'b5-442': return <DecisionMatrixTool {...props} />;
    case 'b5-443': return <MeetingSchedulerTool {...props} />;
    case 'b5-444': return <PersonalWorkLogTool {...props} />;
    case 'b5-445': return <BillableHoursTool {...props} />;
    case 'b5-446': return <CommercialDocumentTool {...props} mode="invoice" />;
    case 'b5-447': return <CommercialDocumentTool {...props} mode="quotation" />;
    case 'b5-448': return <ExpenseLogbookTool {...props} />;
    case 'b5-449': return <WorkflowAutomatorTool {...props} />;
    case 'b5-450': return <ProductivityDashboardTool {...props} />;
    default: return null;
  }
}
