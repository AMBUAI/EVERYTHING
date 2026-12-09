import React, {useMemo, useState} from 'react';
import {AlertTriangle, CheckCircle2, Info, Sparkles, XCircle} from 'lucide-react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {
  deltaE2000,
  hexToRgb,
  hslToHex,
  rgbToHex,
  rgbToHsl,
  rgbToLab,
  simulateCvdHex,
  suggestAccessibleForeground,
  wcagContrastRatio,
  wcagRating,
  type CvdSimulationType,
} from './batch26ColorMath';
import {CULTURAL_COLOUR_MEANINGS, PSYCHOLOGY_GUIDE} from './batch26ColorData';
import {DisplayCaveatBanner, SaveStudyBar} from './batch26ColorVisuals';

// 2531. Colour Psychology Learning Guide
const ColourPsychologyGuideTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [selectedId, setSelectedId] = useState(PSYCHOLOGY_GUIDE[0].id);
  const topic = PSYCHOLOGY_GUIDE.find((t) => t.id === selectedId) || PSYCHOLOGY_GUIDE[0];

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Colour Psychology Learning Guide</h2>
          <p className="text-slate-500">Examine researched psychological colour tendencies alongside explicit empirical caveats.</p>
        </div>

        <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-amber-900 dark:text-amber-200">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            <strong>Scientific Caveat:</strong> Emotional colour associations are <em>probabilistic and context-dependent</em>, not universal natural laws. Brightness, saturation, personal experience, and cultural framing often outweigh hue alone.
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
          {PSYCHOLOGY_GUIDE.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              className={`p-2 rounded-xl border text-left ${selectedId === item.id ? 'ring-2 ring-blue-600 border-blue-600' : 'border-slate-200 dark:border-slate-800'}`}
            >
              <div className="h-7 rounded mb-1" style={{backgroundColor: item.hex}} />
              <div className="font-bold truncate">{item.colour}</div>
            </button>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg border border-slate-300" style={{backgroundColor: topic.hex}} />
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">{topic.colour}</h3>
              <span className="font-mono text-[11px] text-slate-500">{topic.hex}</span>
            </div>
          </div>
          <div>
            <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">Researched Associations (Context-Dependent)</div>
            <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-300">
              {topic.documentedAssociations.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
            <div className="font-semibold text-slate-900 dark:text-white">Empirical Caveats & Limits</div>
            <p className="text-slate-600 dark:text-slate-300 mt-0.5">{topic.empiricalCaveats}</p>
          </div>
          <div>
            <div className="font-semibold text-slate-900 dark:text-white">Practical Design Role</div>
            <p className="text-slate-600 dark:text-slate-300 mt-0.5">{topic.designApplications}</p>
          </div>
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Psychology Note: ${topic.colour}`} colors={[topic.hex]} defaultNotes={topic.empiricalCaveats} />
      </div>
    </div>
  );
};

// 2532. Cultural Colour Meaning Explorer
const CulturalColourExplorerTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [search, setSearch] = useState('');
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return CULTURAL_COLOUR_MEANINGS;
    return CULTURAL_COLOUR_MEANINGS.filter(
      (c) =>
        c.colour.toLowerCase().includes(q) ||
        c.western.toLowerCase().includes(q) ||
        c.eastAsian.toLowerCase().includes(q) ||
        c.southAsian.toLowerCase().includes(q) ||
        c.middleEastern.toLowerCase().includes(q)
    );
  }, [search]);

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Cultural Colour Meaning Explorer</h2>
          <p className="text-slate-500">Compare documented cultural conventions across regions — symbolic meanings are historical traditions, never universal laws.</p>
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search colour or tradition (e.g. mourning, luck, wedding, white)..."
          className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
        />

        <div className="space-y-3">
          {filtered.map((row) => (
            <div key={row.colour} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg border border-slate-300 dark:border-slate-700" style={{backgroundColor: row.hex}} />
                <div className="font-bold text-sm text-slate-900 dark:text-white">{row.colour}</div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
                <div className="p-2 rounded bg-slate-50 dark:bg-slate-950"><strong>Western:</strong> {row.western}</div>
                <div className="p-2 rounded bg-slate-50 dark:bg-slate-950"><strong>East Asian:</strong> {row.eastAsian}</div>
                <div className="p-2 rounded bg-slate-50 dark:bg-slate-950"><strong>South Asian:</strong> {row.southAsian}</div>
                <div className="p-2 rounded bg-slate-50 dark:bg-slate-950"><strong>Middle Eastern:</strong> {row.middleEastern}</div>
              </div>
              <div className="text-[11px] text-slate-500">{row.contextNote}</div>
            </div>
          ))}
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle="Cultural Colour Reference" colors={filtered.map((f) => f.hex)} />
      </div>
    </div>
  );
};

// 2533. Branding Colour Strategy Explorer
const BrandingColourStrategyTool: React.FC<ToolComponentProps> = ({tool}) => {
  const archetypes = [
    {id: 'fintech', name: 'Trust & Fintech', primary: '#1E3A8A', secondary: '#EFF6FF', accent: '#059669', rationale: 'Low-chroma deep navy communicates stability while emerald signals verified balances.'},
    {id: 'eco', name: 'Eco & Botanical', primary: '#14532D', secondary: '#F0FDF4', accent: '#D97706', rationale: 'Forest green roots natural credibility; warm ochre accent prevents clinical coldness.'},
    {id: 'luxury', name: 'Editorial & Luxury', primary: '#18181B', secondary: '#FAF5F0', accent: '#B45309', rationale: 'Warm ivory paper neutral plus near-black charcoal creates high-contrast editorial restraint.'},
    {id: 'health', name: 'Calm Care & Wellness', primary: '#0F766E', secondary: '#F0FDFA', accent: '#E11D48', rationale: 'Restful teal anchors cleanliness without sterile stark white; crimson accent reserved strictly for alerts.'},
  ];
  const [picked, setPicked] = useState(archetypes[0]);

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Branding Colour Strategy Explorer</h2>
          <p className="text-slate-500">Test how brand colour palettes shape visual positioning, differentiation, and legibility.</p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {archetypes.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setPicked(a)}
              className={`px-3 py-1.5 rounded-lg font-semibold border ${picked.id === a.id ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}
            >
              {a.name}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1">
            <span className="font-semibold block">Primary Identity ({picked.primary})</span>
            <input type="color" value={picked.primary} onChange={(e) => setPicked({...picked, primary: e.target.value.toUpperCase()})} className="w-full h-9 cursor-pointer" />
          </label>
          <label className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1">
            <span className="font-semibold block">Brand Canvas ({picked.secondary})</span>
            <input type="color" value={picked.secondary} onChange={(e) => setPicked({...picked, secondary: e.target.value.toUpperCase()})} className="w-full h-9 cursor-pointer" />
          </label>
          <label className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1">
            <span className="font-semibold block">Action Accent ({picked.accent})</span>
            <input type="color" value={picked.accent} onChange={(e) => setPicked({...picked, accent: e.target.value.toUpperCase()})} className="w-full h-9 cursor-pointer" />
          </label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-5 space-y-3" style={{backgroundColor: picked.secondary, color: picked.primary}}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-lg font-extrabold">{picked.name} Brand Specimen</div>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-current">
              Contrast Primary/Canvas: {wcagContrastRatio(picked.primary, picked.secondary).toFixed(2)}:1
            </span>
          </div>
          <p>{picked.rationale}</p>
          <button
            type="button"
            className="px-4 py-2 rounded-lg font-bold"
            style={{backgroundColor: picked.accent, color: wcagContrastRatio(picked.accent, '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#0F172A'}}
          >
            Primary Action ({picked.accent})
          </button>
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Brand Strategy: ${picked.name}`} colors={[picked.primary, picked.secondary, picked.accent]} />
      </div>
    </div>
  );
};

// 2534. Interior Design Colour Planner
const InteriorColourPlannerTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [wall, setWall] = useState('#EAE4DC');
  const [trim, setTrim] = useState('#FFFFFF');
  const [floor, setFloor] = useState('#A17249');
  const [sofa, setSofa] = useState('#2C4A52');
  const [accent, setAccent] = useState('#D97706');
  const [lighting, setLighting] = useState<'daylight' | 'warm' | 'cool'>('warm');

  const tintOverlay = lighting === 'warm' ? 'rgba(255, 196, 120, 0.14)' : lighting === 'cool' ? 'rgba(186, 230, 253, 0.12)' : 'transparent';

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Interior Design Colour Planner</h2>
            <p className="text-slate-500">Test walls, architectural trim, flooring, furniture, and accents under warm vs daylight lighting.</p>
          </div>
          <div className="flex gap-1.5">
            {([
              {id: 'warm', label: '2700K Warm Lamp'},
              {id: 'daylight', label: 'D65 Neutral Daylight'},
              {id: 'cool', label: '6500K Overcast Cool'},
            ] as const).map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setLighting(l.id)}
                className={`px-2.5 py-1.5 rounded-lg font-semibold border ${lighting === l.id ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700">
          <svg viewBox="0 0 600 280" className="w-full block" role="img" aria-label="Interactive interior room colour preview">
            {/* Wall */}
            <rect x="0" y="0" width="600" height="200" fill={wall} />
            {/* Trim / Baseboard */}
            <rect x="0" y="188" width="600" height="12" fill={trim} />
            {/* Window frame */}
            <rect x="380" y="34" width="140" height="110" fill={lighting === 'warm' ? '#FEF3C7' : '#E0F2FE'} stroke={trim} strokeWidth="8" />
            {/* Framed art */}
            <rect x="95" y="42" width="90" height="75" fill={accent} stroke={trim} strokeWidth="6" />
            <circle cx="140" cy="79" r="20" fill={sofa} />
            {/* Floor */}
            <rect x="0" y="200" width="600" height="80" fill={floor} />
            {/* Sofa (30%) */}
            <rect x="130" y="148" width="230" height="62" rx="10" fill={sofa} />
            <rect x="120" y="168" width="22" height="44" rx="5" fill={sofa} />
            <rect x="348" y="168" width="22" height="44" rx="5" fill={sofa} />
            {/* Accent Cushions (10%) */}
            <rect x="165" y="156" width="32" height="28" rx="4" fill={accent} />
            <rect x="300" y="156" width="32" height="28" rx="4" fill={accent} />
          </svg>
          {tintOverlay !== 'transparent' && (
            <div className="absolute inset-0 pointer-events-none" style={{backgroundColor: tintOverlay}} />
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {[
            {label: 'Walls (60%)', val: wall, set: setWall},
            {label: 'Trim', val: trim, set: setTrim},
            {label: 'Flooring', val: floor, set: setFloor},
            {label: 'Sofa (30%)', val: sofa, set: setSofa},
            {label: 'Accents (10%)', val: accent, set: setAccent},
          ].map((ctrl) => (
            <label key={ctrl.label} className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 space-y-1">
              <div className="font-semibold">{ctrl.label}</div>
              <input type="color" value={ctrl.val} onChange={(e) => ctrl.set(e.target.value.toUpperCase())} className="w-full h-8 cursor-pointer" />
              <div className="font-mono text-[10px] text-slate-500">{ctrl.val}</div>
            </label>
          ))}
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle="Interior Palette" colors={[wall, sofa, floor, accent, trim]} />
      </div>
    </div>
  );
};

// 2535. Fashion Colour Coordination Lab
const FashionCoordinationLabTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [outer, setOuter] = useState('#1E293B');
  const [top, setTop] = useState('#F8FAFC');
  const [bottom, setBottom] = useState('#854D0E');
  const [accessory, setAccessory] = useState('#E11D48');

  const topBottomContrast = wcagContrastRatio(top, bottom);
  const deOuterTop = deltaE2000(rgbToLab(hexToRgb(outer)), rgbToLab(hexToRgb(top)));

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Fashion Colour Coordination Lab</h2>
          <p className="text-slate-500">Test contrast levels and colour distribution across outerwear, tops, bottoms, and accents.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 bg-slate-50 dark:bg-slate-950 flex justify-center">
            <svg viewBox="0 0 220 260" className="w-52" role="img" aria-label="Outfit colour coordination flatlay diagram">
              {/* Outer Coat */}
              <path d="M55,40 L165,40 L185,135 L155,140 L145,75 L145,140 L75,140 L75,75 L65,140 L35,135 Z" fill={outer} stroke="#64748B" strokeWidth="1.5" />
              {/* Top */}
              <rect x="80" y="45" width="60" height="85" fill={top} stroke="#94A3B8" strokeWidth="1" />
              {/* Accessory Scarf / Pocket Square */}
              <rect x="92" y="42" width="36" height="16" rx="4" fill={accessory} />
              {/* Trousers */}
              <path d="M76,134 L144,134 L152,240 L118,240 L110,175 L102,240 L68,240 Z" fill={bottom} stroke="#64748B" strokeWidth="1.5" />
            </svg>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              {[
                {label: 'Outerwear', val: outer, set: setOuter},
                {label: 'Inner Top', val: top, set: setTop},
                {label: 'Trousers / Skirt', val: bottom, set: setBottom},
                {label: 'Scarf / Accent', val: accessory, set: setAccessory},
              ].map((p) => (
                <label key={p.label} className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 space-y-1">
                  <div className="font-semibold">{p.label}</div>
                  <input type="color" value={p.val} onChange={(e) => p.set(e.target.value.toUpperCase())} className="w-full h-8 cursor-pointer" />
                  <div className="font-mono text-[10px] text-slate-500">{p.val}</div>
                </label>
              ))}
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1">
              <div><strong>Top vs Bottom Value Contrast:</strong> {topBottomContrast.toFixed(2)}:1 ({topBottomContrast >= 4 ? 'High Separation' : topBottomContrast >= 2 ? 'Medium Tonal' : 'Low / Monochromatic'})</div>
              <div><strong>Outer vs Top ΔE00:</strong> {deOuterTop.toFixed(1)}</div>
            </div>
          </div>
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle="Outfit Coordination" colors={[outer, top, bottom, accessory]} />
      </div>
    </div>
  );
};

// 2536. Art & Painting Colour Study
const ArtPaintingStudyTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [studyMode, setStudyMode] = useState<'zorn' | 'atmospheric' | 'warmcool'>('zorn');
  const [hazeStrength, setHazeStrength] = useState(65);

  const skyHex = '#93C5FD';
  const hillLayers = useMemo(() => {
    const base = {h: 135, s: 52, l: 26};
    return [0, 0.35, 0.65, 0.9].map((dist) => {
      const blend = (dist * hazeStrength) / 100;
      const layerRgb = {
        r: Math.round(hexToRgb(hslToHex(base)).r * (1 - blend) + hexToRgb(skyHex).r * blend),
        g: Math.round(hexToRgb(hslToHex(base)).g * (1 - blend) + hexToRgb(skyHex).g * blend),
        b: Math.round(hexToRgb(hslToHex(base)).b * (1 - blend) + hexToRgb(skyHex).b * blend),
      };
      return rgbToHex(layerRgb);
    });
  }, [hazeStrength]);

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Art & Painting Colour Study</h2>
            <p className="text-slate-500">Study traditional painterly colour principles: Limited Zorn Palette, Atmospheric Perspective, and Light/Shadow Temperature.</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {([
              {id: 'zorn', label: 'Zorn Limited Palette'},
              {id: 'atmospheric', label: 'Atmospheric Perspective'},
              {id: 'warmcool', label: 'Warm Light / Cool Shadow'},
            ] as const).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setStudyMode(m.id)}
                className={`px-3 py-1.5 rounded-lg font-semibold border ${studyMode === m.id ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {studyMode === 'zorn' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                {name: 'Titanium White', hex: '#F8FAFC', role: 'Lightens values'},
                {name: 'Yellow Ochre', hex: '#D49B35', role: 'Earth warmth & flesh gold'},
                {name: 'Vermilion / Cad Red', hex: '#DC2626', role: 'Chromatic vitality'},
                {name: 'Ivory Black', hex: '#1E293B', role: 'Deepest darks + cool blue substitute'},
              ].map((p) => (
                <div key={p.name} className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="h-14" style={{backgroundColor: p.hex}} />
                  <div className="p-2.5">
                    <div className="font-bold">{p.name}</div>
                    <div className="text-[11px] text-slate-500">{p.role}</div>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              Anders Zorn showed that mixing cool Ivory Black + Yellow Ochre produces natural olive greens, while Ivory Black + White reads blue against warm skin tones — unifying paintings without bright blue pigment.
            </p>
          </div>
        )}

        {studyMode === 'atmospheric' && (
          <div className="space-y-3">
            <label className="block space-y-1">
              <div className="flex justify-between font-semibold">
                <span>Atmospheric Haze Scattering Intensity</span>
                <span className="font-mono">{hazeStrength}%</span>
              </div>
              <input type="range" min={10} max={95} value={hazeStrength} onChange={(e) => setHazeStrength(Number(e.target.value))} className="w-full accent-blue-600" />
            </label>
            <svg viewBox="0 0 600 220" className="w-full rounded-xl border border-slate-200 dark:border-slate-700" role="img" aria-label="Atmospheric perspective mountain ridges">
              <rect x="0" y="0" width="600" height="220" fill={skyHex} />
              <path d="M0,120 Q140,70 300,110 T600,95 L600,220 L0,220 Z" fill={hillLayers[3]} />
              <path d="M0,145 Q180,95 340,140 T600,125 L600,220 L0,220 Z" fill={hillLayers[2]} />
              <path d="M0,170 Q150,125 320,165 T600,155 L600,220 L0,220 Z" fill={hillLayers[1]} />
              <path d="M0,192 Q200,165 400,190 T600,180 L600,220 L0,220 Z" fill={hillLayers[0]} />
            </svg>
            <p className="text-slate-600 dark:text-slate-300">
              As distance increases, Rayleigh scattering shifts ridge contrast downward, lowers chroma, and pulls values toward the background sky colour.
            </p>
          </div>
        )}

        {studyMode === 'warmcool' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2 bg-slate-100 dark:bg-slate-950">
              <div className="font-bold">Warm Sunlight + Cool Blue Skylight Shadow</div>
              <svg viewBox="0 0 220 140" className="w-full max-w-[240px] mx-auto">
                <defs>
                  <radialGradient id="warmSphere" cx="35%" cy="32%" r="65%">
                    <stop offset="0%" stopColor="#FEF08A" />
                    <stop offset="55%" stopColor="#EA580C" />
                    <stop offset="100%" stopColor="#312E81" />
                  </radialGradient>
                </defs>
                <ellipse cx="135" cy="116" rx="58" ry="12" fill="#475569" opacity="0.55" />
                <circle cx="105" cy="70" r="46" fill="url(#warmSphere)" />
              </svg>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">Warm golden sunlight warms lit planes while shadows fill with cool blue ambient sky light.</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2 bg-slate-100 dark:bg-slate-950">
              <div className="font-bold">Cool North Window Light + Warm Bounce Shadow</div>
              <svg viewBox="0 0 220 140" className="w-full max-w-[240px] mx-auto">
                <defs>
                  <radialGradient id="coolSphere" cx="35%" cy="32%" r="65%">
                    <stop offset="0%" stopColor="#E0F2FE" />
                    <stop offset="55%" stopColor="#0284C7" />
                    <stop offset="100%" stopColor="#7C2D12" />
                  </radialGradient>
                </defs>
                <ellipse cx="135" cy="116" rx="58" ry="12" fill="#78350F" opacity="0.5" />
                <circle cx="105" cy="70" r="46" fill="url(#coolSphere)" />
              </svg>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">Cool overcast light produces cool highlights balanced by warm terracotta bounce inside the shadow core.</p>
            </div>
          </div>
        )}

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Painting Study: ${studyMode}`} colors={hillLayers} />
      </div>
    </div>
  );
};

