import React, {useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {formatNumber, safeEvalMath, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  analyzeIntegerPrimality,
  calcAverageSet,
  calcGcdLcmBig,
  calcPercentageMetrics,
  convertSciNotation,
  decimalToSimplifiedFraction,
  evaluateStandardCalcExpr,
  gcdInt,
  parseSignedBigIntInBase,
} from './mathEngines';

export const StandardCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [expr, setExpr] = useState('0');
  const [error, setError] = useState('');
  const [memory, setMemory] = useState(0);
  const [tape, setTape] = useState<string[]>([]);
  const {logToolUsage} = useApp();

  const evaluate = () => {
    const res = evaluateStandardCalcExpr(expr);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    const out = formatNumber(res.data, 10);
    setError('');
    setTape((prev) => [`${expr} = ${out}`, ...prev.slice(0, 19)]);
    setExpr(out);
    logToolUsage(tool.id, tool.name, tool.category, `${expr} = ${out}`);
  };

  const press = (k: string) => {
    setError('');
    if (k === 'C') return setExpr('0');
    if (k === '⌫') return setExpr((s) => (s.length > 1 ? s.slice(0, -1) : '0'));
    if (k === '=') return evaluate();
    if (k === '±') {
      setExpr((s) => (s.startsWith('-') ? s.slice(1) : `-${s}`));
      return;
    }
    setExpr((s) => (s === '0' && !'.+-*/%'.includes(k) ? k : s + k));
  };

  const keys = ['C', '(', ')', '÷', '7', '8', '9', '×', '4', '5', '6', '-', '1', '2', '3', '+', '±', '0', '.', '%'];

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Supports +, −, ×, ÷, parentheses, and calculator percentage semantics (e.g. 200 + 15% = 230, or 25% = 0.25). Supports keyboard entry and calculation tape."
      copyText={expr}
      onReset={() => {
        setExpr('0');
        setError('');
      }}
    >
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <input
            type="text"
            value={expr}
            onChange={(e) => {
              setError('');
              setExpr(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                evaluate();
              } else if (e.key === 'Escape') {
                press('C');
              }
            }}
            className="w-full h-14 px-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-right font-mono text-2xl font-bold text-slate-900 dark:text-white"
          />
          {error && (
            <div className="p-2.5 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}
          <div className="grid grid-cols-5 gap-1.5 text-xs">
            <button type="button" onClick={() => setMemory(0)} className="min-h-[44px] rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold">MC</button>
            <button type="button" onClick={() => setExpr(String(memory))} className="min-h-[44px] rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold">MR</button>
            <button type="button" onClick={() => setMemory((m) => m + (Number(expr) || 0))} className="min-h-[44px] rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold">M+</button>
            <button type="button" onClick={() => setMemory((m) => m - (Number(expr) || 0))} className="min-h-[44px] rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold">M-</button>
            <button type="button" onClick={() => press('⌫')} className="min-h-[44px] rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold">⌫</button>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {keys.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => press(k === '×' ? '*' : k === '÷' ? '/' : k)}
                className="min-h-[48px] rounded-xl font-mono text-base font-semibold transition-colors bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white"
              >
                {k}
              </button>
            ))}
            <button
              type="button"
              onClick={evaluate}
              className="col-span-4 min-h-[48px] rounded-xl font-mono text-lg font-bold bg-blue-600 hover:bg-blue-700 text-white transition-colors"
            >
              = Evaluate
            </button>
          </div>
          <div className="text-xs text-slate-500 font-mono">Memory: {memory}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Tape</h3>
            {tape.length > 0 && (
              <button type="button" onClick={() => setTape([])} className="text-xs text-blue-600">Clear</button>
            )}
          </div>
          <div className="space-y-1.5 max-h-80 overflow-y-auto font-mono text-xs">
            {tape.length === 0 ? <p className="text-slate-400">Calculations appear here.</p> : tape.map((t, i) => <div key={i} className="p-2 rounded bg-slate-50 dark:bg-slate-950 break-all">{t}</div>)}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export const ScientificCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [expr, setExpr] = useState('sin(30) + sqrt(144)');
  const [degMode, setDegMode] = useState(true);
  const {logToolUsage} = useApp();

  const {result, error} = useMemo(() => {
    try {
      const v = safeEvalMath(expr, undefined, degMode);
      return {result: formatNumber(v, 10), error: ''};
    } catch (e) {
      return {result: '—', error: e instanceof Error ? e.message : 'Invalid expression'};
    }
  }, [expr, degMode]);

  const insert = (tok: string) => setExpr((s) => (s === '0' ? tok : s + tok));
  const sciBtns = [
    ['sin(', 'sin('],
    ['cos(', 'cos('],
    ['tan(', 'tan('],
    ['asin(', 'asin('],
    ['acos(', 'acos('],
    ['atan(', 'atan('],
    ['ln(', 'ln('],
    ['log10(', 'log10('],
    ['sqrt(', '√('],
    ['cbrt(', '∛('],
    ['^2', 'x²'],
    ['^', 'x^y'],
    ['1/(', '1/x'],
    ['!', 'n!'],
    ['abs(', 'abs('],
    ['pi', 'π'],
    ['e', 'e'],
    ['(', '('],
    [')', ')'],
  ] as const;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      copyText={error ? undefined : `${expr} = ${result}`}
      onReset={() => {
        setExpr('sin(30) + sqrt(144)');
        setDegMode(true);
      }}
      explanation="Supports sin, cos, tan, asin, acos, atan, sinh, cosh, tanh, ln, log10, log2, sqrt, cbrt, 1/x, x², x^y, abs, pi, e, and factorial (!)."
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1.5">
            <button type="button" onClick={() => setDegMode(true)} className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-xs font-semibold ${degMode ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>DEG</button>
            <button type="button" onClick={() => setDegMode(false)} className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-xs font-semibold ${!degMode ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>RAD</button>
          </div>
          <button
            type="button"
            disabled={!!error}
            onClick={() => !error && logToolUsage(tool.id, tool.name, tool.category, `${expr} = ${result}`)}
            className="min-h-[44px] px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium disabled:opacity-40"
          >
            Log Result
          </button>
        </div>

        <input
          type="text"
          value={expr}
          onChange={(e) => setExpr(e.target.value)}
          className="w-full h-12 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-lg"
          placeholder="Type expression e.g. 2^10 + cos(60)"
        />
        <div className={`p-4 rounded-xl border ${error ? 'border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300' : 'border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30'}`}>
          <div className="text-xs text-slate-500">{error ? 'Domain / Syntax Notice' : `Result (${degMode ? 'Degrees' : 'Radians'})`}</div>
          <div className="font-mono text-2xl font-bold mt-0.5 tabular-nums break-all">{error || result}</div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {sciBtns.map(([tok, lbl]) => (
            <button key={lbl} type="button" onClick={() => insert(tok)} className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-mono text-xs font-semibold">
              {lbl}
            </button>
          ))}
          <button type="button" onClick={() => setExpr('')} className="min-h-[44px] px-3 py-2 rounded-lg bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-xs font-semibold">Clear</button>
        </div>
      </div>
    </ToolShell>
  );
};

