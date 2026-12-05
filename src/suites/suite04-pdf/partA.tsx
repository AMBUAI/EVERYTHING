import React, {useEffect, useRef, useState} from 'react';
import {PDFDocument, degrees} from 'pdf-lib';
import JSZip from 'jszip';
import {FileDropZone} from '../../components/ui/FileDropZone';
import {ToolShell} from '../../components/ui/ToolShell';
import {sanitizeFilename, validateUploadedFile} from '../../utils/fileValidation';
import {downloadBlob, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {loadPdfJsDoc, parsePageRange, renderPdfPageToCanvas} from './pdfShared';

export const PdfViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [numPages, setNumPages] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [scale, setScale] = useState(1.3);
  const [err, setErr] = useState('');
  const [needsPassword, setNeedsPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [rawBytes, setRawBytes] = useState<Uint8Array | null>(null);
  const [exportStatus, setExportStatus] = useState('');
  const docRef = useRef<Awaited<ReturnType<typeof loadPdfJsDoc>> | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const openWithBytes = async (buf: Uint8Array, pw?: string) => {
    setErr('');
    setExportStatus('');
    try {
      const doc = await loadPdfJsDoc(buf, pw || undefined);
      docRef.current = doc;
      setNeedsPassword(false);
      setNumPages(doc.numPages);
      setPageNum(1);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Unable to open PDF';
      if (/password/i.test(msg) || (e as {name?: string})?.name === 'PasswordException') {
        setNeedsPassword(true);
        setErr(pw ? 'Incorrect PDF password. Please verify and try again.' : 'This PDF requires an authorized password to open.');
      } else {
        setErr(msg);
      }
    }
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const buf = new Uint8Array(await f.arrayBuffer());
    setRawBytes(buf);
    setPassword('');
    await openWithBytes(buf);
  };

  const exportUnlockedCopy = async () => {
    if (!docRef.current) return;
    setExportStatus('Rendering authorized unlocked pages into a clean PDF...');
    const outPdf = await PDFDocument.create();
    for (let i = 1; i <= docRef.current.numPages; i++) {
      const p = await docRef.current.getPage(i);
      const cv = document.createElement('canvas');
      await renderPdfPageToCanvas(p, cv, 1.5);
      const pngBytes = await new Promise<ArrayBuffer>((res) =>
        cv.toBlob(async (b) => res(await b!.arrayBuffer()), 'image/png')
      );
      const img = await outPdf.embedPng(pngBytes);
      const vp = p.getViewport({scale: 1});
      outPdf.addPage([vp.width, vp.height]).drawImage(img, {x: 0, y: 0, width: vp.width, height: vp.height});
    }
    const bytes = await outPdf.save();
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'unlocked-authorized.pdf');
    setExportStatus('Unlocked copy downloaded.');
  };

  useEffect(() => {
    if (!docRef.current || !canvasRef.current || numPages === 0) return;
    let active = true;
    (async () => {
      const page = await docRef.current!.getPage(pageNum);
      if (active && canvasRef.current) await renderPdfPageToCanvas(page, canvasRef.current, scale);
    })();
    return () => { active = false; };
  }, [pageNum, scale, numPages]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="application/pdf" onChange={(e) => onFile(e.target.files?.[0])} className="text-xs" />
        {needsPassword && rawBytes && (
          <div className="flex flex-wrap gap-2 items-center p-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-xs">
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Authorized PDF password..." className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={() => openWithBytes(rawBytes, password)} className="h-9 px-3.5 rounded bg-blue-600 text-white font-medium">Unlock & Open</button>
          </div>
        )}
        {err && <p className="text-xs text-rose-600">{err}</p>}
        {numPages > 0 && (
          <>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button type="button" disabled={pageNum <= 1} onClick={() => setPageNum((p) => p - 1)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Prev</button>
              <span className="font-mono">Page {pageNum} / {numPages}</span>
              <button type="button" disabled={pageNum >= numPages} onClick={() => setPageNum((p) => p + 1)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Next</button>
              <button type="button" onClick={() => setScale((s) => Math.max(0.6, s - 0.2))} className="px-2.5 py-1.5 rounded bg-slate-100 dark:bg-slate-800">−</button>
              <span className="font-mono">{Math.round(scale * 100)}%</span>
              <button type="button" onClick={() => setScale((s) => Math.min(2.5, s + 0.2))} className="px-2.5 py-1.5 rounded bg-slate-100 dark:bg-slate-800">+</button>
              {password && (
                <button type="button" onClick={exportUnlockedCopy} className="ml-auto px-3 py-1.5 rounded bg-emerald-600 text-white font-medium">Save Unlocked Copy</button>
              )}
            </div>
            {exportStatus && <p className="text-xs font-mono text-slate-500">{exportStatus}</p>}
            <div className="overflow-auto max-h-[560px] rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-3 flex justify-center">
              <canvas ref={canvasRef} className="shadow-sm bg-white" />
            </div>
          </>
        )}
      </div>
    </ToolShell>
  );
};

export const PdfMergerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<Array<{file: File; pages: number}>>([]);
  const [status, setStatus] = useState('');

  const addFiles = async (incoming: File[]) => {
    const valid: Array<{file: File; pages: number}> = [];
    for (const f of incoming) {
      const chk = await validateUploadedFile(f, ['pdf']);
      if (!chk.ok) {
        setStatus(chk.error);
        continue;
      }
      try {
        const doc = await PDFDocument.load(await f.arrayBuffer(), {ignoreEncryption: true});
        valid.push({file: f, pages: doc.getPageCount()});
      } catch {
        setStatus(`Could not inspect "${f.name}" as a readable PDF.`);
      }
    }
    if (valid.length) setItems((prev) => [...prev, ...valid]);
  };

  const move = (idx: number, dir: -1 | 1) => {
    const next = [...items];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setItems(next);
  };

  const merge = async () => {
    if (items.length < 2) return;
    setStatus('Merging PDFs locally...');
    try {
      const merged = await PDFDocument.create();
      for (const it of items) {
        const src = await PDFDocument.load(await it.file.arrayBuffer());
        const pages = await merged.copyPages(src, src.getPageIndices());
        pages.forEach((p) => merged.addPage(p));
      }
      const bytes = await merged.save();
      downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), sanitizeFilename(`merged-${items.length}-docs.pdf`));
      setStatus(`Merged ${items.length} PDFs (${merged.getPageCount()} pages, ${formatBytes(bytes.byteLength)}).`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Merge failed');
    }
  };

  const totalPages = items.reduce((s, it) => s + it.pages, 0);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <FileDropZone accept="application/pdf,.pdf" multiple label="Drop 2 or more PDFs to merge in order" onFiles={addFiles} />
        {items.length > 0 && (
          <div className="space-y-1.5">
            {items.map((it, i) => (
              <div key={`${it.file.name}-${i}`} className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
                <span className="truncate font-medium">{i + 1}. {it.file.name} · <span className="font-mono text-slate-500">{it.pages}p · {formatBytes(it.file.size)}</span></span>
                <div className="flex gap-1 shrink-0">
                  <button type="button" onClick={() => move(i, -1)} className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">↑</button>
                  <button type="button" onClick={() => move(i, 1)} className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">↓</button>
                  <button type="button" onClick={() => setItems((p) => p.filter((_, idx) => idx !== i))} className="px-2 py-1 rounded text-rose-600">×</button>
                </div>
              </div>
            ))}
          </div>
        )}
        <button type="button" disabled={items.length < 2} onClick={merge} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold">
          Merge {items.length} PDFs ({totalPages} pages)
        </button>
        {status && <p className="text-xs font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

export const PdfSplitterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [range, setRange] = useState('1-2');
  const [msg, setMsg] = useState('');

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setFile(f);
    const doc = await PDFDocument.load(await f.arrayBuffer());
    setPageCount(doc.getPageCount());
    setRange(`1-${Math.min(2, doc.getPageCount())}`);
  };

  const extract = async () => {
    if (!file) return;
    const src = await PDFDocument.load(await file.arrayBuffer());
    const indices = parsePageRange(range, src.getPageCount());
    if (!indices.length) { setMsg('No valid pages in range.'); return; }
    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, indices);
    pages.forEach((p) => out.addPage(p));
    const bytes = await out.save();
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'extracted-pages.pdf');
    setMsg(`Extracted ${indices.length} page(s).`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="application/pdf" onChange={(e) => onFile(e.target.files?.[0])} className="text-xs" />
        {pageCount > 0 && (
          <>
            <div className="text-xs font-mono">Total pages: {pageCount}</div>
            <div>
              <label className="block text-xs font-medium mb-1">Page ranges (e.g. 1-3, 5, 7-8)</label>
              <input type="text" value={range} onChange={(e) => setRange(e.target.value)} className="w-full sm:w-72 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
            </div>
            <button type="button" onClick={extract} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">Extract Selected Pages</button>
          </>
        )}
        {msg && <p className="text-xs font-mono text-slate-500">{msg}</p>}
      </div>
    </ToolShell>
  );
};

