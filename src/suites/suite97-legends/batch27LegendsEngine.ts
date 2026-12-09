import {dbGetById, dbPut} from '../../storage/db';
import {LEGEND_CATEGORIES, VERIFIED_LEGENDS_CATALOG} from './batch27LegendsData';
import type {
  ComparisonDomain,
  DownloadedWikiReference,
  HistoricalEra,
  LegendCategory,
  LegendProfile,
  LegendsSchemaExtensions,
  LegendsUserState,
} from './batch27LegendsTypes';

const USER_STATE_ID = 'legends-user-state' as const;
const SCHEMA_EXT_ID = 'legends-schema-extensions' as const;
const WIKI_CACHE_PREFIX = 'legends-wiki-';

// =========================================================================
// TYPO-TOLERANT FUZZY MATCHING & UNIVERSAL SEARCH
// =========================================================================

function normalizeText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function editDistance(a: string, b: string): number {
  const la = a.length;
  const lb = b.length;
  if (la === 0) return lb;
  if (lb === 0) return la;
  if (Math.abs(la - lb) > 3) return Math.abs(la - lb);

  const dp: number[] = Array.from({length: lb + 1}, (_, j) => j);
  for (let i = 1; i <= la; i++) {
    let prevDiag = dp[0];
    dp[0] = i;
    for (let j = 1; j <= lb; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prevDiag + cost);
      prevDiag = temp;
    }
  }
  return dp[lb];
}

function tokenFuzzyMatch(token: string, haystackWords: string[], haystackFull: string): number {
  if (!token) return 0;
  if (haystackFull.includes(token)) return 1;
  if (token.length < 4) return 0;
  const maxDist = token.length >= 7 ? 2 : 1;
  for (const w of haystackWords) {
    if (w.length < 3) continue;
    if (Math.abs(w.length - token.length) > maxDist) continue;
    const dist = editDistance(token, w);
    if (dist <= maxDist) {
      return dist === 1 ? 0.72 : 0.55;
    }
  }
  return 0;
}

export interface SearchLegendsFilters {
  query?: string;
  categoryId?: string;
  subcategoryId?: string;
  country?: string;
  indianState?: string;
  era?: HistoricalEra | 'all';
  livingStatus?: 'all' | 'living' | 'deceased';
  profession?: string;
  historicalEvent?: string;
}

export interface LegendSearchHit {
  profile: LegendProfile;
  score: number;
  matchedFields: string[];
}

export function getEffectiveCategories(extensions?: LegendsSchemaExtensions | null): LegendCategory[] {
  const customSubMap = new Map<string, Array<{id: string; name: string; custom: boolean}>>();
  if (extensions?.customSubcategories) {
    for (const item of extensions.customSubcategories) {
      const list = customSubMap.get(item.categoryId) || [];
      list.push({...item.subcategory, custom: true});
      customSubMap.set(item.categoryId, list);
    }
  }
  const base = LEGEND_CATEGORIES.map((c) => ({
    ...c,
    subcategories: [...c.subcategories, ...(customSubMap.get(c.id) || [])],
  }));
  if (extensions?.customCategories?.length) {
    return [...base, ...extensions.customCategories];
  }
  return base;
}

export function filterLegends(
  profiles: LegendProfile[],
  filters: SearchLegendsFilters
): LegendProfile[] {
  return profiles.filter((p) => {
    if (filters.categoryId && filters.categoryId !== 'all') {
      if (p.mainCategoryId !== filters.categoryId) return false;
    }
    if (filters.subcategoryId && filters.subcategoryId !== 'all') {
      if (!p.subcategoryIds.includes(filters.subcategoryId)) return false;
    }
    if (filters.country && filters.country !== 'all') {
      if (p.countryOfOrigin.toLowerCase() !== filters.country.toLowerCase()) return false;
    }
    if (filters.indianState && filters.indianState !== 'all') {
      if ((p.indianState || '').toLowerCase() !== filters.indianState.toLowerCase()) return false;
    }
    if (filters.era && filters.era !== 'all') {
      if (p.era !== filters.era) return false;
    }
    if (filters.livingStatus === 'living' && !p.isLiving) return false;
    if (filters.livingStatus === 'deceased' && p.isLiving) return false;
    if (filters.profession && filters.profession !== 'all') {
      const qProf = filters.profession.toLowerCase();
      const match =
        p.profession.toLowerCase().includes(qProf) ||
        p.professions.some((pr) => pr.toLowerCase() === qProf);
      if (!match) return false;
    }
    if (filters.historicalEvent && filters.historicalEvent !== 'all') {
      const qEvt = filters.historicalEvent.toLowerCase();
      if (!p.historicalEvents.some((ev) => ev.toLowerCase().includes(qEvt))) return false;
    }
    return true;
  });
}

