import React from 'react';

export function shuffleWithCrypto<T>(items: readonly T[]): T[] {
  const arr = [...items];
  if (arr.length <= 1) return arr;
  const buf = new Uint32Array(arr.length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(buf);
  }
  for (let i = arr.length - 1; i > 0; i--) {
    const j = buf[i] % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Purely high-level, non-operational educational schematic showing external cartridge
 * museum terminology ONLY (no powder loads, formulas, measurements, or reloading steps).
 */
export const CartridgeAnatomyDiagramSvg: React.FC<{
  selectedPart: string;
  onSelectPart: (partId: string) => void;
}> = ({selectedPart, onSelectPart}) => {
  const active = (id: string) => selectedPart === id;
  return (
    <svg viewBox="0 0 640 240" className="w-full h-auto" role="img" aria-label="Educational external cartridge terminology diagram">
      <rect x="0" y="0" width="640" height="240" rx="12" fill="currentColor" className="text-slate-50 dark:text-slate-950" />
      <text x="20" y="26" fontSize="11" fontWeight="700" fill="currentColor" className="text-slate-500 dark:text-slate-400">
        HIGH-LEVEL EDUCATIONAL TERMINOLOGY SCHEMATIC (NON-OPERATIONAL · NO LOAD/ASSEMBLY DATA)
      </text>

      {/* Base / Rim */}
      <g onClick={() => onSelectPart('rim')} className="cursor-pointer">
        <rect
          x="70"
          y="78"
          width="30"
          height="94"
          rx="4"
          fill={active('rim') ? '#2563eb' : '#d97706'}
          fillOpacity={active('rim') ? 0.35 : 0.25}
          stroke={active('rim') ? '#2563eb' : '#b45309'}
          strokeWidth="2"
        />
        <line x1="85" y1="78" x2="85" y2="54" stroke="#64748b" strokeDasharray="3 2" />
        <text x="50" y="48" fontSize="11" fontWeight="600" fill="currentColor" className="text-slate-800 dark:text-slate-200">
          Headstamp / Rim
        </text>
      </g>

      {/* Primer Pocket concept */}
      <g onClick={() => onSelectPart('primer')} className="cursor-pointer">
        <circle
          cx="85"
          cy="125"
          r="15"
          fill={active('primer') ? '#2563eb' : '#64748b'}
          fillOpacity={active('primer') ? 0.4 : 0.25}
          stroke={active('primer') ? '#2563eb' : '#475569'}
          strokeWidth="2"
        />
        <line x1="85" y1="140" x2="85" y2="196" stroke="#64748b" strokeDasharray="3 2" />
        <text x="28" y="212" fontSize="11" fontWeight="600" fill="currentColor" className="text-slate-800 dark:text-slate-200">
          Primer Base Concept
        </text>
      </g>

      {/* Outer Case / Body */}
      <g onClick={() => onSelectPart('case')} className="cursor-pointer">
        <path
          d="M100,82 L310,82 L365,98 L405,98 L405,152 L365,152 L310,168 L100,168 Z"
          fill={active('case') ? '#2563eb' : '#eab308'}
          fillOpacity={active('case') ? 0.28 : 0.2}
          stroke={active('case') ? '#2563eb' : '#ca8a04'}
          strokeWidth="2"
        />
        <line x1="220" y1="82" x2="220" y2="54" stroke="#64748b" strokeDasharray="3 2" />
        <text x="175" y="48" fontSize="11" fontWeight="600" fill="currentColor" className="text-slate-800 dark:text-slate-200">
          Outer Case (Body & Neck)
        </text>
      </g>

      {/* Internal containment label (educational non-chemical) */}
      <g onClick={() => onSelectPart('propellant')} className="cursor-pointer">
        <rect
          x="130"
          y="102"
          width="175"
          height="46"
          rx="6"
          fill={active('propellant') ? '#2563eb' : '#94a3b8'}
          fillOpacity={0.18}
          stroke={active('propellant') ? '#2563eb' : '#64748b'}
          strokeDasharray="4 3"
          strokeWidth="1.5"
        />
        <text x="148" y="129" fontSize="11" fontWeight="600" fill="currentColor" className="text-slate-700 dark:text-slate-300">
          Propellant Chamber (Concept)
        </text>
      </g>

      {/* Projectile external silhouette */}
      <g onClick={() => onSelectPart('projectile')} className="cursor-pointer">
        <path
          d="M405,99 L470,101 C515,103 552,115 568,125 C552,135 515,147 470,149 L405,151 Z"
          fill={active('projectile') ? '#2563eb' : '#ea580c'}
          fillOpacity={active('projectile') ? 0.35 : 0.25}
          stroke={active('projectile') ? '#2563eb' : '#c2410c'}
          strokeWidth="2"
        />
        <line x1="485" y1="102" x2="485" y2="54" stroke="#64748b" strokeDasharray="3 2" />
        <text x="430" y="48" fontSize="11" fontWeight="600" fill="currentColor" className="text-slate-800 dark:text-slate-200">
          Projectile / Bullet Profile
        </text>
      </g>
    </svg>
  );
};

/**
 * Purely high-level museum silhouette outlines for historical weapon education (#2431).
 */
export const HistoricalSilhouetteSvg: React.FC<{
  eraKey: 'handgonne' | 'matchlock' | 'flintlock' | 'revolver' | 'bolt-rifle' | 'artillery';
  label: string;
}> = ({eraKey, label}) => {
  return (
    <svg viewBox="0 0 560 150" className="w-full h-auto" role="img" aria-label={label}>
      <rect x="0" y="0" width="560" height="150" rx="10" fill="currentColor" className="text-slate-100 dark:text-slate-900" />
      {eraKey === 'handgonne' && (
        <g fill="none" stroke="currentColor" strokeWidth="3" className="text-slate-700 dark:text-slate-200">
          <rect x="280" y="58" width="160" height="22" rx="4" fill="#64748b" fillOpacity="0.25" />
          <line x1="80" y1="69" x2="280" y2="69" strokeWidth="7" strokeLinecap="round" />
          <circle cx="300" cy="54" r="3" fill="#d97706" stroke="none" />
        </g>
      )}
      {eraKey === 'matchlock' && (
        <g fill="none" stroke="currentColor" strokeWidth="2.5" className="text-slate-700 dark:text-slate-200">
          <path d="M55,95 L155,70 L465,64 L465,73 L165,86 L95,112 Z" fill="#64748b" fillOpacity="0.22" />
          <path d="M180,75 C186,55 204,54 206,66" stroke="#d97706" strokeWidth="3" />
        </g>
      )}
      {eraKey === 'flintlock' && (
        <g fill="none" stroke="currentColor" strokeWidth="2.5" className="text-slate-700 dark:text-slate-200">
          <path d="M50,96 L155,68 L480,62 L480,70 L170,84 L86,112 Z" fill="#64748b" fillOpacity="0.22" />
          <path d="M185,72 L195,50 L215,52 L212,68" stroke="#2563eb" strokeWidth="2.5" />
        </g>
      )}
      {eraKey === 'revolver' && (
        <g fill="none" stroke="currentColor" strokeWidth="2.5" className="text-slate-700 dark:text-slate-200">
          <path d="M125,120 L150,74 L210,58 L410,58 L410,72 L245,72 L240,104 L195,94 L168,125 Z" fill="#64748b" fillOpacity="0.22" />
          <rect x="215" y="54" width="52" height="36" rx="4" fill="#2563eb" fillOpacity="0.18" />
        </g>
      )}
      {eraKey === 'bolt-rifle' && (
        <g fill="none" stroke="currentColor" strokeWidth="2.5" className="text-slate-700 dark:text-slate-200">
          <path d="M48,100 L158,68 L492,62 L492,69 L185,84 L92,110 Z" fill="#64748b" fillOpacity="0.22" />
          <line x1="205" y1="67" x2="205" y2="50" stroke="#2563eb" strokeWidth="3" />
          <circle cx="205" cy="48" r="4" fill="#2563eb" />
        </g>
      )}
      {eraKey === 'artillery' && (
        <g fill="none" stroke="currentColor" strokeWidth="2.5" className="text-slate-700 dark:text-slate-200">
          <path d="M160,82 L415,44 L420,56 L168,94 Z" fill="#64748b" fillOpacity="0.24" />
          <line x1="115" y1="120" x2="245" y2="85" strokeWidth="5" />
          <circle cx="245" cy="88" r="32" fill="#2563eb" fillOpacity="0.14" />
          <circle cx="245" cy="88" r="7" />
        </g>
      )}
      <text x="20" y="138" fontSize="11" fontWeight="600" fill="currentColor" className="text-slate-500 dark:text-slate-400">
        {label} — High-Level Museum Educational Silhouette (Non-Operational)
      </text>
    </svg>
  );
};

export const WeaponEvolutionTimelineSvg: React.FC<{
  items: Array<{year: number; label: string}>;
  activeYear?: number;
  onSelectYear?: (year: number) => void;
}> = ({items, activeYear, onSelectYear}) => {
  if (!items.length) return null;
  const minY = Math.min(...items.map((i) => i.year));
  const maxY = Math.max(minY + 1, ...items.map((i) => i.year));
  return (
    <svg viewBox="0 0 640 120" className="w-full h-auto" role="img" aria-label="Historical chronology chart">
      <line x1="36" y1="60" x2="604" y2="60" stroke="#94a3b8" strokeWidth="2" />
      {items.map((it, idx) => {
        const x = 36 + ((it.year - minY) / (maxY - minY)) * 568;
        const isUp = idx % 2 === 0;
        const active = activeYear === it.year;
        return (
          <g key={`${it.year}-${idx}`} onClick={() => onSelectYear?.(it.year)} className="cursor-pointer">
            <line x1={x} y1="60" x2={x} y2={isUp ? 34 : 86} stroke={active ? '#2563eb' : '#64748b'} strokeWidth="1.5" />
            <circle cx={x} cy="60" r={active ? 6 : 4.5} fill={active ? '#2563eb' : '#0f172a'} stroke="#ffffff" strokeWidth="1.5" />
            <text x={x} y={isUp ? 25 : 102} textAnchor="middle" fontSize="9.5" fontWeight={active ? '700' : '500'} fill="currentColor" className="text-slate-700 dark:text-slate-200 font-mono">
              {it.year}
            </text>
          </g>
        );
      })}
    </svg>
  );
};
