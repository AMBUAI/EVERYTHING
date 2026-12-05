import {diffLines} from 'diff';

export function secureRandomId(prefix: string): string {
  const arr = new Uint32Array(2);
  crypto.getRandomValues(arr);
  return `${prefix}_${Date.now().toString(36)}_${arr[0].toString(36)}${arr[1].toString(36).slice(0, 4)}`;
}

// =========================================================================
// MARKDOWN PARSER (SAFE STRUCTURAL AST — ZERO dangerouslySetInnerHTML)
// =========================================================================

export type MdInlineToken =
  | {type: 'text'; value: string}
  | {type: 'bold'; value: string}
  | {type: 'italic'; value: string}
  | {type: 'code'; value: string}
  | {type: 'link'; label: string; href: string}
  | {type: 'wikilink'; target: string};

export type MdBlockToken =
  | {type: 'heading'; level: 1 | 2 | 3 | 4; text: string}
  | {type: 'paragraph'; text: string}
  | {type: 'ul'; items: string[]}
  | {type: 'ol'; items: string[]}
  | {type: 'checklist'; items: Array<{checked: boolean; text: string}>}
  | {type: 'blockquote'; text: string}
  | {type: 'code'; lang: string; code: string}
  | {type: 'table'; headers: string[]; rows: string[][]}
  | {type: 'hr'};

export function parseMarkdownInline(text: string): MdInlineToken[] {
  const tokens: MdInlineToken[] = [];
  const pattern = /(\[\[([^\]]+)\]\]|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(([^)]+)\))/g;
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(text)) !== null) {
    if (m.index > lastIndex) {
      tokens.push({type: 'text', value: text.slice(lastIndex, m.index)});
    }
    if (m[2] !== undefined) {
      tokens.push({type: 'wikilink', target: m[2].trim()});
    } else if (m[3] !== undefined) {
      tokens.push({type: 'code', value: m[3]});
    } else if (m[4] !== undefined) {
      tokens.push({type: 'bold', value: m[4]});
    } else if (m[5] !== undefined) {
      tokens.push({type: 'italic', value: m[5]});
    } else if (m[6] !== undefined && m[7] !== undefined) {
      const checked = validateSafeUrl(m[7]);
      const safeHref = checked.ok ? checked.url : '#';
      tokens.push({type: 'link', label: m[6], href: safeHref});
    }
    lastIndex = m.index + m[0].length;
  }
  if (lastIndex < text.length) {
    tokens.push({type: 'text', value: text.slice(lastIndex)});
  }
  return tokens;
}

