import Decimal from 'decimal.js';

export function mulberry32(seed: number): () => number {
  let a = (Math.floor(seed) >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  const rng = mulberry32(seed);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export type DatasetRow = Record<string, string>;

export interface ColumnProfile {
  name: string;
  inferredType: 'numeric' | 'boolean' | 'categorical' | 'empty';
  nullCount: number;
  uniqueCount: number;
  min?: number;
  max?: number;
  mean?: number;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

export function parseTabularDataset(raw: string): {headers: string[]; rows: DatasetRow[]; profiles: ColumnProfile[]} {
  const trimmed = raw.trim();
  if (!trimmed) return {headers: [], rows: [], profiles: []};

  let headers: string[] = [];
  let rows: DatasetRow[] = [];

  if (trimmed.startsWith('[')) {
    try {
      const arr = JSON.parse(trimmed) as Array<Record<string, unknown>>;
      if (Array.isArray(arr) && arr.length > 0) {
        const keySet = new Set<string>();
        arr.forEach((o) => Object.keys(o || {}).forEach((k) => keySet.add(k)));
        headers = Array.from(keySet);
        rows = arr.map((o) => {
          const r: DatasetRow = {};
          for (const h of headers) r[h] = o[h] === null || o[h] === undefined ? '' : String(o[h]);
          return r;
        });
      }
    } catch {
      // fall through to CSV
    }
  }

  if (headers.length === 0) {
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length === 0) return {headers: [], rows: [], profiles: []};
    headers = parseCsvLine(lines[0]).map((h, i) => h.trim() || `col_${i + 1}`);
    rows = lines.slice(1).map((line) => {
      const cells = parseCsvLine(line);
      const r: DatasetRow = {};
      headers.forEach((h, i) => {
        r[h] = (cells[i] ?? '').trim();
      });
      return r;
    });
  }

  const profiles = headers.map((h) => profileColumn(h, rows));
  return {headers, rows, profiles};
}

export function profileColumn(name: string, rows: DatasetRow[]): ColumnProfile {
  let nullCount = 0;
  const nonNull: string[] = [];
  for (const r of rows) {
    const v = (r[name] ?? '').trim();
    if (!v || v.toLowerCase() === 'null' || v.toLowerCase() === 'na' || v.toLowerCase() === 'nan') {
      nullCount++;
    } else {
      nonNull.push(v);
    }
  }
  const uniqueCount = new Set(nonNull).size;
  if (nonNull.length === 0) {
    return {name, inferredType: 'empty', nullCount, uniqueCount: 0};
  }
  const nums = nonNull.map(Number);
  if (nums.every((n) => Number.isFinite(n))) {
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    const mean = new Decimal(nums.reduce((a, b) => a + b, 0)).div(nums.length).toDecimalPlaces(4).toNumber();
    return {name, inferredType: 'numeric', nullCount, uniqueCount, min, max, mean};
  }
  if (nonNull.every((v) => ['true', 'false', 'yes', 'no'].includes(v.toLowerCase()))) {
    return {name, inferredType: 'boolean', nullCount, uniqueCount};
  }
  return {name, inferredType: 'categorical', nullCount, uniqueCount};
}

export function cleanTabularDataset(
  headers: string[],
  rows: DatasetRow[],
  options: {trimWhitespace: boolean; dedupe: boolean; missingStrategy: 'keep' | 'drop' | 'impute_mean_mode'}
) {
  let working = rows.map((r) => {
    const copy: DatasetRow = {};
    for (const h of headers) {
      const v = String(r[h] ?? '');
      copy[h] = options.trimWhitespace ? v.trim() : v;
    }
    return copy;
  });

  let droppedDuplicates = 0;
  if (options.dedupe) {
    const seen = new Set<string>();
    const unique: DatasetRow[] = [];
    for (const r of working) {
      const sig = headers.map((h) => r[h]).join('\u0001');
      if (seen.has(sig)) droppedDuplicates++;
      else {
        seen.add(sig);
        unique.push(r);
      }
    }
    working = unique;
  }

  const isMissing = (val: string) => {
    const v = val.trim().toLowerCase();
    return v === '' || v === 'null' || v === 'na' || v === 'nan';
  };

  let droppedMissing = 0;
  let imputedCells = 0;

  if (options.missingStrategy === 'drop') {
    const kept: DatasetRow[] = [];
    for (const r of working) {
      if (headers.some((h) => isMissing(r[h]))) droppedMissing++;
      else kept.push(r);
    }
    working = kept;
  } else if (options.missingStrategy === 'impute_mean_mode') {
    const fillVal: Record<string, string> = {};
    for (const h of headers) {
      const prof = profileColumn(h, working);
      if (prof.inferredType === 'numeric' && prof.mean !== undefined) {
        fillVal[h] = String(prof.mean);
      } else {
        const freq = new Map<string, number>();
        for (const r of working) {
          if (!isMissing(r[h])) freq.set(r[h], (freq.get(r[h]) || 0) + 1);
        }
        const top = Array.from(freq.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
        fillVal[h] = top;
      }
    }
    working = working.map((r) => {
      const copy = {...r};
      for (const h of headers) {
        if (isMissing(copy[h]) && fillVal[h]) {
          copy[h] = fillVal[h];
          imputedCells++;
        }
      }
      return copy;
    });
  }

  return {cleanedRows: working, droppedDuplicates, droppedMissing, imputedCells};
}

export function splitTrainTest(rows: DatasetRow[], testRatio: number, seed: number, stratifyColumn?: string) {
  const ratio = Math.max(0.05, Math.min(0.8, testRatio));
  if (!stratifyColumn) {
    const shuffled = seededShuffle(rows, seed);
    const testCount = Math.max(1, Math.round(shuffled.length * ratio));
    return {
      trainRows: shuffled.slice(0, shuffled.length - testCount),
      testRows: shuffled.slice(shuffled.length - testCount),
    };
  }
  const byClass = new Map<string, DatasetRow[]>();
  for (const r of rows) {
    const k = r[stratifyColumn] || '';
    const list = byClass.get(k) || [];
    list.push(r);
    byClass.set(k, list);
  }
  const trainRows: DatasetRow[] = [];
  const testRows: DatasetRow[] = [];
  let idx = 0;
  for (const [, clsRows] of byClass.entries()) {
    const sh = seededShuffle(clsRows, seed + idx * 31);
    const tc = clsRows.length > 1 ? Math.max(1, Math.round(clsRows.length * ratio)) : 0;
    trainRows.push(...sh.slice(0, sh.length - tc));
    testRows.push(...sh.slice(sh.length - tc));
    idx++;
  }
  return {
    trainRows: seededShuffle(trainRows, seed + 999),
    testRows: seededShuffle(testRows, seed + 1999),
  };
}

export function scaleNumericColumns(
  rows: DatasetRow[],
  columns: string[],
  method: 'minmax' | 'zscore'
) {
  const params: Record<string, {min: number; max: number; mean: number; std: number}> = {};
  for (const col of columns) {
    const nums = rows.map((r) => Number(r[col])).filter((n) => Number.isFinite(n));
    if (!nums.length) continue;
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
    const variance = nums.reduce((a, v) => a + (v - mean) * (v - mean), 0) / nums.length;
    const std = Math.sqrt(variance) || 1;
    params[col] = {min, max, mean, std};
  }
  const scaledRows = rows.map((r) => {
    const next = {...r};
    for (const col of columns) {
      const p = params[col];
      const v = Number(r[col]);
      if (!p || !Number.isFinite(v)) continue;
      if (method === 'minmax') {
        const span = p.max - p.min || 1;
        next[col] = String(new Decimal((v - p.min) / span).toDecimalPlaces(4).toNumber());
      } else {
        next[col] = String(new Decimal((v - p.mean) / p.std).toDecimalPlaces(4).toNumber());
      }
    }
    return next;
  });
  return {scaledRows, params};
}

export function encodeCategoricalColumn(
  headers: string[],
  rows: DatasetRow[],
  column: string,
  mode: 'label' | 'onehot'
) {
  const cats = Array.from(new Set(rows.map((r) => (r[column] ?? '').trim()))).sort();
  if (mode === 'label') {
    const mapping: Record<string, number> = {};
    cats.forEach((c, i) => {
      mapping[c] = i;
    });
    const encodedRows = rows.map((r) => ({...r, [`${column}_encoded`]: String(mapping[(r[column] ?? '').trim()] ?? 0)}));
    return {headers: [...headers, `${column}_encoded`], encodedRows, mapping};
  }
  const newCols = cats.map((c) => `${column}_${c.replace(/\s+/g, '_') || 'empty'}`);
  const mapping: Record<string, string> = {};
  cats.forEach((c, i) => {
    mapping[c] = newCols[i];
  });
  const encodedRows = rows.map((r) => {
    const next = {...r};
    const val = (r[column] ?? '').trim();
    cats.forEach((c, i) => {
      next[newCols[i]] = val === c ? '1' : '0';
    });
    return next;
  });
  return {headers: [...headers, ...newCols], encodedRows, mapping};
}

export function analyseClassBalance(rows: DatasetRow[], targetColumn: string) {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const k = (r[targetColumn] ?? '').trim() || '(missing)';
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  const total = rows.length || 1;
  const classes = Array.from(counts.entries())
    .map(([label, count]) => ({
      label,
      count,
      pct: new Decimal(count).div(total).mul(100).toDecimalPlaces(2).toNumber(),
    }))
    .sort((a, b) => b.count - a.count);
  const maxC = classes[0]?.count ?? 0;
  const minC = classes[classes.length - 1]?.count ?? 0;
  const imbalanceRatio = minC > 0 ? new Decimal(maxC).div(minC).toDecimalPlaces(2).toNumber() : 0;
  return {classes, imbalanceRatio, imbalancedWarning: imbalanceRatio >= 2.5};
}

export function calcClassificationMetrics(pairs: Array<{actual: string; predicted: string}>) {
  if (!pairs.length) {
    return {classes: [], matrix: [] as number[][], accuracyPct: 0, macroPrecision: 0, macroRecall: 0, macroF1: 0, perClass: []};
  }
  const classes = Array.from(new Set(pairs.flatMap((p) => [p.actual, p.predicted]))).sort();
  const idxMap = new Map(classes.map((c, i) => [c, i]));
  const n = classes.length;
  const matrix: number[][] = Array.from({length: n}, () => Array(n).fill(0));
  let correct = 0;
  for (const p of pairs) {
    const i = idxMap.get(p.actual)!;
    const j = idxMap.get(p.predicted)!;
    matrix[i][j]++;
    if (i === j) correct++;
  }
  const perClass = classes.map((cls, c) => {
    const tp = matrix[c][c];
    const fp = matrix.reduce((acc, row, r) => (r === c ? acc : acc + row[c]), 0);
    const fn = matrix[c].reduce((acc, val, col) => (col === c ? acc : acc + val), 0);
    const prec = tp + fp > 0 ? tp / (tp + fp) : 0;
    const rec = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = prec + rec > 0 ? (2 * prec * rec) / (prec + rec) : 0;
    return {
      label: cls,
      support: tp + fn,
      precision: new Decimal(prec * 100).toDecimalPlaces(2).toNumber(),
      recall: new Decimal(rec * 100).toDecimalPlaces(2).toNumber(),
      f1: new Decimal(f1 * 100).toDecimalPlaces(2).toNumber(),
    };
  });
  const accuracyPct = new Decimal(correct).div(pairs.length).mul(100).toDecimalPlaces(2).toNumber();
  const macroPrecision = new Decimal(perClass.reduce((a, p) => a + p.precision, 0)).div(n).toDecimalPlaces(2).toNumber();
  const macroRecall = new Decimal(perClass.reduce((a, p) => a + p.recall, 0)).div(n).toDecimalPlaces(2).toNumber();
  const macroF1 = new Decimal(perClass.reduce((a, p) => a + p.f1, 0)).div(n).toDecimalPlaces(2).toNumber();
  return {classes, matrix, accuracyPct, macroPrecision, macroRecall, macroF1, perClass};
}

export function calcRegressionMetrics(pairs: Array<{actual: number; predicted: number}>) {
  const n = pairs.length;
  if (!n) return {count: 0, mae: 0, mse: 0, rmse: 0, r2: 0, mapePct: 0};
  let absSum = 0;
  let sqSum = 0;
  let apeSum = 0;
  let apeCount = 0;
  const meanY = pairs.reduce((a, p) => a + p.actual, 0) / n;
  let ssTot = 0;
  for (const p of pairs) {
    const err = p.actual - p.predicted;
    absSum += Math.abs(err);
    sqSum += err * err;
    ssTot += (p.actual - meanY) * (p.actual - meanY);
    if (p.actual !== 0) {
      apeSum += Math.abs(err / p.actual);
      apeCount++;
    }
  }
  const mae = new Decimal(absSum / n).toDecimalPlaces(4).toNumber();
  const mse = new Decimal(sqSum / n).toDecimalPlaces(4).toNumber();
  const rmse = new Decimal(Math.sqrt(sqSum / n)).toDecimalPlaces(4).toNumber();
  const r2 = ssTot === 0 ? (sqSum === 0 ? 1 : 0) : new Decimal(1 - sqSum / ssTot).toDecimalPlaces(4).toNumber();
  const mapePct = apeCount > 0 ? new Decimal((apeSum / apeCount) * 100).toDecimalPlaces(2).toNumber() : 0;
  return {count: n, mae, mse, rmse, r2, mapePct};
}

export function createCrossValidationFolds(nSamples: number, kFolds: number, seed: number, labels?: string[]) {
  const n = Math.max(2, Math.round(nSamples));
  const k = Math.max(2, Math.min(n, Math.round(kFolds)));
  const buckets: number[][] = Array.from({length: k}, () => []);

  if (labels && labels.length === n) {
    const byCls = new Map<string, number[]>();
    labels.forEach((lbl, idx) => {
      const list = byCls.get(lbl) || [];
      list.push(idx);
      byCls.set(lbl, list);
    });
    let foldCursor = 0;
    let cIdx = 0;
    for (const [, indices] of byCls.entries()) {
      const sh = seededShuffle(indices, seed + cIdx * 17);
      for (const idx of sh) {
        buckets[foldCursor % k].push(idx);
        foldCursor++;
      }
      cIdx++;
    }
  } else {
    const indices = seededShuffle(Array.from({length: n}, (_, i) => i), seed);
    indices.forEach((idx, pos) => buckets[pos % k].push(idx));
  }

  return buckets.map((valIndices, foldIdx) => {
    const valSet = new Set(valIndices);
    const trainIndices: number[] = [];
    for (let i = 0; i < n; i++) {
      if (!valSet.has(i)) trainIndices.push(i);
    }
    return {fold: foldIdx + 1, trainCount: trainIndices.length, valCount: valIndices.length, valIndices: [...valIndices].sort((a, b) => a - b)};
  });
}

function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = A.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    [M[col], M[pivot]] = [M[pivot], M[col]];
    const diag = Math.abs(M[col][col]) < 1e-12 ? 1e-12 : M[col][col];
    for (let j = col; j <= n; j++) M[col][j] /= diag;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = col; j <= n; j++) M[r][j] -= factor * M[col][j];
    }
  }
  return M.map((row) => row[n]);
}

