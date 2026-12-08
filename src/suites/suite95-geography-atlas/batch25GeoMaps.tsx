import React from 'react';
import {COUNTRIES, TECTONIC_PLATES, type CountryEntry} from './batch25GeoData';

// Equirectangular projection helper: viewBox 720 x 360 -> lon [-180..180], lat [90..-90]
export function projectEquirect(lat: number, lon: number): {x: number; y: number} {
  return {
    x: ((lon + 180) / 360) * 720,
    y: ((90 - lat) / 180) * 360,
  };
}

// Simplified schematic continental outlines (Natural Earth generalized public-domain reference silhouettes)
const CONTINENT_PATHS: Array<{name: string; d: string; fill: string}> = [
  {name: 'North America', d: 'M82,58 L148,46 L212,48 L242,72 L222,94 L204,116 L186,136 L176,156 L160,152 L138,130 L114,104 L92,82 Z', fill: '#cbd5e1'},
  {name: 'Greenland', d: 'M242,26 L282,22 L292,46 L264,56 L246,44 Z', fill: '#e2e8f0'},
  {name: 'South America', d: 'M200,162 L236,166 L274,196 L266,232 L244,264 L228,296 L214,296 L208,242 L196,198 Z', fill: '#cbd5e1'},
  {name: 'Europe', d: 'M336,52 L390,46 L422,56 L420,92 L396,102 L360,104 L340,94 L334,74 Z', fill: '#cbd5e1'},
  {name: 'Africa', d: 'M334,112 L386,108 L432,126 L452,166 L428,216 L402,250 L376,246 L364,200 L330,170 L322,140 Z', fill: '#cbd5e1'},
  {name: 'Asia', d: 'M424,48 L560,44 L646,66 L628,110 L592,132 L566,158 L534,162 L512,178 L494,162 L468,144 L434,126 L422,90 Z', fill: '#cbd5e1'},
  {name: 'Australia / Oceania', d: 'M562,216 L624,214 L642,248 L612,268 L568,262 L556,236 Z', fill: '#cbd5e1'},
  {name: 'Antarctica', d: 'M120,330 L600,330 L618,354 L104,354 Z', fill: '#e2e8f0'},
];