export function searchLegends(
  profiles: LegendProfile[],
  filters: SearchLegendsFilters,
  categories: LegendCategory[] = LEGEND_CATEGORIES
): LegendSearchHit[] {
  const pool = filterLegends(profiles, filters);
  const rawQuery = normalizeText(filters.query || '');
  if (!rawQuery) {
    return pool.map((profile) => ({profile, score: 1, matchedFields: []}));
  }

  const tokens = rawQuery.split(' ').filter(Boolean);
  const catMap = new Map<string, LegendCategory>(categories.map((c) => [c.id, c]));
  const subNameMap = new Map<string, string>();
  for (const c of categories) {
    for (const s of c.subcategories) subNameMap.set(s.id, s.name);
  }

  const hits: LegendSearchHit[] = [];

  for (const p of pool) {
    const mainCatName = catMap.get(p.mainCategoryId)?.name || '';
    const subNames = p.subcategoryIds.map((id) => subNameMap.get(id) || '').join(' ');

    const fields: Array<{label: string; text: string; weight: number}> = [
      {label: 'Name', text: normalizeText(`${p.popularName} ${p.fullName}`), weight: 30},
      {label: 'Nickname / Alias', text: normalizeText(p.aliases.join(' ')), weight: 24},
      {label: 'Profession', text: normalizeText(`${p.profession} ${p.professions.join(' ')}`), weight: 18},
      {label: 'Category', text: normalizeText(`${mainCatName} ${subNames}`), weight: 15},
      {label: 'Country / Nationality', text: normalizeText(`${p.countryOfOrigin} ${p.nationality} ${p.indianState || ''}`), weight: 15},
      {label: 'Era', text: normalizeText(p.era), weight: 11},
      {label: 'Birth / Death Year', text: normalizeText(`${p.birthYear ?? ''} ${p.deathYear ?? ''} ${p.birthDate || ''} ${p.deathDate || ''}`), weight: 14},
      {label: 'Works / Films', text: normalizeText(p.famousWorks.join(' ')), weight: 14},
      {label: 'Sports Team', text: normalizeText((p.sportsTeams || []).join(' ')), weight: 14},
      {label: 'Achievement', text: normalizeText(`${p.achievements.join(' ')} ${p.recordsMilestones.join(' ')}`), weight: 12},
      {label: 'Award', text: normalizeText(p.awards.join(' ')), weight: 13},
      {label: 'Historical Event', text: normalizeText(`${p.historicalEvents.join(' ')} ${p.importantEvents.join(' ')}`), weight: 13},
      {label: 'Related Personality', text: normalizeText(p.connections.map((c) => c.targetName).join(' ')), weight: 12},
    ];

    const fullNameNorm = fields[0].text;
    let totalScore = 0;
    const matchedLabels = new Set<string>();

    if (fullNameNorm === rawQuery || normalizeText(p.popularName) === rawQuery) {
      totalScore += 180;
      matchedLabels.add('Exact Name Match');
    } else if (fullNameNorm.startsWith(rawQuery)) {
      totalScore += 90;
      matchedLabels.add('Name');
    } else if (fullNameNorm.includes(rawQuery)) {
      totalScore += 65;
      matchedLabels.add('Name');
    }

    let matchedTokenCount = 0;
    for (const tok of tokens) {
      let bestForTok = 0;
      for (const f of fields) {
        if (!f.text) continue;
        const words = f.text.split(' ');
        const quality = tokenFuzzyMatch(tok, words, f.text);
        if (quality > 0) {
          const pts = f.weight * quality;
          if (pts > bestForTok) bestForTok = pts;
          totalScore += pts;
          matchedLabels.add(quality < 1 ? `${f.label} (fuzzy)` : f.label);
        }
      }
      if (bestForTok > 0) matchedTokenCount++;
    }

    if (matchedTokenCount > 0 && (matchedTokenCount === tokens.length || totalScore >= 25)) {
      hits.push({
        profile: p,
        score: Number(totalScore.toFixed(2)),
        matchedFields: Array.from(matchedLabels),
      });
    }
  }

  return hits.sort((a, b) => b.score - a.score || a.profile.popularName.localeCompare(b.profile.popularName));
}

