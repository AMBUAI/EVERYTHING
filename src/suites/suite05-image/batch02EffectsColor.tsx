import React, {useEffect, useRef, useState} from 'react';
import {FileDropZone} from '../../components/ui/FileDropZone';
import {ToolShell} from '../../components/ui/ToolShell';
import {sanitizeFilename, stripExtension} from '../../utils/fileValidation';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {applyInvertPreserveAlpha, applyLuminanceGrayscale, applySharpenRgba} from './imageEngines';
import {loadImageFromFile} from './partA';

// #137 Image Watermark Tool
export const ImageWatermarkB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [wmMode, setWmMode] = useState<'text' | 'image'>('text');
  const [text, setText] = useState('EVERYTHING');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [position, setPosition] = useState<'center' | 'tl' | 'tr' | 'bl' | 'br'>('br');
  const [opacity, setOpacity] = useState(55);
  const [sizePct, setSizePct] = useState(8);
  const [rotation, setRotation] = useState(0);
  const [color, setColor] = useState('#ffffff');
  const [fontFamily, setFontFamily] = useState('sans-serif');
  const [previewUrl, setPreviewUrl] = useState('');
  const cvRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!file || !cvRef.current) return;
    let active = true;
    (async () => {
      const base = await loadImageFromFile(file);
      const logo = wmMode === 'image' && logoFile ? await loadImageFromFile(logoFile) : null;
      if (!active) { URL.revokeObjectURL(base.url); if (logo) URL.revokeObjectURL(logo.url); return; }
      const c = cvRef.current!;
      c.width = base.img.naturalWidth; c.height = base.img.naturalHeight;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(base.img, 0, 0);
      const pad = Math.round(Math.min(c.width, c.height) * 0.04);
      const cx = position === 'center' ? c.width / 2 : position.endsWith('l') ? pad + c.width * 0.12 : c.width - pad - c.width * 0.12;
      const cy = position === 'center' ? c.height / 2 : position.startsWith('t') ? pad + c.height * 0.08 : c.height - pad - c.height * 0.08;

      ctx.save();
      ctx.globalAlpha = opacity / 100;
      ctx.translate(cx, cy);
      ctx.rotate((rotation * Math.PI) / 180);
      if (logo) {
        const w = (sizePct / 100) * c.width * 2.5;
        const h = (logo.img.naturalHeight / Math.max(1, logo.img.naturalWidth)) * w;
        ctx.drawImage(logo.img, -w / 2, -h / 2, w, h);
        URL.revokeObjectURL(logo.url);
      } else if (text.trim()) {
        const px = Math.max(14, Math.round((sizePct / 100) * c.width));
        ctx.font = `bold ${px}px ${fontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = color;
        ctx.fillText(text, 0, 0);
      }
      ctx.restore();
      URL.revokeObjectURL(base.url);
      setPreviewUrl(c.toDataURL('image/png'));
    })();
    return () => { active = false; };
  }, [file, wmMode, text, logoFile, position, opacity, sizePct, rotation, color, fontFamily]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="image/*" label="Drop image to watermark" onFiles={(f) => f[0] && setFile(f[0])} />
        <div className="flex gap-2">
          <button type="button" onClick={() => setWmMode('text')} className={`px-3 py-1.5 rounded ${wmMode === 'text' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Text Watermark</button>
          <button type="button" onClick={() => setWmMode('image')} className={`px-3 py-1.5 rounded ${wmMode === 'image' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Logo Image Watermark</button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {wmMode === 'text' ? (
            <>
              <div><label>Watermark Text</label><input type="text" value={text} onChange={(e) => setText(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
              <div>
                <label>Font Family</label>
                <select value={fontFamily} onChange={(e) => setFontFamily(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="sans-serif">Sans Serif</option>
                  <option value="serif">Serif</option>
                  <option value="monospace">Monospace</option>
                  <option value="Georgia, serif">Georgia</option>
                  <option value="'Courier New', monospace">Courier New</option>
                  <option value="system-ui, sans-serif">System UI</option>
                </select>
              </div>
              <div><label>Text Colour</label><input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="w-full h-9 mt-1" /></div>
            </>
          ) : (
            <div className="sm:col-span-2"><label className="block mb-1">Logo Image</label><input type="file" accept="image/*" onChange={(e) => setLogoFile(e.target.files?.[0] || null)} /></div>
          )}
          <div>
            <label>Position</label>
            <select value={position} onChange={(e) => setPosition(e.target.value as typeof position)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="center">Center</option><option value="tl">Top Left</option><option value="tr">Top Right</option><option value="bl">Bottom Left</option><option value="br">Bottom Right</option>
            </select>
          </div>
          <div><label>Opacity ({opacity}%)</label><input type="range" min={10} max={100} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="w-full mt-3" /></div>
          <div><label>Size ({sizePct}%)</label><input type="range" min={2} max={25} value={sizePct} onChange={(e) => setSizePct(Number(e.target.value))} className="w-full mt-3" /></div>
          <div><label>Rotation ({rotation}°)</label><input type="range" min={-90} max={90} value={rotation} onChange={(e) => setRotation(Number(e.target.value))} className="w-full mt-3" /></div>
        </div>
        {previewUrl && <img src={previewUrl} alt="Watermarked preview" className="max-h-64 rounded-lg border border-slate-200 dark:border-slate-800" />}
        <canvas ref={cvRef} className="hidden" />
        <button type="button" disabled={!file} onClick={() => cvRef.current?.toBlob((b) => b && file && downloadBlob(b, sanitizeFilename(`watermarked-${stripExtension(file.name)}.png`)), 'image/png')} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Download Watermarked PNG</button>
      </div>
    </ToolShell>
  );
};

// #138 Image Blur Tool & #155 Image Mosaic Tool
export const ImageRegionPrivacyTool: React.FC<ToolComponentProps & {kind: 'blur' | 'mosaic'}> = ({
  tool,
  onBack,
  onSelectSuite,
  kind,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [srcUrl, setSrcUrl] = useState('');
  const [dims, setDims] = useState({w: 0, h: 0});
  const [scope, setScope] = useState<'whole' | 'inside' | 'outside'>('inside');
  const [strength, setStrength] = useState(kind === 'blur' ? 12 : 16);
  const [region, setRegion] = useState({x: 0.25, y: 0.25, w: 0.5, h: 0.4});
  const cvRef = useRef<HTMLCanvasElement>(null);
  const outRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{sx: number; sy: number; active: boolean} | null>(null);

  useEffect(() => () => { if (srcUrl) URL.revokeObjectURL(srcUrl); }, [srcUrl]);

  const onFiles = async (files: File[]) => {
    const f = files[0];
    const {img, url} = await loadImageFromFile(f);
    setFile(f); setSrcUrl(url); setDims({w: img.naturalWidth, h: img.naturalHeight});
  };

  useEffect(() => {
    if (!srcUrl || !outRef.current || !cvRef.current || !dims.w) return;
    const img = new Image();
    img.onload = () => {
      const full = outRef.current!;
      full.width = dims.w; full.height = dims.h;
      const ctx = full.getContext('2d')!;
      ctx.clearRect(0, 0, dims.w, dims.h);

      const effectCanvas = document.createElement('canvas');
      effectCanvas.width = dims.w; effectCanvas.height = dims.h;
      const ectx = effectCanvas.getContext('2d')!;
      if (kind === 'blur') {
        ectx.filter = `blur(${strength}px)`;
        ectx.drawImage(img, 0, 0);
        ectx.filter = 'none';
      } else {
        const bs = Math.max(4, strength);
        const tw = Math.max(1, Math.floor(dims.w / bs));
        const th = Math.max(1, Math.floor(dims.h / bs));
        const tiny = document.createElement('canvas');
        tiny.width = tw; tiny.height = th;
        tiny.getContext('2d')!.drawImage(img, 0, 0, tw, th);
        ectx.imageSmoothingEnabled = false;
        ectx.drawImage(tiny, 0, 0, dims.w, dims.h);
      }

      const rx = region.x * dims.w, ry = region.y * dims.h, rw = region.w * dims.w, rh = region.h * dims.h;
      if (scope === 'whole') {
        ctx.drawImage(effectCanvas, 0, 0);
      } else if (scope === 'inside') {
        ctx.drawImage(img, 0, 0);
        ctx.save(); ctx.beginPath(); ctx.rect(rx, ry, rw, rh); ctx.clip();
        ctx.drawImage(effectCanvas, 0, 0);
        ctx.restore();
      } else {
        ctx.drawImage(effectCanvas, 0, 0);
        ctx.save(); ctx.beginPath(); ctx.rect(rx, ry, rw, rh); ctx.clip();
        ctx.drawImage(img, 0, 0);
        ctx.restore();
      }

      // Draw scaled preview canvas
      const pv = cvRef.current!;
      const scale = Math.min(1, 680 / dims.w);
      pv.width = Math.round(dims.w * scale);
      pv.height = Math.round(dims.h * scale);
      const pctx = pv.getContext('2d')!;
      pctx.drawImage(full, 0, 0, pv.width, pv.height);
      if (scope !== 'whole') {
        pctx.strokeStyle = '#38bdf8';
        pctx.lineWidth = 2;
        pctx.setLineDash([5, 4]);
        pctx.strokeRect(region.x * pv.width, region.y * pv.height, region.w * pv.width, region.h * pv.height);
      }
    };
    img.src = srcUrl;
  }, [srcUrl, dims, scope, strength, region, kind]);

  const toNorm = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))};
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="image/*" label={`Drop image and drag a rectangle to ${kind}`} onFiles={onFiles} />
        <div className="flex flex-wrap items-center gap-3">
          {([
            ['inside', 'Selected Region Only'],
            ['outside', 'Outside Region (Focus Subject)'],
            ['whole', 'Entire Image'],
          ] as const).map(([m, lbl]) => (
            <button key={m} type="button" onClick={() => setScope(m)} className={`px-3 py-1.5 rounded ${scope === m ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>{lbl}</button>
          ))}
          <div className="flex-1 min-w-44"><label>{kind === 'blur' ? `Blur Radius (${strength}px)` : `Mosaic Block (${strength}px)`}</label><input type="range" min={2} max={48} value={strength} onChange={(e) => setStrength(Number(e.target.value))} className="w-full" /></div>
        </div>
        {dims.w > 0 && (
          <div className="flex justify-center bg-slate-100 dark:bg-slate-950 rounded-lg p-3">
            <canvas
              ref={cvRef}
              onPointerDown={(e) => { if (scope === 'whole') return; const pt = toNorm(e); dragRef.current = {sx: pt.x, sy: pt.y, active: true}; }}
              onPointerMove={(e) => {
                if (!dragRef.current?.active) return;
                const pt = toNorm(e);
                setRegion({x: Math.min(dragRef.current.sx, pt.x), y: Math.min(dragRef.current.sy, pt.y), w: Math.max(0.02, Math.abs(pt.x - dragRef.current.sx)), h: Math.max(0.02, Math.abs(pt.y - dragRef.current.sy))});
              }}
              onPointerUp={() => { if (dragRef.current) dragRef.current.active = false; }}
              className="max-w-full cursor-crosshair touch-none rounded"
            />
          </div>
        )}
        <canvas ref={outRef} className="hidden" />
        <button type="button" disabled={!file} onClick={() => outRef.current?.toBlob((b) => b && file && downloadBlob(b, sanitizeFilename(`${kind}-${stripExtension(file.name)}.png`)), 'image/png')} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Download PNG</button>
      </div>
    </ToolShell>
  );
};

// #139 Image Sharpener, #140 Brightness/Contrast, #141 Saturation, #142 Filter Studio, #157 Negative, #159 Grayscale
export const ImagePixelEffectsB2Tool: React.FC<
  ToolComponentProps & {kind: 'sharpen' | 'tone' | 'saturation' | 'filters' | 'negative' | 'grayscale'}
> = ({tool, onBack, onSelectSuite, kind}) => {
  const [file, setFile] = useState<File | null>(null);
  const [srcUrl, setSrcUrl] = useState('');
  const [amount, setAmount] = useState(50);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [exposureEv, setExposureEv] = useState(0);
  const [showBefore, setShowBefore] = useState(false);
  const [saturation, setSaturation] = useState(125);
  const [vibrance, setVibrance] = useState(20);
  const [preset, setPreset] = useState<'grayscale' | 'sepia' | 'invert' | 'vintage' | 'warm' | 'cool' | 'contrast'>('sepia');
  const [previewUrl, setPreviewUrl] = useState('');
  const cvRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => () => { if (srcUrl) URL.revokeObjectURL(srcUrl); }, [srcUrl]);

  useEffect(() => {
    if (!srcUrl || !cvRef.current) return;
    const img = new Image();
    img.onload = () => {
      const c = cvRef.current!;
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0);
      const id = ctx.getImageData(0, 0, c.width, c.height);
      const d = id.data;

      if (kind === 'sharpen') {
        id.data.set(applySharpenRgba(d, c.width, c.height, amount));
      } else if (kind === 'negative') {
        id.data.set(applyInvertPreserveAlpha(d));
      } else if (kind === 'grayscale') {
        id.data.set(applyLuminanceGrayscale(d, amount));
      } else if (kind === 'tone') {
        const expFactor = Math.pow(2, exposureEv);
        const bFactor = brightness / 100;
        const cFactor = contrast / 100;
        for (let i = 0; i < d.length; i += 4) {
          for (let ch = 0; ch < 3; ch++) {
            const v = ((d[i + ch] * expFactor * bFactor - 128) * cFactor) + 128;
            d[i + ch] = Math.max(0, Math.min(255, Math.round(v)));
          }
        }
      } else if (kind === 'saturation') {
        const satF = saturation / 100;
        const vibF = vibrance / 100;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          const avg = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
          const curSat = (mx - mn) / 255;
          const eff = satF + vibF * (1 - curSat);
          d[i] = Math.max(0, Math.min(255, Math.round(avg + (r - avg) * eff)));
          d[i + 1] = Math.max(0, Math.min(255, Math.round(avg + (g - avg) * eff)));
          d[i + 2] = Math.max(0, Math.min(255, Math.round(avg + (b - avg) * eff)));
        }
      } else if (kind === 'filters') {
        const t = amount / 100;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          let tr = r, tg = g, tb = b;
          if (preset === 'grayscale') {
            const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            tr = tg = tb = y;
          } else if (preset === 'sepia') {
            tr = 0.393 * r + 0.769 * g + 0.189 * b;
            tg = 0.349 * r + 0.686 * g + 0.168 * b;
            tb = 0.272 * r + 0.534 * g + 0.131 * b;
          } else if (preset === 'invert') {
            tr = 255 - r; tg = 255 - g; tb = 255 - b;
          } else if (preset === 'vintage') {
            tr = r * 1.06 + 18; tg = g * 0.96 + 8; tb = b * 0.78 + 14;
          } else if (preset === 'warm') {
            tr = r + 24; tg = g + 8; tb = b - 16;
          } else if (preset === 'cool') {
            tr = r - 16; tg = g + 4; tb = b + 26;
          } else if (preset === 'contrast') {
            tr = (r - 128) * 1.4 + 128; tg = (g - 128) * 1.4 + 128; tb = (b - 128) * 1.4 + 128;
          }
          d[i] = Math.max(0, Math.min(255, Math.round(r + (tr - r) * t)));
          d[i + 1] = Math.max(0, Math.min(255, Math.round(g + (tg - g) * t)));
          d[i + 2] = Math.max(0, Math.min(255, Math.round(b + (tb - b) * t)));
        }
      }
      ctx.putImageData(id, 0, 0);
      setPreviewUrl(c.toDataURL('image/png'));
    };
    img.src = srcUrl;
  }, [srcUrl, kind, amount, brightness, contrast, exposureEv, saturation, vibrance, preset]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="image/*" label="Drop image to edit" onFiles={(f) => { if (f[0]) { setFile(f[0]); setSrcUrl(URL.createObjectURL(f[0])); } }} />
        {kind === 'sharpen' && <div><label>Sharpen Strength ({amount}%)</label><input type="range" min={0} max={100} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="w-full" /></div>}
        {kind === 'grayscale' && <div><label>Grayscale Intensity ({amount}%)</label><input type="range" min={0} max={100} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="w-full" /></div>}
        {kind === 'tone' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div><label>Exposure ({exposureEv >= 0 ? `+${exposureEv.toFixed(1)}` : exposureEv.toFixed(1)} EV)</label><input type="range" min={-2} max={2} step={0.1} value={exposureEv} onChange={(e) => setExposureEv(Number(e.target.value))} className="w-full" /></div>
              <div><label>Brightness ({brightness}%)</label><input type="range" min={30} max={200} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="w-full" /></div>
              <div><label>Contrast ({contrast}%)</label><input type="range" min={30} max={200} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="w-full" /></div>
            </div>
            {srcUrl && (
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => setShowBefore((b) => !b)} className="px-3 py-1.5 rounded bg-slate-100 dark:bg-slate-800 font-medium">
                  {showBefore ? 'Showing Original (Click for Adjusted)' : 'Hold / Toggle Original (Before / After)'}
                </button>
                <button type="button" onClick={() => { setExposureEv(0); setBrightness(100); setContrast(100); }} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-medium">
                  Reset Tone
                </button>
              </div>
            )}
          </div>
        )}
        {kind === 'saturation' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
            <div><label>Saturation ({saturation}%)</label><input type="range" min={0} max={250} value={saturation} onChange={(e) => setSaturation(Number(e.target.value))} className="w-full" /></div>
            <div><label>Vibrance ({vibrance}%)</label><input type="range" min={-50} max={100} value={vibrance} onChange={(e) => setVibrance(Number(e.target.value))} className="w-full" /></div>
            <button type="button" onClick={() => { setSaturation(0); setVibrance(0); }} className="h-9 rounded bg-slate-100 dark:bg-slate-800 font-medium">Desaturate (Grayscale)</button>
          </div>
        )}
        {kind === 'filters' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {(['sepia', 'grayscale', 'vintage', 'warm', 'cool', 'contrast', 'invert'] as const).map((p) => (
                <button key={p} type="button" onClick={() => setPreset(p)} className={`px-3 py-1.5 rounded capitalize ${preset === p ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>{p}</button>
              ))}
            </div>
            <div><label>Filter Intensity ({amount}%)</label><input type="range" min={0} max={100} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="w-full" /></div>
          </div>
        )}
        {kind === 'negative' && <p className="text-slate-500">Inverts Red, Green, and Blue pixel channels while strictly preserving your alpha transparency channel.</p>}
        {previewUrl && <img src={kind === 'tone' && showBefore && srcUrl ? srcUrl : previewUrl} alt={showBefore ? 'Original image' : 'Effect preview'} className="max-h-64 rounded-lg border border-slate-200 dark:border-slate-800 bg-[repeating-conic-gradient(#cbd5e1_0%_25%,transparent_0%_50%)] bg-[length:16px_16px]" />}
        <canvas ref={cvRef} className="hidden" />
        <button type="button" disabled={!file} onClick={() => cvRef.current?.toBlob((b) => b && file && downloadBlob(b, sanitizeFilename(`${kind}-${stripExtension(file.name)}.png`)), 'image/png')} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Download PNG</button>
      </div>
    </ToolShell>
  );
};

// #143 Image Background Colour Changer
export const ImageBgColourChangerB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [srcUrl, setSrcUrl] = useState('');
  const [sampleColor, setSampleColor] = useState('#ffffff');
  const [tolerance, setTolerance] = useState(40);
  const [transparentOut, setTransparentOut] = useState(false);
  const [replaceColor, setReplaceColor] = useState('#2563eb');
  const [previewUrl, setPreviewUrl] = useState('');
  const origCvRef = useRef<HTMLCanvasElement>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => () => { if (srcUrl) URL.revokeObjectURL(srcUrl); }, [srcUrl]);

  useEffect(() => {
    if (!srcUrl || !cvRef.current) return;
    const img = new Image();
    img.onload = () => {
      if (origCvRef.current) {
        origCvRef.current.width = img.naturalWidth;
        origCvRef.current.height = img.naturalHeight;
        origCvRef.current.getContext('2d')!.drawImage(img, 0, 0);
      }
      const c = cvRef.current!;
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const id = ctx.getImageData(0, 0, c.width, c.height);
      const sr = parseInt(sampleColor.slice(1, 3), 16);
      const sg = parseInt(sampleColor.slice(3, 5), 16);
      const sb = parseInt(sampleColor.slice(5, 7), 16);
      const rr = parseInt(replaceColor.slice(1, 3), 16);
      const rg = parseInt(replaceColor.slice(3, 5), 16);
      const rb = parseInt(replaceColor.slice(5, 7), 16);
      for (let i = 0; i < id.data.length; i += 4) {
        const dist = Math.hypot(id.data[i] - sr, id.data[i + 1] - sg, id.data[i + 2] - sb);
        if (dist <= tolerance) {
          if (transparentOut) {
            id.data[i + 3] = 0;
          } else {
            id.data[i] = rr;
            id.data[i + 1] = rg;
            id.data[i + 2] = rb;
            id.data[i + 3] = 255;
          }
        }
      }
      ctx.putImageData(id, 0, 0);
      setPreviewUrl(c.toDataURL('image/png'));
    };
    img.src = srcUrl;
  }, [srcUrl, sampleColor, tolerance, transparentOut, replaceColor]);

  const pickBgPixel = (e: React.MouseEvent<HTMLImageElement>) => {
    const oc = origCvRef.current;
    if (!oc) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(oc.width - 1, Math.floor(((e.clientX - r.left) / r.width) * oc.width)));
    const y = Math.max(0, Math.min(oc.height - 1, Math.floor(((e.clientY - r.top) / r.height) * oc.height)));
    const d = oc.getContext('2d')!.getImageData(x, y, 1, 1).data;
    const hex = `#${[d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    setSampleColor(hex);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Uses deterministic colour-distance keying (non-AI) ideal for solid, studio, or uniform backgrounds. Click anywhere on the preview image to sample the exact background pixel colour.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="image/*" label="Drop image with solid/uniform background" onFiles={(f) => { if (f[0]) { setFile(f[0]); setSrcUrl(URL.createObjectURL(f[0])); } }} />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-center">
          <div><label>Target Background Colour ({sampleColor})</label><input type="color" value={sampleColor} onChange={(e) => setSampleColor(e.target.value)} className="w-full h-9 mt-1" /></div>
          <div><label>Tolerance ({tolerance})</label><input type="range" min={5} max={140} value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} className="w-full mt-2" /></div>
          <label className="inline-flex items-center gap-2"><input type="checkbox" checked={transparentOut} onChange={(e) => setTransparentOut(e.target.checked)} /> Make Transparent</label>
          {!transparentOut && <div><label>New Background Colour</label><input type="color" value={replaceColor} onChange={(e) => setReplaceColor(e.target.value)} className="w-full h-9 mt-1" /></div>}
        </div>
        {previewUrl && (
          <div className="space-y-1">
            <p className="text-slate-500">Tip: Click directly on the background in the image below to sample its exact colour.</p>
            <img src={previewUrl} onClick={pickBgPixel} alt="Background swapped preview" className="max-h-64 cursor-crosshair rounded-lg border border-slate-200 dark:border-slate-800 bg-[repeating-conic-gradient(#cbd5e1_0%_25%,transparent_0%_50%)] bg-[length:16px_16px]" />
          </div>
        )}
        <canvas ref={origCvRef} className="hidden" />
        <canvas ref={cvRef} className="hidden" />
        <button type="button" disabled={!file} onClick={() => cvRef.current?.toBlob((b) => b && file && downloadBlob(b, sanitizeFilename(`bg-changed-${stripExtension(file.name)}.png`)), 'image/png')} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Download PNG</button>
      </div>
    </ToolShell>
  );
};

// #156 Image Pixelator
export const ImagePixelatorB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [srcUrl, setSrcUrl] = useState('');
  const [blockSize, setBlockSize] = useState(12);
  const [posterLevels, setPosterLevels] = useState(16);
  const [previewUrl, setPreviewUrl] = useState('');
  const cvRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => () => { if (srcUrl) URL.revokeObjectURL(srcUrl); }, [srcUrl]);

  useEffect(() => {
    if (!srcUrl || !cvRef.current) return;
    const img = new Image();
    img.onload = () => {
      const c = cvRef.current!;
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const tw = Math.max(1, Math.floor(c.width / blockSize));
      const th = Math.max(1, Math.floor(c.height / blockSize));
      const tiny = document.createElement('canvas');
      tiny.width = tw; tiny.height = th;
      const tctx = tiny.getContext('2d')!;
      tctx.drawImage(img, 0, 0, tw, th);
      if (posterLevels < 256) {
        const id = tctx.getImageData(0, 0, tw, th);
        const step = 255 / Math.max(1, posterLevels - 1);
        for (let i = 0; i < id.data.length; i += 4) {
          id.data[i] = Math.round(Math.round(id.data[i] / step) * step);
          id.data[i + 1] = Math.round(Math.round(id.data[i + 1] / step) * step);
          id.data[i + 2] = Math.round(Math.round(id.data[i + 2] / step) * step);
        }
        tctx.putImageData(id, 0, 0);
      }
      const ctx = c.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.drawImage(tiny, 0, 0, c.width, c.height);
      setPreviewUrl(c.toDataURL('image/png'));
    };
    img.src = srcUrl;
  }, [srcUrl, blockSize, posterLevels]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Applies an adjustable pixelation and colour quantization filter to existing photos (distinct from a manual sprite drawing editor).">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="image/*" label="Drop image to pixelate" onFiles={(f) => { if (f[0]) { setFile(f[0]); setSrcUrl(URL.createObjectURL(f[0])); } }} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label>Pixel Block Size ({blockSize}px)</label><input type="range" min={2} max={64} value={blockSize} onChange={(e) => setBlockSize(Number(e.target.value))} className="w-full mt-2" /></div>
          <div><label>Colour Levels per Channel ({posterLevels === 256 ? 'Full' : posterLevels})</label><select value={posterLevels} onChange={(e) => setPosterLevels(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value={256}>Full Colour (256)</option><option value={32}>Retro 32 levels</option><option value={16}>16-bit Look (16)</option><option value={6}>8-bit Look (6)</option></select></div>
        </div>
        {previewUrl && <img src={previewUrl} alt="Pixelated preview" className="max-h-64 rounded-lg border border-slate-200 dark:border-slate-800" />}
        <canvas ref={cvRef} className="hidden" />
        <button type="button" disabled={!file} onClick={() => cvRef.current?.toBlob((b) => b && file && downloadBlob(b, sanitizeFilename(`pixelated-${stripExtension(file.name)}.png`)), 'image/png')} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Download Pixelated PNG</button>
      </div>
    </ToolShell>
  );
};
