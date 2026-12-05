import React, {useEffect, useRef, useState} from 'react';
import JSZip from 'jszip';
import {FileDropZone} from '../../components/ui/FileDropZone';
import {ToolShell} from '../../components/ui/ToolShell';
import {downloadBlob, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {calcPrintDimensions} from './imageEngines';
import {loadImageFromFile} from './partA';

export const ImageFramingTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [srcUrl, setSrcUrl] = useState('');
  const [borderPx, setBorderPx] = useState(24);
  const [borderColor, setBorderColor] = useState('#ffffff');
  const [radiusPx, setRadiusPx] = useState(24);
  const [watermark, setWatermark] = useState('EVERYTHING');
  const [outUrl, setOutUrl] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => () => { if (srcUrl) URL.revokeObjectURL(srcUrl); }, [srcUrl]);

  useEffect(() => {
    if (!srcUrl || !canvasRef.current) return;
    const img = new Image();
    img.onload = () => {
      const c = canvasRef.current!;
      const w = img.naturalWidth + borderPx * 2;
      const h = img.naturalHeight + borderPx * 2;
      c.width = w; c.height = h;
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, w, h);
      if (borderPx > 0) {
        ctx.fillStyle = borderColor;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.save();
      const r = Math.min(radiusPx, img.naturalWidth / 2, img.naturalHeight / 2);
      ctx.beginPath();
      ctx.roundRect(borderPx, borderPx, img.naturalWidth, img.naturalHeight, r);
      ctx.clip();
      ctx.drawImage(img, borderPx, borderPx);
      ctx.restore();
      if (watermark.trim()) {
        ctx.font = `bold ${Math.max(16, Math.round(w / 24))}px sans-serif`;
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.textAlign = 'right';
        ctx.fillText(watermark, w - borderPx - 16, h - borderPx - 16);
      }
      setOutUrl(c.toDataURL('image/png'));
    };
    img.src = srcUrl;
  }, [srcUrl, borderPx, borderColor, radiusPx, watermark]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && setSrcUrl(URL.createObjectURL(e.target.files[0]))} className="text-xs" />
        {srcUrl && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div><label>Border ({borderPx}px)</label><input type="range" min={0} max={80} value={borderPx} onChange={(e) => setBorderPx(Number(e.target.value))} className="w-full" /></div>
              <div><label>Corner Radius ({radiusPx}px)</label><input type="range" min={0} max={120} value={radiusPx} onChange={(e) => setRadiusPx(Number(e.target.value))} className="w-full" /></div>
              <label className="flex items-center gap-2">Frame Color <input type="color" value={borderColor} onChange={(e) => setBorderColor(e.target.value)} /></label>
              <div><label>Watermark Text</label><input type="text" value={watermark} onChange={(e) => setWatermark(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
            </div>
            {outUrl && <img src={outUrl} alt="Framed" className="max-h-64 rounded border border-slate-200 dark:border-slate-800" />}
            <button type="button" onClick={() => canvasRef.current?.toBlob((b) => b && downloadBlob(b, 'framed.png'), 'image/png')} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">Download PNG</button>
          </>
        )}
        <canvas ref={canvasRef} className="hidden" />
      </div>
    </ToolShell>
  );
};