export interface SearchSuggestion {
  label: string;
  kind: 'personality' | 'profession' | 'country' | 'event';
  targetId?: string;
}

export function getSearchSuggestions(
  profiles: LegendProfile[],
  query: string,
  limit = 7
): SearchSuggestion[] {
  const q = normalizeText(query);
  if (!q) return [];
  const out: SearchSuggestion[] = [];
  const seen = new Set<string>();

  const hits = searchLegends(profiles, {query});
  for (const h of hits.slice(0, 5)) {
    const key = `p:${h.profile.id}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push({
        label: `${h.profile.popularName} — ${h.profile.profession}`,
        kind: 'personality',
        targetId: h.profile.id,
      });
    }
  }

  for (const p of profiles) {
    for (const pr of p.professions) {
      if (normalizeText(pr).includes(q)) {
        const key = `pr:${pr}`;
        if (!seen.has(key) && out.length < limit) {
          seen.add(key);
          out.push({label: pr, kind: 'profession'});
        }
      }
    }
    if (normalizeText(p.countryOfOrigin).includes(q)) {
      const key = `co:${p.countryOfOrigin}`;
      if (!seen.has(key) && out.length < limit) {
        seen.add(key);
        out.push({label: p.countryOfOrigin, kind: 'country'});
      }
    }
  }

  return out.slice(0, limit);
}

// =========================================================================
// LEGEND OF THE DAY & CRYPTO RANDOM LEGEND
// =========================================================================

export function isEligibleCompleteProfile(p: LegendProfile): boolean {
  return (
    p.verificationStatus !== 'incomplete' &&
    Boolean(p.fullName.trim()) &&
    Boolean(p.popularName.trim()) &&
    Boolean(p.historicalSignificance.trim()) &&
    p.sources.length > 0
  );
}

export function getLegendOfTheDay(
  profiles: LegendProfile[] = VERIFIED_LEGENDS_CATALOG,
  dateInput?: Date | string
): LegendProfile {
  const eligible = profiles.filter(
    (p) =>
      isEligibleCompleteProfile(p) &&
      !p.subcategoryIds.includes('a-dictators-authoritarian')
  );
  const pool = eligible.length > 0 ? eligible : profiles.filter(isEligibleCompleteProfile);
  const dateStr =
    typeof dateInput === 'string'
      ? dateInput
      : (dateInput || new Date()).toISOString().slice(0, 10);

  let hash = 2166136261;
  for (let i = 0; i < dateStr.length; i++) {
    hash ^= dateStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const idx = Math.abs(hash) % pool.length;
  return pool[idx];
}

export function cryptoRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] % maxExclusive;
}

export function shuffleArrayCrypto<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = cryptoRandomInt(i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function pickRandomLegend(
  profiles: LegendProfile[] = VERIFIED_LEGENDS_CATALOG,
  options?: {categoryId?: string; country?: string; excludeId?: string}
): LegendProfile | null {
  let pool = profiles.filter(isEligibleCompleteProfile);
  if (options?.categoryId && options.categoryId !== 'all') {
    pool = pool.filter((p) => p.mainCategoryId === options.categoryId);
  }
  if (options?.country && options.country !== 'all') {
    pool = pool.filter((p) => p.countryOfOrigin === options.country);
  }
  if (pool.length === 0) return null;
  if (options?.excludeId && pool.length > 1) {
    pool = pool.filter((p) => p.id !== options.excludeId);
  }
  return pool[cryptoRandomInt(pool.length)];
}

// =========================================================================
// HISTORICAL TIMELINE & CONTEMPORARIES
// =========================================================================

export interface TimelineFilter {
  era?: HistoricalEra | 'all';
  fromYear?: number | null;
  toYear?: number | null;
  bornInYear?: number | null;
  livedInYear?: number | null;
  eventQuery?: string;
}

export function filterTimelineLegends(
  profiles: LegendProfile[],
  filter: TimelineFilter
): LegendProfile[] {
  return profiles
    .filter((p) => {
      if (filter.era && filter.era !== 'all' && p.era !== filter.era) return false;
      if (filter.bornInYear !== undefined && filter.bornInYear !== null && !Number.isNaN(filter.bornInYear)) {
        if (p.birthYear !== filter.bornInYear) return false;
      }
      if (filter.livedInYear !== undefined && filter.livedInYear !== null && !Number.isNaN(filter.livedInYear)) {
        if (p.birthYear === undefined) return false;
        const endYear = p.isLiving ? new Date().getFullYear() : p.deathYear ?? p.birthYear;
        if (filter.livedInYear < p.birthYear || filter.livedInYear > endYear) return false;
      }
      if (filter.fromYear !== undefined && filter.fromYear !== null && !Number.isNaN(filter.fromYear)) {
        const endYear = p.isLiving ? new Date().getFullYear() : p.deathYear ?? p.birthYear ?? -9999;
        if (endYear < filter.fromYear) return false;
      }
      if (filter.toYear !== undefined && filter.toYear !== null && !Number.isNaN(filter.toYear)) {
        if (p.birthYear === undefined || p.birthYear > filter.toYear) return false;
      }
      if (filter.eventQuery && filter.eventQuery.trim()) {
        const q = normalizeText(filter.eventQuery);
        const hay = normalizeText(`${p.historicalEvents.join(' ')} ${p.importantEvents.join(' ')}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => (a.birthYear ?? 9999) - (b.birthYear ?? 9999));
}

