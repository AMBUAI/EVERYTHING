import React, {useMemo, useState} from 'react';
import {Plus, Trash2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {formatNumber, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcFactorialStrict,
  calcLogarithms,
  calcPowerRoot,
  calcStatsSummary,
  calcWeightedAverage,
  combinePolynomials,
  evalPolynomialExpr,
  findAllFactors,
  formatPolynomialExpr,
  generatePrimesRange,
  generateRandomNumbers,
  intToRomanStrict,
  parsePolynomialExpr,
  romanToIntStrict,
  solveAlgebraicEquation,
  solveGaussianSystem,
  solveProportion,
  solveTriangleGeneral,
} from './mathEngines';

// 046 Proportion Calculator
export const ProportionCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<'direct' | 'inverse'>('direct');
  const [solveFor, setSolveFor] = useState<'a' | 'b' | 'c' | 'd'>('d');
  const [a, setA] = useState('3');
  const [b, setB] = useState('4');
  const [c, setC] = useState('9');
  const [d, setD] = useState('12');

  const res = useMemo(
    () => solveProportion({mode, a, b, c, d, solveFor}),
    [mode, a, b, c, d, solveFor]
  );

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Solves Direct (A/B = C/D) and Inverse (A·B = C·D) proportions for whichever unknown variable you select."
      copyText={res.ok ? `${solveFor.toUpperCase()} = ${formatNumber(res.data.value, 8)}` : undefined}
      onReset={() => {
        setMode('direct'); setSolveFor('d');
        setA('3'); setB('4'); setC('9'); setD('12');
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setMode('direct')} className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-xs font-semibold ${mode === 'direct' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>
            Direct Proportion (A/B = C/D)
          </button>
          <button type="button" onClick={() => setMode('inverse')} className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-xs font-semibold ${mode === 'inverse' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>
            Inverse Proportion (A·B = C·D)
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          {([
            ['a', 'A', a, setA],
            ['b', 'B', b, setB],
            ['c', 'C', c, setC],
            ['d', 'D', d, setD],
          ] as const).map(([key, label, val, setter]) => (
            <div key={key} className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="font-semibold">{label}</label>
                <button
                  type="button"
                  onClick={() => setSolveFor(key)}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono ${
                    solveFor === key ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                  }`}
                >
                  {solveFor === key ? 'Solving' : 'Solve'}
                </button>
              </div>
              <input
                type="number"
                step="any"
                disabled={solveFor === key}
                value={solveFor === key && res.ok ? formatNumber(res.data.value, 6) : val}
                onChange={(e) => setter(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono disabled:bg-blue-50/50 dark:disabled:bg-blue-950/30 disabled:font-bold"
              />
            </div>
          ))}
        </div>

        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            {res.error}
          </div>
        ) : (
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs space-y-1.5">
            <div className="text-base font-bold text-blue-600 dark:text-blue-400">
              {solveFor.toUpperCase()} = {formatNumber(res.data.value, 8)}
            </div>
            {res.data.steps.map((s, i) => (
              <div key={i} className="text-slate-600 dark:text-slate-400">{s}</div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 048 Weighted Average Calculator
export const WeightedAverageCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState([
    {value: '92', weight: '3'},
    {value: '85', weight: '4'},
    {value: '78', weight: '2'},
  ]);

  const res = useMemo(() => calcWeightedAverage(rows), [rows]);

  const updateRow = (idx: number, field: 'value' | 'weight', val: string) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? {...r, [field]: val} : r)));
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Weighted Mean = Σ(valueᵢ × weightᵢ) ÷ Σ(weightᵢ). Ideal for course grades, GPA credits, and weighted financial metrics."
      copyText={res.ok ? `Weighted Average = ${formatNumber(res.data.weightedMean, 6)} (Total Weight: ${res.data.totalWeight})` : undefined}
      onReset={() => setRows([{value: '92', weight: '3'}, {value: '85', weight: '4'}, {value: '78', weight: '2'}])}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="space-y-2">
          <div className="grid grid-cols-[1fr_1fr_auto] gap-2 text-xs font-semibold text-slate-500 px-1">
            <span>Value (xᵢ)</span>
            <span>Weight (wᵢ ≥ 0)</span>
            <span />
          </div>
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2">
              <input
                type="number"
                step="any"
                value={r.value}
                onChange={(e) => updateRow(i, 'value', e.target.value)}
                className="min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
              />
              <input
                type="number"
                step="any"
                min={0}
                value={r.weight}
                onChange={(e) => updateRow(i, 'weight', e.target.value)}
                className="min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
              />
              <button
                type="button"
                disabled={rows.length <= 1}
                onClick={() => setRows((prev) => prev.filter((_, idx) => idx !== i))}
                aria-label="Remove row"
                className="min-h-[44px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 disabled:opacity-30"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setRows((prev) => [...prev, {value: '0', weight: '1'}])}
          className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Add Item
        </button>

        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            {res.error}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs">
            <div className="p-3 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30">
              <div className="text-slate-500">Weighted Average</div>
              <div className="text-xl font-bold tabular-nums mt-0.5">{formatNumber(res.data.weightedMean, 6)}</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Total Weight (Σwᵢ)</div>
              <div className="text-lg font-bold tabular-nums mt-0.5">{formatNumber(res.data.totalWeight, 6)}</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Weighted Sum (Σxᵢwᵢ)</div>
              <div className="text-lg font-bold tabular-nums mt-0.5">{formatNumber(res.data.weightedSum, 6)}</div>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 049 Standard Deviation Calculator
export const StdDevCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState('10, 12, 23, 23, 16, 23, 21, 16');
  const res = useMemo(() => calcStatsSummary(raw), [raw]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Computes Population Standard Deviation σ = √(Σ(x−μ)² / N) and Sample Standard Deviation s = √(Σ(x−x̄)² / (n−1)) along with both variances."
      copyText={
        res.ok
          ? `Mean=${formatNumber(res.data.mean, 6)}, Pop SD=${formatNumber(res.data.popStdDev, 6)}${res.data.sampleStdDev !== null ? `, Sample SD=${formatNumber(res.data.sampleStdDev, 6)}` : ''}`
          : undefined
      }
      onReset={() => setRaw('10, 12, 23, 23, 16, 23, 21, 16')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <textarea
          rows={3}
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          placeholder="Enter numbers separated by commas, spaces, or newlines"
          className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
        />
        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            {res.error}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono text-xs">
            {[
              ['Population SD (σ)', formatNumber(res.data.popStdDev, 8)],
              ['Sample SD (s)', res.data.sampleStdDev !== null ? formatNumber(res.data.sampleStdDev, 8) : 'Need ≥ 2 values'],
              ['Mean (μ / x̄)', formatNumber(res.data.mean, 8)],
              ['Pop. Variance (σ²)', formatNumber(res.data.popVariance, 8)],
              ['Sample Variance (s²)', res.data.sampleVariance !== null ? formatNumber(res.data.sampleVariance, 8) : 'Need ≥ 2 values'],
              ['Count (N)', String(res.data.count)],
            ].map(([l, v]) => (
              <div key={l} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">{l}</div>
                <div className="font-bold text-base tabular-nums mt-0.5">{v}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 050 Random Number Generator
export const RandomNumberGen: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [minStr, setMinStr] = useState('1');
  const [maxStr, setMaxStr] = useState('100');
  const [countStr, setCountStr] = useState('10');
  const [mode, setMode] = useState<'integer' | 'decimal'>('integer');
  const [decimals, setDecimals] = useState(4);
  const [seed, setSeed] = useState('');
  const [nonce, setNonce] = useState(0);

  const res = useMemo(
    () =>
      generateRandomNumbers({
        min: Number(minStr),
        max: Number(maxStr),
        count: Number(countStr),
        mode,
        decimals,
        seed,
      }),
    [minStr, maxStr, countStr, mode, decimals, seed, nonce]
  );

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Generates cryptographically uniform numbers (via Web Crypto API) or repeatable pseudo-random sequences when a custom text/number seed is supplied."
      copyText={res.ok ? res.data.values.join(', ') : undefined}
      onReset={() => {
        setMinStr('1'); setMaxStr('100'); setCountStr('10');
        setMode('integer'); setDecimals(4); setSeed(''); setNonce((n) => n + 1);
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setMode('integer')} className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold ${mode === 'integer' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Integers</button>
          <button type="button" onClick={() => setMode('decimal')} className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold ${mode === 'decimal' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Decimals</button>
          <button type="button" onClick={() => setNonce((n) => n + 1)} className="min-h-[44px] px-4 rounded-lg bg-blue-600 text-white text-xs font-semibold ml-auto">Generate New Batch</button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div><label className="block mb-1">Minimum</label><input type="number" step="any" value={minStr} onChange={(e) => setMinStr(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="block mb-1">Maximum</label><input type="number" step="any" value={maxStr} onChange={(e) => setMaxStr(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="block mb-1">Count (1–1000)</label><input type="number" min={1} max={1000} value={countStr} onChange={(e) => setCountStr(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div>
            <label className="block mb-1">{mode === 'decimal' ? 'Decimals (1–8)' : 'Optional Seed'}</label>
            {mode === 'decimal' ? (
              <input type="number" min={1} max={8} value={decimals} onChange={(e) => setDecimals(Number(e.target.value))} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            ) : (
              <input type="text" value={seed} onChange={(e) => setSeed(e.target.value)} placeholder="Leave blank for random" className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            )}
          </div>
        </div>

        {mode === 'decimal' && (
          <div>
            <label className="block text-xs mb-1">Optional Seed (leave blank for crypto-random)</label>
            <input type="text" value={seed} onChange={(e) => setSeed(e.target.value)} placeholder="e.g. experiment-42" className="w-full sm:w-64 min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
          </div>
        )}

        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">{res.error}</div>
        ) : (
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-sm">
            <div className="text-[11px] text-slate-500 mb-2">
              {res.data.seeded ? `Seeded output ("${seed.trim()}")` : 'Cryptographic random batch'} · {res.data.values.length} items
            </div>
            <div className="flex flex-wrap gap-2">
              {res.data.values.map((v, idx) => (
                <span key={idx} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-bold">
                  {v}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 052 Prime Number Generator
export const PrimeGeneratorCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [startStr, setStartStr] = useState('1');
  const [endStr, setEndStr] = useState('200');
  const res = useMemo(() => generatePrimesRange(Number(startStr), Number(endStr)), [startStr, endStr]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Generates every prime number in [start, end] using a segmented Sieve of Eratosthenes."
      copyText={res.ok ? res.data.primes.join(', ') : undefined}
      onReset={() => { setStartStr('1'); setEndStr('200'); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div><label className="block mb-1">Start Integer</label><input type="number" value={startStr} onChange={(e) => setStartStr(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="block mb-1">End Integer (max 2,000,000)</label><input type="number" value={endStr} onChange={(e) => setEndStr(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">{res.error}</div>
        ) : (
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs space-y-2">
            <div>Found <strong>{res.data.count}</strong> primes in [{startStr}, {endStr}]</div>
            <div className="max-h-64 overflow-y-auto leading-relaxed">
              {res.data.primes.length ? res.data.primes.slice(0, 2000).join(', ') + (res.data.count > 2000 ? ' ...' : '') : 'No primes in range.'}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 053 Factor Calculator
export const FactorCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [input, setInput] = useState('144');
  const res = useMemo(() => findAllFactors(input), [input]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Lists every positive integer divisor, divisor count, paired factor products, and unit/prime/composite status."
      copyText={res.ok ? res.data.factors.join(', ') : undefined}
      onReset={() => setInput('144')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="number" min={1} max={10000000} value={input} onChange={(e) => setInput(e.target.value)} className="w-full sm:w-64 min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">{res.error}</div>
        ) : (
          <div className="space-y-3 font-mono text-xs">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              Classification: <strong>{res.data.classification}</strong> · Total Divisors: <strong>{res.data.factors.length}</strong>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              All Factors: <strong>{res.data.factors.join(', ')}</strong>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {res.data.pairs.map(([p, q]) => (
                <div key={`${p}-${q}`} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 text-center">
                  {p} × {q} = {res.data.n}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 055 Factorial Calculator
export const FactorialCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [nStr, setNStr] = useState('25');
  const res = useMemo(() => calcFactorialStrict(nStr), [nStr]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Computes exact arbitrary-precision n! using JavaScript BigInt (0! = 1 through 2000!)."
      copyText={res.ok ? res.data.exact : undefined}
      onReset={() => setNStr('25')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="number" min={0} max={2000} value={nStr} onChange={(e) => setNStr(e.target.value)} className="w-full sm:w-56 min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">{res.error}</div>
        ) : (
          <div className="space-y-3 font-mono text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Digit Length</div>
                <div className="text-lg font-bold">{res.data.digits.toLocaleString()} digits</div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Scientific Summary</div>
                <div className="text-lg font-bold">{res.data.approxSci}</div>
              </div>
            </div>
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 max-h-56 overflow-y-auto break-all text-sm">
              {res.data.n}! = <strong>{res.data.exact}</strong>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 056 Power and Root Calculator
export const PowerRootCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [xStr, setXStr] = useState('27');
  const [yStr, setYStr] = useState('4');
  const [nStr, setNStr] = useState('3');
  const res = useMemo(() => calcPowerRoot(xStr, yStr, nStr), [xStr, yStr, nStr]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Calculates x^y, √x, ∛x, and the n-th root ⁿ√x. Real odd roots of negative bases are evaluated cleanly; real even roots of negative bases report a domain notice."
      copyText={res.ok ? `${xStr}^${yStr} = ${formatNumber(res.data.power, 8)}` : undefined}
      onReset={() => { setXStr('27'); setYStr('4'); setNStr('3'); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div><label className="block mb-1">Base / Radicand (x)</label><input type="number" step="any" value={xStr} onChange={(e) => setXStr(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="block mb-1">Power Exponent (y)</label><input type="number" step="any" value={yStr} onChange={(e) => setYStr(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="block mb-1">Root Index (n)</label><input type="number" step="any" value={nStr} onChange={(e) => setNStr(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">{res.error}</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono text-xs">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">x^y</div><div className="font-bold text-base mt-0.5">{formatNumber(res.data.power, 8)}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Square Root √x</div><div className="font-bold text-base mt-0.5">{res.data.sqrtX !== null ? formatNumber(res.data.sqrtX, 8) : <span className="text-rose-600 text-xs font-sans">{res.data.sqrtError}</span>}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Cube Root ∛x</div><div className="font-bold text-base mt-0.5">{formatNumber(res.data.cbrtX, 8)}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">{nStr}-th Root</div><div className="font-bold text-base mt-0.5">{res.data.nthRoot !== null ? formatNumber(res.data.nthRoot, 8) : <span className="text-rose-600 text-xs font-sans">{res.data.nthRootError}</span>}</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 057 Logarithm Calculator
export const LogarithmCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [xStr, setXStr] = useState('1024');
  const [baseStr, setBaseStr] = useState('2');
  const res = useMemo(() => calcLogarithms(xStr, baseStr), [xStr, baseStr]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Calculates common log₁₀(x), natural logarithm ln(x), binary logarithm log₂(x), and arbitrary log_b(x) = ln(x) / ln(b) with strict domain validation (x > 0, b > 0, b ≠ 1)."
      copyText={res.ok ? `log10(${xStr})=${formatNumber(res.data.log10, 6)}, ln=${formatNumber(res.data.ln, 6)}, log2=${formatNumber(res.data.log2, 6)}` : undefined}
      onReset={() => { setXStr('1024'); setBaseStr('2'); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div><label className="block mb-1">Argument x (&gt; 0)</label><input type="number" step="any" value={xStr} onChange={(e) => setXStr(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="block mb-1">Custom Base b (b &gt; 0, b ≠ 1)</label><input type="number" step="any" value={baseStr} onChange={(e) => setBaseStr(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">{res.error}</div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">log₁₀(x)</div><div className="font-bold text-base">{formatNumber(res.data.log10, 8)}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">ln(x)</div><div className="font-bold text-base">{formatNumber(res.data.ln, 8)}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">log₂(x)</div><div className="font-bold text-base">{formatNumber(res.data.log2, 8)}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">log_{baseStr}(x)</div><div className="font-bold text-base">{res.data.logBase !== null ? formatNumber(res.data.logBase, 8) : <span className="text-rose-600 text-xs font-sans">{res.data.customBaseError}</span>}</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 060 Roman Numeral Converter
export const RomanNumeralCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dir, setDir] = useState<'intToRoman' | 'romanToInt'>('intToRoman');
  const [intInput, setIntInput] = useState('1994');
  const [romanInput, setRomanInput] = useState('MCMXCIV');

  const resInt = useMemo(() => intToRomanStrict(intInput), [intInput]);
  const resRoman = useMemo(() => romanToIntStrict(romanInput), [romanInput]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Enforces strict canonical Roman numerals (1–3999) and rejects invalid subtractive/repetitive sequences such as IIII, VV, IC, or VX."
      copyText={dir === 'intToRoman' ? (resInt.ok ? resInt.data : undefined) : (resRoman.ok ? String(resRoman.data) : undefined)}
      onReset={() => { setIntInput('1994'); setRomanInput('MCMXCIV'); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex gap-2">
          <button type="button" onClick={() => setDir('intToRoman')} className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold ${dir === 'intToRoman' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Integer → Roman</button>
          <button type="button" onClick={() => setDir('romanToInt')} className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold ${dir === 'romanToInt' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Roman → Integer</button>
        </div>

        {dir === 'intToRoman' ? (
          <div className="space-y-3">
            <input type="number" min={1} max={3999} value={intInput} onChange={(e) => setIntInput(e.target.value)} className="w-full sm:w-64 min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            {resInt.ok ? (
              <div className="p-4 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30 font-mono text-2xl font-bold">{resInt.data}</div>
            ) : (
              <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">{resInt.error}</div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <input type="text" value={romanInput} onChange={(e) => setRomanInput(e.target.value.toUpperCase())} placeholder="e.g. MCMXCIV" className="w-full sm:w-64 min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono uppercase" />
            {resRoman.ok ? (
              <div className="p-4 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30 font-mono text-2xl font-bold">{resRoman.data}</div>
            ) : (
              <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">{resRoman.error}</div>
            )}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 061 Algebraic Equation Solver
export const AlgebraSolver: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [eq, setEq] = useState('3x - 7 = 2x + 5');
  const res = useMemo(() => solveAlgebraicEquation(eq), [eq]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Parses expanded single-variable linear and quadratic equations in x (e.g. 2x^2 - 5x + 2 = 0 or 5x - 3 = 2x + 9) and shows step-by-step isolation."
      copyText={res.ok ? res.data.solutionSummary : undefined}
      onReset={() => setEq('3x - 7 = 2x + 5')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-2 text-xs">
          {['3x - 7 = 2x + 5', 'x^2 - 5x + 6 = 0', '2x^2 + 4x + 5 = 0', '4x + 1 = 4x + 9'].map((ex) => (
            <button key={ex} type="button" onClick={() => setEq(ex)} className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono">{ex}</button>
          ))}
        </div>
        <input type="text" value={eq} onChange={(e) => setEq(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base" />
        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">{res.error}</div>
        ) : (
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs space-y-1.5">
            <div className="text-base font-bold text-blue-600 dark:text-blue-400">{res.data.solutionSummary}</div>
            {res.data.steps.map((s, i) => <div key={i}>{i + 1}. {s}</div>)}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 064 Simultaneous Equations (2x2 & 3x3 Gaussian Elimination)
export const SimultaneousSolver: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dim, setDim] = useState<2 | 3>(3);
  const [mat, setMat] = useState<number[][]>([
    [1, 1, 1, 6],
    [0, 2, 5, -4],
    [2, 5, -1, 27],
  ]);

  const setCell = (r: number, c: number, val: number) => {
    setMat((prev) => prev.map((row, ri) => row.map((v, ci) => (ri === r && ci === c ? val : v))));
  };

  const activeMat = useMemo(
    () => (dim === 2 ? mat.slice(0, 2).map((r) => [r[0], r[1], r[3]]) : mat),
    [mat, dim]
  );
  const res = useMemo(() => solveGaussianSystem(activeMat), [activeMat]);
  const vars = dim === 2 ? ['x', 'y'] : ['x', 'y', 'z'];

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Solves 2×2 and 3×3 systems using Gauss-Jordan elimination with partial pivoting, recording elementary row operations."
      copyText={res.ok && res.data.solution ? res.data.solution.map((v, i) => `${vars[i]}=${formatNumber(v, 6)}`).join(', ') : undefined}
      onReset={() => setMat([[1, 1, 1, 6], [0, 2, 5, -4], [2, 5, -1, 27]])}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex gap-2">
          <button type="button" onClick={() => setDim(2)} className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold ${dim === 2 ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>2×2 System</button>
          <button type="button" onClick={() => setDim(3)} className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold ${dim === 3 ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>3×3 System</button>
        </div>

        <div className="space-y-2 font-mono text-xs">
          {Array.from({length: dim}).map((_, r) => (
            <div key={r} className="flex flex-wrap items-center gap-2">
              {Array.from({length: dim}).map((__, c) => (
                <React.Fragment key={c}>
                  <input
                    type="number"
                    step="any"
                    value={dim === 2 ? activeMat[r][c] : mat[r][c]}
                    onChange={(e) => setCell(r, c, Number(e.target.value))}
                    className="w-20 min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-center"
                  />
                  <span>{vars[c]}{c < dim - 1 ? ' +' : ' ='}</span>
                </React.Fragment>
              ))}
              <input
                type="number"
                step="any"
                value={mat[r][3]}
                onChange={(e) => setCell(r, 3, Number(e.target.value))}
                className="w-20 min-h-[44px] px-2 rounded border border-blue-300 dark:border-blue-800 bg-white dark:bg-slate-950 text-center font-bold"
              />
            </div>
          ))}
        </div>

        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 text-xs text-rose-700">{res.error}</div>
        ) : (
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs space-y-2">
            <div className="text-base font-bold text-blue-600 dark:text-blue-400">
              {res.data.status === 'unique' && res.data.solution
                ? res.data.solution.map((v, i) => `${vars[i]} = ${formatNumber(v, 6)}`).join(' · ')
                : res.data.status === 'inconsistent'
                  ? 'Inconsistent System (no solution)'
                  : 'Dependent System (infinitely many solutions)'}
            </div>
            <div className="text-slate-500 space-y-0.5 max-h-40 overflow-y-auto">
              {res.data.steps.map((s, i) => <div key={i}>{s}</div>)}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 065 Polynomial Calculator
export const PolynomialCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [pStr, setPStr] = useState('2x^2 + 3x - 5');
  const [qStr, setQStr] = useState('x - 2');
  const [op, setOp] = useState<'add' | 'sub' | 'mul'>('mul');
  const [xVal, setXVal] = useState('4');

  const pRes = useMemo(() => parsePolynomialExpr(pStr), [pStr]);
  const qRes = useMemo(() => parsePolynomialExpr(qStr), [qStr]);

  const combined = useMemo(() => {
    if (!pRes.ok || !qRes.ok) return null;
    return combinePolynomials(pRes.data, qRes.data, op);
  }, [pRes, qRes, op]);

  const x = Number(xVal);
  const xOk = xVal.trim() !== '' && Number.isFinite(x);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Parses polynomials in x (e.g. 2x^3 - 4x + 1), evaluates P(x) and Q(x) at any point, and performs exact addition, subtraction, and multiplication."
      copyText={combined ? formatPolynomialExpr(combined) : undefined}
      onReset={() => { setPStr('2x^2 + 3x - 5'); setQStr('x - 2'); setOp('mul'); setXVal('4'); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div><label className="block mb-1">P(x)</label><input type="text" value={pStr} onChange={(e) => setPStr(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="block mb-1">Q(x)</label><input type="text" value={qStr} onChange={(e) => setQStr(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="block mb-1">Evaluate at x =</label><input type="number" step="any" value={xVal} onChange={(e) => setXVal(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        <div className="flex gap-2">
          {([['add', 'P(x) + Q(x)'], ['sub', 'P(x) − Q(x)'], ['mul', 'P(x) × Q(x)']] as const).map(([k, lbl]) => (
            <button key={k} type="button" onClick={() => setOp(k)} className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold ${op === k ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>{lbl}</button>
          ))}
        </div>
        {!pRes.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 text-xs text-rose-700">P(x): {pRes.error}</div>
        ) : !qRes.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 text-xs text-rose-700">Q(x): {qRes.error}</div>
        ) : combined ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-xs">
            <div className="p-3 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30 sm:col-span-2">
              <div className="text-slate-500">Simplified Result R(x)</div>
              <div className="text-base font-bold mt-0.5">{formatPolynomialExpr(combined)}</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">P({xVal}) = <strong>{xOk ? formatNumber(evalPolynomialExpr(pRes.data, x), 6) : '—'}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">R({xVal}) = <strong>{xOk ? formatNumber(evalPolynomialExpr(combined, x), 6) : '—'}</strong></div>
          </div>
        ) : null}
      </div>
    </ToolShell>
  );
};

// 067 3D Geometry Calculator
export const Geometry3DCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [solid, setSolid] = useState<'cube' | 'cuboid' | 'sphere' | 'hemisphere' | 'cylinder' | 'cone' | 'pyramid'>('cylinder');
  const [a, setA] = useState(4);
  const [b, setB] = useState(10);
  const [c, setC] = useState(5);

  let vol = NaN, sa = NaN, lateral = NaN, err = '';
  if (a <= 0 || !Number.isFinite(a)) err = 'Primary dimension must be positive (> 0).';
  else if (solid === 'cube') {
    vol = a ** 3; sa = 6 * a * a; lateral = 4 * a * a;
  } else if (solid === 'cuboid') {
    if (b <= 0 || c <= 0) err = 'Width and height must be > 0.';
    else { vol = a * b * c; sa = 2 * (a * b + b * c + a * c); lateral = 2 * c * (a + b); }
  } else if (solid === 'sphere') {
    vol = (4 / 3) * Math.PI * a ** 3; sa = 4 * Math.PI * a * a; lateral = sa;
  } else if (solid === 'hemisphere') {
    vol = (2 / 3) * Math.PI * a ** 3; sa = 3 * Math.PI * a * a; lateral = 2 * Math.PI * a * a;
  } else if (solid === 'cylinder') {
    if (b <= 0) err = 'Height must be > 0.';
    else { vol = Math.PI * a * a * b; sa = 2 * Math.PI * a * (a + b); lateral = 2 * Math.PI * a * b; }
  } else if (solid === 'cone') {
    if (b <= 0) err = 'Height must be > 0.';
    else { const slant = Math.hypot(a, b); vol = (Math.PI * a * a * b) / 3; lateral = Math.PI * a * slant; sa = lateral + Math.PI * a * a; }
  } else {
    if (b <= 0) err = 'Height must be > 0.';
    else { const slant = Math.hypot(a / 2, b); vol = (a * a * b) / 3; lateral = 2 * a * slant; sa = a * a + lateral; }
  }

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Calculates volume, total surface area, and lateral/curved surface area for 3D solids."
      copyText={!err ? `${solid}: Volume=${formatNumber(vol, 6)}, Surface Area=${formatNumber(sa, 6)}` : undefined}
      onReset={() => { setSolid('cylinder'); setA(4); setB(10); setC(5); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          {(['cube', 'cuboid', 'sphere', 'hemisphere', 'cylinder', 'cone', 'pyramid'] as const).map((s) => (
            <button key={s} type="button" onClick={() => setSolid(s)} className={`min-h-[44px] px-3 rounded-lg text-xs font-medium capitalize ${solid === s ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>
              {s === 'pyramid' ? 'Square Pyramid' : s}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div><label className="block mb-1">{solid === 'sphere' || solid === 'hemisphere' || solid === 'cylinder' || solid === 'cone' ? 'Radius r' : solid === 'pyramid' ? 'Base Edge a' : solid === 'cube' ? 'Edge a' : 'Length'}</label><input type="number" step="any" value={a} onChange={(e) => setA(Number(e.target.value))} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          {solid !== 'cube' && solid !== 'sphere' && solid !== 'hemisphere' && (
            <div><label className="block mb-1">{solid === 'cuboid' ? 'Width' : 'Height h'}</label><input type="number" step="any" value={b} onChange={(e) => setB(Number(e.target.value))} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          )}
          {solid === 'cuboid' && (
            <div><label className="block mb-1">Height</label><input type="number" step="any" value={c} onChange={(e) => setC(Number(e.target.value))} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          )}
        </div>
        {err ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 text-xs text-rose-700">{err}</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Volume</div><div className="font-bold text-base">{formatNumber(vol, 6)}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Total Surface Area</div><div className="font-bold text-base">{formatNumber(sa, 6)}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Lateral / Curved SA</div><div className="font-bold text-base">{formatNumber(lateral, 6)}</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 068 Triangle Solver
export const TriangleSolverCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [caseType, setCaseType] = useState<'SSS' | 'SAS' | 'ASA' | 'AAS' | 'SSA'>('SSS');
  const [angleUnit, setAngleUnit] = useState<'deg' | 'rad'>('deg');
  const [v1, setV1] = useState('5');
  const [v2, setV2] = useState('6');
  const [v3, setV3] = useState('7');

  const res = useMemo(
    () => solveTriangleGeneral({caseType, v1: Number(v1), v2: Number(v2), v3: Number(v3), angleUnit}),
    [caseType, v1, v2, v3, angleUnit]
  );

  const labels: Record<typeof caseType, [string, string, string]> = {
    SSS: ['Side a', 'Side b', 'Side c'],
    SAS: ['Side a', 'Included Angle C', 'Side b'],
    ASA: ['Angle A', 'Included Side c', 'Angle B'],
    AAS: ['Angle A', 'Angle B', 'Opposite Side a'],
    SSA: ['Side a (opp A)', 'Side b', 'Angle A'],
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Solves SSS, SAS, ASA, AAS, and SSA (including ambiguous 2-triangle cases) using the Laws of Sines and Cosines."
      copyText={res.ok && res.data.solutions[0] ? `a=${formatNumber(res.data.solutions[0].a, 4)}, b=${formatNumber(res.data.solutions[0].b, 4)}, c=${formatNumber(res.data.solutions[0].c, 4)}, Area=${formatNumber(res.data.solutions[0].area, 4)}` : undefined}
      onReset={() => { setCaseType('SSS'); setAngleUnit('deg'); setV1('5'); setV2('6'); setV3('7'); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(['SSS', 'SAS', 'ASA', 'AAS', 'SSA'] as const).map((t) => (
              <button key={t} type="button" onClick={() => setCaseType(t)} className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold ${caseType === t ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>{t}</button>
            ))}
          </div>
          <div className="flex gap-1.5">
            <button type="button" onClick={() => setAngleUnit('deg')} className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold ${angleUnit === 'deg' ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>DEG</button>
            <button type="button" onClick={() => setAngleUnit('rad')} className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold ${angleUnit === 'rad' ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>RAD</button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div><label className="block mb-1">{labels[caseType][0]}</label><input type="number" step="any" value={v1} onChange={(e) => setV1(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="block mb-1">{labels[caseType][1]}</label><input type="number" step="any" value={v2} onChange={(e) => setV2(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="block mb-1">{labels[caseType][2]}</label><input type="number" step="any" value={v3} onChange={(e) => setV3(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 text-xs text-rose-700">{res.error}</div>
        ) : (
          <div className="space-y-3">
            <div className="text-xs text-slate-500">{res.data.note}</div>
            {res.data.solutions.map((s, idx) => (
              <div key={idx} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>Sides (a, b, c): <strong>{formatNumber(s.a, 4)}, {formatNumber(s.b, 4)}, {formatNumber(s.c, 4)}</strong></div>
                <div>Angles (°): <strong>{s.A.toFixed(2)}°, {s.B.toFixed(2)}°, {s.C.toFixed(2)}°</strong></div>
                <div>Area / Perim: <strong>{formatNumber(s.area, 4)} / {formatNumber(s.perimeter, 4)}</strong></div>
                <div>Class: <strong>{s.type}</strong></div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 069 Circle Calculator
export const CircleCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [known, setKnown] = useState<'r' | 'd' | 'c' | 'a'>('r');
  const [valStr, setValStr] = useState('5');
  const [angleDeg, setAngleDeg] = useState('90');

  const n = Number(valStr);
  const valid = valStr.trim() !== '' && Number.isFinite(n) && n >= 0;
  const r = !valid
    ? NaN
    : known === 'r'
      ? n
      : known === 'd'
        ? n / 2
        : known === 'c'
          ? n / (2 * Math.PI)
          : Math.sqrt(n / Math.PI);
  const theta = Number(angleDeg) || 0;
  const arc = valid ? (theta / 360) * (2 * Math.PI * r) : NaN;
  const sector = valid ? (theta / 360) * (Math.PI * r * r) : NaN;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Enter any single metric (radius, diameter, circumference, or area) to solve all others plus sector area and arc length."
      copyText={valid ? `r=${formatNumber(r, 5)}, d=${formatNumber(2 * r, 5)}, C=${formatNumber(2 * Math.PI * r, 5)}, A=${formatNumber(Math.PI * r * r, 5)}` : undefined}
      onReset={() => { setKnown('r'); setValStr('5'); setAngleDeg('90'); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block mb-1">Known Quantity</label>
            <select value={known} onChange={(e) => setKnown(e.target.value as typeof known)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm">
              <option value="r">Radius (r)</option>
              <option value="d">Diameter (d)</option>
              <option value="c">Circumference (C)</option>
              <option value="a">Area (A)</option>
            </select>
          </div>
          <div><label className="block mb-1">Value</label><input type="number" min={0} step="any" value={valStr} onChange={(e) => setValStr(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="block mb-1">Central Angle θ (°)</label><input type="number" step="any" value={angleDeg} onChange={(e) => setAngleDeg(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        {!valid ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 text-xs text-rose-700">Enter a non-negative circle metric.</div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono text-xs">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Radius (r)</div><div className="font-bold text-base">{formatNumber(r, 6)}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Diameter (d)</div><div className="font-bold text-base">{formatNumber(2 * r, 6)}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Circumference (C)</div><div className="font-bold text-base">{formatNumber(2 * Math.PI * r, 6)}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Total Area (A)</div><div className="font-bold text-base">{formatNumber(Math.PI * r * r, 6)}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Arc Length ({angleDeg}°)</div><div className="font-bold text-base">{formatNumber(arc, 6)}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Sector Area ({angleDeg}°)</div><div className="font-bold text-base">{formatNumber(sector, 6)}</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 070 Pythagorean Theorem Calculator
export const PythagoreanCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [solveFor, setSolveFor] = useState<'c' | 'a' | 'b'>('c');
  const [aStr, setAStr] = useState('3');
  const [bStr, setBStr] = useState('4');
  const [cStr, setCStr] = useState('5');

  const a = Number(aStr), b = Number(bStr), c = Number(cStr);
  let solved = NaN, err = '', step = '';
  if (solveFor === 'c') {
    if (a <= 0 || b <= 0 || !Number.isFinite(a) || !Number.isFinite(b)) err = 'Legs a and b must be positive (> 0).';
    else { solved = Math.hypot(a, b); step = `c = √(${a}² + ${b}²) = √(${a * a + b * b}) = ${formatNumber(solved, 8)}`; }
  } else if (solveFor === 'a') {
    if (b <= 0 || c <= 0 || !Number.isFinite(b) || !Number.isFinite(c)) err = 'Leg b and hypotenuse c must be > 0.';
    else if (c <= b) err = 'Hypotenuse c must be strictly greater than leg b.';
    else { solved = Math.sqrt(c * c - b * b); step = `a = √(${c}² − ${b}²) = √(${c * c - b * b}) = ${formatNumber(solved, 8)}`; }
  } else {
    if (a <= 0 || c <= 0 || !Number.isFinite(a) || !Number.isFinite(c)) err = 'Leg a and hypotenuse c must be > 0.';
    else if (c <= a) err = 'Hypotenuse c must be strictly greater than leg a.';
    else { solved = Math.sqrt(c * c - a * a); step = `b = √(${c}² − ${a}²) = √(${c * c - a * a}) = ${formatNumber(solved, 8)}`; }
  }

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Solves a² + b² = c² for either the hypotenuse c or a missing right-triangle leg."
      copyText={!err ? step : undefined}
      onReset={() => { setSolveFor('c'); setAStr('3'); setBStr('4'); setCStr('5'); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          {([['c', 'Solve Hypotenuse c'], ['a', 'Solve Leg a'], ['b', 'Solve Leg b']] as const).map(([k, lbl]) => (
            <button key={k} type="button" onClick={() => setSolveFor(k)} className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold ${solveFor === k ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>{lbl}</button>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div><label className="block mb-1">Leg a</label><input type="number" step="any" disabled={solveFor === 'a'} value={solveFor === 'a' && !err ? formatNumber(solved, 6) : aStr} onChange={(e) => setAStr(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="block mb-1">Leg b</label><input type="number" step="any" disabled={solveFor === 'b'} value={solveFor === 'b' && !err ? formatNumber(solved, 6) : bStr} onChange={(e) => setBStr(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="block mb-1">Hypotenuse c</label><input type="number" step="any" disabled={solveFor === 'c'} value={solveFor === 'c' && !err ? formatNumber(solved, 6) : cStr} onChange={(e) => setCStr(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        {err ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 text-xs text-rose-700">{err}</div>
        ) : (
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-sm font-bold">{step}</div>
        )}
      </div>
    </ToolShell>
  );
};

// 071 Distance Calculator (2D / 3D)
export const DistanceCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [is3D, setIs3D] = useState(false);
  const [x1, setX1] = useState(1); const [y1, setY1] = useState(2); const [z1, setZ1] = useState(0);
  const [x2, setX2] = useState(4); const [y2, setY2] = useState(6); const [z2, setZ2] = useState(0);

  const dx = x2 - x1, dy = y2 - y1, dz = is3D ? z2 - z1 : 0;
  const dist = Math.hypot(dx, dy, dz);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Computes straight-line Euclidean distance √(Δx² + Δy²) in 2D or √(Δx² + Δy² + Δz²) in 3D space using overflow-safe Math.hypot."
      copyText={formatNumber(dist, 8)}
      onReset={() => { setIs3D(false); setX1(1); setY1(2); setZ1(0); setX2(4); setY2(6); setZ2(0); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex gap-2">
          <button type="button" onClick={() => setIs3D(false)} className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold ${!is3D ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>2D Plane (x, y)</button>
          <button type="button" onClick={() => setIs3D(true)} className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold ${is3D ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>3D Space (x, y, z)</button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="font-sans font-bold text-slate-500">Point 1</div>
            <div className={`grid gap-2 ${is3D ? 'grid-cols-3' : 'grid-cols-2'}`}>
              <input type="number" step="any" value={x1} onChange={(e) => setX1(Number(e.target.value))} placeholder="x1" className="min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" step="any" value={y1} onChange={(e) => setY1(Number(e.target.value))} placeholder="y1" className="min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              {is3D && <input type="number" step="any" value={z1} onChange={(e) => setZ1(Number(e.target.value))} placeholder="z1" className="min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />}
            </div>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="font-sans font-bold text-slate-500">Point 2</div>
            <div className={`grid gap-2 ${is3D ? 'grid-cols-3' : 'grid-cols-2'}`}>
              <input type="number" step="any" value={x2} onChange={(e) => setX2(Number(e.target.value))} placeholder="x2" className="min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" step="any" value={y2} onChange={(e) => setY2(Number(e.target.value))} placeholder="y2" className="min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              {is3D && <input type="number" step="any" value={z2} onChange={(e) => setZ2(Number(e.target.value))} placeholder="z2" className="min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />}
            </div>
          </div>
        </div>
        <div className="p-4 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30 font-mono text-sm">
          Euclidean Distance d = <strong>{formatNumber(dist, 8)}</strong>
          <div className="text-xs text-slate-500 mt-1">
            √(({dx})² + ({dy})²{is3D ? ` + (${dz})²` : ''}) = √({formatNumber(dx * dx + dy * dy + dz * dz, 6)})
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// 072 Midpoint Calculator (2D / 3D)
export const MidpointCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [is3D, setIs3D] = useState(false);
  const [x1, setX1] = useState(2); const [y1, setY1] = useState(-4); const [z1, setZ1] = useState(1);
  const [x2, setX2] = useState(8); const [y2, setY2] = useState(10); const [z2, setZ2] = useState(7);

  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, mz = (z1 + z2) / 2;
  const label = is3D ? `(${formatNumber(mx, 6)}, ${formatNumber(my, 6)}, ${formatNumber(mz, 6)})` : `(${formatNumber(mx, 6)}, ${formatNumber(my, 6)})`;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Finds the exact midpoint coordinates M = ((x₁ + x₂)/2, (y₁ + y₂)/2[, (z₁ + z₂)/2]) bisecting a line segment in 2D or 3D."
      copyText={label}
      onReset={() => { setIs3D(false); setX1(2); setY1(-4); setZ1(1); setX2(8); setY2(10); setZ2(7); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex gap-2">
          <button type="button" onClick={() => setIs3D(false)} className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold ${!is3D ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>2D Midpoint</button>
          <button type="button" onClick={() => setIs3D(true)} className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold ${is3D ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>3D Midpoint</button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="font-sans font-bold text-slate-500">Endpoint A</div>
            <div className={`grid gap-2 ${is3D ? 'grid-cols-3' : 'grid-cols-2'}`}>
              <input type="number" step="any" value={x1} onChange={(e) => setX1(Number(e.target.value))} className="min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" step="any" value={y1} onChange={(e) => setY1(Number(e.target.value))} className="min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              {is3D && <input type="number" step="any" value={z1} onChange={(e) => setZ1(Number(e.target.value))} className="min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />}
            </div>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="font-sans font-bold text-slate-500">Endpoint B</div>
            <div className={`grid gap-2 ${is3D ? 'grid-cols-3' : 'grid-cols-2'}`}>
              <input type="number" step="any" value={x2} onChange={(e) => setX2(Number(e.target.value))} className="min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" step="any" value={y2} onChange={(e) => setY2(Number(e.target.value))} className="min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              {is3D && <input type="number" step="any" value={z2} onChange={(e) => setZ2(Number(e.target.value))} className="min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />}
            </div>
          </div>
        </div>
        <div className="p-4 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30 font-mono text-base font-bold">
          Midpoint M = {label}
        </div>
      </div>
    </ToolShell>
  );
};

// 073 Slope Calculator
export const SlopeCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [x1, setX1] = useState(1); const [y1, setY1] = useState(2);
  const [x2, setX2] = useState(5); const [y2, setY2] = useState(10);

  const samePoint = x1 === x2 && y1 === y2;
  const vertical = x1 === x2 && y1 !== y2;
  const slope = !samePoint && !vertical ? (y2 - y1) / (x2 - x1) : NaN;
  const yIntercept = Number.isFinite(slope) ? y1 - slope * x1 : NaN;
  const xIntercept = Number.isFinite(slope) && Math.abs(slope) > 1e-12 ? -yIntercept / slope : NaN;
  const angleDeg = vertical ? 90 : Number.isFinite(slope) ? (Math.atan(slope) * 180) / Math.PI : NaN;

  const lineEq = samePoint
    ? 'Identical points (infinite lines pass through a single point)'
    : vertical
      ? `x = ${x1} (Vertical line)`
      : `y = ${formatNumber(slope, 5)}x ${yIntercept >= 0 ? '+' : '−'} ${formatNumber(Math.abs(yIntercept), 5)}`;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Calculates slope m = (y₂ − y₁) / (x₂ − x₁), slope-intercept form y = mx + b, intercepts, and angle of inclination with explicit handling of horizontal and vertical lines."
      copyText={lineEq}
      onReset={() => { setX1(1); setY1(2); setX2(5); setY2(10); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 font-mono text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div><label className="text-slate-500">x₁</label><input type="number" step="any" value={x1} onChange={(e) => setX1(Number(e.target.value))} className="w-full min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label className="text-slate-500">y₁</label><input type="number" step="any" value={y1} onChange={(e) => setY1(Number(e.target.value))} className="w-full min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label className="text-slate-500">x₂</label><input type="number" step="any" value={x2} onChange={(e) => setX2(Number(e.target.value))} className="w-full min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label className="text-slate-500">y₂</label><input type="number" step="any" value={y2} onChange={(e) => setY2(Number(e.target.value))} className="w-full min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Slope m</div><div className="font-bold text-base mt-0.5">{samePoint ? 'Undefined' : vertical ? 'Undefined (Vertical)' : formatNumber(slope, 6)}</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">y-intercept / x-intercept</div><div className="font-bold text-sm mt-0.5">{Number.isFinite(yIntercept) ? `${formatNumber(yIntercept, 4)} / ${Number.isFinite(xIntercept) ? formatNumber(xIntercept, 4) : 'None'}` : vertical ? `None / ${x1}` : '—'}</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Inclination Angle θ</div><div className="font-bold text-base mt-0.5">{Number.isFinite(angleDeg) ? `${angleDeg.toFixed(2)}°` : '—'}</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Line Equation</div><div className="font-bold text-sm mt-0.5">{lineEq}</div></div>
        </div>
      </div>
    </ToolShell>
  );
};