export function trainLinearRegression(X: number[][], y: number[], ridgeLambda = 1e-6) {
  const n = X.length;
  const p = X[0]?.length || 0;
  if (!n || !p || y.length !== n) {
    return {intercept: 0, weights: [], r2: 0, rmse: 0, mae: 0, predictions: []};
  }
  const dims = p + 1;
  const XtX: number[][] = Array.from({length: dims}, () => Array(dims).fill(0));
  const Xty: number[] = Array(dims).fill(0);

  for (let i = 0; i < n; i++) {
    const xb = [1, ...X[i]];
    for (let a = 0; a < dims; a++) {
      Xty[a] += xb[a] * y[i];
      for (let b = 0; b < dims; b++) {
        XtX[a][b] += xb[a] * xb[b];
      }
    }
  }
  // Tiny ridge penalty on weights (skip bias index 0) for numerical stability
  for (let a = 1; a < dims; a++) XtX[a][a] += Math.max(1e-8, ridgeLambda);
  XtX[0][0] += 1e-10;

  const beta = solveLinearSystem(XtX, Xty);
  const intercept = beta[0];
  const weights = beta.slice(1);
  const predictions = X.map((row) => intercept + row.reduce((acc, val, j) => acc + val * weights[j], 0));
  const evalMetrics = calcRegressionMetrics(y.map((actual, i) => ({actual, predicted: predictions[i]})));

  return {
    intercept: new Decimal(intercept).toDecimalPlaces(5).toNumber(),
    weights: weights.map((w) => new Decimal(w).toDecimalPlaces(5).toNumber()),
    r2: evalMetrics.r2,
    rmse: evalMetrics.rmse,
    mae: evalMetrics.mae,
    predictions: predictions.map((v) => new Decimal(v).toDecimalPlaces(4).toNumber()),
  };
}

