import React, {useMemo, useState} from 'react';
import {Download, Globe, Plus, Trash2, WifiOff} from 'lucide-react';
import {useOnlineStatus} from '../../hooks/useOnlineStatus';
import {useApp} from '../../storage/settingsContext';
import {ALL_TOOLS} from '../../registry/toolsRegistry';
import {buildCsv, todayYmd} from '../../utils/batch14Shared';
import {SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {
  filterAndExplainBooks,
  findSimilarBooks,
  parseCustomCatalogueImport,
  searchOpenLibraryLive,
  type CustomCatalogueEntry,
  type LiveOpenLibraryBook,
} from './batch24EntEngines';
import {RecommendationCard, useMergedCatalogues, useSavedEntertainmentLists} from './batch24EntShared';

const BOOK_PART_KEYS = new Set([
  'b24-2331', 'b24-2332', 'b24-2333', 'b24-2334', 'b24-2335',
  'b24-2336', 'b24-2337', 'b24-2338', 'b24-2339', 'b24-2340',
  'b24-2341', 'b24-2342', 'b24-2343', 'b24-2344', 'b24-2345',
  'b24-2346', 'b24-2347', 'b24-2348', 'b24-2349',
]);

const BookWorkbench: React.FC<ToolComponentProps> = ({tool}) => {
  const isOnline = useOnlineStatus();
  const key = tool.componentKey;
  const {books} = useMergedCatalogues();
  const {items: savedItems, toggleSaved, setUserRatingForItem} = useSavedEntertainmentLists();

  const genres = useMemo(() => ['All', ...Array.from(new Set(books.flatMap((b) => b.genres))).sort()], [books]);
  const moods = useMemo(() => ['All', ...Array.from(new Set(books.flatMap((b) => b.moods))).sort()], [books]);
  const languages = useMemo(() => ['All', ...Array.from(new Set(books.map((b) => b.language))).sort()], [books]);
  const authors = useMemo(() => Array.from(new Set(books.map((b) => b.author))).sort(), [books]);
  const readingLevels = useMemo(() => ['All', ...Array.from(new Set(books.map((b) => b.readingLevel)))], [books]);

  const [genre, setGenre] = useState('All');
  const [mood, setMood] = useState('All');
  const [language, setLanguage] = useState('All');
  const [authorQuery, setAuthorQuery] = useState('');
  const [readingLevel, setReadingLevel] = useState('All');
  const [minPages, setMinPages] = useState(40);
  const [maxPages, setMaxPages] = useState(220);
  const [anchorBookId, setAnchorBookId] = useState(books[0]?.id || 'bk-pride-and-prejudice');
  const [keyword, setKeyword] = useState('');

  // Optional zero-key live Open Library search
  const [olQuery, setOlQuery] = useState('');
  const [olLoading, setOlLoading] = useState(false);
  const [olError, setOlError] = useState('');
  const [olResults, setOlResults] = useState<LiveOpenLibraryBook[]>([]);

  const presetGenre = useMemo(() => {
    if (key === 'b24-2338') return 'Mystery & Thriller';
    if (key === 'b24-2339') return 'Science & Technology';
    if (key === 'b24-2340') return 'History';
    if (key === 'b24-2341') return 'Biography & Autobiography';
    if (key === 'b24-2342') return 'Self-Improvement';
    return undefined;
  }, [key]);

  const results = useMemo(() => {
    if (key === 'b24-2346') {
      const anchor = books.find((b) => b.id === anchorBookId) || books[0];
      return anchor ? findSimilarBooks(anchor, books) : [];
    }
    return filterAndExplainBooks(books, {
      category: key === 'b24-2336' ? 'Fiction' : key === 'b24-2337' ? 'Non-Fiction' : 'All',
      genre: presetGenre || (key === 'b24-2331' || key === 'b24-2332' ? genre : undefined),
      mood: key === 'b24-2331' || key === 'b24-2333' ? mood : undefined,
      author: key === 'b24-2334' ? authorQuery : undefined,
      language: key === 'b24-2331' || key === 'b24-2335' ? language : undefined,
      childrenOnly: key === 'b24-2343',
      classicOnly: key === 'b24-2344',
      minPages: key === 'b24-2345' ? minPages : undefined,
      maxPages: key === 'b24-2345' ? maxPages : undefined,
      awardOnly: key === 'b24-2347',
      seriesOnly: key === 'b24-2348',
      readingLevel: key === 'b24-2349' ? readingLevel : undefined,
      query: keyword,
    });
  }, [key, books, presetGenre, genre, mood, authorQuery, language, minPages, maxPages, readingLevel, anchorBookId, keyword]);

  const seriesGroups = useMemo(() => {
    if (key !== 'b24-2348') return [];
    const map = new Map<string, typeof results>();
    for (const r of results) {
      const sName = r.item.seriesName || 'Other Series';
      const arr = map.get(sName) || [];
      arr.push(r);
      map.set(sName, arr);
    }
    return Array.from(map.entries()).map(([seriesName, items]) => ({
      seriesName,
      items: [...items].sort((a, b) => (a.item.seriesOrder || 0) - (b.item.seriesOrder || 0)),
    }));
  }, [key, results]);

  const handleOpenLibrarySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!olQuery.trim()) return;
    if (!isOnline) {
      setOlError('You are currently offline. Internet access is required for Open Library queries.');
      return;
    }
    setOlError('');
    setOlLoading(true);
    try {
      const rows = await searchOpenLibraryLive(olQuery);
      setOlResults(rows);
    } catch (err) {
      setOlError(err instanceof Error ? err.message : 'Unable to reach Open Library API.');
    } finally {
      setOlLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <SuiteNotice
        tone="blue"
        text="Offline book discovery searches our verified literary & public-domain seed catalogue (or your own CSV/JSON import). When connected online, query Open Library live below without an API key."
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
          {(key === 'b24-2331' || key === 'b24-2332') && (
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

          {(key === 'b24-2331' || key === 'b24-2333') && (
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

          {key === 'b24-2334' && (
            <label className="text-xs space-y-1 block sm:col-span-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">Author Name</span>
              <input
                type="text"
                list="b24-author-list"
                value={authorQuery}
                onChange={(e) => setAuthorQuery(e.target.value)}
                placeholder="e.g., Jane Austen, Ursula K. Le Guin, Stephen Hawking..."
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
              <datalist id="b24-author-list">
                {authors.map((a) => <option key={a} value={a} />)}
              </datalist>
            </label>
          )}

          {(key === 'b24-2331' || key === 'b24-2335') && (
            <label className="text-xs space-y-1 block">
              <span className="font-medium text-slate-700 dark:text-slate-300">Original Language</span>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {languages.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </label>
          )}

          {key === 'b24-2345' && (
            <>
              <label className="text-xs space-y-1 block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Min Pages ({minPages})</span>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={minPages}
                  onChange={(e) => setMinPages(Number(e.target.value) || 1)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
                />
              </label>
              <label className="text-xs space-y-1 block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Max Pages ({maxPages})</span>
                <input
                  type="number"
                  min={20}
                  max={1200}
                  value={maxPages}
                  onChange={(e) => setMaxPages(Number(e.target.value) || 220)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
                />
              </label>
            </>
          )}

          {key === 'b24-2346' && (
            <label className="text-xs space-y-1 block sm:col-span-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">Select Reference Book</span>
              <select
                value={anchorBookId}
                onChange={(e) => setAnchorBookId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {books.map((b) => (
                  <option key={b.id} value={b.id}>{b.title} — {b.author}</option>
                ))}
              </select>
            </label>
          )}

          {key === 'b24-2349' && (
            <label className="text-xs space-y-1 block sm:col-span-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">Reading Level Classification</span>
              <select
                value={readingLevel}
                onChange={(e) => setReadingLevel(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {readingLevels.map((rl) => <option key={rl} value={rl}>{rl}</option>)}
              </select>
            </label>
          )}

          {key !== 'b24-2346' && (
            <label className="text-xs space-y-1 block">
              <span className="font-medium text-slate-700 dark:text-slate-300">Topic / Subject Filter</span>
              <input
                type="search"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Filter local results..."
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </label>
          )}
        </div>
      </section>

      {/* Optional Open Library API Live Search */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span>Optional online Open Library lookup (zero API key required)</span>
          <span>{isOnline ? 'Internet required · Online' : 'Internet required · Offline'}</span>
        </div>
        <form onSubmit={handleOpenLibrarySearch} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="search"
            value={olQuery}
            onChange={(e) => setOlQuery(e.target.value)}
            placeholder="Optional online book search via Open Library API (no key required)..."
            className="flex-1 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <button
            type="submit"
            disabled={olLoading || !isOnline}
            className="h-10 px-4 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
          >
            {isOnline ? <Globe className="w-3.5 h-3.5" aria-hidden="true" /> : <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />}
            {olLoading ? 'Searching Open Library...' : isOnline ? 'Search Open Library' : 'Offline Mode'}
          </button>
        </form>
        {olError && (
          <div className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg p-2.5">
            Online lookup unavailable ({olError}). Local verified catalogue remains active below.
          </div>
        )}
        {olResults.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            {olResults.map((b) => (
              <RecommendationCard
                key={b.key || b.title}
                itemKey={`ol-${b.key || b.title}`}
                mediaType="book"
                title={b.title}
                subtitle={`Author: ${b.author}`}
                metaParts={[
                  b.firstPublishYear ? String(b.firstPublishYear) : 'Year N/A',
                  b.medianPages ? `~${b.medianPages} pages` : 'Page count N/A',
                  b.languages.length ? b.languages.join(', ') : 'Language N/A',
                ]}
                synopsis={b.subjects.length ? `Subjects: ${b.subjects.join(', ')}` : 'Open Library catalogue record.'}
                reasons={[`Live Open Library search match for "${olQuery}"`]}
                sourceLabel="Open Library Search API (Live)"
                savedItems={savedItems}
                onToggleList={(lt) =>
                  void toggleSaved(`ol-${b.key || b.title}`, 'book', b.title, b.author, b.firstPublishYear || 2000, lt)
                }
                onRate={(r) =>
                  void setUserRatingForItem(`ol-${b.key || b.title}`, 'book', b.title, b.author, b.firstPublishYear || 2000, r)
                }
              />
            ))}
          </div>
        )}
      </section>

      {key === 'b24-2348' && seriesGroups.length > 0 ? (
        <div className="space-y-4">
          {seriesGroups.map((grp) => (
            <section
              key={grp.seriesName}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
            >
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Series: {grp.seriesName} ({grp.items.length} entries in local catalogue)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {grp.items.map(({item: bk, reasons}) => (
                  <RecommendationCard
                    key={bk.id}
                    itemKey={bk.id}
                    mediaType="book"
                    title={`#${bk.seriesOrder ?? '?'} · ${bk.title}`}
                    subtitle={`By ${bk.author}`}
                    metaParts={[String(bk.year), `${bk.pages} pp`, bk.readingLevel, bk.ageSuitability]}
                    synopsis={bk.synopsis}
                    reasons={reasons}
                    awards={bk.awards}
                    awardSource={bk.awardSource}
                    sourceLabel={bk.catalogueSource}
                    savedItems={savedItems}
                    onToggleList={(lt) => void toggleSaved(bk.id, 'book', bk.title, bk.author, bk.year, lt)}
                    onRate={(r) => void setUserRatingForItem(bk.id, 'book', bk.title, bk.author, bk.year, r)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : results.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-600 dark:text-slate-300">
          No books matched your selected filters. Try widening page limits or importing your custom reading CSV/JSON in Dashboard #2350.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {results.map(({item: bk, score, reasons}) => (
            <RecommendationCard
              key={bk.id}
              itemKey={bk.id}
              mediaType="book"
              title={bk.title}
              subtitle={`By ${bk.author}${bk.publicDomain ? ' · Public Domain' : ''}`}
              metaParts={[
                String(bk.year),
                bk.category,
                bk.language,
                `${bk.pages} pages`,
                bk.readingLevel,
                key === 'b24-2346' ? `${score}% trait similarity` : bk.genres.join(', '),
              ]}
              synopsis={bk.synopsis}
              reasons={reasons}
              awards={bk.awards}
              awardSource={bk.awardSource}
              sourceLabel={bk.catalogueSource}
              savedItems={savedItems}
              onToggleList={(lt) => void toggleSaved(bk.id, 'book', bk.title, bk.author, bk.year, lt)}
              onRate={(r) => void setUserRatingForItem(bk.id, 'book', bk.title, bk.author, bk.year, r)}
            />
          ))}
        </div>
      )}
    </div>
  );
};

const EntertainmentDashboard: React.FC<ToolComponentProps> = ({onOpenTool}) => {
  const {showToast} = useApp();
  const {movies, tvShows, books, customCount} = useMergedCatalogues();
  const {items: savedItems, removeItem} = useSavedEntertainmentLists();
  const {items: customItems, saveItem: saveCustom, removeItem: removeCustom} = useLocalKindStore<CustomCatalogueEntry>(
    'toolState',
    'ent_custom_item'
  );

  const [importText, setImportText] = useState(
    'The Iron Giant,movie,Brad Bird,1999,English,United States,Animation|Sci-Fi|Family,Heartwarming|Thought-Provoking,86,PG,A boy befriends a giant alien robot in 1957 Maine.'
  );
  const [importType, setImportType] = useState<'movie' | 'tv' | 'book'>('movie');
  const [importError, setImportError] = useState('');

  const watchlist = useMemo(() => savedItems.filter((i) => i.listType === 'watchlist'), [savedItems]);
  const readingList = useMemo(() => savedItems.filter((i) => i.listType === 'reading_list'), [savedItems]);
  const favourites = useMemo(() => savedItems.filter((i) => i.listType === 'favourite'), [savedItems]);
  const rated = useMemo(() => savedItems.filter((i) => i.userRating > 0), [savedItems]);

  const suiteTools = useMemo(
    () =>
      ALL_TOOLS.filter((t) => t.suiteId === 'suite-92' && t.componentKey !== 'b24-2350').sort(
        (a, b) => Number(a.batchNumber || 0) - Number(b.batchNumber || 0)
      ),
    []
  );

  const handleImport = async () => {
    setImportError('');
    const parsed = parseCustomCatalogueImport(importText, importType);
    if (parsed.error) {
      setImportError(parsed.error);
      return;
    }
    for (const entry of parsed.entries) {
      await saveCustom(entry);
    }
    showToast(`Imported ${parsed.entries.length} custom catalogue item(s) to IndexedDB.`);
  };

  const handleExportCsv = () => {
    const csv = buildCsv(
      ['Title', 'MediaType', 'ListType', 'Creator', 'Year', 'UserRating', 'UpdatedAt'],
      savedItems.map((i) => [i.title, i.mediaType, i.listType, i.creator, i.year, i.userRating || '', i.updatedAt])
    );
    downloadText(csv, `reading-watching-lists-${todayYmd()}.csv`, 'text/csv;charset=utf-8');
    showToast('Exported Watchlist & Reading List CSV.');
  };

  const handleExportPdf = async () => {
    const blob = await generateStructuredPdf(
      'Personalised Reading & Watching Lists',
      `Exported ${todayYmd()} · ${savedItems.length} saved entries`,
      [
        {
          heading: 'Summary',
          lines: [
            `Watchlist items: ${watchlist.length}`,
            `Reading List items: ${readingList.length}`,
            `Favourites: ${favourites.length}`,
            `Custom imported catalogue items: ${customCount}`,
          ],
        },
        {
          heading: 'Saved Entries',
          lines: savedItems.length
            ? savedItems.map(
                (i) =>
                  `${i.title} (${i.mediaType.toUpperCase()}, ${i.year}) — ${i.creator} · [${i.listType}]${
                    i.userRating ? ` · Rating ${i.userRating}/5` : ''
                  }`
              )
            : ['No saved items yet.'],
        },
      ],
      'Offline local personal library — Suite 92'
    );
    downloadBlob(new Blob([blob as BlobPart], {type: 'application/pdf'}), `entertainment-lists-${todayYmd()}.pdf`);
    showToast('Generated Reading & Watching PDF.');
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <SuiteNotice
        tone="blue"
        text="Your personal Watchlist, Reading List, Favourites, personal 1–5 star ratings, and imported CSV/JSON catalogues are stored locally in IndexedDB and remain accessible offline."
      />

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          {label: 'Local Catalogue', value: movies.length + tvShows.length + books.length},
          {label: 'Watchlist', value: watchlist.length},
          {label: 'Reading List', value: readingList.length},
          {label: 'Favourites', value: favourites.length},
          {label: 'Personal Ratings', value: rated.length},
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">{m.value}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{m.label}</div>
          </div>
        ))}
      </div>

      {/* Saved Lists & Export */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Saved Watchlist, Reading List & Favourites</h2>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" /> Export CSV
            </button>
            <button
              type="button"
              onClick={() => void handleExportPdf()}
              className="h-9 px-3 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium inline-flex items-center gap-1.5 hover:opacity-90"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" /> Export PDF
            </button>
          </div>
        </div>

        {savedItems.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
            No saved movies, TV shows, or books yet. Open any finder (#2301–#2349) and click Watchlist, Reading List, or Favourite.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3 font-semibold">Title</th>
                  <th className="py-2 pr-3 font-semibold">Type</th>
                  <th className="py-2 pr-3 font-semibold">List</th>
                  <th className="py-2 pr-3 font-semibold">Year</th>
                  <th className="py-2 pr-3 font-semibold">Your Rating</th>
                  <th className="py-2 font-semibold">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {savedItems.map((it) => (
                  <tr key={it.id}>
                    <td className="py-2 pr-3 font-medium text-slate-900 dark:text-white">{it.title}</td>
                    <td className="py-2 pr-3 uppercase text-[11px] text-slate-500">{it.mediaType}</td>
                    <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">{it.listType.replace('_', ' ')}</td>
                    <td className="py-2 pr-3 font-mono tabular-nums">{it.year}</td>
                    <td className="py-2 pr-3 font-mono tabular-nums">{it.userRating ? `${it.userRating}/5` : '—'}</td>
                    <td className="py-2">
                      <button
                        type="button"
                        onClick={() => void removeItem(it.id)}
                        className="text-rose-600 hover:underline inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Custom CSV / JSON Catalogue Importer */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Import Your Own Local Catalogue (CSV or JSON)</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              CSV columns: Title, type(movie/tv/book), Creator, Year, Language, Country, Genres(|), Moods(|), Length, AgeRating, Synopsis
            </p>
          </div>
          <select
            value={importType}
            onChange={(e) => setImportType(e.target.value as 'movie' | 'tv' | 'book')}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          >
            <option value="movie">Default: Movie</option>
            <option value="tv">Default: TV Series</option>
            <option value="book">Default: Book</option>
          </select>
        </div>
        <textarea
          rows={3}
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
        />
        {importError && <p className="text-xs text-rose-600">{importError}</p>}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => void handleImport()}
            className="h-9 px-4 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium inline-flex items-center gap-1.5 hover:opacity-90"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add to Local Catalogue
          </button>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {customItems.length} custom entries saved
          </span>
        </div>
        {customItems.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            {customItems.map((c) => (
              <div key={c.id} className="flex items-center justify-between text-xs py-1">
                <span className="text-slate-700 dark:text-slate-300">
                  {c.title} ({c.year}) · {c.mediaType} · {c.creator}
                </span>
                <button
                  type="button"
                  onClick={() => void removeCustom(c.id)}
                  className="text-rose-600 hover:underline"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Quick Launch All Suite 92 Tools */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">All Suite 92 Finders & Explorers (#2301–#2349)</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {suiteTools.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onOpenTool?.(t.id)}
              className="text-left p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <div className="text-[11px] font-mono text-slate-500">#{t.batchNumber} · {t.subcategory}</div>
              <div className="text-xs font-medium text-slate-900 dark:text-white truncate">{t.name}</div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};

export function renderBatch24EntPartB(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  if (BOOK_PART_KEYS.has(k)) return <BookWorkbench {...props} />;
  if (k === 'b24-2350') return <EntertainmentDashboard {...props} />;
  return null;
}
