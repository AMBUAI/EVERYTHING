import React, {useEffect, useMemo, useState} from 'react';
import {
  BookOpen,
  Calendar,
  Compass,
  FolderPlus,
  GitCompare,
  Globe,
  HelpCircle,
  Home,
  Layers,
  Link2,
  MapPin,
  Search,
  Shuffle,
  Star,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import {useOnlineStatus} from '../../hooks/useOnlineStatus';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {
  getAllAvailableCountries,
  getIndianStatesFromCatalog,
  HISTORICAL_ERAS,
  LEGEND_BY_ID,
  LEGEND_CATEGORIES,
  VERIFIED_LEGENDS_CATALOG,
} from './batch27LegendsData';
import {
  buildLegendComparison,
  filterTimelineLegends,
  findContemporaries,
  generateLegendsQuiz,
  getEffectiveCategories,
  getLegendOfTheDay,
  getSearchSuggestions,
  legendsStorage,
  pickRandomLegend,
  searchLegends,
  type GeneratedQuizQuestion,
  type QuizMode,
} from './batch27LegendsEngine';
import {LegendPortraitFrame, LegendProfilePage} from './batch27LegendsProfile';
import type {
  HistoricalEra,
  LegendProfile,
  LegendsSchemaExtensions,
  LegendsUserState,
} from './batch27LegendsTypes';

type LegendsTab =
  | 'home'
  | 'explore'
  | 'categories'
  | 'countries'
  | 'timeline'
  | 'compare'
  | 'connections'
  | 'quizzes'
  | 'collections';

const NAV_TABS: Array<{id: LegendsTab; label: string; Icon: React.ComponentType<{className?: string}>}> = [
  {id: 'home', label: 'Discovery', Icon: Home},
  {id: 'explore', label: 'Search & Filter', Icon: Search},
  {id: 'categories', label: 'Categories', Icon: Layers},
  {id: 'countries', label: 'Countries', Icon: Globe},
  {id: 'timeline', label: 'Timeline', Icon: Calendar},
  {id: 'compare', label: 'Compare', Icon: GitCompare},
  {id: 'connections', label: 'Connections', Icon: Link2},
  {id: 'quizzes', label: 'Quizzes', Icon: HelpCircle},
  {id: 'collections', label: 'Collections', Icon: Star},
];

const QUIZ_MODES: Array<{id: QuizMode; label: string}> = [
  {id: 'identification', label: 'Personality Identification'},
  {id: 'clues', label: 'Guess from Clues'},
  {id: 'achievements', label: 'Guess from Achievements'},
  {id: 'profession', label: 'Guess from Profession'},
  {id: 'historical', label: 'Historical Legends'},
  {id: 'sports', label: 'Sports Legends'},
  {id: 'cinema', label: 'Cinema Legends'},
  {id: 'science', label: 'Science Legends'},
  {id: 'country', label: 'Country-Based Quiz'},
  {id: 'mixed', label: 'Mixed Categories'},
];

const PAGE_SIZE = 12;

interface CardProps {
  profile: LegendProfile;
  isFavorite: boolean;
  onOpen: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  subtitleExtra?: string;
}

const LegendSummaryCard: React.FC<CardProps> = ({
  profile,
  isFavorite,
  onOpen,
  onToggleFavorite,
  subtitleExtra,
}) => {
  const cat = LEGEND_CATEGORIES.find((c) => c.id === profile.mainCategoryId);
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3">
      <div className="flex items-start gap-3">
        <LegendPortraitFrame profile={profile} compact />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => onOpen(profile.id)}
              className="text-left text-sm font-semibold text-slate-900 dark:text-white hover:text-blue-700 dark:hover:text-blue-400 truncate"
            >
              {profile.popularName}
            </button>
            <button
              type="button"
              onClick={() => onToggleFavorite(profile.id)}
              aria-label={isFavorite ? `Remove ${profile.popularName} from favourites` : `Save ${profile.popularName} to favourites`}
              className="p-1 text-slate-400 hover:text-amber-500 shrink-0"
            >
              <Star className={`w-4 h-4 ${isFavorite ? 'fill-amber-400 text-amber-500' : ''}`} />
            </button>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 truncate">{profile.profession}</p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {profile.countryOfOrigin}
            {profile.indianState ? ` (${profile.indianState})` : ''}
            <span aria-hidden="true"> · </span>
            {cat?.name || profile.era}
          </p>
          {subtitleExtra && (
            <p className="mt-1 text-[11px] text-blue-700 dark:text-blue-400 truncate">
              {subtitleExtra}
            </p>
          )}
        </div>
      </div>

      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
        {profile.historicalSignificance}
      </p>

      <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800 text-[11px]">
        <span className="text-slate-500 dark:text-slate-400 tabular-nums">
          {profile.birthYear !== undefined
            ? profile.birthYear < 0
              ? `${Math.abs(profile.birthYear)} BCE`
              : `${profile.birthYear}`
            : profile.era}
          {profile.isLiving
            ? ' – Living'
            : profile.deathYear !== undefined
              ? profile.deathYear < 0
                ? ` – ${Math.abs(profile.deathYear)} BCE`
                : ` – ${profile.deathYear}`
              : ''}
        </span>
        <button
          type="button"
          onClick={() => onOpen(profile.id)}
          className="font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
        >
          Read Profile
        </button>
      </div>
    </div>
  );
};

