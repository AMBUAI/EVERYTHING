import React, {useMemo, useState} from 'react';
import {Download, Save} from 'lucide-react';
import {buildCsv} from '../../utils/batch14Shared';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {useApp} from '../../storage/settingsContext';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  analyseClassBalance,
  calcClassificationMetrics,
  calcRegressionMetrics,
  cleanTabularDataset,
  createCrossValidationFolds,
  encodeCategoricalColumn,
  parseTabularDataset,
  scaleNumericColumns,
  splitTrainTest,
  type DatasetRow,
} from './batch22MlEngines';

export const SAMPLE_CLASSIFICATION_CSV =
  'sqft,bedrooms,age_years,neighborhood,sold_fast\n' +
  '1200,2,18,North,0\n' +
  '1450,3,12,North,1\n' +
  '980,2,25,East,0\n' +
  '2100,4,5,South,1\n' +
  '1850,3,7,West,1\n' +
  '1100,2,22,East,0\n' +
  '2400,4,3,South,1\n' +
  '1320,3,15,West,0\n' +
  '1950,4,6,North,1\n' +
  '1050,2,20,South,0';

export interface SavedMlDataset {
  id: string;
  kind: string;
  name: string;
  rawCsv: string;
  rowCount: number;
  colCount: number;
}

export function useDatasetSelection(defaultCsv = SAMPLE_CLASSIFICATION_CSV) {
  const {items: datasets} = useLocalKindStore<SavedMlDataset>('business', 'b22_ml_datasets');
  const [selectedId, setSelectedId] = useState('');
  const [rawText, setRawText] = useState(defaultCsv);

  const activeText = useMemo(() => {
    if (selectedId) {
      const found = datasets.find((d) => d.id === selectedId);
      if (found) return found.rawCsv;
    }
    return rawText;
  }, [selectedId, datasets, rawText]);

  const parsed = useMemo(() => parseTabularDataset(activeText), [activeText]);
  return {datasets, selectedId, setSelectedId, rawText, setRawText, activeText, parsed};
}

export function DatasetSourcePicker({
  datasets,
  selectedId,
  onSelect,
  rawText,
  onChangeRaw,
}: {
  datasets: SavedMlDataset[];
  selectedId: string;
  onSelect: (id: string) => void;
  rawText: string;
  onChangeRaw: (v: string) => void;
}) {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <span className="font-semibold text-sm">Dataset Source (Saved in #2176 or Paste CSV/JSON)</span>
        <div className="flex flex-wrap gap-2 items-center">
          <select
            value={selectedId}
            onChange={(e) => onSelect(e.target.value)}
            className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="">Use inline editor below</option>
            {datasets.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.rowCount}x{d.colCount})
              </option>
            ))}
          </select>
          <input
            type="file"
            accept=".csv,.json,.txt"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) {
                onSelect('');
                onChangeRaw(await f.text());
              }
            }}
          />
        </div>
      </div>
      {!selectedId && (
        <textarea rows={4} value={rawText} onChange={(e) => onChangeRaw(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
      )}
    </div>
  );
}

function rowsToCsv(headers: string[], rows: DatasetRow[]) {
  return buildCsv(headers, rows.map((r) => headers.map((h) => r[h] ?? '')));
}

export function renderBatch22MlPartA({tool}: ToolComponentProps): React.ReactElement | null {
  const k = tool.componentKey;
  if (k === 'b22-2176') return <DatasetImporter />;
  if (k === 'b22-2177') return <DatasetCleaner />;
  if (k === 'b22-2178') return <TrainTestSplitter />;
  if (k === 'b22-2179') return <FeatureSelectionWorkspace />;
  if (k === 'b22-2180') return <FeatureScalingTool />;
  if (k === 'b22-2181') return <CategoricalDataEncoder />;
  if (k === 'b22-2182') return <MlLabelAnnotator />;
  if (k === 'b22-2183') return <ClassBalanceAnalyser />;
  if (k === 'b22-2184') return <ClassificationEvalCalculator />;
  if (k === 'b22-2185') return <RegressionEvalCalculator />;
  if (k === 'b22-2186') return <CrossValidationPlanner />;
  return null;
}

