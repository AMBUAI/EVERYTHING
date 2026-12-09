import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Layers,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {buildCsv, todayYmd} from '../../utils/batch14Shared';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {getToolsBySuite} from '../../registry/toolsRegistry';
import {
  checkGamutMembership,
  classifyHueFamily,
  deleteColorStudy,
  deleteCustomColorQuestion,
  deltaE2000,
  deltaE76,
  hexToRgb,
  hslToHex,
  interpolateGradient,
  isWarmHue,
  loadColorQuizAttempts,
  loadColorStudies,
  loadCustomColorQuestions,
  loadFlashcardMastery,
  rgbToHex,
  rgbToHsl,
  rgbToLab,
  rgbToXyzD65,
  saveColorQuizAttempt,
  saveCustomColorQuestion,
  saveFlashcardMastery,
  shuffleWithCrypto,
  simulateScreenToPrintRgb,
  xyzToChromaticityXy,
  type ColorQuizAttempt,
  type CustomColorQuestion,
  type SavedColorStudy,
} from './batch26ColorMath';
import {COLOR_FLASHCARDS, COLOR_QUIZ_BANK, STANDARD_NAMED_COLORS} from './batch26ColorData';
import {
  CieChromaticityGamutSvg,
  ColorControlBar,
  DisplayCaveatBanner,
  SaveStudyBar,
  SwatchReadoutCard,
} from './batch26ColorVisuals';

interface SampledPixelAnalysis {
  sourceName: string;
  totalSampled: number;
  dominantSwatches: Array<{hex: string; sharePct: number; r: number; g: number; b: number}>;
  hueBuckets: Array<{label: string; count: number; color: string}>;
  warmPct: number;
  coolPct: number;
  avgSaturation: number;
  darkPct: number;
  midPct: number;
  lightPct: number;
}

const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/bmp', 'image/avif']);

function analyzeImageDataPixels(data: Uint8ClampedArray, sourceName: string, maxSwatches = 8): SampledPixelAnalysis {
  const bins = new Map<string, {rSum: number; gSum: number; bSum: number; count: number}>();
  const hueBucketCounts = new Array<number>(12).fill(0);
  let total = 0;
  let warmCount = 0;
  let coolCount = 0;
  let satSum = 0;
  let darkCount = 0;
  let midCount = 0;
  let lightCount = 0;

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 128) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    total++;

    // Coarse 5-bit per channel quantization for stable dominant colour clusters
    const qr = (r >> 3) << 3;
    const qg = (g >> 3) << 3;
    const qb = (b >> 3) << 3;
    const key = `${qr},${qg},${qb}`;
    const bucket = bins.get(key);
    if (bucket) {
      bucket.rSum += r;
      bucket.gSum += g;
      bucket.bSum += b;
      bucket.count++;
    } else {
      bins.set(key, {rSum: r, gSum: g, bSum: b, count: 1});
    }

    const hsl = rgbToHsl({r, g, b});
    satSum += hsl.s;
    if (hsl.l < 33) darkCount++;
    else if (hsl.l < 68) midCount++;
    else lightCount++;

    if (hsl.s >= 10) {
      const hIdx = Math.floor(hsl.h / 30) % 12;
      hueBucketCounts[hIdx]++;
      if (isWarmHue(hsl.h)) warmCount++;
      else coolCount++;
    }
  }

  const denom = Math.max(1, total);
  const sortedBins = Array.from(bins.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, maxSwatches)
    .map((entry) => {
      const r = Math.round(entry.rSum / entry.count);
      const g = Math.round(entry.gSum / entry.count);
      const b = Math.round(entry.bSum / entry.count);
      return {
        hex: rgbToHex({r, g, b}),
        sharePct: Math.round((entry.count / denom) * 1000) / 10,
        r,
        g,
        b,
      };
    });

  const hueLabels = ['Red', 'Orange', 'Yellow', 'Lime', 'Green', 'Spring', 'Cyan', 'Azure', 'Blue', 'Violet', 'Magenta', 'Rose'];
  const hueBuckets = hueBucketCounts.map((count, idx) => ({
    label: hueLabels[idx],
    count,
    color: hslToHex({h: idx * 30, s: 82, l: 52}),
  }));

  const wcDenom = Math.max(1, warmCount + coolCount);
  return {
    sourceName,
    totalSampled: total,
    dominantSwatches: sortedBins,
    hueBuckets,
    warmPct: Math.round((warmCount / wcDenom) * 100),
    coolPct: Math.round((coolCount / wcDenom) * 100),
    avgSaturation: Math.round(satSum / denom),
    darkPct: Math.round((darkCount / denom) * 100),
    midPct: Math.round((midCount / denom) * 100),
    lightPct: Math.round((lightCount / denom) * 100),
  };
}