export function trainLogisticRegression(
  X: number[][],
  y: number[], // 0 or 1
  learningRate = 0.25,
  epochs = 350,
  l2 = 0.001
) {
  const n = X.length;
  const p = X[0]?.length || 0;
  if (!n || !p || y.length !== n) {
    return {intercept: 0, weights: [], featureMeans: [], featureStds: [], accuracyPct: 0, logLoss: 0, lossHistory: [], predictions: []};
  }
  const featureMeans = Array.from({length: p}, (_, j) => X.reduce((a, r) => a + r[j], 0) / n);
  const featureStds = Array.from({length: p}, (_, j) => {
    const v = X.reduce((a, r) => a + (r[j] - featureMeans[j]) ** 2, 0) / n;
    return Math.sqrt(v) || 1;
  });
  const Xs = X.map((row) => row.map((v, j) => (v - featureMeans[j]) / featureStds[j]));

  let b = 0;
  const w = Array(p).fill(0);
  const lossHistory: number[] = [];
  const steps = Math.max(20, Math.min(2000, Math.round(epochs)));

  for (let ep = 0; ep < steps; ep++) {
    let gradB = 0;
    const gradW = Array(p).fill(0);
    let loss = 0;
    for (let i = 0; i < n; i++) {
      const z = b + Xs[i].reduce((acc, v, j) => acc + v * w[j], 0);
      const prob = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
      const err = prob - y[i];
      gradB += err;
      for (let j = 0; j < p; j++) gradW[j] += err * Xs[i][j];
      const clampedP = Math.max(1e-12, Math.min(1 - 1e-12, prob));
      loss += -(y[i] * Math.log(clampedP) + (1 - y[i]) * Math.log(1 - clampedP));
    }
    b -= (learningRate * gradB) / n;
    for (let j = 0; j < p; j++) {
      w[j] -= learningRate * (gradW[j] / n + l2 * w[j]);
    }
    if (ep === 0 || (ep + 1) % Math.max(1, Math.floor(steps / 10)) === 0) {
      lossHistory.push(new Decimal(loss / n).toDecimalPlaces(4).toNumber());
    }
  }

  let correct = 0;
  const predictions = Xs.map((row, i) => {
    const z = b + row.reduce((acc, v, j) => acc + v * w[j], 0);
    const prob = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
    const pred = prob >= 0.5 ? 1 : 0;
    if (pred === y[i]) correct++;
    return {prob: new Decimal(prob).toDecimalPlaces(4).toNumber(), pred};
  });

  return {
    intercept: new Decimal(b).toDecimalPlaces(5).toNumber(),
    weights: w.map((val) => new Decimal(val).toDecimalPlaces(5).toNumber()),
    featureMeans: featureMeans.map((m) => new Decimal(m).toDecimalPlaces(5).toNumber()),
    featureStds: featureStds.map((s) => new Decimal(s).toDecimalPlaces(5).toNumber()),
    accuracyPct: new Decimal(correct).div(n).mul(100).toDecimalPlaces(2).toNumber(),
    logLoss: lossHistory[lossHistory.length - 1] ?? 0,
    lossHistory,
    predictions,
  };
}

