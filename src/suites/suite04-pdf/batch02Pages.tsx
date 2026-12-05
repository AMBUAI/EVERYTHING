import React, {useEffect, useRef, useState} from 'react';
import JSZip from 'jszip';
import {PDFDocument, PageSizes, degrees} from 'pdf-lib';
import {FileDropZone} from '../../components/ui/FileDropZone';
import {ToolShell} from '../../components/ui/ToolShell';
import {sanitizeFilename, stripExtension, validateUploadedFile} from '../../utils/fileValidation';
import {downloadBlob, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {loadPdfJsDoc, parsePageRange, renderPdfPageToCanvas} from './pdfShared';

async function renderThumbnailsFromBytes(bytes: Uint8Array, limit = 60, scale = 0.28): Promise<string[]> {
  const doc = await loadPdfJsDoc(bytes);
  const count = Math.min(doc.numPages, limit);
  const thumbs: string[] = [];
  for (let i = 1; i <= count; i++) {
    const page = await doc.getPage(i);
    const cv = document.createElement('canvas');
    await renderPdfPageToCanvas(page, cv, scale);
    thumbs.push(cv.toDataURL('image/png'));
  }
  return thumbs;
}

// #102 PDF Splitter
export const PdfSplitterB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [mode, setMode] = useState<'ranges' | 'everyN' | 'single'>('ranges');
  const [rangesSpec, setRangesSpec] = useState('1-2');
  const [everyN, setEveryN] = useState(1);
  const [status, setStatus] = useState('');
  const [err, setErr] = useState('');
  const cancelRef = useRef(false);

  const onFiles = async (files: File[]) => {
    const f = files[0];
    setErr('');
    setStatus('');
    const check = await validateUploadedFile(f, ['pdf']);
    if (!check.ok) {
      setErr(check.error);
      return;
    }
    try {
      const buf = new Uint8Array(await f.arrayBuffer());
      const doc = await PDFDocument.load(buf);
      setFile(f);
      setBytes(buf);
      setPageCount(doc.getPageCount());
      setRangesSpec(`1-${Math.min(2, doc.getPageCount())}`);
    } catch {
      setErr('Unable to parse PDF file.');
    }
  };

  const runSplit = async () => {
    if (!bytes || !file) return;
    cancelRef.current = false;
    setErr('');
    const base = stripExtension(file.name);
    const src = await PDFDocument.load(bytes);

    if (mode === 'ranges') {
      const groups = rangesSpec
        .split(';')
        .map((g) => g.trim())
        .filter(Boolean);
      const specs = groups.length ? groups : [rangesSpec];
      if (specs.length === 1) {
        const indices = parsePageRange(specs[0], pageCount);
        if (!indices.length) {
          setErr('No valid pages matched that range.');
          return;
        }
        const out = await PDFDocument.create();
        (await out.copyPages(src, indices)).forEach((p) => out.addPage(p));
        const outBytes = await out.save();
        downloadBlob(new Blob([outBytes as BlobPart], {type: 'application/pdf'}), `${base}-split.pdf`);
        setStatus(`Exported ${indices.length} page(s) into 1 PDF.`);
        return;
      }
      const zip = new JSZip();
      for (let i = 0; i < specs.length; i++) {
        if (cancelRef.current) { setStatus('Cancelled.'); return; }
        const indices = parsePageRange(specs[i], pageCount);
        if (!indices.length) continue;
        const out = await PDFDocument.create();
        (await out.copyPages(src, indices)).forEach((p) => out.addPage(p));
        zip.file(`${base}-part${i + 1}.pdf`, await out.save());
        setStatus(`Built split part ${i + 1} / ${specs.length}...`);
      }
      downloadBlob(await zip.generateAsync({type: 'blob'}), `${base}-splits.zip`);
      setStatus(`Exported ${specs.length} split PDFs in ZIP.`);
      return;
    }

    const step = mode === 'single' ? 1 : Math.max(1, everyN);
    const zip = new JSZip();
    const totalParts = Math.ceil(pageCount / step);
    let part = 1;
    for (let start = 0; start < pageCount; start += step) {
      if (cancelRef.current) { setStatus('Cancelled.'); return; }
      const end = Math.min(pageCount, start + step);
      const indices = Array.from({length: end - start}, (_, k) => start + k);
      const out = await PDFDocument.create();
      (await out.copyPages(src, indices)).forEach((p) => out.addPage(p));
      zip.file(`${base}-pages-${start + 1}-${end}.pdf`, await out.save());
      setStatus(`Creating part ${part} / ${totalParts}...`);
      part++;
    }
    downloadBlob(await zip.generateAsync({type: 'blob'}), `${base}-split-parts.zip`);
    setStatus(`Split into ${totalParts} PDF file(s) inside ZIP.`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} onReset={() => { setFile(null); setBytes(null); setPageCount(0); setStatus(''); setErr(''); }}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="application/pdf,.pdf" label="Drop PDF to split or tap to browse" onFiles={onFiles} />
        {err && <p className="text-rose-600 font-medium">{err}</p>}
        {pageCount > 0 && file && (
          <>
            <div className="font-mono text-slate-600 dark:text-slate-300">
              Loaded: <strong>{file.name}</strong> · {pageCount} page(s) · {formatBytes(file.size)}
            </div>
            <div className="flex flex-wrap gap-2">
              {([
                ['ranges', 'By Custom Range(s)'],
                ['everyN', 'Every N Pages (ZIP)'],
                ['single', '1 PDF Per Page (ZIP)'],
              ] as const).map(([k, lbl]) => (
                <button key={k} type="button" onClick={() => setMode(k)} className={`px-3 py-1.5 rounded-lg border font-medium ${mode === k ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>
                  {lbl}
                </button>
              ))}
            </div>
            {mode === 'ranges' && (
              <div>
                <label className="block font-medium mb-1">Page ranges (use semicolons `;` for multiple PDFs in ZIP, e.g. `1-2; 3-5`)</label>
                <input type="text" value={rangesSpec} onChange={(e) => setRangesSpec(e.target.value)} className="w-full sm:w-96 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </div>
            )}
            {mode === 'everyN' && (
              <div>
                <label className="block font-medium mb-1">Pages per split PDF</label>
                <input type="number" min={1} max={pageCount} value={everyN} onChange={(e) => setEveryN(Number(e.target.value))} className="w-28 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </div>
            )}
            <div className="flex gap-2">
              <button type="button" onClick={runSplit} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Split & Download</button>
              <button type="button" onClick={() => { cancelRef.current = true; }} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Cancel</button>
            </div>
            {status && <p className="font-mono text-slate-600 dark:text-slate-400">{status}</p>}
          </>
        )}
      </div>
    </ToolShell>
  );
};

// #104 PDF to Image Converter
export const PdfToImageTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [range, setRange] = useState('all');
  const [format, setFormat] = useState<'image/png' | 'image/jpeg'>('image/png');
  const [dpi, setDpi] = useState(150);
  const [quality, setQuality] = useState(0.9);
  const [previews, setPreviews] = useState<Array<{page: number; url: string; blob: Blob}>>([]);
  const [progress, setProgress] = useState('');
  const [err, setErr] = useState('');
  const cancelRef = useRef(false);

  useEffect(() => () => {
    previews.forEach((p) => URL.revokeObjectURL(p.url));
  }, [previews]);

  const onFiles = async (files: File[]) => {
    const f = files[0];
    setErr('');
    setPreviews((prev) => { prev.forEach((p) => URL.revokeObjectURL(p.url)); return []; });
    const check = await validateUploadedFile(f, ['pdf']);
    if (!check.ok) { setErr(check.error); return; }
    try {
      const buf = new Uint8Array(await f.arrayBuffer());
      const doc = await loadPdfJsDoc(buf);
      setFile(f);
      setBytes(buf);
      setNumPages(doc.numPages);
      setRange(`1-${doc.numPages}`);
    } catch {
      setErr('Unable to decode PDF pages.');
    }
  };

  const renderPages = async () => {
    if (!bytes) return;
    cancelRef.current = false;
    setPreviews((prev) => { prev.forEach((p) => URL.revokeObjectURL(p.url)); return []; });
    const doc = await loadPdfJsDoc(bytes);
    const indices = range.trim().toLowerCase() === 'all'
      ? Array.from({length: doc.numPages}, (_, i) => i)
      : parsePageRange(range, doc.numPages);
    if (!indices.length) { setErr('No valid pages selected.'); return; }

    const scale = dpi / 72;
    const out: Array<{page: number; url: string; blob: Blob}> = [];
    for (let k = 0; k < indices.length; k++) {
      if (cancelRef.current) { setProgress('Cancelled.'); return; }
      const pNum = indices[k] + 1;
      setProgress(`Rendering page ${pNum} (${k + 1} / ${indices.length}) at ${dpi} DPI...`);
      const page = await doc.getPage(pNum);
      const cv = document.createElement('canvas');
      await renderPdfPageToCanvas(page, cv, scale);
      const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, format, quality));
      if (blob) out.push({page: pNum, url: URL.createObjectURL(blob), blob});
    }
    setPreviews(out);
    setProgress(`Rendered ${out.length} page image(s).`);
  };

  const downloadZip = async () => {
    if (!previews.length) return;
    const ext = format === 'image/png' ? 'png' : 'jpg';
    const base = stripExtension(file?.name || 'document');
    if (previews.length === 1) {
      downloadBlob(previews[0].blob, `${base}-page-${previews[0].page}.${ext}`);
      return;
    }
    const zip = new JSZip();
    previews.forEach((p) => zip.file(`${base}-page-${String(p.page).padStart(3, '0')}.${ext}`, p.blob));
    downloadBlob(await zip.generateAsync({type: 'blob'}), `${base}-pages-${ext}.zip`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="application/pdf,.pdf" label="Drop PDF to convert pages to PNG / JPEG" onFiles={onFiles} />
        {err && <p className="text-rose-600">{err}</p>}
        {numPages > 0 && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div><label>Pages (`all` or `1-3,5`)</label><input type="text" value={range} onChange={(e) => setRange(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
              <div>
                <label>Output Format</label>
                <select value={format} onChange={(e) => setFormat(e.target.value as typeof format)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="image/png">PNG (lossless)</option>
                  <option value="image/jpeg">JPEG (smaller)</option>
                </select>
              </div>
              <div>
                <label>Resolution (DPI)</label>
                <select value={dpi} onChange={(e) => setDpi(Number(e.target.value))} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                  <option value={72}>72 DPI (Screen)</option>
                  <option value={150}>150 DPI (Standard)</option>
                  <option value={200}>200 DPI (Crisp)</option>
                  <option value={300}>300 DPI (Print)</option>
                </select>
              </div>
              {format === 'image/jpeg' && (
                <div><label>JPEG Quality ({Math.round(quality * 100)}%)</label><input type="range" min={0.3} max={1} step={0.05} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="w-full mt-3" /></div>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={renderPages} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Render Images</button>
              <button type="button" onClick={() => { cancelRef.current = true; }} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Cancel</button>
              {previews.length > 0 && (
                <button type="button" onClick={downloadZip} className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold">
                  {previews.length === 1 ? 'Download Image' : `Download All (${previews.length}) ZIP`}
                </button>
              )}
            </div>
            {progress && <p className="font-mono text-slate-500">{progress}</p>}
            {previews.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                {previews.map((p) => (
                  <div key={p.page} className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                    <img src={p.url} alt={`Page ${p.page}`} className="w-full h-36 object-contain rounded bg-slate-100 dark:bg-slate-950" />
                    <div className="flex justify-between items-center font-mono text-[11px]">
                      <span>Page {p.page} ({formatBytes(p.blob.size)})</span>
                      <button type="button" onClick={() => downloadBlob(p.blob, `page-${p.page}.${format === 'image/png' ? 'png' : 'jpg'}`)} className="text-blue-600 hover:underline">Save</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </ToolShell>
  );
};

// #105 Image to PDF Converter
export const ImageToPdfB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<Array<{file: File; url: string}>>([]);
  const [pageSize, setPageSize] = useState<'auto' | 'a4' | 'letter' | 'legal'>('a4');
  const [orientation, setOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [marginPt, setMarginPt] = useState(24);
  const [fitMode, setFitMode] = useState<'fit' | 'fill'>('fit');
  const [status, setStatus] = useState('');
  const [err, setErr] = useState('');
  const itemsRef = useRef(items);
  itemsRef.current = items;

  useEffect(() => () => { itemsRef.current.forEach((it) => URL.revokeObjectURL(it.url)); }, []);

  const onFiles = async (files: File[]) => {
    setErr('');
    const valid: Array<{file: File; url: string}> = [];
    for (const f of files) {
      const chk = await validateUploadedFile(f, ['png', 'jpeg', 'webp', 'bmp']);
      if (!chk.ok) { setErr(chk.error); continue; }
      valid.push({file: f, url: URL.createObjectURL(f)});
    }
    setItems((prev) => [...prev, ...valid]);
  };

  const move = (idx: number, dir: -1 | 1) => {
    const next = [...items];
    const t = idx + dir;
    if (t < 0 || t >= next.length) return;
    [next[idx], next[t]] = [next[t], next[idx]];
    setItems(next);
  };

  const buildPdf = async () => {
    if (!items.length) return;
    setErr('');
    setStatus('Building PDF...');
    const doc = await PDFDocument.create();

    for (const it of items) {
      const f = it.file;
      const chk = await validateUploadedFile(f, ['png', 'jpeg', 'webp', 'bmp']);
      let embedded;
      if (chk.ok && chk.detected === 'png') {
        embedded = await doc.embedPng(await f.arrayBuffer());
      } else if (chk.ok && chk.detected === 'jpeg') {
        embedded = await doc.embedJpg(await f.arrayBuffer());
      } else {
        // Re-encode WebP/BMP cleanly to PNG via canvas
        const imgEl = new Image();
        await new Promise<void>((res, rej) => { imgEl.onload = () => res(); imgEl.onerror = rej; imgEl.src = it.url; });
        const cv = document.createElement('canvas');
        cv.width = imgEl.naturalWidth; cv.height = imgEl.naturalHeight;
        cv.getContext('2d')!.drawImage(imgEl, 0, 0);
        const pngBuf = await new Promise<ArrayBuffer>((res) => cv.toBlob(async (b) => res(await b!.arrayBuffer()), 'image/png'));
        embedded = await doc.embedPng(pngBuf);
      }

      const iw = embedded.width;
      const ih = embedded.height;
      let pw = iw + marginPt * 2;
      let ph = ih + marginPt * 2;

      if (pageSize !== 'auto') {
        const base = pageSize === 'a4' ? PageSizes.A4 : pageSize === 'letter' ? PageSizes.Letter : PageSizes.Legal;
        const isLand = orientation === 'landscape' || (orientation === 'auto' && iw > ih);
        pw = isLand ? base[1] : base[0];
        ph = isLand ? base[0] : base[1];
      }

      const page = doc.addPage([pw, ph]);
      const availW = Math.max(10, pw - marginPt * 2);
      const availH = Math.max(10, ph - marginPt * 2);
      const scale = fitMode === 'fill' ? Math.max(availW / iw, availH / ih) : Math.min(availW / iw, availH / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      page.drawImage(embedded, {x: (pw - dw) / 2, y: (ph - dh) / 2, width: dw, height: dh});
    }

    const bytes = await doc.save();
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'images-to-pdf.pdf');
    setStatus(`Created ${items.length}-page PDF (${formatBytes(bytes.byteLength)}).`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} onReset={() => { items.forEach((it) => URL.revokeObjectURL(it.url)); setItems([]); setStatus(''); setErr(''); }}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="image/png,image/jpeg,image/webp,image/bmp" multiple label="Drop PNG, JPEG, WebP, or BMP images" onFiles={onFiles} />
        {err && <p className="text-rose-600">{err}</p>}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div><label>Page Size</label><select value={pageSize} onChange={(e) => setPageSize(e.target.value as typeof pageSize)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="a4">A4</option><option value="letter">US Letter</option><option value="legal">US Legal</option><option value="auto">Match Image Size</option></select></div>
          <div><label>Orientation</label><select value={orientation} onChange={(e) => setOrientation(e.target.value as typeof orientation)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="auto">Auto (per image)</option><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></div>
          <div><label>Margins ({marginPt} pt)</label><input type="number" min={0} max={96} value={marginPt} onChange={(e) => setMarginPt(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Scaling</label><select value={fitMode} onChange={(e) => setFitMode(e.target.value as typeof fitMode)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="fit">Fit (contain)</option><option value="fill">Fill (cover)</option></select></div>
        </div>
        {items.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {items.map((it, idx) => (
              <div key={`${it.file.name}-${idx}`} className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                <img src={it.url} alt={it.file.name} className="w-full h-24 object-contain rounded bg-slate-50 dark:bg-slate-950" />
                <div className="truncate font-mono text-[11px]">{idx + 1}. {it.file.name}</div>
                <div className="flex gap-1">
                  <button type="button" onClick={() => move(idx, -1)} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">←</button>
                  <button type="button" onClick={() => move(idx, 1)} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">→</button>
                  <button type="button" onClick={() => { URL.revokeObjectURL(it.url); setItems((p) => p.filter((_, i) => i !== idx)); }} className="ml-auto px-2 py-0.5 rounded text-rose-600">×</button>
                </div>
              </div>
            ))}
          </div>
        )}
        <button type="button" disabled={!items.length} onClick={buildPdf} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Build PDF ({items.length} images)</button>
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #106 PDF Page Rotator
export const PdfRotatorB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [rotations, setRotations] = useState<number[]>([]);
  const [status, setStatus] = useState('');
  const [err, setErr] = useState('');

  const onFiles = async (files: File[]) => {
    const f = files[0];
    setErr(''); setStatus('');
    const chk = await validateUploadedFile(f, ['pdf']);
    if (!chk.ok) { setErr(chk.error); return; }
    const buf = new Uint8Array(await f.arrayBuffer());
    const doc = await PDFDocument.load(buf);
    const n = doc.getPageCount();
    setFile(f); setBytes(buf);
    setRotations(Array.from({length: n}, () => 0));
    setStatus('Generating page previews...');
    setThumbs(await renderThumbnailsFromBytes(buf, 60));
    setStatus(`Loaded ${n} page(s).`);
  };

  const rotateAll = (deg: number) => setRotations((r) => r.map((v) => (v + deg) % 360));
  const saveRotated = async () => {
    if (!bytes || !file) return;
    const doc = await PDFDocument.load(bytes);
    doc.getPages().forEach((p, idx) => {
      const add = rotations[idx] || 0;
      if (add) p.setRotation(degrees((p.getRotation().angle + add) % 360));
    });
    const out = await doc.save();
    downloadBlob(new Blob([out as BlobPart], {type: 'application/pdf'}), sanitizeFilename(`rotated-${file.name}`));
    setStatus('Saved rotated PDF.');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="application/pdf,.pdf" label="Drop PDF to rotate individual or all pages" onFiles={onFiles} />
        {err && <p className="text-rose-600">{err}</p>}
        {rotations.length > 0 && (
          <>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => rotateAll(90)} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">All +90° CW</button>
              <button type="button" onClick={() => rotateAll(180)} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">All 180°</button>
              <button type="button" onClick={() => rotateAll(270)} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">All 270° (90° CCW)</button>
              <button type="button" onClick={() => setRotations(rotations.map(() => 0))} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Reset Angles</button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
              {rotations.map((deg, idx) => (
                <div key={idx} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2 text-center">
                  <div className="h-28 flex items-center justify-center bg-slate-100 dark:bg-slate-950 rounded overflow-hidden">
                    {thumbs[idx] ? (
                      <img src={thumbs[idx]} alt={`Page ${idx + 1}`} style={{transform: `rotate(${deg}deg)`}} className="max-h-24 max-w-full transition-transform" />
                    ) : (
                      <span className="font-mono text-slate-400">Page {idx + 1}</span>
                    )}
                  </div>
                  <div className="font-mono">Page {idx + 1} · {deg}°</div>
                  <div className="flex justify-center gap-1">
                    <button type="button" onClick={() => setRotations((r) => r.map((v, i) => (i === idx ? (v + 90) % 360 : v)))} className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">+90°</button>
                    <button type="button" onClick={() => setRotations((r) => r.map((v, i) => (i === idx ? (v + 180) % 360 : v)))} className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">180°</button>
                    <button type="button" onClick={() => setRotations((r) => r.map((v, i) => (i === idx ? (v + 270) % 360 : v)))} className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">270°</button>
                  </div>
                </div>
              ))}
            </div>
            <button type="button" onClick={saveRotated} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Export Rotated PDF</button>
          </>
        )}
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #107 PDF Page Organiser
export const PdfPageOrganiserB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [pages, setPages] = useState<Array<{origIndex: number; selected: boolean}>>([]);
  const [history, setHistory] = useState<Array<Array<{origIndex: number; selected: boolean}>>>([]);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [status, setStatus] = useState('');

  const onFiles = async (files: File[]) => {
    const f = files[0];
    const chk = await validateUploadedFile(f, ['pdf']);
    if (!chk.ok) { setStatus(chk.error); return; }
    const buf = new Uint8Array(await f.arrayBuffer());
    const doc = await PDFDocument.load(buf);
    setFile(f); setBytes(buf); setHistory([]);
    setPages(doc.getPageIndices().map((i) => ({origIndex: i, selected: false})));
    setStatus('Rendering thumbnails...');
    setThumbs(await renderThumbnailsFromBytes(buf, 60));
    setStatus(`Loaded ${doc.getPageCount()} pages. Drag thumbnails or use buttons to reorder/duplicate/delete.`);
  };

  const commit = (next: Array<{origIndex: number; selected: boolean}>) => {
    setHistory((h) => [...h.slice(-15), pages]);
    setPages(next);
  };

  const move = (from: number, to: number) => {
    if (to < 0 || to >= pages.length || from === to) return;
    const copy = [...pages];
    const [item] = copy.splice(from, 1);
    copy.splice(to, 0, item);
    commit(copy);
  };

  const deleteSelected = () => {
    const rem = pages.filter((p) => !p.selected);
    if (!rem.length) { setStatus('Cannot delete all pages.'); return; }
    commit(rem);
  };

  const duplicateSelected = () => {
    const out: Array<{origIndex: number; selected: boolean}> = [];
    pages.forEach((p) => {
      out.push({...p, selected: false});
      if (p.selected) out.push({origIndex: p.origIndex, selected: false});
    });
    commit(out);
  };

  const exportPdf = async () => {
    if (!bytes || !file || !pages.length) return;
    const src = await PDFDocument.load(bytes);
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, pages.map((p) => p.origIndex));
    copied.forEach((p) => out.addPage(p));
    const saved = await out.save();
    downloadBlob(new Blob([saved as BlobPart], {type: 'application/pdf'}), sanitizeFilename(`organised-${file.name}`));
    setStatus(`Exported ${pages.length} organised page(s).`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="application/pdf,.pdf" label="Drop PDF to reorder, duplicate, or delete pages" onFiles={onFiles} />
        {pages.length > 0 && (
          <>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={duplicateSelected} disabled={!pages.some((p) => p.selected)} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40">Duplicate Selected</button>
              <button type="button" onClick={deleteSelected} disabled={!pages.some((p) => p.selected)} className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-600 disabled:opacity-40">Delete Selected</button>
              <button type="button" onClick={() => history.length && (setPages(history[history.length - 1]), setHistory((h) => h.slice(0, -1)))} disabled={!history.length} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40">Undo</button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
              {pages.map((p, idx) => (
                <div
                  key={`${p.origIndex}-${idx}`}
                  draggable
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => { if (dragIdx !== null) move(dragIdx, idx); setDragIdx(null); }}
                  className={`p-2 rounded-lg border space-y-1.5 cursor-move ${p.selected ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/20' : 'border-slate-200 dark:border-slate-800'}`}
                >
                  <label className="flex items-center justify-between font-mono text-[11px]">
                    <span>#{idx + 1} (Orig {p.origIndex + 1})</span>
                    <input type="checkbox" checked={p.selected} onChange={(e) => setPages((arr) => arr.map((x, i) => (i === idx ? {...x, selected: e.target.checked} : x)))} />
                  </label>
                  {thumbs[p.origIndex] && <img src={thumbs[p.origIndex]} alt={`Page ${p.origIndex + 1}`} className="w-full h-24 object-contain bg-slate-100 dark:bg-slate-950 rounded" />}
                  <div className="flex justify-between gap-1">
                    <button type="button" onClick={() => move(idx, idx - 1)} disabled={idx === 0} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 disabled:opacity-30">←</button>
                    <button type="button" onClick={() => commit([...pages.slice(0, idx + 1), {origIndex: p.origIndex, selected: false}, ...pages.slice(idx + 1)])} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">+</button>
                    <button type="button" onClick={() => move(idx, idx + 1)} disabled={idx === pages.length - 1} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 disabled:opacity-30">→</button>
                    <button type="button" onClick={() => pages.length > 1 && commit(pages.filter((_, i) => i !== idx))} className="px-2 py-0.5 rounded text-rose-600">×</button>
                  </div>
                </div>
              ))}
            </div>
            <button type="button" onClick={exportPdf} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Export Organised PDF ({pages.length} pages)</button>
          </>
        )}
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #108 PDF Page Extractor & #109 PDF Page Deleter
export const PdfPageSubsetB2Tool: React.FC<ToolComponentProps & {mode: 'extract' | 'delete'}> = ({tool, onBack, onSelectSuite, mode}) => {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [rangeText, setRangeText] = useState('');
  const [status, setStatus] = useState('');
  const [err, setErr] = useState('');

  const onFiles = async (files: File[]) => {
    const f = files[0];
    setErr(''); setStatus('');
    const chk = await validateUploadedFile(f, ['pdf']);
    if (!chk.ok) { setErr(chk.error); return; }
    const buf = new Uint8Array(await f.arrayBuffer());
    const doc = await PDFDocument.load(buf);
    setFile(f); setBytes(buf);
    setSelected(new Set([0]));
    setRangeText('1');
    setThumbs(await renderThumbnailsFromBytes(buf, 60));
    setStatus(`Loaded ${doc.getPageCount()} pages. Original file remains unmodified.`);
  };

  const applyRange = () => {
    if (!thumbs.length) return;
    const indices = parsePageRange(rangeText, thumbs.length);
    setSelected(new Set(indices));
  };

  const exportResult = async () => {
    if (!bytes || !file) return;
    const src = await PDFDocument.load(bytes);
    const total = src.getPageCount();
    const keepIndices = mode === 'extract'
      ? Array.from(selected).sort((a, b) => a - b)
      : Array.from({length: total}, (_, i) => i).filter((i) => !selected.has(i));

    if (!keepIndices.length) {
      setErr(mode === 'extract' ? 'Select at least 1 page to extract.' : 'Cannot delete every page in the PDF.');
      return;
    }
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, keepIndices);
    copied.forEach((p) => out.addPage(p));
    const saved = await out.save();
    downloadBlob(
      new Blob([saved as BlobPart], {type: 'application/pdf'}),
      sanitizeFilename(`${mode === 'extract' ? 'extracted' : 'cleaned'}-${file.name}`)
    );
    setStatus(`Exported ${keepIndices.length} page(s) (${formatBytes(saved.byteLength)}).`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="application/pdf,.pdf" label={`Drop PDF to ${mode === 'extract' ? 'extract selected pages' : 'delete unwanted pages'}`} onFiles={onFiles} />
        {err && <p className="text-rose-600">{err}</p>}
        {thumbs.length > 0 && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <input type="text" value={rangeText} onChange={(e) => setRangeText(e.target.value)} placeholder="e.g. 1-3, 5" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="button" onClick={applyRange} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Select Range</button>
              <span className="font-mono text-slate-500">
                {mode === 'extract'
                  ? `Extracting ${selected.size} of ${thumbs.length} pages`
                  : `Deleting ${selected.size} · Keeping ${thumbs.length - selected.size} pages`}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
              {thumbs.map((t, idx) => {
                const isSel = selected.has(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelected((prev) => { const n = new Set(prev); if (n.has(idx)) n.delete(idx); else n.add(idx); return n; })}
                    className={`p-2 rounded-lg border text-center space-y-1 ${isSel ? (mode === 'delete' ? 'border-rose-500 bg-rose-50/40 dark:bg-rose-950/20' : 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/20') : 'border-slate-200 dark:border-slate-800'}`}
                  >
                    <img src={t} alt={`Page ${idx + 1}`} className={`w-full h-24 object-contain rounded ${isSel && mode === 'delete' ? 'opacity-45' : ''}`} />
                    <div className="font-mono text-[11px]">Page {idx + 1} {isSel ? (mode === 'delete' ? '(Delete)' : '(Keep)') : ''}</div>
                  </button>
                );
              })}
            </div>
            <button type="button" onClick={exportResult} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
              {mode === 'extract' ? 'Extract Selected Pages → PDF' : 'Remove Selected & Export Remaining PDF'}
            </button>
          </>
        )}
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};
