import React, {useMemo, useState} from 'react';
import {Copy, Cpu, Download, Play, Save} from 'lucide-react';
import {escHtml, todayYmd} from '../../utils/batch14Shared';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice, buildHtmlDocumentBlob, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, fetchWithTimeout, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  extractAndRenderPrompt,
  runKMeans,
  runPca,
  trainDecisionTree,
  trainLinearRegression,
  trainLogisticRegression,
} from './batch22MlEngines';
import {DatasetSourcePicker, SAMPLE_CLASSIFICATION_CSV, useDatasetSelection} from './batch22MlPartA';

export interface SavedTrainedModel {
  id: string;
  kind: string;
  name: string;
  modelType: 'linear_regression' | 'logistic_regression';
  features: string[];
  target: string;
  intercept: number;
  weights: number[];
  featureMeans?: number[];
  featureStds?: number[];
  metricSummary: string;
  createdAt: string;
}

const SAMPLE_REGRESSION_CSV =
  'sqft,bedrooms,age_years,price_k\n' +
  '1200,2,18,245\n' +
  '1450,3,12,310\n' +
  '980,2,25,195\n' +
  '2100,4,5,465\n' +
  '1850,3,7,410\n' +
  '1100,2,22,220\n' +
  '2400,4,3,525\n' +
  '1600,3,10,350';

export function renderBatch22MlPartB({tool, onOpenTool}: ToolComponentProps): React.ReactElement | null {
  const k = tool.componentKey;
  if (k === 'b22-2187') return <LinearRegressionTrainer />;
  if (k === 'b22-2188') return <LogisticRegressionTrainer />;
  if (k === 'b22-2189') return <DecisionTreeExplorer />;
  if (k === 'b22-2190') return <KMeansClusteringWorkspace />;
  if (k === 'b22-2191') return <PcaWorkspace />;
  if (k === 'b22-2192') return <PredictionPlayground />;
  if (k === 'b22-2193') return <ModelExperimentTracker />;
  if (k === 'b22-2194') return <AiPromptLibraryManager />;
  if (k === 'b22-2195') return <AiPromptTemplateBuilder />;
  if (k === 'b22-2196') return <AiModelComparisonWorkspace />;
  if (k === 'b22-2197') return <AiApiRequestBuilder />;
  if (k === 'b22-2198') return <AiResponseEvaluationScorecard />;
  if (k === 'b22-2199') return <DatasetModelDocGenerator />;
  if (k === 'b22-2200') return <AiMlDashboard onOpenTool={onOpenTool} />;
  return null;
}

function buildNumericMatrix(rows: Array<Record<string, string>>, featureCols: string[], targetCol: string) {
  const X: number[][] = [];
  const yNum: number[] = [];
  const yStr: string[] = [];
  for (const r of rows) {
    const feats = featureCols.map((c) => Number(r[c]));
    const tVal = (r[targetCol] ?? '').trim();
    if (feats.some((v) => !Number.isFinite(v)) || !tVal) continue;
    X.push(feats);
    yNum.push(Number(tVal));
    yStr.push(tVal);
  }
  return {X, yNum, yStr};
}

