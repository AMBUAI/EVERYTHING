import React, {useMemo, useState} from 'react';
import {ArrowLeft, Search, X} from 'lucide-react';
import {SUITES} from '../registry/suites';
import {getSuiteById, getToolsBySuite} from '../registry/toolsRegistry';
import {CategoryCard} from '../components/ui/CategoryCard';
import {SuiteIcon} from '../components/ui/SuiteIcon';
import {ToolCard} from '../components/ui/ToolCard';

interface CategoriesViewProps {
  selectedSuiteId: string | null;
  onSelectSuite: (suiteId: string | null) => void;
  onOpenTool: (toolId: string) => void;
}

export const CategoriesView: React.FC<CategoriesViewProps> = ({
  selectedSuiteId,
  onSelectSuite,
  onOpenTool,
}) => {
  const [subcatFilter, setSubcatFilter] = useState<string>('all');
  const [suiteQuery, setSuiteQuery] = useState('');

  const activeSuite = selectedSuiteId ? getSuiteById(selectedSuiteId) : null;
  const suiteTools = useMemo(
    () => (selectedSuiteId ? getToolsBySuite(selectedSuiteId) : []),
    [selectedSuiteId]
  );

  const visibleTools = useMemo(() => {
    if (subcatFilter === 'all') return suiteTools;
    return suiteTools.filter((t) => t.subcategory === subcatFilter);
  }, [suiteTools, subcatFilter]);

  const filteredSuites = useMemo(() => {
    const q = suiteQuery.trim().toLowerCase();
    if (!q) return SUITES;
    return SUITES.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.shortName.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        String(s.number).padStart(2, '0').includes(q) ||
        s.subcategories.some((sub) => sub.toLowerCase().includes(q))
    );
  }, [suiteQuery]);

  if (activeSuite) {
    return (
      <div className="max-w-6xl mx-auto space-y-5">
        <div className="border-b border-slate-200 dark:border-slate-800 pb-4 space-y-3">
          <button
            type="button"
            onClick={() => {
              setSubcatFilter('all');
              onSelectSuite(null);
            }}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 -ml-2 rounded-lg text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>All {SUITES.length} Suites</span>
          </button>

          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
              <SuiteIcon name={activeSuite.iconName} className="w-6 h-6" />
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Suite {String(activeSuite.number).padStart(2, '0')} · {suiteTools.length} tools
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                {activeSuite.name}
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {activeSuite.description}
              </p>
            </div>
          </div>

          {/* Subcategory filter tabs */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => setSubcatFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                subcatFilter === 'all'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All ({suiteTools.length})
            </button>
            {activeSuite.subcategories.map((sub) => {
              const count = suiteTools.filter((t) => t.subcategory === sub).length;
              if (!count) return null;
              return (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setSubcatFilter(sub)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    subcatFilter === sub
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {sub} ({count})
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {visibleTools.map((tool) => (
            <ToolCard key={tool.id} tool={tool} onOpen={onOpenTool} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Categories &amp; Suites
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Browse all {SUITES.length} specialized tool suites and their subcategories.
          </p>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={suiteQuery}
            onChange={(e) => setSuiteQuery(e.target.value)}
            placeholder="Filter suites by name, #, or topic..."
            aria-label="Filter suites"
            className="w-full h-10 pl-9 pr-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          {suiteQuery && (
            <button
              type="button"
              onClick={() => setSuiteQuery('')}
              aria-label="Clear suite filter"
              className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {filteredSuites.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          No suites match &ldquo;{suiteQuery}&rdquo;.{' '}
          <button
            type="button"
            onClick={() => setSuiteQuery('')}
            className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
          >
            Reset filter
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredSuites.map((suite) => (
            <CategoryCard
              key={suite.id}
              suite={suite}
              toolCount={getToolsBySuite(suite.id).length}
              onSelect={(id) => {
                setSubcatFilter('all');
                onSelectSuite(id);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
};