export function parseMarkdownBlocks(md: string): MdBlockToken[] {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const blocks: MdBlockToken[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) {
      i++;
      continue;
    }
    if (/^```/.test(trimmed)) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      blocks.push({type: 'code', lang, code: codeLines.join('\n')});
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({type: 'hr'});
      i++;
      continue;
    }
    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      blocks.push({type: 'heading', level: hMatch[1].length as 1 | 2 | 3 | 4, text: hMatch[2]});
      i++;
      continue;
    }
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({type: 'blockquote', text: quoteLines.join(' ')});
      continue;
    }
    // Table detection
    if (trimmed.includes('|') && i + 1 < lines.length && /^\s*\|?\s*[-:| ]+\s*\|?\s*$/.test(lines[i + 1]) && lines[i + 1].includes('-')) {
      const parseRow = (row: string) =>
        row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
      const headers = parseRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|')) {
        rows.push(parseRow(lines[i]));
        i++;
      }
      blocks.push({type: 'table', headers, rows});
      continue;
    }
    if (/^[-*+]\s+\[([ xX])\]\s+/.test(trimmed)) {
      const items: Array<{checked: boolean; text: string}> = [];
      while (i < lines.length) {
        const cm = lines[i].trim().match(/^[-*+]\s+\[([ xX])\]\s+(.*)$/);
        if (!cm) break;
        items.push({checked: cm[1].toLowerCase() === 'x', text: cm[2]});
        i++;
      }
      blocks.push({type: 'checklist', items});
      continue;
    }
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
        i++;
      }
      blocks.push({type: 'ul', items});
      continue;
    }
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push({type: 'ol', items});
      continue;
    }
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,4}\s|```|>|[-*+]\s|\d+\.\s|(-{3,}|\*{3,}))/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push({type: 'paragraph', text: paraLines.join(' ')});
  }
  return blocks;
}

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function exportMarkdownAsSafeHtml(md: string, title = 'Markdown Note'): string {
  const blocks = parseMarkdownBlocks(md);
  const body = blocks
    .map((b) => {
      if (b.type === 'heading') return `<h${b.level}>${escHtml(b.text)}</h${b.level}>`;
      if (b.type === 'paragraph') return `<p>${escHtml(b.text)}</p>`;
      if (b.type === 'blockquote') return `<blockquote>${escHtml(b.text)}</blockquote>`;
      if (b.type === 'hr') return '<hr/>';
      if (b.type === 'code') return `<pre><code>${escHtml(b.code)}</code></pre>`;
      if (b.type === 'ul') return `<ul>${b.items.map((it) => `<li>${escHtml(it)}</li>`).join('')}</ul>`;
      if (b.type === 'ol') return `<ol>${b.items.map((it) => `<li>${escHtml(it)}</li>`).join('')}</ol>`;
      if (b.type === 'checklist') {
        return `<ul>${b.items.map((it) => `<li>[${it.checked ? 'x' : ' '}] ${escHtml(it.text)}</li>`).join('')}</ul>`;
      }
      const th = b.headers.map((h) => `<th>${escHtml(h)}</th>`).join('');
      const trs = b.rows.map((r) => `<tr>${r.map((c) => `<td>${escHtml(c)}</td>`).join('')}</tr>`).join('');
      return `<table><thead><tr>${th}</tr></thead><tbody>${trs}</tbody></table>`;
    })
    .join('\n');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${escHtml(title)}</title></head><body>${body}</body></html>`;
}

// =========================================================================
// PERSONAL WIKI LINKS & BACKLINKS (409)
// =========================================================================

export interface WikiPageSummary {
  id: string;
  title: string;
  content: string;
}

export function extractWikiLinks(content: string): string[] {
  const seen = new Set<string>();
  const matches = content.matchAll(/\[\[([^\]]+)\]\]/g);
  for (const m of matches) {
    const clean = m[1].trim();
    if (clean) seen.add(clean);
  }
  return Array.from(seen);
}

export function analyzeWikiGraph(pages: WikiPageSummary[]): {
  backlinksByTitle: Record<string, string[]>;
  brokenLinksByPageId: Record<string, string[]>;
} {
  const titleSet = new Set(pages.map((p) => p.title.trim().toLowerCase()));
  const backlinksByTitle: Record<string, string[]> = {};
  const brokenLinksByPageId: Record<string, string[]> = {};

  for (const p of pages) {
    backlinksByTitle[p.title] = [];
  }

  for (const p of pages) {
    const links = extractWikiLinks(p.content);
    const broken: string[] = [];
    for (const target of links) {
      const match = pages.find((other) => other.title.trim().toLowerCase() === target.toLowerCase());
      if (match) {
        if (!backlinksByTitle[match.title].includes(p.title)) {
          backlinksByTitle[match.title].push(p.title);
        }
      } else if (!titleSet.has(target.toLowerCase())) {
        broken.push(target);
      }
    }
    brokenLinksByPageId[p.id] = broken;
  }

  return {backlinksByTitle, brokenLinksByPageId};
}

// =========================================================================
// URL VALIDATION & NETSCAPE BOOKMARKS (410)
// =========================================================================

export function validateSafeUrl(raw: string): {ok: true; url: string} | {ok: false; error: string} {
  const trimmed = raw.trim();
  if (!trimmed) return {ok: false, error: 'URL is required.'};
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    return {ok: false, error: 'Blocked unsafe URI scheme.'};
  }
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {ok: false, error: 'Only http:// and https:// URLs are supported.'};
    }
    return {ok: true, url: parsed.toString()};
  } catch {
    return {ok: false, error: 'Invalid URL syntax.'};
  }
}

export interface BookmarkEntry {
  id: string;
  title: string;
  url: string;
  description: string;
  category: string;
  tags: string[];
  createdAt: number;
}

export function exportNetscapeBookmarks(items: BookmarkEntry[]): string {
  const lines = [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>Bookmarks</TITLE>',
    '<H1>Bookmarks</H1>',
    '<DL><p>',
  ];
  for (const b of items) {
    const addDate = Math.floor((b.createdAt || Date.now()) / 1000);
    lines.push(`  <DT><A HREF="${escHtml(b.url)}" ADD_DATE="${addDate}" TAGS="${escHtml(b.tags.join(','))}">${escHtml(b.title)}</A>`);
    if (b.description) lines.push(`  <DD>${escHtml(b.description)}`);
  }
  lines.push('</DL><p>');
  return lines.join('\n');
}

export function parseNetscapeBookmarks(html: string): Array<Omit<BookmarkEntry, 'id' | 'createdAt'>> {
  const out: Array<Omit<BookmarkEntry, 'id' | 'createdAt'>> = [];
  const regex = /<A\s+[^>]*HREF="([^"]+)"[^>]*>([^<]*)<\/A>/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    const valid = validateSafeUrl(m[1]);
    if (!valid.ok) continue;
    const tagMatch = m[0].match(/TAGS="([^"]*)"/i);
    const tags = tagMatch ? tagMatch[1].split(',').map((t) => t.trim()).filter(Boolean) : [];
    out.push({
      title: m[2].trim() || valid.url,
      url: valid.url,
      description: '',
      category: 'Imported',
      tags,
    });
  }
  return out;
}

// =========================================================================
// CITATION ORGANISER & BIBTEX (412, 413)
// =========================================================================

export type CitationStyle = 'APA' | 'MLA' | 'Chicago' | 'IEEE';

export interface CitationFields {
  authors: string;
  year: string;
  title: string;
  publication: string;
  volume?: string;
  pages?: string;
  url?: string;
  doi?: string;
}

export function formatCitationStrict(
  fields: CitationFields,
  style: CitationStyle
): {citation: string; missingFields: string[]; valid: boolean} {
  const missing: string[] = [];
  if (!fields.authors.trim()) missing.push('Authors');
  if (!fields.title.trim()) missing.push('Title');
  if (!fields.year.trim()) missing.push('Year');
  if (!fields.publication.trim()) missing.push('Publication / Publisher');

  const a = fields.authors.trim() || '[Missing Author]';
  const y = fields.year.trim() || '[Missing Year]';
  const t = fields.title.trim() || '[Missing Title]';
  const p = fields.publication.trim() || '[Missing Publication]';
  const vol = fields.volume?.trim();
  const pgs = fields.pages?.trim();
  const loc = fields.doi?.trim()
    ? `https://doi.org/${fields.doi.trim().replace(/^https?:\/\/doi\.org\//i, '')}`
    : fields.url?.trim() || '';

  let citation = '';
  if (style === 'APA') {
    citation = `${a} (${y}). ${t}. ${p}${vol ? `, ${vol}` : ''}${pgs ? `, ${pgs}` : ''}.${loc ? ` ${loc}` : ''}`;
  } else if (style === 'MLA') {
    citation = `${a}. "${t}." ${p}${vol ? `, vol. ${vol}` : ''}, ${y}${pgs ? `, pp. ${pgs}` : ''}.${loc ? ` ${loc}.` : ''}`;
  } else if (style === 'Chicago') {
    citation = `${a}. ${y}. "${t}." ${p}${vol ? ` ${vol}` : ''}${pgs ? `: ${pgs}` : ''}.${loc ? ` ${loc}.` : ''}`;
  } else {
    citation = `${a}, "${t}," ${p}${vol ? `, vol. ${vol}` : ''}${pgs ? `, pp. ${pgs}` : ''}, ${y}.${loc ? ` [Online]. Available: ${loc}` : ''}`;
  }

  return {citation, missingFields: missing, valid: missing.length === 0};
}

