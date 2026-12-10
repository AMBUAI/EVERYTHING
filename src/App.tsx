import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {X} from 'lucide-react';
import {MobileBottomNav, MobileHeader} from './components/layout/MobileNav';
import {Sidebar, type NavTab} from './components/layout/Sidebar';
import {CvdSvgFilters} from './components/ui/CvdSvgFilters';
import {ErrorBoundary} from './components/ui/ErrorBoundary';
import {ReadingRuler} from './components/ui/ReadingRuler';
import {ToastContainer} from './components/ui/ToastContainer';
import {getUiStrings} from './i18n/uiStrings';
import {getToolById} from './registry/toolsRegistry';
import {AppProvider, useApp} from './storage/settingsContext';
import {SettingsWorkspace} from './suites/suite30-settings';
import {ToolRouter} from './suites/ToolRouter';
import {AllToolsView} from './views/AllToolsView';
import {CategoriesView} from './views/CategoriesView';
import {FavoritesView} from './views/FavoritesView';
import {HistoryView} from './views/HistoryView';
import {HomeView} from './views/HomeView';
import {TrackerView} from './views/TrackerView';

const VALID_TABS: NavTab[] = ['home', 'all', 'categories', 'favorites', 'history', 'tracker', 'settings'];

function parseHashState(): {tab: NavTab; suiteId: string | null; toolId: string | null} {
  if (typeof window === 'undefined') return {tab: 'home', suiteId: null, toolId: null};
  const raw = window.location.hash.replace(/^#/, '');
  if (!raw) return {tab: 'home', suiteId: null, toolId: null};
  const params = new URLSearchParams(raw);
  const toolParam = params.get('tool');
  if (toolParam && getToolById(toolParam)) {
    return {tab: 'all', suiteId: null, toolId: toolParam};
  }
  const tabParam = params.get('tab') as NavTab | null;
  const tab = tabParam && VALID_TABS.includes(tabParam) ? tabParam : 'home';
  const suiteId = params.get('suite');
  return {tab: suiteId ? 'categories' : tab, suiteId, toolId: null};
}

const AppShell: React.FC = () => {
  const {settings, updateSettings, recordToolOpen, logToolUsage, triggerHaptic} = useApp();
  const ui = useMemo(() => getUiStrings(settings.language), [settings.language]);
  const initial = useMemo(() => parseHashState(), []);
  const [activeTab, setActiveTab] = useState<NavTab>(initial.tab);
  const [selectedSuiteId, setSelectedSuiteId] = useState<string | null>(initial.suiteId);
  const [activeToolId, setActiveToolId] = useState<string | null>(initial.toolId);

  const activeTool = useMemo(() => (activeToolId ? getToolById(activeToolId) : undefined), [activeToolId]);

  useEffect(() => {
    const onHash = () => {
      const next = parseHashState();
      setActiveTab(next.tab);
      setSelectedSuiteId(next.suiteId);
      setActiveToolId(next.toolId);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const syncHash = useCallback((tab: NavTab, suiteId: string | null, toolId: string | null) => {
    if (typeof window === 'undefined') return;
    let nextHash = '';
    if (toolId) {
      nextHash = `#tool=${encodeURIComponent(toolId)}`;
    } else if (suiteId) {
      nextHash = `#tab=categories&suite=${encodeURIComponent(suiteId)}`;
    } else if (tab !== 'home') {
      nextHash = `#tab=${encodeURIComponent(tab)}`;
    }
    if (window.location.hash !== nextHash) {
      try {
        if (typeof window.history?.pushState === 'function') {
          window.history.pushState(null, '', nextHash || window.location.pathname + window.location.search);
        } else {
          window.location.hash = nextHash;
        }
      } catch {
        try {
          window.location.hash = nextHash;
        } catch {
          // Ignore restricted history mutations inside embedded WebViews
        }
      }
    }
  }, []);

  const handleSelectTab = useCallback(
    (tab: NavTab) => {
      triggerHaptic(8);
      setActiveToolId(null);
      const nextSuite = tab === 'categories' ? selectedSuiteId : null;
      if (tab !== 'categories') setSelectedSuiteId(null);
      setActiveTab(tab);
      syncHash(tab, nextSuite, null);
      window.scrollTo({top: 0, behavior: 'smooth'});
    },
    [triggerHaptic, selectedSuiteId, syncHash]
  );

  const handleOpenTool = useCallback(
    (toolId: string) => {
      const t = getToolById(toolId);
      if (!t) return;
      triggerHaptic(10);
      recordToolOpen(toolId);
      logToolUsage(t.id, t.name, t.category, 'Opened module');
      setActiveToolId(toolId);
      syncHash(activeTab, selectedSuiteId, toolId);
      window.scrollTo({top: 0, behavior: 'smooth'});
    },
    [triggerHaptic, recordToolOpen, logToolUsage, activeTab, selectedSuiteId, syncHash]
  );

  const handleSelectSuite = useCallback(
    (suiteId: string | null) => {
      setActiveToolId(null);
      setSelectedSuiteId(suiteId);
      setActiveTab('categories');
      syncHash('categories', suiteId, null);
      window.scrollTo({top: 0, behavior: 'smooth'});
    },
    [syncHash]
  );

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <CvdSvgFilters />
      <ReadingRuler />

      <Sidebar activeTab={activeTab} onSelectTab={handleSelectTab} />

      <div className="flex-1 flex flex-col min-w-0">
        <MobileHeader onSelectTab={handleSelectTab} />

        <main
          className={`flex-1 px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-10 ${
            settings.oneHandedMode ? 'pt-12 sm:pt-8' : ''
          }`}
        >
          {!settings.onboardingCompleted && !activeTool && activeTab === 'home' && (
            <div className="max-w-6xl mx-auto mb-5 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 p-3.5 flex items-start justify-between gap-3 text-xs">
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">
                  Offline-first utility workbench ready
                </p>
                <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                  All calculations, file transforms, and local trackers run in your browser with IndexedDB persistence. Tools requiring network access ask explicitly before sending queries.
                </p>
              </div>
              <button
                type="button"
                onClick={() => updateSettings({onboardingCompleted: true})}
                aria-label="Dismiss welcome notice"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeTool ? (
            <ErrorBoundary
              key={activeTool.id}
              toolName={activeTool.name}
              onBackHome={() => {
                setActiveToolId(null);
                syncHash(activeTab, selectedSuiteId, null);
              }}
            >
              <ToolRouter
                tool={activeTool}
                onBack={() => {
                  setActiveToolId(null);
                  syncHash(activeTab, selectedSuiteId, null);
                }}
                onSelectSuite={handleSelectSuite}
                onOpenTool={handleOpenTool}
              />
            </ErrorBoundary>
          ) : activeTab === 'home' ? (
            <HomeView
              onOpenTool={handleOpenTool}
              onSelectSuite={(sid) => handleSelectSuite(sid)}
              onNavigate={handleSelectTab}
            />
          ) : activeTab === 'all' ? (
            <AllToolsView onOpenTool={handleOpenTool} />
          ) : activeTab === 'categories' ? (
            <CategoriesView
              selectedSuiteId={selectedSuiteId}
              onSelectSuite={handleSelectSuite}
              onOpenTool={handleOpenTool}
            />
          ) : activeTab === 'favorites' ? (
            <FavoritesView onOpenTool={handleOpenTool} onBrowseAll={() => handleSelectTab('all')} />
          ) : activeTab === 'history' ? (
            <HistoryView onOpenTool={handleOpenTool} onBrowseAll={() => handleSelectTab('all')} />
          ) : activeTab === 'tracker' ? (
            <TrackerView onOpenTool={handleOpenTool} />
          ) : (
            <div className="max-w-5xl mx-auto space-y-5">
              <div>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                  {ui.settingsTitle}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {ui.settingsSubtitle}
                </p>
              </div>
              <SettingsWorkspace initialSection="appearance" onOpenTool={handleOpenTool} />
            </div>
          )}
        </main>
      </div>

      <MobileBottomNav activeTab={activeTab} onSelectTab={handleSelectTab} />
      <ToastContainer />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
