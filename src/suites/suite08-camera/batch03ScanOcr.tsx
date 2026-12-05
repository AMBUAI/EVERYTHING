import React, {useEffect, useRef, useState} from 'react';
import {PDFDocument} from 'pdf-lib';
import {ToolShell} from '../../components/ui/ToolShell';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  buildSearchablePdfFromOcrPages,
  buildVCard30,
  estimateSkewAngleDeg,
  parseBusinessCardText,
  parseReceiptText,
  runLazyTesseractOcr,
  warpPerspectiveRgba,
  type OcrWordBox,
  type ParsedReceiptData,
  type Point2D,
} from './cameraEngines';

async function loadFileToImage(file: File): Promise<{img: HTMLImageElement; url: string}> {
  const url = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to decode image'));
    el.src = url;
  });
  return {img, url};
}

async function canvasToPngBytes(cv: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, 'image/png'));
  if (!blob) throw new Error('Canvas export failed.');
  return new Uint8Array(await blob.arrayBuffer());
}

// Reusable camera snapshot capture widget
const CameraQuickCapture: React.FC<{onCapture: (file: File) => void}> = ({onCapture}) => {
  const [camOn, setCamOn] = useState(false);
  const [err, setErr] = useState('');
  const vidRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => () => { streamRef.current?.getTracks().forEach((t) => t.stop()); }, []);

  const toggle = async () => {
    setErr('');
    if (camOn) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      setCamOn(false);
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}});
      streamRef.current = s;
      if (vidRef.current) { vidRef.current.srcObject = s; await vidRef.current.play(); }
      setCamOn(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Camera permission unavailable; upload an image instead.');
    }
  };

  const snap = () => {
    const v = vidRef.current;
    if (!v) return;
    const cv = document.createElement('canvas');
    cv.width = v.videoWidth;
    cv.height = v.videoHeight;
    cv.getContext('2d')!.drawImage(v, 0, 0);
    cv.toBlob((blob) => {
      if (blob) {
        onCapture(new File([blob], `capture-${Date.now()}.png`, {type: 'image/png'}));
        streamRef.current?.getTracks().forEach((t) => t.stop());
        setCamOn(false);
      }
    }, 'image/png');
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2 items-center">
        <button type="button" onClick={toggle} className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium">
          {camOn ? 'Close Camera' : 'Capture from Camera'}
        </button>
        {camOn && <button type="button" onClick={snap} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold">Take Snapshot</button>}
      </div>
      {err && <div className="text-xs text-amber-700 dark:text-amber-300">{err}</div>}
      <video ref={vidRef} className={camOn ? 'w-full max-w-sm rounded-lg bg-black' : 'hidden'} muted playsInline />
    </div>
  );
};

