import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  analyzeCharactersDetailed,
  asciiCodesToText,
  base64DecodeUtf8,
  base64EncodeUtf8,
  binaryUtf8ToText,
  calcReadingDuration,
  cleanTextSelective,
  convertBinaryNumberFormat,
  convertToSlug,
  decodeHtmlEntities,
  deduplicateLines,
  encodeHtmlEntities,
  formatIndentation,
  hexUtf8ToText,
  inspectAndConvertLineBreaks,
  NATO_ALPHABET,
  natoWordsToText,
  prepareSpeechScript,
  sortTextLines,
  textToAsciiStrict,
  textToBinaryUtf8,
  textToHexUtf8,
  textToNatoWords,
  urlCodec,
  visualizeWhitespaceChars,
  type SortMode,
} from './textEngines';

export const CharCounterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('Café 2026! Ready — 100% offline.');
  const [charLimit, setCharLimit] = useState('280');

  const stats = useMemo(() => analyzeCharactersDetailed(text), [text]);
  const limitNum = Number(charLimit);
  const remaining = Number.isFinite(limitNum) && limitNum > 0 ? limitNum - stats.total : null;
  const copySummary = `Total: ${stats.total} | No Spaces: ${stats.noSpaces} | Letters: ${stats.letters} | Digits: ${stats.digits} | Whitespace: ${stats.whitespace} | Punctuation: ${stats.punctuation} | Special: ${stats.special} | UTF-8 Bytes: ${stats.utf8Bytes}`;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Breaks down characters into total, without-spaces, letters, digits, whitespace, punctuation, emoji/symbols, plus exact UTF-8 byte count and target limits."
      copyText={copySummary}
      onReset={() => setText('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <label className="font-semibold text-slate-600 dark:text-slate-400">Input Text</label>
          <div className="flex items-center gap-2">
            <span className="text-slate-500">Target limit:</span>
            <input type="number" min={0} value={charLimit} onChange={(e) => setCharLimit(e.target.value)} className="w-24 h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            {remaining !== null && (
              <span className={`font-mono tabular-nums font-semibold ${remaining < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                {remaining >= 0 ? `${remaining} left` : `${Math.abs(remaining)} over`}
              </span>
            )}
          </div>
        </div>
        <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type or paste characters..." className="w-full p-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono tabular-nums">
          {[
            ['Total Characters', stats.total],
            ['Without Spaces', stats.noSpaces],
            ['Letters', stats.letters],
            ['Digits', stats.digits],
            ['Whitespace', stats.whitespace],
            ['Punctuation', stats.punctuation],
            ['Special / Emoji', stats.special],
            ['UTF-8 Bytes / UTF-16', `${stats.utf8Bytes} B / ${stats.utf16Length}`],
          ].map(([label, val]) => (
            <div key={String(label)} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">{label}</div>
              <div className="font-bold text-base mt-0.5">{val}</div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

export const RemoveDuplicateLinesTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('Apple\nbanana\napple\n  Banana  \nCherry\ncherry\nDate');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [trimComparison, setTrimComparison] = useState(true);

  const res = useMemo(() => deduplicateLines(text, {caseSensitive, trimComparison}), [text, caseSensitive, trimComparison]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Removes duplicate lines while preserving first-seen order, with options for case-sensitive matching and whitespace trimming during comparison."
      copyText={res.output}
      onReset={() => setText('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap gap-4">
            <label className="inline-flex items-center gap-1.5 min-h-[36px]">
              <input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} />
              Case-sensitive match
            </label>
            <label className="inline-flex items-center gap-1.5 min-h-[36px]">
              <input type="checkbox" checked={trimComparison} onChange={(e) => setTrimComparison(e.target.checked)} />
              Trim whitespace when comparing
            </label>
          </div>
          <div className="flex gap-3 font-mono tabular-nums text-slate-600 dark:text-slate-400">
            <span>Input: <strong>{res.totalLines}</strong></span>
            <span>Unique: <strong>{res.uniqueLines}</strong></span>
            <span className="text-emerald-700 dark:text-emerald-400">Removed: <strong>{res.removedCount}</strong></span>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste lines here..." className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
          <textarea rows={8} readOnly value={res.output} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs" />
        </div>
      </div>
    </ToolShell>
  );
};

export const SortLinesTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('10. Item Ten\n2. Item Two\n1. Item One\nalpha\nBeta\ngamma');
  const [mode, setMode] = useState<SortMode>('az');
  const [caseSensitive, setCaseSensitive] = useState(false);

  const res = useMemo(() => sortTextLines(text, mode, caseSensitive), [text, mode, caseSensitive]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Sorts lines alphabetically (A–Z / Z–A) with optional case sensitivity or numerically (ascending / descending) with clear handling of non-numeric lines."
      copyText={res.output}
      onReset={() => setText('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap gap-2">
            {([
              ['az', 'Alphabetical (A–Z)'],
              ['za', 'Reverse (Z–A)'],
              ['num-asc', 'Numeric Ascending'],
              ['num-desc', 'Numeric Descending'],
            ] as const).map(([id, label]) => (
              <button key={id} type="button" onClick={() => setMode(id)} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${mode === id ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>
                {label}
              </button>
            ))}
          </div>
          {(mode === 'az' || mode === 'za') && (
            <label className="inline-flex items-center gap-1.5 min-h-[36px]">
              <input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} />
              Case-sensitive
            </label>
          )}
        </div>
        {res.nonNumericCount > 0 && (mode === 'num-asc' || mode === 'num-desc') && (
          <p className="text-xs text-amber-700 dark:text-amber-400 font-mono">
            {res.nonNumericCount} non-numeric line entry comparison(s) placed alphabetically after numeric lines.
          </p>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder="One entry per line..." className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
          <textarea rows={8} readOnly value={res.output} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs" />
        </div>
      </div>
    </ToolShell>
  );
};

export const TextCleanerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('  First\u200B line   with   extra   spaces \n\n  Second\u00A0line  \n\n\tThird line   ');
  const [trimLines, setTrimLines] = useState(true);
  const [collapseSpaces, setCollapseSpaces] = useState(true);
  const [removeBlankLines, setRemoveBlankLines] = useState(true);
  const [removeZeroWidth, setRemoveZeroWidth] = useState(true);
  const [normalizeNbsp, setNormalizeNbsp] = useState(true);

  const res = useMemo(
    () => cleanTextSelective(text, {trimLines, collapseSpaces, removeBlankLines, removeZeroWidth, normalizeNbsp}),
    [text, trimLines, collapseSpaces, removeBlankLines, removeZeroWidth, normalizeNbsp]
  );

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Selectively trims line edges, collapses repeated spaces, removes blank lines, strips invisible zero-width/BOM characters, and normalizes NBSP spaces."
      copyText={res.output}
      onReset={() => setText('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-4 text-xs">
          <label className="inline-flex items-center gap-1.5 min-h-[36px]"><input type="checkbox" checked={trimLines} onChange={(e) => setTrimLines(e.target.checked)} /> Trim lines</label>
          <label className="inline-flex items-center gap-1.5 min-h-[36px]"><input type="checkbox" checked={collapseSpaces} onChange={(e) => setCollapseSpaces(e.target.checked)} /> Collapse repeated spaces</label>
          <label className="inline-flex items-center gap-1.5 min-h-[36px]"><input type="checkbox" checked={removeBlankLines} onChange={(e) => setRemoveBlankLines(e.target.checked)} /> Remove blank lines</label>
          <label className="inline-flex items-center gap-1.5 min-h-[36px]"><input type="checkbox" checked={removeZeroWidth} onChange={(e) => setRemoveZeroWidth(e.target.checked)} /> Strip zero-width &amp; BOM chars</label>
          <label className="inline-flex items-center gap-1.5 min-h-[36px]"><input type="checkbox" checked={normalizeNbsp} onChange={(e) => setNormalizeNbsp(e.target.checked)} /> Convert NBSP to regular space</label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-600 dark:text-slate-400">
          <span>Invisible / NBSP characters cleaned: <strong>{res.removedInvisible}</strong></span>
          <button type="button" onClick={() => setText(res.output)} className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-sans font-medium">
            Apply Cleaned Text to Input
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
          <textarea rows={7} readOnly value={res.output} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs" />
        </div>
      </div>
    </ToolShell>
  );
};

export const SlugConverterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('Café Résumé & Precision Guide — 2026 Edition!');
  const [separator, setSeparator] = useState('-');
  const [lowercase, setLowercase] = useState(true);
  const [maxLength, setMaxLength] = useState('80');

  const slug = useMemo(() => {
    const ml = Number(maxLength);
    return convertToSlug(text, {
      separator,
      lowercase,
      maxLength: Number.isFinite(ml) && ml > 0 ? ml : undefined,
    });
  }, [text, separator, lowercase, maxLength]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Diacritics-folds Unicode titles into clean SEO-friendly URL slugs with customizable separators (-, _, .), casing, and maximum character length."
      copyText={slug}
      onReset={() => setText('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Enter title or heading..." className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5">
            <span>Separator:</span>
            {['-', '_', '.'].map((sep) => (
              <button key={sep} type="button" onClick={() => setSeparator(sep)} className={`min-h-[36px] px-3 rounded-lg font-mono font-bold ${separator === sep ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>
                {sep}
              </button>
            ))}
          </div>
          <label className="inline-flex items-center gap-1.5 min-h-[36px]"><input type="checkbox" checked={lowercase} onChange={(e) => setLowercase(e.target.checked)} /> Lowercase</label>
          <label className="flex items-center gap-2">Max length:<input type="number" min={0} value={maxLength} onChange={(e) => setMaxLength(e.target.value)} className="w-20 h-10 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-sm break-all">
          <div className="text-xs text-slate-500 mb-1">Generated URL Slug ({slug.length} chars)</div>
          <strong>{slug || '(empty)'}</strong>
        </div>
      </div>
    </ToolShell>
  );
};

