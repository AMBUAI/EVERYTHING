import React, {useEffect, useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {
  buildPageNumberingPlan,
  calculateLabelSheetLayout,
  calculatePosterSpecs,
  calculatePrintPaperUsage,
  calculatePrintProductionCost,
  compareDocumentRevisions,
  exportLabelSheetPdf,
  exportSwatchSheetPdf,
  exportWatermarkLayoutPdf,
  generateSlideGridSpec,
  hexToRgb,
  parseDocumentContentInventory,
  type NumberingSection,
} from './batch10DesignEngines';

function makeDesignBId(prefix: string): string {
  const arr = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(arr);
  return `${prefix}_${Date.now()}_${arr[0].toString(36)}`;
}

// 939. PRINT COLOUR SWATCH SHEET
const PrintSwatchSheetTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [title, setTitle] = useState('Editorial Stationery Swatches');
  const [cols, setCols] = useState(3);
  const [swatches, setSwatches] = useState([
    {hex: '#0F172A', label: 'Ink Slate'},
    {hex: '#2563EB', label: 'Primary Accent'},
    {hex: '#10B981', label: 'Confirmation Green'},
    {hex: '#F59E0B', label: 'Highlight Amber'},
    {hex: '#E2E8F0', label: 'Paper Neutral'},
    {hex: '#FFFFFF', label: 'Card Stock White'},
  ]);
  const [newHex, setNewHex] = useState('#7C3AED');
  const [newLabel, setNewLabel] = useState('Royal Violet');

  const exportPdf = async () => {
    const bytes = await exportSwatchSheetPdf(title, swatches, cols);
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), 'print-colour-swatches.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Displayed screen colours use additive sRGB light while physical printing uses subtractive ink. Always proof colours on the target stock and printer profile.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <label>Cols<input type="number" min={1} max={5} value={cols} onChange={(e) => setCols(Number(e.target.value))} className="w-16 h-9 px-2 ml-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <input type="color" value={newHex} onChange={(e) => setNewHex(e.target.value)} className="w-10 h-9 rounded" />
          <input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="Swatch label" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={() => setSwatches((p) => [...p, {hex: newHex.toUpperCase(), label: newLabel || 'Swatch'}])} className="h-9 px-3 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">+ Add Swatch</button>
          <button type="button" onClick={exportPdf} className="h-9 px-3.5 rounded bg-blue-600 text-white font-semibold">Export Swatch Sheet PDF</button>
        </div>

        <div className="grid gap-3" style={{gridTemplateColumns: `repeat(${Math.max(1, Math.min(5, cols))}, minmax(0, 1fr))`}}>
          {swatches.map((sw, idx) => {
            const c = hexToRgb(sw.hex) || {r: 128, g: 128, b: 128, hex: sw.hex};
            return (
              <div key={`${sw.hex}-${idx}`} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="h-16 border-b border-slate-200 dark:border-slate-800" style={{backgroundColor: c.hex}} />
                <div className="p-2.5 flex justify-between items-start gap-1">
                  <div className="font-mono">
                    <div className="font-sans font-bold">{sw.label}</div>
                    <div>{c.hex}</div>
                    <div className="text-[11px] text-slate-500">RGB({c.r},{c.g},{c.b})</div>
                  </div>
                  <button type="button" onClick={() => setSwatches((p) => p.filter((_, i) => i !== idx))} className="text-rose-600 font-bold">×</button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// 940. DOCUMENT WATERMARK LAYOUT PLANNER
const WatermarkLayoutTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('CONFIDENTIAL — INTERNAL DRAFT');
  const [angleDeg, setAngleDeg] = useState(-35);
  const [opacity, setOpacity] = useState(0.22);
  const [fontSize, setFontSize] = useState(28);
  const [tiled, setTiled] = useState(true);
  const [position, setPosition] = useState<'center' | 'top-left' | 'bottom-right'>('center');

  const buildSvg = () => {
    const safeTxt = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const items: string[] = [];
    if (tiled) {
      for (let y = 70; y < 560; y += 130) {
        for (let x = 40; x < 420; x += 170) {
          items.push(`<text x="${x}" y="${y}" font-size="${Math.round(fontSize * 0.65)}" font-family="sans-serif" font-weight="bold" fill="#475569" opacity="${opacity}" transform="rotate(${angleDeg} ${x} ${y})">${safeTxt}</text>`);
        }
      }
    } else {
      const cx = position === 'top-left' ? 40 : position === 'bottom-right' ? 240 : 210;
      const cy = position === 'top-left' ? 60 : position === 'bottom-right' ? 520 : 297;
      items.push(`<text x="${cx}" y="${cy}" text-anchor="middle" font-size="${fontSize}" font-family="sans-serif" font-weight="bold" fill="#475569" opacity="${opacity}" transform="rotate(${angleDeg} ${cx} ${cy})">${safeTxt}</text>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="594" viewBox="0 0 420 594">${items.join('')}</svg>`;
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 md:grid-cols-6 gap-2 items-end">
          <label className="sm:col-span-2">Watermark Text<input value={text} onChange={(e) => setText(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Rotation (°)<input type="number" min={-180} max={180} value={angleDeg} onChange={(e) => setAngleDeg(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Opacity ({opacity})<input type="range" min={0.05} max={0.9} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="w-full mt-2" /></label>
          <label>Font Size<input type="number" min={12} max={72} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Placement
            <select value={tiled ? 'tiled' : position} onChange={(e) => { if (e.target.value === 'tiled') setTiled(true); else { setTiled(false); setPosition(e.target.value as 'center' | 'top-left' | 'bottom-right'); } }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="tiled">Tiled Pattern</option>
              <option value="center">Single — Center</option>
              <option value="top-left">Single — Top Left</option>
              <option value="bottom-right">Single — Bottom Right</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col items-center">
            <div className="w-48 h-64 border border-slate-300 bg-white text-slate-900 relative overflow-hidden flex items-center justify-center">
              {tiled ? (
                <div className="grid grid-cols-2 gap-6">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <span key={i} style={{transform: `rotate(${angleDeg}deg)`, opacity, fontSize: `${Math.max(9, fontSize * 0.45)}px`}} className="font-bold text-slate-600 whitespace-nowrap">{text}</span>
                  ))}
                </div>
              ) : (
                <span style={{transform: `rotate(${angleDeg}deg)`, opacity, fontSize: `${Math.max(10, fontSize * 0.55)}px`}} className="font-bold text-slate-600">{text}</span>
              )}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="font-semibold">Export Watermark Overlay</div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  const bytes = await exportWatermarkLayoutPdf({text, angleDeg, opacity, fontSize, tiled, position});
                  downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), 'watermark-layout.pdf');
                }}
                className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold"
              >
                Export Watermark PDF
              </button>
              <button type="button" onClick={() => downloadText(buildSvg(), 'watermark-overlay.svg', 'image/svg+xml')} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">
                Export Overlay SVG
              </button>
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// 941. POSTER DIMENSION PLANNER
const PosterDimensionTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [w, setW] = useState('420');
  const [h, setH] = useState('594');
  const [unit, setUnit] = useState<'mm' | 'in'>('mm');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [dpi, setDpi] = useState('300');
  const [bleed, setBleed] = useState('3');
  const [safe, setSafe] = useState('12');

  const res = useMemo(
    () => calculatePosterSpecs({width: Number(w), height: Number(h), unit, orientation, dpi: Number(dpi), bleedMm: Number(bleed), safeMarginMm: Number(safe)}),
    [w, h, unit, orientation, dpi, bleed, safe]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
          <label>Width<input type="number" value={w} onChange={(e) => setW(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Height<input type="number" value={h} onChange={(e) => setH(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Unit<select value={unit} onChange={(e) => setUnit(e.target.value as 'mm' | 'in')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="mm">mm</option><option value="in">inches</option></select></label>
          <label>Orientation<select value={orientation} onChange={(e) => setOrientation(e.target.value as 'portrait' | 'landscape')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label>
          <label>Target DPI<input type="number" min={72} value={dpi} onChange={(e) => setDpi(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Bleed (mm)<input type="number" value={bleed} onChange={(e) => setBleed(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Safe Margin (mm)<input type="number" value={safe} onChange={(e) => setSafe(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="p-3 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Finished Poster Size</div><div className="font-bold text-base">{res.finishedWmm} × {res.finishedHmm} mm</div></div>
          <div className="p-3 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Artwork w/ Bleed</div><div className="font-bold text-base">{res.artworkWmm} × {res.artworkHmm} mm</div></div>
          <div className="p-3 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Canvas Pixels (@{res.dpi} DPI)</div><div className="font-bold text-base">{res.pixelWidth} × {res.pixelHeight} px</div></div>
          <div className="p-3 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Safe Text Zone</div><div className="font-bold text-base">{res.safeWidthMm} × {res.safeHeightMm} mm</div></div>
        </div>
      </div>
    </ToolShell>
  );
};

// 942. PRESENTATION SLIDE GRID PLANNER
const SlideGridPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [aspect, setAspect] = useState<'16:9' | '4:3' | 'custom'>('16:9');
  const [customW, setCustomW] = useState(1600);
  const [customH, setCustomH] = useState(1000);
  const [cols, setCols] = useState(12);
  const [gutter, setGutter] = useState(24);
  const [margin, setMargin] = useState(72);

  const spec = useMemo(() => generateSlideGridSpec({aspect, customWidthPx: customW, customHeightPx: customH, columns: cols, gutterPx: gutter, marginPx: margin}), [aspect, customW, customH, cols, gutter, margin]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2">
          <label>Aspect
            <select value={aspect} onChange={(e) => setAspect(e.target.value as '16:9' | '4:3' | 'custom')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="16:9">16:9 Widescreen (1920×1080)</option>
              <option value="4:3">4:3 Classic (1440×1080)</option>
              <option value="custom">Custom Pixels</option>
            </select>
          </label>
          {aspect === 'custom' && (
            <>
              <label>Width px<input type="number" value={customW} onChange={(e) => setCustomW(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Height px<input type="number" value={customH} onChange={(e) => setCustomH(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </>
          )}
          <label>Columns<input type="number" min={1} max={24} value={cols} onChange={(e) => setCols(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Gutter (px)<input type="number" min={0} value={gutter} onChange={(e) => setGutter(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Margin (px)<input type="number" min={0} value={margin} onChange={(e) => setMargin(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-mono">Canvas: <strong>{spec.widthPx}×{spec.heightPx}px</strong> · Col Width: <strong>{spec.colW}px</strong></div>
            <div className="border border-slate-300 bg-slate-50 relative" style={{aspectRatio: `${spec.widthPx}/${spec.heightPx}`, padding: '6%'}}>
              <div className="w-full h-full grid gap-1" style={{gridTemplateColumns: `repeat(${spec.cols}, minmax(0, 1fr))`}}>
                {Array.from({length: spec.cols}, (_, i) => (
                  <div key={i} className="bg-blue-500/15 border border-blue-400/40 h-full" />
                ))}
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-semibold">CSS / JSON Export</span>
              <button type="button" onClick={() => downloadText(spec.css, 'slide-grid.css', 'text/css')} className="px-3 py-1 rounded bg-blue-600 text-white font-semibold">Export CSS</button>
            </div>
            <pre className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono overflow-x-auto">{spec.css}</pre>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// 943. PRESENTATION STORYBOARD BUILDER
interface SlideFrame {
  id: string;
  title: string;
  mainIdea: string;
  supportingPoints: string;
  visualRequirement: string;
  presenterNotes: string;
}

const StoryboardBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [deckTitle, setDeckTitle] = useState('Quarterly Product Review');
  const [slides, setSlides] = useState<SlideFrame[]>([
    {id: 'sl_1', title: 'Opening Hook & Context', mainIdea: 'Frame the core operational challenge concisely.', supportingPoints: '3 key customer metrics; 1-sentence timeline', visualRequirement: 'Full-width comparison KPI bar chart', presenterNotes: 'Keep intro under 45 seconds.'},
    {id: 'sl_2', title: 'Architecture & Delivery Plan', mainIdea: 'Show milestones across Q1–Q3.', supportingPoints: 'Local-first reliability; Zero-latency reporting', visualRequirement: '3-column milestone diagram', presenterNotes: 'Pause for stakeholder questions after Q2 milestone.'},
  ]);

  const move = (idx: number, dir: -1 | 1) => {
    const next = idx + dir;
    if (next < 0 || next >= slides.length) return;
    setSlides((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(next, 0, item);
      return copy;
    });
  };

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `Presentation Storyboard — ${deckTitle}`,
      `${slides.length} slides sequenced for production`,
      slides.map((s, i) => ({
        heading: `Slide ${i + 1}: ${s.title}`,
        lines: [
          `Main Idea: ${s.mainIdea}`,
          `Supporting Points: ${s.supportingPoints}`,
          `Visual Requirement: ${s.visualRequirement}`,
          `Presenter Notes: ${s.presenterNotes}`,
        ],
      }))
    );
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), 'presentation-storyboard.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-center gap-2">
          <input value={deckTitle} onChange={(e) => setDeckTitle(e.target.value)} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold min-w-[240px]" />
          <div className="flex gap-2">
            <button type="button" onClick={() => setSlides((p) => [...p, {id: makeDesignBId('sl'), title: `Slide ${p.length + 1}`, mainIdea: '', supportingPoints: '', visualRequirement: '', presenterNotes: ''}])} className="px-3 py-1.5 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">+ Add Slide</button>
            <button type="button" onClick={exportPdf} className="px-3.5 py-1.5 rounded bg-blue-600 text-white font-semibold">Export Storyboard PDF</button>
          </div>
        </div>

        <div className="space-y-3">
          {slides.map((s, idx) => (
            <div key={s.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex justify-between items-center gap-2">
                <div className="flex items-center gap-2 flex-1">
                  <span className="font-mono font-bold text-blue-600">#{idx + 1}</span>
                  <input value={s.title} onChange={(e) => setSlides((p) => p.map((x) => x.id === s.id ? {...x, title: e.target.value} : x))} placeholder="Slide title" className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" />
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => move(idx, -1)} className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700">Up</button>
                  <button type="button" onClick={() => move(idx, 1)} className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700">Down</button>
                  <button type="button" onClick={() => setSlides((p) => p.filter((x) => x.id !== s.id))} className="text-rose-600 font-semibold">Remove</button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input value={s.mainIdea} onChange={(e) => setSlides((p) => p.map((x) => x.id === s.id ? {...x, mainIdea: e.target.value} : x))} placeholder="Main idea" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input value={s.supportingPoints} onChange={(e) => setSlides((p) => p.map((x) => x.id === s.id ? {...x, supportingPoints: e.target.value} : x))} placeholder="Supporting points" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input value={s.visualRequirement} onChange={(e) => setSlides((p) => p.map((x) => x.id === s.id ? {...x, visualRequirement: e.target.value} : x))} placeholder="Visual / chart requirement" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input value={s.presenterNotes} onChange={(e) => setSlides((p) => p.map((x) => x.id === s.id ? {...x, presenterNotes: e.target.value} : x))} placeholder="Presenter notes" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 944. DOCUMENT PAGE NUMBERING PLANNER
const PageNumberingPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sections, setSections] = useState<NumberingSection[]>([
    {id: 'sec_1', name: 'Cover & Title Pages', role: 'front-matter', format: 'none', startAt: 1, pageCount: 2},
    {id: 'sec_2', name: 'Preface & Table of Contents', role: 'front-matter', format: 'roman-lower', startAt: 1, pageCount: 4},
    {id: 'sec_3', name: 'Main Chapters', role: 'body', format: 'arabic', startAt: 1, pageCount: 12},
    {id: 'sec_4', name: 'Appendix A', role: 'appendix', format: 'arabic', startAt: 1, pageCount: 3, prefix: 'A-'},
  ]);

  const plan = useMemo(() => buildPageNumberingPlan(sections), [sections]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Produces an editorial page numbering specification plan (does not mutate existing binary PDF files directly; use PDF Page Numbering tool in this suite to stamp actual PDFs).">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center">
            <span className="font-bold">Section Rules ({plan.totalPhysicalPages} physical pages)</span>
            <div className="flex gap-2">
              <button type="button" onClick={() => setSections((p) => [...p, {id: makeDesignBId('ns'), name: 'New Section', role: 'body', format: 'arabic', startAt: 1, pageCount: 4}])} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">+ Section</button>
              <button type="button" onClick={() => downloadText(['PhysicalPage,Section,Role,PrintedLabel', ...plan.entries.map((e) => `${e.physicalPage},"${e.sectionName}",${e.role},"${e.displayLabel}"`)].join('\n'), 'page-numbering-plan.csv', 'text/csv')} className="px-3 py-1 rounded bg-blue-600 text-white font-semibold">Export Plan CSV</button>
            </div>
          </div>
          {sections.map((s) => (
            <div key={s.id} className="grid grid-cols-12 gap-2 items-center">
              <input value={s.name} onChange={(e) => setSections((p) => p.map((x) => x.id === s.id ? {...x, name: e.target.value} : x))} className="col-span-4 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <select value={s.format} onChange={(e) => setSections((p) => p.map((x) => x.id === s.id ? {...x, format: e.target.value as NumberingSection['format']} : x))} className="col-span-3 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="none">Unnumbered</option>
                <option value="roman-lower">Roman (i, ii, iii)</option>
                <option value="roman-upper">Roman (I, II, III)</option>
                <option value="arabic">Arabic (1, 2, 3)</option>
              </select>
              <input type="number" min={1} value={s.startAt} onChange={(e) => setSections((p) => p.map((x) => x.id === s.id ? {...x, startAt: Number(e.target.value)} : x))} title="Start number" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="number" min={1} max={300} value={s.pageCount} onChange={(e) => setSections((p) => p.map((x) => x.id === s.id ? {...x, pageCount: Number(e.target.value)} : x))} title="Pages" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="button" onClick={() => setSections((p) => p.filter((x) => x.id !== s.id))} className="col-span-1 text-rose-600 font-bold">×</button>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 max-h-64 overflow-y-auto font-mono">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {plan.entries.map((e) => (
              <div key={e.physicalPage} className="p-2 rounded border border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">Sheet {e.physicalPage}:</span> <strong>{e.displayLabel}</strong>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// 945. DOCUMENT CONTENT INVENTORY
const DocumentContentInventoryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [source, setSource] = useState(
    '# Annual Publishing Report\n\n## Section 1: Summary\n| Metric | Value |\n| --- | --- |\n| Chapters | 6 |\n\nFigure 1.1 Layout grid specimen\n![Grid](diagram.png)\n\nCaption: Figure 1.1 shows a 6-column spread.\n\n## Appendix A: Sources\n[1] ISO 12647 Print Standards\nhttps://example.org/spec'
  );
  const parsed = useMemo(() => parseDocumentContentInventory(source), [source]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center">
            <span className="font-semibold">Paste Markdown or Document Outline</span>
            <button type="button" onClick={() => downloadText(JSON.stringify(parsed, null, 2), 'document-inventory.json', 'application/json')} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">Export Inventory JSON</button>
          </div>
          <textarea value={source} onChange={(e) => setSource(e.target.value)} rows={8} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Headings: <strong>{parsed.headings.length}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Tables: <strong>{parsed.tables}</strong> · Images: <strong>{parsed.images.length}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Figures: <strong>{parsed.figures.length}</strong> · Captions: <strong>{parsed.captions.length}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Refs: <strong>{parsed.references.length}</strong> · Appendices: <strong>{parsed.appendices.length}</strong></div>
        </div>
      </div>
    </ToolShell>
  );
};

// 946. PRINT PAPER USAGE CALCULATOR
const PrintPaperUsageTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [itemW, setItemW] = useState('90');
  const [itemH, setItemH] = useState('55');
  const [sheetW, setSheetW] = useState('320');
  const [sheetH, setSheetH] = useState('450');
  const [margin, setMargin] = useState('10');
  const [gutter, setGutter] = useState('3');
  const [qty, setQty] = useState('500');
  const [allowRot, setAllowRot] = useState(true);
  const [msg, setMsg] = useState('');

  const res = useMemo(
    () => calculatePrintPaperUsage({itemWidthMm: Number(itemW), itemHeightMm: Number(itemH), sheetWidthMm: Number(sheetW), sheetHeightMm: Number(sheetH), marginMm: Number(margin), gutterMm: Number(gutter), quantity: Number(qty), allowRotation: allowRot}),
    [itemW, itemH, sheetW, sheetH, margin, gutter, qty, allowRot]
  );

  const saveSpecs = async () => {
    if (!res.ok) return;
    await dbPut('toolState', {
      id: 'b10_paper_usage_latest',
      kind: 'b10_print_calc',
      sourceTool: '946 Print Paper Usage Calculator',
      quantity: Number(qty),
      sheetsRequired: res.sheetsRequired,
      summary: `${qty} items (${itemW}×${itemH} mm) → ${res.itemsPerSheet}/sheet (${res.rotated ? '90° rotated' : 'standard'}), ${res.sheetsRequired} press sheets (${res.wastePct}% area waste)`,
      updatedAt: new Date().toISOString(),
    });
    setMsg('Saved sheet count & quantity for Publication Checklist (#949) & Cost Estimator (#950).');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-2 items-end">
          <label>Item W (mm)<input type="number" value={itemW} onChange={(e) => setItemW(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Item H (mm)<input type="number" value={itemH} onChange={(e) => setItemH(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Sheet W (mm)<input type="number" value={sheetW} onChange={(e) => setSheetW(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Sheet H (mm)<input type="number" value={sheetH} onChange={(e) => setSheetH(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Margin (mm)<input type="number" value={margin} onChange={(e) => setMargin(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Gutter (mm)<input type="number" value={gutter} onChange={(e) => setGutter(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Quantity<input type="number" value={qty} onChange={(e) => setQty(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="flex items-center gap-2 h-9"><input type="checkbox" checked={allowRot} onChange={(e) => setAllowRot(e.target.checked)} />Allow 90° rotate</label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          {!res.ok ? (
            <p className="text-rose-600 font-semibold">{res.error}</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Items per Sheet</div><div className="font-bold text-base">{res.itemsPerSheet} ({res.cols}×{res.rows})</div><div className="text-[11px]">{res.rotated ? '90° rotated best fit' : 'Standard orientation'}</div></div>
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Sheets Required</div><div className="font-bold text-base">{res.sheetsRequired} sheets</div></div>
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Sheet Utilisation</div><div className="font-bold text-base">{res.areaUtilisationPct}% used</div></div>
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Trim Waste / Unused</div><div className="font-bold text-base">{res.wastePct}% · {res.unusedSlots} slots</div></div>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={saveSpecs} className="px-3.5 py-2 rounded-lg bg-blue-600 text-white font-semibold">Save Calculation for Publication &amp; Cost</button>
            {onOpenTool && <button type="button" onClick={() => onOpenTool('b10-950-print-production-cost-estimator')} className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Open Cost Estimator (#950)</button>}
          </div>
          {msg && <p className="text-emerald-600">{msg}</p>}
        </div>
      </div>
    </ToolShell>
  );
};

// 947. LABEL SHEET LAYOUT PLANNER
const LabelSheetPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sheetW, setSheetW] = useState(210);
  const [sheetH, setSheetH] = useState(297);
  const [lblW, setLblW] = useState(63.5);
  const [lblH, setLblH] = useState(38.1);
  const [hGap, setHGap] = useState(2.5);
  const [vGap, setVGap] = useState(0);
  const [cols, setCols] = useState(3);
  const [rows, setRows] = useState(7);
  const [mLeft, setMLeft] = useState(7);
  const [mTop, setMTop] = useState(15);
  const [sampleText, setSampleText] = useState('ARCHIVE ITEM');

  const res = useMemo(
    () => calculateLabelSheetLayout({sheetWidthMm: sheetW, sheetHeightMm: sheetH, labelWidthMm: lblW, labelHeightMm: lblH, hGapMm: hGap, vGapMm: vGap, cols, rows, marginLeftMm: mLeft, marginTopMm: mTop}),
    [sheetW, sheetH, lblW, lblH, hGap, vGap, cols, rows, mLeft, mTop]
  );

  const exportPdf = async () => {
    if (!res.ok) return;
    const bytes = await exportLabelSheetPdf(sheetW, sheetH, res.boxes, sampleText);
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), 'label-sheet-layout.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2">
          <label>Sheet W (mm)<input type="number" value={sheetW} onChange={(e) => setSheetW(Number(e.target.value))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Sheet H (mm)<input type="number" value={sheetH} onChange={(e) => setSheetH(Number(e.target.value))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Label W (mm)<input type="number" step="0.1" value={lblW} onChange={(e) => setLblW(Number(e.target.value))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Label H (mm)<input type="number" step="0.1" value={lblH} onChange={(e) => setLblH(Number(e.target.value))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Cols / Rows<div className="flex gap-1 mt-1"><input type="number" min={1} max={12} value={cols} onChange={(e) => setCols(Number(e.target.value))} className="w-1/2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" min={1} max={24} value={rows} onChange={(e) => setRows(Number(e.target.value))} className="w-1/2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
          <label>H-Gap (mm)<input type="number" step="0.5" value={hGap} onChange={(e) => setHGap(Number(e.target.value))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>V-Gap (mm)<input type="number" step="0.5" value={vGap} onChange={(e) => setVGap(Number(e.target.value))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Left Margin<input type="number" step="0.5" value={mLeft} onChange={(e) => setMLeft(Number(e.target.value))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Top Margin<input type="number" step="0.5" value={mTop} onChange={(e) => setMTop(Number(e.target.value))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Sample Text<input value={sampleText} onChange={(e) => setSampleText(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-center gap-3">
          <div className="font-mono">
            Labels/Sheet: <strong>{res.totalLabelsPerSheet}</strong> · Footprint: <strong>{res.requiredWidthMm} × {res.requiredHeightMm} mm</strong> ·{' '}
            <span className={res.fitsSheet ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>
              {res.fitsSheet ? 'Fits within sheet' : 'Exceeds sheet dimensions'}
            </span>
          </div>
          <button type="button" onClick={exportPdf} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Export Print-Ready Label PDF</button>
        </div>
      </div>
    </ToolShell>
  );
};

// 948. DOCUMENT REVISION COMPARISON
const DocumentRevisionCompareTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [beforeTxt, setBeforeTxt] = useState('# Draft Specification\n\n## Overview\nAll pages use 20mm margins.\n\n## Delivery\nPrint 200 copies on matte stock.');
  const [afterTxt, setAfterTxt] = useState('# Final Specification\n\n## Overview\nAll pages use 18mm margins with 3mm bleed.\n\n## Delivery\nPrint 350 copies on silk stock.\n\n## Quality Assurance\nSign off pre-press checklist.');

  const cmp = useMemo(() => compareDocumentRevisions(beforeTxt, afterTxt), [beforeTxt, afterTxt]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Compares plain-text and Markdown revisions only. Does not attempt visual or semantic inspection of binary proprietary file formats.">
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="font-semibold">Revision A (Original)</div>
            <textarea value={beforeTxt} onChange={(e) => setBeforeTxt(e.target.value)} rows={6} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="font-semibold">Revision B (Updated)</div>
            <textarea value={afterTxt} onChange={(e) => setAfterTxt(e.target.value)} rows={6} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-4 font-mono">
            <span className="text-emerald-600">+{cmp.addedWords} words added</span>
            <span className="text-rose-600">-{cmp.removedWords} words removed</span>
            <span>Added headings: {cmp.addedHeadings.length}</span>
            <span>Removed headings: {cmp.removedHeadings.length}</span>
          </div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono whitespace-pre-wrap leading-relaxed">
            {cmp.wordDiffs.map((part, idx) => (
              <span
                key={idx}
                className={
                  part.added
                    ? 'bg-emerald-200 dark:bg-emerald-900/60 text-emerald-950 dark:text-emerald-100 px-0.5 rounded'
                    : part.removed
                      ? 'bg-rose-200 dark:bg-rose-900/60 text-rose-950 dark:text-rose-100 line-through px-0.5 rounded'
                      : ''
                }
              >
                {part.value}
              </span>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// 949. PUBLICATION CHECKLIST BUILDER
interface PubCheckItem {
  id: string;
  category: string;
  label: string;
  done: boolean;
}

interface PubChecklistTemplate {
  id: string;
  kind: 'b10_pub_checklist';
  title: string;
  items: PubCheckItem[];
  updatedAt: string;
}

const DEFAULT_PUB_ITEMS: PubCheckItem[] = [
  {id: 'c1', category: 'Content', label: 'Proofread body copy and executive summary', done: false},
  {id: 'c2', category: 'Formatting', label: 'Consistent heading hierarchy and paragraph spacing', done: false},
  {id: 'c3', category: 'References', label: 'Verify all citations, figure captions, and source links', done: false},
  {id: 'c4', category: 'Images', label: 'Confirm effective image resolution >= 300 PPI at print size', done: false},
  {id: 'c5', category: 'Page numbering', label: 'Confirm Roman front matter & Arabic body numbering', done: false},
  {id: 'c6', category: 'Print settings', label: 'Confirm bleed (3mm), trim marks, and press ICC profile', done: false},
  {id: 'c7', category: 'Accessibility', label: 'Check text contrast ratio and alt descriptions', done: false},
  {id: 'c8', category: 'Final approval', label: 'Author & production sign-off before press run', done: false},
];

const PublicationChecklistTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [title, setTitle] = useState('Print & Digital Release QA');
  const [items, setItems] = useState<PubCheckItem[]>(DEFAULT_PUB_ITEMS);
  const [newCat, setNewCat] = useState('Print settings');
  const [newLbl, setNewLbl] = useState('');
  const [templates, setTemplates] = useState<PubChecklistTemplate[]>([]);
  const [linkedSpecs, setLinkedSpecs] = useState<Array<{id: string; sourceTool: string; summary: string}>>([]);

  useEffect(() => {
    dbGetAll<{id: string; kind?: string; sourceTool?: string; summary?: string}>('toolState').then((all) => {
      setTemplates(all.filter((x): x is PubChecklistTemplate => x.kind === 'b10_pub_checklist'));
      setLinkedSpecs(
        all
          .filter((x) => x.kind === 'b10_print_calc' && x.sourceTool && x.summary)
          .map((x) => ({id: x.id, sourceTool: x.sourceTool!, summary: x.summary!}))
      );
    });
  }, []);

  const doneCount = items.filter((i) => i.done).length;

  const saveTemplate = async () => {
    const rec: PubChecklistTemplate = {
      id: makeDesignBId('pubchk'),
      kind: 'b10_pub_checklist',
      title: title.trim() || 'Publication Checklist',
      items,
      updatedAt: new Date().toISOString(),
    };
    await dbPut('toolState', rec);
    setTemplates((p) => [rec, ...p]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        {linkedSpecs.length > 0 && (
          <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 p-3 space-y-1">
            <div className="font-semibold text-blue-800 dark:text-blue-200">Linked Print Calculations (#927 / #929 / #946)</div>
            {linkedSpecs.map((sp) => (
              <div key={sp.id} className="font-mono text-[11px]"><strong>{sp.sourceTool}:</strong> {sp.summary}</div>
            ))}
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold min-w-[220px]" />
            <div className="flex gap-2 items-center font-mono">
              <span>{doneCount}/{items.length} checked</span>
              <button type="button" onClick={saveTemplate} className="px-3 py-1.5 rounded bg-blue-600 text-white font-sans font-semibold">Save Reusable Template</button>
              <button
                type="button"
                onClick={async () => {
                  const bytes = await generateStructuredPdf(title, `${doneCount} of ${items.length} items verified`, [
                    {heading: 'Checklist Items', lines: items.map((i) => `[${i.done ? 'X' : ' '}] (${i.category}) ${i.label}`)},
                  ]);
                  downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), 'publication-checklist.pdf');
                }}
                className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-sans font-semibold"
              >
                Export PDF
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select value={newCat} onChange={(e) => setNewCat(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {['Content', 'Formatting', 'References', 'Images', 'Page numbering', 'Print settings', 'Accessibility', 'Final approval'].map((c) => <option key={c}>{c}</option>)}
            </select>
            <input value={newLbl} onChange={(e) => setNewLbl(e.target.value)} placeholder="Add checklist item..." className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={() => { if (!newLbl.trim()) return; setItems((p) => [...p, {id: makeDesignBId('ci'), category: newCat, label: newLbl.trim(), done: false}]); setNewLbl(''); }} className="h-9 px-3 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">+ Add Check</button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((it) => (
              <div key={it.id} className="py-2 flex justify-between items-center gap-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={it.done} onChange={() => setItems((p) => p.map((x) => x.id === it.id ? {...x, done: !x.done} : x))} />
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-medium">{it.category}</span>
                  <span className={it.done ? 'line-through text-slate-400' : ''}>{it.label}</span>
                </label>
                <button type="button" onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))} className="text-rose-600">Remove</button>
              </div>
            ))}
          </div>
        </div>

        {templates.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-semibold">Saved Checklist Templates</div>
            {templates.map((t) => (
              <div key={t.id} className="p-2 rounded border border-slate-200 dark:border-slate-800 flex justify-between items-center">
                <span><strong>{t.title}</strong> ({t.items.length} checks)</span>
                <div className="flex gap-2">
                  <button type="button" onClick={() => { setTitle(t.title); setItems(t.items); }} className="text-blue-600 font-semibold">Load</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', t.id); setTemplates((p) => p.filter((x) => x.id !== t.id)); }} className="text-rose-600">Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 950. PRINT PRODUCTION COST ESTIMATOR
const PrintProductionCostTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [quantity, setQuantity] = useState('250');
  const [paperCost, setPaperCost] = useState('1.40');
  const [paperPerCopy, setPaperPerCopy] = useState(true);
  const [inkCost, setInkCost] = useState('2.10');
  const [inkPerCopy, setInkPerCopy] = useState(true);
  const [bindingCost, setBindingCost] = useState('0.85');
  const [bindingPerCopy, setBindingPerCopy] = useState(true);
  const [finishingCost, setFinishingCost] = useState('45');
  const [finishingPerCopy, setFinishingPerCopy] = useState(false);
  const [labourCost, setLabourCost] = useState('120');
  const [extraCost, setExtraCost] = useState('25');

  const importPaperRun = async () => {
    const all = await dbGetAll<{id: string; quantity?: number}>('toolState');
    const latest = all.find((x) => x.id === 'b10_paper_usage_latest');
    if (latest?.quantity) setQuantity(String(latest.quantity));
  };

  const res = useMemo(
    () =>
      calculatePrintProductionCost({
        quantity: Number(quantity),
        paperCost: Number(paperCost),
        paperPerCopy,
        inkCost: Number(inkCost),
        inkPerCopy,
        bindingCost: Number(bindingCost),
        bindingPerCopy,
        finishingCost: Number(finishingCost),
        finishingPerCopy,
        labourCost: Number(labourCost),
        additionalExpenses: Number(extraCost),
      }),
    [quantity, paperCost, paperPerCopy, inkCost, inkPerCopy, bindingCost, bindingPerCopy, finishingCost, finishingPerCopy, labourCost, extraCost]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Uses exact Decimal.js arithmetic strictly on your entered supplier quotes. Print prices vary by paper weight, run length, and finishing house.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <label>Print Quantity (Copies)<input type="number" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} className="ml-2 w-28 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <button type="button" onClick={importPaperRun} className="px-3 py-1.5 rounded border border-blue-400 text-blue-600 font-semibold">Import Quantity from Paper Usage (#946)</button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {[
              {label: 'Paper Cost', val: paperCost, setVal: setPaperCost, perCopy: paperPerCopy, setPer: setPaperPerCopy},
              {label: 'Ink / Printing Cost', val: inkCost, setVal: setInkCost, perCopy: inkPerCopy, setPer: setInkPerCopy},
              {label: 'Binding Cost', val: bindingCost, setVal: setBindingCost, perCopy: bindingPerCopy, setPer: setBindingPerCopy},
              {label: 'Finishing Cost', val: finishingCost, setVal: setFinishingCost, perCopy: finishingPerCopy, setPer: setFinishingPerCopy},
            ].map((row) => (
              <div key={row.label} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="font-semibold">{row.label}</div>
                <div className="flex gap-2 items-center">
                  <input type="number" step="0.01" min={0} value={row.val} onChange={(e) => row.setVal(e.target.value)} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  <label className="flex items-center gap-1 whitespace-nowrap"><input type="checkbox" checked={row.perCopy} onChange={(e) => row.setPer(e.target.checked)} />Per copy</label>
                </div>
              </div>
            ))}
            <label className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 block">Labour Cost (Batch)
              <input type="number" step="0.01" min={0} value={labourCost} onChange={(e) => setLabourCost(e.target.value)} className="w-full h-8 px-2 mt-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
            <label className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 block">Additional Expenses (Batch)
              <input type="number" step="0.01" min={0} value={extraCost} onChange={(e) => setExtraCost(e.target.value)} className="w-full h-8 px-2 mt-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
          </div>

          {!res.ok ? (
            <p className="text-rose-600 font-semibold">{res.error}</p>
          ) : (
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 font-mono">
              <div className="flex flex-wrap gap-6 text-sm">
                <span>Total Production Cost: <strong>{res.totalCost.toFixed(2)}</strong></span>
                <span>Cost Per Copy ({res.quantity} units): <strong>{res.perCopyCost.toFixed(4)}</strong></span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px]">
                {res.lines.map((l) => <div key={l.label}>{l.label}: <strong>{l.amount.toFixed(2)}</strong></div>)}
              </div>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch10DesignPartB(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b10-939': return <PrintSwatchSheetTool {...props} />;
    case 'b10-940': return <WatermarkLayoutTool {...props} />;
    case 'b10-941': return <PosterDimensionTool {...props} />;
    case 'b10-942': return <SlideGridPlannerTool {...props} />;
    case 'b10-943': return <StoryboardBuilderTool {...props} />;
    case 'b10-944': return <PageNumberingPlannerTool {...props} />;
    case 'b10-945': return <DocumentContentInventoryTool {...props} />;
    case 'b10-946': return <PrintPaperUsageTool {...props} />;
    case 'b10-947': return <LabelSheetPlannerTool {...props} />;
    case 'b10-948': return <DocumentRevisionCompareTool {...props} />;
    case 'b10-949': return <PublicationChecklistTool {...props} />;
    case 'b10-950': return <PrintProductionCostTool {...props} />;
    default: return null;
  }
}