export interface DecisionTreeNode {
  leaf: boolean;
  predictedClass: string;
  samples: number;
  gini: number;
  featureIndex?: number;
  featureName?: string;
  threshold?: number;
  left?: DecisionTreeNode;
  right?: DecisionTreeNode;
}

function giniImpurity(labels: string[]): number {
  const n = labels.length;
  if (!n) return 0;
  const counts = new Map<string, number>();
  labels.forEach((l) => counts.set(l, (counts.get(l) || 0) + 1));
  let sumSq = 0;
  for (const c of counts.values()) sumSq += (c / n) ** 2;
  return 1 - sumSq;
}

function majorityClass(labels: string[]): string {
  const counts = new Map<string, number>();
  labels.forEach((l) => counts.set(l, (counts.get(l) || 0) + 1));
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
}

export function trainDecisionTree(
  X: number[][],
  y: string[],
  featureNames: string[],
  maxDepth = 3,
  minSamplesSplit = 2
) {
  const p = featureNames.length;
  const importances = Array(p).fill(0);

  function build(indices: number[], depth: number): DecisionTreeNode {
    const labels = indices.map((i) => y[i]);
    const nodeGini = giniImpurity(labels);
    const pred = majorityClass(labels);
    if (depth >= maxDepth || indices.length < minSamplesSplit || nodeGini === 0) {
      return {leaf: true, predictedClass: pred, samples: indices.length, gini: new Decimal(nodeGini).toDecimalPlaces(4).toNumber()};
    }

    let bestGain = 0;
    let bestFeat = -1;
    let bestThresh = 0;
    let bestLeft: number[] = [];
    let bestRight: number[] = [];

    for (let f = 0; f < p; f++) {
      const vals = Array.from(new Set(indices.map((i) => X[i][f]))).sort((a, b) => a - b);
      for (let tIdx = 0; tIdx < vals.length - 1; tIdx++) {
        const thresh = (vals[tIdx] + vals[tIdx + 1]) / 2;
        const left: number[] = [];
        const right: number[] = [];
        for (const i of indices) {
          if (X[i][f] <= thresh) left.push(i);
          else right.push(i);
        }
        if (!left.length || !right.length) continue;
        const weightedGini =
          (left.length / indices.length) * giniImpurity(left.map((i) => y[i])) +
          (right.length / indices.length) * giniImpurity(right.map((i) => y[i]));
        const gain = nodeGini - weightedGini;
        if (gain > bestGain) {
          bestGain = gain;
          bestFeat = f;
          bestThresh = thresh;
          bestLeft = left;
          bestRight = right;
        }
      }
    }

    if (bestFeat === -1 || bestGain <= 1e-9) {
      return {leaf: true, predictedClass: pred, samples: indices.length, gini: new Decimal(nodeGini).toDecimalPlaces(4).toNumber()};
    }

    importances[bestFeat] += bestGain * indices.length;
    return {
      leaf: false,
      predictedClass: pred,
      samples: indices.length,
      gini: new Decimal(nodeGini).toDecimalPlaces(4).toNumber(),
      featureIndex: bestFeat,
      featureName: featureNames[bestFeat],
      threshold: new Decimal(bestThresh).toDecimalPlaces(4).toNumber(),
      left: build(bestLeft, depth + 1),
      right: build(bestRight, depth + 1),
    };
  }

  const root = build(Array.from({length: X.length}, (_, i) => i), 0);

  const predictOne = (node: DecisionTreeNode, row: number[]): string => {
    if (node.leaf || node.featureIndex === undefined || node.threshold === undefined) return node.predictedClass;
    return row[node.featureIndex] <= node.threshold
      ? predictOne(node.left!, row)
      : predictOne(node.right!, row);
  };

  let correct = 0;
  X.forEach((row, i) => {
    if (predictOne(root, row) === y[i]) correct++;
  });

  const rules: string[] = [];
  const collectRules = (node: DecisionTreeNode, indent = '') => {
    if (node.leaf || !node.featureName) {
      rules.push(`${indent}-> Predict "${node.predictedClass}" (n=${node.samples}, gini=${node.gini})`);
      return;
    }
    rules.push(`${indent}if ${node.featureName} <= ${node.threshold}:`);
    collectRules(node.left!, indent + '  ');
    rules.push(`${indent}else (${node.featureName} > ${node.threshold}):`);
    collectRules(node.right!, indent + '  ');
  };
  collectRules(root);

  const totalImp = importances.reduce((a, b) => a + b, 0) || 1;
  return {
    root,
    rules,
    trainAccuracyPct: X.length ? new Decimal(correct).div(X.length).mul(100).toDecimalPlaces(2).toNumber() : 0,
    featureImportances: featureNames.map((name, i) => ({
      name,
      importancePct: new Decimal(importances[i] / totalImp).mul(100).toDecimalPlaces(1).toNumber(),
    })),
  };
}

