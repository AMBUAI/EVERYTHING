import React, {useEffect, useRef, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {downloadBlob, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';

export async function loadImageFromFile(file: File): Promise<{img: HTMLImageElement; url: string}> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error('Could not decode image file.'));
    img.src = url;
  });
  return {img, url};
}

export const ImageTransformTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [srcUrl, setSrcUrl] = useState('');
  const [dims, setDims] = useState({w: 0, h: 0});
  const [crop, setCrop] = useState({x: 0, y: 0, w: 0, h: 0});
  const [aspectPreset, setAspectPreset] = useState<'free' | '1:1' | '16:9' | '4:3' | '3:2'>('free');
  const [targetW, setTargetW] = useState(800);
  const [targetH, setTargetH] = useState(600);
  const [rotateDeg, setRotateDeg] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [outUrl, setOutUrl] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => () => { if (srcUrl) URL.revokeObjectURL(srcUrl); }, [srcUrl]);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const {img, url} = await loadImageFromFile(f);
    setSrcUrl(url);
    setDims({w: img.naturalWidth, h: img.naturalHeight});
    setCrop({x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight});
    setTargetW(img.naturalWidth);
    setTargetH(img.naturalHeight);
  };

  const applyAspectPreset = (preset: typeof aspectPreset) => {
    setAspectPreset(preset);
    if (!dims.w || !dims.h) return;
    if (preset === 'free') {
      setCrop({x: 0, y: 0, w: dims.w, h: dims.h});
      setTargetW(dims.w);
      setTargetH(dims.h);
      return;
    }
    const ratioMap: Record<string, number> = {'1:1': 1, '16:9': 16 / 9, '4:3': 4 / 3, '3:2': 3 / 2};
    const r = ratioMap[preset];
    let cw = dims.w;
    let ch = Math.round(cw / r);
    if (ch > dims.h) {
      ch = dims.h;
      cw = Math.round(ch * r);
    }
    const cx = Math.floor((dims.w - cw) / 2);
    const cy = Math.floor((dims.h - ch) / 2);
    setCrop({x: cx, y: cy, w: cw, h: ch});
    setTargetW(cw);
    setTargetH(ch);
  };

  useEffect(() => {
    if (!srcUrl || !canvasRef.current || !crop.w || !crop.h) return;
    const img = new Image();
    img.onload = () => {
      const c = canvasRef.current!;
      const rad = (rotateDeg * Math.PI) / 180;
      const swap = Math.abs(rotateDeg) % 180 === 90;
      const w = Math.max(1, targetW);
      const h = Math.max(1, targetH);
      const sx = Math.max(0, Math.min(img.naturalWidth - 1, crop.x));
      const sy = Math.max(0, Math.min(img.naturalHeight - 1, crop.y));
      const sw = Math.max(1, Math.min(img.naturalWidth - sx, crop.w));
      const sh = Math.max(1, Math.min(img.naturalHeight - sy, crop.h));
      c.width = swap ? h : w;
      c.height = swap ? w : h;
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.save();
      ctx.translate(c.width / 2, c.height / 2);
      ctx.rotate(rad);
      ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      ctx.drawImage(img, sx, sy, sw, sh, -w / 2, -h / 2, w, h);
      ctx.restore();
      setOutUrl(c.toDataURL('image/png'));
    };
    img.src = srcUrl;
  }, [srcUrl, crop, targetW, targetH, rotateDeg, flipH, flipV]);

  const exportImage = () => {
    canvasRef.current?.toBlob((b) => b && downloadBlob(b, 'transformed.png'), 'image/png');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="image/*" onChange={(e) => onFile(e.target.files?.[0])} className="text-xs" />
        {srcUrl && (
          <>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">Interactive Crop Region (Original: {dims.w} × {dims.h} px)</span>
                <div className="flex flex-wrap gap-1">
                  {(['free', '1:1', '16:9', '4:3', '3:2'] as const).map((p) => (
                    <button key={p} type="button" onClick={() => applyAspectPreset(p)} className={`px-2 py-1 rounded border text-[11px] ${aspectPreset === p ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>
                      {p === 'free' ? 'Full' : p}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div><label>Crop X</label><input type="number" min={0} max={Math.max(0, dims.w - 1)} value={crop.x} onChange={(e) => setCrop((c) => ({...c, x: Number(e.target.value)}))} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" /></div>
                <div><label>Crop Y</label><input type="number" min={0} max={Math.max(0, dims.h - 1)} value={crop.y} onChange={(e) => setCrop((c) => ({...c, y: Number(e.target.value)}))} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" /></div>
                <div><label>Crop W</label><input type="number" min={1} max={dims.w} value={crop.w} onChange={(e) => setCrop((c) => ({...c, w: Number(e.target.value)}))} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" /></div>
                <div><label>Crop H</label><input type="number" min={1} max={dims.h} value={crop.h} onChange={(e) => setCrop((c) => ({...c, h: Number(e.target.value)}))} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" /></div>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
              <div><label>Output Width px</label><input type="number" value={targetW} onChange={(e) => setTargetW(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
              <div><label>Output Height px</label><input type="number" value={targetH} onChange={(e) => setTargetH(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
              <div><label>Rotate ({rotateDeg}°)</label><input type="range" min={0} max={360} step={90} value={rotateDeg} onChange={(e) => setRotateDeg(Number(e.target.value))} className="w-full mt-2" /></div>
              <button type="button" onClick={() => setFlipH((v) => !v)} className={`h-9 mt-4 rounded border text-xs ${flipH ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border-slate-300 dark:border-slate-700'}`}>Flip H</button>
              <button type="button" onClick={() => setFlipV((v) => !v)} className={`h-9 mt-4 rounded border text-xs ${flipV ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border-slate-300 dark:border-slate-700'}`}>Flip V</button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><div className="text-xs font-medium mb-1">Original</div><img src={srcUrl} alt="Original" className="max-h-60 rounded border border-slate-200 dark:border-slate-800 object-contain" /></div>
              <div><div className="text-xs font-medium mb-1">Cropped & Transformed Output</div>{outUrl && <img src={outUrl} alt="Output" className="max-h-60 rounded border border-slate-200 dark:border-slate-800 object-contain" />}</div>
            </div>
            <button type="button" onClick={exportImage} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">Download PNG</button>
          </>
        )}
        <canvas ref={canvasRef} className="hidden" />
      </div>
    </ToolShell>
  );
};

export const ImageCompressConvertTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<'image/webp' | 'image/jpeg' | 'image/png'>('image/webp');
  const [quality, setQuality] = useState(0.8);
  const [targetKb, setTargetKb] = useState(150);
  const [targetStatus, setTargetStatus] = useState('');
  const [outBlob, setOutBlob] = useState<Blob | null>(null);

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    (async () => {
      const {img, url} = await loadImageFromFile(file);
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext('2d')!.drawImage(img, 0, 0);
      c.toBlob((blob) => {
        URL.revokeObjectURL(url);
        if (!cancelled) setOutBlob(blob);
      }, format, quality);
    })();
    return () => { cancelled = true; };
  }, [file, format, quality]);

  const compressToTargetKb = async () => {
    if (!file) return;
    const encFmt = format === 'image/png' ? 'image/webp' : format;
    if (format === 'image/png') setFormat('image/webp');
    setTargetStatus('Searching optimal quality...');
    const {img, url} = await loadImageFromFile(file);
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    c.getContext('2d')!.drawImage(img, 0, 0);
    URL.revokeObjectURL(url);

    let low = 0.05;
    let high = 0.98;
    let bestBlob: Blob | null = null;
    let bestQ = 0.05;
    for (let step = 0; step < 8; step++) {
      const mid = (low + high) / 2;
      const b = await new Promise<Blob | null>((res) => c.toBlob(res, encFmt, mid));
      if (!b) break;
      if (b.size <= targetKb * 1024) {
        bestBlob = b;
        bestQ = mid;
        low = mid;
      } else {
        high = mid;
      }
      if (!bestBlob) bestBlob = b;
    }
    if (bestBlob) {
      setQuality(Number(bestQ.toFixed(2)));
      setOutBlob(bestBlob);
      setTargetStatus(`Achieved ${formatBytes(bestBlob.size)} at quality ${Math.round(bestQ * 100)}%.`);
    }
  };

  const ext = format === 'image/webp' ? 'webp' : format === 'image/jpeg' ? 'jpg' : 'png';

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="image/*" onChange={(e) => { setFile(e.target.files?.[0] || null); setTargetStatus(''); }} className="text-xs" />
        {file && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <select value={format} onChange={(e) => setFormat(e.target.value as typeof format)} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="image/webp">WebP (smaller)</option>
                <option value="image/jpeg">JPEG</option>
                <option value="image/png">PNG (lossless)</option>
              </select>
              <div>
                <label>Quality ({Math.round(quality * 100)}%)</label>
                <input type="range" min={0.05} max={1} step={0.05} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="w-full" />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
              <span>Target File Size (KB):</span>
              <input type="number" min={10} max={5000} value={targetKb} onChange={(e) => setTargetKb(Number(e.target.value))} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="button" onClick={compressToTargetKb} className="px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium">Auto-Fit Target KB</button>
              {targetStatus && <span className="font-mono text-slate-500">{targetStatus}</span>}
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs flex flex-wrap justify-between gap-2">
              <span>Original: {formatBytes(file.size)}</span>
              <span>Output: <strong>{outBlob ? formatBytes(outBlob.size) : '...'}</strong></span>
              {outBlob && <span>Savings: {(((file.size - outBlob.size) / file.size) * 100).toFixed(1)}%</span>}
            </div>
            {outBlob && (
              <button type="button" onClick={() => downloadBlob(outBlob, `converted.${ext}`)} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">
                Download .{ext.toUpperCase()}
              </button>
            )}
          </>
        )}
      </div>
    </ToolShell>
  );
};

