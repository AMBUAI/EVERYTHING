import JSZip from 'jszip';
import {diffWords} from 'diff';
import {PDFDocument, StandardFonts, rgb} from 'pdf-lib';
import {fetchWithTimeout} from '../../utils/toolHelpers';

// ============================================================================
// Batch 11 Suite 41 Engines — TranslationService, Script/Lang Detection,
// Deterministic Transliteration, Unicode/Bidi/Normalization, SRT/VTT & Docs
// ============================================================================

export type TranslationProviderMode = 'auto' | 'on-device' | 'mymemory' | 'libretranslate';

export interface GlossaryTerm {
  id: string;
  kind: 'b11_lang_glossary';
  sourceTerm: string;
  targetTerm: string;
  sourceLang: string;
  targetLang: string;
  context: string;
  notes: string;
  updatedAt: number;
}

export interface TranslationHistoryEntry {
  id: string;
  kind: 'b11_lang_history';
  sourceText: string;
  translatedText: string;
  sourceLang: string;
  targetLang: string;
  providerUsed: string;
  favorite: boolean;
  timestamp: number;
}

export interface TranslationResult {
  ok: true;
  translatedText: string;
  providerUsed: string;
  detectedSourceLang?: string;
  matchedGlossary: GlossaryTerm[];
  notice?: string;
}

export interface TranslationFailure {
  ok: false;
  reason: 'empty' | 'same-language' | 'invalid-endpoint' | 'offline-no-model' | 'provider-error';
  error: string;
}

export function validateTranslationEndpointUrl(rawUrl: string): {ok: true; url: string} | {ok: false; error: string} {
  const trimmed = rawUrl.trim();
  if (!trimmed) return {ok: false, error: 'Enter an endpoint URL.'};
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) {
      return {ok: false, error: 'Endpoint URL must not embed credentials.'};
    }
    const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocal)) {
      return {ok: false, error: 'Custom endpoint must use HTTPS (or http://localhost for local self-hosted translation servers).'};
    }
    return {ok: true, url: parsed.toString()};
  } catch {
    return {ok: false, error: 'Invalid URL syntax.'};
  }
}

export function detectOnDeviceTranslationSupport(): {
  translatorApi: boolean;
  languageDetectorApi: boolean;
} {
  if (typeof globalThis === 'undefined') return {translatorApi: false, languageDetectorApi: false};
  const g = globalThis as unknown as Record<string, unknown>;
  const tr = g.Translator ?? (g.translation as {createTranslator?: unknown} | undefined)?.createTranslator;
  const ld = g.LanguageDetector ?? (g.translation as {createDetector?: unknown} | undefined)?.createDetector;
  return {
    translatorApi: Boolean(tr),
    languageDetectorApi: Boolean(ld),
  };
}

export function matchGlossaryTerms(
  text: string,
  glossary: GlossaryTerm[],
  sourceLang: string,
  targetLang: string
): GlossaryTerm[] {
  const lower = text.toLowerCase();
  return glossary.filter((g) => {
    const srcOk = !g.sourceLang || sourceLang === 'auto' || g.sourceLang === sourceLang;
    const tgtOk = !g.targetLang || g.targetLang === targetLang;
    return srcOk && tgtOk && g.sourceTerm.trim().length > 0 && lower.includes(g.sourceTerm.toLowerCase());
  });
}

export function applyGlossaryHintsToOutput(translated: string, matches: GlossaryTerm[]): string {
  let out = translated;
  for (const m of matches) {
    const esc = m.sourceTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`\\b${esc}\\b`, 'gi'), m.targetTerm);
  }
  return out;
}