export const WorldAtlasSvg: React.FC<{
  selectedIso?: string;
  onSelectCountry?: (c: CountryEntry) => void;
  zoom?: number;
  highlightContinent?: string;
  hideLabels?: boolean;
}> = ({selectedIso, onSelectCountry, zoom = 1, highlightContinent, hideLabels = false}) => {
  const vbW = 720 / Math.max(1, zoom);
  const vbH = 360 / Math.max(1, zoom);
  const selected = COUNTRIES.find((c) => c.iso2 === selectedIso);
  let vx = (720 - vbW) / 2;
  let vy = (360 - vbH) / 2;
  if (selected && zoom > 1) {
    const pt = projectEquirect(selected.lat, selected.lon);
    vx = Math.max(0, Math.min(720 - vbW, pt.x - vbW / 2));
    vy = Math.max(0, Math.min(360 - vbH, pt.y - vbH / 2));
  }

  return (
    <svg viewBox={`${vx} ${vy} ${vbW} ${vbH}`} className="w-full h-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-sky-50/70 dark:bg-slate-950" role="img" aria-label="Interactive equirectangular world atlas map">
      {/* Graticules */}
      {[-60, -30, 0, 30, 60].map((lat) => {
        const y = projectEquirect(lat, 0).y;
        return (
          <line
            key={`lat-${lat}`}
            x1={0}
            y1={y}
            x2={720}
            y2={y}
            stroke={lat === 0 ? '#0ea5e9' : '#94a3b8'}
            strokeWidth={lat === 0 ? 1.1 : 0.6}
            strokeDasharray={lat === 0 ? undefined : '4 4'}
            strokeOpacity={0.5}
          />
        );
      })}
      {[-120, -60, 0, 60, 120].map((lon) => {
        const x = projectEquirect(0, lon).x;
        return (
          <line
            key={`lon-${lon}`}
            x1={x}
            y1={0}
            x2={x}
            y2={360}
            stroke={lon === 0 ? '#0ea5e9' : '#94a3b8'}
            strokeWidth={lon === 0 ? 1.1 : 0.6}
            strokeDasharray={lon === 0 ? undefined : '4 4'}
            strokeOpacity={0.5}
          />
        );
      })}

      {/* Landmasses */}
      {CONTINENT_PATHS.map((cp) => (
        <path
          key={cp.name}
          d={cp.d}
          fill={highlightContinent && cp.name.includes(highlightContinent.split(' ')[0]) ? '#93c5fd' : cp.fill}
          className="dark:opacity-35 transition-colors"
          stroke="#64748b"
          strokeWidth="0.9"
        />
      ))}

      {/* Country Markers */}
      {COUNTRIES.map((c) => {
        const {x, y} = projectEquirect(c.lat, c.lon);
        const isSel = c.iso2 === selectedIso;
        return (
          <g key={c.iso2} onClick={() => onSelectCountry?.(c)} className="cursor-pointer">
            <circle cx={x} cy={y} r={isSel ? 6 : 3.8} fill={isSel ? '#2563eb' : '#0f172a'} stroke="#ffffff" strokeWidth="1.2" />
            {(!hideLabels || isSel) && (
              <text x={x + 6} y={y + 3} fontSize={isSel ? 9.5 : 7.2} fontWeight={isSel ? '700' : '500'} fill="currentColor" className="text-slate-800 dark:text-slate-100 select-none">
                {hideLabels ? c.iso2 : c.name}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};

export const CountryFlagSvg: React.FC<{iso2: string; name: string}> = ({iso2, name}) => {
  switch (iso2) {
    case 'IN':
      return (
        <svg viewBox="0 0 90 60" className="w-full h-auto rounded border border-slate-200 dark:border-slate-700" role="img" aria-label={`Flag of ${name}`}>
          <rect width="90" height="20" y="0" fill="#FF9933" />
          <rect width="90" height="20" y="20" fill="#FFFFFF" />
          <rect width="90" height="20" y="40" fill="#138808" />
          <circle cx="45" cy="30" r="8" fill="none" stroke="#000080" strokeWidth="1.3" />
          <circle cx="45" cy="30" r="2" fill="#000080" />
        </svg>
      );
    case 'JP':
      return (
        <svg viewBox="0 0 90 60" className="w-full h-auto rounded border border-slate-200 dark:border-slate-700" role="img" aria-label={`Flag of ${name}`}>
          <rect width="90" height="60" fill="#FFFFFF" />
          <circle cx="45" cy="30" r="16" fill="#BC002D" />
        </svg>
      );
    case 'FR':
      return (
        <svg viewBox="0 0 90 60" className="w-full h-auto rounded border border-slate-200 dark:border-slate-700" role="img" aria-label={`Flag of ${name}`}>
          <rect width="30" height="60" x="0" fill="#0055A4" />
          <rect width="30" height="60" x="30" fill="#FFFFFF" />
          <rect width="30" height="60" x="60" fill="#EF4135" />
        </svg>
      );
    case 'DE':
      return (
        <svg viewBox="0 0 90 60" className="w-full h-auto rounded border border-slate-200 dark:border-slate-700" role="img" aria-label={`Flag of ${name}`}>
          <rect width="90" height="20" y="0" fill="#000000" />
          <rect width="90" height="20" y="20" fill="#DD0000" />
          <rect width="90" height="20" y="40" fill="#FFCE00" />
        </svg>
      );
    case 'IT':
      return (
        <svg viewBox="0 0 90 60" className="w-full h-auto rounded border border-slate-200 dark:border-slate-700" role="img" aria-label={`Flag of ${name}`}>
          <rect width="30" height="60" x="0" fill="#009246" />
          <rect width="30" height="60" x="30" fill="#FFFFFF" />
          <rect width="30" height="60" x="60" fill="#CE2B37" />
        </svg>
      );
    case 'BD':
      return (
        <svg viewBox="0 0 90 60" className="w-full h-auto rounded border border-slate-200 dark:border-slate-700" role="img" aria-label={`Flag of ${name}`}>
          <rect width="90" height="60" fill="#006A4E" />
          <circle cx="40" cy="30" r="16" fill="#F42A41" />
        </svg>
      );
    case 'CH':
      return (
        <svg viewBox="0 0 90 60" className="w-full h-auto rounded border border-slate-200 dark:border-slate-700" role="img" aria-label={`Flag of ${name}`}>
          <rect width="90" height="60" fill="#FF0000" />
          <rect width="36" height="10" x="27" y="25" fill="#FFFFFF" />
          <rect width="10" height="36" x="40" y="12" fill="#FFFFFF" />
        </svg>
      );
    case 'ID':
      return (
        <svg viewBox="0 0 90 60" className="w-full h-auto rounded border border-slate-200 dark:border-slate-700" role="img" aria-label={`Flag of ${name}`}>
          <rect width="90" height="30" y="0" fill="#CE1126" />
          <rect width="90" height="30" y="30" fill="#FFFFFF" />
        </svg>
      );
    case 'BR':
      return (
        <svg viewBox="0 0 90 60" className="w-full h-auto rounded border border-slate-200 dark:border-slate-700" role="img" aria-label={`Flag of ${name}`}>
          <rect width="90" height="60" fill="#009C3B" />
          <polygon points="45,8 80,30 45,52 10,30" fill="#FFDF00" />
          <circle cx="45" cy="30" r="13" fill="#002776" />
          <path d="M33,28 Q45,33 57,30" stroke="#FFFFFF" strokeWidth="2" fill="none" />
        </svg>
      );
    case 'NP':
      return (
        <svg viewBox="0 0 90 60" className="w-full h-auto rounded border border-slate-200 dark:border-slate-700" role="img" aria-label={`Flag of ${name}`}>
          <rect width="90" height="60" fill="#f8fafc" />
          <polygon points="22,6 60,26 36,26 64,54 22,54" fill="#DC143C" stroke="#003893" strokeWidth="3" />
          <circle cx="33" cy="43" r="4" fill="#FFFFFF" />
          <circle cx="32" cy="21" r="3" fill="#FFFFFF" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 90 60" className="w-full h-auto rounded border border-slate-200 dark:border-slate-700" role="img" aria-label={`Emblem card for ${name}`}>
          <rect width="90" height="60" fill="#0f172a" />
          <rect x="6" y="6" width="78" height="48" fill="none" stroke="#38bdf8" strokeWidth="1.5" />
          <text x="45" y="35" textAnchor="middle" fontSize="18" fontWeight="800" fill="#f8fafc" fontFamily="monospace">
            {iso2}
          </text>
        </svg>
      );
  }
};

export const TectonicPlatesSvg: React.FC<{
  selectedPlateId: string;
  onSelectPlate: (id: string) => void;
}> = ({selectedPlateId, onSelectPlate}) => {
  const coords: Record<string, {x: number; y: number; w: number; h: number}> = {
    'tp-nam': {x: 40, y: 35, w: 190, h: 120},
    'tp-sam': {x: 165, y: 165, w: 120, h: 140},
    'tp-eur': {x: 310, y: 35, w: 300, h: 105},
    'tp-afr': {x: 310, y: 145, w: 145, h: 145},
    'tp-ind': {x: 465, y: 135, w: 90, h: 75},
    'tp-aus': {x: 515, y: 215, w: 130, h: 90},
    'tp-pac': {x: 595, y: 80, w: 105, h: 155},
  };
  return (
    <svg viewBox="0 0 720 340" className="w-full h-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950" role="img" aria-label="Interactive tectonic plates schematic">
      {TECTONIC_PLATES.map((p) => {
        const box = coords[p.id];
        if (!box) return null;
        const active = p.id === selectedPlateId;
        return (
          <g key={p.id} onClick={() => onSelectPlate(p.id)} className="cursor-pointer">
            <rect
              x={box.x}
              y={box.y}
              width={box.w}
              height={box.h}
              rx="10"
              fill={active ? '#2563eb' : '#64748b'}
              fillOpacity={active ? 0.25 : 0.12}
              stroke={active ? '#2563eb' : '#475569'}
              strokeWidth={active ? 2.5 : 1.5}
              strokeDasharray="6 3"
            />
            <text x={box.x + box.w / 2} y={box.y + box.h / 2} textAnchor="middle" fontSize="11" fontWeight="700" fill="currentColor" className="text-slate-800 dark:text-slate-100">
              {p.name}
            </text>
          </g>
        );
      })}
      <text x="16" y="328" fontSize="10" fill="currentColor" className="text-slate-500">
        Schematic lithospheric plate boundaries — dashed lines indicate convergent, divergent, and transform zones.
      </text>
    </svg>
  );
};

export const TopographicMapSvg: React.FC<{
  terrain: 'conical-hill' | 'steep-escarpment' | 'saddle' | 'river-valley';
}> = ({terrain}) => {
  const profiles: Record<string, number[]> = {
    'conical-hill': [100, 200, 300, 400, 500, 400, 300, 200, 100],
    'steep-escarpment': [100, 140, 190, 480, 510, 520, 490, 220, 120],
    saddle: [220, 380, 480, 410, 340, 410, 500, 380, 210],
    'river-valley': [450, 390, 310, 210, 120, 210, 310, 390, 450],
  };
  const elevs = profiles[terrain] || profiles['conical-hill'];
  const polyPoints = elevs.map((e, i) => `${30 + i * 62},${175 - (e / 550) * 115}`).join(' ');

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <svg viewBox="0 0 320 220" className="w-full h-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-amber-50/40 dark:bg-slate-950" role="img" aria-label={`Topographic contour map of ${terrain}`}>
        <line x1="20" y1="110" x2="300" y2="110" stroke="#2563eb" strokeDasharray="4 3" strokeWidth="1.2" />
        <text x="24" y="104" fontSize="9.5" fill="#2563eb" fontWeight="700">
          Cross-section A ─────────── B
        </text>
        {terrain === 'conical-hill' && (
          <g fill="none" stroke="#b45309" strokeWidth="1.6">
            {[90, 72, 54, 36, 18].map((r, i) => (
              <ellipse key={r} cx="160" cy="110" rx={r * 1.1} ry={r * 0.8} />
            ))}
            <text x="160" y="114" textAnchor="middle" fontSize="9" fill="#92400e">
              500m
            </text>
          </g>
        )}
        {terrain === 'steep-escarpment' && (
          <g fill="none" stroke="#b45309" strokeWidth="1.6">
            <ellipse cx="178" cy="110" rx="108" ry="82" />
            <ellipse cx="182" cy="110" rx="96" ry="70" />
            <ellipse cx="186" cy="110" rx="84" ry="58" />
            <ellipse cx="192" cy="110" rx="68" ry="44" />
            <text x="192" y="114" textAnchor="middle" fontSize="9" fill="#92400e">
              Steep W · Gentle E
            </text>
          </g>
        )}
        {terrain === 'saddle' && (
          <g fill="none" stroke="#b45309" strokeWidth="1.6">
            <ellipse cx="105" cy="110" rx="65" ry="58" />
            <ellipse cx="105" cy="110" rx="40" ry="35" />
            <ellipse cx="215" cy="110" rx="65" ry="58" />
            <ellipse cx="215" cy="110" rx="40" ry="35" />
            <path d="M40,65 Q160,95 280,65" />
            <text x="160" y="114" textAnchor="middle" fontSize="9" fill="#92400e">
              Col / Saddle
            </text>
          </g>
        )}
        {terrain === 'river-valley' && (
          <g fill="none" stroke="#b45309" strokeWidth="1.6">
            {[1, 2, 3, 4].map((n) => (
              <path key={n} d={`M${40 + n * 18},35 L160,${150 - n * 24} L${280 - n * 18},35`} />
            ))}
            <line x1="160" y1="25" x2="160" y2="200" stroke="#0284c7" strokeWidth="2.2" />
            <text x="160" y="192" textAnchor="middle" fontSize="9" fill="#0369a1">
              River Flow (V points uphill)
            </text>
          </g>
        )}
      </svg>

      <svg viewBox="0 0 560 200" className="w-full h-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950" role="img" aria-label="Elevation cross-section profile A to B">
        <text x="20" y="24" fontSize="11" fontWeight="700" fill="currentColor" className="text-slate-700 dark:text-slate-200">
          Elevation Cross-Section Profile (A → B)
        </text>
        <polyline points={polyPoints} fill="none" stroke="#2563eb" strokeWidth="3" />
        <polygon points={`30,175 ${polyPoints} 526,175`} fill="#2563eb" fillOpacity="0.14" />
        <line x1="25" y1="175" x2="535" y2="175" stroke="#64748b" strokeWidth="1.5" />
        {elevs.map((e, i) => (
          <text key={i} x={30 + i * 62} y="190" textAnchor="middle" fontSize="9" fill="currentColor" className="text-slate-500 font-mono">
            {e}m
          </text>
        ))}
      </svg>
    </div>
  );
};

export const LatLonGraticuleSvg: React.FC<{
  lat: number;
  lon: number;
  onChangeCoords: (lat: number, lon: number) => void;
}> = ({lat, lon, onChangeCoords}) => {
  const pt = projectEquirect(lat, lon);
  const specialLats = [
    {label: 'Arctic Circle (66.5°N)', deg: 66.5, color: '#0284c7'},
    {label: 'Tropic of Cancer (23.5°N)', deg: 23.5, color: '#d97706'},
    {label: 'Equator (0°)', deg: 0, color: '#dc2626'},
    {label: 'Tropic of Capricorn (23.5°S)', deg: -23.5, color: '#d97706'},
    {label: 'Antarctic Circle (66.5°S)', deg: -66.5, color: '#0284c7'},
  ];

  return (
    <svg
      viewBox="0 0 720 360"
      className="w-full h-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-sky-50/50 dark:bg-slate-950 cursor-crosshair"
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const rx = (e.clientX - rect.left) / rect.width;
        const ry = (e.clientY - rect.top) / rect.height;
        onChangeCoords(Number((90 - ry * 180).toFixed(2)), Number((rx * 360 - 180).toFixed(2)));
      }}
      role="img"
      aria-label="Interactive latitude and longitude graticule"
    >
      {CONTINENT_PATHS.map((cp) => (
        <path key={cp.name} d={cp.d} fill={cp.fill} fillOpacity="0.65" stroke="#94a3b8" strokeWidth="0.7" />
      ))}
      {specialLats.map((sl) => {
        const y = projectEquirect(sl.deg, 0).y;
        return (
          <g key={sl.label}>
            <line x1="0" y1={y} x2="720" y2={y} stroke={sl.color} strokeWidth={sl.deg === 0 ? 1.6 : 1} strokeDasharray={sl.deg === 0 ? undefined : '5 3'} />
            <text x="10" y={y - 3} fontSize="9.5" fontWeight="700" fill={sl.color}>
              {sl.label}
            </text>
          </g>
        );
      })}
      <line x1="360" y1="0" x2="360" y2="360" stroke="#dc2626" strokeWidth="1.4" />
      <text x="364" y="14" fontSize="9.5" fontWeight="700" fill="#dc2626">
        Prime Meridian (0°)
      </text>
      <circle cx={pt.x} cy={pt.y} r="7" fill="#2563eb" fillOpacity="0.25" stroke="#2563eb" strokeWidth="2" />
      <circle cx={pt.x} cy={pt.y} r="3" fill="#2563eb" />
    </svg>
  );
};

export interface LiveRestCountry {
  name: string;
  officialName: string;
  capital: string;
  region: string;
  subregion: string;
  area: number;
  population: number;
  languages: string;
  currencies: string;
}

export async function fetchRestCountryProfile(query: string): Promise<LiveRestCountry[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(
      `https://restcountries.com/v3.1/name/${encodeURIComponent(query.trim())}?fields=name,capital,region,subregion,area,population,languages,currencies`,
      {signal: controller.signal}
    );
    if (!res.ok) throw new Error(`REST Countries returned status ${res.status}`);
    const data = (await res.json()) as Array<Record<string, unknown>>;
    return data.slice(0, 6).map((item) => {
      const n = (item.name || {}) as {common?: string; official?: string};
      const caps = Array.isArray(item.capital) ? item.capital : [];
      const langs = item.languages && typeof item.languages === 'object' ? Object.values(item.languages).join(', ') : '—';
      const currs =
        item.currencies && typeof item.currencies === 'object'
          ? Object.entries(item.currencies)
              .map(([code, v]) => `${code} (${((v as {name?: string})?.name || '').trim()})`)
              .join(', ')
          : '—';
      return {
        name: String(n.common || query),
        officialName: String(n.official || n.common || ''),
        capital: String(caps[0] || '—'),
        region: String(item.region || '—'),
        subregion: String(item.subregion || '—'),
        area: Number(item.area || 0),
        population: Number(item.population || 0),
        languages: langs,
        currencies: currs,
      };
    });
  } finally {
    clearTimeout(timer);
  }
}

export interface UsgsQuakeFeature {
  id: string;
  mag: number;
  place: string;
  timeIso: string;
  depthKm: number;
  url: string;
}

export async function fetchUsgsRecentEarthquakes(): Promise<UsgsQuakeFeature[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson', {
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`USGS feed returned status ${res.status}`);
    const json = (await res.json()) as {
      features?: Array<{
        id: string;
        properties: {mag: number; place: string; time: number; url: string};
        geometry: {coordinates: [number, number, number]};
      }>;
    };
    return (json.features || []).slice(0, 15).map((f) => ({
      id: f.id,
      mag: Number((f.properties.mag ?? 0).toFixed(1)),
      place: String(f.properties.place || 'Unknown region'),
      timeIso: new Date(f.properties.time || Date.now()).toISOString().slice(0, 19).replace('T', ' ') + ' UTC',
      depthKm: Number((f.geometry?.coordinates?.[2] ?? 0).toFixed(1)),
      url: f.properties.url || 'https://earthquake.usgs.gov',
    }));
  } finally {
    clearTimeout(timer);
  }
}
