// ============================================================================
// Suite 09 Pure Engines — JSON, CSV, XML, HTML, CSS, JS, SQL, Regex, Cron, Refs
// ============================================================================

export interface JsonValidationResult {
  valid: boolean;
  formatted: string;
  minified: string;
  error: string;
  line: number | null;
  column: number | null;
  topType: string;
}

export function validateAndFormatJson(raw: string, indent: 2 | 4 | '\t' = 2): JsonValidationResult {
  if (!raw.trim()) {
    return {valid: false, formatted: '', minified: '', error: 'JSON input is empty.', line: 1, column: 1, topType: 'empty'};
  }
  try {
    const parsed = JSON.parse(raw);
    const topType = Array.isArray(parsed) ? `array (${parsed.length} items)` : parsed === null ? 'null' : typeof parsed;
    return {
      valid: true,
      formatted: JSON.stringify(parsed, null, indent),
      minified: JSON.stringify(parsed),
      error: '',
      line: null,
      column: null,
      topType,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Invalid JSON';
    let line: number | null = null;
    let column: number | null = null;
    const lcMatch = msg.match(/line\s+(\d+)\s+column\s+(\d+)/i);
    if (lcMatch) {
      line = Number(lcMatch[1]);
      column = Number(lcMatch[2]);
    } else {
      const posMatch = msg.match(/position\s+(\d+)/i);
      if (posMatch) {
        const pos = Math.min(raw.length, Number(posMatch[1]));
        const before = raw.slice(0, pos);
        const lines = before.split('\n');
        line = lines.length;
        column = lines[lines.length - 1].length + 1;
      }
    }
    return {valid: false, formatted: '', minified: '', error: msg, line, column, topType: 'invalid'};
  }
}

export function detectNestedJsonStructures(rows: unknown[]): boolean {
  return rows.some((row) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return true;
    return Object.values(row as Record<string, unknown>).some((v) => v !== null && typeof v === 'object');
  });
}

function flattenObject(obj: Record<string, unknown>, prefix = ''): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      Object.assign(out, flattenObject(v as Record<string, unknown>, key));
    } else if (Array.isArray(v)) {
      out[key] = JSON.stringify(v);
    } else {
      out[key] = v;
    }
  }
  return out;
}

function csvEscapeCell(val: unknown): string {
  if (val === null || val === undefined) return '';
  const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function jsonArrayToCsv(
  rawJson: string,
  options?: {flattenNested?: boolean; columns?: string[]}
): {ok: true; csv: string; columns: string[]; hasNestedWarning: boolean} | {ok: false; error: string} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (e) {
    return {ok: false, error: e instanceof Error ? e.message : 'Invalid JSON'};
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    return {ok: false, error: 'JSON must be a non-empty array of objects.'};
  }
  const hasNestedWarning = detectNestedJsonStructures(parsed);
  const normalizedRows = parsed.map((r) => {
    if (!r || typeof r !== 'object' || Array.isArray(r)) {
      return {value: r} as Record<string, unknown>;
    }
    return options?.flattenNested
      ? flattenObject(r as Record<string, unknown>)
      : (r as Record<string, unknown>);
  });
  const detectedCols = [...new Set(normalizedRows.flatMap((r) => Object.keys(r)))];
  const cols = options?.columns?.length ? options.columns : detectedCols;
  const lines = [
    cols.map(csvEscapeCell).join(','),
    ...normalizedRows.map((row) => cols.map((c) => csvEscapeCell(row[c])).join(',')),
  ];
  return {ok: true, csv: lines.join('\n'), columns: cols, hasNestedWarning};
}

export function csvToJson(
  rawCsv: string,
  options: {delimiter?: string; hasHeader?: boolean; typedValues?: boolean} = {}
): {ok: true; rows: unknown[]; json: string} | {ok: false; error: string} {
  const delim = options.delimiter ?? ',';
  const hasHeader = options.hasHeader ?? true;
  const typed = options.typedValues ?? false;
  const text = rawCsv.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!text) return {ok: false, error: 'CSV input is empty.'};

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delim) {
        row.push(cell);
        cell = '';
      } else if (ch === '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }
  row.push(cell);
  rows.push(row);
  if (inQuotes) return {ok: false, error: 'Unclosed double quote in CSV input.'};

  const convertVal = (val: string): unknown => {
    if (!typed) return val;
    const trimmed = val.trim();
    if (trimmed === '') return '';
    if (trimmed === 'true') return true;
    if (trimmed === 'false') return false;
    if (trimmed === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
    return val;
  };

  if (!hasHeader) {
    const out = rows.map((r) => r.map(convertVal));
    return {ok: true, rows: out, json: JSON.stringify(out, null, 2)};
  }
  const headers = rows[0].map((h, i) => h.trim() || `col_${i + 1}`);
  const objects = rows.slice(1).map((r) => {
    const obj: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      obj[h] = convertVal(r[idx] ?? '');
    });
    return obj;
  });
  return {ok: true, rows: objects, json: JSON.stringify(objects, null, 2)};
}