export async function translateTextViaService(params: {
  text: string;
  sourceLang: string;
  targetLang: string;
  mode: TranslationProviderMode;
  customEndpoint?: string;
  glossary?: GlossaryTerm[];
  applyGlossaryReplacements?: boolean;
}): Promise<TranslationResult | TranslationFailure> {
  const cleanText = params.text.trim();
  if (!cleanText) return {ok: false, reason: 'empty', error: 'Enter text to translate.'};

  let resolvedSource = params.sourceLang;
  if (resolvedSource === 'auto') {
    const det = detectLanguageAndScript(cleanText);
    resolvedSource = det.topLanguageCode || 'en';
  }
  if (resolvedSource === params.targetLang) {
    return {ok: false, reason: 'same-language', error: `Source and target language are both "${resolvedSource}".`};
  }

  const matches = matchGlossaryTerms(cleanText, params.glossary || [], resolvedSource, params.targetLang);

  // 1. Try Chrome On-Device Translator API if requested or in auto mode
  if (params.mode === 'on-device' || params.mode === 'auto') {
    const g = globalThis as unknown as {
      Translator?: {
        availability?: (opts: {sourceLanguage: string; targetLanguage: string}) => Promise<string>;
        create: (opts: {sourceLanguage: string; targetLanguage: string}) => Promise<{translate: (t: string) => Promise<string>}>;
      };
    };
    if (g.Translator?.create) {
      try {
        const translator = await g.Translator.create({
          sourceLanguage: resolvedSource,
          targetLanguage: params.targetLang,
        });
        let result = await translator.translate(cleanText);
        if (params.applyGlossaryReplacements) result = applyGlossaryHintsToOutput(result, matches);
        return {
          ok: true,
          translatedText: result,
          providerUsed: 'Browser On-Device Translator API',
          detectedSourceLang: params.sourceLang === 'auto' ? resolvedSource : undefined,
          matchedGlossary: matches,
        };
      } catch (e) {
        if (params.mode === 'on-device') {
          return {
            ok: false,
            reason: 'offline-no-model',
            error: e instanceof Error ? `On-device translation model unavailable: ${e.message}` : 'On-device translation model unavailable in this browser.',
          };
        }
      }
    } else if (params.mode === 'on-device') {
      return {
        ok: false,
        reason: 'offline-no-model',
        error: 'On-device Browser Translator API is not supported in this browser. Switch to an online provider when connected.',
      };
    }
  }

  // Offline guard before network calls
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      reason: 'offline-no-model',
      error: 'You are currently offline and no on-device browser translation model is available for this language pair. No fabricated translation is generated.',
    };
  }

  // 2. Optional user-configured LibreTranslate-compatible endpoint
  if (params.mode === 'libretranslate') {
    const val = validateTranslationEndpointUrl(params.customEndpoint || '');
    if (!val.ok) return {ok: false, reason: 'invalid-endpoint', error: val.error};
    try {
      const res = await fetchWithTimeout(val.url, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          q: cleanText.slice(0, 4000),
          source: params.sourceLang === 'auto' ? 'auto' : resolvedSource,
          target: params.targetLang,
          format: 'text',
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {translatedText?: string};
      if (!data.translatedText) throw new Error('Endpoint returned no translatedText field.');
      let out = data.translatedText;
      if (params.applyGlossaryReplacements) out = applyGlossaryHintsToOutput(out, matches);
      return {
        ok: true,
        translatedText: out,
        providerUsed: 'Configured LibreTranslate Endpoint',
        matchedGlossary: matches,
      };
    } catch (e) {
      return {ok: false, reason: 'provider-error', error: e instanceof Error ? e.message : 'Custom translation endpoint request failed.'};
    }
  }

  // 3. MyMemory public API (default online fallback)
  try {
    const res = await fetchWithTimeout(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(cleanText.slice(0, 1200))}&langpair=${encodeURIComponent(resolvedSource)}|${encodeURIComponent(params.targetLang)}`
    );
    if (!res.ok) throw new Error(`Translation provider returned HTTP ${res.status}`);
    const data = (await res.json()) as {responseStatus?: number; responseDetails?: string; responseData?: {translatedText?: string}};
    const translated = data?.responseData?.translatedText;
    if (!translated || (data.responseStatus && data.responseStatus >= 400)) {
      throw new Error(data.responseDetails || 'Translation provider returned an error.');
    }
    let out = translated;
    if (params.applyGlossaryReplacements) out = applyGlossaryHintsToOutput(out, matches);
    return {
      ok: true,
      translatedText: out,
      providerUsed: 'MyMemory Public Translation API',
      detectedSourceLang: params.sourceLang === 'auto' ? resolvedSource : undefined,
      matchedGlossary: matches,
      notice: cleanText.length > 1200 ? 'Public MyMemory endpoint processed the first 1,200 characters per segment.' : undefined,
    };
  } catch (e) {
    return {
      ok: false,
      reason: 'provider-error',
      error: e instanceof Error ? e.message : 'Unable to reach translation provider.',
    };
  }
}

// ============================================================================
// #1032 LANGUAGE & SCRIPT DETECTOR
// ============================================================================
export interface ScriptDetectionBreakdown {
  script: string;
  count: number;
  pct: number;
}

export interface LanguageCandidate {
  code: string;
  name: string;
  score: number;
  basis: 'Unicode Script' | 'Statistical Stopwords & Diacritics';
}

export interface LanguageDetectionResult {
  scripts: ScriptDetectionBreakdown[];
  dominantScript: string;
  candidates: LanguageCandidate[];
  topLanguageCode: string | null;
  shortTextWarning: string | null;
}

const LATIN_STOPWORDS: Record<string, {name: string; words: string[]; specialChars: RegExp}> = {
  en: {name: 'English', words: ['the', 'and', 'is', 'in', 'to', 'of', 'for', 'you', 'that', 'with', 'this', 'have'], specialChars: /$^/},
  es: {name: 'Spanish', words: ['el', 'la', 'los', 'las', 'de', 'que', 'en', 'y', 'por', 'para', 'con', 'una', 'hola', 'gracias'], specialChars: /[ñáéíóú¿¡]/i},
  fr: {name: 'French', words: ['le', 'la', 'les', 'de', 'des', 'et', 'est', 'dans', 'pour', 'une', 'que', 'bonjour', 'merci'], specialChars: /[àâçéèêëîïôùûüœ]/i},
  de: {name: 'German', words: ['der', 'die', 'das', 'und', 'ist', 'ein', 'eine', 'mit', 'für', 'nicht', 'ich', 'danke'], specialChars: /[äöüß]/i},
  it: {name: 'Italian', words: ['il', 'la', 'che', 'di', 'e', 'un', 'una', 'per', 'con', 'non', 'ciao', 'grazie'], specialChars: /[àèéìòù]/i},
  pt: {name: 'Portuguese', words: ['o', 'a', 'os', 'as', 'de', 'que', 'e', 'do', 'da', 'para', 'com', 'não', 'obrigado'], specialChars: /[ãõçáéíóú]/i},
};

export function detectLanguageAndScript(text: string): LanguageDetectionResult {
  const counts: Record<string, number> = {};
  let totalLetters = 0;

  for (const ch of text) {
    const cp = ch.codePointAt(0) || 0;
    let script: string | null = null;
    if ((cp >= 0x0041 && cp <= 0x007a) || (cp >= 0x00c0 && cp <= 0x024f)) script = 'Latin';
    else if (cp >= 0x0400 && cp <= 0x04ff) script = 'Cyrillic';
    else if (cp >= 0x0370 && cp <= 0x03ff) script = 'Greek';
    else if (cp >= 0x0600 && cp <= 0x06ff) script = 'Arabic';
    else if (cp >= 0x0590 && cp <= 0x05ff) script = 'Hebrew';
    else if (cp >= 0x0900 && cp <= 0x097f) script = 'Devanagari';
    else if (cp >= 0x0980 && cp <= 0x09ff) script = 'Bengali';
    else if ((cp >= 0x3040 && cp <= 0x309f) || (cp >= 0x30a0 && cp <= 0x30ff)) script = 'Japanese Kana';
    else if (cp >= 0x4e00 && cp <= 0x9fff) script = 'CJK Han';
    else if (cp >= 0xac00 && cp <= 0xd7af) script = 'Korean Hangul';
    else if (cp >= 0x0e00 && cp <= 0x0e7f) script = 'Thai';
    else if (cp >= 0x0b80 && cp <= 0x0bff) script = 'Tamil';

    if (script) {
      counts[script] = (counts[script] || 0) + 1;
      totalLetters++;
    }
  }

  const scripts: ScriptDetectionBreakdown[] = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([script, count]) => ({
      script,
      count,
      pct: totalLetters > 0 ? Math.round((count / totalLetters) * 100) : 0,
    }));

  const dominantScript = scripts[0]?.script || 'Undetermined (no script letters)';
  const candidates: LanguageCandidate[] = [];

  if (counts['Devanagari']) candidates.push({code: 'hi', name: 'Hindi / Sanskrit / Marathi (Devanagari)', score: 0.9, basis: 'Unicode Script'});
  if (counts['Arabic']) candidates.push({code: 'ar', name: 'Arabic Script (Arabic / Persian / Urdu)', score: 0.85, basis: 'Unicode Script'});
  if (counts['Hebrew']) candidates.push({code: 'he', name: 'Hebrew', score: 0.95, basis: 'Unicode Script'});
  if (counts['Cyrillic']) candidates.push({code: 'ru', name: 'Cyrillic Script (Russian / Ukrainian / etc.)', score: 0.85, basis: 'Unicode Script'});
  if (counts['Greek']) candidates.push({code: 'el', name: 'Greek', score: 0.95, basis: 'Unicode Script'});
  if (counts['Japanese Kana']) candidates.push({code: 'ja', name: 'Japanese (Kana present)', score: 0.96, basis: 'Unicode Script'});
  else if (counts['CJK Han']) candidates.push({code: 'zh', name: 'Chinese / Kanji CJK Han', score: 0.8, basis: 'Unicode Script'});
  if (counts['Korean Hangul']) candidates.push({code: 'ko', name: 'Korean', score: 0.96, basis: 'Unicode Script'});
  if (counts['Bengali']) candidates.push({code: 'bn', name: 'Bengali', score: 0.95, basis: 'Unicode Script'});
  if (counts['Tamil']) candidates.push({code: 'ta', name: 'Tamil', score: 0.95, basis: 'Unicode Script'});
  if (counts['Thai']) candidates.push({code: 'th', name: 'Thai', score: 0.95, basis: 'Unicode Script'});

  if (counts['Latin']) {
    const tokens = text.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
    const latinScores = Object.entries(LATIN_STOPWORDS).map(([code, meta]) => {
      const hits = tokens.filter((w) => meta.words.includes(w)).length;
      const charBonus = meta.specialChars.test(text) ? 2.2 : 0;
      const raw = hits * 1.4 + charBonus;
      return {code, name: meta.name, raw};
    });
    const maxRaw = Math.max(1, latinScores.reduce((s, x) => s + x.raw, 0));
    for (const item of latinScores.sort((a, b) => b.raw - a.raw)) {
      if (item.raw > 0) {
        candidates.push({
          code: item.code,
          name: item.name,
          score: Number(Math.min(0.95, item.raw / maxRaw).toFixed(2)),
          basis: 'Statistical Stopwords & Diacritics',
        });
      }
    }
    if (candidates.filter((c) => c.basis === 'Statistical Stopwords & Diacritics').length === 0) {
      candidates.push({code: 'en', name: 'Latin-script text (low stopword confidence)', score: 0.35, basis: 'Statistical Stopwords & Diacritics'});
    }
  }

  const shortTextWarning =
    totalLetters < 12
      ? 'Input has fewer than 12 letters; short phrases reduce statistical language confidence.'
      : null;

  return {
    scripts,
    dominantScript,
    candidates: candidates.sort((a, b) => b.score - a.score),
    topLanguageCode: candidates[0]?.code || null,
    shortTextWarning,
  };
}

// ============================================================================
// #1033 TRANSLITERATION CONVERTER
// ============================================================================
export type TransliterationPair =
  | 'cyrillic-to-latin'
  | 'greek-to-latin'
  | 'devanagari-to-latin'
  | 'arabic-to-latin'
  | 'kana-to-romaji';

const CYRILLIC_MAP: Record<string, string> = {
  а:'a', б:'b', в:'v', г:'g', д:'d', е:'e', ё:'yo', ж:'zh', з:'z', и:'i', й:'y', к:'k', л:'l', м:'m', н:'n', о:'o', п:'p', р:'r', с:'s', т:'t', у:'u', ф:'f', х:'kh', ц:'ts', ч:'ch', ш:'sh', щ:'shch', ъ:'', ы:'y', ь:'', э:'e', ю:'yu', я:'ya', і:'i', ї:'yi', є:'ye', ґ:'g',
  А:'A', Б:'B', В:'V', Г:'G', Д:'D', Е:'E', Ё:'Yo', Ж:'Zh', З:'Z', И:'I', Й:'Y', К:'K', Л:'L', М:'M', Н:'N', О:'O', П:'P', Р:'R', С:'S', Т:'T', У:'U', Ф:'F', Х:'Kh', Ц:'Ts', Ч:'Ch', Ш:'Sh', Щ:'Shch', Ъ:'', Ы:'Y', Ь:'', Э:'E', Ю:'Yu', Я:'Ya', І:'I', Ї:'Yi', Є:'Ye', Ґ:'G',
};

const GREEK_MAP: Record<string, string> = {
  α:'a', ά:'a', β:'v', γ:'g', δ:'d', ε:'e', έ:'e', ζ:'z', η:'i', ή:'i', θ:'th', ι:'i', ί:'i', κ:'k', λ:'l', μ:'m', ν:'n', ξ:'x', ο:'o', ό:'o', π:'p', ρ:'r', σ:'s', ς:'s', τ:'t', υ:'y', ύ:'y', φ:'f', χ:'ch', ψ:'ps', ω:'o', ώ:'o',
  Α:'A', Ά:'A', Β:'V', Γ:'G', Δ:'D', Ε:'E', Έ:'E', Ζ:'Z', Η:'I', Ή:'I', Θ:'Th', Ι:'I', Ί:'I', Κ:'K', Λ:'L', Μ:'M', Ν:'N', Ξ:'X', Ο:'O', Ό:'O', Π:'P', Ρ:'R', Σ:'S', Τ:'T', Υ:'Y', Ύ:'Y', Φ:'F', Χ:'Ch', Ψ:'Ps', Ω:'O', Ώ:'O',
};

const DEVA_VOWELS: Record<string, string> = {
  'अ':'a', 'आ':'ā', 'इ':'i', 'ई':'ī', 'у':'u', 'उ':'u', 'ऊ':'ū', 'ऋ':'ṛ', 'ए':'e', 'ऐ':'ai', 'ओ':'o', 'औ':'au',
};
const DEVA_MATRAS: Record<string, string> = {
  'ा':'ā', 'ि':'i', 'ी':'ī', 'ु':'u', 'ू':'ū', 'ृ':'ṛ', 'े':'e', 'ै':'ai', 'ो':'o', 'ौ':'au', '्':'',
};
const DEVA_CONSONANTS: Record<string, string> = {
  'क':'k', 'ख':'kh', 'ग':'g', 'घ':'gh', 'ङ':'ṅ', 'च':'c', 'छ':'ch', 'ज':'j', 'झ':'jh', 'ञ':'ñ',
  'ट':'ṭ', 'ठ':'ṭh', 'ड':'ḍ', 'ढ':'ḍh', 'ण':'ṇ', 'त':'t', 'थ':'th', 'द':'d', 'ध':'dh', 'न':'n',
  'प':'p', 'फ':'ph', 'ब':'b', 'भ':'bh', 'म':'m', 'य':'y', 'र':'r', 'ल':'l', 'व':'v', 'श':'ś',
  'ष':'ṣ', 'स':'s', 'ह':'h', 'क़':'q', 'ख़':'k͟h', 'ग़':'ġ', 'ज़':'z', 'फ़':'f', 'ड़':'ṛ', 'ढ़':'ṛh',
};

const ARABIC_MAP: Record<string, string> = {
  'ا':'ā', 'أ':'a', 'إ':'i', 'آ':'ā', 'ب':'b', 'ت':'t', 'ث':'th', 'ج':'j', 'ح':'ḥ', 'خ':'kh',
  'د':'d', 'ذ':'dh', 'ر':'r', 'ز':'z', 'س':'s', 'ش':'sh', 'ص':'ṣ', 'ض':'ḍ', 'ط':'ṭ', 'ظ':'ẓ',
  'ع':'ʿ', 'غ':'gh', 'ف':'f', 'ق':'q', 'ك':'k', 'ل':'l', 'م':'m', 'ن':'n', 'ه':'h', 'ة':'h',
  'و':'w', 'ي':'y', 'ى':'ā', 'ء':'ʾ', 'َ':'a', 'ِ':'i', 'ُ':'u', 'ً':'an', 'ٍ':'in', 'ٌ':'un', 'ْ':'',
};

const KANA_MAP: Record<string, string> = {
  'あ':'a','い':'i','う':'u','え':'e','お':'o','か':'ka','き':'ki','く':'ku','け':'ke','こ':'ko',
  'さ':'sa','し':'shi','す':'su','せ':'se','そ':'so','た':'ta','ち':'chi','つ':'tsu','て':'te','と':'to',
  'な':'na','に':'ni','ぬ':'nu','ね':'ne','の':'no','は':'ha','ひ':'hi','ふ':'fu','へ':'he','ほ':'ho',
  'ま':'ma','み':'mi','む':'mu','め':'me','も':'mo','や':'ya','ゆ':'yu','よ':'yo',
  'ら':'ra','り':'ri','る':'ru','れ':'re','ろ':'ro','わ':'wa','を':'o','ん':'n',
  'が':'ga','ぎ':'gi','ぐ':'gu','げ':'ge','ご':'go','ざ':'za','じ':'ji','ず':'zu','ぜ':'ze','ぞ':'zo',
  'だ':'da','ぢ':'ji','づ':'zu','で':'de','ど':'do','ば':'ba','び':'bi','ぶ':'bu','べ':'be','ぼ':'bo',
  'ぱ':'pa','ぴ':'pi','ぷ':'pu','ぺ':'pe','ぽ':'po',
  'ア':'a','イ':'i','ウ':'u','エ':'e','オ':'o','カ':'ka','キ':'ki','ク':'ku','ケ':'ke','コ':'ko',
  'サ':'sa','シ':'shi','ス':'su','セ':'se','ソ':'so','タ':'ta','チ':'chi','ツ':'tsu','テ':'te','ト':'to',
  'ナ':'na','ニ':'ni','ヌ':'nu','ネ':'ne','ノ':'no','ハ':'ha','ヒ':'hi','フ':'fu','ヘ':'he','ホ':'ho',
  'マ':'ma','ミ':'mi','ム':'mu','メ':'me','モ':'mo','ヤ':'ya','ユ':'yu','ヨ':'yo',
  'ラ':'ra','リ':'ri','ル':'ru','レ':'re','ロ':'ro','ワ':'wa','ヲ':'o','ン':'n',
  'ガ':'ga','ギ':'gi','グ':'gu','ゲ':'ge','ゴ':'go','ザ':'za','ジ':'ji','ズ':'zu','ゼ':'ze','ゾ':'zo',
  'ダ':'da','ヂ':'ji','ヅ':'zu','デ':'de','ド':'do','バ':'ba','ビ':'bi','ブ':'bu','ベ':'be','ボ':'bo',
  'パ':'pa','ピ':'pi','プ':'pu','ペ':'pe','ポ':'po','ー':'-',
};

export function transliterateText(text: string, pair: TransliterationPair): string {
  if (pair === 'cyrillic-to-latin') {
    return Array.from(text).map((c) => CYRILLIC_MAP[c] ?? c).join('');
  }
  if (pair === 'greek-to-latin') {
    return Array.from(text).map((c) => GREEK_MAP[c] ?? c).join('');
  }
  if (pair === 'arabic-to-latin') {
    return Array.from(text).map((c) => ARABIC_MAP[c] ?? c).join('');
  }
  if (pair === 'kana-to-romaji') {
    return Array.from(text).map((c) => KANA_MAP[c] ?? c).join('');
  }
  // Devanagari -> IAST Latin with inherent 'a' handling
  const chars = Array.from(text);
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (DEVA_CONSONANTS[c]) {
      const next = chars[i + 1];
      if (next && next in DEVA_MATRAS) {
        out += DEVA_CONSONANTS[c] + DEVA_MATRAS[next];
        i++;
      } else {
        out += DEVA_CONSONANTS[c] + 'a';
      }
    } else if (DEVA_VOWELS[c]) {
      out += DEVA_VOWELS[c];
    } else if (c === 'ं') {
      out += 'ṃ';
    } else if (c === 'ः') {
      out += 'ḥ';
    } else if (c === '।') {
      out += '.';
    } else {
      out += c;
    }
  }
  return out;
}

// ============================================================================
// #1041 DIFF / #1042 NORMALISATION / #1043 RTL BIDI / #1044 UNICODE INSPECTOR
// ============================================================================
export function compareTranslationsDiff(a: string, b: string) {
  return diffWords(a, b);
}

export function normaliseMultilingualText(
  text: string,
  form: 'NFC' | 'NFD' | 'NFKC' | 'NFKD',
  opts: {collapseSpaces?: boolean; trimLines?: boolean; normalizeQuotes?: boolean}
): string {
  let out = text.normalize(form);
  if (opts.normalizeQuotes) {
    out = out.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"');
  }
  if (opts.trimLines) {
    out = out.split(/\r?\n/).map((l) => l.trim()).join('\n');
  }
  if (opts.collapseSpaces) {
    out = out.replace(/[ \t]{2,}/g, ' ').trim();
  }
  return out;
}

export function formatBidiMixedText(text: string, mode: 'rtl-isolate' | 'ltr-isolate' | 'auto'): string {
  const RLI = '\u2067';
  const LRI = '\u2066';
  const FSI = '\u2068';
  const PDI = '\u2069';
  if (mode === 'rtl-isolate') return `${RLI}${text}${PDI}`;
  if (mode === 'ltr-isolate') return `${LRI}${text}${PDI}`;
  return `${FSI}${text}${PDI}`;
}

export interface CharInspectionRow {
  index: number;
  char: string;
  codePointHex: string;
  utf8BytesHex: string;
  scriptGuess: string;
  isCombiningMark: boolean;
  bidiClass: 'R/AL (RTL)' | 'L (LTR)' | 'EN/AN (Number)' | 'ON/WS (Neutral)';
}

export function inspectUnicodeCharacters(text: string, limit = 150): CharInspectionRow[] {
  const enc = new TextEncoder();
  const chars = Array.from(text).slice(0, limit);
  return chars.map((ch, index) => {
    const cp = ch.codePointAt(0) || 0;
    const hex = `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
    const bytes = Array.from(enc.encode(ch)).map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
    const isCombiningMark = /\p{M}/u.test(ch);
    let scriptGuess = 'Common / Punctuation';
    let bidiClass: CharInspectionRow['bidiClass'] = 'ON/WS (Neutral)';
    if ((cp >= 0x0600 && cp <= 0x06ff) || (cp >= 0x0590 && cp <= 0x05ff)) {
      scriptGuess = cp < 0x0600 ? 'Hebrew' : 'Arabic';
      bidiClass = 'R/AL (RTL)';
    } else if ((cp >= 0x0041 && cp <= 0x007a) || (cp >= 0x00c0 && cp <= 0x024f)) {
      scriptGuess = 'Latin';
      bidiClass = 'L (LTR)';
    } else if (cp >= 0x0400 && cp <= 0x04ff) {
      scriptGuess = 'Cyrillic';
      bidiClass = 'L (LTR)';
    } else if (cp >= 0x0900 && cp <= 0x097f) {
      scriptGuess = 'Devanagari';
      bidiClass = 'L (LTR)';
    } else if ((cp >= 0x3040 && cp <= 0x30ff) || (cp >= 0x4e00 && cp <= 0x9fff)) {
      scriptGuess = 'CJK / Kana';
      bidiClass = 'L (LTR)';
    } else if (cp >= 0x0030 && cp <= 0x0039) {
      scriptGuess = 'ASCII Digit';
      bidiClass = 'EN/AN (Number)';
    }
    return {index, char: ch, codePointHex: hex, utf8BytesHex: bytes, scriptGuess, isCombiningMark, bidiClass};
  });
}

