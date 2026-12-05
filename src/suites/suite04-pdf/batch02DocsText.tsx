import React, {useEffect, useRef, useState} from 'react';
import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
  StandardFonts,
  rgb,
} from 'pdf-lib';
import {FileDropZone} from '../../components/ui/FileDropZone';
import {ToolShell} from '../../components/ui/ToolShell';
import {sanitizeFilename, stripExtension, validateUploadedFile} from '../../utils/fileValidation';
import {downloadBlob, downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  buildDocxFromParagraphs,
  buildPdfFromText,
  docxToSanitizedHtml,
  extractDocxContent,
  pdfPagesToSanitizedHtml,
  sanitizeWinAnsiText,
  type DocxParagraphInput,
} from './pdfEngines';
import {loadPdfJsDoc, parsePageRange, renderPdfPageToCanvas} from './pdfShared';

async function extractPdfTextPages(bytes: Uint8Array, rangeSpec = 'all') {
  const doc = await loadPdfJsDoc(bytes);
  const indices =
    rangeSpec.trim().toLowerCase() === 'all'
      ? Array.from({length: doc.numPages}, (_, i) => i)
      : parsePageRange(rangeSpec, doc.numPages);
  const pages: Array<{pageNumber: number; lines: string[]; text: string}> = [];
  for (const idx of indices) {
    const page = await doc.getPage(idx + 1);
    const tc = await page.getTextContent();
    const lines: string[] = [];
    let currentLine = '';
    let lastY: number | null = null;
    for (const item of tc.items) {
      if (!('str' in item)) continue;
      const y = Array.isArray(item.transform) ? Number(item.transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = item.str;
      } else {
        currentLine += (currentLine && item.str ? ' ' : '') + item.str;
      }
      if (y !== null) lastY = y;
      if ('hasEOL' in item && item.hasEOL) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = '';
        lastY = null;
      }
    }
    if (currentLine.trim()) lines.push(currentLine.trim());
    pages.push({pageNumber: idx + 1, lines, text: lines.join('\n')});
  }
  return {numPages: doc.numPages, pages};
}

