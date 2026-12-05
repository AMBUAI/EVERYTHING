import React, {useEffect, useMemo, useState} from 'react';
import {diffLines} from 'diff';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  computeCsvColumnStats,
  filterCsvRecords,
  flattenJsonPaths,
  generateSeedDataset,
  generateSqlDdl,
  inferJsonSchemaDraft07,
  parseCsvRfc4180,
  parseSqlDumpReadOnly,
  profileCsvDataset,
  selectAndReorderCsvColumns,
  serializeCsvRfc4180,
  validateJsonWithDraft07Subset,
  type CsvFilterCondition,
  type SeedColumnConfig,
  type SqlTableDesign,
} from './batch09FileDataEngines';
import {computeBufferDigest} from './fileEngines';

function genId(prefix: string): string {
  const arr = new Uint32Array(2);
  crypto.getRandomValues(arr);
  return `${prefix}_${Date.now().toString(36)}_${arr[0].toString(36)}`;
}

const inputCls =
  'w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100';
const btnPrimaryCls =
  'h-10 px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-40';
const btnGhostCls =
  'h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800';

const SAMPLE_CSV =
  'id,name,department,salary,joined_at\n101,"Alice, M.",Engineering,98000,2023-04-12\n102,Bob Stone,Design,84000,2024-01-19\n103,Cara Patel,Engineering,105000,2022-09-03\n104,Dan Wu,Operations,,2025-02-01';

