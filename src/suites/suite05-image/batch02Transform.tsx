import React, {useEffect, useRef, useState} from 'react';
import {FileDropZone} from '../../components/ui/FileDropZone';
import {ToolShell} from '../../components/ui/ToolShell';
import {sanitizeFilename, stripExtension, validateUploadedFile} from '../../utils/fileValidation';
import {downloadBlob, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {loadImageFromFile} from './partA';

function encodeCanvasToBmp24(canvas: HTMLCanvasElement): Blob {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d')!;
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const rowStride = Math.ceil((w * 3) / 4) * 4;
  const pixelSize = rowStride * h;
  const fileSize = 54 + pixelSize;
  const buf = new ArrayBuffer(fileSize);
  const dv = new DataView(buf);
  const bytes = new Uint8Array(buf);

  bytes[0] = 0x42; bytes[1] = 0x4d; // BM
  dv.setUint32(2, fileSize, true);
  dv.setUint32(10, 54, true);
  dv.setUint32(14, 40, true); // BITMAPINFOHEADER
  dv.setInt32(18, w, true);
  dv.setInt32(22, h, true);
  dv.setUint16(26, 1, true);
  dv.setUint16(28, 24, true);
  dv.setUint32(34, pixelSize, true);

  for (let y = 0; y < h; y++) {
    const srcRow = h - 1 - y;
    const rowOff = 54 + y * rowStride;
    for (let x = 0; x < w; x++) {
      const si = (srcRow * w + x) * 4;
      const di = rowOff + x * 3;
      bytes[di] = rgba[si + 2];
      bytes[di + 1] = rgba[si + 1];
      bytes[di + 2] = rgba[si];
    }
  }
  return new Blob([buf], {type: 'image/bmp'});
}

// #131 Image Format Converter
export const ImageFormatConverterB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [srcUrl, setSrcUrl] = useState('');
  const [target, setTarget] = useState<'image/png' | 'image/jpeg' | 'image/webp' | 'image/bmp'>('image/webp');
  const [quality, setQuality] = useState(0.9);
  const [matte, setMatte] = useState('#ffffff');
  const [status, setStatus] = useState('');

  useEffect(() => () => { if (srcUrl) URL.revokeObjectURL(srcUrl); }, [srcUrl]);

  const onFiles = async (files: File[]) => {
    const f = files[0];
    const chk = await validateUploadedFile(f, ['png', 'jpeg', 'webp', 'gif', 'bmp']);
    if (!chk.ok) { setStatus(chk.error); return; }
    const {img, url} = await loadImageFromFile(f);
    setFile(f);
    setSrcUrl(url);
    setStatus(`Loaded ${f.name} (${img.naturalWidth}×${img.naturalHeight}, ${formatBytes(f.size)})`);
  };

  const convert = async () => {
    if (!file) return;
    const {img, url} = await loadImageFromFile(file);
    const cv = document.createElement('canvas');
    cv.width = img.naturalWidth;
    cv.height = img.naturalHeight;
    const ctx = cv.getContext('2d')!;
    if (target === 'image/jpeg' || target === 'image/bmp') {
      ctx.fillStyle = matte;
      ctx.fillRect(0, 0, cv.width, cv.height);
    }
    ctx.drawImage(img, 0, 0);
    URL.revokeObjectURL(url);

    let blob: Blob | null = null;
    if (target === 'image/bmp') {
      blob = encodeCanvasToBmp24(cv);
    } else {
      blob = await new Promise<Blob | null>((res) => cv.toBlob(res, target, quality));
    }
    if (!blob) { setStatus('Browser failed to encode target image format.'); return; }
    const ext = target === 'image/png' ? 'png' : target === 'image/jpeg' ? 'jpg' : target === 'image/webp' ? 'webp' : 'bmp';
    downloadBlob(blob, sanitizeFilename(`${stripExtension(file.name)}.${ext}`));
    setStatus(`Converted to ${ext.toUpperCase()} (${formatBytes(blob.size)}).`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="image/*" label="Drop PNG, JPEG, WebP, GIF, or BMP image" onFiles={onFiles} />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label>Output Format</label>
            <select value={target} onChange={(e) => setTarget(e.target.value as typeof target)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="image/png">PNG (Lossless + Alpha)</option>
              <option value="image/jpeg">JPEG (Compact Photo)</option>
              <option value="image/webp">WebP (Modern Web + Alpha)</option>
              <option value="image/bmp">BMP (24-bit Uncompressed)</option>
            </select>
          </div>
          {(target === 'image/jpeg' || target === 'image/webp') && (
            <div><label>Quality ({Math.round(quality * 100)}%)</label><input type="range" min={0.1} max={1} step={0.05} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="w-full mt-3" /></div>
          )}
          {(target === 'image/jpeg' || target === 'image/bmp') && (
            <div><label>Transparency Matte Fill</label><input type="color" value={matte} onChange={(e) => setMatte(e.target.value)} className="w-full h-9 mt-1 rounded border border-slate-300 dark:border-slate-700" /></div>
          )}
        </div>
        {srcUrl && <img src={srcUrl} alt="Preview" className="max-h-56 rounded-lg border border-slate-200 dark:border-slate-800" />}
        <button type="button" disabled={!file} onClick={convert} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Convert & Download</button>
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #132 Image Compressor
export const ImageCompressorB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<'image/jpeg' | 'image/webp'>('image/webp');
  const [quality, setQuality] = useState(0.75);
  const [maxDim, setMaxDim] = useState(0);
  const [previewUrl, setPreviewUrl] = useState('');
  const [outBlob, setOutBlob] = useState<Blob | null>(null);
  const [status, setStatus] = useState('');

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const run = async (f: File, fmt: typeof format, q: number, cap: number) => {
    const {img, url} = await loadImageFromFile(f);
    let w = img.naturalWidth, h = img.naturalHeight;
    if (cap > 0 && Math.max(w, h) > cap) {
      const s = cap / Math.max(w, h);
      w = Math.max(1, Math.round(w * s));
      h = Math.max(1, Math.round(h * s));
    }
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d')!;
    if (fmt === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);
    URL.revokeObjectURL(url);
    const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, fmt, q));
    if (blob) {
      setOutBlob(blob);
      setPreviewUrl(URL.createObjectURL(blob));
      const pct = (((f.size - blob.size) / Math.max(1, f.size)) * 100).toFixed(1);
      setStatus(`${w}×${h} · ${formatBytes(f.size)} -> ${formatBytes(blob.size)} (${Number(pct) >= 0 ? `-${pct}%` : `+${Math.abs(Number(pct))}%`})`);
    }
  };

  useEffect(() => {
    if (file) run(file, format, quality, maxDim);
  }, [file, format, quality, maxDim]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone
          accept="image/*"
          label="Drop image to compress"
          onFiles={async (files) => {
            const f = files[0];
            const chk = await validateUploadedFile(f, ['png', 'jpeg', 'webp', 'gif', 'bmp']);
            if (!chk.ok) { setStatus(chk.error); return; }
            setFile(f);
          }}
        />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div><label>Codec</label><select value={format} onChange={(e) => setFormat(e.target.value as typeof format)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="image/webp">WebP</option><option value="image/jpeg">JPEG</option></select></div>
          <div><label>Quality ({Math.round(quality * 100)}%)</label><input type="range" min={0.1} max={0.95} step={0.05} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="w-full mt-3" /></div>
          <div><label>Max Dimension (0 = original)</label><input type="number" min={0} step={100} value={maxDim} onChange={(e) => setMaxDim(Math.max(0, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        {outBlob && file && outBlob.size >= file.size && (
          <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300">
            Notice: Output ({formatBytes(outBlob.size)}) is not smaller than input ({formatBytes(file.size)}). Lower quality or set a max dimension cap to reduce size further.
          </div>
        )}
        {previewUrl && <img src={previewUrl} alt="Compressed preview" className="max-h-56 rounded-lg border border-slate-200 dark:border-slate-800" />}
        {outBlob && file && (
          <button type="button" onClick={() => downloadBlob(outBlob, sanitizeFilename(`compressed-${stripExtension(file.name)}.${format === 'image/webp' ? 'webp' : 'jpg'}`))} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            Download Compressed ({formatBytes(outBlob.size)})
          </button>
        )}
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #133 Image Resizer
export const ImageResizerB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [orig, setOrig] = useState({w: 0, h: 0});
  const [w, setW] = useState(800);
  const [h, setH] = useState(600);
  const [lock, setLock] = useState(true);
  const [pct, setPct] = useState(100);
  const [srcUrl, setSrcUrl] = useState('');

  useEffect(() => () => { if (srcUrl) URL.revokeObjectURL(srcUrl); }, [srcUrl]);

  const onFiles = async (files: File[]) => {
    const f = files[0];
    const {img, url} = await loadImageFromFile(f);
    setFile(f); setSrcUrl(url);
    setOrig({w: img.naturalWidth, h: img.naturalHeight});
    setW(img.naturalWidth); setH(img.naturalHeight); setPct(100);
  };

  const setWidthLocked = (nw: number) => {
    const clean = Math.max(1, nw);
    setW(clean);
    if (lock && orig.w > 0) setH(Math.max(1, Math.round((clean * orig.h) / orig.w)));
  };

  const setHeightLocked = (nh: number) => {
    const clean = Math.max(1, nh);
    setH(clean);
    if (lock && orig.h > 0) setW(Math.max(1, Math.round((clean * orig.w) / orig.h)));
  };

  const applyPct = (p: number) => {
    setPct(p);
    if (orig.w > 0) {
      setW(Math.max(1, Math.round((orig.w * p) / 100)));
      setH(Math.max(1, Math.round((orig.h * p) / 100)));
    }
  };

  const downloadResized = async () => {
    if (!file) return;
    const {img, url} = await loadImageFromFile(file);
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    cv.getContext('2d')!.drawImage(img, 0, 0, w, h);
    URL.revokeObjectURL(url);
    cv.toBlob((b) => b && downloadBlob(b, sanitizeFilename(`${stripExtension(file.name)}-${w}x${h}.png`)), 'image/png');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="image/*" label="Drop image to resize" onFiles={onFiles} />
        {orig.w > 0 && (
          <>
            <div className="font-mono text-slate-500">Original: {orig.w} × {orig.h} px</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div><label>Width (px)</label><input type="number" min={1} max={12000} value={w} onChange={(e) => setWidthLocked(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
              <div><label>Height (px)</label><input type="number" min={1} max={12000} value={h} onChange={(e) => setHeightLocked(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
              <div><label>Scale ({pct}%)</label><input type="range" min={10} max={300} step={5} value={pct} onChange={(e) => applyPct(Number(e.target.value))} className="w-full mt-3" /></div>
              <label className="flex items-center gap-2 pt-5"><input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} /> Lock Aspect Ratio</label>
            </div>
            <div className="flex flex-wrap gap-2">
              {[['Full HD', 1920, 1080], ['HD 720p', 1280, 720], ['Square', 1080, 1080], ['Web Thumb', 640, 360]].map(([lbl, pw, ph]) => (
                <button key={String(lbl)} type="button" onClick={() => { setLock(false); setW(Number(pw)); setH(Number(ph)); }} className="px-2.5 py-1.5 rounded bg-slate-100 dark:bg-slate-800">{lbl} ({pw}×{ph})</button>
              ))}
            </div>
            <button type="button" onClick={downloadResized} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Resize to {w}×{h} & Download PNG</button>
          </>
        )}
      </div>
    </ToolShell>
  );
};

// #134 Image Crop Tool (Interactive Drag Selection)
export const ImageCropB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [srcUrl, setSrcUrl] = useState('');
  const [orig, setOrig] = useState({w: 0, h: 0});
  const [crop, setCrop] = useState({x: 0, y: 0, w: 0, h: 0});
  const [aspect, setAspect] = useState<'free' | '1:1' | '4:3' | '16:9' | '3:2' | '9:16'>('free');
  const cvRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{sx: number; sy: number; active: boolean} | null>(null);

  useEffect(() => () => { if (srcUrl) URL.revokeObjectURL(srcUrl); }, [srcUrl]);

  const onFiles = async (files: File[]) => {
    const f = files[0];
    const {img, url} = await loadImageFromFile(f);
    setFile(f); setSrcUrl(url);
    setOrig({w: img.naturalWidth, h: img.naturalHeight});
    setCrop({x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight});
  };

  useEffect(() => {
    if (!srcUrl || !cvRef.current || !orig.w) return;
    const img = new Image();
    img.onload = () => {
      const c = cvRef.current!;
      const scale = Math.min(1, 680 / img.naturalWidth);
      c.width = Math.round(img.naturalWidth * scale);
      c.height = Math.round(img.naturalHeight * scale);
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(0, 0, c.width, c.height);
      const rx = crop.x * scale, ry = crop.y * scale, rw = crop.w * scale, rh = crop.h * scale;
      ctx.save();
      ctx.beginPath(); ctx.rect(rx, ry, rw, rh); ctx.clip();
      ctx.drawImage(img, 0, 0, c.width, c.height);
      ctx.restore();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(rx, ry, rw, rh);
    };
    img.src = srcUrl;
  }, [srcUrl, crop, orig.w]);

  const toImgCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(orig.w, Math.round(((e.clientX - r.left) / r.width) * orig.w))),
      y: Math.max(0, Math.min(orig.h, Math.round(((e.clientY - r.top) / r.height) * orig.h))),
    };
  };

  const applyDrag = (sx: number, sy: number, ex: number, ey: number) => {
    let w = Math.max(10, Math.abs(ex - sx));
    let h = Math.max(10, Math.abs(ey - sy));
    const ratios: Record<string, number> = {'1:1': 1, '4:3': 4 / 3, '16:9': 16 / 9, '3:2': 3 / 2, '9:16': 9 / 16};
    if (aspect !== 'free') h = Math.max(10, Math.round(w / ratios[aspect]));
    const x = ex >= sx ? sx : Math.max(0, sx - w);
    const y = ey >= sy ? sy : Math.max(0, sy - h);
    setCrop({x, y, w: Math.min(w, orig.w - x), h: Math.min(h, orig.h - y)});
  };

  const exportCropped = async () => {
    if (!file || crop.w < 1 || crop.h < 1) return;
    const {img, url} = await loadImageFromFile(file);
    const cv = document.createElement('canvas');
    cv.width = crop.w; cv.height = crop.h;
    cv.getContext('2d')!.drawImage(img, crop.x, crop.y, crop.w, crop.h, 0, 0, crop.w, crop.h);
    URL.revokeObjectURL(url);
    cv.toBlob((b) => b && downloadBlob(b, sanitizeFilename(`cropped-${stripExtension(file.name)}.png`)), 'image/png');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="image/*" label="Drop image and drag on canvas to select crop box" onFiles={onFiles} />
        {orig.w > 0 && (
          <>
            <div className="flex flex-wrap gap-2 items-center">
              {(['free', '1:1', '4:3', '16:9', '3:2', '9:16'] as const).map((r) => (
                <button key={r} type="button" onClick={() => setAspect(r)} className={`px-2.5 py-1 rounded ${aspect === r ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>{r}</button>
              ))}
              <span className="font-mono ml-auto">{crop.w} × {crop.h} px</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <label>X (px)
                <input
                  type="number"
                  min={0}
                  max={Math.max(0, orig.w - 1)}
                  value={crop.x}
                  onChange={(e) => {
                    const nx = Math.max(0, Math.min(orig.w - 1, Math.round(Number(e.target.value) || 0)));
                    setCrop((prev) => ({...prev, x: nx, w: Math.max(1, Math.min(prev.w, orig.w - nx))}));
                  }}
                  className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </label>
              <label>Y (px)
                <input
                  type="number"
                  min={0}
                  max={Math.max(0, orig.h - 1)}
                  value={crop.y}
                  onChange={(e) => {
                    const ny = Math.max(0, Math.min(orig.h - 1, Math.round(Number(e.target.value) || 0)));
                    setCrop((prev) => ({...prev, y: ny, h: Math.max(1, Math.min(prev.h, orig.h - ny))}));
                  }}
                  className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </label>
              <label>Width (px)
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, orig.w - crop.x)}
                  value={crop.w}
                  onChange={(e) => {
                    const nw = Math.max(1, Math.min(orig.w - crop.x, Math.round(Number(e.target.value) || 1)));
                    setCrop((prev) => ({...prev, w: nw}));
                  }}
                  className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </label>
              <label>Height (px)
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, orig.h - crop.y)}
                  value={crop.h}
                  onChange={(e) => {
                    const nh = Math.max(1, Math.min(orig.h - crop.y, Math.round(Number(e.target.value) || 1)));
                    setCrop((prev) => ({...prev, h: nh}));
                  }}
                  className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </label>
            </div>
            <div className="flex justify-center bg-slate-100 dark:bg-slate-950 rounded-lg p-3">
              <canvas
                ref={cvRef}
                onPointerDown={(e) => { const pt = toImgCoords(e); dragRef.current = {sx: pt.x, sy: pt.y, active: true}; }}
                onPointerMove={(e) => { if (!dragRef.current?.active) return; const pt = toImgCoords(e); applyDrag(dragRef.current.sx, dragRef.current.sy, pt.x, pt.y); }}
                onPointerUp={() => { if (dragRef.current) dragRef.current.active = false; }}
                className="max-w-full cursor-crosshair touch-none rounded"
              />
            </div>
            <button type="button" onClick={exportCropped} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Crop & Download PNG</button>
          </>
        )}
      </div>
    </ToolShell>
  );
};

// #135 Image Rotator & #136 Image Flipper
export const ImageRotateFlipB2Tool: React.FC<ToolComponentProps & {mode: 'rotate' | 'flip'}> = ({
  tool,
  onBack,
  onSelectSuite,
  mode,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [srcUrl, setSrcUrl] = useState('');
  const [angle, setAngle] = useState(90);
  const [transparentFill, setTransparentFill] = useState(true);
  const [fillColor, setFillColor] = useState('#ffffff');
  const [flipH, setFlipH] = useState(true);
  const [flipV, setFlipV] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const outRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => () => { if (srcUrl) URL.revokeObjectURL(srcUrl); }, [srcUrl]);

  useEffect(() => {
    if (!srcUrl || !outRef.current) return;
    const img = new Image();
    img.onload = () => {
      const c = outRef.current!;
      const rad = mode === 'rotate' ? (angle * Math.PI) / 180 : 0;
      const cos = Math.abs(Math.cos(rad));
      const sin = Math.abs(Math.sin(rad));
      c.width = mode === 'rotate' ? Math.max(1, Math.round(img.naturalWidth * cos + img.naturalHeight * sin)) : img.naturalWidth;
      c.height = mode === 'rotate' ? Math.max(1, Math.round(img.naturalWidth * sin + img.naturalHeight * cos)) : img.naturalHeight;
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, c.width, c.height);
      if (mode === 'rotate' && !transparentFill) {
        ctx.fillStyle = fillColor;
        ctx.fillRect(0, 0, c.width, c.height);
      }
      ctx.save();
      ctx.translate(c.width / 2, c.height / 2);
      if (mode === 'rotate') ctx.rotate(rad);
      if (mode === 'flip') ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      ctx.restore();
      setPreviewUrl(c.toDataURL('image/png'));
    };
    img.src = srcUrl;
  }, [srcUrl, angle, transparentFill, fillColor, flipH, flipV, mode]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="image/*" label="Drop image" onFiles={(files) => { if (files[0]) { setFile(files[0]); setSrcUrl(URL.createObjectURL(files[0])); } }} />
        {mode === 'rotate' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {[-90, 90, 180, 270, 0].map((d) => (
                <button key={d} type="button" onClick={() => setAngle(d)} className={`px-3 py-1.5 rounded ${angle === d ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>{d}°</button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><label>Custom Angle ({angle}°)</label><input type="range" min={-180} max={180} value={angle} onChange={(e) => setAngle(Number(e.target.value))} className="w-full" /></div>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={transparentFill} onChange={(e) => setTransparentFill(e.target.checked)} /> Transparent Corner Fill</label>
                {!transparentFill && <input type="color" value={fillColor} onChange={(e) => setFillColor(e.target.value)} />}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-4">
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={flipH} onChange={(e) => setFlipH(e.target.checked)} /> Mirror Horizontal (Left ↔ Right)</label>
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={flipV} onChange={(e) => setFlipV(e.target.checked)} /> Flip Vertical (Top ↕ Bottom)</label>
          </div>
        )}
        {previewUrl && <img src={previewUrl} alt="Preview" className="max-h-60 rounded-lg border border-slate-200 dark:border-slate-800" />}
        <canvas ref={outRef} className="hidden" />
        <button type="button" disabled={!file} onClick={() => outRef.current?.toBlob((b) => b && file && downloadBlob(b, sanitizeFilename(`${mode}-${stripExtension(file.name)}.png`)), 'image/png')} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">
          Download PNG
        </button>
      </div>
    </ToolShell>
  );
};

// #144 Image Transparency Editor
export const ImageTransparencyB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [srcUrl, setSrcUrl] = useState('');
  const [opacityPct, setOpacityPct] = useState(80);
  const [keyEnabled, setKeyEnabled] = useState(false);
  const [keyColor, setKeyColor] = useState('#ffffff');
  const [tolerance, setTolerance] = useState(32);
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
      ctx.globalAlpha = opacityPct / 100;
      ctx.drawImage(img, 0, 0);
      ctx.globalAlpha = 1;
      if (keyEnabled) {
        const im = ctx.getImageData(0, 0, c.width, c.height);
        const kr = parseInt(keyColor.slice(1, 3), 16);
        const kg = parseInt(keyColor.slice(3, 5), 16);
        const kb = parseInt(keyColor.slice(5, 7), 16);
        for (let i = 0; i < im.data.length; i += 4) {
          const dist = Math.hypot(im.data[i] - kr, im.data[i + 1] - kg, im.data[i + 2] - kb);
          if (dist <= tolerance) im.data[i + 3] = 0;
        }
        ctx.putImageData(im, 0, 0);
      }
      setPreviewUrl(c.toDataURL('image/png'));
    };
    img.src = srcUrl;
  }, [srcUrl, opacityPct, keyEnabled, keyColor, tolerance]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="image/*" label="Drop image to adjust alpha opacity or key colour transparency" onFiles={(files) => { if (files[0]) { setFile(files[0]); setSrcUrl(URL.createObjectURL(files[0])); } }} />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div><label>Global Opacity ({opacityPct}%)</label><input type="range" min={5} max={100} value={opacityPct} onChange={(e) => setOpacityPct(Number(e.target.value))} className="w-full mt-2" /></div>
          <label className="flex items-center gap-2"><input type="checkbox" checked={keyEnabled} onChange={(e) => setKeyEnabled(e.target.checked)} /> Knock out solid colour</label>
          {keyEnabled && (
            <div className="flex items-center gap-2">
              <input type="color" value={keyColor} onChange={(e) => setKeyColor(e.target.value)} />
              <div className="flex-1"><label>Tolerance ({tolerance})</label><input type="range" min={5} max={120} value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} className="w-full" /></div>
            </div>
          )}
        </div>
        {previewUrl && <img src={previewUrl} alt="Transparent Preview" className="max-h-60 rounded-lg border border-slate-200 dark:border-slate-800 bg-[repeating-conic-gradient(#cbd5e1_0%_25%,transparent_0%_50%)] bg-[length:16px_16px]" />}
        <canvas ref={cvRef} className="hidden" />
        <div className="flex gap-2">
          <button type="button" disabled={!file} onClick={() => cvRef.current?.toBlob((b) => b && file && downloadBlob(b, sanitizeFilename(`alpha-${stripExtension(file.name)}.png`)), 'image/png')} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Export Transparent PNG</button>
          <button type="button" disabled={!file} onClick={() => cvRef.current?.toBlob((b) => b && file && downloadBlob(b, sanitizeFilename(`alpha-${stripExtension(file.name)}.webp`)), 'image/webp', 0.92)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-50 font-semibold">Export Transparent WebP</button>
        </div>
      </div>
    </ToolShell>
  );
};

// #152 Image Border & Frame Maker
export const ImageBorderFrameB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [srcUrl, setSrcUrl] = useState('');
  const [outerPx, setOuterPx] = useState(28);
  const [innerMatPx, setInnerMatPx] = useState(10);
  const [outerColor, setOuterColor] = useState('#0f172a');
  const [innerColor, setInnerColor] = useState('#f8fafc');
  const [radiusPx, setRadiusPx] = useState(20);
  const [previewUrl, setPreviewUrl] = useState('');
  const cvRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => () => { if (srcUrl) URL.revokeObjectURL(srcUrl); }, [srcUrl]);

  useEffect(() => {
    if (!srcUrl || !cvRef.current) return;
    const img = new Image();
    img.onload = () => {
      const c = cvRef.current!;
      const pad = outerPx + innerMatPx;
      c.width = img.naturalWidth + pad * 2;
      c.height = img.naturalHeight + pad * 2;
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, c.width, c.height);
      if (outerPx > 0) {
        ctx.fillStyle = outerColor;
        ctx.fillRect(0, 0, c.width, c.height);
      }
      if (innerMatPx > 0) {
        ctx.fillStyle = innerColor;
        ctx.fillRect(outerPx, outerPx, c.width - outerPx * 2, c.height - outerPx * 2);
      }
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(pad, pad, img.naturalWidth, img.naturalHeight, Math.min(radiusPx, img.naturalWidth / 2, img.naturalHeight / 2));
      ctx.clip();
      ctx.drawImage(img, pad, pad);
      ctx.restore();
      setPreviewUrl(c.toDataURL('image/png'));
    };
    img.src = srcUrl;
  }, [srcUrl, outerPx, innerMatPx, outerColor, innerColor, radiusPx]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="image/*" label="Drop image to add frame & rounded corners" onFiles={(files) => { if (files[0]) { setFile(files[0]); setSrcUrl(URL.createObjectURL(files[0])); } }} />
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div><label>Outer Frame ({outerPx}px)</label><input type="range" min={0} max={100} value={outerPx} onChange={(e) => setOuterPx(Number(e.target.value))} className="w-full mt-2" /></div>
          <div><label>Inner Mat ({innerMatPx}px)</label><input type="range" min={0} max={60} value={innerMatPx} onChange={(e) => setInnerMatPx(Number(e.target.value))} className="w-full mt-2" /></div>
          <div><label>Radius ({radiusPx}px)</label><input type="range" min={0} max={120} value={radiusPx} onChange={(e) => setRadiusPx(Number(e.target.value))} className="w-full mt-2" /></div>
          <div><label>Outer Colour</label><input type="color" value={outerColor} onChange={(e) => setOuterColor(e.target.value)} className="w-full h-9 mt-1" /></div>
          <div><label>Inner Colour</label><input type="color" value={innerColor} onChange={(e) => setInnerColor(e.target.value)} className="w-full h-9 mt-1" /></div>
        </div>
        {previewUrl && <img src={previewUrl} alt="Framed" className="max-h-64 rounded border border-slate-200 dark:border-slate-800" />}
        <canvas ref={cvRef} className="hidden" />
        <button type="button" disabled={!file} onClick={() => cvRef.current?.toBlob((b) => b && file && downloadBlob(b, sanitizeFilename(`framed-${stripExtension(file.name)}.png`)), 'image/png')} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Download Framed PNG</button>
      </div>
    </ToolShell>
  );
};

// #153 Image Collage Maker
export const ImageCollageMakerB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [cols, setCols] = useState(2);
  const [cellW, setCellW] = useState(460);
  const [cellH, setCellH] = useState(360);
  const [spacing, setSpacing] = useState(12);
  const [bgColor, setBgColor] = useState('#ffffff');
  const [previewUrl, setPreviewUrl] = useState('');
  const cvRef = useRef<HTMLCanvasElement>(null);

  const renderCollage = async () => {
    if (!files.length || !cvRef.current) return;
    const loaded = await Promise.all(files.map(loadImageFromFile));
    const cCols = Math.min(cols, loaded.length);
    const cRows = Math.ceil(loaded.length / cCols);
    const c = cvRef.current;
    c.width = cCols * cellW + (cCols + 1) * spacing;
    c.height = cRows * cellH + (cRows + 1) * spacing;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, c.width, c.height);

    loaded.forEach(({img, url}, i) => {
      const col = i % cCols;
      const row = Math.floor(i / cCols);
      const x = spacing + col * (cellW + spacing);
      const y = spacing + row * (cellH + spacing);
      const s = Math.max(cellW / img.naturalWidth, cellH / img.naturalHeight);
      const sw = cellW / s, sh = cellH / s;
      const sx = (img.naturalWidth - sw) / 2, sy = (img.naturalHeight - sh) / 2;
      ctx.drawImage(img, sx, sy, sw, sh, x, y, cellW, cellH);
      URL.revokeObjectURL(url);
    });
    setPreviewUrl(c.toDataURL('image/png'));
  };

  useEffect(() => { renderCollage(); }, [files, cols, cellW, cellH, spacing, bgColor]);

  const move = (idx: number, dir: -1 | 1) => {
    const nxt = [...files];
    const t = idx + dir;
    if (t < 0 || t >= nxt.length) return;
    [nxt[idx], nxt[t]] = [nxt[t], nxt[idx]];
    setFiles(nxt);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="image/*" multiple label="Drop multiple images to build a custom collage grid" onFiles={(f) => setFiles((p) => [...p, ...f])} />
        {files.length > 0 && (
          <div className="space-y-1">
            {files.map((f, i) => (
              <div key={`${f.name}-${i}`} className="flex items-center justify-between px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-800">
                <span>{i + 1}. {f.name}</span>
                <div className="flex gap-1">
                  <button type="button" onClick={() => move(i, -1)} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">↑</button>
                  <button type="button" onClick={() => move(i, 1)} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">↓</button>
                  <button type="button" onClick={() => setFiles((p) => p.filter((_, idx) => idx !== i))} className="px-2 py-0.5 text-rose-600">×</button>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div><label>Columns ({cols})</label><input type="range" min={1} max={5} value={cols} onChange={(e) => setCols(Number(e.target.value))} className="w-full mt-2" /></div>
          <div><label>Cell Width (px)</label><input type="number" min={120} max={1200} step={20} value={cellW} onChange={(e) => setCellW(Math.max(120, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Cell Height (px)</label><input type="number" min={120} max={1200} step={20} value={cellH} onChange={(e) => setCellH(Math.max(120, Number(e.target.value)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Spacing ({spacing}px)</label><input type="range" min={0} max={48} value={spacing} onChange={(e) => setSpacing(Number(e.target.value))} className="w-full mt-2" /></div>
          <div><label>Backdrop</label><input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="w-full h-9 mt-1" /></div>
        </div>
        {previewUrl && <img src={previewUrl} alt="Collage preview" className="max-h-72 rounded-lg border border-slate-200 dark:border-slate-800" />}
        <canvas ref={cvRef} className="hidden" />
        <button type="button" disabled={!files.length} onClick={() => cvRef.current?.toBlob((b) => b && downloadBlob(b, 'collage.png'), 'image/png')} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Download Collage PNG</button>
      </div>
    </ToolShell>
  );
};

// #154 Image Overlay Tool
export const ImageOverlayB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [baseFile, setBaseFile] = useState<File | null>(null);
  const [overlayFile, setOverlayFile] = useState<File | null>(null);
  const [posX, setPosX] = useState(50);
  const [posY, setPosY] = useState(50);
  const [scalePct, setScalePct] = useState(35);
  const [rotation, setRotation] = useState(0);
  const [opacity, setOpacity] = useState(100);
  const [overlayOnTop, setOverlayOnTop] = useState(true);
  const [previewUrl, setPreviewUrl] = useState('');
  const cvRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!baseFile || !cvRef.current) return;
    let active = true;
    (async () => {
      const base = await loadImageFromFile(baseFile);
      const ov = overlayFile ? await loadImageFromFile(overlayFile) : null;
      if (!active) { URL.revokeObjectURL(base.url); if (ov) URL.revokeObjectURL(ov.url); return; }
      const c = cvRef.current!;
      c.width = base.img.naturalWidth; c.height = base.img.naturalHeight;
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, c.width, c.height);

      const drawOverlay = () => {
        if (!ov) return;
        const w = (scalePct / 100) * c.width;
        const h = (ov.img.naturalHeight / Math.max(1, ov.img.naturalWidth)) * w;
        ctx.save();
        ctx.globalAlpha = opacity / 100;
        ctx.translate((posX / 100) * c.width, (posY / 100) * c.height);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.drawImage(ov.img, -w / 2, -h / 2, w, h);
        ctx.restore();
      };

      if (overlayOnTop) {
        ctx.drawImage(base.img, 0, 0);
        drawOverlay();
      } else {
        drawOverlay();
        ctx.drawImage(base.img, 0, 0);
      }

      if (ov) URL.revokeObjectURL(ov.url);
      URL.revokeObjectURL(base.url);
      setPreviewUrl(c.toDataURL('image/png'));
    })();
    return () => { active = false; };
  }, [baseFile, overlayFile, posX, posY, scalePct, rotation, opacity, overlayOnTop]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FileDropZone accept="image/*" label="1. Base Image" onFiles={(f) => f[0] && setBaseFile(f[0])} />
          <FileDropZone accept="image/*" label="2. Overlay / Foreground PNG" onFiles={(f) => f[0] && setOverlayFile(f[0])} />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-center">
          <div><label>X ({posX}%)</label><input type="range" min={0} max={100} value={posX} onChange={(e) => setPosX(Number(e.target.value))} className="w-full" /></div>
          <div><label>Y ({posY}%)</label><input type="range" min={0} max={100} value={posY} onChange={(e) => setPosY(Number(e.target.value))} className="w-full" /></div>
          <div><label>Size ({scalePct}%)</label><input type="range" min={5} max={100} value={scalePct} onChange={(e) => setScalePct(Number(e.target.value))} className="w-full" /></div>
          <div><label>Rotate ({rotation}°)</label><input type="range" min={-180} max={180} value={rotation} onChange={(e) => setRotation(Number(e.target.value))} className="w-full" /></div>
          <div><label>Opacity ({opacity}%)</label><input type="range" min={5} max={100} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="w-full" /></div>
          <div>
            <button type="button" onClick={() => setOverlayOnTop((v) => !v)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 font-medium">
              Layer: {overlayOnTop ? 'Overlay Above' : 'Overlay Behind'}
            </button>
          </div>
        </div>
        {previewUrl && <img src={previewUrl} alt="Composite preview" className="max-h-64 rounded-lg border border-slate-200 dark:border-slate-800 bg-[repeating-conic-gradient(#cbd5e1_0%_25%,transparent_0%_50%)] bg-[length:16px_16px]" />}
        <canvas ref={cvRef} className="hidden" />
        <button type="button" disabled={!baseFile} onClick={() => cvRef.current?.toBlob((b) => b && baseFile && downloadBlob(b, sanitizeFilename(`overlay-${stripExtension(baseFile.name)}.png`)), 'image/png')} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Download Composite PNG</button>
      </div>
    </ToolShell>
  );
};