function DatasetImporter() {
  const {showToast} = useApp();
  const {items: datasets, saveItem, removeItem} = useLocalKindStore<SavedMlDataset>('business', 'b22_ml_datasets');
  const [dsName, setDsName] = useState('housing_sample_v1');
  const [raw, setRaw] = useState(SAMPLE_CLASSIFICATION_CSV);
  const parsed = useMemo(() => parseTabularDataset(raw), [raw]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="100% local in-browser dataset parser (CSV/JSON). Saved datasets stay inside local IndexedDB and are immediately available to #2177–#2191." tone="blue" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap gap-2 items-center">
          <input type="text" value={dsName} onChange={(e) => setDsName(e.target.value)} placeholder="Dataset name..." className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input
            type="file"
            accept=".csv,.json,.txt"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) {
                setRaw(await f.text());
                setDsName(f.name.replace(/\.[^.]+$/, ''));
              }
            }}
          />
          <button
            type="button"
            onClick={async () => {
              if (!parsed.headers.length || !parsed.rows.length) {
                showToast('Dataset must include headers and at least one row.', 'error');
                return;
              }
              await saveItem({
                name: dsName.trim() || 'dataset',
                rawCsv: rowsToCsv(parsed.headers, parsed.rows),
                rowCount: parsed.rows.length,
                colCount: parsed.headers.length,
              });
              showToast('Dataset saved locally to workbench.', 'success');
            }}
            className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"
          >
            <Save className="w-3.5 h-3.5" /> Save Dataset Locally
          </button>
        </div>
        <textarea rows={6} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto space-y-2">
        <div className="font-semibold">Detected Schema & Column Profiling ({parsed.rows.length} rows x {parsed.headers.length} columns)</div>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="py-2 pr-3">Column</th>
              <th className="py-2 pr-3">Inferred Type</th>
              <th className="py-2 pr-3">Nulls</th>
              <th className="py-2 pr-3">Unique</th>
              <th className="py-2">Min / Mean / Max</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono text-[11px]">
            {parsed.profiles.map((p) => (
              <tr key={p.name}>
                <td className="py-1.5 pr-3 font-semibold">{p.name}</td>
                <td className="py-1.5 pr-3">{p.inferredType}</td>
                <td className="py-1.5 pr-3">{p.nullCount}</td>
                <td className="py-1.5 pr-3">{p.uniqueCount}</td>
                <td className="py-1.5">{p.inferredType === 'numeric' ? `${p.min} / ${p.mean} / ${p.max}` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {datasets.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-semibold">Saved Local Datasets ({datasets.length})</div>
          {datasets.map((d) => (
            <div key={d.id} className="flex justify-between items-center border-t border-slate-100 dark:border-slate-800 pt-2">
              <span className="font-mono font-medium">{d.name} ({d.rowCount} rows x {d.colCount} cols)</span>
              <button type="button" onClick={() => void removeItem(d.id)} className="text-rose-600 hover:underline">Delete</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function DatasetCleaner() {
  const {showToast} = useApp();
  const ds = useDatasetSelection('id,score,city\n1, 88 ,Austin\n2,,Dallas\n1,88,Austin\n3,95,Houston\n');
  const [trimWhitespace, setTrimWhitespace] = useState(true);
  const [dedupe, setDedupe] = useState(true);
  const [missingStrategy, setMissingStrategy] = useState<'keep' | 'drop' | 'impute_mean_mode'>('impute_mean_mode');

  const cleaned = useMemo(
    () => cleanTabularDataset(ds.parsed.headers, ds.parsed.rows, {trimWhitespace, dedupe, missingStrategy}),
    [ds.parsed, trimWhitespace, dedupe, missingStrategy]
  );

  return (
    <div className="space-y-4 text-xs">
      <DatasetSourcePicker datasets={ds.datasets} selectedId={ds.selectedId} onSelect={ds.setSelectedId} rawText={ds.rawText} onChangeRaw={ds.setRawText} />

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-4 items-center justify-between">
        <div className="flex flex-wrap gap-4 items-center">
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={trimWhitespace} onChange={(e) => setTrimWhitespace(e.target.checked)} />
            <span>Trim Whitespace</span>
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={dedupe} onChange={(e) => setDedupe(e.target.checked)} />
            <span>Drop Duplicate Rows</span>
          </label>
          <select value={missingStrategy} onChange={(e) => setMissingStrategy(e.target.value as typeof missingStrategy)} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="impute_mean_mode">Impute Missing (Mean / Mode)</option>
            <option value="drop">Drop Rows With Missing</option>
            <option value="keep">Keep Missing Values</option>
          </select>
        </div>
        <button
          type="button"
          onClick={() => {
            downloadText(rowsToCsv(ds.parsed.headers, cleaned.cleanedRows), 'cleaned-dataset.csv', 'text/csv');
            showToast('Cleaned CSV downloaded.', 'success');
          }}
          className="h-8 px-3 rounded bg-blue-600 text-white font-semibold inline-flex items-center gap-1"
        >
          <Download className="w-3.5 h-3.5" /> Export Cleaned CSV
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {[
          {label: 'Cleaned Rows', value: cleaned.cleanedRows.length},
          {label: 'Duplicates Removed', value: cleaned.droppedDuplicates},
          {label: 'Rows Dropped (Nulls)', value: cleaned.droppedMissing},
          {label: 'Cells Imputed', value: cleaned.imputedCells},
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-lg font-bold font-mono">{m.value}</div>
            <div className="text-[11px] text-slate-500">{m.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TrainTestSplitter() {
  const ds = useDatasetSelection();
  const [testRatioPct, setTestRatioPct] = useState(20);
  const [seed, setSeed] = useState(42);
  const [stratifyCol, setStratifyCol] = useState('');

  const split = useMemo(
    () => splitTrainTest(ds.parsed.rows, testRatioPct / 100, seed, stratifyCol || undefined),
    [ds.parsed.rows, testRatioPct, seed, stratifyCol]
  );

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Uses deterministic seeded Mulberry32 shuffling (reproducible results for identical seeds)." tone="blue" />
      <DatasetSourcePicker datasets={ds.datasets} selectedId={ds.selectedId} onSelect={ds.setSelectedId} rawText={ds.rawText} onChangeRaw={ds.setRawText} />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1 block">
          <span className="font-medium text-slate-500">Test Set Ratio ({testRatioPct}%)</span>
          <input type="range" min={10} max={50} step={5} value={testRatioPct} onChange={(e) => setTestRatioPct(Number(e.target.value))} className="w-full" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-500">Random Seed</span>
          <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 1)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-500">Optional Stratify Column</span>
          <select value={stratifyCol} onChange={(e) => setStratifyCol(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="">None (Simple Random)</option>
            {ds.parsed.headers.map((h) => <option key={h} value={h}>{h}</option>)}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between">
          <div>
            <div className="text-xl font-bold font-mono text-blue-600">{split.trainRows.length} rows</div>
            <div className="text-slate-500">Training Split</div>
          </div>
          <button type="button" onClick={() => downloadText(rowsToCsv(ds.parsed.headers, split.trainRows), 'train-split.csv', 'text/csv')} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1">
            <Download className="w-3.5 h-3.5" /> train.csv
          </button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between">
          <div>
            <div className="text-xl font-bold font-mono text-emerald-600">{split.testRows.length} rows</div>
            <div className="text-slate-500">Test / Holdout Split</div>
          </div>
          <button type="button" onClick={() => downloadText(rowsToCsv(ds.parsed.headers, split.testRows), 'test-split.csv', 'text/csv')} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1">
            <Download className="w-3.5 h-3.5" /> test.csv
          </button>
        </div>
      </div>
    </div>
  );
}

function FeatureSelectionWorkspace() {
  const ds = useDatasetSelection();
  const [roles, setRoles] = useState<Record<string, 'feature' | 'target' | 'exclude'>>({});

  const getRole = (col: string, idx: number, total: number) =>
    roles[col] || (idx === total - 1 ? 'target' : 'feature');

  const selectedCols = ds.parsed.headers.filter((h, i) => getRole(h, i, ds.parsed.headers.length) !== 'exclude');

  return (
    <div className="space-y-4 text-xs">
      <DatasetSourcePicker datasets={ds.datasets} selectedId={ds.selectedId} onSelect={ds.setSelectedId} rawText={ds.rawText} onChangeRaw={ds.setRawText} />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex justify-between items-center">
          <span className="font-semibold text-sm">Assign Column Roles ({selectedCols.length} included)</span>
          <button type="button" onClick={() => downloadText(rowsToCsv(selectedCols, ds.parsed.rows), 'selected-features.csv', 'text/csv')} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold inline-flex items-center gap-1">
            <Download className="w-3.5 h-3.5" /> Export Subset CSV
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {ds.parsed.profiles.map((p, idx) => (
            <div key={p.name} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div>
                <div className="font-mono font-semibold">{p.name}</div>
                <div className="text-[11px] text-slate-500">{p.inferredType} · {p.uniqueCount} unique</div>
              </div>
              <select
                value={getRole(p.name, idx, ds.parsed.profiles.length)}
                onChange={(e) => setRoles({...roles, [p.name]: e.target.value as 'feature' | 'target' | 'exclude'})}
                className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="feature">Input Feature</option>
                <option value="target">Target Label</option>
                <option value="exclude">Exclude</option>
              </select>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function FeatureScalingTool() {
  const ds = useDatasetSelection();
  const [method, setMethod] = useState<'minmax' | 'zscore'>('zscore');
  const numericCols = ds.parsed.profiles.filter((p) => p.inferredType === 'numeric').map((p) => p.name);
  const [selectedCols, setSelectedCols] = useState<string[]>([]);
  const colsToScale = selectedCols.length ? selectedCols : numericCols.slice(0, 2);

  const scaled = useMemo(() => scaleNumericColumns(ds.parsed.rows, colsToScale, method), [ds.parsed.rows, colsToScale, method]);

  return (
    <div className="space-y-4 text-xs">
      <DatasetSourcePicker datasets={ds.datasets} selectedId={ds.selectedId} onSelect={ds.setSelectedId} rawText={ds.rawText} onChangeRaw={ds.setRawText} />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <select value={method} onChange={(e) => setMethod(e.target.value as 'minmax' | 'zscore')} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="zscore">Z-Score Standardisation ((x - mean) / std)</option>
            <option value="minmax">Min-Max Normalisation ([0, 1])</option>
          </select>
          <button type="button" onClick={() => downloadText(rowsToCsv(ds.parsed.headers, scaled.scaledRows), 'scaled-features.csv', 'text/csv')} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1">
            <Download className="w-3.5 h-3.5" /> Export Scaled CSV
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {numericCols.map((c) => {
            const active = colsToScale.includes(c);
            return (
              <button
                key={c}
                type="button"
                onClick={() => setSelectedCols(active ? colsToScale.filter((x) => x !== c) : [...colsToScale, c])}
                className={`px-2.5 py-1 rounded border font-mono ${active ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}
              >
                {c}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2">
          {Object.entries(scaled.params).map(([col, p]) => (
            <div key={col} className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono text-[11px]">
              <div className="font-bold">{col}</div>
              <div>min={p.min.toFixed(2)}, max={p.max.toFixed(2)}</div>
              <div>mean={p.mean.toFixed(2)}, std={p.std.toFixed(2)}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function CategoricalDataEncoder() {
  const ds = useDatasetSelection();
  const catCols = ds.parsed.profiles.filter((p) => p.inferredType === 'categorical').map((p) => p.name);
  const [col, setCol] = useState(catCols[0] || ds.parsed.headers[0] || '');
  const [mode, setMode] = useState<'label' | 'onehot'>('onehot');
  const activeCol = col || catCols[0] || ds.parsed.headers[0] || '';

  const encoded = useMemo(
    () => (activeCol ? encodeCategoricalColumn(ds.parsed.headers, ds.parsed.rows, activeCol, mode) : {headers: [], encodedRows: [], mapping: {}}),
    [ds.parsed, activeCol, mode]
  );

  return (
    <div className="space-y-4 text-xs">
      <DatasetSourcePicker datasets={ds.datasets} selectedId={ds.selectedId} onSelect={ds.setSelectedId} rawText={ds.rawText} onChangeRaw={ds.setRawText} />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2">
          <select value={activeCol} onChange={(e) => setCol(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {ds.parsed.headers.map((h) => <option key={h} value={h}>{h}</option>)}
          </select>
          <select value={mode} onChange={(e) => setMode(e.target.value as 'label' | 'onehot')} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="onehot">One-Hot Encoding</option>
            <option value="label">Label Encoding (0..k-1)</option>
          </select>
        </div>
        <button type="button" onClick={() => downloadText(rowsToCsv(encoded.headers, encoded.encodedRows), 'encoded-dataset.csv', 'text/csv')} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1">
          <Download className="w-3.5 h-3.5" /> Export Encoded CSV
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-semibold">Encoding Dictionary Mapping</div>
        <pre className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono text-[11px] overflow-x-auto">
          {JSON.stringify(encoded.mapping, null, 2)}
        </pre>
      </div>
    </div>
  );
}

function MlLabelAnnotator() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_ml_annotations"
      title="Machine Learning Label Annotator"
      filenamePrefix="ml-labelled-samples"
      notice="Create and curate human-annotated text or observation records with class labels and review statuses."
      noticeTone="blue"
      fields={[
        {key: 'sampleId', label: 'Sample ID', required: true, placeholder: 'SMP-001'},
        {key: 'textInput', label: 'Observation / Input Text', type: 'textarea', required: true, placeholder: 'Double charge appeared on monthly invoice'},
        {key: 'label', label: 'Assigned Class Label', required: true, placeholder: 'billing_issue'},
        {key: 'confidence', label: 'Annotator Certainty', type: 'select', options: ['High', 'Medium', 'Ambiguous']},
        {key: 'reviewStatus', label: 'Review Status', type: 'select', options: ['Pending Review', 'Verified Gold', 'Flagged']},
        {key: 'notes', label: 'Annotation Notes', placeholder: 'Mentions duplicate invoice specifically'},
      ]}
      summaryMetrics={(items) => [
        {label: 'Annotated Samples', value: items.length},
        {label: 'Verified Gold', value: items.filter((i) => i.reviewStatus === 'Verified Gold').length},
      ]}
    />
  );
}

function ClassBalanceAnalyser() {
  const ds = useDatasetSelection();
  const [targetCol, setTargetCol] = useState('sold_fast');
  const col = ds.parsed.headers.includes(targetCol) ? targetCol : ds.parsed.headers[ds.parsed.headers.length - 1] || '';
  const balance = useMemo(() => analyseClassBalance(ds.parsed.rows, col), [ds.parsed.rows, col]);

  return (
    <div className="space-y-4 text-xs">
      <DatasetSourcePicker datasets={ds.datasets} selectedId={ds.selectedId} onSelect={ds.setSelectedId} rawText={ds.rawText} onChangeRaw={ds.setRawText} />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center justify-between">
        <select value={col} onChange={(e) => setTargetCol(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
          {ds.parsed.headers.map((h) => <option key={h} value={h}>Target: {h}</option>)}
        </select>
        <div className="font-mono font-semibold">
          Imbalance Ratio (Max / Min): {balance.imbalanceRatio}x{' '}
          {balance.imbalancedWarning && <span className="text-amber-600 ml-2">Minority Imbalance Detected</span>}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <MiniBarSvgChart data={balance.classes.map((c) => ({label: `${c.label} (${c.pct}%)`, value: c.count}))} unit="rows" />
      </div>
    </div>
  );
}

function ClassificationEvalCalculator() {
  const [raw, setRaw] = useState('1,1\n1,1\n1,0\n0,0\n0,0\n0,1\n1,1\n0,0');
  const pairs = useMemo(
    () =>
      raw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => l.split(/[\s,;]+/))
        .filter((p) => p.length >= 2)
        .map(([actual, predicted]) => ({actual, predicted})),
    [raw]
  );

  const metrics = useMemo(() => calcClassificationMetrics(pairs), [pairs]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <span className="font-semibold text-sm block">Paste `actual,predicted` Pairs (Binary or Multi-Class)</span>
        <textarea rows={5} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {[
          {label: 'Accuracy', value: `${metrics.accuracyPct}%`},
          {label: 'Macro Precision', value: `${metrics.macroPrecision}%`},
          {label: 'Macro Recall', value: `${metrics.macroRecall}%`},
          {label: 'Macro F1', value: `${metrics.macroF1}%`},
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-lg font-bold font-mono text-blue-600">{m.value}</div>
            <div className="text-[11px] text-slate-500">{m.label}</div>
          </div>
        ))}
      </div>

      {metrics.classes.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
          <div className="font-semibold mb-2">Confusion Matrix (Rows = Actual, Columns = Predicted)</div>
          <table className="text-left border-collapse font-mono text-[11px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="py-1.5 pr-4">Actual \ Pred</th>
                {metrics.classes.map((c) => <th key={c} className="py-1.5 px-3">{c}</th>)}
              </tr>
            </thead>
            <tbody>
              {metrics.matrix.map((row, r) => (
                <tr key={metrics.classes[r]} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="py-1.5 pr-4 font-bold">{metrics.classes[r]}</td>
                  {row.map((val, c) => (
                    <td key={c} className={`py-1.5 px-3 ${r === c ? 'bg-emerald-50 dark:bg-emerald-950/30 font-bold' : ''}`}>{val}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function RegressionEvalCalculator() {
  const [raw, setRaw] = useState('100, 104\n150, 146\n200, 210\n250, 244\n300, 295');
  const pairs = useMemo(
    () =>
      raw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => l.split(/[\s,;]+/).map(Number))
        .filter((p) => p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]))
        .map(([actual, predicted]) => ({actual, predicted})),
    [raw]
  );
  const res = useMemo(() => calcRegressionMetrics(pairs), [pairs]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <span className="font-semibold text-sm block">Paste `actual,predicted` Numeric Pairs</span>
        <textarea rows={5} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {[
          {label: 'MAE', value: res.mae},
          {label: 'MSE', value: res.mse},
          {label: 'RMSE', value: res.rmse},
          {label: 'R² Score', value: res.r2},
          {label: 'MAPE %', value: `${res.mapePct}%`},
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-lg font-bold font-mono text-blue-600">{m.value}</div>
            <div className="text-[11px] text-slate-500">{m.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CrossValidationPlanner() {
  const [nSamples, setNSamples] = useState(50);
  const [kFolds, setKFolds] = useState(5);
  const [seed, setSeed] = useState(42);
  const folds = useMemo(() => createCrossValidationFolds(nSamples, kFolds, seed), [nSamples, kFolds, seed]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1 block">
          <span className="font-medium text-slate-500">Total Samples (N)</span>
          <input type="number" min={4} max={5000} value={nSamples} onChange={(e) => setNSamples(Number(e.target.value) || 10)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-500">Number of Folds (K)</span>
          <input type="number" min={2} max={20} value={kFolds} onChange={(e) => setKFolds(Number(e.target.value) || 2)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-500">Shuffle Seed</span>
          <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 1)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        {folds.map((f) => (
          <div key={f.fold} className="border-b border-slate-100 dark:border-slate-800 pb-2 last:border-b-0">
            <div className="font-semibold">Fold #{f.fold}: Train {f.trainCount} / Validation {f.valCount}</div>
            <div className="font-mono text-[11px] text-slate-500 truncate">Val Indices: [{f.valIndices.join(', ')}]</div>
          </div>
        ))}
      </div>
    </div>
  );
}
