import React, {useEffect, useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {TOOLS_BATCH_11} from '../../registry/toolsBatch11';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, fetchWithTimeout, type ToolComponentProps} from '../../utils/toolHelpers';
import {CURATED_LEXICON, SCRIPT_KEYBOARDS, SUPPORTED_LANG_OPTIONS} from './batch11LangData';
import {
  compareTranslationsDiff,
  detectOnDeviceTranslationSupport,
  exportBilingualDocxBytes,
  exportBilingualPdf,
  formatBidiMixedText,
  inspectUnicodeCharacters,
  normaliseMultilingualText,
  parseGlossaryImport,
  parseSubtitleFile,
  serializeSubtitleFile,
  translateTextViaService,
  type GlossaryTerm,
  type TranslationHistoryEntry,
} from './batch11LangEngines';

function uid(prefix: string): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return `${prefix}_${Date.now().toString(36)}_${arr[0].toString(36)}`;
}

// =========================================================================
// #1039 SYNONYM AND ANTONYM FINDER
// =========================================================================
const SynonymAntonymFinderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [query, setQuery] = useState('resilient');
  const [onlineRes, setOnlineRes] = useState<{synonyms: string[]; antonyms: string[]} | null>(null);
  const [status, setStatus] = useState('');

  const matches = CURATED_LEXICON.filter((e) => !query.trim() || e.word.toLowerCase().includes(query.toLowerCase()));

  const searchOnline = async () => {
    setStatus('Querying online English dictionary...');
    setOnlineRes(null);
    try {
      const res = await fetchWithTimeout(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(query.trim())}`);
      if (!res.ok) throw new Error(res.status === 404 ? 'Word not found.' : `HTTP ${res.status}`);
      const json = (await res.json()) as Array<{meanings?: Array<{synonyms?: string[]; antonyms?: string[]}>}>;
      const syns = new Set<string>();
      const ants = new Set<string>();
      for (const item of json) {
        for (const m of item.meanings || []) {
          m.synonyms?.forEach((s) => syns.add(s));
          m.antonyms?.forEach((a) => ants.add(a));
        }
      }
      setOnlineRes({synonyms: Array.from(syns), antonyms: Array.from(ants)});
      setStatus('Loaded online lexical relations.');
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Online lookup unavailable.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search word..." className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <button type="button" disabled={!query.trim()} onClick={searchOnline} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-40">Search Online (EN)</button>
        </div>
        {status && <div className="font-mono text-slate-500">{status}</div>}
        {onlineRes && (
          <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-2">
            <div><strong>Online Synonyms:</strong> {onlineRes.synonyms.length ? onlineRes.synonyms.join(', ') : 'None listed'}</div>
            <div><strong>Online Antonyms:</strong> {onlineRes.antonyms.length ? onlineRes.antonyms.join(', ') : 'None listed'}</div>
          </div>
        )}
        <div className="space-y-3">
          {matches.map((m) => (
            <div key={`${m.lang}-${m.word}`} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
              <div className="font-bold text-sm">{m.word} ({m.lang} · {m.pos})</div>
              <div className="text-slate-600 dark:text-slate-300">{m.meaning}</div>
              <div><strong>Synonyms:</strong> {m.synonyms.length ? m.synonyms.join(', ') : 'None listed'}</div>
              <div><strong>Antonyms:</strong> {m.antonyms.length ? m.antonyms.join(', ') : 'None listed'}</div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1040 LANGUAGE LEARNING VOCABULARY TEST (Reads #717 Vocabulary Notebook)
// =========================================================================
interface VocabItem {
  id: string;
  word: string;
  meaning: string;
  language: string;
}

const LanguageVocabTestTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [savedVocab, setSavedVocab] = useState<VocabItem[]>([]);
  const [mode, setMode] = useState<'mc' | 'matching' | 'recall' | 'spelling'>('mc');
  const [qIdx, setQIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [missed, setMissed] = useState<VocabItem[]>([]);
  const [spellInput, setSpellInput] = useState('');
  const [feedback, setFeedback] = useState('');
  const [selectedMatchWordId, setSelectedMatchWordId] = useState<string | null>(null);
  const [matchedPairs, setMatchedPairs] = useState<string[]>([]);

  useEffect(() => {
    dbGetAll<{id: string; kind?: string; word?: string; meaning?: string; language?: string}>('study').then((all) => {
      const list = all
        .filter((x) => x.kind === 'b8_vocab_entry' && x.word && x.meaning)
        .map((x) => ({id: x.id, word: x.word!, meaning: x.meaning!, language: x.language || 'Language'}));
      setSavedVocab(list);
    });
  }, []);

  const pool = useMemo(() => {
    if (savedVocab.length >= 2) return savedVocab;
    return [
      {id: 'demo1', word: 'hola', meaning: 'hello (Spanish)', language: 'Spanish'},
      {id: 'demo2', word: 'gracias', meaning: 'thank you (Spanish)', language: 'Spanish'},
      {id: 'demo3', word: 'bonjour', meaning: 'hello / good day (French)', language: 'French'},
      {id: 'demo4', word: 'danke', meaning: 'thank you (German)', language: 'German'},
    ];
  }, [savedVocab]);

  const current = pool[qIdx % pool.length];
  const options = useMemo(() => {
    const others = pool.filter((p) => p.id !== current.id).slice(0, 3);
    const list = [current, ...others];
    const shift = qIdx % list.length;
    return [...list.slice(shift), ...list.slice(0, shift)];
  }, [pool, current, qIdx]);

  const matchingLeft = useMemo(() => pool.slice(0, Math.min(4, pool.length)), [pool]);
  const matchingRight = useMemo(() => {
    const shift = 1 % Math.max(1, matchingLeft.length);
    return [...matchingLeft.slice(shift), ...matchingLeft.slice(0, shift)];
  }, [matchingLeft]);

  const answerMc = (chosen: VocabItem) => {
    setAnswered((a) => a + 1);
    if (chosen.id === current.id) {
      setScore((s) => s + 1);
      setFeedback(`Correct! "${current.word}" = ${current.meaning}`);
    } else {
      setMissed((m) => (m.some((x) => x.id === current.id) ? m : [...m, current]));
      setFeedback(`Incorrect — "${current.word}" means "${current.meaning}"`);
    }
  };

  const checkTypedAnswer = () => {
    setAnswered((a) => a + 1);
    const expected = mode === 'recall' ? current.meaning : current.word;
    const normInput = spellInput.trim().toLowerCase();
    const normExp = expected.toLowerCase();
    const isHit =
      mode === 'recall'
        ? Boolean(normInput) && (normExp.includes(normInput) || normInput === normExp)
        : normInput === normExp;
    if (isHit) {
      setScore((s) => s + 1);
      setFeedback(`Correct: "${expected}"`);
    } else {
      setMissed((m) => (m.some((x) => x.id === current.id) ? m : [...m, current]));
      setFeedback(`Expected "${expected}"`);
    }
  };

  const pickMeaningMatch = (targetItem: VocabItem) => {
    if (!selectedMatchWordId) return;
    setAnswered((a) => a + 1);
    if (selectedMatchWordId === targetItem.id) {
      setScore((s) => s + 1);
      setMatchedPairs((p) => (p.includes(targetItem.id) ? p : [...p, targetItem.id]));
      setFeedback(`Matched "${targetItem.word}" = ${targetItem.meaning}`);
    } else {
      const src = matchingLeft.find((w) => w.id === selectedMatchWordId);
      if (src) setMissed((m) => (m.some((x) => x.id === src.id) ? m : [...m, src]));
      setFeedback('Not a match — try another pair.');
    }
    setSelectedMatchWordId(null);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Automatically tests words saved in Vocabulary Notebook (#717) with Multiple Choice, Meaning Matching, Translation Recall, and Spelling drills.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <div className="font-mono">
            Source: <strong>{savedVocab.length >= 2 ? `${savedVocab.length} words from Vocabulary Notebook (#717)` : 'Built-in starter pack (save 2+ words in #717 to use yours)'}</strong>
          </div>
          {onOpenTool && (
            <button type="button" onClick={() => onOpenTool('b8-717-vocabulary-notebook')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-medium">
              Open Vocabulary Notebook (#717)
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <button type="button" onClick={() => { setMode('mc'); setFeedback(''); }} className={`px-3 py-1.5 rounded-lg border font-medium ${mode === 'mc' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border-slate-300 dark:border-slate-700'}`}>Multiple Choice</button>
          <button type="button" onClick={() => { setMode('matching'); setFeedback(''); setMatchedPairs([]); setSelectedMatchWordId(null); }} className={`px-3 py-1.5 rounded-lg border font-medium ${mode === 'matching' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border-slate-300 dark:border-slate-700'}`}>Meaning Matching</button>
          <button type="button" onClick={() => { setMode('recall'); setFeedback(''); setSpellInput(''); }} className={`px-3 py-1.5 rounded-lg border font-medium ${mode === 'recall' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border-slate-300 dark:border-slate-700'}`}>Translation Recall</button>
          <button type="button" onClick={() => { setMode('spelling'); setFeedback(''); setSpellInput(''); }} className={`px-3 py-1.5 rounded-lg border font-medium ${mode === 'spelling' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border-slate-300 dark:border-slate-700'}`}>Spelling Response</button>
          <span className="ml-auto font-mono">Score: <strong>{score} / {answered}</strong></span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          {mode === 'matching' ? (
            <>
              <div className="text-sm font-bold">Select a word on the left, then click its meaning on the right ({matchedPairs.length}/{matchingLeft.length} matched)</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-2">
                  {matchingLeft.map((w) => {
                    const done = matchedPairs.includes(w.id);
                    return (
                      <button
                        key={w.id}
                        type="button"
                        disabled={done}
                        onClick={() => setSelectedMatchWordId(w.id)}
                        className={`w-full p-2.5 rounded-lg border text-left font-bold ${done ? 'bg-emerald-50 border-emerald-400 text-emerald-700' : selectedMatchWordId === w.id ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/30' : 'border-slate-300 dark:border-slate-700'}`}
                      >
                        {w.word}
                      </button>
                    );
                  })}
                </div>
                <div className="space-y-2">
                  {matchingRight.map((m) => {
                    const done = matchedPairs.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={done || !selectedMatchWordId}
                        onClick={() => pickMeaningMatch(m)}
                        className={`w-full p-2.5 rounded-lg border text-left ${done ? 'bg-emerald-50 border-emerald-400 text-emerald-700' : 'border-slate-300 dark:border-slate-700 hover:border-blue-500 disabled:opacity-50'}`}
                      >
                        {m.meaning}
                      </button>
                    );
                  })}
                </div>
              </div>
              {matchedPairs.length === matchingLeft.length && (
                <button type="button" onClick={() => { setMatchedPairs([]); setSelectedMatchWordId(null); setFeedback(''); }} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Reset Matching Round</button>
              )}
            </>
          ) : (
            <>
              <div className="text-[11px] font-mono text-slate-400">Item {(qIdx % pool.length) + 1} of {pool.length} · {current.language}</div>
              {mode === 'mc' ? (
                <>
                  <div className="text-lg font-bold">What is the meaning of &ldquo;{current.word}&rdquo;?</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {options.map((o) => (
                      <button key={o.id} type="button" onClick={() => answerMc(o)} className="p-3 rounded-lg border border-slate-300 dark:border-slate-700 text-left hover:border-blue-500">
                        {o.meaning}
                      </button>
                    ))}
                  </div>
                </>
              ) : mode === 'recall' ? (
                <>
                  <div className="text-base font-bold">Recall the meaning / translation of: &ldquo;{current.word}&rdquo;</div>
                  <div className="flex gap-2">
                    <input value={spellInput} onChange={(e) => setSpellInput(e.target.value)} placeholder="Type translation/meaning..." className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <button type="button" onClick={checkTypedAnswer} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">Check</button>
                  </div>
                </>
              ) : (
                <>
                  <div className="text-base font-bold">Spell the word for: &ldquo;{current.meaning}&rdquo;</div>
                  <div className="flex gap-2">
                    <input value={spellInput} onChange={(e) => setSpellInput(e.target.value)} placeholder="Type word..." className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                    <button type="button" onClick={checkTypedAnswer} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">Check</button>
                  </div>
                </>
              )}
              <button type="button" onClick={() => { setQIdx((i) => i + 1); setFeedback(''); setSpellInput(''); }} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Next Question →</button>
            </>
          )}
          {feedback && <div className="font-semibold text-blue-600 dark:text-blue-400">{feedback}</div>}
        </div>

        {missed.length > 0 && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 space-y-1">
            <div className="font-bold">Missed Words Review ({missed.length})</div>
            {missed.map((m) => <div key={m.id}><strong>{m.word}</strong> — {m.meaning}</div>)}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1041 SENTENCE TRANSLATION COMPARATOR
// =========================================================================
const TranslationComparatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [original, setOriginal] = useState('Please keep the main walkway clear during evacuation.');
  const [transA, setTransA] = useState('Por favor mantenga despejado el pasillo principal durante la evacuación.');
  const [transB, setTransB] = useState('Por favor mantenga libre el corredor principal durante una evacuación.');
  const [notes, setNotes] = useState('Option A uses "despejado/pasillo"; Option B uses "libre/corredor".');
  const diffParts = useMemo(() => compareTranslationsDiff(transA, transB), [transA, transB]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Highlights word-level variations between two alternative translations for human review without artificially scoring one as 'correct'.">
      <div className="space-y-4 text-xs">
        <input value={original} onChange={(e) => setOriginal(e.target.value)} placeholder="Original sentence" className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <textarea rows={3} value={transA} onChange={(e) => setTransA(e.target.value)} placeholder="Translation A" className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <textarea rows={3} value={transB} onChange={(e) => setTransB(e.target.value)} placeholder="Translation B" className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 leading-relaxed">
          <div className="font-bold mb-1">Word-Level Diff (A → B)</div>
          <div>
            {diffParts.map((part, idx) => (
              <span key={idx} className={part.added ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 px-1 rounded' : part.removed ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300 line-through px-1 rounded' : ''}>
                {part.value}
              </span>
            ))}
          </div>
        </div>
        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Reviewer notes..." className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1042 MULTILINGUAL TEXT NORMALISER
// =========================================================================
const MultilingualNormaliserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [input, setInput] = useState('Cafe\u0301   “Resume\u0301”\n  ﬁle  ');
  const [form, setForm] = useState<'NFC' | 'NFD' | 'NFKC' | 'NFKD'>('NFC');
  const [collapseSpaces, setCollapseSpaces] = useState(true);
  const [trimLines, setTrimLines] = useState(true);
  const [normalizeQuotes, setNormalizeQuotes] = useState(false);

  const output = useMemo(
    () => normaliseMultilingualText(input, form, {collapseSpaces, trimLines, normalizeQuotes}),
    [input, form, collapseSpaces, trimLines, normalizeQuotes]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={output} explanation="Applies Unicode canonical/compatibility normalisation (NFC/NFD/NFKC/NFKD) safely across accents, combining diacritics, and scripts.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-3 items-center">
          {(['NFC', 'NFD', 'NFKC', 'NFKD'] as const).map((f) => (
            <button key={f} type="button" onClick={() => setForm(f)} className={`px-3 py-1.5 rounded-lg border font-mono font-bold ${form === f ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>{f}</button>
          ))}
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={collapseSpaces} onChange={(e) => setCollapseSpaces(e.target.checked)} /> Collapse spaces</label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={trimLines} onChange={(e) => setTrimLines(e.target.checked)} /> Trim lines</label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={normalizeQuotes} onChange={(e) => setNormalizeQuotes(e.target.checked)} /> Straighten smart quotes</label>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <textarea rows={4} value={input} onChange={(e) => setInput(e.target.value)} className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
          <textarea rows={4} readOnly value={output} className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
        </div>
        <div className="font-mono text-slate-500">Code units: Input {input.length} → Output {output.length}</div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1043 RTL TEXT FORMATTER
// =========================================================================
const RtlTextFormatterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('مرحبا بالعالم — Version 2.4 (2026)!');
  const [dirMode, setDirMode] = useState<'rtl-isolate' | 'ltr-isolate' | 'auto'>('rtl-isolate');
  const wrapped = useMemo(() => formatBidiMixedText(text, dirMode), [text, dirMode]);
  const htmlDir = dirMode === 'rtl-isolate' ? 'rtl' : dirMode === 'ltr-isolate' ? 'ltr' : 'auto';

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={wrapped} explanation="Wraps mixed Arabic/Hebrew + Latin/number text with explicit Unicode Directional Isolate controls (RLI/LRI/FSI + PDI) so punctuation stays properly ordered.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setDirMode('rtl-isolate')} className={`px-3 py-1.5 rounded-lg border font-medium ${dirMode === 'rtl-isolate' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border-slate-300 dark:border-slate-700'}`}>RTL Isolate (RLI...PDI)</button>
          <button type="button" onClick={() => setDirMode('ltr-isolate')} className={`px-3 py-1.5 rounded-lg border font-medium ${dirMode === 'ltr-isolate' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border-slate-300 dark:border-slate-700'}`}>LTR Isolate (LRI...PDI)</button>
          <button type="button" onClick={() => setDirMode('auto')} className={`px-3 py-1.5 rounded-lg border font-medium ${dirMode === 'auto' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border-slate-300 dark:border-slate-700'}`}>First-Strong Auto (FSI...PDI)</button>
        </div>
        <textarea rows={3} dir={htmlDir} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-base" />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold">Rendered Paragraph Preview (dir=&ldquo;{htmlDir}&rdquo;)</div>
          <p dir={htmlDir} className="p-3 rounded bg-slate-50 dark:bg-slate-950 text-base">{wrapped}</p>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1044 LANGUAGE CHARACTER INSPECTOR
// =========================================================================
const CharacterInspectorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('Café नमस्ते سلام 123');
  const rows = useMemo(() => inspectUnicodeCharacters(text, 120), [text]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Enter characters to inspect..." className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="p-2.5">#</th><th className="p-2.5">Char</th><th className="p-2.5">Code Point</th><th className="p-2.5">UTF-8 Bytes</th><th className="p-2.5">Script / Class</th><th className="p-2.5">Combining</th><th className="p-2.5">Bidi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
              {rows.map((r) => (
                <tr key={r.index}>
                  <td className="p-2 text-slate-400">{r.index}</td>
                  <td className="p-2 text-base font-sans">{r.char === ' ' ? '␣' : r.char}</td>
                  <td className="p-2 text-blue-600 font-bold">{r.codePointHex}</td>
                  <td className="p-2">{r.utf8BytesHex}</td>
                  <td className="p-2 font-sans">{r.scriptGuess}</td>
                  <td className="p-2">{r.isCombiningMark ? 'Yes (Mark)' : 'No'}</td>
                  <td className="p-2">{r.bidiClass}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1045 LANGUAGE DATE AND NUMBER FORMATTER
// =========================================================================
const LocaleDateNumberFormatterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [amount, setAmount] = useState('1234567.89');
  const [currency, setCurrency] = useState('USD');
  const [isoDate, setIsoDate] = useState('2026-11-30T14:35');
  const LOCALES = ['en-US', 'en-GB', 'es-ES', 'fr-FR', 'de-DE', 'hi-IN', 'ar-EG', 'ja-JP', 'zh-CN'];

  const num = Number(amount) || 0;
  const dateObj = new Date(isoDate);
  const validDate = !Number.isNaN(dateObj.getTime());

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Uses native Intl.DateTimeFormat and Intl.NumberFormat locale rules to compare decimal/grouping separators, currency layout, and date order.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Number<input type="number" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Currency Code<input value={currency} maxLength={3} onChange={(e) => setCurrency(e.target.value.toUpperCase())} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Date/Time<input type="datetime-local" value={isoDate} onChange={(e) => setIsoDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="p-3">Locale</th><th className="p-3">Decimal Number</th><th className="p-3">Currency ({currency})</th><th className="p-3">Date &amp; Time</th></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
              {LOCALES.map((loc) => {
                let dec = '', cur = '', dt = '';
                try {
                  dec = new Intl.NumberFormat(loc).format(num);
                  cur = new Intl.NumberFormat(loc, {style: 'currency', currency: currency || 'USD'}).format(num);
                  dt = validDate ? new Intl.DateTimeFormat(loc, {dateStyle: 'medium', timeStyle: 'short'}).format(dateObj) : 'Invalid date';
                } catch {
                  cur = 'Invalid currency code';
                }
                return (
                  <tr key={loc}><td className="p-3 font-bold">{loc}</td><td className="p-3">{dec}</td><td className="p-3">{cur}</td><td className="p-3">{dt}</td></tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1046 MULTILINGUAL KEYBOARD PRACTICE
// =========================================================================
const MultilingualKeyboardPracticeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [scriptId, setScriptId] = useState(SCRIPT_KEYBOARDS[0].id);
  const [drillIdx, setDrillIdx] = useState(0);
  const [typed, setTyped] = useState('');
  const [completedCount, setCompletedCount] = useState(0);

  const preset = SCRIPT_KEYBOARDS.find((s) => s.id === scriptId) || SCRIPT_KEYBOARDS[0];
  const drill = preset.drills[drillIdx % preset.drills.length];
  const isMatch = typed === drill.prompt;

  useEffect(() => {
    dbGetAll<{id: string; kind?: string; completed?: number}>('toolState').then((all) => {
      const rec = all.find((x) => x.id === 'b11_kbd_progress');
      if (rec?.completed) setCompletedCount(rec.completed);
    });
  }, []);

  const recordWin = async () => {
    const next = completedCount + 1;
    setCompletedCount(next);
    await dbPut('toolState', {id: 'b11_kbd_progress', kind: 'b11_kbd_progress', completed: next});
    setDrillIdx((i) => i + 1);
    setTyped('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Provides interactive on-screen script keyboards and typing exercises. Does not install or modify your Android/desktop OS system keyboard.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <div className="flex flex-wrap gap-1.5">
            {SCRIPT_KEYBOARDS.map((s) => (
              <button key={s.id} type="button" onClick={() => { setScriptId(s.id); setDrillIdx(0); setTyped(''); }} className={`px-3 py-1.5 rounded-lg border font-medium ${scriptId === s.id ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border-slate-300 dark:border-slate-700'}`}>{s.name}</button>
            ))}
          </div>
          <span className="font-mono">Drills Completed: <strong>{completedCount}</strong></span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div>Target Word: <strong className="text-xl ml-1" dir={preset.rtl ? 'rtl' : 'ltr'}>{drill.prompt}</strong> <span className="text-slate-500 ml-2">({drill.hint})</span></div>
            <button type="button" onClick={() => setTyped('')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Clear</button>
          </div>
          <input dir={preset.rtl ? 'rtl' : 'ltr'} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type with OS keyboard or tap virtual keys below..." className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-base" />
          {isMatch && (
            <div className="flex items-center justify-between p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300">
              <strong>Exact match!</strong>
              <button type="button" onClick={recordWin} className="px-3 py-1 rounded bg-emerald-600 text-white font-semibold">Next Drill →</button>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          {preset.rows.map((row, ri) => (
            <div key={ri} className="flex flex-wrap gap-1.5">
              {row.map((k) => (
                <button key={k.char} type="button" onClick={() => setTyped((t) => t + k.char)} className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-blue-950/30 text-center min-w-[44px]">
                  <div className="text-base font-bold">{k.char}</div>
                  <div className="text-[9px] font-mono text-slate-400">{k.latin}</div>
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1047 LANGUAGE SUBTITLE TRANSLATOR (SRT & VTT)
// =========================================================================
const SubtitleTranslatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rawSub, setRawSub] = useState('1\n00:00:01,000 --> 00:00:03,500\nWelcome to the safety briefing.\n\n2\n00:00:04,000 --> 00:00:07,000\nPlease locate the nearest exit.');
  const [tgtLang, setTgtLang] = useState('es');
  const [outputSub, setOutputSub] = useState('');
  const [cueStart, setCueStart] = useState(0);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const CUE_BATCH = 30;
  const parsed = useMemo(() => parseSubtitleFile(rawSub), [rawSub]);
  const batchCues = parsed.cues.slice(cueStart, cueStart + CUE_BATCH);

  const translateCues = async () => {
    setBusy(true);
    setStatus('');
    const nextCues = [];
    for (const c of batchCues) {
      const res = await translateTextViaService({text: c.text, sourceLang: 'auto', targetLang: tgtLang, mode: 'auto'});
      if (!res.ok) { setStatus(res.error); setBusy(false); return; }
      nextCues.push({...c, text: res.translatedText});
    }
    const serialized = serializeSubtitleFile({format: parsed.format, headerLine: parsed.headerLine, cues: nextCues});
    setOutputSub(serialized);
    setBusy(false);
    setStatus(`Translated cues ${cueStart + 1}–${cueStart + nextCues.length} of ${parsed.cues.length} (${parsed.format.toUpperCase()} timestamps preserved).`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={outputSub}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <input type="file" accept=".srt,.vtt" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setCueStart(0); setRawSub(await f.text()); } }} />
          <span className="font-mono text-slate-500">Detected: {parsed.format.toUpperCase()} ({parsed.cues.length} cues)</span>
          <select value={tgtLang} onChange={(e) => setTgtLang(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 ml-auto">
            {SUPPORTED_LANG_OPTIONS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
          </select>
          <button type="button" disabled={busy || batchCues.length === 0} onClick={translateCues} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-40">{busy ? 'Translating...' : `Translate Cues (${batchCues.length})`}</button>
          <button type="button" disabled={!outputSub} onClick={() => downloadText(outputSub, `subtitles-${tgtLang}.${parsed.format}`)} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Export .{parsed.format}</button>
        </div>
        {parsed.cues.length > CUE_BATCH && (
          <div className="flex flex-wrap gap-2 items-center font-mono text-[11px]">
            <span>Batch Window: Cues {cueStart + 1}–{Math.min(parsed.cues.length, cueStart + CUE_BATCH)} / {parsed.cues.length}</span>
            <button type="button" disabled={cueStart === 0} onClick={() => setCueStart((s) => Math.max(0, s - CUE_BATCH))} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">← Prev {CUE_BATCH}</button>
            <button type="button" disabled={cueStart + CUE_BATCH >= parsed.cues.length} onClick={() => setCueStart((s) => s + CUE_BATCH)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Next {CUE_BATCH} →</button>
          </div>
        )}
        {status && <p className="font-mono text-slate-500">{status}</p>}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <textarea rows={9} value={rawSub} onChange={(e) => setRawSub(e.target.value)} className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
          <textarea rows={9} readOnly value={outputSub} placeholder="Translated SRT/VTT preserves numbers and timestamps..." className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1048 BILINGUAL DOCUMENT BUILDER
// =========================================================================
const BilingualDocumentBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [title, setTitle] = useState('Emergency Shelter Guide');
  const [srcLabel, setSrcLabel] = useState('English');
  const [tgtLabel, setTgtLabel] = useState('Spanish');
  const [leftText, setLeftText] = useState('Stay calm and follow local instructions.\nCarry essential identification and water.');
  const [rightText, setRightText] = useState('Mantenga la calma y siga las instrucciones locales.\nLleve identificación esencial y agua.');

  const leftParas = leftText.split('\n');
  const rightParas = rightText.split('\n');
  const count = Math.max(leftParas.length, rightParas.length);
  const pairs = Array.from({length: count}, (_, i) => ({original: leftParas[i] || '', translated: rightParas[i] || ''}));

  const exportPdf = async () => {
    const bytes = await exportBilingualPdf({title, sourceLang: srcLabel, targetLang: tgtLabel, pairs});
    downloadBlob(new Blob([bytes as unknown as BlobPart], {type: 'application/pdf'}), 'bilingual-document.pdf');
  };

  const exportDocx = async () => {
    const bytes = await exportBilingualDocxBytes({title, sourceLang: srcLabel, targetLang: tgtLabel, pairs});
    downloadBlob(
      new Blob([bytes as unknown as BlobPart], {type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}),
      'bilingual-document.docx'
    );
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Pairs original and translated lines side-by-side. Always verify line-by-line alignment manually before printing or exporting.">
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Document Title" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <input value={srcLabel} onChange={(e) => setSrcLabel(e.target.value)} placeholder="Source Label" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <input value={tgtLabel} onChange={(e) => setTgtLabel(e.target.value)} placeholder="Target Label" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <textarea rows={5} value={leftText} onChange={(e) => setLeftText(e.target.value)} placeholder="Original paragraphs (one per line)..." className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <textarea rows={5} value={rightText} onChange={(e) => setRightText(e.target.value)} placeholder="Translated paragraphs (one per line)..." className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={exportPdf} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Export Bilingual PDF</button>
          <button type="button" onClick={exportDocx} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">Export Parallel DOCX</button>
          <button type="button" onClick={() => downloadText(pairs.map((p, i) => `[${i + 1}] ${srcLabel}: ${p.original}\n    ${tgtLabel}: ${p.translated}`).join('\n\n'), 'bilingual-document.txt')} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export Parallel TXT</button>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1049 TRANSLATION GLOSSARY MANAGER
// =========================================================================
const GlossaryManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [terms, setTerms] = useState<GlossaryTerm[]>([]);
  const [sourceTerm, setSourceTerm] = useState('');
  const [targetTerm, setTargetTerm] = useState('');
  const [sourceLang, setSourceLang] = useState('en');
  const [targetLang, setTargetLang] = useState('es');
  const [context, setContext] = useState('');
  const [notes, setNotes] = useState('');
  const [importMsg, setImportMsg] = useState('');

  useEffect(() => {
    dbGetAll<GlossaryTerm>('toolState').then((all) => setTerms(all.filter((x) => x.kind === 'b11_lang_glossary')));
  }, []);

  const addTerm = async () => {
    if (!sourceTerm.trim() || !targetTerm.trim()) return;
    const rec: GlossaryTerm = {
      id: uid('gls'),
      kind: 'b11_lang_glossary',
      sourceTerm: sourceTerm.trim(),
      targetTerm: targetTerm.trim(),
      sourceLang,
      targetLang,
      context: context.trim(),
      notes: notes.trim(),
      updatedAt: Date.now(),
    };
    await dbPut('toolState', rec);
    setTerms((p) => [rec, ...p]);
    setSourceTerm('');
    setTargetTerm('');
    setContext('');
    setNotes('');
  };

  const handleImportFile = async (f: File) => {
    try {
      const text = await f.text();
      const parsed = parseGlossaryImport(text, sourceLang, targetLang);
      if (parsed.length === 0) {
        setImportMsg('No valid glossary rows found in file.');
        return;
      }
      for (const item of parsed) await dbPut('toolState', item);
      setTerms((prev) => {
        const byKey = new Map(prev.map((x) => [`${x.sourceLang}|${x.targetLang}|${x.sourceTerm.toLowerCase()}`, x]));
        for (const item of parsed) {
          byKey.set(`${item.sourceLang}|${item.targetLang}|${item.sourceTerm.toLowerCase()}`, item);
        }
        return Array.from(byKey.values());
      });
      setImportMsg(`Imported ${parsed.length} glossary entry(ies) from ${f.name}.`);
    } catch (e) {
      setImportMsg(e instanceof Error ? e.message : 'Unable to parse glossary import.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Terms saved here integrate directly with Language Translator (#1026) to highlight and apply preferred terminology.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input value={sourceTerm} onChange={(e) => setSourceTerm(e.target.value)} placeholder="Source term (e.g. emergency)" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={targetTerm} onChange={(e) => setTargetTerm(e.target.value)} placeholder="Preferred target term" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={sourceLang} onChange={(e) => setSourceLang(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {SUPPORTED_LANG_OPTIONS.map((l) => <option key={l.code} value={l.code}>Src: {l.code}</option>)}
          </select>
          <select value={targetLang} onChange={(e) => setTargetLang(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {SUPPORTED_LANG_OPTIONS.map((l) => <option key={l.code} value={l.code}>Tgt: {l.code}</option>)}
          </select>
          <button type="button" onClick={addTerm} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">Add Term</button>
          <input value={context} onChange={(e) => setContext(e.target.value)} placeholder="Domain / context (e.g. Medical, Legal)..." className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Usage notes (register, gender, pluralization)..." className="sm:col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <button type="button" onClick={() => downloadText(JSON.stringify(terms, null, 2), 'translation-glossary.json', 'application/json')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export JSON</button>
          <button type="button" onClick={() => downloadText(['source,target,srcLang,tgtLang,context,notes', ...terms.map((t) => `"${t.sourceTerm}","${t.targetTerm}","${t.sourceLang}","${t.targetLang}","${t.context}","${t.notes || ''}"`)].join('\n'), 'translation-glossary.csv', 'text/csv')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
          <label className="px-3 py-1.5 rounded border border-blue-500 text-blue-600 font-semibold cursor-pointer">
            Import JSON / CSV
            <input type="file" accept=".json,.csv,.txt" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleImportFile(f); }} />
          </label>
          {importMsg && <span className="font-mono text-emerald-600">{importMsg}</span>}
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {terms.map((t) => (
            <div key={t.id} className="p-3 flex justify-between items-center gap-2">
              <div>
                <span className="font-mono text-[10px] text-slate-400 mr-2">[{t.sourceLang}→{t.targetLang}]</span>
                <strong>{t.sourceTerm}</strong> → <strong className="text-blue-600">{t.targetTerm}</strong>
                {t.context && <span className="text-slate-500 ml-2">({t.context})</span>}
                {t.notes && <div className="text-[11px] text-slate-500 mt-0.5">Note: {t.notes}</div>}
              </div>
              <button type="button" onClick={async () => { await dbDelete('toolState', t.id); setTerms((p) => p.filter((x) => x.id !== t.id)); }} className="text-rose-600">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #1050 LANGUAGE TRANSLATION DASHBOARD
// =========================================================================
const LanguageDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [counts, setCounts] = useState({history: 0, glossary: 0, vocab: 0, phrasebook: 0});
  const caps = useMemo(() => detectOnDeviceTranslationSupport(), []);
  const langTools = useMemo(() => TOOLS_BATCH_11.filter((t) => t.suiteId === 'suite-41' && t.componentKey !== 'b11-1050'), []);

  useEffect(() => {
    Promise.all([dbGetAll<{kind?: string}>('toolState'), dbGetAll<{kind?: string}>('study')]).then(([ts, st]) => {
      setCounts({
        history: ts.filter((x) => x.kind === 'b11_lang_history').length,
        glossary: ts.filter((x) => x.kind === 'b11_lang_glossary').length,
        vocab: st.filter((x) => x.kind === 'b8_vocab_entry').length,
        phrasebook: st.filter((x) => x.kind === 'b8_phrasebook_entry').length,
      });
    });
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Consolidated launcher for translation, speech/OCR/document/subtitle translation, scripts, Unicode inspection, and saved Education language assets.">
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Translations</div><div className="text-xl font-bold">{counts.history}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Glossary Terms</div><div className="text-xl font-bold">{counts.glossary}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Vocab (#717)</div><div className="text-xl font-bold">{counts.vocab}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Phrasebook (#719)</div><div className="text-xl font-bold">{counts.phrasebook}</div></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-wrap gap-2 items-center">
          <span className="font-mono text-slate-500">On-Device Translator API: <strong>{caps.translatorApi ? 'Ready' : 'Browser unsupported'}</strong> · Connection: <strong>{navigator.onLine ? 'Online' : 'Offline'}</strong></span>
          {onOpenTool && (
            <div className="flex flex-wrap gap-2 ml-auto">
              <button type="button" onClick={() => onOpenTool('b8-717-vocabulary-notebook')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">#717 Vocab</button>
              <button type="button" onClick={() => onOpenTool('b8-719-language-phrasebook')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">#719 Phrasebook</button>
              <button type="button" onClick={() => onOpenTool('b8-787-text-to-speech-reader')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">#787 TTS</button>
              <button type="button" onClick={() => onOpenTool('b8-788-speech-to-text-notepad')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">#788 STT</button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {langTools.map((t) => (
            <button key={t.id} type="button" onClick={() => onOpenTool?.(t.id)} className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 hover:border-blue-500 transition space-y-1">
              <div className="flex justify-between items-center"><span className="font-mono text-[10px] text-slate-400">#{t.batchNumber}</span><span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{t.availability}</span></div>
              <div className="font-bold text-sm">{t.name}</div>
              <div className="text-slate-500 line-clamp-2">{t.description}</div>
            </button>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch11LangPartB(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b11-1039': return <SynonymAntonymFinderTool {...props} />;
    case 'b11-1040': return <LanguageVocabTestTool {...props} />;
    case 'b11-1041': return <TranslationComparatorTool {...props} />;
    case 'b11-1042': return <MultilingualNormaliserTool {...props} />;
    case 'b11-1043': return <RtlTextFormatterTool {...props} />;
    case 'b11-1044': return <CharacterInspectorTool {...props} />;
    case 'b11-1045': return <LocaleDateNumberFormatterTool {...props} />;
    case 'b11-1046': return <MultilingualKeyboardPracticeTool {...props} />;
    case 'b11-1047': return <SubtitleTranslatorTool {...props} />;
    case 'b11-1048': return <BilingualDocumentBuilderTool {...props} />;
    case 'b11-1049': return <GlossaryManagerTool {...props} />;
    case 'b11-1050': return <LanguageDashboardTool {...props} />;
    default: return null;
  }
}
