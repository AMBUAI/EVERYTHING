import React, {useEffect, useMemo, useRef, useState} from 'react';
import {diffLines} from 'diff';
import {PDFCheckBox, PDFDocument, PDFDropdown, PDFTextField, StandardFonts, degrees, rgb} from 'pdf-lib';
import JSZip from 'jszip';
import {ToolShell} from '../../components/ui/ToolShell';
import {decryptJsonWithPassphrase, encryptJsonWithPassphrase} from '../../storage/db';
import {downloadBlob, downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';

export const PdfMetadataTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [meta, setMeta] = useState({title: '', author: '', subject: '', keywords: ''});

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setFile(f);
    const doc = await PDFDocument.load(await f.arrayBuffer());
    setMeta({
      title: doc.getTitle() || '',
      author: doc.getAuthor() || '',
      subject: doc.getSubject() || '',
      keywords: doc.getKeywords() || '',
    });
  };

  const saveMeta = async () => {
    if (!file) return;
    const doc = await PDFDocument.load(await file.arrayBuffer());
    doc.setTitle(meta.title);
    doc.setAuthor(meta.author);
    doc.setSubject(meta.subject);
    doc.setKeywords(meta.keywords.split(',').map((s) => s.trim()).filter(Boolean));
    const bytes = await doc.save();
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `meta-${file.name}`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="application/pdf" onChange={(e) => onFile(e.target.files?.[0])} className="text-xs" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div><label>Title</label><input type="text" value={meta.title} onChange={(e) => setMeta({...meta, title: e.target.value})} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Author</label><input type="text" value={meta.author} onChange={(e) => setMeta({...meta, author: e.target.value})} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Subject</label><input type="text" value={meta.subject} onChange={(e) => setMeta({...meta, subject: e.target.value})} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Keywords (comma-separated)</label><input type="text" value={meta.keywords} onChange={(e) => setMeta({...meta, keywords: e.target.value})} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        </div>
        <button type="button" disabled={!file} onClick={saveMeta} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold">Save Updated Metadata PDF</button>
      </div>
    </ToolShell>
  );
};