export interface ContemporaryOverlap {
  profile: LegendProfile;
  overlapYears: string;
  documentedConnection: string | null;
}

export function findContemporaries(
  anchor: LegendProfile,
  profiles: LegendProfile[] = VERIFIED_LEGENDS_CATALOG
): ContemporaryOverlap[] {
  if (anchor.birthYear === undefined) return [];
  const aStart = anchor.birthYear;
  const aEnd = anchor.isLiving ? new Date().getFullYear() : anchor.deathYear ?? aStart + 60;
  const results: ContemporaryOverlap[] = [];

  for (const other of profiles) {
    if (other.id === anchor.id || other.birthYear === undefined) continue;
    const bStart = other.birthYear;
    const bEnd = other.isLiving ? new Date().getFullYear() : other.deathYear ?? bStart + 60;
    const overlapStart = Math.max(aStart, bStart);
    const overlapEnd = Math.min(aEnd, bEnd);
    if (overlapStart <= overlapEnd) {
      const link =
        anchor.connections.find(
          (c) => c.targetId === other.id || c.targetName.toLowerCase() === other.popularName.toLowerCase()
        ) ||
        other.connections.find(
          (c) => c.targetId === anchor.id || c.targetName.toLowerCase() === anchor.popularName.toLowerCase()
        );
      const formatY = (y: number) => (y < 0 ? `${Math.abs(y)} BCE` : `${y} CE`);
      results.push({
        profile: other,
        overlapYears: `${formatY(overlapStart)} – ${formatY(overlapEnd)}`,
        documentedConnection: link ? `${link.type}: ${link.context}` : null,
      });
    }
  }
  return results.sort((a, b) => (b.documentedConnection ? 1 : 0) - (a.documentedConnection ? 1 : 0));
}

// =========================================================================
// PROFESSION-AWARE COMPARE LEGENDS (ZERO FAKE SCORING)
// =========================================================================

export interface ComparisonMatrix {
  mode: 'domain-matched' | 'general-biographical';
  sharedDomain: ComparisonDomain | null;
  notice: string;
  rows: Array<{label: string; values: string[]}>;
}

