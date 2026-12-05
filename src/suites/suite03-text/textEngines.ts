export type TextResult<T> = {ok: true; data: T} | {ok: false; error: string};

// 076 Word Counter & 077 Character Counter
export function analyzeWordsMetrics(text: string) {
  const chars = [...text].length;
  const charsNoSpaces = [...text.replace(/\s/g, '')].length;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const sentences = text.trim() ? text.split(/[.!?]+/).filter((s) => s.trim().length > 0).length : 0;
  const paragraphs = text.trim() ? text.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length : 0;
  const lines = text ? text.split(/\r?\n/).length : 0;
  const readMin = Math.max(0, words / 200);
  const speakMin = Math.max(0, words / 130);
  return {chars, charsNoSpaces, words, sentences, paragraphs, lines, readMin, speakMin};
}

export function analyzeCharactersDetailed(text: string) {
  let total = 0;
  let letters = 0;
  let digits = 0;
  let whitespace = 0;
  let punctuation = 0;
  let special = 0;

  for (const ch of text) {
    total++;
    if (/\s/.test(ch)) whitespace++;
    else if (/\p{L}/u.test(ch)) letters++;
    else if (/\p{N}/u.test(ch)) digits++;
    else if (/\p{P}/u.test(ch)) punctuation++;
    else special++;
  }
  return {
    total,
    noSpaces: total - whitespace,
    letters,
    digits,
    whitespace,
    punctuation,
    special,
    utf16Length: text.length,
    utf8Bytes: new TextEncoder().encode(text).length,
  };
}

// 078 Case Converter
export type CaseMode =
  | 'upper'
  | 'lower'
  | 'title'
  | 'capitalized'
  | 'sentence'
  | 'alternating'
  | 'camel'
  | 'snake'
  | 'kebab';

export function convertTextCase(text: string, mode: CaseMode): string {
  const words = text.trim().split(/[\s_-]+/).filter(Boolean);
  switch (mode) {
    case 'upper': return text.toUpperCase();
    case 'lower': return text.toLowerCase();
    case 'capitalized':
      return text.replace(/\p{L}+/gu, (w) => {
        const chars = [...w];
        return chars[0].toUpperCase() + chars.slice(1).join('').toLowerCase();
      });
    case 'title': {
      const minor = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor', 'of', 'on', 'or', 'so', 'the', 'to', 'up', 'yet']);
      let idx = 0;
      const matches = [...text.matchAll(/\p{L}+/gu)];
      const last = matches.length - 1;
      return text.replace(/\p{L}+/gu, (w) => {
        const lower = w.toLowerCase();
        const isEdge = idx === 0 || idx === last;
        idx++;
        if (!isEdge && minor.has(lower)) return lower;
        const chars = [...lower];
        return chars[0].toUpperCase() + chars.slice(1).join('');
      });
    }
    case 'sentence':
      return text.toLowerCase().replace(/(^\s*\p{L}|[.!?]\s+\p{L})/gu, (c) => c.toUpperCase());
    case 'alternating':
      return [...text].map((c, i) => (i % 2 ? c.toLowerCase() : c.toUpperCase())).join('');
    case 'camel':
      return words.map((w, i) => (i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join('');
    case 'snake':
      return words.map((w) => w.toLowerCase()).join('_');
    case 'kebab':
      return words.map((w) => w.toLowerCase()).join('-');
  }
}

// 079 Text Reverse Tool (3 explicit modes)
export type ReverseMode = 'chars' | 'words' | 'lines';
export function reverseTextByMode(text: string, mode: ReverseMode): string {
  if (mode === 'chars') return [...text].reverse().join('');
  if (mode === 'words') return text.split(/(\s+)/).reverse().join('');
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  return text.split(/\r?\n/).reverse().join(eol);
}

// 080 Remove Duplicate Lines
export function deduplicateLines(
  text: string,
  options: {caseSensitive: boolean; trimComparison: boolean}
): {output: string; totalLines: number; uniqueLines: number; removedCount: number} {
  if (!text) return {output: '', totalLines: 0, uniqueLines: 0, removedCount: 0};
  const lines = text.split(/\r?\n/);
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const line of lines) {
    let key = options.trimComparison ? line.trim() : line;
    if (!options.caseSensitive) key = key.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      kept.push(line);
    }
  }
  return {
    output: kept.join('\n'),
    totalLines: lines.length,
    uniqueLines: kept.length,
    removedCount: lines.length - kept.length,
  };
}