export const PdfOrganizerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<Array<{origIndex: number; rot: number}>>([]);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setFile(f);
    const doc = await PDFDocument.load(await f.arrayBuffer());
    setPages(doc.getPageIndices().map((i) => ({origIndex: i, rot: 0})));
  };

  const saveOrganized = async () => {
    if (!file || !pages.length) return;
    const src = await PDFDocument.load(await file.arrayBuffer());
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, pages.map((p) => p.origIndex));
    copied.forEach((p, idx) => {
      if (pages[idx].rot) p.setRotation(degrees((p.getRotation().angle + pages[idx].rot) % 360));
      out.addPage(p);
    });
    const bytes = await out.save();
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'organized.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="application/pdf" onChange={(e) => onFile(e.target.files?.[0])} className="text-xs" />
        {pages.length > 0 && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {pages.map((p, idx) => (
                <div key={`${p.origIndex}-${idx}`} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-2">
                  <div className="font-mono font-bold">Page {p.origIndex + 1} ({p.rot}°)</div>
                  <div className="flex flex-wrap gap-1">
                    <button type="button" onClick={() => setPages((arr) => arr.map((x, i) => (i === idx ? {...x, rot: (x.rot + 90) % 360} : x)))} className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">↻ 90°</button>
                    <button type="button" disabled={idx === 0} onClick={() => setPages((arr) => { const c = [...arr]; [c[idx - 1], c[idx]] = [c[idx], c[idx - 1]]; return c; })} className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 disabled:opacity-30">←</button>
                    <button type="button" disabled={idx === pages.length - 1} onClick={() => setPages((arr) => { const c = [...arr]; [c[idx + 1], c[idx]] = [c[idx], c[idx + 1]]; return c; })} className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 disabled:opacity-30">→</button>
                    <button type="button" onClick={() => setPages((arr) => arr.filter((_, i) => i !== idx))} className="px-2 py-1 rounded text-rose-600">Del</button>
                  </div>
                </div>
              ))}
            </div>
            <button type="button" onClick={saveOrganized} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">Export Organized PDF</button>
          </>
        )}
      </div>
    </ToolShell>
  );
};

