import type {BookSeed, MovieSeed, TvSeed} from './batch24EntData';

export interface RecommendationResult<T> {
  item: T;
  score: number;
  reasons: string[];
}

function jaccardOverlap(a: string[], b: string[]): {score: number; shared: string[]} {
  const setA = new Set(a.map((x) => x.trim().toLowerCase()).filter(Boolean));
  const setB = new Set(b.map((x) => x.trim().toLowerCase()).filter(Boolean));
  if (setA.size === 0 || setB.size === 0) return {score: 0, shared: []};
  const shared: string[] = [];
  for (const val of setA) {
    if (setB.has(val)) shared.push(val);
  }
  const union = new Set([...setA, ...setB]).size;
  return {score: union > 0 ? shared.length / union : 0, shared};
}

export interface MovieFilterCriteria {
  genre?: string;
  mood?: string;
  language?: string;
  actor?: string;
  director?: string;
  country?: string;
  ageRating?: string;
  minYear?: number;
  maxYear?: number;
  minRuntime?: number;
  maxRuntime?: number;
  plotQuery?: string;
  familyOnly?: boolean;
  animatedOnly?: boolean;
  documentaryOnly?: boolean;
  hiddenGemsOnly?: boolean;
  classicOnly?: boolean;
  awardOnly?: boolean;
  internationalOnly?: boolean;
}

export function filterAndExplainMovies(
  catalogue: MovieSeed[],
  criteria: MovieFilterCriteria
): RecommendationResult<MovieSeed>[] {
  const results: RecommendationResult<MovieSeed>[] = [];
  const qPlot = (criteria.plotQuery || '').trim().toLowerCase();
  const qActor = (criteria.actor || '').trim().toLowerCase();
  const qDir = (criteria.director || '').trim().toLowerCase();

  for (const m of catalogue) {
    const reasons: string[] = [];
    let score = 0;

    if (criteria.genre && criteria.genre !== 'All') {
      if (!m.genres.some((g) => g.toLowerCase() === criteria.genre!.toLowerCase())) continue;
      reasons.push(`Genre: ${criteria.genre}`);
      score += 2;
    }
    if (criteria.mood && criteria.mood !== 'All') {
      if (!m.moods.some((md) => md.toLowerCase() === criteria.mood!.toLowerCase())) continue;
      reasons.push(`Mood: ${criteria.mood}`);
      score += 2;
    }
    if (criteria.language && criteria.language !== 'All') {
      if (!m.language.toLowerCase().includes(criteria.language.toLowerCase())) continue;
      reasons.push(`Language: ${m.language}`);
      score += 1.5;
    }
    if (criteria.country && criteria.country !== 'All') {
      if (!m.country.toLowerCase().includes(criteria.country.toLowerCase())) continue;
      reasons.push(`Country: ${m.country}`);
      score += 1.5;
    }
    if (criteria.ageRating && criteria.ageRating !== 'All') {
      if (m.ageRating !== criteria.ageRating) continue;
      reasons.push(`Age rating: ${m.ageRating}`);
      score += 1;
    }
    if (qActor) {
      const hit = m.cast.find((c) => c.toLowerCase().includes(qActor));
      if (!hit) continue;
      reasons.push(`Cast match: ${hit}`);
      score += 2;
    }
    if (qDir) {
      const hit = m.directors.find((d) => d.toLowerCase().includes(qDir));
      if (!hit) continue;
      reasons.push(`Director match: ${hit}`);
      score += 2;
    }
    if (criteria.minYear !== undefined && m.year < criteria.minYear) continue;
    if (criteria.maxYear !== undefined && m.year > criteria.maxYear) continue;
    if (criteria.minYear !== undefined || criteria.maxYear !== undefined) {
      reasons.push(`Release year: ${m.year}`);
      score += 1;
    }
    if (criteria.minRuntime !== undefined && m.runtimeMin < criteria.minRuntime) continue;
    if (criteria.maxRuntime !== undefined && m.runtimeMin > criteria.maxRuntime) continue;
    if (criteria.minRuntime !== undefined || criteria.maxRuntime !== undefined) {
      reasons.push(`Runtime: ${m.runtimeMin} min`);
      score += 1;
    }
    if (criteria.familyOnly) {
      if (!m.familyFriendly) continue;
      reasons.push(`Family suitability: ${m.ageRating} (${m.familyFriendly ? 'Family-friendly' : 'Mature'})`);
      score += 1.5;
    }
    if (criteria.animatedOnly) {
      if (!m.isAnimated) continue;
      reasons.push('Format: Animated Feature');
      score += 1.5;
    }
    if (criteria.documentaryOnly) {
      if (!m.isDocumentary) continue;
      reasons.push('Format: Documentary');
      score += 1.5;
    }
    if (criteria.hiddenGemsOnly) {
      if (!m.isHiddenGem) continue;
      reasons.push('Curated Lesser-Known Selection');
      score += 1.5;
    }
    if (criteria.classicOnly) {
      if (m.year >= 1990) continue;
      reasons.push(`Classic Era (${m.year})`);
      score += 1.5;
    }
    if (criteria.awardOnly) {
      if (m.awards.length === 0) continue;
      reasons.push(`Verified award record (${m.awardSource})`);
      score += 1.5;
    }
    if (criteria.internationalOnly) {
      if (m.country === 'United States' && m.language.startsWith('English')) continue;
      reasons.push(`World Cinema (${m.country} · ${m.language})`);
      score += 1.5;
    }
    if (qPlot) {
      const hay = `${m.title} ${m.synopsis} ${m.themes.join(' ')} ${m.genres.join(' ')}`.toLowerCase();
      if (!hay.includes(qPlot)) continue;
      reasons.push(`Plot / theme keyword: "${criteria.plotQuery!.trim()}"`);
      score += 2;
    }

    if (reasons.length === 0) {
      reasons.push(`Verified catalogue entry · ${m.genres.slice(0, 2).join(', ')} (${m.year})`);
    }
    results.push({item: m, score: Number(score.toFixed(2)), reasons});
  }

  return results.sort((a, b) => b.score - a.score || b.item.year - a.item.year);
}