// 2537. Colour Contrast Accessibility Checker
const ContrastAccessibilityCheckerTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [fg, setFg] = useState('#1E293B');
  const [bg, setBg] = useState('#F8FAFC');

  const rating = wcagRating(wcagContrastRatio(fg, bg));
  const autoAa = suggestAccessibleForeground(fg, bg, 4.5);
  const autoAaa = suggestAccessibleForeground(fg, bg, 7.0);

  const badge = (label: string, pass: boolean, threshold: string) => (
    <div className={`rounded-xl border p-3 flex items-center justify-between ${pass ? 'border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200' : 'border-rose-300 bg-rose-50/70 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200'}`}>
      <div>
        <div className="font-bold">{label}</div>
        <div className="text-[10px] opacity-80">Required: {threshold}</div>
      </div>
      <span className="inline-flex items-center gap-1 font-bold">
        {pass ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
        {pass ? 'PASS' : 'FAIL'}
      </span>
    </div>
  );

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Colour Contrast Accessibility Checker (WCAG)</h2>
            <p className="text-slate-500">Test foreground typography and UI icons against WCAG AA and AAA luminance contrast criteria.</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => setFg(autoAa)} className="px-2.5 py-1.5 rounded-lg border border-blue-600 text-blue-600 font-semibold inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" /> Fix to AA ({autoAa})
            </button>
            <button type="button" onClick={() => setFg(autoAaa)} className="px-2.5 py-1.5 rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-300 font-semibold inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" /> Fix to AAA ({autoAaa})
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
            <div className="flex justify-between font-semibold"><span>Foreground Text</span><span className="font-mono">{fg}</span></div>
            <input type="color" value={fg} onChange={(e) => setFg(e.target.value.toUpperCase())} className="w-full h-9 cursor-pointer" />
          </label>
          <label className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
            <div className="flex justify-between font-semibold"><span>Background Surface</span><span className="font-mono">{bg}</span></div>
            <input type="color" value={bg} onChange={(e) => setBg(e.target.value.toUpperCase())} className="w-full h-9 cursor-pointer" />
          </label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-5 space-y-2" style={{backgroundColor: bg, color: fg}}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-xl font-bold">Large Heading Text Sample (20px Bold)</span>
            <span className="font-mono font-bold text-lg">{rating.ratio.toFixed(2)} : 1</span>
          </div>
          <p className="text-sm">Normal 14–16px body copy preview: readable interfaces keep contrast &gt;= 4.5:1 for AA and &gt;= 7.0:1 for AAA.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {badge('AA Normal Text', rating.aaNormal, '4.5 : 1')}
          {badge('AAA Normal Text', rating.aaaNormal, '7.0 : 1')}
          {badge('AA Large Text', rating.aaLarge, '3.0 : 1')}
          {badge('UI Icons & Borders', rating.uiComponent, '3.0 : 1')}
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`WCAG ${rating.ratio.toFixed(2)}:1 (${fg} on ${bg})`} colors={[fg, bg]} />
      </div>
    </div>
  );
};

