export type AvailabilityType =
  | 'OFFLINE'
  | 'ONLINE_REQUIRED'
  | 'HYBRID'
  | 'DEVICE_DEPENDENT'
  | 'NATIVE_ANDROID_REQUIRED';

export type ImplementationStatus =
  | 'Planned'
  | 'In Progress'
  | 'Implemented'
  | 'Tested'
  | 'Device-dependent'
  | 'Online-dependent'
  | 'Unsupported'
  | 'Deferred';

export interface SuiteDefinition {
  id: string;
  number: number;
  name: string;
  shortName: string;
  description: string;
  iconName: string;
  subcategories: string[];
}

export interface ToolDefinition {
  id: string;
  name: string;
  suiteId: string;
  category: string;
  subcategory: string;
  description: string;
  availability: AvailabilityType;
  status: ImplementationStatus;
  requiredPermissions: string[];
  dependencies: string[];
  keywords: string[];
  synonyms: string[];
  popular?: boolean;
  batchNumber?: string;
  batchId?: string;
  componentKey: string;
  defaultParams?: Record<string, string>;
}

export interface HistoryEntry {
  id: string;
  toolId: string;
  toolName: string;
  category: string;
  summary: string;
  timestamp: number;
}

export type ThemeMode = 'light' | 'dark' | 'system';
export type AccentColor = 'blue' | 'emerald' | 'indigo' | 'amber' | 'rose' | 'slate';
export type CvdMode = 'none' | 'protanopia' | 'deuteranopia' | 'tritanopia' | 'achromatopsia';

export interface HomeSectionsConfig {
  showQuickAccess: boolean;
  showFavorites: boolean;
  showRecent: boolean;
  showPopular: boolean;
  showCategories: boolean;
}

export interface AppSettings {
  theme: ThemeMode;
  accentColor: AccentColor;
  fontScale: number;
  language: 'en' | 'es' | 'fr' | 'de' | 'hi';
  hapticsEnabled: boolean;
  soundEnabled: boolean;
  dyslexiaMode: boolean;
  highContrastMode: boolean;
  largeButtonsMode: boolean;
  oneHandedMode: boolean;
  readingRulerEnabled: boolean;
  cvdMode: CvdMode;
  contrastPreset?: 'default' | 'light-hc' | 'dark-hc' | 'custom';
  customTextColor?: string;
  customBgColor?: string;
  reducedMotion?: boolean;
  focusIndicatorStyle?: 'default' | 'high-visibility';
  readingSpacingScale?: number;
  preferredReadingLayout?: 'standard' | 'focused' | 'wide';
  readingRulerHeight?: number;
  readingRulerOpacity?: number;
  readingRulerColor?: 'amber' | 'sky' | 'emerald' | 'rose' | 'slate';
  readingRulerTop?: number | null;
  ttsRate?: number;
  ttsPitch?: number;
  ttsVoiceURI?: string;
  notificationsEnabled: boolean;
  experimentalEnabled: boolean;
  homeSections: HomeSectionsConfig;
  onboardingCompleted: boolean;
}

export interface BackupPayload {
  app: 'EVERYTHING';
  schemaVersion: number;
  exportedAt: string;
  settings: AppSettings;
  favorites: string[];
  recentTools: string[];
  stores: Record<string, unknown[]>;
}