// 081 Sort Text Lines
export type SortMode = 'az' | 'za' | 'num-asc' | 'num-desc';
export function sortTextLines(
  text: string,
  mode: SortMode,
  caseSensitive: boolean
): {output: string; nonNumericCount: number} {
  if (!text) return {output: '', nonNumericCount: 0};
  const lines = text.split(/\r?\n/);
  let nonNumericCount = 0;
  if (mode === 'az' || mode === 'za') {
    const sorted = [...lines].sort((a, b) => {
      const cmp = caseSensitive ? (a < b ? -1 : a > b ? 1 : 0) : a.localeCompare(b, undefined, {sensitivity: 'base'});
      return mode === 'az' ? cmp : -cmp;
    });
    return {output: sorted.join('\n'), nonNumericCount: 0};
  }
  const parseNum = (s: string): number | null => {
    const m = s.trim().match(/^[-+]?\d+(?:\.\d+)?/);
    if (!m) {
      nonNumericCount++;
      return null;
    }
    return Number(m[0]);
  };
  const sorted = [...lines].sort((a, b) => {
    const na = parseNum(a);
    const nb = parseNum(b);
    if (na === null && nb === null) return a.localeCompare(b);
    if (na === null) return 1;
    if (nb === null) return -1;
    return mode === 'num-asc' ? na - nb : nb - na;
  });
  return {output: sorted.join('\n'), nonNumericCount};
}

// 082 Text Cleaner
export interface TextCleanerOptions {
  trimLines: boolean;
  collapseSpaces: boolean;
  removeBlankLines: boolean;
  removeZeroWidth: boolean;
  normalizeNbsp: boolean;
}
export function cleanTextSelective(text: string, opts: TextCleanerOptions): {output: string; removedInvisible: number} {
  let out = text;
  let removedInvisible = 0;
  if (opts.removeZeroWidth) {
    const zwRe = /[\u200B-\u200D\uFEFF\u00AD\u2060]/g;
    const matches = out.match(zwRe);
    removedInvisible += matches ? matches.length : 0;
    out = out.replace(zwRe, '');
  }
  if (opts.normalizeNbsp) {
    const nbRe = /\u00A0/g;
    const matches = out.match(nbRe);
    removedInvisible += matches ? matches.length : 0;
    out = out.replace(nbRe, ' ');
  }
  let lines = out.split(/\r?\n/);
  if (opts.trimLines) lines = lines.map((l) => l.trim());
  if (opts.collapseSpaces) lines = lines.map((l) => l.replace(/[ \t]{2,}/g, ' '));
  if (opts.removeBlankLines) lines = lines.filter((l) => l.trim().length > 0);
  return {output: lines.join('\n'), removedInvisible};
}

// 085 Slug Converter
export function convertToSlug(
  text: string,
  options: {separator?: string; lowercase?: boolean; maxLength?: number} = {}
): string {
  const sep = options.separator || '-';
  const escapedSep = sep.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let slug = text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, sep)
    .replace(new RegExp(`^(?:${escapedSep})+|(?:${escapedSep})+$`, 'g'), '');
  if (options.lowercase !== false) slug = slug.toLowerCase();
  if (options.maxLength && options.maxLength > 0 && slug.length > options.maxLength) {
    slug = slug.slice(0, options.maxLength).replace(new RegExp(`(?:${escapedSep})+$`, 'g'), '');
  }
  return slug;
}

// 086 Text to Binary (UTF-8)
export function textToBinaryUtf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  return Array.from(bytes, (b) => b.toString(2).padStart(8, '0')).join(' ');
}

