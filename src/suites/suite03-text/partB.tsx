import React, {useMemo, useState} from 'react';
import {marked} from 'marked';
import {ToolShell} from '../../components/ui/ToolShell';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  base64DecodeUtf8,
  base64EncodeUtf8,
  decodeFromMorse,
  decodeHtmlEntities,
  encodeHtmlEntities,
  encodeToMorse,
  inspectUnicodeText,
  NATO_ALPHABET,
  urlCodec,
} from './textEngines';

const BRAILLE_MAP: Record<string, string> = {
  a: '⠁', b: '⠃', c: '⠉', d: '⠙', e: '⠑', f: '⠋', g: '⠛', h: '⠓', i: '⠊', j: '⠚',
  k: '⠅', l: '⠇', m: '⠍', n: '⠝', o: '⠕', p: '⠏', q: '⠟', r: '⠗', s: '⠎', t: '⠞',
  u: '⠥', v: '⠧', w: '⠺', x: '⠭', y: '⠽', z: '⠵', ' ': ' ',
};

const BUNDLED_DICT: Array<{word: string; pos: string; def: string; syn: string[]}> = [
  {word: 'ephemeral', pos: 'adjective', def: 'Lasting for a very short time.', syn: ['transient', 'fleeting', 'brief']},
  {word: 'ubiquitous', pos: 'adjective', def: 'Present, appearing, or found everywhere.', syn: ['omnipresent', 'pervasive', 'universal']},
  {word: 'pragmatic', pos: 'adjective', def: 'Dealing with things sensibly and realistically in a practical way.', syn: ['practical', 'realistic', 'matter-of-fact']},
  {word: 'resilient', pos: 'adjective', def: 'Able to withstand or recover quickly from difficult conditions.', syn: ['tough', 'adaptable', 'hardy']},
  {word: 'lucid', pos: 'adjective', def: 'Expressed clearly; easy to understand.', syn: ['clear', 'intelligible', 'coherent']},
  {word: 'mitigate', pos: 'verb', def: 'Make less severe, serious, or painful.', syn: ['alleviate', 'reduce', 'ease']},
  {word: 'synthesize', pos: 'verb', def: 'Combine a number of things into a coherent whole.', syn: ['combine', 'integrate', 'blend']},
  {word: 'concise', pos: 'adjective', def: 'Giving a lot of information clearly and in a few words.', syn: ['succinct', 'terse', 'brief']},
  {word: 'deterministic', pos: 'adjective', def: 'Producing the exact same output given the same input without randomness.', syn: ['predictable', 'invariant']},
  {word: 'verify', pos: 'verb', def: 'Make sure or demonstrate that something is true, accurate, or justified.', syn: ['confirm', 'validate', 'substantiate']},
  {word: 'anomaly', pos: 'noun', def: 'Something that deviates from what is standard, normal, or expected.', syn: ['outlier', 'irregularity', 'aberration']},
  {word: 'entropy', pos: 'noun', def: 'A measure of uncertainty, randomness, or disorder in a system.', syn: ['randomness', 'uncertainty', 'disorder']},
];

