import React, {useMemo, useState} from 'react';
import {Globe, Search, WifiOff} from 'lucide-react';
import {useOnlineStatus} from '../../hooks/useOnlineStatus';
import {SuiteNotice} from '../../utils/batch16Shared';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {
  fetchWikipediaFilmSummaryLive,
  filterAndExplainMovies,
  filterAndExplainTv,
  findSimilarMovies,
  findSimilarTvShows,
  searchTvMazeLive,
  type LiveTvMazeShow,
  type LiveWikipediaFilmSummary,
} from './batch24EntEngines';
import {RecommendationCard, useMergedCatalogues, useSavedEntertainmentLists} from './batch24EntShared';

const MOVIE_PART_KEYS = new Set([
  'b24-2301', 'b24-2302', 'b24-2303', 'b24-2304', 'b24-2305',
  'b24-2306', 'b24-2307', 'b24-2308', 'b24-2309', 'b24-2310',
  'b24-2311', 'b24-2312', 'b24-2313', 'b24-2314', 'b24-2315',
  'b24-2316', 'b24-2317', 'b24-2318', 'b24-2319', 'b24-2320',
]);

const TV_PART_KEYS = new Set([
  'b24-2321', 'b24-2322', 'b24-2323', 'b24-2324', 'b24-2325',
  'b24-2326', 'b24-2327', 'b24-2328', 'b24-2329', 'b24-2330',
]);