export const ImageBackgroundTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [srcUrl, setSrcUrl] = useState('');
  const [targetHex, setTargetHex] = useState('#ffffff');
  const [tolerance, setTolerance] = useState(40);
  const [replaceHex, setReplaceHex] = useState('transparent');
  const [outUrl, setOutUrl] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => () => { if (srcUrl) URL.revokeObjectURL(srcUrl); }, [srcUrl]);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const {url} = await loadImageFromFile(f);
    setSrcUrl(url);
  };

  useEffect(() => {
    if (!srcUrl || !canvasRef.current) return;
    const img = new Image();
    img.onload = () => {
      const c = canvasRef.current!;
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const imgData = ctx.getImageData(0, 0, c.width, c.height);
      const d = imgData.data;
      const tr = parseInt(targetHex.slice(1, 3), 16);
      const tg = parseInt(targetHex.slice(3, 5), 16);
      const tb = parseInt(targetHex.slice(5, 7), 16);
      const repRgb = replaceHex === 'transparent' ? null : [
        parseInt(replaceHex.slice(1, 3), 16),
        parseInt(replaceHex.slice(3, 5), 16),
        parseInt(replaceHex.slice(5, 7), 16),
      ];
      for (let i = 0; i < d.length; i += 4) {
        const dist = Math.hypot(d[i] - tr, d[i + 1] - tg, d[i + 2] - tb);
        if (dist <= tolerance) {
          if (repRgb) {
            d[i] = repRgb[0]; d[i + 1] = repRgb[1]; d[i + 2] = repRgb[2]; d[i + 3] = 255;
          } else {
            d[i + 3] = 0;
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);
      setOutUrl(c.toDataURL('image/png'));
    };
    img.src = srcUrl;
  }, [srcUrl, targetHex, tolerance, replaceHex]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Uses local Euclidean RGB chroma-tolerance matching. Works best on solid or near-uniform backgrounds (not AI portrait segmentation)."
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="image/*" onChange={(e) => onFile(e.target.files?.[0])} className="text-xs" />
        {srcUrl && (
          <>
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="flex items-center gap-2">Key Color <input type="color" value={targetHex} onChange={(e) => setTargetHex(e.target.value)} /></label>
              <label className="flex items-center gap-2">Tolerance ({tolerance}) <input type="range" min={5} max={150} value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} /></label>
              <select value={replaceHex} onChange={(e) => setReplaceHex(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="transparent">Transparent PNG</option>
                <option value="#ffffff">Solid White</option>
                <option value="#0f172a">Solid Slate</option>
                <option value="#2563eb">Solid Blue</option>
              </select>
            </div>
            {outUrl && <img src={outUrl} alt="Processed" className="max-h-64 rounded border border-slate-200 dark:border-slate-800 bg-[linear-gradient(45deg,#e2e8f0_25%,transparent_25%,transparent_75%,#e2e8f0_75%),linear-gradient(45deg,#e2e8f0_25%,transparent_25%,transparent_75%,#e2e8f0_75%)] bg-[length:16px_16px] bg-[position:0_0,8px_8px]" />}
            <button type="button" onClick={() => canvasRef.current?.toBlob((b) => b && downloadBlob(b, 'background-edited.png'), 'image/png')} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">Download Transparent PNG</button>
          </>
        )}
        <canvas ref={canvasRef} className="hidden" />
      </div>
    </ToolShell>
  );
};

export const ImageAdjustmentsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [srcUrl, setSrcUrl] = useState('');
  const [bright, setBright] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [sat, setSat] = useState(100);
  const [hue, setHue] = useState(0);
  const [gray, setGray] = useState(0);
  const [sepia, setSepia] = useState(0);
  const [invert, setInvert] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => () => { if (srcUrl) URL.revokeObjectURL(srcUrl); }, [srcUrl]);

  const filterStr = `brightness(${bright}%) contrast(${contrast}%) saturate(${sat}%) hue-rotate(${hue}deg) grayscale(${gray}%) sepia(${sepia}%) invert(${invert}%)`;

  const exportImg = async () => {
    if (!srcUrl || !canvasRef.current) return;
    const img = new Image();
    img.onload = () => {
      const c = canvasRef.current!;
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const ctx = c.getContext('2d')!;
      ctx.filter = filterStr;
      ctx.drawImage(img, 0, 0);
      c.toBlob((b) => b && downloadBlob(b, 'adjusted.png'), 'image/png');
    };
    img.src = srcUrl;
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} onReset={() => { setBright(100); setContrast(100); setSat(100); setHue(0); setGray(0); setSepia(0); setInvert(0); }}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && setSrcUrl(URL.createObjectURL(e.target.files[0]))} className="text-xs" />
        {srcUrl && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div><label>Brightness {bright}%</label><input type="range" min={20} max={200} value={bright} onChange={(e) => setBright(Number(e.target.value))} className="w-full" /></div>
              <div><label>Contrast {contrast}%</label><input type="range" min={20} max={200} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="w-full" /></div>
              <div><label>Saturation {sat}%</label><input type="range" min={0} max={200} value={sat} onChange={(e) => setSat(Number(e.target.value))} className="w-full" /></div>
              <div><label>Hue {hue}°</label><input type="range" min={0} max={360} value={hue} onChange={(e) => setHue(Number(e.target.value))} className="w-full" /></div>
              <button type="button" onClick={() => setGray((g) => (g ? 0 : 100))} className={`py-1.5 rounded border ${gray ? 'bg-slate-900 text-white' : 'border-slate-300 dark:border-slate-700'}`}>Grayscale</button>
              <button type="button" onClick={() => setSepia((s) => (s ? 0 : 100))} className={`py-1.5 rounded border ${sepia ? 'bg-slate-900 text-white' : 'border-slate-300 dark:border-slate-700'}`}>Sepia</button>
              <button type="button" onClick={() => setInvert((v) => (v ? 0 : 100))} className={`py-1.5 rounded border ${invert ? 'bg-slate-900 text-white' : 'border-slate-300 dark:border-slate-700'}`}>Invert</button>
            </div>
            <img src={srcUrl} alt="Filtered preview" style={{filter: filterStr}} className="max-h-64 rounded border border-slate-200 dark:border-slate-800" />
            <button type="button" onClick={exportImg} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">Export Filtered PNG</button>
          </>
        )}
        <canvas ref={canvasRef} className="hidden" />
      </div>
    </ToolShell>
  );
};