export const PdfSecurityGuideTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [pass, setPass] = useState('');
  const [status, setStatus] = useState('');

  const wrapPdf = async (f: File | undefined) => {
    if (!f || !pass) return;
    const b64 = btoa(Array.from(new Uint8Array(await f.arrayBuffer()), (b) => String.fromCharCode(b)).join(''));
    const enc = await encryptJsonWithPassphrase({name: f.name, type: f.type, data: b64}, pass);
    downloadText(enc, `${f.name}.evault`, 'application/json');
    setStatus(`Encrypted ${f.name} into an AES-256-GCM .evault package.`);
  };

  const unwrapPdf = async (f: File | undefined) => {
    if (!f || !pass) return;
    try {
      const dec = await decryptJsonWithPassphrase<{name: string; data: string}>(await f.text(), pass);
      const arr = Uint8Array.from(atob(dec.data), (c) => c.charCodeAt(0));
      downloadBlob(new Blob([arr], {type: 'application/pdf'}), dec.name || 'unlocked.pdf');
      setStatus('Decrypted and restored original PDF.');
    } catch {
      setStatus('Incorrect passphrase or invalid encrypted package.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
          <strong>Honest Capability Disclosure:</strong> Pure client-side JavaScript (`pdf-lib`) does not emit ISO-32000 RC4/AES password-locked PDF headers natively without server-side binaries like `qpdf`. Rather than faking PDF encryption, this tool wraps/unwraps your PDF inside a real authenticated <strong>AES-256-GCM</strong> `.evault` container using Web Crypto.
        </div>
        <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="Enter strong passphrase before selecting file..." className="w-full sm:w-80 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div><label className="block font-medium mb-1">Encrypt PDF → .evault</label><input type="file" accept="application/pdf" disabled={!pass} onChange={(e) => wrapPdf(e.target.files?.[0])} /></div>
          <div><label className="block font-medium mb-1">Decrypt .evault → PDF</label><input type="file" accept=".evault,.json" disabled={!pass} onChange={(e) => unwrapPdf(e.target.files?.[0])} /></div>
        </div>
        {status && <p className="text-xs font-mono text-slate-600 dark:text-slate-300">{status}</p>}
      </div>
    </ToolShell>
  );
};

export const PdfStampTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [watermark, setWatermark] = useState('CONFIDENTIAL');
  const [headerText, setHeaderText] = useState('');
  const [addPageNums, setAddPageNums] = useState(true);

  const apply = async () => {
    if (!file) return;
    const doc = await PDFDocument.load(await file.arrayBuffer());
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const pages = doc.getPages();
    pages.forEach((p, idx) => {
      const {width, height} = p.getSize();
      if (watermark.trim()) {
        p.drawText(watermark, {x: width * 0.2, y: height * 0.45, size: 42, font, color: rgb(0.6, 0.6, 0.6), opacity: 0.3, rotate: degrees(35)});
      }
      if (headerText.trim()) {
        p.drawText(headerText, {x: 36, y: height - 28, size: 10, font, color: rgb(0.25, 0.25, 0.25)});
      }
      if (addPageNums) {
        p.drawText(`Page ${idx + 1} of ${pages.length}`, {x: width / 2 - 30, y: 20, size: 10, font, color: rgb(0.25, 0.25, 0.25)});
      }
    });
    const bytes = await doc.save();
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `stamped-${file.name}`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} className="text-xs" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div><label>Watermark Text</label><input type="text" value={watermark} onChange={(e) => setWatermark(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Header Text (optional)</label><input type="text" value={headerText} onChange={(e) => setHeaderText(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        </div>
        <label className="inline-flex items-center gap-2 text-xs"><input type="checkbox" checked={addPageNums} onChange={(e) => setAddPageNums(e.target.checked)} /> Add footer page numbers</label>
        <div><button type="button" disabled={!file} onClick={apply} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold">Apply & Download PDF</button></div>
      </div>
    </ToolShell>
  );
};

export const PdfAnnotateSignTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState('Approved');
  const [targetPage, setTargetPage] = useState(1);
  const [formFields, setFormFields] = useState<Array<{name: string; kind: 'text' | 'checkbox' | 'dropdown'; value: string | boolean; options?: string[]}>>([]);
  const sigRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);

  const onFileSelect = async (f: File | null) => {
    setFile(f);
    setFormFields([]);
    if (!f) return;
    try {
      const doc = await PDFDocument.load(await f.arrayBuffer());
      const fields = doc.getForm().getFields();
      const mapped = fields.map((fld) => {
        if (fld instanceof PDFCheckBox) {
          return {name: fld.getName(), kind: 'checkbox' as const, value: fld.isChecked()};
        }
        if (fld instanceof PDFDropdown) {
          return {name: fld.getName(), kind: 'dropdown' as const, value: fld.getSelected()[0] || '', options: fld.getOptions()};
        }
        if (fld instanceof PDFTextField) {
          return {name: fld.getName(), kind: 'text' as const, value: fld.getText() || ''};
        }
        return {name: fld.getName(), kind: 'text' as const, value: ''};
      });
      setFormFields(mapped);
    } catch {
      // Ignore PDFs without AcroForm dictionary
    }
  };

  const draw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cv = sigRef.current;
    if (!cv) return;
    const rect = cv.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * cv.width;
    const y = ((e.clientY - rect.top) / rect.height) * cv.height;
    const ctx = cv.getContext('2d')!;
    ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.strokeStyle = '#0f172a';
    if (e.type === 'pointerdown') { drawing.current = true; ctx.beginPath(); ctx.moveTo(x, y); }
    else if (e.type === 'pointermove' && drawing.current) { ctx.lineTo(x, y); ctx.stroke(); }
    else { drawing.current = false; }
  };

  const stampSignature = async () => {
    if (!file || !sigRef.current) return;
    const doc = await PDFDocument.load(await file.arrayBuffer());
    if (formFields.length > 0) {
      const form = doc.getForm();
      for (const f of formFields) {
        try {
          const fld = form.getField(f.name);
          if (fld instanceof PDFCheckBox) {
            if (f.value) fld.check(); else fld.uncheck();
          } else if (fld instanceof PDFDropdown && typeof f.value === 'string' && f.value) {
            fld.select(f.value);
          } else if (fld instanceof PDFTextField && typeof f.value === 'string') {
            fld.setText(f.value);
          }
        } catch {
          // ignore field errors
        }
      }
    }
    const pages = doc.getPages();
    const p = pages[Math.min(pages.length - 1, Math.max(0, targetPage - 1))];
    const pngBytes = await fetch(sigRef.current.toDataURL('image/png')).then((r) => r.arrayBuffer());
    const img = await doc.embedPng(pngBytes);
    p.drawImage(img, {x: 48, y: 48, width: 140, height: 55});
    if (note.trim()) p.drawText(note, {x: 48, y: 110, size: 11, color: rgb(0.1, 0.1, 0.1)});
    const bytes = await doc.save();
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `signed-filled-${file.name}`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input type="file" accept="application/pdf" onChange={(e) => onFileSelect(e.target.files?.[0] || null)} className="text-xs" />
        {formFields.length > 0 && (
          <div className="p-3.5 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 space-y-2.5">
            <div className="font-bold text-slate-800 dark:text-slate-100">Detected AcroForm Fields ({formFields.length})</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {formFields.map((fld, idx) => (
                <label key={fld.name + idx} className="space-y-1">
                  <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">{fld.name}</span>
                  {fld.kind === 'checkbox' ? (
                    <div className="flex items-center gap-2 pt-1">
                      <input type="checkbox" checked={Boolean(fld.value)} onChange={(e) => setFormFields((p) => p.map((x, i) => (i === idx ? {...x, value: e.target.checked} : x)))} />
                      <span>Checked</span>
                    </div>
                  ) : fld.kind === 'dropdown' ? (
                    <select value={String(fld.value)} onChange={(e) => setFormFields((p) => p.map((x, i) => (i === idx ? {...x, value: e.target.value} : x)))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                      <option value="">Select...</option>
                      {(fld.options || []).map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  ) : (
                    <input type="text" value={String(fld.value)} onChange={(e) => setFormFields((p) => p.map((x, i) => (i === idx ? {...x, value: e.target.value} : x)))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  )}
                </label>
              ))}
            </div>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div><label>Annotation Note</label><input type="text" value={note} onChange={(e) => setNote(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Target Page #</label><input type="number" min={1} value={targetPage} onChange={(e) => setTargetPage(Number(e.target.value))} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        <div>
          <div className="flex justify-between items-center text-xs mb-1">
            <span>Draw Signature</span>
            <button type="button" onClick={() => sigRef.current?.getContext('2d')?.clearRect(0, 0, 320, 110)} className="text-blue-600">Clear Pad</button>
          </div>
          <canvas ref={sigRef} width={320} height={110} onPointerDown={draw} onPointerMove={draw} onPointerUp={draw} onPointerLeave={draw} className="border border-slate-300 rounded-lg bg-white touch-none" />
        </div>
        <button type="button" disabled={!file} onClick={stampSignature} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold">Save Filled &amp; Signed PDF</button>
      </div>
    </ToolShell>
  );
};

export const DocToPdfTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [text, setText] = useState('Document Title\n\nWrite or paste plain text here to generate a clean PDF locally.');

  const imagesToPdf = async () => {
    if (!files.length) return;
    const doc = await PDFDocument.create();
    for (const f of files) {
      const buf = await f.arrayBuffer();
      const isPng = f.type.includes('png');
      const img = isPng ? await doc.embedPng(buf) : await doc.embedJpg(buf);
      const page = doc.addPage([img.width, img.height]);
      page.drawImage(img, {x: 0, y: 0, width: img.width, height: img.height});
    }
    const bytes = await doc.save();
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'images.pdf');
  };

  const textToPdf = async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    let page = doc.addPage([595, 842]);
    let y = 790;
    for (const line of text.split('\n')) {
      if (y < 50) { page = doc.addPage([595, 842]); y = 790; }
      page.drawText(line.slice(0, 95), {x: 48, y, size: 11, font});
      y -= 16;
    }
    const bytes = await doc.save();
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'text-document.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="text-sm font-bold">Images → PDF (PNG / JPEG)</h3>
          <input type="file" accept="image/png,image/jpeg" multiple onChange={(e) => setFiles(Array.from(e.target.files || []))} className="text-xs" />
          <button type="button" disabled={!files.length} onClick={imagesToPdf} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold">Build PDF ({files.length} images)</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="text-sm font-bold">Text → PDF</h3>
          <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs" />
          <button type="button" onClick={textToPdf} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">Download Text PDF</button>
        </div>
      </div>
    </ToolShell>
  );
};

export const OfficeViewersTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [content, setContent] = useState('');
  const [fileName, setFileName] = useState('');

  const inspectOffice = async (f: File | undefined) => {
    if (!f) return;
    setFileName(f.name);
    const zip = await JSZip.loadAsync(await f.arrayBuffer());
    const parser = new DOMParser();
    const lines: string[] = [];

    if (f.name.toLowerCase().endsWith('.docx')) {
      const xml = await zip.file('word/document.xml')?.async('string');
      if (xml) {
        const doc = parser.parseFromString(xml, 'application/xml');
        Array.from(doc.getElementsByTagName('w:p')).forEach((p) => {
          const txt = Array.from(p.getElementsByTagName('w:t')).map((t) => t.textContent).join('');
          if (txt) lines.push(txt);
        });
      }
    } else if (f.name.toLowerCase().endsWith('.pptx')) {
      const slides = Object.keys(zip.files).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort();
      for (const s of slides) {
        const xml = await zip.file(s)!.async('string');
        const doc = parser.parseFromString(xml, 'application/xml');
        const txt = Array.from(doc.getElementsByTagName('a:t')).map((t) => t.textContent).join(' ');
        lines.push(`[${s}] ${txt}`);
      }
    } else if (f.name.toLowerCase().endsWith('.xlsx')) {
      const sharedXml = await zip.file('xl/sharedStrings.xml')?.async('string');
      if (sharedXml) {
        const doc = parser.parseFromString(sharedXml, 'application/xml');
        lines.push('Shared Strings: ' + Array.from(doc.getElementsByTagName('t')).map((t) => t.textContent).join(' | '));
      }
      const sheets = Object.keys(zip.files).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort();
      lines.push(`Worksheets found: ${sheets.join(', ')}`);
    } else {
      lines.push('Archive entries:\n' + Object.keys(zip.files).join('\n'));
    }
    setContent(lines.join('\n') || 'No readable text XML found.');
  };

  const exportTextPdf = async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    let page = doc.addPage([595, 842]);
    let y = 790;
    for (const l of content.split('\n')) {
      if (y < 50) { page = doc.addPage([595, 842]); y = 790; }
      page.drawText(l.slice(0, 90), {x: 42, y, size: 10, font});
      y -= 14;
    }
    const bytes = await doc.save();
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `${fileName || 'office'}.pdf`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={content}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept=".docx,.xlsx,.pptx" onChange={(e) => inspectOffice(e.target.files?.[0])} className="text-xs" />
        {content && (
          <>
            <textarea rows={10} readOnly value={content} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs" />
            <button type="button" onClick={exportTextPdf} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">Export Extracted Text to PDF</button>
          </>
        )}
      </div>
    </ToolShell>
  );
};

export const ImgToDocxTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [files, setFiles] = useState<File[]>([]);
  const buildDocx = async () => {
    if (!files.length) return;
    const zip = new JSZip();
    zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
    zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    const rels: string[] = [];
    const paras: string[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const ext = f.type.includes('png') ? 'png' : 'jpg';
      const mediaName = `image${i + 1}.${ext}`;
      zip.file(`word/media/${mediaName}`, await f.arrayBuffer());
      const rId = `rId${i + 1}`;
      rels.push(`<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${mediaName}"/>`);
      paras.push(`<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="5486400" cy="4114800"/><wp:docPr id="${i + 1}" name="${mediaName}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${i + 1}" name="${mediaName}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="5486400" cy="4114800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`);
    }
    zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`);
    zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paras.join('')}</w:body></w:document>`);
    downloadBlob(await zip.generateAsync({type: 'blob'}), 'images-document.docx');
  };
  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="image/png,image/jpeg" multiple onChange={(e) => setFiles(Array.from(e.target.files || []))} className="text-xs" />
        <button type="button" disabled={!files.length} onClick={buildDocx} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold">Generate .DOCX ({files.length} images)</button>
      </div>
    </ToolShell>
  );
};

