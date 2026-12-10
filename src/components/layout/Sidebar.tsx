import React from 'react';
import {
  CheckCircle2,
  FolderKanban,
  History,
  Home,
  LayoutGrid,
  Moon,
  Settings,
  Star,
  Sun,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {useOnlineStatus} from '../../hooks/useOnlineStatus';
import {getUiStrings} from '../../i18n/uiStrings';
import {ALL_TOOLS} from '../../registry/toolsRegistry';
import {useApp} from '../../storage/settingsContext';

export type NavTab = 'home' | 'all' | 'categories' | 'favorites' | 'history' | 'settings' | 'tracker';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
}

const NAV_ICONS: Array<{id: NavTab; Icon: React.ComponentType<{className?: string}>}> = [
  {id: 'home', Icon: Home},
  {id: 'all', Icon: LayoutGrid},
  {id: 'categories', Icon: FolderKanban},
  {id: 'favorites', Icon: Star},
  {id: 'history', Icon: History},
  {id: 'settings', Icon: Settings},
  {id: 'tracker', Icon: CheckCircle2},
];

export const Sidebar: React.FC<SidebarProps> = ({activeTab, onSelectTab}) => {
  const isOnline = useOnlineStatus();
  const {settings, resolvedDark, updateSettings, favorites} = useApp();
  const ui = getUiStrings(settings.language);

  return (
    <aside className="hidden md:flex md:flex-col md:w-64 md:shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 h-screen sticky top-0">
      {/* Brand */}
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        >
          <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
            EVERYTHING
          </span>
        </button>
        <button
          type="button"
          onClick={() => updateSettings({theme: resolvedDark ? 'light' : 'dark'})}
          aria-label={resolvedDark ? 'Switch to light theme' : 'Switch to dark theme'}
          className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          {resolvedDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      {/* Primary Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main navigation">
        {NAV_ICONS.map(({id, Icon}) => {
          const active = activeTab === id;
          const label = ui.nav[id];
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`nav-item w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </span>
              {id === 'favorites' && favorites.length > 0 && (
                <span className="text-xs tabular-nums opacity-75">{favorites.length}</span>
              )}
              {id === 'all' && (
                <span className="text-xs tabular-nums opacity-75">{ALL_TOOLS.length}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer status */}
      <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            {isOnline ? (
              <>
                <Wifi className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{ui.status.onlineReady}</span>
              </>
            ) : (
              <>
                <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>{ui.status.offlineActive}</span>
              </>
            )}
          </span>
        </div>
        <p className="text-[10px] font-medium tracking-[0.12em] uppercase text-slate-400 dark:text-slate-500">
          DEVELOPED BY PRAKALP STUDIOS
        </p>
      </div>
    </aside>
  );
};