// 205. Business Card Scanner
export const BusinessCardScannerB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rawText, setRawText] = useState('');
  const [status, setStatus] = useState('');
  const [fields, setFields] = useState({name: '', org: '', title: '', phone: '', email: '', website: '', address: ''});

  const processFile = async (f: File | undefined) => {
    if (!f) return;
    setStatus('Loading Tesseract OCR...');
    try {
      const res = await runLazyTesseractOcr(f, (msg, p) => setStatus(`${msg} (${p}%)`));
      setRawText(res.text);
      const parsed = parseBusinessCardText(res.text);
      setFields({
        name: parsed.name,
        org: parsed.org || '',
        title: parsed.title || '',
        phone: parsed.phone || '',
        email: parsed.email || '',
        website: parsed.website || '',
        address: parsed.address || '',
      });
      setStatus(`OCR finished (${res.confidence}% avg confidence). Review and correct fields below.`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'OCR failed.');
    }
  };

  const exportVcf = () => {
    const built = buildVCard30(fields);
    if (!built.ok) { setStatus(built.error); return; }
    downloadText(built.vcard, `${(fields.name || 'contact').toLowerCase().replace(/\s+/g, '-')}.vcf`, 'text/vcard');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Runs local WASM OCR in-browser and extracts candidate contact fields for manual review before exporting vCard.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <input type="file" accept="image/*" onChange={(e) => processFile(e.target.files?.[0])} />
          <CameraQuickCapture onCapture={(file) => void processFile(file)} />
        </div>
        {status && <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">{status}</div>}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="font-semibold">Extracted Contact Fields (Editable)</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input value={fields.name} onChange={(e) => setFields({...fields, name: e.target.value})} placeholder="Full Name" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input value={fields.title} onChange={(e) => setFields({...fields, title: e.target.value})} placeholder="Title / Role" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input value={fields.org} onChange={(e) => setFields({...fields, org: e.target.value})} placeholder="Company / Org" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input value={fields.phone} onChange={(e) => setFields({...fields, phone: e.target.value})} placeholder="Phone" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input value={fields.email} onChange={(e) => setFields({...fields, email: e.target.value})} placeholder="Email" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input value={fields.website} onChange={(e) => setFields({...fields, website: e.target.value})} placeholder="Website" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <input value={fields.address} onChange={(e) => setFields({...fields, address: e.target.value})} placeholder="Address" className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={exportVcf} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Export Verified .vcf Contact</button>
          </div>
          <div className="space-y-1">
            <div className="font-semibold">Raw OCR Transcript</div>
            <textarea rows={8} value={rawText} onChange={(e) => setRawText(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// 206. Document Camera Scanner (Perspective Warp + Rotate + Contrast Cleanup + Image/PDF Export)
export const DocCameraScannerB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [srcInfo, setSrcInfo] = useState<{url: string; w: number; h: number} | null>(null);
  const [corners, setCorners] = useState<[Point2D, Point2D, Point2D, Point2D]>([
    {x: 0.05, y: 0.05}, {x: 0.95, y: 0.05}, {x: 0.95, y: 0.95}, {x: 0.05, y: 0.95},
  ]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [bwEnhance, setBwEnhance] = useState(true);
  const [rotDeg, setRotDeg] = useState(0);
  const [outUrl, setOutUrl] = useState('');
  const imgRef = useRef<HTMLImageElement>(null);
  const outCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => () => { if (srcInfo) URL.revokeObjectURL(srcInfo.url); }, [srcInfo]);
  useEffect(() => () => { if (outUrl) URL.revokeObjectURL(outUrl); }, [outUrl]);

  const loadDoc = async (f: File | undefined) => {
    if (!f) return;
    const {img, url} = await loadFileToImage(f);
    setSrcInfo({url, w: img.naturalWidth, h: img.naturalHeight});
    setCorners([{x: 0.04, y: 0.04}, {x: 0.96, y: 0.04}, {x: 0.96, y: 0.96}, {x: 0.04, y: 0.96}]);
    setOutUrl('');
  };

  const applyWarp = () => {
    const img = imgRef.current;
    const outCv = outCanvasRef.current;
    if (!img || !outCv || !srcInfo) return;
    const srcCv = document.createElement('canvas');
    srcCv.width = srcInfo.w;
    srcCv.height = srcInfo.h;
    const sCtx = srcCv.getContext('2d')!;
    sCtx.drawImage(img, 0, 0);
    const srcRgba = sCtx.getImageData(0, 0, srcInfo.w, srcInfo.h).data;

    const absCorners = corners.map((c) => ({x: c.x * srcInfo.w, y: c.y * srcInfo.h})) as [Point2D, Point2D, Point2D, Point2D];
    const dstW = Math.min(1200, Math.max(300, Math.round(Math.hypot(absCorners[1].x - absCorners[0].x, absCorners[1].y - absCorners[0].y))));
    const dstH = Math.min(1600, Math.max(300, Math.round(Math.hypot(absCorners[3].x - absCorners[0].x, absCorners[3].y - absCorners[0].y))));
    const warped = warpPerspectiveRgba(srcRgba, srcInfo.w, srcInfo.h, absCorners, dstW, dstH, bwEnhance);

    const tempCv = document.createElement('canvas');
    tempCv.width = dstW;
    tempCv.height = dstH;
    tempCv.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(warped), dstW, dstH), 0, 0);

    const swap = rotDeg % 180 !== 0;
    outCv.width = swap ? dstH : dstW;
    outCv.height = swap ? dstW : dstH;
    const oCtx = outCv.getContext('2d')!;
    oCtx.save();
    oCtx.translate(outCv.width / 2, outCv.height / 2);
    oCtx.rotate((rotDeg * Math.PI) / 180);
    oCtx.drawImage(tempCv, -dstW / 2, -dstH / 2);
    oCtx.restore();

    outCv.toBlob((b) => {
      if (!b) return;
      setOutUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return URL.createObjectURL(b); });
    }, 'image/png');
  };

  const exportPdf = async () => {
    const outCv = outCanvasRef.current;
    if (!outCv || !outCv.width) return;
    const bytes = await canvasToPngBytes(outCv);
    const pdf = await PDFDocument.create();
    const img = await pdf.embedPng(bytes);
    const page = pdf.addPage([img.width, img.height]);
    page.drawImage(img, {x: 0, y: 0, width: img.width, height: img.height});
    downloadBlob(new Blob([new Uint8Array(await pdf.save())], {type: 'application/pdf'}), 'scanned-document.pdf');
  };

  const handleImageClick = (e: React.MouseEvent<HTMLImageElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const ny = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    setCorners((prev) => {
      const next = [...prev] as [Point2D, Point2D, Point2D, Point2D];
      next[activeIdx] = {x: nx, y: ny};
      return next;
    });
    setActiveIdx((i) => (i + 1) % 4);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Click corners on the document photo (TL -> TR -> BR -> BL) to flatten perspective tilt locally and export cleaned PNG or PDF.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <input type="file" accept="image/*" onChange={(e) => loadDoc(e.target.files?.[0])} />
          <CameraQuickCapture onCapture={(f) => void loadDoc(f)} />
        </div>
        {srcInfo && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5 items-center">
                <span className="font-semibold">Set Corner:</span>
                {['Top-Left', 'Top-Right', 'Bottom-Right', 'Bottom-Left'].map((lbl, idx) => (
                  <button key={lbl} type="button" onClick={() => setActiveIdx(idx)} className={`px-2 py-1 rounded ${activeIdx === idx ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>
                    {lbl}
                  </button>
                ))}
              </div>
              <div className="relative inline-block border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <img ref={imgRef} src={srcInfo.url} alt="Document corner placement" onClick={handleImageClick} className="max-h-80 w-auto cursor-crosshair block" />
                {corners.map((pt, idx) => (
                  <div
                    key={idx}
                    style={{left: `${pt.x * 100}%`, top: `${pt.y * 100}%`}}
                    className={`w-4 h-4 -ml-2 -mt-2 rounded-full border-2 border-white absolute pointer-events-none flex items-center justify-center text-[9px] font-bold text-white ${activeIdx === idx ? 'bg-blue-600' : 'bg-rose-600'}`}
                  >
                    {idx + 1}
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-3 items-center">
                <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={bwEnhance} onChange={(e) => setBwEnhance(e.target.checked)} /> Document Contrast Cleanup</label>
                <button type="button" onClick={() => setRotDeg((r) => (r + 90) % 360)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Rotate 90° ({rotDeg}°)</button>
                <button type="button" onClick={applyWarp} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Flatten &amp; Enhance</button>
              </div>
            </div>
            <div className="space-y-2">
              <div className="font-semibold">Processed Scan Preview</div>
              <canvas ref={outCanvasRef} className={outUrl ? 'max-h-80 w-auto border border-slate-200 dark:border-slate-800 rounded-lg bg-white' : 'hidden'} />
              {outUrl && (
                <div className="flex gap-2">
                  <a href={outUrl} download="scanned-doc.png" className="px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-semibold">Download PNG</a>
                  <button type="button" onClick={exportPdf} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Download PDF</button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 207. Multi-Page Document Scanner
export const MultiPageDocScannerB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [pages, setPages] = useState<Array<{id: string; url: string; rotate: number; enhance: boolean}>>([]);

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    const next = Array.from(files).map((f) => ({
      id: `${Date.now()}_${crypto.getRandomValues(new Uint16Array(1))[0]}`,
      url: URL.createObjectURL(f),
      rotate: 0,
      enhance: true,
    }));
    setPages((p) => [...p, ...next]);
  };

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= pages.length) return;
    setPages((prev) => {
      const arr = [...prev];
      [arr[idx], arr[target]] = [arr[target], arr[idx]];
      return arr;
    });
  };

  const exportPdf = async () => {
    if (!pages.length) return;
    const doc = await PDFDocument.create();
    for (const pg of pages) {
      const img = await new Promise<HTMLImageElement>((res, rej) => {
        const el = new Image();
        el.onload = () => res(el);
        el.onerror = rej;
        el.src = pg.url;
      });
      const swap = pg.rotate % 180 !== 0;
      const cv = document.createElement('canvas');
      cv.width = swap ? img.naturalHeight : img.naturalWidth;
      cv.height = swap ? img.naturalWidth : img.naturalHeight;
      const ctx = cv.getContext('2d')!;
      ctx.filter = pg.enhance ? 'grayscale(100%) contrast(165%) brightness(108%)' : 'none';
      ctx.translate(cv.width / 2, cv.height / 2);
      ctx.rotate((pg.rotate * Math.PI) / 180);
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      const pngBytes = await canvasToPngBytes(cv);
      const emb = await doc.embedPng(pngBytes);
      const p = doc.addPage([emb.width, emb.height]);
      p.drawImage(emb, {x: 0, y: 0, width: emb.width, height: emb.height});
    }
    downloadBlob(new Blob([new Uint8Array(await doc.save())], {type: 'application/pdf'}), 'multi-page-scan.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <input type="file" accept="image/*" multiple onChange={(e) => addFiles(e.target.files)} />
          <CameraQuickCapture onCapture={(file) => setPages((p) => [...p, {id: `${Date.now()}`, url: URL.createObjectURL(file), rotate: 0, enhance: true}])} />
        </div>
        {pages.length > 0 && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {pages.map((pg, idx) => (
                <div key={pg.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex justify-between items-center font-semibold">
                    <span>Page {idx + 1}</span>
                    <button type="button" onClick={() => { URL.revokeObjectURL(pg.url); setPages((p) => p.filter((x) => x.id !== pg.id)); }} className="text-rose-600">Delete</button>
                  </div>
                  <img src={pg.url} alt={`Page ${idx + 1}`} style={{transform: `rotate(${pg.rotate}deg)`, filter: pg.enhance ? 'grayscale(100%) contrast(150%)' : 'none'}} className="h-40 w-full object-contain bg-slate-50 dark:bg-slate-950 rounded" />
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" onClick={() => move(idx, -1)} className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">↑</button>
                    <button type="button" onClick={() => move(idx, 1)} className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">↓</button>
                    <button type="button" onClick={() => setPages((prev) => prev.map((x) => x.id === pg.id ? {...x, rotate: (x.rotate + 90) % 360} : x))} className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">Rotate 90°</button>
                    <label className="inline-flex items-center gap-1 ml-1"><input type="checkbox" checked={pg.enhance} onChange={(e) => setPages((prev) => prev.map((x) => x.id === pg.id ? {...x, enhance: e.target.checked} : x))} /> Clean B&amp;W</label>
                  </div>
                </div>
              ))}
            </div>
            <button type="button" onClick={exportPdf} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Export {pages.length}-Page PDF</button>
          </>
        )}
      </div>
    </ToolShell>
  );
};

// 208. ID Card Scanner
export const IdCardScannerB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [frontUrl, setFrontUrl] = useState('');
  const [backUrl, setBackUrl] = useState('');
  const [paper, setPaper] = useState<'A4' | 'Letter'>('A4');
  const previewRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => () => { if (frontUrl) URL.revokeObjectURL(frontUrl); }, [frontUrl]);
  useEffect(() => () => { if (backUrl) URL.revokeObjectURL(backUrl); }, [backUrl]);

  useEffect(() => {
    const draw = async () => {
      const cv = previewRef.current;
      if (!cv || (!frontUrl && !backUrl)) return;
      cv.width = paper === 'A4' ? 794 : 816;
      cv.height = paper === 'A4' ? 1123 : 1056;
      const ctx = cv.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cv.width, cv.height);

      const drawCard = async (url: string, yCenter: number) => {
        if (!url) return;
        const img = await new Promise<HTMLImageElement>((res) => { const el = new Image(); el.onload = () => res(el); el.src = url; });
        const maxW = cv.width * 0.72;
        const maxH = cv.height * 0.36;
        const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
        const w = img.naturalWidth * scale;
        const h = img.naturalHeight * scale;
        ctx.drawImage(img, (cv.width - w) / 2, yCenter - h / 2, w, h);
        ctx.strokeStyle = '#cbd5e1';
        ctx.strokeRect((cv.width - w) / 2, yCenter - h / 2, w, h);
      };
      await drawCard(frontUrl, cv.height * 0.28);
      await drawCard(backUrl, cv.height * 0.72);
    };
    void draw();
  }, [frontUrl, backUrl, paper]);

  const exportPdf = async () => {
    const cv = previewRef.current;
    if (!cv) return;
    const pngBytes = await canvasToPngBytes(cv);
    const pdf = await PDFDocument.create();
    const emb = await pdf.embedPng(pngBytes);
    const ptW = paper === 'A4' ? 595.28 : 612;
    const ptH = paper === 'A4' ? 841.89 : 792;
    const p = pdf.addPage([ptW, ptH]);
    p.drawImage(emb, {x: 0, y: 0, width: ptW, height: ptH});
    downloadBlob(new Blob([new Uint8Array(await pdf.save())], {type: 'application/pdf'}), 'id-card-sheet.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Strictly local processing only: no images or personal ID details are uploaded, extracted, or saved to browser storage.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-200">
          Privacy Notice: Front and back ID images stay strictly in temporary browser memory and are cleared when you leave or clear.
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div><label className="font-semibold">Front Side</label><input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) setFrontUrl(URL.createObjectURL(f)); }} className="mt-1 block" /></div>
          <div><label className="font-semibold">Back Side</label><input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) setBackUrl(URL.createObjectURL(f)); }} className="mt-1 block" /></div>
          <div>
            <label className="font-semibold">Page Format</label>
            <select value={paper} onChange={(e) => setPaper(e.target.value as 'A4' | 'Letter')} className="w-full h-9 mt-1 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="A4">A4 Printable Sheet</option><option value="Letter">US Letter Printable Sheet</option>
            </select>
          </div>
        </div>
        {(frontUrl || backUrl) && (
          <div className="space-y-3">
            <canvas ref={previewRef} className="max-h-96 w-auto border border-slate-200 dark:border-slate-800 rounded-lg bg-white" />
            <div className="flex gap-2">
              <button type="button" onClick={exportPdf} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Download Combined PDF</button>
              <button type="button" onClick={() => previewRef.current?.toBlob((b) => b && downloadBlob(b, 'id-card-sheet.png'), 'image/png')} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">Download PNG</button>
              <button type="button" onClick={() => { setFrontUrl(''); setBackUrl(''); }} className="px-3 py-2 rounded text-rose-600">Clear Images</button>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 209. Business Card to Contact Exporter
export const BizCardExporterB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [name, setName] = useState('Maya Lin');
  const [org, setOrg] = useState('Apex Studio');
  const [title, setTitle] = useState('Principal Architect');
  const [phone, setPhone] = useState('+15553928172');
  const [email, setEmail] = useState('maya@apexstudio.example');
  const [website, setWebsite] = useState('https://apexstudio.example');
  const [address, setAddress] = useState('42 Oak Ave, Portland, OR');

  const built = buildVCard30({name, org, title, phone, email, website, address});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={built.ok ? built.vcard : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full Name *" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Job Title" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={org} onChange={(e) => setOrg(e.target.value)} placeholder="Organisation" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="Website" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Work Address" className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          {!built.ok && <div className="text-rose-600">{built.error}</div>}
          {built.ok && (
            <button type="button" onClick={() => downloadText(built.vcard, `${name.toLowerCase().replace(/\s+/g, '-') || 'contact'}.vcf`, 'text/vcard')} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
              Download .vcf vCard 3.0
            </button>
          )}
        </div>
        <div className="space-y-1">
          <div className="font-semibold">Live RFC vCard 3.0 Preview</div>
          <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap">
            {built.ok ? built.vcard : built.error}
          </pre>
        </div>
      </div>
    </ToolShell>
  );
};

// 219 & 220. OCR Text Scanner & Image to Text Scanner
export const OcrTextSharedB3Tool: React.FC<ToolComponentProps & {cameraFirst?: boolean}> = ({tool, onBack, onSelectSuite, cameraFirst}) => {
  const [text, setText] = useState('');
  const [status, setStatus] = useState('');
  const [confidence, setConfidence] = useState<number | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const runFile = async (f: File | undefined) => {
    if (!f) return;
    setPreviewUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return URL.createObjectURL(f); });
    setStatus('Loading local Tesseract OCR...');
    try {
      const res = await runLazyTesseractOcr(f, (msg, p) => setStatus(`${msg} (${p}%)`));
      setText(res.text);
      setConfidence(res.confidence);
      setStatus(res.text ? 'OCR completed.' : 'OCR completed, but no readable text was detected.');
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'OCR failed.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={text} explanation="Uses local Tesseract.js WASM OCR (no cloud upload). Review and edit extracted text before saving.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <input type="file" accept="image/png,image/jpeg,image/webp,image/*" onChange={(e) => void runFile(e.target.files?.[0])} />
          {cameraFirst && <CameraQuickCapture onCapture={(file) => void runFile(file)} />}
        </div>
        {status && <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">{status}{confidence !== null ? ` · Mean confidence: ${confidence}%` : ''}</div>}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {previewUrl && <img src={previewUrl} alt="OCR source" className="max-h-72 rounded-lg border border-slate-200 dark:border-slate-800 object-contain bg-slate-50" />}
          <div className="space-y-2 md:col-span-1">
            <div className="font-semibold">Recognised Text (Editable)</div>
            <textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder="Extracted text will appear here..." className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            {text && <button type="button" onClick={() => downloadText(text, 'ocr-extracted.txt')} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Download .txt</button>}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// 221. Handwriting Recognition Scanner
export const HandwritingScannerB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [words, setWords] = useState<OcrWordBox[]>([]);
  const [text, setText] = useState('');
  const [status, setStatus] = useState('');
  const [confidence, setConfidence] = useState<number | null>(null);

  const runHandwriting = async (f: File | undefined) => {
    if (!f) return;
    setStatus('Loading local Tesseract OCR...');
    try {
      const res = await runLazyTesseractOcr(f, (m, p) => setStatus(`${m} (${p}%)`));
      setWords(res.words);
      setText(res.text);
      setConfidence(res.confidence);
      setStatus(`Completed (${res.confidence}% avg confidence). Low-confidence words (< 65%) are highlighted for manual correction.`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Recognition failed.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={text} explanation="Honest limitation: local browser Tesseract is trained primarily for printed or neat block handwriting, not cursive scripts. Low-confidence tokens are highlighted for verification.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200">
          Accuracy Notice: General-purpose local Tesseract OCR handles neat printed block handwriting moderately well, while cursive or stylized handwriting often yields low accuracy and requires manual review.
        </div>
        <input type="file" accept="image/*" onChange={(e) => void runHandwriting(e.target.files?.[0])} />
        {status && <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">{status}{confidence !== null ? ` · Mean: ${confidence}%` : ''}</div>}
        {words.length > 0 && (
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5">
            {words.map((w, i) => (
              <span key={i} title={`Confidence: ${Math.round(w.confidence)}%`} className={`px-1.5 py-0.5 rounded font-mono ${w.confidence < 65 ? 'bg-amber-200 dark:bg-amber-900 text-amber-950 dark:text-amber-100' : 'bg-slate-100 dark:bg-slate-800'}`}>
                {w.text}
              </span>
            ))}
          </div>
        )}
        <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder="Corrected transcript..." className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {text && <button type="button" onClick={() => downloadText(text, 'handwriting-transcript.txt')} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Export Transcript .txt</button>}
      </div>
    </ToolShell>
  );
};

// 222. Receipt Scanner
export const ReceiptScannerB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [status, setStatus] = useState('');
  const [receipt, setReceipt] = useState<ParsedReceiptData>({merchant: '', date: '', items: [], tax: '', total: ''});

  const scanReceipt = async (f: File | undefined) => {
    if (!f) return;
    setStatus('Running OCR on receipt...');
    try {
      const res = await runLazyTesseractOcr(f, (m, p) => setStatus(`${m} (${p}%)`));
      setReceipt(parseReceiptText(res.text));
      setStatus(`OCR finished (${res.confidence}% avg confidence). Verify all monetary figures carefully.`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Receipt OCR failed.');
    }
  };

  const exportCsv = () => {
    const lines = ['Merchant,Date,Item,Qty,Price,Tax,Total'];
    const rows = receipt.items.length ? receipt.items : [{description: 'Summary', qty: '1', price: receipt.total || '0.00'}];
    for (const it of rows) {
      lines.push(`"${receipt.merchant.replace(/"/g, '""')}","${receipt.date}","${it.description.replace(/"/g, '""')}",${it.qty},${it.price},${receipt.tax},${receipt.total}`);
    }
    downloadText(lines.join('\n'), 'receipt-parsed.csv', 'text/csv');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="OCR extraction of receipts can misread smudged totals or tax lines. Review every editable field before accounting use.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="p-2.5 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200">
          Verification Warning: Always double-check extracted receipt totals and taxes against the original paper/image receipt.
        </div>
        <input type="file" accept="image/*" onChange={(e) => void scanReceipt(e.target.files?.[0])} />
        {status && <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono">{status}</div>}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <input value={receipt.merchant} onChange={(e) => setReceipt({...receipt, merchant: e.target.value})} placeholder="Merchant" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={receipt.date} onChange={(e) => setReceipt({...receipt, date: e.target.value})} placeholder="Date" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={receipt.tax} onChange={(e) => setReceipt({...receipt, tax: e.target.value})} placeholder="Tax" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={receipt.total} onChange={(e) => setReceipt({...receipt, total: e.target.value})} placeholder="Total" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono font-bold" />
        </div>
        <div className="space-y-1.5">
          {receipt.items.map((it, idx) => (
            <div key={idx} className="grid grid-cols-[1fr_70px_90px] gap-2">
              <input value={it.description} onChange={(e) => setReceipt({...receipt, items: receipt.items.map((x, i) => i === idx ? {...x, description: e.target.value} : x)})} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input value={it.qty} onChange={(e) => setReceipt({...receipt, items: receipt.items.map((x, i) => i === idx ? {...x, qty: e.target.value} : x)})} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input value={it.price} onChange={(e) => setReceipt({...receipt, items: receipt.items.map((x, i) => i === idx ? {...x, price: e.target.value} : x)})} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={exportCsv} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Export CSV</button>
          <button type="button" onClick={() => downloadText(JSON.stringify(receipt, null, 2), 'receipt-parsed.json', 'application/json')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">Export JSON</button>
        </div>
      </div>
    </ToolShell>
  );
};

// 224. Image Document Deskewer
export const DocDeskewerB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [srcUrl, setSrcUrl] = useState('');
  const [angle, setAngle] = useState(0);
  const [detectedAngle, setDetectedAngle] = useState<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => () => { if (srcUrl) URL.revokeObjectURL(srcUrl); }, [srcUrl]);

  const drawRotated = (img: HTMLImageElement, deg: number) => {
    const cv = canvasRef.current;
    if (!cv) return;
    const rad = (deg * Math.PI) / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    cv.width = Math.round(img.naturalWidth * cos + img.naturalHeight * sin);
    cv.height = Math.round(img.naturalWidth * sin + img.naturalHeight * cos);
    const ctx = cv.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.translate(cv.width / 2, cv.height / 2);
    ctx.rotate(rad);
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  };

  const loadImage = async (f: File | undefined) => {
    if (!f) return;
    const {img, url} = await loadFileToImage(f);
    imgRef.current = img;
    setSrcUrl(url);
    // Downscale for fast skew projection analysis
    const probeW = Math.min(480, img.naturalWidth);
    const probeH = Math.round((img.naturalHeight / img.naturalWidth) * probeW);
    const cv = document.createElement('canvas');
    cv.width = probeW;
    cv.height = probeH;
    const ctx = cv.getContext('2d')!;
    ctx.drawImage(img, 0, 0, probeW, probeH);
    const rgba = ctx.getImageData(0, 0, probeW, probeH).data;
    const luma = new Uint8Array(probeW * probeH);
    for (let i = 0; i < luma.length; i++) {
      luma[i] = Math.round(0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]);
    }
    const est = estimateSkewAngleDeg(luma, probeW, probeH);
    setDetectedAngle(est);
    setAngle(est);
    drawRotated(img, est);
  };

  useEffect(() => {
    if (imgRef.current) drawRotated(imgRef.current, angle);
  }, [angle]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-4 items-center">
          <input type="file" accept="image/*" onChange={(e) => void loadImage(e.target.files?.[0])} />
          {detectedAngle !== null && <span className="font-mono text-emerald-700 dark:text-emerald-400">Auto-estimated correction: {detectedAngle}°</span>}
        </div>
        <div className="flex flex-wrap gap-3 items-center">
          <label className="flex-1 min-w-[220px]">Manual Angle ({angle.toFixed(1)}°)
            <input type="range" min={-20} max={20} step={0.2} value={angle} onChange={(e) => setAngle(Number(e.target.value))} className="w-full" />
          </label>
          <button type="button" onClick={() => setAngle(0)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Reset 0°</button>
        </div>
        {srcUrl && (
          <div className="space-y-3">
            <canvas ref={canvasRef} className="max-h-96 w-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white" />
            <div className="flex gap-2">
              <button type="button" onClick={() => canvasRef.current?.toBlob((b) => b && downloadBlob(b, 'deskewed.png'), 'image/png')} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Download PNG</button>
              <button type="button" onClick={() => canvasRef.current?.toBlob((b) => b && downloadBlob(b, 'deskewed.jpg'), 'image/jpeg', 0.92)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">Download JPEG</button>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 225. Scan to Searchable PDF
export const SearchablePdfB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState('');
  const [running, setRunning] = useState(false);

  const generate = async () => {
    if (!files.length) return;
    setRunning(true);
    try {
      const inputs = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        setStatus(`Running OCR on page ${i + 1}/${files.length}...`);
        const {img, url} = await loadFileToImage(f);
        const cv = document.createElement('canvas');
        cv.width = img.naturalWidth;
        cv.height = img.naturalHeight;
        cv.getContext('2d')!.drawImage(img, 0, 0);
        URL.revokeObjectURL(url);
        const ocr = await runLazyTesseractOcr(cv);
        const pngBytes = await canvasToPngBytes(cv);
        inputs.push({
          imageBytes: pngBytes,
          mimeType: 'image/png' as const,
          widthPx: cv.width,
          heightPx: cv.height,
          words: ocr.words,
          fallbackText: ocr.text,
        });
      }
      setStatus('Embedding invisible selectable OCR text layer into PDF...');
      const pdfBytes = await buildSearchablePdfFromOcrPages(inputs);
      downloadBlob(new Blob([new Uint8Array(pdfBytes)], {type: 'application/pdf'}), 'searchable-scan.pdf');
      setStatus(`Searchable PDF generated (${inputs.reduce((s, p) => s + p.words.length, 0)} positioned OCR words).`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Failed to create searchable PDF.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Runs local Tesseract OCR on each page and embeds an invisible selectable PDF text layer at the detected word bounding boxes.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input type="file" accept="image/*" multiple onChange={(e) => setFiles(e.target.files ? Array.from(e.target.files) : [])} />
        {files.length > 0 && <div className="font-mono text-slate-600 dark:text-slate-400">{files.length} page image(s) queued.</div>}
        <button type="button" disabled={!files.length || running} onClick={generate} className="px-4 py-2 rounded-lg bg-blue-600 text-white disabled:opacity-40 font-semibold">
          {running ? 'Processing OCR & PDF...' : 'Build Searchable PDF'}
        </button>
        {status && <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">{status}</div>}
      </div>
    </ToolShell>
  );
};