export const PdfCropResizeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [preset, setPreset] = useState<'a4' | 'letter' | 'legal'>('a4');
  const [marginPt, setMarginPt] = useState(0);

  const apply = async () => {
    if (!file) return;
    const sizes = {a4: [595.28, 841.89], letter: [612, 792], legal: [612, 1008]};
    const [tw, th] = sizes[preset];
    const src = await PDFDocument.load(await file.arrayBuffer());
    const out = await PDFDocument.create();
    for (const p of src.getPages()) {
      const embedded = await out.embedPage(p);
      const np = out.addPage([tw, th]);
      const scale = Math.min((tw - marginPt * 2) / embedded.width, (th - marginPt * 2) / embedded.height);
      const dw = embedded.width * scale;
      const dh = embedded.height * scale;
      np.drawPage(embedded, {x: (tw - dw) / 2, y: (th - dh) / 2, width: dw, height: dh});
    }
    const bytes = await out.save();
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `resized-${preset}.pdf`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} className="text-xs" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div><label>Target Page Size</label><select value={preset} onChange={(e) => setPreset(e.target.value as typeof preset)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="a4">A4 (595 × 842 pt)</option><option value="letter">US Letter (612 × 792 pt)</option><option value="legal">US Legal (612 × 1008 pt)</option></select></div>
          <div><label>Margin Inset (pt)</label><input type="number" min={0} max={120} value={marginPt} onChange={(e) => setMarginPt(Number(e.target.value))} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        <button type="button" disabled={!file} onClick={apply} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold">Resize & Download PDF</button>
      </div>
    </ToolShell>
  );
};