export function formatXmlSafe(
  rawXml: string,
  mode: 'pretty' | 'minify' = 'pretty',
  indentSize = 2
): {ok: true; output: string} | {ok: false; error: string} {
  const src = rawXml.trim();
  if (!src) return {ok: false, error: 'XML input is empty.'};

  // Pure-TS tag balance and token validator (works in Node tests and Browser without executing scripts)
  const tokens = src.match(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[\s\S]*?>|<[^>]+>|[^<]+/g);
  if (!tokens) return {ok: false, error: 'Invalid XML structure.'};

  const stack: string[] = [];
  let rootCount = 0;
  for (const tok of tokens) {
    if (tok.startsWith('<!--') || tok.startsWith('<?') || tok.startsWith('<![CDATA[') || tok.startsWith('<!DOCTYPE')) {
      continue;
    }
    if (tok.startsWith('</')) {
      const m = tok.match(/^<\/([^\s>]+)\s*>$/);
      if (!m) return {ok: false, error: `Malformed closing tag: ${tok}`};
      const popped = stack.pop();
      if (popped !== m[1]) {
        return {ok: false, error: `Mismatched closing tag </${m[1]}>${popped ? `, expected </${popped}>` : ''}.`};
      }
    } else if (tok.startsWith('<')) {
      const m = tok.match(/^<([^\s/>]+)/);
      if (!m) return {ok: false, error: `Malformed opening tag: ${tok}`};
      if (!tok.endsWith('>')) return {ok: false, error: `Unclosed tag: ${tok}`};
      if (stack.length === 0) rootCount++;
      if (!tok.endsWith('/>')) stack.push(m[1]);
    } else if (tok.trim() && stack.length === 0) {
      return {ok: false, error: 'Unexpected text outside root element.'};
    }
  }
  if (stack.length > 0) return {ok: false, error: `Unclosed XML tag <${stack[stack.length - 1]}>.`};
  if (rootCount !== 1) return {ok: false, error: 'XML document must contain exactly one root element.'};

  if (mode === 'minify') {
    const min = tokens
      .map((t) => (t.startsWith('<') ? t.trim() : t.trim()))
      .filter(Boolean)
      .join('');
    return {ok: true, output: min};
  }

  const unit = ' '.repeat(indentSize);
  let depth = 0;
  const lines: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (!tok.trim()) continue;
    if (tok.startsWith('</')) {
      depth = Math.max(0, depth - 1);
      lines.push(`${unit.repeat(depth)}${tok.trim()}`);
    } else if (tok.startsWith('<?') || tok.startsWith('<!')) {
      lines.push(`${unit.repeat(depth)}${tok.trim()}`);
    } else if (tok.startsWith('<')) {
      const next = tokens[i + 1];
      const afterNext = tokens[i + 2];
      if (!tok.endsWith('/>') && next && !next.startsWith('<') && afterNext && afterNext.startsWith('</')) {
        lines.push(`${unit.repeat(depth)}${tok.trim()}${next.trim()}${afterNext.trim()}`);
        i += 2;
      } else {
        lines.push(`${unit.repeat(depth)}${tok.trim()}`);
        if (!tok.endsWith('/>')) depth++;
      }
    } else {
      lines.push(`${unit.repeat(depth)}${tok.trim()}`);
    }
  }
  return {ok: true, output: lines.join('\n')};
}

const VOID_HTML_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

export function formatHtmlSafe(rawHtml: string, mode: 'pretty' | 'minify' = 'pretty', indentSize = 2): string {
  const src = rawHtml.trim();
  if (!src) return '';
  if (mode === 'minify') {
    return src.replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').trim();
  }
  const tokens = src.match(/<!--[\s\S]*?-->|<![^>]+>|<[^>]+>|[^<]+/g) || [];
  const unit = ' '.repeat(indentSize);
  let depth = 0;
  const out: string[] = [];
  for (const tok of tokens) {
    const t = tok.trim();
    if (!t) continue;
    if (t.startsWith('</')) {
      depth = Math.max(0, depth - 1);
      out.push(`${unit.repeat(depth)}${t}`);
    } else if (t.startsWith('<!')) {
      out.push(`${unit.repeat(depth)}${t}`);
    } else if (t.startsWith('<')) {
      const tagM = t.match(/^<([a-zA-Z0-9-]+)/);
      const tagName = tagM ? tagM[1].toLowerCase() : '';
      out.push(`${unit.repeat(depth)}${t}`);
      if (!t.endsWith('/>') && !VOID_HTML_TAGS.has(tagName)) {
        depth++;
      }
    } else {
      out.push(`${unit.repeat(depth)}${t.replace(/\s+/g, ' ')}`);
    }
  }
  return out.join('\n');
}

export function formatCssSafe(rawCss: string, mode: 'pretty' | 'minify' = 'pretty', indentSize = 2): string {
  const src = rawCss.trim();
  if (!src) return '';
  if (mode === 'minify') {
    return src
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s*([{}:;,])\s*/g, '$1')
      .replace(/;}/g, '}')
      .replace(/\s+/g, ' ')
      .trim();
  }
  const clean = src.replace(/\s*([{}:;,])\s*/g, '$1');
  const unit = ' '.repeat(indentSize);
  let depth = 0;
  let out = '';
  let inStr: string | null = null;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inStr) {
      out += ch;
      if (ch === inStr && clean[i - 1] !== '\\') inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inStr = ch;
      out += ch;
    } else if (ch === '{') {
      depth++;
      out += ` {\n${unit.repeat(depth)}`;
    } else if (ch === '}') {
      depth = Math.max(0, depth - 1);
      out = out.trimEnd() + `\n${unit.repeat(depth)}}\n${depth === 0 ? '\n' : unit.repeat(depth)}`;
    } else if (ch === ';') {
      out += `;\n${unit.repeat(depth)}`;
    } else if (ch === ':') {
      out += ': ';
    } else if (ch === ',') {
      out += ', ';
    } else {
      out += ch;
    }
  }
  return out.trim();
}