export const WordplayTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [a, setA] = useState('A man, a plan, a canal: Panama');
  const [b, setB] = useState('listen');
  const [c, setC] = useState('silent');

  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const pal = norm(a);
  const isPal = pal.length > 0 && pal === [...pal].reverse().join('');
  const sortStr = (s: string) => [...norm(s)].sort().join('');
  const isAnagram = norm(b).length > 0 && sortStr(b) === sortStr(c);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Normalizes alphanumeric characters to test palindromes and checks whether two strings are exact letter-for-letter anagrams."
      copyText={`Palindrome "${a}": ${isPal ? 'Yes' : 'No'} | Anagram ("${b}" / "${c}"): ${isAnagram ? 'Yes' : 'No'}`}
      onReset={() => { setA(''); setB(''); setC(''); }}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="text-sm font-bold">Palindrome Checker</h3>
          <input type="text" value={a} onChange={(e) => setA(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
          <p className={`text-sm font-semibold ${isPal ? 'text-emerald-600' : 'text-slate-500'}`}>
            {isPal ? 'Valid Palindrome (ignoring punctuation & case)' : 'Not a palindrome'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="text-sm font-bold">Anagram Checker</h3>
          <div className="grid grid-cols-2 gap-2">
            <input type="text" value={b} onChange={(e) => setB(e.target.value)} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
            <input type="text" value={c} onChange={(e) => setC(e.target.value)} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
          </div>
          <p className={`text-sm font-semibold ${isAnagram ? 'text-emerald-600' : 'text-slate-500'}`}>
            {isAnagram ? 'Exact Anagram Match' : 'Not anagrams'}
          </p>
        </div>
      </div>
    </ToolShell>
  );
};

export const MorseTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('SOS! MEET AT 10:30.');
  const [morseInput, setMorseInput] = useState('... --- ... -.-.-- / -- . . -');
  const [wordSep, setWordSep] = useState<'/' | '|'>('/');

  const encodedRes = useMemo(() => encodeToMorse(text, wordSep), [text, wordSep]);
  const decodedRes = useMemo(() => decodeFromMorse(morseInput, wordSep), [morseInput, wordSep]);

  const playMorse = () => {
    const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx || !encodedRes.encoded) return;
    const ctx = new AudioCtx();
    let t = ctx.currentTime + 0.05;
    const dot = 0.065;
    for (const ch of encodedRes.encoded) {
      if (ch === '.' || ch === '-') {
        const dur = ch === '.' ? dot : dot * 3;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = 650;
        gain.gain.setValueAtTime(0.15, t);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + dur);
        t += dur + dot;
      } else {
        t += dot * 2.5;
      }
    }
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Encodes and decodes International Morse Code across letters, digits, and standard punctuation with selectable word separators and Web Audio sidetone playback."
      copyText={encodedRes.encoded}
      onReset={() => { setText(''); setMorseInput(''); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-slate-600 dark:text-slate-400">Word Separator:</span>
          {(['/', '|'] as const).map((sep) => (
            <button key={sep} type="button" onClick={() => setWordSep(sep)} className={`min-h-[36px] px-3 rounded-lg font-mono font-semibold ${wordSep === sep ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>
              {sep}
            </button>
          ))}
        </div>
        <div className="space-y-2">
          <label className="text-xs font-semibold">Text → International Morse (A–Z, 0–9 &amp; punctuation)</label>
          <input type="text" value={text} onChange={(e) => setText(e.target.value)} className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-sm flex items-center justify-between gap-2">
            <span className="break-all">{encodedRes.encoded || '(empty)'}</span>
            <button type="button" onClick={playMorse} className="min-h-[36px] px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium shrink-0">Play Tone</button>
          </div>
          {encodedRes.unsupported.length > 0 && (
            <p className="text-xs text-amber-700 dark:text-amber-400 font-mono">
              Skipped unsupported character(s): {encodedRes.unsupported.join(' ')}
            </p>
          )}
        </div>
        <div className="space-y-2">
          <label className="text-xs font-semibold">Morse → Text (spaces between letters, {wordSep} between words)</label>
          <input type="text" value={morseInput} onChange={(e) => setMorseInput(e.target.value)} className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-sm">{decodedRes.decoded || '(empty)'}</div>
          {decodedRes.unknownTokens.length > 0 && (
            <p className="text-xs text-amber-700 dark:text-amber-400 font-mono">
              Unrecognized Morse token(s): {decodedRes.unknownTokens.join(', ')}
            </p>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

export const BrailleNatoTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('EVERYTHING');
  const braille = [...text.toLowerCase()].map((c) => BRAILLE_MAP[c] || c).join('');
  const nato = [...text.toUpperCase()].map((c) => (c === ' ' ? '/' : NATO_ALPHABET[c] || c)).join(' · ');

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Translates A–Z letters simultaneously into Grade-1 Unicode Braille patterns and the standard ICAO/NATO phonetic alphabet."
      copyText={braille}
      onReset={() => setText('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="text" value={text} onChange={(e) => setText(e.target.value)} className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-xs text-slate-500">Grade-1 Unicode Braille</div><div className="text-2xl mt-1 tracking-wider">{braille}</div></div>
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-xs text-slate-500">NATO Phonetic Alphabet</div><div className="font-mono text-sm mt-1">{nato}</div></div>
      </div>
    </ToolShell>
  );
};

export const UnicodeAsciiTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('Café Ω € 🚀');
  const [form, setForm] = useState<'NFC' | 'NFD' | 'NFKC' | 'NFKD'>('NFC');
  const normalized = text.normalize(form);
  const inspected = useMemo(() => inspectUnicodeText(normalized), [normalized]);
  const copySummary = inspected.map((item) => `${item.ch} ${item.hex} UTF16:[${item.utf16}] UTF8:[${item.utf8}] ${item.name}`).join('\n');

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Applies Unicode normalization (NFC, NFD, NFKC, NFKD) and inspects each code point’s hex value, decimal ID, UTF-16 code units, and UTF-8 bytes."
      copyText={copySummary}
      onReset={() => setText('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type or paste Unicode characters..." className="flex-1 min-w-[200px] h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={form} onChange={(e) => setForm(e.target.value as typeof form)} className="h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono">
            <option value="NFC">NFC</option><option value="NFD">NFD</option><option value="NFKC">NFKC</option><option value="NFKD">NFKD</option>
          </select>
        </div>
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full text-xs font-mono text-left">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500">
              <tr>
                <th className="p-2.5">Char</th>
                <th className="p-2.5">Code Point</th>
                <th className="p-2.5">Decimal</th>
                <th className="p-2.5">UTF-16</th>
                <th className="p-2.5">UTF-8 Bytes</th>
                <th className="p-2.5">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {inspected.slice(0, 80).map((cp, i) => (
                <tr key={i}>
                  <td className="p-2.5 text-base font-bold">{cp.ch === ' ' ? '␣' : cp.ch}</td>
                  <td className="p-2.5">{cp.hex}</td>
                  <td className="p-2.5 tabular-nums">{cp.cp}</td>
                  <td className="p-2.5">{cp.utf16}</td>
                  <td className="p-2.5">{cp.utf8}</td>
                  <td className="p-2.5 text-slate-600 dark:text-slate-400">{cp.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

export const TextEncodersTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [input, setInput] = useState('Hello & <World>? café=100%');
  const [mode, setMode] = useState<'b64' | 'url' | 'html'>('b64');

  const encoded = useMemo(() => {
    if (mode === 'url') {
      const r = urlCodec(input, 'encodeComponent');
      return r.ok ? r.data : r.error;
    }
    if (mode === 'html') return encodeHtmlEntities(input);
    return base64EncodeUtf8(input, false, false);
  }, [input, mode]);

  const decoded = useMemo(() => {
    if (mode === 'url') {
      const r = urlCodec(input, 'decode');
      return r.ok ? r.data : r.error;
    }
    if (mode === 'html') return decodeHtmlEntities(input);
    const r = base64DecodeUtf8(input, false);
    return r.ok ? r.data : r.error;
  }, [input, mode]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Runs deterministic UTF-8 Base64, URL percent encoding, and HTML entity escaping/unescaping side by side with invalid-input error reporting."
      copyText={encoded}
      onReset={() => setInput('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-2 text-xs">
          {([['b64', 'UTF-8 Base64'], ['url', 'URL Percent'], ['html', 'HTML Entities']] as const).map(([k, lbl]) => (
            <button key={k} type="button" onClick={() => setMode(k)} className={`min-h-[44px] px-3 py-1.5 rounded-lg font-medium ${mode === k ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>{lbl}</button>
          ))}
        </div>
        <textarea rows={4} value={input} onChange={(e) => setInput(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-xs">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 break-all"><div className="text-slate-500 mb-1">Encoded</div>{encoded}</div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 break-all"><div className="text-slate-500 mb-1">Decoded</div>{decoded}</div>
        </div>
      </div>
    </ToolShell>
  );
};

export const CiphersTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('Meet at dawn');
  const [shift, setShift] = useState(13);
  const [vKey, setVKey] = useState('KEY');

  const caesar = (s: string, sh: number) => s.replace(/[a-z]/gi, (c) => {
    const base = c <= 'Z' ? 65 : 97;
    return String.fromCharCode(((c.charCodeAt(0) - base + ((sh % 26) + 26)) % 26) + base);
  });

  const vigenere = (s: string, key: string) => {
    const cleanKey = key.toUpperCase().replace(/[^A-Z]/g, '') || 'A';
    let ki = 0;
    return s.replace(/[a-z]/gi, (c) => {
      const base = c <= 'Z' ? 65 : 97;
      const k = cleanKey.charCodeAt(ki++ % cleanKey.length) - 65;
      return String.fromCharCode(((c.charCodeAt(0) - base + k) % 26) + base);
    });
  };

  const caesarOut = caesar(text, shift);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={caesarOut} onReset={() => setText('')} explanation="Classical substitution ciphers for learning/puzzles only. Use Suite 10 AES-256-GCM for real security.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="text" value={text} onChange={(e) => setText(e.target.value)} className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div><label>Caesar Shift (ROT13 = 13)</label><input type="number" value={shift} onChange={(e) => setShift(Number(e.target.value))} className="w-full h-10 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Vigenère Keyword</label><input type="text" value={vKey} onChange={(e) => setVKey(e.target.value)} className="w-full h-10 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        <div className="space-y-2 font-mono text-xs">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Caesar ({shift}): <strong>{caesarOut}</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Vigenère ({vKey}): <strong>{vigenere(text, vKey)}</strong></div>
        </div>
      </div>
    </ToolShell>
  );
};

function sanitizeHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/javascript:/gi, '#blocked');
}

