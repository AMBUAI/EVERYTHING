import React from 'react';
import {
  FolderKanban,
  History,
  Home,
  LayoutGrid,
  Moon,
  Settings,
  Star,
  Sun,
  WifiOff,
} from 'lucide-react';
import {useOnlineStatus} from '../../hooks/useOnlineStatus';
import {getUiStrings} from '../../i18n/uiStrings';
import {useApp} from '../../storage/settingsContext';
import type {NavTab} from './Sidebar';

interface MobileNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
}

export const MobileHeader: React.FC<{onSelectTab: (tab: NavTab) => void}> = ({onSelectTab}) => {
  const isOnline = useOnlineStatus();
  const {settings, resolvedDark, updateSettings} = useApp();
  const ui = getUiStrings(settings.language);

  return (
    <header className="md:hidden sticky top-0 z-30 min-h-[calc(3rem+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] px-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md flex items-center justify-between gap-3">
      <button
        type="button"
        onClick={() => onSelectTab('home')}
        className="font-display text-base font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
      >
        EVERYTHING
      </button>

      <div className="flex items-center gap-2 shrink-0">
        {!isOnline && (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
            <WifiOff className="w-3.5 h-3.5" />
            <span>{ui.status.offlineShort}</span>
          </span>
        )}
        <button
          type="button"
          onClick={() => updateSettings({theme: resolvedDark ? 'light' : 'dark'})}
          aria-label="Toggle theme"
          className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          {resolvedDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
};

const MOBILE_ICONS: Array<{id: NavTab; key: 'home' | 'all' | 'suitesShort' | 'savedShort' | 'history' | 'settings'; Icon: React.ComponentType<{className?: string}>}> = [
  {id: 'home', key: 'home', Icon: Home},
  {id: 'all', key: 'all', Icon: LayoutGrid},
  {id: 'categories', key: 'suitesShort', Icon: FolderKanban},
  {id: 'favorites', key: 'savedShort', Icon: Star},
  {id: 'history', key: 'history', Icon: History},
  {id: 'settings', key: 'settings', Icon: Settings},
];

export const MobileBottomNav: React.FC<MobileNavProps> = ({activeTab, onSelectTab}) => {
  const {settings} = useApp();
  const ui = getUiStrings(settings.language);

  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe pl-safe pr-safe"
      aria-label="Mobile navigation"
    >
      <div className="grid grid-cols-6 items-center h-14">
        {MOBILE_ICONS.map(({id, key, Icon}) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center h-full min-h-[44px] px-1 transition-colors ${
                active
                  ? 'text-blue-600 dark:text-blue-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="text-[10px] tracking-tight mt-0.5 truncate max-w-full">{ui.nav[key]}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