export function binaryUtf8ToText(binStr: string): TextResult<string> {
  const clean = binStr.trim();
  if (!clean) return {ok: true, data: ''};
  const tokens = clean.split(/\s+/);
  const bytes = new Uint8Array(tokens.length);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (!/^[01]{8}$/.test(t)) {
      return {ok: false, error: `Token "${t}" is not an 8-bit binary byte (expected exactly 8 bits of 0/1).`};
    }
    bytes[i] = parseInt(t, 2);
  }
  try {
    return {ok: true, data: new TextDecoder('utf-8', {fatal: true}).decode(bytes)};
  } catch {
    return {ok: false, error: 'Byte sequence does not form valid UTF-8 text.'};
  }
}

// 087 Text to Hex (UTF-8)
export function textToHexUtf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  return Array.from(bytes, (b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
}

export function hexUtf8ToText(hexStr: string): TextResult<string> {
  const compact = hexStr.replace(/\s+/g, '');
  if (!compact) return {ok: true, data: ''};
  if (!/^[0-9a-fA-F]+$/.test(compact) || compact.length % 2 !== 0) {
    return {ok: false, error: 'Hex input must contain an even number of hexadecimal digits (0–9, A–F).'};
  }
  const bytes = new Uint8Array(compact.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(compact.slice(i * 2, i * 2 + 2), 16);
  }
  try {
    return {ok: true, data: new TextDecoder('utf-8', {fatal: true}).decode(bytes)};
  } catch {
    return {ok: false, error: 'Hex bytes do not form valid UTF-8 text.'};
  }
}

// 088 Strict 7-bit ASCII Converter
export function textToAsciiStrict(text: string): TextResult<Array<{char: string; dec: number; hex: string; oct: string}>> {
  const nonAscii: string[] = [];
  const rows: Array<{char: string; dec: number; hex: string; oct: string}> = [];
  let idx = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp > 127) {
      nonAscii.push(`"${ch}" (U+${cp.toString(16).toUpperCase().padStart(4, '0')} at index ${idx})`);
    } else {
      rows.push({
        char: ch,
        dec: cp,
        hex: cp.toString(16).toUpperCase().padStart(2, '0'),
        oct: cp.toString(8).padStart(3, '0'),
      });
    }
    idx++;
  }
  if (nonAscii.length > 0) {
    return {
      ok: false,
      error: `Non-ASCII characters cannot be encoded in 7-bit ASCII (0–127): ${nonAscii.slice(0, 5).join(', ')}${nonAscii.length > 5 ? '...' : ''}. Use Text to Unicode Inspector for full UTF-8.`,
    };
  }
  return {ok: true, data: rows};
}

export function asciiCodesToText(raw: string, base: 10 | 16 | 8): TextResult<string> {
  const clean = raw.trim();
  if (!clean) return {ok: true, data: ''};
  const tokens = clean.split(/[\s,]+/).filter(Boolean);
  let out = '';
  for (const t of tokens) {
    const validRe = base === 10 ? /^\d+$/ : base === 16 ? /^[0-9a-fA-F]+$/ : /^[0-7]+$/;
    if (!validRe.test(t)) return {ok: false, error: `Invalid base-${base} ASCII code "${t}".`};
    const code = parseInt(t, base);
    if (code < 0 || code > 127) {
      return {ok: false, error: `Code ${code} is outside 7-bit ASCII range (0–127).`};
    }
    out += String.fromCharCode(code);
  }
  return {ok: true, data: out};
}

// 089 Unicode Inspector (Code points, character names where available, UTF-16 & UTF-8 representations)
const ASCII_CONTROL_NAMES: Record<number, string> = {
  0: 'NULL', 9: 'CHARACTER TABULATION', 10: 'LINE FEED', 13: 'CARRIAGE RETURN', 27: 'ESCAPE',
  32: 'SPACE', 127: 'DELETE', 160: 'NO-BREAK SPACE', 8203: 'ZERO WIDTH SPACE', 8204: 'ZERO WIDTH NON-JOINER',
  8205: 'ZERO WIDTH JOINER', 65279: 'ZERO WIDTH NO-BREAK SPACE (BOM)',
  0x03a9: 'GREEK CAPITAL LETTER OMEGA', 0x03c0: 'GREEK SMALL LETTER PI', 0x00e9: 'LATIN SMALL LETTER E WITH ACUTE',
  0x20ac: 'EURO SIGN', 0x00a3: 'POUND SIGN', 0x00a5: 'YEN SIGN', 0x20b9: 'INDIAN RUPEE SIGN',
  0x221e: 'INFINITY', 0x2211: 'N-ARY SUMMATION', 0x2192: 'RIGHTWARDS ARROW',
};

