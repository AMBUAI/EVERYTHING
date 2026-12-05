import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';
import type {AccentColor, AppSettings} from '../types/tool';
import {appendHistoryEntry} from './db';

const SETTINGS_KEY = 'everything_settings_v1';
const FAVORITES_KEY = 'everything_favorites_v1';
const RECENT_KEY = 'everything_recent_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  accentColor: 'blue',
  fontScale: 1,
  language: 'en',
  hapticsEnabled: true,
  soundEnabled: false,
  dyslexiaMode: false,
  highContrastMode: false,
  largeButtonsMode: false,
  oneHandedMode: false,
  readingRulerEnabled: false,
  cvdMode: 'none',
  contrastPreset: 'default',
  customTextColor: '#0f172a',
  customBgColor: '#ffffff',
  reducedMotion: false,
  focusIndicatorStyle: 'default',
  readingSpacingScale: 1,
  preferredReadingLayout: 'standard',
  readingRulerHeight: 44,
  readingRulerOpacity: 0.16,
  readingRulerColor: 'amber',
  readingRulerTop: null,
  ttsRate: 1,
  ttsPitch: 1,
  ttsVoiceURI: '',
  notificationsEnabled: false,
  experimentalEnabled: false,
  homeSections: {
    showQuickAccess: true,
    showFavorites: true,
    showRecent: true,
    showPopular: true,
    showCategories: true,
  },
  onboardingCompleted: false,
};

const ACCENT_MAP: Record<AccentColor, {primary: string; hover: string; soft: string}> = {
  blue: {primary: '#2563eb', hover: '#1d4ed8', soft: 'rgba(37, 99, 235, 0.12)'},
  emerald: {primary: '#059669', hover: '#047857', soft: 'rgba(5, 150, 105, 0.12)'},
  indigo: {primary: '#4f46e5', hover: '#4338ca', soft: 'rgba(79, 70, 229, 0.12)'},
  amber: {primary: '#d97706', hover: '#b45309', soft: 'rgba(217, 119, 6, 0.12)'},
  rose: {primary: '#e11d48', hover: '#be123c', soft: 'rgba(225, 29, 72, 0.12)'},
  slate: {primary: '#334155', hover: '#1e293b', soft: 'rgba(51, 65, 85, 0.12)'},
};

export interface ToastMessage {
  id: string;
  message: string;
  type: 'info' | 'success' | 'error';
}