function LinearRegressionTrainer() {
  const {showToast} = useApp();
  const ds = useDatasetSelection(SAMPLE_REGRESSION_CSV);
  const {saveItem: saveModel} = useLocalKindStore<SavedTrainedModel>('business', 'b22_ml_models');
  const numCols = ds.parsed.profiles.filter((p) => p.inferredType === 'numeric').map((p) => p.name);
  const [targetCol, setTargetCol] = useState('price_k');
  const activeTarget = numCols.includes(targetCol) ? targetCol : numCols[numCols.length - 1] || '';
  const features = numCols.filter((c) => c !== activeTarget);
  const [ridgeLambda, setRidgeLambda] = useState(0.0001);

  const trained = useMemo(() => {
    const {X, yNum} = buildNumericMatrix(ds.parsed.rows, features, activeTarget);
    return trainLinearRegression(X, yNum.map((n) => (Number.isFinite(n) ? n : 0)), ridgeLambda);
  }, [ds.parsed.rows, features, activeTarget, ridgeLambda]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Genuine local OLS / Ridge linear regression solved via partial-pivoted Gaussian elimination in TypeScript. No mock outputs." tone="blue" />
      <DatasetSourcePicker datasets={ds.datasets} selectedId={ds.selectedId} onSelect={ds.setSelectedId} rawText={ds.rawText} onChangeRaw={ds.setRawText} />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2 items-center">
          <select value={activeTarget} onChange={(e) => setTargetCol(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {numCols.map((c) => <option key={c} value={c}>Target: {c}</option>)}
          </select>
          <label className="flex items-center gap-1.5">
            <span>Ridge L2:</span>
            <input type="number" step="0.001" min={0} value={ridgeLambda} onChange={(e) => setRidgeLambda(Number(e.target.value) || 0)} className="w-24 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={async () => {
              await saveModel({
                name: `LinReg -> ${activeTarget}`,
                modelType: 'linear_regression',
                features,
                target: activeTarget,
                intercept: trained.intercept,
                weights: trained.weights,
                metricSummary: `R2=${trained.r2}, RMSE=${trained.rmse}`,
                createdAt: new Date().toISOString(),
              });
              showToast('Trained linear model saved for #2192 Playground!', 'success');
            }}
            className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"
          >
            <Save className="w-3.5 h-3.5" /> Save Model
          </button>
          <button
            type="button"
            onClick={() => downloadText(JSON.stringify({modelType: 'linear_regression', target: activeTarget, features, ...trained}, null, 2), 'linear-regression-model.json', 'application/json')}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> JSON
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {[
          {label: 'R² Score', value: trained.r2},
          {label: 'RMSE', value: trained.rmse},
          {label: 'MAE', value: trained.mae},
          {label: 'Intercept (b)', value: trained.intercept},
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-lg font-bold font-mono text-blue-600">{m.value}</div>
            <div className="text-[11px] text-slate-500">{m.label}</div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5 font-mono text-[11px]">
        <div className="font-sans font-semibold text-xs mb-1">Fitted Equation Coefficients</div>
        <div>{activeTarget} = {trained.intercept} {features.map((f, i) => `${(trained.weights[i] ?? 0) >= 0 ? '+' : ''} ${trained.weights[i] ?? 0}*${f}`).join(' ')}</div>
      </div>
    </div>
  );
}

function LogisticRegressionTrainer() {
  const {showToast} = useApp();
  const ds = useDatasetSelection(SAMPLE_CLASSIFICATION_CSV);
  const {saveItem: saveModel} = useLocalKindStore<SavedTrainedModel>('business', 'b22_ml_models');
  const numCols = ds.parsed.profiles.filter((p) => p.inferredType === 'numeric').map((p) => p.name);
  const [targetCol, setTargetCol] = useState('sold_fast');
  const activeTarget = numCols.includes(targetCol) ? targetCol : numCols[numCols.length - 1] || '';
  const features = numCols.filter((c) => c !== activeTarget);
  const [lr, setLr] = useState(0.25);
  const [epochs, setEpochs] = useState(350);

  const trained = useMemo(() => {
    const {X, yNum} = buildNumericMatrix(ds.parsed.rows, features, activeTarget);
    const yBin = yNum.map((v) => (v > 0 ? 1 : 0));
    return trainLogisticRegression(X, yBin, lr, epochs, 0.001);
  }, [ds.parsed.rows, features, activeTarget, lr, epochs]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Genuine local binary sigmoid logistic regression trained via standardised gradient descent in TypeScript." tone="blue" />
      <DatasetSourcePicker datasets={ds.datasets} selectedId={ds.selectedId} onSelect={ds.setSelectedId} rawText={ds.rawText} onChangeRaw={ds.setRawText} />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2 items-center">
          <select value={activeTarget} onChange={(e) => setTargetCol(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {numCols.map((c) => <option key={c} value={c}>Binary Target (0/1): {c}</option>)}
          </select>
          <label className="flex items-center gap-1">
            <span>LR:</span>
            <input type="number" step="0.05" min={0.01} max={2} value={lr} onChange={(e) => setLr(Number(e.target.value) || 0.1)} className="w-20 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label className="flex items-center gap-1">
            <span>Epochs:</span>
            <input type="number" min={20} max={1500} step={50} value={epochs} onChange={(e) => setEpochs(Number(e.target.value) || 100)} className="w-20 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
        </div>
        <button
          type="button"
          onClick={async () => {
            await saveModel({
              name: `LogReg -> ${activeTarget}`,
              modelType: 'logistic_regression',
              features,
              target: activeTarget,
              intercept: trained.intercept,
              weights: trained.weights,
              featureMeans: trained.featureMeans,
              featureStds: trained.featureStds,
              metricSummary: `Acc=${trained.accuracyPct}%, LogLoss=${trained.logLoss}`,
              createdAt: new Date().toISOString(),
            });
            showToast('Logistic regression model saved for #2192 Playground!', 'success');
          }}
          className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"
        >
          <Save className="w-3.5 h-3.5" /> Save Model
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-lg font-bold font-mono text-emerald-600">{trained.accuracyPct}%</div>
          <div className="text-[11px] text-slate-500">Train Accuracy</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-lg font-bold font-mono">{trained.logLoss}</div>
          <div className="text-[11px] text-slate-500">Final Binary Log-Loss</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 col-span-2">
          <div className="font-mono text-[11px] break-all">Standardised Weights: b={trained.intercept}, w=[{trained.weights.join(', ')}]</div>
          <div className="text-[11px] text-slate-500 mt-1">Features: {features.join(', ')}</div>
        </div>
      </div>
    </div>
  );
}

function DecisionTreeExplorer() {
  const ds = useDatasetSelection(SAMPLE_CLASSIFICATION_CSV);
  const numCols = ds.parsed.profiles.filter((p) => p.inferredType === 'numeric').map((p) => p.name);
  const [targetCol, setTargetCol] = useState('sold_fast');
  const activeTarget = ds.parsed.headers.includes(targetCol) ? targetCol : ds.parsed.headers[ds.parsed.headers.length - 1] || '';
  const features = numCols.filter((c) => c !== activeTarget);
  const [maxDepth, setMaxDepth] = useState(3);

  const tree = useMemo(() => {
    const {X, yStr} = buildNumericMatrix(ds.parsed.rows, features, activeTarget);
    return trainDecisionTree(X, yStr, features, maxDepth, 2);
  }, [ds.parsed.rows, features, activeTarget, maxDepth]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Genuine local Gini-impurity CART Decision Tree trained directly on numeric dataset columns." tone="blue" />
      <DatasetSourcePicker datasets={ds.datasets} selectedId={ds.selectedId} onSelect={ds.setSelectedId} rawText={ds.rawText} onChangeRaw={ds.setRawText} />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2 items-center">
          <select value={activeTarget} onChange={(e) => setTargetCol(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {ds.parsed.headers.map((h) => <option key={h} value={h}>Target Class: {h}</option>)}
          </select>
          <label className="flex items-center gap-1.5">
            <span>Max Depth:</span>
            <input type="number" min={1} max={6} value={maxDepth} onChange={(e) => setMaxDepth(Number(e.target.value) || 2)} className="w-16 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
        </div>
        <div className="font-mono font-bold text-sm text-emerald-600">Train Accuracy: {tree.trainAccuracyPct}%</div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 p-4 font-mono text-[11px] overflow-x-auto">
          <div className="font-sans font-semibold text-white mb-2">Learned Split Rules</div>
          <pre className="whitespace-pre">{tree.rules.join('\n')}</pre>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="font-semibold mb-2">Gini Feature Importances (%)</div>
          <MiniBarSvgChart data={tree.featureImportances.map((f) => ({label: f.name, value: f.importancePct}))} unit="%" />
        </div>
      </div>
    </div>
  );
}

function KMeansClusteringWorkspace() {
  const ds = useDatasetSelection(SAMPLE_REGRESSION_CSV);
  const numCols = ds.parsed.profiles.filter((p) => p.inferredType === 'numeric').map((p) => p.name);
  const featCols = numCols.slice(0, 2);
  const [k, setK] = useState(3);
  const [seed, setSeed] = useState(42);

  const km = useMemo(() => {
    const X = ds.parsed.rows
      .map((r) => featCols.map((c) => Number(r[c])))
      .filter((row) => row.length >= 2 && row.every((v) => Number.isFinite(v)));
    return {X, res: runKMeans(X, k, seed, 40)};
  }, [ds.parsed.rows, featCols, k, seed]);

  const colors = ['#2563eb', '#059669', '#d97706', '#dc2626', '#7c3aed', '#0891b2'];
  const xs = km.X.map((r) => r[0]);
  const ys = km.X.map((r) => r[1]);
  const minX = xs.length ? Math.min(...xs) : 0;
  const maxX = xs.length ? Math.max(...xs) : 1;
  const minY = ys.length ? Math.min(...ys) : 0;
  const maxY = ys.length ? Math.max(...ys) : 1;

  return (
    <div className="space-y-4 text-xs">
      <DatasetSourcePicker datasets={ds.datasets} selectedId={ds.selectedId} onSelect={ds.setSelectedId} rawText={ds.rawText} onChangeRaw={ds.setRawText} />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-4 items-center justify-between">
        <div className="flex flex-wrap gap-3 items-center">
          <label className="flex items-center gap-1.5">
            <span>Clusters (K):</span>
            <input type="number" min={2} max={6} value={k} onChange={(e) => setK(Number(e.target.value) || 2)} className="w-16 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label className="flex items-center gap-1.5">
            <span>Seed:</span>
            <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 1)} className="w-20 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
        </div>
        <div className="font-mono">Iterations: {km.res.iterations} · Inertia (SSE): {km.res.inertiaSse}</div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="font-semibold mb-2">2D Cluster Scatter ({featCols[0] || 'X'} vs {featCols[1] || 'Y'})</div>
          <svg viewBox="0 0 360 220" className="w-full h-auto border border-slate-100 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950">
            {km.X.map((pt, i) => {
              const cx = 25 + ((pt[0] - minX) / (maxX - minX || 1)) * 310;
              const cy = 195 - ((pt[1] - minY) / (maxY - minY || 1)) * 170;
              return <circle key={i} cx={cx} cy={cy} r="5" fill={colors[km.res.assignments[i] % colors.length]} opacity="0.85" />;
            })}
            {km.res.centroids.map((c, ci) => {
              const cx = 25 + ((c[0] - minX) / (maxX - minX || 1)) * 310;
              const cy = 195 - ((c[1] - minY) / (maxY - minY || 1)) * 170;
              return <rect key={`c-${ci}`} x={cx - 5} y={cy - 5} width="10" height="10" fill="none" stroke="#0f172a" strokeWidth="2" />;
            })}
          </svg>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-semibold">Cluster Centroids</div>
          {km.res.centroids.map((c, ci) => (
            <div key={ci} className="font-mono text-[11px] p-2 rounded bg-slate-50 dark:bg-slate-950">
              Cluster {ci + 1}: [{c.join(', ')}] (n={km.res.assignments.filter((a) => a === ci).length})
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function PcaWorkspace() {
  const ds = useDatasetSelection(SAMPLE_REGRESSION_CSV);
  const numCols = ds.parsed.profiles.filter((p) => p.inferredType === 'numeric').map((p) => p.name);
  const pca = useMemo(() => {
    const X = ds.parsed.rows
      .map((r) => numCols.map((c) => Number(r[c])))
      .filter((row) => row.every((v) => Number.isFinite(v)));
    return runPca(X, numCols, Math.min(4, numCols.length));
  }, [ds.parsed.rows, numCols]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Computes Z-standardised covariance matrix and exact Jacobi eigenvalues/eigenvectors locally in browser TypeScript." tone="blue" />
      <DatasetSourcePicker datasets={ds.datasets} selectedId={ds.selectedId} onSelect={ds.setSelectedId} rawText={ds.rawText} onChangeRaw={ds.setRawText} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-semibold">Explained Variance Ratio (%)</div>
          <MiniBarSvgChart
            data={pca.explainedVariancePct.map((v, i) => ({
              label: `PC${i + 1} (Cum ${pca.cumulativePct[i]}%)`,
              value: v,
            }))}
            unit="%"
          />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-semibold">Component Loadings (Eigenvectors)</div>
          {pca.loadings.map((l) => (
            <div key={l.component} className="font-mono text-[11px] border-t border-slate-100 dark:border-slate-800 pt-1.5">
              <strong>{l.component}:</strong> {l.weights.map((w) => `${w.feature}=${w.weight}`).join(', ')}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function PredictionPlayground() {
  const {items: models} = useLocalKindStore<SavedTrainedModel>('business', 'b22_ml_models');
  const [selectedId, setSelectedId] = useState('');
  const [manualFeatures, setManualFeatures] = useState('sqft, bedrooms, age_years');
  const [manualWeights, setManualWeights] = useState('0.21, 14.5, -1.2');
  const [manualIntercept, setManualIntercept] = useState(10);
  const [inputMap, setInputMap] = useState<Record<string, number>>({sqft: 1650, bedrooms: 3, age_years: 8});

  const activeModel = models.find((m) => m.id === selectedId);
  const features = activeModel ? activeModel.features : manualFeatures.split(/[,;\s]+/).filter(Boolean);
  const weights = activeModel ? activeModel.weights : manualWeights.split(/[,;\s]+/).map(Number).filter((n) => Number.isFinite(n));
  const intercept = activeModel ? activeModel.intercept : manualIntercept;

  const prediction = useMemo(() => {
    if (activeModel?.modelType === 'logistic_regression') {
      const z =
        intercept +
        features.reduce((acc, f, idx) => {
          const raw = inputMap[f] ?? 0;
          const mean = activeModel.featureMeans?.[idx] ?? 0;
          const std = activeModel.featureStds?.[idx] ?? 1;
          return acc + ((raw - mean) / std) * (weights[idx] ?? 0);
        }, 0);
      const prob = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
      return {label: `P(1) = ${(prob * 100).toFixed(2)}% -> Class ${prob >= 0.5 ? 1 : 0}`, rawVal: prob};
    }
    const val = intercept + features.reduce((acc, f, idx) => acc + (inputMap[f] ?? 0) * (weights[idx] ?? 0), 0);
    return {label: `Predicted ${activeModel?.target || 'Output'} = ${val.toFixed(4)}`, rawVal: val};
  }, [activeModel, features, weights, intercept, inputMap]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <label className="space-y-1 block max-w-md">
          <span className="font-semibold text-sm">Load Locally Trained Model (from #2187 / #2188)</span>
          <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="">Manual Linear Equation Weights</option>
            {models.map((m) => (
              <option key={m.id} value={m.id}>{m.name} ({m.metricSummary})</option>
            ))}
          </select>
        </label>

        {!activeModel && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 block">
              <span className="text-slate-500">Feature Names</span>
              <input type="text" value={manualFeatures} onChange={(e) => setManualFeatures(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-500">Coefficients</span>
              <input type="text" value={manualWeights} onChange={(e) => setManualWeights(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
            <label className="space-y-1 block">
              <span className="text-slate-500">Intercept</span>
              <input type="number" step="any" value={manualIntercept} onChange={(e) => setManualIntercept(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          {features.map((f) => (
            <label key={f} className="space-y-1 block">
              <span className="font-mono font-semibold">{f}</span>
              <input
                type="number"
                step="any"
                value={inputMap[f] ?? 0}
                onChange={(e) => setInputMap({...inputMap, [f]: Number(e.target.value) || 0})}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </label>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="text-slate-500">Local Model Inference Output</div>
        <div className="text-xl font-bold font-mono text-blue-600 mt-1">{prediction.label}</div>
      </div>
    </div>
  );
}

function ModelExperimentTracker() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_ml_experiments"
      title="Model Training Experiment Tracker"
      filenamePrefix="ml-experiments"
      notice="Track local and external ML training runs, dataset versions, hyperparameters, and evaluation metrics."
      noticeTone="slate"
      fields={[
        {key: 'runId', label: 'Run ID', required: true, placeholder: 'EXP-2026-019'},
        {key: 'modelType', label: 'Model Type', required: true, placeholder: 'Logistic Regression (L2)'},
        {key: 'datasetRef', label: 'Dataset Version', required: true, placeholder: 'housing_sample_v1'},
        {key: 'hyperparams', label: 'Hyperparameters', placeholder: 'lr=0.25, epochs=350, l2=0.001'},
        {key: 'primaryMetric', label: 'Evaluation Metric', required: true, placeholder: 'F1=0.88 / RMSE=12.4'},
        {key: 'runDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
        {key: 'notes', label: 'Observations', type: 'textarea'},
      ]}
    />
  );
}

function AiPromptLibraryManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_ml_prompts"
      title="AI Prompt Library Manager"
      filenamePrefix="ai-prompt-library"
      notice="Organise, version, search, and export reusable AI prompt instructions locally."
      noticeTone="blue"
      fields={[
        {key: 'promptId', label: 'Prompt Ref', required: true, placeholder: 'PRM-SUMM-01'},
        {key: 'title', label: 'Title', required: true, placeholder: 'Executive Incident Briefing'},
        {key: 'category', label: 'Category', required: true, placeholder: 'Summarisation'},
        {key: 'version', label: 'Version', defaultValue: 'v1.0'},
        {key: 'promptText', label: 'Prompt Body', type: 'textarea', required: true, placeholder: 'Summarise the following incident timeline in 4 bullet points...'},
      ]}
    />
  );
}

function AiPromptTemplateBuilder() {
  const {showToast} = useApp();
  const [tpl, setTpl] = useState(
    'You are assisting {{audience_role}}. Summarise {{topic_name}} using a {{tone_style}} tone in under {{word_limit}} words.'
  );
  const [vals, setVals] = useState<Record<string, string>>({
    audience_role: 'an engineering manager',
    topic_name: 'Q4 database migration readiness',
    tone_style: 'concise technical',
    word_limit: '120',
  });

  const out = useMemo(() => extractAndRenderPrompt(tpl, vals), [tpl, vals]);

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <span className="font-semibold text-sm block">Prompt Template (`{'{{variable}}'}`)</span>
          <textarea rows={5} value={tpl} onChange={(e) => setTpl(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {out.vars.map((v) => (
              <label key={v} className="space-y-0.5 block">
                <span className="font-mono text-[11px] text-slate-500">{v}</span>
                <input type="text" value={vals[v] ?? ''} onChange={(e) => setVals({...vals, [v]: e.target.value})} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </label>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex justify-between items-center">
            <span className="font-semibold text-sm">Rendered Prompt</span>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(out.rendered);
                showToast('Rendered prompt copied.', 'success');
              }}
              className="h-8 px-3 rounded bg-blue-600 text-white font-semibold inline-flex items-center gap-1"
            >
              <Copy className="w-3.5 h-3.5" /> Copy
            </button>
          </div>
          <pre className="whitespace-pre-wrap p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-sans text-xs">
            {out.rendered}
          </pre>
        </div>
      </div>
    </div>
  );
}

function AiModelComparisonWorkspace() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_ml_provider_cmp"
      title="AI Model & Provider Comparison Workspace"
      filenamePrefix="ai-model-comparison"
      notice="USER-ENTERED SPECS ONLY: Records specifications, modalities, context limits, and pricing entered by you with source & effective date tracking. Does NOT invent live provider prices or benchmarks."
      noticeTone="amber"
      fields={[
        {key: 'provider', label: 'Provider', required: true, placeholder: 'User-Entered Provider'},
        {key: 'modelName', label: 'Model Identifier', required: true, placeholder: 'model-variant-x'},
        {key: 'contextWindow', label: 'Context Window (tokens)', type: 'number', defaultValue: 128000},
        {key: 'modalities', label: 'Modalities', placeholder: 'Text, Vision, Audio'},
        {key: 'inputPricePer1M', label: 'Input Rate Ref ($/1M)', type: 'number', defaultValue: 0},
        {key: 'sourceRef', label: 'Pricing Source & Date', required: true, placeholder: `Vendor Docs (${todayYmd()})`},
        {key: 'notes', label: 'Evaluation Notes', type: 'textarea'},
      ]}
    />
  );
}

function AiApiRequestBuilder() {
  const {showToast} = useApp();
  const [endpoint, setEndpoint] = useState('https://api.example.com/v1/chat/completions');
  const [model, setModel] = useState('model-id-here');
  const [apiKeyInMemory, setApiKeyInMemory] = useState('');
  const [userPrompt, setUserPrompt] = useState('Summarise quarterly uptime metrics.');
  const [responseOut, setResponseOut] = useState('');
  const [sending, setSending] = useState(false);

  const payloadJson = useMemo(
    () =>
      JSON.stringify(
        {
          model,
          messages: [{role: 'user', content: userPrompt}],
          temperature: 0.2,
        },
        null,
        2
      ),
    [model, userPrompt]
  );

  // Security rule: NEVER include real API key in exported templates or curl snippets
  const maskedCurl = `curl -X POST "${endpoint}" \\\n  -H "Content-Type: application/json" \\\n  -H "Authorization: Bearer $YOUR_API_KEY" \\\n  -d '${payloadJson.replace(/'/g, "'\\''")}'`;

  const handleTest = async () => {
    if (!endpoint.startsWith('https://')) {
      showToast('Use a valid HTTPS endpoint URL.', 'error');
      return;
    }
    setSending(true);
    setResponseOut('');
    try {
      const headers: Record<string, string> = {'Content-Type': 'application/json'};
      if (apiKeyInMemory.trim()) headers.Authorization = `Bearer ${apiKeyInMemory.trim()}`;
      const res = await fetchWithTimeout(endpoint, {method: 'POST', headers, body: payloadJson}, 12000);
      const txt = await res.text();
      setResponseOut(`HTTP ${res.status}\n${txt}`);
    } catch (err) {
      setResponseOut(`Request blocked or failed (browser CORS / network): ${err instanceof Error ? err.message : 'Error'}`);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="KEY PROTECTION NOTICE: Any API key typed here is held strictly in transient component memory, masked on input, and NEVER stored in IndexedDB, logs, or exported cURL/JSON templates."
        tone="amber"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1 block">
            <span className="font-medium text-slate-500">Target Endpoint URL</span>
            <input type="url" value={endpoint} onChange={(e) => setEndpoint(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label className="space-y-1 block">
            <span className="font-medium text-slate-500">Model Identifier</span>
            <input type="text" value={model} onChange={(e) => setModel(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label className="space-y-1 block">
            <span className="font-medium text-slate-500">Optional Bearer Key (Memory Only)</span>
            <input type="password" value={apiKeyInMemory} onChange={(e) => setApiKeyInMemory(e.target.value)} placeholder="Never saved or exported" className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
        </div>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-500">Prompt Content</span>
          <textarea rows={3} value={userPrompt} onChange={(e) => setUserPrompt(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(maskedCurl);
              showToast('Redacted cURL snippet copied (API key replaced with $YOUR_API_KEY).', 'success');
            }}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
          >
            <Copy className="w-3.5 h-3.5" /> Copy Safe cURL
          </button>
          <button type="button" disabled={sending} onClick={() => void handleTest()} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1 disabled:opacity-50">
            <Play className="w-3.5 h-3.5" /> {sending ? 'Sending...' : 'Send Optional Live Test'}
          </button>
        </div>
      </div>

      <pre className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 p-4 font-mono text-[11px] overflow-x-auto">{maskedCurl}</pre>
      {responseOut && <pre className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap">{responseOut}</pre>}
    </div>
  );
}

function AiResponseEvaluationScorecard() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_ml_resp_evals"
      title="AI Response Evaluation Scorecard"
      filenamePrefix="ai-response-evals"
      notice="Score and compare prompt outputs on factual accuracy, relevance, clarity, and completeness (1–5 rubric)."
      noticeTone="blue"
      fields={[
        {key: 'evalId', label: 'Eval Ref', required: true, placeholder: 'EVL-012'},
        {key: 'promptRef', label: 'Prompt / Test Case', required: true, placeholder: 'Incident Summary v2'},
        {key: 'accuracy', label: 'Accuracy (1–5)', type: 'number', defaultValue: 5},
        {key: 'relevance', label: 'Relevance (1–5)', type: 'number', defaultValue: 4},
        {key: 'clarity', label: 'Clarity (1–5)', type: 'number', defaultValue: 5},
        {key: 'completeness', label: 'Completeness (1–5)', type: 'number', defaultValue: 4},
        {key: 'notes', label: 'Reviewer Notes', type: 'textarea'},
      ]}
      extraBadges={(it) => {
        const avg = (
          (Number(it.accuracy || 0) + Number(it.relevance || 0) + Number(it.clarity || 0) + Number(it.completeness || 0)) /
          4
        ).toFixed(2);
        return <span className="font-mono font-bold text-blue-600">{avg} / 5</span>;
      }}
    />
  );
}

function DatasetModelDocGenerator() {
  const {showToast} = useApp();
  const [modelTitle, setModelTitle] = useState('Customer Support Priority Classifier v1.0');
  const [intendedUse, setIntendedUse] = useState('Assists Tier-1 triage leads by ranking incoming support tickets based on historical keyword/category patterns.');
  const [trainingData, setTrainingData] = useState('12,400 anonymised support tickets (Jan–Nov 2026), stratified 80/20 split.');
  const [evalMetrics, setEvalMetrics] = useState('Holdout Macro-F1: 0.87, Accuracy: 89.2%.');
  const [limitations, setLimitations] = useState('Trained on English tickets only; lower recall on newly launched product SKUs; requires human review for SEV-1 incidents.');

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <label className="space-y-1 block">
          <span className="font-medium text-slate-500">Model Card / Datasheet Title</span>
          <input type="text" value={modelTitle} onChange={(e) => setModelTitle(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-500">Intended Use & Out-of-Scope Applications</span>
          <textarea rows={2} value={intendedUse} onChange={(e) => setIntendedUse(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-500">Dataset Provenance & Preprocessing</span>
          <textarea rows={2} value={trainingData} onChange={(e) => setTrainingData(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-500">Evaluation Metrics & Test Conditions</span>
          <textarea rows={2} value={evalMetrics} onChange={(e) => setEvalMetrics(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-500">Known Limitations, Bias & Ethical Considerations</span>
          <textarea rows={2} value={limitations} onChange={(e) => setLimitations(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              const html = `<h1>Model Card: ${escHtml(modelTitle)}</h1><h2>Intended Use</h2><p>${escHtml(intendedUse)}</p><h2>Dataset Provenance</h2><p>${escHtml(trainingData)}</p><h2>Evaluation Metrics</h2><p>${escHtml(evalMetrics)}</p><h2>Limitations & Ethics</h2><p>${escHtml(limitations)}</p>`;
              downloadBlob(buildHtmlDocumentBlob(`Model Card - ${modelTitle}`, html), 'model-card.html');
            }}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> Export HTML
          </button>
          <button
            type="button"
            onClick={async () => {
              const bytes = await generateStructuredPdf(modelTitle, `Generated ${todayYmd()} · AI Dataset & Model Card`, [
                {heading: 'Intended Use', lines: [intendedUse]},
                {heading: 'Dataset Provenance & Preprocessing', lines: [trainingData]},
                {heading: 'Evaluation Metrics', lines: [evalMetrics]},
                {heading: 'Limitations, Bias & Ethical Considerations', lines: [limitations]},
              ]);
              downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'model-card.pdf');
              showToast('Model Card PDF exported.', 'success');
            }}
            className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> Export PDF
          </button>
        </div>
      </div>
    </div>
  );
}

const ML_SHORTCUTS = [
  ['b22-2176-machine-learning-dataset-importer', '#2176 Dataset Importer'],
  ['b22-2177-machine-learning-dataset-cleaner', '#2177 Dataset Cleaner'],
  ['b22-2178-dataset-train-test-splitter', '#2178 Train-Test Split'],
  ['b22-2179-dataset-feature-selection-workspace', '#2179 Feature Select'],
  ['b22-2180-dataset-feature-scaling-tool', '#2180 Feature Scaling'],
  ['b22-2181-categorical-data-encoder', '#2181 Data Encoder'],
  ['b22-2182-machine-learning-label-annotator', '#2182 Label Annotator'],
  ['b22-2183-dataset-class-balance-analyser', '#2183 Class Balance'],
  ['b22-2184-classification-model-evaluation-calculator', '#2184 Class Metrics'],
  ['b22-2185-regression-model-evaluation-calculator', '#2185 Reg Metrics'],
  ['b22-2186-machine-learning-cross-validation-planner', '#2186 Cross Validation'],
  ['b22-2187-linear-regression-model-trainer', '#2187 Linear Regression'],
  ['b22-2188-logistic-regression-model-trainer', '#2188 Logistic Regression'],
  ['b22-2189-decision-tree-model-explorer', '#2189 Decision Tree'],
  ['b22-2190-k-means-clustering-workspace', '#2190 K-Means Clustering'],
  ['b22-2191-principal-component-analysis-workspace', '#2191 PCA Explorer'],
  ['b22-2192-machine-learning-prediction-playground', '#2192 Prediction Play'],
  ['b22-2193-model-training-experiment-tracker', '#2193 Experiments'],
  ['b22-2194-ai-prompt-library-manager', '#2194 Prompt Library'],
  ['b22-2195-ai-prompt-template-builder', '#2195 Prompt Templates'],
  ['b22-2196-ai-model-and-provider-comparison-workspace', '#2196 Model Compare'],
  ['b22-2197-ai-api-request-builder', '#2197 AI API Builder'],
  ['b22-2198-ai-response-evaluation-scorecard', '#2198 Response Eval'],
  ['b22-2199-ai-dataset-and-model-documentation-generator', '#2199 Model Cards'],
] as const;

function AiMlDashboard({onOpenTool}: {onOpenTool?: (id: string) => void}) {
  const {items: datasets} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_ml_datasets');
  const {items: models} = useLocalKindStore<SavedTrainedModel>('business', 'b22_ml_models');
  const {items: annotations} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_ml_annotations');
  const {items: experiments} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_ml_experiments');
  const {items: prompts} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_ml_prompts');
  const {items: evals} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_ml_resp_evals');

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex items-center gap-2 text-slate-600 dark:text-slate-300">
        <Cpu className="w-4 h-4 text-blue-600" />
        <span>Genuine in-browser ML & Data Science pipeline: import datasets, clean, scale, encode, train local regression/tree/clustering/PCA models, and run offline predictions.</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          {label: 'Saved Datasets', value: datasets.length},
          {label: 'Trained Models', value: models.length},
          {label: 'Labelled Samples', value: annotations.length},
          {label: 'Experiments', value: experiments.length},
          {label: 'Prompt Library', value: prompts.length},
          {label: 'Response Evals', value: evals.length},
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-xl font-bold font-mono">{m.value}</div>
            <div className="text-[11px] text-slate-500">{m.label}</div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-semibold text-sm">Quick Launch — Suite 87 AI, Machine Learning & Data Science (#2176–#2199)</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {ML_SHORTCUTS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onOpenTool?.(id)}
              className="text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
