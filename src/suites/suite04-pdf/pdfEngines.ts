import JSZip from 'jszip';
import {PDFDocument, PageSizes, StandardFonts, rgb} from 'pdf-lib';
import {escapeHtml} from '../../utils/fileValidation';

export interface StandardPageSizeMatch {
  name: string;
  widthPt: number;
  heightPt: number;
  widthMm: number;
  heightMm: number;
  widthIn: number;
  heightIn: number;
  orientation: 'Portrait' | 'Landscape' | 'Square';
  aspectRatio: string;
}

const STANDARD_SIZES: Array<{name: string; w: number; h: number}> = [
  {name: 'A4', w: 595.28, h: 841.89},
  {name: 'A3', w: 841.89, h: 1190.55},
  {name: 'A5', w: 419.53, h: 595.28},
  {name: 'Letter', w: 612, h: 792},
  {name: 'Legal', w: 612, h: 1008},
  {name: 'Tabloid', w: 792, h: 1224},
];

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

export function matchStandardPageSize(widthPt: number, heightPt: number): StandardPageSizeMatch {
  const orientation: 'Portrait' | 'Landscape' | 'Square' =
    Math.abs(widthPt - heightPt) < 2 ? 'Square' : widthPt > heightPt ? 'Landscape' : 'Portrait';
  const minDim = Math.min(widthPt, heightPt);
  const maxDim = Math.max(widthPt, heightPt);

  let matched = 'Custom';
  for (const s of STANDARD_SIZES) {
    if (Math.abs(minDim - s.w) <= 6 && Math.abs(maxDim - s.h) <= 6) {
      matched = s.name;
      break;
    }
  }

  const div = gcd(Math.round(widthPt * 10), Math.round(heightPt * 10));
  const rx = Math.round((widthPt * 10) / div);
  const ry = Math.round((heightPt * 10) / div);
  const aspectRatio =
    rx <= 50 && ry <= 50 ? `${rx}:${ry}` : `${(widthPt / Math.max(1, heightPt)).toFixed(2)}:1`;

  return {
    name: matched,
    widthPt: Number(widthPt.toFixed(2)),
    heightPt: Number(heightPt.toFixed(2)),
    widthMm: Number(((widthPt / 72) * 25.4).toFixed(1)),
    heightMm: Number(((heightPt / 72) * 25.4).toFixed(1)),
    widthIn: Number((widthPt / 72).toFixed(2)),
    heightIn: Number((heightPt / 72).toFixed(2)),
    orientation,
    aspectRatio,
  };
}

export function sanitizeWinAnsiText(text: string): {text: string; replacedCount: number} {
  const map: Record<string, string> = {
    '\u2018': "'",
    '\u2019': "'",
    '\u201C': '"',
    '\u201D': '"',
    '\u2013': '-',
    '\u2014': '-',
    '\u2026': '...',
    '\u2022': '*',
    '\u00A0': ' ',
  };
  let replacedCount = 0;
  let out = '';
  for (const ch of text) {
    if (map[ch]) {
      out += map[ch];
      continue;
    }
    const code = ch.charCodeAt(0);
    if (code === 0x0a || code === 0x0d || code === 0x09 || (code >= 0x20 && code <= 0xff)) {
      out += ch === '\t' ? '    ' : ch;
    } else {
      out += '?';
      replacedCount++;
    }
  }
  return {text: out, replacedCount};
}

export interface TextToPdfOptions {
  pageSize: 'A4' | 'Letter' | 'Legal';
  orientation: 'portrait' | 'landscape';
  marginPt: number;
  fontFamily: 'Helvetica' | 'TimesRoman' | 'Courier';
  fontSize: number;
  lineSpacing: number;
  headerText?: string;
  footerText?: string;
  includePageNumbers?: boolean;
}

