import React, {useEffect, useMemo, useState} from 'react';
import {Eye, Play, RotateCcw} from 'lucide-react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {
  cmykToRgb,
  deltaE2000,
  deltaE76,
  deltaE94,
  hexToRgb,
  hslToRgb,
  hsvToRgb,
  kelvinToRgb,
  labToRgb,
  rgbToCmyk,
  rgbToHex,
  rgbToHsl,
  rgbToHsv,
  rgbToLab,
  wavelengthToRgb,
} from './batch26ColorMath';
import {PIGMENT_AND_DYE_LIBRARY} from './batch26ColorData';
import {
  ColorControlBar,
  DisplayCaveatBanner,
  SaveStudyBar,
  SwatchReadoutCard,
} from './batch26ColorVisuals';

// 2521. Additive RGB Colour Mixing Lab
const AdditiveRgbLabTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [r, setR] = useState(220);
  const [g, setG] = useState(140);
  const [b, setB] = useState(40);
  const mixedHex = rgbToHex({r, g, b});

  const ry = rgbToHex({r, g, b: 0});
  const gb = rgbToHex({r: 0, g, b});
  const rb = rgbToHex({r, g: 0, b});

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Additive RGB Colour Mixing Lab</h2>
          <p className="text-slate-500">Emitted Red, Green, and Blue light sum upward toward white — the opposite of ink or paint.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <div className="rounded-xl bg-black p-4 flex flex-col items-center justify-center border border-slate-800">
            <svg viewBox="0 0 260 220" className="w-full max-w-[280px]" role="img" aria-label="Overlapping additive RGB light beams">
              <circle cx="130" cy="78" r="56" fill={`rgb(${r}, 0, 0)`} style={{mixBlendMode: 'screen'}} />
              <circle cx="92" cy="142" r="56" fill={`rgb(0, ${g}, 0)`} style={{mixBlendMode: 'screen'}} />
              <circle cx="168" cy="142" r="56" fill={`rgb(0, 0, ${b})`} style={{mixBlendMode: 'screen'}} />
              <text x="130" y="34" fill="#FCA5A5" fontSize="10" textAnchor="middle">R: {r}</text>
              <text x="48" y="185" fill="#86EFAC" fontSize="10" textAnchor="middle">G: {g}</text>
              <text x="212" y="185" fill="#93C5FD" fontSize="10" textAnchor="middle">B: {b}</text>
            </svg>
            <div className="text-white font-mono text-[11px] mt-1">Centre Sum = {mixedHex} (Luminance ↑ as light adds)</div>
          </div>

          <div className="space-y-3">
            <label className="block space-y-1">
              <div className="flex justify-between font-semibold"><span>Red Light Beam (0–255)</span><span className="font-mono">{r}</span></div>
              <input type="range" min={0} max={255} value={r} onChange={(e) => setR(Number(e.target.value))} className="w-full accent-rose-600" />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between font-semibold"><span>Green Light Beam (0–255)</span><span className="font-mono">{g}</span></div>
              <input type="range" min={0} max={255} value={g} onChange={(e) => setG(Number(e.target.value))} className="w-full accent-emerald-600" />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between font-semibold"><span>Blue Light Beam (0–255)</span><span className="font-mono">{b}</span></div>
              <input type="range" min={0} max={255} value={b} onChange={(e) => setB(Number(e.target.value))} className="w-full accent-blue-600" />
            </label>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => {setR(255); setG(255); setB(255);}} className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700">Full White (255,255,255)</button>
              <button type="button" onClick={() => {setR(255); setG(255); setB(0);}} className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700">R+G = Yellow</button>
              <button type="button" onClick={() => {setR(0); setG(255); setB(255);}} className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700">G+B = Cyan</button>
              <button type="button" onClick={() => {setR(255); setG(0); setB(255);}} className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700">R+B = Magenta</button>
            </div>
            <SwatchReadoutCard hex={mixedHex} label="Additive Result" />
          </div>
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Additive Mix ${mixedHex}`} colors={[mixedHex, ry, gb, rb]} />
      </div>
    </div>
  );
};

// 2522. Subtractive CMY Colour Mixing Lab
const SubtractiveCmyLabTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [c, setC] = useState(75);
  const [m, setM] = useState(20);
  const [y, setY] = useState(85);
  const [k, setK] = useState(0);
  const mixedHex = rgbToHex(cmykToRgb({c, m, y, k}));

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Subtractive CMY / CMYK Colour Mixing Lab</h2>
          <p className="text-slate-500">Pigments absorb wavelengths from white paper: Cyan absorbs Red, Magenta absorbs Green, Yellow absorbs Blue.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <div className="rounded-xl bg-white p-4 flex flex-col items-center justify-center border border-slate-200">
            <svg viewBox="0 0 260 220" className="w-full max-w-[280px]" role="img" aria-label="Overlapping subtractive CMY ink filters on white paper">
              <circle cx="130" cy="78" r="56" fill={`rgb(${Math.round(255 * (1 - c / 100))}, 255, 255)`} style={{mixBlendMode: 'multiply'}} />
              <circle cx="92" cy="142" r="56" fill={`rgb(255, ${Math.round(255 * (1 - m / 100))}, 255)`} style={{mixBlendMode: 'multiply'}} />
              <circle cx="168" cy="142" r="56" fill={`rgb(255, 255, ${Math.round(255 * (1 - y / 100))})`} style={{mixBlendMode: 'multiply'}} />
              <text x="130" y="34" fill="#0E7490" fontSize="10" textAnchor="middle" fontWeight="bold">C: {c}%</text>
              <text x="46" y="185" fill="#BE185D" fontSize="10" textAnchor="middle" fontWeight="bold">M: {m}%</text>
              <text x="214" y="185" fill="#A16207" fontSize="10" textAnchor="middle" fontWeight="bold">Y: {y}%</text>
            </svg>
            <div className="text-slate-700 font-mono text-[11px] mt-1">Subtractive Result = {mixedHex} (Adding pigments darkens ↑)</div>
          </div>

          <div className="space-y-3">
            <label className="block space-y-1">
              <div className="flex justify-between font-semibold"><span>Cyan Ink (Absorbs Red)</span><span className="font-mono">{c}%</span></div>
              <input type="range" min={0} max={100} value={c} onChange={(e) => setC(Number(e.target.value))} className="w-full accent-cyan-600" />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between font-semibold"><span>Magenta Ink (Absorbs Green)</span><span className="font-mono">{m}%</span></div>
              <input type="range" min={0} max={100} value={m} onChange={(e) => setM(Number(e.target.value))} className="w-full accent-pink-600" />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between font-semibold"><span>Yellow Ink (Absorbs Blue)</span><span className="font-mono">{y}%</span></div>
              <input type="range" min={0} max={100} value={y} onChange={(e) => setY(Number(e.target.value))} className="w-full accent-amber-500" />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between font-semibold"><span>Key Black (K — Print Shadow Depth)</span><span className="font-mono">{k}%</span></div>
              <input type="range" min={0} max={100} value={k} onChange={(e) => setK(Number(e.target.value))} className="w-full accent-slate-800" />
            </label>
            <SwatchReadoutCard hex={mixedHex} label="Simulated Subtractive Output" />
          </div>
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Subtractive CMYK (${c},${m},${y},${k})`} colors={[mixedHex]} />
      </div>
    </div>
  );
};

