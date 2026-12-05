import React, {useEffect, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';

const SI_PREFIXES = [
  ['Y', 'Yotta', '10²⁴'], ['Z', 'Zetta', '10²¹'], ['E', 'Exa', '10¹⁸'], ['P', 'Peta', '10¹⁵'],
  ['T', 'Tera', '10¹²'], ['G', 'Giga', '10⁹'], ['M', 'Mega', '10⁶'], ['k', 'Kilo', '10³'],
  ['m', 'Milli', '10⁻³'], ['µ', 'Micro', '10⁻⁶'], ['n', 'Nano', '10⁻⁹'], ['p', 'Pico', '10⁻¹²'], ['f', 'Femto', '10⁻¹⁵'],
];

const CODATA = [
  ['Speed of light (c)', '299,792,458 m/s'],
  ['Planck constant (h)', '6.62607015 × 10⁻³⁴ J·s'],
  ['Elementary charge (e)', '1.602176634 × 10⁻¹⁹ C'],
  ['Avogadro constant (Nₐ)', '6.02214076 × 10²³ mol⁻¹'],
  ['Boltzmann constant (k)', '1.380649 × 10⁻²³ J/K'],
  ['Gas constant (R)', '8.314462618 J/(mol·K)'],
  ['Gravitational constant (G)', '6.67430 × 10⁻¹¹ m³/(kg·s²)'],
];

const MATH_SYMBOLS: Array<[string, string]> = [
  ['∀', 'For all'], ['∃', 'There exists'], ['∈', 'Element of'], ['∉', 'Not in'],
  ['⊂', 'Proper subset'], ['∪', 'Union'], ['∩', 'Intersection'], ['∑', 'Summation'],
  ['∏', 'Product'], ['√', 'Square root'], ['∞', 'Infinity'], ['≈', 'Approx equal'],
  ['≠', 'Not equal'], ['≤', 'Less or equal'], ['≥', 'Greater or equal'], ['∂', 'Partial deriv'],
  ['∫', 'Integral'], ['∇', 'Nabla / Grad'], ['±', 'Plus-minus'], ['∝', 'Proportional'],
];

const GREEK = ['Α α Alpha', 'Β β Beta', 'Γ γ Gamma', 'Δ δ Delta', 'Ε ε Epsilon', 'Ζ ζ Zeta', 'Η η Eta', 'Θ θ Theta', 'Λ λ Lambda', 'Μ μ Mu', 'Π π Pi', 'Ρ ρ Rho', 'Σ σ Sigma', 'Τ τ Tau', 'Φ φ Phi', 'Ω ω Omega'];

function toRoman(n: number): string {
  if (n <= 0 || n >= 4000 || !Number.isInteger(n)) return 'Enter integer 1..3999';
  const map: Array<[number, string]> = [[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']];
  let rem = n, out = '';
  for (const [v, s] of map) while (rem >= v) { out += s; rem -= v; }
  return out;
}

interface FormulaItem { id: string; kind: 'ref_formula'; title: string; expr: string; }

const DatasetFooter: React.FC<{source: string}> = ({source}) => (
  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-500 flex justify-between">
    <span>Dataset Source: {source}</span>
    <span>Bundle Version: v1.0.0 (Offline Snapshot)</span>
  </div>
);

const SciMathRefTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [romanNum, setRomanNum] = useState('2026');
  const [formulas, setFormulas] = useState<FormulaItem[]>([]);
  const [fTitle, setFTitle] = useState('');
  const [fExpr, setFExpr] = useState('');

  useEffect(() => {
    dbGetAll<FormulaItem>('toolState').then((all) => setFormulas(all.filter((x) => x.kind === 'ref_formula')));
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center gap-3">
          <span className="font-bold">Roman Numeral Converter:</span>
          <input type="number" value={romanNum} onChange={(e) => setRomanNum(e.target.value)} className="w-28 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <strong className="font-mono text-base">{toRoman(Number(romanNum))}</strong>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">SI Prefixes</h3>
            <div className="grid grid-cols-3 gap-1.5 font-mono">
              {SI_PREFIXES.map(([sym, name, exp]) => <div key={sym} className="p-1.5 rounded bg-slate-50 dark:bg-slate-950">{sym} · {name} · {exp}</div>)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">CODATA Constants &amp; Greek Symbols</h3>
            <div className="space-y-1 font-mono">
              {CODATA.map(([k, v]) => <div key={k} className="flex justify-between"><span>{k}</span><strong>{v}</strong></div>)}
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2 font-mono">{GREEK.map((g) => <span key={g} className="px-2 py-0.5 rounded bg-slate-50 dark:bg-slate-950">{g}</span>)}</div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Mathematical Symbols Reference</h3>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 font-mono">
            {MATH_SYMBOLS.map(([sym, desc]) => <div key={sym} className="p-1.5 rounded bg-slate-50 dark:bg-slate-950"><strong className="text-sm mr-1">{sym}</strong>{desc}</div>)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">Custom Formula Sheet Builder</h3>
            <button type="button" onClick={() => downloadText(formulas.map((f) => `${f.title}: ${f.expr}`).join('\n'), 'formula-sheet.txt')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export .txt</button>
          </div>
          <div className="flex flex-wrap gap-2">
            <input value={fTitle} onChange={(e) => setFTitle(e.target.value)} placeholder="Formula name (e.g. Kinetic Energy)" className="flex-1 min-w-[160px] h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={fExpr} onChange={(e) => setFExpr(e.target.value)} placeholder="Expression (e.g. E = ½mv²)" className="flex-1 min-w-[160px] h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={async () => { if (!fTitle.trim() || !fExpr.trim()) return; const rec: FormulaItem = {id: `frm_${Date.now()}`, kind: 'ref_formula', title: fTitle.trim(), expr: fExpr.trim()}; await dbPut('toolState', rec); setFormulas((p) => [rec, ...p]); setFTitle(''); setFExpr(''); }} className="h-8 px-3 rounded bg-blue-600 text-white font-medium">Pin Formula</button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {formulas.map((f) => (
              <div key={f.id} className="py-1.5 flex justify-between font-mono">
                <span><strong>{f.title}:</strong> {f.expr}</span>
                <button type="button" onClick={async () => { await dbDelete('toolState', f.id); setFormulas((p) => p.filter((x) => x.id !== f.id)); }} className="text-rose-600">Delete</button>
              </div>
            ))}
          </div>
          <DatasetFooter source="CODATA 2022 · BIPM SI 9th Ed" />
        </div>
      </div>
    </ToolShell>
  );
};

const NATO = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel', 'India', 'Juliett', 'Kilo', 'Lima', 'Mike', 'November', 'Oscar', 'Papa', 'Quebec', 'Romeo', 'Sierra', 'Tango', 'Uniform', 'Victor', 'Whiskey', 'X-ray', 'Yankee', 'Zulu'];
const MORSE_REF: Array<[string, string]> = [['A','.-'],['B','-...'],['C','-.-.'],['D','-..'],['E','.'],['F','..-.'],['G','--.'],['H','....'],['I','..'],['J','.---'],['K','-.-'],['L','.-..'],['M','--'],['N','-.'],['O','---'],['P','.--.'],['Q','--.-'],['R','.-.'],['S','...'],['T','-'],['U','..-'],['V','...-'],['W','.--'],['X','-..-'],['Y','-.--'],['Z','--..']];
const BRAILLE_REF: Array<[string, string]> = [['A','⠁'],['B','⠃'],['C','⠉'],['D','⠙'],['E','⠑'],['F','⠋'],['G','⠛'],['H','⠓'],['I','⠊'],['J','⠚'],['K','⠅'],['L','⠇'],['M','⠍'],['N','⠝'],['O','⠕'],['P','⠏'],['Q','⠟'],['R','⠗'],['S','⠎'],['T','⠞'],['U','⠥'],['V','⠧'],['W','⠺'],['X','⠭'],['Y','⠽'],['Z','⠵']];
const RESISTOR_CHART = [
  ['Black', '0', '×1', '—', '#111827'],
  ['Brown', '1', '×10', '±1%', '#78350f'],
  ['Red', '2', '×100', '±2%', '#dc2626'],
  ['Orange', '3', '×1k', '—', '#ea580c'],
  ['Yellow', '4', '×10k', '—', '#eab308'],
  ['Green', '5', '×100k', '±0.5%', '#16a34a'],
  ['Blue', '6', '×1M', '±0.25%', '#2563eb'],
  ['Violet', '7', '×10M', '±0.1%', '#7c3aed'],
  ['Grey', '8', '×100M', '±0.05%', '#6b7280'],
  ['White', '9', '×1G', '—', '#f8fafc'],
  ['Gold', '—', '×0.1', '±5%', '#d97706'],
  ['Silver', '—', '×0.01', '±10%', '#cbd5e1'],
];
const IEC_SYMBOLS = [
  ['R', 'Resistor (Zigzag / IEC Rectangle)', 'Ω (Ohm)'],
  ['C', 'Capacitor (Parallel Plates)', 'F (Farad)'],
  ['L', 'Inductor (Coiled Winding)', 'H (Henry)'],
  ['D', 'Diode / LED (Triangle + Bar)', 'Forward V_f'],
  ['GND', 'Earth / Chassis Ground (3 bars)', '0 V Reference'],
  ['SW', 'SPST / SPDT Switch', 'Open / Closed'],
  ['F', 'Fuse (Inline Overcurrent)', 'Max A Rating'],
];

const CodesRefTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => (
  <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">NATO Phonetic Alphabet</h3>
          <div className="grid grid-cols-2 gap-1.5 font-mono">{NATO.map((w) => <div key={w} className="p-1.5 rounded bg-slate-50 dark:bg-slate-950"><strong>{w[0]}</strong> — {w}</div>)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Morse Code Chart</h3>
          <div className="grid grid-cols-3 gap-1.5 font-mono">{MORSE_REF.map(([c, m]) => <div key={c} className="p-1.5 rounded bg-slate-50 dark:bg-slate-950"><strong>{c}</strong> {m}</div>)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Braille Alphabet (Grade 1)</h3>
          <div className="grid grid-cols-4 gap-1.5 font-mono">{BRAILLE_REF.map(([c, b]) => <div key={c} className="p-1.5 rounded bg-slate-50 dark:bg-slate-950 text-center"><strong>{c}</strong> <span className="text-base">{b}</span></div>)}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">IEC 60062 Resistor Color Code Chart</h3>
          <div className="grid grid-cols-2 gap-1.5 font-mono">
            {RESISTOR_CHART.map(([col, dig, mul, tol, hex]) => (
              <div key={col} className="p-1.5 rounded bg-slate-50 dark:bg-slate-950 flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-sm border border-slate-400 shrink-0" style={{backgroundColor: hex}} />
                <span><strong>{col}</strong>: {dig} · {mul} · {tol}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">IEC / IEEE Electrical Schematic Symbols</h3>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
            {IEC_SYMBOLS.map(([code, desc, unit]) => (
              <div key={code} className="py-1.5 flex justify-between"><span><strong>[{code}]</strong> {desc}</span><span className="text-slate-500">{unit}</span></div>
            ))}
          </div>
          <DatasetFooter source="ITU-R Morse · ICAO NATO · IEC 60062/60617" />
        </div>
      </div>
    </div>
  </ToolShell>
);

export const WORLD_DATA: Array<[string, string, string, string, string, string, string, string]> = [
  ['US', '🇺🇸 United States', 'Washington, D.C.', 'Americas', 'UTC-10..UTC-4', '+1', 'USD', 'JFK / LAX / ORD'],
  ['CA', '🇨🇦 Canada', 'Ottawa', 'Americas', 'UTC-8..UTC-3:30', '+1', 'CAD', 'YYZ / YVR / YUL'],
  ['MX', '🇲🇽 Mexico', 'Mexico City', 'Americas', 'UTC-8..UTC-5', '+52', 'MXN', 'MEX / CUN / GDL'],
  ['BR', '🇧🇷 Brazil', 'Brasília', 'Americas', 'UTC-5..UTC-2', '+55', 'BRL', 'GRU / GIG / BSB'],
  ['AR', '🇦🇷 Argentina', 'Buenos Aires', 'Americas', 'UTC-3', '+54', 'ARS', 'EZE / AEP'],
  ['CL', '🇨🇱 Chile', 'Santiago', 'Americas', 'UTC-4 / -3', '+56', 'CLP', 'SCL'],
  ['CO', '🇨🇴 Colombia', 'Bogotá', 'Americas', 'UTC-5', '+57', 'COP', 'BOG / MDE'],
  ['PE', '🇵🇪 Peru', 'Lima', 'Americas', 'UTC-5', '+51', 'PEN', 'LIM'],
  ['GB', '🇬🇧 United Kingdom', 'London', 'Europe', 'UTC+0 / +1', '+44', 'GBP', 'LHR / LGW / MAN'],
  ['IE', '🇮🇪 Ireland', 'Dublin', 'Europe', 'UTC+0 / +1', '+353', 'EUR', 'DUB / SNN'],
  ['FR', '🇫🇷 France', 'Paris', 'Europe', 'UTC+1 / +2', '+33', 'EUR', 'CDG / ORY / NCE'],
  ['DE', '🇩🇪 Germany', 'Berlin', 'Europe', 'UTC+1 / +2', '+49', 'EUR', 'FRA / MUC / BER'],
  ['ES', '🇪🇸 Spain', 'Madrid', 'Europe', 'UTC+1 / +2', '+34', 'EUR', 'MAD / BCN'],
  ['PT', '🇵🇹 Portugal', 'Lisbon', 'Europe', 'UTC+0 / +1', '+351', 'EUR', 'LIS / OPO'],
  ['IT', '🇮🇹 Italy', 'Rome', 'Europe', 'UTC+1 / +2', '+39', 'EUR', 'FCO / MXP'],
  ['NL', '🇳🇱 Netherlands', 'Amsterdam', 'Europe', 'UTC+1 / +2', '+31', 'EUR', 'AMS'],
  ['BE', '🇧🇪 Belgium', 'Brussels', 'Europe', 'UTC+1 / +2', '+32', 'EUR', 'BRU'],
  ['CH', '🇨🇭 Switzerland', 'Bern', 'Europe', 'UTC+1 / +2', '+41', 'CHF', 'ZRH / GVA'],
  ['AT', '🇦🇹 Austria', 'Vienna', 'Europe', 'UTC+1 / +2', '+43', 'EUR', 'VIE'],
  ['PL', '🇵🇱 Poland', 'Warsaw', 'Europe', 'UTC+1 / +2', '+48', 'PLN', 'WAW / KRK'],
  ['SE', '🇸🇪 Sweden', 'Stockholm', 'Europe', 'UTC+1 / +2', '+46', 'SEK', 'ARN / GOT'],
  ['NO', '🇳🇴 Norway', 'Oslo', 'Europe', 'UTC+1 / +2', '+47', 'NOK', 'OSL / BGO'],
  ['DK', '🇩🇰 Denmark', 'Copenhagen', 'Europe', 'UTC+1 / +2', '+45', 'DKK', 'CPH'],
  ['FI', '🇫🇮 Finland', 'Helsinki', 'Europe', 'UTC+2 / +3', '+358', 'EUR', 'HEL'],
  ['GR', '🇬🇷 Greece', 'Athens', 'Europe', 'UTC+2 / +3', '+30', 'EUR', 'ATH / SKG'],
  ['TR', '🇹🇷 Turkey', 'Ankara', 'Europe/Asia', 'UTC+3', '+90', 'TRY', 'IST / SAW / ESB'],
  ['IN', '🇮🇳 India', 'New Delhi', 'Asia', 'UTC+5:30', '+91', 'INR', 'DEL / BOM / BLR'],
  ['CN', '🇨🇳 China', 'Beijing', 'Asia', 'UTC+8', '+86', 'CNY', 'PEK / PVG / CAN'],
  ['JP', '🇯🇵 Japan', 'Tokyo', 'Asia', 'UTC+9', '+81', 'JPY', 'HND / NRT / KIX'],
  ['KR', '🇰🇷 South Korea', 'Seoul', 'Asia', 'UTC+9', '+82', 'KRW', 'ICN / GMP'],
  ['SG', '🇸🇬 Singapore', 'Singapore', 'Asia', 'UTC+8', '+65', 'SGD', 'SIN'],
  ['MY', '🇲🇾 Malaysia', 'Kuala Lumpur', 'Asia', 'UTC+8', '+60', 'MYR', 'KUL'],
  ['TH', '🇹🇭 Thailand', 'Bangkok', 'Asia', 'UTC+7', '+66', 'THB', 'BKK / DMK'],
  ['VN', '🇻🇳 Vietnam', 'Hanoi', 'Asia', 'UTC+7', '+84', 'VND', 'HAN / SGN'],
  ['ID', '🇮🇩 Indonesia', 'Jakarta', 'Asia', 'UTC+7..UTC+9', '+62', 'IDR', 'CGK / DPS'],
  ['PH', '🇵🇭 Philippines', 'Manila', 'Asia', 'UTC+8', '+63', 'PHP', 'MNL / CEB'],
  ['PK', '🇵🇰 Pakistan', 'Islamabad', 'Asia', 'UTC+5', '+92', 'PKR', 'ISB / KHI / LHE'],
  ['BD', '🇧🇩 Bangladesh', 'Dhaka', 'Asia', 'UTC+6', '+880', 'BDT', 'DAC'],
  ['AE', '🇦🇪 United Arab Emirates', 'Abu Dhabi', 'Middle East', 'UTC+4', '+971', 'AED', 'DXB / AUH'],
  ['SA', '🇸🇦 Saudi Arabia', 'Riyadh', 'Middle East', 'UTC+3', '+966', 'SAR', 'RUH / JED'],
  ['QA', '🇶🇦 Qatar', 'Doha', 'Middle East', 'UTC+3', '+974', 'QAR', 'DOH'],
  ['IL', '🇮🇱 Israel', 'Jerusalem', 'Middle East', 'UTC+2 / +3', '+972', 'ILS', 'TLV'],
  ['EG', '🇪🇬 Egypt', 'Cairo', 'Africa', 'UTC+2', '+20', 'EGP', 'CAI / HRG'],
  ['ZA', '🇿🇦 South Africa', 'Pretoria', 'Africa', 'UTC+2', '+27', 'ZAR', 'JNB / CPT'],
  ['NG', '🇳🇬 Nigeria', 'Abuja', 'Africa', 'UTC+1', '+234', 'NGN', 'LOS / ABV'],
  ['KE', '🇰🇪 Kenya', 'Nairobi', 'Africa', 'UTC+3', '+254', 'KES', 'NBO'],
  ['MA', '🇲🇦 Morocco', 'Rabat', 'Africa', 'UTC+1', '+212', 'MAD', 'CMN / RAK'],
  ['ET', '🇪🇹 Ethiopia', 'Addis Ababa', 'Africa', 'UTC+3', '+251', 'ETB', 'ADD'],
  ['AU', '🇦🇺 Australia', 'Canberra', 'Oceania', 'UTC+8..UTC+11', '+61', 'AUD', 'SYD / MEL / BNE'],
  ['NZ', '🇳🇿 New Zealand', 'Wellington', 'Oceania', 'UTC+12 / +13', '+64', 'NZD', 'AKL / WLG'],
];

const WorldRefTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('All');
  const regions = ['All', 'Americas', 'Europe', 'Asia', 'Middle East', 'Africa', 'Oceania'];
  const filtered = WORLD_DATA.filter((r) => {
    const regOk = region === 'All' || r[3].includes(region);
    const qOk = !q || r.some((c) => c.toLowerCase().includes(q.toLowerCase()));
    return regOk && qOk;
  });
  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-3 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${WORLD_DATA.length} countries by ISO, flag, capital, timezone, currency, dial, IATA...`} className="flex-1 min-w-[220px] h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <div className="flex flex-wrap gap-1">
            {regions.map((reg) => (
              <button key={reg} type="button" onClick={() => setRegion(reg)} className={`px-2.5 py-1.5 rounded-lg border ${region === reg ? 'bg-blue-600 text-white border-transparent font-medium' : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'}`}>{reg}</button>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto max-h-[540px] overflow-y-auto">
          <table className="w-full text-left">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="p-3">ISO</th><th className="p-3">Country</th><th className="p-3">Capital</th><th className="p-3">Region</th><th className="p-3">Time Zone</th><th className="p-3">Dial</th><th className="p-3">Currency</th><th className="p-3">Airports</th></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
              {filtered.map(([iso, co, ca, reg, tz, d, cur, air]) => (
                <tr key={iso}><td className="p-3 font-bold">{iso}</td><td className="p-3 font-sans font-semibold">{co}</td><td className="p-3 font-sans">{ca}</td><td className="p-3 font-sans">{reg}</td><td className="p-3">{tz}</td><td className="p-3">{d}</td><td className="p-3">{cur}</td><td className="p-3">{air}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <DatasetFooter source="ISO 3166-1 · ISO 4217 · ITU E.164 · IATA" />
      </div>
    </ToolShell>
  );
};

const TECH_REFS = [
  ['.pdf', 'application/pdf', 'Portable Document Format (ISO 32000)'],
  ['.json', 'application/json', 'JavaScript Object Notation'],
  ['.csv', 'text/csv', 'Comma-Separated Values tabular text'],
  ['.webp', 'image/webp', 'Modern lossy/lossless raster web image'],
  ['.svg', 'image/svg+xml', 'Scalable Vector Graphics XML'],
  ['.zip', 'application/zip', 'PKZIP compressed archive'],
  ['Port 22 / 53 / 80 / 443', 'TCP/UDP', 'SSH (22), DNS (53), HTTP (80), HTTPS (443)'],
  ['Port 3306 / 5432 / 6379', 'TCP', 'MySQL (3306), PostgreSQL (5432), Redis (6379)'],
  ['HTTP 200 / 301 / 404 / 500', 'HTTP Status', 'OK / Moved Permanently / Not Found / Server Error'],
  ['Ctrl+K / Cmd+K', 'Shortcut', 'Common quick command / search palette'],
  ['Wash 30°C / Iron • / No Bleach', 'Laundry Icons', 'Gentle cold wash / Low heat iron (<110°C) / Non-chlorine'],
];

interface GlossaryCard { id: string; kind: 'ref_glossary'; term: string; def: string; }

const TechStudyRefTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [q, setQ] = useState('');
  const [cards, setCards] = useState<GlossaryCard[]>([]);
  const [term, setTerm] = useState('');
  const [def, setDef] = useState('');
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    dbGetAll<GlossaryCard>('toolState').then((all) => setCards(all.filter((x) => x.kind === 'ref_glossary')));
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search extensions, MIME types, ports, HTTP statuses, shortcuts, laundry..." className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {TECH_REFS.filter((r) => !q || r.some((x) => x.toLowerCase().includes(q.toLowerCase()))).map(([k, m, d]) => (
            <div key={k} className="p-3 flex justify-between gap-3"><span className="font-mono font-bold">{k} ({m})</span><span className="text-slate-500">{d}</span></div>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">Custom Glossary &amp; Flash Reference Cards</h3>
          <div className="flex flex-wrap gap-2">
            <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Term or symbol..." className="flex-1 min-w-[140px] h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={def} onChange={(e) => setDef(e.target.value)} placeholder="Definition / note..." className="flex-1 min-w-[180px] h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => { if (!term.trim() || !def.trim()) return; const rec: GlossaryCard = {id: `gls_${Date.now()}`, kind: 'ref_glossary', term: term.trim(), def: def.trim()}; await dbPut('toolState', rec); setCards((p) => [rec, ...p]); setTerm(''); setDef(''); }} className="h-8 px-3 rounded bg-blue-600 text-white font-medium">Save Card</button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {cards.map((c) => (
              <div key={c.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-1">
                <div className="flex justify-between items-center">
                  <strong>{c.term}</strong>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setRevealed((p) => ({...p, [c.id]: !p[c.id]}))} className="text-blue-600">{revealed[c.id] ? 'Hide' : 'Flip'}</button>
                    <button type="button" onClick={async () => { await dbDelete('toolState', c.id); setCards((p) => p.filter((x) => x.id !== c.id)); }} className="text-rose-600">Delete</button>
                  </div>
                </div>
                {revealed[c.id] && <div className="text-slate-600 dark:text-slate-300">{c.def}</div>}
              </div>
            ))}
          </div>
          <DatasetFooter source="IANA Media Types & Ports · RFC 9110" />
        </div>
      </div>
    </ToolShell>
  );
};

export default function Suite28Reference(props: ToolComponentProps) {
  switch (props.tool.componentKey) {
    case 's28-scimath': return <SciMathRefTool {...props} />;
    case 's28-codes': return <CodesRefTool {...props} />;
    case 's28-world': return <WorldRefTool {...props} />;
    case 's28-tech': return <TechStudyRefTool {...props} />;
    default: return <SciMathRefTool {...props} />;
  }
}
