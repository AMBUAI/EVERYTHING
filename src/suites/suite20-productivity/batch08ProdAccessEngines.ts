// Pure TypeScript Engines for Batch 08 Productivity (#776-#786, #798-#800) & Accessibility (#787-#797)
import {analyzeTextLegibility, calcWcagContrast} from '../suite24-accessibility/accessibilityEngines';
import {calcHabitStreakStats, calcMonthlyCompletionPct} from './productivityEngines';
import {validateSafeUrl} from './notesEngines';

export {calcWcagContrast, validateSafeUrl, calcHabitStreakStats, calcMonthlyCompletionPct};

// #780 Personal Time Audit Distribution
export type TimeAuditCategory = 'Work' | 'Study' | 'Rest' | 'Travel' | 'Entertainment' | 'Other';

export interface TimeAuditEntry {
  id: string;
  dateYmd: string;
  category: TimeAuditCategory;
  minutes: number;
  label: string;
}

export function summarizeTimeAudit(entries: TimeAuditEntry[]): {
  totalMinutes: number;
  byCategory: Array<{category: TimeAuditCategory; minutes: number; percentage: number}>;
} {
  const cats: TimeAuditCategory[] = ['Work', 'Study', 'Rest', 'Travel', 'Entertainment', 'Other'];
  const totals = new Map<TimeAuditCategory, number>(cats.map((c) => [c, 0]));
  let totalMinutes = 0;
  for (const e of entries) {
    if (e.minutes > 0) {
      totals.set(e.category, (totals.get(e.category) || 0) + e.minutes);
      totalMinutes += e.minutes;
    }
  }
  const byCategory = cats.map((category) => {
    const minutes = totals.get(category) || 0;
    return {
      category,
      minutes,
      percentage: totalMinutes > 0 ? Number(((minutes / totalMinutes) * 100).toFixed(1)) : 0,
    };
  });
  return {totalMinutes, byCategory};
}

// #795 Screen Reader HTML & Content Checker (works cleanly in browser & Node tests)
export interface HtmlAccessibilityAuditResult {
  headings: Array<{level: number; text: string}>;
  headingSkips: string[];
  imagesMissingAlt: string[];
  genericLinkTexts: string[];
  unlabeledInputs: string[];
  emptyInteractive: string[];
  totalIssues: number;
}

const GENERIC_LINK_LABELS = new Set(['click here', 'here', 'read more', 'more', 'learn more', 'link']);