export function buildLegendComparison(selected: LegendProfile[]): ComparisonMatrix {
  if (selected.length < 2) {
    return {
      mode: 'general-biographical',
      sharedDomain: null,
      notice: 'Select at least two verified personalities to compare.',
      rows: [],
    };
  }

  const domains = selected.map((s) => s.comparisonDomain).filter((d): d is ComparisonDomain => Boolean(d));
  const allSameDomain =
    domains.length === selected.length && domains.every((d) => d === domains[0]);

  const baseRows: Array<{label: string; values: string[]}> = [
    {label: 'Full Name', values: selected.map((s) => s.fullName)},
    {label: 'Country / Origin', values: selected.map((s) => s.countryOfOrigin)},
    {label: 'Historical Era', values: selected.map((s) => s.era)},
    {
      label: 'Lifespan / Years',
      values: selected.map(
        (s) => `${s.birthDate || 'Not documented'} — ${s.isLiving ? 'Living' : s.deathDate || 'Not documented'}`
      ),
    },
    {label: 'Primary Profession(s)', values: selected.map((s) => s.professions.join(', '))},
  ];

  if (allSameDomain) {
    const sharedDomain = domains[0];
    const metricKeys = new Set<string>();
    for (const p of selected) {
      if (p.domainMetrics) {
        Object.keys(p.domainMetrics).forEach((k) => metricKeys.add(k));
      }
    }
    const domainRows = Array.from(metricKeys).map((k) => ({
      label: k,
      values: selected.map((p) => p.domainMetrics?.[k] || 'Not recorded'),
    }));

    return {
      mode: 'domain-matched',
      sharedDomain,
      notice: `Showing ${sharedDomain}-adapted comparison criteria based strictly on documented records. No synthetic points or "GOAT" scores are generated.`,
      rows: [
        ...baseRows,
        ...domainRows,
        {
          label: 'Documented Awards & Honours',
          values: selected.map((s) => (s.awards.length ? s.awards.join('; ') : 'None listed')),
        },
        {
          label: 'Verified Primary Contributions',
          values: selected.map((s) => s.achievements.slice(0, 3).join('; ') || s.historicalSignificance),
        },
      ],
    };
  }

  return {
    mode: 'general-biographical',
    sharedDomain: null,
    notice:
      'These personalities belong to distinct professions or eras. Only verified biographical and contribution fields are shown side by side—cross-domain numerical rankings are intentionally omitted.',
    rows: [
      ...baseRows,
      {
        label: 'Notable Works / Milestones',
        values: selected.map((s) =>
          [...s.famousWorks.slice(0, 2), ...s.recordsMilestones.slice(0, 2)].join('; ') || 'See full profile'
        ),
      },
      {
        label: 'Awards & Honours',
        values: selected.map((s) => (s.awards.length ? s.awards.join('; ') : 'None listed')),
      },
      {
        label: 'Historical Significance',
        values: selected.map((s) => s.historicalSignificance),
      },
    ],
  };
}

// =========================================================================
// DYNAMIC QUIZ ENGINE (GENERATED STRICTLY FROM VERIFIED RECORDS)
// =========================================================================

export type QuizMode =
  | 'identification'
  | 'clues'
  | 'achievements'
  | 'profession'
  | 'historical'
  | 'sports'
  | 'cinema'
  | 'science'
  | 'country'
  | 'mixed';

export interface GeneratedQuizQuestion {
  id: string;
  legendId: string;
  mode: QuizMode;
  prompt: string;
  clues?: string[];
  options: string[];
  correctIndex: number;
  explanation: string;
  sourceLabel: string;
}

