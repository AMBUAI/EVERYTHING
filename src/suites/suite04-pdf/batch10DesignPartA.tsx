import React, {useEffect, useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {
  PAGE_SIZE_PRESETS,
  calculateBleedAndTrim,
  calculateEffectivePpi,
  calculatePrintMargins,
  convertRgbToNaiveCmyk,
  estimateLineLength,
  exportPageLayoutPdf,
  generateColourHarmony,
  generateDocumentGridSpec,
  generateTypographyScale,
  hexToRgb,
  planBookletImposition,
  type HarmonyScheme,
} from './batch10DesignEngines';

function makeDesignId(prefix: string): string {
  const arr = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(arr);
  return `${prefix}_${Date.now()}_${arr[0].toString(36)}`;
}

// 926. PAGE LAYOUT PLANNER
interface SavedLayoutRec {
  id: string;
  kind: 'b10_page_layout';
  title: string;
  presetId: string;
  orientation: 'portrait' | 'landscape';
  marginMm: number;
  columns: number;
  gutterMm: number;
  headerText: string;
  footerText: string;
  blocks: Array<{id: string; title: string; colStart: number; colSpan: number; heightMm: number}>;
  updatedAt: string;
}

const PageLayoutPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [title, setTitle] = useState('Annual Report Spread');
  const [presetId, setPresetId] = useState('a4');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [marginMm, setMarginMm] = useState(18);
  const [columns, setColumns] = useState(3);
  const [gutterMm, setGutterMm] = useState(6);
  const [headerText, setHeaderText] = useState('EVERYTHING Publishing · Draft Layout');
  const [footerText, setFooterText] = useState('Section 1 · Page 1');
  const [blocks, setBlocks] = useState([
    {id: 'blk_1', title: 'Lead Feature Article', colStart: 1, colSpan: 2, heightMm: 78},
    {id: 'blk_2', title: 'Sidebar Key Metrics', colStart: 3, colSpan: 1, heightMm: 78},
    {id: 'blk_3', title: 'Full-Width Data Summary', colStart: 1, colSpan: 3, heightMm: 62},
  ]);
  const [saved, setSaved] = useState<SavedLayoutRec[]>([]);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    dbGetAll<SavedLayoutRec | {id: string; kind?: string}>('toolState').then((all) =>
      setSaved(all.filter((x): x is SavedLayoutRec => 'kind' in x && x.kind === 'b10_page_layout'))
    );
  }, []);

  const preset = PAGE_SIZE_PRESETS.find((p) => p.id === presetId) || PAGE_SIZE_PRESETS[0];
  const wMm = orientation === 'portrait' ? Math.min(preset.widthMm, preset.heightMm) : Math.max(preset.widthMm, preset.heightMm);
  const hMm = orientation === 'portrait' ? Math.max(preset.widthMm, preset.heightMm) : Math.min(preset.widthMm, preset.heightMm);

  const saveLayout = async () => {
    const rec: SavedLayoutRec = {
      id: makeDesignId('layout'),
      kind: 'b10_page_layout',
      title: title.trim() || 'Untitled Layout',
      presetId,
      orientation,
      marginMm,
      columns,
      gutterMm,
      headerText,
      footerText,
      blocks,
      updatedAt: new Date().toISOString(),
    };
    await dbPut('toolState', rec);
    setSaved((p) => [rec, ...p]);
    setMsg(`Saved layout "${rec.title}" locally for document export & publication workflows.`);
  };

  const exportPdf = async () => {
    const bytes = await exportPageLayoutPdf({
      title,
      pageWidthMm: preset.widthMm,
      pageHeightMm: preset.heightMm,
      orientation,
      marginTopMm: marginMm,
      marginRightMm: marginMm,
      marginBottomMm: marginMm,
      marginLeftMm: marginMm,
      columns,
      gutterMm,
      headerText,
      footerText,
      blocks,
    });
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'layout'}.pdf`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 md:grid-cols-6 gap-2">
            <label className="sm:col-span-2">Layout Name<input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Page Size
              <select value={presetId} onChange={(e) => setPresetId(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {PAGE_SIZE_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </label>
            <label>Orientation
              <select value={orientation} onChange={(e) => setOrientation(e.target.value as 'portrait' | 'landscape')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </label>
            <label>Margins (mm)<input type="number" min={0} max={80} value={marginMm} onChange={(e) => setMarginMm(Math.max(0, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Columns / Gutter<div className="flex gap-1 mt-1"><input type="number" min={1} max={12} value={columns} onChange={(e) => setColumns(Math.max(1, Number(e.target.value)))} className="w-1/2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" min={0} max={30} value={gutterMm} onChange={(e) => setGutterMm(Math.max(0, Number(e.target.value)))} className="w-1/2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label>Header Region<input value={headerText} onChange={(e) => setHeaderText(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Footer Region<input value={footerText} onChange={(e) => setFooterText(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-semibold">Content Blocks</span>
              <button type="button" onClick={() => setBlocks((p) => [...p, {id: makeDesignId('b'), title: `Block ${p.length + 1}`, colStart: 1, colSpan: 1, heightMm: 45}])} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Block</button>
            </div>
            {blocks.map((b, i) => (
              <div key={b.id} className="grid grid-cols-12 gap-2 items-center">
                <input value={b.title} onChange={(e) => setBlocks((p) => p.map((x, idx) => idx === i ? {...x, title: e.target.value} : x))} className="col-span-5 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" min={1} max={columns} value={b.colStart} onChange={(e) => setBlocks((p) => p.map((x, idx) => idx === i ? {...x, colStart: Number(e.target.value)} : x))} title="Start column" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" min={1} max={columns} value={b.colSpan} onChange={(e) => setBlocks((p) => p.map((x, idx) => idx === i ? {...x, colSpan: Number(e.target.value)} : x))} title="Column span" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" min={10} max={250} value={b.heightMm} onChange={(e) => setBlocks((p) => p.map((x, idx) => idx === i ? {...x, heightMm: Number(e.target.value)} : x))} title="Height mm" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <button type="button" onClick={() => setBlocks((p) => p.filter((_, idx) => idx !== i))} className="col-span-1 text-rose-600 font-semibold">×</button>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={saveLayout} className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">Save Layout</button>
            <button type="button" onClick={exportPdf} className="px-3.5 py-2 rounded-lg bg-blue-600 text-white font-semibold">Export Wireframe PDF</button>
            <button type="button" onClick={() => downloadText(JSON.stringify({title, wMm, hMm, marginMm, columns, gutterMm, headerText, footerText, blocks}, null, 2), 'page-layout-spec.json', 'application/json')} className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export JSON</button>
            {onOpenTool && (
              <button type="button" onClick={() => onOpenTool('b10-949-publication-checklist-builder')} className="px-3.5 py-2 rounded-lg border border-blue-400 text-blue-600 font-semibold">Open Publication Checklist (#949)</button>
            )}
          </div>
          {msg && <p className="text-emerald-600 font-medium">{msg}</p>}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col items-center">
            <div className="font-semibold mb-2 self-start">Visual Page Preview ({wMm} × {hMm} mm)</div>
            <div
              className="border border-slate-400 bg-white text-slate-900 shadow-sm relative flex flex-col justify-between"
              style={{
                width: `${Math.min(280, Math.round(240 * (wMm / hMm)))}px`,
                height: '240px',
                padding: `${Math.max(8, Math.round(marginMm * 0.65))}px`,
              }}
            >
              <div className="text-[8px] text-slate-500 border-b border-slate-200 pb-0.5 truncate">{headerText}</div>
              <div className="flex-1 my-1 grid gap-1" style={{gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`}}>
                {blocks.map((b) => (
                  <div
                    key={b.id}
                    style={{gridColumn: `${Math.min(columns, b.colStart)} / span ${Math.min(columns, b.colSpan)}`}}
                    className="border border-blue-400 bg-blue-50/70 rounded p-1 text-[8px] font-medium text-blue-900 overflow-hidden"
                  >
                    {b.title}
                  </div>
                ))}
              </div>
              <div className="text-[8px] text-slate-500 border-t border-slate-200 pt-0.5 truncate">{footerText}</div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-semibold">Saved Layouts ({saved.length})</div>
            {saved.length === 0 && <p className="text-slate-500">Save a layout to reuse it across export and publication planning.</p>}
            {saved.map((s) => (
              <div key={s.id} className="p-2 rounded border border-slate-200 dark:border-slate-800 flex justify-between items-center gap-2">
                <div>
                  <div className="font-medium">{s.title}</div>
                  <div className="text-[11px] font-mono text-slate-500">{s.presetId.toUpperCase()} · {s.orientation} · {s.columns} cols · {s.blocks.length} blocks</div>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => { setTitle(s.title); setPresetId(s.presetId); setOrientation(s.orientation); setMarginMm(s.marginMm); setColumns(s.columns); setGutterMm(s.gutterMm); setHeaderText(s.headerText); setFooterText(s.footerText); setBlocks(s.blocks); }} className="text-blue-600 font-semibold">Load</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', s.id); setSaved((p) => p.filter((x) => x.id !== s.id)); }} className="text-rose-600">Delete</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// 927. PRINT MARGIN CALCULATOR
const PrintMarginTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [pageW, setPageW] = useState('210');
  const [pageH, setPageH] = useState('297');
  const [mTop, setMTop] = useState('20');
  const [mBot, setMBot] = useState('22');
  const [mInner, setMInner] = useState('20');
  const [mOuter, setMOuter] = useState('16');
  const [binding, setBinding] = useState('8');
  const [savedMsg, setSavedMsg] = useState('');

  const res = useMemo(
    () =>
      calculatePrintMargins({
        pageWidthMm: Number(pageW),
        pageHeightMm: Number(pageH),
        marginTopMm: Number(mTop),
        marginBottomMm: Number(mBot),
        marginInnerMm: Number(mInner),
        marginOuterMm: Number(mOuter),
        bindingAllowanceMm: Number(binding),
      }),
    [pageW, pageH, mTop, mBot, mInner, mOuter, binding]
  );

  const saveForPub = async () => {
    await dbPut('toolState', {
      id: 'b10_print_margin_latest',
      kind: 'b10_print_calc',
      sourceTool: '927 Print Margin Calculator',
      summary: res.ok ? `Usable ${res.usableWidthMm}×${res.usableHeightMm} mm (${res.printableAreaPct}% printable), binding ${binding} mm` : 'Invalid',
      updatedAt: new Date().toISOString(),
    });
    setSavedMsg('Saved margin metrics to Publication Planning (#949).');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
          <label>Page W (mm)<input type="number" value={pageW} onChange={(e) => setPageW(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Page H (mm)<input type="number" value={pageH} onChange={(e) => setPageH(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Top (mm)<input type="number" value={mTop} onChange={(e) => setMTop(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Bottom (mm)<input type="number" value={mBot} onChange={(e) => setMBot(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Inner (mm)<input type="number" value={mInner} onChange={(e) => setMInner(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Outer (mm)<input type="number" value={mOuter} onChange={(e) => setMOuter(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Binding (mm)<input type="number" value={binding} onChange={(e) => setBinding(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          {!res.ok ? (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 font-semibold">{res.error}</div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Usable Width</div><div className="text-base font-bold">{res.usableWidthMm} mm</div></div>
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Usable Height</div><div className="text-base font-bold">{res.usableHeightMm} mm</div></div>
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Printable Area</div><div className="text-base font-bold">{res.printableAreaPct}%</div></div>
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Total H / V Margins</div><div className="text-sm font-bold">{res.horizontalMarginTotalMm} / {res.verticalMarginTotalMm} mm</div></div>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={saveForPub} className="px-3.5 py-2 rounded-lg bg-blue-600 text-white font-semibold">Save Specs to Publication Plan</button>
            {onOpenTool && <button type="button" onClick={() => onOpenTool('b10-949-publication-checklist-builder')} className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Open Checklist (#949)</button>}
          </div>
          {savedMsg && <p className="text-emerald-600 font-medium">{savedMsg}</p>}
        </div>
      </div>
    </ToolShell>
  );
};

// 928. BOOKLET IMPOSITION PLANNER
const BookletImpositionTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [pages, setPages] = useState('14');
  const [sheetSize, setSheetSize] = useState('A4 folded to A5');
  const [foldDir, setFoldDir] = useState<'left-to-right' | 'top-to-bottom'>('left-to-right');

  const plan = useMemo(() => planBookletImposition(Number(pages), sheetSize, foldDir), [pages, sheetSize, foldDir]);

  const fmt = (p: number | null) => (p === null ? 'Blank' : `P.${p}`);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Document Page Count<input type="number" min={1} max={512} value={pages} onChange={(e) => setPages(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Sheet Size<input value={sheetSize} onChange={(e) => setSheetSize(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Fold Direction
            <select value={foldDir} onChange={(e) => setFoldDir(e.target.value as 'left-to-right' | 'top-to-bottom')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="left-to-right">Left-to-Right (Standard Book)</option>
              <option value="top-to-bottom">Top-to-Bottom (Calendar / Flip)</option>
            </select>
          </label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          {!plan.ok ? (
            <div className="text-rose-600 font-semibold">{plan.error}</div>
          ) : (
            <>
              <div className="flex flex-wrap justify-between items-center gap-2 font-mono">
                <span>Content: <strong>{plan.contentPages}p</strong> · Padded (×4): <strong>{plan.paddedTotalPages}p</strong> · Blanks inserted: <strong>{plan.blankPagesAdded}</strong> · Sheets: <strong>{plan.sheetCount}</strong></span>
                <button
                  type="button"
                  onClick={() => downloadText(['Sheet,FrontLeft,FrontRight,BackLeft,BackRight', ...plan.sheets.map((s) => `${s.sheetNumber},${fmt(s.frontLeft)},${fmt(s.frontRight)},${fmt(s.backLeft)},${fmt(s.backRight)}`)].join('\n'), 'booklet-imposition.csv', 'text/csv')}
                  className="px-3 py-1.5 rounded bg-blue-600 text-white font-sans font-semibold"
                >
                  Export Sheet Map CSV
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {plan.sheets.map((s) => (
                  <div key={s.sheetNumber} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="font-bold">Physical Sheet #{s.sheetNumber} ({plan.sheetSize})</div>
                    <div className="grid grid-cols-2 gap-2 font-mono text-center">
                      <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <div className="text-[10px] text-slate-500">FRONT SIDE</div>
                        <div className="font-bold mt-1">{fmt(s.frontLeft)} | {fmt(s.frontRight)}</div>
                      </div>
                      <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <div className="text-[10px] text-slate-500">BACK SIDE</div>
                        <div className="font-bold mt-1">{fmt(s.backLeft)} | {fmt(s.backRight)}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// 929. BLEED AND TRIM CALCULATOR
const BleedTrimTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [finW, setFinW] = useState('210');
  const [finH, setFinH] = useState('297');
  const [bleed, setBleed] = useState('3');
  const [safe, setSafe] = useState('6');
  const [trimAllow, setTrimAllow] = useState('0');
  const [savedMsg, setSavedMsg] = useState('');

  const res = useMemo(() => calculateBleedAndTrim(Number(finW), Number(finH), Number(bleed), Number(safe), Number(trimAllow)), [finW, finH, bleed, safe, trimAllow]);

  const saveForPub = async () => {
    if (!res.ok) return;
    await dbPut('toolState', {
      id: 'b10_bleed_trim_latest',
      kind: 'b10_print_calc',
      sourceTool: '929 Bleed and Trim Calculator',
      summary: `Finished ${res.finishedWidthMm}×${res.finishedHeightMm} mm · Artwork w/ bleed ${res.artworkWidthMm}×${res.artworkHeightMm} mm · Safe ${res.safeWidthMm}×${res.safeHeightMm} mm`,
      updatedAt: new Date().toISOString(),
    });
    setSavedMsg('Saved bleed & trim dimensions to Publication Planning.');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2">
          <label>Finished W (mm)<input type="number" value={finW} onChange={(e) => setFinW(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Finished H (mm)<input type="number" value={finH} onChange={(e) => setFinH(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Bleed (mm)<input type="number" step="0.5" value={bleed} onChange={(e) => setBleed(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Safe Margin (mm)<input type="number" step="0.5" value={safe} onChange={(e) => setSafe(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Trim Allowance (mm)<input type="number" step="0.5" value={trimAllow} onChange={(e) => setTrimAllow(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          {!res.ok ? (
            <p className="text-rose-600 font-semibold">{res.error}</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Full Artwork (w/ Bleed)</div><div className="font-bold text-base">{res.artworkWidthMm} × {res.artworkHeightMm} mm</div></div>
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Trim Box</div><div className="font-bold text-base">{res.trimBoxWidthMm} × {res.trimBoxHeightMm} mm</div></div>
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Finished Cut Size</div><div className="font-bold text-base">{res.finishedWidthMm} × {res.finishedHeightMm} mm</div></div>
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Inner Safe Area</div><div className="font-bold text-base">{res.safeWidthMm} × {res.safeHeightMm} mm</div></div>
            </div>
          )}
          <button type="button" onClick={saveForPub} className="px-3.5 py-2 rounded-lg bg-blue-600 text-white font-semibold">Save Specs to Publication Plan</button>
          {savedMsg && <p className="text-emerald-600">{savedMsg}</p>}
        </div>
      </div>
    </ToolShell>
  );
};

// 930. PRINT RESOLUTION CHECKER
const PrintResolutionCheckerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [pxW, setPxW] = useState('2480');
  const [pxH, setPxH] = useState('3508');
  const [physW, setPhysW] = useState('210');
  const [physH, setPhysH] = useState('297');
  const [unit, setUnit] = useState<'mm' | 'in'>('mm');
  const [imgName, setImgName] = useState('');

  const handleImagePick = (file: File | undefined) => {
    if (!file) return;
    setImgName(file.name);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setPxW(String(img.naturalWidth));
      setPxH(String(img.naturalHeight));
      URL.revokeObjectURL(url);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  };

  const res = useMemo(() => calculateEffectivePpi(Number(pxW), Number(pxH), Number(physW), Number(physH), unit), [pxW, pxH, physW, physH, unit]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Inspects pixel dimensions against intended physical print dimensions. Increasing pixel numbers in an editor (upsampling) never restores missing optical detail.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold cursor-pointer">
              Inspect Local Image File
              <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImagePick(e.target.files?.[0])} />
            </label>
            {imgName && <span className="font-mono text-slate-500">Loaded: {imgName}</span>}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <label>Image Width (px)<input type="number" value={pxW} onChange={(e) => setPxW(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Image Height (px)<input type="number" value={pxH} onChange={(e) => setPxH(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Print Width<input type="number" step="0.1" value={physW} onChange={(e) => setPhysW(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Print Height<input type="number" step="0.1" value={physH} onChange={(e) => setPhysH(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Unit
              <select value={unit} onChange={(e) => setUnit(e.target.value as 'mm' | 'in')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="mm">Millimetres (mm)</option>
                <option value="in">Inches (in)</option>
              </select>
            </label>
          </div>
          {res.ok ? (
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex flex-wrap gap-4 font-mono">
                <span>Effective PPI: <strong>{res.effectivePpi} PPI</strong></span>
                <span>Horizontal: <strong>{res.ppiX} PPI</strong></span>
                <span>Vertical: <strong>{res.ppiY} PPI</strong></span>
                <span>Target Size: <strong>{res.widthInches}&quot; × {res.heightInches}&quot;</strong></span>
              </div>
              <div className="font-bold text-sm">{res.suitability}</div>
              <p className="text-slate-600 dark:text-slate-400">{res.guidance}</p>
              {res.aspectMismatchPct > 2 && <p className="text-amber-600 font-medium">Aspect ratio differs by {res.aspectMismatchPct.toFixed(1)}% — cropping or stretching may occur.</p>}
            </div>
          ) : (
            <p className="text-rose-600">{res.error}</p>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// 931. FONT PAIRING WORKSPACE
const SAFE_SYSTEM_FONTS = [
  {label: 'System Sans (UI Sans)', css: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'},
  {label: 'Georgia / Classic Serif', css: 'Georgia, Cambria, "Times New Roman", Times, serif'},
  {label: 'Editorial Palatino Serif', css: '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif'},
  {label: 'Clean Humanist Sans', css: '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'},
  {label: 'Trebuchet / Display Sans', css: '"Trebuchet MS", Verdana, sans-serif'},
  {label: 'Monospace Code', css: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'},
];

const FontPairingTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [headingFont, setHeadingFont] = useState(SAFE_SYSTEM_FONTS[1].css);
  const [bodyFont, setBodyFont] = useState(SAFE_SYSTEM_FONTS[0].css);
  const [accentFont, setAccentFont] = useState(SAFE_SYSTEM_FONTS[5].css);
  const [hSize, setHSize] = useState(30);
  const [bSize, setBSize] = useState(16);
  const [hWeight, setHWeight] = useState('700');
  const [lineHeight, setLineHeight] = useState('1.6');
  const [sampleHeading, setSampleHeading] = useState('Designing Clear Offline Publications');
  const [sampleBody, setSampleBody] = useState('Good typography guides the reader smoothly from headline to paragraph without visual noise. System fonts guarantee zero external font requests and full offline fidelity.');

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Uses native system and safe fallback font stacks so typography previews render reliably offline without third-party font tracking.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 md:grid-cols-6 gap-2">
          <label>Heading Font
            <select value={headingFont} onChange={(e) => setHeadingFont(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {SAFE_SYSTEM_FONTS.map((f) => <option key={f.label} value={f.css}>{f.label}</option>)}
            </select>
          </label>
          <label>Body Font
            <select value={bodyFont} onChange={(e) => setBodyFont(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {SAFE_SYSTEM_FONTS.map((f) => <option key={f.label} value={f.css}>{f.label}</option>)}
            </select>
          </label>
          <label>Accent / Mono
            <select value={accentFont} onChange={(e) => setAccentFont(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {SAFE_SYSTEM_FONTS.map((f) => <option key={f.label} value={f.css}>{f.label}</option>)}
            </select>
          </label>
          <label>Heading px<input type="number" min={16} max={72} value={hSize} onChange={(e) => setHSize(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Body px / Wt<div className="flex gap-1 mt-1"><input type="number" min={11} max={28} value={bSize} onChange={(e) => setBSize(Number(e.target.value))} className="w-1/2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><select value={hWeight} onChange={(e) => setHWeight(e.target.value)} className="w-1/2 h-9 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">{['400', '500', '600', '700', '800'].map((w) => <option key={w}>{w}</option>)}</select></div></label>
          <label>Line Height<input type="number" step="0.05" min={1} max={2.5} value={lineHeight} onChange={(e) => setLineHeight(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
          <div style={{fontFamily: accentFont}} className="text-[11px] uppercase tracking-wider text-blue-600">EDITION 2026 · SYSTEM FONT PREVIEW</div>
          <div style={{fontFamily: headingFont, fontSize: `${hSize}px`, fontWeight: Number(hWeight), lineHeight: 1.2}}>{sampleHeading}</div>
          <p style={{fontFamily: bodyFont, fontSize: `${bSize}px`, lineHeight: Number(lineHeight)}} className="text-slate-700 dark:text-slate-300 max-w-2xl">{sampleBody}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <input value={sampleHeading} onChange={(e) => setSampleHeading(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={sampleBody} onChange={(e) => setSampleBody(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// 932. TYPOGRAPHY SCALE GENERATOR
const TypographyScaleTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [basePx, setBasePx] = useState(16);
  const [ratio, setRatio] = useState(1.25);
  const [stepsAbove, setStepsAbove] = useState(5);
  const [copied, setCopied] = useState(false);

  const scale = useMemo(() => generateTypographyScale(basePx, ratio, stepsAbove, 2), [basePx, ratio, stepsAbove]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Base Font Size (px)<input type="number" min={10} max={32} value={basePx} onChange={(e) => setBasePx(Number(e.target.value))} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Scale Ratio
            <select value={String(ratio)} onChange={(e) => setRatio(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="1.125">1.125 — Major Second</option>
              <option value="1.2">1.200 — Minor Third</option>
              <option value="1.25">1.250 — Major Third</option>
              <option value="1.333">1.333 — Perfect Fourth</option>
              <option value="1.414">1.414 — Augmented Fourth</option>
              <option value="1.5">1.500 — Perfect Fifth</option>
              <option value="1.618">1.618 — Golden Ratio</option>
            </select>
          </label>
          <label>Heading Steps Above Base<input type="number" min={1} max={8} value={stepsAbove} onChange={(e) => setStepsAbove(Number(e.target.value))} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-100 dark:divide-slate-800">
            {scale.rows.map((r) => (
              <div key={r.token} className="py-2 flex items-baseline justify-between gap-3">
                <div className="truncate" style={{fontSize: `${Math.min(44, r.px)}px`, lineHeight: 1.2}}>{r.role}</div>
                <div className="font-mono text-slate-500 shrink-0">{r.px}px / {r.rem}rem</div>
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-semibold">CSS Custom Properties</span>
              <button type="button" onClick={() => { navigator.clipboard?.writeText(scale.css); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="px-3 py-1 rounded bg-blue-600 text-white font-semibold">{copied ? 'Copied' : 'Copy CSS'}</button>
            </div>
            <pre className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono overflow-x-auto">{scale.css}</pre>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// 933. LINE LENGTH OPTIMISER
const LineLengthOptimiserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [widthPx, setWidthPx] = useState(560);
  const [fontSizePx, setFontSizePx] = useState(16);
  const [charRatio, setCharRatio] = useState(0.5);
  const [text, setText] = useState(
    'Readable line measure is one of the highest-impact details in editorial design. When lines are too long, eyes lose their place returning to the left margin; when lines are too narrow, choppy breaks slow comprehension. Between 45 and 75 characters per line supports comfortable sustained reading across print and digital layouts.'
  );

  const stats = useMemo(() => estimateLineLength(widthPx, fontSizePx, charRatio), [widthPx, fontSizePx, charRatio]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Container Width: <strong className="font-mono">{widthPx}px</strong> ({stats.widthInches}&quot;)
            <input type="range" min={240} max={960} value={widthPx} onChange={(e) => setWidthPx(Number(e.target.value))} className="w-full mt-1" />
          </label>
          <label>Font Size: <strong className="font-mono">{fontSizePx}px</strong>
            <input type="range" min={12} max={28} value={fontSizePx} onChange={(e) => setFontSizePx(Number(e.target.value))} className="w-full mt-1" />
          </label>
          <label>Font Width Factor
            <select value={String(charRatio)} onChange={(e) => setCharRatio(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="0.46">Condensed / Narrow Serif (0.46em)</option>
              <option value="0.5">Standard Sans / Serif (0.50em)</option>
              <option value="0.56">Wide Geometric Sans (0.56em)</option>
              <option value="0.6">Monospace (0.60em)</option>
            </select>
          </label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap gap-4 font-mono">
            <span>Estimated Line Length: <strong>{stats.cpl} chars/line</strong></span>
            <span>Status: <strong>{stats.rating}</strong></span>
          </div>
          <p className="text-slate-600 dark:text-slate-400">{stats.guidance}</p>
          <div className="overflow-x-auto border-t border-slate-200 dark:border-slate-800 pt-4">
            <div style={{width: `${widthPx}px`, fontSize: `${fontSizePx}px`, lineHeight: 1.6}} className="p-4 rounded border border-dashed border-blue-400 bg-slate-50 dark:bg-slate-950">
              {text}
            </div>
          </div>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>
      </div>
    </ToolShell>
  );
};

// 934. DOCUMENT GRID GENERATOR
const DocumentGridTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [pageW, setPageW] = useState(210);
  const [pageH, setPageH] = useState(297);
  const [cols, setCols] = useState(6);
  const [gutter, setGutter] = useState(5);
  const [margin, setMargin] = useState(16);
  const [baseline, setBaseline] = useState(12);

  const spec = useMemo(
    () =>
      generateDocumentGridSpec({
        pageWidthMm: pageW,
        pageHeightMm: pageH,
        columns: cols,
        gutterMm: gutter,
        marginTopMm: margin,
        marginRightMm: margin,
        marginBottomMm: margin,
        marginLeftMm: margin,
        baselineStepPx: baseline,
      }),
    [pageW, pageH, cols, gutter, margin, baseline]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2">
          <label>Page W (mm)<input type="number" value={pageW} onChange={(e) => setPageW(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Page H (mm)<input type="number" value={pageH} onChange={(e) => setPageH(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Columns<input type="number" min={1} max={16} value={cols} onChange={(e) => setCols(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Gutter (mm)<input type="number" min={0} value={gutter} onChange={(e) => setGutter(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Margins (mm)<input type="number" min={0} value={margin} onChange={(e) => setMargin(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Baseline (px)<input type="number" min={4} value={baseline} onChange={(e) => setBaseline(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col items-center">
            <div className="self-start font-mono mb-2">Column Width: <strong>{spec.columnWidthMm} mm</strong> · Content Box: <strong>{spec.contentWidthMm} × {spec.contentHeightMm} mm</strong></div>
            <div
              className="border border-slate-400 bg-white relative"
              style={{
                width: '200px',
                height: `${Math.round((200 * pageH) / Math.max(1, pageW))}px`,
                padding: `${Math.round((margin / Math.max(1, pageW)) * 200)}px`,
                backgroundImage: `linear-gradient(to bottom, rgba(59,130,246,0.18) 1px, transparent 1px)`,
                backgroundSize: `100% ${Math.max(4, Math.round(baseline / 2))}px`,
              }}
            >
              <div className="w-full h-full grid" style={{gridTemplateColumns: `repeat(${spec.columns}, minmax(0, 1fr))`, gap: `${Math.max(1, Math.round((gutter / Math.max(1, pageW)) * 200))}px`}}>
                {Array.from({length: spec.columns}, (_, i) => (
                  <div key={i} className="bg-rose-500/15 border border-rose-400/40 h-full" />
                ))}
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-semibold">Grid CSS Output</span>
              <button type="button" onClick={() => downloadText(spec.css, 'document-grid.css', 'text/css')} className="px-3 py-1 rounded bg-blue-600 text-white font-semibold">Download CSS</button>
            </div>
            <pre className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono overflow-x-auto">{spec.css}</pre>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// 935. PRINT COLOUR SEPARATION PLANNER
const ColourSeparationTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [hex, setHex] = useState('#1D4ED8');
  const parsed = hexToRgb(hex) || {r: 29, g: 78, b: 216, hex: '#1D4ED8'};
  const cmyk = convertRgbToNaiveCmyk(parsed.r, parsed.g, parsed.b);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Uses standard mathematical device-independent RGB-to-CMYK formulas. Professional offset or digital printing ALWAYS requires the print shop’s specific ICC colour profile (such as ISO Coated v2 or GRACoL) for accurate ink reproduction.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center gap-4">
          <input type="color" value={parsed.hex} onChange={(e) => setHex(e.target.value)} className="w-12 h-10 rounded border border-slate-300" />
          <label>HEX Colour<input value={hex} onChange={(e) => setHex(e.target.value)} className="ml-2 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <div className="font-mono">RGB({parsed.r}, {parsed.g}, {parsed.b}) · CMYK({cmyk.c}%, {cmyk.m}%, {cmyk.y}%, {cmyk.k}%) · Total Ink: <strong>{cmyk.totalInkPct}%</strong></div>
          <button
            type="button"
            onClick={() => downloadText(JSON.stringify({hex: parsed.hex, rgb: parsed, naiveCmyk: cmyk, note: 'Naive mathematical CMYK; apply target press ICC profile before commercial press output.'}, null, 2), 'colour-separation-report.json', 'application/json')}
            className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold"
          >
            Export Report JSON
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            {name: 'Cyan (C)', pct: cmyk.c, color: '#06B6D4'},
            {name: 'Magenta (M)', pct: cmyk.m, color: '#EC4899'},
            {name: 'Yellow (Y)', pct: cmyk.y, color: '#EAB308'},
            {name: 'Key / Black (K)', pct: cmyk.k, color: '#0F172A'},
          ].map((ch) => (
            <div key={ch.name} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="h-12 rounded border border-slate-200 dark:border-slate-700" style={{backgroundColor: ch.color, opacity: Math.max(0.06, ch.pct / 100)}} />
              <div className="font-semibold">{ch.name}</div>
              <div className="font-mono text-base font-bold">{ch.pct}%</div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 936. BRAND GUIDELINE BUILDER
const BrandGuidelineTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [brandName, setBrandName] = useState('Northstar Press');
  const [logoNote, setLogoNote] = useState('Maintain 1x x-height clear space on all four sides. Do not stretch or recolour outside approved swatches.');
  const [primaryColours, setPrimaryColours] = useState('#0F172A (Deep Slate), #2563EB (Primary Cobalt)');
  const [secondaryColours, setSecondaryColours] = useState('#10B981 (Accent Emerald), #F8FAFC (Paper Surface)');
  const [typography, setTypography] = useState('Headings: Georgia Serif Bold · Body: System Sans 16px / 1.6 line-height');
  const [spacingRules, setSpacingRules] = useState('8px base spacing unit · 24px card padding · 18mm print page margins');
  const [usageExamples, setUsageExamples] = useState('Use Deep Slate on light stationery and white monochrome mark on dark headers.');

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `${brandName} — Brand Guidelines`,
      `Compiled offline on ${new Date().toLocaleDateString()}`,
      [
        {heading: '1. Brand Overview & Logo Usage', lines: [`Brand Name: ${brandName}`, logoNote]},
        {heading: '2. Primary & Secondary Colour Palettes', lines: [`Primary: ${primaryColours}`, `Secondary: ${secondaryColours}`]},
        {heading: '3. Typography Rules', lines: [typography]},
        {heading: '4. Spacing & Layout System', lines: [spacingRules]},
        {heading: '5. Approved Usage Examples', lines: [usageExamples]},
      ]
    );
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), `${brandName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-guidelines.pdf`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>Brand Name<input value={brandName} onChange={(e) => setBrandName(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Primary Colours<input value={primaryColours} onChange={(e) => setPrimaryColours(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Secondary Colours<input value={secondaryColours} onChange={(e) => setSecondaryColours(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Typography Spec<input value={typography} onChange={(e) => setTypography(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        <label className="block">Logo References &amp; Clear-Space Notes<textarea value={logoNote} onChange={(e) => setLogoNote(e.target.value)} rows={2} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="block">Spacing Rules<textarea value={spacingRules} onChange={(e) => setSpacingRules(e.target.value)} rows={2} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="block">Usage Examples<textarea value={usageExamples} onChange={(e) => setUsageExamples(e.target.value)} rows={2} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <button type="button" onClick={exportPdf} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Export Brand Guideline PDF</button>
      </div>
    </ToolShell>
  );
};

// 937. LOGO PRESENTATION SHEET MAKER
const LogoPresentationTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [brandLabel, setBrandLabel] = useState('Brand Mark Specimen');
  const [clearSpacePx, setClearSpacePx] = useState(24);
  const [logoUrl, setLogoUrl] = useState('');
  const [logoMime, setLogoMime] = useState('');
  const [logoBytes, setLogoBytes] = useState<Uint8Array | null>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (logoUrl) URL.revokeObjectURL(logoUrl);
    setLogoUrl(URL.createObjectURL(file));
    setLogoMime(file.type);
    setLogoBytes(new Uint8Array(await file.arrayBuffer()));
  };

  const exportSheetPdf = async () => {
    const bytes = await generateStructuredPdf(
      `Logo Presentation Sheet — ${brandLabel}`,
      `User-supplied artwork presented unaltered | Clear space guide: ${clearSpacePx}px`,
      [
        {heading: 'Specimen Metadata', lines: [`Title: ${brandLabel}`, `Source format: ${logoMime || 'Not uploaded yet'}`, `Clear-space requirement: ${clearSpacePx}px perimeter`]},
        {heading: 'Display Panels Included', lines: ['1. Light background specimen', '2. Dark background specimen', '3. Monochrome preview', '4. Size comparison (Small 32px / Medium 64px / Large 128px)']},
      ]
    );
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), 'logo-presentation-sheet.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Presents your uploaded logo graphics unaltered across contrast, monochrome, scale, and clear-space guides without inventing or distorting artwork.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center gap-3">
          <label className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold cursor-pointer">
            Upload Logo (PNG/JPG/SVG)
            <input type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
          <input value={brandLabel} onChange={(e) => setBrandLabel(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <label>Clear Space (px)<input type="number" min={4} max={64} value={clearSpacePx} onChange={(e) => setClearSpacePx(Number(e.target.value))} className="w-20 h-9 px-2 ml-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={exportSheetPdf} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold">Export Summary PDF</button>
          {logoBytes && <span className="font-mono text-slate-500">{Math.round(logoBytes.byteLength / 1024)} KB loaded</span>}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 bg-white text-slate-900 p-6 flex flex-col items-center justify-center min-h-[170px]">
            <div className="text-[11px] font-semibold mb-2 text-slate-500">Light Background + Clear Space Guide</div>
            <div style={{padding: `${clearSpacePx}px`}} className="border border-dashed border-blue-400">
              {logoUrl ? <img src={logoUrl} alt="Logo light preview" className="max-h-20 object-contain" /> : <span className="font-mono text-slate-400">[Upload logo image]</span>}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950 text-white p-6 flex flex-col items-center justify-center min-h-[170px]">
            <div className="text-[11px] font-semibold mb-2 text-slate-400">Dark Background Preview</div>
            {logoUrl ? <img src={logoUrl} alt="Logo dark preview" className="max-h-20 object-contain" /> : <span className="font-mono text-slate-500">[Upload logo image]</span>}
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-100 text-slate-900 p-6 flex flex-col items-center justify-center min-h-[150px]">
            <div className="text-[11px] font-semibold mb-2 text-slate-500">Monochrome Preview (Grayscale)</div>
            {logoUrl ? <img src={logoUrl} alt="Logo mono preview" className="max-h-20 object-contain grayscale contrast-125" /> : <span className="font-mono text-slate-400">[Upload logo image]</span>}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col items-center justify-center min-h-[150px]">
            <div className="text-[11px] font-semibold mb-3 text-slate-500">Size Comparison (24px / 48px / 80px)</div>
            {logoUrl ? (
              <div className="flex items-end gap-6">
                <img src={logoUrl} alt="24px" style={{height: '24px'}} className="object-contain" />
                <img src={logoUrl} alt="48px" style={{height: '48px'}} className="object-contain" />
                <img src={logoUrl} alt="80px" style={{height: '80px'}} className="object-contain" />
              </div>
            ) : (
              <span className="font-mono text-slate-400">[Upload logo image]</span>
            )}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// 938. COLOUR HARMONY PLANNER
const ColourHarmonyTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [baseHex, setBaseHex] = useState('#2563EB');
  const [scheme, setScheme] = useState<HarmonyScheme>('triadic');
  const swatches = useMemo(() => generateColourHarmony(baseHex, scheme), [baseHex, scheme]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center gap-3">
          <input type="color" value={hexToRgb(baseHex)?.hex || '#2563EB'} onChange={(e) => setBaseHex(e.target.value)} className="w-12 h-10 rounded" />
          <input value={baseHex} onChange={(e) => setBaseHex(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <select value={scheme} onChange={(e) => setScheme(e.target.value as HarmonyScheme)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="complementary">Complementary (+180°)</option>
            <option value="analogous">Analogous (±30°)</option>
            <option value="triadic">Triadic (+120° / +240°)</option>
            <option value="split-complementary">Split-Complementary (+150° / +210°)</option>
            <option value="monochromatic">Monochromatic</option>
          </select>
          <button type="button" onClick={() => downloadText(JSON.stringify(swatches, null, 2), `palette-${scheme}.json`, 'application/json')} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">Export Palette JSON</button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          {swatches.map((s) => (
            <div key={s.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="h-20" style={{backgroundColor: s.hex}} />
              <div className="p-3 space-y-1 font-mono">
                <div className="font-sans font-bold">{s.label}</div>
                <div>{s.hex}</div>
                <div className="text-[11px] text-slate-500">RGB({s.rgb.r},{s.rgb.g},{s.rgb.b}) · HSL({s.hsl.h},{s.hsl.s}%,{s.hsl.l}%)</div>
                <div className="text-[11px]">Contrast White: {s.contrastOnWhite}:1 · Black: {s.contrastOnBlack}:1</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch10DesignPartA(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b10-926': return <PageLayoutPlannerTool {...props} />;
    case 'b10-927': return <PrintMarginTool {...props} />;
    case 'b10-928': return <BookletImpositionTool {...props} />;
    case 'b10-929': return <BleedTrimTool {...props} />;
    case 'b10-930': return <PrintResolutionCheckerTool {...props} />;
    case 'b10-931': return <FontPairingTool {...props} />;
    case 'b10-932': return <TypographyScaleTool {...props} />;
    case 'b10-933': return <LineLengthOptimiserTool {...props} />;
    case 'b10-934': return <DocumentGridTool {...props} />;
    case 'b10-935': return <ColourSeparationTool {...props} />;
    case 'b10-936': return <BrandGuidelineTool {...props} />;
    case 'b10-937': return <LogoPresentationTool {...props} />;
    case 'b10-938': return <ColourHarmonyTool {...props} />;
    default: return null;
  }
}