function buildSyntheticArtwork(preset: 'sunset' | 'forest' | 'bauhaus', swatchCount: number): SampledPixelAnalysis {
  const w = 80;
  const h = 60;
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      let r = 240;
      let g = 240;
      let b = 240;
      if (preset === 'sunset') {
        if (y < 25) {
          r = 235;
          g = Math.round(90 + y * 4);
          b = Math.round(60 + y * 2);
        } else if (y < 42) {
          r = 250;
          g = 204;
          b = 21;
        } else {
          r = 30;
          g = 58;
          b = 138;
        }
      } else if (preset === 'forest') {
        if (y < 18) {
          r = 186;
          g = 230;
          b = 253;
        } else if (x < 35) {
          r = 22;
          g = 101;
          b = 52;
        } else {
          r = 101;
          g = 163;
          b = 13;
        }
      } else {
        if (x < 26) {
          r = 220;
          g = 38;
          b = 38;
        } else if (x < 53) {
          r = 37;
          g = 99;
          b = 235;
        } else {
          r = 234;
          g = 179;
          b = 8;
        }
      }
      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      buf[idx + 3] = 255;
    }
  }
  return analyzeImageDataPixels(buf, `Built-In Sample: ${preset.toUpperCase()}`, swatchCount);
}

// 2541 & 2542 Shared Local Image Analyzer Hook
function useLocalImageAnalysis(initialPreset: 'sunset' | 'forest' | 'bauhaus', swatchCount: number) {
  const [analysis, setAnalysis] = useState<SampledPixelAnalysis>(() => buildSyntheticArtwork(initialPreset, swatchCount));
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const loadPreset = useCallback(
    (preset: 'sunset' | 'forest' | 'bauhaus') => {
      setErrorMsg(null);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
      }
      setAnalysis(buildSyntheticArtwork(preset, swatchCount));
    },
    [previewUrl, swatchCount]
  );

  const handleFile = useCallback(
    async (file: File | null | undefined) => {
      if (!file) return;
      setErrorMsg(null);
      if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        setErrorMsg('Unsupported image format. Please choose PNG, JPEG, WebP, GIF, BMP, or AVIF.');
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        setErrorMsg('Image exceeds 20 MB local analysis safety limit.');
        return;
      }
      setLoading(true);
      const url = URL.createObjectURL(file);
      try {
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('Could not decode image file locally.'));
          img.src = url;
        });
        const maxDim = 200;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const cw = Math.max(1, Math.round((img.naturalWidth || 100) * scale));
        const ch = Math.max(1, Math.round((img.naturalHeight || 100) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable.');
        ctx.drawImage(img, 0, 0, cw, ch);
        const imgData = ctx.getImageData(0, 0, cw, ch);
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(url);
        setAnalysis(analyzeImageDataPixels(imgData.data, file.name, swatchCount));
      } catch (err) {
        URL.revokeObjectURL(url);
        setErrorMsg(err instanceof Error ? err.message : 'Local image analysis failed.');
      } finally {
        setLoading(false);
      }
    },
    [previewUrl, swatchCount]
  );

  return {analysis, loading, errorMsg, previewUrl, handleFile, loadPreset};
}

