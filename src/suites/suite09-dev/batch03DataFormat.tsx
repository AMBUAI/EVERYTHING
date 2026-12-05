import React, {useMemo, useState} from 'react';
import {diffLines, diffTrimmedLines} from 'diff';
import DOMPurify from 'dompurify';
import {marked} from 'marked';
import {ToolShell} from '../../components/ui/ToolShell';
import {downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  csvToJson,
  formatCssSafe,
  formatHtmlSafe,
  formatJsSafe,
  formatSqlSafe,
  formatXmlSafe,
  jsonArrayToCsv,
  validateAndFormatJson,
} from './devEngines';

// 226. JSON Formatter
export const JsonFormatterB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState('{"service":"everything","batch":3,"tools":[226,227,228],"active":true}');
  const [indent, setIndent] = useState<2 | 4 | '\t'>(2);
  const res = useMemo(() => validateAndFormatJson(raw, indent), [raw, indent]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.valid ? res.formatted : raw}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <select value={String(indent)} onChange={(e) => setIndent(e.target.value === 'tab' ? '\t' : Number(e.target.value) as 2 | 4)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="2">2 Spaces</option><option value="4">4 Spaces</option><option value="tab">Tab</option>
          </select>
          <button type="button" disabled={!res.valid} onClick={() => setRaw(res.formatted)} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white disabled:opacity-40 font-semibold">Format JSON</button>
          <button type="button" disabled={!res.valid} onClick={() => setRaw(res.minified)} className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-40 font-semibold">Minify</button>
          <button type="button" onClick={() => setRaw('')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Clear</button>
        </div>
        <textarea rows={10} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {!res.valid ? (
          <div className="p-2.5 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 font-mono">
            Syntax Error{res.line ? ` (Line ${res.line}, Col ${res.column})` : ''}: {res.error}
          </div>
        ) : (
          <div className="font-mono text-emerald-700 dark:text-emerald-400">Valid JSON ({res.topType})</div>
        )}
      </div>
    </ToolShell>
  );
};

// 227. JSON Validator
export const JsonValidatorB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState('{\n  "ok": true,\n  "items": [1, 2, 3]\n}');
  const res = useMemo(() => validateAndFormatJson(raw, 2), [raw]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.valid ? res.formatted : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex gap-2">
          <button type="button" onClick={() => setRaw('{\n  "bad": [1, 2, ]\n}')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Test Invalid Sample</button>
          <button type="button" onClick={() => setRaw('')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Clear</button>
        </div>
        <textarea rows={10} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <div className={`p-4 rounded-xl border font-mono ${res.valid ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-200' : 'border-rose-300 bg-rose-50 dark:bg-rose-950/20 text-rose-800 dark:text-rose-200'}`}>
          {res.valid
            ? `VALID JSON — Top-level ${res.topType} · ${raw.length} chars`
            : `INVALID JSON — ${res.line ? `Line ${res.line}, Column ${res.column}: ` : ''}${res.error}`}
        </div>
      </div>
    </ToolShell>
  );
};

// 228. JSON Minifier
export const JsonMinifierB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState('{\n  "name": "Batch 03",\n  "count": 100,\n  "enabled": true\n}');
  const res = useMemo(() => validateAndFormatJson(raw, 2), [raw]);
  const origBytes = new TextEncoder().encode(raw).length;
  const minBytes = res.valid ? new TextEncoder().encode(res.minified).length : 0;
  const saved = origBytes > 0 && res.valid ? Math.max(0, origBytes - minBytes) : 0;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.minified}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <textarea rows={7} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {res.valid ? (
          <>
            <div className="grid grid-cols-3 gap-3 font-mono">
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Original: <strong>{formatBytes(origBytes)}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Minified: <strong>{formatBytes(minBytes)}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 text-emerald-700 dark:text-emerald-400">Saved: <strong>{formatBytes(saved)} ({origBytes ? ((saved / origBytes) * 100).toFixed(1) : '0'}%)</strong></div>
            </div>
            <textarea readOnly rows={4} value={res.minified} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono" />
            <button type="button" onClick={() => downloadText(res.minified, 'minified.json', 'application/json')} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Download Minified JSON</button>
          </>
        ) : (
          <div className="text-rose-600 font-mono">{res.error}</div>
        )}
      </div>
    </ToolShell>
  );
};