// ============================================================================
// #1047 SUBTITLE PARSER / SERIALIZER (SRT & VTT)
// ============================================================================
export interface SubtitleCue {
  indexLabel: string;
  timecodeLine: string;
  text: string;
}

export interface ParsedSubtitleFile {
  format: 'srt' | 'vtt';
  headerLine?: string;
  cues: SubtitleCue[];
}

export function parseSubtitleFile(raw: string): ParsedSubtitleFile {
  const normalized = raw.replace(/\r\n/g, '\n').trim();
  const isVtt = /^WEBVTT/i.test(normalized);
  const blocks = normalized.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];
  let headerLine: string | undefined;

  for (let i = 0; i < blocks.length; i++) {
    const lines = blocks[i].split('\n');
    if (i === 0 && isVtt && /^WEBVTT/i.test(lines[0])) {
      headerLine = lines[0];
      if (lines.length === 1) continue;
    }
    const arrowIdx = lines.findIndex((l) => l.includes('-->'));
    if (arrowIdx === -1) continue;
    const indexLabel = arrowIdx > 0 ? lines.slice(0, arrowIdx).join(' ') : String(cues.length + 1);
    const timecodeLine = lines[arrowIdx];
    const text = lines.slice(arrowIdx + 1).join('\n');
    cues.push({indexLabel, timecodeLine, text});
  }
  return {format: isVtt ? 'vtt' : 'srt', headerLine, cues};
}