function describeCodePointName(ch: string, cp: number): string {
  if (ASCII_CONTROL_NAMES[cp]) return ASCII_CONTROL_NAMES[cp];
  if (cp >= 65 && cp <= 90) return `LATIN CAPITAL LETTER ${ch}`;
  if (cp >= 97 && cp <= 122) return `LATIN SMALL LETTER ${ch.toUpperCase()}`;
  if (cp >= 48 && cp <= 57) return `DIGIT ${ch}`;
  if (cp >= 33 && cp <= 126) return `ASCII SYMBOL / PUNCTUATION (${ch})`;
  if (cp >= 0x0080 && cp <= 0x024f) return `LATIN EXTENDED CHARACTER (${ch})`;
  if (cp >= 0x0370 && cp <= 0x03ff) return `GREEK / COPTIC CHARACTER (${ch})`;
  if (cp >= 0x0900 && cp <= 0x097f) return `DEVANAGARI CHARACTER (${ch})`;
  if (cp >= 0x2200 && cp <= 0x22ff) return `MATHEMATICAL OPERATOR (${ch})`;
  if (cp >= 0x1f300 && cp <= 0x1faff) return `EMOJI / PICTOGRAPH (${ch})`;
  return `UNICODE CHARACTER (${ch})`;
}

export function inspectUnicodeText(text: string) {
  const enc = new TextEncoder();
  return [...text].map((ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    const hex = 'U+' + cp.toString(16).toUpperCase().padStart(4, '0');
    const utf16Units: string[] = [];
    for (let i = 0; i < ch.length; i++) {
      utf16Units.push('0x' + ch.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0'));
    }
    const utf8Bytes = Array.from(enc.encode(ch), (b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
    return {
      ch,
      cp,
      hex,
      name: describeCodePointName(ch, cp),
      utf16: utf16Units.join(' '),
      utf8: utf8Bytes,
    };
  });
}

// 090 URL Codec
export function urlCodec(text: string, op: 'encodeComponent' | 'encodeFull' | 'decode'): TextResult<string> {
  try {
    if (op === 'encodeComponent') return {ok: true, data: encodeURIComponent(text)};
    if (op === 'encodeFull') return {ok: true, data: encodeURI(text)};
    return {ok: true, data: decodeURIComponent(text)};
  } catch {
    return {ok: false, error: 'Malformed percent-encoding sequence in URL string.'};
  }
}

// 091 HTML Entity Codec (safe offline parser, zero script execution)
const HTML_NAMED_DECODE: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", nbsp: '\u00A0',
  copy: '©', reg: '®', trade: '™', euro: '€', pound: '£', mdash: '—', ndash: '–',
};
export function encodeHtmlEntities(text: string, encodeNonAscii = false): string {
  const basic = text.replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c] || c));
  if (!encodeNonAscii) return basic;
  return [...basic].map((ch) => ((ch.codePointAt(0) ?? 0) > 127 ? `&#${ch.codePointAt(0)};` : ch)).join('');
}
export function decodeHtmlEntities(html: string): string {
  return html.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z0-9]+);/g, (full, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const cp = parseInt(entity.slice(2), 16);
      return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : full;
    }
    if (entity.startsWith('#')) {
      const cp = parseInt(entity.slice(1), 10);
      return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : full;
    }
    return HTML_NAMED_DECODE[entity] ?? HTML_NAMED_DECODE[entity.toLowerCase()] ?? full;
  });
}

// 092 Base64 & Base64URL Codec (Node + Browser universal via TextEncoder/Uint8Array)
export function base64EncodeUtf8(text: string, urlSafe: boolean, stripPadding = false): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  let b64 = btoa(bin);
  if (urlSafe) {
    b64 = b64.replace(/\+/g, '-').replace(/\//g, '_');
    if (stripPadding) b64 = b64.replace(/=+$/, '');
  }
  return b64;
}

