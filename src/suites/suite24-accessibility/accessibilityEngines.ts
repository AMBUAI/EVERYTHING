// =========================================================================
// TEXT LEGIBILITY & SIMPLIFICATION ENGINES (486, 487, 498)
// =========================================================================

export interface LegibilityReport {
  words: number;
  sentences: number;
  paragraphs: number;
  avgSentenceLength: number;
  avgParagraphWords: number;
  avgWordLength: number;
  allCapsWordCount: number;
  repeatedPunctuationCount: number;
  fleschReadingEaseEstimate: number;
  readabilityNote: string;
}

function estimateSyllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 1;
  if (w.length <= 3) return 1;
  const stripped = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = stripped.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

export function analyzeTextLegibility(text: string): LegibilityReport {
  const clean = text.replace(/\r\n?/g, '\n').trim();
  if (!clean) {
    return {
      words: 0,
      sentences: 0,
      paragraphs: 0,
      avgSentenceLength: 0,
      avgParagraphWords: 0,
      avgWordLength: 0,
      allCapsWordCount: 0,
      repeatedPunctuationCount: 0,
      fleschReadingEaseEstimate: 0,
      readabilityNote: 'Enter text to evaluate structural legibility estimates.',
    };
  }
  const wordMatches = clean.match(/[\p{L}\p{N}'-]+/gu) || [];
  const words = wordMatches.length;
  const sentences = Math.max(1, clean.split(/[.!?]+(?=\s|$)/).filter((s) => s.trim()).length);
  const paras = clean.split(/\n{2,}/).filter((p) => p.trim());
  const paragraphs = Math.max(1, paras.length);

  let totalChars = 0;
  let totalSyllables = 0;
  let allCapsWordCount = 0;
  for (const w of wordMatches) {
    totalChars += w.length;
    totalSyllables += estimateSyllables(w);
    if (w.length >= 2 && w === w.toUpperCase() && /[A-Z]/.test(w)) {
      allCapsWordCount += 1;
    }
  }

  const repeatedPunctuationCount = (clean.match(/([!?.,])\1+/g) || []).length;
  const avgSentenceLength = words / sentences;
  const avgWordLength = words > 0 ? totalChars / words : 0;
  const syllablesPerWord = words > 0 ? totalSyllables / words : 1;
  const flesch = 206.835 - 1.015 * avgSentenceLength - 84.6 * syllablesPerWord;
  const clampedFlesch = Math.max(0, Math.min(120, flesch));

  const readabilityNote =
    clampedFlesch >= 70
      ? 'Fairly easy / plain prose estimate'
      : clampedFlesch >= 50
        ? 'Moderate / standard prose estimate'
        : 'Dense or complex prose estimate (consider shorter sentences)';

  return {
    words,
    sentences,
    paragraphs,
    avgSentenceLength: Number(avgSentenceLength.toFixed(1)),
    avgParagraphWords: Number((words / paragraphs).toFixed(1)),
    avgWordLength: Number(avgWordLength.toFixed(2)),
    allCapsWordCount,
    repeatedPunctuationCount,
    fleschReadingEaseEstimate: Number(clampedFlesch.toFixed(1)),
    readabilityNote,
  };
}

/**
 * Strips visual clutter (multiple spaces, tabs, decorative divider runs) and
 * cleanly separates paragraphs & headings while strictly preserving every original word.
 */
export function simplifyTextLayout(text: string): Array<{kind: 'heading' | 'paragraph'; text: string}> {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\t+/g, ' ').split('\n');
  const blocks: Array<{kind: 'heading' | 'paragraph'; text: string}> = [];
  let buf: string[] = [];

  const flushPara = () => {
    if (buf.length > 0) {
      const joined = buf.join(' ').replace(/\s{2,}/g, ' ').trim();
      if (joined) blocks.push({kind: 'paragraph', text: joined});
      buf = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.replace(/\s{2,}/g, ' ').trim();
    if (!line) {
      flushPara();
      continue;
    }
    const mdHeading = line.match(/^#{1,4}\s+(.+)$/);
    if (mdHeading) {
      flushPara();
      blocks.push({kind: 'heading', text: mdHeading[1].trim()});
      continue;
    }
    // Short title-like standalone line without trailing period before content
    if (line.length <= 65 && !/[.!?]$/.test(line) && /^[A-Z0-9]/.test(line) && buf.length === 0) {
      blocks.push({kind: 'heading', text: line});
      continue;
    }
    buf.push(line);
  }
  flushPara();
  return blocks;
}

export function calcReadingWpm(wordCount: number, elapsedMs: number): number {
  if (wordCount <= 0 || elapsedMs <= 0) return 0;
  const mins = elapsedMs / 60000;
  return Math.round(wordCount / mins);
}

// =========================================================================
// WCAG 2.1 COLOUR CONTRAST CHECKER (488)
// =========================================================================

export function parseHexRgb(hex: string): {r: number; g: number; b: number} | null {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16),
    };
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }
  return null;
}

