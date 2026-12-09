import React, {useState} from 'react';
import {BookmarkPlus, Check, Copy, Info} from 'lucide-react';
import {useApp} from '../../storage/settingsContext';
import {
  classifyHueFamily,
  hexToRgb,
  hslToHex,
  normalizeHex,
  normalizeHue,
  rgbToCmyk,
  rgbToHsl,
  rgbToHsv,
  rgbToLab,
  saveColorStudy,
  wcagContrastRatio,
} from './batch26ColorMath';

export const DisplayCaveatBanner: React.FC<{text?: string}> = ({text}) => (
  <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
    <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
    <span>
      {text ||
        'Screen appearance depends on display calibration, brightness, ambient lighting, and colour gamut (typically sRGB or Display P3).'}
    </span>
  </div>
);

export const SaveStudyBar: React.FC<{
  toolId: string;
  toolName: string;
  defaultTitle: string;
  colors: string[];
  defaultNotes?: string;
  metadata?: Record<string, string | number>;
}> = ({toolId, toolName, defaultTitle, colors, defaultNotes = '', metadata}) => {
  const {showToast} = useApp();
  const [title, setTitle] = useState(defaultTitle);
  const [notes, setNotes] = useState(defaultNotes);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveColorStudy({
        toolId,
        toolName,
        title: title.trim() || defaultTitle,
        notes: notes.trim(),
        colors: colors.map((c) => normalizeHex(c) || c),
        metadata,
      });
      showToast('Saved colour study locally in your notebook.', 'success');
    } catch {
      showToast('Unable to save study locally.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-slate-800 dark:text-slate-200">Save Experiment as Personal Study</span>
        <div className="flex items-center gap-1.5">
          {colors.slice(0, 6).map((c, idx) => (
            <span
              key={`${c}-${idx}`}
              className="inline-block w-4 h-4 rounded border border-slate-300 dark:border-slate-700"
              style={{backgroundColor: c}}
              title={c}
            />
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Study title"
          placeholder="Study title..."
          className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
        />
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          aria-label="Study notes"
          placeholder="Observation or design note..."
          className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
        />
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="h-9 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold inline-flex items-center justify-center gap-1.5"
        >
          <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
          {saving ? 'Saving...' : 'Save Study'}
        </button>
      </div>
    </div>
  );
};

export const SwatchReadoutCard: React.FC<{
  hex: string;
  label?: string;
  roleBadge?: string;
}> = ({hex, label, roleBadge}) => {
  const {showToast} = useApp();
  const [copied, setCopied] = useState(false);
  const safeHex = normalizeHex(hex) || '#3B82F6';
  const rgb = hexToRgb(safeHex);
  const hsl = rgbToHsl(rgb);
  const hsv = rgbToHsv(rgb);
  const lab = rgbToLab(rgb);
  const cmyk = rgbToCmyk(rgb);
  const whiteContrast = wcagContrastRatio(safeHex, '#FFFFFF');
  const blackContrast = wcagContrastRatio(safeHex, '#000000');
  const textInk = whiteContrast >= blackContrast ? '#FFFFFF' : '#0F172A';

  const copyHex = async () => {
    try {
      await navigator.clipboard.writeText(safeHex);
      setCopied(true);
      showToast(`Copied ${safeHex}`, 'success');
      setTimeout(() => setCopied(false), 1200);
    } catch {
      showToast('Clipboard unavailable in this environment.', 'error');
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <div
        className="h-20 p-2.5 flex items-end justify-between"
        style={{backgroundColor: safeHex, color: textInk}}
      >
        <div>
          {roleBadge && (
            <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-black/25 text-white mb-1">
              {roleBadge}
            </span>
          )}
          <div className="font-mono font-bold text-sm">{safeHex}</div>
        </div>
        <button
          type="button"
          onClick={copyHex}
          aria-label={`Copy ${safeHex}`}
          className="px-2 py-1 rounded-md bg-black/25 hover:bg-black/40 text-white text-[10px] font-semibold inline-flex items-center gap-1"
        >
          {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <div className="p-3 space-y-1 text-[11px]">
        {label && <div className="font-semibold text-slate-900 dark:text-white">{label}</div>}
        <div className="text-slate-500">{classifyHueFamily(hsl.h, hsl.s, hsl.l)}</div>
        <div className="font-mono text-slate-700 dark:text-slate-300">
          RGB({rgb.r}, {rgb.g}, {rgb.b}) · HSL({hsl.h}°, {hsl.s}%, {hsl.l}%)
        </div>
        <div className="font-mono text-slate-600 dark:text-slate-400">
          HSV({hsv.h}°, {hsv.s}%, {hsv.v}%) · CMYK({cmyk.c},{cmyk.m},{cmyk.y},{cmyk.k})
        </div>
        <div className="font-mono text-slate-600 dark:text-slate-400">
          Lab({lab.L.toFixed(1)}, {lab.a.toFixed(1)}, {lab.b.toFixed(1)})
        </div>
        <div className="pt-1 flex items-center justify-between text-[10px] text-slate-500">
          <span>vs White: {whiteContrast.toFixed(2)}:1</span>
          <span>vs Black: {blackContrast.toFixed(2)}:1</span>
        </div>
      </div>
    </div>
  );
};

export const ColorControlBar: React.FC<{
  hex: string;
  onChangeHex: (nextHex: string) => void;
  label?: string;
}> = ({hex, onChangeHex, label = 'Anchor Colour'}) => {
  const safeHex = normalizeHex(hex) || '#2563EB';
  const [draft, setDraft] = useState(safeHex);
  const hsl = rgbToHsl(hexToRgb(safeHex));

  const commitText = (val: string) => {
    setDraft(val);
    const norm = normalizeHex(val);
    if (norm) onChangeHex(norm);
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3 space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
          <span>{label}</span>
          <input
            type="color"
            value={safeHex}
            onChange={(e) => {
              const next = e.target.value.toUpperCase();
              setDraft(next);
              onChangeHex(next);
            }}
            aria-label={label}
            className="w-10 h-9 rounded border border-slate-300 dark:border-slate-700 cursor-pointer bg-transparent"
          />
        </label>
        <input
          type="text"
          value={draft}
          onChange={(e) => commitText(e.target.value)}
          onBlur={() => setDraft(safeHex)}
          aria-label={`${label} HEX code`}
          placeholder="#2563EB"
          className="w-28 h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
        />
        <span className="text-[11px] font-mono text-slate-500">
          HSL({hsl.h}°, {hsl.s}%, {hsl.l}%)
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px]">
        <label className="space-y-1">
          <div className="flex justify-between font-medium">
            <span>Hue</span>
            <span className="font-mono">{hsl.h}°</span>
          </div>
          <input
            type="range"
            min={0}
            max={359}
            value={hsl.h}
            onChange={(e) => {
              const next = hslToHex({h: Number(e.target.value), s: hsl.s, l: hsl.l});
              setDraft(next);
              onChangeHex(next);
            }}
            aria-label="Hue angle slider"
            className="w-full accent-blue-600"
          />
        </label>
        <label className="space-y-1">
          <div className="flex justify-between font-medium">
            <span>Saturation</span>
            <span className="font-mono">{hsl.s}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={hsl.s}
            onChange={(e) => {
              const next = hslToHex({h: hsl.h, s: Number(e.target.value), l: hsl.l});
              setDraft(next);
              onChangeHex(next);
            }}
            aria-label="Saturation percentage slider"
            className="w-full accent-blue-600"
          />
        </label>
        <label className="space-y-1">
          <div className="flex justify-between font-medium">
            <span>Lightness</span>
            <span className="font-mono">{hsl.l}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={hsl.l}
            onChange={(e) => {
              const next = hslToHex({h: hsl.h, s: hsl.s, l: Number(e.target.value)});
              setDraft(next);
              onChangeHex(next);
            }}
            aria-label="Lightness percentage slider"
            className="w-full accent-blue-600"
          />
        </label>
      </div>
    </div>
  );
};

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArcWedge(cx: number, cy: number, rInner: number, rOuter: number, startAngle: number, endAngle: number) {
  const p1 = polarToCartesian(cx, cy, rOuter, endAngle);
  const p2 = polarToCartesian(cx, cy, rOuter, startAngle);
  const p3 = polarToCartesian(cx, cy, rInner, startAngle);
  const p4 = polarToCartesian(cx, cy, rInner, endAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return [
    'M', p1.x.toFixed(2), p1.y.toFixed(2),
    'A', rOuter, rOuter, 0, largeArcFlag, 0, p2.x.toFixed(2), p2.y.toFixed(2),
    'L', p3.x.toFixed(2), p3.y.toFixed(2),
    'A', rInner, rInner, 0, largeArcFlag, 1, p4.x.toFixed(2), p4.y.toFixed(2),
    'Z',
  ].join(' ');
}

export const InteractiveColorWheelSvg: React.FC<{
  baseHue: number;
  saturation?: number;
  lightness?: number;
  overlayAngles?: number[];
  onSelectHue: (hue: number) => void;
  size?: number;
}> = ({baseHue, saturation = 85, lightness = 52, overlayAngles, onSelectHue, size = 260}) => {
  const cx = 140;
  const cy = 140;
  const rOuter = 122;
  const rInner = 64;
  const wedges = Array.from({length: 24}, (_, i) => i * 15);
  const markers = overlayAngles && overlayAngles.length > 0 ? overlayAngles : [baseHue];

  return (
    <div className="flex flex-col items-center gap-2">
      <svg
        width={size}
        height={size}
        viewBox="0 0 280 280"
        role="group"
        aria-label="Interactive 24-segment colour wheel"
        className="select-none max-w-full"
      >
        <circle cx={cx} cy={cy} r={rOuter + 6} className="fill-slate-100 dark:fill-slate-900 stroke-slate-300 dark:stroke-slate-700" strokeWidth={1.5} />
        {wedges.map((angle) => {
          const d = describeArcWedge(cx, cy, rInner, rOuter, angle - 7.5, angle + 7.5);
          const hex = hslToHex({h: angle, s: saturation, l: lightness});
          const isSelected = Math.abs(((angle - baseHue + 540) % 360) - 180) < 8;
          return (
            <path
              key={angle}
              d={d}
              fill={hex}
              stroke={isSelected ? '#0F172A' : 'rgba(255,255,255,0.45)'}
              strokeWidth={isSelected ? 2.5 : 0.8}
              tabIndex={0}
              role="button"
              aria-label={`Select hue ${angle} degrees`}
              onClick={() => onSelectHue(angle)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectHue(angle);
                } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  onSelectHue(normalizeHue(baseHue + 15));
                } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                  e.preventDefault();
                  onSelectHue(normalizeHue(baseHue - 15));
                }
              }}
              className="cursor-pointer focus:outline-none"
            />
          );
        })}

        {/* Harmony geometry polygon or connector lines */}
        {markers.length > 1 && (
          <polygon
            points={markers
              .map((ang) => {
                const pt = polarToCartesian(cx, cy, (rOuter + rInner) / 2, ang);
                return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
              })
              .join(' ')}
            fill="rgba(15, 23, 42, 0.08)"
            stroke="#0F172A"
            strokeWidth={2}
            strokeDasharray="4 3"
            pointerEvents="none"
          />
        )}

        {/* Active Hue markers */}
        {markers.map((ang, idx) => {
          const pt = polarToCartesian(cx, cy, (rOuter + rInner) / 2, ang);
          const fillHex = hslToHex({h: ang, s: saturation, l: lightness});
          return (
            <g key={`${ang}-${idx}`} pointerEvents="none">
              <circle cx={pt.x} cy={pt.y} r={idx === 0 ? 11 : 8} fill="#FFFFFF" stroke="#0F172A" strokeWidth={2} />
              <circle cx={pt.x} cy={pt.y} r={idx === 0 ? 7 : 5} fill={fillHex} />
            </g>
          );
        })}

        {/* Center anchor preview */}
        <circle
          cx={cx}
          cy={cy}
          r={46}
          fill={hslToHex({h: baseHue, s: saturation, l: lightness})}
          stroke="#FFFFFF"
          strokeWidth={3}
        />
        <text
          x={cx}
          y={cy + 4}
          textAnchor="middle"
          className="font-mono text-[12px] font-bold"
          fill={wcagContrastRatio(hslToHex({h: baseHue, s: saturation, l: lightness}), '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#0F172A'}
        >
          {Math.round(baseHue)}°
        </text>
      </svg>
      <div className="flex items-center gap-2 text-[11px]">
        <button
          type="button"
          onClick={() => onSelectHue(normalizeHue(baseHue - 15))}
          className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          −15°
        </button>
        <span className="font-mono text-slate-600 dark:text-slate-300">Base Hue: {Math.round(baseHue)}°</span>
        <button
          type="button"
          onClick={() => onSelectHue(normalizeHue(baseHue + 15))}
          className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          +15°
        </button>
      </div>
    </div>
  );
};

// CIE 1931 xy horseshoe approximate boundary points (380nm..700nm)
const CIE_SPECTRAL_LOCUS: Array<[number, number]> = [
  [0.174, 0.005], [0.173, 0.005], [0.169, 0.007], [0.157, 0.018], [0.136, 0.048],
  [0.091, 0.133], [0.045, 0.295], [0.008, 0.538], [0.014, 0.750], [0.074, 0.834],
  [0.155, 0.806], [0.230, 0.754], [0.302, 0.692], [0.373, 0.624], [0.444, 0.555],
  [0.512, 0.487], [0.575, 0.424], [0.627, 0.372], [0.666, 0.334], [0.692, 0.308],
  [0.714, 0.286], [0.735, 0.265],
];

export const CieChromaticityGamutSvg: React.FC<{
  markerXy?: {x: number; y: number};
  markerHex?: string;
  showP3?: boolean;
  showAdobe?: boolean;
  showCmyk?: boolean;
}> = ({markerXy, markerHex = '#2563EB', showP3 = true, showAdobe = true, showCmyk = true}) => {
  const toSvg = (x: number, y: number) => `${(30 + x * 300).toFixed(1)},${(285 - y * 300).toFixed(1)}`;
  const toPt = (x: number, y: number) => ({sx: 30 + x * 300, sy: 285 - y * 300});

  const locusPoints = CIE_SPECTRAL_LOCUS.map(([x, y]) => toSvg(x, y)).join(' ');
  const srgbPoly = [toSvg(0.64, 0.33), toSvg(0.3, 0.6), toSvg(0.15, 0.06)].join(' ');
  const p3Poly = [toSvg(0.68, 0.32), toSvg(0.265, 0.69), toSvg(0.15, 0.06)].join(' ');
  const adobePoly = [toSvg(0.64, 0.33), toSvg(0.21, 0.71), toSvg(0.15, 0.06)].join(' ');
  // Representative coated CMYK offset ink polygon
  const cmykPoly = [
    toSvg(0.55, 0.34),
    toSvg(0.45, 0.49),
    toSvg(0.23, 0.48),
    toSvg(0.18, 0.21),
    toSvg(0.27, 0.14),
    toSvg(0.42, 0.21),
  ].join(' ');
  const d65 = toPt(0.3127, 0.329);
  const mPt = markerXy ? toPt(markerXy.x, markerXy.y) : null;

  return (
    <svg viewBox="0 0 310 310" className="w-full max-w-[340px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white" role="img" aria-label="CIE 1931 xy Chromaticity Diagram comparing sRGB, Display P3, Adobe RGB, and CMYK gamuts">
      {/* Axes */}
      <line x1="30" y1="285" x2="290" y2="285" stroke="#475569" strokeWidth="1" />
      <line x1="30" y1="285" x2="30" y2="15" stroke="#475569" strokeWidth="1" />
      <text x="275" y="299" fill="#94A3B8" fontSize="10">x</text>
      <text x="15" y="25" fill="#94A3B8" fontSize="10">y</text>

      {/* Spectral Horseshoe */}
      <polygon points={locusPoints} fill="rgba(255,255,255,0.08)" stroke="#94A3B8" strokeWidth="1.5" />

      {showAdobe && (
        <polygon points={adobePoly} fill="rgba(16, 185, 129, 0.12)" stroke="#10B981" strokeWidth="1.5" strokeDasharray="4 3" />
      )}
      {showP3 && (
        <polygon points={p3Poly} fill="rgba(245, 158, 11, 0.12)" stroke="#F59E0B" strokeWidth="1.8" />
      )}
      <polygon points={srgbPoly} fill="rgba(59, 130, 246, 0.18)" stroke="#3B82F6" strokeWidth="2" />
      {showCmyk && (
        <polygon points={cmykPoly} fill="rgba(236, 72, 153, 0.14)" stroke="#EC4899" strokeWidth="1.5" strokeDasharray="3 2" />
      )}

      {/* D65 White Point */}
      <circle cx={d65.sx} cy={d65.sy} r={3.5} fill="#FFFFFF" stroke="#0F172A" strokeWidth={1} />
      <text x={d65.sx + 6} y={d65.sy + 3} fill="#E2E8F0" fontSize="9">D65</text>

      {mPt && (
        <g>
          <circle cx={mPt.sx} cy={mPt.sy} r={6.5} fill="#FFFFFF" stroke="#0F172A" strokeWidth={1.5} />
          <circle cx={mPt.sx} cy={mPt.sy} r={4} fill={markerHex} />
        </g>
      )}
    </svg>
  );
};
