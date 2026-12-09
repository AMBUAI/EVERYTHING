import React, {useMemo, useState} from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {
  classifyHueFamily,
  computeHarmonyAngles,
  deltaE2000,
  hexToRgb,
  hslToHex,
  normalizeHue,
  rgbToHsl,
  rgbToLab,
  wcagContrastRatio,
  type HarmonyScheme,
} from './batch26ColorMath';
import {
  ColorControlBar,
  DisplayCaveatBanner,
  InteractiveColorWheelSvg,
  SaveStudyBar,
  SwatchReadoutCard,
} from './batch26ColorVisuals';

interface HarmonyStudyConfig {
  title: string;
  subtitle: string;
  scheme: HarmonyScheme;
  explanation: string;
  allowSpread?: boolean;
  defaultSpread?: number;
  allowSatTrim?: boolean;
}

const GenericHarmonyStudy: React.FC<ToolComponentProps & HarmonyStudyConfig> = ({
  tool,
  title,
  subtitle,
  scheme,
  explanation,
  allowSpread = false,
  defaultSpread = 30,
  allowSatTrim = true,
}) => {
  const [hex, setHex] = useState('#2563EB');
  const [spread, setSpread] = useState(defaultSpread);
  const [supportSatTrim, setSupportSatTrim] = useState(15);
  const [rectOrSquare, setRectOrSquare] = useState<'tetradic-square' | 'tetradic-rect'>(
    scheme === 'tetradic-rect' ? 'tetradic-rect' : 'tetradic-square'
  );

  const activeScheme = scheme === 'tetradic-square' || scheme === 'tetradic-rect' ? rectOrSquare : scheme;
  const hsl = rgbToHsl(hexToRgb(hex));

  const harmonySwatches = useMemo(() => {
    if (activeScheme === 'monochromatic') {
      return [
        {role: 'Tint Light', hex: hslToHex({h: hsl.h, s: Math.max(18, hsl.s - 25), l: 90})},
        {role: 'Soft Surface', hex: hslToHex({h: hsl.h, s: Math.max(20, hsl.s - 15), l: 74})},
        {role: 'Base Hue', hex},
        {role: 'Muted Mid', hex: hslToHex({h: hsl.h, s: Math.max(20, Math.round(hsl.s * 0.55)), l: 48})},
        {role: 'Deep Shade', hex: hslToHex({h: hsl.h, s: hsl.s, l: 24})},
      ];
    }
    const angles = computeHarmonyAngles(hsl.h, activeScheme, spread);
    return angles.map((ang, idx) => ({
      role: idx === 0 ? 'Primary Anchor' : `Harmony #${idx + 1}`,
      hex:
        idx === 0
          ? hex
          : hslToHex({
              h: ang,
              s: Math.max(20, hsl.s - supportSatTrim),
              l: idx % 2 === 1 ? Math.min(72, Math.max(35, hsl.l)) : hsl.l,
            }),
    }));
  }, [activeScheme, hex, hsl.h, hsl.l, hsl.s, spread, supportSatTrim]);

  const wheelAngles = useMemo(() => {
    if (activeScheme === 'monochromatic') return [hsl.h];
    return computeHarmonyAngles(hsl.h, activeScheme, spread);
  }, [activeScheme, hsl.h, spread]);

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{title}</h2>
            <p className="text-slate-500">{subtitle}</p>
          </div>
          {(scheme === 'tetradic-square' || scheme === 'tetradic-rect') && (
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setRectOrSquare('tetradic-square')}
                className={`px-3 py-1.5 rounded-lg font-semibold border ${rectOrSquare === 'tetradic-square' ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}
              >
                Square (90°)
              </button>
              <button
                type="button"
                onClick={() => setRectOrSquare('tetradic-rect')}
                className={`px-3 py-1.5 rounded-lg font-semibold border ${rectOrSquare === 'tetradic-rect' ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}
              >
                Rectangle (60°/120°)
              </button>
            </div>
          )}
        </div>

        <ColorControlBar hex={hex} onChangeHex={setHex} />

        {(allowSpread || allowSatTrim) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {allowSpread && (
              <label className="space-y-1">
                <div className="flex justify-between font-semibold">
                  <span>Angular Spread</span>
                  <span className="font-mono">{spread}°</span>
                </div>
                <input type="range" min={15} max={50} value={spread} onChange={(e) => setSpread(Number(e.target.value))} className="w-full accent-blue-600" />
              </label>
            )}
            {allowSatTrim && activeScheme !== 'monochromatic' && (
              <label className="space-y-1">
                <div className="flex justify-between font-semibold">
                  <span>Supporting Saturation Balance (−%)</span>
                  <span className="font-mono">−{supportSatTrim}%</span>
                </div>
                <input type="range" min={0} max={45} value={supportSatTrim} onChange={(e) => setSupportSatTrim(Number(e.target.value))} className="w-full accent-blue-600" />
              </label>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <InteractiveColorWheelSvg
            baseHue={hsl.h}
            saturation={Math.max(30, hsl.s)}
            lightness={Math.min(75, Math.max(28, hsl.l))}
            overlayAngles={wheelAngles}
            onSelectHue={(h) => setHex(hslToHex({h, s: hsl.s || 80, l: hsl.l || 50}))}
          />
          <div className="space-y-3">
            <div className="rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/70 dark:bg-blue-950/30 p-3 text-slate-800 dark:text-slate-200">
              <div className="font-bold mb-1">Design Principle</div>
              <p>{explanation}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
              <div className="font-semibold">Live Composition Preview</div>
              <div className="flex rounded-lg overflow-hidden h-16 border border-slate-200 dark:border-slate-700">
                {harmonySwatches.map((s, i) => (
                  <div
                    key={`${s.role}-${i}`}
                    style={{backgroundColor: s.hex, flex: i === 0 ? 3 : 1.5}}
                    className="flex items-end p-1.5 text-[10px] font-mono font-bold"
                    title={`${s.role}: ${s.hex}`}
                  >
                    <span
                      className="px-1 rounded"
                      style={{
                        backgroundColor: 'rgba(15,23,42,0.55)',
                        color: '#FFFFFF',
                      }}
                    >
                      {s.hex}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className={`grid gap-2.5 ${harmonySwatches.length <= 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5'}`}>
          {harmonySwatches.map((s, idx) => (
            <SwatchReadoutCard key={`${s.role}-${idx}`} hex={s.hex} roleBadge={s.role} />
          ))}
        </div>

        <SaveStudyBar
          toolId={tool.id}
          toolName={tool.name}
          defaultTitle={`${title} (${hex})`}
          colors={harmonySwatches.map((s) => s.hex)}
          defaultNotes={explanation}
        />
        <DisplayCaveatBanner />
      </div>
    </div>
  );
};

// 2518. Colour Harmony Comparison
const HarmonyComparisonTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [hex, setHex] = useState('#2563EB');
  const hsl = rgbToHsl(hexToRgb(hex));

  const systems: Array<{name: string; scheme: HarmonyScheme; note: string}> = [
    {name: 'Complementary (180°)', scheme: 'complementary', note: 'Maximum contrast between two opposites.'},
    {name: 'Analogous (±30°)', scheme: 'analogous', note: 'Calm adjacent neighbours.'},
    {name: 'Triadic (120°)', scheme: 'triadic', note: 'Balanced high-variety triangle.'},
    {name: 'Split-Complementary (180°±30°)', scheme: 'split-complementary', note: 'Strong contrast with lower vibration.'},
    {name: 'Tetradic Square (90°)', scheme: 'tetradic-square', note: 'Four equidistant accent roles.'},
    {name: 'Monochromatic (Tints/Shades)', scheme: 'monochromatic', note: 'Single hue varying value & chroma.'},
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Colour Harmony Comparison</h2>
          <p className="text-slate-500">Compare all six major harmony systems simultaneously from one anchor colour.</p>
        </div>
        <ColorControlBar hex={hex} onChangeHex={setHex} />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {systems.map((sys) => {
            const swatches =
              sys.scheme === 'monochromatic'
                ? [
                    hslToHex({h: hsl.h, s: Math.max(20, hsl.s - 20), l: 82}),
                    hex,
                    hslToHex({h: hsl.h, s: Math.max(25, hsl.s - 25), l: 42}),
                    hslToHex({h: hsl.h, s: hsl.s, l: 22}),
                  ]
                : computeHarmonyAngles(hsl.h, sys.scheme, 30).map((a, idx) =>
                    idx === 0 ? hex : hslToHex({h: a, s: hsl.s || 75, l: hsl.l || 50})
                  );
            return (
              <div key={sys.name} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <div className="font-bold text-slate-900 dark:text-white">{sys.name}</div>
                <div className="text-[11px] text-slate-500">{sys.note}</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {swatches.map((c, idx) => (
                    <div key={`${sys.name}-${idx}`} className="rounded border border-slate-200 dark:border-slate-700 overflow-hidden">
                      <div className="h-10" style={{backgroundColor: c}} />
                      <div className="p-1 font-mono text-[10px] text-center">{c}</div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Harmony Matrix (${hex})`} colors={[hex]} />
      </div>
    </div>
  );
};

// 2519. Colour Balance & Proportion Explorer
const ColourBalanceProportionTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [dominant, setDominant] = useState('#F1F5F9');
  const [secondary, setSecondary] = useState('#1E293B');
  const [accent, setAccent] = useState('#E11D48');
  const [domPct, setDomPct] = useState(60);
  const [secPct, setSecPct] = useState(30);
  const accPct = Math.max(0, 100 - domPct - secPct);

  const normalizeSliders = (nextDom: number, nextSec: number) => {
    const d = Math.min(90, Math.max(10, nextDom));
    const s = Math.min(100 - d, Math.max(5, nextSec));
    setDomPct(d);
    setSecPct(s);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Colour Balance & Proportion Explorer</h2>
            <p className="text-slate-500">Test the 60-30-10 visual hierarchy rule and compare uneven vs equal-area palettes.</p>
          </div>
          <div className="flex gap-1.5">
            <button type="button" onClick={() => normalizeSliders(60, 30)} className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">
              60 / 30 / 10 Classic
            </button>
            <button type="button" onClick={() => normalizeSliders(34, 33)} className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">
              34 / 33 / 33 Cluttered
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
            <div className="flex justify-between font-semibold"><span>Dominant ({domPct}%)</span><span className="font-mono">{dominant}</span></div>
            <input type="color" value={dominant} onChange={(e) => setDominant(e.target.value.toUpperCase())} className="w-full h-8 cursor-pointer" />
            <input type="range" min={15} max={85} value={domPct} onChange={(e) => normalizeSliders(Number(e.target.value), secPct)} className="w-full accent-blue-600" />
          </label>
          <label className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
            <div className="flex justify-between font-semibold"><span>Secondary ({secPct}%)</span><span className="font-mono">{secondary}</span></div>
            <input type="color" value={secondary} onChange={(e) => setSecondary(e.target.value.toUpperCase())} className="w-full h-8 cursor-pointer" />
            <input type="range" min={5} max={80} value={secPct} onChange={(e) => normalizeSliders(domPct, Number(e.target.value))} className="w-full accent-blue-600" />
          </label>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
            <div className="flex justify-between font-semibold"><span>Accent ({accPct}%)</span><span className="font-mono">{accent}</span></div>
            <input type="color" value={accent} onChange={(e) => setAccent(e.target.value.toUpperCase())} className="w-full h-8 cursor-pointer" />
            <div className="text-[11px] text-slate-500 pt-1">Remainder allocated automatically so proportions equal 100%.</div>
          </div>
        </div>

        {/* Proportion Strip */}
        <div className="h-12 rounded-xl overflow-hidden flex border border-slate-300 dark:border-slate-700 font-mono text-[11px] font-bold">
          <div style={{width: `${domPct}%`, backgroundColor: dominant, color: wcagContrastRatio(dominant, '#0F172A') >= 4.5 ? '#0F172A' : '#FFFFFF'}} className="flex items-center justify-center">
            {domPct}%
          </div>
          <div style={{width: `${secPct}%`, backgroundColor: secondary, color: wcagContrastRatio(secondary, '#0F172A') >= 4.5 ? '#0F172A' : '#FFFFFF'}} className="flex items-center justify-center">
            {secPct}%
          </div>
          <div style={{width: `${accPct}%`, backgroundColor: accent, color: wcagContrastRatio(accent, '#0F172A') >= 4.5 ? '#0F172A' : '#FFFFFF'}} className="flex items-center justify-center">
            {accPct}%
          </div>
        </div>

        {/* Live Poster / UI Mockup */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3" style={{backgroundColor: dominant}}>
          <div className="p-4 rounded-xl" style={{backgroundColor: secondary, color: wcagContrastRatio(secondary, '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#0F172A'}}>
            <div className="text-sm font-bold">Secondary Structural Card ({secPct}% Weight)</div>
            <p className="text-[11px] opacity-90 mt-1">
              Restrained dominant & secondary surfaces let the {accPct}% accent stand out decisively without fatiguing the viewer.
            </p>
            <button
              type="button"
              className="mt-3 px-4 py-1.5 rounded-lg font-bold text-xs"
              style={{backgroundColor: accent, color: wcagContrastRatio(accent, '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#0F172A'}}
            >
              Accent Call-to-Action ({accPct}%)
            </button>
          </div>
        </div>

        <SaveStudyBar
          toolId={tool.id}
          toolName={tool.name}
          defaultTitle={`Balance ${domPct}/${secPct}/${accPct}`}
          colors={[dominant, secondary, accent]}
        />
      </div>
    </div>
  );
};

// 2520. Colour Composition Learning Lab
const ColourCompositionLabTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [challengeIdx, setChallengeIdx] = useState(0);
  const [bgHex, setBgHex] = useState('#F8FAFC');
  const [textHex, setTextHex] = useState('#0F172A');
  const [accentHex, setAccentHex] = useState('#2563EB');

  const challenges = [
    {
      name: 'Challenge 1: High-Legibility Editorial Card',
      goal: 'Ensure body text contrast >= 7.0:1 (AAA) and keep background low-saturation (S <= 20%) while accent differs perceptually (ΔE00 >= 25).',
    },
    {
      name: 'Challenge 2: Balanced Warm Complementary Poster',
      goal: 'Pair a cool background with a warm accent (>= 120° hue separation) while maintaining >= 4.5:1 text legibility.',
    },
  ];

  const bgHsl = rgbToHsl(hexToRgb(bgHex));
  const accHsl = rgbToHsl(hexToRgb(accentHex));
  const textContrast = wcagContrastRatio(textHex, bgHex);
  const accDe00 = deltaE2000(rgbToLab(hexToRgb(bgHex)), rgbToLab(hexToRgb(accentHex)));
  const hueSep = Math.min(Math.abs(bgHsl.h - accHsl.h), 360 - Math.abs(bgHsl.h - accHsl.h));

  const checks =
    challengeIdx === 0
      ? [
          {label: `Text WCAG Contrast (${textContrast.toFixed(2)}:1 >= 7.0:1)`, pass: textContrast >= 7.0},
          {label: `Background Calm Saturation (${bgHsl.s}% <= 20%)`, pass: bgHsl.s <= 20},
          {label: `Accent Separation from BG (ΔE00 ${accDe00.toFixed(1)} >= 25)`, pass: accDe00 >= 25},
        ]
      : [
          {label: `Text WCAG AA Contrast (${textContrast.toFixed(2)}:1 >= 4.5:1)`, pass: textContrast >= 4.5},
          {label: `Accent Contrast Distance (${hueSep}° >= 100° or ΔE >= 30)`, pass: hueSep >= 100 || accDe00 >= 30},
          {label: `Distinct Hue Families (${classifyHueFamily(bgHsl.h, bgHsl.s, bgHsl.l)} vs ${classifyHueFamily(accHsl.h, accHsl.s, accHsl.l)})`, pass: accDe00 >= 25},
        ];

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Colour Composition Learning Lab</h2>
            <p className="text-slate-500">Practise solving real composition criteria with live quantitative colour checks.</p>
          </div>
          <div className="flex gap-1.5">
            {challenges.map((c, idx) => (
              <button
                key={c.name}
                type="button"
                onClick={() => setChallengeIdx(idx)}
                className={`px-3 py-1.5 rounded-lg font-semibold border ${challengeIdx === idx ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}
              >
                Challenge {idx + 1}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 p-3">
          <div className="font-bold text-blue-900 dark:text-blue-200">{challenges[challengeIdx].name}</div>
          <div className="text-blue-800 dark:text-blue-300">{challenges[challengeIdx].goal}</div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1">
            <span className="font-semibold block">Canvas Background ({bgHex})</span>
            <input type="color" value={bgHex} onChange={(e) => setBgHex(e.target.value.toUpperCase())} className="w-full h-9 cursor-pointer" />
          </label>
          <label className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1">
            <span className="font-semibold block">Body Typography ({textHex})</span>
            <input type="color" value={textHex} onChange={(e) => setTextHex(e.target.value.toUpperCase())} className="w-full h-9 cursor-pointer" />
          </label>
          <label className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1">
            <span className="font-semibold block">Focal Accent ({accentHex})</span>
            <input type="color" value={accentHex} onChange={(e) => setAccentHex(e.target.value.toUpperCase())} className="w-full h-9 cursor-pointer" />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-5 space-y-2" style={{backgroundColor: bgHex, color: textHex}}>
            <div className="text-base font-bold">Live Composition Card</div>
            <p>Typography reads comfortably only when luminance contrast separates text cleanly from the canvas.</p>
            <span
              className="inline-block px-3 py-1 rounded-md font-bold"
              style={{
                backgroundColor: accentHex,
                color: wcagContrastRatio(accentHex, '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#0F172A',
              }}
            >
              Focal Highlight
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
            <div className="font-bold text-slate-900 dark:text-white">Automated Evaluation</div>
            {checks.map((ch) => (
              <div
                key={ch.label}
                className={`p-2 rounded-lg border flex items-center justify-between ${
                  ch.pass
                    ? 'border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                    : 'border-amber-300 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                }`}
              >
                <span>{ch.label}</span>
                <strong>{ch.pass ? 'PASS' : 'ADJUST'}</strong>
              </div>
            ))}
          </div>
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={challenges[challengeIdx].name} colors={[bgHex, textHex, accentHex]} />
      </div>
    </div>
  );
};

export function renderBatch26CatB(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b26-2511':
      return (
        <GenericHarmonyStudy
          {...props}
          title="Complementary Colour Study"
          subtitle="Explore opposite 180° hues on the colour wheel and simultaneous-contrast vibrancy."
          scheme="complementary"
          explanation="Complementary colours sit 180° apart on the wheel. Pairing them at equal full saturation creates intense optical vibration; reducing saturation or area on one partner produces balanced focal contrast."
        />
      );
    case 'b26-2512':
      return (
        <GenericHarmonyStudy
          {...props}
          title="Analogous Colour Study"
          subtitle="Study neighbouring hues grouped closely along one arc of the colour wheel."
          scheme="analogous"
          allowSpread
          defaultSpread={30}
          explanation="Analogous harmonies sit side-by-side (typically ±20° to ±45°), mirroring natural transitions like autumn foliage or ocean shallows for cohesive low-friction compositions."
        />
      );
    case 'b26-2513':
      return (
        <GenericHarmonyStudy
          {...props}
          title="Triadic Colour Study"
          subtitle="Explore balanced three-colour equilateral triangles spaced 120° around the wheel."
          scheme="triadic"
          explanation="Triadic palettes deliver broad colour variety with geometric balance. To prevent visual competition, let one hue dominate while softening the remaining two."
        />
      );
    case 'b26-2514':
      return (
        <GenericHarmonyStudy
          {...props}
          title="Tetradic Colour Study"
          subtitle="Switch between Square (90°) and Rectangular (60°/120°) four-colour geometries."
          scheme="tetradic-square"
          explanation="Tetradic harmonies combine two complementary pairs. Square arrangements balance all four hues evenly; Rectangular arrangements group two warmer/cooler pairs for richer directional contrast."
        />
      );
    case 'b26-2515':
      return (
        <GenericHarmonyStudy
          {...props}
          title="Split-Complementary Colour Study"
          subtitle="Pair an anchor hue with the two colours flanking its direct opposite (180° ± spread)."
          scheme="split-complementary"
          allowSpread
          defaultSpread={30}
          explanation="Split-complementary maintains strong contrast against the base hue while softening the edge tension of direct 180° complements."
        />
      );
    case 'b26-2516':
      return (
        <GenericHarmonyStudy
          {...props}
          title="Monochromatic Colour Study"
          subtitle="Craft structured compositions from tints, tones, and shades of a single hue."
          scheme="monochromatic"
          allowSatTrim={false}
          explanation="Monochromatic schemes guarantee hue unity; visual hierarchy must rely cleanly on lightness (value) contrast and restrained saturation steps."
        />
      );
    case 'b26-2517':
      return (
        <GenericHarmonyStudy
          {...props}
          title="Double Complementary Colour Study"
          subtitle="Examine two distinct complementary colour pairs working together."
          scheme="double-complementary"
          allowSpread
          defaultSpread={40}
          explanation="Double complementary palettes provide four active hues; designate one primary pair for structure/CTA and reserve the second pair for secondary badges or illustration depth."
        />
      );
    case 'b26-2518':
      return <HarmonyComparisonTool {...props} />;
    case 'b26-2519':
      return <ColourBalanceProportionTool {...props} />;
    case 'b26-2520':
      return <ColourCompositionLabTool {...props} />;
    default:
      return null;
  }
}