export function runKMeans(X: number[][], k = 3, seed = 42, maxIter = 50) {
  const n = X.length;
  const p = X[0]?.length || 0;
  if (!n || !p) return {assignments: [], centroids: [], inertiaSse: 0, iterations: 0};
  const clusters = Math.max(1, Math.min(n, Math.round(k)));
  const initIdx = seededShuffle(Array.from({length: n}, (_, i) => i), seed).slice(0, clusters);
  let centroids = initIdx.map((idx) => [...X[idx]]);
  let assignments = Array(n).fill(0);
  let iterations = 0;

  for (let it = 0; it < maxIter; it++) {
    iterations++;
    let changed = false;
    for (let i = 0; i < n; i++) {
      let bestC = 0;
      let bestDist = Infinity;
      for (let c = 0; c < clusters; c++) {
        let d = 0;
        for (let j = 0; j < p; j++) d += (X[i][j] - centroids[c][j]) ** 2;
        if (d < bestDist) {
          bestDist = d;
          bestC = c;
        }
      }
      if (assignments[i] !== bestC) {
        assignments[i] = bestC;
        changed = true;
      }
    }
    const nextCentroids = Array.from({length: clusters}, () => Array(p).fill(0));
    const counts = Array(clusters).fill(0);
    for (let i = 0; i < n; i++) {
      const c = assignments[i];
      counts[c]++;
      for (let j = 0; j < p; j++) nextCentroids[c][j] += X[i][j];
    }
    centroids = nextCentroids.map((row, c) =>
      counts[c] > 0 ? row.map((s) => s / counts[c]) : [...centroids[c]]
    );
    if (!changed) break;
  }

  let sse = 0;
  for (let i = 0; i < n; i++) {
    const c = assignments[i];
    for (let j = 0; j < p; j++) sse += (X[i][j] - centroids[c][j]) ** 2;
  }

  return {
    assignments,
    centroids: centroids.map((row) => row.map((v) => new Decimal(v).toDecimalPlaces(4).toNumber())),
    inertiaSse: new Decimal(sse).toDecimalPlaces(4).toNumber(),
    iterations,
  };
}

