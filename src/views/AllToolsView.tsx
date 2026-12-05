import React, {useEffect, useMemo, useState} from 'react';
import {Search, X} from 'lucide-react';
import {searchTools, type ToolFilterMode} from '../registry/search';
import {SUITES} from '../registry/suites';
import {useApp} from '../storage/settingsContext';
import {EmptyState} from '../components/ui/EmptyState';
import {ToolCard} from '../components/ui/ToolCard';

interface AllToolsViewProps {
  onOpenTool: (toolId: string) => void;
  initialSuiteId?: string;
}

const FILTER_TABS: Array<{id: ToolFilterMode; label: string}> = [
  {id: 'all', label: 'All'},
  {id: 'offline', label: 'Offline'},
  {id: 'online', label: 'Online'},
  {id: 'device', label: 'Device-Dependent'},
  {id: 'favorites', label: 'Favorites'},
];

const PAGE_SIZE = 36;

export const AllToolsView: React.FC<AllToolsViewProps> = ({onOpenTool, initialSuiteId = 'all'}) => {
  const {favorites} = useApp();
  const [rawQuery, setRawQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [filterMode, setFilterMode] = useState<ToolFilterMode>('all');
  const [suiteId, setSuiteId] = useState(initialSuiteId);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  useEffect(() => {
    setSuiteId(initialSuiteId);
  }, [initialSuiteId]);

  useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedQuery(rawQuery);
      setVisibleLimit(PAGE_SIZE);
    }, 120);
    return () => clearTimeout(id);
  }, [rawQuery]);

  const results = useMemo(
    () => searchTools({query: debouncedQuery, filterMode, suiteId, favorites}),
    [debouncedQuery, filterMode, suiteId, favorites]
  );

  const visibleTools = useMemo(() => results.slice(0, visibleLimit), [results, visibleLimit]);

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            All Tools
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 tabular-nums">
            Showing {visibleTools.length} of {results.length} matching tools across {SUITES.length} suites
          </p>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={rawQuery}
              onChange={(e) => setRawQuery(e.target.value)}
              placeholder="Search by tool name, keyword, synonym, or task..."
              aria-label="Filter all tools"
              className="w-full h-11 pl-10 pr-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {rawQuery && (
              <button
                type="button"
                onClick={() => setRawQuery('')}
                aria-label="Clear filter"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <select
            value={suiteId}
            onChange={(e) => {
              setSuiteId(e.target.value);
              setVisibleLimit(PAGE_SIZE);
            }}
            aria-label="Filter by suite"
            className="h-11 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">All {SUITES.length} Suites</option>
            {SUITES.map((s) => (
              <option key={s.id} value={s.id}>
                {String(s.number).padStart(2, '0')}. {s.name}
              </option>
            ))}
          </select>
        </div>

        {/* Availability Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-fit">
          {FILTER_TABS.map((tab) => {
            const active = filterMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilterMode(tab.id);
                  setVisibleLimit(PAGE_SIZE);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Grid */}
      {results.length === 0 ? (
        <EmptyState
          title="No matching tools"
          description="Try clearing your search query or switching availability filters."
          actionLabel="Reset Filters"
          onAction={() => {
            setRawQuery('');
            setFilterMode('all');
            setSuiteId('all');
          }}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {visibleTools.map((tool) => (
              <ToolCard key={tool.id} tool={tool} onOpen={onOpenTool} />
            ))}
          </div>

          {visibleTools.length < results.length && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
                className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Load more tools ({results.length - visibleTools.length} remaining)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