const MovieWorkbench: React.FC<ToolComponentProps> = ({tool}) => {
  const key = tool.componentKey;
  const {movies, customCount} = useMergedCatalogues();
  const {items: savedItems, toggleSaved, setUserRatingForItem} = useSavedEntertainmentLists();

  const genres = useMemo(() => ['All', ...Array.from(new Set(movies.flatMap((m) => m.genres))).sort()], [movies]);
  const moods = useMemo(() => ['All', ...Array.from(new Set(movies.flatMap((m) => m.moods))).sort()], [movies]);
  const languages = useMemo(() => ['All', ...Array.from(new Set(movies.map((m) => m.language))).sort()], [movies]);
  const countries = useMemo(() => ['All', ...Array.from(new Set(movies.map((m) => m.country))).sort()], [movies]);
  const directors = useMemo(() => Array.from(new Set(movies.flatMap((m) => m.directors))).sort(), [movies]);
  const actors = useMemo(() => Array.from(new Set(movies.flatMap((m) => m.cast))).sort(), [movies]);

  const [genre, setGenre] = useState('All');
  const [mood, setMood] = useState('All');
  const [language, setLanguage] = useState('All');
  const [country, setCountry] = useState('All');
  const [ageRating, setAgeRating] = useState('All');
  const [actorQuery, setActorQuery] = useState('');
  const [directorQuery, setDirectorQuery] = useState('');
  const [minYear, setMinYear] = useState<number>(1920);
  const [maxYear, setMaxYear] = useState<number>(2026);
  const [minRuntime, setMinRuntime] = useState<number>(60);
  const [maxRuntime, setMaxRuntime] = useState<number>(220);
  const [plotQuery, setPlotQuery] = useState('');
  const [anchorMovieId, setAnchorMovieId] = useState<string>(movies[0]?.id || 'mov-12-angry-men');
  const [awardFilter, setAwardFilter] = useState<'all' | 'academy' | 'cannes' | 'bafta' | 'berlin'>('all');

  const isOnline = useOnlineStatus();

  // Optional zero-API-key live Wikipedia film summary lookup (#2316)
  const [wikiTitle, setWikiTitle] = useState('Parasite (2019 film)');
  const [wikiLoading, setWikiLoading] = useState(false);
  const [wikiError, setWikiError] = useState('');
  const [wikiResult, setWikiResult] = useState<LiveWikipediaFilmSummary | null>(null);

  const results = useMemo(() => {
    if (key === 'b24-2311') {
      const anchor = movies.find((m) => m.id === anchorMovieId) || movies[0];
      return anchor ? findSimilarMovies(anchor, movies) : [];
    }

    const base = filterAndExplainMovies(movies, {
      genre: key === 'b24-2301' || key === 'b24-2302' ? genre : undefined,
      mood: key === 'b24-2301' || key === 'b24-2303' ? mood : undefined,
      language: key === 'b24-2301' || key === 'b24-2304' ? language : undefined,
      actor: key === 'b24-2305' ? actorQuery : undefined,
      director: key === 'b24-2306' ? directorQuery : undefined,
      minYear: key === 'b24-2307' || key === 'b24-2301' ? minYear : undefined,
      maxYear: key === 'b24-2307' || key === 'b24-2301' ? maxYear : key === 'b24-2313' ? 1989 : undefined,
      country: key === 'b24-2308' ? country : undefined,
      familyOnly: key === 'b24-2309',
      ageRating: key === 'b24-2310' ? ageRating : undefined,
      hiddenGemsOnly: key === 'b24-2312',
      classicOnly: key === 'b24-2313',
      awardOnly: key === 'b24-2314' || key === 'b24-2316',
      minRuntime: key === 'b24-2315' ? minRuntime : undefined,
      maxRuntime: key === 'b24-2315' || key === 'b24-2301' ? maxRuntime : undefined,
      plotQuery: key === 'b24-2317' || key === 'b24-2320' || key === 'b24-2301' ? plotQuery : undefined,
      internationalOnly: key === 'b24-2318',
      animatedOnly: key === 'b24-2319',
      documentaryOnly: key === 'b24-2320',
    });

    if (key === 'b24-2314' && awardFilter !== 'all') {
      return base.filter((r) => {
        const joined = r.item.awards.join(' ').toLowerCase();
        if (awardFilter === 'academy') return joined.includes('academy');
        if (awardFilter === 'cannes') return joined.includes('cannes') || joined.includes('palme');
        if (awardFilter === 'bafta') return joined.includes('bafta');
        return joined.includes('berlin') || joined.includes('golden bear');
      });
    }
    return base;
  }, [
    key,
    movies,
    genre,
    mood,
    language,
    actorQuery,
    directorQuery,
    minYear,
    maxYear,
    country,
    ageRating,
    minRuntime,
    maxRuntime,
    plotQuery,
    anchorMovieId,
    awardFilter,
  ]);

  const handleWikiFilmFetch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      setWikiError('You are currently offline. Internet connectivity is required for live Wikipedia lookup; verified festival and Academy citations remain accessible below.');
      return;
    }
    setWikiError('');
    setWikiLoading(true);
    try {
      const res = await fetchWikipediaFilmSummaryLive(wikiTitle, isOnline);
      setWikiResult(res);
    } catch (err) {
      setWikiError(err instanceof Error ? err.message : 'Unable to reach Wikipedia REST API.');
    } finally {
      setWikiLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <SuiteNotice
        tone="blue"
        text={`Offline recommendations search our curated verified catalogue (${movies.length} movies${
          customCount > 0 ? `, including ${customCount} custom imports` : ''
        }). Ratings, popularity scores, and streaming availability are never fabricated offline.`}
      />

      {/* Interactive Filter Panel */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">{tool.name}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{tool.description}</p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
            {results.length} matches
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {(key === 'b24-2301' || key === 'b24-2302') && (
            <label className="text-xs space-y-1 block">
              <span className="font-medium text-slate-700 dark:text-slate-300">Genre</span>
              <select
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {genres.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </label>
          )}

          {(key === 'b24-2301' || key === 'b24-2303') && (
            <label className="text-xs space-y-1 block">
              <span className="font-medium text-slate-700 dark:text-slate-300">Mood</span>
              <select
                value={mood}
                onChange={(e) => setMood(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {moods.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </label>
          )}

          {(key === 'b24-2301' || key === 'b24-2304') && (
            <label className="text-xs space-y-1 block">
              <span className="font-medium text-slate-700 dark:text-slate-300">Language</span>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {languages.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </label>
          )}

          {key === 'b24-2305' && (
            <label className="text-xs space-y-1 block sm:col-span-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">Actor / Cast Name</span>
              <input
                type="text"
                list="b24-actor-list"
                value={actorQuery}
                onChange={(e) => setActorQuery(e.target.value)}
                placeholder="e.g., Henry Fonda, Song Kang-ho, Amy Adams..."
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
              <datalist id="b24-actor-list">
                {actors.map((a) => <option key={a} value={a} />)}
              </datalist>
            </label>
          )}

          {key === 'b24-2306' && (
            <label className="text-xs space-y-1 block sm:col-span-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">Director Name</span>
              <input
                type="text"
                list="b24-director-list"
                value={directorQuery}
                onChange={(e) => setDirectorQuery(e.target.value)}
                placeholder="e.g., Hayao Miyazaki, Akira Kurosawa, Satyajit Ray..."
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
              <datalist id="b24-director-list">
                {directors.map((d) => <option key={d} value={d} />)}
              </datalist>
            </label>
          )}

          {(key === 'b24-2307' || key === 'b24-2301') && (
            <>
              <label className="text-xs space-y-1 block">
                <span className="font-medium text-slate-700 dark:text-slate-300">From Year ({minYear})</span>
                <input
                  type="number"
                  min={1900}
                  max={2026}
                  value={minYear}
                  onChange={(e) => setMinYear(Number(e.target.value) || 1920)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
                />
              </label>
              <label className="text-xs space-y-1 block">
                <span className="font-medium text-slate-700 dark:text-slate-300">To Year ({maxYear})</span>
                <input
                  type="number"
                  min={1900}
                  max={2026}
                  value={maxYear}
                  onChange={(e) => setMaxYear(Number(e.target.value) || 2026)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
                />
              </label>
            </>
          )}

          {key === 'b24-2308' && (
            <label className="text-xs space-y-1 block">
              <span className="font-medium text-slate-700 dark:text-slate-300">Country of Origin</span>
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {countries.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          )}

          {key === 'b24-2310' && (
            <label className="text-xs space-y-1 block">
              <span className="font-medium text-slate-700 dark:text-slate-300">Age Rating</span>
              <select
                value={ageRating}
                onChange={(e) => setAgeRating(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {['All', 'G', 'PG', 'PG-13', 'R', 'Not Rated'].map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </label>
          )}

          {key === 'b24-2311' && (
            <label className="text-xs space-y-1 block sm:col-span-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">Select Reference Movie to Match</span>
              <select
                value={anchorMovieId}
                onChange={(e) => setAnchorMovieId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {movies.map((m) => (
                  <option key={m.id} value={m.id}>{m.title} ({m.year}) — {m.genres.join(', ')}</option>
                ))}
              </select>
            </label>
          )}

          {key === 'b24-2314' && (
            <label className="text-xs space-y-1 block">
              <span className="font-medium text-slate-700 dark:text-slate-300">Festival / Academy Record</span>
              <select
                value={awardFilter}
                onChange={(e) => setAwardFilter(e.target.value as typeof awardFilter)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                <option value="all">All Verified Awards</option>
                <option value="academy">Academy Awards (AMPAS)</option>
                <option value="cannes">Festival de Cannes</option>
                <option value="bafta">BAFTA Awards</option>
                <option value="berlin">Berlin International Film Festival</option>
              </select>
            </label>
          )}

          {(key === 'b24-2315' || key === 'b24-2301') && (
            <>
              <label className="text-xs space-y-1 block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Min Runtime ({minRuntime} min)</span>
                <input
                  type="range"
                  min={45}
                  max={210}
                  value={minRuntime}
                  onChange={(e) => setMinRuntime(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </label>
              <label className="text-xs space-y-1 block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Max Runtime ({maxRuntime} min)</span>
                <input
                  type="range"
                  min={60}
                  max={240}
                  value={maxRuntime}
                  onChange={(e) => setMaxRuntime(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </label>
            </>
          )}

          {(key === 'b24-2317' || key === 'b24-2320' || key === 'b24-2301') && (
            <label className="text-xs space-y-1 block sm:col-span-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">Plot, Theme, or Keyword Search</span>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" aria-hidden="true" />
                <input
                  type="search"
                  value={plotQuery}
                  onChange={(e) => setPlotQuery(e.target.value)}
                  placeholder="e.g., justice, architecture, linguistics, climbing, spirit world..."
                  className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
            </label>
          )}
        </div>
      </section>

      {/* Zero-API-Key Live Wikipedia Context Lookup (#2316) */}
      {key === 'b24-2316' && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Globe className="w-4 h-4 text-blue-600" aria-hidden="true" />
              Optional Online Film Reception &amp; Wikipedia Lookup (Zero API Key)
            </div>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {isOnline ? 'Internet required for lookup · Online' : 'Internet required · Offline'}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Commercial critic aggregator APIs (IMDb, Rotten Tomatoes, Metacritic) require paid or user-configured API keys and are excluded under EVERYTHING&apos;s zero-API-key architecture. Offline mode shows documented festival and Academy honors below; when online, query public Wikipedia film summaries without an API key.
          </p>
          <form onSubmit={handleWikiFilmFetch} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={wikiTitle}
              onChange={(e) => setWikiTitle(e.target.value)}
              placeholder="Film Wikipedia title (e.g. Parasite (2019 film))..."
              className="sm:col-span-2 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
            <button
              type="submit"
              disabled={wikiLoading || !isOnline}
              className="h-10 px-4 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium hover:opacity-90 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
            >
              {!isOnline && <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />}
              {wikiLoading ? 'Querying Wikipedia...' : isOnline ? 'Fetch Public Summary' : 'Offline Mode'}
            </button>
          </form>
          {wikiError && (
            <div className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg p-2.5">
              {wikiError}
            </div>
          )}
          {wikiResult && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-sm text-slate-900 dark:text-white">
                  {wikiResult.title}
                </div>
                <a
                  href={wikiResult.canonicalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                >
                  Open Wikipedia Entry
                </a>
              </div>
              <div className="text-slate-500 dark:text-slate-400">{wikiResult.description}</div>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{wikiResult.extract}</p>
            </div>
          )}
        </section>
      )}

      {/* Results List */}
      {results.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center space-y-2">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">No movies matched your selected filters.</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Broaden your year/runtime range or import your own CSV/JSON movie catalogue in Dashboard #2350.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {results.map(({item: m, score, reasons}) => (
            <RecommendationCard
              key={m.id}
              itemKey={m.id}
              mediaType="movie"
              title={m.title}
              subtitle={`Directed by ${m.directors.join(', ')}${m.cast.length ? ` · Cast: ${m.cast.slice(0, 3).join(', ')}` : ''}`}
              metaParts={[
                String(m.year),
                m.country,
                m.language,
                `${m.runtimeMin} min`,
                m.ageRating,
                key === 'b24-2311' ? `${score}% trait similarity` : m.genres.join(', '),
              ]}
              synopsis={m.synopsis}
              reasons={reasons}
              awards={m.awards}
              awardSource={m.awardSource}
              sourceLabel={m.catalogueSource}
              savedItems={savedItems}
              onToggleList={(lt) => void toggleSaved(m.id, 'movie', m.title, m.directors.join(', '), m.year, lt)}
              onRate={(r) => void setUserRatingForItem(m.id, 'movie', m.title, m.directors.join(', '), m.year, r)}
            />
          ))}
        </div>
      )}
    </div>
  );
};

const TvWorkbench: React.FC<ToolComponentProps> = ({tool}) => {
  const key = tool.componentKey;
  const {tvShows} = useMergedCatalogues();
  const {items: savedItems, toggleSaved, setUserRatingForItem} = useSavedEntertainmentLists();

  const genres = useMemo(() => ['All', ...Array.from(new Set(tvShows.flatMap((t) => t.genres))).sort()], [tvShows]);
  const languages = useMemo(() => ['All', ...Array.from(new Set(tvShows.map((t) => t.language))).sort()], [tvShows]);
  const moods = useMemo(() => ['All', ...Array.from(new Set(tvShows.flatMap((t) => t.moods))).sort()], [tvShows]);

  const [genre, setGenre] = useState('All');
  const [mood, setMood] = useState('All');
  const [language, setLanguage] = useState('All');
  const [minYear, setMinYear] = useState(1960);
  const [maxYear, setMaxYear] = useState(2026);
  const [minEp, setMinEp] = useState(1);
  const [maxEp, setMaxEp] = useState(200);
  const [anchorTvId, setAnchorTvId] = useState(tvShows[0]?.id || 'tv-chernobyl');

  // Optional zero-key live TVmaze online search
  const [liveQuery, setLiveQuery] = useState('');
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState('');
  const [liveResults, setLiveResults] = useState<LiveTvMazeShow[]>([]);

  const results = useMemo(() => {
    if (key === 'b24-2326') {
      const anchor = tvShows.find((t) => t.id === anchorTvId) || tvShows[0];
      return anchor ? findSimilarTvShows(anchor, tvShows) : [];
    }
    return filterAndExplainTv(tvShows, {
      genre: key === 'b24-2321' || key === 'b24-2322' ? genre : undefined,
      mood: key === 'b24-2321' ? mood : undefined,
      language: key === 'b24-2321' || key === 'b24-2327' ? language : undefined,
      minYear: key === 'b24-2328' || key === 'b24-2321' ? minYear : undefined,
      maxYear: key === 'b24-2328' || key === 'b24-2321' ? maxYear : undefined,
      minEpisodes: key === 'b24-2325' ? minEp : undefined,
      maxEpisodes: key === 'b24-2325' ? maxEp : undefined,
      miniSeriesOnly: key === 'b24-2323',
      completedOnly: key === 'b24-2324',
      documentaryOnly: key === 'b24-2329',
      familyOnly: key === 'b24-2330',
    });
  }, [key, tvShows, genre, mood, language, minYear, maxYear, minEp, maxEp, anchorTvId]);

  const isOnline = useOnlineStatus();

  const handleTvMazeSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveQuery.trim()) return;
    if (!isOnline) {
      setLiveError('You are currently offline. Internet access is required for live TVmaze lookups.');
      return;
    }
    setLiveError('');
    setLiveLoading(true);
    try {
      const rows = await searchTvMazeLive(liveQuery);
      setLiveResults(rows);
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Unable to reach TVmaze API.');
    } finally {
      setLiveLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <SuiteNotice
        tone="blue"
        text="Offline recommendations query our verified broadcast reference catalogue. When connected to the internet, use the optional live TVmaze catalogue search below (no API key required)."
      />

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">{tool.name}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{tool.description}</p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
            {results.length} matches
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {(key === 'b24-2321' || key === 'b24-2322') && (
            <label className="text-xs space-y-1 block">
              <span className="font-medium text-slate-700 dark:text-slate-300">Genre</span>
              <select
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {genres.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </label>
          )}

          {key === 'b24-2321' && (
            <label className="text-xs space-y-1 block">
              <span className="font-medium text-slate-700 dark:text-slate-300">Mood</span>
              <select
                value={mood}
                onChange={(e) => setMood(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {moods.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
          )}

          {(key === 'b24-2321' || key === 'b24-2327') && (
            <label className="text-xs space-y-1 block">
              <span className="font-medium text-slate-700 dark:text-slate-300">Language</span>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {languages.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </label>
          )}

          {(key === 'b24-2328' || key === 'b24-2321') && (
            <>
              <label className="text-xs space-y-1 block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Premiere From ({minYear})</span>
                <input
                  type="number"
                  min={1950}
                  max={2026}
                  value={minYear}
                  onChange={(e) => setMinYear(Number(e.target.value) || 1960)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
                />
              </label>
              <label className="text-xs space-y-1 block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Premiere To ({maxYear})</span>
                <input
                  type="number"
                  min={1950}
                  max={2026}
                  value={maxYear}
                  onChange={(e) => setMaxYear(Number(e.target.value) || 2026)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
                />
              </label>
            </>
          )}

          {key === 'b24-2325' && (
            <>
              <label className="text-xs space-y-1 block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Min Episodes ({minEp})</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={minEp}
                  onChange={(e) => setMinEp(Number(e.target.value) || 1)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
                />
              </label>
              <label className="text-xs space-y-1 block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Max Episodes ({maxEp})</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={maxEp}
                  onChange={(e) => setMaxEp(Number(e.target.value) || 200)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
                />
              </label>
            </>
          )}

          {key === 'b24-2326' && (
            <label className="text-xs space-y-1 block sm:col-span-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">Select Reference Series to Match</span>
              <select
                value={anchorTvId}
                onChange={(e) => setAnchorTvId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {tvShows.map((t) => (
                  <option key={t.id} value={t.id}>{t.title} ({t.startYear}) — {t.genres.join(', ')}</option>
                ))}
              </select>
            </label>
          )}
        </div>
      </section>

      {/* Live TVmaze Public Search */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span>Optional online TVmaze public catalogue lookup (zero API key required)</span>
          <span>{isOnline ? 'Internet required · Online' : 'Internet required · Offline'}</span>
        </div>
        <form onSubmit={handleTvMazeSearch} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="search"
            value={liveQuery}
            onChange={(e) => setLiveQuery(e.target.value)}
            placeholder="Optional online search via TVmaze public API (no key required)..."
            className="flex-1 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <button
            type="submit"
            disabled={liveLoading || !isOnline}
            className="h-10 px-4 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
          >
            {isOnline ? <Globe className="w-3.5 h-3.5" aria-hidden="true" /> : <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />}
            {liveLoading ? 'Searching TVmaze...' : isOnline ? 'Search Live TVmaze' : 'Offline Mode'}
          </button>
        </form>
        {liveError && (
          <div className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg p-2.5">
            Online lookup unavailable ({liveError}). Showing verified local TV catalogue below.
          </div>
        )}
        {liveResults.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            {liveResults.map((show) => (
              <RecommendationCard
                key={`tvmaze-${show.id}`}
                itemKey={`tvmaze-${show.id}`}
                mediaType="tv"
                title={show.name}
                subtitle={`TVmaze Live Match · Status: ${show.status}`}
                metaParts={[
                  show.premiered ? show.premiered.slice(0, 4) : 'Year N/A',
                  show.language,
                  show.genres.length ? show.genres.join(', ') : 'Uncategorised',
                  show.ratingAverage !== null ? `TVmaze avg: ${show.ratingAverage}/10` : 'No TVmaze score',
                ]}
                synopsis={show.summaryText}
                reasons={[`Live TVmaze API query: "${liveQuery}"`]}
                sourceLabel="TVmaze Public API (Live)"
                savedItems={savedItems}
                onToggleList={(lt) =>
                  void toggleSaved(
                    `tvmaze-${show.id}`,
                    'tv',
                    show.name,
                    'TVmaze Entry',
                    Number((show.premiered || '2000').slice(0, 4)) || 2000,
                    lt
                  )
                }
                onRate={(r) =>
                  void setUserRatingForItem(
                    `tvmaze-${show.id}`,
                    'tv',
                    show.name,
                    'TVmaze Entry',
                    Number((show.premiered || '2000').slice(0, 4)) || 2000,
                    r
                  )
                }
              />
            ))}
          </div>
        )}
      </section>

      {results.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-600 dark:text-slate-300">
          No TV series in the local catalogue match those constraints.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {results.map(({item: tv, score, reasons}) => (
            <RecommendationCard
              key={tv.id}
              itemKey={tv.id}
              mediaType="tv"
              title={tv.title}
              subtitle={`Created by ${tv.creators.join(', ')}`}
              metaParts={[
                `${tv.startYear}${tv.endYear && tv.endYear !== tv.startYear ? `–${tv.endYear}` : tv.status === 'Ongoing' ? '–Present' : ''}`,
                tv.status,
                tv.language,
                `${tv.seasons} season${tv.seasons === 1 ? '' : 's'} / ${tv.episodes} eps`,
                tv.ageRating,
                key === 'b24-2326' ? `${score}% trait similarity` : tv.genres.join(', '),
              ]}
              synopsis={tv.synopsis}
              reasons={reasons}
              awards={tv.awards}
              awardSource="Verified Broadcast Archive"
              sourceLabel={tv.catalogueSource}
              savedItems={savedItems}
              onToggleList={(lt) => void toggleSaved(tv.id, 'tv', tv.title, tv.creators.join(', '), tv.startYear, lt)}
              onRate={(r) => void setUserRatingForItem(tv.id, 'tv', tv.title, tv.creators.join(', '), tv.startYear, r)}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export function renderBatch24EntPartA(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  if (MOVIE_PART_KEYS.has(k)) return <MovieWorkbench {...props} />;
  if (TV_PART_KEYS.has(k)) return <TvWorkbench {...props} />;
  return null;
}
