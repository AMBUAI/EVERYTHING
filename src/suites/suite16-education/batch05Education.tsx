import React, {useEffect, useMemo, useState} from 'react';
import {
  Atom, BookOpen, CheckCircle2, Copy, Download, Printer, RotateCw, Shuffle,
  Trash2, Volume2,
} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {useApp} from '../../storage/settingsContext';
import {DIMENSIONS} from '../suite01-conversion/unitTables';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {secureRandomId} from '../suite20-productivity/notesEngines';
import {calculateMolarMass, ELEMENTS, getElectronConfig} from './elements';
import {
  analyzeStudyPerformance, balanceChemicalEquation, BUILT_IN_SAMPLE_QUESTIONS,
  calcChemicalSolution, CODATA_2022_CONSTANTS, CODATA_2022_SOURCE, csprngShuffle,
  generateSciNotationExercise, generateUnitPracticeExercise, MATH_SYMBOLS_DATA,
  parseSciInput, sm2NextReview, solveMathWithSteps,
  type QuestionBankItem, type QuizAttemptRecord, type Sm2State, type StudySessionLog,
} from './educationEngines';

// =========================================================================
// #451 FLASHCARD CREATOR
// =========================================================================
interface B5FlashcardDeck {
  id: string;
  kind: 'b5_flashdeck';
  title: string;
  category: string;
  tags: string[];
  cards: Array<{id: string; front: string; back: string; mastered: boolean}>;
}

const FlashcardCreatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [decks, setDecks] = useState<B5FlashcardDeck[]>([]);
  const [activeId, setActiveId] = useState('');
  const [deckTitle, setDeckTitle] = useState('');
  const [deckCat, setDeckCat] = useState('General');
  const [deckTags, setDeckTags] = useState('');
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [studyOrder, setStudyOrder] = useState<number[]>([]);
  const [studying, setStudying] = useState(false);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    dbGetAll<B5FlashcardDeck>('study').then((all) => {
      const list = all.filter((x) => x.kind === 'b5_flashdeck');
      setDecks(list);
      if (list[0]) setActiveId(list[0].id);
    });
  }, []);

  const active = decks.find((d) => d.id === activeId);

  const startStudy = (shuffled: boolean) => {
    if (!active || active.cards.length === 0) return;
    const indices = active.cards.map((_, i) => i);
    setStudyOrder(shuffled ? csprngShuffle(indices) : indices);
    setIdx(0); setFlipped(false); setStudying(true);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input value={deckTitle} onChange={(e) => setDeckTitle(e.target.value)} placeholder="New deck title" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={deckCat} onChange={(e) => setDeckCat(e.target.value)} placeholder="Category" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={deckTags} onChange={(e) => setDeckTags(e.target.value)} placeholder="Tags" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={async () => { if (!deckTitle.trim()) return; const d: B5FlashcardDeck = {id: secureRandomId('fd'), kind: 'b5_flashdeck', title: deckTitle.trim(), category: deckCat.trim() || 'General', tags: deckTags.split(',').map((t) => t.trim()).filter(Boolean), cards: []}; await dbPut('study', d); setDecks((p) => [d, ...p]); setActiveId(d.id); setDeckTitle(''); showToast('Deck created', 'success'); }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Create Deck</button>
        </div>

        {decks.length > 0 && (
          <div className="flex flex-wrap gap-2 items-center">
            <select value={activeId} onChange={(e) => { setActiveId(e.target.value); setStudying(false); }} className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
              {decks.map((d) => <option key={d.id} value={d.id}>[{d.category}] {d.title} ({d.cards.filter((c) => c.mastered).length}/{d.cards.length})</option>)}
            </select>
            <button type="button" onClick={() => startStudy(false)} className="h-9 px-3 rounded-lg bg-emerald-600 text-white font-semibold">Study in Order</button>
            <button type="button" onClick={() => startStudy(true)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center gap-1"><Shuffle className="w-3.5 h-3.5" /> Shuffle Study</button>
          </div>
        )}

        {studying && active && studyOrder.length > 0 ? (
          <div className="p-6 rounded-2xl border-2 border-blue-400 bg-white dark:bg-slate-900 text-center space-y-4">
            <div className="text-slate-400">Card {idx + 1} / {studyOrder.length}</div>
            <div onClick={() => setFlipped((f) => !f)} className="min-h-[120px] flex items-center justify-center p-4 rounded-xl bg-slate-50 dark:bg-slate-950 text-base font-bold cursor-pointer">
              {flipped ? active.cards[studyOrder[idx]].back : active.cards[studyOrder[idx]].front}
            </div>
            <div className="flex justify-center gap-2">
              <button type="button" onClick={() => setFlipped((f) => !f)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1"><RotateCw className="w-3.5 h-3.5" /> Flip</button>
              <button type="button" onClick={async () => { const targetCard = active.cards[studyOrder[idx]]; const upd: B5FlashcardDeck = {...active, cards: active.cards.map((c) => (c.id === targetCard.id ? {...c, mastered: true} : c))}; await dbPut('study', upd); setDecks((p) => p.map((d) => (d.id === upd.id ? upd : d))); setIdx((i) => (i + 1) % studyOrder.length); setFlipped(false); }} className="px-3 py-1.5 rounded bg-emerald-600 text-white font-semibold">Mark Mastered &amp; Next</button>
              <button type="button" onClick={() => { setIdx((i) => (i + 1) % studyOrder.length); setFlipped(false); }} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Skip</button>
            </div>
          </div>
        ) : active && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input value={front} onChange={(e) => setFront(e.target.value)} placeholder="Card Front (Question / Term)" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input value={back} onChange={(e) => setBack(e.target.value)} placeholder="Card Back (Answer / Definition)" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <button type="button" onClick={async () => { if (!front.trim() || !back.trim()) return; const upd = {...active, cards: [...active.cards, {id: secureRandomId('fc'), front: front.trim(), back: back.trim(), mastered: false}]}; await dbPut('study', upd); setDecks((p) => p.map((d) => (d.id === upd.id ? upd : d))); setFront(''); setBack(''); }} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">+ Add Card</button>
            <div className="space-y-1.5">
              {active.cards.map((c) => (
                <div key={c.id} className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 flex justify-between items-center">
                  <span><strong>{c.front}</strong> → {c.back} {c.mastered && '✓'}</span>
                  <button type="button" onClick={async () => { const upd = {...active, cards: active.cards.filter((x) => x.id !== c.id)}; await dbPut('study', upd); setDecks((p) => p.map((d) => (d.id === upd.id ? upd : d))); }} className="text-rose-500">Del</button>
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
// #452 SPACED REPETITION TRAINER (Documented SM-2)
// =========================================================================
interface Sm2CardRec extends Sm2State { id: string; kind: 'b5_sm2_card'; deck: string; front: string; back: string; reviewsCount: number; }

const SpacedRepetitionTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [cards, setCards] = useState<Sm2CardRec[]>([]);
  const [deck, setDeck] = useState('Core Concepts');
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [minEase, setMinEase] = useState(1.3);
  const [easyBonus, setEasyBonus] = useState(1.3);
  const [showBack, setShowBack] = useState(false);

  useEffect(() => {
    dbGetAll<Sm2CardRec>('study').then((all) => setCards(all.filter((x) => x.kind === 'b5_sm2_card')));
  }, []);

  const now = Date.now();
  const dueCards = cards.filter((c) => c.nextReviewAt <= now).sort((a, b) => a.nextReviewAt - b.nextReviewAt);
  const current = dueCards[0];

  const rate = async (quality: 1 | 3 | 4 | 5) => {
    if (!current) return;
    const nextState = sm2NextReview(current, quality, Date.now(), {minEase, easyBonus});
    const upd: Sm2CardRec = {...current, ...nextState, reviewsCount: current.reviewsCount + 1};
    await dbPut('study', upd);
    setCards((p) => p.map((c) => (c.id === upd.id ? upd : c)));
    setShowBack(false);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Uses the documented SuperMemo SM-2 algorithm (Again=1, Hard=3, Good=4, Easy=5) with customizable ease floor and Easy bonus.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
          <input value={deck} onChange={(e) => setDeck(e.target.value)} placeholder="Deck" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={front} onChange={(e) => setFront(e.target.value)} placeholder="Front prompt" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={back} onChange={(e) => setBack(e.target.value)} placeholder="Back answer" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={async () => { if (!front.trim() || !back.trim()) return; const rec: Sm2CardRec = {id: secureRandomId('sm2'), kind: 'b5_sm2_card', deck, front: front.trim(), back: back.trim(), repetitions: 0, intervalDays: 0, easeFactor: 2.5, nextReviewAt: Date.now(), reviewsCount: 0}; await dbPut('study', rec); setCards((p) => [rec, ...p]); setFront(''); setBack(''); }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Add Card</button>
          <label className="sm:col-span-2 flex items-center gap-2">Min Ease Floor: <input type="number" step={0.1} min={1.1} max={2.0} value={minEase} onChange={(e) => setMinEase(Number(e.target.value))} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="sm:col-span-2 flex items-center gap-2">Easy Interval Bonus: <input type="number" step={0.1} min={1.0} max={2.0} value={easyBonus} onChange={(e) => setEasyBonus(Number(e.target.value))} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-center">
          <div className="text-slate-500">Due Now: <strong>{dueCards.length}</strong> / Total Cards: <strong>{cards.length}</strong></div>
          {!current ? (
            <div className="py-6 text-emerald-600 font-semibold">All cards reviewed for now! Add new cards above or wait until next scheduled date.</div>
          ) : (
            <>
              <div className="text-xs text-slate-400">Deck: {current.deck} · Ease: {current.easeFactor} · Reps: {current.repetitions}</div>
              <div className="text-base font-bold p-4 rounded-lg bg-slate-50 dark:bg-slate-950">{current.front}</div>
              {showBack ? (
                <>
                  <div className="p-4 rounded-lg bg-blue-50 dark:bg-blue-950/30 font-medium">{current.back}</div>
                  <div className="flex flex-wrap justify-center gap-2">
                    <button type="button" onClick={() => rate(1)} className="px-3 py-1.5 rounded bg-rose-600 text-white font-semibold">Again (1d)</button>
                    <button type="button" onClick={() => rate(3)} className="px-3 py-1.5 rounded bg-amber-600 text-white font-semibold">Hard</button>
                    <button type="button" onClick={() => rate(4)} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">Good</button>
                    <button type="button" onClick={() => rate(5)} className="px-3 py-1.5 rounded bg-emerald-600 text-white font-semibold">Easy</button>
                  </div>
                </>
              ) : (
                <button type="button" onClick={() => setShowBack(true)} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Show Answer</button>
              )}
            </>
          )}
        </div>

        {cards.length > 0 && (
          <div className="space-y-1">
            {cards.map((c) => (
              <div key={c.id} className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between">
                <span>{c.front} (Next: {new Date(c.nextReviewAt).toLocaleDateString()}, Ease {c.easeFactor}, Reviews {c.reviewsCount})</span>
                <button type="button" onClick={async () => { await dbDelete('study', c.id); setCards((p) => p.filter((x) => x.id !== c.id)); }} className="text-rose-500">Del</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #453 QUIZ CREATOR & #454 QUIZ PRACTICE ENGINE
// =========================================================================
interface B5QuizQuestion {
  id: string;
  qType: 'mcq' | 'tf' | 'short';
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  marks: number;
}
interface B5QuizSet { id: string; kind: 'b5_quiz'; title: string; subject: string; questions: B5QuizQuestion[]; }

const QuizCreatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [quizzes, setQuizzes] = useState<B5QuizSet[]>([]);
  const [title, setTitle] = useState('Physics Unit 1 Quiz');
  const [subject, setSubject] = useState('Physics');
  const [qType, setQType] = useState<B5QuizQuestion['qType']>('mcq');
  const [prompt, setPrompt] = useState('');
  const [opts, setOpts] = useState(['', '', '', '']);
  const [correct, setCorrect] = useState('');
  const [explanation, setExplanation] = useState('');
  const [marks, setMarks] = useState(1);
  const [draftQs, setDraftQs] = useState<B5QuizQuestion[]>([]);

  useEffect(() => {
    dbGetAll<B5QuizSet>('study').then((all) => setQuizzes(all.filter((x) => x.kind === 'b5_quiz')));
  }, []);

  const addQuestionToDraft = () => {
    if (!prompt.trim() || !correct.trim()) return;
    const finalOpts = qType === 'tf' ? ['True', 'False'] : qType === 'mcq' ? opts.filter(Boolean) : [];
    setDraftQs((p) => [...p, {id: secureRandomId('qq'), qType, prompt: prompt.trim(), options: finalOpts, correctAnswer: correct.trim(), explanation: explanation.trim(), marks}]);
    setPrompt(''); setOpts(['', '', '', '']); setCorrect(''); setExplanation('');
  };

  const saveQuiz = async () => {
    if (!title.trim() || draftQs.length === 0) { showToast('Add at least one question before saving', 'error'); return; }
    const rec: B5QuizSet = {id: secureRandomId('qz'), kind: 'b5_quiz', title: title.trim(), subject: subject.trim() || 'General', questions: draftQs};
    await dbPut('study', rec);
    setQuizzes((p) => [rec, ...p]);
    setDraftQs([]);
    showToast('Quiz saved locally (ready in Quiz Practice Engine #454)', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Quiz Title" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" />
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={saveQuiz} className="h-9 px-3 rounded bg-emerald-600 text-white font-semibold">Save Quiz ({draftQs.length} Qs)</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex flex-wrap gap-2">
            <select value={qType} onChange={(e) => { const t = e.target.value as B5QuizQuestion['qType']; setQType(t); if (t === 'tf') setCorrect('True'); }} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="mcq">Multiple Choice</option><option value="tf">True / False</option><option value="short">Short Answer</option>
            </select>
            <input value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Question text" className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <label className="flex items-center gap-1">Marks <input type="number" min={1} value={marks} onChange={(e) => setMarks(Number(e.target.value))} className="w-14 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          {qType === 'mcq' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {opts.map((o, idx) => <input key={idx} value={o} onChange={(e) => setOpts((p) => p.map((x, i) => (i === idx ? e.target.value : x)))} placeholder={`Option ${idx + 1}`} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />)}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input value={correct} onChange={(e) => setCorrect(e.target.value)} placeholder={qType === 'tf' ? 'True or False' : 'Exact Correct Answer'} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={explanation} onChange={(e) => setExplanation(e.target.value)} placeholder="Explanation (shown after grading)" className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <button type="button" onClick={addQuestionToDraft} className="px-4 py-1.5 rounded bg-blue-600 text-white font-semibold">+ Add Question to Preview</button>
        </div>

        {draftQs.map((q, i) => (
          <div key={q.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <strong>{i + 1}. [{q.qType.toUpperCase()} · {q.marks}pt]</strong> {q.prompt} — Ans: <span className="text-emerald-600 font-semibold">{q.correctAnswer}</span>
          </div>
        ))}

        {quizzes.length > 0 && (
          <div className="space-y-1.5">
            <div className="font-bold">Saved Quizzes ({quizzes.length})</div>
            {quizzes.map((qz) => (
              <div key={qz.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between">
                <span>[{qz.subject}] {qz.title} ({qz.questions.length} Qs)</span>
                <button type="button" onClick={async () => { await dbDelete('study', qz.id); setQuizzes((p) => p.filter((x) => x.id !== qz.id)); }} className="text-rose-500">Delete</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const QuizPracticeEngineTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [quizzes, setQuizzes] = useState<B5QuizSet[]>([]);
  const [activeId, setActiveId] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    dbGetAll<B5QuizSet>('study').then((all) => {
      const list = all.filter((x) => x.kind === 'b5_quiz');
      setQuizzes(list);
      if (list[0]) setActiveId(list[0].id);
    });
  }, []);

  const quiz = quizzes.find((q) => q.id === activeId);

  const submitQuiz = async () => {
    if (!quiz) return;
    let score = 0;
    let maxScore = 0;
    const missed: string[] = [];
    for (const q of quiz.questions) {
      maxScore += q.marks;
      if ((answers[q.id] || '').trim().toLowerCase() === q.correctAnswer.trim().toLowerCase()) score += q.marks;
      else missed.push(q.prompt.slice(0, 40));
    }
    const attempt: QuizAttemptRecord & {kind: 'b5_quiz_attempt'} = {
      id: secureRandomId('qa'), kind: 'b5_quiz_attempt', subject: quiz.subject,
      score, maxScore, missedTopics: missed, timestamp: Date.now(),
    };
    await dbPut('study', attempt);
    setSubmitted(true);
    showToast(`Scored ${score}/${maxScore}`, 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        {quizzes.length === 0 ? (
          <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center">
            No saved user quizzes yet. Create a quiz in <strong>Quiz Creator (#453)</strong> first.
          </div>
        ) : (
          <>
            <div className="flex gap-2 items-center">
              <select value={activeId} onChange={(e) => { setActiveId(e.target.value); setAnswers({}); setSubmitted(false); }} className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                {quizzes.map((q) => <option key={q.id} value={q.id}>[{q.subject}] {q.title} ({q.questions.length} Qs)</option>)}
              </select>
              <button type="button" onClick={() => { setAnswers({}); setSubmitted(false); }} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Retake</button>
            </div>
            {quiz && (
              <div className="space-y-3">
                {quiz.questions.map((q, idx) => {
                  const isCorrect = (answers[q.id] || '').trim().toLowerCase() === q.correctAnswer.trim().toLowerCase();
                  return (
                    <div key={q.id} className={`p-4 rounded-xl border bg-white dark:bg-slate-900 space-y-2 ${submitted ? (isCorrect ? 'border-emerald-400' : 'border-rose-400') : 'border-slate-200 dark:border-slate-800'}`}>
                      <div className="font-bold">{idx + 1}. {q.prompt} ({q.marks} pt)</div>
                      {q.qType === 'short' ? (
                        <input disabled={submitted} value={answers[q.id] || ''} onChange={(e) => setAnswers((p) => ({...p, [q.id]: e.target.value}))} placeholder="Your answer..." className="w-full h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {q.options.map((opt) => (
                            <label key={opt} className="flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 cursor-pointer">
                              <input disabled={submitted} type="radio" name={q.id} checked={answers[q.id] === opt} onChange={() => setAnswers((p) => ({...p, [q.id]: opt}))} />
                              <span>{opt}</span>
                            </label>
                          ))}
                        </div>
                      )}
                      {submitted && (
                        <div className="text-[11px] pt-1">
                          <span className={isCorrect ? 'text-emerald-600 font-semibold' : 'text-rose-600 font-semibold'}>
                            {isCorrect ? 'Correct!' : `Incorrect — Correct answer: ${q.correctAnswer}`}
                          </span>
                          {q.explanation && <div className="text-slate-500">Explanation: {q.explanation}</div>}
                        </div>
                      )}
                    </div>
                  );
                })}
                {!submitted && <button type="button" onClick={submitQuiz} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Grade &amp; Save Attempt</button>}
              </div>
            )}
          </>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #455 MULTIPLE CHOICE TEST GENERATOR & #456 QUESTION BANK MANAGER
// =========================================================================
interface StoredQuestion extends QuestionBankItem { kind: 'b5_question_bank'; }

const McqTestGeneratorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [userQuestions, setUserQuestions] = useState<StoredQuestion[]>([]);
  const [includeSampleBank, setIncludeSampleBank] = useState(true);
  const [count, setCount] = useState(4);
  const [diffFilter, setDiffFilter] = useState<'all' | 'easy' | 'medium' | 'hard'>('all');
  const [minutesLimit, setMinutesLimit] = useState(5);
  const [testQs, setTestQs] = useState<QuestionBankItem[]>([]);
  const [picks, setPicks] = useState<Record<string, number>>({});
  const [graded, setGraded] = useState(false);
  const [secsLeft, setSecsLeft] = useState(0);

  useEffect(() => {
    dbGetAll<StoredQuestion>('study').then((all) => setUserQuestions(all.filter((x) => x.kind === 'b5_question_bank')));
  }, []);

  useEffect(() => {
    if (testQs.length === 0 || graded || secsLeft <= 0) return;
    const t = setTimeout(() => setSecsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [testQs.length, graded, secsLeft]);

  const pool = [
    ...userQuestions,
    ...(includeSampleBank ? BUILT_IN_SAMPLE_QUESTIONS : []),
  ].filter((q) => diffFilter === 'all' || q.difficulty === diffFilter);

  const generateTest = () => {
    const picked = csprngShuffle(pool).slice(0, count);
    setTestQs(picked); setPicks({}); setGraded(false); setSecsLeft(minutesLimit * 60);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Draws questions strictly from your saved Question Bank (#456) and/or the explicitly labeled Built-in Sample Bank — never invents facts.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center">
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={includeSampleBank} onChange={(e) => setIncludeSampleBank(e.target.checked)} /> Include Built-in Sample Bank ({BUILT_IN_SAMPLE_QUESTIONS.length})</label>
          <label>Count: <input type="number" min={1} max={50} value={count} onChange={(e) => setCount(Number(e.target.value))} className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <select value={diffFilter} onChange={(e) => setDiffFilter(e.target.value as 'all' | 'easy' | 'medium' | 'hard')} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="all">All Difficulties</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
          </select>
          <label>Timer (min): <input type="number" min={1} max={120} value={minutesLimit} onChange={(e) => setMinutesLimit(Number(e.target.value))} className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <button type="button" disabled={pool.length === 0} onClick={generateTest} className="h-8 px-4 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-40">Generate Test ({pool.length} available)</button>
        </div>

        {testQs.length > 0 && (
          <div className="space-y-3">
            <div className="flex justify-between font-bold font-mono">
              <span>Questions: {testQs.length}</span>
              <span className={secsLeft < 30 ? 'text-rose-600' : ''}>Time Left: {Math.floor(secsLeft / 60)}:{String(secsLeft % 60).padStart(2, '0')}</span>
            </div>
            {testQs.map((q, i) => (
              <div key={q.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
                <div className="font-bold">{i + 1}. {q.question} {q.isBuiltInSample && <span className="text-[10px] text-slate-400">[Built-in Sample]</span>}</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {q.options.map((o, oi) => (
                    <label key={oi} className={`flex items-center gap-2 p-2 rounded border cursor-pointer ${graded && oi === q.correctIndex ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30' : 'border-slate-200 dark:border-slate-800'}`}>
                      <input disabled={graded} type="radio" name={q.id} checked={picks[q.id] === oi} onChange={() => setPicks((p) => ({...p, [q.id]: oi}))} />
                      <span>{o}</span>
                    </label>
                  ))}
                </div>
                {graded && <div className="text-slate-500">{q.explanation}</div>}
              </div>
            ))}
            {!graded ? (
              <button type="button" onClick={() => setGraded(true)} className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold">Finish &amp; Grade</button>
            ) : (
              <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30 font-bold">
                Score: {testQs.filter((q) => picks[q.id] === q.correctIndex).length} / {testQs.length}
              </div>
            )}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const QuestionBankManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [items, setItems] = useState<StoredQuestion[]>([]);
  const [category, setCategory] = useState('Science');
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [question, setQuestion] = useState('');
  const [opts, setOpts] = useState<[string, string, string, string]>(['', '', '', '']);
  const [correctIndex, setCorrectIndex] = useState<0 | 1 | 2 | 3>(0);
  const [explanation, setExplanation] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    dbGetAll<StoredQuestion>('study').then((all) => setItems(all.filter((x) => x.kind === 'b5_question_bank')));
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as 'easy' | 'medium' | 'hard')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select>
            <select value={correctIndex} onChange={(e) => setCorrectIndex(Number(e.target.value) as 0 | 1 | 2 | 3)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value={0}>Correct: Option A</option><option value={1}>Correct: Option B</option><option value={2}>Correct: Option C</option><option value={3}>Correct: Option D</option></select>
          </div>
          <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Question stem..." className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {opts.map((o, i) => <input key={i} value={o} onChange={(e) => { const next = [...opts] as [string, string, string, string]; next[i] = e.target.value; setOpts(next); }} placeholder={`Option ${String.fromCharCode(65 + i)}`} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />)}
          </div>
          <div className="flex gap-2">
            <input value={explanation} onChange={(e) => setExplanation(e.target.value)} placeholder="Explanation" className="flex-1 h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => { if (!question.trim() || opts.some((o) => !o.trim())) { showToast('Fill question and all 4 options', 'error'); return; } const rec: StoredQuestion = {id: secureRandomId('qb'), kind: 'b5_question_bank', category, difficulty, question: question.trim(), options: opts, correctIndex, explanation}; await dbPut('study', rec); setItems((p) => [rec, ...p]); setQuestion(''); setOpts(['', '', '', '']); setExplanation(''); }} className="h-8 px-4 rounded bg-blue-600 text-white font-semibold">+ Add to Bank</button>
          </div>
        </div>
        <div className="flex gap-2 items-center">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search question bank..." className="flex-1 h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <button type="button" onClick={() => downloadText(JSON.stringify(items, null, 2), 'question-bank.json', 'application/json')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export JSON</button>
        </div>
        {items.filter((x) => !search || x.question.toLowerCase().includes(search.toLowerCase()) || x.category.toLowerCase().includes(search.toLowerCase())).map((q) => (
          <div key={q.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-start gap-2">
            <div><div className="font-bold">[{q.category} · {q.difficulty}] {q.question}</div><div className="text-emerald-600">Answer: {q.options[q.correctIndex]}</div></div>
            <button type="button" onClick={async () => { await dbDelete('study', q.id); setItems((p) => p.filter((x) => x.id !== q.id)); }} className="text-rose-500">Del</button>
          </div>
        ))}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #457 STUDY SESSION TRACKER & #458 STUDY TIMETABLE & #459 EXAM COUNTDOWN
// =========================================================================
interface StudySessionRec extends StudySessionLog { kind: 'b5_study_session'; topic: string; method: string; notes: string; }

const StudySessionTrackerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sessions, setSessions] = useState<StudySessionRec[]>([]);
  const [subject, setSubject] = useState('Mathematics');
  const [topic, setTopic] = useState('Linear Algebra');
  const [mins, setMins] = useState(45);
  const [method, setMethod] = useState('Active Recall');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<StudySessionRec>('study').then((all) => setSessions(all.filter((x) => x.kind === 'b5_study_session').sort((a, b) => b.timestamp - a.timestamp)));
  }, []);

  const totalMins = sessions.reduce((s, x) => s + x.durationMinutes, 0);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Topic" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="number" min={5} value={mins} onChange={(e) => setMins(Number(e.target.value))} placeholder="Minutes" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={method} onChange={(e) => setMethod(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Active Recall</option><option>Practice Problems</option><option>Reading</option><option>Pomodoro</option></select>
          <button type="button" onClick={async () => { const rec: StudySessionRec = {id: secureRandomId('ss'), kind: 'b5_study_session', subject, topic, durationMinutes: mins, method, notes, timestamp: Date.now()}; await dbPut('study', rec); setSessions((p) => [rec, ...p]); setNotes(''); }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Log Session</button>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Session notes (optional)" className="sm:col-span-5 h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>
        <div className="font-bold">Total Logged Study Time: {(totalMins / 60).toFixed(1)} hours ({totalMins} mins)</div>
        {sessions.map((s) => (
          <div key={s.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between">
            <span><strong>[{s.subject}]</strong> {s.topic} · {s.durationMinutes}m ({s.method}) · {new Date(s.timestamp).toLocaleDateString()}</span>
            <button type="button" onClick={async () => { await dbDelete('study', s.id); setSessions((p) => p.filter((x) => x.id !== s.id)); }} className="text-rose-500">Del</button>
          </div>
        ))}
      </div>
    </ToolShell>
  );
};

interface TimetableBlock { id: string; day: string; slot: string; subject: string; isBreak: boolean; }
const StudyTimetableTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [blocks, setBlocks] = useState<TimetableBlock[]>([
    {id: 'tt1', day: 'Mon', slot: '09:00–10:30', subject: 'Calculus II', isBreak: false},
    {id: 'tt2', day: 'Mon', slot: '10:30–10:45', subject: 'Rest Break', isBreak: true},
  ]);
  const [day, setDay] = useState('Mon');
  const [slot, setSlot] = useState('14:00–15:30');
  const [subject, setSubject] = useState('');
  const [isBreak, setIsBreak] = useState(false);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center">
          <select value={day} onChange={(e) => setDay(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <option key={d}>{d}</option>)}</select>
          <input value={slot} onChange={(e) => setSlot(e.target.value)} placeholder="Time slot" className="w-32 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject / Break label" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <label className="flex items-center gap-1"><input type="checkbox" checked={isBreak} onChange={(e) => setIsBreak(e.target.checked)} /> Break</label>
          <button type="button" onClick={() => { if (!subject.trim()) return; setBlocks((p) => [...p, {id: secureRandomId('tt'), day, slot, subject: subject.trim(), isBreak}]); setSubject(''); }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Slot</button>
          <button type="button" onClick={() => window.print()} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1"><Printer className="w-3.5 h-3.5" /> Print</button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
            <div key={d} className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5">
              <div className="font-bold text-center">{d}</div>
              {blocks.filter((b) => b.day === d).map((b) => (
                <div key={b.id} className={`p-1.5 rounded text-[11px] flex justify-between ${b.isBreak ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-700' : 'bg-blue-50 dark:bg-blue-950/30'}`}>
                  <span><strong>{b.slot}</strong> {b.subject}</span>
                  <button type="button" onClick={() => setBlocks((p) => p.filter((x) => x.id !== b.id))} className="text-rose-500">×</button>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

interface ExamRec { id: string; kind: 'b5_exam'; subject: string; examDateYmd: string; studyPlan: string; }
const ExamCountdownTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [exams, setExams] = useState<ExamRec[]>([]);
  const [subject, setSubject] = useState('');
  const [examDateYmd, setExamDateYmd] = useState(new Date().toISOString().slice(0, 10));
  const [studyPlan, setStudyPlan] = useState('');
  const todayYmd = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    dbGetAll<ExamRec>('study').then((all) => setExams(all.filter((x) => x.kind === 'b5_exam')));
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Exam subject" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={examDateYmd} onChange={(e) => setExamDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={studyPlan} onChange={(e) => setStudyPlan(e.target.value)} placeholder="Key syllabus topics" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={async () => { if (!subject.trim()) return; const rec: ExamRec = {id: secureRandomId('ex'), kind: 'b5_exam', subject: subject.trim(), examDateYmd, studyPlan}; await dbPut('study', rec); setExams((p) => [...p, rec]); setSubject(''); setStudyPlan(''); }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Add Exam</button>
        </div>
        {exams.sort((a, b) => a.examDateYmd.localeCompare(b.examDateYmd)).map((ex) => {
          const days = Math.round((Date.parse(`${ex.examDateYmd}T00:00:00Z`) - Date.parse(`${todayYmd}T00:00:00Z`)) / 86400000);
          return (
            <div key={ex.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-center">
              <div><div className="font-bold text-sm">{ex.subject} — {ex.examDateYmd}</div><div className="text-slate-500">Topics: {ex.studyPlan || 'None listed'}</div></div>
              <div className="flex items-center gap-3"><span className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-bold font-mono">{days >= 0 ? `${days} days left` : 'Completed'}</span><button type="button" onClick={async () => { await dbDelete('study', ex.id); setExams((p) => p.filter((x) => x.id !== ex.id)); }} className="text-rose-500">Del</button></div>
            </div>
          );
        })}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #460 SYLLABUS TRACKER & #461 REVISION PLANNER
// =========================================================================
interface SyllabusTopic { id: string; kind: 'b5_syllabus'; subject: string; unit: string; chapter: string; topic: string; difficulty: string; done: boolean; revised: boolean; }

const SyllabusTrackerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [topics, setTopics] = useState<SyllabusTopic[]>([]);
  const [form, setForm] = useState({subject: 'Physics', unit: 'Unit 1', chapter: 'Mechanics', topic: '', difficulty: 'Medium'});

  useEffect(() => {
    dbGetAll<SyllabusTopic>('study').then((all) => setTopics(all.filter((x) => x.kind === 'b5_syllabus')));
  }, []);

  const doneCount = topics.filter((t) => t.done).length;
  const pct = topics.length > 0 ? Math.round((doneCount / topics.length) * 100) : 0;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-6 gap-2">
          <input value={form.subject} onChange={(e) => setForm({...form, subject: e.target.value})} placeholder="Subject" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={form.unit} onChange={(e) => setForm({...form, unit: e.target.value})} placeholder="Unit" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={form.chapter} onChange={(e) => setForm({...form, chapter: e.target.value})} placeholder="Chapter" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={form.topic} onChange={(e) => setForm({...form, topic: e.target.value})} placeholder="Topic" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={form.difficulty} onChange={(e) => setForm({...form, difficulty: e.target.value})} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Easy</option><option>Medium</option><option>Hard</option></select>
          <button type="button" onClick={async () => { if (!form.topic.trim()) return; const rec: SyllabusTopic = {id: secureRandomId('syl'), kind: 'b5_syllabus', ...form, done: false, revised: false}; await dbPut('study', rec); setTopics((p) => [...p, rec]); setForm({...form, topic: ''}); }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Add Topic</button>
        </div>
        <div className="font-bold">Overall Syllabus Progress: {doneCount}/{topics.length} ({pct}%)</div>
        {topics.map((t) => (
          <div key={t.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap justify-between items-center gap-2">
            <span><strong>{t.subject}</strong> → {t.unit} → {t.chapter} → {t.topic} ({t.difficulty})</span>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={t.done} onChange={async () => { const upd = {...t, done: !t.done}; await dbPut('study', upd); setTopics((p) => p.map((x) => (x.id === upd.id ? upd : x))); }} /> Completed</label>
              <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={t.revised} onChange={async () => { const upd = {...t, revised: !t.revised}; await dbPut('study', upd); setTopics((p) => p.map((x) => (x.id === upd.id ? upd : x))); }} /> Revised</label>
              <button type="button" onClick={async () => { await dbDelete('study', t.id); setTopics((p) => p.filter((x) => x.id !== t.id)); }} className="text-rose-500">Del</button>
            </div>
          </div>
        ))}
      </div>
    </ToolShell>
  );
};

interface RevisionItem { id: string; kind: 'b5_revision'; topic: string; nextYmd: string; intervalDays: number; cyclesCompleted: number; }
const RevisionPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<RevisionItem[]>([]);
  const [topic, setTopic] = useState('');
  const [nextYmd, setNextYmd] = useState(new Date().toISOString().slice(0, 10));
  const [intervalDays, setIntervalDays] = useState(3);
  const todayYmd = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    dbGetAll<RevisionItem>('study').then((all) => setItems(all.filter((x) => x.kind === 'b5_revision')));
  }, []);

  const advanceCycle = async (it: RevisionItem) => {
    const dt = new Date(Date.parse(`${todayYmd}T00:00:00Z`) + it.intervalDays * 86400000);
    const upd: RevisionItem = {...it, nextYmd: dt.toISOString().slice(0, 10), cyclesCompleted: it.cyclesCompleted + 1};
    await dbPut('study', upd);
    setItems((p) => p.map((x) => (x.id === upd.id ? upd : x)));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Topic to revise" className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <input type="date" value={nextYmd} onChange={(e) => setNextYmd(e.target.value)} className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <label className="flex items-center gap-1">Every <input type="number" min={1} value={intervalDays} onChange={(e) => setIntervalDays(Number(e.target.value))} className="w-14 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" /> d</label>
          <button type="button" onClick={async () => { if (!topic.trim()) return; const rec: RevisionItem = {id: secureRandomId('rev'), kind: 'b5_revision', topic: topic.trim(), nextYmd, intervalDays, cyclesCompleted: 0}; await dbPut('study', rec); setItems((p) => [...p, rec]); setTopic(''); }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">+ Add</button>
        </div>
        {items.map((it) => {
          const overdue = it.nextYmd < todayYmd;
          return (
            <div key={it.id} className={`p-3 rounded-xl border flex justify-between items-center ${overdue ? 'border-rose-400 bg-rose-50/50 dark:bg-rose-950/30' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'}`}>
              <div><div className="font-bold">{it.topic}</div><div className="text-slate-400">Next: {it.nextYmd} {overdue ? '(OVERDUE)' : ''} · Interval {it.intervalDays}d · Cycles: {it.cyclesCompleted}</div></div>
              <div className="flex gap-2">
                <button type="button" onClick={() => advanceCycle(it)} className="px-3 py-1 rounded bg-emerald-600 text-white font-semibold flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Complete Revision</button>
                <button type="button" onClick={async () => { await dbDelete('study', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-500">Del</button>
              </div>
            </div>
          );
        })}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #462 FORMULA BOOK
// =========================================================================
interface FormulaRec { id: string; kind: 'b5_formula'; subject: string; topic: string; name: string; expr: string; variables: string; example: string; }

const MathNotationDisplay: React.FC<{expr: string}> = ({expr}) => {
  const formatted = expr
    .replace(/\^2/g, '²')
    .replace(/\^3/g, '³')
    .replace(/\^([0-9])/g, (_, d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)] || `^${d}`)
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1) / ($2)');
  return <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono text-sm font-semibold">{formatted}</div>;
};

const FormulaBookTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [formulas, setFormulas] = useState<FormulaRec[]>([]);
  const [form, setForm] = useState({subject: 'Physics', topic: 'Kinematics', name: 'Kinetic Energy', expr: 'KE = \\frac{1}{2} m v^2', variables: 'm = mass (kg), v = velocity (m/s)', example: 'm=2 kg, v=3 m/s → KE = 9 J'});

  useEffect(() => {
    dbGetAll<FormulaRec>('study').then((all) => setFormulas(all.filter((x) => x.kind === 'b5_formula')));
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input value={form.subject} onChange={(e) => setForm({...form, subject: e.target.value})} placeholder="Subject" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={form.topic} onChange={(e) => setForm({...form, topic: e.target.value})} placeholder="Topic" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} placeholder="Formula Name" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={form.expr} onChange={(e) => setForm({...form, expr: e.target.value})} placeholder="Expression (supports ^2, \frac{a}{b})" className="sm:col-span-3 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={form.variables} onChange={(e) => setForm({...form, variables: e.target.value})} placeholder="Variables & units" className="sm:col-span-2 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={async () => { const rec: FormulaRec = {id: secureRandomId('fm'), kind: 'b5_formula', ...form}; await dbPut('study', rec); setFormulas((p) => [rec, ...p]); }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Save Formula</button>
          <input value={form.example} onChange={(e) => setForm({...form, example: e.target.value})} placeholder="Worked example" className="sm:col-span-3 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>
        {formulas.map((f) => (
          <div key={f.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5">
            <div className="flex justify-between font-bold"><span>[{f.subject} · {f.topic}] {f.name}</span><button type="button" onClick={async () => { await dbDelete('study', f.id); setFormulas((p) => p.filter((x) => x.id !== f.id)); }} className="text-rose-500">Del</button></div>
            <MathNotationDisplay expr={f.expr} />
            <div className="text-slate-500">Variables: {f.variables}</div>
            {f.example && <div className="text-emerald-700 dark:text-emerald-400">Example: {f.example}</div>}
          </div>
        ))}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #463 PERIODIC TABLE EXPLORER (118 elements + electron config)
// =========================================================================
const PeriodicTableExplorerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [selectedZ, setSelectedZ] = useState(6);

  const cats = ['All', ...Array.from(new Set(ELEMENTS.map((e) => e[4])))];
  const selected = ELEMENTS.find((e) => e[0] === selectedZ) || ELEMENTS[0];
  const matches = (el: typeof ELEMENTS[number]) => {
    if (catFilter !== 'All' && el[4] !== catFilter) return false;
    const q = search.trim().toLowerCase();
    return !q || el[2].toLowerCase().includes(q) || el[1].toLowerCase() === q || String(el[0]) === q;
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Offline IUPAC 118-element periodic table with atomic numbers, standard atomic weights, groups, periods, categories, and ground-state electron configurations.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name, symbol, or atomic #..." className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">{cats.map((c) => <option key={c}>{c}</option>)}</select>
        </div>

        <div className="p-4 rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/30 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div><div className="text-2xl font-bold">{selected[1]} ({selected[0]})</div><div className="font-semibold">{selected[2]}</div></div>
          <div><div className="text-slate-500">Atomic Mass (IUPAC)</div><div className="font-mono font-bold">{selected[3]} u</div></div>
          <div><div className="text-slate-500">Group / Period / Category</div><div className="font-semibold">G{selected[5]} · P{selected[6]} · {selected[4]}</div></div>
          <div><div className="text-slate-500">Electron Configuration</div><div className="font-mono font-bold">{getElectronConfig(selected[0])}</div></div>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-9 lg:grid-cols-12 gap-1.5">
          {ELEMENTS.filter(matches).map((el) => (
            <button key={el[0]} type="button" onClick={() => setSelectedZ(el[0])} className={`p-2 rounded-lg border text-left transition-colors ${selectedZ === el[0] ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-400'}`}>
              <div className="text-[10px] font-mono opacity-75">{el[0]}</div>
              <div className="text-sm font-bold">{el[1]}</div>
              <div className="text-[10px] truncate">{el[2]}</div>
            </button>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #464 MATH SYMBOL REFERENCE & #465 PHYSICS CONSTANTS LIBRARY (CODATA 2022)
// =========================================================================
const MathSymbolReferenceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [search, setSearch] = useState('');
  const filtered = MATH_SYMBOLS_DATA.filter((s) => !search.trim() || s.name.toLowerCase().includes(search.toLowerCase()) || s.category.toLowerCase().includes(search.toLowerCase()) || s.symbol.includes(search));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-3 text-xs">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search symbol, name, or LaTeX..." className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {filtered.map((s) => (
            <div key={s.name} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-start gap-2">
              <div className="space-y-0.5">
                <div className="font-bold text-sm"><span className="text-lg font-mono mr-2 text-blue-600">{s.symbol}</span>{s.name}</div>
                <div className="text-slate-500">{s.meaning} · Example: <code className="font-mono">{s.example}</code></div>
                <div className="font-mono text-[11px] text-slate-400">LaTeX: {s.latex}</div>
              </div>
              <button type="button" onClick={async () => { await navigator.clipboard.writeText(s.symbol); showToast(`Copied ${s.symbol}`, 'success'); }} className="p-1.5 rounded border border-slate-200 dark:border-slate-700"><Copy className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

const PhysicsConstantsLibraryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [search, setSearch] = useState('');
  const filtered = CODATA_2022_CONSTANTS.filter((c) => !search.trim() || c.name.toLowerCase().includes(search.toLowerCase()) || c.symbol.toLowerCase().includes(search.toLowerCase()));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation={`Authoritative source: ${CODATA_2022_SOURCE}.`}>
      <div className="space-y-3 text-xs">
        <div className="p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-200 font-medium">Reference Dataset: {CODATA_2022_SOURCE}</div>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search constant name or symbol..." className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
        <div className="space-y-2">
          {filtered.map((c) => (
            <div key={c.name} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className="font-bold text-sm">{c.name} (<span className="font-mono text-blue-600">{c.symbol}</span>)</div>
                <div className="text-slate-500">{c.description}</div>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold">{c.value} {c.unit} {c.exact ? '(exact)' : ''}</span>
                <button type="button" onClick={async () => { await navigator.clipboard.writeText(`${c.value} ${c.unit}`); showToast('Copied value', 'success'); }} className="p-1.5 rounded border border-slate-200 dark:border-slate-700"><Copy className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #466 CHEMISTRY REACTION BALANCER & #467 MOLAR MASS & #468 SOLUTION CALC
// =========================================================================
const ChemistryBalancerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [eq, setEq] = useState('Fe + O2 -> Fe2O3');
  const result = useMemo(() => balanceChemicalEquation(eq), [eq]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Deterministic exact rational Gaussian elimination solver verifying conservation of every element.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <input value={eq} onChange={(e) => setEq(e.target.value)} placeholder="e.g. C3H8 + O2 -> CO2 + H2O" className="flex-1 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm" />
          {['H2 + O2 -> H2O', 'C3H8 + O2 -> CO2 + H2O', 'Al + Fe2O3 -> Al2O3 + Fe'].map((ex) => (
            <button key={ex} type="button" onClick={() => setEq(ex)} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-mono">{ex}</button>
          ))}
        </div>
        {result.ok ? (
          <div className="p-4 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 space-y-2">
            <div className="text-base font-bold font-mono flex items-center gap-2"><Atom className="w-4 h-4 text-emerald-600" /> {result.balancedEquation}</div>
            <div className="flex flex-wrap gap-2">
              {result.elementCheck.map((ec) => <span key={ec.element} className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono">{ec.element}: {ec.leftCount} = {ec.rightCount} ✓</span>)}
            </div>
          </div>
        ) : (
          <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-200">{result.error}</div>
        )}
      </div>
    </ToolShell>
  );
};

const MolarMassCalcTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [formula, setFormula] = useState('Ca(OH)2');
  const parsed = useMemo(() => {
    try {
      return {ok: true as const, data: calculateMolarMass(formula.trim())};
    } catch (err) {
      return {ok: false as const, error: err instanceof Error ? err.message : 'Invalid chemical formula'};
    }
  }, [formula]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Computed from the local IUPAC atomic weights table supporting subscripts and nested parentheses.">
      <div className="space-y-4 text-xs">
        <input value={formula} onChange={(e) => setFormula(e.target.value)} placeholder="e.g. Na2CO3, H2SO4, Ca(OH)2" className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm" />
        {parsed.ok ? (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <div className="text-lg font-bold font-mono">{parsed.data.total.toFixed(4)} g/mol</div>
            <div className="space-y-1">
              {parsed.data.breakdown.map((b) => (
                <div key={b.symbol} className="flex justify-between font-mono p-1.5 rounded bg-slate-50 dark:bg-slate-950">
                  <span>{b.symbol} × {b.count}</span>
                  <span>{b.mass.toFixed(4)} g/mol ({((b.mass / parsed.data.total) * 100).toFixed(2)}%)</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{parsed.error}</div>
        )}
      </div>
    </ToolShell>
  );
};

const ChemicalSolutionCalcTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<'molarity_from_moles' | 'molarity_from_mass' | 'mass_needed' | 'mass_conc'>('molarity_from_mass');
  const [moles, setMoles] = useState('0.5');
  const [mass, setMass] = useState('5.844');
  const [mm, setMm] = useState('58.44');
  const [vol, setVol] = useState('0.5');
  const [targetM, setTargetM] = useState('1.0');

  const res = useMemo(() => calcChemicalSolution({
    mode, moles: Number(moles), massGrams: Number(mass), molarMassGPerMol: Number(mm), volumeLiters: Number(vol), targetMolarity: Number(targetM),
  }), [mode, moles, mass, mm, vol, targetM]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
          <option value="molarity_from_mass">Molarity from Solute Mass &amp; Molar Mass</option>
          <option value="molarity_from_moles">Molarity from Moles &amp; Volume</option>
          <option value="mass_needed">Solute Mass Needed for Target Molarity</option>
          <option value="mass_conc">Mass Concentration (g/L)</option>
        </select>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {mode === 'molarity_from_moles' && <label>Moles (mol) <input value={moles} onChange={(e) => setMoles(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>}
          {(mode === 'molarity_from_mass' || mode === 'mass_conc') && <label>Mass (g) <input value={mass} onChange={(e) => setMass(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>}
          {(mode === 'molarity_from_mass' || mode === 'mass_needed') && <label>Molar Mass (g/mol) <input value={mm} onChange={(e) => setMm(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>}
          {mode === 'mass_needed' && <label>Target Molarity (M) <input value={targetM} onChange={(e) => setTargetM(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>}
          <label>Volume (L) <input value={vol} onChange={(e) => setVol(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5">
            <div className="text-lg font-bold font-mono">{res.resultLabel}: {res.value.toFixed(6)} {res.unit}</div>
            <div className="font-mono text-slate-500">Formula: {res.formula}</div>
            {res.steps.map((s, i) => <div key={i} className="font-mono text-slate-600 dark:text-slate-300">{s}</div>)}
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #469 PERIODIC REVISION TEST
// =========================================================================
const PeriodicRevisionTestTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [bank, setBank] = useState<StoredQuestion[]>([]);
  const [topicFilter, setTopicFilter] = useState('All');
  const [count, setCount] = useState(5);
  const [testItems, setTestItems] = useState<StoredQuestion[]>([]);
  const [picks, setPicks] = useState<Record<string, number>>({});
  const [graded, setGraded] = useState(false);

  useEffect(() => {
    dbGetAll<StoredQuestion>('study').then((all) => setBank(all.filter((x) => x.kind === 'b5_question_bank')));
  }, []);

  const categories = ['All', ...Array.from(new Set(bank.map((q) => q.category)))];
  const filtered = bank.filter((q) => topicFilter === 'All' || q.category === topicFilter);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Assembles revision tests exclusively from your saved Question Bank (#456) material.">
      <div className="space-y-4 text-xs">
        {bank.length === 0 ? (
          <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center">No saved Question Bank items yet. Add questions in <strong>Question Bank Manager (#456)</strong> first.</div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2 items-center">
              <select value={topicFilter} onChange={(e) => setTopicFilter(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">{categories.map((c) => <option key={c}>{c}</option>)}</select>
              <input type="number" min={1} max={50} value={count} onChange={(e) => setCount(Number(e.target.value))} className="w-16 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
              <button type="button" onClick={() => { setTestItems(csprngShuffle(filtered).slice(0, count)); setPicks({}); setGraded(false); }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Start Revision Test ({filtered.length} Qs)</button>
            </div>
            {testItems.map((q, i) => (
              <div key={q.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
                <div className="font-bold">{i + 1}. {q.question}</div>
                {q.options.map((o, oi) => (
                  <label key={oi} className="flex items-center gap-2 cursor-pointer">
                    <input disabled={graded} type="radio" name={q.id} checked={picks[q.id] === oi} onChange={() => setPicks((p) => ({...p, [q.id]: oi}))} />
                    <span className={graded && oi === q.correctIndex ? 'text-emerald-600 font-bold' : ''}>{o}</span>
                  </label>
                ))}
              </div>
            ))}
            {testItems.length > 0 && !graded && <button type="button" onClick={() => setGraded(true)} className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold">Submit Revision Test</button>}
            {graded && <div className="font-bold">Score: {testItems.filter((q) => picks[q.id] === q.correctIndex).length} / {testItems.length}</div>}
          </>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #470 VOCABULARY BUILDER & #471 SPELLING PRACTICE
// =========================================================================
interface VocabRec { id: string; kind: 'b5_vocab'; word: string; meaning: string; example: string; pronunciation: string; language: string; tags: string[]; }

const VocabularyBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [words, setWords] = useState<VocabRec[]>([]);
  const [form, setForm] = useState({word: '', meaning: '', example: '', pronunciation: '', language: 'English', tags: ''});

  useEffect(() => {
    dbGetAll<VocabRec>('study').then((all) => setWords(all.filter((x) => x.kind === 'b5_vocab')));
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input value={form.word} onChange={(e) => setForm({...form, word: e.target.value})} placeholder="Word" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" />
          <input value={form.meaning} onChange={(e) => setForm({...form, meaning: e.target.value})} placeholder="Meaning / Definition" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={form.pronunciation} onChange={(e) => setForm({...form, pronunciation: e.target.value})} placeholder="Pronunciation note" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={form.example} onChange={(e) => setForm({...form, example: e.target.value})} placeholder="Example sentence" className="sm:col-span-2 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={async () => { if (!form.word.trim()) return; const rec: VocabRec = {id: secureRandomId('voc'), kind: 'b5_vocab', word: form.word.trim(), meaning: form.meaning.trim(), example: form.example.trim(), pronunciation: form.pronunciation.trim(), language: form.language, tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean)}; await dbPut('study', rec); setWords((p) => [rec, ...p]); setForm({...form, word: '', meaning: '', example: '', pronunciation: ''}); }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Add Word</button>
        </div>
        <div className="flex justify-end"><button type="button" onClick={() => downloadText(JSON.stringify(words, null, 2), 'vocabulary-list.json', 'application/json')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export JSON</button></div>
        {words.map((w) => (
          <div key={w.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between">
            <div><div className="font-bold text-sm">{w.word} {w.pronunciation ? <span className="text-slate-400 font-normal">({w.pronunciation})</span> : ''}</div><div>{w.meaning}</div>{w.example && <div className="italic text-slate-500">"{w.example}"</div>}</div>
            <button type="button" onClick={async () => { await dbDelete('study', w.id); setWords((p) => p.filter((x) => x.id !== w.id)); }} className="text-rose-500">Del</button>
          </div>
        ))}
      </div>
    </ToolShell>
  );
};

const SpellingPracticeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [words, setWords] = useState<string[]>(['accommodate', 'necessary', 'equilibrium', 'rhythm', 'conscientious']);
  const [customRaw, setCustomRaw] = useState('');
  const [idx, setIdx] = useState(0);
  const [typed, setTyped] = useState('');
  const [feedback, setFeedback] = useState('');
  const [stats, setStats] = useState({correct: 0, total: 0});

  useEffect(() => {
    dbGetAll<VocabRec>('study').then((all) => {
      const saved = all.filter((x) => x.kind === 'b5_vocab').map((x) => x.word);
      if (saved.length > 0) setWords((p) => Array.from(new Set([...saved, ...p])));
    });
  }, []);

  const target = words[idx % words.length] || 'spelling';
  const speakWord = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(target));
    }
  };

  const checkSpelling = () => {
    const ok = typed.trim().toLowerCase() === target.toLowerCase();
    setStats((s) => ({correct: s.correct + (ok ? 1 : 0), total: s.total + 1}));
    if (ok) {
      setFeedback('Correct spelling!');
      setIdx((i) => (i + 1) % words.length);
      setTyped('');
    } else {
      setFeedback(`Incorrect — expected "${target}". Word queued again for practice.`);
      setWords((p) => [...p, target]);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Audio prompts use your browser SpeechSynthesis engine. Also integrates any words saved in Vocabulary Builder (#470).">
      <div className="space-y-4 text-xs">
        <div className="flex gap-2">
          <input value={customRaw} onChange={(e) => setCustomRaw(e.target.value)} placeholder="Add custom practice word..." className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <button type="button" onClick={() => { if (customRaw.trim()) { setWords((p) => [customRaw.trim(), ...p]); setCustomRaw(''); setIdx(0); } }} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">+ Add Word</button>
        </div>
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-center">
          <div>Word {idx + 1} of {words.length} · Accuracy: {stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 100}% ({stats.correct}/{stats.total})</div>
          <button type="button" onClick={speakWord} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5"><Volume2 className="w-4 h-4" /> Pronounce Word</button>
          <div className="flex gap-2 max-w-md mx-auto">
            <input value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && checkSpelling()} placeholder="Type the word you heard..." className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={checkSpelling} className="h-9 px-4 rounded bg-emerald-600 text-white font-semibold">Check</button>
          </div>
          {feedback && <div className="font-semibold text-blue-600">{feedback}</div>}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #472 MATH STEP SOLVER, #473 UNIT PRACTICE, #474 SCI NOTATION, #475 ANALYSER
// =========================================================================
const MathStepSolverTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [expr, setExpr] = useState('2x^2 - 5x + 2 = 0');
  const solved = useMemo(() => solveMathWithSteps(expr), [expr]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Supports linear equations, quadratic equations (variable x), fraction arithmetic, and PEMDAS expressions. Unsupported symbolic inputs are explicitly rejected.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <input value={expr} onChange={(e) => setExpr(e.target.value)} className="flex-1 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm" />
          {['3x + 7 = 19', 'x^2 - 5x + 6 = 0', '3/4 + 5/6', '(12 + 8) * 3 - 4^2'].map((ex) => (
            <button key={ex} type="button" onClick={() => setExpr(ex)} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-mono">{ex}</button>
          ))}
        </div>
        {solved.ok ? (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">{solved.category}</div>
            <div className="text-lg font-bold font-mono text-blue-600">{solved.result}</div>
            <ol className="list-decimal pl-5 space-y-1 font-mono">{solved.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          </div>
        ) : <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-700">{solved.error}</div>}
      </div>
    </ToolShell>
  );
};

const UnitPracticeGeneratorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const dimKeys = Object.keys(DIMENSIONS);
  const [dimKey, setDimKey] = useState('length');
  const [diff, setDiff] = useState<'easy' | 'medium' | 'hard'>('easy');
  const [ex, setEx] = useState(() => generateUnitPracticeExercise('length', 'easy'));
  const [ans, setAns] = useState('');
  const [status, setStatus] = useState('');
  const [score, setScore] = useState({ok: 0, total: 0});

  const nextProblem = (dk = dimKey, df = diff) => {
    setEx(generateUnitPracticeExercise(dk, df));
    setAns(''); setStatus('');
  };

  const check = () => {
    const num = Number(ans.trim());
    if (!Number.isFinite(num)) { setStatus('Enter a numeric answer.'); return; }
    const tol = Math.max(1e-6, Math.abs(ex.expectedValue) * 0.01);
    const right = Math.abs(num - ex.expectedValue) <= tol;
    setScore((s) => ({ok: s.ok + (right ? 1 : 0), total: s.total + 1}));
    setStatus(right ? `Correct! (${ex.expectedValue.toPrecision(6)} ${ex.toSymbol})` : `Incorrect — exact answer is ${ex.expectedValue.toPrecision(6)} ${ex.toSymbol}`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Powered directly by Batch 01 unit conversion tables and verified engine logic.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <select value={dimKey} onChange={(e) => { setDimKey(e.target.value); nextProblem(e.target.value, diff); }} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            {dimKeys.map((k) => <option key={k} value={k}>{DIMENSIONS[k].title}</option>)}
          </select>
          <select value={diff} onChange={(e) => { const d = e.target.value as 'easy' | 'medium' | 'hard'; setDiff(d); nextProblem(dimKey, d); }} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
          </select>
          <button type="button" onClick={() => nextProblem()} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">New Exercise</button>
          <span className="ml-auto font-bold font-mono">Score: {score.ok}/{score.total}</span>
        </div>
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <div className="text-base font-bold font-mono">Convert {ex.inputValue} {ex.fromSymbol} → {ex.toSymbol}</div>
          <div className="flex gap-2">
            <input value={ans} onChange={(e) => setAns(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && check()} placeholder={`Value in ${ex.toSymbol}`} className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={check} className="h-9 px-4 rounded bg-emerald-600 text-white font-semibold">Check (±1% tol)</button>
          </div>
          {status && <div className="font-semibold text-blue-600">{status}</div>}
        </div>
      </div>
    </ToolShell>
  );
};

const SciNotationPracticeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<'to_sci' | 'to_dec' | 'multiply' | 'divide' | 'add'>('to_sci');
  const [ex, setEx] = useState(() => generateSciNotationExercise('to_sci'));
  const [ans, setAns] = useState('');
  const [feedback, setFeedback] = useState('');
  const [score, setScore] = useState({ok: 0, total: 0});

  const check = () => {
    const val = parseSciInput(ans);
    if (val === null) { setFeedback('Enter a valid number (e.g. 3.4e5 or 3.4 * 10^5).'); return; }
    const tol = Math.max(1e-9, Math.abs(ex.expectedValue) * 0.01);
    const right = Math.abs(val - ex.expectedValue) <= tol;
    setScore((s) => ({ok: s.ok + (right ? 1 : 0), total: s.total + 1}));
    setFeedback(right ? `Correct! (${ex.expectedSci})` : `Expected ${ex.expectedSci}`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <select value={mode} onChange={(e) => { const m = e.target.value as typeof mode; setMode(m); setEx(generateSciNotationExercise(m)); setAns(''); setFeedback(''); }} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option value="to_sci">Decimal → Scientific</option><option value="to_dec">Scientific → Decimal</option>
            <option value="multiply">Multiply</option><option value="divide">Divide</option><option value="add">Add</option>
          </select>
          <button type="button" onClick={() => { setEx(generateSciNotationExercise(mode)); setAns(''); setFeedback(''); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Next Question</button>
          <span className="ml-auto font-bold font-mono">Score: {score.ok}/{score.total}</span>
        </div>
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <div className="font-bold text-sm font-mono">{ex.prompt}</div>
          <div className="flex gap-2">
            <input value={ans} onChange={(e) => setAns(e.target.value)} placeholder="e.g. 4.2e-3 or 4.2 * 10^-3" className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={check} className="h-9 px-4 rounded bg-emerald-600 text-white font-semibold">Check</button>
          </div>
          {feedback && (
            <div className="space-y-1">
              <div className="font-bold text-blue-600">{feedback}</div>
              <ul className="list-disc pl-5 text-slate-500">{ex.steps.map((s, i) => <li key={i}>{s}</li>)}</ul>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

const StudyPerformanceAnalyserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [attempts, setAttempts] = useState<QuizAttemptRecord[]>([]);
  const [sessions, setSessions] = useState<StudySessionLog[]>([]);

  useEffect(() => {
    dbGetAll<{id: string; kind?: string}>('study').then((all) => {
      setAttempts(all.filter((x) => x.kind === 'b5_quiz_attempt') as unknown as QuizAttemptRecord[]);
      setSessions(all.filter((x) => x.kind === 'b5_study_session') as unknown as StudySessionLog[]);
    });
  }, []);

  const report = useMemo(() => analyzeStudyPerformance(attempts, sessions), [attempts, sessions]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Summarizes recorded local Quiz Attempts (#454) and Study Sessions (#457) only — does not predict exam outcomes or infer intelligence.">
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-2xl font-bold font-mono">{report.overallAccuracyPct}%</div><div className="text-slate-500">Overall Quiz Accuracy</div></div>
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-2xl font-bold font-mono">{report.totalAttempts}</div><div className="text-slate-500">Recorded Quiz Attempts</div></div>
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-2xl font-bold font-mono">{(report.totalStudyMinutes / 60).toFixed(1)}h</div><div className="text-slate-500">Logged Study Hours</div></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold">Subject Breakdown</div>
          {report.bySubject.length === 0 ? <div className="text-slate-400">Complete a quiz in #454 or log study sessions in #457 to see analytics here.</div> : report.bySubject.map((s) => (
            <div key={s.subject} className="p-2 rounded bg-slate-50 dark:bg-slate-950 flex justify-between font-mono">
              <span>{s.subject}</span>
              <span>{s.avgAccuracyPct}% ({s.attempts} attempts) · {s.studyMinutes}m studied</span>
            </div>
          ))}
        </div>
        {report.recurringWeakTopics.length > 0 && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/30 p-4 space-y-1">
            <div className="font-bold">Frequently Missed Topics</div>
            {report.recurringWeakTopics.map((w) => <div key={w.topic}>{w.topic} (missed {w.missCount}x)</div>)}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export function renderBatch05EducationTool(props: ToolComponentProps): React.ReactNode {
  switch (props.tool.componentKey) {
    case 'b5-451': return <FlashcardCreatorTool {...props} />;
    case 'b5-452': return <SpacedRepetitionTool {...props} />;
    case 'b5-453': return <QuizCreatorTool {...props} />;
    case 'b5-454': return <QuizPracticeEngineTool {...props} />;
    case 'b5-455': return <McqTestGeneratorTool {...props} />;
    case 'b5-456': return <QuestionBankManagerTool {...props} />;
    case 'b5-457': return <StudySessionTrackerTool {...props} />;
    case 'b5-458': return <StudyTimetableTool {...props} />;
    case 'b5-459': return <ExamCountdownTool {...props} />;
    case 'b5-460': return <SyllabusTrackerTool {...props} />;
    case 'b5-461': return <RevisionPlannerTool {...props} />;
    case 'b5-462': return <FormulaBookTool {...props} />;
    case 'b5-463': return <PeriodicTableExplorerTool {...props} />;
    case 'b5-464': return <MathSymbolReferenceTool {...props} />;
    case 'b5-465': return <PhysicsConstantsLibraryTool {...props} />;
    case 'b5-466': return <ChemistryBalancerTool {...props} />;
    case 'b5-467': return <MolarMassCalcTool {...props} />;
    case 'b5-468': return <ChemicalSolutionCalcTool {...props} />;
    case 'b5-469': return <PeriodicRevisionTestTool {...props} />;
    case 'b5-470': return <VocabularyBuilderTool {...props} />;
    case 'b5-471': return <SpellingPracticeTool {...props} />;
    case 'b5-472': return <MathStepSolverTool {...props} />;
    case 'b5-473': return <UnitPracticeGeneratorTool {...props} />;
    case 'b5-474': return <SciNotationPracticeTool {...props} />;
    case 'b5-475': return <StudyPerformanceAnalyserTool {...props} />;
    default: return null;
  }
}
