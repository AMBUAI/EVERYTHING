import React, {useMemo, useState} from 'react';
import {diffLines, diffWords} from 'diff';
import {ToolShell} from '../../components/ui/ToolShell';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {
  analyzeWordsMetrics,
  convertTextCase,
  convertToSlug,
  reverseTextByMode,
  type CaseMode,
  type ReverseMode,
} from './textEngines';

export const WordCounterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const DEFAULT_TEXT = 'EVERYTHING runs offline-first in your browser. Paste or type any document here to inspect counts immediately.';
  const [text, setText] = useState(DEFAULT_TEXT);

  const stats = useMemo(() => analyzeWordsMetrics(text), [text]);
  const copySummary = `Words: ${stats.words} | Characters: ${stats.chars} (no spaces: ${stats.charsNoSpaces}) | Sentences: ${stats.sentences} | Paragraphs: ${stats.paragraphs} | Lines: ${stats.lines}`;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Counts words, total/non-space characters, sentences, paragraphs, lines, and estimated reading (~200 wpm) and speaking (~130 wpm) times locally."
      copyText={copySummary}
      onReset={() => setText('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type or paste text..." className="w-full p-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono tabular-nums">
          {[
            ['Words', stats.words],
            ['Characters', stats.chars],
            ['No Spaces', stats.charsNoSpaces],
            ['Sentences', stats.sentences],
            ['Paragraphs', stats.paragraphs],
            ['Lines', stats.lines],
            ['Reading (~200 wpm)', `${Math.ceil(stats.readMin * 60)}s (${stats.readMin.toFixed(1)}m)`],
            ['Speaking (~130 wpm)', `${Math.ceil(stats.speakMin * 60)}s (${stats.speakMin.toFixed(1)}m)`],
          ].map(([l, v]) => (
            <div key={String(l)} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">{l}</div>
              <div className="font-bold text-base mt-0.5">{v}</div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

export const ReadabilityTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('Clear technical documentation helps readers verify calculations quickly without ambiguity.');

  const analysis = useMemo(() => {
    const wordsArr = text.trim() ? text.trim().split(/\s+/) : [];
    const words = wordsArr.length || 1;
    const sentences = Math.max(1, text.split(/[.!?]+/).filter((s) => s.trim()).length);
    const countSyl = (w: string) => {
      const clean = w.toLowerCase().replace(/[^a-z]/g, '');
      if (clean.length <= 3) return clean ? 1 : 0;
      const m = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').match(/[aeiouy]{1,2}/g);
      return Math.max(1, m ? m.length : 1);
    };
    const syllables = wordsArr.reduce((s, w) => s + countSyl(w), 0);
    const complexWords = wordsArr.filter((w) => countSyl(w) >= 3).length;
    const fleschEase = 206.835 - 1.015 * (words / sentences) - 84.6 * (syllables / words);
    const fkGrade = 0.39 * (words / sentences) + 11.8 * (syllables / words) - 15.59;
    const fog = 0.4 * (words / sentences + 100 * (complexWords / words));

    const scripts: Record<string, number> = {Latin: 0, Digits: 0, CJK: 0, Cyrillic: 0, Arabic: 0, Devanagari: 0, EmojiOther: 0};
    for (const ch of text) {
      if (/\p{Script=Latin}/u.test(ch)) scripts.Latin++;
      else if (/[0-9]/.test(ch)) scripts.Digits++;
      else if (/\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}/u.test(ch)) scripts.CJK++;
      else if (/\p{Script=Cyrillic}/u.test(ch)) scripts.Cyrillic++;
      else if (/\p{Script=Arabic}/u.test(ch)) scripts.Arabic++;
      else if (/\p{Script=Devanagari}/u.test(ch)) scripts.Devanagari++;
      else if (!/\s/.test(ch)) scripts.EmojiOther++;
    }
    return {fleschEase, fkGrade, fog, syllables, scripts};
  }, [text]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Computes Flesch Reading Ease, Flesch-Kincaid Grade Level, Gunning Fog index, estimated syllables, and Unicode script breakdown."
      copyText={`Flesch Ease: ${analysis.fleschEase.toFixed(1)}, FK Grade: ${analysis.fkGrade.toFixed(1)}, Gunning Fog: ${analysis.fog.toFixed(1)}`}
      onReset={() => setText('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Flesch Reading Ease</div><div className="font-bold text-base">{analysis.fleschEase.toFixed(1)}</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Flesch-Kincaid Grade</div><div className="font-bold text-base">{analysis.fkGrade.toFixed(1)}</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Gunning Fog</div><div className="font-bold text-base">{analysis.fog.toFixed(1)}</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Est. Syllables</div><div className="font-bold text-base">{analysis.syllables}</div></div>
        </div>
        <div className="flex flex-wrap gap-3 text-xs font-mono text-slate-600 dark:text-slate-400">
          {Object.entries(analysis.scripts).map(([k, v]) => <span key={k}>{k}: <strong>{v}</strong></span>)}
        </div>
      </div>
    </ToolShell>
  );
};

export const CaseConverterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('convert the quick brown fox into clean case');
  const [activeMode, setActiveMode] = useState<CaseMode>('title');

  const modes: Array<{id: CaseMode; label: string}> = [
    {id: 'upper', label: 'UPPERCASE'},
    {id: 'lower', label: 'lowercase'},
    {id: 'title', label: 'Title Case'},
    {id: 'capitalized', label: 'Capitalised Words'},
    {id: 'sentence', label: 'Sentence case'},
    {id: 'alternating', label: 'aLtErNaTiNg'},
    {id: 'camel', label: 'camelCase'},
    {id: 'snake', label: 'snake_case'},
    {id: 'kebab', label: 'kebab-case'},
  ];

  const converted = useMemo(() => convertTextCase(text, activeMode), [text, activeMode]);

  const applyTransform = (mode: CaseMode) => {
    setActiveMode(mode);
    setText(convertTextCase(text, mode));
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Converts text across UPPERCASE, lowercase, Title Case, Capitalised Words, Sentence case, alternating case, camelCase, snake_case, and kebab-case."
      copyText={converted || text}
      onReset={() => setText('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Enter text to transform..." className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
        <div className="flex flex-wrap gap-2 text-xs">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => applyTransform(m.id)}
              className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium transition-colors ${activeMode === m.id ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700'}`}
            >
              {m.label}
            </button>
          ))}
        </div>
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono">
          <div className="text-slate-500 mb-1">Live Preview ({modes.find((m) => m.id === activeMode)?.label})</div>
          <div className="text-sm whitespace-pre-wrap break-words">{converted || '(empty)'}</div>
        </div>
      </div>
    </ToolShell>
  );
};

export const ReverseTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('Hello World from EVERYTHING\nSecond line stays intact');
  const [mode, setMode] = useState<ReverseMode>('chars');

  const revChars = useMemo(() => reverseTextByMode(text, 'chars'), [text]);
  const revWords = useMemo(() => reverseTextByMode(text, 'words'), [text]);
  const revLines = useMemo(() => reverseTextByMode(text, 'lines'), [text]);
  const activeOut = mode === 'chars' ? revChars : mode === 'words' ? revWords : revLines;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Reverses Unicode characters cleanly by code point, reverses word order while keeping lines, or flips the sequence of lines."
      copyText={activeOut}
      onReset={() => setText('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-2 text-xs">
          {([
            ['chars', 'Reverse Characters'],
            ['words', 'Reverse Words'],
            ['lines', 'Reverse Order of Lines'],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" onClick={() => setMode(id)} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${mode === id ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>
              {label}
            </button>
          ))}
        </div>
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type or paste text to reverse..." className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-sm whitespace-pre-wrap break-words">
          <div className="text-xs text-slate-500 mb-1">Active Mode Output</div>
          {activeOut || '(empty)'}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 font-mono text-xs">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500 mb-1">Characters Reversed</div><div className="whitespace-pre-wrap break-words">{revChars}</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500 mb-1">Words Reversed</div><div className="whitespace-pre-wrap break-words">{revWords}</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500 mb-1">Lines Order Reversed</div><div className="whitespace-pre-wrap break-words">{revLines}</div></div>
        </div>
      </div>
    </ToolShell>
  );
};

export const LineTools: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('banana\napple\n\ncherry\napple\n  date  ');
  const lines = () => text.split(/\r?\n/);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Applies fast line-by-line sorting (A→Z, Z→A, length), deduplication, blank-line removal, and whitespace normalization in place."
      copyText={text}
      onReset={() => setText('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        <div className="flex flex-wrap gap-2 text-xs">
          <button type="button" onClick={() => setText(lines().sort((a, b) => a.localeCompare(b)).join('\n'))} className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 font-medium">Sort A→Z</button>
          <button type="button" onClick={() => setText(lines().sort((a, b) => b.localeCompare(a)).join('\n'))} className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 font-medium">Sort Z→A</button>
          <button type="button" onClick={() => setText(lines().sort((a, b) => a.length - b.length).join('\n'))} className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 font-medium">Sort by Length</button>
          <button type="button" onClick={() => setText([...new Set(lines())].join('\n'))} className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 font-medium">Deduplicate</button>
          <button type="button" onClick={() => setText(lines().filter((l) => l.trim().length > 0).join('\n'))} className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 font-medium">Remove Blank Lines</button>
          <button type="button" onClick={() => setText(lines().map((l) => l.trim().replace(/\s+/g, ' ')).join('\n'))} className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 font-medium">Clean Whitespace</button>
        </div>
      </div>
    </ToolShell>
  );
};

export const FindReplaceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('Order #101 shipped on 2026-01-12.\nOrder #102 pending on 2026-01-15.\nReorder test item.');
  const [find, setFind] = useState('#(\\d+)');
  const [rep, setRep] = useState('ID-$1');
  const [useRegex, setUseRegex] = useState(true);
  const [caseSens, setCaseSens] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);

  const {output, count, err} = useMemo(() => {
    if (!find) return {output: text, count: 0, err: ''};
    try {
      const flags = caseSens ? 'g' : 'gi';
      let pattern = useRegex ? find : find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (wholeWord) pattern = `\\b(?:${pattern})\\b`;
      const re = new RegExp(pattern, flags);
      const matches = text.match(re);
      return {output: text.replace(re, rep), count: matches ? matches.length : 0, err: ''};
    } catch (e) {
      return {output: text, count: 0, err: e instanceof Error ? e.message : 'Invalid regex pattern'};
    }
  }, [text, find, rep, useRegex, caseSens, wholeWord]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Searches and replaces text with optional regular expressions, capture groups ($1), case sensitivity, and whole-word boundary matching."
      copyText={output}
      onReset={() => { setText(''); setFind(''); setRep(''); setUseRegex(false); setCaseSens(false); setWholeWord(false); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input type="text" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find..." className="h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
          <input type="text" value={rep} onChange={(e) => setRep(e.target.value)} placeholder="Replace with..." className="h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="inline-flex items-center gap-1.5 min-h-[36px]"><input type="checkbox" checked={useRegex} onChange={(e) => setUseRegex(e.target.checked)} /> Regex</label>
          <label className="inline-flex items-center gap-1.5 min-h-[36px]"><input type="checkbox" checked={caseSens} onChange={(e) => setCaseSens(e.target.checked)} /> Case sensitive</label>
          <label className="inline-flex items-center gap-1.5 min-h-[36px]"><input type="checkbox" checked={wholeWord} onChange={(e) => setWholeWord(e.target.checked)} /> Whole word</label>
          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">Matches: <strong>{count}</strong></span>
          {err && <span className="text-rose-600 font-medium">{err}</span>}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
          <textarea rows={7} readOnly value={output} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs" />
        </div>
      </div>
    </ToolShell>
  );
};

export const DiffViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [a, setA] = useState('alpha\nbeta\ngamma\ndelta');
  const [b, setB] = useState('alpha\nbeta updated\ngamma\nepsilon');
  const [mode, setMode] = useState<'lines' | 'words'>('lines');
  const parts = useMemo(() => (mode === 'lines' ? diffLines(a, b) : diffWords(a, b)), [a, b, mode]);

  const summary = useMemo(() => {
    let added = 0;
    let removed = 0;
    let unchanged = 0;
    for (const p of parts) {
      const units = mode === 'lines' ? (p.count ?? p.value.split('\n').filter(Boolean).length) : p.value.trim().split(/\s+/).filter(Boolean).length;
      if (p.added) added += units;
      else if (p.removed) removed += units;
      else unchanged += units;
    }
    return {added, removed, unchanged};
  }, [parts, mode]);

  const plainDiff = parts.map((p) => `${p.added ? '+ ' : p.removed ? '- ' : '  '}${p.value}`).join('');

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Compares two text blocks side by side using line-level or word-level Myers diffing, highlighting insertions, deletions, and counts."
      copyText={plainDiff}
      onReset={() => { setA(''); setB(''); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex gap-2">
            <button type="button" onClick={() => setMode('lines')} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${mode === 'lines' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Line Diff</button>
            <button type="button" onClick={() => setMode('words')} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${mode === 'words' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Word Diff</button>
          </div>
          <div className="flex gap-3 font-mono tabular-nums">
            <span className="text-emerald-700 dark:text-emerald-400">+{summary.added} added</span>
            <span className="text-rose-700 dark:text-rose-400">-{summary.removed} removed</span>
            <span className="text-slate-500">{summary.unchanged} unchanged</span>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <textarea rows={5} value={a} onChange={(e) => setA(e.target.value)} placeholder="Original text A..." className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
          <textarea rows={5} value={b} onChange={(e) => setB(e.target.value)} placeholder="Modified text B..." className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        </div>
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs whitespace-pre-wrap break-words">
          {parts.map((p, i) => (
            <span key={i} className={p.added ? 'bg-emerald-200/70 dark:bg-emerald-900/60 text-emerald-950 dark:text-emerald-100' : p.removed ? 'bg-rose-200/70 dark:bg-rose-900/60 text-rose-950 dark:text-rose-100 line-through' : ''}>
              {p.value}
            </span>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

export const JoinSplitSlugTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('Offline Utility Workbench 2026!');
  const [delim, setDelim] = useState(',');
  const slug = convertToSlug(text);
  const joined = text.split(/\r?\n/).filter(Boolean).join(delim);
  const splitOut = text.split(delim || ' ').join('\n');

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Normalizes accents to produce clean URL slugs, joins non-empty lines with a custom delimiter, and splits delimited strings into lines."
      copyText={slug}
      onReset={() => setText('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        <div className="flex items-center gap-2 text-xs">
          <span>Delimiter:</span>
          <input type="text" value={delim} onChange={(e) => setDelim(e.target.value)} className="w-24 h-10 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>
        <div className="space-y-2 font-mono text-xs">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><span className="text-slate-500">URL Slug: </span><strong>{slug}</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><span className="text-slate-500">Joined lines: </span>{joined}</div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 whitespace-pre-wrap"><div className="text-slate-500 mb-1">Split by &quot;{delim}&quot;:</div>{splitOut}</div>
        </div>
      </div>
    </ToolShell>
  );
};

export const LoremGeneratorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<'lorem' | 'randomWords'>('lorem');
  const [paras, setParas] = useState(2);
  const [wordCount, setWordCount] = useState(30);
  const [seed, setSeed] = useState(1);

  const LOREM = [
    'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.',
    'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt.',
    'Curabitur pretium tincidunt lacus. Nulla gravida orci a odio. Nullam varius, turpis et commodo pharetra, est eros bibendum elit, nec luctus magna felis sollicitudin mauris.',
    'Integer in mauris eu nibh euismod gravida. Duis ac tellus et risus vulputate vehicula. Donec lobortis risus a elit. Etiam tempor. Ut ullamcorper, ligula eu tempor congue.',
  ];
  const WORDS = ['alpha', 'vector', 'signal', 'quantum', 'matrix', 'cipher', 'horizon', 'vertex', 'orbit', 'beacon', 'prism', 'module', 'stream', 'archive', 'delta', 'photon', 'relay', 'atlas', 'lattice', 'zenith'];

  const output = useMemo(() => {
    if (mode === 'lorem') {
      return Array.from({length: Math.min(12, Math.max(1, paras))}, (_, i) => LOREM[i % LOREM.length]).join('\n\n');
    }
    const buf = new Uint32Array(Math.min(200, Math.max(5, wordCount)));
    crypto.getRandomValues(buf);
    const chosen = Array.from(buf, (v) => WORDS[v % WORDS.length]);
    return chosen.join(' ') + '.';
  }, [mode, paras, wordCount, seed]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Generates placeholder Lorem Ipsum paragraphs or cryptographically randomized dummy word blocks offline for layout testing."
      copyText={output}
      onReset={() => { setParas(2); setWordCount(30); setSeed((s) => s + 1); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <button type="button" onClick={() => setMode('lorem')} className={`min-h-[44px] px-3 py-1.5 rounded-lg font-medium ${mode === 'lorem' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Lorem Ipsum</button>
          <button type="button" onClick={() => setMode('randomWords')} className={`min-h-[44px] px-3 py-1.5 rounded-lg font-medium ${mode === 'randomWords' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Random Text Words</button>
          {mode === 'lorem' ? (
            <label className="flex items-center gap-2">Paragraphs:<input type="number" min={1} max={12} value={paras} onChange={(e) => setParas(Number(e.target.value))} className="w-20 h-10 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          ) : (
            <>
              <label className="flex items-center gap-2">Words:<input type="number" min={5} max={200} value={wordCount} onChange={(e) => setWordCount(Number(e.target.value))} className="w-20 h-10 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <button type="button" onClick={() => setSeed((s) => s + 1)} className="min-h-[44px] px-3 py-1.5 rounded-lg bg-blue-600 text-white font-medium">Regenerate</button>
            </>
          )}
        </div>
        <textarea rows={7} readOnly value={output} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
      </div>
    </ToolShell>
  );
};