export function findSimilarMovies(anchor: MovieSeed, catalogue: MovieSeed[]): RecommendationResult<MovieSeed>[] {
  const out: RecommendationResult<MovieSeed>[] = [];
  for (const m of catalogue) {
    if (m.id === anchor.id) continue;
    const g = jaccardOverlap(anchor.genres, m.genres);
    const md = jaccardOverlap(anchor.moods, m.moods);
    const th = jaccardOverlap(anchor.themes, m.themes);
    const sameDir = anchor.directors.some((d) => m.directors.includes(d));
    const closeEra = Math.abs(anchor.year - m.year) <= 15;
    const raw = g.score * 0.4 + md.score * 0.3 + th.score * 0.2 + (sameDir ? 0.2 : 0) + (closeEra ? 0.08 : 0);
    const pct = Math.min(100, Math.round(raw * 100));
    const reasons: string[] = [];
    if (g.shared.length) reasons.push(`Shared genres: ${g.shared.join(', ')}`);
    if (md.shared.length) reasons.push(`Shared moods: ${md.shared.join(', ')}`);
    if (th.shared.length) reasons.push(`Shared themes: ${th.shared.join(', ')}`);
    if (sameDir) reasons.push(`Same director: ${m.directors.join(', ')}`);
    if (closeEra) reasons.push(`Comparable era (${m.year} vs ${anchor.year})`);
    if (reasons.length === 0) reasons.push('Low overlap — contrasting catalogue entry');
    out.push({item: m, score: pct, reasons});
  }
  return out.sort((a, b) => b.score - a.score);
}

export interface TvFilterCriteria {
  genre?: string;
  language?: string;
  minYear?: number;
  maxYear?: number;
  minEpisodes?: number;
  maxEpisodes?: number;
  miniSeriesOnly?: boolean;
  completedOnly?: boolean;
  documentaryOnly?: boolean;
  familyOnly?: boolean;
  mood?: string;
}