export function serializeSubtitleFile(parsed: ParsedSubtitleFile): string {
  const body = parsed.cues
    .map((c, idx) =>
      parsed.format === 'srt'
        ? `${c.indexLabel || idx + 1}\n${c.timecodeLine}\n${c.text}`
        : `${c.indexLabel && c.indexLabel !== String(idx + 1) ? c.indexLabel + '\n' : ''}${c.timecodeLine}\n${c.text}`
    )
    .join('\n\n');
  return parsed.format === 'vtt' ? `${parsed.headerLine || 'WEBVTT'}\n\n${body}\n` : `${body}\n`;
}

// ============================================================================
// #1030 DOCX & PDF LOCAL PLAIN TEXT EXTRACTION
// ============================================================================
export async function extractDocxParagraphs(buffer: ArrayBuffer): Promise<string[]> {
  const zip = await JSZip.loadAsync(buffer);
  const docXml = await zip.file('word/document.xml')?.async('text');
  if (!docXml) throw new Error('word/document.xml not found in DOCX archive.');
  const parser = new DOMParser();
  const xml = parser.parseFromString(docXml, 'application/xml');
  const paragraphs = Array.from(xml.getElementsByTagName('w:p'));
  return paragraphs
    .map((p) =>
      Array.from(p.getElementsByTagName('w:t'))
        .map((t) => t.textContent || '')
        .join('')
        .trim()
    )
    .filter(Boolean);
}