// 2523. Digital Colour Model Explorer
const DigitalColourModelExplorerTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [hex, setHex] = useState('#3B82F6');
  const rgb = hexToRgb(hex);
  const hsl = rgbToHsl(rgb);
  const hsv = rgbToHsv(rgb);
  const cmyk = rgbToCmyk(rgb);

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Digital Colour Model Explorer</h2>
          <p className="text-slate-500">Adjust RGB, HSL, HSV (HSB), or CMYK parameters and inspect how every representation updates dynamically.</p>
        </div>
        <ColorControlBar hex={hex} onChangeHex={setHex} />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
            <div className="font-bold">RGB (Hardware Channel Cube)</div>
            {(['r', 'g', 'b'] as const).map((ch) => (
              <label key={ch} className="block">
                <div className="flex justify-between"><span>{ch.toUpperCase()}</span><span className="font-mono">{rgb[ch]}</span></div>
                <input type="range" min={0} max={255} value={rgb[ch]} onChange={(e) => setHex(rgbToHex({...rgb, [ch]: Number(e.target.value)}))} className="w-full accent-blue-600" />
              </label>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
            <div className="font-bold">HSV / HSB (Hue · Saturation · Brightness)</div>
            <label className="block">
              <div className="flex justify-between"><span>Hue</span><span className="font-mono">{hsv.h}°</span></div>
              <input type="range" min={0} max={359} value={hsv.h} onChange={(e) => setHex(rgbToHex(hsvToRgb({...hsv, h: Number(e.target.value)})))} className="w-full accent-indigo-600" />
            </label>
            <label className="block">
              <div className="flex justify-between"><span>HSV Saturation</span><span className="font-mono">{hsv.s}%</span></div>
              <input type="range" min={0} max={100} value={hsv.s} onChange={(e) => setHex(rgbToHex(hsvToRgb({...hsv, s: Number(e.target.value)})))} className="w-full accent-indigo-600" />
            </label>
            <label className="block">
              <div className="flex justify-between"><span>Brightness (Value)</span><span className="font-mono">{hsv.v}%</span></div>
              <input type="range" min={0} max={100} value={hsv.v} onChange={(e) => setHex(rgbToHex(hsvToRgb({...hsv, v: Number(e.target.value)})))} className="w-full accent-indigo-600" />
            </label>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 font-mono grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          <div><span className="text-slate-500 block text-[10px]">HEX</span>{hex}</div>
          <div><span className="text-slate-500 block text-[10px]">RGB</span>{rgb.r}, {rgb.g}, {rgb.b}</div>
          <div><span className="text-slate-500 block text-[10px]">HSL</span>{hsl.h}°, {hsl.s}%, {hsl.l}%</div>
          <div><span className="text-slate-500 block text-[10px]">CMYK</span>{cmyk.c}%, {cmyk.m}%, {cmyk.y}%, {cmyk.k}%</div>
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Model Readout (${hex})`} colors={[hex]} />
        <DisplayCaveatBanner />
      </div>
    </div>
  );
};

// 2524. CIELAB Colour Explorer
const CielabExplorerTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [L, setL] = useState(62);
  const [a, setA] = useState(28);
  const [b, setB] = useState(-36);

  const converted = useMemo(() => labToRgb({L, a, b}), [L, a, b]);
  const previewHex = rgbToHex(converted.rgb);
  const chroma = Math.sqrt(a * a + b * b);

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">CIELAB (L*a*b*) Colour Explorer</h2>
          <p className="text-slate-500">Explore D65 Lightness (L*), green–red opponent axis (a*), and blue–yellow opponent axis (b*).</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-slate-50 dark:bg-slate-950 flex flex-col items-center">
            <svg
              viewBox="-140 -140 280 280"
              className="w-full max-w-[260px] rounded-xl bg-slate-900 border border-slate-700"
              role="img"
              aria-label="CIELAB a* and b* opponent colour plane"
            >
              <line x1="-130" y1="0" x2="130" y2="0" stroke="#475569" strokeWidth="1" />
              <line x1="0" y1="-130" x2="0" y2="130" stroke="#475569" strokeWidth="1" />
              <circle cx="0" cy="0" r="50" fill="none" stroke="#334155" strokeDasharray="3 3" />
              <circle cx="0" cy="0" r="100" fill="none" stroke="#334155" strokeDasharray="3 3" />
              <text x="115" y="-5" fill="#FCA5A5" fontSize="9" textAnchor="end">+a* Red</text>
              <text x="-115" y="-5" fill="#86EFAC" fontSize="9">+a*− Green</text>
              <text x="6" y="-120" fill="#FDE047" fontSize="9">+b* Yellow</text>
              <text x="6" y="125" fill="#93C5FD" fontSize="9">−b* Blue</text>
              <circle cx={a} cy={-b} r="9" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2" />
              <circle cx={a} cy={-b} r="6" fill={previewHex} />
            </svg>
            <div className="text-[11px] font-mono text-slate-500 mt-1.5">
              Chroma C* = {chroma.toFixed(1)} · {converted.inSrgbGamut ? 'Inside sRGB gamut' : 'Outside sRGB gamut (clipped for screen preview)'}
            </div>
          </div>

          <div className="space-y-3">
            <label className="block space-y-1">
              <div className="flex justify-between font-semibold"><span>L* Lightness (0 Black → 100 White)</span><span className="font-mono">{L}</span></div>
              <input type="range" min={0} max={100} value={L} onChange={(e) => setL(Number(e.target.value))} className="w-full accent-slate-600" />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between font-semibold"><span>a* Opponent (−120 Green ↔ +120 Red)</span><span className="font-mono">{a}</span></div>
              <input type="range" min={-120} max={120} value={a} onChange={(e) => setA(Number(e.target.value))} className="w-full accent-rose-600" />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between font-semibold"><span>b* Opponent (−120 Blue ↔ +120 Yellow)</span><span className="font-mono">{b}</span></div>
              <input type="range" min={-120} max={120} value={b} onChange={(e) => setB(Number(e.target.value))} className="w-full accent-amber-500" />
            </label>

            {!converted.inSrgbGamut && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-2 text-amber-900 dark:text-amber-200">
                Note: This L*a*b* coordinate lies outside standard sRGB; display swatch shows nearest clamped sRGB approximation.
              </div>
            )}

            <SwatchReadoutCard hex={previewHex} label={`sRGB Approximation for Lab(${L}, ${a}, ${b})`} />
          </div>
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`CIELAB (${L}, ${a}, ${b})`} colors={[previewHex]} />
      </div>
    </div>
  );
};

// 2525. Colour Difference Explorer (Delta E)
const ColourDifferenceExplorerTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [hexA, setHexA] = useState('#2563EB');
  const [hexB, setHexB] = useState('#1D4ED8');

  const labA = rgbToLab(hexToRgb(hexA));
  const labB = rgbToLab(hexToRgb(hexB));
  const de00 = deltaE2000(labA, labB);
  const de94 = deltaE94(labA, labB);
  const de76 = deltaE76(labA, labB);

  const band =
    de00 < 1
      ? 'Imperceptible (< 1.0) — virtually indistinguishable to most viewers'
      : de00 < 2
        ? 'Barely Perceptible (1.0–2.0) — detectable upon close side-by-side inspection'
        : de00 < 5
          ? 'Perceptible Difference (2.0–5.0) — recognisable as distinct shades'
          : de00 < 15
            ? 'Clear Colour Difference (5.0–15.0) — clearly separate tones'
            : 'Large Difference (>= 15.0) — distinct colour identities';

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Colour Difference Explorer (ΔE)</h2>
          <p className="text-slate-500">Quantify perceptual difference using CIEDE2000 (ΔE00), CIE94, and CIE76 (ΔE76).</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <ColorControlBar hex={hexA} onChangeHex={setHexA} label="Sample A" />
          <ColorControlBar hex={hexB} onChangeHex={setHexB} label="Sample B" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 p-3">
            <div className="text-slate-500">CIEDE2000 (ΔE00 — Recommended)</div>
            <div className="text-2xl font-mono font-bold text-blue-700 dark:text-blue-300">{de00.toFixed(2)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            <div className="text-slate-500">CIE94 (ΔE94)</div>
            <div className="text-2xl font-mono font-bold">{de94.toFixed(2)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            <div className="text-slate-500">CIE76 Euclidean (ΔE76)</div>
            <div className="text-2xl font-mono font-bold">{de76.toFixed(2)}</div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="grid grid-cols-2 h-20">
            <div style={{backgroundColor: hexA}} className="flex items-center justify-center font-mono font-bold text-white drop-shadow">{hexA}</div>
            <div style={{backgroundColor: hexB}} className="flex items-center justify-center font-mono font-bold text-white drop-shadow">{hexB}</div>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-950">
            <strong>Perceptual Assessment:</strong> {band}
          </div>
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`ΔE00 ${de00.toFixed(2)} (${hexA} vs ${hexB})`} colors={[hexA, hexB]} />
      </div>
    </div>
  );
};

// 2526. Colour Temperature Learning Lab
const ColourTemperatureLabTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [kelvin, setKelvin] = useState(5500);
  const rgb = kelvinToRgb(kelvin);
  const hex = rgbToHex(rgb);

  const presets = [
    {label: 'Candlelight (1,900 K)', k: 1900},
    {label: 'Warm Tungsten (2,700 K)', k: 2700},
    {label: 'Halogen (3,400 K)', k: 3400},
    {label: 'Neutral Office (4,500 K)', k: 4500},
    {label: 'D65 Daylight (6,500 K)', k: 6500},
    {label: 'Clear Blue Sky (9,500 K)', k: 9500},
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Colour Temperature Learning Lab</h2>
          <p className="text-slate-500">Explore Correlated Colour Temperature (Kelvin) from warm amber firelight to cool blue skylight.</p>
        </div>

        <label className="block space-y-1">
          <div className="flex justify-between font-bold">
            <span>Blackbody / CCT Light Source</span>
            <span className="font-mono text-sm">{kelvin.toLocaleString()} K · {hex}</span>
          </div>
          <input type="range" min={1800} max={12000} step={100} value={kelvin} onChange={(e) => setKelvin(Number(e.target.value))} className="w-full accent-amber-600" />
        </label>

        <div className="flex flex-wrap gap-1.5">
          {presets.map((p) => (
            <button key={p.k} type="button" onClick={() => setKelvin(p.k)} className={`px-2.5 py-1.5 rounded-lg border font-semibold ${kelvin === p.k ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between min-h-[150px]" style={{backgroundColor: hex, color: '#0F172A'}}>
            <div className="font-bold text-sm">Simulated Illumination Tint on Neutral Surface</div>
            <div className="text-[11px]">
              Physics fact: lower Kelvin (~2,700 K) emits longer red/amber wavelengths (psychologically "warm"); higher Kelvin (~9,000 K) radiates shorter blue wavelengths (psychologically "cool").
            </div>
          </div>
          <SwatchReadoutCard hex={hex} label={`${kelvin} K White Point`} />
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`CCT ${kelvin}K`} colors={[hex]} />
      </div>
    </div>
  );
};

// 2527. Light Spectrum Explorer
const LightSpectrumExplorerTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [nm, setNm] = useState(550);
  const rgb = wavelengthToRgb(nm);
  const hex = rgbToHex(rgb);
  const freqThz = 299792.458 / nm; // c in nm·THz -> THz

  const bandName =
    nm < 450 ? 'Violet' : nm < 485 ? 'Blue' : nm < 500 ? 'Cyan' : nm < 565 ? 'Green' : nm < 590 ? 'Yellow' : nm < 625 ? 'Orange' : 'Red';

  const bars = Array.from({length: 41}, (_, i) => 380 + i * 10);

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Visible Light Spectrum Explorer (380–780 nm)</h2>
          <p className="text-slate-500">Sweep electromagnetic wavelengths and inspect perceived spectral hue and frequency.</p>
        </div>

        <div className="flex rounded-xl overflow-hidden h-12 border border-slate-300 dark:border-slate-700">
          {bars.map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => setNm(w)}
              title={`${w} nm`}
              aria-label={`Select ${w} nanometres`}
              className={`flex-1 h-full ${Math.abs(w - nm) < 6 ? 'ring-2 ring-white z-10' : ''}`}
              style={{backgroundColor: rgbToHex(wavelengthToRgb(w))}}
            />
          ))}
        </div>

        <label className="block space-y-1">
          <div className="flex justify-between font-bold">
            <span>Wavelength</span>
            <span className="font-mono">{nm} nm ({bandName}) · {freqThz.toFixed(1)} THz</span>
          </div>
          <input type="range" min={380} max={780} value={nm} onChange={(e) => setNm(Number(e.target.value))} className="w-full accent-blue-600" />
        </label>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <SwatchReadoutCard hex={hex} label={`${nm} nm Monochromatic Spectral Light`} />
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
            <div className="font-bold">Why Non-Spectral Colours (Magenta & Brown) Aren't on the Rainbow</div>
            <p className="text-slate-600 dark:text-slate-300">
              Single wavelengths produce spectral hues from violet (380 nm) through red (750 nm). Colours like magenta require simultaneous stimulation of short (blue) and long (red) cones without middle green light — proving colour is a neural percept, not a single wavelength!
            </p>
          </div>
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Spectrum ${nm}nm (${bandName})`} colors={[hex]} />
      </div>
    </div>
  );
};

// 2528. Pigment & Dye Reference
const PigmentDyeReferenceTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'All' | 'Pigment' | 'Dye'>('All');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return PIGMENT_AND_DYE_LIBRARY.filter((p) => {
      if (kindFilter !== 'All' && p.kind !== kindFilter) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.colourIndexCode.toLowerCase().includes(q) || p.notes.toLowerCase().includes(q);
    });
  }, [kindFilter, search]);

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Pigment & Dye Reference</h2>
          <p className="text-slate-500">Compare insoluble mineral/synthetic pigments with soluble dyes across opacity and lightfastness.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by pigment name or Colour Index (e.g. PB29)..."
            className="sm:col-span-2 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value as 'All' | 'Pigment' | 'Dye')} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="All">All Colourants</option>
            <option value="Pigment">Pigments Only</option>
            <option value="Dye">Dyes Only</option>
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((item) => (
            <div key={item.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex gap-3">
              <div className="w-12 h-12 rounded-lg shrink-0 border border-slate-300 dark:border-slate-700" style={{backgroundColor: item.swatchHex}} />
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-sm text-slate-900 dark:text-white">{item.name}</span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px]">{item.colourIndexCode}</span>
                  <span className="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-[10px]">{item.kind}</span>
                </div>
                <div className="text-[11px] text-slate-500">{item.opacity} · {item.lightfastness} · {item.origin}</div>
                <p className="text-slate-600 dark:text-slate-300">{item.notes}</p>
              </div>
            </div>
          ))}
        </div>
        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle="Pigment Study Selection" colors={filtered.slice(0, 5).map((f) => f.swatchHex)} />
      </div>
    </div>
  );
};

// 2529. Human Colour Vision Explorer
const HumanColourVisionTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [wavelength, setWavelength] = useState(540);
  const [lightLevel, setLightLevel] = useState<'photopic' | 'scotopic'>('photopic');

  // Gaussian approximations of human S, M, L cone spectral peaks (~440, 535, 565 nm)
  const gaussian = (x: number, mu: number, sigma: number) => Math.exp(-0.5 * Math.pow((x - mu) / sigma, 2));
  const sResp = gaussian(wavelength, 440, 32);
  const mResp = gaussian(wavelength, 535, 42);
  const lResp = gaussian(wavelength, 565, 48);
  const rodResp = gaussian(wavelength, 498, 40);
  const swatchHex = lightLevel === 'scotopic' ? '#475569' : rgbToHex(wavelengthToRgb(wavelength));

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Human Colour Vision Explorer</h2>
            <p className="text-slate-500">Explore retinal S, M, L cone sensitivities, opponent-process coding, and scotopic rod vision.</p>
          </div>
          <div className="flex gap-1.5">
            <button type="button" onClick={() => setLightLevel('photopic')} className={`px-3 py-1.5 rounded-lg font-semibold border ${lightLevel === 'photopic' ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>
              Daylight Cones (Photopic)
            </button>
            <button type="button" onClick={() => setLightLevel('scotopic')} className={`px-3 py-1.5 rounded-lg font-semibold border ${lightLevel === 'scotopic' ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>
              Dim Rods (Scotopic)
            </button>
          </div>
        </div>

        <label className="block space-y-1">
          <div className="flex justify-between font-bold">
            <span>Incoming Stimulus Wavelength</span>
            <span className="font-mono">{wavelength} nm</span>
          </div>
          <input type="range" min={400} max={700} value={wavelength} onChange={(e) => setWavelength(Number(e.target.value))} className="w-full accent-blue-600" />
        </label>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2.5">
            <div className="font-bold">Photoreceptor Activation at {wavelength} nm</div>
            {[
              {label: 'S-Cone (Short / Blue ~440 nm)', val: lightLevel === 'scotopic' ? 0.05 : sResp, color: '#2563EB'},
              {label: 'M-Cone (Medium / Green ~535 nm)', val: lightLevel === 'scotopic' ? 0.05 : mResp, color: '#16A34A'},
              {label: 'L-Cone (Long / Red-Yellow ~565 nm)', val: lightLevel === 'scotopic' ? 0.05 : lResp, color: '#DC2626'},
              {label: 'Rod Cell (~498 nm Luminance Only)', val: lightLevel === 'scotopic' ? rodResp : 0.15, color: '#64748B'},
            ].map((bar) => (
              <div key={bar.label} className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span>{bar.label}</span>
                  <span className="font-mono">{Math.round(bar.val * 100)}%</span>
                </div>
                <div className="h-2.5 rounded bg-slate-200 dark:bg-slate-800">
                  <div className="h-2.5 rounded transition-all" style={{width: `${Math.round(bar.val * 100)}%`, backgroundColor: bar.color}} />
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
            <div className="h-16 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center justify-center font-bold text-white shadow-inner" style={{backgroundColor: swatchHex}}>
              <Eye className="w-4 h-4 mr-1.5" /> {lightLevel === 'scotopic' ? 'Monochrome Rod Vision (No Hue)' : `Perceived Spectral Stimulus (${wavelength} nm)`}
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              Your retina compares relative firing across S, M, and L cones along opponent channels (Red–Green, Blue–Yellow, Dark–Light). In very dim moonlight (scotopic vision), only rods fire cleanly, which is why night scenes lose colour saturation.
            </p>
          </div>
        </div>
        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Cone Response ${wavelength}nm`} colors={[swatchHex]} />
      </div>
    </div>
  );
};