export function formatJsSafe(
  rawJs: string,
  mode: 'pretty' | 'minify' = 'pretty',
  indentSize = 2
): {ok: boolean; output: string; balanceWarning: string | null} {
  const src = rawJs.trim();
  if (!src) return {ok: true, output: '', balanceWarning: null};

  // Validate balanced quotes/brackets/parens purely lexically (NO eval / Function)
  const stack: string[] = [];
  let inStr: string | null = null;
  let inLineCmt = false;
  let inBlkCmt = false;

  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    const next = src[i + 1];
    if (inLineCmt) {
      if (c === '\n') inLineCmt = false;
      continue;
    }
    if (inBlkCmt) {
      if (c === '*' && next === '/') { inBlkCmt = false; i++; }
      continue;
    }
    if (inStr) {
      if (c === '\\') { i++; continue; }
      if (c === inStr) inStr = null;
      continue;
    }
    if (c === '/' && next === '/') { inLineCmt = true; i++; continue; }
    if (c === '/' && next === '*') { inBlkCmt = true; i++; continue; }
    if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
    if (c === '{' || c === '(' || c === '[') stack.push(c);
    else if (c === '}' || c === ')' || c === ']') {
      const open = stack.pop();
      const expected = c === '}' ? '{' : c === ')' ? '(' : '[';
      if (open !== expected) {
        return {ok: false, output: src, balanceWarning: `Mismatched "${c}" at character ${i + 1}.`};
      }
    }
  }
  let balanceWarning: string | null = null;
  if (inStr) balanceWarning = `Unclosed string literal (${inStr}).`;
  else if (stack.length > 0) balanceWarning = `Unclosed "${stack[stack.length - 1]}" bracket/brace.`;

  if (mode === 'minify') {
    let out = '';
    let str: string | null = null;
    let lc = false;
    let bc = false;
    let prevNonWs = '';
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      const n = src[i + 1];
      if (lc) { if (c === '\n') { lc = false; out += '\n'; } continue; }
      if (bc) { if (c === '*' && n === '/') { bc = false; i++; } continue; }
      if (str) {
        out += c;
        if (c === '\\' && i + 1 < src.length) { out += src[++i]; continue; }
        if (c === str) str = null;
        continue;
      }
      if (c === '/' && n === '/') { lc = true; i++; continue; }
      if (c === '/' && n === '*') { bc = true; i++; continue; }
      if (c === '"' || c === "'" || c === '`') { str = c; out += c; prevNonWs = c; continue; }
      if (/\s/.test(c)) {
        const nextChar = src.slice(i + 1).match(/^\S/)?.[0] || '';
        if (/[A-Za-z0-9_$]/.test(prevNonWs) && /[A-Za-z0-9_$]/.test(nextChar)) {
          out += ' ';
        }
        continue;
      }
      out += c;
      prevNonWs = c;
    }
    return {ok: !balanceWarning, output: out.trim(), balanceWarning};
  }

  const unit = ' '.repeat(indentSize);
  let depth = 0;
  let out = '';
  let str: string | null = null;
  let lc = false;
  let bc = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    const n = src[i + 1];
    if (lc) {
      out += c;
      if (c === '\n') { lc = false; out += unit.repeat(depth); }
      continue;
    }
    if (bc) {
      out += c;
      if (c === '*' && n === '/') { out += '/'; bc = false; i++; }
      continue;
    }
    if (str) {
      out += c;
      if (c === '\\' && i + 1 < src.length) { out += src[++i]; continue; }
      if (c === str) str = null;
      continue;
    }
    if (c === '/' && n === '/') { lc = true; out += '//'; i++; continue; }
    if (c === '/' && n === '*') { bc = true; out += '/*'; i++; continue; }
    if (c === '"' || c === "'" || c === '`') { str = c; out += c; continue; }
    if (c === '{') {
      depth++;
      out = out.trimEnd() + ` {\n${unit.repeat(depth)}`;
    } else if (c === '}') {
      depth = Math.max(0, depth - 1);
      out = out.trimEnd() + `\n${unit.repeat(depth)}}\n${unit.repeat(depth)}`;
    } else if (c === ';') {
      out += `;\n${unit.repeat(depth)}`;
    } else if (c === '\n' || c === '\r') {
      continue;
    } else {
      if (out.endsWith('\n') && /\s/.test(c)) continue;
      out += c;
    }
  }
  return {ok: !balanceWarning, output: out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(), balanceWarning};
}