export const ImageEffectsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [srcUrl, setSrcUrl] = useState('');
  const [blur, setBlur] = useState(0);
  const [pixelSize, setPixelSize] = useState(1);
  const [vignette, setVignette] = useState(0);
  const [sharpen, setSharpen] = useState(0);
  const [denoise, setDenoise] = useState(false);
  const [outUrl, setOutUrl] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => () => { if (srcUrl) URL.revokeObjectURL(srcUrl); }, [srcUrl]);

  useEffect(() => {
    if (!srcUrl || !canvasRef.current) return;
    const img = new Image();
    img.onload = () => {
      const c = canvasRef.current!;
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const ctx = c.getContext('2d')!;
      ctx.filter = blur > 0 ? `blur(${blur}px)` : 'none';
      if (pixelSize > 1) {
        const sw = Math.max(1, Math.floor(c.width / pixelSize));
        const sh = Math.max(1, Math.floor(c.height / pixelSize));
        const tmp = document.createElement('canvas');
        tmp.width = sw; tmp.height = sh;
        tmp.getContext('2d')!.drawImage(img, 0, 0, sw, sh);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(tmp, 0, 0, sw, sh, 0, 0, c.width, c.height);
        ctx.imageSmoothingEnabled = true;
      } else {
        ctx.drawImage(img, 0, 0);
      }
      ctx.filter = 'none';

      // Optional 3x3 Box Denoise or 3x3 Sharpen convolution (capped reasonably for large images)
      if ((denoise || sharpen > 0) && c.width * c.height <= 4_000_000) {
        const imgData = ctx.getImageData(0, 0, c.width, c.height);
        const src = new Uint8ClampedArray(imgData.data);
        const dst = imgData.data;
        const w = c.width;
        const h = c.height;
        if (denoise) {
          for (let y = 1; y < h - 1; y++) {
            for (let x = 1; x < w - 1; x++) {
              const i = (y * w + x) * 4;
              for (let ch = 0; ch < 3; ch++) {
                let sum = 0;
                for (let ky = -1; ky <= 1; ky++) {
                  for (let kx = -1; kx <= 1; kx++) {
                    sum += src[((y + ky) * w + (x + kx)) * 4 + ch];
                  }
                }
                dst[i + ch] = sum / 9;
              }
            }
          }
          src.set(dst);
        }
        if (sharpen > 0) {
          const amt = sharpen / 100;
          for (let y = 1; y < h - 1; y++) {
            for (let x = 1; x < w - 1; x++) {
              const i = (y * w + x) * 4;
              for (let ch = 0; ch < 3; ch++) {
                const center = src[i + ch] * (1 + 4 * amt);
                const neighbors =
                  (src[((y - 1) * w + x) * 4 + ch] +
                    src[((y + 1) * w + x) * 4 + ch] +
                    src[(y * w + x - 1) * 4 + ch] +
                    src[(y * w + x + 1) * 4 + ch]) *
                  amt;
                dst[i + ch] = Math.max(0, Math.min(255, center - neighbors));
              }
            }
          }
        }
        ctx.putImageData(imgData, 0, 0);
      }

      if (vignette > 0) {
        const grad = ctx.createRadialGradient(c.width / 2, c.height / 2, c.width * 0.2, c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.7);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, `rgba(0,0,0,${vignette / 100})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, c.width, c.height);
      }
      setOutUrl(c.toDataURL('image/png'));
    };
    img.src = srcUrl;
  }, [srcUrl, blur, pixelSize, vignette, sharpen, denoise]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && setSrcUrl(URL.createObjectURL(e.target.files[0]))} className="text-xs" />
        {srcUrl && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs items-center">
              <div><label>Blur ({blur}px)</label><input type="range" min={0} max={20} value={blur} onChange={(e) => setBlur(Number(e.target.value))} className="w-full" /></div>
              <div><label>Pixelate / Mosaic ({pixelSize}px)</label><input type="range" min={1} max={32} value={pixelSize} onChange={(e) => setPixelSize(Number(e.target.value))} className="w-full" /></div>
              <div><label>Vignette ({vignette}%)</label><input type="range" min={0} max={90} value={vignette} onChange={(e) => setVignette(Number(e.target.value))} className="w-full" /></div>
              <div><label>3×3 Sharpen ({sharpen}%)</label><input type="range" min={0} max={100} value={sharpen} onChange={(e) => setSharpen(Number(e.target.value))} className="w-full" /></div>
              <label className="inline-flex items-center gap-2"><input type="checkbox" checked={denoise} onChange={(e) => setDenoise(e.target.checked)} /> 3×3 Box Denoise</label>
            </div>
            {outUrl && <img src={outUrl} alt="Effect output" className="max-h-64 rounded border border-slate-200 dark:border-slate-800" />}
            <button type="button" onClick={() => canvasRef.current?.toBlob((b) => b && downloadBlob(b, 'effects.png'), 'image/png')} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">Download PNG</button>
          </>
        )}
        <canvas ref={canvasRef} className="hidden" />
      </div>
    </ToolShell>
  );
};