export function exportReferencesToBibtex(
  refs: Array<{id: string; title: string; authors: string; publication: string; year: string; url?: string; doi?: string}>
): string {
  return refs
    .map((r, i) => {
      const key = `${(r.authors.split(/[\s,]+/)[0] || 'ref').replace(/[^a-zA-Z0-9]/g, '')}${r.year || i + 1}`;
      const lines = [
        `@misc{${key},`,
        `  title = {${r.title}},`,
        `  author = {${r.authors}},`,
        `  year = {${r.year}},`,
        `  howpublished = {${r.publication}},`,
      ];
      if (r.doi) lines.push(`  doi = {${r.doi}},`);
      if (r.url) lines.push(`  url = {${r.url}},`);
      lines.push('}');
      return lines.join('\n');
    })
    .join('\n\n');
}

// =========================================================================
// NOTE DIFF, MERGE, SPLIT & CONTENT ANALYSER (417, 418, 419, 421, 422)
// =========================================================================

export interface DiffHunk {
  added: boolean;
  removed: boolean;
  value: string;
}

export function compareNoteVersions(olderText: string, newerText: string): {
  hunks: DiffHunk[];
  addedLines: number;
  removedLines: number;
} {
  const parts = diffLines(olderText, newerText);
  let addedLines = 0;
  let removedLines = 0;
  const hunks: DiffHunk[] = parts.map((p) => {
    const count = p.count || 0;
    if (p.added) addedLines += count;
    if (p.removed) removedLines += count;
    return {added: Boolean(p.added), removed: Boolean(p.removed), value: p.value};
  });
  return {hunks, addedLines, removedLines};
}