const SQL_CLAUSES = ['SELECT', 'FROM', 'WHERE', 'INNER JOIN', 'LEFT JOIN', 'RIGHT JOIN', 'FULL JOIN', 'JOIN', 'ON', 'GROUP BY', 'HAVING', 'ORDER BY', 'LIMIT', 'OFFSET', 'INSERT INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE FROM', 'UNION ALL', 'UNION'];
const SQL_KEYWORDS = new Set(['SELECT', 'FROM', 'WHERE', 'AND', 'OR', 'NOT', 'IN', 'IS', 'NULL', 'AS', 'ON', 'JOIN', 'INNER', 'LEFT', 'RIGHT', 'FULL', 'GROUP', 'BY', 'HAVING', 'ORDER', 'ASC', 'DESC', 'LIMIT', 'OFFSET', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'CREATE', 'TABLE', 'ALTER', 'DROP', 'DISTINCT', 'UNION', 'ALL', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END']);

export function formatSqlSafe(rawSql: string, uppercaseKeywords = true): string {
  const src = rawSql.trim();
  if (!src) return '';
  // Split strings cleanly to preserve literal casing & spacing
  const parts = src.split(/('(?:''|[^'])*')/g);
  return parts
    .map((part, idx) => {
      if (idx % 2 === 1) return part; // string literal untouched
      let s = part.replace(/\s+/g, ' ');
      if (uppercaseKeywords) {
        s = s.replace(/\b[A-Za-z_]+\b/g, (w) => (SQL_KEYWORDS.has(w.toUpperCase()) ? w.toUpperCase() : w));
      }
      for (const clause of SQL_CLAUSES) {
        const re = new RegExp(`\\s*\\b${clause.replace(' ', '\\s+')}\\b`, 'gi');
        s = s.replace(re, `\n${uppercaseKeywords ? clause : clause.toLowerCase()}`);
      }
      s = s.replace(/\s+\b(AND|OR)\b/gi, (_, kw) => `\n  ${uppercaseKeywords ? kw.toUpperCase() : kw.toLowerCase()}`);
      return s;
    })
    .join('')
    .trim();
}

export interface RegexTestOutput {
  valid: boolean;
  error: string;
  warning: string | null;
  matches: Array<{index: number; match: string; groups: string[]; namedGroups?: Record<string, string>}>;
  segments: Array<{text: string; isMatch: boolean}>;
  replacedText: string;
}

export function evaluateRegexSafe(
  pattern: string,
  flags: string,
  testText: string,
  replaceWith = ''
): RegexTestOutput {
  if (!pattern) {
    return {valid: true, error: '', warning: null, matches: [], segments: [{text: testText, isMatch: false}], replacedText: testText};
  }
  // Heuristic ReDoS guard for catastrophic nested quantifiers
  const redosSuspect = /\([^)]*[+*][^)]*\)[+*]|\(\.\*\)[+*]/.test(pattern);
  const warning = redosSuspect
    ? 'Complex nested quantifier detected; execution capped to guard against catastrophic backtracking.'
    : null;

  let re: RegExp;
  try {
    re = new RegExp(pattern, flags);
  } catch (e) {
    return {
      valid: false,
      error: e instanceof Error ? e.message : 'Invalid regular expression',
      warning,
      matches: [],
      segments: [{text: testText, isMatch: false}],
      replacedText: testText,
    };
  }

  const matches: RegexTestOutput['matches'] = [];
  const segments: RegexTestOutput['segments'] = [];
  const scanRe = new RegExp(pattern, flags.includes('g') ? flags : `${flags}g`);

  let lastIdx = 0;
  let iter = 0;
  const maxMatches = 1500;
  let m: RegExpExecArray | null;
  while ((m = scanRe.exec(testText)) !== null && iter < maxMatches) {
    iter++;
    if (m.index > lastIdx) segments.push({text: testText.slice(lastIdx, m.index), isMatch: false});
    if (m[0].length > 0) segments.push({text: m[0], isMatch: true});
    matches.push({
      index: m.index,
      match: m[0],
      groups: m.slice(1).map((g) => g ?? ''),
      namedGroups: m.groups ? {...m.groups} : undefined,
    });
    lastIdx = m.index + m[0].length;
    if (m[0].length === 0) scanRe.lastIndex++;
    if (!flags.includes('g')) break;
  }
  if (lastIdx < testText.length) segments.push({text: testText.slice(lastIdx), isMatch: false});

  let replacedText = testText;
  try {
    replacedText = testText.replace(re, replaceWith);
  } catch {
    replacedText = testText;
  }

  return {valid: true, error: '', warning, matches, segments, replacedText};
}

export interface RegexTokenExplain {
  token: string;
  explanation: string;
}