export function generateLegendsQuiz(
  mode: QuizMode,
  difficulty: 'easy' | 'medium' | 'hard',
  questionCount = 6,
  profiles: LegendProfile[] = VERIFIED_LEGENDS_CATALOG
): GeneratedQuizQuestion[] {
  const validPool = profiles.filter((p) => isEligibleCompleteProfile(p));
  let filteredPool = validPool;

  if (mode === 'historical') {
    filteredPool = validPool.filter((p) => p.mainCategoryId === 'cat-a' || p.era !== 'Contemporary history');
  } else if (mode === 'sports') {
    filteredPool = validPool.filter((p) => p.mainCategoryId === 'cat-c');
  } else if (mode === 'cinema') {
    filteredPool = validPool.filter((p) => p.mainCategoryId === 'cat-b');
  } else if (mode === 'science') {
    filteredPool = validPool.filter((p) => p.mainCategoryId === 'cat-d');
  } else if (mode === 'country') {
    filteredPool = validPool.filter((p) => Boolean(p.countryOfOrigin));
  }

  if (filteredPool.length < 4) filteredPool = validPool;
  const chosenTargets = shuffleArrayCrypto(filteredPool).slice(0, Math.min(questionCount, filteredPool.length));

  const questions: GeneratedQuizQuestion[] = [];
  for (let i = 0; i < chosenTargets.length; i++) {
    const target = chosenTargets[i];
    const distractorsPool = shuffleArrayCrypto(validPool.filter((p) => p.id !== target.id));

    if (mode === 'country') {
      const uniqueCountries = Array.from(
        new Set(validPool.map((p) => p.countryOfOrigin).filter((c) => c !== target.countryOfOrigin))
      );
      const wrongCountries = shuffleArrayCrypto(uniqueCountries).slice(0, 3);
      const rawOptions = shuffleArrayCrypto([target.countryOfOrigin, ...wrongCountries]);
      const correctIndex = rawOptions.indexOf(target.countryOfOrigin);
      questions.push({
        id: `q-${target.id}-${i}`,
        legendId: target.id,
        mode,
        prompt: `Which country is verified as the primary origin of ${target.popularName} (${target.profession})?`,
        options: rawOptions,
        correctIndex,
        explanation: `${target.popularName} (${target.fullName}) is associated with ${target.countryOfOrigin} (${target.nationality}). Source: ${target.sources[0].title}.`,
        sourceLabel: target.sources[0].publisher,
      });
      continue;
    }

    if (mode === 'profession' && difficulty !== 'easy') {
      const uniqueProfessions = Array.from(
        new Set(validPool.map((p) => p.profession).filter((pr) => pr !== target.profession))
      );
      const wrongProfs = shuffleArrayCrypto(uniqueProfessions).slice(0, 3);
      const rawOptions = shuffleArrayCrypto([target.profession, ...wrongProfs]);
      questions.push({
        id: `q-${target.id}-${i}`,
        legendId: target.id,
        mode,
        prompt: `Which verified role best describes ${target.popularName}?`,
        options: rawOptions,
        correctIndex: rawOptions.indexOf(target.profession),
        explanation: `${target.popularName}: ${target.historicalSignificance} Source: ${target.sources[0].title}.`,
        sourceLabel: target.sources[0].publisher,
      });
      continue;
    }

    const distractors = distractorsPool.slice(0, 3).map((d) => d.popularName);
    const rawOptions = shuffleArrayCrypto([target.popularName, ...distractors]);
    const correctIndex = rawOptions.indexOf(target.popularName);

    let prompt = '';
    const clues: string[] = [];

    if (mode === 'clues') {
      clues.push(`Origin: ${target.countryOfOrigin}`);
      clues.push(`Era: ${target.era}`);
      clues.push(`Field: ${target.profession}`);
      if (difficulty === 'easy' && target.famousWorks[0]) {
        clues.push(`Notable work / milestone: ${target.famousWorks[0]}`);
      } else if (target.achievements[0]) {
        clues.push(`Documented achievement: ${target.achievements[0]}`);
      }
      prompt = 'Identify the verified personality described by these factual clues:';
    } else if (mode === 'achievements') {
      const fact = target.achievements[0] || target.contributions[0] || target.historicalSignificance;
      prompt = `Which personality is documented for this verified achievement: "${fact}"?`;
    } else if (difficulty === 'hard') {
      const milestone =
        target.timeline[1]?.detail || target.historicalEvents[0] || target.historicalSignificance;
      prompt = `Identify this ${target.era} figure (${target.countryOfOrigin}) linked to: "${milestone}"`;
    } else {
      prompt = `Which personality fits this verified biography summary: "${target.historicalSignificance}"?`;
    }

    questions.push({
      id: `q-${target.id}-${i}`,
      legendId: target.id,
      mode,
      prompt,
      clues: clues.length ? clues : undefined,
      options: rawOptions,
      correctIndex,
      explanation: `${target.popularName} (${target.fullName}, ${target.countryOfOrigin}) — ${target.achievements[0] || target.historicalSignificance}. Source: ${target.sources[0].title}.`,
      sourceLabel: target.sources[0].publisher,
    });
  }

  return questions;
}

// =========================================================================
// SAFE OPTIONAL ONLINE WIKIPEDIA REST API ENRICHMENT (HYBRID)
// =========================================================================

const inFlightWikiRequests = new Map<string, Promise<DownloadedWikiReference>>();

