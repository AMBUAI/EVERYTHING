import React, {useEffect, useRef, useState} from 'react';
import {FileDropZone} from '../../components/ui/FileDropZone';
import {ToolShell} from '../../components/ui/ToolShell';
import {detectFileSignature, sanitizeFilename, stripExtension} from '../../utils/fileValidation';
import {downloadBlob, downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  computeHistogram,
  extractDominantPalette,
  formatAspectRatio,
  parseExifMetadata,
  parseImageBinaryInfo,
  rgbToHex,
  rgbToHsl,
  stripJpegMetadataLossless,
  type ExifParsedData,
  type HistogramResult,
  type PaletteSwatch,
} from './imageEngines';
import {loadImageFromFile} from './partA';

// #145 Image to Base64 Converter
export const ImageToBase64B2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dataUrl, setDataUrl] = useState('');
  const [rawB64, setRawB64] = useState('');
  const [info, setInfo] = useState('');
  const [verified, setVerified] = useState('');

  const onFiles = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const res = String(reader.result || '');
      const b64 = res.split(',')[1] || '';
      setDataUrl(res);
      setRawB64(b64);
      setInfo(`File: ${f.name} · MIME: ${f.type || 'unknown'} · Binary: ${formatBytes(f.size)} · Base64 length: ${b64.length} chars`);
      try {
        const dec = atob(b64);
        setVerified(`Round-trip Base64 decode verified (${dec.length} bytes).`);
      } catch {
        setVerified('Base64 verification warning.');
      }
    };
    reader.readAsDataURL(f);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={dataUrl}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="image/*" label="Drop image to encode to Base64 & Data URI" onFiles={onFiles} />
        {info && <div className="font-mono text-slate-600 dark:text-slate-400">{info}</div>}
        {verified && <div className="font-mono text-emerald-600">{verified}</div>}
        {dataUrl && (
          <>
            <textarea rows={5} readOnly value={dataUrl} className="w-full p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono" />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => navigator.clipboard?.writeText(rawB64)} className="px-3 py-1.5 rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-semibold">Copy Raw Base64</button>
              <button type="button" onClick={() => downloadText(dataUrl, 'image-data-uri.txt', 'text/plain')} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">Download .TXT</button>
            </div>
          </>
        )}
      </div>
    </ToolShell>
  );
};