export async function buildPdfFromText(
  rawText: string,
  options: TextToPdfOptions
): Promise<{bytes: Uint8Array; pageCount: number; sanitizedChars: number}> {
  const doc = await PDFDocument.create();
  const fontKey =
    options.fontFamily === 'TimesRoman'
      ? StandardFonts.TimesRoman
      : options.fontFamily === 'Courier'
        ? StandardFonts.Courier
        : StandardFonts.Helvetica;
  const font = await doc.embedFont(fontKey);

  const baseSize =
    options.pageSize === 'Letter'
      ? PageSizes.Letter
      : options.pageSize === 'Legal'
        ? PageSizes.Legal
        : PageSizes.A4;
  const pageDims: [number, number] =
    options.orientation === 'landscape' ? [baseSize[1], baseSize[0]] : [baseSize[0], baseSize[1]];

  const margin = Math.max(18, Math.min(120, options.marginPt));
  const fontSize = Math.max(7, Math.min(36, options.fontSize));
  const lineH = fontSize * Math.max(1.0, Math.min(2.6, options.lineSpacing));
  const maxWidth = Math.max(80, pageDims[0] - margin * 2);

  const {text: safeBody, replacedCount} = sanitizeWinAnsiText(rawText);
  const wrappedLines: string[] = [];

  for (const para of safeBody.split(/\r?\n/)) {
    if (!para.trim()) {
      wrappedLines.push('');
      continue;
    }
    const words = para.split(/(\s+)/);
    let current = '';
    for (const part of words) {
      const candidate = current + part;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current.trimEnd()) wrappedLines.push(current.trimEnd());
        if (font.widthOfTextAtSize(part.trimStart(), fontSize) <= maxWidth) {
          current = part.trimStart();
        } else {
          // Force break very long token
          let chunk = '';
          for (const ch of part.trimStart()) {
            if (font.widthOfTextAtSize(chunk + ch, fontSize) > maxWidth && chunk) {
              wrappedLines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        }
      }
    }
    if (current) wrappedLines.push(current.trimEnd());
  }

  if (wrappedLines.length === 0) wrappedLines.push('');

  const topY = pageDims[1] - margin - fontSize;
  const bottomY = margin + (options.footerText || options.includePageNumbers ? 18 : 0);

  let page = doc.addPage(pageDims);
  let y = topY;

  for (const line of wrappedLines) {
    if (y < bottomY) {
      page = doc.addPage(pageDims);
      y = topY;
    }
    if (line) {
      page.drawText(line, {x: margin, y, size: fontSize, font, color: rgb(0.08, 0.1, 0.14)});
    }
    y -= lineH;
  }

  const allPages = doc.getPages();
  const safeHeader = options.headerText ? sanitizeWinAnsiText(options.headerText).text : '';
  const safeFooter = options.footerText ? sanitizeWinAnsiText(options.footerText).text : '';
  allPages.forEach((p, idx) => {
    const {width, height} = p.getSize();
    if (safeHeader) {
      p.drawText(safeHeader.slice(0, 90), {x: margin, y: height - margin * 0.55, size: 9, font, color: rgb(0.4, 0.45, 0.52)});
    }
    if (safeFooter) {
      p.drawText(safeFooter.slice(0, 75), {x: margin, y: margin * 0.45, size: 9, font, color: rgb(0.4, 0.45, 0.52)});
    }
    if (options.includePageNumbers) {
      const label = `Page ${idx + 1} of ${allPages.length}`;
      const lw = font.widthOfTextAtSize(label, 9);
      p.drawText(label, {x: width - margin - lw, y: margin * 0.45, size: 9, font, color: rgb(0.4, 0.45, 0.52)});
    }
  });

  const bytes = await doc.save();
  return {bytes, pageCount: allPages.length, sanitizedChars: replacedCount};
}