interface AppContextValue {
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  resetPreferences: () => void;
  favorites: string[];
  toggleFavorite: (toolId: string) => void;
  isFavorite: (toolId: string) => boolean;
  recentTools: string[];
  recordToolOpen: (toolId: string) => void;
  logToolUsage: (toolId: string, toolName: string, category: string, summary: string) => void;
  setAllFavorites: (ids: string[]) => void;
  setAllRecent: (ids: string[]) => void;
  toasts: ToastMessage[];
  showToast: (message: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;
  triggerHaptic: (ms?: number) => void;
  resolvedDark: boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const AppProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [settings, setSettings] = useState<AppSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...loadJson<Partial<AppSettings>>(SETTINGS_KEY, {}),
    homeSections: {
      ...DEFAULT_SETTINGS.homeSections,
      ...(loadJson<Partial<AppSettings>>(SETTINGS_KEY, {}).homeSections || {}),
    },
  }));

  const [favorites, setFavorites] = useState<string[]>(() =>
    loadJson<string[]>(FAVORITES_KEY, [
      'conv-length',
      'math-scientific',
      'text-word-counter',
      'sec-password-generator',
      'fin-loan-emi',
    ])
  );

  const [recentTools, setRecentTools] = useState<string[]>(() => loadJson<string[]>(RECENT_KEY, []));
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  );

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedDark = settings.theme === 'dark' || (settings.theme === 'system' && systemDark);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = settings.language || 'en';
    root.classList.toggle('dark', resolvedDark);
    root.classList.toggle('a11y-dyslexia', settings.dyslexiaMode);
    root.classList.toggle('a11y-high-contrast', settings.highContrastMode);
    root.classList.toggle('a11y-large-buttons', settings.largeButtonsMode);
    root.classList.toggle('a11y-reduced-motion', Boolean(settings.reducedMotion));
    root.classList.toggle('a11y-focus-strong', settings.focusIndicatorStyle === 'high-visibility');
    root.classList.toggle('a11y-reading-spacing', (settings.readingSpacingScale ?? 1) > 1.05);

    root.classList.remove('a11y-light-hc', 'a11y-dark-hc', 'a11y-custom-contrast');
    if (settings.contrastPreset === 'light-hc') {
      root.classList.add('a11y-light-hc');
      root.classList.remove('dark');
    } else if (settings.contrastPreset === 'dark-hc') {
      root.classList.add('a11y-dark-hc', 'dark');
    } else if (settings.contrastPreset === 'custom') {
      root.classList.add('a11y-custom-contrast');
      root.style.setProperty('--a11y-custom-fg', settings.customTextColor || '#0f172a');
      root.style.setProperty('--a11y-custom-bg', settings.customBgColor || '#ffffff');
    }

    root.style.setProperty('--a11y-spacing-scale', String(settings.readingSpacingScale ?? 1));

    root.classList.remove('cvd-protanopia', 'cvd-deuteranopia', 'cvd-tritanopia', 'cvd-achromatopsia');
    if (settings.cvdMode !== 'none') {
      root.classList.add(`cvd-${settings.cvdMode}`);
    }

    root.style.fontSize = `${Math.round(settings.fontScale * 16)}px`;
    const accent = ACCENT_MAP[settings.accentColor] || ACCENT_MAP.blue;
    root.style.setProperty('--accent-color', accent.primary);
    root.style.setProperty('--accent-hover', accent.hover);
    root.style.setProperty('--accent-soft', accent.soft);

    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Storage quota exceeded or unavailable
    }
  }, [settings, resolvedDark]);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore
    }
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(recentTools));
    } catch {
      // Ignore
    }
  }, [recentTools]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({
      ...prev,
      ...patch,
      homeSections: patch.homeSections
        ? {...prev.homeSections, ...patch.homeSections}
        : prev.homeSections,
    }));
  }, []);

  const resetPreferences = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const triggerHaptic = useCallback(
    (ms = 10) => {
      if (settings.hapticsEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(ms);
        } catch {
          // Ignore unsupported environments
        }
      }
    },
    [settings.hapticsEnabled]
  );

  const toggleFavorite = useCallback(
    (toolId: string) => {
      triggerHaptic(12);
      setFavorites((prev) =>
        prev.includes(toolId) ? prev.filter((id) => id !== toolId) : [toolId, ...prev]
      );
    },
    [triggerHaptic]
  );

  const isFavorite = useCallback((toolId: string) => favorites.includes(toolId), [favorites]);

  const recordToolOpen = useCallback((toolId: string) => {
    setRecentTools((prev) => [toolId, ...prev.filter((id) => id !== toolId)].slice(0, 24));
  }, []);

  const logToolUsage = useCallback(
    (toolId: string, toolName: string, category: string, summary: string) => {
      appendHistoryEntry({toolId, toolName, category, summary}).catch(() => {});
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastMessage['type'] = 'info') => {
      const rand = new Uint32Array(1);
      crypto.getRandomValues(rand);
      const id = `toast_${Date.now()}_${rand[0].toString(36)}`;
      setToasts((prev) => [...prev.slice(-3), {id, message, type}]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    []
  );

  const value = useMemo<AppContextValue>(
    () => ({
      settings,
      updateSettings,
      resetPreferences,
      favorites,
      toggleFavorite,
      isFavorite,
      recentTools,
      recordToolOpen,
      logToolUsage,
      setAllFavorites: setFavorites,
      setAllRecent: setRecentTools,
      toasts,
      showToast,
      dismissToast,
      triggerHaptic,
      resolvedDark,
    }),
    [
      settings,
      updateSettings,
      resetPreferences,
      favorites,
      toggleFavorite,
      isFavorite,
      recentTools,
      recordToolOpen,
      logToolUsage,
      toasts,
      showToast,
      dismissToast,
      triggerHaptic,
      resolvedDark,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