export const MarkdownStudioTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [md, setMd] = useState('# Offline Markdown\n\n- Local preview\n- Table builder\n\n| Feature | Status |\n| --- | --- |\n| Offline | Ready |');
  const [cols, setCols] = useState(3);
  const [rows, setRows] = useState(2);

  const html = useMemo(() => sanitizeHtml(marked.parse(md, {async: false}) as string), [md]);

  const insertTable = () => {
    const header = '| ' + Array.from({length: cols}, (_, i) => `Col ${i + 1}`).join(' | ') + ' |';
    const sep = '| ' + Array.from({length: cols}, () => '---').join(' | ') + ' |';
    const body = Array.from({length: rows}, () => '| ' + Array.from({length: cols}, () => 'Value').join(' | ') + ' |').join('\n');
    setMd((m) => `${m}\n\n${header}\n${sep}\n${body}`);
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Renders CommonMark Markdown inside a sandboxed preview pane, inserts custom M×N tables, and exports clean .md or sanitized .html files locally."
      copyText={html}
      onReset={() => setMd('')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span>Table:</span>
            <input type="number" min={1} max={8} value={cols} onChange={(e) => setCols(Number(e.target.value))} className="w-14 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <span>×</span>
            <input type="number" min={1} max={12} value={rows} onChange={(e) => setRows(Number(e.target.value))} className="w-14 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={insertTable} className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-medium">Insert Table</button>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => downloadText(md, 'document.md', 'text/markdown')} className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700">Export .MD</button>
            <button type="button" onClick={() => downloadText(html, 'document.html', 'text/html')} className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700">Export .HTML</button>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <textarea rows={12} value={md} onChange={(e) => setMd(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
          <iframe title="Markdown Preview" sandbox="" srcDoc={`<style>body{font-family:sans-serif;padding:12px;line-height:1.5}table{border-collapse:collapse;width:100%}th,td{border:1px solid #cbd5e1;padding:6px;text-align:left}</style>${html}`} className="w-full h-72 rounded-lg border border-slate-200 dark:border-slate-800 bg-white" />
        </div>
      </div>
    </ToolShell>
  );
};