export function filterAndExplainTv(
  catalogue: TvSeed[],
  criteria: TvFilterCriteria
): RecommendationResult<TvSeed>[] {
  const out: RecommendationResult<TvSeed>[] = [];
  for (const tv of catalogue) {
    const reasons: string[] = [];
    let score = 0;

    if (criteria.genre && criteria.genre !== 'All') {
      if (!tv.genres.some((g) => g.toLowerCase() === criteria.genre!.toLowerCase())) continue;
      reasons.push(`Genre: ${criteria.genre}`);
      score += 2;
    }
    if (criteria.mood && criteria.mood !== 'All') {
      if (!tv.moods.some((md) => md.toLowerCase() === criteria.mood!.toLowerCase())) continue;
      reasons.push(`Mood: ${criteria.mood}`);
      score += 1.5;
    }
    if (criteria.language && criteria.language !== 'All') {
      if (!tv.language.toLowerCase().includes(criteria.language.toLowerCase())) continue;
      reasons.push(`Language: ${tv.language}`);
      score += 1.5;
    }
    if (criteria.minYear !== undefined && tv.startYear < criteria.minYear) continue;
    if (criteria.maxYear !== undefined && tv.startYear > criteria.maxYear) continue;
    if (criteria.minYear !== undefined || criteria.maxYear !== undefined) {
      reasons.push(`Premiered: ${tv.startYear}`);
      score += 1;
    }
    if (criteria.minEpisodes !== undefined && tv.episodes < criteria.minEpisodes) continue;
    if (criteria.maxEpisodes !== undefined && tv.episodes > criteria.maxEpisodes) continue;
    if (criteria.minEpisodes !== undefined || criteria.maxEpisodes !== undefined) {
      reasons.push(`Episode count: ${tv.episodes} (${tv.seasons} season${tv.seasons === 1 ? '' : 's'})`);
      score += 1;
    }
    if (criteria.miniSeriesOnly) {
      if (!tv.isMiniSeries) continue;
      reasons.push(`Limited mini-series (${tv.episodes} episodes)`);
      score += 1.5;
    }
    if (criteria.completedOnly) {
      if (tv.status === 'Ongoing') continue;
      reasons.push(`Completed run (${tv.startYear}${tv.endYear && tv.endYear !== tv.startYear ? `–${tv.endYear}` : ''})`);
      score += 1.5;
    }
    if (criteria.documentaryOnly) {
      if (!tv.isDocumentary) continue;
      reasons.push('Format: Documentary Series');
      score += 1.5;
    }
    if (criteria.familyOnly) {
      if (!tv.familyFriendly) continue;
      reasons.push(`Family suitability: ${tv.ageRating}`);
      score += 1.5;
    }
    if (reasons.length === 0) {
      reasons.push(`Verified series entry · ${tv.genres.slice(0, 2).join(', ')} (${tv.startYear})`);
    }
    out.push({item: tv, score: Number(score.toFixed(2)), reasons});
  }
  return out.sort((a, b) => b.score - a.score || b.item.startYear - a.item.startYear);
}

export function findSimilarTvShows(anchor: TvSeed, catalogue: TvSeed[]): RecommendationResult<TvSeed>[] {
  const out: RecommendationResult<TvSeed>[] = [];
  for (const tv of catalogue) {
    if (tv.id === anchor.id) continue;
    const g = jaccardOverlap(anchor.genres, tv.genres);
    const md = jaccardOverlap(anchor.moods, tv.moods);
    const th = jaccardOverlap(anchor.themes, tv.themes);
    const sameFormat = anchor.isMiniSeries === tv.isMiniSeries;
    const raw = g.score * 0.45 + md.score * 0.3 + th.score * 0.2 + (sameFormat ? 0.1 : 0);
    const pct = Math.min(100, Math.round(raw * 100));
    const reasons: string[] = [];
    if (g.shared.length) reasons.push(`Shared genres: ${g.shared.join(', ')}`);
    if (md.shared.length) reasons.push(`Shared moods: ${md.shared.join(', ')}`);
    if (th.shared.length) reasons.push(`Shared themes: ${th.shared.join(', ')}`);
    if (sameFormat) reasons.push(tv.isMiniSeries ? 'Both limited mini-series' : 'Both multi-season series');
    if (reasons.length === 0) reasons.push('Low overlap — contrasting series');
    out.push({item: tv, score: pct, reasons});
  }
  return out.sort((a, b) => b.score - a.score);
}

export interface BookFilterCriteria {
  genre?: string;
  mood?: string;
  author?: string;
  language?: string;
  category?: 'All' | 'Fiction' | 'Non-Fiction';
  childrenOnly?: boolean;
  classicOnly?: boolean;
  awardOnly?: boolean;
  maxPages?: number;
  minPages?: number;
  readingLevel?: string;
  seriesOnly?: boolean;
  query?: string;
}

