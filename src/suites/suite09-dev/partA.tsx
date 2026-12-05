import React, {useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import type {ToolComponentProps} from '../../utils/toolHelpers';

function evalJsonPath(data: unknown, path: string): unknown {
  const clean = path.trim().replace(/^\$\.?/, '');
  if (!clean) return data;
  const parts = clean.split('.').filter(Boolean);
  let cur: unknown[] = [data];
  for (const part of parts) {
    const arrMatch = part.match(/^(\w*)\[(\*|\d+)\]$/);
    const next: unknown[] = [];
    for (const item of cur) {
      if (item === null || typeof item !== 'object') continue;
      if (arrMatch) {
        const [, prop, idx] = arrMatch;
        const target = prop ? (item as Record<string, unknown>)[prop] : item;
        if (Array.isArray(target)) {
          if (idx === '*') next.push(...target);
          else if (target[Number(idx)] !== undefined) next.push(target[Number(idx)]);
        }
      } else {
        const v = (item as Record<string, unknown>)[part];
        if (v !== undefined) next.push(v);
      }
    }
    cur = next;
  }
  return cur.length <= 1 ? cur[0] : cur;
}

const JsonTreeNode: React.FC<{name: string; value: unknown}> = ({name, value}) => {
  const [open, setOpen] = useState(true);
  if (value !== null && typeof value === 'object') {
    const entries = Array.isArray(value)
      ? value.map((v, i) => [String(i), v] as const)
      : Object.entries(value as Record<string, unknown>);
    return (
      <div className="pl-3 border-l border-slate-200 dark:border-slate-800">
        <button type="button" onClick={() => setOpen((o) => !o)} className="text-left hover:underline font-semibold">
          {open ? '▾' : '▸'} {name} ({Array.isArray(value) ? `[${entries.length}]` : `{${entries.length}}`})
        </button>
        {open && entries.map(([k, v]) => <JsonTreeNode key={k} name={k} value={v} />)}
      </div>
    );
  }
  return (
    <div className="pl-3">
      <span className="text-slate-500">{name}:</span> <span className="text-blue-600 dark:text-blue-400">{JSON.stringify(value)}</span>
    </div>
  );
};

export const JsonWorkbench: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState('{"app":"EVERYTHING","suites":30,"items":[{"id":1,"name":"Length"},{"id":2,"name":"PDF"}]}');
  const [jpath, setJpath] = useState('$.items[*].name');

  const parsed = useMemo(() => {
    try {
      return {data: JSON.parse(raw), err: ''};
    } catch (e) {
      return {data: null, err: e instanceof Error ? e.message : 'Invalid JSON'};
    }
  }, [raw]);

  const pathOut = useMemo(() => {
    if (parsed.err) return '';
    try {
      return JSON.stringify(evalJsonPath(parsed.data, jpath), null, 2);
    } catch {
      return 'Invalid JSONPath';
    }
  }, [parsed, jpath]);

  const toCsv = () => {
    if (!Array.isArray(parsed.data) || parsed.data.length === 0) return;
    const rows = parsed.data as Array<Record<string, unknown>>;
    const keys = [...new Set(rows.flatMap((r) => Object.keys(r || {})))];
    const csv = [keys.join(','), ...rows.map((r) => keys.map((k) => JSON.stringify(r?.[k] ?? '')).join(','))].join('\n');
    setRaw(csv);
  };

  const fromCsvToJson = () => {
    const lines = raw.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) return;
    const parseRow = (line: string) => {
      const out: string[] = [];
      let cur = '', inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') { inQ = !inQ; continue; }
        if (ch === ',' && !inQ) { out.push(cur.trim()); cur = ''; continue; }
        cur += ch;
      }
      out.push(cur.trim());
      return out;
    };
    const headers = parseRow(lines[0]);
    const rows = lines.slice(1).map((ln) => {
      const vals = parseRow(ln);
      const obj: Record<string, string | number> = {};
      headers.forEach((h, i) => {
        const v = vals[i] ?? '';
        const n = Number(v);
        obj[h] = v !== '' && Number.isFinite(n) ? n : v;
      });
      return obj;
    });
    setRaw(JSON.stringify(rows, null, 2));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={raw}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-2 text-xs">
          <button type="button" onClick={() => !parsed.err && setRaw(JSON.stringify(parsed.data, null, 2))} className="px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium">Format (2 spaces)</button>
          <button type="button" onClick={() => !parsed.err && setRaw(JSON.stringify(parsed.data))} className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-medium">Minify</button>
          <button type="button" onClick={toCsv} className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-medium">Array → CSV</button>
          <button type="button" onClick={fromCsvToJson} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-medium">CSV → JSON</button>
        </div>
        <textarea rows={7} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        {parsed.err ? (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-mono text-xs">{parsed.err}</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 font-mono text-xs max-h-60 overflow-auto">
              <div className="text-slate-500 mb-1">Interactive Tree</div>
              <JsonTreeNode name="root" value={parsed.data} />
            </div>
            <div className="space-y-2">
              <input type="text" value={jpath} onChange={(e) => setJpath(e.target.value)} placeholder="JSONPath e.g. $.items[*].name" className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
              <pre className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs max-h-48 overflow-auto">{pathOut}</pre>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export const XmlWorkbench: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [xml, setXml] = useState('<catalog><item id="1"><name>Compass</name><qty>4</qty></item></catalog>');

  const parsed = useMemo(() => {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const errNode = doc.querySelector('parsererror');
    if (errNode) return {err: errNode.textContent || 'Invalid XML', json: ''};
    const toObj = (el: Element): unknown => {
      const obj: Record<string, unknown> = {};
      for (const attr of Array.from(el.attributes)) obj[`@${attr.name}`] = attr.value;
      const children = Array.from(el.children);
      if (children.length === 0) return Object.keys(obj).length ? {...obj, '#text': el.textContent} : el.textContent;
      for (const c of children) {
        const val = toObj(c);
        if (obj[c.tagName] !== undefined) {
          obj[c.tagName] = Array.isArray(obj[c.tagName]) ? [...(obj[c.tagName] as unknown[]), val] : [obj[c.tagName], val];
        } else obj[c.tagName] = val;
      }
      return obj;
    };
    return {err: '', json: JSON.stringify({[doc.documentElement.tagName]: toObj(doc.documentElement)}, null, 2)};
  }, [xml]);

  const formatXml = () => {
    let indent = 0;
    const out = xml
      .replace(/>\s*</g, '><')
      .replace(/(<[^/!?][^>]*[^/]>|<\/[^>]+>|<[^>]+\/>)/g, '\n$1')
      .trim()
      .split('\n')
      .map((line) => {
        if (line.startsWith('</')) indent = Math.max(0, indent - 1);
        const pad = '  '.repeat(indent);
        if (!line.startsWith('</') && !line.endsWith('/>') && !line.includes('</')) indent++;
        return pad + line;
      })
      .join('\n');
    setXml(out);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={parsed.json || xml}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <button type="button" onClick={formatXml} className="px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-medium">Format XML</button>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <textarea rows={8} value={xml} onChange={(e) => setXml(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
          <pre className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs overflow-auto max-h-56">{parsed.err || parsed.json}</pre>
        </div>
      </div>
    </ToolShell>
  );
};

export const HtmlSvgWorkbench: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [markup, setMarkup] = useState('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">\n  <!-- demo -->\n  <circle cx="60" cy="60" r="44" fill="#2563eb" />\n</svg>');
  const optimize = () => setMarkup((s) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').replace(/>\s+</g, '><').trim());
  const safeDoc = markup.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '').replace(/\son[a-z]+\s*=\s*(['"]).*?\1/gi, '');

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={markup}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex gap-2 text-xs">
          <button type="button" onClick={optimize} className="px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium">Minify / Optimize Markup</button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <textarea rows={8} value={markup} onChange={(e) => setMarkup(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
          <iframe title="HTML/SVG Sandbox Preview" sandbox="" srcDoc={safeDoc} className="w-full h-56 rounded-lg border border-slate-200 dark:border-slate-800 bg-white" />
        </div>
      </div>
    </ToolShell>
  );
};

export const CssBuildersTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [angle, setAngle] = useState(135);
  const [c1, setC1] = useState('#2563eb');
  const [c2, setC2] = useState('#10b981');
  const [radius, setRadius] = useState(16);
  const [blur, setBlur] = useState(24);
  const [spread, setSpread] = useState(0);
  const [cssInput, setCssInput] = useState('.card { color: #111; padding: 16px; }');
  const [layoutMode, setLayoutMode] = useState<'flex' | 'grid'>('flex');
  const [justify, setJustify] = useState('space-between');
  const [align, setAlign] = useState('center');
  const [gapPx, setGapPx] = useState(12);
  const [gridCols, setGridCols] = useState(3);

  const layoutCss = layoutMode === 'flex'
    ? `display: flex;\njustify-content: ${justify};\nalign-items: ${align};\ngap: ${gapPx}px;`
    : `display: grid;\ngrid-template-columns: repeat(${gridCols}, minmax(0, 1fr));\nalign-items: ${align};\ngap: ${gapPx}px;`;

  const cssSnippet = `background: linear-gradient(${angle}deg, ${c1}, ${c2});\nborder-radius: ${radius}px;\nbox-shadow: 0 12px ${blur}px ${spread}px rgba(15, 23, 42, 0.2);\n${layoutCss}`;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={cssSnippet}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-center">
          <div className="space-y-3 text-xs">
            <div><label>Gradient Angle ({angle}°)</label><input type="range" min={0} max={360} value={angle} onChange={(e) => setAngle(Number(e.target.value))} className="w-full" /></div>
            <div className="flex gap-3">
              <label className="flex items-center gap-2">Color 1 <input type="color" value={c1} onChange={(e) => setC1(e.target.value)} /></label>
              <label className="flex items-center gap-2">Color 2 <input type="color" value={c2} onChange={(e) => setC2(e.target.value)} /></label>
            </div>
            <div><label>Border Radius ({radius}px)</label><input type="range" min={0} max={64} value={radius} onChange={(e) => setRadius(Number(e.target.value))} className="w-full" /></div>
            <div><label>Shadow Blur ({blur}px)</label><input type="range" min={0} max={60} value={blur} onChange={(e) => setBlur(Number(e.target.value))} className="w-full" /></div>
            <div><label>Shadow Spread ({spread}px)</label><input type="range" min={-10} max={20} value={spread} onChange={(e) => setSpread(Number(e.target.value))} className="w-full" /></div>
          </div>
          <div className="flex flex-col items-center gap-3">
            <div className="w-48 h-36" style={{background: `linear-gradient(${angle}deg, ${c1}, ${c2})`, borderRadius: `${radius}px`, boxShadow: `0 12px ${blur}px ${spread}px rgba(15,23,42,0.25)`}} />
            <pre className="w-full p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] whitespace-pre-wrap">{cssSnippet}</pre>
          </div>
        </div>
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs">
          <div className="font-semibold">Flexbox & Grid Layout Playground</div>
          <div className="flex flex-wrap gap-2 items-center">
            <select value={layoutMode} onChange={(e) => setLayoutMode(e.target.value as 'flex' | 'grid')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="flex">display: flex</option><option value="grid">display: grid</option></select>
            {layoutMode === 'flex' ? (
              <select value={justify} onChange={(e) => setJustify(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="flex-start">flex-start</option><option value="center">center</option><option value="space-between">space-between</option><option value="space-evenly">space-evenly</option></select>
            ) : (
              <label>Cols: <input type="number" min={1} max={6} value={gridCols} onChange={(e) => setGridCols(Number(e.target.value))} className="w-16 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            )}
            <select value={align} onChange={(e) => setAlign(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="stretch">stretch</option><option value="center">center</option><option value="flex-start">start</option><option value="flex-end">end</option></select>
            <label>Gap ({gapPx}px) <input type="range" min={0} max={32} value={gapPx} onChange={(e) => setGapPx(Number(e.target.value))} /></label>
          </div>
          <div
            className="p-3 min-h-[84px] rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
            style={layoutMode === 'flex'
              ? {display: 'flex', justifyContent: justify, alignItems: align, gap: `${gapPx}px`}
              : {display: 'grid', gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`, alignItems: align, gap: `${gapPx}px`}}
          >
            {[1, 2, 3, 4].map((n) => <div key={n} className="px-3 py-2 rounded bg-blue-600 text-white font-mono text-center">Item {n}</div>)}
          </div>
        </div>
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex justify-between items-center text-xs">
            <span className="font-semibold">CSS Formatter / Minifier</span>
            <button type="button" onClick={() => setCssInput((s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim())} className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800">Minify CSS</button>
          </div>
          <textarea rows={3} value={cssInput} onChange={(e) => setCssInput(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        </div>
      </div>
    </ToolShell>
  );
};

const REGEX_PRESETS: Array<[string, string, string]> = [
  ['Email', '\\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}\\b', 'gi'],
  ['URL', 'https?:\\/\\/[\\w.-]+(?:\\.[\\w.-]+)+[\\w\\-._~:/?#[\\]@!$&\'()*+,;=.]*', 'gi'],
  ['IPv4', '\\b(?:25[0-5]|2[0-4]\\d|[01]?\\d\\d?)\\.(?:25[0-5]|2[0-4]\\d|[01]?\\d\\d?)\\.(?:25[0-5]|2[0-4]\\d|[01]?\\d\\d?)\\.(?:25[0-5]|2[0-4]\\d|[01]?\\d\\d?)\\b', 'g'],
  ['ISO Date', '\\b\\d{4}-\\d{2}-\\d{2}\\b', 'g'],
  ['HEX Color', '#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})\\b', 'g'],
];

export const JsRegexTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [pattern, setPattern] = useState('\\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}\\b');
  const [flags, setFlags] = useState('gi');
  const [sample, setSample] = useState('Reach us at support@example.com or sales@domain.org today.');
  const [codeStr, setCodeStr] = useState('function greet(name){return "Hello\\n"+name;}');

  const {matches, err} = useMemo(() => {
    try {
      const re = new RegExp(pattern, flags.includes('g') ? flags : `${flags}g`);
      return {matches: [...sample.matchAll(re)].map((m) => ({text: m[0], index: m.index ?? 0})), err: ''};
    } catch (e) {
      return {matches: [], err: e instanceof Error ? e.message : 'Invalid pattern'};
    }
  }, [pattern, flags, sample]);

  const formatJs = () => {
    let indent = 0;
    const out = codeStr.replace(/\s+/g, ' ').replace(/([{};])/g, '$1\n').split('\n').map((s) => s.trim()).filter(Boolean).map((line) => {
      if (line.startsWith('}')) indent = Math.max(0, indent - 1);
      const res = '  '.repeat(indent) + line;
      if (line.endsWith('{')) indent++;
      return res;
    }).join('\n');
    setCodeStr(out);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {REGEX_PRESETS.map(([lbl, pat, fl]) => (
            <button key={lbl} type="button" onClick={() => { setPattern(pat); setFlags(fl); }} className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 font-medium">{lbl}</button>
          ))}
        </div>
        <div className="flex gap-2">
          <input type="text" value={pattern} onChange={(e) => setPattern(e.target.value)} placeholder="Regex pattern" className="flex-1 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
          <input type="text" value={flags} onChange={(e) => setFlags(e.target.value)} placeholder="Flags" className="w-20 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        </div>
        <textarea rows={3} value={sample} onChange={(e) => setSample(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        {err ? <p className="text-xs text-rose-600 font-mono">{err}</p> : (
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 font-mono text-xs space-y-1">
            <div>Matches found: <strong>{matches.length}</strong></div>
            {matches.map((m, i) => <div key={i}>[{i}] "{m.text}" at index {m.index}</div>)}
          </div>
        )}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
          <div className="flex flex-wrap gap-2 items-center justify-between">
            <span className="font-semibold">JS Formatter / Minifier & String Escaper</span>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={formatJs} className="px-2.5 py-1 rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">Format JS</button>
              <button type="button" onClick={() => setCodeStr((s) => s.replace(/\s+/g, ' ').trim())} className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800">Minify JS</button>
              <button type="button" onClick={() => setCodeStr((s) => JSON.stringify(s))} className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800">Escape String</button>
              <button type="button" onClick={() => { try { const v = JSON.parse(codeStr); if (typeof v === 'string') setCodeStr(v); } catch {} }} className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800">Unescape</button>
            </div>
          </div>
          <textarea rows={4} value={codeStr} onChange={(e) => setCodeStr(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        </div>
      </div>
    </ToolShell>
  );
};
