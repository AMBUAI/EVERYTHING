import React, {useEffect, useRef, useState} from 'react';
import {PDFDocument, StandardFonts, degrees, rgb} from 'pdf-lib';
import {FileDropZone} from '../../components/ui/FileDropZone';
import {ToolShell} from '../../components/ui/ToolShell';
import {sanitizeFilename, stripExtension, validateUploadedFile} from '../../utils/fileValidation';
import {downloadBlob, downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {encryptPdfRc4128, matchStandardPageSize, validateAndAttemptSafePdfRepair} from './pdfEngines';
import {loadPdfJsDoc, parsePageRange, renderPdfPageToCanvas} from './pdfShared';

function hexToRgb01(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2) || '00', 16) / 255;
  const g = parseInt(clean.slice(2, 4) || '00', 16) / 255;
  const b = parseInt(clean.slice(4, 6) || '00', 16) / 255;
  return [r, g, b];
}

// #110 PDF Page Numbering
export const PdfPageNumberingB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [startNum, setStartNum] = useState(1);
  const [position, setPosition] = useState<'tl' | 'tc' | 'tr' | 'bl' | 'bc' | 'br'>('bc');
  const [fontSize, setFontSize] = useState(11);
  const [color, setColor] = useState('#1e293b');
  const [prefix, setPrefix] = useState('Page ');
  const [suffix, setSuffix] = useState('');
  const [range, setRange] = useState('all');
  const [status, setStatus] = useState('');

  const onFiles = async (files: File[]) => {
    const f = files[0];
    const chk = await validateUploadedFile(f, ['pdf']);
    if (!chk.ok) { setStatus(chk.error); return; }
    const buf = new Uint8Array(await f.arrayBuffer());
    const doc = await PDFDocument.load(buf);
    setFile(f); setBytes(buf); setNumPages(doc.getPageCount());
    setRange(`1-${doc.getPageCount()}`);
    setStatus(`Loaded ${doc.getPageCount()} pages.`);
  };

  const apply = async () => {
    if (!bytes || !file) return;
    const doc = await PDFDocument.load(bytes);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const pages = doc.getPages();
    const targetIndices = range.trim().toLowerCase() === 'all'
      ? pages.map((_, i) => i)
      : parsePageRange(range, pages.length);
    const [r, g, b] = hexToRgb01(color);

    targetIndices.forEach((idx, seq) => {
      const p = pages[idx];
      const {width, height} = p.getSize();
      const label = `${prefix}${startNum + seq}${suffix}`;
      const lw = font.widthOfTextAtSize(label, fontSize);
      const margin = 24;
      const x = position.endsWith('l') ? margin : position.endsWith('r') ? width - margin - lw : (width - lw) / 2;
      const y = position.startsWith('t') ? height - margin - fontSize : margin;
      p.drawText(label, {x, y, size: fontSize, font, color: rgb(r, g, b)});
    });

    const out = await doc.save();
    downloadBlob(new Blob([out as BlobPart], {type: 'application/pdf'}), sanitizeFilename(`numbered-${file.name}`));
    setStatus(`Added page numbers to ${targetIndices.length} page(s).`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="application/pdf,.pdf" label="Drop PDF to add customizable page numbers" onFiles={onFiles} />
        {numPages > 0 && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div><label>Start Number</label><input type="number" min={0} value={startNum} onChange={(e) => setStartNum(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
              <div>
                <label>Position (6 Zones)</label>
                <select value={position} onChange={(e) => setPosition(e.target.value as typeof position)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="tl">Top Left</option><option value="tc">Top Center</option><option value="tr">Top Right</option>
                  <option value="bl">Bottom Left</option><option value="bc">Bottom Center</option><option value="br">Bottom Right</option>
                </select>
              </div>
              <div><label>Font Size (pt)</label><input type="number" min={7} max={36} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
              <div><label>Colour</label><input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="w-full h-9 mt-1 rounded border border-slate-300 dark:border-slate-700" /></div>
              <div><label>Prefix</label><input type="text" value={prefix} onChange={(e) => setPrefix(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
              <div><label>Suffix</label><input type="text" value={suffix} onChange={(e) => setSuffix(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
              <div className="sm:col-span-2"><label>Pages (`all` or `1-5, 8`)</label><input type="text" value={range} onChange={(e) => setRange(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
            </div>
            <button type="button" onClick={apply} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Apply Page Numbers & Download PDF</button>
          </>
        )}
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #111 PDF Watermark Tool
export const PdfWatermarkB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [previewPage, setPreviewPage] = useState(1);
  const [wmType, setWmType] = useState<'text' | 'image'>('text');
  const [text, setText] = useState('CONFIDENTIAL');
  const [imgFile, setImgFile] = useState<File | null>(null);
  const [imgPreviewEl, setImgPreviewEl] = useState<HTMLImageElement | null>(null);
  const [pos, setPos] = useState<'center' | 'tl' | 'tr' | 'bl' | 'br'>('center');
  const [opacity, setOpacity] = useState(0.3);
  const [rotation, setRotation] = useState(35);
  const [size, setSize] = useState(48);
  const [color, setColor] = useState('#64748b');
  const [range, setRange] = useState('all');
  const [status, setStatus] = useState('');
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  const onFiles = async (files: File[]) => {
    const f = files[0];
    const chk = await validateUploadedFile(f, ['pdf']);
    if (!chk.ok) { setStatus(chk.error); return; }
    const buf = new Uint8Array(await f.arrayBuffer());
    const doc = await PDFDocument.load(buf);
    setFile(f); setBytes(buf);
    setNumPages(doc.getPageCount());
    setPreviewPage(1);
    setRange(`1-${doc.getPageCount()}`);
    setStatus(`Loaded ${doc.getPageCount()} pages.`);
  };

  useEffect(() => {
    if (!imgFile) { setImgPreviewEl(null); return; }
    const u = URL.createObjectURL(imgFile);
    const img = new Image();
    img.onload = () => setImgPreviewEl(img);
    img.src = u;
    return () => URL.revokeObjectURL(u);
  }, [imgFile]);

  useEffect(() => {
    if (!bytes || !previewCanvasRef.current || numPages === 0) return;
    let active = true;
    (async () => {
      const doc = await loadPdfJsDoc(bytes);
      const page = await doc.getPage(Math.max(1, Math.min(numPages, previewPage)));
      const cv = previewCanvasRef.current;
      if (!active || !cv) return;
      const vp1 = page.getViewport({scale: 1});
      const renderScale = 0.85;
      await renderPdfPageToCanvas(page, cv, renderScale);
      if (!active) return;

      const ctx = cv.getContext('2d');
      if (!ctx) return;
      const sx = cv.width / vp1.width;
      const sy = cv.height / vp1.height;

      const drawWatermarkPreview = (wItem: number, hItem: number, paint: (cx: number, cy: number) => void) => {
        const margin = 36;
        const pdfX = pos === 'tl' || pos === 'bl' ? margin : pos === 'tr' || pos === 'br' ? vp1.width - wItem - margin : (vp1.width - wItem) / 2;
        const pdfY = pos === 'tl' || pos === 'tr' ? vp1.height - hItem - margin : pos === 'bl' || pos === 'br' ? margin : (vp1.height - hItem) / 2;
        const cx = (pdfX + wItem / 2) * sx;
        const cy = cv.height - (pdfY + hItem / 2) * sy;
        ctx.save();
        ctx.globalAlpha = opacity;
        ctx.translate(cx, cy);
        ctx.rotate((-rotation * Math.PI) / 180);
        paint(wItem * sx, hItem * sy);
        ctx.restore();
      };

      if (wmType === 'text' && text.trim()) {
        ctx.font = `bold ${Math.round(size * sx)}px sans-serif`;
        const measuredW = ctx.measureText(text).width / sx;
        drawWatermarkPreview(measuredW, size, () => {
          ctx.fillStyle = color;
          ctx.font = `bold ${Math.round(size * sx)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(text, 0, 0);
        });
      } else if (wmType === 'image' && imgPreviewEl) {
        const iw = size * 3;
        const ih = (imgPreviewEl.naturalHeight / Math.max(1, imgPreviewEl.naturalWidth)) * iw;
        drawWatermarkPreview(iw, ih, (pw, ph) => {
          ctx.drawImage(imgPreviewEl, -pw / 2, -ph / 2, pw, ph);
        });
      }
    })();
    return () => { active = false; };
  }, [bytes, numPages, previewPage, wmType, text, imgPreviewEl, pos, opacity, rotation, size, color]);

  const apply = async () => {
    if (!bytes || !file) return;
    const doc = await PDFDocument.load(bytes);
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const pages = doc.getPages();
    const indices = range.trim().toLowerCase() === 'all' ? pages.map((_, i) => i) : parsePageRange(range, pages.length);

    let embeddedImg = null;
    if (wmType === 'image' && imgFile) {
      const chk = await validateUploadedFile(imgFile, ['png', 'jpeg']);
      if (!chk.ok) { setStatus(chk.error); return; }
      const ibuf = await imgFile.arrayBuffer();
      embeddedImg = chk.detected === 'png' ? await doc.embedPng(ibuf) : await doc.embedJpg(ibuf);
    }

    const [r, g, b] = hexToRgb01(color);
    for (const idx of indices) {
      const p = pages[idx];
      const {width, height} = p.getSize();
      const coords = (wItem: number, hItem: number) => {
        if (pos === 'tl') return {x: 36, y: height - hItem - 36};
        if (pos === 'tr') return {x: width - wItem - 36, y: height - hItem - 36};
        if (pos === 'bl') return {x: 36, y: 36};
        if (pos === 'br') return {x: width - wItem - 36, y: 36};
        return {x: (width - wItem) / 2, y: (height - hItem) / 2};
      };

      if (wmType === 'text' && text.trim()) {
        const tw = font.widthOfTextAtSize(text, size);
        const {x, y} = coords(tw, size);
        p.drawText(text, {x, y, size, font, color: rgb(r, g, b), opacity, rotate: degrees(rotation)});
      } else if (wmType === 'image' && embeddedImg) {
        const iw = size * 3;
        const ih = (embeddedImg.height / embeddedImg.width) * iw;
        const {x, y} = coords(iw, ih);
        p.drawImage(embeddedImg, {x, y, width: iw, height: ih, opacity, rotate: degrees(rotation)});
      }
    }
    const out = await doc.save();
    downloadBlob(new Blob([out as BlobPart], {type: 'application/pdf'}), sanitizeFilename(`watermarked-${file.name}`));
    setStatus(`Applied watermark to ${indices.length} page(s).`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="application/pdf,.pdf" label="Drop PDF to apply text or image watermark" onFiles={onFiles} />
        <div className="flex gap-2">
          <button type="button" onClick={() => setWmType('text')} className={`px-3 py-1.5 rounded-lg border font-medium ${wmType === 'text' ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>Text Watermark</button>
          <button type="button" onClick={() => setWmType('image')} className={`px-3 py-1.5 rounded-lg border font-medium ${wmType === 'image' ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>Image Watermark</button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {wmType === 'text' ? (
            <>
              <div><label>Watermark Text</label><input type="text" value={text} onChange={(e) => setText(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
              <div><label>Colour</label><input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="w-full h-9 mt-1 rounded border border-slate-300 dark:border-slate-700" /></div>
            </>
          ) : (
            <div className="sm:col-span-2"><label className="block mb-1">Watermark Image (PNG/JPEG)</label><input type="file" accept="image/png,image/jpeg" onChange={(e) => setImgFile(e.target.files?.[0] || null)} /></div>
          )}
          <div>
            <label>Position</label>
            <select value={pos} onChange={(e) => setPos(e.target.value as typeof pos)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="center">Center</option><option value="tl">Top Left</option><option value="tr">Top Right</option><option value="bl">Bottom Left</option><option value="br">Bottom Right</option>
            </select>
          </div>
          <div><label>Opacity ({Math.round(opacity * 100)}%)</label><input type="range" min={0.05} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="w-full mt-2" /></div>
          <div><label>Rotation ({rotation}°)</label><input type="range" min={-90} max={90} value={rotation} onChange={(e) => setRotation(Number(e.target.value))} className="w-full mt-2" /></div>
          <div><label>Scale / Font Size ({size})</label><input type="range" min={14} max={120} value={size} onChange={(e) => setSize(Number(e.target.value))} className="w-full mt-2" /></div>
          <div className="sm:col-span-3"><label>Target Pages (`all` or `1-3, 5`)</label><input type="text" value={range} onChange={(e) => setRange(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        {numPages > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Live Watermark Preview (Page {previewPage} / {numPages})</span>
              <div className="flex gap-1.5">
                <button type="button" disabled={previewPage <= 1} onClick={() => setPreviewPage((p) => p - 1)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Prev</button>
                <button type="button" disabled={previewPage >= numPages} onClick={() => setPreviewPage((p) => p + 1)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Next</button>
              </div>
            </div>
            <div className="overflow-auto max-h-96 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-3 flex justify-center">
              <canvas ref={previewCanvasRef} className="bg-white shadow max-w-full" />
            </div>
          </div>
        )}
        <button type="button" disabled={!bytes} onClick={apply} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Apply Watermark & Download PDF</button>
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #112 PDF Password Protector
export const PdfPasswordProtectorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [userPw, setUserPw] = useState('');
  const [ownerPw, setOwnerPw] = useState('');
  const [allowPrint, setAllowPrint] = useState(true);
  const [allowCopy, setAllowCopy] = useState(true);
  const [allowModify, setAllowModify] = useState(false);
  const [status, setStatus] = useState('');
  const [err, setErr] = useState('');

  const protect = async () => {
    setErr(''); setStatus('');
    if (!file || !userPw) { setErr('Upload a PDF and enter a password.'); return; }
    const chk = await validateUploadedFile(file, ['pdf']);
    if (!chk.ok) { setErr(chk.error); return; }

    try {
      setStatus('Encrypting PDF with ISO 32000-1 RC4-128 & verifying lock...');
      const raw = new Uint8Array(await file.arrayBuffer());
      const encrypted = await encryptPdfRc4128(raw, {
        userPassword: userPw,
        ownerPassword: ownerPw || userPw,
        allowPrint,
        allowCopy,
        allowModify,
      });

      // Verify with pdfjs-dist that opening WITHOUT password fails and WITH password succeeds
      let blockedWithoutPw = false;
      try {
        await loadPdfJsDoc(encrypted);
      } catch (verifyErr) {
        if (/password/i.test(String(verifyErr)) || (verifyErr as {name?: string})?.name === 'PasswordException') {
          blockedWithoutPw = true;
        }
      }
      if (!blockedWithoutPw) {
        setErr('Verification failed: output PDF opened without password. Download aborted.');
        return;
      }
      const verifiedDoc = await loadPdfJsDoc(encrypted, userPw);
      if (verifiedDoc.numPages < 1) {
        setErr('Verification failed: encrypted PDF did not report readable pages.');
        return;
      }

      downloadBlob(new Blob([encrypted as BlobPart], {type: 'application/pdf'}), sanitizeFilename(`protected-${file.name}`));
      setStatus(`Verified RC4-128 encryption (${verifiedDoc.numPages} pages). Password is never stored.`);
      setUserPw('');
      setOwnerPw('');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to encrypt this PDF.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Applies standard ISO 32000-1 Revision 3 (RC4-128) PDF encryption locally and verifies with pdf.js that the output rejects empty passwords before downloading. Passwords are never saved. Already-encrypted PDFs must be unlocked first.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="application/pdf,.pdf" label="Drop unencrypted PDF to password-protect" onFiles={(f) => setFile(f[0])} />
        {file && <div className="font-mono">Selected: <strong>{file.name}</strong> ({formatBytes(file.size)})</div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label>Document Open Password (required)</label><input type="password" value={userPw} onChange={(e) => setUserPw(e.target.value)} className="w-full h-9 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Permissions / Owner Password (optional)</label><input type="password" value={ownerPw} onChange={(e) => setOwnerPw(e.target.value)} className="w-full h-9 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        <div className="flex flex-wrap gap-4">
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={allowPrint} onChange={(e) => setAllowPrint(e.target.checked)} /> Allow Printing</label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={allowCopy} onChange={(e) => setAllowCopy(e.target.checked)} /> Allow Copying Text</label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={allowModify} onChange={(e) => setAllowModify(e.target.checked)} /> Allow Modifications</label>
        </div>
        {err && <p className="text-rose-600 font-medium">{err}</p>}
        <button type="button" disabled={!file || !userPw} onClick={protect} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Encrypt & Verify PDF</button>
        {status && <p className="font-mono text-emerald-700 dark:text-emerald-400">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #113 PDF Password Remover
export const PdfPasswordRemoverTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [progress, setProgress] = useState('');
  const [err, setErr] = useState('');
  const cancelRef = useRef(false);

  const unlockAndSave = async () => {
    setErr(''); setProgress('');
    if (!file || !password) { setErr('Select an encrypted PDF and enter the authorized password.'); return; }
    cancelRef.current = false;
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const doc = await loadPdfJsDoc(buf, password);
      const outPdf = await PDFDocument.create();
      for (let i = 1; i <= doc.numPages; i++) {
        if (cancelRef.current) { setProgress('Cancelled.'); return; }
        setProgress(`Decrypting & rendering authorized page ${i} / ${doc.numPages}...`);
        const page = await doc.getPage(i);
        const cv = document.createElement('canvas');
        await renderPdfPageToCanvas(page, cv, 1.8);
        const pngBytes = await new Promise<ArrayBuffer>((res) => cv.toBlob(async (b) => res(await b!.arrayBuffer()), 'image/png'));
        const img = await outPdf.embedPng(pngBytes);
        const vp = page.getViewport({scale: 1});
        outPdf.addPage([vp.width, vp.height]).drawImage(img, {x: 0, y: 0, width: vp.width, height: vp.height});
      }
      const unlockedBytes = await outPdf.save();
      // Verify output opens cleanly WITHOUT a password
      const verify = await PDFDocument.load(unlockedBytes);
      if (verify.isEncrypted || verify.getPageCount() !== doc.numPages) {
        setErr('Verification failed: decrypted output check did not succeed.');
        return;
      }
      downloadBlob(new Blob([unlockedBytes as BlobPart], {type: 'application/pdf'}), sanitizeFilename(`unlocked-${file.name}`));
      setProgress(`Verified unlocked PDF (${verify.getPageCount()} pages). Passwords are never stored.`);
      setPassword('');
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : '';
      if (/password/i.test(msg) || (e as {name?: string})?.name === 'PasswordException') {
        setErr('Incorrect password. Access denied.');
      } else {
        setErr(msg || 'Unable to decrypt PDF.');
      }
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Authorized decryption only — requires the document password. Does not perform password cracking or bypassing. Re-renders authorized pages into an unencrypted, printable PDF copy (interactive vector/form layers are flattened).">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="application/pdf,.pdf" label="Drop password-protected PDF" onFiles={(f) => { setFile(f[0]); setErr(''); setProgress(''); }} />
        {file && <div className="font-mono">Selected: <strong>{file.name}</strong> ({formatBytes(file.size)})</div>}
        <div>
          <label className="block font-medium mb-1">Authorized Document Password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full sm:w-80 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>
        {err && <p className="text-rose-600 font-medium">{err}</p>}
        <div className="flex gap-2">
          <button type="button" disabled={!file || !password} onClick={unlockAndSave} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Unlock & Download Copy</button>
          <button type="button" onClick={() => { cancelRef.current = true; }} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Cancel</button>
        </div>
        {progress && <p className="font-mono text-slate-600 dark:text-slate-300">{progress}</p>}
      </div>
    </ToolShell>
  );
};

// #114 PDF Metadata Editor
export const PdfMetadataEditorB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [meta, setMeta] = useState({title: '', author: '', subject: '', keywords: '', creator: '', producer: ''});
  const [status, setStatus] = useState('');

  const onFiles = async (files: File[]) => {
    const f = files[0];
    const chk = await validateUploadedFile(f, ['pdf']);
    if (!chk.ok) { setStatus(chk.error); return; }
    const doc = await PDFDocument.load(await f.arrayBuffer());
    setFile(f);
    setMeta({
      title: doc.getTitle() || '',
      author: doc.getAuthor() || '',
      subject: doc.getSubject() || '',
      keywords: doc.getKeywords() || '',
      creator: doc.getCreator() || '',
      producer: doc.getProducer() || '',
    });
    setStatus(`Loaded metadata from ${f.name}.`);
  };

  const saveMeta = async () => {
    if (!file) return;
    const doc = await PDFDocument.load(await file.arrayBuffer());
    doc.setTitle(meta.title);
    doc.setAuthor(meta.author);
    doc.setSubject(meta.subject);
    doc.setKeywords(meta.keywords.split(',').map((s) => s.trim()).filter(Boolean));
    doc.setCreator(meta.creator);
    doc.setProducer(meta.producer);
    const bytes = await doc.save();
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), sanitizeFilename(`meta-${file.name}`));
    setStatus('Saved updated metadata PDF.');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="application/pdf,.pdf" label="Drop PDF to edit metadata fields" onFiles={onFiles} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label>Title</label><input type="text" value={meta.title} onChange={(e) => setMeta({...meta, title: e.target.value})} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Author</label><input type="text" value={meta.author} onChange={(e) => setMeta({...meta, author: e.target.value})} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Subject</label><input type="text" value={meta.subject} onChange={(e) => setMeta({...meta, subject: e.target.value})} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Keywords (comma-separated)</label><input type="text" value={meta.keywords} onChange={(e) => setMeta({...meta, keywords: e.target.value})} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Creator</label><input type="text" value={meta.creator} onChange={(e) => setMeta({...meta, creator: e.target.value})} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Producer</label><input type="text" value={meta.producer} onChange={(e) => setMeta({...meta, producer: e.target.value})} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!file} onClick={saveMeta} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Save Updated PDF</button>
          <button type="button" disabled={!file} onClick={() => setMeta({title: '', author: '', subject: '', keywords: '', creator: '', producer: ''})} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Clear All Fields</button>
        </div>
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #115 PDF Metadata Viewer
export const PdfMetadataViewerB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [report, setReport] = useState<Record<string, string | number | boolean> | null>(null);
  const [err, setErr] = useState('');

  const onFiles = async (files: File[]) => {
    const f = files[0];
    setErr(''); setReport(null);
    const chk = await validateUploadedFile(f, ['pdf']);
    if (!chk.ok) { setErr(chk.error); return; }
    try {
      const buf = new Uint8Array(await f.arrayBuffer());
      const doc = await PDFDocument.load(buf, {ignoreEncryption: true});
      const first = doc.getPageCount() > 0 ? doc.getPage(0).getSize() : null;
      const matched = first ? matchStandardPageSize(first.width, first.height) : null;
      setReport({
        fileName: f.name,
        fileSize: `${formatBytes(f.size)} (${f.size} bytes)`,
        pageCount: doc.getPageCount(),
        encrypted: doc.isEncrypted,
        title: doc.getTitle() || '—',
        author: doc.getAuthor() || '—',
        subject: doc.getSubject() || '—',
        keywords: doc.getKeywords() || '—',
        creator: doc.getCreator() || '—',
        producer: doc.getProducer() || '—',
        creationDate: doc.getCreationDate()?.toISOString() || '—',
        modificationDate: doc.getModificationDate()?.toISOString() || '—',
        firstPageSize: matched ? `${matched.widthPt} × ${matched.heightPt} pt (${matched.name}, ${matched.orientation})` : '—',
      });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to read PDF metadata.');
    }
  };

  const jsonText = report ? JSON.stringify(report, null, 2) : '';

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={jsonText}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="application/pdf,.pdf" label="Drop PDF to inspect metadata (non-mutating)" onFiles={onFiles} />
        {err && <p className="text-rose-600">{err}</p>}
        {report && (
          <>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
              <table className="w-full text-left font-mono">
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {Object.entries(report).map(([k, v]) => (
                    <tr key={k}><td className="p-2.5 text-slate-500 w-44">{k}</td><td className="p-2.5 font-semibold break-all">{String(v)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button type="button" onClick={() => downloadText(jsonText, `${stripExtension(String(report.fileName))}-metadata.json`, 'application/json')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Download JSON Report</button>
          </>
        )}
      </div>
    </ToolShell>
  );
};

// #118 PDF Page Size Analyser
export const PdfPageSizeAnalyserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<Array<{page: number} & ReturnType<typeof matchStandardPageSize>>>([]);
  const [err, setErr] = useState('');

  const onFiles = async (files: File[]) => {
    const f = files[0];
    setErr('');
    const chk = await validateUploadedFile(f, ['pdf']);
    if (!chk.ok) { setErr(chk.error); return; }
    const doc = await PDFDocument.load(await f.arrayBuffer(), {ignoreEncryption: true});
    const list = doc.getPages().map((p, idx) => {
      const {width, height} = p.getSize();
      return {page: idx + 1, ...matchStandardPageSize(width, height)};
    });
    setRows(list);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="application/pdf,.pdf" label="Drop PDF to inspect per-page dimensions & paper formats" onFiles={onFiles} />
        {err && <p className="text-rose-600">{err}</p>}
        {rows.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left font-mono">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                  <th className="p-2.5">Page</th><th className="p-2.5">Standard</th><th className="p-2.5">Orientation</th><th className="p-2.5">Points (pt)</th><th className="p-2.5">Millimetres</th><th className="p-2.5">Inches</th><th className="p-2.5">Ratio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((r) => (
                  <tr key={r.page}>
                    <td className="p-2.5">{r.page}</td>
                    <td className="p-2.5 font-semibold">{r.name}</td>
                    <td className="p-2.5">{r.orientation}</td>
                    <td className="p-2.5">{r.widthPt} × {r.heightPt}</td>
                    <td className="p-2.5">{r.widthMm} × {r.heightMm} mm</td>
                    <td className="p-2.5">{r.widthIn} × {r.heightIn} in</td>
                    <td className="p-2.5">{r.aspectRatio}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #130 PDF Repair & Validation Tool
export const PdfRepairValidatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<Awaited<ReturnType<typeof validateAndAttemptSafePdfRepair>> | null>(null);

  const onFiles = async (files: File[]) => {
    const f = files[0];
    setFile(f);
    const bytes = new Uint8Array(await f.arrayBuffer());
    const res = await validateAndAttemptSafePdfRepair(bytes);
    setReport(res);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Inspects PDF header, EOF trailer, encryption flags, and object-tree loadability. Creates a freshly re-serialized copy without modifying your original file. Severely truncated or binary-corrupted streams cannot always be recovered.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="application/pdf,.pdf" label="Drop PDF to validate structure and attempt safe rewrite" onFiles={onFiles} />
        {report && file && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Header %PDF-: <strong>{report.hasPdfHeader ? 'Valid' : 'Missing'}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Trailer %%EOF: <strong>{report.hasEofMarker ? 'Found' : 'Missing'}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Encrypted: <strong>{report.isEncrypted ? 'Yes' : 'No'}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Pages Parsed: <strong>{report.pageCount ?? 'Failed'}</strong></div>
            </div>
            {report.checks.length > 0 && (
              <ul className="list-disc pl-5 space-y-1 text-emerald-700 dark:text-emerald-400">
                {report.checks.map((c, i) => <li key={i}>{c}</li>)}
              </ul>
            )}
            {report.issues.length > 0 && (
              <ul className="list-disc pl-5 space-y-1 text-rose-600">
                {report.issues.map((c, i) => <li key={i}>{c}</li>)}
              </ul>
            )}
            {report.repairedBytes && (
              <button type="button" onClick={() => downloadBlob(new Blob([report.repairedBytes as BlobPart], {type: 'application/pdf'}), sanitizeFilename(`repaired-${file.name}`))} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
                Download Safely Re-serialized Copy ({formatBytes(report.repairedBytes.byteLength)})
              </button>
            )}
          </div>
        )}
      </div>
    </ToolShell>
  );
};