export const LegendsWorkspace: React.FC<ToolComponentProps> = () => {
  const isOnline = useOnlineStatus();
  const [activeTab, setActiveTab] = useState<LegendsTab>('home');
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);

  // Persisted IndexedDB user state
  const [userState, setUserState] = useState<LegendsUserState | null>(null);
  const [schemaExt, setSchemaExt] = useState<LegendsSchemaExtensions | null>(null);
  const [loadingState, setLoadingState] = useState(true);

  // Universal Search & Explorer filters
  const [query, setQuery] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [subcategoryFilter, setSubcategoryFilter] = useState<string>('all');
  const [countryFilter, setCountryFilter] = useState<string>('all');
  const [indianStateFilter, setIndianStateFilter] = useState<string>('all');
  const [eraFilter, setEraFilter] = useState<HistoricalEra | 'all'>('all');
  const [livingFilter, setLivingFilter] = useState<'all' | 'living' | 'deceased'>('all');
  const [professionFilter, setProfessionFilter] = useState<string>('all');
  const [page, setPage] = useState(1);

  // Random Legend state
  const [randomLegend, setRandomLegend] = useState<LegendProfile | null>(() =>
    pickRandomLegend(VERIFIED_LEGENDS_CATALOG)
  );
  const [randomCat, setRandomCat] = useState<string>('all');
  const [randomCountry, setRandomCountry] = useState<string>('all');

  // Timeline state
  const [tlEra, setTlEra] = useState<HistoricalEra | 'all'>('all');
  const [tlBornYear, setTlBornYear] = useState<string>('');
  const [tlLivedYear, setTlLivedYear] = useState<string>('');
  const [tlEventQuery, setTlEventQuery] = useState<string>('');
  const [tlContemporaryAnchorId, setTlContemporaryAnchorId] = useState<string>('ashoka-maurya');

  // Compare state
  const [compareIds, setCompareIds] = useState<string[]>(['sachin-tendulkar', 'virat-kohli']);

  // Connections filter
  const [connectionFilter, setConnectionFilter] = useState<string>('all');

  // Quiz state
  const [quizMode, setQuizMode] = useState<QuizMode>('identification');
  const [quizDifficulty, setQuizDifficulty] = useState<'easy' | 'medium' | 'hard'>('easy');
  const [quizQuestions, setQuizQuestions] = useState<GeneratedQuizQuestion[]>([]);
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizSelections, setQuizSelections] = useState<Record<number, number>>({});
  const [quizFinished, setQuizFinished] = useState(false);

  // Collections UI state
  const [newColName, setNewColName] = useState('');
  const [newColDesc, setNewColDesc] = useState('');
  const [savedSearchQuery, setSavedSearchQuery] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([legendsStorage.loadUserState(), legendsStorage.loadSchemaExtensions()])
      .then(([st, ext]) => {
        if (!active) return;
        setUserState(st);
        setSchemaExt(ext);
        setLoadingState(false);
      })
      .catch(() => {
        if (!active) return;
        setLoadingState(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const categories = useMemo(() => getEffectiveCategories(schemaExt), [schemaExt]);
  const allCountries = useMemo(() => getAllAvailableCountries(VERIFIED_LEGENDS_CATALOG), []);
  const indianStates = useMemo(() => getIndianStatesFromCatalog(VERIFIED_LEGENDS_CATALOG), []);
  const allProfessions = useMemo(() => {
    const s = new Set<string>();
    for (const p of VERIFIED_LEGENDS_CATALOG) {
      p.professions.forEach((pr) => s.add(pr));
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, []);

  const legendOfTheDay = useMemo(() => getLegendOfTheDay(VERIFIED_LEGENDS_CATALOG), []);

  const updateAndPersistUserState = (updater: (prev: LegendsUserState) => LegendsUserState) => {
    setUserState((prev) => {
      const base: LegendsUserState = prev || {
        id: 'legends-user-state',
        favorites: [],
        collections: [],
        recentlyViewed: [],
        searchCounts: {},
        quizHistory: [],
      };
      const next = updater(base);
      void legendsStorage.saveUserState(next);
      return next;
    });
  };

  const openProfile = (id: string, recordSearchHit = false) => {
    setSelectedProfileId(id);
    setShowSuggestions(false);
    updateAndPersistUserState((prev) => {
      const nextRecent = [
        {id, viewedAt: new Date().toISOString()},
        ...prev.recentlyViewed.filter((item) => item.id !== id),
      ].slice(0, 16);
      const nextCounts = {...prev.searchCounts};
      if (recordSearchHit) {
        nextCounts[id] = (nextCounts[id] || 0) + 1;
      }
      return {
        ...prev,
        recentlyViewed: nextRecent,
        searchCounts: nextCounts,
      };
    });
  };

  const toggleFavorite = (id: string) => {
    updateAndPersistUserState((prev) => {
      const exists = prev.favorites.includes(id);
      return {
        ...prev,
        favorites: exists ? prev.favorites.filter((f) => f !== id) : [id, ...prev.favorites],
      };
    });
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const toggleCollectionMember = (collectionId: string, legendId: string) => {
    updateAndPersistUserState((prev) => ({
      ...prev,
      collections: prev.collections.map((col) => {
        if (col.id !== collectionId) return col;
        const has = col.legendIds.includes(legendId);
        return {
          ...col,
          legendIds: has
            ? col.legendIds.filter((x) => x !== legendId)
            : [...col.legendIds, legendId],
          updatedAt: new Date().toISOString(),
        };
      }),
    }));
  };

  const handleCreateCollection = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newColName.trim();
    if (!trimmed) return;
    const now = new Date().toISOString();
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const colId = `col-${Date.now()}-${arr[0].toString(36)}`;
    updateAndPersistUserState((prev) => ({
      ...prev,
      collections: [
        ...prev.collections,
        {
          id: colId,
          name: trimmed,
          description: newColDesc.trim() || 'Custom curated collection',
          legendIds: [],
          createdAt: now,
          updatedAt: now,
        },
      ],
    }));
    setNewColName('');
    setNewColDesc('');
  };

  const handleDeleteCollection = (colId: string) => {
    updateAndPersistUserState((prev) => ({
      ...prev,
      collections: prev.collections.filter((c) => c.id !== colId),
    }));
  };

  const suggestions = useMemo(
    () => (query.trim() ? getSearchSuggestions(VERIFIED_LEGENDS_CATALOG, query) : []),
    [query]
  );

  const searchHits = useMemo(
    () =>
      searchLegends(
        VERIFIED_LEGENDS_CATALOG,
        {
          query,
          categoryId: categoryFilter,
          subcategoryId: subcategoryFilter,
          country: countryFilter,
          indianState: indianStateFilter,
          era: eraFilter,
          livingStatus: livingFilter,
          profession: professionFilter,
        },
        categories
      ),
    [
      query,
      categoryFilter,
      subcategoryFilter,
      countryFilter,
      indianStateFilter,
      eraFilter,
      livingFilter,
      professionFilter,
      categories,
    ]
  );

  const totalPages = Math.max(1, Math.ceil(searchHits.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedHits = useMemo(
    () => searchHits.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [searchHits, safePage]
  );

  const clearAllSearchFilters = () => {
    setQuery('');
    setCategoryFilter('all');
    setSubcategoryFilter('all');
    setCountryFilter('all');
    setIndianStateFilter('all');
    setEraFilter('all');
    setLivingFilter('all');
    setProfessionFilter('all');
    setPage(1);
  };

  const handleGenerateRandom = () => {
    const pick = pickRandomLegend(VERIFIED_LEGENDS_CATALOG, {
      categoryId: randomCat,
      country: randomCountry,
      excludeId: randomLegend?.id,
    });
    setRandomLegend(pick);
  };

  const startQuiz = (selectedMode: QuizMode = quizMode, diff = quizDifficulty) => {
    const qs = generateLegendsQuiz(selectedMode, diff, 6, VERIFIED_LEGENDS_CATALOG);
    setQuizMode(selectedMode);
    setQuizDifficulty(diff);
    setQuizQuestions(qs);
    setQuizIndex(0);
    setQuizSelections({});
    setQuizFinished(false);
  };

  const submitQuizAnswer = (optionIdx: number) => {
    if (quizSelections[quizIndex] !== undefined) return;
    const nextSelections = {...quizSelections, [quizIndex]: optionIdx};
    setQuizSelections(nextSelections);
  };

  const finishQuiz = () => {
    let score = 0;
    quizQuestions.forEach((q, idx) => {
      if (quizSelections[idx] === q.correctIndex) score++;
    });
    setQuizFinished(true);
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    updateAndPersistUserState((prev) => ({
      ...prev,
      quizHistory: [
        {
          id: `quiz-${Date.now()}-${arr[0].toString(36)}`,
          mode: QUIZ_MODES.find((m) => m.id === quizMode)?.label || quizMode,
          difficulty: quizDifficulty,
          score,
          total: quizQuestions.length,
          playedAt: new Date().toISOString(),
        },
        ...prev.quizHistory,
      ].slice(0, 20),
    }));
  };

  // Derived homepage shelves from real verified records
  const featuredLegends = useMemo(
    () => VERIFIED_LEGENDS_CATALOG.filter((p) => p.featured).slice(0, 6),
    []
  );
  const historicalShelf = useMemo(
    () => VERIFIED_LEGENDS_CATALOG.filter((p) => p.mainCategoryId === 'cat-a').slice(0, 4),
    []
  );
  const sportsShelf = useMemo(
    () => VERIFIED_LEGENDS_CATALOG.filter((p) => p.mainCategoryId === 'cat-c').slice(0, 4),
    []
  );
  const cinemaShelf = useMemo(
    () => VERIFIED_LEGENDS_CATALOG.filter((p) => p.mainCategoryId === 'cat-b').slice(0, 4),
    []
  );
  const scienceShelf = useMemo(
    () => VERIFIED_LEGENDS_CATALOG.filter((p) => p.mainCategoryId === 'cat-d').slice(0, 4),
    []
  );
  const indianShelf = useMemo(
    () => VERIFIED_LEGENDS_CATALOG.filter((p) => p.countryOfOrigin === 'India').slice(0, 4),
    []
  );
  const internationalShelf = useMemo(
    () => VERIFIED_LEGENDS_CATALOG.filter((p) => p.countryOfOrigin !== 'India').slice(0, 4),
    []
  );
  const recentlyAddedShelf = useMemo(
    () => [...VERIFIED_LEGENDS_CATALOG].sort((a, b) => b.addedOrder - a.addedOrder).slice(0, 4),
    []
  );

  // Real local most-searched list (zero fake counts!)
  const realMostSearched = useMemo(() => {
    if (!userState?.searchCounts) return [];
    return Object.entries(userState.searchCounts)
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([id, count]) => ({profile: LEGEND_BY_ID.get(id), count}))
      .filter((x): x is {profile: LegendProfile; count: number} => Boolean(x.profile));
  }, [userState?.searchCounts]);

  const favProfiles = useMemo(
    () =>
      (userState?.favorites || [])
        .map((id) => LEGEND_BY_ID.get(id))
        .filter((p): p is LegendProfile => Boolean(p)),
    [userState?.favorites]
  );

  const recentProfiles = useMemo(
    () =>
      (userState?.recentlyViewed || [])
        .map((r) => LEGEND_BY_ID.get(r.id))
        .filter((p): p is LegendProfile => Boolean(p))
        .slice(0, 4),
    [userState?.recentlyViewed]
  );

  const activeCategoryObj = useMemo(
    () => categories.find((c) => c.id === categoryFilter),
    [categories, categoryFilter]
  );

  const selectedProfile = selectedProfileId ? LEGEND_BY_ID.get(selectedProfileId) : undefined;
  const favoritesSet = useMemo(() => new Set(userState?.favorites || []), [userState?.favorites]);

  const timelineResults = useMemo(
    () =>
      filterTimelineLegends(VERIFIED_LEGENDS_CATALOG, {
        era: tlEra,
        bornInYear: tlBornYear.trim() ? Number(tlBornYear) : null,
        livedInYear: tlLivedYear.trim() ? Number(tlLivedYear) : null,
        eventQuery: tlEventQuery,
      }),
    [tlEra, tlBornYear, tlLivedYear, tlEventQuery]
  );

  const contemporariesList = useMemo(() => {
    const anchor = LEGEND_BY_ID.get(tlContemporaryAnchorId);
    return anchor ? findContemporaries(anchor, VERIFIED_LEGENDS_CATALOG) : [];
  }, [tlContemporaryAnchorId]);

  const comparisonMatrix = useMemo(() => {
    const selected = compareIds
      .map((id) => LEGEND_BY_ID.get(id))
      .filter((p): p is LegendProfile => Boolean(p));
    return buildLegendComparison(selected);
  }, [compareIds]);

  const allConnections = useMemo(() => {
    const rows: Array<{
      source: LegendProfile;
      targetName: string;
      targetId?: string;
      type: string;
      context: string;
      sourceTitle?: string;
      sourceUrl?: string;
    }> = [];
    for (const p of VERIFIED_LEGENDS_CATALOG) {
      for (const conn of p.connections) {
        if (connectionFilter === 'all' || conn.type === connectionFilter) {
          rows.push({
            source: p,
            targetName: conn.targetName,
            targetId: conn.targetId,
            type: conn.type,
            context: conn.context,
            sourceTitle: conn.sourceTitle,
            sourceUrl: conn.sourceUrl,
          });
        }
      }
    }
    return rows;
  }, [connectionFilter]);

  if (loadingState) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-xs text-slate-500">
        Loading LEGENDS encyclopedic records and saved collections...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Unified LEGENDS Workspace Header & Search Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs tracking-wide uppercase text-slate-500 dark:text-slate-400">
              Tool 2551 · Universal Encyclopedia
            </p>
            <h2 className="text-xl sm:text-2xl font-serif font-semibold text-slate-900 dark:text-white tracking-tight">
              LEGENDS
            </h2>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="tabular-nums">{VERIFIED_LEGENDS_CATALOG.length} verified records</span>
            <span aria-hidden="true">·</span>
            <span>Categories A–H</span>
            {!isOnline && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium">
                  <WifiOff className="w-3.5 h-3.5" />
                  <span>Offline Archive Active</span>
                </span>
              </>
            )}
          </div>
        </div>

        {/* Universal Typo-Tolerant Search Bar */}
        <div className="relative">
          <div className="flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={query}
              onFocus={() => setShowSuggestions(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setShowSuggestions(true);
                setPage(1);
                if (activeTab === 'home' && e.target.value.trim().length >= 2) {
                  setActiveTab('explore');
                  setSelectedProfileId(null);
                }
              }}
              placeholder="Search name, alias, profession, category, country, era, work, film, award, or team (typo-tolerant)..."
              aria-label="Search LEGENDS encyclopedia"
              className="w-full min-h-[42px] bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={clearAllSearchFilters}
                aria-label="Clear search"
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {showSuggestions && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 mt-1.5 z-30 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg divide-y divide-slate-100 dark:divide-slate-800">
              {suggestions.map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    if (s.kind === 'personality' && s.targetId) {
                      openProfile(s.targetId, true);
                    } else {
                      setQuery(s.label);
                      setActiveTab('explore');
                      setSelectedProfileId(null);
                      setShowSuggestions(false);
                    }
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  <span className="truncate pr-2">{s.label}</span>
                  <span className="text-[11px] text-slate-400 capitalize shrink-0">{s.kind}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Single-line Horizontal Segmented Navigation */}
        <nav
          aria-label="LEGENDS sections"
          className="flex items-center gap-1 overflow-x-auto pb-1 -mb-1"
        >
          {NAV_TABS.map(({id, label, Icon}) => {
            const active = activeTab === id && !selectedProfile;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSelectedProfileId(null);
                  setActiveTab(id);
                }}
                className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* PROFILE DETAIL VIEW OVERRIDE */}
      {selectedProfile ? (
        <LegendProfilePage
          profile={selectedProfile}
          isFavorite={favoritesSet.has(selectedProfile.id)}
          inCompare={compareIds.includes(selectedProfile.id)}
          collections={userState?.collections || []}
          onBack={() => setSelectedProfileId(null)}
          onToggleFavorite={toggleFavorite}
          onToggleCompare={toggleCompare}
          onToggleCollectionMember={toggleCollectionMember}
          onSelectProfile={(id) => openProfile(id)}
        />
      ) : (
        <>
          {/* =============================================================== */}
          {/* VIEW 1: DISCOVERY HOMEPAGE (All 14 Required Sections)           */}
          {/* =============================================================== */}
          {activeTab === 'home' && (
            <div className="space-y-8">
              {/* Top Feature Split: Legend of the Day + Random Legend */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                {/* Legend of the Day */}
                <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>Legend of the Day</span>
                      <span className="tabular-nums">{new Date().toISOString().slice(0, 10)}</span>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-4 items-start">
                      <div className="w-24 shrink-0">
                        <LegendPortraitFrame profile={legendOfTheDay} />
                      </div>
                      <div className="space-y-1.5 min-w-0">
                        <h3 className="text-xl font-serif font-semibold text-slate-900 dark:text-white">
                          {legendOfTheDay.popularName}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {categories.find((c) => c.id === legendOfTheDay.mainCategoryId)?.name} ·{' '}
                          {legendOfTheDay.countryOfOrigin} · {legendOfTheDay.profession}
                        </p>
                        <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                          {legendOfTheDay.historicalSignificance}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Deterministic daily selection across verified records
                    </span>
                    <button
                      type="button"
                      onClick={() => openProfile(legendOfTheDay.id)}
                      className="min-h-[38px] px-4 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium whitespace-nowrap hover:opacity-90"
                    >
                      Read Full Biography
                    </button>
                  </div>
                </section>

                {/* Random Legend Explorer */}
                <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                        <Shuffle className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        <span>Random Legend</span>
                      </h3>
                      <button
                        type="button"
                        onClick={handleGenerateRandom}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        Draw Another
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={randomCat}
                        onChange={(e) => setRandomCat(e.target.value)}
                        aria-label="Random legend category filter"
                        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-800 dark:text-slate-200"
                      >
                        <option value="all">All Categories</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.code}. {c.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={randomCountry}
                        onChange={(e) => setRandomCountry(e.target.value)}
                        aria-label="Random legend country filter"
                        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-800 dark:text-slate-200"
                      >
                        <option value="all">All Countries</option>
                        {allCountries.map((co) => (
                          <option key={co} value={co}>
                            {co}
                          </option>
                        ))}
                      </select>
                    </div>

                    {randomLegend ? (
                      <div className="rounded-lg border border-slate-100 dark:border-slate-800 p-3 space-y-1.5">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {randomLegend.popularName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {randomLegend.profession} · {randomLegend.countryOfOrigin}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3">
                          {randomLegend.historicalSignificance}
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        No verified profiles match both selected random filters yet. Click Draw Another after widening filters.
                      </p>
                    )}
                  </div>

                  {randomLegend && (
                    <button
                      type="button"
                      onClick={() => openProfile(randomLegend.id)}
                      className="w-full min-h-[38px] px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Open Complete Profile
                    </button>
                  )}
                </section>
              </div>

              {/* Continue Exploring & Your Favourites & Local Most Searched */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Continue Exploring
                  </h3>
                  {recentProfiles.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Open any personality profile to build your local reading history.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {recentProfiles.map((p) => (
                        <li key={p.id}>
                          <button
                            type="button"
                            onClick={() => openProfile(p.id)}
                            className="w-full text-left text-xs text-blue-700 dark:text-blue-400 hover:underline truncate"
                          >
                            {p.popularName} — {p.profession}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Your Favourites
                  </h3>
                  {favProfiles.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Star any legend to access their profile quickly offline.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {favProfiles.slice(0, 4).map((p) => (
                        <li key={p.id}>
                          <button
                            type="button"
                            onClick={() => openProfile(p.id)}
                            className="w-full text-left text-xs text-blue-700 dark:text-blue-400 hover:underline truncate"
                          >
                            {p.popularName} · {p.countryOfOrigin}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Most Searched Personalities
                  </h3>
                  {realMostSearched.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No local search activity recorded yet. Real counts appear here as you open profiles from search (no simulated metrics).
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {realMostSearched.map(({profile: p, count}) => (
                        <li key={p.id} className="flex items-center justify-between gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => openProfile(p.id)}
                            className="text-left text-blue-700 dark:text-blue-400 hover:underline truncate"
                          >
                            {p.popularName}
                          </button>
                          <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                            {count}× opened
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              {/* Featured Legends */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-serif font-semibold text-slate-900 dark:text-white">
                    Featured Legends
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('explore')}
                    className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    Browse All ({VERIFIED_LEGENDS_CATALOG.length})
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {featuredLegends.map((p) => (
                    <LegendSummaryCard
                      key={p.id}
                      profile={p}
                      isFavorite={favoritesSet.has(p.id)}
                      onOpen={(id) => openProfile(id)}
                      onToggleFavorite={toggleFavorite}
                    />
                  ))}
                </div>
              </section>

              {/* Explore All Categories (A–H) */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-serif font-semibold text-slate-900 dark:text-white">
                    Explore All Categories (A–H)
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('categories')}
                    className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    Full Category Tree
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {categories.map((cat) => {
                    const count = VERIFIED_LEGENDS_CATALOG.filter(
                      (p) => p.mainCategoryId === cat.id
                    ).length;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setCategoryFilter(cat.id);
                          setSubcategoryFilter('all');
                          setPage(1);
                          setActiveTab('explore');
                        }}
                        className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-slate-400 dark:hover:border-slate-600 transition-colors space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                          <span>Category {cat.code}</span>
                          <span className="tabular-nums">{count} entries</span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {cat.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                          {cat.subcategories.length} subcategories
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Domain & Regional Curated Shelves */}
              {[
                {title: 'Historical Legends', items: historicalShelf, cat: 'cat-a', country: 'all'},
                {title: 'Sports Legends', items: sportsShelf, cat: 'cat-c', country: 'all'},
                {title: 'Cinema Legends', items: cinemaShelf, cat: 'cat-b', country: 'all'},
                {title: 'Science & Space Legends', items: scienceShelf, cat: 'cat-d', country: 'all'},
                {title: 'Indian Legends', items: indianShelf, cat: 'all', country: 'India'},
                {title: 'International Legends', items: internationalShelf, cat: 'all', country: 'all'},
                {title: 'Recently Added', items: recentlyAddedShelf, cat: 'all', country: 'all'},
              ].map((shelf) => (
                <section key={shelf.title} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-serif font-semibold text-slate-900 dark:text-white">
                      {shelf.title}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        clearAllSearchFilters();
                        setCategoryFilter(shelf.cat);
                        setCountryFilter(shelf.country);
                        setActiveTab('explore');
                      }}
                      className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                    >
                      View Section
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {shelf.items.map((p) => (
                      <LegendSummaryCard
                        key={p.id}
                        profile={p}
                        isFavorite={favoritesSet.has(p.id)}
                        onOpen={(id) => openProfile(id)}
                        onToggleFavorite={toggleFavorite}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}

          {/* =============================================================== */}
          {/* VIEW 2: UNIVERSAL SEARCH & COMBINED FILTERS                     */}
          {/* =============================================================== */}
          {activeTab === 'explore' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Combined Discovery Filters
                  </h3>
                  <button
                    type="button"
                    onClick={clearAllSearchFilters}
                    className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    Reset All Filters
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                  <select
                    value={categoryFilter}
                    onChange={(e) => {
                      setCategoryFilter(e.target.value);
                      setSubcategoryFilter('all');
                      setPage(1);
                    }}
                    aria-label="Filter by category"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-slate-800 dark:text-slate-200"
                  >
                    <option value="all">All Categories (A–H)</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code}. {c.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={subcategoryFilter}
                    onChange={(e) => {
                      setSubcategoryFilter(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Filter by subcategory"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-slate-800 dark:text-slate-200"
                  >
                    <option value="all">All Subcategories</option>
                    {(activeCategoryObj
                      ? activeCategoryObj.subcategories
                      : categories.flatMap((c) => c.subcategories)
                    ).map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={countryFilter}
                    onChange={(e) => {
                      setCountryFilter(e.target.value);
                      if (e.target.value !== 'India') setIndianStateFilter('all');
                      setPage(1);
                    }}
                    aria-label="Filter by country"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-slate-800 dark:text-slate-200"
                  >
                    <option value="all">All Countries</option>
                    {allCountries.map((co) => (
                      <option key={co} value={co}>
                        {co}
                      </option>
                    ))}
                  </select>

                  <select
                    value={eraFilter}
                    onChange={(e) => {
                      setEraFilter(e.target.value as HistoricalEra | 'all');
                      setPage(1);
                    }}
                    aria-label="Filter by historical period"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-slate-800 dark:text-slate-200"
                  >
                    <option value="all">All Historical Periods</option>
                    {HISTORICAL_ERAS.map((eItem) => (
                      <option key={eItem.id} value={eItem.id}>
                        {eItem.id} ({eItem.spanLabel})
                      </option>
                    ))}
                  </select>

                  <select
                    value={livingFilter}
                    onChange={(e) => {
                      setLivingFilter(e.target.value as 'all' | 'living' | 'deceased');
                      setPage(1);
                    }}
                    aria-label="Filter by living status"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-slate-800 dark:text-slate-200"
                  >
                    <option value="all">Living &amp; Historical</option>
                    <option value="living">Living Personalities Only</option>
                    <option value="deceased">Historical / Deceased Only</option>
                  </select>

                  <select
                    value={professionFilter}
                    onChange={(e) => {
                      setProfessionFilter(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Filter by profession"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-slate-800 dark:text-slate-200"
                  >
                    <option value="all">All Professions</option>
                    {allProfessions.map((pr) => (
                      <option key={pr} value={pr}>
                        {pr}
                      </option>
                    ))}
                  </select>

                  {(countryFilter === 'India' || countryFilter === 'all') && (
                    <select
                      value={indianStateFilter}
                      onChange={(e) => {
                        setIndianStateFilter(e.target.value);
                        if (e.target.value !== 'all') setCountryFilter('India');
                        setPage(1);
                      }}
                      aria-label="Filter by Indian state or region"
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-slate-800 dark:text-slate-200"
                    >
                      <option value="all">All Indian States / Regions</option>
                      {indianStates.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1">
                  <span className="tabular-nums">
                    Showing {searchHits.length} matching verified profile{searchHits.length === 1 ? '' : 's'}
                  </span>
                  {totalPages > 1 && (
                    <span className="tabular-nums">
                      Page {safePage} of {totalPages}
                    </span>
                  )}
                </div>
              </div>

              {searchHits.length === 0 ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    No matching verified personalities found
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Try adjusting combined filters or searching by alternate spelling, country, award, or profession.
                  </p>
                  <button
                    type="button"
                    onClick={clearAllSearchFilters}
                    className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium"
                  >
                    Clear Search &amp; Filters
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {paginatedHits.map((hit) => (
                      <LegendSummaryCard
                        key={hit.profile.id}
                        profile={hit.profile}
                        isFavorite={favoritesSet.has(hit.profile.id)}
                        onOpen={(id) => openProfile(id, Boolean(query.trim()))}
                        onToggleFavorite={toggleFavorite}
                        subtitleExtra={
                          hit.matchedFields.length > 0
                            ? `Matched: ${hit.matchedFields.slice(0, 2).join(', ')}`
                            : undefined
                        }
                      />
                    ))}
                  </div>

                  {totalPages > 1 && (
                    <div className="flex items-center justify-center gap-2 pt-2">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs disabled:opacity-40"
                      >
                        Previous
                      </button>
                      <span className="text-xs text-slate-500 tabular-nums">
                        Page {safePage} / {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* VIEW 3: CATEGORIES A–H TAXONOMY EXPLORER                        */}
          {/* =============================================================== */}
          {activeTab === 'categories' && (
            <div className="space-y-4">
              {categories.map((cat) => {
                const members = VERIFIED_LEGENDS_CATALOG.filter(
                  (p) => p.mainCategoryId === cat.id
                );
                return (
                  <section
                    key={cat.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                      <div>
                        <h3 className="text-base font-serif font-semibold text-slate-900 dark:text-white">
                          {cat.code}. {cat.name}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                          {cat.description}
                        </p>
                      </div>
                      <span className="text-xs text-slate-500 tabular-nums">
                        {members.length} verified records
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                      {cat.subcategories.map((sub) => {
                        const subCount = VERIFIED_LEGENDS_CATALOG.filter((p) =>
                          p.subcategoryIds.includes(sub.id)
                        ).length;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => {
                              clearAllSearchFilters();
                              setCategoryFilter(cat.id);
                              setSubcategoryFilter(sub.id);
                              setActiveTab('explore');
                            }}
                            className="text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="text-slate-800 dark:text-slate-200 truncate">
                              {sub.name}
                            </span>
                            <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                              {subCount}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          )}

          {/* =============================================================== */}
          {/* VIEW 4: COUNTRY & INDIAN STATE-WISE EXPLORER                    */}
          {/* =============================================================== */}
          {activeTab === 'countries' && (
            <div className="space-y-6">
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div>
                  <h3 className="text-base font-serif font-semibold text-slate-900 dark:text-white">
                    Global Country &amp; Territory Explorer
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Expandable coverage derived dynamically from verified catalogue records alongside major world regions.
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
                  {allCountries.map((country) => {
                    const count = VERIFIED_LEGENDS_CATALOG.filter(
                      (p) => p.countryOfOrigin === country
                    ).length;
                    return (
                      <button
                        key={country}
                        type="button"
                        onClick={() => {
                          clearAllSearchFilters();
                          setCountryFilter(country);
                          setActiveTab('explore');
                        }}
                        className="text-left p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 space-y-1"
                      >
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {country}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {count} {count === 1 ? 'record' : 'records'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <h3 className="text-base font-serif font-semibold text-slate-900 dark:text-white">
                    India: State-Wise &amp; Regional Explorer
                  </h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {indianStates.map((st) => {
                    const count = VERIFIED_LEGENDS_CATALOG.filter(
                      (p) => p.countryOfOrigin === 'India' && p.indianState === st
                    ).length;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          clearAllSearchFilters();
                          setCountryFilter('India');
                          setIndianStateFilter(st);
                          setActiveTab('explore');
                        }}
                        className="text-left p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 space-y-1"
                      >
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {st}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {count} Indian {count === 1 ? 'personality' : 'personalities'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* =============================================================== */}
          {/* VIEW 5: INTERACTIVE HISTORICAL TIMELINE & CONTEMPORARIES        */}
          {/* =============================================================== */}
          {activeTab === 'timeline' && (
            <div className="space-y-6">
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <h3 className="text-base font-serif font-semibold text-slate-900 dark:text-white">
                  Historical Timeline Filters
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <select
                    value={tlEra}
                    onChange={(e) => setTlEra(e.target.value as HistoricalEra | 'all')}
                    aria-label="Timeline period filter"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-800 dark:text-slate-200"
                  >
                    <option value="all">All Periods</option>
                    {HISTORICAL_ERAS.map((er) => (
                      <option key={er.id} value={er.id}>
                        {er.id} ({er.spanLabel})
                      </option>
                    ))}
                  </select>

                  <input
                    type="number"
                    value={tlBornYear}
                    onChange={(e) => setTlBornYear(e.target.value)}
                    placeholder="Born in exact year (e.g. 1809)"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-800 dark:text-slate-200"
                  />

                  <input
                    type="number"
                    value={tlLivedYear}
                    onChange={(e) => setTlLivedYear(e.target.value)}
                    placeholder="Alive during year (e.g. 1930)"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-800 dark:text-slate-200"
                  />

                  <input
                    type="text"
                    value={tlEventQuery}
                    onChange={(e) => setTlEventQuery(e.target.value)}
                    placeholder="Historical event (e.g. World War II, Salt March)"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-800 dark:text-slate-200"
                  />
                </div>

                <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                  {timelineResults.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500">
                      No timeline records matched your year or event filter.
                    </p>
                  ) : (
                    timelineResults.slice(0, 24).map((p) => (
                      <div
                        key={p.id}
                        className="p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => openProfile(p.id)}
                            className="text-xs sm:text-sm font-semibold text-blue-700 dark:text-blue-400 hover:underline text-left"
                          >
                            {p.popularName}
                          </button>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {p.birthDate || 'Date undocumented'} —{' '}
                            {p.isLiving ? 'Living' : p.deathDate || 'Date undocumented'} ·{' '}
                            {p.era} · {p.countryOfOrigin}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setTlContemporaryAnchorId(p.id)}
                          className="text-[11px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          Inspect Contemporaries
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </section>

              {/* Contemporaries Explorer with Explicit Non-Meeting Disclaimer */}
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-serif font-semibold text-slate-900 dark:text-white">
                      Contemporaries Overlap Explorer
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Overlapping lifespans do not imply two figures met or interacted unless an explicit source is cited.
                    </p>
                  </div>
                  <select
                    value={tlContemporaryAnchorId}
                    onChange={(e) => setTlContemporaryAnchorId(e.target.value)}
                    aria-label="Select personality for contemporaries overlap"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
                  >
                    {VERIFIED_LEGENDS_CATALOG.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.popularName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {contemporariesList.slice(0, 9).map((c) => (
                    <div
                      key={c.profile.id}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => openProfile(c.profile.id)}
                        className="font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                      >
                        {c.profile.popularName}
                      </button>
                      <p className="text-slate-500 tabular-nums">
                        Overlap: {c.overlapYears}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        {c.documentedConnection
                          ? `Documented relationship — ${c.documentedConnection}`
                          : 'Chronological lifespan overlap only (no source linking direct meeting).'}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* =============================================================== */}
          {/* VIEW 6: COMPARE LEGENDS (PROFESSION-ADAPTED, ZERO FAKE SCORES)  */}
          {/* =============================================================== */}
          {activeTab === 'compare' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-serif font-semibold text-slate-900 dark:text-white">
                      Compare Legends (Up to 4 Personalities)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {comparisonMatrix.notice}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCompareIds([])}
                    className="text-xs text-slate-600 dark:text-slate-300 hover:underline"
                  >
                    Clear Selection
                  </button>
                </div>

                {/* Preset Quick Pairs + Selector */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setCompareIds(['sachin-tendulkar', 'virat-kohli', 'don-bradman'])}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Cricket Legends
                  </button>
                  <button
                    type="button"
                    onClick={() => setCompareIds(['viswanathan-anand', 'magnus-carlsen', 'garry-kasparov'])}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Chess Champions
                  </button>
                  <button
                    type="button"
                    onClick={() => setCompareIds(['satyajit-ray', 'akira-kurosawa', 'charlie-chaplin'])}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Cinema Masters
                  </button>
                  <button
                    type="button"
                    onClick={() => setCompareIds(['albert-einstein', 'marie-curie', 'cv-raman'])}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Scientists
                  </button>
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) toggleCompare(e.target.value);
                    }}
                    aria-label="Add personality to comparison"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-slate-800 dark:text-slate-200"
                  >
                    <option value="">+ Add personality...</option>
                    {VERIFIED_LEGENDS_CATALOG.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.popularName} ({p.profession})
                      </option>
                    ))}
                  </select>
                </div>

                {compareIds.length >= 2 && (
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="p-3 font-semibold text-slate-600 dark:text-slate-300 w-44">
                            Field
                          </th>
                          {compareIds.map((id) => {
                            const p = LEGEND_BY_ID.get(id);
                            if (!p) return null;
                            return (
                              <th key={id} className="p-3 font-semibold text-slate-900 dark:text-white min-w-[180px]">
                                <div className="flex items-center justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => openProfile(p.id)}
                                    className="hover:underline text-left"
                                  >
                                    {p.popularName}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => toggleCompare(p.id)}
                                    aria-label={`Remove ${p.popularName}`}
                                    className="text-slate-400 hover:text-rose-600"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {comparisonMatrix.rows.map((row) => (
                          <tr key={row.label}>
                            <td className="p-3 font-medium text-slate-600 dark:text-slate-400 align-top">
                              {row.label}
                            </td>
                            {row.values.map((val, idx) => (
                              <td
                                key={idx}
                                className="p-3 text-slate-800 dark:text-slate-200 align-top leading-relaxed"
                              >
                                {val}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* VIEW 7: RIVALRIES & DOCUMENTED CONNECTIONS                      */}
          {/* =============================================================== */}
          {activeTab === 'connections' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-serif font-semibold text-slate-900 dark:text-white">
                    Documented Rivalries &amp; Historical Connections
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Strictly sourced partnerships, rivalries, family links, and teacher-student lineages.
                  </p>
                </div>
                <select
                  value={connectionFilter}
                  onChange={(e) => setConnectionFilter(e.target.value)}
                  aria-label="Filter connections by type"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
                >
                  <option value="all">All Relationship Types</option>
                  <option value="Historical rivalry">Historical rivalries</option>
                  <option value="Sporting rivalry">Sporting rivalries</option>
                  <option value="Chess rivalry">Chess rivalries</option>
                  <option value="Professional partnership">Professional partnerships</option>
                  <option value="Teacher-student relationship">Teacher-student relationships</option>
                  <option value="Family relationship">Family relationships</option>
                  <option value="Collaborations and shared achievements">Collaborations &amp; shared achievements</option>
                  <option value="Historical connection">Historical connections</option>
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {allConnections.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        <button
                          type="button"
                          onClick={() => openProfile(item.source.id)}
                          className="text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          {item.source.popularName}
                        </button>
                        <span className="mx-1.5 text-slate-400">↔</span>
                        {item.targetId && LEGEND_BY_ID.has(item.targetId) ? (
                          <button
                            type="button"
                            onClick={() => openProfile(item.targetId!)}
                            className="text-blue-700 dark:text-blue-400 hover:underline"
                          >
                            {item.targetName}
                          </button>
                        ) : (
                          <span>{item.targetName}</span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500">{item.type}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.context}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* VIEW 8: QUIZZES & LEARNING                                      */}
          {/* =============================================================== */}
          {activeTab === 'quizzes' && (
            <div className="space-y-5">
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div>
                  <h3 className="text-base font-serif font-semibold text-slate-900 dark:text-white">
                    LEGENDS Quiz Studio
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    All questions, clues, and explanations are dynamically generated strictly from verified catalogue records.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <select
                    value={quizMode}
                    onChange={(e) => setQuizMode(e.target.value as QuizMode)}
                    aria-label="Quiz mode"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  >
                    {QUIZ_MODES.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>

                  <select
                    value={quizDifficulty}
                    onChange={(e) =>
                      setQuizDifficulty(e.target.value as 'easy' | 'medium' | 'hard')
                    }
                    aria-label="Quiz difficulty"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => startQuiz(quizMode, quizDifficulty)}
                    className="min-h-[38px] px-4 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium"
                  >
                    {quizQuestions.length ? 'Restart Quiz' : 'Start Quiz'}
                  </button>
                </div>

                {quizQuestions.length > 0 && !quizFinished && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-4">
                    <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                      <span>
                        Question {quizIndex + 1} of {quizQuestions.length}
                      </span>
                      <span>Difficulty: {quizDifficulty}</span>
                    </div>

                    <p className="text-sm font-medium text-slate-900 dark:text-white leading-relaxed">
                      {quizQuestions[quizIndex].prompt}
                    </p>

                    {quizQuestions[quizIndex].clues && (
                      <ul className="list-disc pl-5 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                        {quizQuestions[quizIndex].clues!.map((c, idx) => (
                          <li key={idx}>{c}</li>
                        ))}
                      </ul>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {quizQuestions[quizIndex].options.map((opt, idx) => {
                        const chosen = quizSelections[quizIndex];
                        const isAnswered = chosen !== undefined;
                        const isCorrect = idx === quizQuestions[quizIndex].correctIndex;
                        const isChosen = idx === chosen;

                        let styleClass =
                          'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800';
                        if (isAnswered) {
                          if (isCorrect) {
                            styleClass =
                              'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200';
                          } else if (isChosen) {
                            styleClass =
                              'border-rose-500 bg-rose-50 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200';
                          }
                        }

                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={isAnswered}
                            onClick={() => submitQuizAnswer(idx)}
                            className={`text-left px-3.5 py-2.5 rounded-lg border text-xs sm:text-sm font-medium transition-colors ${styleClass}`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>

                    {quizSelections[quizIndex] !== undefined && (
                      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 space-y-2 text-xs">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {quizSelections[quizIndex] === quizQuestions[quizIndex].correctIndex
                            ? 'Correct'
                            : `Incorrect — Answer: ${quizQuestions[quizIndex].options[quizQuestions[quizIndex].correctIndex]}`}
                        </p>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          {quizQuestions[quizIndex].explanation}
                        </p>
                        <div className="flex justify-end">
                          {quizIndex + 1 < quizQuestions.length ? (
                            <button
                              type="button"
                              onClick={() => setQuizIndex((i) => i + 1)}
                              className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium"
                            >
                              Next Question
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={finishQuiz}
                              className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium"
                            >
                              View Final Score
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {quizFinished && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3 text-center">
                    <p className="text-lg font-serif font-semibold text-slate-900 dark:text-white tabular-nums">
                      Score:{' '}
                      {
                        quizQuestions.filter((q, idx) => quizSelections[idx] === q.correctIndex)
                          .length
                      }{' '}
                      / {quizQuestions.length}
                    </p>
                    <button
                      type="button"
                      onClick={() => startQuiz(quizMode, quizDifficulty)}
                      className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium"
                    >
                      Try Another Set
                    </button>
                  </div>
                )}
              </section>

              {(userState?.quizHistory.length || 0) > 0 && (
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Recent Quiz Attempts (Saved Locally)
                  </h4>
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                    {userState!.quizHistory.slice(0, 6).map((att) => (
                      <div key={att.id} className="py-2 flex items-center justify-between gap-2">
                        <span className="text-slate-700 dark:text-slate-200">
                          {att.mode} ({att.difficulty})
                        </span>
                        <span className="tabular-nums font-semibold text-slate-900 dark:text-white">
                          {att.score}/{att.total}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* VIEW 9: FAVOURITES, CUSTOM COLLECTIONS & ARCHITECTURE NOTE      */}
          {/* =============================================================== */}
          {activeTab === 'collections' && (
            <div className="space-y-6">
              {/* Create Custom Collection */}
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-serif font-semibold text-slate-900 dark:text-white">
                    Favourites &amp; Custom Collections
                  </h3>
                  <input
                    type="text"
                    value={savedSearchQuery}
                    onChange={(e) => setSavedSearchQuery(e.target.value)}
                    placeholder="Search within saved personalities..."
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs"
                  />
                </div>

                <form onSubmit={handleCreateCollection} className="flex flex-wrap gap-2 text-xs">
                  <input
                    type="text"
                    value={newColName}
                    onChange={(e) => setNewColName(e.target.value)}
                    placeholder="New collection name..."
                    required
                    className="flex-1 min-w-[180px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    type="text"
                    value={newColDesc}
                    onChange={(e) => setNewColDesc(e.target.value)}
                    placeholder="Optional description..."
                    className="flex-1 min-w-[180px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium inline-flex items-center gap-1.5"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>Create Collection</span>
                  </button>
                </form>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Saved Favourites ({favProfiles.length})
                    </h4>
                    {favProfiles.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No personalities starred yet. Open or browse profiles and click the star icon to save them offline.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {favProfiles
                          .filter((p) =>
                            savedSearchQuery.trim()
                              ? p.popularName
                                  .toLowerCase()
                                  .includes(savedSearchQuery.trim().toLowerCase()) ||
                                p.profession
                                  .toLowerCase()
                                  .includes(savedSearchQuery.trim().toLowerCase())
                              : true
                          )
                          .map((p) => (
                            <LegendSummaryCard
                              key={p.id}
                              profile={p}
                              isFavorite={true}
                              onOpen={(id) => openProfile(id)}
                              onToggleFavorite={toggleFavorite}
                            />
                          ))}
                      </div>
                    )}
                  </div>

                  {(userState?.collections || []).map((col) => {
                    const colMembers = col.legendIds
                      .map((id) => LEGEND_BY_ID.get(id))
                      .filter((p): p is LegendProfile => Boolean(p))
                      .filter((p) =>
                        savedSearchQuery.trim()
                          ? p.popularName
                              .toLowerCase()
                              .includes(savedSearchQuery.trim().toLowerCase())
                          : true
                      );
                    return (
                      <div
                        key={col.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h5 className="text-sm font-semibold text-slate-900 dark:text-white">
                              {col.name} ({col.legendIds.length})
                            </h5>
                            <p className="text-xs text-slate-500">{col.description}</p>
                          </div>
                          {col.id !== 'col-reading-list' && (
                            <button
                              type="button"
                              onClick={() => handleDeleteCollection(col.id)}
                              aria-label={`Delete collection ${col.name}`}
                              className="p-1.5 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                        {colMembers.length === 0 ? (
                          <p className="text-xs text-slate-500">
                            No members match or collection is empty. Open any profile and click Collections to add legends.
                          </p>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {colMembers.map((m) => (
                              <div
                                key={m.id}
                                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                              >
                                <button
                                  type="button"
                                  onClick={() => openProfile(m.id)}
                                  className="font-medium text-blue-700 dark:text-blue-400 hover:underline"
                                >
                                  {m.popularName}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleCollectionMember(col.id, m.id)}
                                  aria-label={`Remove ${m.popularName} from ${col.name}`}
                                  className="text-slate-400 hover:text-rose-600"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Editorial Content Governance & Architecture Readiness */}
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex items-center gap-2 text-slate-900 dark:text-white font-semibold">
                  <Compass className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Catalog Integrity &amp; Extensible Data Architecture</span>
                </div>
                <p className="leading-relaxed">
                  {schemaExt?.lastEditedNote ||
                    'Verified records are stored read-only inside the client encyclopedia bundle with IndexedDB support for favourites, collections, quiz history, and offline-cached reference extracts. Because EVERYTHING does not ship a public admin backend authentication layer, public editing of verified profiles is intentionally restricted.'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 pt-1">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>
                    Categories A–H and country lists automatically incorporate new verified entries without structural UI changes.
                  </span>
                </p>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
};