export const DocScannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [srcUrl, setSrcUrl] = useState('');
  const [threshold, setThreshold] = useState(145);
  const [contrast, setContrast] = useState(140);
  const [deskewDeg, setDeskewDeg] = useState(0);
  const cvRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    return () => {
      if (srcUrl) URL.revokeObjectURL(srcUrl);
    };
  }, [srcUrl]);

  const processScan = (url: string, th = threshold, ct = contrast, deg = deskewDeg) => {
    const img = new Image();
    img.onload = () => {
      const c = cvRef.current;
      if (!c) return;
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.save();
      ctx.translate(c.width / 2, c.height / 2);
      ctx.rotate((deg * Math.PI) / 180);
      ctx.filter = `grayscale(100%) contrast(${ct}%)`;
      ctx.drawImage(img, -c.width / 2, -c.height / 2);
      ctx.restore();
      const data = ctx.getImageData(0, 0, c.width, c.height);
      const d = data.data;
      for (let i = 0; i < d.length; i += 4) {
        const v = d[i] > th ? 255 : 20;
        d[i] = v; d[i + 1] = v; d[i + 2] = v;
      }
      ctx.putImageData(data, 0, 0);
    };
    img.src = url;
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Applies adaptive grayscale contrast, fine deskew rotation (±15°), and document thresholding locally. For multi-language OCR text recognition, use an explicit online OCR provider in Suite 29.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="image/*" capture="environment" onChange={(e) => { const f = e.target.files?.[0]; if (f) { const u = URL.createObjectURL(f); setSrcUrl(u); processScan(u); } }} className="text-xs" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div><label>Threshold ({threshold})</label><input type="range" min={60} max={220} value={threshold} onChange={(e) => { const v = Number(e.target.value); setThreshold(v); if (srcUrl) processScan(srcUrl, v, contrast, deskewDeg); }} className="w-full" /></div>
          <div><label>Contrast ({contrast}%)</label><input type="range" min={80} max={250} value={contrast} onChange={(e) => { const v = Number(e.target.value); setContrast(v); if (srcUrl) processScan(srcUrl, threshold, v, deskewDeg); }} className="w-full" /></div>
          <div><label>Deskew Rotation ({deskewDeg.toFixed(1)}°)</label><input type="range" min={-15} max={15} step={0.5} value={deskewDeg} onChange={(e) => { const v = Number(e.target.value); setDeskewDeg(v); if (srcUrl) processScan(srcUrl, threshold, contrast, v); }} className="w-full" /></div>
        </div>
        <canvas ref={cvRef} className="max-h-72 max-w-full rounded border border-slate-200 dark:border-slate-800" />
        {srcUrl && <button type="button" onClick={() => cvRef.current?.toBlob((b) => b && downloadBlob(b, 'scanned-doc.png'), 'image/png')} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">Download Cleaned Scan PNG</button>}
      </div>
    </ToolShell>
  );
};