export function inspectHtmlAccessibility(html: string): HtmlAccessibilityAuditResult {
  const headings: Array<{level: number; text: string}> = [];
  const headingRegex = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
  let hm: RegExpExecArray | null;
  while ((hm = headingRegex.exec(html)) !== null) {
    const text = hm[2].replace(/<[^>]+>/g, '').trim();
    headings.push({level: Number(hm[1]), text});
  }

  const headingSkips: string[] = [];
  let prev = 0;
  for (const h of headings) {
    if (prev > 0 && h.level > prev + 1) {
      headingSkips.push(`Skipped heading level: <h${prev}> followed by <h${h.level}> ("${h.text || 'empty'}")`);
    }
    prev = h.level;
  }

  const imagesMissingAlt: string[] = [];
  const imgTags = html.match(/<img\b[^>]*>/gi) || [];
  imgTags.forEach((tag, idx) => {
    const hasAlt = /\balt\s*=|\balt(?=\s|>|\/)/i.test(tag);
    if (!hasAlt) {
      const srcM = tag.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      imagesMissingAlt.push(`<img> #${idx + 1} (${srcM?.[1] || srcM?.[2] || 'no src'}) is missing an alt attribute.`);
    }
  });

  const genericLinkTexts: string[] = [];
  const emptyInteractive: string[] = [];
  const anchorRegex = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let am: RegExpExecArray | null;
  let aIdx = 0;
  while ((am = anchorRegex.exec(html)) !== null) {
    aIdx++;
    const attrs = am[1];
    const text = am[2].replace(/<[^>]+>/g, '').trim();
    const ariaM = attrs.match(/\baria-label\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const name = (ariaM?.[1] || ariaM?.[2] || text).trim();
    if (!name) {
      emptyInteractive.push(`<a> #${aIdx} has empty accessible link text.`);
    } else if (GENERIC_LINK_LABELS.has(name.toLowerCase())) {
      genericLinkTexts.push(`<a> #${aIdx} uses generic non-descriptive text "${name}".`);
    }
  }

  const btnRegex = /<button\b([^>]*)>([\s\S]*?)<\/button>/gi;
  let bm: RegExpExecArray | null;
  let bIdx = 0;
  while ((bm = btnRegex.exec(html)) !== null) {
    bIdx++;
    const attrs = bm[1];
    const text = bm[2].replace(/<[^>]+>/g, '').trim();
    const ariaM = attrs.match(/\baria-label\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    if (!(ariaM?.[1] || ariaM?.[2] || text).trim()) {
      emptyInteractive.push(`<button> #${bIdx} has no visible text or aria-label.`);
    }
  }

  const labelForIds = new Set<string>();
  const labelForRegex = /<label\b[^>]*\bfor\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>/gi;
  let lm: RegExpExecArray | null;
  while ((lm = labelForRegex.exec(html)) !== null) {
    labelForIds.add((lm[1] || lm[2] || '').trim());
  }

  const unlabeledInputs: string[] = [];
  const inputRegex = /<(input|select|textarea)\b([^>]*)>/gi;
  let im: RegExpExecArray | null;
  let iIdx = 0;
  while ((im = inputRegex.exec(html)) !== null) {
    iIdx++;
    const tag = im[1].toLowerCase();
    const attrs = im[2];
    if (tag === 'input' && /\btype\s*=\s*(?:"hidden"|'hidden'|hidden)/i.test(attrs)) continue;
    if (/\baria-label\s*=|\baria-labelledby\s*=/i.test(attrs)) continue;
    const idM = attrs.match(/\bid\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const id = (idM?.[1] || idM?.[2] || '').trim();
    if (id && labelForIds.has(id)) continue;
    // Also check if wrapped inside <label> ... </label> naively
    const before = html.slice(0, im.index);
    const lastOpenLabel = before.lastIndexOf('<label');
    const lastCloseLabel = before.lastIndexOf('</label');
    if (lastOpenLabel > lastCloseLabel) continue;
    unlabeledInputs.push(`<${tag}> #${iIdx} lacks a <label>, aria-label, or aria-labelledby.`);
  }

  return {
    headings,
    headingSkips,
    imagesMissingAlt,
    genericLinkTexts,
    unlabeledInputs,
    emptyInteractive,
    totalIssues:
      headingSkips.length +
      imagesMissingAlt.length +
      genericLinkTexts.length +
      unlabeledInputs.length +
      emptyInteractive.length,
  };
}

// #797 Document Readability Analyser (Flesch Reading Ease + Flesch-Kincaid Grade Level)
export interface DocumentReadabilityReport {
  words: number;
  sentences: number;
  paragraphs: number;
  avgSentenceLength: number;
  avgParagraphLengthWords: number;
  avgSyllablesPerWord: number;
  fleschReadingEase: number;
  fleschKincaidGrade: number;
  interpretation: string;
}

function countSyllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 1;
  if (w.length <= 3) return 1;
  const cleaned = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const m = cleaned.match(/[aeiouy]{1,2}/g);
  return Math.max(1, m ? m.length : 1);
}

export function analyzeDocumentReadability(text: string): DocumentReadabilityReport {
  const base = analyzeTextLegibility(text);
  if (base.words === 0) {
    return {
      words: 0,
      sentences: 0,
      paragraphs: 0,
      avgSentenceLength: 0,
      avgParagraphLengthWords: 0,
      avgSyllablesPerWord: 0,
      fleschReadingEase: 0,
      fleschKincaidGrade: 0,
      interpretation: 'Enter text to inspect readability metrics.',
    };
  }
  const tokens = text.match(/[\p{L}\p{N}'-]+/gu) || [];
  const totalSyllables = tokens.reduce((s, w) => s + countSyllables(w), 0);
  const avgSyllablesPerWord = totalSyllables / base.words;
  const asl = base.words / base.sentences;
  const fre = 206.835 - 1.015 * asl - 84.6 * avgSyllablesPerWord;
  const fkg = 0.39 * asl + 11.8 * avgSyllablesPerWord - 15.59;
  const interpretation =
    fre >= 80
      ? 'Very Easy / Conversational'
      : fre >= 60
        ? 'Plain / Standard General Reading'
        : fre >= 40
          ? 'Moderately Difficult / Academic'
          : 'Complex / Technical Prose';
  return {
    words: base.words,
    sentences: base.sentences,
    paragraphs: base.paragraphs,
    avgSentenceLength: Number(asl.toFixed(1)),
    avgParagraphLengthWords: base.avgParagraphWords,
    avgSyllablesPerWord: Number(avgSyllablesPerWord.toFixed(2)),
    fleschReadingEase: Number(Math.max(0, Math.min(120, fre)).toFixed(1)),
    fleschKincaidGrade: Number(Math.max(0, fkg).toFixed(1)),
    interpretation,
  };
}