export const ImageExifTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [info, setInfo] = useState<{name: string; size: number; type: string; hasExif: boolean; hasGpsHint: boolean; strings: string[]} | null>(null);
  const [file, setFile] = useState<File | null>(null);

  const inspect = async (f: File | undefined) => {
    if (!f) return;
    setFile(f);
    const bytes = new Uint8Array(await f.slice(0, 65536).arrayBuffer());
    const ascii = Array.from(bytes, (b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : ' ')).join('');
    const hasExif = ascii.includes('Exif');
    const hasGpsHint = ascii.includes('GPS');
    const tokens = ascii.match(/[A-Za-z0-9:/._-]{4,}/g)?.slice(0, 24) || [];
    setInfo({name: f.name, size: f.size, type: f.type, hasExif, hasGpsHint, strings: tokens});
  };

  const stripExif = async () => {
    if (!file) return;
    const {img, url} = await loadImageFromFile(file);
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    c.getContext('2d')!.drawImage(img, 0, 0);
    URL.revokeObjectURL(url);
    c.toBlob((b) => b && downloadBlob(b, `clean-${file.name.replace(/\.[^.]+$/, '')}.png`), 'image/png');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Canvas re-encoding removes all embedded EXIF, XMP, IPTC, and GPS metadata blocks cleanly.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="image/*" onChange={(e) => inspect(e.target.files?.[0])} className="text-xs" />
        {info && (
          <div className="space-y-3 text-xs font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
              <div>File: <strong>{info.name}</strong> ({formatBytes(info.size)}, {info.type})</div>
              <div>EXIF Block Detected: <strong>{info.hasExif ? 'Yes' : 'No EXIF header found'}</strong> · GPS Tag Hint: <strong>{info.hasGpsHint ? 'Possible GPS metadata' : 'None detected'}</strong></div>
            </div>
            {info.strings.length > 0 && (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 break-words">
                Header ASCII snippets: {info.strings.join(' · ')}
              </div>
            )}
            <button type="button" onClick={stripExif} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-sans font-semibold">Strip All Metadata & Download Clean PNG</button>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export const ImageCompareTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [urlA, setUrlA] = useState('');
  const [urlB, setUrlB] = useState('');
  const [split, setSplit] = useState(50);

  useEffect(() => () => { if (urlA) URL.revokeObjectURL(urlA); }, [urlA]);
  useEffect(() => () => { if (urlB) URL.revokeObjectURL(urlB); }, [urlB]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div><label className="block mb-1 font-medium">Image A (Before)</label><input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && setUrlA(URL.createObjectURL(e.target.files[0]))} /></div>
          <div><label className="block mb-1 font-medium">Image B (After)</label><input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && setUrlB(URL.createObjectURL(e.target.files[0]))} /></div>
        </div>
        {urlA && urlB && (
          <>
            <div>
              <label className="text-xs">Split Position: {split}%</label>
              <input type="range" min={0} max={100} value={split} onChange={(e) => setSplit(Number(e.target.value))} className="w-full" />
            </div>
            <div className="relative w-full max-w-2xl h-72 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950">
              <img src={urlB} alt="After" className="absolute inset-0 w-full h-full object-contain pointer-events-none" />
              <div className="absolute inset-0 pointer-events-none" style={{clipPath: `inset(0 ${100 - split}% 0 0)`}}>
                <img src={urlA} alt="Before" className="w-full h-full object-contain" />
              </div>
              <div className="absolute top-0 bottom-0 w-0.5 bg-blue-600 pointer-events-none" style={{left: `${split}%`}} />
            </div>
          </>
        )}
      </div>
    </ToolShell>
  );
};