// 2530. Colour Perception Experiment Lab
const ColourPerceptionExperimentTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [experiment, setExperiment] = useState<'simultaneous' | 'afterimage' | 'bezold'>('simultaneous');
  const [centerHex, setCenterHex] = useState('#808080');
  const [afterCountdown, setAfterCountdown] = useState<number | null>(null);
  const [showWhiteField, setShowWhiteField] = useState(false);

  useEffect(() => {
    if (afterCountdown === null || afterCountdown <= 0) return;
    const t = setTimeout(() => {
      if (afterCountdown === 1) {
        setAfterCountdown(0);
        setShowWhiteField(true);
      } else {
        setAfterCountdown(afterCountdown - 1);
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [afterCountdown]);

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Colour Perception Experiment Lab</h2>
            <p className="text-slate-500">Test real optical illusions demonstrating how surrounding context shapes perceived lightness and hue.</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {([
              {id: 'simultaneous', label: 'Simultaneous Contrast'},
              {id: 'afterimage', label: 'Chromatic Adaptation'},
              {id: 'bezold', label: 'Bezold Effect'},
            ] as const).map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => setExperiment(ex.id)}
                className={`px-3 py-1.5 rounded-lg font-semibold border ${experiment === ex.id ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}
              >
                {ex.label}
              </button>
            ))}
          </div>
        </div>

        {experiment === 'simultaneous' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 font-semibold">
                Center Target Swatch (Identical on both sides):
                <input type="color" value={centerHex} onChange={(e) => setCenterHex(e.target.value.toUpperCase())} className="w-10 h-8 cursor-pointer" />
              </label>
              <span className="font-mono text-slate-500">{centerHex}</span>
            </div>
            <div className="grid grid-cols-2 rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700">
              <div className="h-44 flex items-center justify-center" style={{backgroundColor: '#0F172A'}}>
                <div className="w-16 h-16 rounded-md shadow" style={{backgroundColor: centerHex}} />
              </div>
              <div className="h-44 flex items-center justify-center" style={{backgroundColor: '#F8FAFC'}}>
                <div className="w-16 h-16 rounded-md shadow" style={{backgroundColor: centerHex}} />
              </div>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              Both centre squares emit the exact same RGB ({centerHex}), yet the square surrounded by dark charcoal appears noticeably brighter than the identical square surrounded by bright white.
            </p>
          </div>
        )}

        {experiment === 'afterimage' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {setShowWhiteField(false); setAfterCountdown(15);}}
                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"
              >
                <Play className="w-3.5 h-3.5" /> Start 15s Fixation Timer
              </button>
              <button
                type="button"
                onClick={() => {setAfterCountdown(null); setShowWhiteField(false);}}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
              {afterCountdown !== null && afterCountdown > 0 && (
                <span className="font-mono font-bold text-blue-600">Stare steadily at the centre cross: {afterCountdown}s</span>
              )}
            </div>
            <div
              className="h-52 rounded-xl border border-slate-300 flex items-center justify-center text-3xl font-bold select-none"
              style={{backgroundColor: showWhiteField ? '#FFFFFF' : '#06B6D4', color: showWhiteField ? '#0F172A' : '#0F172A'}}
            >
              {showWhiteField ? '+' : '+'}
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              Staring steadily at vivid cyan (#06B6D4) fatigues M and S retinal cones. When the background snaps to white, tired cones fire less strongly — producing an illusory pale red-orange afterimage!
            </p>
          </div>
        )}

        {experiment === 'bezold' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl p-4 space-y-2 border border-slate-300" style={{backgroundColor: '#E11D48'}}>
                <div className="h-4 rounded bg-white" />
                <div className="h-4 rounded bg-white" />
                <div className="h-4 rounded bg-white" />
                <div className="text-white font-bold pt-1">Same Crimson (#E11D48) + White Stripes → Appears Lighter / Pinker</div>
              </div>
              <div className="rounded-xl p-4 space-y-2 border border-slate-300" style={{backgroundColor: '#E11D48'}}>
                <div className="h-4 rounded bg-slate-950" />
                <div className="h-4 rounded bg-slate-950" />
                <div className="h-4 rounded bg-slate-950" />
                <div className="text-white font-bold pt-1">Same Crimson (#E11D48) + Black Stripes → Appears Darker / Richer</div>
              </div>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              Unlike simultaneous contrast (which pushes values away from the border), fine interleaved patterns blend optically in the Bezold effect, shifting the crimson toward the colour of the stripes.
            </p>
          </div>
        )}

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Perception Lab: ${experiment}`} colors={[centerHex, '#06B6D4', '#E11D48']} />
      </div>
    </div>
  );
};

export function renderBatch26CatC(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b26-2521':
      return <AdditiveRgbLabTool {...props} />;
    case 'b26-2522':
      return <SubtractiveCmyLabTool {...props} />;
    case 'b26-2523':
      return <DigitalColourModelExplorerTool {...props} />;
    case 'b26-2524':
      return <CielabExplorerTool {...props} />;
    case 'b26-2525':
      return <ColourDifferenceExplorerTool {...props} />;
    case 'b26-2526':
      return <ColourTemperatureLabTool {...props} />;
    case 'b26-2527':
      return <LightSpectrumExplorerTool {...props} />;
    case 'b26-2528':
      return <PigmentDyeReferenceTool {...props} />;
    case 'b26-2529':
      return <HumanColourVisionTool {...props} />;
    case 'b26-2530':
      return <ColourPerceptionExperimentTool {...props} />;
    default:
      return null;
  }
}