// 2538. Colour Blindness Simulation Lab
const ColorBlindnessSimLabTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [colors, setColors] = useState(['#DC2626', '#16A34A', '#2563EB', '#EAB308']);
  const [cvd, setCvd] = useState<CvdSimulationType>('deuteranopia');

  const modes: Array<{id: CvdSimulationType; label: string; note: string}> = [
    {id: 'normal', label: 'Normal Trichromacy', note: 'Reference baseline sRGB view.'},
    {id: 'deuteranopia', label: 'Deuteranopia (M-cone missing)', note: 'Greens and reds converge toward ochre/tan tones.'},
    {id: 'protanopia', label: 'Protanopia (L-cone missing)', note: 'Reds darken sharply and merge with dark greens/browns.'},
    {id: 'tritanopia', label: 'Tritanopia (S-cone missing)', note: 'Blues shift teal and yellows appear rosy/pale.'},
    {id: 'deuteranomaly', label: 'Deuteranomaly (M-cone shifted)', note: 'Most common red-green deficiency.'},
    {id: 'achromatopsia', label: 'Achromatopsia (Monochrome)', note: 'Luminance only — tests non-hue hierarchy.'},
  ];

  const activeInfo = modes.find((m) => m.id === cvd) || modes[0];

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Colour Blindness Simulation Lab</h2>
          <p className="text-slate-500">Simulate how status badges, charts, and palettes render under major colour-vision deficiencies.</p>
        </div>

        <DisplayCaveatBanner text="Simulation Limitation: Linear sRGB matrix transforms approximate representative cone shifts and cannot replicate every individual physiology or uncalibrated monitor profile. Always pair colour with labels, shapes, or icons." />

        <div className="flex flex-wrap gap-1.5">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setCvd(m.id)}
              className={`px-2.5 py-1.5 rounded-lg font-semibold border ${cvd === m.id ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {colors.map((c, idx) => {
            const sim = simulateCvdHex(c, cvd);
            return (
              <div key={idx} className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-semibold">Swatch #{idx + 1}</span>
                  <input
                    type="color"
                    value={c}
                    onChange={(e) => setColors((prev) => prev.map((v, i) => (i === idx ? e.target.value.toUpperCase() : v)))}
                    className="w-8 h-6 cursor-pointer"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono">
                  <div>
                    <div className="h-10 rounded" style={{backgroundColor: c}} />
                    <div className="mt-0.5 text-center">Orig: {c}</div>
                  </div>
                  <div>
                    <div className="h-10 rounded" style={{backgroundColor: sim}} />
                    <div className="mt-0.5 text-center">Sim: {sim}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
          <div className="font-bold">Status Indicator Accessibility Demo ({activeInfo.label})</div>
          <p className="text-slate-500">{activeInfo.note}</p>
          <div className="flex flex-wrap gap-2">
            {[
              {label: 'Error (Icon + Text)', hex: colors[0], icon: XCircle},
              {label: 'Approved (Icon + Text)', hex: colors[1], icon: CheckCircle2},
              {label: 'Warning (Icon + Text)', hex: colors[3], icon: AlertTriangle},
            ].map((badge) => {
              const simBg = simulateCvdHex(badge.hex, cvd);
              const Icon = badge.icon;
              return (
                <span
                  key={badge.label}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold"
                  style={{
                    backgroundColor: simBg,
                    color: wcagContrastRatio(simBg, '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#0F172A',
                  }}
                >
                  <Icon className="w-4 h-4" />
                  {badge.label}
                </span>
              );
            })}
          </div>
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`CVD Check (${cvd})`} colors={colors} />
      </div>
    </div>
  );
};

// 2539. Accessible Colour Palette Evaluator
const AccessiblePaletteEvaluatorTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [paletteText, setPaletteText] = useState('#0F172A, #2563EB, #DC2626, #16A34A, #F8FAFC');
  const [simMode, setSimMode] = useState<CvdSimulationType>('normal');

  const colors = useMemo(() => {
    const parsed = paletteText
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter((s) => /^#[0-9a-fA-F]{6}$/.test(s))
      .slice(0, 6);
    return parsed.length >= 2 ? parsed.map((c) => c.toUpperCase()) : ['#0F172A', '#2563EB', '#F8FAFC'];
  }, [paletteText]);

  const pairs = useMemo(() => {
    const list: Array<{a: string; b: string; contrast: number; de00: number; simDe00: number}> = [];
    for (let i = 0; i < colors.length; i++) {
      for (let j = i + 1; j < colors.length; j++) {
        const a = colors[i];
        const b = colors[j];
        const simA = simulateCvdHex(a, simMode);
        const simB = simulateCvdHex(b, simMode);
        list.push({
          a,
          b,
          contrast: wcagContrastRatio(a, b),
          de00: deltaE2000(rgbToLab(hexToRgb(a)), rgbToLab(hexToRgb(b))),
          simDe00: deltaE2000(rgbToLab(hexToRgb(simA)), rgbToLab(hexToRgb(simB))),
        });
      }
    }
    return list;
  }, [colors, simMode]);

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Accessible Colour Palette Evaluator</h2>
          <p className="text-slate-500">Identify pairs in your palette that fall below WCAG text contrast or collapse together under colour-vision deficiency.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <input
            type="text"
            value={paletteText}
            onChange={(e) => setPaletteText(e.target.value)}
            aria-label="Comma separated HEX palette"
            className="md:col-span-2 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
          />
          <select value={simMode} onChange={(e) => setSimMode(e.target.value as CvdSimulationType)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="normal">Evaluate Normal Vision</option>
            <option value="deuteranopia">Check Deuteranopia Separation</option>
            <option value="protanopia">Check Protanopia Separation</option>
            <option value="tritanopia">Check Tritanopia Separation</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[11px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 pr-2">Colour Pair</th>
                <th className="py-2 pr-2">WCAG Contrast</th>
                <th className="py-2 pr-2">ΔE00 (Normal)</th>
                <th className="py-2 pr-2">ΔE00 ({simMode})</th>
                <th className="py-2">Separability Status</th>
              </tr>
            </thead>
            <tbody>
              {pairs.map((p) => {
                const indistinguishable = p.simDe00 < 10;
                return (
                  <tr key={`${p.a}-${p.b}`} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="py-2 pr-2 font-mono flex items-center gap-1.5">
                      <span className="inline-block w-4 h-4 rounded border" style={{backgroundColor: p.a}} />
                      {p.a} vs
                      <span className="inline-block w-4 h-4 rounded border" style={{backgroundColor: p.b}} />
                      {p.b}
                    </td>
                    <td className="py-2 pr-2 font-mono">{p.contrast.toFixed(2)}:1 {p.contrast >= 4.5 ? '(AA Text)' : p.contrast >= 3 ? '(UI)' : ''}</td>
                    <td className="py-2 pr-2 font-mono">{p.de00.toFixed(1)}</td>
                    <td className="py-2 pr-2 font-mono">{p.simDe00.toFixed(1)}</td>
                    <td className="py-2 font-bold">
                      {indistinguishable ? (
                        <span className="text-amber-700 dark:text-amber-300">Low Separation (ΔE &lt; 10)</span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-300">Distinguishable</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle="Palette Accessibility Audit" colors={colors} />
      </div>
    </div>
  );
};

// 2540. Visual Hierarchy Colour Planner
const VisualHierarchyPlannerTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [surface, setSurface] = useState('#F8FAFC');
  const [heading, setHeading] = useState('#0F172A');
  const [muted, setMuted] = useState('#64748B');
  const [primaryCta, setPrimaryCta] = useState('#2563EB');
  const [grayscaleSquint, setGrayscaleSquint] = useState(false);

  const disp = (hex: string) => {
    if (!grayscaleSquint) return hex;
    const {r, g, b} = hexToRgb(hex);
    const l = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
    return rgbToHex({r: l, g: l, b: l});
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Visual Hierarchy Colour Planner</h2>
            <p className="text-slate-500">Establish 1st, 2nd, and 3rd focal priority using luminance + chroma separation and verify via a grayscale squint test.</p>
          </div>
          <button
            type="button"
            onClick={() => setGrayscaleSquint((s) => !s)}
            className={`px-3 py-1.5 rounded-lg font-semibold border ${grayscaleSquint ? 'bg-slate-900 text-white border-slate-900' : 'border-slate-300 dark:border-slate-700'}`}
          >
            {grayscaleSquint ? 'Grayscale Value Test: ON' : 'Toggle Grayscale Value Test'}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            {label: 'Canvas Surface', val: surface, set: setSurface},
            {label: 'Tier 1: Heading Ink', val: heading, set: setHeading},
            {label: 'Tier 3: Muted Caption', val: muted, set: setMuted},
            {label: 'Tier 1: Primary CTA', val: primaryCta, set: setPrimaryCta},
          ].map((c) => (
            <label key={c.label} className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 space-y-1">
              <div className="font-semibold">{c.label}</div>
              <input type="color" value={c.val} onChange={(e) => c.set(e.target.value.toUpperCase())} className="w-full h-8 cursor-pointer" />
              <div className="font-mono text-[10px] text-slate-500">{c.val}</div>
            </label>
          ))}
        </div>

        <div className="rounded-xl border border-slate-300 dark:border-slate-700 p-6 space-y-3" style={{backgroundColor: disp(surface)}}>
          <div className="text-[11px] font-bold uppercase tracking-wider" style={{color: disp(muted)}}>
            Tertiary Metadata · Contrast {wcagContrastRatio(muted, surface).toFixed(2)}:1
          </div>
          <h3 className="text-xl font-extrabold" style={{color: disp(heading)}}>
            Primary Headline & Value Focal Point ({wcagContrastRatio(heading, surface).toFixed(2)}:1)
          </h3>
          <p style={{color: disp(muted)}}>
            Secondary supporting prose remains legible without competing with the headline or the primary action button.
          </p>
          <button
            type="button"
            className="px-4 py-2 rounded-lg font-bold"
            style={{
              backgroundColor: disp(primaryCta),
              color: wcagContrastRatio(disp(primaryCta), '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#0F172A',
            }}
          >
            Primary Action Button
          </button>
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle="Visual Hierarchy Spec" colors={[surface, heading, primaryCta, muted]} />
      </div>
    </div>
  );
};

export function renderBatch26CatD(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b26-2531':
      return <ColourPsychologyGuideTool {...props} />;
    case 'b26-2532':
      return <CulturalColourExplorerTool {...props} />;
    case 'b26-2533':
      return <BrandingColourStrategyTool {...props} />;
    case 'b26-2534':
      return <InteriorColourPlannerTool {...props} />;
    case 'b26-2535':
      return <FashionCoordinationLabTool {...props} />;
    case 'b26-2536':
      return <ArtPaintingStudyTool {...props} />;
    case 'b26-2537':
      return <ContrastAccessibilityCheckerTool {...props} />;
    case 'b26-2538':
      return <ColorBlindnessSimLabTool {...props} />;
    case 'b26-2539':
      return <AccessiblePaletteEvaluatorTool {...props} />;
    case 'b26-2540':
      return <VisualHierarchyPlannerTool {...props} />;
    default:
      return null;
  }
}