export const ImageCollageMemeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [topText, setTopText] = useState('');
  const [bottomText, setBottomText] = useState('');
  const [cols, setCols] = useState(2);
  const [showLabels, setShowLabels] = useState(false);

  const buildCollage = async () => {
    if (!files.length) return;
    const loaded = await Promise.all(files.map(loadImageFromFile));
    const cellW = 500, cellH = showLabels ? 436 : 400;
    const cCols = Math.min(cols, loaded.length);
    const cRows = Math.ceil(loaded.length / cCols);
    const c = document.createElement('canvas');
    c.width = cCols * cellW;
    c.height = cRows * cellH;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    loaded.forEach(({img, url}, idx) => {
      const col = idx % cCols;
      const row = Math.floor(idx / cCols);
      const imgH = showLabels ? cellH - 44 : cellH - 16;
      ctx.drawImage(img, col * cellW + 8, row * cellH + 8, cellW - 16, imgH);
      if (showLabels) {
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 18px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`#${idx + 1} ${files[idx].name.slice(0, 26)}`, col * cellW + cellW / 2, row * cellH + cellH - 12);
      }
      URL.revokeObjectURL(url);
    });
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 4;
    if (topText) { ctx.strokeText(topText, c.width / 2, 52); ctx.fillText(topText, c.width / 2, 52); }
    if (bottomText) { ctx.strokeText(bottomText, c.width / 2, c.height - 24); ctx.fillText(bottomText, c.width / 2, c.height - 24); }
    c.toBlob((b) => b && downloadBlob(b, showLabels ? 'contact-sheet.png' : 'collage.png'), 'image/png');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="image/*" multiple onChange={(e) => setFiles(Array.from(e.target.files || []))} className="text-xs" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div><label>Columns</label><input type="number" min={1} max={5} value={cols} onChange={(e) => setCols(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Top Caption</label><input type="text" value={topText} onChange={(e) => setTopText(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Bottom Caption</label><input type="text" value={bottomText} onChange={(e) => setBottomText(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        </div>
        <label className="inline-flex items-center gap-2 text-xs"><input type="checkbox" checked={showLabels} onChange={(e) => setShowLabels(e.target.checked)} /> Contact Sheet Mode (draw index & filename labels)</label>
        <div>
          <button type="button" disabled={!files.length} onClick={buildCollage} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold">
            Generate & Download PNG ({files.length} selected)
          </button>
        </div>
      </div>
    </ToolShell>
  );
};

export const ImageSplitStitchTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<'split' | 'stitch'>('split');
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState(2);
  const [cols, setCols] = useState(2);
  const [stitchFiles, setStitchFiles] = useState<File[]>([]);
  const [direction, setDirection] = useState<'horizontal' | 'vertical'>('horizontal');
  const [gapPx, setGapPx] = useState(0);

  const splitToZip = async () => {
    if (!file) return;
    const {img, url} = await loadImageFromFile(file);
    const zip = new JSZip();
    const tw = Math.floor(img.naturalWidth / cols);
    const th = Math.floor(img.naturalHeight / rows);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cv = document.createElement('canvas');
        cv.width = tw; cv.height = th;
        cv.getContext('2d')!.drawImage(img, c * tw, r * th, tw, th, 0, 0, tw, th);
        const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, 'image/png'));
        if (blob) zip.file(`tile_r${r + 1}_c${c + 1}.png`, blob);
      }
    }
    URL.revokeObjectURL(url);
    const out = await zip.generateAsync({type: 'blob'});
    downloadBlob(out, 'split-tiles.zip');
  };

  const stitchImages = async () => {
    if (stitchFiles.length < 2) return;
    const loaded = await Promise.all(stitchFiles.map(loadImageFromFile));
    const cv = document.createElement('canvas');
    if (direction === 'horizontal') {
      const h = Math.max(...loaded.map(({img}) => img.naturalHeight));
      const w = loaded.reduce((acc, {img}) => acc + img.naturalWidth, 0) + gapPx * (loaded.length - 1);
      cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      let x = 0;
      loaded.forEach(({img, url}) => {
        ctx.drawImage(img, x, 0);
        x += img.naturalWidth + gapPx;
        URL.revokeObjectURL(url);
      });
    } else {
      const w = Math.max(...loaded.map(({img}) => img.naturalWidth));
      const h = loaded.reduce((acc, {img}) => acc + img.naturalHeight, 0) + gapPx * (loaded.length - 1);
      cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      let y = 0;
      loaded.forEach(({img, url}) => {
        ctx.drawImage(img, 0, y);
        y += img.naturalHeight + gapPx;
        URL.revokeObjectURL(url);
      });
    }
    cv.toBlob((b) => b && downloadBlob(b, 'stitched.png'), 'image/png');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex gap-2 text-xs">
          <button type="button" onClick={() => setMode('split')} className={`px-3 py-1.5 rounded-lg font-medium ${mode === 'split' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Grid Splitter</button>
          <button type="button" onClick={() => setMode('stitch')} className={`px-3 py-1.5 rounded-lg font-medium ${mode === 'stitch' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Multi-Image Stitcher</button>
        </div>
        {mode === 'split' ? (
          <>
            <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} className="text-xs" />
            <div className="flex gap-3 text-xs">
              <div><label>Rows</label><input type="number" min={1} max={8} value={rows} onChange={(e) => setRows(Number(e.target.value))} className="w-20 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
              <div><label>Columns</label><input type="number" min={1} max={8} value={cols} onChange={(e) => setCols(Number(e.target.value))} className="w-20 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
            </div>
            <button type="button" disabled={!file} onClick={splitToZip} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold">Slice & Export ZIP</button>
          </>
        ) : (
          <>
            <input type="file" accept="image/*" multiple onChange={(e) => setStitchFiles(Array.from(e.target.files || []))} className="text-xs" />
            <div className="flex flex-wrap gap-3 text-xs">
              <select value={direction} onChange={(e) => setDirection(e.target.value as typeof direction)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="horizontal">Stitch Horizontal (Panorama/Strip)</option>
                <option value="vertical">Stitch Vertical (Stack/Scrollshot)</option>
              </select>
              <div><label>Gap (px)</label><input type="number" min={0} max={100} value={gapPx} onChange={(e) => setGapPx(Number(e.target.value))} className="w-20 h-9 px-2 ml-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
            </div>
            <button type="button" disabled={stitchFiles.length < 2} onClick={stitchImages} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold">Stitch {stitchFiles.length} Images → PNG</button>
          </>
        )}
      </div>
    </ToolShell>
  );
};

export const IconFaviconTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [wallPreset, setWallPreset] = useState<'1920x1080' | '1080x1920' | '2048x1536'>('1920x1080');
  const [fitMode, setFitMode] = useState<'cover' | 'contain'>('cover');

  const generateIcons = async () => {
    if (!file) return;
    const {img, url} = await loadImageFromFile(file);
    const zip = new JSZip();
    for (const size of [16, 32, 48, 128, 180, 192, 512]) {
      const cv = document.createElement('canvas');
      cv.width = size; cv.height = size;
      cv.getContext('2d')!.drawImage(img, 0, 0, size, size);
      const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, 'image/png'));
      if (blob) zip.file(`icon-${size}x${size}.png`, blob);
    }
    URL.revokeObjectURL(url);
    downloadBlob(await zip.generateAsync({type: 'blob'}), 'app-icons-bundle.zip');
  };

  const generateWallpaper = async () => {
    if (!file) return;
    const [tw, th] = wallPreset.split('x').map(Number);
    const {img, url} = await loadImageFromFile(file);
    const cv = document.createElement('canvas');
    cv.width = tw; cv.height = th;
    const ctx = cv.getContext('2d')!;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, tw, th);
    const scale = fitMode === 'cover'
      ? Math.max(tw / img.naturalWidth, th / img.naturalHeight)
      : Math.min(tw / img.naturalWidth, th / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, (tw - dw) / 2, (th - dh) / 2, dw, dh);
    URL.revokeObjectURL(url);
    cv.toBlob((b) => b && downloadBlob(b, `wallpaper-${wallPreset}.png`), 'image/png');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
        <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} className="text-xs" />
        <div className="space-y-2">
          <p className="text-xs text-slate-500">Generates 16, 32, 48, 128, 180 (Apple Touch), 192, and 512px PNGs in a single ZIP.</p>
          <button type="button" disabled={!file} onClick={generateIcons} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold">Build Icon Bundle ZIP</button>
        </div>
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs">
          <div className="font-semibold">Wallpaper Aspect Ratio Export</div>
          <div className="flex flex-wrap gap-2">
            <select value={wallPreset} onChange={(e) => setWallPreset(e.target.value as typeof wallPreset)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="1920x1080">Desktop 16:9 (1920×1080)</option>
              <option value="1080x1920">Mobile 9:16 (1080×1920)</option>
              <option value="2048x1536">Tablet 4:3 (2048×1536)</option>
            </select>
            <select value={fitMode} onChange={(e) => setFitMode(e.target.value as typeof fitMode)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="cover">Fill & Crop (Cover)</option>
              <option value="contain">Fit with Matte (Contain)</option>
            </select>
            <button type="button" disabled={!file} onClick={generateWallpaper} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-50 font-semibold">Export Wallpaper PNG</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export const PrintDpiTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [w, setW] = useState(4000);
  const [h, setH] = useState(3000);
  const [customDpi, setCustomDpi] = useState(300);

  const onFile = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    const {img, url} = await loadImageFromFile(f);
    setW(img.naturalWidth);
    setH(img.naturalHeight);
    URL.revokeObjectURL(url);
  };

  const activeCalc = calcPrintDimensions(w, h, customDpi);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Calculates physical print size in inches and centimetres from pixel dimensions and target PPI/DPI. This calculation tool does not modify or resample image pixels (use Image Resizer to alter pixel dimensions)."
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <FileDropZone accept="image/*" label="Drop image to inspect pixels, or enter pixel dimensions below" onFiles={onFile} />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div><label>Width (px)</label><input type="number" min={1} value={w} onChange={(e) => setW(Math.max(1, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Height (px)</label><input type="number" min={1} value={h} onChange={(e) => setH(Math.max(1, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Custom Target PPI/DPI</label><input type="number" min={1} max={2400} value={customDpi} onChange={(e) => setCustomDpi(Math.max(1, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        <div className="p-3.5 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 font-mono text-xs space-y-1">
          <div>At <strong>{activeCalc.dpi} PPI/DPI</strong>: <strong>{activeCalc.widthIn} × {activeCalc.heightIn} in</strong> ({activeCalc.widthCm} × {activeCalc.heightCm} cm)</div>
          <div className="text-slate-600 dark:text-slate-400">Aspect {activeCalc.aspectRatio} · {activeCalc.megapixels} MP · {activeCalc.qualityNote}</div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
          {[300, 150, 72, 600].map((dpi) => {
            const c = calcPrintDimensions(w, h, dpi);
            return (
              <button key={dpi} type="button" onClick={() => setCustomDpi(dpi)} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-left hover:border-blue-400">
                <div className="text-slate-500">{dpi} DPI ({dpi >= 300 ? 'Photo Crisp' : dpi === 150 ? 'Poster' : 'Screen'})</div>
                <div className="font-bold text-sm mt-0.5">{c.widthIn} × {c.heightIn} in</div>
                <div className="text-slate-500">{c.widthCm} × {c.heightCm} cm</div>
              </button>
            );
          })}
        </div>
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
            <span className="font-semibold">Standard Photo Print Sizes &amp; Resolution Warnings</span>
            {onOpenTool && (
              <button type="button" onClick={() => onOpenTool('b10-930-print-resolution-checker')} className="px-2.5 py-1 rounded border border-blue-400 text-blue-600 font-medium">
                Open Print Resolution Checker (#930)
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
            {[
              {label: '4×6"', pw: 6, ph: 4},
              {label: '5×7"', pw: 7, ph: 5},
              {label: '8×10"', pw: 10, ph: 8},
              {label: '11×14"', pw: 14, ph: 11},
              {label: '16×20"', pw: 20, ph: 16},
              {label: '20×30"', pw: 30, ph: 20},
              {label: '24×36"', pw: 36, ph: 24},
            ].map((sz) => {
              const longPx = Math.max(w, h);
              const shortPx = Math.min(w, h);
              const effPpi = Math.floor(Math.min(longPx / sz.pw, shortPx / sz.ph));
              const badge = effPpi >= 300 ? 'Sharp (300+ PPI)' : effPpi >= 150 ? 'Acceptable (150–299 PPI)' : 'Insufficient (<150 PPI)';
              const tone = effPpi >= 300
                ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300'
                : effPpi >= 150
                  ? 'border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/20 text-amber-700 dark:text-amber-300'
                  : 'border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300';
              return (
                <div key={sz.label} className={`p-2.5 rounded-lg border ${tone}`}>
                  <div className="font-bold">{sz.label} Print · {effPpi} PPI</div>
                  <div>{badge}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export const BatchImageTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [maxWidth, setMaxWidth] = useState(1280);
  const [format, setFormat] = useState<'image/webp' | 'image/jpeg' | 'image/png'>('image/webp');
  const [progress, setProgress] = useState('');
  const [pct, setPct] = useState(0);
  const [running, setRunning] = useState(false);
  const cancelRef = useRef(false);

  const runBatch = async () => {
    if (!files.length || running) return;
    cancelRef.current = false;
    setRunning(true);
    setPct(0);
    const zip = new JSZip();
    const ext = format === 'image/webp' ? 'webp' : format === 'image/jpeg' ? 'jpg' : 'png';
    let processed = 0;
    for (let i = 0; i < files.length; i++) {
      if (cancelRef.current) {
        setProgress(`Cancelled after ${processed} / ${files.length} images.`);
        setRunning(false);
        return;
      }
      setProgress(`Processing ${i + 1} / ${files.length}...`);
      const {img, url} = await loadImageFromFile(files[i]);
      const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.naturalWidth * scale);
      cv.height = Math.round(img.naturalHeight * scale);
      cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, format, 0.85));
      if (blob) zip.file(`${files[i].name.replace(/\.[^.]+$/, '')}.${ext}`, blob);
      processed++;
      setPct(Math.round((processed / files.length) * 100));
    }
    setProgress('Packaging ZIP...');
    downloadBlob(await zip.generateAsync({type: 'blob'}), 'batch-images.zip');
    setProgress(`Completed ${files.length} images.`);
    setRunning(false);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="image/*" multiple onChange={(e) => setFiles(Array.from(e.target.files || []))} className="text-xs" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div><label>Max Width (px)</label><input type="number" value={maxWidth} onChange={(e) => setMaxWidth(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Output Format (also strips EXIF)</label><select value={format} onChange={(e) => setFormat(e.target.value as typeof format)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="image/webp">WebP</option><option value="image/jpeg">JPEG</option><option value="image/png">PNG</option></select></div>
        </div>
        <div className="flex gap-2">
          <button type="button" disabled={!files.length || running} onClick={runBatch} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold">Process {files.length} Files & Download ZIP</button>
          {running && <button type="button" onClick={() => { cancelRef.current = true; }} className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold">Cancel</button>}
        </div>
        {progress && (
          <div className="space-y-1.5">
            <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-blue-600 transition-all" style={{width: `${pct}%`}} /></div>
            <p className="text-xs font-mono text-slate-500">{progress}</p>
          </div>
        )}
      </div>
    </ToolShell>
  );
};