export async function extractPdfPlainText(buffer: ArrayBuffer): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist');
  const task = pdfjs.getDocument({data: new Uint8Array(buffer)});
  const doc = await task.promise;
  const pages: string[] = [];
  for (let p = 1; p <= Math.min(doc.numPages, 30); p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const txt = (tc.items as Array<{str?: string}>).map((it) => it.str || '').join(' ').trim();
    if (txt) pages.push(txt);
  }
  return pages;
}

export function extractHtmlParagraphs(rawInput: string): string[] {
  const trimmed = rawInput.trim();
  if (!trimmed) return [];
  if (/<[a-z][\s\S]*>/i.test(trimmed) && typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(trimmed, 'text/html');
    const blocks = Array.from(doc.body.querySelectorAll('h1,h2,h3,h4,p,li,blockquote'))
      .map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    if (blocks.length > 0) return blocks;
    const fallback = (doc.body.textContent || '').trim();
    return fallback ? fallback.split(/\n{2,}/).map((s) => s.trim()).filter(Boolean) : [];
  }
  return trimmed.split(/\n{2,}/).map((s) => s.trim()).filter(Boolean);
}

// ============================================================================
// #1048 BILINGUAL PARALLEL DOCUMENT PDF EXPORT
// ============================================================================
export async function exportBilingualPdf(params: {
  title: string;
  sourceLang: string;
  targetLang: string;
  pairs: Array<{original: string; translated: string}>;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const safe = (s: string) => s.replace(/[^\x20-\x7e]/g, '?');

  let page = doc.addPage([595.28, 841.89]);
  let y = 795;
  page.drawText(safe(params.title || 'Bilingual Parallel Document'), {x: 42, y, size: 15, font: bold, color: rgb(0.08, 0.12, 0.22)});
  y -= 18;
  page.drawText(safe(`${params.sourceLang}  |  ${params.targetLang}  (Manual alignment review recommended)`), {x: 42, y, size: 9, font, color: rgb(0.4, 0.45, 0.52)});
  y -= 24;

  const wrap = (txt: string, maxChars = 46) => {
    const words = safe(txt).split(/\s+/);
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      if ((cur + ' ' + w).trim().length > maxChars) {
        if (cur) lines.push(cur);
        cur = w;
      } else {
        cur = (cur + ' ' + w).trim();
      }
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  };

  for (const pair of params.pairs) {
    const left = wrap(pair.original, 44);
    const right = wrap(pair.translated, 44);
    const rows = Math.max(left.length, right.length);
    if (y - rows * 13 < 50) {
      page = doc.addPage([595.28, 841.89]);
      y = 795;
    }
    for (let i = 0; i < rows; i++) {
      if (left[i]) page.drawText(left[i], {x: 42, y, size: 9.5, font, color: rgb(0.1, 0.14, 0.2)});
      if (right[i]) page.drawText(right[i], {x: 310, y, size: 9.5, font, color: rgb(0.1, 0.25, 0.55)});
      y -= 13;
    }
    y -= 8;
  }
  return new Uint8Array(await doc.save());
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function exportBilingualDocxBytes(params: {
  title: string;
  sourceLang: string;
  targetLang: string;
  pairs: Array<{original: string; translated: string}>;
}): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
      `</Types>`
  );
  zip.folder('_rels')?.file(
    '.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
      `</Relationships>`
  );

  const tableRows = params.pairs
    .map(
      (p) =>
        `<w:tr>` +
        `<w:tc><w:tcPr><w:tcW w:w="4500" w:type="dxa"/></w:tcPr><w:p><w:r><w:t xml:space="preserve">${escapeXml(p.original)}</w:t></w:r></w:p></w:tc>` +
        `<w:tc><w:tcPr><w:tcW w:w="4500" w:type="dxa"/></w:tcPr><w:p><w:r><w:t xml:space="preserve">${escapeXml(p.translated)}</w:t></w:r></w:p></w:tc>` +
        `</w:tr>`
    )
    .join('');

  const headerRow =
    `<w:tr>` +
    `<w:tc><w:tcPr><w:tcW w:w="4500" w:type="dxa"/></w:tcPr><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>${escapeXml(params.sourceLang || 'Source')}</w:t></w:r></w:p></w:tc>` +
    `<w:tc><w:tcPr><w:tcW w:w="4500" w:type="dxa"/></w:tcPr><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>${escapeXml(params.targetLang || 'Target')}</w:t></w:r></w:p></w:tc>` +
    `</w:tr>`;

  const docXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
    `<w:body>` +
    `<w:p><w:r><w:rPr><w:b/><w:sz w:val="32"/></w:rPr><w:t>${escapeXml(params.title || 'Bilingual Parallel Document')}</w:t></w:r></w:p>` +
    `<w:p><w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:t>${escapeXml(`${params.sourceLang} | ${params.targetLang} (Manual alignment review recommended)`)}</w:t></w:r></w:p>` +
    `<w:tbl><w:tblPr><w:tblBorders>` +
    `<w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>` +
    `<w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>` +
    `<w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>` +
    `<w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>` +
    `</w:tblBorders></w:tblPr>${headerRow}${tableRows}</w:tbl>` +
    `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>` +
    `</w:body></w:document>`;

  zip.folder('word')?.file('document.xml', docXml);
  return zip.generateAsync({type: 'uint8array'});
}