export const PercentageCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [p1, setP1] = useState(15);
  const [v1, setV1] = useState(240);
  const [x2, setX2] = useState(45);
  const [y2, setY2] = useState(180);
  const [incBase, setIncBase] = useState(200);
  const [incPct, setIncPct] = useState(12);
  const [decBase, setDecBase] = useState(200);
  const [decPct, setDecPct] = useState(15);
  const [diffA, setDiffA] = useState(120);
  const [diffB, setDiffB] = useState(150);

  const metrics = calcPercentageMetrics({
    xOfY_p: p1,
    xOfY_v: v1,
    whatPct_x: x2,
    whatPct_y: y2,
    inc_base: incBase,
    inc_pct: incPct,
    dec_base: decBase,
    dec_pct: decPct,
    diff_a: diffA,
    diff_b: diffB,
  });

  const copySummary = `${p1}% of ${v1} = ${formatNumber(metrics.xOfY, 6)}; ${x2}/${y2} = ${metrics.whatPct !== null ? `${formatNumber(metrics.whatPct, 4)}%` : '∞'}; +${incPct}% = ${formatNumber(metrics.incResult, 4)}; -${decPct}% = ${formatNumber(metrics.decResult, 4)}`;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Includes X% of Y, fraction-to-percentage (X is what % of Y), Percentage Increase (+X%), Percentage Decrease (−X%), Percentage Change, and symmetric Percentage Difference."
      copyText={copySummary}
      onReset={() => {
        setP1(15); setV1(240);
        setX2(45); setY2(180);
        setIncBase(200); setIncPct(12);
        setDecBase(200); setDecPct(15);
        setDiffA(120); setDiffB(150);
      }}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="text-sm font-bold">1. Percentage of a Value (X% of Y)</h3>
          <div className="flex items-center gap-2 text-xs">
            <input type="number" value={p1} onChange={(e) => setP1(Number(e.target.value))} className="w-24 min-h-[44px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <span>% of</span>
            <input type="number" value={v1} onChange={(e) => setV1(Number(e.target.value))} className="flex-1 min-h-[44px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div className="font-mono text-xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">= {formatNumber(metrics.xOfY, 6)}</div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="text-sm font-bold">2. What % is X of Y?</h3>
          <div className="flex items-center gap-2 text-xs">
            <input type="number" value={x2} onChange={(e) => setX2(Number(e.target.value))} className="w-24 min-h-[44px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <span>out of</span>
            <input type="number" value={y2} onChange={(e) => setY2(Number(e.target.value))} className="flex-1 min-h-[44px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div className="font-mono text-xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">
            = {metrics.whatPct !== null ? `${formatNumber(metrics.whatPct, 6)}%` : 'Undefined (÷0)'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="text-sm font-bold">3. Percentage Increase (+X%)</h3>
          <div className="flex items-center gap-2 text-xs">
            <input type="number" value={incBase} onChange={(e) => setIncBase(Number(e.target.value))} className="flex-1 min-h-[44px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <span>+</span>
            <input type="number" value={incPct} onChange={(e) => setIncPct(Number(e.target.value))} className="w-20 min-h-[44px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <span>%</span>
          </div>
          <div className="font-mono text-xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">
            = {formatNumber(metrics.incResult, 6)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="text-sm font-bold">4. Percentage Decrease (−X%)</h3>
          <div className="flex items-center gap-2 text-xs">
            <input type="number" value={decBase} onChange={(e) => setDecBase(Number(e.target.value))} className="flex-1 min-h-[44px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <span>−</span>
            <input type="number" value={decPct} onChange={(e) => setDecPct(Number(e.target.value))} className="w-20 min-h-[44px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <span>%</span>
          </div>
          <div className="font-mono text-xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">
            = {formatNumber(metrics.decResult, 6)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 md:col-span-2">
          <h3 className="text-sm font-bold">5. Percentage Change &amp; Symmetric Percentage Difference</h3>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span>From / Value A:</span>
            <input type="number" value={diffA} onChange={(e) => setDiffA(Number(e.target.value))} className="w-28 min-h-[44px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <span>To / Value B:</span>
            <input type="number" value={diffB} onChange={(e) => setDiffB(Number(e.target.value))} className="w-28 min-h-[44px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-sm">
            <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">Directional Change (A → B)</div>
              <div className="font-bold text-blue-600 dark:text-blue-400">
                {metrics.pctChange !== null ? `${metrics.pctChange >= 0 ? '+' : ''}${formatNumber(metrics.pctChange, 4)}%` : 'Undefined (÷0)'}
              </div>
            </div>
            <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">Symmetric Difference |A−B| / avg</div>
              <div className="font-bold text-blue-600 dark:text-blue-400">{formatNumber(metrics.pctDiff, 4)}%</div>
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export const FractionCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [w1, setW1] = useState(1);
  const [n1, setN1] = useState(1);
  const [d1, setD1] = useState(2);
  const [op, setOp] = useState<'+' | '-' | '*' | '/'>('+');
  const [w2, setW2] = useState(0);
  const [n2, setN2] = useState(3);
  const [d2, setD2] = useState(4);
  const [decStr, setDecStr] = useState('0.375');

  const valid = d1 !== 0 && d2 !== 0;
  const imp1 = w1 * d1 + (w1 < 0 ? -n1 : n1);
  const imp2 = w2 * d2 + (w2 < 0 ? -n2 : n2);

  let rn = 0;
  let rd = 1;
  if (valid) {
    if (op === '+') { rn = imp1 * d2 + imp2 * d1; rd = d1 * d2; }
    if (op === '-') { rn = imp1 * d2 - imp2 * d1; rd = d1 * d2; }
    if (op === '*') { rn = imp1 * imp2; rd = d1 * d2; }
    if (op === '/') { rn = imp1 * d2; rd = d1 * imp2; }
  }
  const divZero = op === '/' && imp2 === 0;
  const g = rd !== 0 ? gcdInt(rn, rd) : 1;
  const sn = (rd < 0 ? -rn : rn) / g;
  const sd = Math.abs(rd) / g;
  const whole = sd !== 0 ? Math.trunc(sn / sd) : 0;
  const rem = sd !== 0 ? Math.abs(sn % sd) : 0;

  const decFrac = useMemo(() => decimalToSimplifiedFraction(decStr), [decStr]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Converts mixed numbers to improper fractions, applies exact cross-multiplication / LCD arithmetic, simplifies by GCD, and converts decimals into exact lowest-terms fractions."
      copyText={!valid || divZero ? undefined : `${sn}/${sd} (${formatNumber(sn / sd, 8)})`}
      onReset={() => {
        setW1(1); setN1(1); setD1(2); setOp('+');
        setW2(0); setN2(3); setD2(4); setDecStr('0.375');
      }}
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 items-center">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-xs font-semibold text-slate-500">Fraction A (Whole + Num/Den)</div>
              <div className="grid grid-cols-3 gap-2">
                <input type="number" value={w1} onChange={(e) => setW1(Number(e.target.value))} className="min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-center" />
                <input type="number" value={n1} onChange={(e) => setN1(Number(e.target.value))} className="min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-center" />
                <input type="number" value={d1} onChange={(e) => setD1(Number(e.target.value))} className="min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-center" />
              </div>
            </div>

            <select value={op} onChange={(e) => setOp(e.target.value as typeof op)} className="min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono font-bold text-lg">
              <option value="+">+</option>
              <option value="-">−</option>
              <option value="*">×</option>
              <option value="/">÷</option>
            </select>

            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-xs font-semibold text-slate-500">Fraction B (Whole + Num/Den)</div>
              <div className="grid grid-cols-3 gap-2">
                <input type="number" value={w2} onChange={(e) => setW2(Number(e.target.value))} className="min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-center" />
                <input type="number" value={n2} onChange={(e) => setN2(Number(e.target.value))} className="min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-center" />
                <input type="number" value={d2} onChange={(e) => setD2(Number(e.target.value))} className="min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-center" />
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-sm space-y-1">
            {!valid || divZero ? (
              <span className="text-rose-600">Denominator cannot be zero.</span>
            ) : (
              <>
                <div>Simplified Improper: <strong className="text-lg">{sn}/{sd}</strong></div>
                <div>Mixed Number: <strong>{whole !== 0 ? `${whole} ` : ''}{rem > 0 ? `${rem}/${sd}` : whole === 0 ? '0' : ''}</strong></div>
                <div>Decimal: <strong>{formatNumber(sn / sd, 8)}</strong></div>
              </>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Decimal → Simplified Fraction Converter</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <input
              type="text"
              value={decStr}
              onChange={(e) => setDecStr(e.target.value)}
              placeholder="e.g. 0.375, 2.75, 0.333333333"
              className="min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
            />
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-sm">
              {!decFrac.ok ? (
                <span className="text-rose-600 text-xs">{decFrac.error}</span>
              ) : (
                <span>
                  Exact Fraction: <strong>{decFrac.data.num}/{decFrac.data.den}</strong>
                  {decFrac.data.whole !== 0 && decFrac.data.remNum > 0
                    ? ` (Mixed: ${decFrac.data.whole} ${decFrac.data.remNum}/${decFrac.data.den})`
                    : ''}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export const RatioCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [a, setA] = useState(1920);
  const [b, setB] = useState(1080);
  const [c, setC] = useState(1280);
  const [scaleMult, setScaleMult] = useState(2);

  const valid = a !== 0 && b !== 0;
  const g = valid ? gcdInt(a, b) : 1;
  const simpA = Math.round(a / g);
  const simpB = Math.round(b / g);
  const x = a !== 0 ? (b * c) / a : NaN;
  const multipliers = [2, 3, 4, 5, 10];

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Reduces ratio A:B using Euclidean GCD, solves proportional cross-multiplication X = (B × C) / A, and generates scaled equivalent ratios."
      copyText={valid ? `${a}:${b} = ${simpA}:${simpB}${Number.isFinite(x) ? ` | ${c}:${formatNumber(x, 6)}` : ''}` : undefined}
      onReset={() => {
        setA(1920);
        setB(1080);
        setC(1280);
        setScaleMult(2);
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div><label className="block text-xs font-medium mb-1">A</label><input type="number" value={a} onChange={(e) => setA(Number(e.target.value))} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="block text-xs font-medium mb-1">B</label><input type="number" value={b} onChange={(e) => setB(Number(e.target.value))} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="block text-xs font-medium mb-1">Target C (A:B = C:X)</label><input type="number" value={c} onChange={(e) => setC(Number(e.target.value))} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-sm">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Simplified Ratio: <strong>{valid ? `${simpA} : ${simpB}` : 'Enter non-zero A & B'}</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Solved X (A:B = C:X): <strong>{Number.isFinite(x) ? formatNumber(x, 6) : 'Undefined'}</strong></div>
        </div>

        <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Equivalent Scaled Ratios</span>
            <label className="flex items-center gap-2 text-xs">
              <span>Custom Scale Factor:</span>
              <input
                type="number"
                step="any"
                value={scaleMult}
                onChange={(e) => setScaleMult(Number(e.target.value))}
                className="w-20 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 font-mono text-xs">
            <div className="p-2.5 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/30">
              <div className="text-[11px] text-slate-500">×{scaleMult}</div>
              <div className="font-bold">{formatNumber(simpA * scaleMult, 4)} : {formatNumber(simpB * scaleMult, 4)}</div>
            </div>
            {multipliers.map((m) => (
              <div key={m} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500">×{m}</div>
                <div className="font-bold">{simpA * m} : {simpB * m}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export const AverageCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState('85, 90, 78, 92, 88, 90');
  const res = useMemo(() => calcAverageSet(raw), [raw]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Calculates arithmetic mean, median, mode, range, count, sum, geometric mean (requires > 0), and harmonic mean (no zeros)."
      copyText={res.ok ? `Mean: ${formatNumber(res.data.mean, 6)}, Median: ${formatNumber(res.data.median, 6)}, Range: ${formatNumber(res.data.range, 6)}` : undefined}
      onReset={() => setRaw('85, 90, 78, 92, 88, 90')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div>
          <label className="block text-xs font-medium mb-1">Dataset (comma, semicolon, or space separated numbers)</label>
          <textarea
            rows={2}
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
          />
        </div>
        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            {res.error}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {[
              ['Arithmetic Mean', formatNumber(res.data.mean, 6)],
              ['Median', formatNumber(res.data.median, 6)],
              ['Mode', res.data.modes.length ? res.data.modes.join(', ') : 'No repeated value'],
              ['Range (Max−Min)', formatNumber(res.data.range, 6)],
              ['Count', String(res.data.count)],
              ['Sum', formatNumber(res.data.sum, 6)],
              ['Geometric Mean', res.data.geometricMean !== null ? formatNumber(res.data.geometricMean, 6) : 'Requires all > 0'],
              ['Harmonic Mean', res.data.harmonicMean !== null ? formatNumber(res.data.harmonicMean, 6) : 'No zeros allowed'],
            ].map(([l, v]) => (
              <div key={l} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">{l}</div>
                <div className="font-mono font-bold text-base tabular-nums mt-0.5">{v}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export const RoundingSigFigsCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [val, setVal] = useState('3.14159265');
  const [places, setPlaces] = useState(3);
  const n = Number(val);
  const valid = val.trim() !== '' && Number.isFinite(n);
  const factor = Math.pow(10, places);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Rounds any finite number using half-up decimal places, significant figures, floor, and ceiling modes at configurable precision."
      copyText={valid ? n.toFixed(places) : undefined}
      onReset={() => {
        setVal('3.14159265');
        setPlaces(3);
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className="block text-xs font-medium mb-1">Input Number</label><input type="text" value={val} onChange={(e) => setVal(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="block text-xs font-medium mb-1">Decimals / Sig Figs ({places})</label><input type="range" min={1} max={10} value={places} onChange={(e) => setPlaces(Number(e.target.value))} className="w-full mt-2" /></div>
        </div>
        {!valid ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            Enter a valid finite number.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Half-Up (Decimals)</div><div className="font-bold text-base">{n.toFixed(places)}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Significant Figures</div><div className="font-bold text-base">{Number(n.toPrecision(places)).toString()}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Floor</div><div className="font-bold text-base">{(Math.floor(n * factor) / factor).toFixed(places)}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Ceiling</div><div className="font-bold text-base">{(Math.ceil(n * factor) / factor).toFixed(places)}</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export const SciNotationCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<'decToSci' | 'sciToDec'>('decToSci');
  const [val, setVal] = useState('299792458');
  const [mantStr, setMantStr] = useState('6.022');
  const [expStr, setExpStr] = useState('23');
  const [sigFigs, setSigFigs] = useState(6);

  const res = useMemo(
    () => convertSciNotation(mode, val, mantStr, expStr, sigFigs),
    [mode, val, mantStr, expStr, sigFigs]
  );

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Bidirectionally converts ordinary decimal numbers, Scientific Notation (a × 10ⁿ), Engineering Notation (exponent divisible by 3), and E-notation."
      copyText={res.ok ? `${res.data.scientific} = ${res.data.ordinary}` : undefined}
      onReset={() => {
        setMode('decToSci');
        setVal('299792458');
        setMantStr('6.022');
        setExpStr('23');
        setSigFigs(6);
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setMode('decToSci')} className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-xs font-semibold ${mode === 'decToSci' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>
            Decimal / Number → Scientific
          </button>
          <button type="button" onClick={() => setMode('sciToDec')} className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-xs font-semibold ${mode === 'sciToDec' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>
            Scientific (a × 10ⁿ) → Decimal
          </button>
        </div>

        {mode === 'decToSci' ? (
          <input type="text" value={val} onChange={(e) => setVal(e.target.value)} placeholder="Enter decimal or 6.022e23" className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        ) : (
          <div className="flex flex-wrap items-center gap-2 font-mono text-sm">
            <input type="number" step="any" value={mantStr} onChange={(e) => setMantStr(e.target.value)} className="w-36 min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <span>× 10 ^</span>
            <input type="number" step="1" value={expStr} onChange={(e) => setExpStr(e.target.value)} className="w-28 min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
        )}

        <div className="flex items-center gap-3 text-xs">
          <span>Significant figures: <strong className="font-mono">{sigFigs}</strong></span>
          <input type="range" min={1} max={12} value={sigFigs} onChange={(e) => setSigFigs(Number(e.target.value))} className="w-36" />
        </div>

        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            {res.error}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Scientific</div><div className="font-bold text-base break-all">{res.data.scientific}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Engineering (exp % 3 = 0)</div><div className="font-bold text-base break-all">{res.data.engineering}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Ordinary Decimal</div><div className="font-bold text-base break-all">{res.data.ordinary}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">E-Notation</div><div className="font-bold text-base break-all">{res.data.eNotation}</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export const PrimeFactorCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [input, setInput] = useState('360');
  const res = useMemo(() => analyzeIntegerPrimality(input), [input]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Uses trial division up to √n (valid for whole integers −10¹² to +10¹²), explicitly distinguishing 0, negatives, unit 1, prime, and composite numbers."
      copyText={
        res.ok
          ? `${res.data.n}: ${res.data.classification}${res.data.factors.length ? ` (${res.data.factors.map((f) => (f.exp > 1 ? `${f.p}^${f.exp}` : f.p)).join(' × ')})` : ''}`
          : undefined
      }
      onReset={() => setInput('360')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="text" inputMode="numeric" value={input} onChange={(e) => setInput(e.target.value)} className="w-full sm:w-64 min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            {res.error}
          </div>
        ) : (
          <div className="space-y-3 text-sm font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              Classification: <strong className={res.data.isPrime ? 'text-emerald-600' : 'text-blue-600'}>{res.data.classification.toUpperCase()}</strong>
              {res.data.phi !== null && <> · Euler φ({res.data.n}) = {res.data.phi}</>}
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 font-sans text-xs">
              {res.data.reason}
            </div>
            {res.data.factors.length > 0 && (
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                Prime Factorization: <strong>{res.data.factors.map((f) => (f.exp > 1 ? `${f.p}^${f.exp}` : `${f.p}`)).join(' × ')}</strong>
              </div>
            )}
            {res.data.divisors.length > 0 && (
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
                Positive Divisors ({res.data.divisors.length}): {res.data.divisors.slice(0, 60).join(', ')}{res.data.divisors.length > 60 ? '...' : ''}
              </div>
            )}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export const GcdLcmCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState('24, 36, 60');
  const res = useMemo(() => calcGcdLcmBig(raw), [raw]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Uses exact arbitrary-precision BigInt Euclidean GCD and LCM arithmetic across any list of non-zero integers."
      copyText={res.ok ? `GCD = ${res.data.gcd}, LCM = ${res.data.lcm}` : undefined}
      onReset={() => setRaw('24, 36, 60')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="text" value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            {res.error}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 break-all"><div className="text-xs text-slate-500">GCD / HCF</div><div className="text-xl font-bold">{res.data.gcd}</div></div>
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 break-all"><div className="text-xs text-slate-500">LCM</div><div className="text-xl font-bold">{res.data.lcm}</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export const CombinatoricsCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [n, setN] = useState(10);
  const [r, setR] = useState(3);

  const factBig = (k: number): bigint => {
    let res = 1n;
    for (let i = 2n; i <= BigInt(k); i++) res *= i;
    return res;
  };
  const valid = Number.isInteger(n) && Number.isInteger(r) && n >= 0 && r >= 0 && n <= 200;
  const factN = valid ? factBig(n).toString() : 'n <= 200';
  const nPr = valid && r <= n ? (factBig(n) / factBig(n - r)).toString() : 'Requires r <= n';
  const nCr = valid && r <= n ? (factBig(n) / (factBig(r) * factBig(n - r))).toString() : 'Requires r <= n';

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Uses exact arbitrary-precision BigInt integer arithmetic for n up to 200."
      copyText={valid && r <= n ? `P(${n},${r}) = ${nPr}, C(${n},${r}) = ${nCr}` : undefined}
      onReset={() => { setN(10); setR(3); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div><label className="block text-xs font-medium mb-1">n (0–200)</label><input type="number" min={0} max={200} value={n} onChange={(e) => setN(Number(e.target.value))} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="block text-xs font-medium mb-1">r (0–n)</label><input type="number" min={0} max={200} value={r} onChange={(e) => setR(Number(e.target.value))} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        <div className="space-y-2 font-mono text-xs">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 break-all">n! = <strong>{factN}</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 break-all">P({n}, {r}) = <strong>{nPr}</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 break-all">C({n}, {r}) = <strong>{nCr}</strong></div>
        </div>
      </div>
    </ToolShell>
  );
};

export const RemainderCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [a, setA] = useState(47);
  const [b, setB] = useState(7);
  const [exp, setExp] = useState(3);

  const valid = b !== 0;
  const q = valid ? Math.trunc(a / b) : NaN;
  const r = valid ? ((a % b) + Math.abs(b)) % Math.abs(b) : NaN;
  let modPow = 1;
  if (valid && exp >= 0 && Number.isInteger(exp)) {
    let base = ((Math.round(a) % Math.abs(Math.round(b))) + Math.abs(Math.round(b))) % Math.abs(Math.round(b));
    let e = exp;
    const m = Math.abs(Math.round(b));
    while (e > 0) {
      if (e % 2 === 1) modPow = (modPow * base) % m;
      base = (base * base) % m;
      e = Math.floor(e / 2);
    }
  }

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Computes integer quotient, Euclidean modulo remainder (always 0 ≤ r < |n|), and fast binary modular exponentiation a^b mod n."
      copyText={valid ? `Quotient: ${q}, Mod: ${r}, ${a}^${exp} mod ${b} = ${modPow}` : undefined}
      onReset={() => { setA(47); setB(7); setExp(3); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div><label className="block text-xs font-medium mb-1">Dividend (a)</label><input type="number" value={a} onChange={(e) => setA(Number(e.target.value))} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="block text-xs font-medium mb-1">Divisor / Mod (n)</label><input type="number" value={b} onChange={(e) => setB(Number(e.target.value))} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="block text-xs font-medium mb-1">Power (b for a^b mod n)</label><input type="number" min={0} value={exp} onChange={(e) => setExp(Number(e.target.value))} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-sm">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Quotient: <strong>{valid ? q : 'Div by 0'}</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Euclidean Mod: <strong>{valid ? r : 'Div by 0'}</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">{a}^{exp} mod {b}: <strong>{valid ? modPow : 'Div by 0'}</strong></div>
        </div>
      </div>
    </ToolShell>
  );
};

export const BaseConverterCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [val, setVal] = useState('255');
  const [fromBase, setFromBase] = useState(10);
  const [customBase, setCustomBase] = useState(32);

  const parsedRes = useMemo(() => parseSignedBigIntInBase(val, fromBase), [val, fromBase]);
  const parsed = parsedRes.ok ? parsedRes.data : null;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Arbitrary-precision signed BigInt integer conversion across Binary (2), Octal (8), Decimal (10), Hexadecimal (16), and custom bases up to 36. Supports negative integers (e.g. -FF) and standard prefixes (0x, 0b, 0o)."
      copyText={parsed !== null ? `DEC: ${parsed.toString(10)} | HEX: ${parsed.toString(16).toUpperCase()} | BIN: ${parsed.toString(2)}` : undefined}
      onReset={() => {
        setVal('255');
        setFromBase(10);
        setCustomBase(32);
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input type="text" value={val} onChange={(e) => setVal(e.target.value)} className="sm:col-span-2 min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" placeholder="Enter signed integer (e.g. 255, -FF, 0x1A)" />
          <select value={fromBase} onChange={(e) => setFromBase(Number(e.target.value))} className="min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm">
            <option value={2}>Binary (Base 2)</option>
            <option value={8}>Octal (Base 8)</option>
            <option value={10}>Decimal (Base 10)</option>
            <option value={16}>Hexadecimal (Base 16)</option>
            <option value={36}>Base 36</option>
          </select>
        </div>
        {parsed !== null ? (
          <div className="space-y-2 font-mono text-xs">
            {[
              ['Binary (Base 2)', parsed.toString(2)],
              ['Octal (Base 8)', parsed.toString(8)],
              ['Decimal (Base 10)', parsed.toString(10)],
              ['Hexadecimal (Base 16)', parsed.toString(16).toUpperCase()],
              [`Custom Base ${customBase}`, parsed.toString(Math.min(36, Math.max(2, customBase))).toUpperCase()],
            ].map(([l, v]) => (
              <div key={l} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex justify-between gap-4 break-all">
                <span className="text-slate-500 shrink-0">{l}</span>
                <span className="font-bold">{v}</span>
              </div>
            ))}
            <div className="flex items-center gap-2 pt-1">
              <span>Custom Target Base (2–36):</span>
              <input type="number" min={2} max={36} value={customBase} onChange={(e) => setCustomBase(Math.min(36, Math.max(2, Number(e.target.value))))} className="w-20 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
          </div>
        ) : (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            {!parsedRes.ok ? parsedRes.error : `Invalid digit for base ${fromBase}.`}
          </div>
        )}
      </div>
    </ToolShell>
  );
};