export function mergeNotes(
  items: Array<{title: string; body: string}>,
  options: {includeHeadings: boolean; separator: string}
): string {
  return items
    .map((item) => {
      const head = options.includeHeadings ? `# ${item.title}\n\n` : '';
      return `${head}${item.body.trimEnd()}`;
    })
    .join(`\n\n${options.separator}\n\n`);
}

export function splitNoteContent(
  content: string,
  mode: 'separator' | 'headings' | 'sections',
  param: string | number
): Array<{title: string; body: string}> {
  const clean = content.replace(/\r\n?/g, '\n');
  if (!clean.trim()) return [];
  if (mode === 'separator') {
    const sep = String(param || '---');
    return clean
      .split(sep)
      .map((part, idx) => ({title: `Section ${idx + 1}`, body: part.trim()}))
      .filter((s) => s.body.length > 0);
  }
  if (mode === 'headings') {
    const level = Math.max(1, Math.min(3, Number(param) || 1));
    const re = new RegExp(`^#{1,${level}}\\s+(.+)$`);
    const sections: Array<{title: string; body: string}> = [];
    let currentTitle = 'Introduction';
    let currentLines: string[] = [];
    for (const line of clean.split('\n')) {
      const m = line.match(re);
      if (m) {
        if (currentLines.join('\n').trim()) {
          sections.push({title: currentTitle, body: currentLines.join('\n').trim()});
        }
        currentTitle = m[1].trim();
        currentLines = [line];
      } else {
        currentLines.push(line);
      }
    }
    if (currentLines.join('\n').trim()) {
      sections.push({title: currentTitle, body: currentLines.join('\n').trim()});
    }
    return sections;
  }
  // N-sections split cleanly by paragraph boundaries when possible, else lines
  const target = Math.max(2, Math.min(20, Number(param) || 2));
  const paras = clean.split(/\n{2,}/).filter((p) => p.trim());
  const units = paras.length >= target ? paras : clean.split('\n').filter((l) => l.trim());
  const chunkSize = Math.max(1, Math.ceil(units.length / target));
  const out: Array<{title: string; body: string}> = [];
  for (let i = 0; i < units.length; i += chunkSize) {
    out.push({
      title: `Part ${out.length + 1}`,
      body: units.slice(i, i + chunkSize).join(paras.length >= target ? '\n\n' : '\n'),
    });
  }
  return out;
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'you', 'are', 'was', 'were', 'from',
  'have', 'has', 'had', 'not', 'but', 'can', 'will', 'all', 'one', 'two', 'into',
  'your', 'about', 'they', 'their', 'what', 'when', 'which', 'there', 'than', 'then',
]);

export interface NoteContentAnalysis {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  paragraphs: number;
  sentences: number;
  readingTimeMinutes: number;
  topWords: Array<{word: string; count: number}>;
  longestParagraph: string;
  longestParagraphWords: number;
}