export interface DocxParagraphInput {
  text: string;
  headingLevel?: 1 | 2 | 3;
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function buildDocxFromParagraphs(
  paragraphs: DocxParagraphInput[],
  title = 'Converted Document'
): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
      '</Types>'
  );

  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
      '</Relationships>'
  );

  zip.file(
    'word/_rels/document.xml.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>'
  );

  zip.file(
    'word/styles.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:sz w:val="22"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="24"/></w:rPr></w:style>' +
      '</w:styles>'
  );

  zip.file(
    'docProps/core.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${escapeXml(title)}</dc:title></cp:coreProperties>`
  );
  zip.file(
    'docProps/app.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>EVERYTHING</Application></Properties>'
  );

  const pXml = paragraphs
    .map((p) => {
      const styleTag = p.headingLevel ? `<w:pPr><w:pStyle w:val="Heading${p.headingLevel}"/></w:pPr>` : '';
      return `<w:p>${styleTag}<w:r><w:t xml:space="preserve">${escapeXml(p.text)}</w:t></w:r></w:p>`;
    })
    .join('');

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${pXml}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>`
  );

  return zip.generateAsync({type: 'uint8array'});
}

export interface DocxBlock {
  type: 'heading' | 'paragraph' | 'listItem' | 'table';
  level?: 1 | 2 | 3;
  text?: string;
  runs?: Array<{text: string; bold?: boolean; italic?: boolean; underline?: boolean}>;
  rows?: string[][];
}

export interface ParsedDocxResult {
  blocks: DocxBlock[];
  plainText: string;
  wordCount: number;
  charCount: number;
  metadataPageCount: number | null;
  estimatedPageCount: number;
  unsupportedElements: string[];
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/&amp;/g, '&');
}

function parseParagraphXml(pXml: string): DocxBlock {
  const styleMatch = pXml.match(/<w:pStyle\b[^>]*w:val="([^"]+)"/);
  const styleVal = styleMatch?.[1] || '';
  const isList = /<w:numPr\b/.test(pXml);
  let level: 1 | 2 | 3 | undefined;
  if (/Heading1|Title/i.test(styleVal)) level = 1;
  else if (/Heading2|Subtitle/i.test(styleVal)) level = 2;
  else if (/Heading3/i.test(styleVal)) level = 3;

  const runs: Array<{text: string; bold?: boolean; italic?: boolean; underline?: boolean}> = [];
  const rMatches = pXml.match(/<w:r\b[\s\S]*?<\/w:r>/g) || [];
  for (const rXml of rMatches) {
    const tParts = Array.from(rXml.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)).map((m) =>
      decodeXmlEntities(m[1])
    );
    const hasBreak = /<w:br\b/.test(rXml);
    const hasTab = /<w:tab\b/.test(rXml);
    const text = (hasTab ? '\t' : '') + tParts.join('') + (hasBreak ? '\n' : '');
    if (!text) continue;
    const bold = /<w:b(?:\s|\/|>)/.test(rXml) && !/<w:b\s+w:val="(?:0|false)"/.test(rXml);
    const italic = /<w:i(?:\s|\/|>)/.test(rXml) && !/<w:i\s+w:val="(?:0|false)"/.test(rXml);
    const underline = /<w:u\b/.test(rXml) && !/<w:u\s+w:val="none"/.test(rXml);
    runs.push({text, bold, italic, underline});
  }

  const fullText = runs.map((r) => r.text).join('').trim();
  if (level) {
    return {type: 'heading', level, text: fullText, runs};
  }
  if (isList) {
    return {type: 'listItem', text: fullText, runs};
  }
  return {type: 'paragraph', text: fullText, runs};
}

export async function extractDocxContent(docxBytes: Uint8Array): Promise<ParsedDocxResult> {
  const zip = await JSZip.loadAsync(docxBytes);
  const docEntry = zip.file('word/document.xml');
  if (!docEntry) {
    throw new Error('Invalid DOCX archive: missing word/document.xml.');
  }
  const xml = await docEntry.async('string');

  const unsupported: string[] = [];
  if (/<w:drawing\b/.test(xml) || /<w:pict\b/.test(xml)) unsupported.push('Embedded images/drawings');
  if (/<c:chart\b/.test(xml) || /diagrams\//i.test(Object.keys(zip.files).join(','))) {
    unsupported.push('Charts / SmartArt diagrams');
  }
  if (/<w:object\b/.test(xml)) unsupported.push('OLE embedded objects');

  let metadataPageCount: number | null = null;
  const appXml = await zip.file('docProps/app.xml')?.async('string');
  if (appXml) {
    const pagesMatch = appXml.match(/<Pages>(\d+)<\/Pages>/);
    if (pagesMatch) metadataPageCount = Number(pagesMatch[1]);
  }

  // Extract body inner XML
  const bodyMatch = xml.match(/<w:body\b[^>]*>([\s\S]*)<\/w:body>/);
  const body = bodyMatch ? bodyMatch[1] : xml;

  const blocks: DocxBlock[] = [];
  // Scan top-level <w:tbl> and <w:p> in document order
  const tokenRegex = /(<w:tbl\b[\s\S]*?<\/w:tbl>|<w:p\b[\s\S]*?<\/w:p>)/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(body)) !== null) {
    const chunk = match[1];
    if (chunk.startsWith('<w:tbl')) {
      const rows: string[][] = [];
      const rowMatches = chunk.match(/<w:tr\b[\s\S]*?<\/w:tr>/g) || [];
      for (const rXml of rowMatches) {
        const cells: string[] = [];
        const cellMatches = rXml.match(/<w:tc\b[\s\S]*?<\/w:tc>/g) || [];
        for (const cXml of cellMatches) {
          const cellPs = cXml.match(/<w:p\b[\s\S]*?<\/w:p>/g) || [];
          const cellText = cellPs
            .map((p) => parseParagraphXml(p).text || '')
            .filter(Boolean)
            .join(' ');
          cells.push(cellText);
        }
        if (cells.length) rows.push(cells);
      }
      if (rows.length) blocks.push({type: 'table', rows});
    } else {
      const block = parseParagraphXml(chunk);
      if (block.text) blocks.push(block);
    }
  }

  const plainLines: string[] = [];
  for (const b of blocks) {
    if (b.type === 'table' && b.rows) {
      b.rows.forEach((r) => plainLines.push(r.join('\t')));
    } else if (b.type === 'listItem' && b.text) {
      plainLines.push(`• ${b.text}`);
    } else if (b.text) {
      plainLines.push(b.text);
    }
  }
  const plainText = plainLines.join('\n');
  const words = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;
  const estimatedPageCount = Math.max(1, Math.ceil(words / 275));

  return {
    blocks,
    plainText,
    wordCount: words,
    charCount: plainText.length,
    metadataPageCount,
    estimatedPageCount,
    unsupportedElements: unsupported,
  };
}

export function docxToSanitizedHtml(parsed: ParsedDocxResult): string {
  const parts: string[] = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      parts.push('</ul>');
      inList = false;
    }
  };

  const renderRuns = (b: DocxBlock) => {
    if (!b.runs?.length) return escapeHtml(b.text || '');
    return b.runs
      .map((r) => {
        let html = escapeHtml(r.text);
        if (r.bold) html = `<strong>${html}</strong>`;
        if (r.italic) html = `<em>${html}</em>`;
        if (r.underline) html = `<u>${html}</u>`;
        return html;
      })
      .join('');
  };

  for (const b of parsed.blocks) {
    if (b.type === 'listItem') {
      if (!inList) {
        parts.push('<ul>');
        inList = true;
      }
      parts.push(`<li>${renderRuns(b)}</li>`);
      continue;
    }
    closeList();
    if (b.type === 'heading') {
      const tag = `h${b.level || 2}`;
      parts.push(`<${tag}>${renderRuns(b)}</${tag}>`);
    } else if (b.type === 'table' && b.rows) {
      parts.push('<table>');
      b.rows.forEach((row, idx) => {
        const cellTag = idx === 0 ? 'th' : 'td';
        parts.push('<tr>' + row.map((c) => `<${cellTag}>${escapeHtml(c)}</${cellTag}>`).join('') + '</tr>');
      });
      parts.push('</table>');
    } else if (b.text) {
      parts.push(`<p>${renderRuns(b)}</p>`);
    }
  }
  closeList();

  return [
    '<!doctype html>',
    '<html lang="en"><head><meta charset="utf-8"><title>DOCX Export</title>',
    '<style>body{font-family:system-ui,-apple-system,sans-serif;max-width:780px;margin:2rem auto;padding:0 1rem;line-height:1.6;color:#0f172a}table{border-collapse:collapse;width:100%;margin:1rem 0}th,td{border:1px solid #cbd5e1;padding:6px 10px;text-align:left}th{background:#f1f5f9}</style>',
    '</head><body>',
    parts.join('\n'),
    '</body></html>',
  ].join('\n');
}

export function pdfPagesToSanitizedHtml(pages: Array<{pageNumber: number; lines: string[]}>): string {
  const sections = pages.map((p) => {
    const body = p.lines
      .filter((l) => l.trim().length > 0)
      .map((l, idx) => {
        const clean = escapeHtml(l.trim());
        if (idx === 0 && l.trim().length < 72 && !l.trim().endsWith('.')) {
          return `<h2>${clean}</h2>`;
        }
        return `<p>${clean}</p>`;
      })
      .join('\n');
    return `<section data-page="${p.pageNumber}"><h3>Page ${p.pageNumber}</h3>${body || '<p><em>(No extractable text on this page)</em></p>'}</section>`;
  });

  return [
    '<!doctype html>',
    '<html lang="en"><head><meta charset="utf-8"><title>PDF Text Export</title>',
    '<style>body{font-family:system-ui,-apple-system,sans-serif;max-width:800px;margin:2rem auto;padding:0 1rem;line-height:1.55;color:#0f172a}section{border-bottom:1px solid #e2e8f0;padding-bottom:1.25rem;margin-bottom:1.25rem}h3{color:#475569;font-size:.85rem;text-transform:uppercase}</style>',
    '</head><body>',
    sections.join('\n'),
    '</body></html>',
  ].join('\n');
}

// ============================================================================
// Pure-TS MD5, RC4, and ISO 32000-1 Revision 3 (128-bit RC4) PDF Encryptor
// ============================================================================

const MD5_S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];
const MD5_K = Array.from({length: 64}, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0);

function md5Bytes(input: Uint8Array): Uint8Array {
  const bitLen = input.length * 8;
  const padLen = ((56 - ((input.length + 1) % 64)) + 64) % 64;
  const buf = new Uint8Array(input.length + 1 + padLen + 8);
  buf.set(input);
  buf[input.length] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(buf.length - 8, bitLen >>> 0, true);
  dv.setUint32(buf.length - 4, Math.floor(bitLen / 0x100000000) >>> 0, true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  for (let off = 0; off < buf.length; off += 64) {
    const M = new Uint32Array(16);
    for (let j = 0; j < 16; j++) M[j] = dv.getUint32(off + j * 4, true);
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F = 0, g = 0;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }
      const sum = (A + F + MD5_K[i] + M[g]) >>> 0;
      const s = MD5_S[i];
      const rot = ((sum << s) | (sum >>> (32 - s))) >>> 0;
      A = D;
      D = C;
      C = B;
      B = (B + rot) >>> 0;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const out = new Uint8Array(16);
  const odv = new DataView(out.buffer);
  odv.setUint32(0, a0, true);
  odv.setUint32(4, b0, true);
  odv.setUint32(8, c0, true);
  odv.setUint32(12, d0, true);
  return out;
}

function rc4(key: Uint8Array, data: Uint8Array): Uint8Array {
  const S = new Uint8Array(256);
  for (let i = 0; i < 256; i++) S[i] = i;
  let j = 0;
  for (let i = 0; i < 256; i++) {
    j = (j + S[i] + key[i % key.length]) & 0xff;
    const tmp = S[i];
    S[i] = S[j];
    S[j] = tmp;
  }
  const out = new Uint8Array(data.length);
  let a = 0, b = 0;
  for (let k = 0; k < data.length; k++) {
    a = (a + 1) & 0xff;
    b = (b + S[a]) & 0xff;
    const tmp = S[a];
    S[a] = S[b];
    S[b] = tmp;
    out[k] = data[k] ^ S[(S[a] + S[b]) & 0xff];
  }
  return out;
}

const PDF_PADDING = new Uint8Array([
  0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41,
  0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08,
  0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80,
  0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a,
]);

function padPdfPassword(pw: string): Uint8Array {
  const raw = new TextEncoder().encode(pw);
  const out = new Uint8Array(32);
  const copyLen = Math.min(32, raw.length);
  out.set(raw.subarray(0, copyLen), 0);
  if (copyLen < 32) {
    out.set(PDF_PADDING.subarray(0, 32 - copyLen), copyLen);
  }
  return out;
}

function bytesToHex(b: Uint8Array): string {
  return Array.from(b, (v) => v.toString(16).padStart(2, '0')).join('');
}

function xorKey(key: Uint8Array, n: number): Uint8Array {
  const out = new Uint8Array(key.length);
  for (let i = 0; i < key.length; i++) out[i] = key[i] ^ n;
  return out;
}

function findSequence(haystack: Uint8Array, needle: Uint8Array, start = 0): number {
  outer: for (let i = start; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

function decodePdfLiteralString(body: Uint8Array): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < body.length; i++) {
    const b = body[i];
    if (b === 0x5c && i + 1 < body.length) {
      i++;
      const nxt = body[i];
      if (nxt === 0x6e) out.push(0x0a);
      else if (nxt === 0x72) out.push(0x0d);
      else if (nxt === 0x74) out.push(0x09);
      else if (nxt === 0x62) out.push(0x08);
      else if (nxt === 0x66) out.push(0x0c);
      else if (nxt >= 0x30 && nxt <= 0x37) {
        let oct = String.fromCharCode(nxt);
        for (let k = 0; k < 2 && i + 1 < body.length && body[i + 1] >= 0x30 && body[i + 1] <= 0x37; k++) {
          oct += String.fromCharCode(body[++i]);
        }
        out.push(parseInt(oct, 8) & 0xff);
      } else {
        out.push(nxt);
      }
    } else {
      out.push(b);
    }
  }
  return new Uint8Array(out);
}

function hexStringToBytes(hexStr: string): Uint8Array {
  const clean = hexStr.replace(/\s+/g, '');
  const padded = clean.length % 2 === 1 ? `${clean}0` : clean;
  const out = new Uint8Array(padded.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(padded.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function encryptPdfDictOrArrayStrings(segment: Uint8Array, objKey: Uint8Array): Uint8Array {
  const enc = new TextEncoder();
  const out: number[] = [];
  let i = 0;
  while (i < segment.length) {
    const b = segment[i];
    // Literal string (...)
    if (b === 0x28) {
      let depth = 1;
      let j = i + 1;
      while (j < segment.length && depth > 0) {
        if (segment[j] === 0x5c) {
          j += 2;
          continue;
        }
        if (segment[j] === 0x28) depth++;
        else if (segment[j] === 0x29) depth--;
        j++;
      }
      const rawInner = segment.subarray(i + 1, j - 1);
      const decoded = decodePdfLiteralString(rawInner);
      const cipherHex = `<${bytesToHex(rc4(objKey, decoded))}>`;
      for (const cb of enc.encode(cipherHex)) out.push(cb);
      i = j;
      continue;
    }
    // Dictionary delimiters << and >>
    if (b === 0x3c && segment[i + 1] === 0x3c) {
      out.push(0x3c, 0x3c);
      i += 2;
      continue;
    }
    if (b === 0x3e && segment[i + 1] === 0x3e) {
      out.push(0x3e, 0x3e);
      i += 2;
      continue;
    }
    // Hex string <...>
    if (b === 0x3c) {
      let j = i + 1;
      while (j < segment.length && segment[j] !== 0x3e) j++;
      if (j < segment.length) {
        const hexText = new TextDecoder().decode(segment.subarray(i + 1, j));
        const decoded = hexStringToBytes(hexText);
        const cipherHex = `<${bytesToHex(rc4(objKey, decoded))}>`;
        for (const cb of enc.encode(cipherHex)) out.push(cb);
        i = j + 1;
        continue;
      }
    }
    out.push(b);
    i++;
  }
  return new Uint8Array(out);
}

export interface PdfProtectOptions {
  userPassword: string;
  ownerPassword?: string;
  allowPrint?: boolean;
  allowCopy?: boolean;
  allowModify?: boolean;
}

export async function encryptPdfRc4128(
  rawPdfBytes: Uint8Array,
  options: PdfProtectOptions
): Promise<Uint8Array> {
  if (!options.userPassword) {
    throw new Error('A user password is required.');
  }
  // Load and re-save with classic xref & no object streams so every indirect object is cleanly addressable
  const doc = await PDFDocument.load(rawPdfBytes);
  const baseBytes = await doc.save({useObjectStreams: false});

  const enc = new TextEncoder();
  const dec = new TextDecoder('latin1');
  const baseText = dec.decode(baseBytes);

  const idBytes = new Uint8Array(16);
  crypto.getRandomValues(idBytes);

  // Permissions int (ISO 32000-1 Table 22)
  let p = -3904; // base reserved bits
  if (options.allowPrint ?? true) p |= 4;
  if (options.allowModify ?? false) p |= 8;
  if (options.allowCopy ?? true) p |= 16;

  // Owner /O
  const ownerPad = padPdfPassword(options.ownerPassword || options.userPassword);
  let oHash = md5Bytes(ownerPad);
  for (let i = 0; i < 50; i++) oHash = md5Bytes(oHash);
  const userPad = padPdfPassword(options.userPassword);
  let O = rc4(oHash, userPad);
  for (let i = 1; i <= 19; i++) O = rc4(xorKey(oHash, i), O);

  // File encryption key
  const keyInput = new Uint8Array(32 + 32 + 4 + 16);
  keyInput.set(userPad, 0);
  keyInput.set(O, 32);
  new DataView(keyInput.buffer).setInt32(64, p, true);
  keyInput.set(idBytes, 68);
  let fileKey = md5Bytes(keyInput);
  for (let i = 0; i < 50; i++) fileKey = md5Bytes(fileKey);

  // User /U (R=3)
  const uDigestInput = new Uint8Array(32 + 16);
  uDigestInput.set(PDF_PADDING, 0);
  uDigestInput.set(idBytes, 32);
  let U16 = rc4(fileKey, md5Bytes(uDigestInput));
  for (let i = 1; i <= 19; i++) U16 = rc4(xorKey(fileKey, i), U16);
  const U = new Uint8Array(32);
  U.set(U16, 0);

  // Extract Root ref from trailer
  const trailerMatch = baseText.match(/trailer\s*<<([\s\S]*?)>>/);
  if (!trailerMatch) throw new Error('Unable to parse PDF trailer structure.');
  const rootMatch = trailerMatch[1].match(/\/Root\s+(\d+\s+\d+\s+R)/);
  const infoMatch = trailerMatch[1].match(/\/Info\s+(\d+\s+\d+\s+R)/);
  if (!rootMatch) throw new Error('PDF trailer missing /Root reference.');

  // Parse all indirect objects from baseBytes
  const objHeaderRe = /(\d+)\s+(\d+)\s+obj\b/g;
  const objMatches: Array<{num: number; gen: number; start: number; headerEnd: number}> = [];
  let m: RegExpExecArray | null;
  while ((m = objHeaderRe.exec(baseText)) !== null) {
    objMatches.push({
      num: Number(m[1]),
      gen: Number(m[2]),
      start: m.index,
      headerEnd: m.index + m[0].length,
    });
  }

  const endobjBytes = enc.encode('endobj');
  const streamKw = enc.encode('stream');
  const endstreamKw = enc.encode('endstream');

  const chunks: Uint8Array[] = [enc.encode('%PDF-1.7\n%\xE2\xE3\xCF\xD3\n')];
  let byteOffset = chunks[0].length;
  const offsets = new Map<number, number>();
  let maxObjNum = 0;

  for (const om of objMatches) {
    maxObjNum = Math.max(maxObjNum, om.num);
    const endIdx = findSequence(baseBytes, endobjBytes, om.headerEnd);
    if (endIdx < 0) continue;
    const bodyBytes = baseBytes.subarray(om.headerEnd, endIdx);

    const kIn = new Uint8Array(16 + 5);
    kIn.set(fileKey, 0);
    kIn[16] = om.num & 0xff;
    kIn[17] = (om.num >> 8) & 0xff;
    kIn[18] = (om.num >> 16) & 0xff;
    kIn[19] = om.gen & 0xff;
    kIn[20] = (om.gen >> 8) & 0xff;
    const objKey = md5Bytes(kIn);

    const stPos = findSequence(bodyBytes, streamKw);
    let transformedBody: Uint8Array;
    if (stPos >= 0) {
      let dataStart = stPos + streamKw.length;
      if (bodyBytes[dataStart] === 0x0d && bodyBytes[dataStart + 1] === 0x0a) dataStart += 2;
      else if (bodyBytes[dataStart] === 0x0a) dataStart += 1;

      const estPos = findSequence(bodyBytes, endstreamKw, dataStart);
      if (estPos >= dataStart) {
        let dataEnd = estPos;
        if (dataEnd > dataStart && bodyBytes[dataEnd - 1] === 0x0a) dataEnd--;
        if (dataEnd > dataStart && bodyBytes[dataEnd - 1] === 0x0d) dataEnd--;

        const preStream = encryptPdfDictOrArrayStrings(bodyBytes.subarray(0, stPos), objKey);
        const encStream = rc4(objKey, bodyBytes.subarray(dataStart, dataEnd));
        const between = bodyBytes.subarray(stPos, dataStart);
        const after = bodyBytes.subarray(dataEnd);

        transformedBody = new Uint8Array(preStream.length + between.length + encStream.length + after.length);
        let pos = 0;
        transformedBody.set(preStream, pos); pos += preStream.length;
        transformedBody.set(between, pos); pos += between.length;
        transformedBody.set(encStream, pos); pos += encStream.length;
        transformedBody.set(after, pos);
      } else {
        transformedBody = encryptPdfDictOrArrayStrings(bodyBytes, objKey);
      }
    } else {
      transformedBody = encryptPdfDictOrArrayStrings(bodyBytes, objKey);
    }

    const prefix = enc.encode(`${om.num} ${om.gen} obj`);
    const suffix = enc.encode('endobj\n');
    offsets.set(om.num, byteOffset);
    chunks.push(prefix, transformedBody, suffix);
    byteOffset += prefix.length + transformedBody.length + suffix.length;
  }

  // Add /Encrypt dictionary object
  const encryptObjNum = maxObjNum + 1;
  const encryptObjBytes = enc.encode(
    `${encryptObjNum} 0 obj\n<< /Filter /Standard /V 2 /R 3 /Length 128 /P ${p} /O <${bytesToHex(O)}> /U <${bytesToHex(U)}> >>\nendobj\n`
  );
  offsets.set(encryptObjNum, byteOffset);
  chunks.push(encryptObjBytes);
  byteOffset += encryptObjBytes.length;

  // Build xref table
  const xrefOffset = byteOffset;
  const totalSize = encryptObjNum + 1;
  const xrefLines = [`xref\n0 ${totalSize}\n0000000000 65535 f \n`];
  for (let id = 1; id < totalSize; id++) {
    const off = offsets.get(id);
    if (off !== undefined) {
      xrefLines.push(`${String(off).padStart(10, '0')} 00000 n \n`);
    } else {
      xrefLines.push('0000000000 65535 f \n');
    }
  }
  const idHex = bytesToHex(idBytes);
  const infoStr = infoMatch ? ` /Info ${infoMatch[1]}` : '';
  const trailerStr = `trailer\n<< /Size ${totalSize} /Root ${rootMatch[1]}${infoStr} /Encrypt ${encryptObjNum} 0 R /ID [<${idHex}> <${idHex}>] >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(enc.encode(xrefLines.join('') + trailerStr));

  const totalLen = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(totalLen);
  let pOff = 0;
  for (const c of chunks) {
    out.set(c, pOff);
    pOff += c.length;
  }
  return out;
}