export function base64DecodeUtf8(input: string, urlSafe: boolean): TextResult<string> {
  let clean = input.trim().replace(/\s+/g, '');
  if (!clean) return {ok: true, data: ''};
  if (urlSafe) {
    clean = clean.replace(/-/g, '+').replace(/_/g, '/');
    while (clean.length % 4 !== 0) clean += '=';
  }
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 !== 0) {
    return {ok: false, error: 'Invalid Base64 format or padding.'};
  }
  try {
    const bin = atob(clean);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return {ok: true, data: new TextDecoder('utf-8', {fatal: true}).decode(bytes)};
  } catch {
    return {ok: false, error: 'Decoded bytes are not valid UTF-8 text.'};
  }
}

// 093 International Morse Code (including punctuation)
export const MORSE_FULL_MAP: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---',
  K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-',
  U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', "'": '.----.', '!': '-.-.--', '/': '-..-.',
  '(': '-.--.', ')': '-.--.-', '&': '.-...', ':': '---...', ';': '-.-.-.', '=': '-...-',
  '+': '.-.-.', '-': '-....-', '_': '..--.-', '"': '.-..-.', '$': '...-..-', '@': '.--.-.',
};
const MORSE_REV_MAP = Object.fromEntries(Object.entries(MORSE_FULL_MAP).map(([k, v]) => [v, k]));

export function encodeToMorse(text: string, wordSep = '/'): {encoded: string; unsupported: string[]} {
  const unsupported: string[] = [];
  const words = text.trim().split(/\s+/).filter(Boolean);
  const encodedWords = words.map((word) => {
    const parts: string[] = [];
    for (const ch of word.toUpperCase()) {
      if (MORSE_FULL_MAP[ch]) parts.push(MORSE_FULL_MAP[ch]);
      else unsupported.push(ch);
    }
    return parts.join(' ');
  });
  return {encoded: encodedWords.filter(Boolean).join(` ${wordSep} `), unsupported: [...new Set(unsupported)]};
}

export function decodeFromMorse(morse: string, wordSep = '/'): {decoded: string; unknownTokens: string[]} {
  const clean = morse.trim();
  if (!clean) return {decoded: '', unknownTokens: []};
  const unknownTokens: string[] = [];
  const words = clean.split(wordSep).map((w) => w.trim()).filter(Boolean);
  const decoded = words
    .map((w) =>
      w
        .split(/\s+/)
        .map((tok) => {
          if (MORSE_REV_MAP[tok]) return MORSE_REV_MAP[tok];
          unknownTokens.push(tok);
          return '?';
        })
        .join('')
    )
    .join(' ');
  return {decoded, unknownTokens: [...new Set(unknownTokens)]};
}

// 094 NATO Phonetic Alphabet (Bidirectional)
export const NATO_ALPHABET: Record<string, string> = {
  A: 'Alfa', B: 'Bravo', C: 'Charlie', D: 'Delta', E: 'Echo', F: 'Foxtrot', G: 'Golf', H: 'Hotel', I: 'India',
  J: 'Juliett', K: 'Kilo', L: 'Lima', M: 'Mike', N: 'November', O: 'Oscar', P: 'Papa', Q: 'Quebec', R: 'Romeo',
  S: 'Sierra', T: 'Tango', U: 'Uniform', V: 'Victor', W: 'Whiskey', X: 'X-ray', Y: 'Yankee', Z: 'Zulu',
  '0': 'Zero', '1': 'One', '2': 'Two', '3': 'Three', '4': 'Four', '5': 'Five', '6': 'Six', '7': 'Seven', '8': 'Eight', '9': 'Niner',
};
const NATO_DECODE: Record<string, string> = {
  ...Object.fromEntries(Object.entries(NATO_ALPHABET).map(([k, v]) => [v.toLowerCase(), k])),
  alpha: 'A', juliet: 'J', xray: 'X', nine: '9', space: ' ', '/': ' ',
};

export function textToNatoWords(text: string): string {
  return [...text.toUpperCase()]
    .map((ch) => (ch === ' ' ? '/' : NATO_ALPHABET[ch] ?? ch))
    .join(' ');
}