export const PdfCompressorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<'lossless-rewrite' | 'low' | 'medium' | 'high'>('medium');
  const [scale, setScale] = useState(1.1);
  const [quality, setQuality] = useState(0.65);
  const [stripMetadata, setStripMetadata] = useState(true);
  const [progress, setProgress] = useState('');
  const [warning, setWarning] = useState('');
  const [outSize, setOutSize] = useState<number | null>(null);
  const cancelRef = useRef(false);

  const applyPreset = (p: typeof mode) => {
    setMode(p);
    if (p === 'low') { setScale(1.4); setQuality(0.8); }
    else if (p === 'medium') { setScale(1.1); setQuality(0.62); }
    else if (p === 'high') { setScale(0.8); setQuality(0.42); }
  };

  const compress = async () => {
    if (!file) return;
    cancelRef.current = false;
    setOutSize(null);
    setWarning('');
    const bytes = new Uint8Array(await file.arrayBuffer());

    let resultBytes: Uint8Array;
    if (mode === 'lossless-rewrite') {
      setProgress('Re-serializing PDF object streams cleanly without rasterizing...');
      const doc = await PDFDocument.load(bytes);
      if (stripMetadata) {
        doc.setTitle('');
        doc.setAuthor('');
        doc.setSubject('');
        doc.setKeywords([]);
        doc.setCreator('');
        doc.setProducer('');
      }
      resultBytes = await doc.save({useObjectStreams: true});
    } else {
      const doc = await loadPdfJsDoc(bytes);
      const outPdf = await PDFDocument.create();
      if (!stripMetadata) {
        try {
          const srcMeta = await PDFDocument.load(bytes, {ignoreEncryption: true});
          if (srcMeta.getTitle()) outPdf.setTitle(srcMeta.getTitle()!);
          if (srcMeta.getAuthor()) outPdf.setAuthor(srcMeta.getAuthor()!);
          if (srcMeta.getSubject()) outPdf.setSubject(srcMeta.getSubject()!);
        } catch {
          // Ignore unreadable metadata cleanly
        }
      }
      for (let i = 1; i <= doc.numPages; i++) {
        if (cancelRef.current) { setProgress('Cancelled.'); return; }
        setProgress(`Rasterizing & recompressing page ${i} of ${doc.numPages}...`);
        const page = await doc.getPage(i);
        const cv = document.createElement('canvas');
        await renderPdfPageToCanvas(page, cv, scale);
        const jpgDataUrl = cv.toDataURL('image/jpeg', quality);
        const jpgBytes = await fetch(jpgDataUrl).then((r) => r.arrayBuffer());
        const img = await outPdf.embedJpg(jpgBytes);
        const vp = page.getViewport({scale: 1});
        outPdf.addPage([vp.width, vp.height]).drawImage(img, {x: 0, y: 0, width: vp.width, height: vp.height});
      }
      resultBytes = await outPdf.save();
    }

    setOutSize(resultBytes.byteLength);
    if (resultBytes.byteLength >= file.size) {
      setWarning(`Note: Output (${formatBytes(resultBytes.byteLength)}) is not smaller than input (${formatBytes(file.size)}) — this PDF is already tightly compressed or rasterization increased byte size.`);
    }
    downloadBlob(new Blob([resultBytes as BlobPart], {type: 'application/pdf'}), sanitizeFilename(`compressed-${file.name}`));
    const deltaPct = (((file.size - resultBytes.byteLength) / Math.max(1, file.size)) * 100).toFixed(1);
    setProgress(`Done! ${formatBytes(file.size)} -> ${formatBytes(resultBytes.byteLength)} (${Number(deltaPct) >= 0 ? `-${deltaPct}%` : `+${Math.abs(Number(deltaPct))}%`})`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Lossless structure rewrite trims unused/redundant PDF objects while preserving vector text; Low/Medium/High compression presets rasterize pages into controlled JPEG streams.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <FileDropZone
          accept="application/pdf,.pdf"
          label="Drop PDF to compress"
          onFiles={async (files) => {
            const f = files[0];
            const chk = await validateUploadedFile(f, ['pdf']);
            if (!chk.ok) { setProgress(chk.error); return; }
            setFile(f);
            setProgress(`Loaded ${f.name} (${formatBytes(f.size)})`);
            setWarning('');
          }}
        />
        <div className="flex flex-wrap gap-2 text-xs">
          {([
            ['lossless-rewrite', 'Lossless Rewrite (Keep Text)'],
            ['low', 'Low Compression (High Quality)'],
            ['medium', 'Medium Compression'],
            ['high', 'High Compression (Smallest)'],
          ] as const).map(([k, lbl]) => (
            <button key={k} type="button" onClick={() => applyPreset(k)} className={`px-3 py-1.5 rounded-lg font-medium ${mode === k ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>
              {lbl}
            </button>
          ))}
        </div>
        {mode !== 'lossless-rewrite' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div><label>Render Scale ({scale.toFixed(1)}×)</label><input type="range" min={0.6} max={2} step={0.1} value={scale} onChange={(e) => setScale(Number(e.target.value))} className="w-full" /></div>
            <div><label>JPEG Quality ({Math.round(quality * 100)}%)</label><input type="range" min={0.25} max={0.95} step={0.05} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="w-full" /></div>
          </div>
        )}
        <label className="inline-flex items-center gap-2 text-xs">
          <input type="checkbox" checked={stripMetadata} onChange={(e) => setStripMetadata(e.target.checked)} />
          Remove unnecessary metadata (Title, Author, Subject, Keywords, Creator)
        </label>
        <div className="flex gap-2">
          <button type="button" disabled={!file} onClick={compress} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold">Compress PDF</button>
          <button type="button" onClick={() => { cancelRef.current = true; }} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs">Cancel</button>
        </div>
        {warning && <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-xs">{warning}</div>}
        {progress && <p className="text-xs font-mono text-slate-600 dark:text-slate-400">{progress}{outSize ? '' : ''}</p>}
      </div>
    </ToolShell>
  );
};

export const PdfExtractTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [textOut, setTextOut] = useState('');
  const [busy, setBusy] = useState(false);

  const onFile = async (f: File | undefined, exportImages: boolean) => {
    if (!f) return;
    setBusy(true);
    try {
      const doc = await loadPdfJsDoc(new Uint8Array(await f.arrayBuffer()));
      if (!exportImages) {
        const chunks: string[] = [];
        for (let i = 1; i <= doc.numPages; i++) {
          const p = await doc.getPage(i);
          const tc = await p.getTextContent();
          chunks.push(`--- Page ${i} ---\n` + tc.items.map((it) => ('str' in it ? it.str : '')).join(' '));
        }
        setTextOut(chunks.join('\n\n'));
      } else {
        const zip = new JSZip();
        for (let i = 1; i <= doc.numPages; i++) {
          const p = await doc.getPage(i);
          const cv = document.createElement('canvas');
          await renderPdfPageToCanvas(p, cv, 1.5);
          const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, 'image/png'));
          if (blob) zip.file(`page-${i}.png`, blob);
        }
        downloadBlob(await zip.generateAsync({type: 'blob'}), 'pdf-pages-png.zip');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={textOut}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div><label className="block font-medium mb-1">Extract Text from PDF</label><input type="file" accept="application/pdf" onChange={(e) => onFile(e.target.files?.[0], false)} /></div>
          <div><label className="block font-medium mb-1">Export All Pages as PNG ZIP</label><input type="file" accept="application/pdf" onChange={(e) => onFile(e.target.files?.[0], true)} /></div>
        </div>
        {busy && <p className="text-xs font-mono text-blue-600">Working locally...</p>}
        {textOut && <textarea rows={10} readOnly value={textOut} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs" />}
      </div>
    </ToolShell>
  );
};
