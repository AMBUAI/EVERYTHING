import React, {useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {formatNumber, safeEvalMath, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcStatsSummary,
  matrixDeterminant,
  matrixInverse,
  multiplyMatrices,
  solveLinearSystem2x2,
} from './mathEngines';

export const LinearSolver: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<'one' | 'two'>('two');
  const [la, setLa] = useState(3);
  const [lb, setLb] = useState(-7);
  const [lc, setLc] = useState(14);

  const [a1, setA1] = useState(2); const [b1, setB1] = useState(3); const [c1, setC1] = useState(12);
  const [a2, setA2] = useState(1); const [b2, setB2] = useState(-1); const [c2, setC2] = useState(1);

  const sysRes = useMemo(() => solveLinearSystem2x2(a1, b1, c1, a2, b2, c2), [a1, b1, c1, a2, b2, c2]);

  const oneVarResult = useMemo(() => {
    if (Math.abs(la) > 1e-12) {
      const x = (lc - lb) / la;
      return {
        kind: 'unique' as const,
        message: `Unique solution: x = ${formatNumber(x, 8)}`,
        step: `${la}x = ${lc} − (${lb}) = ${formatNumber(lc - lb, 6)}  ⇒  x = ${formatNumber(x, 8)}`,
      };
    }
    if (Math.abs(lc - lb) < 1e-12) {
      return {kind: 'dependent' as const, message: 'Identity (0·x = 0): infinitely many solutions (all real x).', step: `${lb} = ${lc}`};
    }
    return {kind: 'inconsistent' as const, message: `Contradiction (0·x = ${formatNumber(lc - lb, 6)}): no solution.`, step: `${lb} ≠ ${lc}`};
  }, [la, lb, lc]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Solves 1-variable (ax + b = c) and 2-variable linear equations, explicitly distinguishing unique solutions from inconsistent (parallel) and dependent (coincident) systems."
      copyText={mode === 'one' ? oneVarResult.message : sysRes.message}
      onReset={() => {
        setLa(3); setLb(-7); setLc(14);
        setA1(2); setB1(3); setC1(12);
        setA2(1); setB2(-1); setC2(1);
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 font-mono text-sm">
        <div className="flex flex-wrap gap-2 font-sans">
          <button
            type="button"
            onClick={() => setMode('one')}
            className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-xs font-semibold ${mode === 'one' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}
          >
            1-Variable (ax + b = c)
          </button>
          <button
            type="button"
            onClick={() => setMode('two')}
            className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-xs font-semibold ${mode === 'two' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}
          >
            2×2 Linear System
          </button>
        </div>

        {mode === 'one' ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <input type="number" value={la} onChange={(e) => setLa(Number(e.target.value))} className="w-24 min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /> x +
              <input type="number" value={lb} onChange={(e) => setLb(Number(e.target.value))} className="w-24 min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /> =
              <input type="number" value={lc} onChange={(e) => setLc(Number(e.target.value))} className="w-24 min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-1">
              <div className="font-bold">{oneVarResult.message}</div>
              <div className="text-xs text-slate-500">{oneVarResult.step}</div>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <input type="number" value={a1} onChange={(e) => setA1(Number(e.target.value))} className="w-20 min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /> x +
              <input type="number" value={b1} onChange={(e) => setB1(Number(e.target.value))} className="w-20 min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /> y =
              <input type="number" value={c1} onChange={(e) => setC1(Number(e.target.value))} className="w-20 min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input type="number" value={a2} onChange={(e) => setA2(Number(e.target.value))} className="w-20 min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /> x +
              <input type="number" value={b2} onChange={(e) => setB2(Number(e.target.value))} className="w-20 min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /> y =
              <input type="number" value={c2} onChange={(e) => setC2(Number(e.target.value))} className="w-20 min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div className={`p-4 rounded-lg border ${sysRes.kind === 'inconsistent' ? 'border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30' : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'}`}>
              <div className="font-bold">{sysRes.message}</div>
              <div className="text-xs text-slate-500 mt-1">Determinant det(A) = {formatNumber(sysRes.det, 6)}</div>
            </div>
          </>
        )}
      </div>
    </ToolShell>
  );
};

export const QuadraticSolver: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [a, setA] = useState(1);
  const [b, setB] = useState(-5);
  const [c, setC] = useState(6);

  const disc = b * b - 4 * a * c;
  const vx = a !== 0 ? -b / (2 * a) : NaN;
  const vy = a !== 0 ? a * vx * vx + b * vx + c : NaN;

  let rootNature = '';
  let roots = '';
  let factored = '';

  if (a === 0) {
    rootNature = b !== 0 ? 'Degenerate to linear equation (a = 0)' : 'Degenerate constant equation (a = 0, b = 0)';
    roots = b !== 0 ? `x = ${formatNumber(-c / b, 6)}` : c === 0 ? 'All real numbers (0 = 0)' : 'No solution';
  } else if (disc > 1e-12) {
    const r1 = (-b - Math.sqrt(disc)) / (2 * a);
    const r2 = (-b + Math.sqrt(disc)) / (2 * a);
    rootNature = 'Two distinct real roots (Δ > 0)';
    roots = `x₁ = ${formatNumber(r1, 6)}, x₂ = ${formatNumber(r2, 6)}`;
    factored = `${a === 1 ? '' : a}(x ${r1 < 0 ? '+' : '−'} ${formatNumber(Math.abs(r1), 4)})(x ${r2 < 0 ? '+' : '−'} ${formatNumber(Math.abs(r2), 4)}) = 0`;
  } else if (Math.abs(disc) <= 1e-12) {
    const r = -b / (2 * a);
    rootNature = 'One repeated real root (Δ = 0)';
    roots = `x = ${formatNumber(r, 6)} (multiplicity 2)`;
    factored = `${a === 1 ? '' : a}(x ${r < 0 ? '+' : '−'} ${formatNumber(Math.abs(r), 4)})² = 0`;
  } else {
    const real = -b / (2 * a);
    const imag = Math.sqrt(-disc) / Math.abs(2 * a);
    rootNature = 'Two complex conjugate roots (Δ < 0)';
    roots = `x₁ = ${formatNumber(real, 5)} + ${formatNumber(imag, 5)}i, x₂ = ${formatNumber(real, 5)} − ${formatNumber(imag, 5)}i`;
    factored = 'Irreducible over real numbers';
  }

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Solves ax² + bx + c = 0 via quadratic formula (−b ± √(b² − 4ac)) / (2a), identifying real vs complex roots, parabola vertex, and axis of symmetry."
      copyText={roots}
      onReset={() => {
        setA(1);
        setB(-5);
        setC(6);
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 font-mono text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <input type="number" value={a} onChange={(e) => setA(Number(e.target.value))} className="w-24 min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /> x² +
          <input type="number" value={b} onChange={(e) => setB(Number(e.target.value))} className="w-24 min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /> x +
          <input type="number" value={c} onChange={(e) => setC(Number(e.target.value))} className="w-24 min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /> = 0
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500">Discriminant Δ = b² − 4ac</div>
            <div className="text-base font-bold mt-0.5">{formatNumber(disc, 8)}</div>
            <div className="text-slate-500 font-sans mt-1">{rootNature}</div>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500">Roots</div>
            <div className="text-base font-bold text-blue-600 dark:text-blue-400 mt-0.5">{roots}</div>
          </div>
          {a !== 0 && (
            <>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Vertex &amp; Axis of Symmetry</div>
                <div className="font-bold mt-0.5">({formatNumber(vx, 5)}, {formatNumber(vy, 5)}) · x = {formatNumber(vx, 5)}</div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Real Factored Form</div>
                <div className="font-bold mt-0.5">{factored}</div>
              </div>
            </>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

export const ExpLogCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [base, setBase] = useState(2);
  const [arg, setArg] = useState(64);
  const pow = Math.pow(base, arg);
  const nthRoot = arg !== 0 ? Math.pow(base, 1 / arg) : NaN;
  const logB = base > 0 && base !== 1 && arg > 0 ? Math.log(arg) / Math.log(base) : NaN;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Evaluates powers x^y, real y-th roots, change-of-base logarithms log_x(y), natural log ln(y), and base-10 log₁₀(y) with domain checks."
      copyText={`${base}^${arg} = ${formatNumber(pow, 7)}`}
      onReset={() => { setBase(2); setArg(64); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div><label className="block text-xs font-medium mb-1">Base / Value (x)</label><input type="number" value={base} onChange={(e) => setBase(Number(e.target.value))} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="block text-xs font-medium mb-1">Exponent / Arg (y)</label><input type="number" value={arg} onChange={(e) => setArg(Number(e.target.value))} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">x^y</div><div className="font-bold text-base">{formatNumber(pow, 7)}</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">y-th root of x</div><div className="font-bold text-base">{Number.isFinite(nthRoot) ? formatNumber(nthRoot, 7) : 'Invalid'}</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">log_x(y)</div><div className="font-bold text-base">{Number.isFinite(logB) ? formatNumber(logB, 7) : 'Domain error'}</div></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">ln(y) / log₁₀(y)</div><div className="font-bold text-base">{arg > 0 ? `${formatNumber(Math.log(arg), 4)} / ${formatNumber(Math.log10(arg), 4)}` : 'Domain > 0'}</div></div>
        </div>
      </div>
    </ToolShell>
  );
};

export const ComplexCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [r1, setR1] = useState(3); const [i1, setI1] = useState(4);
  const [r2, setR2] = useState(1); const [i2, setI2] = useState(-2);
  const add = `${r1 + r2} + ${i1 + i2}i`;
  const mulR = r1 * r2 - i1 * i2;
  const mulI = r1 * i2 + i1 * r2;
  const den = r2 * r2 + i2 * i2;
  const div = den !== 0 ? `${formatNumber((r1 * r2 + i1 * i2) / den, 4)} + ${formatNumber((i1 * r2 - r1 * i2) / den, 4)}i` : 'Div by 0';
  const mod1 = Math.hypot(r1, i1);
  const arg1 = (Math.atan2(i1, r1) * 180) / Math.PI;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Performs rectangular complex arithmetic (a + bi) for addition, multiplication, division, modulus |z|, and principal argument θ in degrees."
      copyText={`z1+z2 = ${add}, z1*z2 = ${mulR} + ${mulI}i`}
      onReset={() => { setR1(3); setI1(4); setR2(1); setI2(-2); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 font-mono text-sm">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div><label className="text-xs text-slate-500">z₁ Real</label><input type="number" value={r1} onChange={(e) => setR1(Number(e.target.value))} className="w-full min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label className="text-xs text-slate-500">z₁ Imag</label><input type="number" value={i1} onChange={(e) => setI1(Number(e.target.value))} className="w-full min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label className="text-xs text-slate-500">z₂ Real</label><input type="number" value={r2} onChange={(e) => setR2(Number(e.target.value))} className="w-full min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label className="text-xs text-slate-500">z₂ Imag</label><input type="number" value={i2} onChange={(e) => setI2(Number(e.target.value))} className="w-full min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">z₁ + z₂ = <strong>{add}</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">z₁ × z₂ = <strong>{mulR} + {mulI}i</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">z₁ ÷ z₂ = <strong>{div}</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">|z₁| ∠ θ = <strong>{formatNumber(mod1, 4)} ∠ {arg1.toFixed(2)}°</strong></div>
        </div>
      </div>
    </ToolShell>
  );
};

export const SequenceCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [type, setType] = useState<'arith' | 'geom' | 'fib'>('arith');
  const [a1, setA1] = useState(2);
  const [step, setStep] = useState(3);
  const [n, setN] = useState(10);

  const terms = useMemo(() => {
    const cnt = Math.min(30, Math.max(1, Math.round(n)));
    const arr: number[] = [];
    if (type === 'arith') {
      for (let i = 0; i < cnt; i++) arr.push(a1 + i * step);
    } else if (type === 'geom') {
      for (let i = 0; i < cnt; i++) arr.push(a1 * Math.pow(step, i));
    } else {
      let x = 0, y = 1;
      for (let i = 0; i < cnt; i++) {
        arr.push(y);
        [x, y] = [y, x + y];
      }
    }
    return arr;
  }, [type, a1, step, n]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Generates terms, n-th element, and partial sum S_n for Arithmetic (a₁ + (n−1)d), Geometric (a₁·r^(n−1)), and Fibonacci sequences."
      copyText={terms.join(', ')}
      onReset={() => { setType('arith'); setA1(2); setStep(3); setN(10); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex gap-2">
          {(['arith', 'geom', 'fib'] as const).map((t) => (
            <button key={t} type="button" onClick={() => setType(t)} className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-medium ${type === t ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>
              {t === 'arith' ? 'Arithmetic' : t === 'geom' ? 'Geometric' : 'Fibonacci'}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-3">
          {type !== 'fib' && <div><label className="text-xs">First term a₁</label><input type="number" value={a1} onChange={(e) => setA1(Number(e.target.value))} className="w-full min-h-[44px] px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>}
          {type !== 'fib' && <div><label className="text-xs">{type === 'arith' ? 'Common Diff d' : 'Common Ratio r'}</label><input type="number" value={step} onChange={(e) => setStep(Number(e.target.value))} className="w-full min-h-[44px] px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>}
          <div><label className="text-xs">Terms n (1–30)</label><input type="number" min={1} max={30} value={n} onChange={(e) => setN(Number(e.target.value))} className="w-full min-h-[44px] px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 font-mono text-xs space-y-1">
          <div>n-th term: <strong>{formatNumber(terms[terms.length - 1] ?? 0, 6)}</strong> · Sum S_n: <strong>{formatNumber(terms.reduce((s, v) => s + v, 0), 6)}</strong></div>
          <div className="text-slate-500 break-words">Sequence: {terms.map((t) => formatNumber(t, 4)).join(', ')}</div>
        </div>
      </div>
    </ToolShell>
  );
};

export const Geometry2DCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [shape, setShape] = useState<'square' | 'rect' | 'triangle' | 'circle' | 'parallelogram' | 'trapezium' | 'polygon'>('square');
  const [a, setA] = useState(6);
  const [b, setB] = useState(10);
  const [c, setC] = useState(8);
  const [height, setHeight] = useState(5);
  const [sides, setSides] = useState(6);

  let area = NaN, perim = NaN, extra = '', err = '';
  if (a <= 0 || !Number.isFinite(a)) {
    err = 'Primary dimension must be positive (> 0).';
  } else if (shape === 'square') {
    area = a * a;
    perim = 4 * a;
    extra = `Diagonal = ${formatNumber(a * Math.SQRT2, 5)}`;
  } else if (shape === 'circle') {
    area = Math.PI * a * a;
    perim = 2 * Math.PI * a;
    extra = `Diameter = ${formatNumber(2 * a, 5)}`;
  } else if (shape === 'rect') {
    if (b <= 0) err = 'Height b must be > 0.';
    else {
      area = a * b;
      perim = 2 * (a + b);
      extra = `Diagonal = ${formatNumber(Math.hypot(a, b), 5)}`;
    }
  } else if (shape === 'parallelogram') {
    if (b <= 0 || height <= 0) err = 'Side length and perpendicular height must be > 0.';
    else {
      area = a * height;
      perim = 2 * (a + b);
      extra = height <= b ? `Acute angle ≈ ${((Math.asin(height / b) * 180) / Math.PI).toFixed(2)}°` : 'Note: height exceeds slant side';
    }
  } else if (shape === 'trapezium') {
    if (b <= 0 || height <= 0) err = 'Bases a, b and height h must be > 0.';
    else {
      area = ((a + b) / 2) * height;
      const offset = Math.abs(b - a) / 2;
      const isoSide = Math.hypot(offset, height);
      perim = a + b + 2 * isoSide;
      extra = `Midsegment = ${formatNumber((a + b) / 2, 5)} (perim assumes isosceles legs)`;
    }
  } else if (shape === 'triangle') {
    const s = (a + b + c) / 2;
    const triOk = a + b > c && a + c > b && b + c > a && a > 0 && b > 0 && c > 0;
    if (!triOk) err = 'Violates triangle inequality (sum of any two sides must exceed third).';
    else {
      area = Math.sqrt(s * (s - a) * (s - b) * (s - c));
      perim = a + b + c;
      extra = Math.abs(a * a + b * b - c * c) < 1e-6 ? 'Right triangle' : 'Valid triangle (Heron)';
    }
  } else {
    const n = Math.max(3, Math.round(sides));
    perim = n * a;
    area = (n * a * a) / (4 * Math.tan(Math.PI / n));
    extra = `Interior angle = ${(((n - 2) * 180) / n).toFixed(2)}°`;
  }

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Calculates exact 2D area and perimeter/circumference for squares, rectangles, triangles, circles, parallelograms, trapeziums, and regular n-polygons."
      copyText={!err ? `${shape}: Area = ${formatNumber(area, 6)}, Perimeter = ${formatNumber(perim, 6)}` : undefined}
      onReset={() => { setShape('square'); setA(6); setB(10); setC(8); setHeight(5); setSides(6); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          {(['square', 'rect', 'triangle', 'circle', 'parallelogram', 'trapezium', 'polygon'] as const).map((s) => (
            <button key={s} type="button" onClick={() => setShape(s)} className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-medium capitalize ${shape === s ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>
              {s === 'rect' ? 'Rectangle' : s}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="text-xs">
              {shape === 'circle' ? 'Radius r' : shape === 'parallelogram' || shape === 'trapezium' ? 'Base a' : shape === 'polygon' ? 'Side length' : 'Side a / Width'}
            </label>
            <input type="number" step="any" value={a} onChange={(e) => setA(Number(e.target.value))} className="w-full min-h-[44px] px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          {(shape === 'rect' || shape === 'triangle' || shape === 'parallelogram' || shape === 'trapezium') && (
            <div>
              <label className="text-xs">{shape === 'rect' ? 'Height b' : shape === 'trapezium' ? 'Base b' : shape === 'parallelogram' ? 'Slant Side b' : 'Side b'}</label>
              <input type="number" step="any" value={b} onChange={(e) => setB(Number(e.target.value))} className="w-full min-h-[44px] px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
          )}
          {(shape === 'parallelogram' || shape === 'trapezium') && (
            <div>
              <label className="text-xs">Perpendicular Height h</label>
              <input type="number" step="any" value={height} onChange={(e) => setHeight(Number(e.target.value))} className="w-full min-h-[44px] px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
          )}
          {shape === 'triangle' && <div><label className="text-xs">Side c</label><input type="number" step="any" value={c} onChange={(e) => setC(Number(e.target.value))} className="w-full min-h-[44px] px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>}
          {shape === 'polygon' && <div><label className="text-xs">Number of sides (≥3)</label><input type="number" min={3} value={sides} onChange={(e) => setSides(Number(e.target.value))} className="w-full min-h-[44px] px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>}
        </div>
        {err ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">{err}</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Area</div><div className="font-bold text-base">{formatNumber(area, 6)}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Perimeter / Circumf.</div><div className="font-bold text-base">{formatNumber(perim, 6)}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Property</div><div className="font-bold text-sm">{extra}</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export const CoordGeomCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [x1, setX1] = useState(1); const [y1, setY1] = useState(2);
  const [x2, setX2] = useState(5); const [y2, setY2] = useState(10);
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const slope = x2 !== x1 ? (y2 - y1) / (x2 - x1) : NaN;
  const intercept = Number.isFinite(slope) ? y1 - slope * x1 : NaN;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Computes Euclidean distance, midpoint coordinates, and line equation y = mx + b (or x = c for vertical lines) between two Cartesian points."
      copyText={`Dist: ${formatNumber(dist, 6)}, Midpoint: (${(x1 + x2) / 2}, ${(y1 + y2) / 2})`}
      onReset={() => { setX1(1); setY1(2); setX2(5); setY2(10); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 font-mono text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div><label className="text-slate-500">x₁</label><input type="number" value={x1} onChange={(e) => setX1(Number(e.target.value))} className="w-full min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label className="text-slate-500">y₁</label><input type="number" value={y1} onChange={(e) => setY1(Number(e.target.value))} className="w-full min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label className="text-slate-500">x₂</label><input type="number" value={x2} onChange={(e) => setX2(Number(e.target.value))} className="w-full min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label className="text-slate-500">y₂</label><input type="number" value={y2} onChange={(e) => setY2(Number(e.target.value))} className="w-full min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Distance: <strong>{formatNumber(dist, 6)}</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Midpoint: <strong>({(x1 + x2) / 2}, {(y1 + y2) / 2})</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Line: <strong>{Number.isFinite(slope) ? `y = ${formatNumber(slope, 4)}x + ${formatNumber(intercept, 4)}` : `x = ${x1} (vertical)`}</strong></div>
        </div>
      </div>
    </ToolShell>
  );
};

export const MatrixCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rowsA, setRowsA] = useState(2);
  const [colsA, setColsA] = useState(2);
  const [rowsB, setRowsB] = useState(2);
  const [colsB, setColsB] = useState(2);
  const [mA, setMA] = useState<number[][]>([
    [4, 7, 0, 0],
    [2, 6, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ]);
  const [mB, setMB] = useState<number[][]>([
    [1, 2, 0, 0],
    [3, 4, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ]);

  const setCell = (which: 'A' | 'B', r: number, c: number, v: number) => {
    const fn = which === 'A' ? setMA : setMB;
    fn((prev) => prev.map((row, ri) => row.map((cell, ci) => (ri === r && ci === c ? v : cell))));
  };

  const subA = useMemo(() => mA.slice(0, rowsA).map((r) => r.slice(0, colsA)), [mA, rowsA, colsA]);
  const subB = useMemo(() => mB.slice(0, rowsB).map((r) => r.slice(0, colsB)), [mB, rowsB, colsB]);

  const isSquareA = rowsA === colsA;
  const det = isSquareA ? matrixDeterminant(subA) : null;
  const invA = isSquareA ? matrixInverse(subA) : null;
  const sameDims = rowsA === rowsB && colsA === colsB;
  const sumMat = sameDims
    ? Array.from({length: rowsA}, (_, r) => Array.from({length: colsA}, (_, c) => subA[r][c] + subB[r][c]))
    : null;
  const diffMat = sameDims
    ? Array.from({length: rowsA}, (_, r) => Array.from({length: colsA}, (_, c) => subA[r][c] - subB[r][c]))
    : null;
  const prodRes = useMemo(() => multiplyMatrices(subA, subB), [subA, subB]);
  const transA = useMemo(
    () => Array.from({length: colsA}, (_, r) => Array.from({length: rowsA}, (_, c) => subA[c][r])),
    [subA, rowsA, colsA]
  );

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Supports general rectangular and square matrices up to 4×4 (addition, subtraction, multiplication, transpose, determinant, and Gaussian-Jordan inverse with dimension checks)."
      copyText={det !== null ? `det(A) = ${formatNumber(det, 6)}` : undefined}
      onReset={() => {
        setRowsA(2); setColsA(2); setRowsB(2); setColsB(2);
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(['A', 'B'] as const).map((w) => {
            const rCnt = w === 'A' ? rowsA : rowsB;
            const cCnt = w === 'A' ? colsA : colsB;
            const mat = w === 'A' ? mA : mB;
            return (
              <div key={w} className="space-y-2 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold">Matrix {w}</span>
                  <div className="flex items-center gap-1.5 font-mono">
                    <select
                      value={rCnt}
                      onChange={(e) => (w === 'A' ? setRowsA : setRowsB)(Number(e.target.value))}
                      className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} rows</option>)}
                    </select>
                    <span>×</span>
                    <select
                      value={cCnt}
                      onChange={(e) => (w === 'A' ? setColsA : setColsB)(Number(e.target.value))}
                      className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} cols</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid gap-1.5" style={{gridTemplateColumns: `repeat(${cCnt}, minmax(0, 1fr))`}}>
                  {Array.from({length: rCnt}).map((_, r) =>
                    Array.from({length: cCnt}).map((__, c) => (
                      <input
                        key={`${r}-${c}`}
                        type="number"
                        step="any"
                        value={mat[r][c]}
                        onChange={(e) => setCell(w, r, c, Number(e.target.value))}
                        className="min-h-[44px] px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-center text-sm"
                      />
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 font-mono text-xs">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="font-bold mb-1">Determinant det(A)</div>
            {det !== null ? (
              <>
                <div className="text-base font-bold">{formatNumber(det, 6)}</div>
                <div className="mt-1 text-slate-500">{Math.abs(det) < 1e-12 ? 'Singular (not invertible)' : 'Invertible'}</div>
              </>
            ) : (
              <div className="text-slate-500">Requires square matrix (rows = cols). Current: {rowsA}×{colsA}.</div>
            )}
          </div>

          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="font-bold mb-1">Product A × B</div>
            {prodRes.ok
              ? prodRes.data.map((r, i) => <div key={i}>[ {r.map((v) => formatNumber(v, 4)).join(', ')} ]</div>)
              : <div className="text-rose-600">{prodRes.error}</div>}
          </div>

          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="font-bold mb-1">Sum A + B / Diff A − B</div>
            {sumMat && diffMat
              ? sumMat.map((r, i) => <div key={i}>+ [ {r.map((v) => formatNumber(v, 3)).join(', ')} ] | − [ {diffMat[i].map((v) => formatNumber(v, 3)).join(', ')} ]</div>)
              : <div className="text-rose-600">Addition/subtraction require identical dimensions ({rowsA}×{colsA} vs {rowsB}×{colsB}).</div>}
          </div>

          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="font-bold mb-1">Transpose Aᵀ ({colsA}×{rowsA})</div>
            {transA.map((r, i) => <div key={i}>[ {r.map((v) => formatNumber(v, 4)).join(', ')} ]</div>)}
          </div>

          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 sm:col-span-2">
            <div className="font-bold mb-1">Inverse A⁻¹</div>
            {!isSquareA ? (
              <span className="text-slate-500">Inverse is only defined for square matrices.</span>
            ) : invA ? (
              invA.map((r, i) => <div key={i}>[ {r.map((v) => formatNumber(v, 4)).join(', ')} ]</div>)
            ) : (
              <span className="text-rose-600">Undefined (singular matrix, det(A) = 0).</span>
            )}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export const StatisticsCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState('12, 15, 18, 22, 22, 25, 29, 31, 35');
  const res = useMemo(() => calcStatsSummary(raw), [raw]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Full univariate summary statistics including count, sum, mean, median, mode, min, max, range, population/sample variance & standard deviation, quartiles, and IQR."
      copyText={res.ok ? `n=${res.data.count}, Mean=${formatNumber(res.data.mean, 6)}, Median=${formatNumber(res.data.median, 6)}, σ=${formatNumber(res.data.popStdDev, 6)}` : undefined}
      onReset={() => setRaw('12, 15, 18, 22, 22, 25, 29, 31, 35')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <textarea rows={2} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">{res.error}</div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 text-xs font-mono">
            {[
              ['Count (n)', res.data.count],
              ['Sum (Σx)', formatNumber(res.data.sum, 6)],
              ['Mean', formatNumber(res.data.mean, 6)],
              ['Median', formatNumber(res.data.median, 6)],
              ['Mode', res.data.modes.length ? res.data.modes.join(', ') : 'None'],
              ['Min / Max', `${res.data.min} / ${res.data.max}`],
              ['Range', formatNumber(res.data.range, 6)],
              ['Pop. Variance (σ²)', formatNumber(res.data.popVariance, 6)],
              ['Sample Variance (s²)', res.data.sampleVariance !== null ? formatNumber(res.data.sampleVariance, 6) : 'Need n ≥ 2'],
              ['Pop. SD (σ)', formatNumber(res.data.popStdDev, 6)],
              ['Sample SD (s)', res.data.sampleStdDev !== null ? formatNumber(res.data.sampleStdDev, 6) : 'Need n ≥ 2'],
              ['Q1 / Q3 (IQR)', `${formatNumber(res.data.q1, 4)} / ${formatNumber(res.data.q3, 4)} (${formatNumber(res.data.iqr, 4)})`],
            ].map(([l, v]) => (
              <div key={String(l)} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">{l}</div><div className="font-bold text-sm tabular-nums mt-0.5">{v}</div></div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export const ProbabilityCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [n, setN] = useState(10);
  const [k, setK] = useState(3);
  const [p, setP] = useState(0.5);
  const [z, setZ] = useState(1.96);

  const comb = (nn: number, kk: number) => {
    let res = 1;
    for (let i = 1; i <= kk; i++) res = (res * (nn - i + 1)) / i;
    return res;
  };
  const validBin = n >= 1 && n <= 100 && k >= 0 && k <= n && p >= 0 && p <= 1;
  const binPmf = validBin ? comb(n, k) * Math.pow(p, k) * Math.pow(1 - p, n - k) : NaN;

  const erf = (x: number) => {
    const sign = x >= 0 ? 1 : -1;
    const ax = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * ax);
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-ax * ax);
    return sign * y;
  };
  const normCdf = 0.5 * (1 + erf(z / Math.SQRT2));

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Calculates exact Binomial distribution PMF P(X = k) and standard normal cumulative Z-score probabilities P(Z ≤ z)."
      copyText={Number.isFinite(binPmf) ? `P(X=${k}) = ${(binPmf * 100).toFixed(4)}%` : undefined}
      onReset={() => { setN(10); setK(3); setP(0.5); setZ(1.96); }}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 font-mono text-xs">
          <h3 className="text-sm font-bold font-sans">Binomial Distribution P(X = k)</h3>
          <div className="grid grid-cols-3 gap-2">
            <div><label>Trials n</label><input type="number" value={n} onChange={(e) => setN(Number(e.target.value))} className="w-full min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
            <div><label>Success k</label><input type="number" value={k} onChange={(e) => setK(Number(e.target.value))} className="w-full min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
            <div><label>Prob p</label><input type="number" step="0.05" value={p} onChange={(e) => setP(Number(e.target.value))} className="w-full min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          </div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">P(X = {k}) = <strong>{Number.isFinite(binPmf) ? `${(binPmf * 100).toFixed(4)}%` : 'Invalid parameters'}</strong></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 font-mono text-xs">
          <h3 className="text-sm font-bold font-sans">Standard Normal Z-Score</h3>
          <div><label>Z value</label><input type="number" step="0.1" value={z} onChange={(e) => setZ(Number(e.target.value))} className="w-full min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">P(Z ≤ {z}) = <strong>{(normCdf * 100).toFixed(4)}%</strong> · Two-tailed outside ±|z|: <strong>{((1 - Math.abs(2 * normCdf - 1)) * 100).toFixed(4)}%</strong></div>
        </div>
      </div>
    </ToolShell>
  );
};

export const RegressionCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [ptsRaw, setPtsRaw] = useState('1,2\n2,3.9\n3,6.1\n4,8.2\n5,9.8');
  const pts = useMemo(() => {
    return ptsRaw.split('\n').map((l) => l.split(',').map((s) => Number(s.trim()))).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  }, [ptsRaw]);

  const n = pts.length;
  const sx = pts.reduce((s, [x]) => s + x, 0);
  const sy = pts.reduce((s, [, y]) => s + y, 0);
  const sxx = pts.reduce((s, [x]) => s + x * x, 0);
  const syy = pts.reduce((s, [, y]) => s + y * y, 0);
  const sxy = pts.reduce((s, [x, y]) => s + x * y, 0);
  const denom = n * sxx - sx * sx;
  const m = n >= 2 && denom !== 0 ? (n * sxy - sx * sy) / denom : NaN;
  const b = Number.isFinite(m) ? (sy - m * sx) / n : NaN;
  const rDen = Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy));
  const r = rDen !== 0 ? (n * sxy - sx * sy) / rDen : NaN;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Fits ordinary least-squares linear regression y = mx + b to paired (x, y) coordinates and reports Pearson correlation r and R²."
      copyText={Number.isFinite(m) ? `y = ${formatNumber(m, 5)}x + ${formatNumber(b, 5)}` : undefined}
      onReset={() => setPtsRaw('1,2\n2,3.9\n3,6.1\n4,8.2\n5,9.8')}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <textarea rows={4} value={ptsRaw} onChange={(e) => setPtsRaw(e.target.value)} placeholder="x,y per line" className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Equation: <strong>{Number.isFinite(m) ? `y = ${formatNumber(m, 5)}x + ${formatNumber(b, 5)}` : 'Need ≥ 2 distinct x'}</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Pearson r: <strong>{Number.isFinite(r) ? formatNumber(r, 5) : '—'}</strong></div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">R² Fit: <strong>{Number.isFinite(r) ? formatNumber(r * r, 5) : '—'}</strong></div>
        </div>
      </div>
    </ToolShell>
  );
};

export const TrigUnitCircle: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [deg, setDeg] = useState(45);
  const rad = (deg * Math.PI) / 180;
  const x = Math.cos(rad);
  const y = Math.sin(rad);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Visualizes the unit circle in real time across 0°–360°, showing exact radians, sin θ, cos θ, and tan θ."
      copyText={`${deg}°: sin=${y.toFixed(6)}, cos=${x.toFixed(6)}`}
      onReset={() => setDeg(45)}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 md:grid-cols-[240px_1fr] gap-5 items-center">
        <svg viewBox="-120 -120 240 240" className="w-56 h-56 mx-auto bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
          <line x1="-110" y1="0" x2="110" y2="0" stroke="currentColor" strokeOpacity="0.2" />
          <line x1="0" y1="-110" x2="0" y2="110" stroke="currentColor" strokeOpacity="0.2" />
          <circle cx="0" cy="0" r="85" fill="none" stroke="currentColor" strokeOpacity="0.35" />
          <line x1="0" y1="0" x2={x * 85} y2={-y * 85} stroke="#2563eb" strokeWidth="2.5" />
          <circle cx={x * 85} cy={-y * 85} r="5" fill="#2563eb" />
        </svg>
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">Angle: <span className="font-mono font-bold">{deg}°</span> ({formatNumber(rad, 5)} rad)</label>
            <input type="range" min={0} max={360} value={deg} onChange={(e) => setDeg(Number(e.target.value))} className="w-full" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-xs">
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">sin θ = <strong>{y.toFixed(6)}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">cos θ = <strong>{x.toFixed(6)}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">tan θ = <strong>{Math.abs(x) < 1e-10 ? '∞' : (y / x).toFixed(6)}</strong></div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export const CalculusCalc: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [expr, setExpr] = useState('x^2 + sin(x)');
  const [a, setA] = useState(0);
  const [b, setB] = useState(3.14159);
  const [x0, setX0] = useState(1);

  const res = useMemo(() => {
    try {
      const f = (x: number) => safeEvalMath(expr, x, false);
      const h = 1e-5;
      const deriv = (f(x0 + h) - f(x0 - h)) / (2 * h);
      const n = 200;
      const step = (b - a) / n;
      let sum = f(a) + f(b);
      for (let i = 1; i < n; i++) {
        sum += (i % 2 === 0 ? 2 : 4) * f(a + i * step);
      }
      const integral = (step / 3) * sum;
      return {deriv, integral, err: ''};
    } catch (e) {
      return {deriv: NaN, integral: NaN, err: e instanceof Error ? e.message : 'Invalid function'};
    }
  }, [expr, a, b, x0]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Uses symmetric central difference (h=10⁻⁵) for f′(x₀) and 200-panel Simpson's Rule for ∫ f(x) dx in radians." copyText={!res.err ? `f'(${x0}) = ${formatNumber(res.deriv, 7)}, integral = ${formatNumber(res.integral, 7)}` : undefined} onReset={() => { setExpr('x^2 + sin(x)'); setA(0); setB(3.14159); setX0(1); }}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="text" value={expr} onChange={(e) => setExpr(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <div className="grid grid-cols-3 gap-3 text-xs">
          <div><label>Derivative x₀</label><input type="number" value={x0} onChange={(e) => setX0(Number(e.target.value))} className="w-full min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Integral a</label><input type="number" value={a} onChange={(e) => setA(Number(e.target.value))} className="w-full min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Integral b</label><input type="number" value={b} onChange={(e) => setB(Number(e.target.value))} className="w-full min-h-[44px] px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        {res.err ? <p className="text-xs text-rose-600">{res.err}</p> : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-sm">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">f′({x0}) ≈ <strong>{formatNumber(res.deriv, 7)}</strong></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">∫[{a}, {b}] f(x)dx ≈ <strong>{formatNumber(res.integral, 7)}</strong></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export const EquationGrapher: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [f1, setF1] = useState('sin(x) * 2');
  const [f2, setF2] = useState('0.2 * x^2 - 2');
  const [f3, setF3] = useState('');
  const [range, setRange] = useState(10);

  const W = 600, H = 320;
  const toSvgX = (x: number) => ((x + range) / (2 * range)) * W;
  const toSvgY = (y: number) => H - ((y + range * 0.6) / (1.2 * range)) * H;

  const buildPath = (expr: string) => {
    if (!expr.trim()) return '';
    const pts: string[] = [];
    for (let i = 0; i <= 240; i++) {
      const x = -range + (i / 240) * (2 * range);
      try {
        const y = safeEvalMath(expr, x, false);
        if (Number.isFinite(y) && Math.abs(y) < range * 4) {
          pts.push(`${pts.length === 0 ? 'M' : 'L'}${toSvgX(x).toFixed(1)},${toSvgY(y).toFixed(1)}`);
        }
      } catch {
        // skip discontinuity
      }
    }
    return pts.join(' ');
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Plots up to three simultaneous real functions f₁(x), f₂(x), f₃(x) over a symmetric x-window using safe local expression parsing."
      copyText={[f1, f2, f3].filter((fn) => fn.trim()).length ? `Zoom ±${range}: ${[f1, f2, f3].filter((fn) => fn.trim()).join(' ; ')}` : undefined}
      onReset={() => { setF1('sin(x) * 2'); setF2('0.2 * x^2 - 2'); setF3(''); setRange(10); }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
          <input type="text" value={f1} onChange={(e) => setF1(e.target.value)} placeholder="f₁(x) blue" className="min-h-[44px] px-3 rounded border border-blue-300 dark:border-blue-800 bg-white dark:bg-slate-950 font-mono" />
          <input type="text" value={f2} onChange={(e) => setF2(e.target.value)} placeholder="f₂(x) emerald" className="min-h-[44px] px-3 rounded border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-950 font-mono" />
          <input type="text" value={f3} onChange={(e) => setF3(e.target.value)} placeholder="f₃(x) amber" className="min-h-[44px] px-3 rounded border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-950 font-mono" />
          <select value={range} onChange={(e) => setRange(Number(e.target.value))} className="min-h-[44px] px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value={5}>Zoom ±5</option>
            <option value={10}>Zoom ±10</option>
            <option value={25}>Zoom ±25</option>
          </select>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
          <line x1={0} y1={toSvgY(0)} x2={W} y2={toSvgY(0)} stroke="currentColor" strokeOpacity="0.25" />
          <line x1={toSvgX(0)} y1={0} x2={toSvgX(0)} y2={H} stroke="currentColor" strokeOpacity="0.25" />
          {f1 && <path d={buildPath(f1)} fill="none" stroke="#2563eb" strokeWidth="2.2" />}
          {f2 && <path d={buildPath(f2)} fill="none" stroke="#059669" strokeWidth="2.2" />}
          {f3 && <path d={buildPath(f3)} fill="none" stroke="#d97706" strokeWidth="2.2" />}
        </svg>
      </div>
    </ToolShell>
  );
};
