import React, {useMemo, useState} from 'react';
import {ArrowRight, CheckCircle2, Search, Wifi, WifiOff, X} from 'lucide-react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {getUiStrings} from '../i18n/uiStrings';
import {searchTools} from '../registry/search';
import {SUITES} from '../registry/suites';
import {ALL_TOOLS, getPopularTools, getToolById, getToolsBySuite} from '../registry/toolsRegistry';
import {useApp} from '../storage/settingsContext';
import {CategoryCard} from '../components/ui/CategoryCard';
import {ToolCard} from '../components/ui/ToolCard';
import type {NavTab} from '../components/layout/Sidebar';

interface HomeViewProps {
  onOpenTool: (toolId: string) => void;
  onSelectSuite: (suiteId: string) => void;
  onNavigate: (tab: NavTab) => void;
}

const QUICK_ACCESS_IDS = [
  'conv-length',
  'math-scientific',
  'text-word-counter',
  'pdf-merger',
  'img-compress-convert',
  'qr-generator',
  'dev-json',
  'sec-password-generator',
];

export const HomeView: React.FC<HomeViewProps> = ({onOpenTool, onSelectSuite, onNavigate}) => {
  const isOnline = useOnlineStatus();
  const {settings, favorites, recentTools} = useApp();
  const ui = useMemo(() => getUiStrings(settings.language), [settings.language]);
  const [query, setQuery] = useState('');

  const searchResults = useMemo(() => {
    if (!query.trim()) return [];
    return searchTools({query, favorites}).slice(0, 12);
  }, [query, favorites]);

  const favoriteTools = useMemo(
    () => favorites.map((id) => getToolById(id)).filter((t): t is NonNullable<typeof t> => !!t),
    [favorites]
  );

  const recentList = useMemo(
    () => recentTools.map((id) => getToolById(id)).filter((t): t is NonNullable<typeof t> => !!t),
    [recentTools]
  );

  const popularList = useMemo(() => getPopularTools(), []);
  const quickAccessList = useMemo(
    () => QUICK_ACCESS_IDS.map((id) => getToolById(id)).filter((t): t is NonNullable<typeof t> => !!t),
    []
  );
  const offlineCount = useMemo(
    () => ALL_TOOLS.filter((t) => t.availability === 'OFFLINE' || t.availability === 'HYBRID').length,
    []
  );

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      {/* Workbench Header & Global Search */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-700 dark:text-slate-300">EVERYTHING</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{SUITES.length} Suites</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{ALL_TOOLS.length} Tools · Zero API Keys</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                {isOnline ? (
                  <>
                    <Wifi className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>{offlineCount} offline-capable</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Offline ({offlineCount} tools ready)</span>
                  </>
                )}
              </span>
            </div>
            <h1 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {ui.home.heroTitle}
            </h1>
            <p className="mt-1.5 text-[11px] font-medium tracking-[0.14em] uppercase text-slate-400 dark:text-slate-500">
              DEVELOPED BY PRAKALP STUDIOS
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('all')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs sm:text-sm font-medium hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              <span>{ui.home.browseAll}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Prominent Global Search Bar */}
        <div className="relative">
          <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={ui.home.searchPlaceholder}
            aria-label="Global tool search"
            className="w-full h-12 pl-12 pr-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Live Search Suggestions */}
        {query.trim() && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>
                {searchResults.length > 0
                  ? `Top matches for "${query}"`
                  : `No tools matched "${query}"`}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('all')}
                className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
              >
                Open full filter view
              </button>
            </div>
            {searchResults.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {searchResults.map((tool) => (
                  <ToolCard key={tool.id} tool={tool} onOpen={onOpenTool} />
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Quick Access */}
      {settings.homeSections.showQuickAccess && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{ui.home.quickAccess}</h2>
            <button
              type="button"
              onClick={() => onNavigate('all')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              {ui.home.viewAllTools}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {quickAccessList.map((tool) => (
              <ToolCard key={tool.id} tool={tool} onOpen={onOpenTool} compact />
            ))}
          </div>
        </section>
      )}

      {/* Favorites */}
      {settings.homeSections.showFavorites && favoriteTools.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{ui.home.favorites}</h2>
            <button
              type="button"
              onClick={() => onNavigate('favorites')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              {ui.home.manage} ({favoriteTools.length})
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {favoriteTools.slice(0, 6).map((tool) => (
              <ToolCard key={tool.id} tool={tool} onOpen={onOpenTool} />
            ))}
          </div>
        </section>
      )}

      {/* Recently Used */}
      {settings.homeSections.showRecent && recentList.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{ui.home.recent}</h2>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              {ui.nav.history}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {recentList.slice(0, 4).map((tool) => (
              <ToolCard key={tool.id} tool={tool} onOpen={onOpenTool} compact />
            ))}
          </div>
        </section>
      )}

      {/* Popular Tools */}
      {settings.homeSections.showPopular && (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">{ui.home.popular}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {popularList.slice(0, 9).map((tool) => (
              <ToolCard key={tool.id} tool={tool} onOpen={onOpenTool} />
            ))}
          </div>
        </section>
      )}

      {/* Category Shortcuts (All 75 Suites) */}
      {settings.homeSections.showCategories && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {ui.home.allSuites}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('categories')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              {ui.home.browseBySuite}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {SUITES.map((suite) => (
              <CategoryCard
                key={suite.id}
                suite={suite}
                toolCount={getToolsBySuite(suite.id).length}
                onSelect={onSelectSuite}
              />
            ))}
          </div>
        </section>
      )}

      {/* Quiet Footer Action Bar */}
      <footer className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span>EVERYTHING · Local-first utility workbench</span>
          <span aria-hidden="true">·</span>
          <span className="text-[11px] font-medium tracking-[0.12em] uppercase text-slate-400 dark:text-slate-500">
            DEVELOPED BY PRAKALP STUDIOS
          </span>
        </div>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => onNavigate('tracker')}
            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{ui.home.tracker}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="hover:text-slate-900 dark:hover:text-white"
          >
            {ui.home.privacyBackup}
          </button>
        </div>
      </footer>
    </div>
  );
};