export const DocCompareMetadataTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [meta, setMeta] = useState<{name: string; size: number; type: string; mod: string; magic: string} | null>(null);
  const [docA, setDocA] = useState('Agreement v1\nRate: $120/hr\nTerm: Net 30 days');
  const [docB, setDocB] = useState('Agreement v2\nRate: $135/hr\nTerm: Net 30 days\nLate fee: 1.5%/mo');

  const diffParts = useMemo(() => diffLines(docA, docB), [docA, docB]);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const head = new Uint8Array(await f.slice(0, 12).arrayBuffer());
    const magic = Array.from(head, (b) => b.toString(16).padStart(2, '0')).join(' ');
    setMeta({name: f.name, size: f.size, type: f.type || 'unknown', mod: new Date(f.lastModified).toLocaleString(), magic});
  };
  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h3 className="font-bold text-sm">Side-by-Side Document Comparison</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <input type="file" accept=".txt,.md,.csv,.json,.xml,.log" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setDocA(await f.text()); }} className="mb-1.5" />
              <textarea rows={5} value={docA} onChange={(e) => setDocA(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
            <div>
              <input type="file" accept=".txt,.md,.csv,.json,.xml,.log" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setDocB(await f.text()); }} className="mb-1.5" />
              <textarea rows={5} value={docB} onChange={(e) => setDocB(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono whitespace-pre-wrap">
            {diffParts.map((p, i) => (
              <span key={i} className={p.added ? 'bg-emerald-200/70 dark:bg-emerald-900/50 text-emerald-950 dark:text-emerald-100' : p.removed ? 'bg-rose-200/70 dark:bg-rose-900/50 text-rose-950 dark:text-rose-100 line-through' : ''}>
                {p.value}
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h3 className="font-bold text-sm">Binary File Metadata &amp; Header Inspector</h3>
          <input type="file" onChange={(e) => onFile(e.target.files?.[0])} className="text-xs" />
          {meta && (
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 font-mono text-xs space-y-1">
              <div>Name: <strong>{meta.name}</strong></div>
              <div>Size: <strong>{formatBytes(meta.size)}</strong> ({meta.size} bytes)</div>
              <div>Declared MIME: <strong>{meta.type}</strong></div>
              <div>Last Modified: <strong>{meta.mod}</strong></div>
              <div>Magic Bytes (Hex): <strong>{meta.magic}</strong></div>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

export const CsvToolsView: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [csv, setCsv] = useState('Name,Role,Score\nAlice,Engineer,94\nBob,Analyst,88\nAlice,Engineer,94');
  const rows = csv.split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split(',').map((c) => c.trim()));
  const dedupe = () => setCsv([...new Set(csv.split(/\r?\n/).filter((l) => l.trim()))].join('\n'));
  const exportPdf = async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Courier);
    const page = doc.addPage([595, 842]);
    let y = 790;
    rows.slice(0, 45).forEach((r) => { page.drawText(r.join(' | ').slice(0, 85), {x: 36, y, size: 10, font}); y -= 16; });
    downloadBlob(new Blob([(await doc.save()) as BlobPart], {type: 'application/pdf'}), 'table.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={csv}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <textarea rows={5} value={csv} onChange={(e) => setCsv(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        <div className="flex flex-wrap gap-2 text-xs">
          <button type="button" onClick={dedupe} className="px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium">Deduplicate Rows</button>
          <button type="button" onClick={exportPdf} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-medium">Export CSV → PDF</button>
          <button type="button" onClick={() => downloadText(csv, 'cleaned.csv', 'text/csv')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Download .CSV</button>
        </div>
        {rows.length > 0 && (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-left text-xs font-mono">
              <thead><tr className="bg-slate-50 dark:bg-slate-950">{rows[0].map((c, i) => <th key={i} className="p-2">{c}</th>)}</tr></thead>
              <tbody>{rows.slice(1).map((r, ri) => <tr key={ri} className="border-t border-slate-100 dark:border-slate-800">{r.map((c, ci) => <td key={ci} className="p-2">{c}</td>)}</tr>)}</tbody>
            </table>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export const DocUtilitiesTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [prefix, setPrefix] = useState('doc_');
  const [tplType, setTplType] = useState<'memo' | 'letter' | 'invoice'>('memo');
  const [txtPreview, setTxtPreview] = useState('Open any .txt, .md, .log, or .csv file to view line numbers, or load a structured document template below.');

  const TEMPLATES = {
    memo: 'MEMORANDUM\nTO: Team\nFROM: Operations\nDATE: 2026-11-25\nSUBJECT: Quarterly Review\n\nSummary:\n- Milestone 1 completed\n- Next review scheduled',
    letter: 'November 25, 2026\n\nDear Recipient,\n\nPlease find the attached summary for your records.\n\nSincerely,\nSender Name',
    invoice: 'INVOICE #2026-01\nBill To: Client Name\nItem 1: Engineering Review — $450.00\nTax (0%): $0.00\nTOTAL DUE: $450.00',
  };

  const packageRenamed = async () => {
    if (!files.length) return;
    const zip = new JSZip();
    files.forEach((f, idx) => zip.file(`${prefix}${String(idx + 1).padStart(2, '0')}_${f.name}`, f));
    downloadBlob(await zip.generateAsync({type: 'blob'}), 'renamed-documents.zip');
  };

  const exportTemplatePdf = async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const page = doc.addPage([595, 842]);
    let y = 785;
    for (const line of txtPreview.split('\n')) {
      if (y < 48) break;
      page.drawText(line.slice(0, 90), {x: 48, y, size: 11, font});
      y -= 16;
    }
    downloadBlob(new Blob([(await doc.save()) as BlobPart], {type: 'application/pdf'}), `${tplType}-template.pdf`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={txtPreview}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2 print:hidden">
            <h3 className="font-bold text-sm">Plain Text Viewer, Document Templates &amp; Print Preview</h3>
            <div className="flex flex-wrap gap-1.5">
              {(['memo', 'letter', 'invoice'] as const).map((t) => (
                <button key={t} type="button" onClick={() => { setTplType(t); setTxtPreview(TEMPLATES[t]); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 capitalize">{t} Template</button>
              ))}
              <button type="button" onClick={() => window.print()} className="px-3 py-1 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium">Print Preview</button>
              <button type="button" onClick={exportTemplatePdf} className="px-3 py-1 rounded bg-blue-600 text-white font-medium">Export PDF</button>
            </div>
          </div>
          <input type="file" accept=".txt,.md,.log,.csv,.json" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setTxtPreview(await f.text()); }} className="print:hidden" />
          <textarea rows={7} value={txtPreview} onChange={(e) => setTxtPreview(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 print:hidden">
          <h3 className="font-bold text-sm">Batch Document Renamer</h3>
          <input type="file" multiple onChange={(e) => setFiles(Array.from(e.target.files || []))} className="text-xs" />
          <div className="flex gap-2 items-center">
            <span>Filename Prefix:</span>
            <input type="text" value={prefix} onChange={(e) => setPrefix(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <button type="button" disabled={!files.length} onClick={packageRenamed} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Batch Rename &amp; Export ZIP ({files.length})</button>
        </div>
      </div>
    </ToolShell>
  );
};