// 229. JSON to CSV Converter
export const JsonToCsvB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState('[\n  {"id": 1, "name": "Ada", "role": "Engineer"},\n  {"id": 2, "name": "Linus", "meta": {"team": "Core"}}\n]');
  const [flattenNested, setFlattenNested] = useState(true);
  const [colOrder, setColOrder] = useState<string[]>([]);

  const probe = useMemo(() => jsonArrayToCsv(raw, {flattenNested}), [raw, flattenNested]);
  const activeCols = useMemo(() => {
    if (!probe.ok) return [];
    const existing = colOrder.filter((c) => probe.columns.includes(c));
    const missing = probe.columns.filter((c) => !existing.includes(c));
    return [...existing, ...missing];
  }, [probe, colOrder]);

  const finalRes = useMemo(() => jsonArrayToCsv(raw, {flattenNested, columns: activeCols}), [raw, flattenNested, activeCols]);

  const moveCol = (idx: number, dir: -1 | 1) => {
    const tgt = idx + dir;
    if (tgt < 0 || tgt >= activeCols.length) return;
    const next = [...activeCols];
    [next[idx], next[tgt]] = [next[tgt], next[idx]];
    setColOrder(next);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={finalRes.ok ? finalRes.csv : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <label className="inline-flex items-center gap-2 font-medium">
            <input type="checkbox" checked={flattenNested} onChange={(e) => setFlattenNested(e.target.checked)} />
            Flatten nested objects with dot notation (otherwise serialized as JSON strings)
          </label>
          <button type="button" onClick={() => setRaw('')} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">Clear</button>
        </div>
        <textarea rows={7} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {finalRes.ok ? (
          <>
            {finalRes.hasNestedWarning && (
              <div className="p-2.5 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200">
                Nested objects/arrays detected. {flattenNested ? 'Flattened nested keys using dot notation.' : 'Nested values preserved as JSON strings in CSV cells.'}
              </div>
            )}
            <div className="flex flex-wrap gap-1.5 items-center">
              <span className="font-semibold mr-1">Column Order:</span>
              {activeCols.map((c, idx) => (
                <span key={c} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 font-mono">
                  {c}
                  <button type="button" onClick={() => moveCol(idx, -1)} className="text-slate-500 hover:text-slate-900">←</button>
                  <button type="button" onClick={() => moveCol(idx, 1)} className="text-slate-500 hover:text-slate-900">→</button>
                </span>
              ))}
            </div>
            <textarea readOnly rows={6} value={finalRes.csv} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono" />
            <button type="button" onClick={() => downloadText(finalRes.csv, 'converted.csv', 'text/csv')} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Download CSV</button>
          </>
        ) : (
          <div className="text-rose-600 font-mono">{finalRes.error}</div>
        )}
      </div>
    </ToolShell>
  );
};

// 230. CSV to JSON Converter
export const CsvToJsonB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState('id,name,active,note\n1,"Alice, M.",true,"Line 1"\n2,Bob,false,"Quoted ""ok"""');
  const [delimiter, setDelimiter] = useState(',');
  const [hasHeader, setHasHeader] = useState(true);
  const [typedValues, setTypedValues] = useState(true);

  const res = useMemo(() => csvToJson(raw, {delimiter, hasHeader, typedValues}), [raw, delimiter, hasHeader, typedValues]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.ok ? res.json : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-4 items-center">
          <label>Delimiter
            <select value={delimiter} onChange={(e) => setDelimiter(e.target.value)} className="ml-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value=",">Comma (,)</option>
              <option value=";">Semicolon (;)</option>
              <option value={'\t'}>Tab (TSV)</option>
              <option value="|">Pipe (|)</option>
            </select>
          </label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={hasHeader} onChange={(e) => setHasHeader(e.target.checked)} /> First row is header</label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={typedValues} onChange={(e) => setTypedValues(e.target.checked)} /> Infer numbers &amp; booleans</label>
        </div>
        <textarea rows={6} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {res.ok ? (
          <>
            <textarea readOnly rows={8} value={res.json} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono" />
            <button type="button" onClick={() => downloadText(res.json, 'converted.json', 'application/json')} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Download JSON</button>
          </>
        ) : (
          <div className="text-rose-600 font-mono">{res.error}</div>
        )}
      </div>
    </ToolShell>
  );
};