export function filterAndExplainBooks(
  catalogue: BookSeed[],
  criteria: BookFilterCriteria
): RecommendationResult<BookSeed>[] {
  const out: RecommendationResult<BookSeed>[] = [];
  const qAuthor = (criteria.author || '').trim().toLowerCase();
  const qText = (criteria.query || '').trim().toLowerCase();

  for (const bk of catalogue) {
    const reasons: string[] = [];
    let score = 0;

    if (criteria.category && criteria.category !== 'All') {
      if (bk.category !== criteria.category) continue;
      reasons.push(`Category: ${bk.category}`);
      score += 1.5;
    }
    if (criteria.genre && criteria.genre !== 'All') {
      const hit = bk.genres.some((g) => g.toLowerCase().includes(criteria.genre!.toLowerCase()));
      if (!hit) continue;
      reasons.push(`Genre: ${criteria.genre}`);
      score += 2;
    }
    if (criteria.mood && criteria.mood !== 'All') {
      if (!bk.moods.some((md) => md.toLowerCase() === criteria.mood!.toLowerCase())) continue;
      reasons.push(`Mood: ${criteria.mood}`);
      score += 2;
    }
    if (criteria.language && criteria.language !== 'All') {
      if (!bk.language.toLowerCase().includes(criteria.language.toLowerCase())) continue;
      reasons.push(`Original language: ${bk.language}`);
      score += 1.5;
    }
    if (qAuthor) {
      if (!bk.author.toLowerCase().includes(qAuthor)) continue;
      reasons.push(`Author: ${bk.author}`);
      score += 2;
    }
    if (criteria.childrenOnly) {
      if (!bk.isChildren) continue;
      reasons.push(`Age suitability: ${bk.ageSuitability}`);
      score += 1.5;
    }
    if (criteria.classicOnly) {
      if (!bk.isClassic) continue;
      reasons.push(`Classic work (${bk.year})`);
      score += 1.5;
    }
    if (criteria.awardOnly) {
      if (bk.awards.length === 0) continue;
      reasons.push(`Recognition: ${bk.awards[0]} (${bk.awardSource})`);
      score += 1.5;
    }
    if (criteria.minPages !== undefined && bk.pages < criteria.minPages) continue;
    if (criteria.maxPages !== undefined && bk.pages > criteria.maxPages) continue;
    if (criteria.minPages !== undefined || criteria.maxPages !== undefined) {
      reasons.push(`Length: ${bk.pages} pages`);
      score += 1;
    }
    if (criteria.readingLevel && criteria.readingLevel !== 'All') {
      if (bk.readingLevel !== criteria.readingLevel) continue;
      reasons.push(`Reading tier: ${bk.readingLevel}`);
      score += 1.5;
    }
    if (criteria.seriesOnly) {
      if (!bk.seriesName) continue;
      reasons.push(`Series: ${bk.seriesName} (#${bk.seriesOrder ?? '?'})`);
      score += 1.5;
    }
    if (qText) {
      const hay = `${bk.title} ${bk.author} ${bk.synopsis} ${bk.themes.join(' ')} ${bk.genres.join(' ')}`.toLowerCase();
      if (!hay.includes(qText)) continue;
      reasons.push(`Keyword match: "${criteria.query!.trim()}"`);
      score += 1.5;
    }

    if (reasons.length === 0) {
      reasons.push(`Verified book entry · ${bk.genres.slice(0, 2).join(', ')} (${bk.pages} pp)`);
    }
    out.push({item: bk, score: Number(score.toFixed(2)), reasons});
  }
  return out.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));
}

export function findSimilarBooks(anchor: BookSeed, catalogue: BookSeed[]): RecommendationResult<BookSeed>[] {
  const out: RecommendationResult<BookSeed>[] = [];
  for (const bk of catalogue) {
    if (bk.id === anchor.id) continue;
    const g = jaccardOverlap(anchor.genres, bk.genres);
    const md = jaccardOverlap(anchor.moods, bk.moods);
    const th = jaccardOverlap(anchor.themes, bk.themes);
    const sameCat = anchor.category === bk.category;
    const raw = g.score * 0.4 + md.score * 0.25 + th.score * 0.25 + (sameCat ? 0.1 : 0);
    const pct = Math.min(100, Math.round(raw * 100));
    const reasons: string[] = [];
    if (g.shared.length) reasons.push(`Shared genres: ${g.shared.join(', ')}`);
    if (md.shared.length) reasons.push(`Shared moods: ${md.shared.join(', ')}`);
    if (th.shared.length) reasons.push(`Shared themes: ${th.shared.join(', ')}`);
    if (sameCat) reasons.push(`Same category: ${bk.category}`);
    if (reasons.length === 0) reasons.push('Low overlap — contrasting catalogue entry');
    out.push({item: bk, score: pct, reasons});
  }
  return out.sort((a, b) => b.score - a.score);
}