// #116 & #119 PDF Text Extractor / PDF to Text Converter
export const PdfTextExtractConvertTool: React.FC<ToolComponentProps & {mode: 'extract' | 'convert'}> = ({
  tool,
  onBack,
  onSelectSuite,
  mode,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [range, setRange] = useState('all');
  const [output, setOutput] = useState('');
  const [emptyPages, setEmptyPages] = useState<number[]>([]);
  const [status, setStatus] = useState('');

  const runExtract = async (buf: Uint8Array, rangeSpec: string) => {
    setStatus('Extracting selectable text locally...');
    const res = await extractPdfTextPages(buf, rangeSpec);
    setNumPages(res.numPages);
    const empties = res.pages.filter((p) => !p.text.trim()).map((p) => p.pageNumber);
    setEmptyPages(empties);
    setOutput(
      res.pages
        .map((p) => `=== Page ${p.pageNumber} ===\n${p.text || '(No embedded text found on this page)'}`)
        .join('\n\n')
    );
    setStatus(`Processed ${res.pages.length} page(s). ${empties.length ? `${empties.length} page(s) have no selectable text.` : ''}`);
  };

  const onFiles = async (files: File[]) => {
    const f = files[0];
    const chk = await validateUploadedFile(f, ['pdf']);
    if (!chk.ok) { setStatus(chk.error); return; }
    const buf = new Uint8Array(await f.arrayBuffer());
    setFile(f);
    setBytes(buf);
    setRange('all');
    await runExtract(buf, 'all');
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      copyText={output}
      explanation="Extracts real embedded text in reading order using pdfjs-dist. Note: scanned image-only PDFs without an embedded text layer require OCR and cannot yield selectable text directly."
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="application/pdf,.pdf" label="Drop PDF to extract selectable text" onFiles={onFiles} />
        {numPages > 0 && bytes && (
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-48">
              <label className="font-medium">Page Range (`all` or e.g. `1-3, 5` of {numPages})</label>
              <input type="text" value={range} onChange={(e) => setRange(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
            <button type="button" onClick={() => runExtract(bytes, range)} className="h-9 px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">
              {mode === 'convert' ? 'Convert Range' : 'Extract Text'}
            </button>
            {output && file && (
              <button
                type="button"
                onClick={() => downloadText(output, `${stripExtension(file.name)}.txt`, 'text/plain')}
                className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold"
              >
                Download .TXT
              </button>
            )}
          </div>
        )}
        {emptyPages.length > 0 && (
          <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300">
            Notice: Page(s) {emptyPages.join(', ')} contain no embedded text (likely scanned images/vector outlines). Offline OCR is not run automatically.
          </div>
        )}
        {status && <p className="font-mono text-slate-500">{status}</p>}
        {output && <textarea rows={14} readOnly value={output} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs" />}
      </div>
    </ToolShell>
  );
};

// #117 PDF Search Tool with Canvas Visual Highlighting
interface SearchMatch {
  pageNumber: number;
  snippet: string;
  rects: Array<[number, number, number, number]>;
}

export const PdfSearchB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [query, setQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [matches, setMatches] = useState<SearchMatch[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [viewPage, setViewPage] = useState(1);
  const [status, setStatus] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const onFiles = async (files: File[]) => {
    const f = files[0];
    const chk = await validateUploadedFile(f, ['pdf']);
    if (!chk.ok) { setStatus(chk.error); return; }
    const buf = new Uint8Array(await f.arrayBuffer());
    const doc = await loadPdfJsDoc(buf);
    setBytes(buf);
    setNumPages(doc.numPages);
    setViewPage(1);
    setMatches([]);
    setStatus(`Loaded ${f.name} (${doc.numPages} pages). Enter a search term.`);
  };

  const runSearch = async () => {
    if (!bytes || !query.trim()) return;
    setStatus('Searching PDF text items...');
    const doc = await loadPdfJsDoc(bytes);
    const found: SearchMatch[] = [];
    const needle = caseSensitive ? query.trim() : query.trim().toLowerCase();

    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      for (const item of tc.items) {
        if (!('str' in item) || !item.str) continue;
        const hay = caseSensitive ? item.str : item.str.toLowerCase();
        if (hay.includes(needle)) {
          const tx = item.transform;
          const x = Number(tx[4] || 0);
          const y = Number(tx[5] || 0);
          const h = Math.max(10, Number(item.height || Math.hypot(tx[2], tx[3]) || 12));
          const w = Math.max(16, Number(item.width || item.str.length * 6));
          found.push({
            pageNumber: p,
            snippet: item.str.trim(),
            rects: [[x, y, x + w, y + h]],
          });
        }
      }
    }
    setMatches(found);
    setActiveIdx(0);
    if (found.length) {
      setViewPage(found[0].pageNumber);
      setStatus(`Found ${found.length} match(es) across PDF.`);
    } else {
      setStatus('No matching text found.');
    }
  };

  useEffect(() => {
    if (!bytes || !canvasRef.current || numPages === 0) return;
    let active = true;
    (async () => {
      const doc = await loadPdfJsDoc(bytes);
      const page = await doc.getPage(viewPage);
      const cv = canvasRef.current!;
      const scale = 1.3;
      await renderPdfPageToCanvas(page, cv, scale);
      if (!active) return;
      const vp = page.getViewport({scale});
      const ctx = cv.getContext('2d')!;
      matches.forEach((m, idx) => {
        if (m.pageNumber !== viewPage) return;
        m.rects.forEach((r) => {
          const [x1, y1] = vp.convertToViewportPoint(r[0], r[1]);
          const [x2, y2] = vp.convertToViewportPoint(r[2], r[3]);
          const x = Math.min(x1, x2);
          const y = Math.min(y1, y2);
          const w = Math.abs(x2 - x1);
          const h = Math.abs(y2 - y1);
          ctx.fillStyle = idx === activeIdx ? 'rgba(245, 158, 11, 0.45)' : 'rgba(253, 224, 71, 0.35)';
          ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
          if (idx === activeIdx) {
            ctx.strokeStyle = '#d97706';
            ctx.lineWidth = 2;
            ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
          }
        });
      });
    })();
    return () => { active = false; };
  }, [bytes, numPages, viewPage, matches, activeIdx]);

  const jumpTo = (idx: number) => {
    if (!matches.length) return;
    const wrapped = (idx + matches.length) % matches.length;
    setActiveIdx(wrapped);
    setViewPage(matches[wrapped].pageNumber);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="application/pdf,.pdf" label="Drop PDF to search & highlight matches" onFiles={onFiles} />
        {numPages > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && runSearch()} placeholder="Search text..." className="flex-1 min-w-44 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <label className="inline-flex items-center gap-1"><input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} /> Match Case</label>
            <button type="button" onClick={runSearch} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Search</button>
            {matches.length > 0 && (
              <>
                <button type="button" onClick={() => jumpTo(activeIdx - 1)} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Prev Match</button>
                <span className="font-mono">{activeIdx + 1} / {matches.length}</span>
                <button type="button" onClick={() => jumpTo(activeIdx + 1)} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Next Match</button>
              </>
            )}
          </div>
        )}
        {status && <p className="font-mono text-slate-500">{status}</p>}
        {matches.length > 0 && (
          <div className="max-h-32 overflow-auto space-y-1">
            {matches.map((m, idx) => (
              <button key={idx} type="button" onClick={() => jumpTo(idx)} className={`w-full text-left px-2.5 py-1.5 rounded border ${idx === activeIdx ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30' : 'border-slate-200 dark:border-slate-800'}`}>
                <span className="font-mono font-bold mr-2">P{m.pageNumber}</span>{m.snippet}
              </button>
            ))}
          </div>
        )}
        {numPages > 0 && (
          <div className="overflow-auto max-h-[520px] rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-3 flex justify-center">
            <canvas ref={canvasRef} className="bg-white shadow" />
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #120 PDF to HTML Converter
export const PdfToHtmlB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [range, setRange] = useState('all');
  const [html, setHtml] = useState('');
  const [status, setStatus] = useState('');

  const convert = async (buf: Uint8Array, pageSpec: string, fileName: string) => {
    const res = await extractPdfTextPages(buf, pageSpec || 'all');
    const out = pdfPagesToSanitizedHtml(res.pages);
    setHtml(out);
    setStatus(`Converted ${res.pages.length} of ${res.numPages} page(s) in ${fileName} to sanitized HTML.`);
  };

  const onFiles = async (files: File[]) => {
    const f = files[0];
    const chk = await validateUploadedFile(f, ['pdf']);
    if (!chk.ok) { setStatus(chk.error); return; }
    const buf = new Uint8Array(await f.arrayBuffer());
    setFile(f);
    setBytes(buf);
    await convert(buf, range, f.name);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={html} explanation="Converts extractable PDF text into clean, escaped HTML. Complex multi-column coordinates, vector illustrations, and embedded tables are simplified into linear blocks.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="application/pdf,.pdf" label="Drop PDF to convert to clean HTML" onFiles={onFiles} />
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex-1 min-w-44">
            <label>Page Range (`all` or e.g. `1-3, 5`)</label>
            <input type="text" value={range} onChange={(e) => setRange(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <button type="button" disabled={!bytes || !file} onClick={() => bytes && file && convert(bytes, range, file.name)} className="h-9 px-3 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-50 font-semibold">Convert Range</button>
        </div>
        {html && file && (
          <>
            <button type="button" onClick={() => downloadText(html, `${stripExtension(file.name)}.html`, 'text/html')} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Download .HTML</button>
            <iframe sandbox="" srcDoc={html} title="HTML Preview" className="w-full h-96 rounded-lg border border-slate-200 dark:border-slate-800 bg-white" />
          </>
        )}
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #121 PDF to Word-Ready Document Converter
export const PdfToWordB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [range, setRange] = useState('all');
  const [docxBytes, setDocxBytes] = useState<Uint8Array | null>(null);
  const [summary, setSummary] = useState('');

  const buildDoc = async (buf: Uint8Array, pageSpec: string, f: File) => {
    setSummary('Extracting PDF text and packaging real OOXML .docx...');
    const res = await extractPdfTextPages(buf, pageSpec || 'all');
    const paragraphs: DocxParagraphInput[] = [];
    res.pages.forEach((p) => {
      paragraphs.push({text: `Page ${p.pageNumber}`, headingLevel: 2});
      if (!p.lines.length) {
        paragraphs.push({text: '(No selectable text found on this page — scanned images require OCR)'});
      } else {
        p.lines.forEach((line) => paragraphs.push({text: line}));
      }
    });
    const out = await buildDocxFromParagraphs(paragraphs, stripExtension(f.name));
    const check = await extractDocxContent(out);
    setDocxBytes(out);
    setSummary(`Built valid .docx (${formatBytes(out.byteLength)} · verified ${check.blocks.length} blocks, ${check.wordCount} words across ${res.pages.length}/${res.numPages} PDF page(s)).`);
  };

  const onFiles = async (files: File[]) => {
    const f = files[0];
    const chk = await validateUploadedFile(f, ['pdf']);
    if (!chk.ok) { setSummary(chk.error); return; }
    const buf = new Uint8Array(await f.arrayBuffer());
    setFile(f);
    setBytes(buf);
    await buildDoc(buf, range, f);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Produces an editable Word-compatible OOXML (.docx) file from extractable PDF text. Complex multi-column layouts, embedded drawings, and scanned image text are simplified into structured headings and paragraphs.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="application/pdf,.pdf" label="Drop PDF to generate an editable .DOCX document" onFiles={onFiles} />
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex-1 min-w-44">
            <label>Page Range (`all` or e.g. `1-4, 7`)</label>
            <input type="text" value={range} onChange={(e) => setRange(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <button type="button" disabled={!bytes || !file} onClick={() => bytes && file && buildDoc(bytes, range, file)} className="h-9 px-3 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-50 font-semibold">Rebuild Range</button>
        </div>
        {docxBytes && file && (
          <button type="button" onClick={() => downloadBlob(new Blob([docxBytes as BlobPart], {type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}), `${stripExtension(file.name)}.docx`)} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            Download .DOCX
          </button>
        )}
        {summary && <p className="font-mono text-slate-500">{summary}</p>}
      </div>
    </ToolShell>
  );
};

// #122 Word to PDF Converter
export const WordToPdfB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [pageSize, setPageSize] = useState<'A4' | 'Letter'>('A4');
  const [status, setStatus] = useState('');
  const [unsupported, setUnsupported] = useState<string[]>([]);

  const convert = async (f: File) => {
    const chk = await validateUploadedFile(f, ['zip']);
    if (!chk.ok || !f.name.toLowerCase().endsWith('.docx')) {
      setStatus('Please select a valid .docx Word OpenXML file.');
      return;
    }
    setStatus('Parsing .docx structure and rendering paginated PDF...');
    try {
      const parsed = await extractDocxContent(new Uint8Array(await f.arrayBuffer()));
      setFile(f);
      setUnsupported(parsed.unsupportedElements);

      const doc = await PDFDocument.create();
      const regular = await doc.embedFont(StandardFonts.Helvetica);
      const bold = await doc.embedFont(StandardFonts.HelveticaBold);
      const dims: [number, number] = pageSize === 'Letter' ? [612, 792] : [595.28, 841.89];
      const margin = 48;
      const maxW = dims[0] - margin * 2;
      let page = doc.addPage(dims);
      let y = dims[1] - margin;

      const ensureSpace = (needed: number) => {
        if (y - needed < margin) {
          page = doc.addPage(dims);
          y = dims[1] - margin;
        }
      };

      const drawWrapped = (text: string, size: number, useBold: boolean, indent = 0) => {
        const font = useBold ? bold : regular;
        const lineH = size * 1.38;
        const safe = sanitizeWinAnsiText(text).text;
        const words = safe.split(/(\s+)/);
        let cur = '';
        for (const w of words) {
          if (font.widthOfTextAtSize(cur + w, size) <= maxW - indent) {
            cur += w;
          } else {
            if (cur.trim()) {
              ensureSpace(lineH);
              page.drawText(cur.trimEnd(), {x: margin + indent, y: y - size, size, font, color: rgb(0.08, 0.1, 0.15)});
              y -= lineH;
            }
            cur = w.trimStart();
          }
        }
        if (cur.trim()) {
          ensureSpace(lineH);
          page.drawText(cur.trimEnd(), {x: margin + indent, y: y - size, size, font, color: rgb(0.08, 0.1, 0.15)});
          y -= lineH;
        }
      };

      for (const b of parsed.blocks) {
        if (b.type === 'heading') {
          y -= 4;
          const sz = b.level === 1 ? 18 : b.level === 2 ? 14.5 : 12.5;
          drawWrapped(b.text || '', sz, true);
          y -= 4;
        } else if (b.type === 'listItem') {
          drawWrapped(`* ${b.text || ''}`, 11, false, 14);
          y -= 2;
        } else if (b.type === 'table' && b.rows) {
          y -= 4;
          for (const row of b.rows) {
            const cols = Math.max(1, row.length);
            const colW = maxW / cols;
            ensureSpace(20);
            row.forEach((cell, ci) => {
              const txt = sanitizeWinAnsiText(cell).text.slice(0, Math.max(8, Math.floor(colW / 5)));
              page.drawRectangle({x: margin + ci * colW, y: y - 18, width: colW, height: 18, borderWidth: 0.6, borderColor: rgb(0.75, 0.8, 0.86)});
              page.drawText(txt, {x: margin + ci * colW + 4, y: y - 13, size: 9, font: regular, color: rgb(0.1, 0.12, 0.16)});
            });
            y -= 18;
          }
          y -= 6;
        } else if (b.text) {
          drawWrapped(b.text, 11, false);
          y -= 4;
        }
      }

      const out = await doc.save();
      downloadBlob(new Blob([out as BlobPart], {type: 'application/pdf'}), `${stripExtension(f.name)}.pdf`);
      setStatus(`Converted ${parsed.blocks.length} document blocks into ${doc.getPageCount()} PDF page(s).`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'DOCX conversion failed.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Parses real Word .docx OOXML headings, paragraphs, lists, and tables and lays them out into a genuine multi-page PDF locally.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 text-slate-700 dark:text-slate-300">
          Offline OOXML layout: preserves headings, paragraphs, bullet lists, and basic tables cleanly. Complex Word floating shapes, SmartArt, charts, and embedded OLE objects are skipped and reported below.
        </div>
        <div className="flex items-center gap-3">
          <label className="font-medium">PDF Page Size:</label>
          <select value={pageSize} onChange={(e) => setPageSize(e.target.value as 'A4' | 'Letter')} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="A4">A4</option><option value="Letter">US Letter</option>
          </select>
        </div>
        <FileDropZone accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" label="Drop .DOCX file to convert to PDF" onFiles={(files) => files[0] && convert(files[0])} />
        {file && <div className="font-mono text-slate-500">Last converted: {file.name}</div>}
        {unsupported.length > 0 && (
          <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300">
            Skipped unsupported embedded elements: {unsupported.join(', ')}
          </div>
        )}
        {status && <p className="font-mono text-slate-600 dark:text-slate-400">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #123 DOCX Text Extractor & #124 DOCX to HTML Converter
export const DocxExtractConvertB2Tool: React.FC<ToolComponentProps & {mode: 'text' | 'html'}> = ({
  tool,
  onBack,
  onSelectSuite,
  mode,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [textOut, setTextOut] = useState('');
  const [htmlOut, setHtmlOut] = useState('');
  const [stats, setStats] = useState('');
  const [unsupported, setUnsupported] = useState<string[]>([]);

  const onFiles = async (files: File[]) => {
    const f = files[0];
    const chk = await validateUploadedFile(f, ['zip']);
    if (!chk.ok || !f.name.toLowerCase().endsWith('.docx')) {
      setStats('Please upload a valid .docx archive.');
      return;
    }
    try {
      const parsed = await extractDocxContent(new Uint8Array(await f.arrayBuffer()));
      setFile(f);
      setTextOut(parsed.plainText);
      setHtmlOut(docxToSanitizedHtml(parsed));
      setUnsupported(parsed.unsupportedElements);
      setStats(`${parsed.blocks.length} blocks · ${parsed.wordCount} words · ${parsed.charCount} chars`);
    } catch (e) {
      setStats(e instanceof Error ? e.message : 'Unable to parse .docx file.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={mode === 'html' ? htmlOut : textOut}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" label={`Drop .DOCX file to ${mode === 'html' ? 'convert to sanitized HTML' : 'extract reading-order text'}`} onFiles={onFiles} />
        {stats && <p className="font-mono text-slate-500">{stats}</p>}
        {unsupported.length > 0 && (
          <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300">
            Unsupported elements noted cleanly: {unsupported.join(', ')}
          </div>
        )}
        {mode === 'text' && textOut && file && (
          <>
            <button type="button" onClick={() => downloadText(textOut, `${stripExtension(file.name)}.txt`, 'text/plain')} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Download .TXT</button>
            <textarea rows={14} readOnly value={textOut} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono" />
          </>
        )}
        {mode === 'html' && htmlOut && file && (
          <>
            <button type="button" onClick={() => downloadText(htmlOut, `${stripExtension(file.name)}.html`, 'text/html')} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Download .HTML</button>
            <iframe sandbox="" srcDoc={htmlOut} title="DOCX HTML Preview" className="w-full h-96 rounded-lg border border-slate-200 dark:border-slate-800 bg-white" />
          </>
        )}
      </div>
    </ToolShell>
  );
};

// #125 Text to PDF Creator
export const TextToPdfCreatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('EVERYTHING Batch 02 — Local Document Builder\n\nWrite or paste plain text, Markdown notes, or upload a .txt file to paginate into a real PDF.');
  const [pageSize, setPageSize] = useState<'A4' | 'Letter' | 'Legal'>('A4');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [marginPt, setMarginPt] = useState(48);
  const [fontFamily, setFontFamily] = useState<'Helvetica' | 'TimesRoman' | 'Courier'>('Helvetica');
  const [fontSize, setFontSize] = useState(11);
  const [lineSpacing, setLineSpacing] = useState(1.4);
  const [headerText, setHeaderText] = useState('');
  const [footerText, setFooterText] = useState('');
  const [includePageNumbers, setIncludePageNumbers] = useState(true);
  const [previewBytes, setPreviewBytes] = useState<Uint8Array | null>(null);
  const [previewPage, setPreviewPage] = useState(1);
  const [previewPages, setPreviewPages] = useState(0);
  const [status, setStatus] = useState('');
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  const onUploadTxt = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setText(await f.text());
    setStatus(`Loaded ${f.name} (${formatBytes(f.size)}).`);
  };

  const buildCurrent = () =>
    buildPdfFromText(text, {
      pageSize,
      orientation,
      marginPt,
      fontFamily,
      fontSize,
      lineSpacing,
      headerText,
      footerText,
      includePageNumbers,
    });

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      const res = await buildCurrent();
      if (!active) return;
      setPreviewBytes(res.bytes);
      setPreviewPages(res.pageCount);
      setPreviewPage((p) => Math.max(1, Math.min(p, res.pageCount)));
    }, 180);
    return () => { active = false; clearTimeout(timer); };
  }, [text, pageSize, orientation, marginPt, fontFamily, fontSize, lineSpacing, headerText, footerText, includePageNumbers]);

  useEffect(() => {
    if (!previewBytes || !previewCanvasRef.current || previewPages === 0) return;
    let active = true;
    (async () => {
      const doc = await loadPdfJsDoc(previewBytes);
      const pg = await doc.getPage(Math.max(1, Math.min(doc.numPages, previewPage)));
      if (!active || !previewCanvasRef.current) return;
      await renderPdfPageToCanvas(pg, previewCanvasRef.current, 0.8);
    })();
    return () => { active = false; };
  }, [previewBytes, previewPage, previewPages]);

  const generate = async () => {
    const res = await buildCurrent();
    downloadBlob(new Blob([res.bytes as BlobPart], {type: 'application/pdf'}), 'document-from-text.pdf');
    setStatus(`Generated ${res.pageCount}-page PDF (${formatBytes(res.bytes.byteLength)}).${res.sanitizedChars ? ` Replaced ${res.sanitizedChars} unsupported glyph(s).` : ''}`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept=".txt,.md,.log,text/plain" label="Optional: Drop .TXT / .MD file to load" onFiles={onUploadTxt} />
        <textarea rows={9} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div><label>Page Size</label><select value={pageSize} onChange={(e) => setPageSize(e.target.value as typeof pageSize)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="A4">A4</option><option value="Letter">Letter</option><option value="Legal">Legal</option></select></div>
          <div><label>Orientation</label><select value={orientation} onChange={(e) => setOrientation(e.target.value as typeof orientation)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></div>
          <div><label>Font</label><select value={fontFamily} onChange={(e) => setFontFamily(e.target.value as typeof fontFamily)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="Helvetica">Helvetica (Sans)</option><option value="TimesRoman">Times Roman (Serif)</option><option value="Courier">Courier (Mono)</option></select></div>
          <div><label>Font Size ({fontSize} pt)</label><input type="number" min={7} max={36} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Margin ({marginPt} pt)</label><input type="number" min={18} max={120} value={marginPt} onChange={(e) => setMarginPt(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Line Spacing ({lineSpacing})</label><input type="number" min={1} max={2.5} step={0.1} value={lineSpacing} onChange={(e) => setLineSpacing(Number(e.target.value))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Header Text</label><input type="text" value={headerText} onChange={(e) => setHeaderText(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label>Footer Text</label><input type="text" value={footerText} onChange={(e) => setFooterText(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        </div>
        <label className="inline-flex items-center gap-2"><input type="checkbox" checked={includePageNumbers} onChange={(e) => setIncludePageNumbers(e.target.checked)} /> Include Page Numbers in Footer</label>
        {previewPages > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Live Page Preview (Page {previewPage} / {previewPages})</span>
              <div className="flex gap-1.5">
                <button type="button" disabled={previewPage <= 1} onClick={() => setPreviewPage((p) => p - 1)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Prev</button>
                <button type="button" disabled={previewPage >= previewPages} onClick={() => setPreviewPage((p) => p + 1)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Next</button>
              </div>
            </div>
            <div className="overflow-auto max-h-96 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-3 flex justify-center">
              <canvas ref={previewCanvasRef} className="bg-white shadow max-w-full" />
            </div>
          </div>
        )}
        <div><button type="button" onClick={generate} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Generate & Download PDF</button></div>
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #126 Document Page Counter
export const DocumentPageCounterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<Array<{name: string; kind: string; pages: string; words?: number; note: string}>>([]);

  const onFiles = async (files: File[]) => {
    const out: typeof rows = [];
    for (const f of files) {
      const lower = f.name.toLowerCase();
      if (lower.endsWith('.pdf')) {
        const chk = await validateUploadedFile(f, ['pdf']);
        if (!chk.ok) {
          out.push({name: f.name, kind: 'Invalid PDF', pages: '—', note: chk.error});
          continue;
        }
        try {
          const doc = await PDFDocument.load(await f.arrayBuffer(), {ignoreEncryption: true});
          out.push({name: f.name, kind: 'PDF', pages: `${doc.getPageCount()} (Exact)`, note: doc.isEncrypted ? 'Encrypted (page tree counted)' : 'Exact PDF page tree count'});
        } catch {
          out.push({name: f.name, kind: 'PDF', pages: 'Error', note: 'Unable to read PDF catalog'});
        }
      } else if (lower.endsWith('.docx')) {
        try {
          const parsed = await extractDocxContent(new Uint8Array(await f.arrayBuffer()));
          const pagesStr = parsed.metadataPageCount !== null
            ? `${parsed.metadataPageCount} (app.xml) / ~${parsed.estimatedPageCount} [Estimated]`
            : `~${parsed.estimatedPageCount} [Estimated]`;
          out.push({
            name: f.name,
            kind: 'DOCX',
            pages: pagesStr,
            words: parsed.wordCount,
            note: 'Word files do not store fixed visual page breaks reliably without full Word layout',
          });
        } catch {
          out.push({name: f.name, kind: 'DOCX', pages: 'Error', note: 'Unable to parse DOCX XML'});
        }
      } else {
        out.push({name: f.name, kind: 'Unsupported', pages: '—', note: 'Supported formats: .pdf and .docx'});
      }
    }
    setRows((prev) => [...prev, ...out]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept=".pdf,.docx" multiple label="Drop multiple .PDF and/or .DOCX files to count pages" onFiles={onFiles} />
        {rows.length > 0 && (
          <>
            <table className="w-full text-left border-collapse">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800"><th className="py-1.5">File</th><th>Type</th><th>Pages</th><th>Notes</th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="py-1.5 font-medium">{r.name}</td>
                    <td className="font-mono">{r.kind}</td>
                    <td className="font-mono font-bold">{r.pages}</td>
                    <td className="text-slate-500">{r.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button type="button" onClick={() => setRows([])} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Clear List</button>
          </>
        )}
      </div>
    </ToolShell>
  );
};

// #127 PDF Form Filler (AcroForm)
export const PdfFormFillerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [fields, setFields] = useState<Array<{name: string; kind: 'text' | 'checkbox' | 'radio' | 'dropdown'; options?: string[]; value: string | boolean}>>([]);
  const [flatten, setFlatten] = useState(false);
  const [previewBytes, setPreviewBytes] = useState<Uint8Array | null>(null);
  const [previewPage, setPreviewPage] = useState(1);
  const [previewPages, setPreviewPages] = useState(0);
  const [status, setStatus] = useState('');
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  const onFiles = async (files: File[]) => {
    const f = files[0];
    const chk = await validateUploadedFile(f, ['pdf']);
    if (!chk.ok) { setStatus(chk.error); return; }
    const buf = new Uint8Array(await f.arrayBuffer());
    const doc = await PDFDocument.load(buf);
    const form = doc.getForm();
    const detected = form.getFields().map((fld) => {
      const name = fld.getName();
      if (fld instanceof PDFCheckBox) return {name, kind: 'checkbox' as const, value: fld.isChecked()};
      if (fld instanceof PDFRadioGroup) return {name, kind: 'radio' as const, options: fld.getOptions(), value: fld.getSelected() || ''};
      if (fld instanceof PDFDropdown || fld instanceof PDFOptionList) {
        return {name, kind: 'dropdown' as const, options: fld.getOptions(), value: fld.getSelected()[0] || ''};
      }
      if (fld instanceof PDFTextField) return {name, kind: 'text' as const, value: fld.getText() || ''};
      return {name, kind: 'text' as const, value: ''};
    });
    setFile(f);
    setBytes(buf);
    setFields(detected);
    setPreviewBytes(null);
    setPreviewPages(0);
    setStatus(detected.length ? `Detected ${detected.length} interactive AcroForm field(s).` : 'This PDF contains no interactive AcroForm fields (flat static PDF). Use PDF Annotation Tool to draw/type text.');
  };

  const buildFilledBytes = async (): Promise<Uint8Array | null> => {
    if (!bytes) return null;
    const doc = await PDFDocument.load(bytes);
    const form = doc.getForm();
    for (const f of fields) {
      try {
        const fld = form.getField(f.name);
        if (fld instanceof PDFCheckBox) {
          if (f.value) fld.check(); else fld.uncheck();
        } else if (fld instanceof PDFRadioGroup) {
          if (typeof f.value === 'string' && f.value) fld.select(f.value);
        } else if (fld instanceof PDFDropdown || fld instanceof PDFOptionList) {
          if (typeof f.value === 'string' && f.value) fld.select(f.value);
        } else if (fld instanceof PDFTextField) {
          fld.setText(String(f.value));
        }
      } catch {
        // Ignore single field mismatch cleanly
      }
    }
    if (flatten) form.flatten();
    return doc.save();
  };

  const previewForm = async () => {
    const out = await buildFilledBytes();
    if (!out) return;
    const jsDoc = await loadPdfJsDoc(out);
    setPreviewBytes(out);
    setPreviewPages(jsDoc.numPages);
    setPreviewPage(1);
    setStatus(`Previewing filled document (${jsDoc.numPages} page(s)).`);
  };

  useEffect(() => {
    if (!previewBytes || !previewCanvasRef.current || previewPages === 0) return;
    let active = true;
    (async () => {
      const jsDoc = await loadPdfJsDoc(previewBytes);
      const p = await jsDoc.getPage(Math.max(1, Math.min(jsDoc.numPages, previewPage)));
      if (!active || !previewCanvasRef.current) return;
      await renderPdfPageToCanvas(p, previewCanvasRef.current, 1.0);
    })();
    return () => { active = false; };
  }, [previewBytes, previewPage, previewPages]);

  const saveForm = async () => {
    if (!file) return;
    const out = await buildFilledBytes();
    if (!out) return;
    downloadBlob(new Blob([out as BlobPart], {type: 'application/pdf'}), sanitizeFilename(`filled-${file.name}`));
    setStatus(`Saved ${flatten ? 'flattened ' : 'editable '}PDF form.`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="application/pdf,.pdf" label="Drop fillable AcroForm PDF" onFiles={onFiles} />
        {status && <p className="font-mono text-slate-600 dark:text-slate-400">{status}</p>}
        {fields.length > 0 && (
          <>
            <div className="space-y-2.5 max-h-96 overflow-auto pr-1">
              {fields.map((f, idx) => (
                <div key={f.name} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                  <div className="font-mono font-semibold mb-1">{f.name} <span className="text-slate-400">({f.kind})</span></div>
                  {f.kind === 'checkbox' ? (
                    <label className="inline-flex items-center gap-2"><input type="checkbox" checked={Boolean(f.value)} onChange={(e) => setFields((arr) => arr.map((x, i) => i === idx ? {...x, value: e.target.checked} : x))} /> Checked</label>
                  ) : f.kind === 'dropdown' || f.kind === 'radio' ? (
                    <select value={String(f.value)} onChange={(e) => setFields((arr) => arr.map((x, i) => i === idx ? {...x, value: e.target.value} : x))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                      <option value="">-- Select --</option>
                      {f.options?.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  ) : (
                    <input type="text" value={String(f.value)} onChange={(e) => setFields((arr) => arr.map((x, i) => i === idx ? {...x, value: e.target.value} : x))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  )}
                </div>
              ))}
            </div>
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={flatten} onChange={(e) => setFlatten(e.target.checked)} /> Flatten fields into static page graphics (non-editable)</label>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={previewForm} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">Preview Filled Document</button>
              <button type="button" onClick={saveForm} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Save Filled PDF</button>
            </div>
            {previewPages > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Filled Document Preview (Page {previewPage} / {previewPages})</span>
                  <div className="flex gap-1.5">
                    <button type="button" disabled={previewPage <= 1} onClick={() => setPreviewPage((p) => p - 1)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Prev</button>
                    <button type="button" disabled={previewPage >= previewPages} onClick={() => setPreviewPage((p) => p + 1)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Next</button>
                  </div>
                </div>
                <div className="overflow-auto max-h-96 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-3 flex justify-center">
                  <canvas ref={previewCanvasRef} className="bg-white shadow max-w-full" />
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </ToolShell>
  );
};

// #128 PDF Annotation Tool
type AnnItem =
  | {kind: 'pen' | 'highlight'; page: number; color: string; thickness: number; pts: Array<{x: number; y: number}>}
  | {kind: 'rect' | 'arrow'; page: number; color: string; thickness: number; x1: number; y1: number; x2: number; y2: number}
  | {kind: 'note'; page: number; color: string; thickness: number; x: number; y: number; text: string};

export const PdfAnnotationB2Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [mode, setMode] = useState<'pen' | 'highlight' | 'rect' | 'arrow' | 'note'>('pen');
  const [color, setColor] = useState('#dc2626');
  const [thickness, setThickness] = useState(3);
  const [noteText, setNoteText] = useState('Approved');
  const [items, setItems] = useState<AnnItem[]>([]);
  const [redoStack, setRedoStack] = useState<AnnItem[]>([]);
  const [status, setStatus] = useState('');
  const bgRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{active: boolean; x1: number; y1: number; pts: Array<{x: number; y: number}>} | null>(null);

  const onFiles = async (files: File[]) => {
    const f = files[0];
    const chk = await validateUploadedFile(f, ['pdf']);
    if (!chk.ok) { setStatus(chk.error); return; }
    const buf = new Uint8Array(await f.arrayBuffer());
    const doc = await loadPdfJsDoc(buf);
    setFile(f); setBytes(buf); setNumPages(doc.numPages); setPageNum(1);
    setItems([]); setRedoStack([]);
    setStatus(`Loaded ${doc.numPages} pages. Draw directly on the page preview.`);
  };

  const redrawOverlay = (extra?: AnnItem) => {
    const ov = overlayRef.current;
    if (!ov) return;
    const ctx = ov.getContext('2d')!;
    ctx.clearRect(0, 0, ov.width, ov.height);
    const list = extra ? [...items, extra] : items;
    for (const it of list) {
      if (it.page !== pageNum) continue;
      ctx.save();
      if (it.kind === 'pen' || it.kind === 'highlight') {
        ctx.strokeStyle = it.color;
        ctx.globalAlpha = it.kind === 'highlight' ? 0.35 : 1;
        ctx.lineWidth = it.kind === 'highlight' ? it.thickness * 4 : it.thickness;
        ctx.lineCap = 'round';
        ctx.beginPath();
        it.pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x * ov.width, p.y * ov.height) : ctx.lineTo(p.x * ov.width, p.y * ov.height)));
        ctx.stroke();
      } else if (it.kind === 'rect') {
        ctx.strokeStyle = it.color;
        ctx.lineWidth = it.thickness;
        ctx.strokeRect(it.x1 * ov.width, it.y1 * ov.height, (it.x2 - it.x1) * ov.width, (it.y2 - it.y1) * ov.height);
      } else if (it.kind === 'arrow') {
        const sx = it.x1 * ov.width, sy = it.y1 * ov.height, ex = it.x2 * ov.width, ey = it.y2 * ov.height;
        ctx.strokeStyle = it.color; ctx.fillStyle = it.color; ctx.lineWidth = it.thickness;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
        const ang = Math.atan2(ey - sy, ex - sx);
        const headLen = Math.max(10, it.thickness * 3.5);
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex - headLen * Math.cos(ang - 0.45), ey - headLen * Math.sin(ang - 0.45));
        ctx.lineTo(ex - headLen * Math.cos(ang + 0.45), ey - headLen * Math.sin(ang + 0.45));
        ctx.closePath(); ctx.fill();
      } else if (it.kind === 'note') {
        ctx.fillStyle = it.color;
        ctx.font = `bold ${10 + it.thickness * 2}px sans-serif`;
        ctx.fillText(it.text, it.x * ov.width, it.y * ov.height);
      }
      ctx.restore();
    }
  };

  useEffect(() => {
    if (!bytes || !bgRef.current || !overlayRef.current || numPages === 0) return;
    let active = true;
    (async () => {
      const doc = await loadPdfJsDoc(bytes);
      const p = await doc.getPage(pageNum);
      await renderPdfPageToCanvas(p, bgRef.current!, 1.15);
      if (!active || !bgRef.current || !overlayRef.current) return;
      overlayRef.current.width = bgRef.current.width;
      overlayRef.current.height = bgRef.current.height;
      redrawOverlay();
    })();
    return () => { active = false; };
  }, [bytes, pageNum, numPages]);

  useEffect(() => { redrawOverlay(); }, [items, pageNum]);

  const toNorm = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height};
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toNorm(e);
    if (mode === 'note') {
      if (!noteText.trim()) return;
      setItems((prev) => [...prev, {kind: 'note', page: pageNum, color, thickness, x: pt.x, y: pt.y, text: noteText.trim()}]);
      setRedoStack([]);
      return;
    }
    dragRef.current = {active: true, x1: pt.x, y1: pt.y, pts: [pt]};
  };

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current?.active) return;
    const pt = toNorm(e);
    if (mode === 'pen' || mode === 'highlight') {
      dragRef.current.pts.push(pt);
      redrawOverlay({kind: mode, page: pageNum, color, thickness, pts: dragRef.current.pts});
    } else if (mode === 'rect' || mode === 'arrow') {
      redrawOverlay({kind: mode, page: pageNum, color, thickness, x1: dragRef.current.x1, y1: dragRef.current.y1, x2: pt.x, y2: pt.y});
    }
  };

  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current?.active) return;
    const pt = toNorm(e);
    const d = dragRef.current;
    dragRef.current = null;
    let next: AnnItem | null = null;
    if (mode === 'pen' || mode === 'highlight') next = {kind: mode, page: pageNum, color, thickness, pts: d.pts};
    else if (mode === 'rect' || mode === 'arrow') next = {kind: mode, page: pageNum, color, thickness, x1: d.x1, y1: d.y1, x2: pt.x, y2: pt.y};
    if (next) {
      setItems((prev) => [...prev, next]);
      setRedoStack([]);
    }
  };

  const exportAnnotated = async () => {
    if (!bytes || !file) return;
    const doc = await PDFDocument.load(bytes);
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const pages = doc.getPages();
    const parseColor = (hex: string) => rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);

    for (const it of items) {
      const p = pages[it.page - 1];
      if (!p) continue;
      const {width: W, height: H} = p.getSize();
      const c = parseColor(it.color);
      if (it.kind === 'pen' || it.kind === 'highlight') {
        for (let i = 1; i < it.pts.length; i++) {
          p.drawLine({
            start: {x: it.pts[i - 1].x * W, y: (1 - it.pts[i - 1].y) * H},
            end: {x: it.pts[i].x * W, y: (1 - it.pts[i].y) * H},
            thickness: it.kind === 'highlight' ? it.thickness * 3.5 : it.thickness,
            color: c,
            opacity: it.kind === 'highlight' ? 0.35 : 1,
          });
        }
      } else if (it.kind === 'rect') {
        const x = Math.min(it.x1, it.x2) * W;
        const w = Math.abs(it.x2 - it.x1) * W;
        const y = (1 - Math.max(it.y1, it.y2)) * H;
        const h = Math.abs(it.y2 - it.y1) * H;
        p.drawRectangle({x, y, width: w, height: h, borderWidth: it.thickness, borderColor: c});
      } else if (it.kind === 'arrow') {
        const sx = it.x1 * W, sy = (1 - it.y1) * H, ex = it.x2 * W, ey = (1 - it.y2) * H;
        p.drawLine({start: {x: sx, y: sy}, end: {x: ex, y: ey}, thickness: it.thickness, color: c});
        const ang = Math.atan2(ey - sy, ex - sx);
        const headLen = Math.max(8, it.thickness * 3.2);
        p.drawLine({
          start: {x: ex, y: ey},
          end: {x: ex - headLen * Math.cos(ang - 0.45), y: ey - headLen * Math.sin(ang - 0.45)},
          thickness: it.thickness,
          color: c,
        });
        p.drawLine({
          start: {x: ex, y: ey},
          end: {x: ex - headLen * Math.cos(ang + 0.45), y: ey - headLen * Math.sin(ang + 0.45)},
          thickness: it.thickness,
          color: c,
        });
      } else if (it.kind === 'note') {
        p.drawText(sanitizeWinAnsiText(it.text).text, {x: it.x * W, y: (1 - it.y) * H, size: Math.max(10, 8 + it.thickness * 1.5), font, color: c});
      }
    }
    const out = await doc.save();
    downloadBlob(new Blob([out as BlobPart], {type: 'application/pdf'}), sanitizeFilename(`annotated-${file.name}`));
    setStatus(`Exported PDF with ${items.length} annotation(s).`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="application/pdf,.pdf" label="Drop PDF to annotate with ink, highlights, shapes, or notes" onFiles={onFiles} />
        {numPages > 0 && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {(['pen', 'highlight', 'rect', 'arrow', 'note'] as const).map((m) => (
                <button key={m} type="button" onClick={() => setMode(m)} className={`px-3 py-1.5 rounded-lg capitalize font-medium ${mode === m ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>
                  {m}
                </button>
              ))}
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-8 w-10 rounded" />
              <label className="inline-flex items-center gap-1.5 px-2">
                <span>Size ({thickness}px)</span>
                <input type="range" min={1} max={14} value={thickness} onChange={(e) => setThickness(Number(e.target.value))} className="w-24" />
              </label>
              {mode === 'note' && <input type="text" value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Comment text" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />}
              <button type="button" disabled={!items.length} onClick={() => { const last = items[items.length - 1]; setItems((p) => p.slice(0, -1)); if (last) setRedoStack((r) => [...r, last]); }} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Undo</button>
              <button type="button" disabled={!redoStack.length} onClick={() => { const nxt = redoStack[redoStack.length - 1]; setRedoStack((r) => r.slice(0, -1)); if (nxt) setItems((p) => [...p, nxt]); }} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Redo</button>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" disabled={pageNum <= 1} onClick={() => setPageNum((p) => p - 1)} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Prev</button>
              <span className="font-mono">Page {pageNum} / {numPages}</span>
              <button type="button" disabled={pageNum >= numPages} onClick={() => setPageNum((p) => p + 1)} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Next</button>
              <button type="button" onClick={exportAnnotated} className="ml-auto px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Save Annotated PDF</button>
            </div>
            <div className="overflow-auto max-h-[500px] rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-3 flex justify-center">
              <div className="relative inline-block">
                <canvas ref={bgRef} className="bg-white shadow block" />
                <canvas
                  ref={overlayRef}
                  onPointerDown={onDown}
                  onPointerMove={onMove}
                  onPointerUp={onUp}
                  className="absolute inset-0 cursor-crosshair touch-none"
                />
              </div>
            </div>
          </>
        )}
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

// #129 PDF Signature Placer
export const PdfSignaturePlacerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [targetPage, setTargetPage] = useState(1);
  const [posX, setPosX] = useState(0.62);
  const [posY, setPosY] = useState(0.78);
  const [sigWidthPct, setSigWidthPct] = useState(24);
  const [sigDataUrl, setSigDataUrl] = useState('');
  const [status, setStatus] = useState('');
  const padRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const previewRef = useRef<HTMLCanvasElement>(null);

  const onFiles = async (files: File[]) => {
    const f = files[0];
    const chk = await validateUploadedFile(f, ['pdf']);
    if (!chk.ok) { setStatus(chk.error); return; }
    const buf = new Uint8Array(await f.arrayBuffer());
    const doc = await loadPdfJsDoc(buf);
    setFile(f); setBytes(buf); setNumPages(doc.numPages); setTargetPage(1);
  };

  useEffect(() => {
    if (!bytes || !previewRef.current || numPages === 0) return;
    let active = true;
    (async () => {
      const doc = await loadPdfJsDoc(bytes);
      const p = await doc.getPage(targetPage);
      const cv = previewRef.current!;
      await renderPdfPageToCanvas(p, cv, 1.0);
      if (!active) return;
      if (sigDataUrl) {
        const img = new Image();
        img.onload = () => {
          const ctx = cv.getContext('2d')!;
          const w = (sigWidthPct / 100) * cv.width;
          const h = (img.height / Math.max(1, img.width)) * w;
          ctx.drawImage(img, posX * cv.width, posY * cv.height, w, h);
        };
        img.src = sigDataUrl;
      }
    })();
    return () => { active = false; };
  }, [bytes, targetPage, numPages, sigDataUrl, posX, posY, sigWidthPct]);

  const padDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = padRef.current!;
    const r = c.getBoundingClientRect();
    const ctx = c.getContext('2d')!;
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(((e.clientX - r.left) / r.width) * c.width, ((e.clientY - r.top) / r.height) * c.height);
    drawingRef.current = true;
  };
  const padMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !padRef.current) return;
    const c = padRef.current;
    const r = c.getBoundingClientRect();
    const ctx = c.getContext('2d')!;
    ctx.lineTo(((e.clientX - r.left) / r.width) * c.width, ((e.clientY - r.top) / r.height) * c.height);
    ctx.stroke();
  };
  const padUp = () => {
    if (!drawingRef.current || !padRef.current) return;
    drawingRef.current = false;
    setSigDataUrl(padRef.current.toDataURL('image/png'));
  };

  const signPdf = async () => {
    if (!bytes || !file || !sigDataUrl) return;
    const doc = await PDFDocument.load(bytes);
    const pngBytes = await fetch(sigDataUrl).then((r) => r.arrayBuffer());
    const img = await doc.embedPng(pngBytes);
    const p = doc.getPages()[targetPage - 1];
    const {width: W, height: H} = p.getSize();
    const drawW = (sigWidthPct / 100) * W;
    const drawH = (img.height / Math.max(1, img.width)) * drawW;
    p.drawImage(img, {
      x: posX * W,
      y: Math.max(0, H - posY * H - drawH),
      width: drawW,
      height: drawH,
    });
    const out = await doc.save();
    downloadBlob(new Blob([out as BlobPart], {type: 'application/pdf'}), sanitizeFilename(`signed-${file.name}`));
    setStatus(`Placed visual signature onto page ${targetPage}.`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Places a visual handwritten or image signature on your PDF. Note: visual signature placement is distinct from cryptographic PKI certificate signing.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="application/pdf,.pdf" label="Drop PDF to place a visual signature" onFiles={onFiles} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="font-semibold">1. Draw Signature or Upload PNG/JPEG</div>
            <canvas ref={padRef} width={340} height={110} onPointerDown={padDown} onPointerMove={padMove} onPointerUp={padUp} className="w-full h-28 rounded-lg border border-slate-300 dark:border-slate-700 bg-white cursor-crosshair touch-none" />
            <div className="flex flex-wrap gap-2 items-center">
              <button type="button" onClick={() => { const c = padRef.current; c?.getContext('2d')?.clearRect(0, 0, c.width, c.height); setSigDataUrl(''); }} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">Clear Pad</button>
              <input type="file" accept="image/png,image/jpeg" onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const url = URL.createObjectURL(f);
                const img = new Image();
                img.onload = () => {
                  const c = document.createElement('canvas');
                  c.width = img.naturalWidth; c.height = img.naturalHeight;
                  c.getContext('2d')!.drawImage(img, 0, 0);
                  setSigDataUrl(c.toDataURL('image/png'));
                  URL.revokeObjectURL(url);
                };
                img.src = url;
              }} />
            </div>
          </div>
          {numPages > 0 && (
            <div className="space-y-2">
              <div className="font-semibold">2. Target Page & Placement (Click PDF preview to position)</div>
              <div className="grid grid-cols-2 gap-2">
                <div><label>Page (1–{numPages})</label><input type="number" min={1} max={numPages} value={targetPage} onChange={(e) => setTargetPage(Math.max(1, Math.min(numPages, Number(e.target.value))))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
                <div><label>Width ({sigWidthPct}%)</label><input type="range" min={8} max={60} value={sigWidthPct} onChange={(e) => setSigWidthPct(Number(e.target.value))} className="w-full mt-3" /></div>
              </div>
              <button type="button" disabled={!sigDataUrl} onClick={signPdf} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold">Embed Visual Signature & Download PDF</button>
            </div>
          )}
        </div>
        {numPages > 0 && (
          <div className="overflow-auto max-h-[460px] rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-3 flex justify-center">
            <canvas
              ref={previewRef}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setPosX(Math.max(0, Math.min(0.9, (e.clientX - r.left) / r.width)));
                setPosY(Math.max(0, Math.min(0.9, (e.clientY - r.top) / r.height)));
              }}
              className="bg-white shadow cursor-pointer"
            />
          </div>
        )}
        {status && <p className="font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};