export const TemplateBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [tpl, setTpl] = useState('Hello {{name}},\nYour appointment for {{service}} is scheduled on {{date}}.');
  const [vars, setVars] = useState<Record<string, string>>({name: 'Alex', service: 'Review', date: 'Monday 10:00'});
  const keys = useMemo(() => [...new Set([...tpl.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]))], [tpl]);
  const output = tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? `{{${k}}}`);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Detects {{variable}} placeholders automatically in reusable text templates and renders live filled output as you edit field values."
      copyText={output}
      onReset={() => { setTpl(''); setVars({}); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <textarea rows={4} value={tpl} onChange={(e) => setTpl(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {keys.map((k) => (
            <div key={k}>
              <label className="text-xs font-mono text-slate-500">{k}</label>
              <input type="text" value={vars[k] || ''} onChange={(e) => setVars((v) => ({...v, [k]: e.target.value}))} className="w-full h-10 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs" />
            </div>
          ))}
        </div>
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm whitespace-pre-wrap">{output}</div>
      </div>
    </ToolShell>
  );
};

export const DictionaryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [q, setQ] = useState('');
  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    return BUNDLED_DICT.filter((e) => !s || e.word.includes(s) || e.def.toLowerCase().includes(s) || e.syn.some((x) => x.includes(s)));
  }, [q]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} onReset={() => setQ('')} explanation="Bundled compact local lexicon so lookups succeed 100% offline with zero external requests.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search bundled words, definitions, or synonyms..." className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {matches.map((m) => (
            <div key={m.word} className="py-3">
              <div className="flex items-baseline gap-2">
                <strong className="text-base">{m.word}</strong>
                <span className="text-xs italic text-slate-500">{m.pos}</span>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 mt-0.5">{m.def}</p>
              <p className="text-xs text-slate-500 mt-1">Synonyms: {m.syn.join(', ')}</p>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

const SPELLING_DRILL: Array<{word: string; clue: string}> = [
  {word: 'accommodate', clue: 'Provide lodging or sufficient space for (double c, double m)'},
  {word: 'definitely', clue: 'Without doubt; clearly defined'},
  {word: 'separate', clue: 'Forming or viewed as a unit apart'},
  {word: 'occurrence', clue: 'An incident or event (double c, double r)'},
  {word: 'maintenance', clue: 'The process of preserving a condition or situation'},
  {word: 'necessary', clue: 'Required to be done, achieved, or present'},
  {word: 'conscientious', clue: 'Wishing to do one’s work or duty well and thoroughly'},
  {word: 'bureaucracy', clue: 'A system of government or administration with state officials'},
  {word: 'questionnaire', clue: 'A set of printed or written questions for a survey'},
  {word: 'rhythm', clue: 'A strong, regular, repeated pattern of movement or sound'},
];

export const TypingPracticeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const TARGET = 'Local utilities work reliably when calculations stay deterministic and fast.';
  const [tab, setTab] = useState<'typing' | 'spelling'>('typing');
  const [typed, setTyped] = useState('');
  const [startMs, setStartMs] = useState<number | null>(null);
  const [endMs, setEndMs] = useState<number | null>(null);

  const [spellIdx, setSpellIdx] = useState(0);
  const [spellIn, setSpellIn] = useState('');
  const [spellFeedback, setSpellFeedback] = useState('');
  const [spellScore, setSpellScore] = useState(0);

  const handleChange = (v: string) => {
    if (!startMs && v.length > 0) setStartMs(Date.now());
    setTyped(v);
    if (v === TARGET) setEndMs(Date.now());
  };

  const elapsedMin = startMs ? ((endMs || Date.now()) - startMs) / 60000 : 0;
  const wpm = elapsedMin > 0.01 ? Math.round((typed.length / 5) / elapsedMin) : 0;
  let correct = 0;
  for (let i = 0; i < typed.length; i++) if (typed[i] === TARGET[i]) correct++;
  const acc = typed.length ? Math.round((correct / typed.length) * 100) : 100;

  const currentSpell = SPELLING_DRILL[spellIdx % SPELLING_DRILL.length];
  const speakWord = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(currentSpell.word));
    }
  };
  const checkSpelling = () => {
    if (spellIn.trim().toLowerCase() === currentSpell.word) {
      setSpellFeedback('Correct!');
      setSpellScore((s) => s + 1);
      setSpellIn('');
      setSpellIdx((i) => (i + 1) % SPELLING_DRILL.length);
    } else {
      setSpellFeedback(`Try again (correct spelling starts with "${currentSpell.word.slice(0, 3)}...")`);
    }
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Measures live WPM and character accuracy on timed typing passages and includes an offline spelling drill with optional Web Speech pronunciation."
      copyText={tab === 'typing' ? `WPM: ${wpm}, Accuracy: ${acc}%` : `Spelling Score: ${spellScore}`}
      onReset={() => { setTyped(''); setStartMs(null); setEndMs(null); setSpellIn(''); setSpellFeedback(''); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex gap-2 text-xs">
          <button type="button" onClick={() => setTab('typing')} className={`min-h-[44px] px-3 py-1.5 rounded-lg font-medium ${tab === 'typing' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Typing Speed Test</button>
          <button type="button" onClick={() => setTab('spelling')} className={`min-h-[44px] px-3 py-1.5 rounded-lg font-medium ${tab === 'spelling' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Spelling Practice Drill</button>
        </div>
        {tab === 'typing' ? (
          <>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-sm">
              {[...TARGET].map((ch, i) => (
                <span key={i} className={i >= typed.length ? 'text-slate-500' : typed[i] === ch ? 'text-emerald-600' : 'text-rose-600 bg-rose-100 dark:bg-rose-950'}>{ch}</span>
              ))}
            </div>
            <textarea rows={3} value={typed} onChange={(e) => handleChange(e.target.value)} placeholder="Start typing the passage above..." className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
            <div className="flex gap-4 font-mono tabular-nums text-xs">
              <span>WPM: <strong>{wpm}</strong></span>
              <span>Accuracy: <strong>{acc}%</strong></span>
              {endMs && <span className="text-emerald-600 font-bold">Completed!</span>}
            </div>
          </>
        ) : (
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Clue ({spellIdx + 1}/{SPELLING_DRILL.length}):</div>
              <div className="text-sm font-medium mt-0.5">{currentSpell.clue}</div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={speakWord} className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Pronounce Word</button>
              <input value={spellIn} onChange={(e) => setSpellIn(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && checkSpelling()} placeholder="Type spelling..." className="flex-1 min-w-[180px] h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="button" onClick={checkSpelling} className="min-h-[44px] px-4 py-2 rounded-lg bg-blue-600 text-white font-medium">Check</button>
              <button type="button" onClick={() => { setSpellFeedback(`Word: ${currentSpell.word}`); setSpellIdx((i) => (i + 1) % SPELLING_DRILL.length); }} className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Reveal & Next</button>
            </div>
            <div className="flex justify-between font-mono tabular-nums">
              <span className={spellFeedback === 'Correct!' ? 'text-emerald-600 font-bold' : 'text-slate-600 dark:text-slate-400'}>{spellFeedback}</span>
              <span>Score: <strong>{spellScore}</strong></span>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};