export function natoWordsToText(natoText: string): {decoded: string; unrecognized: string[]} {
  const clean = natoText.trim();
  if (!clean) return {decoded: '', unrecognized: []};
  const unrecognized: string[] = [];
  const tokens = clean.split(/[\s,·]+/).filter(Boolean);
  const decoded = tokens
    .map((tok) => {
      const key = tok.toLowerCase();
      if (NATO_DECODE[key] !== undefined) return NATO_DECODE[key];
      unrecognized.push(tok);
      return '?';
    })
    .join('')
    .replace(/\s+/g, ' ');
  return {decoded, unrecognized: [...new Set(unrecognized)]};
}

// 095 Text to Binary Number Formatter (numeric integer decimal <-> binary, distinct from UTF-8 text binary)
export function convertBinaryNumberFormat(
  raw: string,
  dir: 'decToBin' | 'binToDec'
): TextResult<{decimal: string; binary: string; bitLength: number}> {
  const s = raw.trim();
  if (!s) return {ok: false, error: 'Enter a whole integer.'};
  if (dir === 'decToBin') {
    if (!/^[+-]?\d+$/.test(s)) return {ok: false, error: 'Enter a valid decimal integer (e.g. 42 or -255).'};
    const big = BigInt(s);
    const bin = big.toString(2);
    return {ok: true, data: {decimal: big.toString(10), binary: bin, bitLength: bin.replace('-', '').length}};
  }
  const cleanBin = s.replace(/^([+-]?)(0b)/i, '$1');
  if (!/^[+-]?[01]+$/.test(cleanBin)) return {ok: false, error: 'Enter a valid binary integer containing only 0 and 1.'};
  const sign = cleanBin.startsWith('-') ? -1n : 1n;
  const digits = cleanBin.replace(/^[+-]/, '');
  const big = BigInt('0b' + digits) * sign;
  return {ok: true, data: {decimal: big.toString(10), binary: big.toString(2), bitLength: digits.length}};
}

// 096 Line Break Converter
export function inspectAndConvertLineBreaks(text: string, target: 'LF' | 'CRLF' | 'CR') {
  const crlfCount = (text.match(/\r\n/g) || []).length;
  const normalizedLf = text.replace(/\r\n/g, '\n');
  const crCount = (normalizedLf.match(/\r/g) || []).length;
  const lfCount = (text.replace(/\r\n/g, '').match(/\n/g) || []).length;
  const canon = normalizedLf.replace(/\r/g, '\n');
  const eol = target === 'LF' ? '\n' : target === 'CRLF' ? '\r\n' : '\r';
  return {
    output: canon.replace(/\n/g, eol),
    counts: {lf: lfCount, crlf: crlfCount, cr: crCount},
  };
}

// 097 Text Indentation Formatter
export function formatIndentation(
  text: string,
  action: 'indent' | 'outdent' | 'tabsToSpaces' | 'spacesToTabs',
  indentUnit: 'spaces' | 'tab',
  spacesCount: number,
  startLine = 1,
  endLine = Infinity
): string {
  const size = Math.min(16, Math.max(1, Math.round(spacesCount)));
  const prefix = indentUnit === 'tab' ? '\t' : ' '.repeat(size);
  const lines = text.split(/\r?\n/);
  const lo = Math.max(1, Math.round(startLine)) - 1;
  const hi = Math.min(lines.length, Math.round(endLine)) - 1;

  return lines
    .map((line, idx) => {
      if (idx < lo || idx > hi) return line;
      if (action === 'indent') return line === '' ? '' : prefix + line;
      if (action === 'outdent') {
        if (line.startsWith('\t')) return line.slice(1);
        const re = new RegExp(`^ {1,${size}}`);
        return line.replace(re, '');
      }
      if (action === 'tabsToSpaces') return line.replace(/\t/g, ' '.repeat(size));
      return line.replace(new RegExp(`^((?: {${size}})+)`), (m) => '\t'.repeat(m.length / size));
    })
    .join('\n');
}

