import React, {useEffect, useMemo, useRef, useState} from 'react';
import {PDFDocument, StandardFonts, rgb} from 'pdf-lib';
import {ToolShell} from '../../components/ui/ToolShell';
import {ALL_TOOLS} from '../../registry/toolsRegistry';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcHabitStreakStats,
  calcMonthlyCompletionPct,
  summarizeTimeAudit,
  validateSafeUrl,
  type TimeAuditCategory,
  type TimeAuditEntry,
} from './batch08ProdAccessEngines';

function uid(prefix: string): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return `${prefix}_${Date.now().toString(36)}_${arr[0].toString(36)}`;
}

function todayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function shiftYmdLocal(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

// Shared local types across #776-#786 & #798-#800
interface TaskCardRecord {
  id: string;
  kind: 'b8_task_card';
  title: string;
  notes: string;
  column: string;
  priority: 'Low' | 'Medium' | 'High';
  dueYmd: string;
  updatedAt: number;
}

interface CustomColumnsRecord {
  id: string;
  kind: 'b8_task_columns';
  columns: string[];
  updatedAt: number;
}

interface AgendaRecord {
  id: string;
  kind: 'b8_meeting_agenda';
  title: string;
  dateYmd: string;
  notes?: string;
  items: Array<{id: string; topic: string; presenter: string; minutes: number}>;
  updatedAt: number;
}

interface ActionItemRecord {
  id: string;
  kind: 'b8_action_item';
  title: string;
  owner: string;
  dueYmd: string;
  priority: 'Low' | 'Medium' | 'High';
  meetingRef: string;
  done: boolean;
  updatedAt: number;
}

interface BookmarkRecord {
  id: string;
  kind: 'b8_bookmark';
  title: string;
  url: string;
  category: string;
  tags: string[];
  notes: string;
  updatedAt: number;
}

// =========================================================================
// #776 PERSONAL TASK BOARD (Kanban with drag-and-drop + accessible buttons)
// =========================================================================
const DEFAULT_TASK_COLUMNS = ['To-Do', 'In Progress', 'Completed'];

const PersonalTaskBoardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [columns, setColumns] = useState<string[]>(DEFAULT_TASK_COLUMNS);
  const [cards, setCards] = useState<TaskCardRecord[]>([]);
  const [newCol, setNewCol] = useState('');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState<'Low' | 'Medium' | 'High'>('Medium');
  const [dueYmd, setDueYmd] = useState(todayYmd());
  const [targetCol, setTargetCol] = useState('To-Do');
  const [dragCardId, setDragCardId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);

  useEffect(() => {
    dbGetAll<TaskCardRecord | CustomColumnsRecord>('toolState').then((all) => {
      const colRec = all.find((x): x is CustomColumnsRecord => x.kind === 'b8_task_columns');
      if (colRec && colRec.columns.length > 0) setColumns(colRec.columns);
      setCards(
        all
          .filter((x): x is TaskCardRecord => x.kind === 'b8_task_card')
          .sort((a, b) => b.updatedAt - a.updatedAt)
      );
    });
  }, []);

  const persistColumns = async (nextCols: string[]) => {
    setColumns(nextCols);
    await dbPut<CustomColumnsRecord>('toolState', {
      id: 'b8_task_columns_cfg',
      kind: 'b8_task_columns',
      columns: nextCols,
      updatedAt: Date.now(),
    });
  };

  const addColumn = async () => {
    const clean = newCol.trim();
    if (!clean || columns.includes(clean)) return;
    await persistColumns([...columns, clean]);
    setNewCol('');
    showToast(`Added column "${clean}"`, 'success');
  };

  const removeCustomColumn = async (col: string) => {
    if (DEFAULT_TASK_COLUMNS.includes(col)) return;
    const remaining = columns.filter((c) => c !== col);
    await persistColumns(remaining);
    const affected = cards.filter((c) => c.column === col);
    for (const c of affected) {
      const moved = {...c, column: 'To-Do', updatedAt: Date.now()};
      await dbPut('toolState', moved);
    }
    setCards((p) => p.map((c) => (c.column === col ? {...c, column: 'To-Do'} : c)));
    showToast(`Moved cards to To-Do and removed "${col}"`, 'info');
  };

  const addCard = async () => {
    const clean = title.trim();
    if (!clean) {
      showToast('Enter a task title first.', 'error');
      return;
    }
    const rec: TaskCardRecord = {
      id: uid('b8task'),
      kind: 'b8_task_card',
      title: clean,
      notes: notes.trim(),
      column: columns.includes(targetCol) ? targetCol : 'To-Do',
      priority,
      dueYmd,
      updatedAt: Date.now(),
    };
    await dbPut('toolState', rec);
    setCards((p) => [rec, ...p]);
    setTitle('');
    setNotes('');
    showToast('Task added to board', 'success');
  };

  const moveCard = async (card: TaskCardRecord, nextCol: string) => {
    if (card.column === nextCol) return;
    const updated: TaskCardRecord = {...card, column: nextCol, updatedAt: Date.now()};
    await dbPut('toolState', updated);
    setCards((p) => p.map((c) => (c.id === card.id ? updated : c)));
  };

  const deleteCard = async (id: string) => {
    await dbDelete('toolState', id);
    setCards((p) => p.filter((c) => c.id !== id));
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Personal Kanban board stored locally in IndexedDB. Supports drag-and-drop between columns as well as accessible directional move controls and custom columns."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end">
            <label className="md:col-span-2">
              Task Title
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Write release checklist..."
                className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </label>
            <label>
              Column
              <select
                value={targetCol}
                onChange={(e) => setTargetCol(e.target.value)}
                className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {columns.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Priority
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'Low' | 'Medium' | 'High')}
                className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </label>
            <label>
              Due Date
              <input
                type="date"
                value={dueYmd}
                onChange={(e) => setDueYmd(e.target.value)}
                className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </label>
            <button type="button" onClick={addCard} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">
              + Add Task
            </button>
          </div>
          <div className="flex flex-wrap gap-2 items-center justify-between pt-1">
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes / acceptance details"
              className="flex-1 min-w-[220px] h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <div className="flex gap-1.5 items-center">
              <input
                value={newCol}
                onChange={(e) => setNewCol(e.target.value)}
                placeholder="New custom column"
                className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button type="button" onClick={addColumn} className="h-8 px-2.5 rounded bg-slate-100 dark:bg-slate-800 font-medium">
                + Column
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {columns.map((col, colIdx) => {
            const colCards = cards.filter((c) => c.column === col);
            const isOver = dragOverCol === col;
            return (
              <div
                key={col}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverCol !== col) setDragOverCol(col);
                }}
                onDragLeave={() => {
                  if (dragOverCol === col) setDragOverCol(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverCol(null);
                  const id = e.dataTransfer.getData('text/plain') || dragCardId;
                  const card = cards.find((c) => c.id === id);
                  if (card) void moveCard(card, col);
                  setDragCardId(null);
                }}
                className={`rounded-xl border p-3 space-y-2.5 min-h-[260px] transition ${
                  isOver
                    ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/20'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                }`}
              >
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm">{col}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[11px]">{colCards.length}</span>
                  </div>
                  {!DEFAULT_TASK_COLUMNS.includes(col) && (
                    <button type="button" onClick={() => removeCustomColumn(col)} className="text-[11px] text-red-600 hover:underline">
                      Remove
                    </button>
                  )}
                </div>

                {colCards.length === 0 ? (
                  <p className="text-[11px] text-slate-400 italic py-4 text-center">Drop tasks here or use move controls.</p>
                ) : (
                  colCards.map((c) => (
                    <div
                      key={c.id}
                      draggable
                      onDragStart={(e) => {
                        setDragCardId(c.id);
                        e.dataTransfer.setData('text/plain', c.id);
                      }}
                      onDragEnd={() => {
                        setDragCardId(null);
                        setDragOverCol(null);
                      }}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-2.5 space-y-1.5 cursor-grab"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{c.title}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            c.priority === 'High'
                              ? 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200'
                              : c.priority === 'Medium'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200'
                                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'
                          }`}
                        >
                          {c.priority}
                        </span>
                      </div>
                      {c.notes && <p className="text-[11px] text-slate-600 dark:text-slate-300">{c.notes}</p>}
                      <div className="flex flex-wrap items-center justify-between gap-1 pt-1">
                        <span className="text-[10px] text-slate-500 font-mono">{c.dueYmd || 'No date'}</span>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            disabled={colIdx === 0}
                            onClick={() => moveCard(c, columns[colIdx - 1])}
                            className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40"
                            aria-label={`Move ${c.title} left`}
                          >
                            &lt;-
                          </button>
                          <button
                            type="button"
                            disabled={colIdx === columns.length - 1}
                            onClick={() => moveCard(c, columns[colIdx + 1])}
                            className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40"
                            aria-label={`Move ${c.title} right`}
                          >
                            -&gt;
                          </button>
                          <button type="button" onClick={() => deleteCard(c.id)} className="px-1.5 py-0.5 rounded text-red-600 hover:underline">
                            Del
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #777 DAILY ROUTINE BUILDER
// =========================================================================
interface RoutineStep {
  id: string;
  label: string;
  minutes: number;
}

interface RoutineRecord {
  id: string;
  kind: 'b8_routine';
  name: string;
  period: 'Morning' | 'Workday' | 'Evening' | 'Custom';
  steps: RoutineStep[];
  dailyCompletions: Record<string, string[]>; // ymd -> completed step ids
  updatedAt: number;
}

const DailyRoutineBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [routines, setRoutines] = useState<RoutineRecord[]>([]);
  const [name, setName] = useState('Morning Kickoff');
  const [period, setPeriod] = useState<'Morning' | 'Workday' | 'Evening' | 'Custom'>('Morning');
  const [stepLabel, setStepLabel] = useState('');
  const [stepMin, setStepMin] = useState('15');
  const [draftSteps, setDraftSteps] = useState<RoutineStep[]>([
    {id: 'st1', label: 'Hydrate & stretch', minutes: 10},
    {id: 'st2', label: 'Review top 3 priorities', minutes: 10},
  ]);
  const [activeDate, setActiveDate] = useState(todayYmd());

  useEffect(() => {
    dbGetAll<RoutineRecord>('toolState').then((all) =>
      setRoutines(all.filter((x) => x.kind === 'b8_routine').sort((a, b) => b.updatedAt - a.updatedAt))
    );
  }, []);

  const draftMinutes = useMemo(() => draftSteps.reduce((s, x) => s + x.minutes, 0), [draftSteps]);

  const addDraftStep = () => {
    const clean = stepLabel.trim();
    const mins = Math.max(1, Math.round(Number(stepMin) || 5));
    if (!clean) return;
    setDraftSteps((p) => [...p, {id: uid('rstep'), label: clean, minutes: mins}]);
    setStepLabel('');
  };

  const moveDraftStep = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= draftSteps.length) return;
    setDraftSteps((p) => {
      const next = [...p];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const saveRoutine = async () => {
    if (!name.trim() || draftSteps.length === 0) {
      showToast('Provide a routine name and at least one step.', 'error');
      return;
    }
    const rec: RoutineRecord = {
      id: uid('b8routine'),
      kind: 'b8_routine',
      name: name.trim(),
      period,
      steps: draftSteps,
      dailyCompletions: {},
      updatedAt: Date.now(),
    };
    await dbPut('toolState', rec);
    setRoutines((p) => [rec, ...p]);
    showToast('Routine template saved', 'success');
  };

  const toggleStepForDate = async (r: RoutineRecord, stepId: string) => {
    const cur = r.dailyCompletions[activeDate] || [];
    const nextList = cur.includes(stepId) ? cur.filter((x) => x !== stepId) : [...cur, stepId];
    const updated: RoutineRecord = {
      ...r,
      dailyCompletions: {...r.dailyCompletions, [activeDate]: nextList},
      updatedAt: Date.now(),
    };
    await dbPut('toolState', updated);
    setRoutines((p) => p.map((x) => (x.id === r.id ? updated : x)));
  };

  const resetDayCheckoffs = async (r: RoutineRecord) => {
    const updated: RoutineRecord = {
      ...r,
      dailyCompletions: {...r.dailyCompletions, [activeDate]: []},
      updatedAt: Date.now(),
    };
    await dbPut('toolState', updated);
    setRoutines((p) => p.map((x) => (x.id === r.id ? updated : x)));
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Create reusable ordered daily routines with estimated step durations and track daily one-click checkoffs per date."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2 items-end justify-between">
            <div className="flex flex-wrap gap-2">
              <label>
                Routine Name
                <input value={name} onChange={(e) => setName(e.target.value)} className="block h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </label>
              <label>
                Block
                <select value={period} onChange={(e) => setPeriod(e.target.value as RoutineRecord['period'])} className="block h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="Morning">Morning</option>
                  <option value="Workday">Workday</option>
                  <option value="Evening">Evening</option>
                  <option value="Custom">Custom</option>
                </select>
              </label>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-slate-600 dark:text-slate-300">Total: {draftMinutes} min</span>
              <button type="button" onClick={saveRoutine} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">Save Template</button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 items-center">
            <input value={stepLabel} onChange={(e) => setStepLabel(e.target.value)} placeholder="Add step description..." className="flex-1 min-w-[200px] h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" min={1} max={480} value={stepMin} onChange={(e) => setStepMin(e.target.value)} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={addDraftStep} className="h-8 px-3 rounded bg-slate-100 dark:bg-slate-800 font-medium">+ Step</button>
          </div>

          <div className="space-y-1">
            {draftSteps.map((s, idx) => (
              <div key={s.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span><strong className="font-mono">{idx + 1}.</strong> {s.label}</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-slate-500">{s.minutes}m</span>
                  <button type="button" onClick={() => moveDraftStep(idx, -1)} disabled={idx === 0} className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Up</button>
                  <button type="button" onClick={() => moveDraftStep(idx, 1)} disabled={idx === draftSteps.length - 1} className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Down</button>
                  <button type="button" onClick={() => setDraftSteps((p) => p.filter((x) => x.id !== s.id))} className="text-red-600 px-1">Del</button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-sm">Saved Routines ({routines.length})</span>
            <label className="flex items-center gap-2">
              Checkoff Date:
              <input type="date" value={activeDate} onChange={(e) => setActiveDate(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
          </div>

          {routines.length === 0 ? (
            <p className="text-slate-500">Save a routine template above to start daily checkoffs.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {routines.map((r) => {
                const doneIds = r.dailyCompletions[activeDate] || [];
                const totalMin = r.steps.reduce((s, st) => s + st.minutes, 0);
                const pct = r.steps.length > 0 ? Math.round((doneIds.length / r.steps.length) * 100) : 0;
                return (
                  <div key={r.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-semibold">{r.name}</span>
                        <span className="ml-2 text-[11px] text-slate-500">{r.period} • {totalMin} min</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-blue-600">{pct}%</span>
                        <button type="button" onClick={() => resetDayCheckoffs(r)} className="text-[11px] text-slate-500 hover:underline">Reset Day</button>
                        <button type="button" onClick={async () => { await dbDelete('toolState', r.id); setRoutines((p) => p.filter((x) => x.id !== r.id)); }} className="text-[11px] text-red-600 hover:underline">Delete</button>
                      </div>
                    </div>
                    <div className="space-y-1">
                      {r.steps.map((st) => {
                        const checked = doneIds.includes(st.id);
                        return (
                          <label key={st.id} className="flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-slate-50 dark:hover:bg-slate-950 cursor-pointer">
                            <span className="flex items-center gap-2">
                              <input type="checkbox" checked={checked} onChange={() => toggleStepForDate(r, st.id)} />
                              <span className={checked ? 'line-through text-slate-400' : ''}>{st.label}</span>
                            </span>
                            <span className="font-mono text-slate-500">{st.minutes}m</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #778 HABIT STREAK TRACKER
// =========================================================================
interface HabitRecord {
  id: string;
  kind: 'b8_habit';
  name: string;
  cadence: 'Daily' | 'Weekdays';
  completedDates: string[];
  updatedAt: number;
}

const HabitStreakTrackerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [habits, setHabits] = useState<HabitRecord[]>([]);
  const [name, setName] = useState('');
  const [cadence, setCadence] = useState<'Daily' | 'Weekdays'>('Daily');
  const today = todayYmd();
  const nowDt = new Date();
  const curYear = nowDt.getFullYear();
  const curMonth = nowDt.getMonth() + 1;

  useEffect(() => {
    dbGetAll<HabitRecord>('toolState').then((all) =>
      setHabits(all.filter((x) => x.kind === 'b8_habit').sort((a, b) => b.updatedAt - a.updatedAt))
    );
  }, []);

  const last7Days = useMemo(() => {
    return Array.from({length: 7}, (_, i) => shiftYmdLocal(today, i - 6));
  }, [today]);

  const last28Days = useMemo(() => {
    return Array.from({length: 28}, (_, i) => shiftYmdLocal(today, i - 27));
  }, [today]);

  const addHabit = async () => {
    const clean = name.trim();
    if (!clean) return;
    const rec: HabitRecord = {
      id: uid('b8habit'),
      kind: 'b8_habit',
      name: clean,
      cadence,
      completedDates: [],
      updatedAt: Date.now(),
    };
    await dbPut('toolState', rec);
    setHabits((p) => [rec, ...p]);
    setName('');
    showToast('Habit added', 'success');
  };

  const toggleDate = async (h: HabitRecord, ymd: string) => {
    const exists = h.completedDates.includes(ymd);
    const completedDates = exists ? h.completedDates.filter((d) => d !== ymd) : [...h.completedDates, ymd];
    const updated: HabitRecord = {...h, completedDates, updatedAt: Date.now()};
    await dbPut('toolState', updated);
    setHabits((p) => p.map((x) => (x.id === h.id ? updated : x)));
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Track daily habits with 7-day checkoff controls, 28-day heatmap grid, current/longest streak metrics, and monthly completion rate."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-end">
          <label className="flex-1 min-w-[200px]">
            Habit Name
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Read 20 pages, Walk 30 min..." className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <label>
            Cadence
            <select value={cadence} onChange={(e) => setCadence(e.target.value as 'Daily' | 'Weekdays')} className="block h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="Daily">Daily</option>
              <option value="Weekdays">Weekdays Target</option>
            </select>
          </label>
          <button type="button" onClick={addHabit} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">+ Add Habit</button>
        </div>

        {habits.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center text-slate-500">
            Add your first habit above to track streaks and monthly consistency.
          </div>
        ) : (
          <div className="space-y-3">
            {habits.map((h) => {
              const stats = calcHabitStreakStats(h.completedDates, today);
              const monthPct = calcMonthlyCompletionPct(h.completedDates, curYear, curMonth);
              return (
                <div key={h.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-sm">{h.name}</span>
                      <span className="ml-2 text-slate-500">({h.cadence})</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 font-mono">
                      <span>Current: <strong>{stats.currentStreak}d</strong></span>
                      <span>Longest: <strong>{stats.longestStreak}d</strong></span>
                      <span>Month: <strong>{monthPct}%</strong></span>
                      <span>Total: <strong>{stats.totalCompleted}</strong></span>
                      <button type="button" onClick={async () => { await dbDelete('toolState', h.id); setHabits((p) => p.filter((x) => x.id !== h.id)); }} className="text-red-600 hover:underline font-sans">Delete</button>
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] text-slate-500 mb-1">Last 7 Days (click to toggle)</p>
                    <div className="grid grid-cols-7 gap-1.5">
                      {last7Days.map((ymd) => {
                        const done = h.completedDates.includes(ymd);
                        return (
                          <button
                            key={ymd}
                            type="button"
                            onClick={() => toggleDate(h, ymd)}
                            className={`py-1.5 rounded border text-center font-mono text-[11px] ${
                              done
                                ? 'bg-emerald-600 border-emerald-600 text-white font-semibold'
                                : 'border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {ymd.slice(5)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] text-slate-500 mb-1">28-Day Completion Grid</p>
                    <div className="grid grid-cols-14 gap-1">
                      {last28Days.map((ymd) => {
                        const done = h.completedDates.includes(ymd);
                        return (
                          <button
                            key={ymd}
                            type="button"
                            title={ymd}
                            onClick={() => toggleDate(h, ymd)}
                            className={`h-5 rounded border ${
                              done ? 'bg-emerald-500 border-emerald-600' : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #779 GOAL MILESTONE TRACKER
// =========================================================================
interface GoalMilestone {
  id: string;
  title: string;
  done: boolean;
}

interface GoalRecord {
  id: string;
  kind: 'b8_goal';
  title: string;
  description?: string;
  progressNotes?: string;
  status?: 'Not Started' | 'In Progress' | 'Completed';
  targetYmd: string;
  category: string;
  milestones: GoalMilestone[];
  updatedAt: number;
}

const GoalMilestoneTrackerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [goals, setGoals] = useState<GoalRecord[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'Not Started' | 'In Progress' | 'Completed'>('In Progress');
  const [targetYmd, setTargetYmd] = useState(shiftYmdLocal(todayYmd(), 30));
  const [category, setCategory] = useState('Career');
  const [milestoneInputs, setMilestoneInputs] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    dbGetAll<GoalRecord>('toolState').then((all) => {
      const list = all.filter((x) => x.kind === 'b8_goal').sort((a, b) => b.updatedAt - a.updatedAt);
      setGoals(list);
      const drafts: Record<string, string> = {};
      list.forEach((g) => {
        drafts[g.id] = g.progressNotes || '';
      });
      setNoteDrafts(drafts);
    });
  }, []);

  const addGoal = async () => {
    const clean = title.trim();
    if (!clean) return;
    const rec: GoalRecord = {
      id: uid('b8goal'),
      kind: 'b8_goal',
      title: clean,
      description: description.trim(),
      progressNotes: '',
      status,
      targetYmd,
      category: category.trim() || 'General',
      milestones: [],
      updatedAt: Date.now(),
    };
    await dbPut('toolState', rec);
    setGoals((p) => [rec, ...p]);
    setNoteDrafts((p) => ({...p, [rec.id]: ''}));
    setTitle('');
    setDescription('');
    showToast('Goal created', 'success');
  };

  const addMilestone = async (g: GoalRecord) => {
    const text = (milestoneInputs[g.id] || '').trim();
    if (!text) return;
    const updated: GoalRecord = {
      ...g,
      milestones: [...g.milestones, {id: uid('ms'), title: text, done: false}],
      updatedAt: Date.now(),
    };
    await dbPut('toolState', updated);
    setGoals((p) => p.map((x) => (x.id === g.id ? updated : x)));
    setMilestoneInputs((p) => ({...p, [g.id]: ''}));
  };

  const toggleMilestone = async (g: GoalRecord, msId: string) => {
    const updated: GoalRecord = {
      ...g,
      milestones: g.milestones.map((m) => (m.id === msId ? {...m, done: !m.done} : m)),
      updatedAt: Date.now(),
    };
    await dbPut('toolState', updated);
    setGoals((p) => p.map((x) => (x.id === g.id ? updated : x)));
  };

  const updateGoalMeta = async (g: GoalRecord, patch: Partial<GoalRecord>) => {
    const updated: GoalRecord = {...g, ...patch, updatedAt: Date.now()};
    await dbPut('toolState', updated);
    setGoals((p) => p.map((x) => (x.id === g.id ? updated : x)));
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Define long-term goals with descriptions, statuses, target dates, progress notes, and checkable sub-milestones that calculate completion percentage."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end">
            <label className="md:col-span-2">
              Goal Title
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Complete cloud certification..." className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <label>
              Category
              <input value={category} onChange={(e) => setCategory(e.target.value)} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <label>
              Status
              <select value={status} onChange={(e) => setStatus(e.target.value as 'Not Started' | 'In Progress' | 'Completed')} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="Not Started">Not Started</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
              </select>
            </label>
            <label>
              Target Date
              <input type="date" value={targetYmd} onChange={(e) => setTargetYmd(e.target.value)} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <button type="button" onClick={addGoal} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">+ Add Goal</button>
          </div>
          <label className="block">
            Description (optional)
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Success criteria, why this goal matters, or key constraints..." className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {goals.map((g) => {
            const doneCount = g.milestones.filter((m) => m.done).length;
            const pct = g.milestones.length > 0 ? Math.round((doneCount / g.milestones.length) * 100) : 0;
            const curStatus = g.status || (pct === 100 && g.milestones.length > 0 ? 'Completed' : 'In Progress');
            return (
              <div key={g.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm">{g.title}</div>
                    <div className="text-[11px] text-slate-500">{g.category} • Target: {g.targetYmd}</div>
                    {g.description && <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">{g.description}</div>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={curStatus}
                      onChange={(e) => updateGoalMeta(g, {status: e.target.value as 'Not Started' | 'In Progress' | 'Completed'})}
                      className="h-7 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                    >
                      <option value="Not Started">Not Started</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Completed">Completed</option>
                    </select>
                    <span className="font-mono font-bold text-blue-600">{pct}%</span>
                    <button type="button" onClick={async () => { await dbDelete('toolState', g.id); setGoals((p) => p.filter((x) => x.id !== g.id)); }} className="text-red-600 hover:underline">Delete</button>
                  </div>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full bg-blue-600 transition-all" style={{width: `${pct}%`}} />
                </div>
                <div className="space-y-1">
                  {g.milestones.map((m) => (
                    <label key={m.id} className="flex items-center justify-between gap-2 py-1 px-2 rounded hover:bg-slate-50 dark:hover:bg-slate-950 cursor-pointer">
                      <span className="flex items-center gap-2">
                        <input type="checkbox" checked={m.done} onChange={() => toggleMilestone(g, m.id)} />
                        <span className={m.done ? 'line-through text-slate-400' : ''}>{m.title}</span>
                      </span>
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.preventDefault();
                          const updated: GoalRecord = {...g, milestones: g.milestones.filter((x) => x.id !== m.id), updatedAt: Date.now()};
                          await dbPut('toolState', updated);
                          setGoals((p) => p.map((x) => (x.id === g.id ? updated : x)));
                        }}
                        className="text-[11px] text-red-500"
                      >
                        x
                      </button>
                    </label>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <input
                    value={milestoneInputs[g.id] || ''}
                    onChange={(e) => setMilestoneInputs((p) => ({...p, [g.id]: e.target.value}))}
                    placeholder="Add milestone step..."
                    className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <button type="button" onClick={() => addMilestone(g)} className="h-8 px-2.5 rounded bg-slate-100 dark:bg-slate-800 font-medium">+ Milestone</button>
                </div>
                <div className="flex gap-1.5 items-center pt-1 border-t border-slate-100 dark:border-slate-800">
                  <input
                    value={noteDrafts[g.id] ?? g.progressNotes ?? ''}
                    onChange={(e) => setNoteDrafts((p) => ({...p, [g.id]: e.target.value}))}
                    placeholder="Progress notes..."
                    className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void updateGoalMeta(g, {progressNotes: noteDrafts[g.id] ?? ''});
                      showToast('Progress notes saved', 'success');
                    }}
                    className="h-8 px-2.5 rounded bg-slate-100 dark:bg-slate-800 font-medium"
                  >
                    Save Note
                  </button>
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
// #780 PERSONAL TIME AUDIT
// =========================================================================
interface TimeAuditRecord extends TimeAuditEntry {
  kind: 'b8_time_audit';
  updatedAt: number;
}

const AUDIT_CATEGORIES: TimeAuditCategory[] = ['Work', 'Study', 'Rest', 'Travel', 'Entertainment', 'Other'];

const PersonalTimeAuditTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [entries, setEntries] = useState<TimeAuditRecord[]>([]);
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [filterDate, setFilterDate] = useState('');
  const [category, setCategory] = useState<TimeAuditCategory>('Work');
  const [minutes, setMinutes] = useState('60');
  const [label, setLabel] = useState('');

  useEffect(() => {
    dbGetAll<TimeAuditRecord>('toolState').then((all) =>
      setEntries(all.filter((x) => x.kind === 'b8_time_audit').sort((a, b) => b.updatedAt - a.updatedAt))
    );
  }, []);

  const filtered = useMemo(
    () => (filterDate ? entries.filter((e) => e.dateYmd === filterDate) : entries),
    [entries, filterDate]
  );

  const summary = useMemo(() => summarizeTimeAudit(filtered), [filtered]);

  const addEntry = async () => {
    const mins = Math.round(Number(minutes));
    if (!Number.isFinite(mins) || mins <= 0) {
      showToast('Enter positive minutes.', 'error');
      return;
    }
    const rec: TimeAuditRecord = {
      id: uid('b8audit'),
      kind: 'b8_time_audit',
      dateYmd,
      category,
      minutes: mins,
      label: label.trim() || `${category} block`,
      updatedAt: Date.now(),
    };
    await dbPut('toolState', rec);
    setEntries((p) => [rec, ...p]);
    setLabel('');
    showToast('Time block logged', 'success');
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Log time blocks across Work, Study, Rest, Travel, Entertainment, and Other to analyze time distribution."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 md:grid-cols-6 gap-2 items-end">
          <label>
            Date
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <label>
            Category
            <select value={category} onChange={(e) => setCategory(e.target.value as TimeAuditCategory)} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {AUDIT_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Minutes
            <input type="number" min={1} max={1440} value={minutes} onChange={(e) => setMinutes(e.target.value)} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label className="md:col-span-2">
            Activity Note
            <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Client sprint, commute, reading..." className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <button type="button" onClick={addEntry} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">+ Log Time</button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm">Category Distribution ({(summary.totalMinutes / 60).toFixed(1)} hrs)</span>
              <input type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} title="Filter by date" className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div className="space-y-2">
              {summary.byCategory.map((row) => (
                <div key={row.category} className="space-y-1">
                  <div className="flex justify-between">
                    <span className="font-medium">{row.category}</span>
                    <span className="font-mono">{row.minutes} min ({row.percentage}%)</span>
                  </div>
                  <div className="w-full h-2.5 rounded bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full bg-blue-600" style={{width: `${row.percentage}%`}} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm">Logged Entries ({filtered.length})</span>
              {filterDate && <button type="button" onClick={() => setFilterDate('')} className="text-blue-600 hover:underline">Show All</button>}
            </div>
            <div className="max-h-72 overflow-y-auto space-y-1.5">
              {filtered.map((e) => (
                <div key={e.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="font-medium">{e.label}</div>
                    <div className="text-[11px] text-slate-500">{e.dateYmd} • {e.category}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold">{e.minutes}m</span>
                    <button type="button" onClick={async () => { await dbDelete('toolState', e.id); setEntries((p) => p.filter((x) => x.id !== e.id)); }} className="text-red-600 hover:underline">Del</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #781 MEETING NOTES BUILDER
// =========================================================================
interface MeetingNoteRecord {
  id: string;
  kind: 'b8_meeting_note';
  title: string;
  dateYmd: string;
  participants: string;
  discussion: string;
  decisions: string;
  actionLines: string[];
  updatedAt: number;
}

const MeetingNotesBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [title, setTitle] = useState('Weekly Engineering Sync');
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [participants, setParticipants] = useState('Alex, Priya, Sam');
  const [discussion, setDiscussion] = useState('');
  const [decisions, setDecisions] = useState('');
  const [actionLinesText, setActionLinesText] = useState('');
  const [savedNotes, setSavedNotes] = useState<MeetingNoteRecord[]>([]);
  const [agendas, setAgendas] = useState<AgendaRecord[]>([]);

  useEffect(() => {
    dbGetAll<MeetingNoteRecord | AgendaRecord>('toolState').then((all) => {
      setSavedNotes(all.filter((x): x is MeetingNoteRecord => x.kind === 'b8_meeting_note').sort((a, b) => b.updatedAt - a.updatedAt));
      setAgendas(all.filter((x): x is AgendaRecord => x.kind === 'b8_meeting_agenda').sort((a, b) => b.updatedAt - a.updatedAt));
    });
  }, []);

  const importAgenda = (agId: string) => {
    const ag = agendas.find((a) => a.id === agId);
    if (!ag) return;
    setTitle(ag.title);
    setDateYmd(ag.dateYmd);
    const topicText = ag.items.map((it, i) => `${i + 1}. ${it.topic} (${it.presenter}, ${it.minutes} min)\n   Notes: `).join('\n');
    const agendaBlock = ag.notes?.trim() ? `Agenda Context: ${ag.notes.trim()}\n\n${topicText}` : topicText;
    setDiscussion((p) => (p ? `${p}\n\n${agendaBlock}` : agendaBlock));
    showToast('Agenda topics imported', 'success');
  };

  const saveMeetingNote = async () => {
    const rec: MeetingNoteRecord = {
      id: uid('b8mnote'),
      kind: 'b8_meeting_note',
      title: title.trim() || 'Meeting Notes',
      dateYmd,
      participants: participants.trim(),
      discussion,
      decisions,
      actionLines: actionLinesText.split('\n').map((l) => l.trim()).filter(Boolean),
      updatedAt: Date.now(),
    };
    await dbPut('toolState', rec);
    setSavedNotes((p) => [rec, ...p]);
    showToast('Meeting note saved locally', 'success');
  };

  const pushActionsToTracker = async () => {
    const lines = actionLinesText.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) {
      showToast('Enter action items (one per line) first.', 'error');
      return;
    }
    const defaultDue = shiftYmdLocal(dateYmd, 3);
    for (const line of lines) {
      const rec: ActionItemRecord = {
        id: uid('b8act'),
        kind: 'b8_action_item',
        title: line,
        owner: participants.split(',')[0]?.trim() || 'Unassigned',
        dueYmd: defaultDue,
        priority: 'Medium',
        meetingRef: title.trim() || 'Meeting Note',
        done: false,
        updatedAt: Date.now(),
      };
      await dbPut('toolState', rec);
    }
    showToast(`Pushed ${lines.length} action item(s) to Action Item Tracker`, 'success');
  };

  const buildMarkdown = () =>
    `# ${title}\nDate: ${dateYmd}\nParticipants: ${participants}\n\n## Discussion\n${discussion || '-'}\n\n## Decisions\n${decisions || '-'}\n\n## Action Items\n${
      actionLinesText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => `- [ ] ${l}`)
        .join('\n') || '-'
    }\n`;

  const exportPdf = async () => {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    let page = pdf.addPage([612, 792]);
    let y = 745;
    const drawLine = (text: string, isBold = false, size = 10.5) => {
      const safe = text.replace(/[^\x20-\x7E]/g, '?');
      const chunks = safe.match(/.{1,82}(\s|$)/g) || [safe];
      for (const ch of chunks) {
        if (y < 48) {
          page = pdf.addPage([612, 792]);
          y = 745;
        }
        page.drawText(ch.trimEnd(), {x: 46, y, size, font: isBold ? bold : font, color: rgb(0.1, 0.14, 0.22)});
        y -= size + 5;
      }
    };
    drawLine(title || 'Meeting Notes', true, 16);
    drawLine(`Date: ${dateYmd}   |   Participants: ${participants}`, false, 10);
    y -= 6;
    drawLine('Discussion', true, 12);
    (discussion || 'None recorded').split('\n').forEach((l) => drawLine(l || ' '));
    y -= 6;
    drawLine('Decisions', true, 12);
    (decisions || 'None recorded').split('\n').forEach((l) => drawLine(l || ' '));
    y -= 6;
    drawLine('Action Items', true, 12);
    actionLinesText.split('\n').filter(Boolean).forEach((l) => drawLine(`- ${l}`));
    const bytes = await pdf.save();
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'meeting'}-notes.pdf`);
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Capture structured meeting notes, import topics from Meeting Agenda Planner (#782), push action lines into Action Item Tracker (#783), and export PDF, Markdown, or TXT."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2 items-end">
            <label className="md:col-span-2">
              Meeting Title
              <input value={title} onChange={(e) => setTitle(e.target.value)} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <label>
              Date
              <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <label>
              Import Saved Agenda
              <select defaultValue="" onChange={(e) => { if (e.target.value) importAgenda(e.target.value); e.target.value = ''; }} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="">-- Choose agenda --</option>
                {agendas.map((a) => (
                  <option key={a.id} value={a.id}>{a.title} ({a.dateYmd})</option>
                ))}
              </select>
            </label>
          </div>
          <label className="block">
            Participants
            <input value={participants} onChange={(e) => setParticipants(e.target.value)} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="block">
              Discussion Notes
              <textarea rows={6} value={discussion} onChange={(e) => setDiscussion(e.target.value)} className="block w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <div className="space-y-2">
              <label className="block">
                Key Decisions
                <textarea rows={3} value={decisions} onChange={(e) => setDecisions(e.target.value)} className="block w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </label>
              <label className="block">
                Action Items (one per line)
                <textarea rows={2} value={actionLinesText} onChange={(e) => setActionLinesText(e.target.value)} placeholder="Prepare staging deploy notes..." className="block w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={saveMeetingNote} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">Save Note</button>
            <button type="button" onClick={pushActionsToTracker} className="h-8 px-3 rounded bg-emerald-600 text-white font-semibold">Push Actions to #783</button>
            <button type="button" onClick={exportPdf} className="h-8 px-3 rounded bg-slate-100 dark:bg-slate-800 font-medium">Export PDF</button>
            <button type="button" onClick={() => downloadText(buildMarkdown(), 'meeting-notes.md', 'text/markdown;charset=utf-8')} className="h-8 px-3 rounded bg-slate-100 dark:bg-slate-800 font-medium">Export Markdown</button>
            <button type="button" onClick={() => downloadText(buildMarkdown(), 'meeting-notes.txt')} className="h-8 px-3 rounded bg-slate-100 dark:bg-slate-800 font-medium">Export TXT</button>
          </div>
        </div>

        {savedNotes.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-semibold text-sm">Saved Meeting Notes ({savedNotes.length})</div>
            <div className="space-y-1.5">
              {savedNotes.map((n) => (
                <div key={n.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div>
                    <span className="font-semibold">{n.title}</span>
                    <span className="ml-2 text-slate-500">{n.dateYmd} • {n.participants}</span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTitle(n.title);
                        setDateYmd(n.dateYmd);
                        setParticipants(n.participants);
                        setDiscussion(n.discussion);
                        setDecisions(n.decisions);
                        setActionLinesText(n.actionLines.join('\n'));
                      }}
                      className="text-blue-600 hover:underline"
                    >
                      Load
                    </button>
                    <button type="button" onClick={async () => { await dbDelete('toolState', n.id); setSavedNotes((p) => p.filter((x) => x.id !== n.id)); }} className="text-red-600 hover:underline">Delete</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #782 MEETING AGENDA PLANNER
// =========================================================================
const MeetingAgendaPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [title, setTitle] = useState('Q2 Roadmap Review');
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [agendaNotes, setAgendaNotes] = useState('');
  const [items, setItems] = useState<Array<{id: string; topic: string; presenter: string; minutes: number}>>([
    {id: 'ag1', topic: 'Wins & metrics recap', presenter: 'Alex', minutes: 10},
    {id: 'ag2', topic: 'Upcoming milestones', presenter: 'Priya', minutes: 20},
  ]);
  const [topic, setTopic] = useState('');
  const [presenter, setPresenter] = useState('');
  const [minutes, setMinutes] = useState('15');
  const [savedAgendas, setSavedAgendas] = useState<AgendaRecord[]>([]);

  useEffect(() => {
    dbGetAll<AgendaRecord>('toolState').then((all) =>
      setSavedAgendas(all.filter((x) => x.kind === 'b8_meeting_agenda').sort((a, b) => b.updatedAt - a.updatedAt))
    );
  }, []);

  const totalMinutes = useMemo(() => items.reduce((s, it) => s + it.minutes, 0), [items]);

  const addItem = () => {
    const clean = topic.trim();
    if (!clean) return;
    setItems((p) => [...p, {id: uid('agi'), topic: clean, presenter: presenter.trim() || 'Team', minutes: Math.max(1, Math.round(Number(minutes) || 10))}]);
    setTopic('');
    setPresenter('');
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= items.length) return;
    setItems((p) => {
      const next = [...p];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const saveAgenda = async () => {
    const rec: AgendaRecord = {
      id: uid('b8ag'),
      kind: 'b8_meeting_agenda',
      title: title.trim() || 'Meeting Agenda',
      dateYmd,
      notes: agendaNotes.trim(),
      items,
      updatedAt: Date.now(),
    };
    await dbPut('toolState', rec);
    setSavedAgendas((p) => [rec, ...p]);
    showToast('Agenda saved locally (available in Meeting Notes #781)', 'success');
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Plan timed meeting agenda items with presenters and meeting notes, reorder topics cleanly, and save agendas for direct import into Meeting Notes Builder (#781)."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2 items-end justify-between">
            <div className="flex flex-wrap gap-2">
              <label>
                Agenda Title
                <input value={title} onChange={(e) => setTitle(e.target.value)} className="block h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </label>
              <label>
                Date
                <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="block h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </label>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono font-semibold">Planned Duration: {totalMinutes} min</span>
              <button type="button" onClick={saveAgenda} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">Save Agenda</button>
            </div>
          </div>

          <label className="block">
            Agenda Notes / Pre-Read Context
            <textarea rows={2} value={agendaNotes} onChange={(e) => setAgendaNotes(e.target.value)} placeholder="Meeting objective, pre-reads, or logistics notes..." className="block w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-2 items-end">
            <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Agenda topic..." className="md:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={presenter} onChange={(e) => setPresenter(e.target.value)} placeholder="Presenter" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" min={1} max={300} value={minutes} onChange={(e) => setMinutes(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={addItem} className="h-8 px-3 rounded bg-slate-100 dark:bg-slate-800 font-medium">+ Topic</button>
          </div>

          <div className="space-y-1.5">
            {items.map((it, idx) => (
              <div key={it.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div>
                  <span className="font-mono font-semibold mr-2">{idx + 1}.</span>
                  <span className="font-medium">{it.topic}</span>
                  <span className="ml-2 text-slate-500">({it.presenter})</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono">{it.minutes}m</span>
                  <button type="button" onClick={() => moveItem(idx, -1)} disabled={idx === 0} className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Up</button>
                  <button type="button" onClick={() => moveItem(idx, 1)} disabled={idx === items.length - 1} className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Down</button>
                  <button type="button" onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))} className="text-red-600 px-1">Del</button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {savedAgendas.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-semibold text-sm">Saved Agendas ({savedAgendas.length})</div>
            {savedAgendas.map((a) => (
              <div key={a.id} className="flex items-center justify-between px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span><strong>{a.title}</strong> ({a.dateYmd}) — {a.items.length} topics, {a.items.reduce((s, x) => s + x.minutes, 0)}m</span>
                <div className="flex gap-2">
                  <button type="button" onClick={() => { setTitle(a.title); setDateYmd(a.dateYmd); setAgendaNotes(a.notes || ''); setItems(a.items); }} className="text-blue-600 hover:underline">Load</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', a.id); setSavedAgendas((p) => p.filter((x) => x.id !== a.id)); }} className="text-red-600 hover:underline">Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #783 ACTION ITEM TRACKER
// =========================================================================
const ActionItemTrackerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [items, setItems] = useState<ActionItemRecord[]>([]);
  const [title, setTitle] = useState('');
  const [owner, setOwner] = useState('');
  const [dueYmd, setDueYmd] = useState(shiftYmdLocal(todayYmd(), 2));
  const [priority, setPriority] = useState<'Low' | 'Medium' | 'High'>('Medium');
  const [meetingRef, setMeetingRef] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'open' | 'overdue'>('all');
  const today = todayYmd();

  useEffect(() => {
    dbGetAll<ActionItemRecord>('toolState').then((all) =>
      setItems(all.filter((x) => x.kind === 'b8_action_item').sort((a, b) => b.updatedAt - a.updatedAt))
    );
  }, []);

  const visible = useMemo(() => {
    if (filterMode === 'open') return items.filter((x) => !x.done);
    if (filterMode === 'overdue') return items.filter((x) => !x.done && x.dueYmd && x.dueYmd < today);
    return items;
  }, [items, filterMode, today]);

  const addAction = async () => {
    const clean = title.trim();
    if (!clean) return;
    const rec: ActionItemRecord = {
      id: uid('b8act'),
      kind: 'b8_action_item',
      title: clean,
      owner: owner.trim() || 'Self',
      dueYmd,
      priority,
      meetingRef: meetingRef.trim() || 'Direct Entry',
      done: false,
      updatedAt: Date.now(),
    };
    await dbPut('toolState', rec);
    setItems((p) => [rec, ...p]);
    setTitle('');
    showToast('Action item added', 'success');
  };

  const pushToTaskBoard = async (it: ActionItemRecord) => {
    const task: TaskCardRecord = {
      id: uid('b8task'),
      kind: 'b8_task_card',
      title: it.title,
      notes: `From Action Tracker (${it.meetingRef}) — Owner: ${it.owner}`,
      column: it.done ? 'Completed' : 'To-Do',
      priority: it.priority,
      dueYmd: it.dueYmd,
      updatedAt: Date.now(),
    };
    await dbPut('toolState', task);
    showToast('Sent card to Personal Task Board (#776)', 'success');
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Track meeting and follow-up action items with owners, due dates, overdue filters, and one-click promotion to Personal Task Board (#776)."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 md:grid-cols-6 gap-2 items-end">
          <label className="md:col-span-2">
            Action Item
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Send updated timeline..." className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <label>
            Owner
            <input value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="Name" className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <label>
            Due Date
            <input type="date" value={dueYmd} onChange={(e) => setDueYmd(e.target.value)} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <label>
            Priority
            <select value={priority} onChange={(e) => setPriority(e.target.value as 'Low' | 'Medium' | 'High')} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </label>
          <button type="button" onClick={addAction} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">+ Add Action</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input value={meetingRef} onChange={(e) => setMeetingRef(e.target.value)} placeholder="Meeting reference tag (optional)" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="flex gap-1.5">
              {(['all', 'open', 'overdue'] as const).map((m) => (
                <button key={m} type="button" onClick={() => setFilterMode(m)} className={`h-8 px-3 rounded capitalize ${filterMode === m ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            {visible.map((it) => {
              const isOverdue = !it.done && it.dueYmd && it.dueYmd < today;
              return (
                <div key={it.id} className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded border ${isOverdue ? 'border-red-300 bg-red-50/50 dark:bg-red-950/20 dark:border-red-900' : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'}`}>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={it.done}
                      onChange={async () => {
                        const updated = {...it, done: !it.done, updatedAt: Date.now()};
                        await dbPut('toolState', updated);
                        setItems((p) => p.map((x) => (x.id === it.id ? updated : x)));
                      }}
                    />
                    <span className={it.done ? 'line-through text-slate-400 font-medium' : 'font-medium'}>{it.title}</span>
                    <span className="text-[11px] text-slate-500">({it.owner} • {it.meetingRef})</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <span className={`font-mono text-[11px] ${isOverdue ? 'text-red-600 font-semibold' : 'text-slate-500'}`}>
                      {it.dueYmd}{isOverdue ? ' OVERDUE' : ''}
                    </span>
                    <button type="button" onClick={() => pushToTaskBoard(it)} className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-medium">
                      Push to #776
                    </button>
                    <button type="button" onClick={async () => { await dbDelete('toolState', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-red-600 hover:underline">
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #784 PERSONAL KNOWLEDGE BASE
// =========================================================================
interface KbArticleRecord {
  id: string;
  kind: 'b8_kb_article';
  title: string;
  category: string;
  tags: string[];
  body: string;
  attachmentNote: string;
  updatedAt: number;
}

const PersonalKnowledgeBaseTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [articles, setArticles] = useState<KbArticleRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Reference');
  const [tagsRaw, setTagsRaw] = useState('');
  const [body, setBody] = useState('');
  const [attachmentNote, setAttachmentNote] = useState('');
  const [search, setSearch] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    dbGetAll<KbArticleRecord>('toolState').then((all) =>
      setArticles(all.filter((x) => x.kind === 'b8_kb_article').sort((a, b) => b.updatedAt - a.updatedAt))
    );
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return articles;
    return articles.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.body.toLowerCase().includes(q) ||
        a.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [articles, search]);

  const saveArticle = async () => {
    const clean = title.trim();
    if (!clean) {
      showToast('Enter an article title.', 'error');
      return;
    }
    const rec: KbArticleRecord = {
      id: selectedId || uid('b8kb'),
      kind: 'b8_kb_article',
      title: clean,
      category: category.trim() || 'General',
      tags: tagsRaw.split(',').map((t) => t.trim()).filter(Boolean),
      body,
      attachmentNote: attachmentNote.trim(),
      updatedAt: Date.now(),
    };
    await dbPut('toolState', rec);
    setArticles((p) => [rec, ...p.filter((x) => x.id !== rec.id)]);
    setSelectedId(rec.id);
    showToast('Knowledge base article saved', 'success');
  };

  const loadArticle = (a: KbArticleRecord) => {
    setSelectedId(a.id);
    setTitle(a.title);
    setCategory(a.category);
    setTagsRaw(a.tags.join(', '));
    setBody(a.body);
    setAttachmentNote(a.attachmentNote);
  };

  const openWikiTarget = (targetTitle: string) => {
    const found = articles.find((a) => a.title.toLowerCase() === targetTitle.trim().toLowerCase());
    if (found) {
      loadArticle(found);
    } else {
      setSelectedId(null);
      setTitle(targetTitle.trim());
      setBody(`Linked note for ${targetTitle.trim()}.\n`);
      showToast(`Drafted new article "${targetTitle.trim()}"`, 'info');
    }
  };

  // Safe React element renderer for [[Wiki Links]] using pure JSX elements
  const renderWikiBody = (text: string) => {
    const parts = text.split(/(\[\[[^[\]]+\]\])/g);
    return parts.map((part, idx) => {
      const m = part.match(/^\[\[([^[\]]+)\]\]$/);
      if (m) {
        return (
          <button
            key={idx}
            type="button"
            onClick={() => openWikiTarget(m[1])}
            className="text-blue-600 dark:text-blue-400 underline font-medium mx-0.5"
          >
            {m[1]}
          </button>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  const backlinks = useMemo(() => {
    const clean = title.trim().toLowerCase();
    if (!clean) return [];
    const token = `[[${clean}]]`;
    return articles.filter((a) => a.id !== selectedId && a.body.toLowerCase().includes(token));
  }, [articles, title, selectedId]);

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as unknown;
      if (!Array.isArray(parsed)) throw new Error('Expected JSON array');
      let count = 0;
      for (const item of parsed) {
        if (item && typeof item === 'object' && 'title' in item && 'body' in item) {
          const obj = item as Partial<KbArticleRecord>;
          const rec: KbArticleRecord = {
            id: typeof obj.id === 'string' ? obj.id : uid('b8kb'),
            kind: 'b8_kb_article',
            title: String(obj.title || 'Untitled'),
            category: String(obj.category || 'General'),
            tags: Array.isArray(obj.tags) ? obj.tags.map(String) : [],
            body: String(obj.body || ''),
            attachmentNote: String(obj.attachmentNote || ''),
            updatedAt: Date.now(),
          };
          await dbPut('toolState', rec);
          count++;
        }
      }
      const all = await dbGetAll<KbArticleRecord>('toolState');
      setArticles(all.filter((x) => x.kind === 'b8_kb_article').sort((a, b) => b.updatedAt - a.updatedAt));
      showToast(`Imported ${count} KB article(s)`, 'success');
    } catch {
      showToast('Invalid JSON KB backup file', 'error');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Local knowledge wiki with categories, tags, clickable [[Wiki Link]] cross-navigation, backlinks, attachment reference notes, and JSON import/export."
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex gap-2">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search articles or tags..." className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button
              type="button"
              onClick={() => {
                setSelectedId(null);
                setTitle('');
                setTagsRaw('');
                setBody('');
                setAttachmentNote('');
              }}
              className="h-8 px-2.5 rounded bg-blue-600 text-white font-semibold"
            >
              + New
            </button>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => downloadText(JSON.stringify(articles, null, 2), 'knowledge-base.json', 'application/json')} className="h-7 px-2.5 rounded bg-slate-100 dark:bg-slate-800 font-medium">
              Export JSON
            </button>
            <button type="button" onClick={() => fileInputRef.current?.click()} className="h-7 px-2.5 rounded bg-slate-100 dark:bg-slate-800 font-medium">
              Import JSON
            </button>
            <input ref={fileInputRef} type="file" accept=".json,application/json" onChange={handleImportJson} className="hidden" />
          </div>
          <div className="space-y-1.5 max-h-96 overflow-y-auto">
            {filtered.map((a) => (
              <div
                key={a.id}
                onClick={() => loadArticle(a)}
                className={`p-2 rounded border cursor-pointer ${
                  selectedId === a.id
                    ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-950'
                }`}
              >
                <div className="font-semibold">{a.title}</div>
                <div className="text-[11px] text-slate-500">{a.category} {a.tags.length > 0 ? `• ${a.tags.join(', ')}` : ''}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <label>
              Title
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Architecture Overview" className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <label>
              Category
              <input value={category} onChange={(e) => setCategory(e.target.value)} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <label>
              Tags (comma-separated)
              <input value={tagsRaw} onChange={(e) => setTagsRaw(e.target.value)} placeholder="sop, api, checklist" className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
          </div>
          <label className="block">
            Content (use [[Article Title]] to link pages)
            <textarea rows={7} value={body} onChange={(e) => setBody(e.target.value)} className="block w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label className="block">
            Attachment / Resource Note
            <input value={attachmentNote} onChange={(e) => setAttachmentNote(e.target.value)} placeholder="Local folder ref, spec version, source citation..." className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <div className="flex gap-2">
            <button type="button" onClick={saveArticle} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">Save Article</button>
            {selectedId && (
              <button
                type="button"
                onClick={async () => {
                  await dbDelete('toolState', selectedId);
                  setArticles((p) => p.filter((x) => x.id !== selectedId));
                  setSelectedId(null);
                }}
                className="h-8 px-3 rounded bg-red-50 text-red-600 font-medium"
              >
                Delete
              </button>
            )}
          </div>

          {body && (
            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-2">
              <div className="font-semibold text-[11px] uppercase tracking-wider text-slate-500">Wiki Link Preview</div>
              <div className="whitespace-pre-wrap leading-relaxed">{renderWikiBody(body)}</div>
              {backlinks.length > 0 && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <span className="font-semibold text-[11px] text-slate-500 mr-2">Backlinks:</span>
                  {backlinks.map((b) => (
                    <button key={b.id} type="button" onClick={() => loadArticle(b)} className="mr-2 text-blue-600 hover:underline">
                      [[{b.title}]]
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #785 BOOKMARK COLLECTION MANAGER
// =========================================================================
const BookmarkCollectionManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState('Docs');
  const [tagsRaw, setTagsRaw] = useState('');
  const [notes, setNotes] = useState('');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');

  useEffect(() => {
    dbGetAll<BookmarkRecord>('toolState').then((all) =>
      setBookmarks(all.filter((x) => x.kind === 'b8_bookmark').sort((a, b) => b.updatedAt - a.updatedAt))
    );
  }, []);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(bookmarks.map((b) => b.category)))],
    [bookmarks]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookmarks.filter((b) => {
      if (catFilter !== 'All' && b.category !== catFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.url.toLowerCase().includes(q) ||
        b.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [bookmarks, catFilter, search]);

  const addBookmark = async () => {
    const v = validateSafeUrl(url);
    if (!v.ok) {
      showToast(v.error, 'error');
      return;
    }
    const rec: BookmarkRecord = {
      id: uid('b8bm'),
      kind: 'b8_bookmark',
      title: title.trim() || v.url,
      url: v.url,
      category: category.trim() || 'General',
      tags: tagsRaw.split(',').map((t) => t.trim()).filter(Boolean),
      notes: notes.trim(),
      updatedAt: Date.now(),
    };
    await dbPut('toolState', rec);
    setBookmarks((p) => [rec, ...p]);
    setTitle('');
    setUrl('');
    setTagsRaw('');
    setNotes('');
    showToast('Safe bookmark saved', 'success');
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Store categorized bookmarks with strict HTTP/HTTPS URL scheme validation (blocking javascript:, data:, vbscript:, and file: URLs) and JSON export."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 md:grid-cols-6 gap-2 items-end">
          <label>
            Title
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="MDN Web Docs" className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <label className="md:col-span-2">
            URL (http/https only)
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://developer.mozilla.org" className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label>
            Category
            <input value={category} onChange={(e) => setCategory(e.target.value)} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <label>
            Tags
            <input value={tagsRaw} onChange={(e) => setTagsRaw(e.target.value)} placeholder="web, ref" className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <button type="button" onClick={addBookmark} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">+ Save Link</button>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional bookmark notes..." className="md:col-span-6 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2 items-center">
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title, URL, tags..." className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <button type="button" onClick={() => downloadText(JSON.stringify(bookmarks, null, 2), 'bookmarks.json', 'application/json')} className="h-8 px-3 rounded bg-slate-100 dark:bg-slate-800 font-medium">
              Export JSON
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {filtered.map((b) => {
              const safe = validateSafeUrl(b.url);
              return (
                <div key={b.id} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    {safe.ok ? (
                      <a href={safe.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-blue-600 dark:text-blue-400 hover:underline block truncate">
                        {b.title}
                      </a>
                    ) : (
                      <span className="font-semibold text-red-600 block">{b.title} (blocked URL)</span>
                    )}
                    <div className="text-[11px] font-mono text-slate-500 truncate">{b.url}</div>
                    {b.notes && <div className="text-[11px] text-slate-600 dark:text-slate-300">{b.notes}</div>}
                    <div className="text-[10px] text-slate-500">{b.category}{b.tags.length > 0 ? ` • ${b.tags.join(', ')}` : ''}</div>
                  </div>
                  <button type="button" onClick={async () => { await dbDelete('toolState', b.id); setBookmarks((p) => p.filter((x) => x.id !== b.id)); }} className="text-red-600 hover:underline shrink-0">
                    Delete
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #786 QUICK ACCESS LAUNCHPAD
// =========================================================================
interface LaunchpadPin {
  id: string;
  kind: 'tool' | 'bookmark';
  refId: string;
  label: string;
  group: string;
  url?: string;
}

interface LaunchpadStoreRecord {
  id: string;
  kind: 'b8_launchpad_pins';
  pins: LaunchpadPin[];
  updatedAt: number;
}

const QuickAccessLaunchpadTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {showToast, favorites} = useApp();
  const [pins, setPins] = useState<LaunchpadPin[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [toolSearch, setToolSearch] = useState('');
  const [pinFilter, setPinFilter] = useState('');
  const [selectedToolId, setSelectedToolId] = useState(ALL_TOOLS[0]?.id || '');
  const [selectedBmId, setSelectedBmId] = useState('');
  const [group, setGroup] = useState('Daily');

  useEffect(() => {
    dbGetAll<LaunchpadStoreRecord | BookmarkRecord>('toolState').then((all) => {
      const cfg = all.find((x): x is LaunchpadStoreRecord => x.kind === 'b8_launchpad_pins');
      if (cfg) setPins(cfg.pins);
      const bms = all.filter((x): x is BookmarkRecord => x.kind === 'b8_bookmark');
      setBookmarks(bms);
      if (bms[0]) setSelectedBmId(bms[0].id);
    });
  }, []);

  const filteredTools = useMemo(() => {
    const q = toolSearch.trim().toLowerCase();
    const list = q
      ? ALL_TOOLS.filter((t) => t.name.toLowerCase().includes(q) || t.id.toLowerCase().includes(q))
      : ALL_TOOLS.slice(0, 60);
    return list.slice(0, 80);
  }, [toolSearch]);

  const persistPins = async (next: LaunchpadPin[]) => {
    setPins(next);
    await dbPut<LaunchpadStoreRecord>('toolState', {
      id: 'b8_launchpad_cfg',
      kind: 'b8_launchpad_pins',
      pins: next,
      updatedAt: Date.now(),
    });
  };

  const pinTool = async () => {
    const t = ALL_TOOLS.find((x) => x.id === selectedToolId);
    if (!t) return;
    if (pins.some((p) => p.kind === 'tool' && p.refId === t.id)) {
      showToast('Tool already pinned', 'info');
      return;
    }
    await persistPins([...pins, {id: uid('pin'), kind: 'tool', refId: t.id, label: t.name, group: group.trim() || 'Daily'}]);
    showToast(`Pinned ${t.name}`, 'success');
  };

  const pinBookmark = async () => {
    const bm = bookmarks.find((x) => x.id === selectedBmId);
    if (!bm) return;
    await persistPins([...pins, {id: uid('pin'), kind: 'bookmark', refId: bm.id, label: bm.title, group: group.trim() || 'Daily', url: bm.url}]);
    showToast(`Pinned bookmark "${bm.title}"`, 'success');
  };

  const importFavorites = async () => {
    const favTools = ALL_TOOLS.filter((t) => favorites.includes(t.id) && !pins.some((p) => p.kind === 'tool' && p.refId === t.id));
    if (favTools.length === 0) {
      showToast(favorites.length === 0 ? 'No starred tools in Favourites yet' : 'All Favourites are already pinned', 'info');
      return;
    }
    const targetGroup = group.trim() || 'Favourites';
    const additions: LaunchpadPin[] = favTools.map((t) => ({
      id: uid('pin'),
      kind: 'tool',
      refId: t.id,
      label: t.name,
      group: targetGroup,
    }));
    await persistPins([...pins, ...additions]);
    showToast(`Pinned ${additions.length} favourite tool(s) to ${targetGroup}`, 'success');
  };

  const movePinInGroup = async (pinId: string, dir: -1 | 1) => {
    const idx = pins.findIndex((p) => p.id === pinId);
    if (idx < 0) return;
    const grp = pins[idx].group;
    const sameGroupIndices = pins.map((p, i) => (p.group === grp ? i : -1)).filter((i) => i >= 0);
    const pos = sameGroupIndices.indexOf(idx);
    const swapPos = pos + dir;
    if (swapPos < 0 || swapPos >= sameGroupIndices.length) return;
    const swapIdx = sameGroupIndices[swapPos];
    const next = [...pins];
    const tmp = next[idx];
    next[idx] = next[swapIdx];
    next[swapIdx] = tmp;
    await persistPins(next);
  };

  const visiblePins = useMemo(() => {
    const q = pinFilter.trim().toLowerCase();
    return q ? pins.filter((p) => p.label.toLowerCase().includes(q) || p.group.toLowerCase().includes(q)) : pins;
  }, [pins, pinFilter]);

  const groups = useMemo(() => Array.from(new Set(visiblePins.map((p) => p.group))), [visiblePins]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Organize pinned tools from ALL_TOOLS, starred Favourites, and saved bookmarks from #785 into reorderable custom launch groups."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2 items-end">
            <label>
              Search Tools
              <input value={toolSearch} onChange={(e) => setToolSearch(e.target.value)} placeholder="Filter 990 tools..." className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <label>
              Select Tool
              <select value={selectedToolId} onChange={(e) => setSelectedToolId(e.target.value)} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {filteredTools.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </label>
            <label>
              Group Name
              <input value={group} onChange={(e) => setGroup(e.target.value)} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <div className="flex gap-1.5">
              <button type="button" onClick={pinTool} className="flex-1 h-8 px-3 rounded bg-blue-600 text-white font-semibold">+ Pin Tool</button>
              <button type="button" onClick={importFavorites} className="h-8 px-2.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold" title="Pin starred Favourites into current group">
                + Favourites ({favorites.length})
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 items-end pt-1">
            {bookmarks.length > 0 && (
              <>
                <label className="flex-1 min-w-[200px]">
                  Pin Saved Bookmark (#785)
                  <select value={selectedBmId} onChange={(e) => setSelectedBmId(e.target.value)} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    {bookmarks.map((b) => (
                      <option key={b.id} value={b.id}>{b.title}</option>
                    ))}
                  </select>
                </label>
                <button type="button" onClick={pinBookmark} className="h-8 px-3 rounded bg-slate-100 dark:bg-slate-800 font-medium">+ Pin Bookmark</button>
              </>
            )}
            <label className="flex-1 min-w-[200px]">
              Search Launchpad Pins
              <input value={pinFilter} onChange={(e) => setPinFilter(e.target.value)} placeholder="Filter pinned tools & groups..." className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
          </div>
        </div>

        {groups.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center text-slate-500">
            {pins.length === 0 ? 'Pin tools, Favourites, or bookmarks above to populate your launchpad groups.' : 'No pinned items match your search filter.'}
          </div>
        ) : (
          groups.map((grp) => {
            const grpPins = visiblePins.filter((p) => p.group === grp);
            return (
              <div key={grp} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                <div className="font-semibold text-sm">{grp} ({grpPins.length})</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  {grpPins.map((p, idx) => {
                    const safe = p.url ? validateSafeUrl(p.url) : null;
                    return (
                      <div key={p.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                        {p.kind === 'tool' ? (
                          <button type="button" onClick={() => onOpenTool?.(p.refId)} className="font-semibold text-blue-600 dark:text-blue-400 hover:underline text-left truncate">
                            {p.label}
                          </button>
                        ) : safe && safe.ok ? (
                          <a href={safe.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline truncate">
                            {p.label}
                          </a>
                        ) : (
                          <span className="text-slate-500 truncate">{p.label}</span>
                        )}
                        <div className="flex items-center gap-1 shrink-0">
                          {!pinFilter.trim() && (
                            <>
                              <button type="button" onClick={() => movePinInGroup(p.id, -1)} disabled={idx === 0} className="px-1 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-[10px] disabled:opacity-40" title="Move Up">↑</button>
                              <button type="button" onClick={() => movePinInGroup(p.id, 1)} disabled={idx === grpPins.length - 1} className="px-1 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-[10px] disabled:opacity-40" title="Move Down">↓</button>
                            </>
                          )}
                          <button type="button" onClick={() => persistPins(pins.filter((x) => x.id !== p.id))} className="text-red-600 text-[11px] ml-1">Unpin</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #798 FOCUS SESSION PLANNER (Strictly distinct from #708 Pomodoro Timer)
// =========================================================================
interface FocusSessionRecord {
  id: string;
  kind: 'b8_focus_session';
  goal: string;
  sessionTarget?: string;
  notes?: string;
  linkedTaskId: string;
  linkedTaskTitle: string;
  focusMinutes: number;
  breakMinutes: number;
  status: 'Planned' | 'Active' | 'Completed';
  updatedAt: number;
}

const FocusSessionPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [sessions, setSessions] = useState<FocusSessionRecord[]>([]);
  const [tasks, setTasks] = useState<TaskCardRecord[]>([]);
  const [goal, setGoal] = useState('');
  const [sessionTarget, setSessionTarget] = useState('');
  const [notes, setNotes] = useState('');
  const [linkedTaskId, setLinkedTaskId] = useState('');
  const [focusMinutes, setFocusMinutes] = useState('45');
  const [breakMinutes, setBreakMinutes] = useState('10');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    dbGetAll<FocusSessionRecord | TaskCardRecord>('toolState').then((all) => {
      setSessions(all.filter((x): x is FocusSessionRecord => x.kind === 'b8_focus_session').sort((a, b) => b.updatedAt - a.updatedAt));
      setTasks(all.filter((x): x is TaskCardRecord => x.kind === 'b8_task_card'));
    });
  }, []);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          setRunning(false);
          if (activeId) {
            setSessions((prev) =>
              prev.map((ses) => {
                if (ses.id !== activeId) return ses;
                const doneSes: FocusSessionRecord = {...ses, status: 'Completed', updatedAt: Date.now()};
                void dbPut('toolState', doneSes);
                return doneSes;
              })
            );
          }
          showToast('Focus block completed!', 'success');
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, activeId, showToast]);

  const addFocusBlock = async () => {
    const task = tasks.find((t) => t.id === linkedTaskId);
    const cleanGoal = goal.trim() || task?.title || 'Deep Work Block';
    const rec: FocusSessionRecord = {
      id: uid('b8focus'),
      kind: 'b8_focus_session',
      goal: cleanGoal,
      sessionTarget: sessionTarget.trim(),
      notes: notes.trim(),
      linkedTaskId,
      linkedTaskTitle: task?.title || '',
      focusMinutes: Math.max(5, Math.min(240, Math.round(Number(focusMinutes) || 45))),
      breakMinutes: Math.max(0, Math.min(60, Math.round(Number(breakMinutes) || 10))),
      status: 'Planned',
      updatedAt: Date.now(),
    };
    await dbPut('toolState', rec);
    setSessions((p) => [rec, ...p]);
    setGoal('');
    setSessionTarget('');
    setNotes('');
    showToast('Focus block scheduled', 'success');
  };

  const startSession = async (ses: FocusSessionRecord) => {
    const updated: FocusSessionRecord = {...ses, status: 'Active', updatedAt: Date.now()};
    await dbPut('toolState', updated);
    setSessions((p) => p.map((x) => (x.id === ses.id ? updated : x)));
    setActiveId(ses.id);
    setSecondsLeft(ses.focusMinutes * 60);
    setRunning(true);
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const activeSession = sessions.find((s) => s.id === activeId);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Plan intentional deep-focus blocks with clear session targets, notes, linked tasks from Personal Task Board (#776), and dedicated focus/break durations. Stored separately from study Pomodoro logs."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end">
            <label className="md:col-span-2">
              Session Intention / Goal
              <input value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Draft architecture RFC..." className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <label>
              Link Task (#776)
              <select value={linkedTaskId} onChange={(e) => setLinkedTaskId(e.target.value)} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="">None</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>{t.title}</option>
                ))}
              </select>
            </label>
            <label>
              Focus (min)
              <input type="number" min={5} max={240} value={focusMinutes} onChange={(e) => setFocusMinutes(e.target.value)} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
            <label>
              Break (min)
              <input type="number" min={0} max={60} value={breakMinutes} onChange={(e) => setBreakMinutes(e.target.value)} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
            <button type="button" onClick={addFocusBlock} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">+ Schedule Block</button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <label>
              Session Target / Deliverable (optional)
              <input value={sessionTarget} onChange={(e) => setSessionTarget(e.target.value)} placeholder="e.g. Finish sections 1-3 cleanly" className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <label>
              Focus Notes (optional)
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Distractions to silence, checklist, next step..." className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
          </div>
        </div>

        {activeId && activeSession && (
          <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/20 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-blue-600 font-semibold">Active Focus Block</div>
              <div className="font-semibold text-sm">{activeSession.goal}</div>
              {activeSession.sessionTarget && <div className="text-[11px] text-slate-600 dark:text-slate-300">Target: {activeSession.sessionTarget}</div>}
              {activeSession.notes && <div className="text-[11px] text-slate-500">{activeSession.notes}</div>}
            </div>
            <div className="flex items-center gap-3">
              <span className="text-2xl font-mono font-bold">{mm}:{ss}</span>
              <button type="button" onClick={() => setRunning((r) => !r)} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">
                {running ? 'Pause' : 'Resume'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  setRunning(false);
                  const cur = sessions.find((s) => s.id === activeId);
                  if (cur) {
                    const done: FocusSessionRecord = {...cur, status: 'Completed', updatedAt: Date.now()};
                    await dbPut('toolState', done);
                    setSessions((p) => p.map((x) => (x.id === cur.id ? done : x)));
                  }
                  setActiveId(null);
                }}
                className="h-8 px-3 rounded bg-emerald-600 text-white font-semibold"
              >
                Finish
              </button>
            </div>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-semibold text-sm">Planned & Completed Focus Blocks ({sessions.length})</div>
          {sessions.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div>
                <span className="font-semibold">{s.goal}</span>
                {s.linkedTaskTitle && <span className="ml-2 text-blue-600">Task: {s.linkedTaskTitle}</span>}
                {s.sessionTarget && <div className="text-[11px] text-emerald-700 dark:text-emerald-300">Target: {s.sessionTarget}</div>}
                {s.notes && <div className="text-[11px] text-slate-500">{s.notes}</div>}
                <div className="text-[11px] text-slate-500 font-mono">{s.focusMinutes}m focus / {s.breakMinutes}m break • {s.status}</div>
              </div>
              <div className="flex gap-2">
                {s.status !== 'Completed' && (
                  <button type="button" onClick={() => startSession(s)} className="px-2.5 py-1 rounded bg-blue-600 text-white font-medium">Start</button>
                )}
                <button type="button" onClick={async () => { await dbDelete('toolState', s.id); setSessions((p) => p.filter((x) => x.id !== s.id)); }} className="text-red-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #799 PERSONAL REMINDER BOARD
// =========================================================================
interface ReminderRecord {
  id: string;
  kind: 'b8_reminder';
  title: string;
  category: string;
  priority: 'Low' | 'Medium' | 'High';
  dueIso: string; // YYYY-MM-DDTHH:mm
  done: boolean;
  notified: boolean;
  updatedAt: number;
}

const PersonalReminderBoardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [reminders, setReminders] = useState<ReminderRecord[]>([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Personal');
  const [priority, setPriority] = useState<'Low' | 'Medium' | 'High'>('Medium');
  const [dueIso, setDueIso] = useState(() => `${todayYmd()}T18:00`);
  const [permStatus, setPermStatus] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    dbGetAll<ReminderRecord>('toolState').then((all) =>
      setReminders(all.filter((x) => x.kind === 'b8_reminder').sort((a, b) => a.dueIso.localeCompare(b.dueIso)))
    );
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      const cur = Date.now();
      setNowMs(cur);
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        setReminders((prev) =>
          prev.map((r) => {
            if (!r.done && !r.notified && new Date(r.dueIso).getTime() <= cur) {
              new Notification(`Reminder: ${r.title}`, {body: `${r.category} • Priority: ${r.priority}`});
              const updated = {...r, notified: true, updatedAt: cur};
              void dbPut('toolState', updated);
              return updated;
            }
            return r;
          })
        );
      }
    }, 15000);
    return () => clearInterval(id);
  }, []);

  const requestNotifications = async () => {
    if (typeof Notification === 'undefined') {
      showToast('Browser Notification API is not supported here.', 'error');
      return;
    }
    const res = await Notification.requestPermission();
    setPermStatus(res);
    showToast(`Notification permission: ${res}`, res === 'granted' ? 'success' : 'info');
  };

  const addReminder = async () => {
    const clean = title.trim();
    if (!clean) return;
    const rec: ReminderRecord = {
      id: uid('b8rem'),
      kind: 'b8_reminder',
      title: clean,
      category: category.trim() || 'General',
      priority,
      dueIso,
      done: false,
      notified: false,
      updatedAt: Date.now(),
    };
    await dbPut('toolState', rec);
    setReminders((p) => [...p, rec].sort((a, b) => a.dueIso.localeCompare(b.dueIso)));
    setTitle('');
    showToast('Reminder added', 'success');
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Manage categorized reminders with due dates, overdue highlights, and opt-in browser notifications while the tab is open. Notice: browser tabs cannot guarantee background notifications when closed without a push server."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 p-3 flex flex-wrap items-center justify-between gap-2 text-amber-900 dark:text-amber-200">
          <span>
            Notification status: <strong className="font-mono">{permStatus}</strong>. Alerts fire only while this app tab remains open.
          </span>
          <button type="button" onClick={requestNotifications} className="h-8 px-3 rounded bg-amber-600 text-white font-semibold">
            Enable Browser Alerts
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 md:grid-cols-6 gap-2 items-end">
          <label className="md:col-span-2">
            Reminder
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Submit expense report..." className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <label>
            Category
            <input value={category} onChange={(e) => setCategory(e.target.value)} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <label>
            Priority
            <select value={priority} onChange={(e) => setPriority(e.target.value as 'Low' | 'Medium' | 'High')} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </label>
          <label>
            Due Date & Time
            <input type="datetime-local" value={dueIso} onChange={(e) => setDueIso(e.target.value)} className="block w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <button type="button" onClick={addReminder} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">+ Add Reminder</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          {reminders.length === 0 ? (
            <p className="text-slate-500">No reminders saved yet.</p>
          ) : (
            reminders.map((r) => {
              const dueMs = new Date(r.dueIso).getTime();
              const overdue = !r.done && Number.isFinite(dueMs) && dueMs < nowMs;
              return (
                <div key={r.id} className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded border ${overdue ? 'border-red-300 bg-red-50/50 dark:bg-red-950/20 dark:border-red-900' : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'}`}>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={r.done}
                      onChange={async () => {
                        const updated = {...r, done: !r.done, updatedAt: Date.now()};
                        await dbPut('toolState', updated);
                        setReminders((p) => p.map((x) => (x.id === r.id ? updated : x)));
                      }}
                    />
                    <span className={r.done ? 'line-through text-slate-400 font-medium' : 'font-medium'}>{r.title}</span>
                    <span className="text-[11px] text-slate-500">({r.category} • {r.priority})</span>
                  </label>
                  <div className="flex items-center gap-3">
                    <span className={`font-mono text-[11px] ${overdue ? 'text-red-600 font-semibold' : 'text-slate-500'}`}>
                      {r.dueIso.replace('T', ' ')}{overdue ? ' OVERDUE' : ''}
                    </span>
                    <button type="button" onClick={async () => { await dbDelete('toolState', r.id); setReminders((p) => p.filter((x) => x.id !== r.id)); }} className="text-red-600 hover:underline">Delete</button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #800 PERSONAL PRODUCTIVITY DASHBOARD
// =========================================================================
interface StudySessionRef {
  id: string;
  kind?: string;
  minutes?: number;
}

const PersonalProductivityDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [counts, setCounts] = useState({
    openTasks: 0,
    completedTasks: 0,
    habitsActive: 0,
    habitsCheckedToday: 0,
    goalsCount: 0,
    avgGoalPct: 0,
    focusDone: 0,
    focusMin: 0,
    openActions: 0,
    upcomingReminders: 0,
    kbArticles: 0,
    bookmarks: 0,
    studySessions: 0,
    studyMinutes: 0,
  });
  const [visibleWidgets, setVisibleWidgets] = useState<Record<string, boolean>>({
    tasks: true,
    habits: true,
    goals: true,
    focus: true,
    study: true,
    knowledge: true,
  });

  const loadSnapshot = async () => {
    const [toolStateAll, studyAll] = await Promise.all([
      dbGetAll<{id: string; kind?: string; [k: string]: unknown}>('toolState'),
      dbGetAll<StudySessionRef>('study'),
    ]);
    const today = todayYmd();
    const tasks = toolStateAll.filter((x) => x.kind === 'b8_task_card') as unknown as TaskCardRecord[];
    const habits = toolStateAll.filter((x) => x.kind === 'b8_habit') as unknown as HabitRecord[];
    const goals = toolStateAll.filter((x) => x.kind === 'b8_goal') as unknown as GoalRecord[];
    const focus = toolStateAll.filter((x) => x.kind === 'b8_focus_session') as unknown as FocusSessionRecord[];
    const actions = toolStateAll.filter((x) => x.kind === 'b8_action_item') as unknown as ActionItemRecord[];
    const rems = toolStateAll.filter((x) => x.kind === 'b8_reminder') as unknown as ReminderRecord[];
    const kbs = toolStateAll.filter((x) => x.kind === 'b8_kb_article');
    const bms = toolStateAll.filter((x) => x.kind === 'b8_bookmark');
    const studySess = studyAll.filter((x) => x.kind === 'b8_study_session');

    const goalPcts = goals.map((g) =>
      g.milestones.length > 0 ? (g.milestones.filter((m) => m.done).length / g.milestones.length) * 100 : 0
    );
    const avgGoalPct = goalPcts.length > 0 ? Math.round(goalPcts.reduce((s, x) => s + x, 0) / goalPcts.length) : 0;

    setCounts({
      openTasks: tasks.filter((t) => t.column !== 'Completed').length,
      completedTasks: tasks.filter((t) => t.column === 'Completed').length,
      habitsActive: habits.length,
      habitsCheckedToday: habits.filter((h) => h.completedDates.includes(today)).length,
      goalsCount: goals.length,
      avgGoalPct,
      focusDone: focus.filter((f) => f.status === 'Completed').length,
      focusMin: focus.filter((f) => f.status === 'Completed').reduce((s, f) => s + (f.focusMinutes || 0), 0),
      openActions: actions.filter((a) => !a.done).length,
      upcomingReminders: rems.filter((r) => !r.done).length,
      kbArticles: kbs.length,
      bookmarks: bms.length,
      studySessions: studySess.length,
      studyMinutes: studySess.reduce((s, x) => s + (Number(x.minutes) || 0), 0),
    });
  };

  useEffect(() => {
    void loadSnapshot();
  }, []);

  const toggleWidget = (key: string) => setVisibleWidgets((p) => ({...p, [key]: !p[key]}));

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Unified live overview aggregating IndexedDB records across Batch 08 Tasks (#776), Habits (#778), Goals (#779), Focus Blocks (#798), Actions (#783), Reminders (#799), Knowledge/Bookmarks (#784-#785), and Study Logs (#707)."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {Object.keys(visibleWidgets).map((k) => (
              <label key={k} className="flex items-center gap-1.5 px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 cursor-pointer capitalize">
                <input type="checkbox" checked={visibleWidgets[k]} onChange={() => toggleWidget(k)} />
                {k}
              </label>
            ))}
          </div>
          <button type="button" onClick={loadSnapshot} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">
            Refresh Metrics
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {visibleWidgets.tasks && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Tasks & Actions</div>
              <div className="text-xl font-mono font-bold">{counts.openTasks} open / {counts.completedTasks} done</div>
              <div className="text-slate-500">Action items open: {counts.openActions} • Reminders: {counts.upcomingReminders}</div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button type="button" onClick={() => onOpenTool?.('b8-776')} className="text-blue-600 hover:underline">Open Task Board</button>
                <button type="button" onClick={() => onOpenTool?.('b8-783')} className="text-blue-600 hover:underline">Actions</button>
                <button type="button" onClick={() => onOpenTool?.('b8-799')} className="text-blue-600 hover:underline">Reminders</button>
              </div>
            </div>
          )}

          {visibleWidgets.habits && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Daily Habits</div>
              <div className="text-xl font-mono font-bold">{counts.habitsCheckedToday} / {counts.habitsActive} today</div>
              <div className="text-slate-500">Active tracked habits: {counts.habitsActive}</div>
              <button type="button" onClick={() => onOpenTool?.('b8-778')} className="text-blue-600 hover:underline pt-1">Open Habit Tracker</button>
            </div>
          )}

          {visibleWidgets.goals && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Goals & Milestones</div>
              <div className="text-xl font-mono font-bold">{counts.avgGoalPct}% avg</div>
              <div className="text-slate-500">Active goals tracked: {counts.goalsCount}</div>
              <button type="button" onClick={() => onOpenTool?.('b8-779')} className="text-blue-600 hover:underline pt-1">Open Goal Tracker</button>
            </div>
          )}

          {visibleWidgets.focus && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Focus Planner (#798)</div>
              <div className="text-xl font-mono font-bold">{counts.focusMin} min</div>
              <div className="text-slate-500">Completed focus blocks: {counts.focusDone}</div>
              <button type="button" onClick={() => onOpenTool?.('b8-798')} className="text-blue-600 hover:underline pt-1">Open Focus Planner</button>
            </div>
          )}

          {visibleWidgets.study && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Study Log (#707)</div>
              <div className="text-xl font-mono font-bold">{counts.studyMinutes} min</div>
              <div className="text-slate-500">Recorded study sessions: {counts.studySessions}</div>
              <button type="button" onClick={() => onOpenTool?.('b8-707')} className="text-blue-600 hover:underline pt-1">Open Study Tracker</button>
            </div>
          )}

          {visibleWidgets.knowledge && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Knowledge & Links</div>
              <div className="text-xl font-mono font-bold">{counts.kbArticles} articles</div>
              <div className="text-slate-500">Saved bookmarks: {counts.bookmarks}</div>
              <div className="flex gap-3 pt-1">
                <button type="button" onClick={() => onOpenTool?.('b8-784')} className="text-blue-600 hover:underline">Knowledge Base</button>
                <button type="button" onClick={() => onOpenTool?.('b8-785')} className="text-blue-600 hover:underline">Bookmarks</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch08ProdPartA(props: ToolComponentProps): React.ReactNode {
  switch (props.tool.componentKey) {
    case 'b8-776':
      return <PersonalTaskBoardTool {...props} />;
    case 'b8-777':
      return <DailyRoutineBuilderTool {...props} />;
    case 'b8-778':
      return <HabitStreakTrackerTool {...props} />;
    case 'b8-779':
      return <GoalMilestoneTrackerTool {...props} />;
    case 'b8-780':
      return <PersonalTimeAuditTool {...props} />;
    case 'b8-781':
      return <MeetingNotesBuilderTool {...props} />;
    case 'b8-782':
      return <MeetingAgendaPlannerTool {...props} />;
    case 'b8-783':
      return <ActionItemTrackerTool {...props} />;
    case 'b8-784':
      return <PersonalKnowledgeBaseTool {...props} />;
    case 'b8-785':
      return <BookmarkCollectionManagerTool {...props} />;
    case 'b8-786':
      return <QuickAccessLaunchpadTool {...props} />;
    case 'b8-798':
      return <FocusSessionPlannerTool {...props} />;
    case 'b8-799':
      return <PersonalReminderBoardTool {...props} />;
    case 'b8-800':
      return <PersonalProductivityDashboardTool {...props} />;
    default:
      return null;
  }
}