export function analyzeNoteContent(text: string): NoteContentAnalysis {
  const clean = text.replace(/\r\n?/g, '\n');
  const trimmed = clean.trim();
  if (!trimmed) {
    return {
      words: 0,
      characters: 0,
      charactersNoSpaces: 0,
      paragraphs: 0,
      sentences: 0,
      readingTimeMinutes: 0,
      topWords: [],
      longestParagraph: '',
      longestParagraphWords: 0,
    };
  }
  const wordTokens = trimmed.match(/[\p{L}\p{N}'-]+/gu) || [];
  const paragraphsList = trimmed.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const sentences = trimmed.split(/[.!?]+(?=\s|$)/).map((s) => s.trim()).filter(Boolean).length;

  const freq = new Map<string, number>();
  for (const raw of wordTokens) {
    const w = raw.toLowerCase();
    if (w.length < 3 || STOPWORDS.has(w)) continue;
    freq.set(w, (freq.get(w) || 0) + 1);
  }
  const topWords = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 10)
    .map(([word, count]) => ({word, count}));

  let longestParagraph = '';
  let longestParagraphWords = 0;
  for (const p of paragraphsList) {
    const wc = (p.match(/[\p{L}\p{N}'-]+/gu) || []).length;
    if (wc >= longestParagraphWords) {
      longestParagraphWords = wc;
      longestParagraph = p;
    }
  }

  return {
    words: wordTokens.length,
    characters: clean.length,
    charactersNoSpaces: clean.replace(/\s/g, '').length,
    paragraphs: paragraphsList.length,
    sentences: Math.max(1, sentences),
    readingTimeMinutes: Number((wordTokens.length / 200).toFixed(2)),
    topWords,
    longestParagraph,
    longestParagraphWords,
  };
}

export interface SearchableNoteItem {
  id: string;
  title: string;
  body: string;
  tags: string[];
  updatedAt: number;
}

export function searchNotesAdvanced(
  notes: SearchableNoteItem[],
  params: {
    query: string;
    exactPhrase?: boolean;
    titleOnly?: boolean;
    tags?: string[];
    fromDateYmd?: string;
    toDateYmd?: string;
  }
): SearchableNoteItem[] {
  const q = params.query.trim().toLowerCase();
  const fromTs = params.fromDateYmd ? Date.parse(`${params.fromDateYmd}T00:00:00`) : null;
  const toTs = params.toDateYmd ? Date.parse(`${params.toDateYmd}T23:59:59.999`) : null;
  const reqTags = (params.tags || []).map((t) => t.toLowerCase());

  return notes.filter((n) => {
    if (fromTs && n.updatedAt < fromTs) return false;
    if (toTs && n.updatedAt > toTs) return false;
    if (reqTags.length > 0) {
      const noteTags = n.tags.map((t) => t.toLowerCase());
      if (!reqTags.every((rt) => noteTags.includes(rt))) return false;
    }
    if (!q) return true;
    const hay = params.titleOnly ? n.title.toLowerCase() : `${n.title}\n${n.body}`.toLowerCase();
    if (params.exactPhrase) {
      return hay.includes(q);
    }
    const terms = q.split(/\s+/).filter(Boolean);
    return terms.every((term) => hay.includes(term));
  });
}

export function splitHighlightSegments(text: string, query: string): Array<{text: string; match: boolean}> {
  const q = query.trim();
  if (!q) return [{text, match: false}];
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(${escaped})`, 'ig');
  const parts = text.split(re);
  return parts
    .filter((p) => p.length > 0)
    .map((p) => ({text: p, match: p.toLowerCase() === q.toLowerCase()}));
}

export interface NotesBackupBundle {
  app: 'EVERYTHING-NOTES';
  schemaVersion: 1;
  exportedAt: string;
  notes: Array<{id: string; [key: string]: unknown}>;
}

export function validateNotesBackupBundle(raw: unknown): raw is NotesBackupBundle {
  if (!raw || typeof raw !== 'object') return false;
  const o = raw as Partial<NotesBackupBundle>;
  return o.app === 'EVERYTHING-NOTES' && o.schemaVersion === 1 && Array.isArray(o.notes);
}

export function detectDuplicateIds(
  existing: Array<{id: string}>,
  incoming: Array<{id: string}>
): {duplicateIds: string[]; newIds: string[]} {
  const existingSet = new Set(existing.map((e) => e.id));
  const duplicateIds: string[] = [];
  const newIds: string[] = [];
  for (const item of incoming) {
    if (existingSet.has(item.id)) duplicateIds.push(item.id);
    else newIds.push(item.id);
  }
  return {duplicateIds, newIds};
}