export const TextToBinaryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dir, setDir] = useState<'encode' | 'decode'>('encode');
  const [input, setInput] = useState('Hi!');

  const result = useMemo(() => {
    if (dir === 'encode') return {ok: true as const, data: textToBinaryUtf8(input)};
    return binaryUtf8ToText(input);
  }, [input, dir]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Encodes UTF-8 strings into padded 8-bit binary bytes and decodes 8-bit binary sequences back into valid UTF-8 text with byte-length validation."
      copyText={result.ok ? result.data : ''}
      onReset={() => setInput('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex gap-2 text-xs">
          <button type="button" onClick={() => { setDir('encode'); setInput('Hi!'); }} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${dir === 'encode' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Text → 8-bit Binary (UTF-8)</button>
          <button type="button" onClick={() => { setDir('decode'); setInput('01001000 01101001 00100001'); }} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${dir === 'decode' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>8-bit Binary → Text</button>
        </div>
        <textarea rows={4} value={input} onChange={(e) => setInput(e.target.value)} placeholder={dir === 'encode' ? 'Enter UTF-8 text...' : 'Enter space-separated 8-bit bytes (e.g. 01001000 01101001)...'} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        {!result.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-medium">{result.error}</div>
        ) : (
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs break-all">
            <div className="text-slate-500 mb-1">{dir === 'encode' ? '8-bit UTF-8 Binary Output' : 'Decoded UTF-8 Text'}</div>
            <div className="text-sm">{result.data || '(empty)'}</div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export const TextToHexTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dir, setDir] = useState<'encode' | 'decode'>('encode');
  const [input, setInput] = useState('Café 2026');

  const result = useMemo(() => {
    if (dir === 'encode') return {ok: true as const, data: textToHexUtf8(input)};
    return hexUtf8ToText(input);
  }, [input, dir]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Converts UTF-8 text to space-delimited hexadecimal byte pairs and validates hex sequences back to readable UTF-8 strings."
      copyText={result.ok ? result.data : ''}
      onReset={() => setInput('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex gap-2 text-xs">
          <button type="button" onClick={() => { setDir('encode'); setInput('Café 2026'); }} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${dir === 'encode' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Text → UTF-8 Hex</button>
          <button type="button" onClick={() => { setDir('decode'); setInput('43 61 66 C3 A9'); }} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${dir === 'decode' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Hex → Text</button>
        </div>
        <textarea rows={4} value={input} onChange={(e) => setInput(e.target.value)} placeholder={dir === 'encode' ? 'Enter text...' : 'Enter hex byte pairs (e.g. 48 65 6C 6C 6F)...'} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        {!result.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-medium">{result.error}</div>
        ) : (
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs break-all">
            <div className="text-slate-500 mb-1">{dir === 'encode' ? 'UTF-8 Hex Byte Output' : 'Decoded Text'}</div>
            <div className="text-sm">{result.data || '(empty)'}</div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export const TextToAsciiTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dir, setDir] = useState<'encode' | 'decode'>('encode');
  const [textInput, setTextInput] = useState('Hello!');
  const [codesInput, setCodesInput] = useState('72 101 108 108 111 33');
  const [base, setBase] = useState<10 | 16 | 8>(10);

  const encRes = useMemo(() => textToAsciiStrict(textInput), [textInput]);
  const decRes = useMemo(() => asciiCodesToText(codesInput, base), [codesInput, base]);

  const copyOut = dir === 'encode'
    ? (encRes.ok ? encRes.data.map((r) => (base === 10 ? r.dec : base === 16 ? r.hex : r.oct)).join(' ') : '')
    : (decRes.ok ? decRes.data : '');

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Strictly converts 7-bit ASCII characters (0–127) to and from Decimal, Hexadecimal, and Octal codes, flagging out-of-range non-ASCII inputs."
      copyText={copyOut}
      onReset={() => { setTextInput(''); setCodesInput(''); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex gap-2">
            <button type="button" onClick={() => setDir('encode')} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${dir === 'encode' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>7-bit ASCII → Codes</button>
            <button type="button" onClick={() => setDir('decode')} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${dir === 'decode' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>ASCII Codes → Text</button>
          </div>
          <div className="flex items-center gap-1.5">
            <span>Format:</span>
            {([[10, 'Decimal'], [16, 'Hex'], [8, 'Octal']] as const).map(([b, lbl]) => (
              <button key={b} type="button" onClick={() => setBase(b)} className={`min-h-[36px] px-2.5 rounded-lg font-medium ${base === b ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>{lbl}</button>
            ))}
          </div>
        </div>

        {dir === 'encode' ? (
          <>
            <input type="text" value={textInput} onChange={(e) => setTextInput(e.target.value)} placeholder="Enter strict 7-bit ASCII characters (0–127)..." className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
            {!encRes.ok ? (
              <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-medium">{encRes.error}</div>
            ) : (
              <div className="space-y-3">
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs break-all">
                  <strong>{copyOut || '(empty)'}</strong>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 font-mono text-xs">
                  {encRes.data.slice(0, 48).map((r, i) => (
                    <div key={i} className="p-2 rounded border border-slate-200 dark:border-slate-800 text-center">
                      <div className="font-bold text-sm">{r.char === ' ' ? '␣' : r.char}</div>
                      <div>Dec {r.dec}</div>
                      <div className="text-slate-500">0x{r.hex} · 0{r.oct}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <input type="text" value={codesInput} onChange={(e) => setCodesInput(e.target.value)} placeholder={`Enter space- or comma-separated base-${base} ASCII codes (0–127)...`} className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
            {!decRes.ok ? (
              <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-medium">{decRes.error}</div>
            ) : (
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-sm break-all">
                {decRes.data || '(empty)'}
              </div>
            )}
          </>
        )}
      </div>
    </ToolShell>
  );
};

export const UrlCodecTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [input, setInput] = useState('https://example.org/search?q=hello world&tag=a+b&lang=café');
  const [op, setOp] = useState<'encodeComponent' | 'encodeFull' | 'decode'>('encodeComponent');

  const res = useMemo(() => urlCodec(input, op), [input, op]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Applies RFC-3986 percent encoding (encodeURIComponent for query values, encodeURI for full URLs) and safe URI decoding with malformed-escape reporting."
      copyText={res.ok ? res.data : ''}
      onReset={() => setInput('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-2 text-xs">
          {([
            ['encodeComponent', 'Encode Component (Query Param)'],
            ['encodeFull', 'Encode Full URI'],
            ['decode', 'Decode URL'],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" onClick={() => setOp(id)} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${op === id ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>
              {label}
            </button>
          ))}
        </div>
        <textarea rows={4} value={input} onChange={(e) => setInput(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-medium">{res.error}</div>
        ) : (
          <textarea rows={4} readOnly value={res.data} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs" />
        )}
      </div>
    </ToolShell>
  );
};

export const HtmlEntityCodecTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dir, setDir] = useState<'encode' | 'decode'>('encode');
  const [input, setInput] = useState('<a href="/test?a=1&b=2">Café & "Quotes" ©</a>');
  const [encodeNonAscii, setEncodeNonAscii] = useState(false);

  const output = useMemo(
    () => (dir === 'encode' ? encodeHtmlEntities(input, encodeNonAscii) : decodeHtmlEntities(input)),
    [input, dir, encodeNonAscii]
  );

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Escapes reserved HTML characters (&, <, >, quotes) and optional non-ASCII numeric entities, or decodes named/numeric entities back cleanly."
      copyText={output}
      onReset={() => setInput('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex gap-2">
            <button type="button" onClick={() => setDir('encode')} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${dir === 'encode' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Escape / Encode HTML Entities</button>
            <button type="button" onClick={() => setDir('decode')} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${dir === 'decode' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Decode HTML Entities</button>
          </div>
          {dir === 'encode' && (
            <label className="inline-flex items-center gap-1.5 min-h-[36px]">
              <input type="checkbox" checked={encodeNonAscii} onChange={(e) => setEncodeNonAscii(e.target.checked)} />
              Also encode non-ASCII as &#38;#code;
            </label>
          )}
        </div>
        <textarea rows={4} value={input} onChange={(e) => setInput(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        <textarea rows={4} readOnly value={output} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs" />
      </div>
    </ToolShell>
  );
};

export const Base64CodecTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dir, setDir] = useState<'encode' | 'decode'>('encode');
  const [input, setInput] = useState('EVERYTHING Offline Suite — Café 🚀');
  const [urlSafe, setUrlSafe] = useState(false);
  const [stripPadding, setStripPadding] = useState(false);

  const res = useMemo(() => {
    if (dir === 'encode') return {ok: true as const, data: base64EncodeUtf8(input, urlSafe, stripPadding)};
    return base64DecodeUtf8(input, urlSafe);
  }, [input, dir, urlSafe, stripPadding]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Encodes and decodes Unicode text via UTF-8 Base64 or RFC-4648 Base64URL with optional = padding stripping and validation."
      copyText={res.ok ? res.data : ''}
      onReset={() => setInput('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex gap-2">
            <button type="button" onClick={() => setDir('encode')} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${dir === 'encode' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Encode UTF-8 → Base64</button>
            <button type="button" onClick={() => setDir('decode')} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${dir === 'decode' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Decode Base64 → UTF-8</button>
          </div>
          <div className="flex flex-wrap gap-3">
            <label className="inline-flex items-center gap-1.5 min-h-[36px]"><input type="checkbox" checked={urlSafe} onChange={(e) => setUrlSafe(e.target.checked)} /> URL-safe (Base64URL)</label>
            {dir === 'encode' && urlSafe && (
              <label className="inline-flex items-center gap-1.5 min-h-[36px]"><input type="checkbox" checked={stripPadding} onChange={(e) => setStripPadding(e.target.checked)} /> Strip = padding</label>
            )}
          </div>
        </div>
        <textarea rows={4} value={input} onChange={(e) => setInput(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-medium">{res.error}</div>
        ) : (
          <textarea rows={4} readOnly value={res.data} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs" />
        )}
      </div>
    </ToolShell>
  );
};

export const NatoPhoneticTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dir, setDir] = useState<'encode' | 'decode'>('encode');
  const [textInput, setTextInput] = useState('SOS 2026');
  const [natoInput, setNatoInput] = useState('Sierra Oscar Sierra / Two Zero Two Six');

  const encoded = useMemo(() => textToNatoWords(textInput), [textInput]);
  const decoded = useMemo(() => natoWordsToText(natoInput), [natoInput]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Converts alphanumeric messages bidirectionally with the standardized ICAO / NATO phonetic alphabet (Alfa through Zulu, digits Zero–Nine)."
      copyText={dir === 'encode' ? encoded : decoded.decoded}
      onReset={() => { setTextInput(''); setNatoInput(''); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex gap-2 text-xs">
          <button type="button" onClick={() => setDir('encode')} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${dir === 'encode' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Text → NATO Words</button>
          <button type="button" onClick={() => setDir('decode')} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${dir === 'decode' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>NATO Words → Text</button>
        </div>
        {dir === 'encode' ? (
          <>
            <input type="text" value={textInput} onChange={(e) => setTextInput(e.target.value)} className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-sm">{encoded || '(empty)'}</div>
          </>
        ) : (
          <>
            <input type="text" value={natoInput} onChange={(e) => setNatoInput(e.target.value)} placeholder="Use spaces between NATO words and / for word spaces..." className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-sm">{decoded.decoded || '(empty)'}</div>
            {decoded.unrecognized.length > 0 && (
              <p className="text-xs text-amber-700 dark:text-amber-400 font-mono">Unrecognized word(s): {decoded.unrecognized.join(', ')}</p>
            )}
          </>
        )}
        <details className="text-xs text-slate-600 dark:text-slate-400">
          <summary className="cursor-pointer font-semibold py-1">ICAO / NATO Reference Chart</summary>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 mt-2 font-mono">
            {Object.entries(NATO_ALPHABET).map(([k, v]) => (
              <div key={k} className="p-1.5 rounded border border-slate-200 dark:border-slate-800"><strong>{k}</strong> {v}</div>
            ))}
          </div>
        </details>
      </div>
    </ToolShell>
  );
};

export const BinaryNumberFormatterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dir, setDir] = useState<'decToBin' | 'binToDec'>('decToBin');
  const [raw, setRaw] = useState('2026');
  const [groupNibbles, setGroupNibbles] = useState(true);

  const res = useMemo(() => convertBinaryNumberFormat(raw, dir), [raw, dir]);
  const groupedBin = useMemo(() => {
    if (!res.ok) return '';
    if (!groupNibbles) return res.data.binary;
    const neg = res.data.binary.startsWith('-');
    const digits = res.data.binary.replace('-', '');
    const padded = digits.padStart(Math.ceil(digits.length / 4) * 4, '0');
    return (neg ? '-' : '') + padded.replace(/(.{4})(?=.)/g, '$1 ');
  }, [res, groupNibbles]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Converts arbitrary-precision signed decimal integers to binary and back using BigInt arithmetic with toggleable 4-bit nibble grouping."
      copyText={res.ok ? (dir === 'decToBin' ? groupedBin : res.data.decimal) : ''}
      onReset={() => setRaw('0')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex gap-2">
            <button type="button" onClick={() => { setDir('decToBin'); setRaw('2026'); }} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${dir === 'decToBin' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Decimal Integer → Binary</button>
            <button type="button" onClick={() => { setDir('binToDec'); setRaw('11111101010'); }} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${dir === 'binToDec' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Binary Integer → Decimal</button>
          </div>
          <label className="inline-flex items-center gap-1.5 min-h-[36px]"><input type="checkbox" checked={groupNibbles} onChange={(e) => setGroupNibbles(e.target.checked)} /> Group 4-bit nibbles</label>
        </div>
        <input type="text" value={raw} onChange={(e) => setRaw(e.target.value)} placeholder={dir === 'decToBin' ? 'Enter whole decimal integer (e.g. 2026 or -42)...' : 'Enter binary integer (e.g. 101010 or 0b101010)...'} className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-medium">{res.error}</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono tabular-nums text-xs">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Decimal</div><div className="font-bold text-base break-all">{res.data.decimal}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 sm:col-span-2"><div className="text-slate-500">Binary ({res.data.bitLength} bits)</div><div className="font-bold text-base break-all">{groupedBin}</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export const LineBreakConverterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('Line 1 (LF)\nLine 2 (CRLF)\r\nLine 3 (CR)\rLine 4');
  const [target, setTarget] = useState<'LF' | 'CRLF' | 'CR'>('LF');

  const res = useMemo(() => inspectAndConvertLineBreaks(text, target), [text, target]);
  const escapedPreview = res.output.replace(/\r\n/g, '[CRLF]\n').replace(/\r/g, '[CR]\n').replace(/\n/g, '[LF]\n');

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Detects mixed Unix (LF), Windows (CRLF), and classic (CR) line endings and normalizes the entire text cleanly with escaped-marker preview and .txt download."
      copyText={res.output}
      onReset={() => setText('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap gap-2">
            {([
              ['LF', 'Unix / macOS (LF \\n)'],
              ['CRLF', 'Windows (CRLF \\r\\n)'],
              ['CR', 'Classic (CR \\r)'],
            ] as const).map(([id, label]) => (
              <button key={id} type="button" onClick={() => setTarget(id)} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${target === id ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>
                {label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3 font-mono tabular-nums text-slate-600 dark:text-slate-400">
            <span>LF: <strong>{res.counts.lf}</strong></span>
            <span>CRLF: <strong>{res.counts.crlf}</strong></span>
            <span>CR: <strong>{res.counts.cr}</strong></span>
            <button type="button" onClick={() => downloadText(res.output, `converted-${target.toLowerCase()}.txt`)} className="min-h-[36px] px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-sans font-medium">Download .TXT</button>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
          <textarea rows={6} readOnly value={escapedPreview} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs" />
        </div>
      </div>
    </ToolShell>
  );
};

export const TextIndentationTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('function greet(name) {\nreturn "Hello " + name;\n}');
  const [action, setAction] = useState<'indent' | 'outdent' | 'tabsToSpaces' | 'spacesToTabs'>('indent');
  const [unit, setUnit] = useState<'spaces' | 'tab'>('spaces');
  const [spacesCount, setSpacesCount] = useState(2);
  const [startLine, setStartLine] = useState(1);
  const [endLine, setEndLine] = useState(99);

  const output = useMemo(
    () => formatIndentation(text, action, unit, spacesCount, startLine, endLine),
    [text, action, unit, spacesCount, startLine, endLine]
  );

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Indents or outdents selected line ranges using spaces or tabs, or converts leading indentation bidirectionally between tabs and spaces."
      copyText={output}
      onReset={() => setText('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-2 text-xs">
          {([
            ['indent', 'Indent Lines'],
            ['outdent', 'Outdent Lines'],
            ['tabsToSpaces', 'Tabs → Spaces'],
            ['spacesToTabs', 'Spaces → Tabs'],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" onClick={() => setAction(id)} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${action === id ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="flex items-center gap-1.5">
            Unit:
            <select value={unit} onChange={(e) => setUnit(e.target.value as 'spaces' | 'tab')} className="h-10 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="spaces">Spaces</option>
              <option value="tab">Tab (\t)</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            Spaces/tab:
            <input type="number" min={1} max={16} value={spacesCount} onChange={(e) => setSpacesCount(Number(e.target.value))} className="w-16 h-10 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label className="flex items-center gap-1.5">
            From line:
            <input type="number" min={1} value={startLine} onChange={(e) => setStartLine(Number(e.target.value))} className="w-16 h-10 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label className="flex items-center gap-1.5">
            To line:
            <input type="number" min={1} value={endLine} onChange={(e) => setEndLine(Number(e.target.value))} className="w-16 h-10 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <button type="button" onClick={() => setText(output)} className="min-h-[36px] px-3 py-1.5 rounded-lg bg-blue-600 text-white font-medium">Apply to Input</button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
          <textarea rows={7} readOnly value={output} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs" />
        </div>
      </div>
    </ToolShell>
  );
};

export const WhitespaceVisualiserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('Hello  World!\tIndented\nHidden\u200BZeroWidth & NBSP\u00A0Here\r\nDone');

  const res = useMemo(() => visualizeWhitespaceChars(text), [text]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Reveals invisible whitespace characters—regular spaces (·), tabs (→), NBSP (⍽), zero-width/BOM markers, CR, and LF—alongside live counts."
      copyText={res.visualized}
      onReset={() => setText('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs font-mono tabular-nums">
          {[
            ['Spaces (·)', res.counts.spaces],
            ['Tabs (→)', res.counts.tabs],
            ['NBSP (⍽)', res.counts.nbsp],
            ['Zero-Width', res.counts.zeroWidth],
            ['LF (␊)', res.counts.lf],
            ['CR (␍)', res.counts.cr],
          ].map(([lbl, cnt]) => (
            <div key={String(lbl)} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">{lbl}</div>
              <div className="font-bold text-base">{cnt}</div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste text to inspect whitespace and hidden characters..." className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
          <pre className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs whitespace-pre-wrap break-all">{res.visualized || '(empty)'}</pre>
        </div>
      </div>
    </ToolShell>
  );
};

export const ReadingTimeCalcTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [inputMode, setInputMode] = useState<'text' | 'wordCount'>('text');
  const [text, setText] = useState('Paste any article, essay, or script here to estimate reading duration at customizable reading speeds.');
  const [directWords, setDirectWords] = useState('1500');
  const [wpm, setWpm] = useState(225);

  const syntheticText = useMemo(() => {
    if (inputMode === 'text') return text;
    const n = Math.max(0, Math.min(200000, Math.floor(Number(directWords) || 0)));
    return n > 0 ? Array.from({length: n}, () => 'w').join(' ') : '';
  }, [inputMode, text, directWords]);

  const res = useMemo(() => calcReadingDuration(syntheticText, wpm), [syntheticText, wpm]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Estimates reading and speaking duration from pasted text or direct word counts using customizable words-per-minute presets."
      copyText={res.ok ? `${res.data.words} words at ${wpm} WPM ≈ ${res.data.formatted}` : ''}
      onReset={() => { setText(''); setDirectWords('0'); setWpm(225); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex gap-2">
            <button type="button" onClick={() => setInputMode('text')} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${inputMode === 'text' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Paste Text</button>
            <button type="button" onClick={() => setInputMode('wordCount')} className={`min-h-[44px] px-3.5 py-2 rounded-lg font-medium ${inputMode === 'wordCount' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Enter Word Count</button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {([
              [130, 'Speaking (130)'],
              [180, 'Slow (180)'],
              [225, 'Average (225)'],
              [300, 'Fast (300)'],
            ] as const).map(([speed, label]) => (
              <button key={speed} type="button" onClick={() => setWpm(speed)} className={`min-h-[36px] px-2.5 rounded-lg font-medium ${wpm === speed ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
        {inputMode === 'text' ? (
          <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
        ) : (
          <div>
            <label className="text-xs font-semibold">Word Count</label>
            <input type="number" min={0} value={directWords} onChange={(e) => setDirectWords(e.target.value)} className="w-full h-11 px-3 mt-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
          </div>
        )}
        <div className="flex items-center gap-3 text-xs">
          <label className="font-semibold">Speed (WPM):</label>
          <input type="number" min={1} max={2000} value={wpm} onChange={(e) => setWpm(Number(e.target.value))} className="w-24 h-10 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>
        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs">{res.error}</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono tabular-nums text-xs">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Total Words</div><div className="font-bold text-lg">{res.data.words}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Estimated Duration</div><div className="font-bold text-lg text-blue-600 dark:text-blue-400">{res.data.formatted}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Exact Minutes</div><div className="font-bold text-lg">{res.data.minutesExact.toFixed(2)} min</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export const SpeechTextPreparerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState(
    'Welcome!   Please review the agenda, e.g. timelines, milestones, etc.\n\nVisit https://example.org for charts vs. slides. Speak clearly at a steady pace.'
  );
  const [cleanWhitespace, setCleanWhitespace] = useState(true);
  const [stripUrls, setStripUrls] = useState(true);
  const [expandAbbreviations, setExpandAbbreviations] = useState(true);
  const [sentencePauseMs, setSentencePauseMs] = useState(400);
  const [paragraphPauseMs, setParagraphPauseMs] = useState(900);
  const [rate, setRate] = useState(1.0);
  const [pitch, setPitch] = useState(1.0);
  const [selectedVoiceUri, setSelectedVoiceUri] = useState('');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const activeRunRef = useRef(0);

  useEffect(() => {
    if (!ttsSupported) return;
    const synth = window.speechSynthesis;
    const load = () => {
      const list = synth.getVoices();
      setVoices(list);
      if (list.length > 0 && !selectedVoiceUri) {
        setSelectedVoiceUri(list[0].voiceURI);
      }
    };
    load();
    synth.addEventListener?.('voiceschanged', load);
    return () => {
      activeRunRef.current++;
      synth.cancel();
      synth.removeEventListener?.('voiceschanged', load);
    };
  }, [ttsSupported, selectedVoiceUri]);

  const prepared = useMemo(
    () =>
      prepareSpeechScript(raw, {
        cleanWhitespace,
        stripUrls,
        expandAbbreviations,
        sentencePauseMs,
        paragraphPauseMs,
      }),
    [raw, cleanWhitespace, stripUrls, expandAbbreviations, sentencePauseMs, paragraphPauseMs]
  );

  const stopSpeech = () => {
    activeRunRef.current++;
    if (ttsSupported) window.speechSynthesis.cancel();
    setIsSpeaking(false);
  };

  const playScript = () => {
    if (!ttsSupported || prepared.segments.length === 0) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    const runId = ++activeRunRef.current;
    setIsSpeaking(true);
    const chosenVoice = voices.find((v) => v.voiceURI === selectedVoiceUri);

    const speakIndex = (idx: number) => {
      if (runId !== activeRunRef.current || idx >= prepared.segments.length) {
        if (runId === activeRunRef.current) setIsSpeaking(false);
        return;
      }
      const seg = prepared.segments[idx];
      const utt = new SpeechSynthesisUtterance(seg.text);
      if (chosenVoice) utt.voice = chosenVoice;
      utt.rate = rate;
      utt.pitch = pitch;
      utt.onend = () => {
        if (runId !== activeRunRef.current) return;
        window.setTimeout(() => speakIndex(idx + 1), Math.max(0, seg.pauseAfterMs));
      };
      utt.onerror = () => {
        if (runId === activeRunRef.current) setIsSpeaking(false);
      };
      synth.speak(utt);
    };

    speakIndex(0);
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Formats raw notes into speech-ready scripts (expanding common abbreviations, replacing URLs, and inserting timed sentence/paragraph pauses) with local Web Speech narration."
      copyText={prepared.formattedScript}
      onReset={() => { stopSpeech(); setRaw(''); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-4 text-xs">
          <label className="inline-flex items-center gap-1.5 min-h-[36px]"><input type="checkbox" checked={cleanWhitespace} onChange={(e) => setCleanWhitespace(e.target.checked)} /> Clean whitespace</label>
          <label className="inline-flex items-center gap-1.5 min-h-[36px]"><input type="checkbox" checked={stripUrls} onChange={(e) => setStripUrls(e.target.checked)} /> Replace URLs with &quot;link&quot;</label>
          <label className="inline-flex items-center gap-1.5 min-h-[36px]"><input type="checkbox" checked={expandAbbreviations} onChange={(e) => setExpandAbbreviations(e.target.checked)} /> Expand e.g. / i.e. / etc. / vs.</label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-500">Sentence Pause (ms)</span>
            <input type="number" min={0} max={5000} step={100} value={sentencePauseMs} onChange={(e) => setSentencePauseMs(Number(e.target.value))} className="w-full h-10 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-500">Paragraph Pause (ms)</span>
            <input type="number" min={0} max={8000} step={100} value={paragraphPauseMs} onChange={(e) => setParagraphPauseMs(Number(e.target.value))} className="w-full h-10 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-500">Speech Rate ({rate.toFixed(1)}×)</span>
            <input type="range" min={0.5} max={2.0} step={0.1} value={rate} onChange={(e) => setRate(Number(e.target.value))} className="w-full h-10" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-500">Pitch ({pitch.toFixed(1)})</span>
            <input type="range" min={0.5} max={2.0} step={0.1} value={pitch} onChange={(e) => setPitch(Number(e.target.value))} className="w-full h-10" />
          </label>
        </div>

        <textarea rows={5} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="Paste raw notes or script to prepare for narration..." className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {ttsSupported && voices.length > 0 && (
              <select value={selectedVoiceUri} onChange={(e) => setSelectedVoiceUri(e.target.value)} className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 max-w-[240px]">
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>
                ))}
              </select>
            )}
            <button type="button" disabled={!ttsSupported || prepared.segments.length === 0} onClick={playScript} className="min-h-[44px] px-4 py-2 rounded-lg bg-blue-600 text-white font-medium disabled:opacity-40">
              {isSpeaking ? 'Speaking...' : 'Play Narration'}
            </button>
            <button type="button" onClick={stopSpeech} className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">
              Stop
            </button>
          </div>
          <div className="flex items-center gap-3 font-mono tabular-nums text-slate-600 dark:text-slate-400">
            <span>Segments: <strong>{prepared.segments.length}</strong></span>
            <span>Est. Length: <strong>{prepared.estimatedSeconds}s</strong></span>
            <button type="button" onClick={() => downloadText(prepared.formattedScript, 'speech-script.txt')} className="min-h-[36px] px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-sans font-medium">Download Script</button>
          </div>
        </div>

        {(!ttsSupported || voices.length === 0) && (
          <p className="text-xs text-slate-500">
            Offline script formatting works everywhere. Browser Web Speech voices {ttsSupported ? 'are not loaded in this runtime' : 'are not supported here'}; you can still copy or download the timed pause-marked script below.
          </p>
        )}

        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs whitespace-pre-wrap">
          <div className="text-slate-500 mb-1">Prepared Script with Pause Cues</div>
          {prepared.formattedScript || '(empty)'}
        </div>
      </div>
    </ToolShell>
  );
};