export function runPca(X: number[][], featureNames: string[], nComponents = 2) {
  const n = X.length;
  const p = featureNames.length;
  if (n < 2 || p < 1) return {eigenvalues: [], explainedVariancePct: [], cumulativePct: [], loadings: [], projected: []};

  // Z-standardise each column
  const means = Array.from({length: p}, (_, j) => X.reduce((a, r) => a + r[j], 0) / n);
  const stds = Array.from({length: p}, (_, j) => {
    const v = X.reduce((a, r) => a + (r[j] - means[j]) ** 2, 0) / Math.max(1, n - 1);
    return Math.sqrt(v) || 1;
  });
  const Z = X.map((row) => row.map((v, j) => (v - means[j]) / stds[j]));

  // Covariance / correlation matrix C (p x p)
  const C: number[][] = Array.from({length: p}, () => Array(p).fill(0));
  for (let a = 0; a < p; a++) {
    for (let b = a; b < p; b++) {
      let sum = 0;
      for (let i = 0; i < n; i++) sum += Z[i][a] * Z[i][b];
      const cov = sum / Math.max(1, n - 1);
      C[a][b] = cov;
      C[b][a] = cov;
    }
  }

  // Symmetric Jacobi Eigenvalue solver
  const V: number[][] = Array.from({length: p}, (_, i) => Array.from({length: p}, (__, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 50 * p * p; sweep++) {
    let maxOff = 0;
    let ip = 0;
    let iq = 1;
    for (let a = 0; a < p; a++) {
      for (let b = a + 1; b < p; b++) {
        if (Math.abs(C[a][b]) > maxOff) {
          maxOff = Math.abs(C[a][b]);
          ip = a;
          iq = b;
        }
      }
    }
    if (maxOff < 1e-10) break;
    const app = C[ip][ip];
    const aqq = C[iq][iq];
    const apq = C[ip][iq];
    const phi = 0.5 * Math.atan2(2 * apq, aqq - app);
    const c = Math.cos(phi);
    const s = Math.sin(phi);

    for (let k = 0; k < p; k++) {
      if (k !== ip && k !== iq) {
        const akp = C[k][ip];
        const akq = C[k][iq];
        C[k][ip] = C[ip][k] = c * akp - s * akq;
        C[k][iq] = C[iq][k] = s * akp + c * akq;
      }
      const vkp = V[k][ip];
      const vkq = V[k][iq];
      V[k][ip] = c * vkp - s * vkq;
      V[k][iq] = s * vkp + c * vkq;
    }
    C[ip][ip] = c * c * app - 2 * c * s * apq + s * s * aqq;
    C[iq][iq] = s * s * app + 2 * c * s * apq + c * c * aqq;
    C[ip][iq] = C[iq][ip] = 0;
  }

  const pairs = Array.from({length: p}, (_, j) => ({
    eig: Math.max(0, C[j][j]),
    vec: V.map((row) => row[j]),
  })).sort((a, b) => b.eig - a.eig);

  const totalVar = pairs.reduce((a, x) => a + x.eig, 0) || 1;
  const kKeep = Math.max(1, Math.min(p, nComponents));
  let cum = 0;
  const explainedVariancePct: number[] = [];
  const cumulativePct: number[] = [];
  pairs.slice(0, kKeep).forEach((pair) => {
    const pct = (pair.eig / totalVar) * 100;
    cum += pct;
    explainedVariancePct.push(new Decimal(pct).toDecimalPlaces(2).toNumber());
    cumulativePct.push(new Decimal(cum).toDecimalPlaces(2).toNumber());
  });

  const projected = Z.map((row) =>
    pairs.slice(0, kKeep).map((pc) =>
      new Decimal(row.reduce((acc, v, j) => acc + v * pc.vec[j], 0)).toDecimalPlaces(4).toNumber()
    )
  );

  return {
    eigenvalues: pairs.slice(0, kKeep).map((x) => new Decimal(x.eig).toDecimalPlaces(4).toNumber()),
    explainedVariancePct,
    cumulativePct,
    loadings: pairs.slice(0, kKeep).map((pc, idx) => ({
      component: `PC${idx + 1}`,
      weights: featureNames.map((fn, j) => ({feature: fn, weight: new Decimal(pc.vec[j]).toDecimalPlaces(4).toNumber()})),
    })),
    projected,
  };
}

export function extractAndRenderPrompt(template: string, values: Record<string, string>) {
  const vars = Array.from(new Set(Array.from(template.matchAll(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g)).map((m) => m[1])));
  const rendered = template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_all, k: string) =>
    values[k] !== undefined && values[k] !== '' ? values[k] : `[${k}]`
  );
  return {vars, rendered};
}