export function relativeLuminance(r: number, g: number, b: number): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function calcWcagContrast(fgHex: string, bgHex: string):
  | {
      ok: true;
      ratio: number;
      aaNormal: boolean;
      aaaNormal: boolean;
      aaLarge: boolean;
      aaaLarge: boolean;
    }
  | {ok: false; error: string} {
  const fg = parseHexRgb(fgHex);
  const bg = parseHexRgb(bgHex);
  if (!fg || !bg) return {ok: false, error: 'Enter valid 3-digit or 6-digit hex colors (e.g. #1E293B).'};
  const l1 = relativeLuminance(fg.r, fg.g, fg.b);
  const l2 = relativeLuminance(bg.r, bg.g, bg.b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  const ratio = Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
  return {
    ok: true,
    ratio,
    aaNormal: ratio >= 4.5,
    aaaNormal: ratio >= 7.0,
    aaLarge: ratio >= 3.0,
    aaaLarge: ratio >= 4.5,
  };
}

// =========================================================================
// COLOUR BLINDNESS APPROXIMATION MATRICES (489)
// =========================================================================

export type CvdSimMode = 'none' | 'protanopia' | 'deuteranopia' | 'tritanopia' | 'grayscale';

export function simulateCvdRgb(
  r: number,
  g: number,
  b: number,
  mode: CvdSimMode
): [number, number, number] {
  if (mode === 'none') return [r, g, b];
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  if (mode === 'grayscale') {
    const y = clamp(0.2126 * r + 0.7152 * g + 0.0722 * b);
    return [y, y, y];
  }
  if (mode === 'protanopia') {
    return [
      clamp(0.567 * r + 0.433 * g),
      clamp(0.558 * r + 0.442 * g),
      clamp(0.242 * g + 0.758 * b),
    ];
  }
  if (mode === 'deuteranopia') {
    return [
      clamp(0.625 * r + 0.375 * g),
      clamp(0.7 * r + 0.3 * g),
      clamp(0.3 * g + 0.7 * b),
    ];
  }
  // tritanopia
  return [
    clamp(0.95 * r + 0.05 * g),
    clamp(0.433 * g + 0.567 * b),
    clamp(0.475 * g + 0.525 * b),
  ];
}

export function simulateCvdHex(hex: string, mode: CvdSimMode): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return hex;
  const [r, g, b] = simulateCvdRgb(rgb.r, rgb.g, rgb.b, mode);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

// =========================================================================
// HTML ALT-TEXT & SCREEN-READER STRUCTURE AUDITORS (491, 494)
// =========================================================================

export interface ImageAltAuditFinding {
  index: number;
  src: string;
  alt: string | null;
  status: 'missing' | 'empty_review' | 'unhelpful' | 'ok';
  message: string;
}

const UNHELPFUL_ALT_PATTERNS = /^(image|img|photo|picture|graphic|icon|logo|banner|thumbnail|screenshot|spacer|pic)$/i;

export function evaluateImageAttributes(
  images: Array<{src: string; hasAltAttr: boolean; altValue: string | null}>
): ImageAltAuditFinding[] {
  return images.map((img, index) => {
    const src = img.src || '(no src)';
    if (!img.hasAltAttr || img.altValue === null) {
      return {
        index: index + 1,
        src,
        alt: null,
        status: 'missing',
        message: 'Missing alt attribute. Add meaningful alt text or explicit alt="" if purely decorative.',
      };
    }
    const trimmed = img.altValue.trim();
    if (trimmed === '') {
      return {
        index: index + 1,
        src,
        alt: '',
        status: 'empty_review',
        message: 'Empty alt="" detected — valid ONLY if decorative; verify manually against page context.',
      };
    }
    if (
      UNHELPFUL_ALT_PATTERNS.test(trimmed) ||
      /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(trimmed)
    ) {
      return {
        index: index + 1,
        src,
        alt: trimmed,
        status: 'unhelpful',
        message: `Unhelpful alt text ("${trimmed}") — describe the purpose/content rather than a generic word or filename.`,
      };
    }
    return {
      index: index + 1,
      src,
      alt: trimmed,
      status: 'ok',
      message: 'Non-empty descriptive alt text present (verify accuracy against context).',
    };
  });
}

/**
 * Pure regex/tag parser for HTML image audit (works cleanly in both DOM and Node test suites).
 * In the browser, callers can also pass DOMParser-extracted descriptors to evaluateImageAttributes.
 */
export function auditHtmlImagesPure(html: string): ImageAltAuditFinding[] {
  const imgs: Array<{src: string; hasAltAttr: boolean; altValue: string | null}> = [];
  const imgTags = html.match(/<img\b[^>]*>/gi) || [];
  for (const tag of imgTags) {
    const srcMatch = tag.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const altMatch = tag.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const hasBareAlt = /\balt(?=\s|>|\/)/i.test(tag);
    const src = srcMatch ? (srcMatch[1] ?? srcMatch[2] ?? srcMatch[3] ?? '') : '';
    const hasAltAttr = Boolean(altMatch || hasBareAlt);
    const altValue = altMatch ? (altMatch[1] ?? altMatch[2] ?? altMatch[3] ?? '') : hasBareAlt ? '' : null;
    imgs.push({src, hasAltAttr, altValue});
  }
  return evaluateImageAttributes(imgs);
}

export interface ScreenReaderAuditSummary {
  headings: Array<{level: number; text: string}>;
  headingOrderIssues: string[];
  landmarksCount: number;
  unlabeledControls: string[];
  emptyButtonsOrLinks: string[];
}

export function auditScreenReaderStructure(snapshot: {
  headings: Array<{level: number; text: string}>;
  landmarksCount: number;
  controls: Array<{tag: string; accessibleName: string}>;
  buttonsAndLinks: Array<{tag: string; accessibleName: string}>;
}): ScreenReaderAuditSummary {
  const headingOrderIssues: string[] = [];
  let prevLevel = 0;
  for (const h of snapshot.headings) {
    if (prevLevel > 0 && h.level > prevLevel + 1) {
      headingOrderIssues.push(`Heading jump detected: <h${prevLevel}> followed by <h${h.level}> ("${h.text || 'empty'}")`);
    }
    prevLevel = h.level;
  }

  const unlabeledControls = snapshot.controls
    .filter((c) => !c.accessibleName.trim())
    .map((c, idx) => `Form control #${idx + 1} (<${c.tag}>) has no associated <label>, aria-label, or aria-labelledby`);

  const emptyButtonsOrLinks = snapshot.buttonsAndLinks
    .filter((b) => !b.accessibleName.trim())
    .map((b, idx) => `<${b.tag}> #${idx + 1} has empty accessible text/aria-label`);

  return {
    headings: snapshot.headings,
    headingOrderIssues,
    landmarksCount: snapshot.landmarksCount,
    unlabeledControls,
    emptyButtonsOrLinks,
  };
}