// #838 CSV Column Selector
const CsvColumnSelectorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rawCsv, setRawCsv] = useState(SAMPLE_CSV);
  const [colSearch, setColSearch] = useState('');
  const [orderedCols, setOrderedCols] = useState<string[]>([]);
  const [selectedSet, setSelectedSet] = useState<Set<string>>(new Set());

  const parsed = useMemo(() => parseCsvRfc4180(rawCsv), [rawCsv]);
  const headers = useMemo(() => (parsed[0] || []), [parsed]);
  const rows = useMemo(() => parsed.slice(1), [parsed]);

  useEffect(() => {
    setOrderedCols(headers);
    setSelectedSet(new Set(headers));
  }, [headers]);

  const activeOrdered = orderedCols.filter((c) => selectedSet.has(c));
  const out = useMemo(() => selectAndReorderCsvColumns(headers, rows, activeOrdered), [headers, rows, activeOrdered]);

  const move = (col: string, dir: -1 | 1) => {
    setOrderedCols((prev) => {
      const idx = prev.indexOf(col);
      if (idx < 0 || idx + dir < 0 || idx + dir >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(idx + dir, 0, item);
      return copy;
    });
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap gap-2 items-center">
            <label className={`${btnGhostCls} inline-flex items-center cursor-pointer`}>
              Load CSV File
              <input type="file" accept=".csv,.txt" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setRawCsv(await f.text()); }} />
            </label>
            <input value={colSearch} onChange={(e) => setColSearch(e.target.value)} placeholder="Search columns..." className={`${inputCls} max-w-xs`} />
            <button type="button" disabled={!out.headers.length} onClick={() => downloadText(out.csvText, 'selected-columns.csv', 'text/csv')} className={btnPrimaryCls}>Export Selected CSV</button>
          </div>
          <textarea rows={4} value={rawCsv} onChange={(e) => setRawCsv(e.target.value)} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {orderedCols.filter((c) => !colSearch || c.toLowerCase().includes(colSearch.toLowerCase())).map((col) => (
              <div key={col} className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 cursor-pointer truncate font-mono">
                  <input
                    type="checkbox"
                    checked={selectedSet.has(col)}
                    onChange={() => setSelectedSet((prev) => {
                      const next = new Set(prev);
                      if (next.has(col)) next.delete(col);
                      else next.add(col);
                      return next;
                    })}
                  />
                  <span className="truncate">{col}</span>
                </label>
                <div className="flex gap-1 shrink-0">
                  <button type="button" onClick={() => move(col, -1)} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700">↑</button>
                  <button type="button" onClick={() => move(col, 1)} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700">↓</button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {out.headers.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left font-mono">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">{out.headers.map((h) => <th key={h} className="p-2.5">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {out.rows.slice(0, 50).map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="p-2.5">{c}</td>)}</tr>)}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #839 CSV Row Filter
const CsvRowFilterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rawCsv, setRawCsv] = useState(SAMPLE_CSV);
  const parsed = useMemo(() => parseCsvRfc4180(rawCsv), [rawCsv]);
  const headers = useMemo(() => (parsed[0] || []), [parsed]);
  const rows = useMemo(() => parsed.slice(1), [parsed]);

  const [matchMode, setMatchMode] = useState<'all' | 'any'>('all');
  const [conditions, setConditions] = useState<CsvFilterCondition[]>([{id: 'c1', column: 'department', op: 'equals', value: 'Engineering'}]);

  const matched = useMemo(() => filterCsvRecords(headers, rows, conditions, matchMode), [headers, rows, conditions, matchMode]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className={`${btnGhostCls} inline-flex items-center cursor-pointer`}>
              Load CSV
              <input type="file" accept=".csv,.txt" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setRawCsv(await f.text()); }} />
            </label>
            <select value={matchMode} onChange={(e) => setMatchMode(e.target.value as 'all' | 'any')} className={`${inputCls} w-44`}>
              <option value="all">Match ALL rules (AND)</option>
              <option value="any">Match ANY rule (OR)</option>
            </select>
            <button type="button" onClick={() => setConditions((p) => [...p, {id: genId('f'), column: headers[0] || '', op: 'contains', value: ''}])} className={btnGhostCls}>+ Add Condition</button>
            <button type="button" onClick={() => downloadText(serializeCsvRfc4180([headers, ...matched]), 'filtered-rows.csv', 'text/csv')} className={btnPrimaryCls}>Export Filtered ({matched.length})</button>
          </div>
          <textarea rows={4} value={rawCsv} onChange={(e) => setRawCsv(e.target.value)} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />

          <div className="space-y-2">
            {conditions.map((c, idx) => (
              <div key={c.id} className="grid grid-cols-12 gap-2 items-center">
                <select value={c.column} onChange={(e) => setConditions((p) => p.map((x, i) => (i === idx ? {...x, column: e.target.value} : x)))} className="col-span-4 h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                  {headers.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
                <select value={c.op} onChange={(e) => setConditions((p) => p.map((x, i) => (i === idx ? {...x, op: e.target.value as CsvFilterCondition['op']} : x)))} className="col-span-3 h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="contains">Contains</option><option value="equals">Equals</option><option value="not_equals">Not Equals</option>
                  <option value="gt">&gt; Numeric</option><option value="gte">&gt;= Numeric</option><option value="lt">&lt; Numeric</option><option value="lte">&lt;= Numeric</option>
                  <option value="empty">Is Empty</option><option value="non_empty">Non-Empty</option>
                  <option value="date_before">Date Before (YYYY-MM-DD)</option><option value="date_after">Date After (YYYY-MM-DD)</option>
                </select>
                <input value={c.value} onChange={(e) => setConditions((p) => p.map((x, i) => (i === idx ? {...x, value: e.target.value} : x)))} placeholder="Target value" className="col-span-4 h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <button type="button" onClick={() => setConditions((p) => p.filter((_, i) => i !== idx))} className="col-span-1 text-rose-600 font-bold">×</button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <div className="p-3 border-b border-slate-200 dark:border-slate-800 font-mono text-slate-500">Matched {matched.length} of {rows.length} rows</div>
          <table className="w-full text-left font-mono">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">{headers.map((h) => <th key={h} className="p-2.5">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {matched.slice(0, 60).map((r, i) => <tr key={i}>{headers.map((_, ci) => <td key={ci} className="p-2.5">{r[ci] ?? ''}</td>)}</tr>)}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

// #840 CSV Column Statistics
const CsvColumnStatisticsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rawCsv, setRawCsv] = useState(SAMPLE_CSV);
  const [overrides, setOverrides] = useState<Record<string, 'auto' | 'numeric' | 'text'>>({});
  const parsed = useMemo(() => parseCsvRfc4180(rawCsv), [rawCsv]);
  const stats = useMemo(() => computeCsvColumnStats(parsed[0] || [], parsed.slice(1), overrides), [parsed, overrides]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap gap-2">
            <label className={`${btnGhostCls} inline-flex items-center cursor-pointer`}>
              Load CSV File
              <input type="file" accept=".csv,.txt" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setRawCsv(await f.text()); }} />
            </label>
            <button type="button" onClick={() => downloadText(JSON.stringify(stats, null, 2), 'csv-column-stats.json', 'application/json')} className={btnGhostCls}>Export JSON Stats</button>
          </div>
          <textarea rows={4} value={rawCsv} onChange={(e) => setRawCsv(e.target.value)} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {stats.map((st) => (
            <div key={st.column} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <strong className="font-mono text-sm">{st.column}</strong>
                <select
                  value={overrides[st.column] || 'auto'}
                  onChange={(e) => setOverrides((p) => ({...p, [st.column]: e.target.value as 'auto' | 'numeric' | 'text'}))}
                  className="h-8 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                >
                  <option value="auto">Auto ({st.detectedType})</option>
                  <option value="numeric">Force Numeric</option>
                  <option value="text">Force Text</option>
                </select>
              </div>
              <div className="font-mono text-slate-600 dark:text-slate-300">
                Count: {st.count} · Missing: {st.missing} · Unique: {st.unique}
              </div>
              {st.effectiveType === 'numeric' && st.min !== undefined && (
                <div className="font-mono p-2 rounded bg-slate-50 dark:bg-slate-950">
                  Min: <strong>{st.min}</strong> · Max: <strong>{st.max}</strong> · Mean: <strong>{st.mean}</strong> · Median: <strong>{st.median}</strong>
                </div>
              )}
              <div className="text-[11px] font-mono text-slate-500">
                Top Values: {st.topFrequencies.map((t) => `${t.value} (${t.count})`).join(' · ') || '-'}
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #841 JSON Path Explorer
const JsonPathExplorerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [jsonText, setJsonText] = useState('{\n  "orderId": "ORD-901",\n  "customer": {"name": "Alice", "tier": "Pro"},\n  "items": [{"sku": "A1", "qty": 2}, {"sku": "B4", "qty": 1}]\n}');
  const [search, setSearch] = useState('');

  const parsed = useMemo(() => {
    try {
      return {ok: true as const, data: JSON.parse(jsonText)};
    } catch (e) {
      return {ok: false as const, error: e instanceof Error ? e.message : 'Invalid JSON'};
    }
  }, [jsonText]);

  const flat = useMemo(() => (parsed.ok ? flattenJsonPaths(parsed.data) : {nodes: [], truncated: false}), [parsed]);
  const visible = flat.nodes.filter((n) => !search || n.path.toLowerCase().includes(search.toLowerCase()) || n.valuePreview.toLowerCase().includes(search.toLowerCase()));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap gap-2 items-center">
            <label className={`${btnGhostCls} inline-flex items-center cursor-pointer`}>
              Load JSON File
              <input type="file" accept=".json" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setJsonText(await f.text()); }} />
            </label>
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search key, path, or value..." className={`${inputCls} flex-1 min-w-[200px]`} />
          </div>
          <textarea rows={6} value={jsonText} onChange={(e) => setJsonText(e.target.value)} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          {!parsed.ok && <div className="text-rose-600 font-mono">Parse Error: {parsed.error}</div>}
          {flat.truncated && <div className="text-amber-600">Explorer capped display at 2,000 nodes to keep rendering fast.</div>}
        </div>

        {parsed.ok && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 font-mono">
            {visible.map((n, i) => (
              <div key={i} className="p-2.5 flex flex-wrap justify-between items-center gap-2">
                <div style={{paddingLeft: `${Math.min(n.depth, 6) * 14}px`}} className="min-w-0">
                  <span className="font-semibold text-blue-600 dark:text-blue-400">{n.path}</span>{' '}
                  <span className="text-slate-400">({n.type})</span> = <span>{n.valuePreview}</span>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => { navigator.clipboard.writeText(n.path); showToast(`Copied ${n.path}`, 'success'); }} className="text-slate-600 dark:text-slate-300 hover:underline">Copy Path</button>
                  <button type="button" onClick={() => { navigator.clipboard.writeText(n.valuePreview); showToast('Copied value', 'success'); }} className="text-blue-600 hover:underline">Copy Val</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #842 JSON Schema Builder
const JsonSchemaBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sampleJson, setSampleJson] = useState('{\n  "id": 42,\n  "title": "Starter Plan",\n  "price": 19.99,\n  "active": true,\n  "tags": ["annual", "business"]\n}');
  const [schemaText, setSchemaText] = useState('');
  const [assumptions, setAssumptions] = useState<string[]>([]);
  const [err, setErr] = useState('');

  const infer = () => {
    try {
      const parsed = JSON.parse(sampleJson);
      const res = inferJsonSchemaDraft07(parsed);
      setSchemaText(JSON.stringify(res.schema, null, 2));
      setAssumptions(res.assumptions);
      setErr('');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Invalid JSON sample.');
    }
  };

  useEffect(() => { infer(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex justify-between items-center">
              <h4 className="font-semibold">Sample JSON Input</h4>
              <button type="button" onClick={infer} className={btnPrimaryCls}>Infer Draft-07 Schema</button>
            </div>
            <textarea rows={14} value={sampleJson} onChange={(e) => setSampleJson(e.target.value)} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            {err && <div className="text-rose-600 font-mono">{err}</div>}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex justify-between items-center">
              <h4 className="font-semibold">Editable JSON Schema (Draft-07)</h4>
              <button type="button" disabled={!schemaText} onClick={() => downloadText(schemaText, 'schema.draft07.json', 'application/json')} className={btnGhostCls}>Download Schema JSON</button>
            </div>
            <textarea rows={14} value={schemaText} onChange={(e) => setSchemaText(e.target.value)} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
        </div>
        {assumptions.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="font-semibold">Inferred Schema Assumptions</div>
            {assumptions.map((a, i) => <div key={i} className="text-slate-600 dark:text-slate-300">- {a}</div>)}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #843 JSON Schema Validator
const JsonSchemaValidatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dataJson, setDataJson] = useState('{\n  "id": 10,\n  "email": "user@example.com",\n  "count": 0\n}');
  const [schemaJson, setSchemaJson] = useState('{\n  "$schema": "http://json-schema.org/draft-07/schema#",\n  "type": "object",\n  "required": ["id", "email"],\n  "additionalProperties": false,\n  "properties": {\n    "id": {"type": "integer", "minimum": 1},\n    "email": {"type": "string", "minLength": 5},\n    "count": {"type": "integer", "minimum": 1}\n  }\n}');

  const result = useMemo(() => {
    try {
      const data = JSON.parse(dataJson);
      const schema = JSON.parse(schemaJson) as Record<string, unknown>;
      return {parsedOk: true as const, ...validateJsonWithDraft07Subset(data, schema)};
    } catch (e) {
      return {parsedOk: false as const, parseError: e instanceof Error ? e.message : 'Invalid JSON'};
    }
  }, [dataJson, schemaJson]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
          <strong>Supported Draft-07 Subset:</strong> <code>type</code>, <code>properties</code>, <code>required</code>, <code>additionalProperties</code>, <code>items</code>, <code>minItems</code>/<code>maxItems</code>, <code>enum</code>, <code>const</code>, <code>minimum</code>/<code>maximum</code>, <code>exclusiveMinimum</code>/<code>Maximum</code>, <code>minLength</code>/<code>maxLength</code>, and <code>pattern</code>. Unsupported keywords are flagged explicitly.
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <textarea rows={11} value={dataJson} onChange={(e) => setDataJson(e.target.value)} placeholder="JSON Payload" className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 font-mono" />
          <textarea rows={11} value={schemaJson} onChange={(e) => setSchemaJson(e.target.value)} placeholder="JSON Schema" className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 font-mono" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          {!result.parsedOk ? (
            <div className="text-rose-600 font-mono">JSON Parse Error: {result.parseError}</div>
          ) : (
            <>
              <div className={`text-sm font-bold ${result.valid ? 'text-emerald-600' : 'text-rose-600'}`}>
                {result.valid ? 'Validation Passed (0 errors)' : `Validation Failed (${result.errors.length} error(s))`}
              </div>
              {result.unsupportedKeywords.length > 0 && (
                <div className="text-amber-600 font-mono">Unsupported keywords ignored: {result.unsupportedKeywords.join(', ')}</div>
              )}
              {result.errors.length > 0 && (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                  {result.errors.map((err, i) => (
                    <div key={i} className="py-2"><strong>{err.path}</strong> · Expected: {err.expected} · Actual: {err.actual} — {err.message}</div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #844 Database Table Designer
const DatabaseTableDesignerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [tables, setTables] = useState<SqlTableDesign[]>([
    {
      id: 't1',
      name: 'customers',
      columns: [
        {id: 'c1', name: 'id', type: 'INTEGER', primaryKey: true, nullable: false},
        {id: 'c2', name: 'email', type: 'VARCHAR(255)', primaryKey: false, nullable: false},
      ],
    },
    {
      id: 't2',
      name: 'orders',
      columns: [
        {id: 'c3', name: 'id', type: 'INTEGER', primaryKey: true, nullable: false},
        {id: 'c4', name: 'customer_id', type: 'INTEGER', primaryKey: false, nullable: false, foreignTable: 'customers', foreignColumn: 'id'},
        {id: 'c5', name: 'total_amount', type: 'DECIMAL(12,2)', primaryKey: false, nullable: false},
      ],
    },
  ]);

  const ddl = useMemo(() => generateSqlDdl(tables), [tables]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
          <strong>Offline Schema Modeller:</strong> Designs table schemas, foreign keys, and SQL <code>CREATE TABLE</code> DDL locally. Does not connect to a live database server.
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTables((p) => [...p, {id: genId('tbl'), name: `table_${p.length + 1}`, columns: [{id: genId('col'), name: 'id', type: 'INTEGER', primaryKey: true, nullable: false}]}])}
            className={btnPrimaryCls}
          >
            + Add Table
          </button>
          <button type="button" onClick={() => downloadText(ddl, 'schema.sql', 'text/sql')} className={btnGhostCls}>Download SQL DDL</button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {tables.map((tbl, ti) => (
            <div key={tbl.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <input value={tbl.name} onChange={(e) => setTables((p) => p.map((x, i) => (i === ti ? {...x, name: e.target.value} : x)))} className={`${inputCls} max-w-xs font-mono font-bold`} />
                <div className="flex gap-2">
                  <button type="button" onClick={() => setTables((p) => p.map((x, i) => (i === ti ? {...x, columns: [...x.columns, {id: genId('col'), name: 'new_col', type: 'TEXT', primaryKey: false, nullable: true}]} : x)))} className={btnGhostCls}>+ Col</button>
                  {tables.length > 1 && <button type="button" onClick={() => setTables((p) => p.filter((_, i) => i !== ti))} className="text-rose-600">Del</button>}
                </div>
              </div>
              <div className="space-y-2">
                {tbl.columns.map((col, ci) => (
                  <div key={col.id} className="grid grid-cols-12 gap-1.5 items-center font-mono">
                    <input value={col.name} onChange={(e) => setTables((p) => p.map((x, i) => (i === ti ? {...x, columns: x.columns.map((c, j) => (j === ci ? {...c, name: e.target.value} : c))} : x)))} className="col-span-3 h-8 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <input value={col.type} onChange={(e) => setTables((p) => p.map((x, i) => (i === ti ? {...x, columns: x.columns.map((c, j) => (j === ci ? {...c, type: e.target.value} : c))} : x)))} className="col-span-3 h-8 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <label className="col-span-2 inline-flex items-center gap-1 justify-center"><input type="checkbox" checked={col.primaryKey} onChange={(e) => setTables((p) => p.map((x, i) => (i === ti ? {...x, columns: x.columns.map((c, j) => (j === ci ? {...c, primaryKey: e.target.checked} : c))} : x)))} /> PK</label>
                    <label className="col-span-2 inline-flex items-center gap-1 justify-center"><input type="checkbox" checked={col.nullable} onChange={(e) => setTables((p) => p.map((x, i) => (i === ti ? {...x, columns: x.columns.map((c, j) => (j === ci ? {...c, nullable: e.target.checked} : c))} : x)))} /> Null</label>
                    <input
                      value={col.foreignTable ? `${col.foreignTable}.${col.foreignColumn || 'id'}` : ''}
                      onChange={(e) => {
                        const [ft, fc] = e.target.value.split('.');
                        setTables((p) => p.map((x, i) => (i === ti ? {...x, columns: x.columns.map((c, j) => (j === ci ? {...c, foreignTable: ft || undefined, foreignColumn: fc || 'id'} : c))} : x)));
                      }}
                      placeholder="FK tbl.col"
                      className="col-span-2 h-8 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-semibold">Entity Relationship Diagram</div>
          <div className="overflow-x-auto">
            <svg width={Math.max(520, tables.length * 220)} height={190} className="block text-[11px] font-mono">
              <defs>
                <marker id="fk-arrow" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
                  <polygon points="0 0, 8 3, 0 6" className="fill-blue-600" />
                </marker>
              </defs>
              {tables.map((t, idx) => {
                const x = 16 + idx * 215;
                const y = 20;
                return (
                  <g key={t.id} transform={`translate(${x}, ${y})`}>
                    <rect width={180} height={Math.min(150, 32 + t.columns.length * 18)} rx={6} className="fill-slate-50 dark:fill-slate-950 stroke-slate-300 dark:stroke-slate-700" />
                    <rect width={180} height={24} rx={6} className="fill-slate-900 dark:fill-slate-800" />
                    <text x={10} y={16} className="fill-white font-bold">{t.name.slice(0, 22)}</text>
                    {t.columns.slice(0, 6).map((c, ci) => (
                      <text key={c.id} x={10} y={40 + ci * 18} className="fill-slate-700 dark:fill-slate-300">
                        {c.primaryKey ? 'PK ' : c.foreignTable ? 'FK ' : '   '}{c.name}: {c.type.slice(0, 12)}
                      </text>
                    ))}
                  </g>
                );
              })}
              {tables.flatMap((t, fromIdx) =>
                t.columns
                  .filter((c) => c.foreignTable)
                  .map((c, ci) => {
                    const toIdx = tables.findIndex((tb) => tb.name.toLowerCase() === c.foreignTable!.toLowerCase());
                    if (toIdx < 0 || toIdx === fromIdx) return null;
                    const x1 = 16 + fromIdx * 215;
                    const x2 = 16 + toIdx * 215 + 180;
                    const y1 = 62 + ci * 18;
                    const y2 = 52;
                    return (
                      <path
                        key={`${t.id}-${c.id}`}
                        d={`M ${x1} ${y1} C ${(x1 + x2) / 2} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2} ${y2}`}
                        fill="none"
                        stroke="#2563eb"
                        strokeWidth={1.5}
                        markerEnd="url(#fk-arrow)"
                      />
                    );
                  })
              )}
            </svg>
          </div>
        </div>

        <pre className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 font-mono overflow-x-auto">{ddl}</pre>
      </div>
    </ToolShell>
  );
};

// #845 SQL Dataset Importer (Strictly Parse-Only)
const SqlDatasetImporterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sqlText, setSqlText] = useState(
    'CREATE TABLE items (id INTEGER PRIMARY KEY, title TEXT, price NUMERIC);\nINSERT INTO items (id, title, price) VALUES (1, \'Notebook\', 4.50);\nINSERT INTO items (id, title, price) VALUES (2, \'Pen\', 1.25);\nCREATE INDEX idx_items_title ON items(title);'
  );
  const report = useMemo(() => parseSqlDumpReadOnly(sqlText), [sqlText]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
          <strong>Parse-Only Inspection (SQL Is Never Executed):</strong> {report.notice}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap gap-2">
            <label className={`${btnGhostCls} inline-flex items-center cursor-pointer`}>
              Load .sql File
              <input type="file" accept=".sql,.txt" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setSqlText(await f.text()); }} />
            </label>
            <button type="button" onClick={() => downloadText(JSON.stringify(report, null, 2), 'sql-inspection-summary.json', 'application/json')} className={btnGhostCls}>Export Summary JSON</button>
          </div>
          <textarea rows={7} value={sqlText} onChange={(e) => setSqlText(e.target.value)} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h4 className="font-semibold">Detected Tables &amp; Columns ({report.tableDefinitions.length})</h4>
            {report.tableDefinitions.map((t, i) => (
              <div key={i} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 font-mono">
                <strong>{t.tableName}</strong>: {t.columns.join(', ')}
              </div>
            ))}
            {report.tableDefinitions.length === 0 && <p className="text-slate-500">No CREATE TABLE statements parsed.</p>}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h4 className="font-semibold">Statement Counts ({report.totalStatements} total · executed={String(report.executed)})</h4>
            <div className="font-mono space-y-1">
              {Object.entries(report.insertCountByTable).map(([tbl, cnt]) => (
                <div key={tbl}>INSERT INTO {tbl}: <strong>{cnt} statement(s)</strong></div>
              ))}
              {report.statements.slice(0, 12).map((s) => (
                <div key={s.index} className="text-slate-500 truncate">#{s.index} [{s.kind}] {s.targetTable}: {s.preview}</div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #846 Database Seed Data Generator
const SeedDataGeneratorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [tableName, setTableName] = useState('test_users');
  const [rowCount, setRowCount] = useState('15');
  const [columns, setColumns] = useState<SeedColumnConfig[]>([
    {id: 's1', name: 'id', type: 'integer', nullablePct: 0, unique: true},
    {id: 's2', name: 'email', type: 'email', nullablePct: 0, unique: true},
    {id: 's3', name: 'role', type: 'text', nullablePct: 0, unique: false, refValues: 'admin,editor,viewer'},
    {id: 's4', name: 'active', type: 'boolean', nullablePct: 0, unique: false},
    {id: 's5', name: 'created_at', type: 'date', nullablePct: 10, unique: false},
  ]);

  const [seedResult, setSeedResult] = useState(() => generateSeedDataset('test_users', columns, 15));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
          <strong>Synthetic Test Data Only:</strong> All generated emails use <code>@example.invalid</code> and synthetic placeholders; do not treat generated rows as real customer records.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap gap-3 items-end">
            <label className="space-y-1"><span>Target Table Name</span><input value={tableName} onChange={(e) => setTableName(e.target.value)} className={`${inputCls} w-44 font-mono`} /></label>
            <label className="space-y-1"><span>Row Count (1–200)</span><input type="number" min={1} max={200} value={rowCount} onChange={(e) => setRowCount(e.target.value)} className={`${inputCls} w-28 font-mono`} /></label>
            <button type="button" onClick={() => setColumns((p) => [...p, {id: genId('sc'), name: `col_${p.length + 1}`, type: 'text', nullablePct: 0, unique: false}])} className={btnGhostCls}>+ Column</button>
            <button type="button" onClick={() => setSeedResult(generateSeedDataset(tableName, columns, Number(rowCount) || 10))} className={btnPrimaryCls}>Generate Synthetic Rows</button>
            <button type="button" onClick={() => downloadText(seedResult.sqlInserts, `${seedResult.tableName}.seed.sql`, 'text/sql')} className={btnGhostCls}>Download SQL</button>
            <button type="button" onClick={() => downloadText(seedResult.csvText, `${seedResult.tableName}.seed.csv`, 'text/csv')} className={btnGhostCls}>Download CSV</button>
          </div>
          <div className="space-y-2">
            {columns.map((c, idx) => (
              <div key={c.id} className="grid grid-cols-12 gap-2 items-center font-mono">
                <input value={c.name} onChange={(e) => setColumns((p) => p.map((x, i) => (i === idx ? {...x, name: e.target.value} : x)))} className="col-span-3 h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <select value={c.type} onChange={(e) => setColumns((p) => p.map((x, i) => (i === idx ? {...x, type: e.target.value as SeedColumnConfig['type']} : x)))} className="col-span-2 h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="integer">integer</option><option value="float">float</option><option value="text">text</option><option value="email">email</option><option value="boolean">boolean</option><option value="date">date</option><option value="uuid">uuid</option>
                </select>
                <input type="number" min={0} max={90} value={c.nullablePct} onChange={(e) => setColumns((p) => p.map((x, i) => (i === idx ? {...x, nullablePct: Number(e.target.value)} : x)))} title="Null %" className="col-span-2 h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <label className="col-span-1 inline-flex items-center gap-1 font-sans"><input type="checkbox" checked={c.unique} onChange={(e) => setColumns((p) => p.map((x, i) => (i === idx ? {...x, unique: e.target.checked} : x)))} />Uniq</label>
                <input value={c.refValues || ''} onChange={(e) => setColumns((p) => p.map((x, i) => (i === idx ? {...x, refValues: e.target.value} : x)))} placeholder="FK/Enum pool (a,b,c)" className="col-span-3 h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <button type="button" onClick={() => columns.length > 1 && setColumns((p) => p.filter((_, i) => i !== idx))} className="col-span-1 text-rose-600 font-bold">×</button>
              </div>
            ))}
          </div>
        </div>
        <pre className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 font-mono max-h-80 overflow-auto">{seedResult.sqlInserts}</pre>
      </div>
    </ToolShell>
  );
};

// #847 File Collection Catalogue
interface FileCatalogueRec {
  id: string;
  kind: 'b9_file_catalogue';
  filename: string;
  collectionName: string;
  fileType: string;
  tags: string;
  description: string;
  storageRef: string;
  updatedAt: number;
}

const FileCollectionCatalogueTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<FileCatalogueRec[]>([]);
  const [collectionFilter, setCollectionFilter] = useState('all');
  const [form, setForm] = useState({filename: '', collectionName: 'General', fileType: 'PDF', tags: '', description: '', storageRef: ''});

  useEffect(() => {
    dbGetAll<FileCatalogueRec>('files').then((all) => setRows(all.filter((x) => x.kind === 'b9_file_catalogue').sort((a, b) => b.updatedAt - a.updatedAt)));
  }, []);

  const addEntry = async () => {
    if (!form.filename.trim()) return;
    const rec: FileCatalogueRec = {id: genId('fcat'), kind: 'b9_file_catalogue', ...form, filename: form.filename.trim(), updatedAt: Date.now()};
    await dbPut('files', rec);
    setRows((p) => [rec, ...p]);
    setForm({...form, filename: '', tags: '', description: '', storageRef: ''});
  };

  const collections = Array.from(new Set(rows.map((r) => r.collectionName)));
  const visible = rows.filter((r) => collectionFilter === 'all' || r.collectionName === collectionFilter);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
          <strong>Local Catalogue Scope:</strong> Indexes user-selected file references and descriptions locally in IndexedDB; web browsers cannot auto-index arbitrary system/Android folders without explicit selection.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input value={form.filename} onChange={(e) => setForm({...form, filename: e.target.value})} placeholder="File or Item Name *" className={inputCls} />
            <input value={form.collectionName} onChange={(e) => setForm({...form, collectionName: e.target.value})} placeholder="Collection (e.g. Tax 2026)" className={inputCls} />
            <input value={form.fileType} onChange={(e) => setForm({...form, fileType: e.target.value})} placeholder="Type (PDF, Archive, Photo)" className={inputCls} />
            <input value={form.tags} onChange={(e) => setForm({...form, tags: e.target.value})} placeholder="Tags (comma-separated)" className={inputCls} />
            <input value={form.storageRef} onChange={(e) => setForm({...form, storageRef: e.target.value})} placeholder="Manual Location / Drive Ref" className={inputCls} />
            <input value={form.description} onChange={(e) => setForm({...form, description: e.target.value})} placeholder="Description" className={inputCls} />
          </div>
          <div className="flex flex-wrap gap-2">
            <label className={`${btnGhostCls} inline-flex items-center cursor-pointer`}>
              Pre-fill from File
              <input type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setForm((p) => ({...p, filename: f.name, fileType: f.type || f.name.split('.').pop() || 'file', description: `${formatBytes(f.size)} · modified ${new Date(f.lastModified).toISOString().slice(0, 10)}`})); }} />
            </label>
            <button type="button" onClick={addEntry} className={btnPrimaryCls}>Add to Catalogue</button>
            <button type="button" onClick={() => downloadText(JSON.stringify(visible, null, 2), 'file-collection-catalogue.json', 'application/json')} className={btnGhostCls}>Export JSON</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setCollectionFilter('all')} className={`h-9 px-3 rounded-lg border ${collectionFilter === 'all' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border-slate-200 dark:border-slate-700'}`}>All ({rows.length})</button>
            {collections.map((c) => (
              <button key={c} type="button" onClick={() => setCollectionFilter(c)} className={`h-9 px-3 rounded-lg border ${collectionFilter === c ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border-slate-200 dark:border-slate-700'}`}>{c}</button>
            ))}
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {visible.map((r) => (
              <div key={r.id} className="py-3 flex justify-between items-start gap-3">
                <div>
                  <div className="font-semibold">{r.filename} <span className="font-normal text-slate-500">· {r.collectionName} · {r.fileType}</span></div>
                  <div className="text-slate-500">{r.description} {r.storageRef ? `· Loc: ${r.storageRef}` : ''} {r.tags ? `· Tags: ${r.tags}` : ''}</div>
                </div>
                <button type="button" onClick={async () => { await dbDelete('files', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Del</button>
              </div>
            ))}
            {visible.length === 0 && <p className="text-slate-500 py-3">No entries in this collection.</p>}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #848 File Version Register
interface FileVersionRec {
  id: string;
  kind: 'b9_file_version';
  fileGroup: string;
  versionLabel: string;
  dateYmd: string;
  changeNotes: string;
  sha256: string;
  textSnapshot: string;
  updatedAt: number;
}

const FileVersionRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [versions, setVersions] = useState<FileVersionRec[]>([]);
  const [fileGroup, setFileGroup] = useState('contract-draft.txt');
  const [versionLabel, setVersionLabel] = useState('v1.0');
  const [dateYmd, setDateYmd] = useState(new Date().toISOString().slice(0, 10));
  const [changeNotes, setChangeNotes] = useState('');
  const [textSnapshot, setTextSnapshot] = useState('');
  const [sha256, setSha256] = useState('');
  const [compareA, setCompareA] = useState('');
  const [compareB, setCompareB] = useState('');

  useEffect(() => {
    dbGetAll<FileVersionRec>('files').then((all) => setVersions(all.filter((x) => x.kind === 'b9_file_version').sort((a, b) => b.updatedAt - a.updatedAt)));
  }, []);

  const addVersion = async () => {
    if (!fileGroup.trim() || !versionLabel.trim()) return;
    const digest = sha256 || (textSnapshot ? await computeBufferDigest(new TextEncoder().encode(textSnapshot), 'SHA-256') : '');
    const rec: FileVersionRec = {
      id: genId('fver'),
      kind: 'b9_file_version',
      fileGroup: fileGroup.trim(),
      versionLabel: versionLabel.trim(),
      dateYmd,
      changeNotes: changeNotes.trim(),
      sha256: digest,
      textSnapshot: textSnapshot.slice(0, 64000),
      updatedAt: Date.now(),
    };
    await dbPut('files', rec);
    setVersions((p) => [rec, ...p]);
    setChangeNotes(''); setSha256('');
  };

  const diffChunks = useMemo(() => {
    const a = versions.find((v) => v.id === compareA);
    const b = versions.find((v) => v.id === compareB);
    if (!a || !b) return null;
    return {a, b, parts: diffLines(a.textSnapshot || '', b.textSnapshot || '')};
  }, [versions, compareA, compareB]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input value={fileGroup} onChange={(e) => setFileGroup(e.target.value)} placeholder="Document / File Group *" className={inputCls} />
            <input value={versionLabel} onChange={(e) => setVersionLabel(e.target.value)} placeholder="Version (v1.0, rev2) *" className={`${inputCls} font-mono`} />
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className={`${inputCls} font-mono`} />
            <label className={`${btnGhostCls} inline-flex items-center justify-center cursor-pointer`}>
              Hash / Snapshot File
              <input
                type="file"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const bytes = new Uint8Array(await f.arrayBuffer());
                  setSha256(await computeBufferDigest(bytes, 'SHA-256'));
                  setFileGroup(f.name);
                  if (f.size <= 64000) setTextSnapshot(new TextDecoder().decode(bytes));
                }}
              />
            </label>
          </div>
          <input value={changeNotes} onChange={(e) => setChangeNotes(e.target.value)} placeholder="Change notes / changelog summary" className={inputCls} />
          <textarea rows={3} value={textSnapshot} onChange={(e) => setTextSnapshot(e.target.value)} placeholder="Optional text snapshot (enables line diff comparison between versions)" className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={addVersion} className={btnPrimaryCls}>Register Version</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2 items-center">
            <span className="font-semibold">Compare Versions:</span>
            <select value={compareA} onChange={(e) => setCompareA(e.target.value)} className={`${inputCls} max-w-xs font-mono`}>
              <option value="">Baseline version A...</option>
              {versions.map((v) => <option key={v.id} value={v.id}>{v.fileGroup} ({v.versionLabel})</option>)}
            </select>
            <select value={compareB} onChange={(e) => setCompareB(e.target.value)} className={`${inputCls} max-w-xs font-mono`}>
              <option value="">Target version B...</option>
              {versions.map((v) => <option key={v.id} value={v.id}>{v.fileGroup} ({v.versionLabel})</option>)}
            </select>
          </div>

          {diffChunks && (
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
              <div>SHA-256 Match: <strong>{diffChunks.a.sha256 && diffChunks.a.sha256 === diffChunks.b.sha256 ? 'IDENTICAL' : 'DIFFERENT'}</strong></div>
              <div className="max-h-56 overflow-auto">
                {diffChunks.parts.map((part, i) => (
                  <pre key={i} className={part.added ? 'text-emerald-700 dark:text-emerald-400' : part.removed ? 'text-rose-700 dark:text-rose-400' : 'text-slate-500'}>
                    {(part.added ? '+ ' : part.removed ? '- ' : '  ') + part.value}
                  </pre>
                ))}
              </div>
            </div>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {versions.map((v) => (
              <div key={v.id} className="py-2.5 flex justify-between items-center gap-3">
                <div>
                  <div className="font-semibold">{v.fileGroup} · <span className="font-mono">{v.versionLabel}</span> · {v.dateYmd}</div>
                  <div className="text-slate-500 font-mono">{v.changeNotes || 'No notes'} {v.sha256 ? `· SHA256: ${v.sha256.slice(0, 16)}...` : ''}</div>
                </div>
                <button type="button" onClick={async () => { await dbDelete('files', v.id); setVersions((p) => p.filter((x) => x.id !== v.id)); }} className="text-rose-600">Del</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #849 File Manifest Generator
const FileManifestGeneratorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [includeHash, setIncludeHash] = useState(true);
  const [rows, setRows] = useState<Array<{path: string; size: number; mime: string; lastModified: string; sha256?: string}>>([]);
  const [busy, setBusy] = useState(false);

  const buildManifest = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    const out: typeof rows = [];
    for (const f of files) {
      let sha256: string | undefined;
      if (includeHash) {
        sha256 = await computeBufferDigest(new Uint8Array(await f.arrayBuffer()), 'SHA-256');
      }
      out.push({
        path: f.webkitRelativePath || f.name,
        size: f.size,
        mime: f.type || 'application/octet-stream',
        lastModified: new Date(f.lastModified).toISOString(),
        sha256,
      });
    }
    setRows(out);
    setBusy(false);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center gap-3">
          <label className={`${btnPrimaryCls} inline-flex items-center cursor-pointer`}>
            Select Files
            <input type="file" multiple className="hidden" onChange={(e) => buildManifest(Array.from(e.target.files || []))} />
          </label>
          <label className={`${btnGhostCls} inline-flex items-center cursor-pointer`}>
            Select Folder
            <input type="file" {...({webkitdirectory: ''} as Record<string, string>)} multiple className="hidden" onChange={(e) => buildManifest(Array.from(e.target.files || []))} />
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={includeHash} onChange={(e) => setIncludeHash(e.target.checked)} /> Compute SHA-256 Checksum</label>
          <button type="button" disabled={!rows.length} onClick={() => downloadText(JSON.stringify({generatedAt: new Date().toISOString(), count: rows.length, files: rows}, null, 2), 'file-manifest.json', 'application/json')} className={btnGhostCls}>Export JSON</button>
          <button
            type="button"
            disabled={!rows.length}
            onClick={() => downloadText(serializeCsvRfc4180([['Path', 'SizeBytes', 'MIME', 'LastModified', 'SHA256'], ...rows.map((r) => [r.path, String(r.size), r.mime, r.lastModified, r.sha256 || ''])]), 'file-manifest.csv', 'text/csv')}
            className={btnGhostCls}
          >
            Export CSV
          </button>
          {busy && <span className="text-blue-600 font-mono">Generating checksums...</span>}
        </div>
        {rows.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto font-mono">
            <table className="w-full text-left">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-sans"><th className="p-3">Path</th><th className="p-3 text-right">Size</th><th className="p-3">MIME</th><th className="p-3">SHA-256</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((r, i) => <tr key={i}><td className="p-3">{r.path}</td><td className="p-3 text-right">{r.size}</td><td className="p-3 text-slate-500">{r.mime}</td><td className="p-3 text-slate-500">{r.sha256 || '-'}</td></tr>)}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #850 Dataset Profile Reporter
const DatasetProfileReporterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rawCsv, setRawCsv] = useState(SAMPLE_CSV);
  const profile = useMemo(() => profileCsvDataset(rawCsv), [rawCsv]);

  const markdownReport = useMemo(() => {
    const lines = [
      '# Dataset Profile Report',
      `- Rows: ${profile.rowCount}`,
      `- Columns: ${profile.columnCount}`,
      `- Duplicate Rows: ${profile.duplicateRowCount}`,
      `- Total Missing Cells: ${profile.totalMissingCells}`,
      '',
      '## Columns',
      ...profile.columns.map((c) => `- **${c.column}** (${c.effectiveType}): missing ${c.missing}, unique ${c.unique}${c.mean !== undefined ? `, min=${c.min}, max=${c.max}, mean=${c.mean}` : ''}`),
    ];
    return lines.join('\n');
  }, [profile]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap gap-2">
            <label className={`${btnGhostCls} inline-flex items-center cursor-pointer`}>
              Load CSV Dataset
              <input type="file" accept=".csv,.txt" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setRawCsv(await f.text()); }} />
            </label>
            <button type="button" onClick={() => downloadText(markdownReport, 'dataset-profile-report.md', 'text/markdown')} className={btnPrimaryCls}>Export Markdown Report</button>
            <button type="button" onClick={() => downloadText(JSON.stringify(profile, null, 2), 'dataset-profile-report.json', 'application/json')} className={btnGhostCls}>Export JSON Report</button>
          </div>
          <textarea rows={4} value={rawCsv} onChange={(e) => setRawCsv(e.target.value)} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500 font-sans">Rows</div><strong className="text-lg">{profile.rowCount}</strong></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500 font-sans">Columns</div><strong className="text-lg">{profile.columnCount}</strong></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500 font-sans">Duplicate Rows</div><strong className="text-lg">{profile.duplicateRowCount}</strong></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500 font-sans">Missing Cells</div><strong className="text-lg">{profile.totalMissingCells}</strong></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left font-mono">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-sans"><th className="p-3">Column</th><th className="p-3">Type</th><th className="p-3 text-right">Missing</th><th className="p-3 text-right">Unique</th><th className="p-3">Summary</th></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {profile.columns.map((c) => (
                <tr key={c.column}>
                  <td className="p-3 font-semibold">{c.column}</td>
                  <td className="p-3">{c.effectiveType}</td>
                  <td className="p-3 text-right">{c.missing}</td>
                  <td className="p-3 text-right">{c.unique}</td>
                  <td className="p-3 text-slate-500">{c.mean !== undefined ? `min=${c.min}, max=${c.max}, mean=${c.mean}, med=${c.median}` : c.topFrequencies.slice(0, 3).map((t) => `${t.value}(${t.count})`).join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch09FilesPartB(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b9-838': return <CsvColumnSelectorTool {...props} />;
    case 'b9-839': return <CsvRowFilterTool {...props} />;
    case 'b9-840': return <CsvColumnStatisticsTool {...props} />;
    case 'b9-841': return <JsonPathExplorerTool {...props} />;
    case 'b9-842': return <JsonSchemaBuilderTool {...props} />;
    case 'b9-843': return <JsonSchemaValidatorTool {...props} />;
    case 'b9-844': return <DatabaseTableDesignerTool {...props} />;
    case 'b9-845': return <SqlDatasetImporterTool {...props} />;
    case 'b9-846': return <SeedDataGeneratorTool {...props} />;
    case 'b9-847': return <FileCollectionCatalogueTool {...props} />;
    case 'b9-848': return <FileVersionRegisterTool {...props} />;
    case 'b9-849': return <FileManifestGeneratorTool {...props} />;
    case 'b9-850': return <DatasetProfileReporterTool {...props} />;
    default: return null;
  }
}
