import React, {useEffect, useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {useApp} from '../../storage/settingsContext';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {ELEMENTS} from './elements';
import {
  analyzeDimensionalExpression,
  estimateBookReadingTime,
  formatReadableFormula,
  scoreAnswerSheet,
} from './batch08EduEngines';
import type {B8FlashcardDeck, B8QuizAttempt} from './batch08EduPartA';

function uid(prefix: string): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return `${prefix}_${Date.now().toString(36)}_${arr[0].toString(36)}`;
}

// =========================================================================
// #714 ANSWER SHEET SCORER
// =========================================================================
const AnswerSheetScorerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [keyRaw, setKeyRaw] = useState('A,B,C,D,A,B,C,D,A,B');
  const [respRaw, setRespRaw] = useState('A,C,C,D,-,B,C,A,A,B');
  const [marksRight, setMarksRight] = useState('1');
  const [negWrong, setNegWrong] = useState('0.25');

  const splitAns = (s: string) => s.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
  const scored = useMemo(
    () => scoreAnswerSheet(splitAns(keyRaw), respRaw.split(/[\s,;]+/).map((x) => x.trim()), Number(marksRight) || 1, Number(negWrong) || 0),
    [keyRaw, respRaw, marksRight, negWrong]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Grades entered responses against an answer key with optional negative marking. Use '-' for blank/unanswered items.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label>Answer Key (comma or space separated)<textarea value={keyRaw} onChange={(e) => setKeyRaw(e.target.value)} rows={3} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Student Responses (&lsquo;-&rsquo; = Unanswered)<textarea value={respRaw} onChange={(e) => setRespRaw(e.target.value)} rows={3} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label>Marks per Correct<input type="number" step="0.25" value={marksRight} onChange={(e) => setMarksRight(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Negative Deduction per Wrong<input type="number" step="0.25" min={0} value={negWrong} onChange={(e) => setNegWrong(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
        </div>
        {!scored.ok ? (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-600">{scored.error}</div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono">
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950">Score: <strong>{scored.report.rawScore} / {scored.report.maxScore}</strong></div>
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950">Pct: <strong>{scored.report.percentage}%</strong></div>
              <div className="p-2 rounded bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300">Correct: <strong>{scored.report.correct}</strong></div>
              <div className="p-2 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">Wrong: <strong>{scored.report.incorrect}</strong></div>
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950">Blank: <strong>{scored.report.unanswered}</strong></div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 font-mono">
              {scored.report.details.map((d) => (
                <div key={d.questionNo} className={`p-1.5 rounded border ${d.status === 'correct' ? 'border-emerald-300' : d.status === 'incorrect' ? 'border-rose-300' : 'border-slate-200 dark:border-slate-700'}`}>
                  Q{d.questionNo}: {d.response} (Key {d.key})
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
// #715 READING PROGRESS TRACKER
// =========================================================================
interface ReadingBookRec {
  id: string;
  kind: 'b8_reading_book';
  title: string;
  author: string;
  totalPages: number;
  currentPage: number;
  startDate: string;
  targetDate: string;
  history: Array<{date: string; page: number}>;
}

const ReadingProgressTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [books, setBooks] = useState<ReadingBookRec[]>([]);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [totalPages, setTotalPages] = useState('320');
  const [currentPage, setCurrentPage] = useState('0');

  useEffect(() => {
    dbGetAll<ReadingBookRec>('study').then((all) => setBooks(all.filter((x) => x.kind === 'b8_reading_book')));
  }, []);

  const addBook = async () => {
    if (!title.trim()) return;
    const tot = Math.max(1, Number(totalPages) || 1);
    const cur = Math.max(0, Math.min(tot, Number(currentPage) || 0));
    const rec: ReadingBookRec = {
      id: uid('book'),
      kind: 'b8_reading_book',
      title: title.trim(),
      author: author.trim(),
      totalPages: tot,
      currentPage: cur,
      startDate: new Date().toISOString().slice(0, 10),
      targetDate: '',
      history: [{date: new Date().toISOString().slice(0, 10), page: cur}],
    };
    await dbPut('study', rec);
    setBooks((p) => [rec, ...p]);
    setTitle(''); setAuthor('');
  };

  const updatePage = async (book: ReadingBookRec, nextPage: number) => {
    const clamped = Math.max(0, Math.min(book.totalPages, nextPage));
    const u: ReadingBookRec = {
      ...book,
      currentPage: clamped,
      history: [...book.history.slice(-14), {date: new Date().toISOString().slice(0, 10), page: clamped}],
    };
    await dbPut('study', u);
    setBooks((p) => p.map((x) => (x.id === u.id ? u : x)));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Book title" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Author" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="number" min={1} value={totalPages} onChange={(e) => setTotalPages(e.target.value)} placeholder="Total pages" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input type="number" min={0} value={currentPage} onChange={(e) => setCurrentPage(e.target.value)} placeholder="Current page" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={addBook} className="h-9 px-3 rounded bg-blue-600 text-white font-medium">Add Book</button>
        </div>
        <div className="space-y-3">
          {books.map((b) => {
            const pct = Math.round((b.currentPage / b.totalPages) * 100);
            return (
              <div key={b.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <div><strong className="text-sm">{b.title}</strong> {b.author && <span className="text-slate-500">by {b.author}</span>}</div>
                  <div className="flex items-center gap-3 font-mono">
                    <span>{b.currentPage} / {b.totalPages} pp ({pct}%) · {b.totalPages - b.currentPage} left</span>
                    <button type="button" onClick={async () => { await dbDelete('study', b.id); setBooks((p) => p.filter((x) => x.id !== b.id)); }} className="text-rose-600 font-sans">Delete</button>
                  </div>
                </div>
                <div className="w-full h-2 rounded bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-blue-600" style={{width: `${pct}%`}} /></div>
                <div className="flex flex-wrap gap-2 items-center">
                  <input type="number" min={0} max={b.totalPages} value={b.currentPage} onChange={(e) => updatePage(b, Number(e.target.value))} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  <button type="button" onClick={() => updatePage(b, b.currentPage + 10)} className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800">+10 pages</button>
                  <button type="button" onClick={() => updatePage(b, b.totalPages)} className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">Mark Complete</button>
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
// #716 BOOK READING TIME ESTIMATOR
// =========================================================================
const BookReadingTimeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<'pages' | 'words'>('pages');
  const [count, setCount] = useState('320');
  const [wordsPerPage, setWordsPerPage] = useState('275');
  const [wpm, setWpm] = useState('230');
  const [dailyMinutes, setDailyMinutes] = useState('35');
  const [startYmd, setStartYmd] = useState(() => new Date().toISOString().slice(0, 10));

  const est = useMemo(() => estimateBookReadingTime({
    mode, count: Number(count), wordsPerPage: Number(wordsPerPage), wpm: Number(wpm), dailyMinutes: Number(dailyMinutes), startYmd,
  }), [mode, count, wordsPerPage, wpm, dailyMinutes, startYmd]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Estimates completion time using either exact word count or explicit assumed words per page.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Input Basis
            <select value={mode} onChange={(e) => setMode(e.target.value as 'pages' | 'words')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="pages">Page Count (with words/page assumption)</option>
              <option value="words">Total Word Count</option>
            </select>
          </label>
          <label>{mode === 'pages' ? 'Total Pages' : 'Total Words'}<input type="number" value={count} onChange={(e) => setCount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          {mode === 'pages' && <label>Assumed Words / Page<input type="number" value={wordsPerPage} onChange={(e) => setWordsPerPage(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>}
          <label>Reading Speed (WPM)<input type="number" value={wpm} onChange={(e) => setWpm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Daily Reading (min/day)<input type="number" value={dailyMinutes} onChange={(e) => setDailyMinutes(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Start Date<input type="date" value={startYmd} onChange={(e) => setStartYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {est.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 font-mono">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>Est. Total Words: <strong>{est.result.totalWords.toLocaleString()}</strong></div>
              <div>Total Reading: <strong>{est.result.totalHours} hrs</strong></div>
              <div>Days Needed: <strong>{est.result.daysToFinish} days</strong></div>
              <div>Est. Finish: <strong>{est.result.estimatedCompletionYmd}</strong></div>
            </div>
            <div className="font-sans text-slate-500">{est.result.assumptionText}</div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-600">{est.error}</div>}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #717 VOCABULARY NOTEBOOK
// =========================================================================
interface VocabEntryRec {
  id: string;
  kind: 'b8_vocab_entry';
  word: string;
  meaning: string;
  language: string;
  example: string;
  pronunciation: string;
  tags: string[];
  favorite: boolean;
}

const VocabularyNotebookTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [entries, setEntries] = useState<VocabEntryRec[]>([]);
  const [word, setWord] = useState('');
  const [meaning, setMeaning] = useState('');
  const [language, setLanguage] = useState('English');
  const [example, setExample] = useState('');
  const [pronunciation, setPronunciation] = useState('');
  const [search, setSearch] = useState('');
  const [revIdx, setRevIdx] = useState<number | null>(null);
  const [reveal, setReveal] = useState(false);

  useEffect(() => {
    dbGetAll<VocabEntryRec>('study').then((all) => setEntries(all.filter((x) => x.kind === 'b8_vocab_entry')));
  }, []);

  const add = async () => {
    if (!word.trim() || !meaning.trim()) return;
    const rec: VocabEntryRec = {id: uid('voc'), kind: 'b8_vocab_entry', word: word.trim(), meaning: meaning.trim(), language: language.trim() || 'English', example: example.trim(), pronunciation: pronunciation.trim(), tags: [], favorite: false};
    await dbPut('study', rec);
    setEntries((p) => [rec, ...p]);
    setWord(''); setMeaning(''); setExample(''); setPronunciation('');
  };

  const filtered = entries.filter((e) => !search.trim() || e.word.toLowerCase().includes(search.toLowerCase()) || e.meaning.toLowerCase().includes(search.toLowerCase()));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input value={word} onChange={(e) => setWord(e.target.value)} placeholder="Word / Term" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={meaning} onChange={(e) => setMeaning(e.target.value)} placeholder="Meaning / Definition" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={language} onChange={(e) => setLanguage(e.target.value)} placeholder="Language" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={example} onChange={(e) => setExample(e.target.value)} placeholder="Example sentence" className="sm:col-span-2 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={pronunciation} onChange={(e) => setPronunciation(e.target.value)} placeholder="Pronunciation note" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={add} className="sm:col-span-3 h-9 px-4 rounded bg-blue-600 text-white font-medium w-fit">Add Word</button>
        </div>
        <div className="flex flex-wrap gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search words..." className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          {filtered.length > 0 && <button type="button" onClick={() => { setRevIdx(revIdx === null ? 0 : null); setReveal(false); }} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 font-medium">{revIdx === null ? 'Start Review' : 'Exit Review'}</button>}
        </div>
        {revIdx !== null && filtered[revIdx % filtered.length] ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-3">
            <div className="text-xl font-bold">{filtered[revIdx % filtered.length].word}</div>
            {reveal && <div className="text-sm text-slate-600 dark:text-slate-300">{filtered[revIdx % filtered.length].meaning}</div>}
            <div className="flex justify-center gap-2">
              <button type="button" onClick={() => setReveal((r) => !r)} className="px-4 py-2 rounded bg-blue-600 text-white font-medium">{reveal ? 'Hide' : 'Reveal Meaning'}</button>
              <button type="button" onClick={() => { setRevIdx((i) => (i! + 1) % filtered.length); setReveal(false); }} className="px-4 py-2 rounded border border-slate-300 dark:border-slate-700">Next</button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            {filtered.map((e) => (
              <div key={e.id} className="p-3 flex justify-between items-start gap-2">
                <div>
                  <div className="font-bold text-sm">{e.word} <span className="font-normal text-slate-400">({e.language}{e.pronunciation ? ` · ${e.pronunciation}` : ''})</span></div>
                  <div>{e.meaning}</div>
                  {e.example && <div className="text-slate-500 italic mt-0.5">&ldquo;{e.example}&rdquo;</div>}
                </div>
                <div className="flex gap-2 shrink-0">
                  <button type="button" onClick={async () => { const u = {...e, favorite: !e.favorite}; await dbPut('study', u); setEntries((p) => p.map((x) => (x.id === u.id ? u : x))); }}>{e.favorite ? '★' : '☆'}</button>
                  <button type="button" onClick={async () => { await dbDelete('study', e.id); setEntries((p) => p.filter((x) => x.id !== e.id)); }} className="text-rose-600">Del</button>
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
// #718 SPELLING PRACTICE TOOL
// =========================================================================
interface SpellingListRec {
  id: string;
  kind: 'b8_spelling_list';
  title: string;
  words: string[];
  missed: string[];
}

const SpellingPracticeB8Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [lists, setLists] = useState<SpellingListRec[]>([]);
  const [activeId, setActiveId] = useState('');
  const [title, setTitle] = useState('');
  const [wordsRaw, setWordsRaw] = useState('accommodate, separate, occurrence, rhythm, consensus');
  const [idx, setIdx] = useState(0);
  const [attempt, setAttempt] = useState('');
  const [feedback, setFeedback] = useState('');
  const [hideWord, setHideWord] = useState(true);

  useEffect(() => {
    dbGetAll<SpellingListRec>('study').then((all) => {
      const f = all.filter((x) => x.kind === 'b8_spelling_list');
      setLists(f);
      if (f[0]) setActiveId(f[0].id);
    });
  }, []);

  const active = lists.find((l) => l.id === activeId);
  const currentWord = active && active.words.length > 0 ? active.words[idx % active.words.length] : '';

  const saveNewList = async () => {
    const words = wordsRaw.split(/[\n,;]+/).map((w) => w.trim()).filter(Boolean);
    if (!title.trim() || words.length === 0) return;
    const rec: SpellingListRec = {id: uid('spl'), kind: 'b8_spelling_list', title: title.trim(), words, missed: []};
    await dbPut('study', rec);
    setLists((p) => [rec, ...p]);
    setActiveId(rec.id);
    setTitle('');
    setIdx(0);
  };

  const speakWord = () => {
    if (!currentWord || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(currentWord));
  };

  const checkAttempt = async () => {
    if (!active || !currentWord) return;
    if (attempt.trim().toLowerCase() === currentWord.toLowerCase()) {
      setFeedback(`Correct: "${currentWord}"`);
    } else {
      setFeedback(`Mismatch — expected "${currentWord}"`);
      const u = {...active, missed: Array.from(new Set([...active.missed, currentWord]))};
      await dbPut('study', u);
      setLists((p) => p.map((x) => (x.id === u.id ? u : x)));
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Practise spelling user-entered word lists offline with hide/reveal checks and optional browser SpeechSynthesis playback.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex flex-wrap gap-2">
            <select value={activeId} onChange={(e) => { setActiveId(e.target.value); setIdx(0); setFeedback(''); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {lists.length === 0 && <option value="">Save a word list below</option>}
              {lists.map((l) => <option key={l.id} value={l.id}>{l.title} ({l.words.length})</option>)}
            </select>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New list title" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={saveNewList} className="h-8 px-3 rounded bg-blue-600 text-white font-medium">Save Word List</button>
          </div>
          <textarea value={wordsRaw} onChange={(e) => setWordsRaw(e.target.value)} rows={2} placeholder="Comma-separated words" className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>

        {active && currentWord && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>Word {(idx % active.words.length) + 1} / {active.words.length}</span>
              <div className="flex gap-2">
                <button type="button" onClick={speakWord} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">Hear Pronunciation (TTS)</button>
                <button type="button" onClick={() => setHideWord((h) => !h)} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">{hideWord ? 'Peek Word' : 'Hide Word'}</button>
              </div>
            </div>
            {!hideWord && <div className="p-2 rounded bg-slate-100 dark:bg-slate-800 font-mono text-base font-bold text-center">{currentWord}</div>}
            <div className="flex gap-2">
              <input value={attempt} onChange={(e) => setAttempt(e.target.value)} placeholder="Type spelling from memory..." className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="button" onClick={checkAttempt} className="h-9 px-4 rounded bg-blue-600 text-white font-medium">Check</button>
              <button type="button" onClick={() => { setIdx((i) => i + 1); setAttempt(''); setFeedback(''); }} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Next</button>
            </div>
            {feedback && <div className="font-semibold">{feedback}</div>}
            {active.missed.length > 0 && <div className="text-amber-600">Review missed words: {active.missed.join(', ')}</div>}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #719 LANGUAGE PHRASEBOOK
// =========================================================================
interface PhrasebookRec {
  id: string;
  kind: 'b8_phrasebook_entry';
  language: string;
  category: string;
  phrase: string;
  translation: string;
  pronunciation: string;
}

const LanguagePhrasebookTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<PhrasebookRec[]>([]);
  const [language, setLanguage] = useState('Spanish');
  const [category, setCategory] = useState('Travel');
  const [phrase, setPhrase] = useState('');
  const [translation, setTranslation] = useState('');
  const [pronunciation, setPronunciation] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    dbGetAll<PhrasebookRec>('study').then((all) => setItems(all.filter((x) => x.kind === 'b8_phrasebook_entry')));
  }, []);

  const add = async () => {
    if (!phrase.trim() || !translation.trim()) return;
    const rec: PhrasebookRec = {id: uid('phr'), kind: 'b8_phrasebook_entry', language: language.trim() || 'Other', category: category.trim() || 'General', phrase: phrase.trim(), translation: translation.trim(), pronunciation: pronunciation.trim()};
    await dbPut('study', rec);
    setItems((p) => [rec, ...p]);
    setPhrase(''); setTranslation(''); setPronunciation('');
  };

  const filtered = items.filter((p) => !search.trim() || `${p.language} ${p.category} ${p.phrase} ${p.translation}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Offline personal phrasebook storing user-entered phrases, translations, and pronunciation notes. User-entered translations are not automatically verified.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input value={language} onChange={(e) => setLanguage(e.target.value)} placeholder="Language" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={phrase} onChange={(e) => setPhrase(e.target.value)} placeholder="Phrase" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={translation} onChange={(e) => setTranslation(e.target.value)} placeholder="Translation" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={pronunciation} onChange={(e) => setPronunciation(e.target.value)} placeholder="Pronunciation" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={add} className="sm:col-span-5 h-9 px-4 rounded bg-blue-600 text-white font-medium w-fit">Save Phrase</button>
        </div>
        <div className="flex gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search language, category, or phrase..." className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <button type="button" onClick={() => downloadText(JSON.stringify(items, null, 2), 'phrasebook.json', 'application/json')} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Export JSON</button>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {filtered.map((p) => (
            <div key={p.id} className="p-3 flex justify-between items-start gap-2">
              <div>
                <div className="text-[10px] uppercase font-mono text-slate-400">{p.language} · {p.category}</div>
                <div className="font-bold text-sm">{p.phrase} — <span className="font-normal">{p.translation}</span></div>
                {p.pronunciation && <div className="text-slate-500 font-mono">/{p.pronunciation}/</div>}
              </div>
              <button type="button" onClick={async () => { await dbDelete('study', p.id); setItems((x) => x.filter((y) => y.id !== p.id)); }} className="text-rose-600">Del</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #720 MATHEMATICAL FORMULA NOTEBOOK
// =========================================================================
interface FormulaRec {
  id: string;
  kind: 'b8_formula_entry';
  title: string;
  category: string;
  expression: string;
  variables: string;
  notes: string;
}

const FormulaNotebookTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<FormulaRec[]>([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Algebra');
  const [expression, setExpression] = useState('x = (-b ± sqrt(b^2 - 4*a*c)) / (2*a)');
  const [variables, setVariables] = useState('a, b, c = quadratic coefficients (a != 0)');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<FormulaRec>('study').then((all) => setItems(all.filter((x) => x.kind === 'b8_formula_entry')));
  }, []);

  const add = async () => {
    if (!title.trim() || !expression.trim()) return;
    const rec: FormulaRec = {id: uid('frm'), kind: 'b8_formula_entry', title: title.trim(), category: category.trim() || 'Math', expression: expression.trim(), variables: variables.trim(), notes: notes.trim()};
    await dbPut('study', rec);
    setItems((p) => [rec, ...p]);
    setTitle(''); setNotes('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Formula title" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category (Algebra, Calculus, Geometry...)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <input value={expression} onChange={(e) => setExpression(e.target.value)} placeholder="Expression (supports ^2, _i, sqrt, pi, theta)" className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono text-sm">Rendered: <strong>{formatReadableFormula(expression)}</strong></div>
          <input value={variables} onChange={(e) => setVariables(e.target.value)} placeholder="Variable definitions" className="w-full h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Explanation / usage notes" className="w-full h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={add} className="px-4 py-2 rounded bg-blue-600 text-white font-medium">Save Formula</button>
        </div>
        <div className="space-y-2">
          {items.map((f) => (
            <div key={f.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
              <div className="flex justify-between"><strong>{f.title} ({f.category})</strong><button type="button" onClick={async () => { await dbDelete('study', f.id); setItems((p) => p.filter((x) => x.id !== f.id)); }} className="text-rose-600">Del</button></div>
              <div className="font-mono text-base font-bold text-blue-600 dark:text-blue-400">{formatReadableFormula(f.expression)}</div>
              {f.variables && <div className="text-slate-600 dark:text-slate-300">Variables: {f.variables}</div>}
              {f.notes && <div className="text-slate-500">{f.notes}</div>}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #721 PERIODIC TABLE LEARNING TOOL (VERIFIED 118 IUPAC DATASET)
// =========================================================================
const PeriodicLearningTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [search, setSearch] = useState('');
  const [cat, setCat] = useState('All');
  const [selected, setSelected] = useState(ELEMENTS[5]);
  const categories = useMemo(() => ['All', ...Array.from(new Set(ELEMENTS.map((e) => e[4])))], []);
  const filtered = ELEMENTS.filter((e) => (cat === 'All' || e[4] === cat) && (!search.trim() || `${e[0]} ${e[1]} ${e[2]} ${e[4]}`.toLowerCase().includes(search.toLowerCase())));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Searchable 118-element IUPAC periodic reference. Displays verified atomic number, symbol, name, group, period, category, and atomic mass.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search element name, symbol, or atomic #..." className="flex-1 min-w-[200px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <select value={cat} onChange={(e) => setCat(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div className="rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/50 dark:bg-blue-950/20 p-4 grid grid-cols-2 sm:grid-cols-6 gap-3 font-mono">
          <div><div className="text-slate-500">Atomic #</div><div className="text-lg font-bold">{selected[0]}</div></div>
          <div><div className="text-slate-500">Symbol</div><div className="text-lg font-bold">{selected[1]}</div></div>
          <div><div className="text-slate-500">Name</div><div className="font-sans font-bold text-sm">{selected[2]}</div></div>
          <div><div className="text-slate-500">Atomic Mass</div><div className="font-bold">{selected[3]} u</div></div>
          <div><div className="text-slate-500">Group / Period</div><div className="font-bold">G{selected[5]} · P{selected[6]}</div></div>
          <div><div className="text-slate-500">Category</div><div className="font-sans font-semibold">{selected[4]}</div></div>
        </div>
        <div className="grid grid-cols-5 sm:grid-cols-9 md:grid-cols-12 gap-1.5">
          {filtered.map((el) => (
            <button key={el[0]} type="button" onClick={() => setSelected(el)} className={`p-1.5 rounded border text-left ${selected[0] === el[0] ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'}`}>
              <div className="text-[10px] font-mono text-slate-400">{el[0]}</div>
              <div className="text-sm font-bold">{el[1]}</div>
              <div className="text-[9px] text-slate-500 truncate">{el[2]}</div>
            </button>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #722 UNIT DIMENSION ANALYSER
// =========================================================================
const UnitDimensionTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [expr, setExpr] = useState('M * L / T^2 = Force');
  const analysis = useMemo(() => analyzeDimensionalExpression(expr), [expr]);
  const examples = ['M * L / T^2 = Force', 'kg * m^2 / s^2', 'Energy / T = W', 'L + T', 'velocity / T = acceleration'];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Parses expressions over the 7 SI base dimensions [L, M, T, I, Θ, N, J] and catches incompatible sums or equations.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <input value={expr} onChange={(e) => setExpr(e.target.value)} placeholder="e.g. M * L / T^2 = Force" className="w-full h-10 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
          <div className="flex flex-wrap gap-1.5">
            {examples.map((ex) => (
              <button key={ex} type="button" onClick={() => setExpr(ex)} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono">{ex}</button>
            ))}
          </div>
        </div>
        {analysis.ok ? (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-white dark:bg-slate-900 p-4 space-y-2 font-mono">
            <div className="text-base font-bold text-emerald-700 dark:text-emerald-400">{analysis.dimFormula} · {analysis.matchedQuantity}</div>
            <div>SI Base Units: <strong>{analysis.siBase}</strong></div>
            <ul className="list-disc pl-5 font-sans text-slate-600 dark:text-slate-300 space-y-0.5">
              {analysis.steps.map((s, i) => <li key={i}>{s}</li>)}
            </ul>
          </div>
        ) : (
          <div className="p-4 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 font-mono">{analysis.error}</div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #723 STUDY NOTES ORGANISER
// =========================================================================
interface StudyNoteRec {
  id: string;
  kind: 'b8_study_note';
  subject: string;
  title: string;
  body: string;
  tags: string[];
  attachments: Array<{name: string; sizeBytes: number; type: string}>;
  updatedAt: number;
}

const renderFormattedInlineBold = (text: string): React.ReactNode[] => {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
      <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-100">{part.slice(2, -2)}</strong>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
};

const FormattedNoteBlock: React.FC<{body: string}> = ({body}) => {
  const lines = body.split('\n');
  return (
    <div className="space-y-1 text-slate-700 dark:text-slate-300 font-sans">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('## ')) {
          return <h4 key={i} className="text-sm font-bold text-slate-900 dark:text-slate-100 pt-1">{renderFormattedInlineBold(trimmed.slice(3))}</h4>;
        }
        if (trimmed.startsWith('# ')) {
          return <h3 key={i} className="text-base font-bold text-slate-900 dark:text-slate-100 pt-1">{renderFormattedInlineBold(trimmed.slice(2))}</h3>;
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={i} className="flex gap-1.5 pl-2">
              <span className="text-blue-600">•</span>
              <span>{renderFormattedInlineBold(trimmed.slice(2))}</span>
            </div>
          );
        }
        if (!trimmed) return <div key={i} className="h-1.5" />;
        return <p key={i}>{renderFormattedInlineBold(line)}</p>;
      })}
    </div>
  );
};

const StudyNotesOrganiserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [notes, setNotes] = useState<StudyNoteRec[]>([]);
  const [subject, setSubject] = useState('Physics');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tags, setTags] = useState('');
  const [attachments, setAttachments] = useState<StudyNoteRec['attachments']>([]);
  const [search, setSearch] = useState('');
  const [previewFormatted, setPreviewFormatted] = useState(true);

  useEffect(() => {
    dbGetAll<StudyNoteRec>('study').then((all) => setNotes(all.filter((x) => x.kind === 'b8_study_note').sort((a, b) => b.updatedAt - a.updatedAt)));
  }, []);

  const save = async () => {
    if (!title.trim() && !body.trim()) return;
    const rec: StudyNoteRec = {
      id: uid('snote'),
      kind: 'b8_study_note',
      subject: subject.trim() || 'General',
      title: title.trim() || 'Untitled Note',
      body,
      tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
      attachments,
      updatedAt: Date.now(),
    };
    await dbPut('study', rec);
    setNotes((p) => [rec, ...p]);
    setTitle(''); setBody(''); setTags(''); setAttachments([]);
    showToast('Study note saved locally without alteration', 'success');
  };

  const filtered = notes.filter((n) => !search.trim() || `${n.subject} ${n.title} ${n.body} ${n.tags.join(' ')}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Note title" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Tags (comma sep)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {([['Heading', '\n## Section\n'], ['Bullet', '\n- Point'], ['Definition', '\n**Term:** ']] as const).map(([lbl, snip]) => (
              <button key={lbl} type="button" onClick={() => setBody((b) => `${b}${snip}`)} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 font-mono">+ {lbl}</button>
            ))}
            <label className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 cursor-pointer">
              Attach File Reference
              <input type="file" multiple className="hidden" onChange={(e) => {
                const files = Array.from(e.target.files || []).map((f) => ({name: f.name, sizeBytes: f.size, type: f.type || 'file'}));
                setAttachments((p) => [...p, ...files]);
              }} />
            </label>
          </div>
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={6} placeholder="Write study notes..." className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          {attachments.length > 0 && <div className="text-slate-500">Attachments: {attachments.map((a) => `${a.name} (${a.sizeBytes}B)`).join(', ')}</div>}
          <button type="button" onClick={save} className="px-4 py-2 rounded bg-blue-600 text-white font-medium">Save Note</button>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search study notes..." className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <button type="button" onClick={() => setPreviewFormatted((v) => !v)} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium">
            {previewFormatted ? 'View: Formatted' : 'View: Raw Text'}
          </button>
        </div>
        <div className="space-y-2">
          {filtered.map((n) => (
            <div key={n.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
              <div className="flex justify-between">
                <div>
                  <span className="font-mono text-[10px] uppercase text-blue-600 mr-2">{n.subject}</span>
                  <strong className="text-sm">{n.title}</strong>
                  {n.tags.length > 0 && <span className="ml-2 text-slate-400">#{n.tags.join(' #')}</span>}
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => downloadText(`# ${n.title}\n\nSubject: ${n.subject}\n\n${n.body}`, `${n.title.replace(/\W+/g, '_')}.md`)} className="text-blue-600">Export .md</button>
                  <button type="button" onClick={async () => { await dbDelete('study', n.id); setNotes((p) => p.filter((x) => x.id !== n.id)); }} className="text-rose-600">Del</button>
                </div>
              </div>
              {previewFormatted ? (
                <FormattedNoteBlock body={n.body} />
              ) : (
                <pre className="whitespace-pre-wrap font-mono text-slate-600 dark:text-slate-300">{n.body}</pre>
              )}
              {n.attachments.length > 0 && (
                <div className="text-[11px] text-slate-500 pt-1">Files: {n.attachments.map((a) => `${a.name} (${a.sizeBytes}B)`).join(', ')}</div>
              )}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #724 ASSIGNMENT DEADLINE TRACKER
// =========================================================================
export interface B8AssignmentRec {
  id: string;
  kind: 'b8_assignment';
  title: string;
  subject: string;
  dueDate: string;
  priority: 'Low' | 'Medium' | 'High';
  done: boolean;
  notes: string;
}

const AssignmentTrackerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<B8AssignmentRec[]>([]);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [dueDate, setDueDate] = useState(() => new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
  const [priority, setPriority] = useState<'Low' | 'Medium' | 'High'>('Medium');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<B8AssignmentRec>('study').then((all) => setItems(all.filter((x) => x.kind === 'b8_assignment').sort((a, b) => a.dueDate.localeCompare(b.dueDate))));
  }, []);

  const add = async () => {
    if (!title.trim()) return;
    const rec: B8AssignmentRec = {id: uid('asgn'), kind: 'b8_assignment', title: title.trim(), subject: subject.trim() || 'General', dueDate, priority, done: false, notes: notes.trim()};
    await dbPut('study', rec);
    setItems((p) => [...p, rec].sort((a, b) => a.dueDate.localeCompare(b.dueDate)));
    setTitle(''); setNotes('');
  };

  const today = new Date().toISOString().slice(0, 10);
  const overdue = items.filter((a) => !a.done && a.dueDate < today);
  const upcoming = items.filter((a) => !a.done && a.dueDate >= today);
  const completed = items.filter((a) => a.done);

  const renderGroup = (heading: string, list: B8AssignmentRec[], accent: string) => (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
      <h3 className={`font-bold text-sm ${accent}`}>{heading} ({list.length})</h3>
      {list.length === 0 ? <div className="text-slate-400">None</div> : list.map((a) => (
        <div key={a.id} className="py-1.5 border-t border-slate-100 dark:border-slate-800 flex items-start justify-between gap-2">
          <label className="flex items-start gap-2 cursor-pointer">
            <input type="checkbox" className="mt-0.5" checked={a.done} onChange={async () => { const u = {...a, done: !a.done}; await dbPut('study', u); setItems((p) => p.map((x) => (x.id === u.id ? u : x))); }} />
            <div>
              <span><strong>{a.title}</strong> · {a.subject} · <span className="font-mono">{a.dueDate}</span> · {a.priority}</span>
              {a.notes && <div className="text-slate-500 mt-0.5">{a.notes}</div>}
            </div>
          </label>
          <button type="button" onClick={async () => { await dbDelete('study', a.id); setItems((p) => p.filter((x) => x.id !== a.id)); }} className="text-rose-600">Del</button>
        </div>
      ))}
    </div>
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-6 gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Assignment title" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <select value={priority} onChange={(e) => setPriority(e.target.value as 'Low' | 'Medium' | 'High')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Low</option><option>Medium</option><option>High</option></select>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (submission link, rubric...)" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={add} className="h-9 px-3 rounded bg-blue-600 text-white font-medium">Add Assignment</button>
        </div>
        {renderGroup('Overdue', overdue, 'text-rose-600')}
        {renderGroup('Upcoming', upcoming, 'text-blue-600')}
        {renderGroup('Completed', completed, 'text-emerald-600')}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #725 STUDENT ACADEMIC DASHBOARD (LIVE AGGREGATION FROM SAVED RECORDS)
// =========================================================================
const StudentAcademicDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [records, setRecords] = useState<Array<{kind: string; [key: string]: unknown}>>([]);
  const [widgets, setWidgets] = useState({exams: true, timetable: true, assignments: true, studyTime: true, flashcards: true, quizzes: true, reading: true, grades: true});

  useEffect(() => {
    dbGetAll<{id: string; kind: string}>('study').then(setRecords);
  }, []);

  const exams = records.filter((r) => r.kind === 'b8_exam_countdown' && !r.completed);
  const timetableSlots = records.filter((r) => r.kind === 'b8_timetable_slot');
  const assignments = records.filter((r) => r.kind === 'b8_assignment' && !r.done);
  const studySessions = records.filter((r) => r.kind === 'b8_study_session');
  const totalStudyHrs = studySessions.reduce((s, r) => s + Number(r.minutes || 0), 0) / 60;
  const decks = records.filter((r) => r.kind === 'b8_flashcard_deck') as unknown as B8FlashcardDeck[];
  const dueFlashcards = decks.reduce((s, d) => s + (d.cards || []).filter((c) => c.sm2.nextReviewAt <= Date.now()).length, 0);
  const attempts = records.filter((r) => r.kind === 'b8_quiz_attempt') as unknown as B8QuizAttempt[];
  const books = records.filter((r) => r.kind === 'b8_reading_book');
  const grades = records.filter((r) => r.kind === 'b8_grade_record');

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Aggregates live local IndexedDB data from #701–#724 education tools. Toggle widgets below.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          {(Object.keys(widgets) as Array<keyof typeof widgets>).map((k) => (
            <label key={k} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 cursor-pointer capitalize">
              <input type="checkbox" checked={widgets[k]} onChange={() => setWidgets((w) => ({...w, [k]: !w[k]}))} /> {k}
            </label>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {widgets.exams && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
              <div className="flex justify-between items-center"><h3 className="font-bold text-sm">Upcoming Exams</h3><button type="button" onClick={() => onOpenTool?.('b8-705-exam-countdown-planner')} className="text-blue-600 hover:underline">Open</button></div>
              <div className="text-2xl font-mono font-bold">{exams.length}</div>
              {exams.slice(0, 3).map((e, i) => <div key={i} className="text-slate-500">{String(e.subject)} · {String(e.dateTime || '').slice(0, 10)}</div>)}
            </div>
          )}
          {widgets.timetable && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
              <div className="flex justify-between items-center"><h3 className="font-bold text-sm">Study Timetable</h3><button type="button" onClick={() => onOpenTool?.('b8-706-study-timetable-builder')} className="text-blue-600 hover:underline">Open</button></div>
              <div className="text-2xl font-mono font-bold">{timetableSlots.length}</div>
              {timetableSlots.slice(0, 3).map((s, i) => <div key={i} className="text-slate-500">{String(s.day)} · {String(s.subject)} ({String(s.startTime)}–{String(s.endTime)})</div>)}
            </div>
          )}
          {widgets.assignments && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
              <div className="flex justify-between items-center"><h3 className="font-bold text-sm">Pending Assignments</h3><button type="button" onClick={() => onOpenTool?.('b8-724-assignment-deadline-tracker')} className="text-blue-600 hover:underline">Open</button></div>
              <div className="text-2xl font-mono font-bold">{assignments.length}</div>
              {assignments.slice(0, 3).map((a, i) => <div key={i} className="text-slate-500">{String(a.title)} (Due {String(a.dueDate)})</div>)}
            </div>
          )}
          {widgets.studyTime && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
              <div className="flex justify-between items-center"><h3 className="font-bold text-sm">Logged Study Hours</h3><button type="button" onClick={() => onOpenTool?.('b8-707-study-session-tracker')} className="text-blue-600 hover:underline">Open</button></div>
              <div className="text-2xl font-mono font-bold">{totalStudyHrs.toFixed(1)} hrs</div>
              <div className="text-slate-500">Across {studySessions.length} recorded study session(s)</div>
            </div>
          )}
          {widgets.flashcards && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
              <div className="flex justify-between items-center"><h3 className="font-bold text-sm">Flashcards Due</h3><button type="button" onClick={() => onOpenTool?.('b8-710-flashcard-revision-scheduler')} className="text-blue-600 hover:underline">Review</button></div>
              <div className="text-2xl font-mono font-bold">{dueFlashcards}</div>
              <div className="text-slate-500">Across {decks.length} saved deck(s)</div>
            </div>
          )}
          {widgets.quizzes && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
              <div className="flex justify-between items-center"><h3 className="font-bold text-sm">Quiz Attempts</h3><button type="button" onClick={() => onOpenTool?.('b8-712-quiz-practice-player')} className="text-blue-600 hover:underline">Practice</button></div>
              <div className="text-2xl font-mono font-bold">{attempts.length}</div>
              {attempts[0] && <div className="text-slate-500">Latest: {attempts[0].quizTitle} ({attempts[0].pct}%)</div>}
            </div>
          )}
          {widgets.reading && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
              <div className="flex justify-between items-center"><h3 className="font-bold text-sm">Books Tracked</h3><button type="button" onClick={() => onOpenTool?.('b8-715-reading-progress-tracker')} className="text-blue-600 hover:underline">Open</button></div>
              <div className="text-2xl font-mono font-bold">{books.length}</div>
              {books[0] && <div className="text-slate-500">{String(books[0].title)}: {String(books[0].currentPage)}/{String(books[0].totalPages)} pp</div>}
            </div>
          )}
          {widgets.grades && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
              <div className="flex justify-between items-center"><h3 className="font-bold text-sm">Saved Grade Sheets</h3><button type="button" onClick={() => onOpenTool?.('b8-701-grade-calculator')} className="text-blue-600 hover:underline">Open</button></div>
              <div className="text-2xl font-mono font-bold">{grades.length}</div>
              {grades[0] && <div className="text-slate-500">{String(grades[0].label)}: {String(grades[0].overallPercentage)}% ({String(grades[0].overallGrade)})</div>}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch08EduPartB(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b8-714': return <AnswerSheetScorerTool {...props} />;
    case 'b8-715': return <ReadingProgressTool {...props} />;
    case 'b8-716': return <BookReadingTimeTool {...props} />;
    case 'b8-717': return <VocabularyNotebookTool {...props} />;
    case 'b8-718': return <SpellingPracticeB8Tool {...props} />;
    case 'b8-719': return <LanguagePhrasebookTool {...props} />;
    case 'b8-720': return <FormulaNotebookTool {...props} />;
    case 'b8-721': return <PeriodicLearningTool {...props} />;
    case 'b8-722': return <UnitDimensionTool {...props} />;
    case 'b8-723': return <StudyNotesOrganiserTool {...props} />;
    case 'b8-724': return <AssignmentTrackerTool {...props} />;
    case 'b8-725': return <StudentAcademicDashboardTool {...props} />;
    default: return null;
  }
}