// ============================================================================
// #1049 GLOSSARY IMPORT PARSER (JSON OR CSV)
// ============================================================================
function splitCsvLine(line: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

export function parseGlossaryImport(
  rawText: string,
  defaultSourceLang = 'en',
  defaultTargetLang = 'es'
): GlossaryTerm[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];
  const now = Date.now();
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as unknown;
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    return arr
      .map((item, idx) => {
        const obj = item as Record<string, unknown>;
        const sourceTerm = String(obj.sourceTerm ?? obj.source ?? obj.term ?? '').trim();
        const targetTerm = String(obj.targetTerm ?? obj.target ?? obj.translation ?? '').trim();
        if (!sourceTerm || !targetTerm) return null;
        return {
          id: String(obj.id || `imp_${now}_${idx}`),
          kind: 'b11_lang_glossary',
          sourceTerm,
          targetTerm,
          sourceLang: String(obj.sourceLang || defaultSourceLang),
          targetLang: String(obj.targetLang || defaultTargetLang),
          context: String(obj.context || '').trim(),
          notes: String(obj.notes || '').trim(),
          updatedAt: Number(obj.updatedAt) || now,
        } satisfies GlossaryTerm;
      })
      .filter((x): x is GlossaryTerm => x !== null);
  }

  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return [];
  const firstCols = splitCsvLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader = firstCols.includes('source') || firstCols.includes('sourceterm') || firstCols.includes('target');
  const dataLines = hasHeader ? lines.slice(1) : lines;
  return dataLines
    .map((line, idx) => {
      const cols = splitCsvLine(line);
      if (hasHeader && firstCols.length >= 2) {
        const srcIdx = Math.max(0, firstCols.findIndex((c) => c === 'sourceterm' || c === 'source'));
        const tgtIdx = Math.max(1, firstCols.findIndex((c) => c === 'targetterm' || c === 'target'));
        const slIdx = firstCols.findIndex((c) => c === 'srclang' || c === 'sourcelang');
        const tlIdx = firstCols.findIndex((c) => c === 'tgtlang' || c === 'targetlang');
        const ctxIdx = firstCols.findIndex((c) => c === 'context');
        const nIdx = firstCols.findIndex((c) => c === 'notes');
        const sourceTerm = (cols[srcIdx] || '').trim();
        const targetTerm = (cols[tgtIdx] || '').trim();
        if (!sourceTerm || !targetTerm) return null;
        return {
          id: `imp_${now}_${idx}`,
          kind: 'b11_lang_glossary' as const,
          sourceTerm,
          targetTerm,
          sourceLang: (slIdx >= 0 ? cols[slIdx] : defaultSourceLang)?.trim() || defaultSourceLang,
          targetLang: (tlIdx >= 0 ? cols[tlIdx] : defaultTargetLang)?.trim() || defaultTargetLang,
          context: (ctxIdx >= 0 ? cols[ctxIdx] : '')?.trim() || '',
          notes: (nIdx >= 0 ? cols[nIdx] : '')?.trim() || '',
          updatedAt: now,
        };
      }
      const sourceTerm = (cols[0] || '').trim();
      const targetTerm = (cols[1] || '').trim();
      if (!sourceTerm || !targetTerm) return null;
      return {
        id: `imp_${now}_${idx}`,
        kind: 'b11_lang_glossary' as const,
        sourceTerm,
        targetTerm,
        sourceLang: defaultSourceLang,
        targetLang: defaultTargetLang,
        context: (cols[2] || '').trim(),
        notes: (cols[3] || '').trim(),
        updatedAt: now,
      };
    })
    .filter((x): x is GlossaryTerm => x !== null);
}