// 231. XML Formatter
export const XmlFormatterB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState('<catalog><book id="1"><title>Clean Code</title><year>2008</year></book></catalog>');
  const [mode, setMode] = useState<'pretty' | 'minify'>('pretty');
  const res = useMemo(() => formatXmlSafe(raw, mode), [raw, mode]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.ok ? res.output : raw} explanation="Parses XML structure safely without executing external entities or DTD fetches.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex gap-2">
          <button type="button" onClick={() => setMode('pretty')} className={`px-3 py-1.5 rounded-lg font-medium ${mode === 'pretty' ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>Pretty Print</button>
          <button type="button" onClick={() => setMode('minify')} className={`px-3 py-1.5 rounded-lg font-medium ${mode === 'minify' ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>Minify</button>
        </div>
        <textarea rows={6} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {res.ok ? (
          <textarea readOnly rows={8} value={res.output} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono" />
        ) : (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 font-mono">{res.error}</div>
        )}
      </div>
    </ToolShell>
  );
};

// 232. HTML Formatter
export const HtmlFormatterB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState('<div class="card"><h2>Hello</h2><p>Static markup <strong>only</strong>.</p></div>');
  const [mode, setMode] = useState<'pretty' | 'minify'>('pretty');
  const [indent, setIndent] = useState(2);
  const out = useMemo(() => formatHtmlSafe(raw, mode, indent), [raw, mode, indent]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={out} explanation="Formats HTML markup purely as text with zero script execution.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <button type="button" onClick={() => setMode('pretty')} className={`px-3 py-1.5 rounded-lg font-medium ${mode === 'pretty' ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>Beautify</button>
          <button type="button" onClick={() => setMode('minify')} className={`px-3 py-1.5 rounded-lg font-medium ${mode === 'minify' ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>Minify</button>
          <select value={indent} onChange={(e) => setIndent(Number(e.target.value))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value={2}>2 spaces</option><option value={4}>4 spaces</option>
          </select>
        </div>
        <textarea rows={6} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <textarea readOnly rows={8} value={out} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono" />
      </div>
    </ToolShell>
  );
};

// 233. CSS Formatter
export const CssFormatterB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState('.btn{display:inline-flex;padding:8px 16px;color:#fff;background:#2563eb;border-radius:8px;}');
  const [mode, setMode] = useState<'pretty' | 'minify'>('pretty');
  const out = useMemo(() => formatCssSafe(raw, mode), [raw, mode]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={out}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex gap-2">
          <button type="button" onClick={() => setMode('pretty')} className={`px-3 py-1.5 rounded-lg font-medium ${mode === 'pretty' ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>Format CSS</button>
          <button type="button" onClick={() => setMode('minify')} className={`px-3 py-1.5 rounded-lg font-medium ${mode === 'minify' ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>Minify CSS</button>
        </div>
        <textarea rows={6} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <textarea readOnly rows={8} value={out} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono" />
      </div>
    </ToolShell>
  );
};

// 234. JavaScript Formatter
export const JsFormatterB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState('function greet(name){const msg=`Hello, ${name}!`;return msg.toUpperCase();}');
  const [mode, setMode] = useState<'pretty' | 'minify'>('pretty');
  const [indent, setIndent] = useState(2);
  const res = useMemo(() => formatJsSafe(raw, mode, indent), [raw, mode, indent]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.output} explanation="Uses a non-executing lexical formatter and bracket/quote balance checker (never runs eval or Function).">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <button type="button" onClick={() => setMode('pretty')} className={`px-3 py-1.5 rounded-lg font-medium ${mode === 'pretty' ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>Beautify</button>
          <button type="button" onClick={() => setMode('minify')} className={`px-3 py-1.5 rounded-lg font-medium ${mode === 'minify' ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>Minify</button>
          <select value={indent} onChange={(e) => setIndent(Number(e.target.value))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value={2}>2 spaces</option><option value={4}>4 spaces</option>
          </select>
        </div>
        <textarea rows={6} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {res.balanceWarning && <div className="p-2.5 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 font-mono">{res.balanceWarning}</div>}
        <textarea readOnly rows={8} value={res.output} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono" />
      </div>
    </ToolShell>
  );
};

// 235. SQL Formatter
export const SqlFormatterB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState("select id, name, email from users left join orders on orders.user_id = users.id where users.status = 'select from where' and users.active = 1 order by users.id desc limit 50;");
  const [upper, setUpper] = useState(true);
  const formatted = useMemo(() => formatSqlSafe(raw, upper), [raw, upper]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={formatted} explanation="Formats SQL clauses offline while preserving quoted string literals; never connects to or executes against any database.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <label className="inline-flex items-center gap-2 font-medium">
          <input type="checkbox" checked={upper} onChange={(e) => setUpper(e.target.checked)} />
          Uppercase SQL keywords
        </label>
        <textarea rows={5} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <textarea readOnly rows={9} value={formatted} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono" />
      </div>
    </ToolShell>
  );
};

// 236. Markdown Previewer (DOMPurify + sandboxed iframe isolation)
export const MarkdownPreviewB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [md, setMd] = useState('# Batch 03 Notes\n\nWrite **clean** Markdown with `inline code` and tables.\n\n| Tool | Suite | Status |\n| --- | --- | --- |\n| 236 | Developer | Ready |\n\n- Offline preview\n- Sanitized with DOMPurify');

  const sanitizedHtml = useMemo(() => {
    const rawHtml = marked.parse(md, {async: false}) as string;
    return DOMPurify.sanitize(rawHtml);
  }, [md]);

  const previewDoc = useMemo(
    () => `<!doctype html><html><head><style>body{font-family:system-ui,-apple-system,sans-serif;font-size:14px;line-height:1.6;color:#0f172a;padding:16px;margin:0}table{border-collapse:collapse;width:100%}th,td{border:1px solid #cbd5e1;padding:6px 10px;text-align:left}code{background:#f1f5f9;padding:2px 4px;border-radius:4px}pre{background:#0f172a;color:#f8fafc;padding:12px;border-radius:8px;overflow:auto}</style></head><body>${sanitizedHtml}</body></html>`,
    [sanitizedHtml]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={sanitizedHtml} explanation="Sanitizes rendered Markdown via DOMPurify and displays it inside an isolated sandboxed frame.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <textarea rows={14} value={md} onChange={(e) => setMd(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <iframe title="Sanitized Markdown Preview" sandbox="" srcDoc={previewDoc} className="w-full h-80 rounded-lg border border-slate-200 dark:border-slate-800 bg-white" />
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => downloadText(md, 'document.md', 'text/markdown')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">Download .md</button>
          <button type="button" onClick={() => downloadText(sanitizedHtml, 'document.html', 'text/html')} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Export Sanitized .html</button>
        </div>
      </div>
    </ToolShell>
  );
};

// 255. Code Difference Comparator
export const CodeDiffComparatorB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [left, setLeft] = useState('function add(a, b) {\n  return a + b;\n}\nconst ver = 1;');
  const [right, setRight] = useState('function add(a, b) {\n  if (!Number.isFinite(a)) return 0;\n  return a + b;\n}\nconst ver = 2;');
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);

  const changes = useMemo(() => (ignoreWhitespace ? diffTrimmedLines(left, right) : diffLines(left, right)), [left, right, ignoreWhitespace]);

  const counts = useMemo(() => {
    let added = 0, removed = 0, unchanged = 0;
    for (const part of changes) {
      const n = part.count || 0;
      if (part.added) added += n;
      else if (part.removed) removed += n;
      else unchanged += n;
    }
    return {added, removed, unchanged};
  }, [changes]);

  const unified = useMemo(() => {
    return changes
      .map((part) => {
        const prefix = part.added ? '+ ' : part.removed ? '- ' : '  ';
        return part.value.replace(/\n$/, '').split('\n').map((l) => `${prefix}${l}`).join('\n');
      })
      .join('\n');
  }, [changes]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={unified}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-4 items-center justify-between">
          <label className="inline-flex items-center gap-2 font-medium">
            <input type="checkbox" checked={ignoreWhitespace} onChange={(e) => setIgnoreWhitespace(e.target.checked)} />
            Ignore leading/trailing whitespace differences
          </label>
          <div className="font-mono flex gap-3">
            <span className="text-emerald-600">+{counts.added} added</span>
            <span className="text-rose-600">-{counts.removed} removed</span>
            <span className="text-slate-500">{counts.unchanged} unchanged</span>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <textarea rows={7} value={left} onChange={(e) => setLeft(e.target.value)} placeholder="Original snippet..." className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <textarea rows={7} value={right} onChange={(e) => setRight(e.target.value)} placeholder="Modified snippet..." className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto font-mono text-[11px] bg-slate-50 dark:bg-slate-950">
          {changes.map((part, idx) => (
            <div key={idx} className={part.added ? 'bg-emerald-100/80 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 px-3 py-0.5 whitespace-pre' : part.removed ? 'bg-rose-100/80 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200 px-3 py-0.5 whitespace-pre' : 'px-3 py-0.5 whitespace-pre text-slate-700 dark:text-slate-300'}>
              {part.value.replace(/\n$/, '').split('\n').map((l, li) => (
                <div key={li}>{part.added ? '+ ' : part.removed ? '- ' : '  '}{l}</div>
              ))}
            </div>
          ))}
        </div>
        <button type="button" onClick={() => downloadText(unified, 'code-diff.patch')} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Download Unified Diff</button>
      </div>
    </ToolShell>
  );
};
