import React, {useEffect, useMemo, useState} from 'react';
import {Plus, Printer, RotateCw, Trash2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {useApp} from '../../storage/settingsContext';
import {downloadText, formatNumber, type ToolComponentProps} from '../../utils/toolHelpers';
import {calculateMolarMass, ELEMENTS, parseChemicalFormula} from './elements';
import {renderBatch05EducationTool} from './batch05Education';
import {renderBatch08EduPartA} from './batch08EduPartA';
import {renderBatch08EduPartB} from './batch08EduPartB';

interface FlashDeck {
  id: string;
  kind: 'flashcard_deck';
  title: string;
  cards: Array<{id: string; front: string; back: string; box: number; nextReview: number}>;
}

interface CustomQuiz {
  id: string;
  kind: 'quiz_set';
  title: string;
  questions: Array<{q: string; options: string[]; answerIdx: number}>;
}

interface StudyBlock {
  id: string;
  kind: 'study_plan' | 'exam';
  title: string;
  dayOrDate: string;
  notes: string;
  done: boolean;
}

const FlashcardsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast, logToolUsage} = useApp();
  const [decks, setDecks] = useState<FlashDeck[]>([]);
  const [activeDeckId, setActiveDeckId] = useState<string>('');
  const [newDeckTitle, setNewDeckTitle] = useState('');
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [studyMode, setStudyMode] = useState(false);
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const loadDecks = async () => {
    const all = await dbGetAll<FlashDeck>('study');
    const filtered = all.filter((x) => x.kind === 'flashcard_deck');
    if (filtered.length === 0) {
      const seed: FlashDeck = {
        id: 'deck_seed_1',
        kind: 'flashcard_deck',
        title: 'Physics & SI Essentials',
        cards: [
          {id: 'c1', front: "Newton's Second Law", back: 'F = m · a (Force = mass × acceleration)', box: 1, nextReview: Date.now()},
          {id: 'c2', front: 'Ideal Gas Law', back: 'PV = nRT', box: 1, nextReview: Date.now()},
          {id: 'c3', front: 'Speed of Light (c)', back: '299,792,458 m/s in vacuum', box: 1, nextReview: Date.now()},
        ],
      };
      await dbPut('study', seed);
      setDecks([seed]);
      setActiveDeckId(seed.id);
    } else {
      setDecks(filtered);
      if (!activeDeckId || !filtered.some((d) => d.id === activeDeckId)) {
        setActiveDeckId(filtered[0].id);
      }
    }
  };

  useEffect(() => {
    loadDecks();
  }, []);

  const activeDeck = decks.find((d) => d.id === activeDeckId) || decks[0];

  const createDeck = async () => {
    if (!newDeckTitle.trim()) return;
    const deck: FlashDeck = {id: `deck_${Date.now()}`, kind: 'flashcard_deck', title: newDeckTitle.trim(), cards: []};
    await dbPut('study', deck);
    setNewDeckTitle('');
    setDecks((p) => [...p, deck]);
    setActiveDeckId(deck.id);
    showToast('Deck created locally', 'success');
  };

  const addCard = async () => {
    if (!activeDeck || !front.trim() || !back.trim()) return;
    const updated: FlashDeck = {
      ...activeDeck,
      cards: [...activeDeck.cards, {id: `card_${Date.now()}`, front: front.trim(), back: back.trim(), box: 1, nextReview: Date.now()}],
    };
    await dbPut('study', updated);
    setFront('');
    setBack('');
    setDecks((p) => p.map((d) => (d.id === updated.id ? updated : d)));
  };

  const rateCard = async (hard: boolean) => {
    if (!activeDeck || activeDeck.cards.length === 0) return;
    const cur = activeDeck.cards[cardIdx % activeDeck.cards.length];
    const nextBox = hard ? 1 : Math.min(5, cur.box + 1);
    const delayDays = hard ? 0 : Math.pow(2, nextBox - 1);
    const updated: FlashDeck = {
      ...activeDeck,
      cards: activeDeck.cards.map((c) => (c.id === cur.id ? {...c, box: nextBox, nextReview: Date.now() + delayDays * 86400000} : c)),
    };
    await dbPut('study', updated);
    setDecks((p) => p.map((d) => (d.id === updated.id ? updated : d)));
    setFlipped(false);
    setCardIdx((i) => (i + 1) % updated.cards.length);
    logToolUsage(tool.id, tool.name, tool.category, `Reviewed card in ${activeDeck.title}`);
  };

  const deleteDeck = async (id: string) => {
    await dbDelete('study', id);
    const remaining = decks.filter((d) => d.id !== id);
    setDecks(remaining);
    setActiveDeckId(remaining[0]?.id || '');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Uses Leitner spaced-repetition boxes persisted in local IndexedDB.">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2 items-center">
          <select value={activeDeckId} onChange={(e) => { setActiveDeckId(e.target.value); setCardIdx(0); setFlipped(false); }} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs">
            {decks.map((d) => <option key={d.id} value={d.id}>{d.title} ({d.cards.length})</option>)}
          </select>
          <input value={newDeckTitle} onChange={(e) => setNewDeckTitle(e.target.value)} placeholder="New deck title" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs" />
          <button type="button" onClick={createDeck} className="h-9 px-3 rounded-lg bg-blue-600 text-white text-xs font-medium inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Deck</button>
          {activeDeck && (
            <button type="button" onClick={() => setStudyMode((s) => !s)} className="h-9 px-3 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium">
              {studyMode ? 'Edit Cards' : 'Study Mode'}
            </button>
          )}
          {activeDeck && decks.length > 1 && (
            <button type="button" onClick={() => deleteDeck(activeDeck.id)} className="h-9 px-2.5 rounded-lg border border-rose-300 text-rose-600 text-xs"><Trash2 className="w-3.5 h-3.5" /></button>
          )}
        </div>

        {activeDeck && studyMode ? (
          activeDeck.cards.length === 0 ? (
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 text-sm text-slate-500">Add cards to begin studying.</div>
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-4">
              <div className="text-xs text-slate-500 tabular-nums">Card {(cardIdx % activeDeck.cards.length) + 1} / {activeDeck.cards.length} · Box {activeDeck.cards[cardIdx % activeDeck.cards.length].box}</div>
              <button type="button" onClick={() => setFlipped((f) => !f)} className="w-full min-h-[150px] p-6 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-2 cursor-pointer">
                <span className="text-[11px] uppercase tracking-wider text-slate-400">{flipped ? 'Answer' : 'Prompt (tap to flip)'}</span>
                <span className="text-lg font-semibold text-slate-900 dark:text-white">{flipped ? activeDeck.cards[cardIdx % activeDeck.cards.length].back : activeDeck.cards[cardIdx % activeDeck.cards.length].front}</span>
              </button>
              <div className="flex justify-center gap-2">
                <button type="button" onClick={() => rateCard(true)} className="px-4 py-2 rounded-lg border border-amber-300 text-amber-700 dark:text-amber-300 text-xs font-medium">Again (Hard)</button>
                <button type="button" onClick={() => rateCard(false)} className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium">Got It (Advance Box)</button>
              </div>
            </div>
          )
        ) : activeDeck ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input value={front} onChange={(e) => setFront(e.target.value)} placeholder="Front prompt" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs" />
              <input value={back} onChange={(e) => setBack(e.target.value)} placeholder="Back answer" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs" />
              <button type="button" onClick={addCard} className="h-9 px-3 rounded-lg bg-blue-600 text-white text-xs font-medium">Add Flashcard</button>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              {activeDeck.cards.map((c) => (
                <div key={c.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">{c.front}</div>
                    <div className="text-slate-500 mt-0.5">{c.back}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const updated = {...activeDeck, cards: activeDeck.cards.filter((x) => x.id !== c.id)};
                      await dbPut('study', updated);
                      setDecks((p) => p.map((d) => (d.id === updated.id ? updated : d)));
                    }}
                    className="text-rose-600 hover:underline shrink-0"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </ToolShell>
  );
};

const QuizMakerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [quizzes, setQuizzes] = useState<CustomQuiz[]>([]);
  const [activeId, setActiveId] = useState('');
  const [title, setTitle] = useState('');
  const [qText, setQText] = useState('');
  const [opts, setOpts] = useState(['', '', '', '']);
  const [answerIdx, setAnswerIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [curIdx, setCurIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    (async () => {
      const all = await dbGetAll<CustomQuiz>('study');
      const qs = all.filter((x) => x.kind === 'quiz_set');
      if (qs.length === 0) {
        const seed: CustomQuiz = {
          id: 'quiz_seed_1',
          kind: 'quiz_set',
          title: 'General Science Starter',
          questions: [
            {q: 'What is the chemical symbol for Gold?', options: ['Ag', 'Au', 'Gd', 'Go'], answerIdx: 1},
            {q: 'Which SI unit measures electric resistance?', options: ['Volt', 'Ampere', 'Ohm', 'Watt'], answerIdx: 2},
          ],
        };
        await dbPut('study', seed);
        setQuizzes([seed]);
        setActiveId(seed.id);
      } else {
        setQuizzes(qs);
        setActiveId(qs[0].id);
      }
    })();
  }, []);

  const activeQuiz = quizzes.find((q) => q.id === activeId) || quizzes[0];

  const addQuestion = async () => {
    if (!activeQuiz || !qText.trim() || opts.some((o) => !o.trim())) return;
    const updated: CustomQuiz = {
      ...activeQuiz,
      questions: [...activeQuiz.questions, {q: qText.trim(), options: opts.map((o) => o.trim()), answerIdx}],
    };
    await dbPut('study', updated);
    setQuizzes((p) => p.map((x) => (x.id === updated.id ? updated : x)));
    setQText('');
    setOpts(['', '', '', '']);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2 items-center">
          <select value={activeId} onChange={(e) => { setActiveId(e.target.value); setPlaying(false); }} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs">
            {quizzes.map((q) => <option key={q.id} value={q.id}>{q.title} ({q.questions.length} Qs)</option>)}
          </select>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New quiz title" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs" />
          <button
            type="button"
            onClick={async () => {
              if (!title.trim()) return;
              const nq: CustomQuiz = {id: `quiz_${Date.now()}`, kind: 'quiz_set', title: title.trim(), questions: []};
              await dbPut('study', nq);
              setQuizzes((p) => [...p, nq]);
              setActiveId(nq.id);
              setTitle('');
            }}
            className="h-9 px-3 rounded-lg bg-blue-600 text-white text-xs font-medium"
          >
            New Quiz
          </button>
          {activeQuiz && activeQuiz.questions.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => { setPlaying((p) => !p); setCurIdx(0); setScore(0); setFinished(false); }}
                className="h-9 px-3 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium"
              >
                {playing ? 'Exit Player' : 'Play Quiz'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const arr = new Uint32Array(1);
                  crypto.getRandomValues(arr);
                  setPlaying(true);
                  setFinished(false);
                  setCurIdx(arr[0] % activeQuiz.questions.length);
                }}
                className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                Random Question
              </button>
            </>
          )}
        </div>

        {activeQuiz && playing ? (
          finished ? (
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center space-y-3">
              <div className="text-2xl font-bold tabular-nums">{score} / {activeQuiz.questions.length}</div>
              <p className="text-xs text-slate-500">Quiz completed ({Math.round((score / activeQuiz.questions.length) * 100)}%)</p>
              <button type="button" onClick={() => { setCurIdx(0); setScore(0); setFinished(false); }} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-medium">Retry</button>
            </div>
          ) : (
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="text-xs text-slate-500">Question {curIdx + 1} / {activeQuiz.questions.length}</div>
              <div className="text-base font-semibold">{activeQuiz.questions[curIdx].q}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activeQuiz.questions[curIdx].options.map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      if (idx === activeQuiz.questions[curIdx].answerIdx) setScore((s) => s + 1);
                      if (curIdx + 1 >= activeQuiz.questions.length) setFinished(true);
                      else setCurIdx((i) => i + 1);
                    }}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-left text-xs font-medium"
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          )
        ) : activeQuiz ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
            <h3 className="font-bold text-sm">Add Multiple-Choice Question</h3>
            <input value={qText} onChange={(e) => setQText(e.target.value)} placeholder="Question text" className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {opts.map((o, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input type="radio" checked={answerIdx === i} onChange={() => setAnswerIdx(i)} aria-label={`Mark option ${i + 1} correct`} />
                  <input value={o} onChange={(e) => setOpts((p) => p.map((v, idx) => (idx === i ? e.target.value : v)))} placeholder={`Option ${i + 1}`} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
              ))}
            </div>
            <button type="button" onClick={addQuestion} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-medium">Add Question</button>
          </div>
        ) : null}
      </div>
    </ToolShell>
  );
};

const StudyPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<StudyBlock[]>([]);
  const [kind, setKind] = useState<'study_plan' | 'exam'>('exam');
  const [title, setTitle] = useState('');
  const [dayOrDate, setDayOrDate] = useState('2026-12-15');
  const [notes, setNotes] = useState('');
  const [pomSec, setPomSec] = useState(1500);
  const [pomRun, setPomRun] = useState(false);

  useEffect(() => {
    dbGetAll<StudyBlock>('study').then((all) => setItems(all.filter((x) => x.kind === 'study_plan' || x.kind === 'exam')));
  }, []);

  useEffect(() => {
    if (!pomRun) return;
    const id = setInterval(() => setPomSec((s) => (s <= 1 ? (setPomRun(false), 0) : s - 1)), 1000);
    return () => clearInterval(id);
  }, [pomRun]);

  const add = async () => {
    if (!title.trim()) return;
    const item: StudyBlock = {id: `splan_${Date.now()}`, kind, title: title.trim(), dayOrDate, notes: notes.trim(), done: false};
    await dbPut('study', item);
    setItems((p) => [item, ...p]);
    setTitle('');
    setNotes('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <div className="font-bold text-sm">Study Pomodoro Focus Timer</div>
            <div className="font-mono text-2xl font-extrabold tabular-nums mt-1">{String(Math.floor(pomSec / 60)).padStart(2, '0')}:{String(pomSec % 60).padStart(2, '0')}</div>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setPomRun((r) => !r)} className="px-3.5 py-2 rounded-lg bg-blue-600 text-white font-semibold">{pomRun ? 'Pause' : 'Start Focus'}</button>
            <button type="button" onClick={() => { setPomRun(false); setPomSec(1500); }} className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800">25m Study</button>
            <button type="button" onClick={() => { setPomRun(false); setPomSec(300); }} className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800">5m Break</button>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
          <select value={kind} onChange={(e) => setKind(e.target.value as 'study_plan' | 'exam')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="exam">Exam Countdown</option>
            <option value="study_plan">Revision Topic / Slot</option>
          </select>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Course / Exam / Topic" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={dayOrDate} onChange={(e) => setDayOrDate(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={add} className="h-9 px-3 rounded bg-blue-600 text-white font-medium">Add to Timetable</button>
        </div>

        <div className="space-y-2">
          {items.map((it) => {
            const dObj = new Date(`${it.dayOrDate}T00:00:00`);
            const daysLeft = Math.ceil((dObj.getTime() - Date.now()) / 86400000);
            const weekday = Number.isFinite(dObj.getTime()) ? dObj.toLocaleDateString('en-US', {weekday: 'short'}) : '';
            return (
              <div key={it.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{it.title}</div>
                  <div className="text-slate-500 mt-0.5">{it.kind === 'exam' ? 'Exam' : 'Revision'} · {weekday} {it.dayOrDate} {Number.isFinite(daysLeft) ? `(${daysLeft >= 0 ? `${daysLeft}d left` : `${Math.abs(daysLeft)}d ago`})` : ''}</div>
                </div>
                <button type="button" onClick={async () => { await dbDelete('study', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// Exact integer Gaussian elimination over rationals for chemical equation balancing
function gcd(a: number, b: number): number {
  let x = Math.abs(a), y = Math.abs(b);
  while (y) { const t = y; y = x % y; x = t; }
  return x || 1;
}
function balanceChemicalEquation(eq: string): string {
  const parts = eq.split(/->|=>|=/);
  if (parts.length !== 2) throw new Error('Separate reactants and products with -> or =');
  const reactants = parts[0].split('+').map((s) => s.trim()).filter(Boolean);
  const products = parts[1].split('+').map((s) => s.trim()).filter(Boolean);
  if (!reactants.length || !products.length) throw new Error('Provide both reactants and products');
  const species = [...reactants, ...products];
  const parsed = species.map(parseChemicalFormula);
  const elements = Array.from(new Set(parsed.flatMap((p) => Object.keys(p))));
  const rows = elements.length;
  const cols = species.length;
  // Use fractional matrix [num, den]
  const M: number[][][] = elements.map((el) =>
    species.map((_, cIdx) => {
      const sign = cIdx < reactants.length ? 1 : -1;
      return [sign * (parsed[cIdx][el] || 0), 1];
    })
  );
  const norm = (n: number, d: number): [number, number] => {
    if (n === 0) return [0, 1];
    const g = gcd(n, d);
    const s = d < 0 ? -1 : 1;
    return [(s * n) / g, (s * d) / g];
  };
  const sub = (a: number[], b: number[]): [number, number] => norm(a[0] * b[1] - b[0] * a[1], a[1] * b[1]);
  const mul = (a: number[], b: number[]): [number, number] => norm(a[0] * b[0], a[1] * b[1]);
  const div = (a: number[], b: number[]): [number, number] => norm(a[0] * b[1], a[1] * b[0]);

  let r = 0;
  const pivotCols: number[] = [];
  for (let c = 0; c < cols && r < rows; c++) {
    let piv = r;
    while (piv < rows && M[piv][c][0] === 0) piv++;
    if (piv === rows) continue;
    [M[r], M[piv]] = [M[piv], M[r]];
    const pv = M[r][c];
    for (let j = c; j < cols; j++) M[r][j] = div(M[r][j], pv);
    for (let i = 0; i < rows; i++) {
      if (i !== r && M[i][c][0] !== 0) {
        const f = M[i][c];
        for (let j = c; j < cols; j++) M[i][j] = sub(M[i][j], mul(f, M[r][j]));
      }
    }
    pivotCols.push(c);
    r++;
  }
  const freeCols = Array.from({length: cols}, (_, i) => i).filter((c) => !pivotCols.includes(c));
  if (freeCols.length === 0) throw new Error('Only trivial zero solution exists — check element conservation');
  const vec: Array<[number, number]> = Array.from({length: cols}, () => [0, 1]);
  vec[freeCols[0]] = [1, 1];
  for (let i = 0; i < pivotCols.length; i++) {
    const pc = pivotCols[i];
    vec[pc] = [-M[i][freeCols[0]][0], M[i][freeCols[0]][1]];
  }
  const lcmDen = vec.reduce((acc, v) => (acc * v[1]) / gcd(acc, v[1]), 1);
  let ints = vec.map((v) => (v[0] * lcmDen) / v[1]);
  if (ints[0] < 0) ints = ints.map((x) => -x);
  if (ints.some((x) => x <= 0)) throw new Error('Could not find positive integer stoichiometric coefficients');
  const gAll = ints.reduce((a, b) => gcd(a, b));
  ints = ints.map((x) => x / gAll);
  const fmtSide = (list: string[], offset: number) =>
    list.map((sp, i) => `${ints[offset + i] === 1 ? '' : ints[offset + i]}${sp}`).join(' + ');
  return `${fmtSide(reactants, 0)} → ${fmtSide(products, reactants.length)}`;
}

const ChemistrySuiteTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [tab, setTab] = useState<'table' | 'molar' | 'balance' | 'ph'>('table');
  const [selectedEl, setSelectedEl] = useState(ELEMENTS[5]); // Carbon
  const [catFilter, setCatFilter] = useState('All');
  const [formula, setFormula] = useState('C6H12O6');
  const [eqInput, setEqInput] = useState('Fe + O2 -> Fe2O3');
  const [molarityM, setMolarityM] = useState('0.5');
  const [volumeL, setVolumeL] = useState('0.25');
  const [hConc, setHConc] = useState('0.0001');
  const [c1, setC1] = useState('2.0');
  const [c2, setC2] = useState('0.5');
  const [v2, setV2] = useState('100');

  const categories = useMemo(() => ['All', ...Array.from(new Set(ELEMENTS.map((e) => e[4])))], []);
  const molarResult = useMemo(() => {
    try { return {ok: true as const, data: calculateMolarMass(formula)}; }
    catch (e) { return {ok: false as const, error: e instanceof Error ? e.message : 'Invalid'}; }
  }, [formula]);

  const balanced = useMemo(() => {
    try { return {ok: true as const, text: balanceChemicalEquation(eqInput)}; }
    catch (e) { return {ok: false as const, error: e instanceof Error ? e.message : 'Invalid equation'}; }
  }, [eqInput]);

  const hNum = Number(hConc);
  const pH = hNum > 0 ? -Math.log10(hNum) : NaN;
  const pOH = Number.isFinite(pH) ? 14 - pH : NaN;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Complete 118-element IUPAC periodic reference with formula parser, rational matrix equation balancer, and solution math.">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {([['table', 'Periodic Table (118)'], ['molar', 'Molar Mass'], ['balance', 'Equation Balancer'], ['ph', 'Molarity & pH']] as const).map(([id, label]) => (
              <button key={id} type="button" onClick={() => setTab(id)} className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${tab === id ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-200 dark:border-slate-700'}`}>{label}</button>
            ))}
          </div>
          <button type="button" onClick={() => window.print()} className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs inline-flex items-center gap-1.5 print:hidden"><Printer className="w-3.5 h-3.5" /> Print Table</button>
        </div>

        {tab === 'table' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs">
                {categories.map((c) => <option key={c}>{c}</option>)}
              </select>
              <div className="text-xs text-slate-600 dark:text-slate-300 font-mono">
                Selected: <strong>#{selectedEl[0]} {selectedEl[1]} ({selectedEl[2]})</strong> · Mass {selectedEl[3]} u · {selectedEl[4]} · Grp {selectedEl[5]} Per {selectedEl[6]}
              </div>
            </div>
            <div className="grid grid-cols-6 sm:grid-cols-9 md:grid-cols-12 gap-1">
              {ELEMENTS.filter((e) => catFilter === 'All' || e[4] === catFilter).map((el) => (
                <button
                  key={el[0]}
                  type="button"
                  onClick={() => setSelectedEl(el)}
                  className={`p-1.5 rounded border text-left transition-colors ${selectedEl[0] === el[0] ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-400'}`}
                >
                  <div className="text-[10px] font-mono text-slate-400 leading-none">{el[0]}</div>
                  <div className="text-sm font-bold leading-tight mt-0.5">{el[1]}</div>
                  <div className="text-[9px] text-slate-500 truncate">{el[2]}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === 'molar' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <input value={formula} onChange={(e) => setFormula(e.target.value)} placeholder="e.g. Ca(OH)2, H2SO4, C6H12O6" className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
            {molarResult.ok ? (
              <div className="space-y-2">
                <div className="text-lg font-mono font-bold">Molar Mass = {molarResult.data.total.toFixed(4)} g/mol</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                  {molarResult.data.breakdown.map((b) => (
                    <div key={b.symbol} className="p-2 rounded bg-slate-50 dark:bg-slate-950">{b.symbol} × {b.count} = {b.mass.toFixed(3)} g ({((b.mass / molarResult.data.total) * 100).toFixed(1)}%)</div>
                  ))}
                </div>
              </div>
            ) : <div className="text-xs text-rose-600">{molarResult.error}</div>}
          </div>
        )}

        {tab === 'balance' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <input value={eqInput} onChange={(e) => setEqInput(e.target.value)} placeholder="e.g. C3H8 + O2 -> CO2 + H2O" className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
            {balanced.ok ? (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400">{balanced.text}</div>
            ) : <div className="text-xs text-rose-600">{balanced.error}</div>}
          </div>
        )}

        {tab === 'ph' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
              <h3 className="font-bold text-sm">Molarity & Moles</h3>
              <label className="block">Molarity (mol/L)<input type="number" value={molarityM} onChange={(e) => setMolarityM(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label className="block">Volume (L)<input type="number" value={volumeL} onChange={(e) => setVolumeL(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono font-bold">Moles (n) = {formatNumber(Number(molarityM) * Number(volumeL), 6)} mol</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
              <h3 className="font-bold text-sm">Dilution (C₁V₁ = C₂V₂)</h3>
              <label className="block">Stock C₁ (M)<input type="number" step="0.1" value={c1} onChange={(e) => setC1(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <div className="grid grid-cols-2 gap-2">
                <label>Target C₂ (M)<input type="number" step="0.1" value={c2} onChange={(e) => setC2(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
                <label>Target V₂ (mL)<input type="number" value={v2} onChange={(e) => setV2(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              </div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono font-bold">Need V₁ = {Number(c1) > 0 ? ((Number(c2) * Number(v2)) / Number(c1)).toFixed(2) : '—'} mL</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
              <h3 className="font-bold text-sm">pH & pOH from [H⁺]</h3>
              <label className="block">[H⁺] Concentration (mol/L)<input type="number" step="any" value={hConc} onChange={(e) => setHConc(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">pH = <strong>{Number.isFinite(pH) ? pH.toFixed(3) : 'Invalid'}</strong> · pOH = <strong>{Number.isFinite(pOH) ? pOH.toFixed(3) : 'Invalid'}</strong></div>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const PhysicsFormulasTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [subTab, setSubTab] = useState<'physics' | 'geometry' | 'math' | 'constants'>('physics');
  const [v0, setV0] = useState('25');
  const [angle, setAngle] = useState('45');
  const [g, setG] = useState('9.80665');
  const [freq, setFreq] = useState('440');
  const [speed, setSpeed] = useState('343');
  const [uKin, setUKin] = useState('0');
  const [aKin, setAKin] = useState('9.81');
  const [tKin, setTKin] = useState('3');
  const [massKg, setMassKg] = useState('5');
  const [volL, setVolL] = useState('2');
  const [ohmV, setOhmV] = useState('12');
  const [ohmR, setOhmR] = useState('240');
  const [mapScaleN, setMapScaleN] = useState('50000');
  const [mapCm, setMapCm] = useState('4');
  const [geoR, setGeoR] = useState('4');
  const [geoH, setGeoH] = useState('10');

  const v0n = Number(v0), angRad = (Number(angle) * Math.PI) / 180, gn = Number(g) || 9.80665;
  const tof = (2 * v0n * Math.sin(angRad)) / gn;
  const range = (v0n * v0n * Math.sin(2 * angRad)) / gn;
  const maxH = Math.pow(v0n * Math.sin(angRad), 2) / (2 * gn);
  const wavelength = Number(freq) > 0 ? Number(speed) / Number(freq) : 0;
  const vFinal = Number(uKin) + Number(aKin) * Number(tKin);
  const sDisp = Number(uKin) * Number(tKin) + 0.5 * Number(aKin) * Math.pow(Number(tKin), 2);
  const density = Number(volL) > 0 ? Number(massKg) / (Number(volL) / 1000) : 0;
  const ohmCurrentMa = Number(ohmR) > 0 ? (Number(ohmV) / Number(ohmR)) * 1000 : 0;
  const ohmPowerW = Number(ohmR) > 0 ? (Number(ohmV) * Number(ohmV)) / Number(ohmR) : 0;
  const groundM = (Number(mapCm) * Number(mapScaleN)) / 100;
  const rN = Number(geoR), hN = Number(geoH);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          {([
            ['physics', "Physics, Ohm's Law & Map Scale"],
            ['geometry', 'Geometry Explorer'],
            ['math', 'Math Formula Reference'],
            ['constants', 'SI Prefixes & Constants'],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" onClick={() => setSubTab(id)} className={`px-3 py-1.5 rounded-lg font-medium border ${subTab === id ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-200 dark:border-slate-700'}`}>{label}</button>
          ))}
        </div>
        {subTab === 'physics' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <h3 className="font-bold text-sm">Ohm&apos;s Law (V = I·R)</h3>
              <label className="block">Voltage V (V)<input type="number" value={ohmV} onChange={(e) => setOhmV(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label className="block">Resistance R (Ω)<input type="number" value={ohmR} onChange={(e) => setOhmR(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-0.5">
                <div>Current I: <strong>{formatNumber(ohmCurrentMa, 5)} mA</strong> ({formatNumber(ohmCurrentMa / 1000, 5)} A)</div>
                <div>Power P: <strong>{formatNumber(ohmPowerW, 5)} W</strong></div>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <h3 className="font-bold text-sm">Projectile Motion</h3>
              <label className="block">v₀ (m/s)<input type="number" value={v0} onChange={(e) => setV0(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label className="block">Angle (°)<input type="number" value={angle} onChange={(e) => setAngle(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label className="block">g (m/s²)<input type="number" value={g} onChange={(e) => setG(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-0.5">
                <div>Range: <strong>{formatNumber(range, 5)} m</strong></div>
                <div>Max H: <strong>{formatNumber(maxH, 5)} m</strong> · T: <strong>{formatNumber(tof, 4)}s</strong></div>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <h3 className="font-bold text-sm">Wave (v = f·λ)</h3>
              <label className="block">Speed v (m/s)<input type="number" value={speed} onChange={(e) => setSpeed(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label className="block">Freq f (Hz)<input type="number" value={freq} onChange={(e) => setFreq(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-0.5">
                <div>λ: <strong>{formatNumber(wavelength, 5)} m</strong></div>
                <div>T: <strong>{Number(freq) > 0 ? formatNumber(1 / Number(freq), 5) : '∞'} s</strong></div>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <h3 className="font-bold text-sm">1D Kinematics</h3>
              <label className="block">u (m/s)<input type="number" value={uKin} onChange={(e) => setUKin(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label className="block">a (m/s²)<input type="number" value={aKin} onChange={(e) => setAKin(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label className="block">t (s)<input type="number" value={tKin} onChange={(e) => setTKin(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono">v = <strong>{formatNumber(vFinal, 5)}</strong> m/s · s = <strong>{formatNumber(sDisp, 5)}</strong> m</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <h3 className="font-bold text-sm">Density (ρ = m / V)</h3>
              <label className="block">Mass (kg)<input type="number" value={massKg} onChange={(e) => setMassKg(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label className="block">Volume (L)<input type="number" value={volL} onChange={(e) => setVolL(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono">ρ = <strong>{formatNumber(density, 5)} kg/m³</strong> ({(density / 1000).toFixed(3)} g/cm³)</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <h3 className="font-bold text-sm">Map Scale Calculator (1:N)</h3>
              <label className="block">Scale Ratio (1 : N)<input type="number" value={mapScaleN} onChange={(e) => setMapScaleN(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label className="block">Map Distance (cm)<input type="number" value={mapCm} onChange={(e) => setMapCm(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-0.5">
                <div>Ground: <strong>{formatNumber(groundM, 5)} m</strong> ({(groundM / 1000).toFixed(3)} km)</div>
                <div>1 cm on map = <strong>{(Number(mapScaleN) / 100).toLocaleString()} m</strong></div>
              </div>
            </div>
          </div>
        )}
        {subTab === 'geometry' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <label>Radius / Base (r)<input type="number" value={geoR} onChange={(e) => setGeoR(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Height (h)<input type="number" value={geoH} onChange={(e) => setGeoH(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Sphere V: <strong>{((4 / 3) * Math.PI * rN ** 3).toFixed(3)}</strong> · SA: <strong>{(4 * Math.PI * rN ** 2).toFixed(3)}</strong></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Cylinder V: <strong>{(Math.PI * rN ** 2 * hN).toFixed(3)}</strong> · Cone V: <strong>{((1 / 3) * Math.PI * rN ** 2 * hN).toFixed(3)}</strong></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Circle Area: <strong>{(Math.PI * rN ** 2).toFixed(3)}</strong> · Tri Area: <strong>{(0.5 * rN * hN).toFixed(3)}</strong></div>
            </div>
          </div>
        )}
        {subTab === 'math' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
              <div className="font-bold text-sm font-sans mb-1">Algebra &amp; Coordinate Geometry</div>
              <div>Quadratic Roots: x = (-b ± √(b² - 4ac)) / (2a)</div>
              <div>Pythagorean Theorem: a² + b² = c²</div>
              <div>Euclidean Distance: d = √((x₂ - x₁)² + (y₂ - y₁)²)</div>
              <div>Slope / Line: m = (y₂ - y₁)/(x₂ - x₁) · y = mx + b</div>
              <div>Logarithm Change of Base: log_b(x) = ln(x) / ln(b)</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
              <div className="font-bold text-sm font-sans mb-1">Trigonometry &amp; Series</div>
              <div>Pythagorean Identity: sin²θ + cos²θ = 1</div>
              <div>Law of Cosines: c² = a² + b² - 2ab·cos(C)</div>
              <div>Law of Sines: a/sin(A) = b/sin(B) = c/sin(C)</div>
              <div>Arithmetic Sum: Sₙ = (n/2)(a₁ + aₙ)</div>
              <div>Geometric Sum: Sₙ = a₁(1 - rⁿ)/(1 - r) (r ≠ 1)</div>
            </div>
          </div>
        )}
        {subTab === 'constants' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
              <div className="font-bold text-sm font-sans mb-2">Fundamental Physical Constants (CODATA)</div>
              <div>c = 299,792,458 m/s (Speed of Light)</div>
              <div>h = 6.62607015×10⁻³⁴ J·s (Planck)</div>
              <div>Nₐ = 6.02214076×10²³ mol⁻¹ (Avogadro)</div>
              <div>k_B = 1.380649×10⁻²³ J/K (Boltzmann)</div>
              <div>G = 6.67430×10⁻¹¹ m³/(kg·s²)</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
              <div className="font-bold text-sm font-sans mb-2">SI Metric Prefixes</div>
              <div>T (Tera, 10¹²) · G (Giga, 10⁹) · M (Mega, 10⁶) · k (kilo, 10³)</div>
              <div>m (milli, 10⁻³) · µ (micro, 10⁻⁶) · n (nano, 10⁻⁹) · p (pico, 10⁻¹²)</div>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const CAPITALS: Array<[string, string]> = [
  ['Japan', 'Tokyo'], ['France', 'Paris'], ['Germany', 'Berlin'], ['India', 'New Delhi'],
  ['Brazil', 'Brasília'], ['Canada', 'Ottawa'], ['Australia', 'Canberra'], ['Egypt', 'Cairo'],
  ['South Korea', 'Seoul'], ['United Kingdom', 'London'], ['Italy', 'Rome'], ['Spain', 'Madrid'],
  ['Kenya', 'Nairobi'], ['Mexico', 'Mexico City'], ['Norway', 'Oslo'], ['Switzerland', 'Bern'],
];

const SubjectQuizzesTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<'elements' | 'capitals'>('elements');
  const [qIdx, setQIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [feedback, setFeedback] = useState('');

  const question = useMemo(() => {
    if (mode === 'elements') {
      const pool = ELEMENTS.slice(0, 54);
      const target = pool[(qIdx * 7 + 3) % pool.length];
      const distractors = [pool[(qIdx * 11 + 1) % pool.length], pool[(qIdx * 13 + 5) % pool.length], pool[(qIdx * 17 + 9) % pool.length]]
        .map((e) => e[1]);
      const options = Array.from(new Set([target[1], ...distractors])).slice(0, 4).sort();
      return {prompt: `What is the chemical symbol for ${target[2]} (#${target[0]})?`, answer: target[1], options};
    }
    const target = CAPITALS[(qIdx * 5 + 1) % CAPITALS.length];
    const distractors = [CAPITALS[(qIdx + 3) % CAPITALS.length][1], CAPITALS[(qIdx + 7) % CAPITALS.length][1], CAPITALS[(qIdx + 11) % CAPITALS.length][1]];
    const options = Array.from(new Set([target[1], ...distractors])).slice(0, 4).sort();
    return {prompt: `What is the capital of ${target[0]}?`, answer: target[1], options};
  }, [mode, qIdx]);

  const answer = (opt: string) => {
    if (opt === question.answer) {
      setScore((s) => s + 1);
      setStreak((k) => k + 1);
      setFeedback(`Correct: ${question.answer}`);
    } else {
      setStreak(0);
      setFeedback(`Incorrect — answer is ${question.answer}`);
    }
    setQIdx((i) => i + 1);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <div className="flex gap-2">
          <button type="button" onClick={() => { setMode('elements'); setQIdx(0); setFeedback(''); }} className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${mode === 'elements' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-200 dark:border-slate-700'}`}>Periodic Table Quiz</button>
          <button type="button" onClick={() => { setMode('capitals'); setQIdx(0); setFeedback(''); }} className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${mode === 'capitals' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-200 dark:border-slate-700'}`}>World Capitals Quiz</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex justify-between text-xs text-slate-500 font-mono">
            <span>Score: {score}</span>
            <span>Streak: {streak}</span>
          </div>
          <div className="text-base font-semibold">{question.prompt}</div>
          <div className="grid grid-cols-2 gap-2">
            {question.options.map((o) => (
              <button key={o} type="button" onClick={() => answer(o)} className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-sm font-semibold">{o}</button>
            ))}
          </div>
          {feedback && <div className="text-xs font-medium text-blue-600 dark:text-blue-400">{feedback}</div>}
        </div>
      </div>
    </ToolShell>
  );
};

const AcademicsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [courses, setCourses] = useState([
    {name: 'Calculus II', credits: 4, gradePts: 3.7},
    {name: 'Linear Algebra', credits: 3, gradePts: 4.0},
    {name: 'Chemistry I', credits: 3, gradePts: 3.3},
  ]);
  const [attended, setAttended] = useState('34');
  const [totalCls, setTotalCls] = useState('42');
  const [targetPct, setTargetPct] = useState('75');
  const [citStyle, setCitStyle] = useState<'APA' | 'MLA' | 'IEEE' | 'Chicago'>('APA');
  const [author, setAuthor] = useState('Knuth, D. E.');
  const [year, setYear] = useState('1997');
  const [cTitle, setCTitle] = useState('The Art of Computer Programming');
  const [pub, setPub] = useState('Addison-Wesley');

  const gpa = useMemo(() => {
    const cr = courses.reduce((s, c) => s + Number(c.credits || 0), 0);
    const pts = courses.reduce((s, c) => s + Number(c.credits || 0) * Number(c.gradePts || 0), 0);
    return cr > 0 ? pts / cr : 0;
  }, [courses]);

  const att = Number(attended), tot = Number(totalCls), tgt = Number(targetPct) / 100;
  const pct = tot > 0 ? (att / tot) * 100 : 0;
  const needMore = tgt < 1 && pct < Number(targetPct) ? Math.ceil((tgt * tot - att) / (1 - tgt)) : 0;
  const canMiss = tgt > 0 && pct >= Number(targetPct) ? Math.floor((att - tgt * tot) / tgt) : 0;

  const [bibList, setBibList] = useState<Array<{id: string; kind: 'bib'; text: string}>>([]);

  useEffect(() => {
    dbGetAll<{id: string; kind: string; text?: string}>('study').then((all) =>
      setBibList(all.filter((x) => x.kind === 'bib') as Array<{id: string; kind: 'bib'; text: string}>)
    );
  }, []);

  const citation =
    citStyle === 'APA' ? `${author} (${year}). ${cTitle}. ${pub}.`
    : citStyle === 'MLA' ? `${author} ${cTitle}. ${pub}, ${year}.`
    : citStyle === 'Chicago' ? `${author} ${cTitle}. ${pub}, ${year}.`
    : `[1] ${author}, ${cTitle}, ${pub}, ${year}.`;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={citation}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-sm">GPA / CGPA Calculator</h3>
              <span className="font-mono font-bold text-base text-blue-600">{gpa.toFixed(3)}</span>
            </div>
            {courses.map((c, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-1.5">
                <input value={c.name} onChange={(e) => setCourses((p) => p.map((x, i) => (i === idx ? {...x, name: e.target.value} : x)))} className="col-span-6 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" value={c.credits} onChange={(e) => setCourses((p) => p.map((x, i) => (i === idx ? {...x, credits: Number(e.target.value)} : x)))} className="col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" placeholder="Cr" />
                <input type="number" step="0.1" value={c.gradePts} onChange={(e) => setCourses((p) => p.map((x, i) => (i === idx ? {...x, gradePts: Number(e.target.value)} : x)))} className="col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" placeholder="Pts" />
              </div>
            ))}
            <button type="button" onClick={() => setCourses((p) => [...p, {name: `Course ${p.length + 1}`, credits: 3, gradePts: 4.0}])} className="px-3 py-1.5 rounded bg-slate-100 dark:bg-slate-800 font-medium">+ Add Course</button>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Attendance Predictor</h3>
            <div className="grid grid-cols-3 gap-2">
              <label>Attended<input type="number" value={attended} onChange={(e) => setAttended(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Total<input type="number" value={totalCls} onChange={(e) => setTotalCls(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Target %<input type="number" value={targetPct} onChange={(e) => setTargetPct(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">
              Current: <strong>{pct.toFixed(1)}%</strong> · {needMore > 0 ? `Attend next ${needMore} classes straight` : `Safe margin: ${canMiss} classes`}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">Citation Formatter & Bibliography Organizer</h3>
            <div className="flex gap-1.5">
              {(['APA', 'MLA', 'Chicago', 'IEEE'] as const).map((st) => (
                <button key={st} type="button" onClick={() => setCitStyle(st)} className={`px-2.5 py-1 rounded border ${citStyle === st ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>{st}</button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Author" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={year} onChange={(e) => setYear(e.target.value)} placeholder="Year" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={cTitle} onChange={(e) => setCTitle(e.target.value)} placeholder="Title" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={pub} onChange={(e) => setPub(e.target.value)} placeholder="Publisher / Journal" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono flex flex-wrap items-center justify-between gap-2">
            <span>{citation}</span>
            <div className="flex gap-3 shrink-0">
              <button type="button" onClick={async () => { const it = {id: `bib_${Date.now()}`, kind: 'bib' as const, text: citation}; await dbPut('study', it); setBibList((p) => [...p, it]); }} className="text-emerald-600 font-semibold hover:underline">+ Add to Bibliography</button>
              <button type="button" onClick={() => downloadText(citation, 'citation.txt')} className="text-blue-600 hover:underline">Export 1</button>
            </div>
          </div>
          {bibList.length > 0 && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="flex justify-between items-center font-semibold">
                <span>Saved Bibliography ({bibList.length})</span>
                <button type="button" onClick={() => downloadText(bibList.map((b) => b.text).join('\n\n'), 'bibliography.txt')} className="text-blue-600 hover:underline">Export All (.txt)</button>
              </div>
              {bibList.map((b) => (
                <div key={b.id} className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono flex justify-between gap-2">
                  <span>{b.text}</span>
                  <button type="button" onClick={async () => { await dbDelete('study', b.id); setBibList((p) => p.filter((x) => x.id !== b.id)); }} className="text-rose-600 shrink-0">Del</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

export default function Suite16Education(props: ToolComponentProps) {
  const b8A = renderBatch08EduPartA(props);
  if (b8A) return b8A;
  const b8B = renderBatch08EduPartB(props);
  if (b8B) return b8B;
  const b5Edu = renderBatch05EducationTool(props);
  if (b5Edu) return b5Edu;
  switch (props.tool.componentKey) {
    case 's16-flashcards': return <FlashcardsTool {...props} />;
    case 's16-quiz': return <QuizMakerTool {...props} />;
    case 's16-planner': return <StudyPlannerTool {...props} />;
    case 's16-chemistry': return <ChemistrySuiteTool {...props} />;
    case 's16-physics': return <PhysicsFormulasTool {...props} />;
    case 's16-quizzes': return <SubjectQuizzesTool {...props} />;
    case 's16-academics': return <AcademicsTool {...props} />;
    default: return <FlashcardsTool {...props} />;
  }
}