export interface CustomCatalogueEntry {
  id: string;
  kind: 'ent_custom_item';
  mediaType: 'movie' | 'tv' | 'book';
  title: string;
  creator: string;
  year: number;
  language: string;
  country: string;
  genres: string;
  moods: string;
  lengthValue: number;
  ageRating: string;
  synopsis: string;
}

export function parseCustomCatalogueImport(
  rawText: string,
  defaultType: 'movie' | 'tv' | 'book'
): {entries: Omit<CustomCatalogueEntry, 'id' | 'kind'>[]; error?: string} {
  const trimmed = rawText.trim();
  if (!trimmed) return {entries: [], error: 'Paste CSV or JSON catalogue rows before importing.'};

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      const entries = arr
        .filter((x) => x && typeof x === 'object' && String(x.title || '').trim())
        .map((x) => ({
          mediaType: (x.mediaType === 'tv' || x.mediaType === 'book' || x.mediaType === 'movie'
            ? x.mediaType
            : defaultType) as 'movie' | 'tv' | 'book',
          title: String(x.title).trim(),
          creator: String(x.creator || x.author || x.director || 'Unknown').trim(),
          year: Number(x.year) || 2000,
          language: String(x.language || 'English').trim(),
          country: String(x.country || 'Custom Import').trim(),
          genres: String(x.genres || 'General').trim(),
          moods: String(x.moods || 'Reflective').trim(),
          lengthValue: Number(x.lengthValue || x.runtimeMin || x.pages || x.episodes || 100) || 100,
          ageRating: String(x.ageRating || 'Not Rated').trim(),
          synopsis: String(x.synopsis || 'User-imported catalogue item.').trim(),
        }));
      if (entries.length === 0) {
        return {entries: [], error: 'No valid objects with a "title" property found in JSON.'};
      }
      return {entries};
    } catch {
      return {entries: [], error: 'Invalid JSON syntax. Please check brackets and quotes.'};
    }
  }

  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return {entries: [], error: 'Empty CSV input.'};
  const hasHeader = lines[0].toLowerCase().includes('title');
  const dataLines = hasHeader ? lines.slice(1) : lines;
  const entries: Omit<CustomCatalogueEntry, 'id' | 'kind'>[] = [];

  for (const line of dataLines) {
    const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    if (!cols[0]) continue;
    entries.push({
      mediaType: (cols[1] === 'tv' || cols[1] === 'book' || cols[1] === 'movie' ? cols[1] : defaultType),
      title: cols[0],
      creator: cols[2] || 'Unknown',
      year: Number(cols[3]) || 2000,
      language: cols[4] || 'English',
      country: cols[5] || 'Custom Import',
      genres: (cols[6] || 'Drama').replace(/\|/g, ', '),
      moods: (cols[7] || 'Reflective').replace(/\|/g, ', '),
      lengthValue: Number(cols[8]) || 100,
      ageRating: cols[9] || 'Not Rated',
      synopsis: cols[10] || 'User-imported CSV entry.',
    });
  }
  if (entries.length === 0) return {entries: [], error: 'No rows parsed. Format: Title,type,Creator,Year,Language,Country,Genres,Moods,Length,Rating,Synopsis'};
  return {entries};
}

export interface LiveOpenLibraryBook {
  key: string;
  title: string;
  author: string;
  firstPublishYear?: number;
  languages: string[];
  subjects: string[];
  medianPages?: number;
}

