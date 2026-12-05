import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {type ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch07MediaPartA} from './batch07MediaPartA';
import {renderBatch07MediaPartB} from './batch07MediaPartB';
import {renderBatch12CollectiblesPartA} from './batch12CollectiblesPartA';
import {renderBatch12CollectiblesPartB} from './batch12CollectiblesPartB';

function cryptoRandInt(min: number, max: number): number {
  const range = max - min + 1;
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / range) * range;
  let v = 0;
  do {
    crypto.getRandomValues(buf);
    v = buf[0];
  } while (v >= limit);
  return min + (v % range);
}

const RandomizersTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [minVal, setMinVal] = useState('1');
  const [maxVal, setMaxVal] = useState('100');
  const [rngRes, setRngRes] = useState<number | null>(null);
  const [namesText, setNamesText] = useState('Alex\nSam\nJordan\nTaylor\nMorgan\nCasey');
  const [pickedName, setPickedName] = useState('');
  const [teams, setTeams] = useState<string[][]>([]);
  const [diceSides, setDiceSides] = useState(6);
  const [diceCount, setDiceCount] = useState(2);
  const [diceRoll, setDiceRoll] = useState<number[]>([]);
  const [coin, setCoin] = useState('');
  const [lotto, setLotto] = useState<number[]>([]);

  const [deck, setDeck] = useState<string[]>([]);
  const [drawn, setDrawn] = useState<string[]>([]);

  const buildShuffledDeck = () => {
    const suits = ['♠', '♥', '♦', '♣'];
    const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
    const cards = suits.flatMap((s) => ranks.map((r) => `${r}${s}`));
    for (let i = cards.length - 1; i > 0; i--) {
      const j = cryptoRandInt(0, i);
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
  };

  const shuffleDeck = () => {
    setDeck(buildShuffledDeck());
    setDrawn([]);
  };

  const drawCards = (n: number) => {
    const freshNeeded = deck.length < n;
    const src = freshNeeded ? buildShuffledDeck() : deck;
    setDrawn((p) => (freshNeeded ? src.slice(0, n) : [...src.slice(0, n), ...p]));
    setDeck(src.slice(n));
  };

  const rollDice = () => {
    setDiceRoll(Array.from({length: diceCount}, () => cryptoRandInt(1, diceSides)));
  };

  const splitTeams = () => {
    const list = namesText.split('\n').map((s) => s.trim()).filter(Boolean);
    for (let i = list.length - 1; i > 0; i--) {
      const j = cryptoRandInt(0, i);
      [list[i], list[j]] = [list[j], list[i]];
    }
    const mid = Math.ceil(list.length / 2);
    setTeams([list.slice(0, mid), list.slice(mid)]);
  };

  const drawLotto = () => {
    const set = new Set<number>();
    while (set.size < 6) set.add(cryptoRandInt(1, 49));
    setLotto(Array.from(set).sort((a, b) => a - b));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Uses crypto.getRandomValues() rejection sampling for unbiased uniform randomness.">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">Crypto RNG, Dice, Coin &amp; Lottery</h3>
          <div className="flex gap-2 items-center">
            <input type="number" value={minVal} onChange={(e) => setMinVal(e.target.value)} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <span>to</span>
            <input type="number" value={maxVal} onChange={(e) => setMaxVal(e.target.value)} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={() => setRngRes(cryptoRandInt(Number(minVal), Math.max(Number(minVal), Number(maxVal))))} className="h-8 px-3 rounded bg-blue-600 text-white font-medium">Generate</button>
            {rngRes !== null && <strong className="font-mono text-base">{rngRes}</strong>}
          </div>
          <div className="flex flex-wrap gap-2 items-center pt-2 border-t border-slate-200 dark:border-slate-800">
            <select value={diceSides} onChange={(e) => setDiceSides(Number(e.target.value))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {[4, 6, 8, 10, 12, 20, 100].map((s) => <option key={s} value={s}>D{s}</option>)}
            </select>
            <input type="number" min={1} max={10} value={diceCount} onChange={(e) => setDiceCount(Number(e.target.value))} className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={rollDice} className="h-8 px-3 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium">Roll Dice</button>
            {diceRoll.length > 0 && <span className="font-mono font-bold">[{diceRoll.join(', ')}] = {diceRoll.reduce((a, b) => a + b, 0)}</span>}
          </div>
          <div className="flex flex-wrap gap-2 items-center pt-2 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setCoin(cryptoRandInt(0, 1) === 0 ? 'Heads' : 'Tails')} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 font-medium">Flip Coin</button>
            {coin && <strong className="font-mono">{coin}</strong>}
            <button type="button" onClick={drawLotto} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 font-medium">6/49 Lottery</button>
            {lotto.length > 0 && <strong className="font-mono">{lotto.join(' - ')}</strong>}
            <span className="w-full text-[11px] text-slate-500">Uniform cryptographic draws only — cannot predict real lottery or gambling outcomes.</span>
          </div>
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex flex-wrap gap-2 items-center">
              <button type="button" onClick={shuffleDeck} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 font-medium">Shuffle 52 Cards</button>
              <button type="button" onClick={() => drawCards(1)} className="h-8 px-2.5 rounded bg-blue-600 text-white">Draw 1</button>
              <button type="button" onClick={() => drawCards(5)} className="h-8 px-2.5 rounded bg-blue-600 text-white">Draw 5</button>
              <span className="font-mono text-slate-500">{deck.length} left</span>
            </div>
            {drawn.length > 0 && <div className="font-mono font-bold text-sm">{drawn.slice(0, 12).join(' ')}</div>}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Name Picker &amp; Team Splitter</h3>
          <textarea value={namesText} onChange={(e) => setNamesText(e.target.value)} rows={4} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex gap-2">
            <button type="button" onClick={() => { const l = namesText.split('\n').map((s) => s.trim()).filter(Boolean); if (l.length) setPickedName(l[cryptoRandInt(0, l.length - 1)]); }} className="px-3 py-1.5 rounded bg-blue-600 text-white font-medium">Pick Winner</button>
            <button type="button" onClick={splitTeams} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-medium">Split Into 2 Teams</button>
          </div>
          {pickedName && <div className="p-2 rounded bg-emerald-50 dark:bg-emerald-950/30 font-bold">Winner: {pickedName}</div>}
          {teams.length > 0 && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950"><strong>Team A:</strong> {teams[0].join(', ')}</div>
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950"><strong>Team B:</strong> {teams[1].join(', ')}</div>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

const WHEEL_COLORS = ['#2563eb', '#059669', '#d97706', '#e11d48', '#4f46e5', '#0891b2', '#7c3aed', '#65a30d'];
const PROMPTS = [
  'Meal Idea: Mediterranean grain bowl with roasted chickpeas & lemon tahini',
  'Workout: 3 rounds of 12 push-ups, 20 squats, 30s plank',
  'Truth: What is the most useful skill you learned this year?',
  'Dare: Organize your desktop or downloads folder for 5 minutes',
  'Would You Rather: Always have 2x battery life OR instant offline maps everywhere?',
];

const DecisionWheelTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [optsText, setOptsText] = useState('Pizza\nTacos\nSushi\nPasta\nSalad\nBurgers');
  const [angle, setAngle] = useState(0);
  const [result, setResult] = useState('');
  const [prompt, setPrompt] = useState('');

  const spinTimerRef = useRef<number | null>(null);
  const options = useMemo(() => optsText.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 12), [optsText]);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current !== null) window.clearTimeout(spinTimerRef.current);
    };
  }, []);

  const spin = () => {
    if (options.length < 2) return;
    if (spinTimerRef.current !== null) window.clearTimeout(spinTimerRef.current);
    const extra = 1440 + cryptoRandInt(0, 359);
    const nextAngle = angle + extra;
    setAngle(nextAngle);
    const slice = 360 / options.length;
    const norm = (360 - (nextAngle % 360) + 270) % 360;
    const idx = Math.floor(norm / slice) % options.length;
    spinTimerRef.current = window.setTimeout(() => setResult(options[idx]), 2100);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col items-center gap-3">
          <div className="relative">
            <div className="w-0 h-0 border-l-8 border-r-8 border-t-[14px] border-l-transparent border-r-transparent border-t-rose-600 mx-auto -mb-1 relative z-10" />
            <svg viewBox="0 0 200 200" className="w-56 h-56 transition-transform duration-[2000ms] ease-out" style={{transform: `rotate(${angle}deg)`}}>
              {options.map((opt, i) => {
                const n = options.length;
                const a1 = (i * 2 * Math.PI) / n;
                const a2 = ((i + 1) * 2 * Math.PI) / n;
                const x1 = 100 + 95 * Math.cos(a1), y1 = 100 + 95 * Math.sin(a1);
                const x2 = 100 + 95 * Math.cos(a2), y2 = 100 + 95 * Math.sin(a2);
                const mid = (a1 + a2) / 2;
                const tx = 100 + 58 * Math.cos(mid), ty = 100 + 58 * Math.sin(mid);
                return (
                  <g key={i}>
                    <path d={`M100,100 L${x1},${y1} A95,95 0 ${a2 - a1 > Math.PI ? 1 : 0},1 ${x2},${y2} Z`} fill={WHEEL_COLORS[i % WHEEL_COLORS.length]} stroke="#ffffff" strokeWidth="1.5" />
                    <text x={tx} y={ty} fill="#ffffff" fontSize="9" fontWeight="bold" textAnchor="middle" dominantBaseline="middle">{opt.slice(0, 10)}</text>
                  </g>
                );
              })}
            </svg>
          </div>
          <button type="button" onClick={spin} className="px-5 py-2 rounded-lg bg-blue-600 text-white font-semibold">Spin Wheel</button>
          {result && <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400">Result: {result}</div>}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">Wheel Options (one per line)</h3>
          <textarea value={optsText} onChange={(e) => setOptsText(e.target.value)} rows={6} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setPrompt(cryptoRandInt(0, 1) ? 'YES' : 'NO')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Yes / No</button>
            <button type="button" onClick={() => setPrompt(PROMPTS[cryptoRandInt(0, PROMPTS.length - 1)])} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Draw Party / Idea Prompt</button>
          </div>
          {prompt && <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-medium">{prompt}</div>}
        </div>
      </div>
    </ToolShell>
  );
};

function solveSudokuGrid(board: number[]): number[] | null {
  const b = [...board];
  const findEmpty = () => b.indexOf(0);
  const valid = (idx: number, val: number) => {
    const r = Math.floor(idx / 9), c = idx % 9;
    for (let i = 0; i < 9; i++) {
      if (b[r * 9 + i] === val || b[i * 9 + c] === val) return false;
    }
    const br = Math.floor(r / 3) * 3, bc = Math.floor(c / 3) * 3;
    for (let dr = 0; dr < 3; dr++) for (let dc = 0; dc < 3; dc++) {
      if (b[(br + dr) * 9 + bc + dc] === val) return false;
    }
    return true;
  };
  const step = (): boolean => {
    const idx = findEmpty();
    if (idx === -1) return true;
    for (let v = 1; v <= 9; v++) {
      if (valid(idx, v)) {
        b[idx] = v;
        if (step()) return true;
        b[idx] = 0;
      }
    }
    return false;
  };
  return step() ? b : null;
}

const SAMPLE_SUDOKU = [
  5,3,0,0,7,0,0,0,0,
  6,0,0,1,9,5,0,0,0,
  0,9,8,0,0,0,0,6,0,
  8,0,0,0,6,0,0,0,3,
  4,0,0,8,0,3,0,0,1,
  7,0,0,0,2,0,0,0,6,
  0,6,0,0,0,0,2,8,0,
  0,0,0,4,1,9,0,0,5,
  0,0,0,0,8,0,0,7,9,
];

export function generateSudokuPuzzle(clues: number): {puzzle: number[]; solution: number[]} {
  const b = Array(81).fill(0);
  const valid = (idx: number, val: number) => {
    const r = Math.floor(idx / 9), c = idx % 9;
    for (let i = 0; i < 9; i++) if (b[r * 9 + i] === val || b[i * 9 + c] === val) return false;
    const br = Math.floor(r / 3) * 3, bc = Math.floor(c / 3) * 3;
    for (let dr = 0; dr < 3; dr++) for (let dc = 0; dc < 3; dc++) if (b[(br + dr) * 9 + bc + dc] === val) return false;
    return true;
  };
  const fill = (idx: number): boolean => {
    if (idx === 81) return true;
    const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (let i = 8; i > 0; i--) { const j = cryptoRandInt(0, i); [nums[i], nums[j]] = [nums[j], nums[i]]; }
    for (const v of nums) {
      if (valid(idx, v)) { b[idx] = v; if (fill(idx + 1)) return true; b[idx] = 0; }
    }
    return false;
  };
  fill(0);
  const solution = [...b];
  const indices = Array.from({length: 81}, (_, i) => i);
  for (let i = 80; i > 0; i--) { const j = cryptoRandInt(0, i); [indices[i], indices[j]] = [indices[j], indices[i]]; }
  const puzzle = [...solution];
  for (let i = 0; i < Math.max(0, 81 - clues); i++) puzzle[indices[i]] = 0;
  return {puzzle, solution};
}

const CROSSWORD_WORDS = [
  'ALGORITHM','AMPERE','ANALOG','ARCADE','BINARY','CIPHER','CLOCK','COMPASS','COSINE','CRYPTO',
  'DECIBEL','DIGITAL','ENERGY','ENTITY','ENTROPY','FILTER','FRACTION','GALAXY','GENOME','HEADER',
  'INVOICE','ISOTOPE','JOURNAL','KELVIN','LATTICE','MATRIX','MEMORY','METRIC','MODULE','MORSE',
  'NEBULA','NEUTRON','OPTICS','ORBITAL','PASCAL','PHOTON','PIXEL','POLYGON','PRISM','PROTON',
  'PUZZLE','QUANTUM','QUARTZ','RADIAN','RADIUS','RANDOM','RATIO','REGEX','ROBOT','SIGNAL',
  'SOCKET','SOLAR','SPECTRUM','SUDOKU','SYNTAX','TENSOR','THERMAL','VECTOR','VERTEX','VOLTAGE','WAVELENGTH',
];

const PuzzlesTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [grid, setGrid] = useState<number[]>(() => [...SAMPLE_SUDOKU]);
  const [solution, setSolution] = useState<number[] | null>(() => solveSudokuGrid(SAMPLE_SUDOKU));
  const [status, setStatus] = useState('');
  const [wordsInput, setWordsInput] = useState('SUDOKU, PUZZLE, VECTOR, MATRIX, QUANTUM');
  const [wsGrid, setWsGrid] = useState<string[][]>([]);
  const [cwPattern, setCwPattern] = useState('S?D?K?');

  const newSudoku = (clues: number, label: string) => {
    const gen = generateSudokuPuzzle(clues);
    setGrid(gen.puzzle);
    setSolution(gen.solution);
    setStatus(`Generated ${label} puzzle (${clues} clues).`);
  };

  const checkProgress = () => {
    const target = solution || solveSudokuGrid(grid);
    if (!target) { setStatus('No valid solution matches your filled entries.'); return; }
    let mistakes = 0, filled = 0;
    grid.forEach((v, i) => { if (v > 0) { filled++; if (v !== target[i]) mistakes++; } });
    setStatus(mistakes === 0 ? `${filled}/81 filled cleanly with 0 conflicts.` : `${mistakes} incorrect cell(s) detected.`);
  };

  const solveNow = () => {
    const solved = solveSudokuGrid(grid);
    if (solved) { setGrid(solved); setStatus('Solved via backtracking.'); }
    else setStatus('No valid Sudoku solution exists for current entries.');
  };

  const genWordSearch = () => {
    const size = 10;
    const g = Array.from({length: size}, () => Array.from({length: size}, () => ''));
    const words = wordsInput.split(/[,\n]+/).map((w) => w.trim().toUpperCase().replace(/[^A-Z]/g, '')).filter(Boolean).slice(0, 6);
    words.forEach((w, row) => {
      if (w.length <= size && row * 2 < size) {
        for (let c = 0; c < w.length; c++) g[row * 2][c] = w[c];
      }
    });
    const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
      if (!g[r][c]) g[r][c] = alpha[cryptoRandInt(0, 25)];
    }
    setWsGrid(g);
  };

  const cwMatches = useMemo(() => {
    const p = cwPattern.trim().toUpperCase().replace(/[^A-Z?]/g, '');
    if (!p) return [];
    const re = new RegExp(`^${p.replace(/\?/g, '.')}$`);
    return CROSSWORD_WORDS.filter((w) => re.test(w));
  }, [cwPattern]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2"><h3 className="font-bold text-sm">Playable Sudoku &amp; Solver</h3>
            <div className="flex flex-wrap gap-1">
              <button type="button" onClick={() => newSudoku(38, 'Easy')} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Easy</button>
              <button type="button" onClick={() => newSudoku(30, 'Medium')} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Medium</button>
              <button type="button" onClick={() => newSudoku(23, 'Hard')} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Hard</button>
              <button type="button" onClick={checkProgress} className="px-2 py-1 rounded border border-blue-400 text-blue-600">Check</button>
              <button type="button" onClick={solveNow} className="px-2 py-1 rounded bg-blue-600 text-white font-medium">Solve</button>
              <button type="button" onClick={() => { setGrid(Array(81).fill(0)); setSolution(null); setStatus(''); }} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Clear</button>
            </div>
          </div>
          <div className="grid grid-cols-9 gap-0.5 max-w-[290px] mx-auto bg-slate-400 p-0.5 rounded">
            {grid.map((v, i) => (
              <input
                key={i}
                maxLength={1}
                value={v === 0 ? '' : String(v)}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setGrid((p) => p.map((x, idx) => (idx === i ? (n >= 1 && n <= 9 ? n : 0) : x)));
                }}
                className="w-7 h-7 text-center font-mono font-bold bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            ))}
          </div>
          {status && <div className="text-center font-medium text-emerald-600">{status}</div>}
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="font-bold text-sm">Word Search Generator</h3>
            <input value={wordsInput} onChange={(e) => setWordsInput(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={genWordSearch} className="px-3 py-1.5 rounded bg-blue-600 text-white font-medium">Generate 10×10 Grid</button>
            {wsGrid.length > 0 && (
              <div className="font-mono text-sm tracking-widest leading-relaxed p-3 rounded bg-slate-50 dark:bg-slate-950 text-center">
                {wsGrid.map((row, r) => <div key={r}>{row.join(' ')}</div>)}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Crossword Pattern Matcher (? = wildcard)</h3>
            <input value={cwPattern} onChange={(e) => setCwPattern(e.target.value)} placeholder="e.g. M?T?I?" className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono uppercase" />
            <div className="font-mono text-slate-600 dark:text-slate-300">{cwMatches.length ? cwMatches.join(', ') : 'No built-in lexicon matches for pattern.'}</div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

function checkTttWinner(b: Array<'X' | 'O' | null>): 'X' | 'O' | 'Draw' | null {
  const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  for (const [a, c, d] of lines) if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
  return b.every(Boolean) ? 'Draw' : null;
}
function bestAiMove(b: Array<'X' | 'O' | null>): number {
  const mm = (board: Array<'X' | 'O' | null>, isMax: boolean): number => {
    const w = checkTttWinner(board);
    if (w === 'O') return 10;
    if (w === 'X') return -10;
    if (w === 'Draw') return 0;
    let best = isMax ? -99 : 99;
    for (let i = 0; i < 9; i++) {
      if (!board[i]) {
        board[i] = isMax ? 'O' : 'X';
        const score = mm(board, !isMax);
        board[i] = null;
        best = isMax ? Math.max(best, score) : Math.min(best, score);
      }
    }
    return best;
  };
  let bestVal = -99, bestIdx = -1;
  for (let i = 0; i < 9; i++) {
    if (!b[i]) {
      b[i] = 'O';
      const val = mm(b, false);
      b[i] = null;
      if (val > bestVal) { bestVal = val; bestIdx = i; }
    }
  }
  return bestIdx;
}

const MEMORY_SYMBOLS = ['★', '★', '◆', '◆', '▲', '▲', '●', '●', '♣', '♣', '♠', '♠', '☀', '☀', '♫', '♫'];

function makeMemoryDeck(): string[] {
  const arr = [...MEMORY_SYMBOLS];
  for (let i = arr.length - 1; i > 0; i--) { const j = cryptoRandInt(0, i); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}

const ArcadeGamesTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [board, setBoard] = useState<Array<'X' | 'O' | null>>(Array(9).fill(null));
  const [rxState, setRxState] = useState<'idle' | 'wait' | 'go' | 'done'>('idle');
  const [rxMs, setRxMs] = useState<number | null>(null);
  const rxStart = useRef(0);
  const rxTimer = useRef<number | null>(null);

  const [memDeck, setMemDeck] = useState<string[]>(() => makeMemoryDeck());
  const [memFlipped, setMemFlipped] = useState<number[]>([]);
  const [memMatched, setMemMatched] = useState<number[]>([]);
  const [memMoves, setMemMoves] = useState(0);

  const [rpsStats, setRpsStats] = useState({w: 0, l: 0, d: 0, msg: 'Choose Rock, Paper, or Scissors'});
  const [secretNum, setSecretNum] = useState(() => cryptoRandInt(1, 100));
  const [guessIn, setGuessIn] = useState('');
  const [guessMsg, setGuessMsg] = useState('Guess 1–100');
  const [guessTries, setGuessTries] = useState(0);

  const [mathQ, setMathQ] = useState(() => ({a: cryptoRandInt(4, 18), b: cryptoRandInt(3, 15)}));
  const [mathAns, setMathAns] = useState('');
  const [mathStreak, setMathStreak] = useState(0);

  const TYPING_PROMPTS = [
    'The quick brown fox jumps over the lazy dog while keeping local data encrypted.',
    'Offline software empowers users with fast calculations and complete device privacy.',
    'Consistent daily habits compound into measurable engineering skill over time.',
    'Pack my box with five dozen liquor jugs before inspecting the network packets.',
    'Clean architecture separates pure deterministic logic from browser storage layers.',
  ];
  const [typePrompt, setTypePrompt] = useState(TYPING_PROMPTS[0]);
  const [typeInput, setTypeInput] = useState('');
  const [typeStartMs, setTypeStartMs] = useState<number | null>(null);
  const [typeEndMs, setTypeEndMs] = useState<number | null>(null);
  const [typeNowMs, setTypeNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (typeStartMs === null || typeEndMs !== null) return;
    const id = window.setInterval(() => setTypeNowMs(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [typeStartMs, typeEndMs]);

  const typeElapsedSec = typeStartMs === null ? 0 : Math.max(0.2, ((typeEndMs ?? typeNowMs) - typeStartMs) / 1000);
  const typeCorrectChars = typeInput.split('').filter((ch, i) => ch === typePrompt[i]).length;
  const typeAccuracy = typeInput.length > 0 ? Math.round((typeCorrectChars / typeInput.length) * 100) : 100;
  const typeWpm = typeStartMs !== null ? Math.round((typeCorrectChars / 5) / (typeElapsedSec / 60)) : 0;

  const resetTyping = (nextRandom?: boolean) => {
    if (nextRandom) {
      setTypePrompt(TYPING_PROMPTS[cryptoRandInt(0, TYPING_PROMPTS.length - 1)]);
    }
    setTypeInput('');
    setTypeStartMs(null);
    setTypeEndMs(null);
  };

  const winner = checkTttWinner(board);

  const playCell = (i: number) => {
    if (board[i] || winner) return;
    const next = [...board];
    next[i] = 'X';
    if (!checkTttWinner(next)) {
      const ai = bestAiMove(next);
      if (ai >= 0) next[ai] = 'O';
    }
    setBoard(next);
  };

  useEffect(() => () => { if (rxTimer.current) clearTimeout(rxTimer.current); }, []);

  const startRx = () => {
    setRxState('wait');
    setRxMs(null);
    rxTimer.current = window.setTimeout(() => {
      rxStart.current = performance.now();
      setRxState('go');
    }, cryptoRandInt(1200, 3200));
  };

  const flipMem = (idx: number) => {
    if (memFlipped.length === 2 || memFlipped.includes(idx) || memMatched.includes(idx)) return;
    const next = [...memFlipped, idx];
    setMemFlipped(next);
    if (next.length === 2) {
      setMemMoves((m) => m + 1);
      if (memDeck[next[0]] === memDeck[next[1]]) {
        setMemMatched((m) => [...m, next[0], next[1]]);
        setMemFlipped([]);
      } else {
        setTimeout(() => setMemFlipped([]), 650);
      }
    }
  };

  const playRps = (user: 'Rock' | 'Paper' | 'Scissors') => {
    const opts = ['Rock', 'Paper', 'Scissors'] as const;
    const cpu = opts[cryptoRandInt(0, 2)];
    if (user === cpu) setRpsStats((s) => ({...s, d: s.d + 1, msg: `Draw (${user} vs ${cpu})`}));
    else if ((user === 'Rock' && cpu === 'Scissors') || (user === 'Paper' && cpu === 'Rock') || (user === 'Scissors' && cpu === 'Paper')) {
      setRpsStats((s) => ({...s, w: s.w + 1, msg: `You Win (${user} beats ${cpu})`}));
    } else setRpsStats((s) => ({...s, l: s.l + 1, msg: `CPU Wins (${cpu} beats ${user})`}));
  };

  const checkGuess = () => {
    const g = Number(guessIn);
    if (!Number.isFinite(g)) return;
    const tries = guessTries + 1;
    setGuessTries(tries);
    if (g === secretNum) setGuessMsg(`Correct! ${secretNum} in ${tries} tries.`);
    else if (g < secretNum) setGuessMsg(`Higher than ${g}`);
    else setGuessMsg(`Lower than ${g}`);
  };

  const checkMath = () => {
    if (Number(mathAns) === mathQ.a * mathQ.b) setMathStreak((s) => s + 1);
    else setMathStreak(0);
    setMathQ({a: cryptoRandInt(4, 19), b: cryptoRandInt(3, 15)});
    setMathAns('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-center">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-sm">Tic-Tac-Toe (Minimax AI)</h3>
              <button type="button" onClick={() => setBoard(Array(9).fill(null))} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">New Game</button>
            </div>
            <div className="grid grid-cols-3 gap-2 max-w-[210px] mx-auto">
              {board.map((c, i) => (
                <button key={i} type="button" onClick={() => playCell(i)} className="h-16 rounded-lg border border-slate-300 dark:border-slate-700 text-2xl font-bold hover:bg-slate-50 dark:hover:bg-slate-800">{c}</button>
              ))}
            </div>
            <div className="font-semibold">{winner ? (winner === 'Draw' ? 'Draw!' : `${winner} Wins!`) : 'Your move (X)'}</div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-sm">Memory Match 4×4 ({memMatched.length / 2}/8 · {memMoves} moves)</h3>
              <button type="button" onClick={() => { setMemDeck(makeMemoryDeck()); setMemFlipped([]); setMemMatched([]); setMemMoves(0); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Reset</button>
            </div>
            <div className="grid grid-cols-4 gap-2 max-w-[240px] mx-auto">
              {memDeck.map((sym, i) => {
                const open = memFlipped.includes(i) || memMatched.includes(i);
                return (
                  <button key={i} type="button" onClick={() => flipMem(i)} className={`h-12 rounded-lg border font-bold text-lg ${open ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-400' : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700'}`}>
                    {open ? sym : '?'}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Reaction Speed Tester</h3>
            <button
              type="button"
              onClick={() => {
                if (rxState === 'idle' || rxState === 'done') startRx();
                else if (rxState === 'wait') { if (rxTimer.current) clearTimeout(rxTimer.current); setRxState('idle'); }
                else if (rxState === 'go') { setRxMs(Math.round(performance.now() - rxStart.current)); setRxState('done'); }
              }}
              className={`w-full h-24 rounded-xl font-bold text-sm text-white transition-colors ${rxState === 'go' ? 'bg-emerald-600' : rxState === 'wait' ? 'bg-amber-600' : 'bg-slate-800'}`}
            >
              {rxState === 'idle' && 'Click to Start Reaction Test'}
              {rxState === 'wait' && 'Wait for Green...'}
              {rxState === 'go' && 'CLICK NOW!'}
              {rxState === 'done' && `${rxMs} ms — Retry`}
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Rock-Paper-Scissors (W {rpsStats.w} · L {rpsStats.l} · D {rpsStats.d})</h3>
            <div className="flex gap-2">
              {(['Rock', 'Paper', 'Scissors'] as const).map((o) => <button key={o} type="button" onClick={() => playRps(o)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-medium">{o}</button>)}
            </div>
            <div className="font-medium text-slate-600 dark:text-slate-300">{rpsStats.msg}</div>
            <h4 className="font-bold pt-2 border-t border-slate-200 dark:border-slate-800">Number Guess (1–100)</h4>
            <div className="flex gap-1.5">
              <input type="number" value={guessIn} onChange={(e) => setGuessIn(e.target.value)} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="button" onClick={checkGuess} className="h-8 px-2.5 rounded bg-blue-600 text-white">Guess</button>
              <button type="button" onClick={() => { setSecretNum(cryptoRandInt(1, 100)); setGuessTries(0); setGuessMsg('New number ready'); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700">New</button>
            </div>
            <div className="font-mono">{guessMsg}</div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Mental Math Sprint (Streak: {mathStreak})</h3>
            <div className="text-xl font-mono font-bold">{mathQ.a} × {mathQ.b} = ?</div>
            <div className="flex gap-2">
              <input type="number" value={mathAns} onChange={(e) => setMathAns(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') checkMath(); }} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="button" onClick={checkMath} className="h-9 px-3 rounded bg-blue-600 text-white font-medium">Submit</button>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">Typing Speed Challenge (WPM &amp; Accuracy)</h3>
            <div className="flex gap-2 font-mono">
              <span className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">WPM: <strong>{typeWpm}</strong></span>
              <span className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">Accuracy: <strong>{typeAccuracy}%</strong></span>
              <span className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">Time: <strong>{typeElapsedSec.toFixed(1)}s</strong></span>
              <button type="button" onClick={() => resetTyping(false)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Restart</button>
              <button type="button" onClick={() => resetTyping(true)} className="px-2.5 py-1 rounded bg-blue-600 text-white font-medium">New Prompt</button>
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono text-sm leading-relaxed select-none">
            {typePrompt.split('').map((ch, idx) => {
              const typed = typeInput[idx];
              const cls = typed === undefined
                ? 'text-slate-500 dark:text-slate-400'
                : typed === ch
                  ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                  : 'text-rose-600 bg-rose-100 dark:bg-rose-950/60 underline';
              return <span key={idx} className={cls}>{ch}</span>;
            })}
          </div>
          <input
            value={typeInput}
            onChange={(e) => {
              const val = e.target.value;
              if (typeEndMs !== null) return;
              if (typeStartMs === null && val.length > 0) {
                const now = Date.now();
                setTypeStartMs(now);
                setTypeNowMs(now);
              }
              setTypeInput(val);
              if (val.length >= typePrompt.length) {
                setTypeEndMs(Date.now());
              }
            }}
            placeholder="Start typing the prompt above to begin timer..."
            className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
          />
          {typeEndMs !== null && (
            <div className="font-medium text-emerald-600">
              Completed in {typeElapsedSec.toFixed(2)}s — {typeWpm} WPM at {typeAccuracy}% accuracy!
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

const ScoreboardBracketTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [teams, setTeams] = useState([{name: 'Team Alpha', score: 0}, {name: 'Team Beta', score: 0}, {name: 'Team Gamma', score: 0}, {name: 'Team Delta', score: 0}]);
  const [sf1, setSf1] = useState('');
  const [sf2, setSf2] = useState('');
  const [champ, setChamp] = useState('');

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Live Scoreboard</h3>
          {teams.map((t, i) => (
            <div key={i} className="flex items-center justify-between gap-2 p-2 rounded bg-slate-50 dark:bg-slate-950">
              <input value={t.name} onChange={(e) => setTeams((p) => p.map((x, idx) => (idx === i ? {...x, name: e.target.value} : x)))} className="bg-transparent font-semibold flex-1" />
              <div className="flex items-center gap-2 font-mono">
                <button type="button" onClick={() => setTeams((p) => p.map((x, idx) => (idx === i ? {...x, score: x.score - 1} : x)))} className="px-2 py-1 rounded border">-</button>
                <span className="font-bold w-6 text-center">{t.score}</span>
                <button type="button" onClick={() => setTeams((p) => p.map((x, idx) => (idx === i ? {...x, score: x.score + 1} : x)))} className="px-2 py-1 rounded bg-blue-600 text-white">+</button>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">4-Team Single Elimination Bracket</h3>
          <div className="space-y-2">
            <div>Semifinal 1: <button type="button" onClick={() => setSf1(teams[0].name)} className="px-2 py-1 rounded border mr-1">{teams[0].name}</button> vs <button type="button" onClick={() => setSf1(teams[1].name)} className="px-2 py-1 rounded border">{teams[1].name}</button> → <strong>{sf1 || '?'}</strong></div>
            <div>Semifinal 2: <button type="button" onClick={() => setSf2(teams[2].name)} className="px-2 py-1 rounded border mr-1">{teams[2].name}</button> vs <button type="button" onClick={() => setSf2(teams[3].name)} className="px-2 py-1 rounded border">{teams[3].name}</button> → <strong>{sf2 || '?'}</strong></div>
            {sf1 && sf2 && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                Final: <button type="button" onClick={() => setChamp(sf1)} className="px-2 py-1 rounded bg-blue-600 text-white mr-1">{sf1}</button> vs <button type="button" onClick={() => setChamp(sf2)} className="px-2 py-1 rounded bg-blue-600 text-white">{sf2}</button>
              </div>
            )}
            {champ && <div className="p-2.5 rounded bg-emerald-50 dark:bg-emerald-950/30 font-bold">Champion: {champ}</div>}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export default function Suite26Games(props: ToolComponentProps) {
  const b7 = renderBatch07MediaPartA(props) ?? renderBatch07MediaPartB(props);
  if (b7) return b7;
  const b12 = renderBatch12CollectiblesPartA(props) ?? renderBatch12CollectiblesPartB(props);
  if (b12) return b12;
  switch (props.tool.componentKey) {
    case 's26-random': return <RandomizersTool {...props} />;
    case 's26-wheel': return <DecisionWheelTool {...props} />;
    case 's26-puzzles': return <PuzzlesTool {...props} />;
    case 's26-arcade': return <ArcadeGamesTool {...props} />;
    case 's26-bracket': return <ScoreboardBracketTool {...props} />;
    default: return <RandomizersTool {...props} />;
  }
}