// 098 Whitespace Visualiser
export function visualizeWhitespaceChars(text: string): {
  visualized: string;
  counts: {spaces: number; tabs: number; nbsp: number; zeroWidth: number; cr: number; lf: number};
} {
  const counts = {spaces: 0, tabs: 0, nbsp: 0, zeroWidth: 0, cr: 0, lf: 0};
  let visualized = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\r' && text[i + 1] === '\n') {
      counts.cr++;
      counts.lf++;
      visualized += '␍␊↵\n';
      i++;
    } else if (ch === ' ') {
      counts.spaces++;
      visualized += '·';
    } else if (ch === '\t') {
      counts.tabs++;
      visualized += '→   ';
    } else if (ch === '\u00A0') {
      counts.nbsp++;
      visualized += '⍽';
    } else if (/[\u200B-\u200D\uFEFF\u00AD\u2060]/.test(ch)) {
      counts.zeroWidth++;
      visualized += '⟦ZWSP⟧';
    } else if (ch === '\r') {
      counts.cr++;
      visualized += '␍\n';
    } else if (ch === '\n') {
      counts.lf++;
      visualized += '␊↵\n';
    } else {
      visualized += ch;
    }
  }
  return {visualized, counts};
}

// 099 Reading Time Calculator
export function calcReadingDuration(text: string, wpm: number): TextResult<{
  words: number;
  minutesExact: number;
  minutesWhole: number;
  secondsRem: number;
  formatted: string;
}> {
  if (!Number.isFinite(wpm) || wpm <= 0) return {ok: false, error: 'Reading speed (WPM) must be greater than 0.'};
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const totalSec = Math.round((words / wpm) * 60);
  const minutesWhole = Math.floor(totalSec / 60);
  const secondsRem = totalSec % 60;
  const formatted = words === 0 ? '0s' : minutesWhole > 0 ? `${minutesWhole}m ${secondsRem}s` : `${secondsRem}s`;
  return {ok: true, data: {words, minutesExact: words / wpm, minutesWhole, secondsRem, formatted}};
}

// 100 Speech Text Preparer
export interface SpeechSegment {
  text: string;
  pauseAfterMs: number;
  isParagraphEnd: boolean;
}

export function prepareSpeechScript(
  raw: string,
  options: {
    cleanWhitespace: boolean;
    stripUrls: boolean;
    expandAbbreviations: boolean;
    sentencePauseMs: number;
    paragraphPauseMs: number;
  }
): {
  cleanedText: string;
  segments: SpeechSegment[];
  formattedScript: string;
  estimatedSeconds: number;
} {
  let cleaned = raw;
  if (options.stripUrls) cleaned = cleaned.replace(/https?:\/\/\S+/gi, 'link');
  if (options.expandAbbreviations) {
    cleaned = cleaned
      .replace(/\be\.g\./gi, 'for example')
      .replace(/\bi\.e\./gi, 'that is')
      .replace(/\betc\./gi, 'et cetera')
      .replace(/\bvs\./gi, 'versus');
  }
  if (options.cleanWhitespace) {
    cleaned = cleaned
      .replace(/[ \t]+/g, ' ')
      .replace(/\r\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  const paragraphs = cleaned ? cleaned.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean) : [];
  const segments: SpeechSegment[] = [];
  for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
    const sentences = paragraphs[pIdx]
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (let sIdx = 0; sIdx < sentences.length; sIdx++) {
      const isLastInPara = sIdx === sentences.length - 1;
      segments.push({
        text: sentences[sIdx],
        pauseAfterMs: isLastInPara ? options.paragraphPauseMs : options.sentencePauseMs,
        isParagraphEnd: isLastInPara,
      });
    }
  }

  const formattedScript = segments
    .map((seg) => `${seg.text} [pause ${(seg.pauseAfterMs / 1000).toFixed(1)}s]`)
    .join('\n');

  const words = cleaned.trim() ? cleaned.trim().split(/\s+/).length : 0;
  const pauseSec = segments.reduce((s, x) => s + x.pauseAfterMs / 1000, 0);
  const estimatedSeconds = Math.round((words / 145) * 60 + pauseSec);
  return {cleanedText: cleaned, segments, formattedScript, estimatedSeconds};
}
