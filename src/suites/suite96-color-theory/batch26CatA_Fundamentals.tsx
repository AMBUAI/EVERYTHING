import React, {useMemo, useState} from 'react';
import {CheckCircle2, RotateCcw, XCircle} from 'lucide-react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {
  classifyHueFamily,
  deltaE2000,
  hexToRgb,
  hslToHex,
  isWarmHue,
  normalizeHue,
  rgbToHex,
  rgbToHsl,
  rgbToHsv,
  rgbToLab,
  saveColorQuizAttempt,
  shuffleWithCrypto,
  wcagContrastRatio,
} from './batch26ColorMath';
import {COLOR_QUIZ_BANK, RYB_12_SEGMENTS} from './batch26ColorData';
import {
  ColorControlBar,
  DisplayCaveatBanner,
  InteractiveColorWheelSvg,
  SaveStudyBar,
  SwatchReadoutCard,
} from './batch26ColorVisuals';

function mixHexLinear(hexA: string, hexB: string, ratioB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex({
    r: a.r + (b.r - a.r) * ratioB,
    g: a.g + (b.g - a.g) * ratioB,
    b: a.b + (b.b - a.b) * ratioB,
  });
}

// 2501. Interactive Colour Wheel Explorer
const ColourWheelExplorerTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [hex, setHex] = useState('#2563EB');
  const [wheelModel, setWheelModel] = useState<'digital' | 'ryb'>('digital');
  const hsl = rgbToHsl(hexToRgb(hex));

  const ringSteps = useMemo(() => {
    return [
      {label: 'Light Tint (L=85%)', hex: hslToHex({h: hsl.h, s: hsl.s, l: 85})},
      {label: 'Mid Tint (L=68%)', hex: hslToHex({h: hsl.h, s: hsl.s, l: 68})},
      {label: 'Pure Anchor', hex},
      {label: 'Muted Tone (S=45%)', hex: hslToHex({h: hsl.h, s: 45, l: hsl.l})},
      {label: 'Deep Shade (L=24%)', hex: hslToHex({h: hsl.h, s: hsl.s, l: 24})},
    ];
  }, [hex, hsl.h, hsl.l, hsl.s]);

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Interactive Colour Wheel Explorer</h2>
            <p className="text-slate-500">Click, tab, or arrow-key around the wheel to inspect hues, tint/tone/shade steps, and temperature.</p>
          </div>
          <div className="flex gap-1.5">
            {(['digital', 'ryb'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setWheelModel(m)}
                className={`px-3 py-1.5 rounded-lg font-semibold border ${
                  wheelModel === m
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {m === 'digital' ? 'Digital HSL Wheel (360°)' : 'Traditional Painter RYB (12-Wedge)'}
              </button>
            ))}
          </div>
        </div>

        <ColorControlBar hex={hex} onChangeHex={setHex} />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-950/50">
            {wheelModel === 'digital' ? (
              <InteractiveColorWheelSvg
                baseHue={hsl.h}
                saturation={Math.max(30, hsl.s)}
                lightness={clampLight(hsl.l)}
                onSelectHue={(h) => setHex(hslToHex({h, s: hsl.s || 80, l: hsl.l || 50}))}
              />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {RYB_12_SEGMENTS.map((seg) => (
                  <button
                    key={seg.index}
                    type="button"
                    onClick={() => setHex(seg.hex)}
                    className={`p-2 rounded-lg border text-left transition ${
                      hex.toUpperCase() === seg.hex ? 'ring-2 ring-blue-600 border-blue-600' : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="h-7 rounded mb-1.5" style={{backgroundColor: seg.hex}} />
                    <div className="font-semibold text-slate-900 dark:text-white">{seg.name}</div>
                    <div className="text-[10px] text-slate-500">
                      {seg.tier} · {seg.temperature}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <SwatchReadoutCard hex={hex} label={`${classifyHueFamily(hsl.h, hsl.s, hsl.l)} · ${isWarmHue(hsl.h) ? 'Warm' : 'Cool'} bias`} />
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
              <div className="font-semibold text-slate-800 dark:text-slate-200">Radial Value & Chroma Variations</div>
              <div className="grid grid-cols-5 gap-1.5">
                {ringSteps.map((st) => (
                  <button
                    key={st.label}
                    type="button"
                    onClick={() => setHex(st.hex)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-left hover:border-blue-500"
                  >
                    <div className="h-8 rounded mb-1" style={{backgroundColor: st.hex}} />
                    <div className="font-mono text-[10px] truncate">{st.hex}</div>
                    <div className="text-[9px] text-slate-500 truncate">{st.label.split(' ')[0]}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <SaveStudyBar
          toolId={tool.id}
          toolName={tool.name}
          defaultTitle={`Colour Wheel Study (${hex})`}
          colors={ringSteps.map((s) => s.hex)}
          defaultNotes={`Base hue ${hsl.h}° (${classifyHueFamily(hsl.h, hsl.s, hsl.l)})`}
        />
        <DisplayCaveatBanner />
      </div>
    </div>
  );
};

function clampLight(l: number): number {
  return Math.min(82, Math.max(22, l));
}

// 2502. Primary & Secondary Colour Explorer
const PrimarySecondaryExplorerTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [system, setSystem] = useState<'RYB' | 'RGB' | 'CMY'>('RYB');

  const specs = {
    RYB: {
      title: 'Traditional Subtractive Painter Model (RYB)',
      modeNote: 'Used in fine arts and paint mixing; pigments absorb wavelengths when mixed.',
      primaries: [
        {name: 'Red', hex: '#E11D48'},
        {name: 'Yellow', hex: '#FACC15'},
        {name: 'Blue', hex: '#2563EB'},
      ],
      secondaries: [
        {name: 'Orange (Red + Yellow)', hex: '#F97316'},
        {name: 'Green (Yellow + Blue)', hex: '#16A34A'},
        {name: 'Violet (Blue + Red)', hex: '#7C3AED'},
      ],
      tertiaries: RYB_12_SEGMENTS.filter((s) => s.tier === 'Tertiary').map((s) => ({name: s.name, hex: s.hex})),
    },
    RGB: {
      title: 'Additive Light Model (RGB)',
      modeNote: 'Used in LEDs, OLED/LCD screens, and theatre lighting; emitted beams sum toward white.',
      primaries: [
        {name: 'Red Light', hex: '#FF0000'},
        {name: 'Green Light', hex: '#00FF00'},
        {name: 'Blue Light', hex: '#0000FF'},
      ],
      secondaries: [
        {name: 'Yellow (R + G)', hex: '#FFFF00'},
        {name: 'Cyan (G + B)', hex: '#00FFFF'},
        {name: 'Magenta (R + B)', hex: '#FF00FF'},
      ],
      tertiaries: [
        {name: 'Orange (2R + G)', hex: '#FF8000'},
        {name: 'Chartreuse (R + 2G)', hex: '#80FF00'},
        {name: 'Spring Green (2G + B)', hex: '#00FF80'},
        {name: 'Azure (G + 2B)', hex: '#0080FF'},
        {name: 'Violet (R + 2B)', hex: '#8000FF'},
        {name: 'Rose (2R + B)', hex: '#FF0080'},
      ],
    },
    CMY: {
      title: 'Process Print / Subtractive Filter Model (CMY)',
      modeNote: 'Used in inks and dyes; Cyan absorbs Red, Magenta absorbs Green, Yellow absorbs Blue.',
      primaries: [
        {name: 'Cyan', hex: '#00B4D8'},
        {name: 'Magenta', hex: '#E01E84'},
        {name: 'Yellow', hex: '#FDE047'},
      ],
      secondaries: [
        {name: 'Red (M + Y)', hex: '#DC2626'},
        {name: 'Green (C + Y)', hex: '#16A34A'},
        {name: 'Blue (C + M)', hex: '#1D4ED8'},
      ],
      tertiaries: [
        {name: 'Crimson-Rose (2M + Y)', hex: '#E11D48'},
        {name: 'Amber-Orange (M + 2Y)', hex: '#F59E0B'},
        {name: 'Leaf Green (C + 2Y)', hex: '#65A30D'},
        {name: 'Teal (2C + Y)', hex: '#0D9488'},
        {name: 'Indigo (C + 2M)', hex: '#4338CA'},
        {name: 'Cobalt-Azure (2C + M)', hex: '#2563EB'},
      ],
    },
  }[system];

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Primary & Secondary Colour Explorer</h2>
            <p className="text-slate-500">Compare how primaries combine into secondaries and tertiaries across painting, light screens, and ink.</p>
          </div>
          <div className="flex gap-1.5">
            {(['RYB', 'RGB', 'CMY'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSystem(s)}
                className={`px-3 py-1.5 rounded-lg font-semibold border ${
                  system === s ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                {s} System
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/70 dark:bg-blue-950/30 p-3">
          <div className="font-bold text-blue-900 dark:text-blue-200">{specs.title}</div>
          <div className="text-blue-800 dark:text-blue-300 mt-0.5">{specs.modeNote}</div>
        </div>

        {(['primaries', 'secondaries', 'tertiaries'] as const).map((tier) => (
          <div key={tier} className="space-y-2">
            <h3 className="font-bold uppercase tracking-wider text-[11px] text-slate-500">
              {tier === 'primaries' ? '1. Primary Colours' : tier === 'secondaries' ? '2. Secondary Colours' : '3. Tertiary Colours'}
            </h3>
            <div className={`grid gap-2.5 ${tier === 'tertiaries' ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-6' : 'grid-cols-1 sm:grid-cols-3'}`}>
              {specs[tier].map((c) => (
                <div key={c.name} className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="h-14" style={{backgroundColor: c.hex}} />
                  <div className="p-2.5">
                    <div className="font-semibold text-slate-900 dark:text-white">{c.name}</div>
                    <div className="font-mono text-[10px] text-slate-500">{c.hex}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}

        <SaveStudyBar
          toolId={tool.id}
          toolName={tool.name}
          defaultTitle={`${system} Primary-Secondary Hierarchy`}
          colors={[...specs.primaries, ...specs.secondaries].map((c) => c.hex)}
          defaultNotes={specs.modeNote}
        />
      </div>
    </div>
  );
};

// 2503. Hue Explorer
const HueExplorerTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [hue, setHue] = useState(210);
  const [fixedSat, setFixedSat] = useState(85);
  const [fixedLight, setFixedLight] = useState(50);
  const currentHex = hslToHex({h: hue, s: fixedSat, l: fixedLight});
  const stepHues = Array.from({length: 12}, (_, i) => i * 30);

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Hue Explorer</h2>
          <p className="text-slate-500">Isolate pure hue angle (0°–360°) while holding saturation and lightness fixed.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <InteractiveColorWheelSvg baseHue={hue} saturation={fixedSat} lightness={fixedLight} onSelectHue={setHue} />
          <div className="space-y-3">
            <label className="block space-y-1">
              <div className="flex justify-between font-semibold">
                <span>Hue Angle (0°–359°)</span>
                <span className="font-mono">{Math.round(hue)}° · {classifyHueFamily(hue, fixedSat, fixedLight)}</span>
              </div>
              <input type="range" min={0} max={359} value={hue} onChange={(e) => setHue(Number(e.target.value))} aria-label="Hue angle" className="w-full accent-blue-600" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <div className="flex justify-between"><span>Locked Saturation</span><span className="font-mono">{fixedSat}%</span></div>
                <input type="range" min={15} max={100} value={fixedSat} onChange={(e) => setFixedSat(Number(e.target.value))} className="w-full accent-blue-600" />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between"><span>Locked Lightness</span><span className="font-mono">{fixedLight}%</span></div>
                <input type="range" min={20} max={80} value={fixedLight} onChange={(e) => setFixedLight(Number(e.target.value))} className="w-full accent-blue-600" />
              </label>
            </div>
            <SwatchReadoutCard hex={currentHex} label={`Hue ${Math.round(hue)}°`} />
          </div>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-12 gap-1.5">
          {stepHues.map((h) => {
            const c = hslToHex({h, s: fixedSat, l: fixedLight});
            return (
              <button
                key={h}
                type="button"
                onClick={() => setHue(h)}
                className={`p-1.5 rounded-lg border text-center ${Math.abs(hue - h) < 15 ? 'ring-2 ring-blue-600 border-blue-600' : 'border-slate-200 dark:border-slate-700'}`}
              >
                <div className="h-8 rounded mb-1" style={{backgroundColor: c}} />
                <div className="font-mono text-[10px]">{h}°</div>
              </button>
            );
          })}
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Hue Study ${Math.round(hue)}°`} colors={[currentHex]} />
      </div>
    </div>
  );
};

// 2504. Saturation Explorer
const SaturationExplorerTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [hue, setHue] = useState(14);
  const [lightness, setLightness] = useState(52);
  const [sat, setSat] = useState(75);
  const ramp = [0, 15, 30, 45, 60, 75, 90, 100];
  const activeHex = hslToHex({h: hue, s: sat, l: lightness});

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Saturation Explorer</h2>
          <p className="text-slate-500">Examine how reducing saturation shifts vivid colour toward achromatic neutral grey without changing hue angle.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1">
            <div className="flex justify-between font-semibold"><span>Saturation</span><span className="font-mono">{sat}%</span></div>
            <input type="range" min={0} max={100} value={sat} onChange={(e) => setSat(Number(e.target.value))} className="w-full accent-blue-600" />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between font-semibold"><span>Hue</span><span className="font-mono">{hue}°</span></div>
            <input type="range" min={0} max={359} value={hue} onChange={(e) => setHue(Number(e.target.value))} className="w-full accent-blue-600" />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between font-semibold"><span>Lightness</span><span className="font-mono">{lightness}%</span></div>
            <input type="range" min={20} max={80} value={lightness} onChange={(e) => setLightness(Number(e.target.value))} className="w-full accent-blue-600" />
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-2">
          {ramp.map((s) => {
            const c = hslToHex({h: hue, s, l: lightness});
            return (
              <button key={s} type="button" onClick={() => setSat(s)} className={`p-2 rounded-xl border text-left ${sat === s ? 'ring-2 ring-blue-600 border-blue-600' : 'border-slate-200 dark:border-slate-800'}`}>
                <div className="h-12 rounded mb-1.5" style={{backgroundColor: c}} />
                <div className="font-semibold">S: {s}%</div>
                <div className="font-mono text-[10px] text-slate-500">{c}</div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <SwatchReadoutCard hex={activeHex} label={`Current Saturation: ${sat}%`} />
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
            <div className="font-bold text-slate-900 dark:text-white">Visual Effect Comparison (Surface & Accent)</div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700" style={{backgroundColor: hslToHex({h: hue, s: Math.min(22, sat), l: 94}), color: '#0F172A'}}>
              <div className="font-bold mb-1">Softened Background Surface ({Math.min(22, sat)}% sat)</div>
              <p className="text-[11px] mb-2">Low saturation surfaces stay restful during long reading while keeping hue character.</p>
              <span className="inline-block px-3 py-1 rounded-md font-semibold text-[11px]" style={{backgroundColor: activeHex, color: wcagContrastRatio(activeHex, '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#0F172A'}}>
                Accent Badge ({sat}% sat)
              </span>
            </div>
          </div>
        </div>
        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Saturation Ramp H${hue}`} colors={ramp.map((s) => hslToHex({h: hue, s, l: lightness}))} />
      </div>
    </div>
  );
};

// 2505. Brightness & Value Explorer
const BrightnessValueExplorerTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [hex, setHex] = useState('#2563EB');
  const hsl = rgbToHsl(hexToRgb(hex));
  const hsv = rgbToHsv(hexToRgb(hex));
  const lab = rgbToLab(hexToRgb(hex));

  const comparisonHues = [
    {label: 'Yellow (60°)', hex: hslToHex({h: 60, s: 100, l: 50})},
    {label: 'Cyan (180°)', hex: hslToHex({h: 180, s: 100, l: 50})},
    {label: 'Green (120°)', hex: hslToHex({h: 120, s: 100, l: 50})},
    {label: 'Red (0°)', hex: hslToHex({h: 0, s: 100, l: 50})},
    {label: 'Blue (240°)', hex: hslToHex({h: 240, s: 100, l: 50})},
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Brightness & Value Explorer</h2>
          <p className="text-slate-500">Contrast mathematical HSL Lightness / HSV Value with perceptual CIELAB L* tonal value.</p>
        </div>

        <ColorControlBar hex={hex} onChangeHex={setHex} />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            <div className="text-slate-500">HSL Lightness (L)</div>
            <div className="text-xl font-mono font-bold">{hsl.l}%</div>
            <div className="h-2 rounded bg-slate-200 dark:bg-slate-800 mt-1"><div className="h-2 rounded bg-blue-600" style={{width: `${hsl.l}%`}} /></div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            <div className="text-slate-500">HSV Brightness (V)</div>
            <div className="text-xl font-mono font-bold">{hsv.v}%</div>
            <div className="h-2 rounded bg-slate-200 dark:bg-slate-800 mt-1"><div className="h-2 rounded bg-indigo-600" style={{width: `${hsv.v}%`}} /></div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            <div className="text-slate-500">Perceptual CIELAB L*</div>
            <div className="text-xl font-mono font-bold">{lab.L.toFixed(1)}</div>
            <div className="h-2 rounded bg-slate-200 dark:bg-slate-800 mt-1"><div className="h-2 rounded bg-emerald-600" style={{width: `${Math.min(100, lab.L)}%`}} /></div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
          <div className="font-bold text-slate-900 dark:text-white">Why Equal HSL Lightness (L=50%) ≠ Equal Perceptual Value (L*)</div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            {comparisonHues.map((c) => {
              const cLab = rgbToLab(hexToRgb(c.hex));
              return (
                <button key={c.label} type="button" onClick={() => setHex(c.hex)} className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-left">
                  <div className="h-12" style={{backgroundColor: c.hex}} />
                  <div className="p-2">
                    <div className="font-semibold">{c.label}</div>
                    <div className="text-[10px] font-mono text-slate-500">HSL L=50% · L*={cLab.L.toFixed(1)}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Value Comparison (${hex})`} colors={[hex, ...comparisonHues.map((c) => c.hex)]} />
      </div>
    </div>
  );
};

// 2506. Tint, Shade & Tone Explorer
const TintShadeToneTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [hex, setHex] = useState('#E11D48');
  const ratios = [0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.84, 0.94];
  const tints = ratios.map((r) => mixHexLinear(hex, '#FFFFFF', r));
  const shades = ratios.map((r) => mixHexLinear(hex, '#000000', r));
  const tones = ratios.map((r) => mixHexLinear(hex, '#808080', r));

  const renderStrip = (title: string, desc: string, items: string[]) => (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-bold text-slate-900 dark:text-white">{title}</span>
        <span className="text-[11px] text-slate-500">{desc}</span>
      </div>
      <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
        {items.map((c, idx) => (
          <div key={`${title}-${idx}`} className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="h-10" style={{backgroundColor: c}} />
            <div className="p-1.5 font-mono text-[10px] text-center">{c}</div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Tint, Shade & Tone Explorer</h2>
          <p className="text-slate-500">Compare adding White (Tints), Black (Shades), and 50% Grey (Tones) to any anchor colour.</p>
        </div>
        <ColorControlBar hex={hex} onChangeHex={setHex} />
        {renderStrip('Tints (+ White)', 'Increases lightness cleanly toward pastel', tints)}
        {renderStrip('Shades (+ Black)', 'Decreases lightness toward deep shadow', shades)}
        {renderStrip('Tones (+ Neutral Grey #808080)', 'Softens saturation/chroma while preserving mid-value', tones)}
        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Tint/Shade/Tone (${hex})`} colors={[tints[2], hex, shades[2], tones[3]]} />
      </div>
    </div>
  );
};

// 2507. Warm & Cool Colour Explorer
const WarmCoolExplorerTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [hex, setHex] = useState('#F97316');
  const hsl = rgbToHsl(hexToRgb(hex));
  const warm = isWarmHue(hsl.h);

  const relativePairs = [
    {family: 'Red', warmLabel: 'Warm Tomato Red (#EF4444)', warmHex: '#EF4444', coolLabel: 'Cool Crimson Red (#BE123C)', coolHex: '#BE123C'},
    {family: 'Yellow', warmLabel: 'Warm Amber Yellow (#F59E0B)', warmHex: '#F59E0B', coolLabel: 'Cool Lemon Yellow (#EAB308)', coolHex: '#EAB308'},
    {family: 'Blue', warmLabel: 'Warm Cyan-Blue (#0284C7)', warmHex: '#0284C7', coolLabel: 'Cool Ultramarine Blue (#4338CA)', coolHex: '#4338CA'},
    {family: 'Green', warmLabel: 'Warm Olive Green (#65A30D)', warmHex: '#65A30D', coolLabel: 'Cool Pine Teal (#0D9488)', coolHex: '#0D9488'},
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Warm & Cool Colour Explorer</h2>
          <p className="text-slate-500">Explore broad wheel warmth vs coolness and relative temperature bias inside individual hue families.</p>
        </div>

        <ColorControlBar hex={hex} onChangeHex={setHex} />

        <div className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-2 ${warm ? 'border-orange-300 bg-orange-50/70 dark:bg-orange-950/30' : 'border-sky-300 bg-sky-50/70 dark:bg-sky-950/30'}`}>
          <div>
            <div className="font-bold text-sm">{warm ? 'Warm Colour Family' : 'Cool Colour Family'}</div>
            <div className="text-slate-600 dark:text-slate-300">
              Hue {hsl.h}° ({classifyHueFamily(hsl.h, hsl.s, hsl.l)}) — {warm ? 'Warm hues tend to visually advance in compositions.' : 'Cool hues tend to recede spatially and create calmer depth.'}
            </div>
          </div>
          <div className="w-12 h-12 rounded-lg border border-white shadow" style={{backgroundColor: hex}} />
        </div>

        <div className="space-y-2">
          <div className="font-bold text-slate-900 dark:text-white">Relative Temperature Within the Same Hue Family</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {relativePairs.map((pair) => (
              <div key={pair.family} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <div className="font-bold">{pair.family} Family Comparison</div>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setHex(pair.warmHex)} className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-left">
                    <div className="h-10 rounded mb-1" style={{backgroundColor: pair.warmHex}} />
                    <div className="font-semibold text-[11px]">{pair.warmLabel}</div>
                  </button>
                  <button type="button" onClick={() => setHex(pair.coolHex)} className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-left">
                    <div className="h-10 rounded mb-1" style={{backgroundColor: pair.coolHex}} />
                    <div className="font-semibold text-[11px]">{pair.coolLabel}</div>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Warm/Cool Study (${hex})`} colors={[hex, '#EF4444', '#0284C7']} />
      </div>
    </div>
  );
};

// 2508. Neutral Colour Explorer
const NeutralColourExplorerTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [undertone, setUndertone] = useState<'pure' | 'warm' | 'cool' | 'earth'>('warm');
  const [tintStrength, setTintStrength] = useState(14);

  const levels = [96, 88, 76, 60, 44, 28, 16, 8];
  const baseHue = undertone === 'warm' ? 36 : undertone === 'cool' ? 215 : undertone === 'earth' ? 28 : 0;
  const sat = undertone === 'pure' ? 0 : undertone === 'earth' ? Math.min(35, tintStrength + 8) : tintStrength;
  const swatches = levels.map((l) => hslToHex({h: baseHue, s: sat, l}));

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Neutral Colour Explorer</h2>
          <p className="text-slate-500">Compare pure achromatic greys (R=G=B) with warm, cool, and earthy near-neutrals used in typography and architectural surfaces.</p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {([
              {id: 'pure', label: 'Pure Achromatic (0% sat)'},
              {id: 'warm', label: 'Warm Greys / Ivory'},
              {id: 'cool', label: 'Cool Slate Greys'},
              {id: 'earth', label: 'Earth Taupe / Umber'},
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setUndertone(t.id)}
                className={`px-3 py-1.5 rounded-lg font-semibold border ${undertone === t.id ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          {undertone !== 'pure' && (
            <label className="flex items-center gap-2">
              <span>Undertone Chroma: {sat}%</span>
              <input type="range" min={3} max={28} value={tintStrength} onChange={(e) => setTintStrength(Number(e.target.value))} className="accent-blue-600" />
            </label>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-2">
          {swatches.map((c, idx) => {
            const rgb = hexToRgb(c);
            return (
              <div key={`${c}-${idx}`} className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="h-16" style={{backgroundColor: c}} />
                <div className="p-2 text-[10px] font-mono">
                  <div className="font-bold">{c}</div>
                  <div className="text-slate-500">L={levels[idx]}%</div>
                  <div className="text-slate-500">{rgb.r},{rgb.g},{rgb.b}</div>
                </div>
              </div>
            );
          })}
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Neutral Scale (${undertone})`} colors={swatches} />
      </div>
    </div>
  );
};

// 2509. Colour Relationships Explorer
const ColourRelationshipsExplorerTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [hexA, setHexA] = useState('#2563EB');
  const [hexB, setHexB] = useState('#F97316');

  const hslA = rgbToHsl(hexToRgb(hexA));
  const hslB = rgbToHsl(hexToRgb(hexB));
  const diffDeg = Math.min(Math.abs(hslA.h - hslB.h), 360 - Math.abs(hslA.h - hslB.h));
  const contrast = wcagContrastRatio(hexA, hexB);
  const de00 = deltaE2000(rgbToLab(hexToRgb(hexA)), rgbToLab(hexToRgb(hexB)));

  const relationType =
    diffDeg <= 15
      ? 'Monochromatic / Near-Identical Hue'
      : diffDeg <= 45
        ? 'Analogous Neighbours'
        : diffDeg >= 160
          ? 'Complementary (Near-Opposite)'
          : diffDeg >= 105 && diffDeg <= 135
            ? 'Triadic Angular Separation (~120°)'
            : 'Intermediate / Accent Contrast';

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Colour Relationships Explorer</h2>
          <p className="text-slate-500">Inspect wheel separation, WCAG contrast, and perceptual CIEDE2000 distance between two colours.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <ColorControlBar hex={hexA} onChangeHex={setHexA} label="Colour A" />
          <ColorControlBar hex={hexB} onChangeHex={setHexB} label="Colour B" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <InteractiveColorWheelSvg
            baseHue={hslA.h}
            overlayAngles={[hslA.h, hslB.h]}
            onSelectHue={(h) => setHexA(hslToHex({h, s: hslA.s || 80, l: hslA.l || 50}))}
          />
          <div className="space-y-3">
            <div className="rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/70 dark:bg-blue-950/30 p-3.5 space-y-1.5">
              <div className="font-bold text-sm text-blue-900 dark:text-blue-200">{relationType}</div>
              <div className="grid grid-cols-3 gap-2 pt-1 font-mono">
                <div><span className="text-slate-500 block text-[10px]">Wheel Angle</span><strong>{Math.round(diffDeg)}°</strong></div>
                <div><span className="text-slate-500 block text-[10px]">WCAG Ratio</span><strong>{contrast.toFixed(2)}:1</strong></div>
                <div><span className="text-slate-500 block text-[10px]">ΔE2000</span><strong>{de00.toFixed(1)}</strong></div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <SwatchReadoutCard hex={hexA} label="Colour A" />
              <SwatchReadoutCard hex={hexB} label="Colour B" />
            </div>
          </div>
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Relationship ${hexA} vs ${hexB}`} colors={[hexA, hexB]} />
      </div>
    </div>
  );
};

// 2510. Colour Theory Learning Quiz
const ColourTheoryQuizTool: React.FC<ToolComponentProps> = ({tool}) => {
  const fundamentalQuestions = useMemo(
    () => COLOR_QUIZ_BANK.filter((q) => q.topic === 'Fundamentals' || q.topic === 'Harmony').slice(0, 8),
    []
  );
  const [deck, setDeck] = useState(() => shuffleWithCrypto(fundamentalQuestions));
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const current = deck[index];

  const handleChoose = (optIdx: number) => {
    if (selected !== null) return;
    setSelected(optIdx);
    if (optIdx === current.answerIndex) {
      setScore((s) => s + 1);
    }
  };

  const handleNext = async () => {
    if (index + 1 >= deck.length) {
      setFinished(true);
      await saveColorQuizAttempt('Fundamentals Quiz', score, deck.length);
    } else {
      setIndex((i) => i + 1);
      setSelected(null);
    }
  };

  const restart = () => {
    setDeck(shuffleWithCrypto(fundamentalQuestions));
    setIndex(0);
    setSelected(null);
    setScore(0);
    setFinished(false);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{tool.name}</h2>
            <p className="text-slate-500">Crypto-shuffled fundamentals & harmony assessment with instant explanations.</p>
          </div>
          <button type="button" onClick={restart} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1">
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>

        {finished ? (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-5 text-center space-y-3">
            <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-300">{score} / {deck.length}</div>
            <p className="text-slate-600 dark:text-slate-300">Attempt saved locally to your Suite 96 Dashboard.</p>
            <button type="button" onClick={restart} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
              Try New Shuffled Set
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex justify-between text-[11px] font-semibold text-slate-500">
              <span>Question {index + 1} of {deck.length}</span>
              <span>Score: {score}</span>
            </div>
            <div className="font-bold text-sm text-slate-900 dark:text-white">{current.question}</div>
            <div className="space-y-2">
              {current.options.map((opt, idx) => {
                const isCorrect = idx === current.answerIndex;
                const isPicked = idx === selected;
                let cls = 'border-slate-200 dark:border-slate-700 hover:border-blue-500';
                if (selected !== null) {
                  if (isCorrect) cls = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                  else if (isPicked) cls = 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200';
                }
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleChoose(idx)}
                    className={`w-full text-left p-3 rounded-xl border flex items-center justify-between gap-2 ${cls}`}
                  >
                    <span>{opt}</span>
                    {selected !== null && isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                    {selected !== null && isPicked && !isCorrect && <XCircle className="w-4 h-4 text-rose-600 shrink-0" />}
                  </button>
                );
              })}
            </div>
            {selected !== null && (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <p className="text-slate-700 dark:text-slate-300">{current.explanation}</p>
                <button type="button" onClick={handleNext} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">
                  {index + 1 >= deck.length ? 'Finish Quiz' : 'Next Question'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export function renderBatch26CatA(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b26-2501':
      return <ColourWheelExplorerTool {...props} />;
    case 'b26-2502':
      return <PrimarySecondaryExplorerTool {...props} />;
    case 'b26-2503':
      return <HueExplorerTool {...props} />;
    case 'b26-2504':
      return <SaturationExplorerTool {...props} />;
    case 'b26-2505':
      return <BrightnessValueExplorerTool {...props} />;
    case 'b26-2506':
      return <TintShadeToneTool {...props} />;
    case 'b26-2507':
      return <WarmCoolExplorerTool {...props} />;
    case 'b26-2508':
      return <NeutralColourExplorerTool {...props} />;
    case 'b26-2509':
      return <ColourRelationshipsExplorerTool {...props} />;
    case 'b26-2510':
      return <ColourTheoryQuizTool {...props} />;
    default:
      return null;
  }
}