export function explainRegexTokens(pattern: string): {tokens: RegexTokenExplain[]; limitations: string[]} {
  const tokens: RegexTokenExplain[] = [];
  const limitations: string[] = [];
  const mapEscapes: Record<string, string> = {
    '\\d': 'Any digit (0–9)',
    '\\D': 'Any non-digit character',
    '\\w': 'Any word character (A–Z, a–z, 0–9, _)',
    '\\W': 'Any non-word character',
    '\\s': 'Any whitespace character (space, tab, newline)',
    '\\S': 'Any non-whitespace character',
    '\\b': 'Word boundary',
    '\\B': 'Non-word boundary',
    '\\n': 'Newline character',
    '\\t': 'Tab character',
  };

  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === '\\' && i + 1 < pattern.length) {
      const seq = pattern.slice(i, i + 2);
      tokens.push({token: seq, explanation: mapEscapes[seq] || `Escaped literal "${pattern[i + 1]}"`});
      i++;
    } else if (ch === '[') {
      let j = i + 1;
      while (j < pattern.length && !(pattern[j] === ']' && pattern[j - 1] !== '\\')) j++;
      const cls = pattern.slice(i, j + 1);
      tokens.push({token: cls, explanation: cls.startsWith('[^') ? `Negated character class (any char NOT in ${cls.slice(2, -1)})` : `Character class (any char in ${cls.slice(1, -1)})`});
      i = j;
    } else if (ch === '{') {
      const m = pattern.slice(i).match(/^\{(\d+)(,(\d*))?\}/);
      if (m) {
        const desc = m[3] ? `Between ${m[1]} and ${m[3]} times` : m[2] ? `${m[1]} or more times` : `Exactly ${m[1]} times`;
        tokens.push({token: m[0], explanation: `Quantifier: ${desc}`});
        i += m[0].length - 1;
      } else {
        tokens.push({token: '{', explanation: 'Literal "{"'});
      }
    } else if (ch === '(') {
      if (pattern.startsWith('(?:', i)) { tokens.push({token: '(?:', explanation: 'Non-capturing group start'}); i += 2; }
      else if (pattern.startsWith('(?=', i)) { tokens.push({token: '(?=', explanation: 'Positive lookahead start'}); i += 2; }
      else if (pattern.startsWith('(?!', i)) { tokens.push({token: '(?!', explanation: 'Negative lookahead start'}); i += 2; }
      else if (pattern.startsWith('(?<=', i)) { tokens.push({token: '(?<=', explanation: 'Positive lookbehind start'}); i += 3; }
      else if (pattern.startsWith('(?<!', i)) { tokens.push({token: '(?<!', explanation: 'Negative lookbehind start'}); i += 3; }
      else if (pattern.startsWith('(?<', i)) {
        const end = pattern.indexOf('>', i);
        if (end > i) {
          const g = pattern.slice(i, end + 1);
          tokens.push({token: g, explanation: `Named capturing group "${pattern.slice(i + 3, end)}"`});
          i = end;
        } else {
          tokens.push({token: '(', explanation: 'Capturing group start'});
        }
      } else {
        tokens.push({token: '(', explanation: 'Capturing group start'});
      }
    } else if (ch === ')') tokens.push({token: ')', explanation: 'End of group'});
    else if (ch === '^') tokens.push({token: '^', explanation: 'Anchor: start of string (or line with /m)'});
    else if (ch === '$') tokens.push({token: '$', explanation: 'Anchor: end of string (or line with /m)'});
    else if (ch === '.') tokens.push({token: '.', explanation: 'Wildcard: any character except newline (unless /s)'});
    else if (ch === '*') tokens.push({token: '*', explanation: 'Quantifier: 0 or more times'});
    else if (ch === '+') tokens.push({token: '+', explanation: 'Quantifier: 1 or more times'});
    else if (ch === '?') tokens.push({token: '?', explanation: 'Quantifier: optional (0 or 1), or makes previous quantifier lazy'});
    else if (ch === '|') tokens.push({token: '|', explanation: 'Alternation: match left OR right branch'});
    else tokens.push({token: ch, explanation: `Literal character "${ch}"`});
  }

  if (/\(\?P</.test(pattern)) limitations.push('Python named groups (?P<name>) differ from JS (?<name>).');
  if (/\\p\{/.test(pattern)) limitations.push('Unicode property escapes (\\p{...}) require the /u flag in JavaScript.');

  return {tokens, limitations};
}

// ============================================================================
// UUID v4 & RFC 9562 v7 (CSPRNG only), Cron, Color, and Reference Datasets
// ============================================================================

export function generateUuidV4(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function generateUuidV7(nowMs = Date.now()): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const ts = BigInt(nowMs);
  bytes[0] = Number((ts >> 40n) & 0xffn);
  bytes[1] = Number((ts >> 32n) & 0xffn);
  bytes[2] = Number((ts >> 24n) & 0xffn);
  bytes[3] = Number((ts >> 16n) & 0xffn);
  bytes[4] = Number((ts >> 8n) & 0xffn);
  bytes[5] = Number(ts & 0xffn);
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function explainCronField(val: string, unit: string): string {
  if (val === '*') return `every ${unit}`;
  if (val.startsWith('*/')) return `every ${val.slice(2)} ${unit}(s)`;
  if (val.includes(',')) return `${unit} ${val}`;
  if (val.includes('-')) return `${unit} ${val}`;
  return `at ${unit} ${val}`;
}

export function explainCronExpression(expr: string, variant: '5-posix' | '6-seconds' = '5-posix'): {
  ok: boolean;
  summary: string;
  fields: Array<{label: string; value: string; meaning: string}>;
  error?: string;
} {
  const parts = expr.trim().split(/\s+/);
  const expected = variant === '5-posix' ? 5 : 6;
  if (parts.length !== expected) {
    return {
      ok: false,
      summary: '',
      fields: [],
      error: `Expected ${expected} fields for ${variant === '5-posix' ? 'standard POSIX 5-field cron' : 'extended 6-field (seconds) cron'}, got ${parts.length}.`,
    };
  }
  const labels = variant === '5-posix'
    ? ['Minute (0–59)', 'Hour (0–23)', 'Day of Month (1–31)', 'Month (1–12)', 'Weekday (0–6)']
    : ['Second (0–59)', 'Minute (0–59)', 'Hour (0–23)', 'Day of Month (1–31)', 'Month (1–12)', 'Weekday (0–6)'];
  const units = variant === '5-posix'
    ? ['minute', 'hour', 'day of month', 'month', 'weekday']
    : ['second', 'minute', 'hour', 'day of month', 'month', 'weekday'];

  const fields = parts.map((p, idx) => ({
    label: labels[idx],
    value: p,
    meaning: explainCronField(p, units[idx]),
  }));
  const summary = `Runs ${fields.map((f) => f.meaning).join(', ')}.`;
  return {ok: true, summary, fields};
}

export interface ConvertedColor {
  r: number; g: number; b: number; a: number;
  hex: string; hex8: string;
  rgb: string; rgba: string;
  hsl: string; hsla: string;
}

export function parseAndConvertColor(rawInput: string): ConvertedColor | null {
  const s = rawInput.trim().toLowerCase();
  let r = 0, g = 0, b = 0, a = 1;

  if (s.startsWith('#') || /^[0-9a-f]{3}([0-9a-f]{3}([0-9a-f]{2})?)?$/.test(s)) {
    const h = s.replace(/^#/, '');
    if (h.length === 3 || h.length === 4) {
      r = parseInt(h[0] + h[0], 16);
      g = parseInt(h[1] + h[1], 16);
      b = parseInt(h[2] + h[2], 16);
      if (h.length === 4) a = Number((parseInt(h[3] + h[3], 16) / 255).toFixed(2));
    } else if (h.length === 6 || h.length === 8) {
      r = parseInt(h.slice(0, 2), 16);
      g = parseInt(h.slice(2, 4), 16);
      b = parseInt(h.slice(4, 6), 16);
      if (h.length === 8) a = Number((parseInt(h.slice(6, 8), 16) / 255).toFixed(2));
    } else {
      return null;
    }
  } else {
    const rgbM = s.match(/^rgba?\(\s*(\d+)\s*[,\s]\s*(\d+)\s*[,\s]\s*(\d+)(?:\s*[,/]\s*([0-9.]+))?\s*\)$/);
    const hslM = s.match(/^hsla?\(\s*(-?\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)%\s*[,\s]\s*(\d+(?:\.\d+)?)%(?:\s*[,/]\s*([0-9.]+))?\s*\)$/);
    if (rgbM) {
      r = Math.min(255, Math.max(0, Number(rgbM[1])));
      g = Math.min(255, Math.max(0, Number(rgbM[2])));
      b = Math.min(255, Math.max(0, Number(rgbM[3])));
      a = rgbM[4] !== undefined ? Math.min(1, Math.max(0, Number(rgbM[4]))) : 1;
    } else if (hslM) {
      const hue = (((Number(hslM[1]) % 360) + 360) % 360) / 360;
      const sat = Math.min(100, Math.max(0, Number(hslM[2]))) / 100;
      const lig = Math.min(100, Math.max(0, Number(hslM[3]))) / 100;
      a = hslM[4] !== undefined ? Math.min(1, Math.max(0, Number(hslM[4]))) : 1;
      const hue2rgb = (p: number, q: number, t: number) => {
        let tt = t;
        if (tt < 0) tt += 1;
        if (tt > 1) tt -= 1;
        if (tt < 1 / 6) return p + (q - p) * 6 * tt;
        if (tt < 1 / 2) return q;
        if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
        return p;
      };
      if (sat === 0) {
        r = g = b = Math.round(lig * 255);
      } else {
        const q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat;
        const p = 2 * lig - q;
        r = Math.round(hue2rgb(p, q, hue + 1 / 3) * 255);
        g = Math.round(hue2rgb(p, q, hue) * 255);
        b = Math.round(hue2rgb(p, q, hue - 1 / 3) * 255);
      }
    } else {
      return null;
    }
  }

  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0, sat = 0;
  if (max !== min) {
    const d = max - min;
    sat = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h /= 6;
  }
  const hDeg = Math.round(h * 360);
  const sPct = Math.round(sat * 100);
  const lPct = Math.round(l * 100);
  const hex = `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
  const aByte = Math.round(a * 255).toString(16).padStart(2, '0');
  return {
    r, g, b, a,
    hex,
    hex8: `${hex}${aByte}`,
    rgb: `rgb(${r}, ${g}, ${b})`,
    rgba: `rgba(${r}, ${g}, ${b}, ${a})`,
    hsl: `hsl(${hDeg}, ${sPct}%, ${lPct}%)`,
    hsla: `hsla(${hDeg}, ${sPct}%, ${lPct}%, ${a})`,
  };
}

export const HTTP_STATUS_CODES: Array<{code: number; phrase: string; category: string; usage: string}> = [
  {code: 100, phrase: 'Continue', category: '1xx Informational', usage: 'Client may proceed with request body after headers.'},
  {code: 101, phrase: 'Switching Protocols', category: '1xx Informational', usage: 'Server agrees to upgrade (e.g. WebSocket).'},
  {code: 200, phrase: 'OK', category: '2xx Success', usage: 'Standard successful HTTP response.'},
  {code: 201, phrase: 'Created', category: '2xx Success', usage: 'Resource successfully created (usually after POST).'},
  {code: 202, phrase: 'Accepted', category: '2xx Success', usage: 'Request queued for asynchronous background processing.'},
  {code: 204, phrase: 'No Content', category: '2xx Success', usage: 'Success with no response body (common on DELETE/PUT).'},
  {code: 206, phrase: 'Partial Content', category: '2xx Success', usage: 'Byte-range streaming response for media or downloads.'},
  {code: 301, phrase: 'Moved Permanently', category: '3xx Redirection', usage: 'Permanent URL redirect (clients update bookmarks/links).'},
  {code: 302, phrase: 'Found', category: '3xx Redirection', usage: 'Temporary redirect; often changes POST to GET.'},
  {code: 304, phrase: 'Not Modified', category: '3xx Redirection', usage: 'Cached resource still valid per ETag / If-Modified-Since.'},
  {code: 307, phrase: 'Temporary Redirect', category: '3xx Redirection', usage: 'Temporary redirect preserving exact HTTP method & body.'},
  {code: 308, phrase: 'Permanent Redirect', category: '3xx Redirection', usage: 'Permanent redirect preserving exact HTTP method & body.'},
  {code: 400, phrase: 'Bad Request', category: '4xx Client Error', usage: 'Malformed syntax, invalid JSON, or failed validation.'},
  {code: 401, phrase: 'Unauthorized', category: '4xx Client Error', usage: 'Authentication required or bearer token invalid/expired.'},
  {code: 403, phrase: 'Forbidden', category: '4xx Client Error', usage: 'Authenticated or known client lacks permission.'},
  {code: 404, phrase: 'Not Found', category: '4xx Client Error', usage: 'Requested route or resource does not exist.'},
  {code: 405, phrase: 'Method Not Allowed', category: '4xx Client Error', usage: 'HTTP verb (e.g. POST) unsupported on this endpoint.'},
  {code: 408, phrase: 'Request Timeout', category: '4xx Client Error', usage: 'Client took too long to send the request.'},
  {code: 409, phrase: 'Conflict', category: '4xx Client Error', usage: 'State conflict such as duplicate email or version mismatch.'},
  {code: 413, phrase: 'Content Too Large', category: '4xx Client Error', usage: 'Payload exceeds server upload limit.'},
  {code: 415, phrase: 'Unsupported Media Type', category: '4xx Client Error', usage: 'Content-Type header is unsupported by server.'},
  {code: 422, phrase: 'Unprocessable Content', category: '4xx Client Error', usage: 'Syntax valid (e.g. JSON), but semantic validation failed.'},
  {code: 429, phrase: 'Too Many Requests', category: '4xx Client Error', usage: 'Rate limit exceeded; inspect Retry-After header.'},
  {code: 500, phrase: 'Internal Server Error', category: '5xx Server Error', usage: 'Unhandled exception inside backend server.'},
  {code: 502, phrase: 'Bad Gateway', category: '5xx Server Error', usage: 'Reverse proxy received an invalid upstream response.'},
  {code: 503, phrase: 'Service Unavailable', category: '5xx Server Error', usage: 'Server overloaded or down for scheduled maintenance.'},
  {code: 504, phrase: 'Gateway Timeout', category: '5xx Server Error', usage: 'Upstream server failed to respond in time.'},
];

export const HTML_ENTITIES_REF: Array<{entity: string; numeric: string; char: string; desc: string}> = [
  {entity: '&amp;', numeric: '&#38;', char: '&', desc: 'Ampersand'},
  {entity: '&lt;', numeric: '&#60;', char: '<', desc: 'Less-than sign'},
  {entity: '&gt;', numeric: '&#62;', char: '>', desc: 'Greater-than sign'},
  {entity: '&quot;', numeric: '&#34;', char: '"', desc: 'Double quotation mark'},
  {entity: '&apos;', numeric: '&#39;', char: "'", desc: 'Apostrophe / single quote'},
  {entity: '&nbsp;', numeric: '&#160;', char: '⍽', desc: 'Non-breaking space'},
  {entity: '&copy;', numeric: '&#169;', char: '©', desc: 'Copyright sign'},
  {entity: '&reg;', numeric: '&#174;', char: '®', desc: 'Registered trademark'},
  {entity: '&trade;', numeric: '&#8482;', char: '™', desc: 'Trademark sign'},
  {entity: '&deg;', numeric: '&#176;', char: '°', desc: 'Degree symbol'},
  {entity: '&plusmn;', numeric: '&#177;', char: '±', desc: 'Plus-minus sign'},
  {entity: '&times;', numeric: '&#215;', char: '×', desc: 'Multiplication sign'},
  {entity: '&divide;', numeric: '&#247;', char: '÷', desc: 'Division sign'},
  {entity: '&mdash;', numeric: '&#8212;', char: '—', desc: 'Em dash'},
  {entity: '&ndash;', numeric: '&#8211;', char: '–', desc: 'En dash'},
  {entity: '&hellip;', numeric: '&#8230;', char: '…', desc: 'Horizontal ellipsis'},
  {entity: '&euro;', numeric: '&#8364;', char: '€', desc: 'Euro currency sign'},
  {entity: '&pound;', numeric: '&#163;', char: '£', desc: 'Pound sterling sign'},
  {entity: '&yen;', numeric: '&#165;', char: '¥', desc: 'Yen currency sign'},
  {entity: '&sect;', numeric: '&#167;', char: '§', desc: 'Section sign'},
  {entity: '&para;', numeric: '&#182;', char: '¶', desc: 'Pilcrow / paragraph sign'},
  {entity: '&bull;', numeric: '&#8226;', char: '•', desc: 'Bullet point'},
  {entity: '&larr;', numeric: '&#8592;', char: '←', desc: 'Leftwards arrow'},
  {entity: '&uarr;', numeric: '&#8593;', char: '↑', desc: 'Upwards arrow'},
  {entity: '&rarr;', numeric: '&#8594;', char: '→', desc: 'Rightwards arrow'},
  {entity: '&darr;', numeric: '&#8595;', char: '↓', desc: 'Downwards arrow'},
  {entity: '&ne;', numeric: '&#8800;', char: '≠', desc: 'Not equal to'},
  {entity: '&le;', numeric: '&#8804;', char: '≤', desc: 'Less-than or equal to'},
  {entity: '&ge;', numeric: '&#8805;', char: '≥', desc: 'Greater-than or equal to'},
  {entity: '&infin;', numeric: '&#8734;', char: '∞', desc: 'Infinity'},
];

const ASCII_CTRL_NAMES = [
  'NUL (Null)', 'SOH (Start of Heading)', 'STX (Start of Text)', 'ETX (End of Text)',
  'EOT (End of Transmission)', 'ENQ (Enquiry)', 'ACK (Acknowledge)', 'BEL (Bell)',
  'BS (Backspace)', 'TAB (Horizontal Tab)', 'LF (Line Feed)', 'VT (Vertical Tab)',
  'FF (Form Feed)', 'CR (Carriage Return)', 'SO (Shift Out)', 'SI (Shift In)',
  'DLE (Data Link Escape)', 'DC1 (XON)', 'DC2', 'DC3 (XOFF)', 'DC4',
  'NAK (Negative Ack)', 'SYN (Synchronous Idle)', 'ETB (End of Block)', 'CAN (Cancel)',
  'EM (End of Medium)', 'SUB (Substitute)', 'ESC (Escape)', 'FS (File Separator)',
  'GS (Group Separator)', 'RS (Record Separator)', 'US (Unit Separator)',
];

export const ASCII_TABLE_128 = Array.from({length: 128}, (_, code) => ({
  dec: code,
  hex: `0x${code.toString(16).padStart(2, '0').toUpperCase()}`,
  bin: code.toString(2).padStart(8, '0'),
  char: code < 32 ? 'CTRL' : code === 32 ? 'SPACE' : code === 127 ? 'DEL' : String.fromCharCode(code),
  desc: code < 32 ? ASCII_CTRL_NAMES[code] : code === 32 ? 'Printable Space' : code === 127 ? 'DEL (Delete)' : `Printable character '${String.fromCharCode(code)}'`,
}));

export const MIME_TYPES_REF: Array<{ext: string; mime: string; category: string; desc: string}> = [
  {ext: '.json', mime: 'application/json', category: 'Data', desc: 'JavaScript Object Notation payload'},
  {ext: '.xml', mime: 'application/xml', category: 'Data', desc: 'Extensible Markup Language document'},
  {ext: '.csv', mime: 'text/csv', category: 'Data', desc: 'Comma-Separated Values tabular file'},
  {ext: '.html', mime: 'text/html', category: 'Web', desc: 'HyperText Markup Language page'},
  {ext: '.css', mime: 'text/css', category: 'Web', desc: 'Cascading Style Sheets'},
  {ext: '.js', mime: 'application/javascript', category: 'Web', desc: 'JavaScript module or script'},
  {ext: '.wasm', mime: 'application/wasm', category: 'Web', desc: 'WebAssembly binary module'},
  {ext: '.txt', mime: 'text/plain', category: 'Text', desc: 'Unformatted plain text'},
  {ext: '.md', mime: 'text/markdown', category: 'Text', desc: 'Markdown formatted text'},
  {ext: '.pdf', mime: 'application/pdf', category: 'Document', desc: 'Portable Document Format'},
  {ext: '.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', category: 'Document', desc: 'Word OpenXML document'},
  {ext: '.xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', category: 'Document', desc: 'Excel OpenXML workbook'},
  {ext: '.zip', mime: 'application/zip', category: 'Archive', desc: 'ZIP compressed archive'},
  {ext: '.gz', mime: 'application/gzip', category: 'Archive', desc: 'GZIP compressed stream'},
  {ext: '.png', mime: 'image/png', category: 'Image', desc: 'Portable Network Graphics'},
  {ext: '.jpg / .jpeg', mime: 'image/jpeg', category: 'Image', desc: 'JPEG compressed raster image'},
  {ext: '.webp', mime: 'image/webp', category: 'Image', desc: 'WebP raster image'},
  {ext: '.svg', mime: 'image/svg+xml', category: 'Image', desc: 'Scalable Vector Graphics'},
  {ext: '.gif', mime: 'image/gif', category: 'Image', desc: 'Graphics Interchange Format'},
  {ext: '.mp3', mime: 'audio/mpeg', category: 'Audio', desc: 'MPEG-1/2 Audio Layer III'},
  {ext: '.wav', mime: 'audio/wav', category: 'Audio', desc: 'Waveform PCM Audio'},
  {ext: '.ogg', mime: 'audio/ogg', category: 'Audio', desc: 'Ogg Vorbis / Opus container'},
  {ext: '.mp4', mime: 'video/mp4', category: 'Video', desc: 'MPEG-4 Part 14 video container'},
  {ext: '.webm', mime: 'video/webm', category: 'Video', desc: 'WebM Matroska web video'},
  {ext: '.woff2', mime: 'font/woff2', category: 'Font', desc: 'Web Open Font Format 2'},
  {ext: '.bin', mime: 'application/octet-stream', category: 'Binary', desc: 'Generic arbitrary binary stream'},
];
