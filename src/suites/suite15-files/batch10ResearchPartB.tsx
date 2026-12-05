import React, {useEffect, useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {computeCsvColumnStats} from './batch09FileDataEngines';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {
  analyzeMissingData,
  analyzePercentiles,
  buildCrossTabulation,
  buildFrequencyDistribution,
  buildPivotTable,
  computeCorrelation,
  computeDataQualityScorecard,
  computeMovingAverages,
  fitLinearRegression,
  formatResearchCitation,
  parseDatasetText,
  serializeCsvRfc4180,
  validateDatasetRules,
  type CitationStyle,
  type DataValidationRule,
} from './batch10ResearchEngines';
import {DatasetPickerBar, makeB10Id, type StoredResearchDataset} from './batch10ResearchPartA';

const SAMPLE_RESEARCH_CSV = [
  'Date,Region,Category,Score,Spend,Orders',
  '2026-01-15,North,Alpha,78,1200,12',
  '2026-02-15,North,Beta,82,1350,15',
  '2026-03-15,South,Alpha,71,980,9',
  '2026-04-15,South,Beta,88,1620,18',
  '2026-05-15,East,Alpha,91,1890,21',
  '2026-06-15,West,,65,850,8',
  '2026-07-15,East,Beta,94,2100,24',
].join('\n');

// 914. MOVING AVERAGE CALCULATOR
const MovingAverageTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [csv, setCsv] = useState(SAMPLE_RESEARCH_CSV);
  const parsed = useMemo(() => parseDatasetText(csv), [csv]);
  const [col, setCol] = useState('Score');
  const [win, setWin] = useState('3');
  const [mode, setMode] = useState<'sma' | 'wma'>('sma');

  const effCol = parsed.headers.includes(col) ? col : (parsed.headers[0] || '');
  const idx = parsed.headers.indexOf(effCol);
  const nums = idx >= 0 ? parsed.rows.map((r) => Number(r[idx])).filter((n) => Number.isFinite(n)) : [];
  const res = useMemo(() => computeMovingAverages(nums, Number(win) || 3, mode), [nums, win, mode]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <DatasetPickerBar csvText={csv} onChangeCsv={(t) => setCsv(t)} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center">
          <select value={effCol} onChange={(e) => setCol(e.target.value)} className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {parsed.headers.map((h) => <option key={h} value={h}>Column: {h}</option>)}
          </select>
          <select value={mode} onChange={(e) => setMode(e.target.value as 'sma' | 'wma')} className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="sma">Simple Moving Average</option><option value="wma">Weighted Moving Average</option>
          </select>
          <label className="flex items-center gap-1.5">Window:<input type="number" min={2} max={50} value={win} onChange={(e) => setWin(e.target.value)} className="w-20 h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          {res.ok && (
            <button type="button" onClick={() => downloadText(serializeCsvRfc4180([['Period', 'Value', 'MovingAverage', 'Status'], ...res.rows.map((r) => [String(r.index), String(r.value), String(r.average ?? ''), r.excluded ? 'Excluded initial period' : 'Calculated'])]), 'moving-average.csv', 'text/csv')} className="h-10 px-3 rounded-lg bg-blue-600 text-white font-semibold">Export CSV</button>
          )}
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-semibold">Excluded Initial Periods: {res.excludedInitialCount} (fewer than window={win} prior values)</div>
            <table className="w-full text-left font-mono text-xs">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800"><th className="p-2">Period</th><th className="p-2 text-right">Value</th><th className="p-2 text-right">{mode.toUpperCase()}</th><th className="p-2">Note</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {res.rows.map((r) => (
                  <tr key={r.index}><td className="p-2">{r.index}</td><td className="p-2 text-right">{r.value}</td><td className="p-2 text-right font-bold">{r.average ?? '—'}</td><td className="p-2 text-slate-500">{r.excluded ? 'Excluded initial period' : 'Active'}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// 915. PERCENTILE ANALYSER
const PercentileAnalyserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [csv, setCsv] = useState(SAMPLE_RESEARCH_CSV);
  const parsed = useMemo(() => parseDatasetText(csv), [csv]);
  const [col, setCol] = useState('Score');
  const [pct, setPct] = useState('90');

  const effCol = parsed.headers.includes(col) ? col : (parsed.headers[0] || '');
  const idx = parsed.headers.indexOf(effCol);
  const nums = idx >= 0 ? parsed.rows.map((r) => Number(r[idx])).filter((n) => Number.isFinite(n)) : [];
  const res = useMemo(() => analyzePercentiles(nums, Number(pct) || 50), [nums, pct]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <DatasetPickerBar csvText={csv} onChangeCsv={(t) => setCsv(t)} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center">
          <select value={effCol} onChange={(e) => setCol(e.target.value)} className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {parsed.headers.map((h) => <option key={h} value={h}>Column: {h}</option>)}
          </select>
          <label className="flex items-center gap-1.5">Target Percentile (0–100):<input type="number" min={0} max={100} value={pct} onChange={(e) => setPct(e.target.value)} className="w-24 h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 font-mono">
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">P{pct}: <strong className="text-blue-600">{res.customValue}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Q1 (25%): <strong>{res.q1}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Median: <strong>{res.median}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Q3 (75%): <strong>{res.q3}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">IQR: <strong>{res.iqr}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">N: <strong>{res.count}</strong></div>
            </div>
            <div className="text-slate-500">Method: {res.methodDoc}</div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 916. FREQUENCY DISTRIBUTION BUILDER
const FrequencyDistributionTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [csv, setCsv] = useState(SAMPLE_RESEARCH_CSV);
  const parsed = useMemo(() => parseDatasetText(csv), [csv]);
  const [col, setCol] = useState('Score');
  const [mode, setMode] = useState<'categorical' | 'numeric_bins'>('numeric_bins');
  const [bins, setBins] = useState('4');

  const effCol = parsed.headers.includes(col) ? col : (parsed.headers[0] || '');
  const idx = parsed.headers.indexOf(effCol);
  const rows = useMemo(() => buildFrequencyDistribution(idx >= 0 ? parsed.rows.map((r) => r[idx] ?? '') : [], mode, Number(bins) || 5), [parsed, idx, mode, bins]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <DatasetPickerBar csvText={csv} onChangeCsv={(t) => setCsv(t)} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center">
          <select value={effCol} onChange={(e) => setCol(e.target.value)} className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {parsed.headers.map((h) => <option key={h} value={h}>Column: {h}</option>)}
          </select>
          <select value={mode} onChange={(e) => setMode(e.target.value as 'categorical' | 'numeric_bins')} className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="numeric_bins">Numeric Intervals</option><option value="categorical">Category Frequency</option>
          </select>
          {mode === 'numeric_bins' && (
            <label className="flex items-center gap-1.5">Intervals:<input type="number" min={1} max={25} value={bins} onChange={(e) => setBins(e.target.value)} className="w-20 h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          )}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          {rows.map((r) => (
            <div key={r.label} className="space-y-1">
              <div className="flex justify-between font-mono">
                <span>{r.label}</span>
                <span>Freq: {r.count} · Rel: {r.relativePct}% · Cum: {r.cumulativeCount} ({r.cumulativePct}%)</span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800">
                <div className="h-full rounded-full bg-blue-600" style={{width: `${r.relativePct}%`}} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 917. DATA CROSS-TABULATION TOOL
const CrossTabulationTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [csv, setCsv] = useState(SAMPLE_RESEARCH_CSV);
  const parsed = useMemo(() => parseDatasetText(csv), [csv]);
  const [rowCol, setRowCol] = useState('Region');
  const [colCol, setColCol] = useState('Category');
  const [filter, setFilter] = useState('');

  const er = parsed.headers.includes(rowCol) ? rowCol : (parsed.headers[0] || '');
  const ec = parsed.headers.includes(colCol) ? colCol : (parsed.headers[1] || parsed.headers[0] || '');
  const ct = useMemo(() => buildCrossTabulation(parsed.headers, parsed.rows, er, ec, filter), [parsed, er, ec, filter]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <DatasetPickerBar csvText={csv} onChangeCsv={(t) => setCsv(t)} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2">
          <select value={er} onChange={(e) => setRowCol(e.target.value)} className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {parsed.headers.map((h) => <option key={h} value={h}>Row: {h}</option>)}
          </select>
          <select value={ec} onChange={(e) => setColCol(e.target.value)} className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {parsed.headers.map((h) => <option key={h} value={h}>Column: {h}</option>)}
          </select>
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter row label..." className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={() => downloadText(serializeCsvRfc4180([[er, ...ct.colLabels, 'Row Total'], ...ct.rowLabels.map((rl) => [rl, ...ct.colLabels.map((cl) => String(ct.counts[rl]?.[cl] || 0)), String(ct.rowTotals[rl] || 0)])]), 'crosstab.csv', 'text/csv')} className="h-10 px-3 rounded-lg bg-blue-600 text-white font-semibold">Export CSV</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800"><th className="p-3">{er} \ {ec}</th>{ct.colLabels.map((cl) => <th key={cl} className="p-3 text-right">{cl}</th>)}<th className="p-3 text-right font-bold">Row Total</th></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {ct.rowLabels.map((rl) => (
                <tr key={rl}>
                  <td className="p-3 font-semibold">{rl}</td>
                  {ct.colLabels.map((cl) => {
                    const c = ct.counts[rl]?.[cl] || 0;
                    const p = ct.grandTotal ? ((c / ct.grandTotal) * 100).toFixed(1) : '0.0';
                    return <td key={cl} className="p-3 text-right">{c} ({p}%)</td>;
                  })}
                  <td className="p-3 text-right font-bold">{ct.rowTotals[rl]}</td>
                </tr>
              ))}
              <tr className="bg-slate-50 dark:bg-slate-800/40 font-bold">
                <td className="p-3">Column Total</td>
                {ct.colLabels.map((cl) => <td key={cl} className="p-3 text-right">{ct.colTotals[cl]}</td>)}
                <td className="p-3 text-right">{ct.grandTotal}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

// 918. MISSING DATA ANALYSER
const MissingDataAnalyserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [csv, setCsv] = useState(SAMPLE_RESEARCH_CSV);
  const parsed = useMemo(() => parseDatasetText(csv), [csv]);
  const analysis = useMemo(() => analyzeMissingData(parsed.headers, parsed.rows), [parsed]);
  const [fillToken, setFillToken] = useState('N/A');

  const exportCleaned = (mode: 'drop_incomplete' | 'fill_token') => {
    const cleanedRows = mode === 'drop_incomplete'
      ? parsed.rows.filter((r) => parsed.headers.every((_, i) => (r[i] ?? '').trim() !== ''))
      : parsed.rows.map((r) => parsed.headers.map((_, i) => ((r[i] ?? '').trim() === '' ? fillToken : r[i])));
    downloadText(serializeCsvRfc4180([parsed.headers, ...cleanedRows]), `cleaned-${mode}.csv`, 'text/csv');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <DatasetPickerBar csvText={csv} onChangeCsv={(t) => setCsv(t)} />
        <div className="grid grid-cols-3 gap-3 font-mono">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Total Rows: <strong>{analysis.totalRows}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Complete Rows: <strong className="text-emerald-600">{analysis.completeRows}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Incomplete Rows: <strong className="text-amber-600">{analysis.incompleteRows}</strong></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-semibold">Missing Cells per Column</div>
          {analysis.perColumn.map((c) => (
            <div key={c.column} className="flex justify-between font-mono border-b border-slate-100 dark:border-slate-800 py-1">
              <span>{c.column}</span><span>{c.missingCount} missing ({c.missingPct}%)</span>
            </div>
          ))}
          <div className="font-semibold pt-2">Missingness Patterns</div>
          {analysis.patterns.map((p) => (
            <div key={p.signature} className="flex justify-between font-mono text-slate-600 dark:text-slate-300">
              <span>{p.signature}</span><span>{p.count} rows</span>
            </div>
          ))}
          <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => exportCleaned('drop_incomplete')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">Export Non-Destructive Drop Incomplete CSV</button>
            <input value={fillToken} onChange={(e) => setFillToken(e.target.value)} className="w-24 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={() => exportCleaned('fill_token')} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Export Filled Missing CSV</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// 919. DATA VALIDATION RULE BUILDER
const DataValidationRuleTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [csv, setCsv] = useState(SAMPLE_RESEARCH_CSV);
  const parsed = useMemo(() => parseDatasetText(csv), [csv]);
  const [rules, setRules] = useState<DataValidationRule[]>([
    {id: 'r1', column: 'Category', ruleType: 'required'},
    {id: 'r2', column: 'Score', ruleType: 'numeric_range', min: 0, max: 100},
    {id: 'r3', column: 'Date', ruleType: 'date_iso'},
  ]);
  const [col, setCol] = useState('Score');
  const [rType, setRType] = useState<DataValidationRule['ruleType']>('numeric_range');
  const [minV, setMinV] = useState('0');
  const [maxV, setMaxV] = useState('100');
  const [allowedRaw, setAllowedRaw] = useState('Alpha, Beta');
  const [otherCol, setOtherCol] = useState('Orders');

  const report = useMemo(() => validateDatasetRules(parsed.headers, parsed.rows, rules), [parsed, rules]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <DatasetPickerBar csvText={csv} onChangeCsv={(t) => setCsv(t)} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <select value={parsed.headers.includes(col) ? col : (parsed.headers[0] || '')} onChange={(e) => setCol(e.target.value)} className="h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {parsed.headers.map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
            <select value={rType} onChange={(e) => setRType(e.target.value as DataValidationRule['ruleType'])} className="h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="required">Required</option><option value="numeric_range">Numeric Range</option><option value="text_length">Text Length</option><option value="allowed_values">Allowed Categories</option><option value="date_iso">ISO Date (YYYY-MM-DD)</option><option value="unique">Unique Values</option><option value="cross_column">Cross-Column (&gt;=)</option>
            </select>
            {(rType === 'numeric_range' || rType === 'text_length') && (
              <>
                <input type="number" value={minV} onChange={(e) => setMinV(e.target.value)} placeholder="Min" className="h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" value={maxV} onChange={(e) => setMaxV(e.target.value)} placeholder="Max" className="h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </>
            )}
            {rType === 'allowed_values' && (
              <input value={allowedRaw} onChange={(e) => setAllowedRaw(e.target.value)} placeholder="Comma list" className="sm:col-span-2 h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            )}
            {rType === 'cross_column' && (
              <select value={otherCol} onChange={(e) => setOtherCol(e.target.value)} className="sm:col-span-2 h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {parsed.headers.map((h) => <option key={h} value={h}>Compare &gt;= {h}</option>)}
              </select>
            )}
            <button
              type="button"
              onClick={() => setRules((p) => [...p, {
                id: makeB10Id('vr'),
                column: parsed.headers.includes(col) ? col : (parsed.headers[0] || ''),
                ruleType: rType,
                min: Number(minV),
                max: Number(maxV),
                allowedList: allowedRaw.split(',').map((x) => x.trim()).filter(Boolean),
                otherColumn: otherCol,
                crossOp: 'gte',
              }])}
              className="h-10 px-3 rounded-lg bg-blue-600 text-white font-semibold"
            >+ Add Rule</button>
          </div>
          <div className="flex flex-wrap gap-2">
            {rules.map((r) => (
              <span key={r.id} className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 font-mono">
                {r.column}: {r.ruleType}
                <button type="button" onClick={() => setRules((p) => p.filter((x) => x.id !== r.id))} className="text-rose-600">×</button>
              </span>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center">
            <span className="font-semibold">Validation Failures: {report.failures.length} / {report.totalChecks} checks</span>
            <button type="button" onClick={() => downloadText(serializeCsvRfc4180([['Row', 'Column', 'Rule', 'Value', 'Reason'], ...report.failures.map((f) => [String(f.rowIndex), f.column, f.ruleType, f.value, f.reason])]), 'validation-report.csv', 'text/csv')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">Export Report CSV</button>
          </div>
          {report.failures.map((f, i) => (
            <div key={i} className="p-2 rounded bg-rose-50 dark:bg-rose-950/30 font-mono text-rose-800 dark:text-rose-200">
              Row {f.rowIndex} [{f.column} · {f.ruleType}] &quot;{f.value}&quot;: {f.reason}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 920. DATA QUALITY SCORECARD
const DataQualityScorecardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [csv, setCsv] = useState(SAMPLE_RESEARCH_CSV);
  const parsed = useMemo(() => parseDatasetText(csv), [csv]);
  const [weights, setWeights] = useState({completeness: 25, validity: 25, uniqueness: 20, consistency: 15, formatCompliance: 15});
  const card = useMemo(() => computeDataQualityScorecard(parsed.headers, parsed.rows, weights), [parsed, weights]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <DatasetPickerBar csvText={csv} onChangeCsv={(t) => setCsv(t)} />
        <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200">
          <strong>Quality Disclosure:</strong> These calculated percentages are transparent user-configured metrics — not an official audit certification.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 font-mono">
          {([
            ['Completeness', 'completeness', card.completeness],
            ['Validity', 'validity', card.validity],
            ['Uniqueness', 'uniqueness', card.uniqueness],
            ['Consistency', 'consistency', card.consistency],
            ['Format', 'formatCompliance', card.formatCompliance],
          ] as const).map(([label, key, score]) => (
            <div key={key} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="text-slate-500">{label}</div>
              <div className="text-base font-bold">{score}%</div>
              <input type="number" min={0} max={100} value={weights[key]} onChange={(e) => setWeights((p) => ({...p, [key]: Number(e.target.value) || 0}))} className="w-full h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px]" />
            </div>
          ))}
          <div className="p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800">
            <div className="text-blue-700 dark:text-blue-300">Overall Weighted</div>
            <div className="text-xl font-bold text-blue-700 dark:text-blue-300">{card.weightedOverall}%</div>
          </div>
        </div>
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300">{card.explanation}</div>
      </div>
    </ToolShell>
  );
};

// 921. RESEARCH REFERENCE MANAGER
export interface ResearchRefRec {
  id: string;
  kind: 'b10_reference';
  title: string;
  author: string;
  publication: string;
  year: string;
  doi: string;
  url: string;
  notes: string;
  tags: string[];
}

const ResearchReferenceManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [refs, setRefs] = useState<ResearchRefRec[]>([]);
  const [editId, setEditId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [publication, setPublication] = useState('');
  const [year, setYear] = useState('');
  const [doi, setDoi] = useState('');
  const [url, setUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [q, setQ] = useState('');

  const refresh = () => dbGetAll<ResearchRefRec>('toolState').then((all) => setRefs(all.filter((r) => r.kind === 'b10_reference')));
  useEffect(() => { void refresh(); }, []);

  const saveRef = async () => {
    if (!title.trim()) return;
    await dbPut('toolState', {
      id: editId || makeB10Id('b10ref'),
      kind: 'b10_reference',
      title: title.trim(),
      author: author.trim(),
      publication: publication.trim(),
      year: year.trim(),
      doi: doi.trim(),
      url: url.trim(),
      notes: notes.trim(),
      tags: tagsRaw.split(',').map((t) => t.trim()).filter(Boolean),
    });
    setEditId(null); setTitle(''); setAuthor(''); setPublication(''); setYear(''); setDoi(''); setUrl(''); setNotes(''); setTagsRaw('');
    refresh();
  };

  const filtered = refs.filter((r) => !q.trim() || `${r.title} ${r.author} ${r.publication} ${r.tags.join(' ')} ${r.doi}`.toLowerCase().includes(q.toLowerCase()));

  const exportBib = () => {
    const bib = filtered.map((r, i) => `@article{ref${i + 1},\n  title={${r.title}},\n  author={${r.author}},\n  journal={${r.publication}},\n  year={${r.year}}${r.doi ? `,\n  doi={${r.doi}}` : ''}\n}`).join('\n\n');
    downloadText(bib, 'research-references.bib', 'text/plain');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title *" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Author(s)" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={publication} onChange={(e) => setPublication(e.target.value)} placeholder="Publication / Journal" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={year} onChange={(e) => setYear(e.target.value)} placeholder="Year" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={doi} onChange={(e) => setDoi(e.target.value)} placeholder="DOI" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="URL" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Research notes" className="sm:col-span-2 h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={tagsRaw} onChange={(e) => setTagsRaw(e.target.value)} placeholder="Tags (comma-separated)" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={saveRef} className="h-10 px-4 rounded-lg bg-blue-600 text-white font-semibold">{editId ? 'Update Reference' : 'Add Reference'}</button>
            <button type="button" onClick={exportBib} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Export BibTeX</button>
            <button type="button" onClick={() => downloadText(JSON.stringify(filtered, null, 2), 'references.json', 'application/json')} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Export JSON</button>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search references..." className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          {filtered.map((r) => (
            <div key={r.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex justify-between gap-2">
              <div className="space-y-0.5">
                <div className="font-semibold text-slate-900 dark:text-white">{r.title} {r.year && `(${r.year})`}</div>
                <div className="text-slate-600 dark:text-slate-400">{r.author || 'No author entered'} · {r.publication || 'No publication'} {r.doi && `· DOI: ${r.doi}`}</div>
                {r.notes && <div className="text-slate-500">{r.notes}</div>}
              </div>
              <div className="flex gap-2 shrink-0">
                <button type="button" onClick={() => { setEditId(r.id); setTitle(r.title); setAuthor(r.author); setPublication(r.publication); setYear(r.year); setDoi(r.doi); setUrl(r.url); setNotes(r.notes); setTagsRaw(r.tags.join(', ')); }} className="text-blue-600 hover:underline">Edit</button>
                <button type="button" onClick={async () => { await dbDelete('toolState', r.id); refresh(); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 922. CITATION FORMAT BUILDER
const CitationFormatBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [savedRefs, setSavedRefs] = useState<ResearchRefRec[]>([]);
  const [style, setStyle] = useState<CitationStyle>('APA');
  const [authors, setAuthors] = useState('');
  const [title, setTitle] = useState('');
  const [publication, setPublication] = useState('');
  const [year, setYear] = useState('');
  const [volume, setVolume] = useState('');
  const [pages, setPages] = useState('');
  const [doiOrUrl, setDoiOrUrl] = useState('');
  const [manualOverride, setManualOverride] = useState('');

  useEffect(() => {
    dbGetAll<ResearchRefRec>('toolState').then((all) => setSavedRefs(all.filter((r) => r.kind === 'b10_reference')));
  }, []);

  const built = useMemo(() => formatResearchCitation({authors, title, publication, year, volume, pages, doiOrUrl}, style), [authors, title, publication, year, volume, pages, doiOrUrl, style]);
  const outputText = manualOverride.trim() ? manualOverride : built.formatted;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={outputText}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2 items-center">
            <select value={style} onChange={(e) => { setStyle(e.target.value as CitationStyle); setManualOverride(''); }} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold">
              <option value="APA">APA (7th Edition)</option><option value="MLA">MLA (9th Edition)</option><option value="Chicago">Chicago (17th)</option><option value="IEEE">IEEE</option>
            </select>
            {savedRefs.length > 0 && (
              <select
                defaultValue=""
                onChange={(e) => {
                  const found = savedRefs.find((r) => r.id === e.target.value);
                  if (found) {
                    setAuthors(found.author); setTitle(found.title); setPublication(found.publication); setYear(found.year); setDoiOrUrl(found.doi || found.url); setManualOverride('');
                  }
                }}
                className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Import from Reference Manager ({savedRefs.length})</option>
                {savedRefs.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
              </select>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={authors} onChange={(e) => setAuthors(e.target.value)} placeholder="Author(s)" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Work title" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={publication} onChange={(e) => setPublication(e.target.value)} placeholder="Publication / Publisher" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={year} onChange={(e) => setYear(e.target.value)} placeholder="Year" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={volume} onChange={(e) => setVolume(e.target.value)} placeholder="Volume (optional)" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={pages} onChange={(e) => setPages(e.target.value)} placeholder="Pages (optional)" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <input value={doiOrUrl} onChange={(e) => setDoiOrUrl(e.target.value)} placeholder="DOI or URL (optional)" className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="text-slate-500">Rule Guide: {built.styleRuleNote}</div>
          {built.missingFields.length > 0 && (
            <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300">
              Missing details: {built.missingFields.join(', ')}. Omitted fields are never invented automatically.
            </div>
          )}
          <textarea rows={3} value={outputText} onChange={(e) => setManualOverride(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
        </div>
      </div>
    </ToolShell>
  );
};

// 923. RESEARCH QUESTION ORGANISER
interface ResearchQuestionRec {
  id: string;
  kind: 'b10_research_question';
  mainQuestion: string;
  supportingQuestions: string;
  objectives: string;
  hypotheses: string;
  variables: string;
  notes: string;
  linkedRefIds: string[];
  linkedDatasetIds: string[];
}

const ResearchQuestionOrganiserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [records, setRecords] = useState<ResearchQuestionRec[]>([]);
  const [refs, setRefs] = useState<ResearchRefRec[]>([]);
  const [datasets, setDatasets] = useState<StoredResearchDataset[]>([]);
  const [mainQuestion, setMainQuestion] = useState('');
  const [supportingQuestions, setSupportingQuestions] = useState('');
  const [objectives, setObjectives] = useState('');
  const [hypotheses, setHypotheses] = useState('');
  const [variables, setVariables] = useState('');
  const [notes, setNotes] = useState('');
  const [selRefs, setSelRefs] = useState<string[]>([]);
  const [selDs, setSelDs] = useState<string[]>([]);

  const refresh = () => {
    dbGetAll<ResearchQuestionRec | ResearchRefRec>('toolState').then((all) => {
      setRecords(all.filter((r): r is ResearchQuestionRec => r.kind === 'b10_research_question'));
      setRefs(all.filter((r): r is ResearchRefRec => r.kind === 'b10_reference'));
    });
    dbGetAll<StoredResearchDataset>('files').then((all) => setDatasets(all.filter((r) => r.kind === 'b10_dataset')));
  };
  useEffect(refresh, []);

  const save = async () => {
    if (!mainQuestion.trim()) return;
    await dbPut('toolState', {
      id: makeB10Id('b10rq'),
      kind: 'b10_research_question',
      mainQuestion: mainQuestion.trim(),
      supportingQuestions: supportingQuestions.trim(),
      objectives: objectives.trim(),
      hypotheses: hypotheses.trim(),
      variables: variables.trim(),
      notes: notes.trim(),
      linkedRefIds: selRefs,
      linkedDatasetIds: selDs,
    });
    setMainQuestion(''); setSupportingQuestions(''); setObjectives(''); setHypotheses(''); setVariables(''); setNotes(''); setSelRefs([]); setSelDs([]);
    refresh();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <input value={mainQuestion} onChange={(e) => setMainQuestion(e.target.value)} placeholder="Main research question *" className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <textarea rows={2} value={supportingQuestions} onChange={(e) => setSupportingQuestions(e.target.value)} placeholder="Supporting questions" className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <textarea rows={2} value={objectives} onChange={(e) => setObjectives(e.target.value)} placeholder="Objectives" className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <textarea rows={2} value={hypotheses} onChange={(e) => setHypotheses(e.target.value)} placeholder="Hypotheses" className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <textarea rows={2} value={variables} onChange={(e) => setVariables(e.target.value)} placeholder="Variables (independent, dependent, control)" className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Research notes" className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex flex-wrap gap-3 pt-1">
            {refs.length > 0 && (
              <div className="flex flex-wrap gap-2 items-center">
                <span className="font-medium">Link References:</span>
                {refs.map((r) => (
                  <label key={r.id} className="inline-flex items-center gap-1"><input type="checkbox" checked={selRefs.includes(r.id)} onChange={(e) => setSelRefs((p) => e.target.checked ? [...p, r.id] : p.filter((x) => x !== r.id))} /><span>{r.title.slice(0, 24)}</span></label>
                ))}
              </div>
            )}
            {datasets.length > 0 && (
              <div className="flex flex-wrap gap-2 items-center">
                <span className="font-medium">Link Datasets:</span>
                {datasets.map((d) => (
                  <label key={d.id} className="inline-flex items-center gap-1"><input type="checkbox" checked={selDs.includes(d.id)} onChange={(e) => setSelDs((p) => e.target.checked ? [...p, d.id] : p.filter((x) => x !== d.id))} /><span>{d.name}</span></label>
                ))}
              </div>
            )}
          </div>
          <button type="button" onClick={save} className="h-10 px-4 rounded-lg bg-blue-600 text-white font-semibold">Save Research Question</button>
        </div>
        {records.map((rec) => (
          <div key={rec.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="flex justify-between">
              <span className="font-bold text-sm text-slate-900 dark:text-white">{rec.mainQuestion}</span>
              <button type="button" onClick={async () => { await dbDelete('toolState', rec.id); refresh(); }} className="text-rose-600 hover:underline">Delete</button>
            </div>
            {rec.hypotheses && <div><strong>Hypotheses:</strong> {rec.hypotheses}</div>}
            {rec.variables && <div><strong>Variables:</strong> {rec.variables}</div>}
            <div className="text-slate-500">Linked Refs: {rec.linkedRefIds.length} · Linked Datasets: {rec.linkedDatasetIds.length}</div>
          </div>
        ))}
      </div>
    </ToolShell>
  );
};

// 924. RESEARCH PROJECT LOGBOOK
interface LogbookRec {
  id: string;
  kind: 'b10_research_log';
  dateYmd: string;
  activity: string;
  researchQuestion: string;
  method: string;
  observation: string;
  result: string;
  nextStep: string;
  attachmentName: string;
  linkedRefTitle: string;
}

const ResearchProjectLogbookTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [logs, setLogs] = useState<LogbookRec[]>([]);
  const [refs, setRefs] = useState<ResearchRefRec[]>([]);
  const [dateYmd, setDateYmd] = useState(new Date().toISOString().slice(0, 10));
  const [activity, setActivity] = useState('');
  const [researchQuestion, setResearchQuestion] = useState('');
  const [method, setMethod] = useState('');
  const [observation, setObservation] = useState('');
  const [result, setResult] = useState('');
  const [nextStep, setNextStep] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [linkedRefTitle, setLinkedRefTitle] = useState('');

  const refresh = () => {
    dbGetAll<LogbookRec | ResearchRefRec>('toolState').then((all) => {
      setLogs(all.filter((r): r is LogbookRec => r.kind === 'b10_research_log').sort((a, b) => a.dateYmd.localeCompare(b.dateYmd)));
      setRefs(all.filter((r): r is ResearchRefRec => r.kind === 'b10_reference'));
    });
  };
  useEffect(refresh, []);

  const addEntry = async () => {
    if (!activity.trim()) return;
    await dbPut('toolState', {
      id: makeB10Id('b10log'),
      kind: 'b10_research_log',
      dateYmd,
      activity: activity.trim(),
      researchQuestion: researchQuestion.trim(),
      method: method.trim(),
      observation: observation.trim(),
      result: result.trim(),
      nextStep: nextStep.trim(),
      attachmentName,
      linkedRefTitle,
    });
    setActivity(''); setObservation(''); setResult(''); setNextStep(''); setAttachmentName('');
    refresh();
  };

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf('Research Project Logbook', `Entries: ${logs.length}`, logs.map((l) => ({
      heading: `${l.dateYmd} — ${l.activity}`,
      lines: [`Question: ${l.researchQuestion}`, `Method: ${l.method}`, `Observation: ${l.observation}`, `Result: ${l.result}`, `Next: ${l.nextStep}`, l.linkedRefTitle ? `Reference: ${l.linkedRefTitle}` : ''].filter(Boolean),
    })));
    downloadBlob(new Blob([bytes as unknown as BlobPart], {type: 'application/pdf'}), 'research-logbook.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={activity} onChange={(e) => setActivity(e.target.value)} placeholder="Activity *" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={researchQuestion} onChange={(e) => setResearchQuestion(e.target.value)} placeholder="Research question" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={method} onChange={(e) => setMethod(e.target.value)} placeholder="Method" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={observation} onChange={(e) => setObservation(e.target.value)} placeholder="Observation" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={result} onChange={(e) => setResult(e.target.value)} placeholder="Result" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={nextStep} onChange={(e) => setNextStep(e.target.value)} placeholder="Next step" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={linkedRefTitle} onChange={(e) => setLinkedRefTitle(e.target.value)} className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="">Link Reference (optional)</option>
              {refs.map((r) => <option key={r.id} value={r.title}>{r.title}</option>)}
            </select>
            <input type="file" onChange={(e) => setAttachmentName(e.target.files?.[0]?.name || '')} className="h-10 pt-2 text-[11px]" />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={addEntry} className="h-10 px-4 rounded-lg bg-blue-600 text-white font-semibold">Add Log Entry</button>
            <button type="button" onClick={exportPdf} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Export PDF</button>
            <button type="button" onClick={() => downloadText(JSON.stringify(logs, null, 2), 'research-logbook.json', 'application/json')} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Export JSON</button>
          </div>
        </div>
        {logs.map((l) => (
          <div key={l.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="flex justify-between">
              <span className="font-bold text-slate-900 dark:text-white"><span className="font-mono text-slate-500 mr-2">{l.dateYmd}</span>{l.activity}</span>
              <button type="button" onClick={async () => { await dbDelete('toolState', l.id); refresh(); }} className="text-rose-600 hover:underline">Delete</button>
            </div>
            <div className="text-slate-600 dark:text-slate-400">Q: {l.researchQuestion || '—'} · Method: {l.method || '—'}</div>
            <div>Obs: {l.observation || '—'} · Result: {l.result || '—'} · Next: {l.nextStep || '—'}</div>
            {(l.linkedRefTitle || l.attachmentName) && <div className="text-blue-600 dark:text-blue-400">{l.linkedRefTitle && `Ref: ${l.linkedRefTitle} `}{l.attachmentName && `File: ${l.attachmentName}`}</div>}
          </div>
        ))}
      </div>
    </ToolShell>
  );
};

// 925. DATA ANALYSIS WORKSPACE (Reuses engines 905–920 directly)
const DataAnalysisWorkspaceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [datasets, setDatasets] = useState<StoredResearchDataset[]>([]);
  const [csv, setCsv] = useState(SAMPLE_RESEARCH_CSV);
  const [activeTab, setActiveTab] = useState<'columns' | 'pivot' | 'correlation' | 'regression' | 'quality'>('columns');

  useEffect(() => {
    dbGetAll<StoredResearchDataset>('files').then((all) => setDatasets(all.filter((r) => r.kind === 'b10_dataset')));
  }, [csv]);

  const parsed = useMemo(() => parseDatasetText(csv), [csv]);
  const colStats = useMemo(() => computeCsvColumnStats(parsed.headers, parsed.rows), [parsed]);
  const numCols = colStats.filter((c) => c.effectiveType === 'numeric').map((c) => c.column);
  const catCols = colStats.filter((c) => c.effectiveType === 'text').map((c) => c.column);

  const rCol = catCols[0] || parsed.headers[0] || '';
  const cCol = catCols[1] || '';
  const vCol = numCols[0] || parsed.headers[0] || '';
  const vCol2 = numCols[1] || numCols[0] || '';

  const pivot = useMemo(() => buildPivotTable(parsed.headers, parsed.rows, {rowField: rCol, colField: cCol, valField: vCol, agg: 'sum'}), [parsed, rCol, cCol, vCol]);
  const corr = useMemo(() => {
    const i1 = parsed.headers.indexOf(vCol);
    const i2 = parsed.headers.indexOf(vCol2);
    return computeCorrelation(i1 >= 0 ? parsed.rows.map((r) => r[i1] ?? '') : [], i2 >= 0 ? parsed.rows.map((r) => r[i2] ?? '') : []);
  }, [parsed, vCol, vCol2]);
  const reg = useMemo(() => {
    const i1 = parsed.headers.indexOf(vCol2);
    const i2 = parsed.headers.indexOf(vCol);
    const X: number[][] = [];
    const y: number[] = [];
    if (i1 >= 0 && i2 >= 0) {
      parsed.rows.forEach((r) => {
        const a = Number(r[i1]); const b = Number(r[i2]);
        if (r[i1]?.trim() && r[i2]?.trim() && Number.isFinite(a) && Number.isFinite(b)) { X.push([a]); y.push(b); }
      });
    }
    return fitLinearRegression([vCol2], X, y);
  }, [parsed, vCol, vCol2]);
  const quality = useMemo(() => computeDataQualityScorecard(parsed.headers, parsed.rows), [parsed]);
  const missing = useMemo(() => analyzeMissingData(parsed.headers, parsed.rows), [parsed]);

  const exportReport = () => {
    downloadText(JSON.stringify({
      datasetRows: parsed.rows.length,
      datasetCols: parsed.headers.length,
      colStats,
      quality,
      missing,
      correlation: corr.ok ? {pearson: corr.pearson, spearman: corr.spearman} : null,
      regression: reg.ok ? {intercept: reg.intercept, coefficients: reg.coefficients, rSquared: reg.rSquared} : null,
    }, null, 2), 'workspace-analysis-report.json', 'application/json');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <DatasetPickerBar csvText={csv} onChangeCsv={(t) => setCsv(t)} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-center gap-2">
          <div className="flex flex-wrap gap-1.5">
            {([
              ['columns', `Columns (${parsed.headers.length})`],
              ['pivot', 'Pivot Summary'],
              ['correlation', 'Correlation'],
              ['regression', 'Regression'],
              ['quality', `Quality (${quality.weightedOverall}%)`],
            ] as const).map(([k, label]) => (
              <button key={k} type="button" onClick={() => setActiveTab(k)} className={`px-3 py-1.5 rounded-lg font-medium ${activeTab === k ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                {label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-slate-500">Saved Datasets: {datasets.length}</span>
            <button type="button" onClick={exportReport} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Export Workspace Report</button>
          </div>
        </div>

        {activeTab === 'columns' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800"><th className="p-3">Column</th><th className="p-3">Type</th><th className="p-3 text-right">Missing</th><th className="p-3 text-right">Unique</th><th className="p-3 text-right">Min</th><th className="p-3 text-right">Max</th><th className="p-3 text-right">Mean</th><th className="p-3 text-right">Median</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {colStats.map((c) => (
                  <tr key={c.column}><td className="p-3 font-semibold">{c.column}</td><td className="p-3">{c.effectiveType}</td><td className="p-3 text-right">{c.missing}</td><td className="p-3 text-right">{c.unique}</td><td className="p-3 text-right">{c.min ?? '—'}</td><td className="p-3 text-right">{c.max ?? '—'}</td><td className="p-3 text-right">{c.mean ?? '—'}</td><td className="p-3 text-right">{c.median ?? '—'}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {activeTab === 'pivot' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 font-mono">
            <div>Reusing Pivot Engine (#905): Row={rCol}, Col={cCol || 'All'}, Value=Sum({vCol})</div>
            {pivot.rowKeys.map((rk) => <div key={rk} className="flex justify-between border-b border-slate-100 dark:border-slate-800 py-1"><span>{rk}</span><span>Total: {pivot.rowTotals[rk]}</span></div>)}
          </div>
        )}
        {activeTab === 'correlation' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 font-mono space-y-1">
            <div>Reusing Correlation Engine (#911) on {vCol} vs {vCol2}:</div>
            {corr.ok ? <div>n={corr.pairedCount} · Pearson r={corr.pearson} · Spearman rho={corr.spearman}</div> : <div>{corr.error}</div>}
          </div>
        )}
        {activeTab === 'regression' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 font-mono space-y-1">
            <div>Reusing Regression Engine (#912) predicting {vCol} from {vCol2}:</div>
            {reg.ok ? <div>Intercept={reg.intercept} · Slope={reg.coefficients[0]?.value} · R²={reg.rSquared}</div> : <div>{reg.error}</div>}
          </div>
        )}
        {activeTab === 'quality' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 font-mono space-y-1">
            <div>Reusing Quality Scorecard (#920) & Missing Analyser (#918):</div>
            <div>Completeness: {quality.completeness}% · Validity: {quality.validity}% · Uniqueness: {quality.uniqueness}% · Complete rows: {missing.completeRows}/{missing.totalRows}</div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export function renderBatch10ResearchPartB(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b10-914': return <MovingAverageTool {...props} />;
    case 'b10-915': return <PercentileAnalyserTool {...props} />;
    case 'b10-916': return <FrequencyDistributionTool {...props} />;
    case 'b10-917': return <CrossTabulationTool {...props} />;
    case 'b10-918': return <MissingDataAnalyserTool {...props} />;
    case 'b10-919': return <DataValidationRuleTool {...props} />;
    case 'b10-920': return <DataQualityScorecardTool {...props} />;
    case 'b10-921': return <ResearchReferenceManagerTool {...props} />;
    case 'b10-922': return <CitationFormatBuilderTool {...props} />;
    case 'b10-923': return <ResearchQuestionOrganiserTool {...props} />;
    case 'b10-924': return <ResearchProjectLogbookTool {...props} />;
    case 'b10-925': return <DataAnalysisWorkspaceTool {...props} />;
    default: return null;
  }
}