export function isValidSafeHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function fetchWikipediaReference(
  profile: LegendProfile,
  isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true
): Promise<DownloadedWikiReference> {
  if (!isOnline) {
    throw new Error(
      'You are currently offline. Saved profiles and previously downloaded references remain accessible, but fetching live summaries requires an internet connection.'
    );
  }

  const cached = await legendsStorage.getDownloadedWikiRef(profile.id);
  if (cached) return cached;

  const existing = inFlightWikiRequests.get(profile.id);
  if (existing) return existing;

  const task = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const titleSlug = encodeURIComponent(profile.popularName.replace(/\s+/g, '_'));
      const endpoint = `https://en.wikipedia.org/api/rest_v1/page/summary/${titleSlug}`;
      const res = await fetch(endpoint, {
        headers: {Accept: 'application/json'},
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`Wikipedia REST lookup returned HTTP ${res.status}.`);
      }
      const data = (await res.json()) as {
        title?: string;
        description?: string;
        extract?: string;
        content_urls?: {desktop?: {page?: string}};
        thumbnail?: {source?: string};
      };
      if (!data.extract) {
        throw new Error('Wikipedia returned an empty summary record.');
      }
      const canonical = data.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${titleSlug}`;
      const thumb = data.thumbnail?.source;
      const record: DownloadedWikiReference = {
        legendId: profile.id,
        title: data.title || profile.popularName,
        description: data.description,
        extract: data.extract,
        canonicalUrl: isValidSafeHttpsUrl(canonical) ? canonical : `https://en.wikipedia.org/wiki/${titleSlug}`,
        thumbnailUrl: thumb && isValidSafeHttpsUrl(thumb) ? thumb : undefined,
        thumbnailLicenseNote: thumb
          ? 'Wikimedia Commons / Wikipedia REST Summary thumbnail (re-served directly via HTTPS with attribution).'
          : undefined,
        fetchedAt: new Date().toISOString(),
      };
      await legendsStorage.saveDownloadedWikiRef(record);
      return record;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('Wikipedia lookup timed out after 7 seconds. Check connectivity and try again.');
      }
      throw new Error(
        err instanceof Error ? err.message : 'Unable to fetch online Wikipedia reference.'
      );
    } finally {
      clearTimeout(timer);
      inFlightWikiRequests.delete(profile.id);
    }
  })();

  inFlightWikiRequests.set(profile.id, task);
  return task;
}

// =========================================================================
// INDEXEDDB PERSISTENCE LAYER
// =========================================================================

const DEFAULT_USER_STATE: LegendsUserState = {
  id: USER_STATE_ID,
  favorites: [],
  collections: [
    {
      id: 'col-reading-list',
      name: 'Research Reading List',
      description: 'Saved personalities to review offline.',
      legendIds: [],
      createdAt: '2026-12-09T00:00:00.000Z',
      updatedAt: '2026-12-09T00:00:00.000Z',
    },
  ],
  recentlyViewed: [],
  searchCounts: {},
  quizHistory: [],
};

const DEFAULT_SCHEMA_EXTENSIONS: LegendsSchemaExtensions = {
  id: SCHEMA_EXT_ID,
  customCategories: [],
  customSubcategories: [],
  lastEditedNote:
    'Built-in verified encyclopedia records are read-only for public integrity. Authorised administrative workflows require authenticated server governance.',
};

export const legendsStorage = {
  async loadUserState(): Promise<LegendsUserState> {
    const stored = await dbGetById<LegendsUserState>('study', USER_STATE_ID);
    if (!stored) return {...DEFAULT_USER_STATE, collections: [...DEFAULT_USER_STATE.collections]};
    return {
      ...DEFAULT_USER_STATE,
      ...stored,
      favorites: Array.isArray(stored.favorites) ? stored.favorites : [],
      collections: Array.isArray(stored.collections) ? stored.collections : DEFAULT_USER_STATE.collections,
      recentlyViewed: Array.isArray(stored.recentlyViewed) ? stored.recentlyViewed : [],
      searchCounts: stored.searchCounts && typeof stored.searchCounts === 'object' ? stored.searchCounts : {},
      quizHistory: Array.isArray(stored.quizHistory) ? stored.quizHistory : [],
    };
  },

  async saveUserState(state: LegendsUserState): Promise<void> {
    await dbPut('study', state);
  },

  async getDownloadedWikiRef(legendId: string): Promise<DownloadedWikiReference | null> {
    const stored = await dbGetById<{id: string; payload: DownloadedWikiReference}>(
      'toolState',
      `${WIKI_CACHE_PREFIX}${legendId}`
    );
    return stored?.payload || null;
  },

  async saveDownloadedWikiRef(payload: DownloadedWikiReference): Promise<void> {
    await dbPut('toolState', {
      id: `${WIKI_CACHE_PREFIX}${payload.legendId}`,
      payload,
    });
  },

  async loadSchemaExtensions(): Promise<LegendsSchemaExtensions> {
    const stored = await dbGetById<LegendsSchemaExtensions>('study', SCHEMA_EXT_ID);
    return stored || DEFAULT_SCHEMA_EXTENSIONS;
  },
};