// #146 Base64 to Image Converter
export const Base64ToImageB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [input, setInput] = useState('');
  const [imgUrl, setImgUrl] = useState('');
  const [outBlob, setOutBlob] = useState<Blob | null>(null);
  const [ext, setExt] = useState('png');
  const [err, setErr] = useState('');

  useEffect(() => () => { if (imgUrl) URL.revokeObjectURL(imgUrl); }, [imgUrl]);

  const decode = () => {
    setErr('');
    if (imgUrl) URL.revokeObjectURL(imgUrl);
    setImgUrl(''); setOutBlob(null);
    const trimmed = input.trim();
    if (!trimmed) { setErr('Paste a Base64 string or data:image/... URI.'); return; }
    const b64 = trimmed.startsWith('data:') ? (trimmed.split(',')[1] || '') : trimmed;
    try {
      const bin = atob(b64.replace(/\s+/g, ''));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const sig = detectFileSignature(bytes);
      if (!['png', 'jpeg', 'webp', 'gif', 'bmp'].includes(sig)) {
        setErr(`Decoded bytes do not match a valid PNG, JPEG, WebP, GIF, or BMP image signature (detected: ${sig.toUpperCase()}).`);
        return;
      }
      const mime = sig === 'jpeg' ? 'image/jpeg' : `image/${sig}`;
      const blob = new Blob([bytes], {type: mime});
      setOutBlob(blob);
      setExt(sig === 'jpeg' ? 'jpg' : sig);
      setImgUrl(URL.createObjectURL(blob));
    } catch {
      setErr('Invalid Base64 characters or malformed data URI.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <textarea rows={5} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Paste data:image/png;base64,... or raw Base64 payload" className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <button type="button" onClick={decode} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Decode & Validate Image</button>
        {err && <p className="text-rose-600 font-mono">{err}</p>}
        {imgUrl && outBlob && (
          <div className="space-y-3">
            <div className="font-mono text-emerald-600">Decoded {ext.toUpperCase()} ({formatBytes(outBlob.size)})</div>
            <img src={imgUrl} alt="Decoded" className="max-h-64 rounded-lg border border-slate-200 dark:border-slate-800" />
            <button type="button" onClick={() => downloadBlob(outBlob, `decoded-image.${ext}`)} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">Download .{ext.toUpperCase()}</button>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #147 Image Pixel Colour Picker
export const ImagePixelPickerB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [srcUrl, setSrcUrl] = useState('');
  const [picked, setPicked] = useState<{x: number; y: number; r: number; g: number; b: number; a: number; hex: string; hsl: string} | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const cvRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => () => { if (srcUrl) URL.revokeObjectURL(srcUrl); }, [srcUrl]);

  useEffect(() => {
    if (!srcUrl || !cvRef.current) return;
    const img = new Image();
    img.onload = () => {
      const c = cvRef.current!;
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      c.getContext('2d')!.drawImage(img, 0, 0);
    };
    img.src = srcUrl;
  }, [srcUrl]);

  const sampleAt = (e: React.MouseEvent<HTMLCanvasElement>, recordHistory: boolean) => {
    const c = cvRef.current;
    if (!c) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(c.width - 1, Math.floor(((e.clientX - rect.left) / rect.width) * c.width)));
    const y = Math.max(0, Math.min(c.height - 1, Math.floor(((e.clientY - rect.top) / rect.height) * c.height)));
    const d = c.getContext('2d')!.getImageData(x, y, 1, 1).data;
    const hex = rgbToHex(d[0], d[1], d[2]);
    const hslObj = rgbToHsl(d[0], d[1], d[2]);
    const hsl = `hsl(${hslObj.h}, ${hslObj.s}%, ${hslObj.l}%)`;
    setPicked({x, y, r: d[0], g: d[1], b: d[2], a: d[3], hex, hsl});
    if (recordHistory) setHistory((p) => [hex, ...p.filter((x) => x !== hex)].slice(0, 12));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="image/*" label="Drop image and click any pixel to inspect colour" onFiles={(f) => f[0] && setSrcUrl(URL.createObjectURL(f[0]))} />
        {srcUrl && (
          <div className="bg-slate-100 dark:bg-slate-950 rounded-lg p-3 flex justify-center">
            <canvas ref={cvRef} onClick={(e) => sampleAt(e, true)} onMouseMove={(e) => e.buttons === 1 && sampleAt(e, false)} className="max-w-full max-h-96 cursor-crosshair rounded" />
          </div>
        )}
        {picked && (
          <div className="flex flex-wrap items-center gap-4 p-3 rounded-lg border border-slate-200 dark:border-slate-800 font-mono">
            <div className="w-10 h-10 rounded-lg border border-slate-300" style={{backgroundColor: picked.hex}} />
            <div>
              <div>({picked.x}, {picked.y}) · <strong>{picked.hex}</strong></div>
              <div>rgb({picked.r}, {picked.g}, {picked.b}) · Alpha: {picked.a} · {picked.hsl}</div>
            </div>
            <button type="button" onClick={() => navigator.clipboard?.writeText(picked.hex)} className="ml-auto px-3 py-1.5 rounded bg-blue-600 text-white font-sans font-semibold">Copy HEX</button>
          </div>
        )}
        {history.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {history.map((hex) => (
              <button key={hex} type="button" onClick={() => navigator.clipboard?.writeText(hex)} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-800 font-mono">
                <span className="w-3.5 h-3.5 rounded" style={{backgroundColor: hex}} />{hex}
              </button>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #148 Image Colour Palette Extractor
export const ImagePaletteExtractorB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [count, setCount] = useState(6);
  const [swatches, setSwatches] = useState<PaletteSwatch[]>([]);

  useEffect(() => {
    if (!file) return;
    (async () => {
      const {img, url} = await loadImageFromFile(file);
      const c = document.createElement('canvas');
      const scale = Math.min(1, 240 / Math.max(img.naturalWidth, img.naturalHeight));
      c.width = Math.max(1, Math.round(img.naturalWidth * scale));
      c.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      URL.revokeObjectURL(url);
      setSwatches(extractDominantPalette(data, count));
    })();
  }, [file, count]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="image/*" label="Drop image to extract dominant colour palette" onFiles={(f) => f[0] && setFile(f[0])} />
        <div><label>Palette Swatches ({count})</label><input type="range" min={3} max={10} value={count} onChange={(e) => setCount(Number(e.target.value))} className="w-full max-w-xs block mt-1" /></div>
        {swatches.length > 0 && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {swatches.map((s) => (
                <button key={s.hex} type="button" onClick={() => navigator.clipboard?.writeText(s.hex)} className="flex items-center gap-3 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-left hover:border-blue-400">
                  <div className="w-10 h-10 rounded-md shrink-0 border border-slate-300" style={{backgroundColor: s.hex}} />
                  <div className="font-mono flex-1">
                    <div className="font-bold">{s.hex} · {s.pct}%</div>
                    <div className="text-slate-500">rgb({s.r}, {s.g}, {s.b})</div>
                  </div>
                </button>
              ))}
            </div>
            <button type="button" onClick={() => downloadText(JSON.stringify(swatches, null, 2), 'palette.json', 'application/json')} className="px-3 py-1.5 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">Download JSON Palette</button>
          </>
        )}
      </div>
    </ToolShell>
  );
};

// #149 Image Dimension Inspector
export const ImageDimensionInspectorB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [report, setReport] = useState<Array<{label: string; value: string}>>([]);

  const inspect = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    const bytes = new Uint8Array(await f.slice(0, 65536).arrayBuffer());
    const bin = parseImageBinaryInfo(bytes);
    const {img, url} = await loadImageFromFile(f);
    const c = document.createElement('canvas');
    const sw = Math.min(256, img.naturalWidth);
    const sh = Math.min(256, img.naturalHeight);
    c.width = sw; c.height = sh;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0, sw, sh);
    const rgba = ctx.getImageData(0, 0, sw, sh).data;
    let hasTransparentPx = false;
    for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 255) { hasTransparentPx = true; break; }
    URL.revokeObjectURL(url);

    const w = img.naturalWidth, h = img.naturalHeight;
    setReport([
      {label: 'File Name', value: f.name},
      {label: 'Dimensions', value: `${w} × ${h} px`},
      {label: 'Orientation', value: w === h ? 'Square' : w > h ? 'Landscape' : 'Portrait'},
      {label: 'Aspect Ratio', value: `${formatAspectRatio(w, h)} (${(w / Math.max(1, h)).toFixed(3)}:1)`},
      {label: 'Megapixels', value: `${((w * h) / 1e6).toFixed(2)} MP (${(w * h).toLocaleString()} px)`},
      {label: 'File Size', value: `${formatBytes(f.size)} (${f.size.toLocaleString()} bytes)`},
      {label: 'Detected Container', value: `${bin.format.toUpperCase()} (reported MIME: ${f.type || 'unknown'})`},
      {label: 'Alpha / Transparency', value: hasTransparentPx ? 'Transparent pixels present' : bin.hasAlphaChannelHint ? 'Format supports alpha (opaque sample)' : 'Opaque (no alpha channel)'},
    ]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="image/*" label="Drop image to inspect exact dimensions & binary header" onFiles={inspect} />
        {report.length > 0 && (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
            {report.map((r) => (
              <div key={r.label} className="flex justify-between px-3 py-2 gap-4">
                <span className="text-slate-500">{r.label}</span>
                <span className="font-mono font-semibold text-right">{r.value}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #150 Image Metadata Viewer & #151 Image Metadata Remover
export const ImageExifInspectRemoveB2Tool: React.FC<ToolComponentProps & {mode: 'view' | 'remove'}> = ({
  tool,
  onBack,
  onSelectSuite,
  mode,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [exif, setExif] = useState<ExifParsedData | null>(null);
  const [sig, setSig] = useState('');
  const [status, setStatus] = useState('');

  const onFiles = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    const head = new Uint8Array(await f.slice(0, 131072).arrayBuffer());
    const fmt = detectFileSignature(head);
    setFile(f);
    setSig(fmt.toUpperCase());
    setExif(parseExifMetadata(head));
    setStatus(`Inspected ${f.name} (${formatBytes(f.size)}, ${fmt.toUpperCase()}).`);
  };

  const stripMetadata = async () => {
    if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const fmt = detectFileSignature(bytes);
    if (fmt === 'jpeg') {
      const stripped = stripJpegMetadataLossless(bytes);
      const verify = parseExifMetadata(stripped.bytes);
      downloadBlob(new Blob([stripped.bytes as BlobPart], {type: 'image/jpeg'}), sanitizeFilename(`clean-${stripExtension(file.name)}.jpg`));
      setStatus(`Losslessly removed ${stripped.removedSegments} metadata segment(s). Post-strip EXIF check: ${verify.hasExif ? 'EXIF still present' : 'Clean (0 EXIF tags)'}.`);
    } else {
      const {img, url} = await loadImageFromFile(file);
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      c.getContext('2d')!.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      c.toBlob((b) => {
        if (!b) return;
        downloadBlob(b, sanitizeFilename(`clean-${stripExtension(file.name)}.png`));
        setStatus(`Re-encoded clean PNG without ancillary metadata (${formatBytes(b.size)}).`);
      }, 'image/png');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="image/*" label="Drop JPEG, PNG, or WebP photo" onFiles={onFiles} />
        {status && <p className="font-mono text-slate-500">{status}</p>}
        {exif && (
          <div className="space-y-3">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 font-mono space-y-1">
              <div>Format Signature: <strong>{sig}</strong></div>
              <div>Embedded EXIF Found: <strong>{exif.hasExif ? 'Yes' : 'None detected'}</strong></div>
              {exif.gpsWarning && <div className="text-amber-600 font-bold">GPS Location Coordinates Found: {exif.gpsLat !== undefined ? `${exif.gpsLat}, ${exif.gpsLon}` : 'GPS IFD Present'}</div>}
            </div>
            {exif.rawTags.length > 0 && (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                {exif.rawTags.map((t, i) => (
                  <div key={`${t.tag}-${i}`} className="flex justify-between px-3 py-1.5 font-mono">
                    <span className="text-slate-500">{t.tag}</span>
                    <span className="font-semibold">{t.value}</span>
                  </div>
                ))}
              </div>
            )}
            {mode === 'remove' && file && (
              <button type="button" onClick={stripMetadata} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
                {sig === 'JPEG' ? 'Strip Metadata Losslessly (Keep JPEG Pixels)' : 'Strip Metadata & Download Clean PNG'}
              </button>
            )}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #158 Image Histogram Analyser
export const ImageHistogramAnalyserB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [histA, setHistA] = useState<HistogramResult | null>(null);
  const [histB, setHistB] = useState<HistogramResult | null>(null);
  const [showChannels, setShowChannels] = useState({r: true, g: true, b: true, luma: true});
  const cvRef = useRef<HTMLCanvasElement>(null);

  const computeFromFile = async (f: File): Promise<HistogramResult> => {
    const {img, url} = await loadImageFromFile(f);
    const c = document.createElement('canvas');
    const s = Math.min(1, 512 / Math.max(img.naturalWidth, img.naturalHeight));
    c.width = Math.max(1, Math.round(img.naturalWidth * s));
    c.height = Math.max(1, Math.round(img.naturalHeight * s));
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    URL.revokeObjectURL(url);
    return computeHistogram(data);
  };

  useEffect(() => {
    if (!histA || !cvRef.current) return;
    const c = cvRef.current;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, c.width, c.height);

    let maxBin = 1;
    for (let i = 0; i < 256; i++) {
      if (showChannels.luma) maxBin = Math.max(maxBin, histA.luma[i]);
      if (showChannels.r) maxBin = Math.max(maxBin, histA.r[i]);
      if (showChannels.g) maxBin = Math.max(maxBin, histA.g[i]);
      if (showChannels.b) maxBin = Math.max(maxBin, histA.b[i]);
    }

    const drawSeries = (arr: Uint32Array, stroke: string) => {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < 256; i++) {
        const x = (i / 255) * c.width;
        const y = c.height - (arr[i] / maxBin) * (c.height - 10);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    if (showChannels.r) drawSeries(histA.r, '#ef4444');
    if (showChannels.g) drawSeries(histA.g, '#22c55e');
    if (showChannels.b) drawSeries(histA.b, '#3b82f6');
    if (showChannels.luma) drawSeries(histA.luma, '#f8fafc');
    if (histB && showChannels.luma) {
      let maxB = 1;
      for (let i = 0; i < 256; i++) maxB = Math.max(maxB, histB.luma[i]);
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < 256; i++) {
        const x = (i / 255) * c.width;
        const y = c.height - (histB.luma[i] / maxB) * (c.height - 10);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }, [histA, histB, showChannels]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FileDropZone accept="image/*" label="Image A (Primary Histogram)" onFiles={async (f) => f[0] && setHistA(await computeFromFile(f[0]))} />
          <FileDropZone accept="image/*" label="Optional Image B (Compare Tonal Stats & Dashed Luma)" onFiles={async (f) => f[0] && setHistB(await computeFromFile(f[0]))} />
        </div>
        <div className="flex flex-wrap gap-3">
          {([['luma', 'Luminance'], ['r', 'Red'], ['g', 'Green'], ['b', 'Blue']] as const).map(([k, lbl]) => (
            <label key={k} className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={showChannels[k]} onChange={(e) => setShowChannels((s) => ({...s, [k]: e.target.checked}))} /> {lbl}
            </label>
          ))}
        </div>
        <canvas ref={cvRef} width={640} height={190} className="w-full h-48 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950" />
        {histA && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Mean Luma: <strong>{histA.meanLuma}</strong>{histB ? ` vs ${histB.meanLuma}` : ''}</div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Median: <strong>{histA.medianLuma}</strong>{histB ? ` vs ${histB.medianLuma}` : ''}</div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Shadows Clipped: <strong>{histA.shadowClipPct}%</strong>{histB ? ` vs ${histB.shadowClipPct}%` : ''}</div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Highlights Clipped: <strong>{histA.highlightClipPct}%</strong>{histB ? ` vs ${histB.highlightClipPct}%` : ''}</div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};
