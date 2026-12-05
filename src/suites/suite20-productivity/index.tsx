import React, {useEffect, useState} from 'react';
import {Archive, Download, Plus, Trash2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {useApp} from '../../storage/settingsContext';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch05NotesTool} from './batch05Notes';
import {renderBatch05ProductivityTool} from './batch05Productivity';
import {renderBatch08ProdPartA} from './batch08ProdPartA';
import {renderBatch09EventsPartA} from './batch09EventsPartA';
import {renderBatch09EventsPartB} from './batch09EventsPartB';

interface NoteRecord {
  id: string;
  title: string;
  body: string;
  tag: string;
  archived: boolean;
  updatedAt: number;
}

const NotesJournalTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tag, setTag] = useState('general');
  const [previewMd, setPreviewMd] = useState(false);

  useEffect(() => {
    dbGetAll<NoteRecord>('notes').then((all) => {
      all.sort((a, b) => b.updatedAt - a.updatedAt);
      setNotes(all);
      if (all[0]) {
        setActiveId(all[0].id);
        setTitle(all[0].title);
        setBody(all[0].body);
        setTag(all[0].tag);
      }
    });
  }, []);

  const saveNote = async () => {
    const id = activeId || `note_${Date.now()}`;
    const existing = notes.find((n) => n.id === id);
    const rec: NoteRecord = {
      id,
      title: title.trim() || 'Untitled Note',
      body,
      tag: tag.trim() || 'general',
      archived: existing?.archived || false,
      updatedAt: Date.now(),
    };
    await dbPut('notes', rec);
    setActiveId(id);
    setNotes((p) => [rec, ...p.filter((x) => x.id !== id)]);
  };

  const filtered = notes.filter((n) => {
    const q = search.toLowerCase();
    return !q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q) || n.tag.toLowerCase().includes(q);
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={body}>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
          <div className="flex gap-1.5">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search notes/tags..." className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={() => { setActiveId(''); setTitle(''); setBody(''); setTag('general'); }} className="h-8 px-2.5 rounded bg-blue-600 text-white"><Plus className="w-3.5 h-3.5" /></button>
          </div>
          <div className="space-y-1 max-h-80 overflow-y-auto">
            {filtered.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => { setActiveId(n.id); setTitle(n.title); setBody(n.body); setTag(n.tag); }}
                className={`w-full text-left p-2 rounded-lg border ${activeId === n.id ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30' : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800'}`}
              >
                <div className="font-semibold truncate">{n.title} {n.archived ? '(Archived)' : ''}</div>
                <div className="text-[10px] text-slate-400">#{n.tag} · {new Date(n.updatedAt).toLocaleDateString()}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1">
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Note title" className="sm:col-span-2 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" />
              <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="Tag (e.g. journal)" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <button type="button" onClick={() => setPreviewMd((p) => !p)} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 font-medium">{previewMd ? 'Edit Markdown' : 'Preview & Checklists'}</button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-500 font-medium">Templates:</span>
            {([
              ['Meeting Notes', 'meeting', '# Meeting Notes\n\n**Date:** ' + new Date().toISOString().slice(0, 10) + '\n**Attendees:** \n\n## Agenda\n- \n\n## Action Items\n- [ ] Follow up with team'],
              ['Daily Agenda', 'daily', '# Daily Agenda — ' + new Date().toISOString().slice(0, 10) + '\n\n## Top 3 Priorities\n- [ ] Priority 1\n- [ ] Priority 2\n- [ ] Priority 3\n\n## Notes & Wrap-Up\n- '],
              ['Project Checklist', 'project', '# Project Checklist\n\n## Scope & Setup\n- [ ] Define requirements\n- [ ] Confirm timeline\n\n## Execution\n- [ ] Draft implementation\n- [ ] Verify & ship'],
              ['Retrospective', 'retro', '# Retrospective\n\n## What Went Well\n- \n\n## What Can Improve\n- \n\n## Next Actions\n- [ ] '],
            ] as const).map(([tplLabel, tplTag, tplBody]) => (
              <button
                key={tplLabel}
                type="button"
                onClick={() => {
                  if (!title.trim()) setTitle(tplLabel);
                  if (tag === 'general') setTag(tplTag);
                  setBody((prev) => (prev.trim() ? `${prev.trimEnd()}\n\n${tplBody}` : tplBody));
                }}
                className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-medium"
              >
                + {tplLabel}
              </button>
            ))}
          </div>
          {!previewMd && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-500 font-medium">Format:</span>
              {([
                ['Bold', '**bold text**'],
                ['Italic', '*italic text*'],
                ['H2', '\n## Heading\n'],
                ['Bullet', '\n- Item'],
                ['Task', '\n- [ ] Action item'],
                ['Quote', '\n> Quote'],
              ] as const).map(([lbl, snippet]) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => setBody((prev) => (prev ? `${prev}${snippet}` : snippet.trimStart()))}
                  className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-mono"
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}
          {previewMd ? (
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 min-h-[190px] space-y-1.5">
              {body.split('\n').map((line, idx) => {
                const chk = line.match(/^-\s*\[([ xX])\]\s*(.*)$/);
                if (chk) {
                  const checked = chk[1].toLowerCase() === 'x';
                  return (
                    <label key={idx} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const lines = body.split('\n');
                          lines[idx] = `- [${checked ? ' ' : 'x'}] ${chk[2]}`;
                          setBody(lines.join('\n'));
                        }}
                      />
                      <span className={checked ? 'line-through text-slate-400' : ''}>{chk[2]}</span>
                    </label>
                  );
                }
                if (line.startsWith('### ')) return <h4 key={idx} className="font-bold text-sm">{line.slice(4)}</h4>;
                if (line.startsWith('## ')) return <h3 key={idx} className="font-bold text-base">{line.slice(3)}</h3>;
                if (line.startsWith('# ')) return <h2 key={idx} className="font-bold text-lg">{line.slice(2)}</h2>;
                return <p key={idx} className="min-h-[1rem]">{line}</p>;
              })}
            </div>
          ) : (
            <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={10} placeholder="Write Markdown (- [ ] checklist, # Heading, meeting notes)..." className="w-full p-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          )}
          <div className="flex flex-wrap gap-2 items-center">
            <button type="button" onClick={saveNote} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-medium">Save Note</button>
            <button type="button" onClick={() => downloadText(`# ${title}\n\n${body}`, `${(title || 'note').replace(/\W+/g, '_')}.md`)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Export MD</button>
            <label className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer">
              Import .MD/.TXT
              <input type="file" accept=".md,.txt,text/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; setTitle(f.name.replace(/\.[^.]+$/, '')); setBody(await f.text()); setActiveId(''); }} />
            </label>
            {activeId && (
              <>
                <button
                  type="button"
                  onClick={async () => {
                    const cur = notes.find((n) => n.id === activeId);
                    if (!cur) return;
                    const u = {...cur, archived: !cur.archived};
                    await dbPut('notes', u);
                    setNotes((p) => p.map((x) => (x.id === u.id ? u : x)));
                  }}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
                >
                  <Archive className="w-3.5 h-3.5" /> Archive
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await dbDelete('notes', activeId);
                    setNotes((p) => p.filter((x) => x.id !== activeId));
                    setActiveId(''); setTitle(''); setBody('');
                  }}
                  className="px-3 py-2 rounded-lg border border-rose-300 text-rose-600 inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

interface TaskItem {
  id: string;
  title: string;
  column: 'todo' | 'doing' | 'done';
  priority: 'low' | 'medium' | 'high';
  recur?: 'none' | 'daily' | 'weekly';
  subtasks?: string;
}

const TasksKanbanTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<TaskItem['priority']>('medium');
  const [recur, setRecur] = useState<NonNullable<TaskItem['recur']>>('none');
  const [subtasks, setSubtasks] = useState('');

  useEffect(() => {
    dbGetAll<TaskItem>('tasks').then((all) => setTasks(all));
  }, []);

  const add = async () => {
    if (!title.trim()) return;
    const t: TaskItem = {id: `task_${Date.now()}`, title: title.trim(), column: 'todo', priority, recur, subtasks: subtasks.trim()};
    await dbPut('tasks', t);
    setTasks((p) => [t, ...p]);
    setTitle('');
    setSubtasks('');
  };

  const move = async (t: TaskItem, column: TaskItem['column']) => {
    const u = {...t, column};
    await dbPut('tasks', u);
    setTasks((p) => p.map((x) => (x.id === u.id ? u : x)));
  };

  const resetRecurring = async () => {
    const next: TaskItem[] = [];
    for (const t of tasks) {
      if (t.column === 'done' && t.recur && t.recur !== 'none') {
        const u = {...t, column: 'todo' as const};
        await dbPut('tasks', u);
        next.push(u);
      } else {
        next.push(t);
      }
    }
    setTasks(next);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New task..." className="flex-1 min-w-[180px] h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <input value={subtasks} onChange={(e) => setSubtasks(e.target.value)} placeholder="Subtasks (comma sep)" className="min-w-[160px] h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <select value={priority} onChange={(e) => setPriority(e.target.value as TaskItem['priority'])} className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
          </select>
          <select value={recur} onChange={(e) => setRecur(e.target.value as NonNullable<TaskItem['recur']>)} className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option value="none">One-time</option><option value="daily">Daily</option><option value="weekly">Weekly</option>
          </select>
          <button type="button" onClick={add} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-medium">Add Task</button>
          <button type="button" onClick={resetRecurring} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Reset Done Recurring</button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {([['todo', 'To Do'], ['doing', 'Doing'], ['done', 'Done']] as const).map(([col, label]) => (
            <div key={col} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
              <div className="font-bold text-sm flex justify-between"><span>{label}</span><span className="font-mono text-slate-400">{tasks.filter((t) => t.column === col).length}</span></div>
              <div className="space-y-2">
                {tasks.filter((t) => t.column === col).map((t) => (
                  <div key={t.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                    <div className="flex justify-between gap-2">
                      <span className="font-medium">{t.title}</span>
                      <span className="uppercase font-mono text-[10px] text-slate-400">{t.priority}{t.recur && t.recur !== 'none' ? ` · ${t.recur}` : ''}</span>
                    </div>
                    {t.subtasks && <div className="text-[11px] text-slate-500">Steps: {t.subtasks}</div>}
                    <div className="flex gap-1.5 text-[11px]">
                      {col !== 'todo' && <button type="button" onClick={() => move(t, 'todo')} className="text-blue-600 hover:underline">To Do</button>}
                      {col !== 'doing' && <button type="button" onClick={() => move(t, 'doing')} className="text-blue-600 hover:underline">Doing</button>}
                      {col !== 'done' && <button type="button" onClick={() => move(t, 'done')} className="text-emerald-600 hover:underline">Done</button>}
                      <button type="button" onClick={async () => { await dbDelete('tasks', t.id); setTasks((p) => p.filter((x) => x.id !== t.id)); }} className="ml-auto text-rose-600 hover:underline">Delete</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

interface GoalRecord {
  id: string;
  kind: 'goal' | 'timeblock' | 'habit' | 'decision' | 'reminder';
  period?: 'Daily' | 'Weekly' | 'Monthly';
  title: string;
  progress: number;
  meta?: string;
  dueAt?: string;
}

const PlannersGoalsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [records, setRecords] = useState<GoalRecord[]>([]);
  const [kind, setKind] = useState<GoalRecord['kind']>('goal');
  const [period, setPeriod] = useState<'Daily' | 'Weekly' | 'Monthly'>('Weekly');
  const [title, setTitle] = useState('');
  const [meta, setMeta] = useState('09:00–10:30 · Deep Work');
  const [dueAt, setDueAt] = useState(() => new Date(Date.now() + 3600000).toISOString().slice(0, 16));
  const [focusSessions, setFocusSessions] = useState(0);

  useEffect(() => {
    dbGetAll<GoalRecord>('toolState').then((all) =>
      setRecords(
        all.filter(
          (x) =>
            x.kind === 'goal' ||
            x.kind === 'timeblock' ||
            x.kind === 'habit' ||
            x.kind === 'decision' ||
            x.kind === 'reminder'
        )
      )
    );
  }, []);

  const add = async () => {
    if (!title.trim()) return;
    const g: GoalRecord = {
      id: `plan_${Date.now()}`,
      kind,
      period,
      title: title.trim(),
      progress: 0,
      meta,
      dueAt: kind === 'reminder' ? dueAt : undefined,
    };
    await dbPut('toolState', g);
    setRecords((p) => [g, ...p]);
    setTitle('');
  };

  const checkDueReminders = async () => {
    const now = Date.now();
    const due = records.filter((r) => r.kind === 'reminder' && r.dueAt && new Date(r.dueAt).getTime() <= now && r.progress < 100);
    if (!due.length) {
      showToast('No overdue reminders right now', 'info');
      return;
    }
    showToast(`${due.length} due reminder(s): ${due.map((d) => d.title).join(', ')}`, 'success');
    if (typeof Notification !== 'undefined' && Notification.permission !== 'denied') {
      const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (perm === 'granted') {
        new Notification('EVERYTHING Reminder', {body: due.map((d) => d.title).join(' · ')});
      }
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-center gap-3">
          <div>
            <div className="font-bold text-sm">Pomodoro Focus Counter &amp; Reminders</div>
            <div className="text-slate-500 font-mono">Completed Focus Blocks Today: <strong>{focusSessions}</strong> ({focusSessions * 25} min)</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void checkDueReminders()} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Check Due Reminders</button>
            <button type="button" onClick={() => setFocusSessions((c) => c + 1)} className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white font-semibold">+ Log 25m Focus Block</button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <select value={kind} onChange={(e) => setKind(e.target.value as GoalRecord['kind'])} className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option value="goal">Goal / Milestone (%)</option>
            <option value="timeblock">Schedule Block</option>
            <option value="reminder">Reminder Scheduler</option>
            <option value="habit">Habit Streak Counter</option>
            <option value="decision">Decision / Pro-Con Log</option>
          </select>
          <select value={period} onChange={(e) => setPeriod(e.target.value as 'Daily' | 'Weekly' | 'Monthly')} className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option value="Daily">Daily</option>
            <option value="Weekly">Weekly</option>
            <option value="Monthly">Monthly</option>
          </select>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title / Decision / Reminder..." className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          {kind === 'reminder' ? (
            <input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
          ) : (
            <input value={meta} onChange={(e) => setMeta(e.target.value)} placeholder="Time / Pros vs Cons" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          )}
          <button type="button" onClick={add} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-medium">Add Entry</button>
        </div>
        <div className="space-y-2">
          {records.map((g) => (
            <div key={g.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex justify-between items-center gap-2">
                <span>
                  <span className="uppercase font-mono text-[10px] text-slate-400 mr-2">{g.period || 'Daily'} · {g.kind}</span>
                  <strong className="text-sm">{g.title}</strong>
                  {g.dueAt ? <span className="text-blue-600 font-mono ml-2">Due {g.dueAt.replace('T', ' ')}</span> : g.meta ? <span className="text-slate-500"> · {g.meta}</span> : null}
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold">{g.kind === 'habit' ? `${g.progress} day streak` : `${g.progress}%`}</span>
                  <button type="button" onClick={async () => { await dbDelete('toolState', g.id); setRecords((p) => p.filter((x) => x.id !== g.id)); }} className="text-rose-600">Del</button>
                </div>
              </div>
              {g.kind === 'habit' ? (
                <button type="button" onClick={async () => { const u = {...g, progress: g.progress + 1}; await dbPut('toolState', u); setRecords((p) => p.map((x) => (x.id === u.id ? u : x))); }} className="px-3 py-1 rounded bg-slate-100 dark:bg-slate-800 font-medium">+1 Day Completed</button>
              ) : (
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={g.progress}
                  onChange={async (e) => {
                    const u = {...g, progress: Number(e.target.value)};
                    await dbPut('toolState', u);
                    setRecords((p) => p.map((x) => (x.id === u.id ? u : x)));
                  }}
                  className="w-full"
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

interface SnippetRecord { id: string; kind: 'snippet'; label: string; text: string; }

const SnippetsScratchpadTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [snippets, setSnippets] = useState<SnippetRecord[]>([]);
  const [scratch, setScratch] = useState('');
  const [label, setLabel] = useState('');

  useEffect(() => {
    dbGetAll<SnippetRecord>('toolState').then((all) => setSnippets(all.filter((x) => x.kind === 'snippet')));
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={scratch}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Quick Scratchpad</h3>
          <textarea value={scratch} onChange={(e) => setScratch(e.target.value)} rows={4} placeholder="Type or paste temporary text here..." className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="flex gap-2">
            <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Snippet label" className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button
              type="button"
              onClick={async () => {
                if (!label.trim() || !scratch.trim()) return;
                const s: SnippetRecord = {id: `snip_${Date.now()}`, kind: 'snippet', label: label.trim(), text: scratch};
                await dbPut('toolState', s);
                setSnippets((p) => [s, ...p]);
                setLabel('');
                showToast('Snippet saved locally', 'success');
              }}
              className="h-9 px-3 rounded bg-blue-600 text-white font-medium"
            >
              Save Snippet
            </button>
          </div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {snippets.map((s) => (
            <div key={s.id} className="p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold">{s.label}</div>
                <div className="text-slate-500 font-mono truncate">{s.text}</div>
              </div>
              <div className="flex gap-2 shrink-0">
                <button type="button" onClick={async () => { await navigator.clipboard.writeText(s.text); showToast('Copied snippet', 'success'); }} className="text-blue-600 hover:underline">Copy</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', s.id); setSnippets((p) => p.filter((x) => x.id !== s.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

export default function Suite20Productivity(props: ToolComponentProps) {
  const b9EventsA = renderBatch09EventsPartA(props);
  if (b9EventsA) return b9EventsA;
  const b9EventsB = renderBatch09EventsPartB(props);
  if (b9EventsB) return b9EventsB;
  const b8Prod = renderBatch08ProdPartA(props);
  if (b8Prod) return b8Prod;
  const b5Notes = renderBatch05NotesTool(props);
  if (b5Notes) return b5Notes;
  const b5Prod = renderBatch05ProductivityTool(props);
  if (b5Prod) return b5Prod;
  switch (props.tool.componentKey) {
    case 's20-notes': return <NotesJournalTool {...props} />;
    case 's20-tasks': return <TasksKanbanTool {...props} />;
    case 's20-planners': return <PlannersGoalsTool {...props} />;
    case 's20-snippets': return <SnippetsScratchpadTool {...props} />;
    default: return <NotesJournalTool {...props} />;
  }
}