// 2541. Image Colour Distribution Analyzer
const ImageDistributionAnalyzerTool: React.FC<ToolComponentProps> = ({tool}) => {
  const {analysis, loading, errorMsg, previewUrl, handleFile, loadPreset} = useLocalImageAnalysis('sunset', 6);
  const maxHueCount = Math.max(1, ...analysis.hueBuckets.map((b) => b.count));

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Image Colour Distribution Analyzer</h2>
            <p className="text-slate-500">Process images 100% locally in your browser to inspect hue histograms, lightness tiers, and warm/cool ratios.</p>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" /> Local Only · Zero Upload
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer inline-flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5" />
            <span>{loading ? 'Analysing...' : 'Choose Local Image'}</span>
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
          </label>
          <button type="button" onClick={() => loadPreset('sunset')} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Sample: Sunset</button>
          <button type="button" onClick={() => loadPreset('forest')} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Sample: Forest</button>
          <button type="button" onClick={() => loadPreset('bauhaus')} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Sample: Bauhaus Triad</button>
        </div>

        {errorMsg && <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-3 text-rose-800 dark:text-rose-200">{errorMsg}</div>}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            <div className="text-slate-500">Warm vs Cool Balance</div>
            <div className="font-mono font-bold text-sm">{analysis.warmPct}% Warm / {analysis.coolPct}% Cool</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            <div className="text-slate-500">Avg Saturation</div>
            <div className="font-mono font-bold text-sm">{analysis.avgSaturation}%</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            <div className="text-slate-500">Value Distribution</div>
            <div className="font-mono font-bold text-[11px]">Dark {analysis.darkPct}% · Mid {analysis.midPct}% · Light {analysis.lightPct}%</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            <div className="text-slate-500">Pixels Sampled</div>
            <div className="font-mono font-bold text-sm">{analysis.totalSampled.toLocaleString()}</div>
          </div>
        </div>

        {previewUrl && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-2 bg-slate-50 dark:bg-slate-950 flex justify-center">
            <img src={previewUrl} alt="Analysed local preview" className="max-h-44 rounded-lg object-contain" />
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
          <div className="font-bold">12-Hue Distribution Histogram ({analysis.sourceName})</div>
          <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5 items-end h-28 pt-2">
            {analysis.hueBuckets.map((b) => (
              <div key={b.label} className="flex flex-col items-center h-full justify-end gap-1">
                <div
                  className="w-full rounded-t"
                  style={{height: `${Math.max(4, Math.round((b.count / maxHueCount) * 84))}%`, backgroundColor: b.color}}
                  title={`${b.label}: ${b.count} pixels`}
                />
                <span className="text-[9px] text-slate-500 truncate w-full text-center">{b.label}</span>
              </div>
            ))}
          </div>
        </div>

        <SaveStudyBar
          toolId={tool.id}
          toolName={tool.name}
          defaultTitle={`Image Analysis: ${analysis.sourceName}`}
          colors={analysis.dominantSwatches.map((s) => s.hex)}
          defaultNotes={`Warm ${analysis.warmPct}% / Cool ${analysis.coolPct}%, Avg Sat ${analysis.avgSaturation}%`}
        />
      </div>
    </div>
  );
};

// 2542. Image Colour Palette Extractor
const ImagePaletteExtractorTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [count, setCount] = useState(6);
  const {analysis, loading, errorMsg, previewUrl, handleFile, loadPreset} = useLocalImageAnalysis('forest', count);

  const exportCsv = () => {
    const csv = buildCsv(
      ['HEX', 'R', 'G', 'B', 'SharePct'],
      analysis.dominantSwatches.map((s) => [s.hex, s.r, s.g, s.b, s.sharePct])
    );
    downloadText(`image-palette-${todayYmd()}.csv`, csv, 'text/csv');
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Image Colour Palette Extractor</h2>
            <p className="text-slate-500">Extract representative dominant swatches with HEX, RGB, CIELAB, and pixel percentages locally.</p>
          </div>
          <button type="button" onClick={exportCsv} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold inline-flex items-center gap-1">
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer inline-flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5" />
            <span>{loading ? 'Extracting...' : 'Upload Local Image'}</span>
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
          </label>
          <label className="flex items-center gap-2">
            <span>Swatches: {count}</span>
            <input type="range" min={4} max={10} value={count} onChange={(e) => setCount(Number(e.target.value))} className="accent-blue-600" />
          </label>
          <button type="button" onClick={() => loadPreset('forest')} className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700">Forest</button>
          <button type="button" onClick={() => loadPreset('sunset')} className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700">Sunset</button>
        </div>

        {errorMsg && <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-3 text-rose-800 dark:text-rose-200">{errorMsg}</div>}
        {previewUrl && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-2 bg-slate-50 dark:bg-slate-950 flex justify-center">
            <img src={previewUrl} alt="Extracted image preview" className="max-h-40 rounded-lg object-contain" />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
          {analysis.dominantSwatches.slice(0, count).map((sw) => (
            <SwatchReadoutCard key={sw.hex} hex={sw.hex} roleBadge={`${sw.sharePct}% share`} />
          ))}
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Extracted Palette (${analysis.sourceName})`} colors={analysis.dominantSwatches.slice(0, count).map((s) => s.hex)} />
      </div>
    </div>
  );
};

// 2543. Colour Similarity Comparison Lab
const ColourSimilarityLabTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [refHex, setRefHex] = useState('#2563EB');
  const [candidates, setCandidates] = useState(['#1D4ED8', '#3B82F6', '#0284C7', '#4F46E5', '#E11D48']);

  const ranked = useMemo(() => {
    const refLab = rgbToLab(hexToRgb(refHex));
    const refHue = rgbToHsl(hexToRgb(refHex)).h;
    return candidates
      .map((hex, idx) => {
        const lab = rgbToLab(hexToRgb(hex));
        const h = rgbToHsl(hexToRgb(hex)).h;
        const hueDiff = Math.min(Math.abs(refHue - h), 360 - Math.abs(refHue - h));
        return {
          idx,
          hex,
          de00: deltaE2000(refLab, lab),
          de76: deltaE76(refLab, lab),
          hueDiff,
        };
      })
      .sort((a, b) => a.de00 - b.de00);
  }, [candidates, refHex]);

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Colour Similarity Comparison Lab</h2>
          <p className="text-slate-500">Rank multiple colour candidates against a reference target by perceptual CIEDE2000 closeness.</p>
        </div>

        <ColorControlBar hex={refHex} onChangeHex={setRefHex} label="Reference Colour" />

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {candidates.map((c, idx) => (
            <label key={idx} className="rounded-xl border border-slate-200 dark:border-slate-800 p-2 space-y-1">
              <div className="font-semibold">Candidate #{idx + 1}</div>
              <input
                type="color"
                value={c}
                onChange={(e) => setCandidates((prev) => prev.map((v, i) => (i === idx ? e.target.value.toUpperCase() : v)))}
                className="w-full h-8 cursor-pointer"
              />
              <div className="font-mono text-[10px] text-slate-500">{c}</div>
            </label>
          ))}
        </div>

        <div className="space-y-2">
          {ranked.map((item, rank) => (
            <div key={`${item.hex}-${item.idx}`} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="font-bold text-slate-400">#{rank + 1}</span>
                <div className="w-8 h-8 rounded border" style={{backgroundColor: refHex}} />
                <div className="w-8 h-8 rounded border" style={{backgroundColor: item.hex}} />
                <span className="font-mono font-bold">{item.hex}</span>
              </div>
              <div className="font-mono text-[11px] flex gap-4">
                <span>ΔE00: <strong>{item.de00.toFixed(2)}</strong></span>
                <span>ΔE76: {item.de76.toFixed(2)}</span>
                <span>Hue Δ: {Math.round(item.hueDiff)}°</span>
              </div>
            </div>
          ))}
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Similarity vs ${refHex}`} colors={[refHex, ...ranked.map((r) => r.hex)]} />
      </div>
    </div>
  );
};

// 2544. Gradient Colour Theory Explorer
const GradientTheoryExplorerTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [startHex, setStartHex] = useState('#EF4444');
  const [endHex, setEndHex] = useState('#06B6D4');
  const steps = 9;

  const spaces: Array<{id: 'srgb' | 'lab' | 'hsl-short' | 'hsl-long'; label: string; note: string}> = [
    {id: 'srgb', label: 'sRGB Linear Interpolation', note: 'Often drops into muddy grey/brown across opposite hues ("grey dead zone").'},
    {id: 'lab', label: 'CIELAB Perceptual Interpolation', note: 'Preserves perceptual lightness & balanced chroma without muddy midpoint collapse.'},
    {id: 'hsl-short', label: 'HSL Shortest Arc', note: 'Sweeps hue angle across the shorter wheel path while keeping saturation uniform.'},
    {id: 'hsl-long', label: 'HSL Longest Arc (Rainbow Sweep)', note: 'Travels the long way around the wheel through intermediate spectrum hues.'},
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Gradient Colour Theory Explorer</h2>
          <p className="text-slate-500">Compare interpolation spaces side by side and observe how CIELAB and HSL solve the sRGB grey dead zone.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <ColorControlBar hex={startHex} onChangeHex={setStartHex} label="Start Endpoint" />
          <ColorControlBar hex={endHex} onChangeHex={setEndHex} label="End Endpoint" />
        </div>

        <div className="space-y-3">
          {spaces.map((sp) => {
            const ramp = interpolateGradient(startHex, endHex, steps, sp.id);
            return (
              <div key={sp.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <div className="flex flex-wrap justify-between gap-2">
                  <strong className="text-slate-900 dark:text-white">{sp.label}</strong>
                  <span className="text-[11px] text-slate-500">{sp.note}</span>
                </div>
                <div className="grid grid-cols-9 rounded-lg overflow-hidden h-12 border border-slate-200 dark:border-slate-700">
                  {ramp.map((c, idx) => (
                    <div key={`${sp.id}-${idx}`} style={{backgroundColor: c}} title={c} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Gradient Lab (${startHex} → ${endHex})`} colors={interpolateGradient(startHex, endHex, 5, 'lab')} />
      </div>
    </div>
  );
};

// 2545. Print & Screen Colour Comparison Guide
const PrintScreenComparisonTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [hex, setHex] = useState('#00FF88');
  const rgb = hexToRgb(hex);
  const sim = simulateScreenToPrintRgb(rgb);
  const printHex = rgbToHex(sim.printRgb);
  const shiftDe = deltaE2000(rgbToLab(rgb), rgbToLab(sim.printRgb));

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Print & Screen Colour Comparison Guide</h2>
          <p className="text-slate-500">Contrast backlit RGB light emission against reflective CMYK ink soft-proof approximations.</p>
        </div>
        <ColorControlBar hex={hex} onChangeHex={setHex} label="Screen Colour" />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
            <div className="font-bold">Backlit Screen (Additive sRGB)</div>
            <div className="h-24 rounded-lg border" style={{backgroundColor: hex}} />
            <div className="font-mono">{hex} · RGB({rgb.r}, {rgb.g}, {rgb.b})</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
            <div className="font-bold">Approximate Coated Paper Print (Reflective CMYK)</div>
            <div className="h-24 rounded-lg border" style={{backgroundColor: printHex}} />
            <div className="font-mono">
              {printHex} · CMYK({sim.cmyk.c}%, {sim.cmyk.m}%, {sim.cmyk.y}%, {sim.cmyk.k}%)
            </div>
          </div>
        </div>

        <div className={`rounded-xl border p-3 ${sim.outOfPrintGamut ? 'border-amber-300 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200' : 'border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'}`}>
          <strong>Estimated Screen-to-Print Shift (ΔE00 ≈ {shiftDe.toFixed(1)}):</strong>{' '}
          {sim.outOfPrintGamut
            ? 'Vivid neon greens, electric cyans, and saturated blues fall outside standard CMYK ink gamuts and compress noticeably on paper.'
            : 'This tone sits comfortably inside typical coated CMYK ink reproduction with minimal visual shift.'}
        </div>

        <DisplayCaveatBanner text="Soft-proofing relies on display calibration, paper stock brightness, ink density, and ambient viewing light (D50 in print booths vs D65 monitors)." />
        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Screen vs Print (${hex})`} colors={[hex, printHex]} />
      </div>
    </div>
  );
};

// 2546. Colour Gamut Explorer
const ColourGamutExplorerTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [hex, setHex] = useState('#22C55E');
  const [showP3, setShowP3] = useState(true);
  const [showAdobe, setShowAdobe] = useState(true);
  const [showCmyk, setShowCmyk] = useState(true);

  const xy = xyzToChromaticityXy(rgbToXyzD65(hexToRgb(hex)));
  const gamut = checkGamutMembership(xy);

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Colour Gamut Explorer (CIE 1931 xy)</h2>
          <p className="text-slate-500">Compare the range of visible colours spanned by sRGB, Display P3, Adobe RGB, and CMYK.</p>
        </div>

        <ColorControlBar hex={hex} onChangeHex={setHex} label="Inspect Coordinate" />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <div className="flex justify-center">
            <CieChromaticityGamutSvg markerXy={xy} markerHex={hex} showP3={showP3} showAdobe={showAdobe} showCmyk={showCmyk} />
          </div>
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-amber-400">
                <input type="checkbox" checked={showP3} onChange={(e) => setShowP3(e.target.checked)} /> Display P3 (Amber)
              </label>
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-emerald-500">
                <input type="checkbox" checked={showAdobe} onChange={(e) => setShowAdobe(e.target.checked)} /> Adobe RGB (Green)
              </label>
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-pink-500">
                <input type="checkbox" checked={showCmyk} onChange={(e) => setShowCmyk(e.target.checked)} /> Coated CMYK (Pink)
              </label>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5 font-mono">
              <div>CIE 1931 Coordinates: x = {xy.x.toFixed(4)}, y = {xy.y.toFixed(4)}</div>
              <div>sRGB Triangle: <strong>{gamut.inSrgb ? 'Inside' : 'Boundary / Outside'}</strong></div>
              <div>Display P3 (~25% wider): <strong>{gamut.inDisplayP3 ? 'Inside' : 'Outside'}</strong></div>
              <div>Adobe RGB (Expanded Cyan-Green): <strong>{gamut.inAdobeRgb ? 'Inside' : 'Outside'}</strong></div>
            </div>

            <p className="text-slate-600 dark:text-slate-300">
              Standard HTML/Canvas colour pickers clamp outputs into sRGB. Wide-gamut displays (Display P3) unlock deeper greens and reds represented by the outer triangles inside the human spectral horseshoe.
            </p>
          </div>
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Gamut Coordinate (${hex})`} colors={[hex]} />
      </div>
    </div>
  );
};

// 2547. Colour Naming & Classification Explorer
const ColourNamingExplorerTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [search, setSearch] = useState('');
  const [family, setFamily] = useState('All');

  const families = useMemo(() => ['All', ...Array.from(new Set(STANDARD_NAMED_COLORS.map((c) => c.family)))], []);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return STANDARD_NAMED_COLORS.filter((c) => {
      if (family !== 'All' && c.family !== family) return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.hex.toLowerCase().includes(q) || c.munsellApprox.toLowerCase().includes(q) || c.notes.toLowerCase().includes(q);
    });
  }, [family, search]);

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Colour Naming & Classification Explorer</h2>
          <p className="text-slate-500">Browse standardised CSS/X11 named colours paired with approximate Munsell Hue/Value/Chroma classifications.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Crimson, Munsell 5PB, HEX..."
            className="sm:col-span-2 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <select value={family} onChange={(e) => setFamily(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {families.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {filtered.map((c) => (
            <div key={c.name} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex gap-3">
              <div className="w-11 h-11 rounded-lg border border-slate-300 dark:border-slate-700 shrink-0" style={{backgroundColor: c.hex}} />
              <div className="min-w-0">
                <div className="font-bold text-slate-900 dark:text-white truncate">{c.name}</div>
                <div className="font-mono text-[10px] text-slate-500">{c.hex} · Munsell ~{c.munsellApprox}</div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">{c.notes}</div>
              </div>
            </div>
          ))}
        </div>

        <SaveStudyBar toolId={tool.id} toolName={tool.name} defaultTitle={`Named Colours (${family})`} colors={filtered.slice(0, 6).map((f) => f.hex)} />
      </div>
    </div>
  );
};

// 2548. Colour Theory Flashcards
const ColourFlashcardsTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [deck, setDeck] = useState(() => shuffleWithCrypto(COLOR_FLASHCARDS));
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [mastered, setMastered] = useState<string[]>([]);

  useEffect(() => {
    loadFlashcardMastery().then(setMastered).catch(() => {});
  }, []);

  const current = deck[index];
  const isMastered = mastered.includes(current.id);

  const toggleMastered = async () => {
    const next = isMastered ? mastered.filter((id) => id !== current.id) : [...mastered, current.id];
    setMastered(next);
    await saveFlashcardMastery(next);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{tool.name}</h2>
            <p className="text-slate-500">Study {deck.length} core colour theory & colour science concepts ({mastered.length}/{COLOR_FLASHCARDS.length} mastered).</p>
          </div>
          <button
            type="button"
            onClick={() => {setDeck(shuffleWithCrypto(COLOR_FLASHCARDS)); setIndex(0); setFlipped(false);}}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Shuffle Deck
          </button>
        </div>

        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="w-full min-h-[180px] rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 p-6 text-center flex flex-col items-center justify-center gap-2 hover:border-blue-500 transition"
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
            {current.category} · Card {index + 1}/{deck.length} · {flipped ? 'Definition' : 'Term (Click to Flip)'}
          </span>
          {!flipped ? (
            <div className="text-xl font-extrabold text-slate-900 dark:text-white">{current.term}</div>
          ) : (
            <div className="space-y-2 max-w-xl">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">{current.definition}</div>
              <div className="text-[11px] text-slate-500">Example: {current.exampleHint}</div>
            </div>
          )}
        </button>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            <button type="button" onClick={() => {setIndex((i) => (i - 1 + deck.length) % deck.length); setFlipped(false);}} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">
              Previous
            </button>
            <button type="button" onClick={() => {setIndex((i) => (i + 1) % deck.length); setFlipped(false);}} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">
              Next Card
            </button>
          </div>
          <button
            type="button"
            onClick={toggleMastered}
            className={`px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1 border ${isMastered ? 'bg-emerald-600 text-white border-emerald-600' : 'border-slate-300 dark:border-slate-700'}`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" /> {isMastered ? 'Mastered' : 'Mark Mastered'}
          </button>
        </div>
      </div>
    </div>
  );
};

// 2549. Advanced Colour Theory Quiz Builder
const AdvancedQuizBuilderTool: React.FC<ToolComponentProps> = ({tool}) => {
  const [topic, setTopic] = useState<'All' | 'Fundamentals' | 'Harmony' | 'Science' | 'Accessibility' | 'Analysis'>('All');
  const [customQuestions, setCustomQuestions] = useState<CustomColorQuestion[]>([]);
  const [newQ, setNewQ] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [ansIdx, setAnsIdx] = useState(0);
  const [expl, setExpl] = useState('');

  useEffect(() => {
    loadCustomColorQuestions().then(setCustomQuestions).catch(() => {});
  }, []);

  const pool = useMemo(() => {
    const builtIn = topic === 'All' ? COLOR_QUIZ_BANK : COLOR_QUIZ_BANK.filter((q) => q.topic === topic);
    const custom = topic === 'All' ? customQuestions : customQuestions.filter((q) => q.topic === topic);
    return [...custom, ...builtIn];
  }, [customQuestions, topic]);

  const [deck, setDeck] = useState(pool);
  const [qIdx, setQIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    setDeck(shuffleWithCrypto(pool));
    setQIdx(0);
    setPicked(null);
    setScore(0);
    setDone(false);
  }, [pool]);

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQ.trim() || !optA.trim() || !optB.trim() || !optC.trim() || !optD.trim()) return;
    const saved = await saveCustomColorQuestion({
      topic: topic === 'All' ? 'Science' : topic,
      question: newQ.trim(),
      options: [optA.trim(), optB.trim(), optC.trim(), optD.trim()],
      answerIndex: ansIdx,
      explanation: expl.trim() || 'Custom question.',
    });
    setCustomQuestions((prev) => [saved, ...prev]);
    setNewQ('');
    setOptA('');
    setOptB('');
    setOptC('');
    setOptD('');
    setExpl('');
  };

  const current = deck[qIdx];

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{tool.name}</h2>
            <p className="text-slate-500">Run topic-filtered colour science assessments and add your own custom questions locally.</p>
          </div>
          <select value={topic} onChange={(e) => setTopic(e.target.value as typeof topic)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="All">All Topics ({COLOR_QUIZ_BANK.length + customQuestions.length})</option>
            <option value="Fundamentals">Fundamentals</option>
            <option value="Harmony">Harmony</option>
            <option value="Science">Colour Science</option>
            <option value="Accessibility">Accessibility</option>
            <option value="Analysis">Analysis & Gamuts</option>
          </select>
        </div>

        {current && !done ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex justify-between text-[11px] font-semibold text-slate-500">
              <span>Question {qIdx + 1} / {deck.length}</span>
              <span>Score: {score}</span>
            </div>
            <div className="font-bold text-sm">{current.question}</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {current.options.map((opt, idx) => (
                <button
                  key={`${opt}-${idx}`}
                  type="button"
                  onClick={() => {
                    if (picked !== null) return;
                    setPicked(idx);
                    if (idx === current.answerIndex) setScore((s) => s + 1);
                  }}
                  className={`p-2.5 rounded-lg border text-left ${
                    picked !== null
                      ? idx === current.answerIndex
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40'
                        : idx === picked
                          ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40'
                          : 'border-slate-200 dark:border-slate-800'
                      : 'border-slate-200 dark:border-slate-800 hover:border-blue-500'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
            {picked !== null && (
              <div className="space-y-2">
                <p className="text-slate-600 dark:text-slate-300">{current.explanation}</p>
                <button
                  type="button"
                  onClick={async () => {
                    if (qIdx + 1 >= deck.length) {
                      setDone(true);
                      await saveColorQuizAttempt(`Advanced (${topic})`, score, deck.length);
                    } else {
                      setQIdx((i) => i + 1);
                      setPicked(null);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold"
                >
                  {qIdx + 1 >= deck.length ? 'Finish & Record Score' : 'Next'}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 flex items-center justify-between">
            <span className="font-bold text-sm">Completed: {score} / {deck.length}</span>
            <button type="button" onClick={() => {setDeck(shuffleWithCrypto(pool)); setQIdx(0); setPicked(null); setScore(0); setDone(false);}} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1">
              <RotateCcw className="w-3.5 h-3.5" /> Retake
            </button>
          </div>
        )}

        <form onSubmit={handleAddQuestion} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 bg-slate-50/60 dark:bg-slate-950/50">
          <div className="font-bold">Create Custom Colour Science Question</div>
          <input value={newQ} onChange={(e) => setNewQ(e.target.value)} placeholder="Question prompt..." className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input value={optA} onChange={(e) => setOptA(e.target.value)} placeholder="Option A" className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
            <input value={optB} onChange={(e) => setOptB(e.target.value)} placeholder="Option B" className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
            <input value={optC} onChange={(e) => setOptC(e.target.value)} placeholder="Option C" className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
            <input value={optD} onChange={(e) => setOptD(e.target.value)} placeholder="Option D" className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select value={ansIdx} onChange={(e) => setAnsIdx(Number(e.target.value))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
              <option value={0}>Correct: Option A</option>
              <option value={1}>Correct: Option B</option>
              <option value={2}>Correct: Option C</option>
              <option value={3}>Correct: Option D</option>
            </select>
            <input value={expl} onChange={(e) => setExpl(e.target.value)} placeholder="Explanation note (optional)..." className="sm:col-span-2 h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          </div>
          <button type="submit" className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" /> Add Question
          </button>
          {customQuestions.length > 0 && (
            <div className="pt-2 space-y-1">
              {customQuestions.map((cq) => (
                <div key={cq.id} className="flex items-center justify-between text-[11px] bg-white dark:bg-slate-900 p-2 rounded border border-slate-200 dark:border-slate-800">
                  <span className="truncate">{cq.question}</span>
                  <button type="button" onClick={async () => {await deleteCustomColorQuestion(cq.id); setCustomQuestions((prev) => prev.filter((x) => x.id !== cq.id));}} className="text-rose-600 hover:underline ml-2 shrink-0">
                    Delete
                  </button>
                </div>
              ))}
            </div>
          )}
        </form>
      </div>
    </div>
  );
};

// 2550. Color Theory & Colour Science Dashboard
const ColorScienceDashboardTool: React.FC<ToolComponentProps> = ({onOpenTool, onSelectSuite}) => {
  const [studies, setStudies] = useState<SavedColorStudy[]>([]);
  const [attempts, setAttempts] = useState<ColorQuizAttempt[]>([]);
  const [masteredIds, setMasteredIds] = useState<string[]>([]);

  useEffect(() => {
    loadColorStudies().then(setStudies).catch(() => {});
    loadColorQuizAttempts().then(setAttempts).catch(() => {});
    loadFlashcardMastery().then(setMasteredIds).catch(() => {});
  }, []);

  const suiteTools = useMemo(() => getToolsBySuite('suite-96'), []);

  const exportAllStudies = () => {
    downloadText(
      `suite96-color-studies-${todayYmd()}.json`,
      JSON.stringify({studies, attempts, masteredFlashcards: masteredIds}, null, 2),
      'application/json'
    );
  };

  const quickLaunch = [
    {id: 'b26-2501-interactive-colour-wheel-explorer', label: '#2501 Colour Wheel'},
    {id: 'b26-2518-colour-harmony-comparison', label: '#2518 Harmony Comparison'},
    {id: 'b26-2524-cielab-colour-explorer', label: '#2524 CIELAB Explorer'},
    {id: 'b26-2525-colour-difference-explorer', label: '#2525 ΔE2000 Lab'},
    {id: 'b26-2537-colour-contrast-accessibility-checker', label: '#2537 WCAG Contrast'},
    {id: 'b26-2541-image-colour-distribution-analyzer', label: '#2541 Image Analyser'},
    {id: 'b26-2546-colour-gamut-explorer', label: '#2546 Gamut Diagram'},
    {id: 'b26-2548-colour-theory-flashcards', label: '#2548 Flashcards'},
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Color Theory & Colour Science Dashboard</h2>
            <p className="text-slate-500">Combine saved personal studies, quiz results, flashcard mastery, and quick links across all 50 Suite 96 modules.</p>
          </div>
          <button type="button" onClick={exportAllStudies} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold inline-flex items-center gap-1">
            <Download className="w-3.5 h-3.5" /> Export Portfolio JSON
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            <div className="text-slate-500">Suite 96 Tools</div>
            <div className="text-xl font-bold">{suiteTools.length}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            <div className="text-slate-500">Saved Studies</div>
            <div className="text-xl font-bold">{studies.length}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            <div className="text-slate-500">Flashcards Mastered</div>
            <div className="text-xl font-bold">{masteredIds.length} / {COLOR_FLASHCARDS.length}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            <div className="text-slate-500">Quiz Attempts</div>
            <div className="text-xl font-bold">{attempts.length}</div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="font-bold text-slate-900 dark:text-white">Quick Launchers Across Categories A–E</div>
          <div className="flex flex-wrap gap-1.5">
            {quickLaunch.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => onOpenTool?.(q.id)}
                className="px-2.5 py-1.5 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 font-semibold inline-flex items-center gap-1"
              >
                <Layers className="w-3 h-3" /> {q.label}
              </button>
            ))}
          </div>
        </div>

        {onSelectSuite && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-950/50">
            <span className="text-slate-600 dark:text-slate-300">Need quick pixel editing or CSS gradient code export without leaving the app?</span>
            <div className="flex gap-2">
              <button type="button" onClick={() => onSelectSuite('suite-05')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1 font-semibold">
                <ExternalLink className="w-3 h-3" /> Image Studio (Suite 5)
              </button>
              <button type="button" onClick={() => onSelectSuite('suite-09')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1 font-semibold">
                <ExternalLink className="w-3 h-3" /> Developer Workshop (Suite 9)
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
            <div className="font-bold">Saved Colour Studies</div>
            {studies.length === 0 ? (
              <p className="text-slate-500">Save an experiment from any Suite 96 tool using the "Save Study" bar to collect it here.</p>
            ) : (
              studies.slice(0, 8).map((st) => (
                <div key={st.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold truncate">{st.title}</span>
                    <button
                      type="button"
                      onClick={async () => {await deleteColorStudy(st.id); setStudies((prev) => prev.filter((x) => x.id !== st.id));}}
                      aria-label={`Delete study ${st.title}`}
                      className="text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex gap-1">
                    {st.colors.map((c, idx) => (
                      <span key={`${c}-${idx}`} className="w-5 h-5 rounded border" style={{backgroundColor: c}} title={c} />
                    ))}
                  </div>
                  {st.notes && <div className="text-[11px] text-slate-500">{st.notes}</div>}
                </div>
              ))
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
            <div className="font-bold">Recent Quiz Results</div>
            {attempts.length === 0 ? (
              <p className="text-slate-500">Complete #2510 or #2549 quizzes to track your mastery progression.</p>
            ) : (
              attempts.slice(0, 8).map((a) => (
                <div key={a.id} className="flex items-center justify-between p-2 rounded border border-slate-200 dark:border-slate-800">
                  <span>{a.topic}</span>
                  <span className="font-mono font-bold">{a.score} / {a.total}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export function renderBatch26CatE(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b26-2541':
      return <ImageDistributionAnalyzerTool {...props} />;
    case 'b26-2542':
      return <ImagePaletteExtractorTool {...props} />;
    case 'b26-2543':
      return <ColourSimilarityLabTool {...props} />;
    case 'b26-2544':
      return <GradientTheoryExplorerTool {...props} />;
    case 'b26-2545':
      return <PrintScreenComparisonTool {...props} />;
    case 'b26-2546':
      return <ColourGamutExplorerTool {...props} />;
    case 'b26-2547':
      return <ColourNamingExplorerTool {...props} />;
    case 'b26-2548':
      return <ColourFlashcardsTool {...props} />;
    case 'b26-2549':
      return <AdvancedQuizBuilderTool {...props} />;
    case 'b26-2550':
      return <ColorScienceDashboardTool {...props} />;
    default:
      return null;
  }
}