export async function searchOpenLibraryLive(query: string): Promise<LiveOpenLibraryBook[]> {
  const q = query.trim();
  if (!q) return [];
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=10&fields=key,title,author_name,first_publish_year,language,subject,number_of_pages_median`;
    const resp = await fetch(url, {signal: ctrl.signal});
    if (!resp.ok) throw new Error(`Open Library responded ${resp.status}`);
    const data = await resp.json();
    const docs = Array.isArray(data?.docs) ? data.docs : [];
    return docs.map((d: Record<string, unknown>) => ({
      key: String(d.key || ''),
      title: String(d.title || 'Untitled'),
      author: Array.isArray(d.author_name) && d.author_name.length ? String(d.author_name[0]) : 'Unknown Author',
      firstPublishYear: typeof d.first_publish_year === 'number' ? d.first_publish_year : undefined,
      languages: Array.isArray(d.language) ? d.language.slice(0, 3).map(String) : [],
      subjects: Array.isArray(d.subject) ? d.subject.slice(0, 4).map(String) : [],
      medianPages: typeof d.number_of_pages_median === 'number' ? d.number_of_pages_median : undefined,
    }));
  } finally {
    clearTimeout(timer);
  }
}

export interface LiveTvMazeShow {
  id: number;
  name: string;
  premiered?: string;
  ended?: string | null;
  status: string;
  language: string;
  genres: string[];
  runtime?: number | null;
  ratingAverage: number | null;
  summaryText: string;
  officialSite?: string | null;
}

export async function searchTvMazeLive(query: string): Promise<LiveTvMazeShow[]> {
  const q = query.trim();
  if (!q) return [];
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const url = `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`;
    const resp = await fetch(url, {signal: ctrl.signal});
    if (!resp.ok) throw new Error(`TVmaze responded ${resp.status}`);
    const arr = await resp.json();
    if (!Array.isArray(arr)) return [];
    return arr.slice(0, 10).map((entry: {show?: Record<string, unknown>}) => {
      const s = (entry?.show || {}) as Record<string, unknown>;
      const rawSummary = String(s.summary || '');
      const cleanSummary = rawSummary.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
      const ratingObj = s.rating as {average?: unknown} | undefined;
      return {
        id: Number(s.id || 0),
        name: String(s.name || 'Untitled'),
        premiered: typeof s.premiered === 'string' ? s.premiered : undefined,
        ended: typeof s.ended === 'string' ? s.ended : null,
        status: String(s.status || 'Unknown'),
        language: String(s.language || 'Unknown'),
        genres: Array.isArray(s.genres) ? s.genres.map(String) : [],
        runtime: typeof s.runtime === 'number' ? s.runtime : null,
        ratingAverage: typeof ratingObj?.average === 'number' ? ratingObj.average : null,
        summaryText: cleanSummary || 'No synopsis returned by TVmaze.',
        officialSite: typeof s.officialSite === 'string' ? s.officialSite : null,
      };
    });
  } finally {
    clearTimeout(timer);
  }
}

export interface LiveWikipediaFilmSummary {
  title: string;
  description: string;
  extract: string;
  canonicalUrl: string;
}

export async function fetchWikipediaFilmSummaryLive(
  title: string,
  isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true
): Promise<LiveWikipediaFilmSummary> {
  if (!isOnline) {
    throw new Error('Internet connection required. You are currently offline; verified award citations remain visible below.');
  }
  const cleanTitle = title.trim();
  if (!cleanTitle) {
    throw new Error('Enter a film title to query Wikipedia public summaries.');
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const slug = encodeURIComponent(cleanTitle.replace(/\s+/g, '_'));
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`;
    const resp = await fetch(url, {headers: {Accept: 'application/json'}, signal: ctrl.signal});
    if (!resp.ok) {
      throw new Error(`Wikipedia REST lookup returned HTTP ${resp.status}. Try exact film title.`);
    }
    const data = (await resp.json()) as {
      title?: string;
      description?: string;
      extract?: string;
      content_urls?: {desktop?: {page?: string}};
    };
    if (!data.extract) {
      throw new Error('Wikipedia returned an empty film summary record.');
    }
    const desktopUrl = data.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${slug}`;
    let safeCanonical = `https://en.wikipedia.org/wiki/${slug}`;
    try {
      const parsed = new URL(desktopUrl);
      if (parsed.protocol === 'https:') safeCanonical = parsed.toString();
    } catch {
      // Fallback already set cleanly
    }
    return {
      title: String(data.title || cleanTitle),
      description: String(data.description || 'Film summary'),
      extract: String(data.extract),
      canonicalUrl: safeCanonical,
    };
  } finally {
    clearTimeout(timer);
  }
}