export interface PdfValidationReport {
  hasPdfHeader: boolean;
  hasEofMarker: boolean;
  isEncrypted: boolean;
  pdfLibReadable: boolean;
  pageCount: number | null;
  issues: string[];
  checks: string[];
  repairedBytes?: Uint8Array;
  repairNote?: string;
}

export async function validateAndAttemptSafePdfRepair(bytes: Uint8Array): Promise<PdfValidationReport> {
  const headText = new TextDecoder('latin1').decode(bytes.subarray(0, 1024));
  const tailText = new TextDecoder('latin1').decode(bytes.subarray(Math.max(0, bytes.length - 2048)));
  const hasPdfHeader = headText.includes('%PDF-');
  const hasEofMarker = tailText.includes('%%EOF');
  const fullLatin = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 262144)));
  const isEncryptedHint = /\/Encrypt\s+\d+\s+\d+\s+R/.test(fullLatin) || /\/Encrypt\s*<</.test(tailText);

  const checks: string[] = [];
  const issues: string[] = [];

  if (hasPdfHeader) checks.push('Valid %PDF- header signature found.');
  else issues.push('Missing standard %PDF- header signature.');

  if (hasEofMarker) checks.push('Standard %%EOF trailer marker found.');
  else issues.push('Missing %%EOF trailer marker (file may be truncated).');

  let pdfLibReadable = false;
  let pageCount: number | null = null;
  let isEncrypted = isEncryptedHint;
  let repairedBytes: Uint8Array | undefined;
  let repairNote: string | undefined;

  try {
    const doc = await PDFDocument.load(bytes, {ignoreEncryption: true});
    isEncrypted = isEncrypted || doc.isEncrypted;
    pageCount = doc.getPageCount();
    pdfLibReadable = true;
    checks.push(`PDF structural parser loaded ${pageCount} page(s).`);

    if (isEncrypted) {
      issues.push('Document is encrypted. Structural rewrite skipped to preserve protection.');
    } else {
      const rebuilt = await PDFDocument.create();
      const copied = await rebuilt.copyPages(doc, doc.getPageIndices());
      copied.forEach((p) => rebuilt.addPage(p));
      repairedBytes = await rebuilt.save();
      checks.push('Non-destructive structural re-serialization succeeded into a fresh copy.');
      repairNote = 'Generated a cleanly re-serialized PDF copy without altering the original file.';
    }
  } catch (e) {
    issues.push(`PDF structural parse error: ${e instanceof Error ? e.message : 'Unable to parse object tree'}`);
  }

  return {
    hasPdfHeader,
    hasEofMarker,
    isEncrypted,
    pdfLibReadable,
    pageCount,
    issues,
    checks,
    repairedBytes,
    repairNote,
  };
}
