export type HistoricalEra =
  | 'Ancient history'
  | 'Classical history'
  | 'Medieval history'
  | 'Early modern history'
  | 'Modern history'
  | 'Contemporary history';

export type VerificationStatus = 'verified' | 'disputed' | 'incomplete';
export type RecordNature = 'historical' | 'contemporary' | 'mythological-traditional';

export type ComparisonDomain =
  | 'cricket'
  | 'chess'
  | 'cinema'
  | 'science'
  | 'politics'
  | 'music';

export type ConnectionType =
  | 'Historical rivalry'
  | 'Sporting rivalry'
  | 'Chess rivalry'
  | 'Cinema collaboration'
  | 'Professional partnership'
  | 'Teacher-student relationship'
  | 'Family relationship'
  | 'Collaborations and shared achievements'
  | 'Historical connection';

export interface LegendSubcategory {
  id: string;
  name: string;
  custom?: boolean;
}

export interface LegendCategory {
  id: string;
  code: string;
  name: string;
  description: string;
  subcategories: LegendSubcategory[];
  custom?: boolean;
}

export interface LegendSource {
  title: string;
  publisher: string;
  url: string;
  sourceType: 'primary' | 'secondary';
}

export interface LegendTimelineEvent {
  yearLabel: string;
  sortYear: number;
  title: string;
  detail: string;
  isApprox?: boolean;
}

export interface LegendConnection {
  targetId?: string;
  targetName: string;
  type: ConnectionType;
  context: string;
  sourceTitle?: string;
  sourceUrl?: string;
}

export interface LegendPortrait {
  mode: 'monogram' | 'licensed-url' | 'artistic-reconstruction';
  label: string;
  initials: string;
  accentHex: string;
  imageUrl?: string;
  license?: string;
  attribution?: string;
  sourceUrl?: string;
}

export interface LegendProfile {
  id: string;
  fullName: string;
  popularName: string;
  aliases: string[];
  portrait: LegendPortrait;

  birthDate?: string;
  birthYear?: number;
  birthApprox?: boolean;
  birthPlace?: string;
  deathDate?: string;
  deathYear?: number;
  deathApprox?: boolean;
  isLiving: boolean;

  nationality: string;
  countryOfOrigin: string;
  indianState?: string;
  profession: string;
  professions: string[];

  mainCategoryId: string;
  subcategoryIds: string[];
  era: HistoricalEra;
  recordNature: RecordNature;
  verificationStatus: VerificationStatus;

  earlyLife?: string;
  education?: string;
  careerBeginning?: string;
  careerDevelopment?: string;

  achievements: string[];
  contributions: string[];
  awards: string[];
  famousWorks: string[];
  recordsMilestones: string[];
  sportsTeams?: string[];
  historicalEvents: string[];

  historicalSignificance: string;
  influence: string;
  importantEvents: string[];
  timeline: LegendTimelineEvent[];
  connections: LegendConnection[];
  interestingFacts: string[];
  disputedNotes?: string[];
  contentWarningNote?: string;

  comparisonDomain?: ComparisonDomain;
  domainMetrics?: Record<string, string>;

  featured?: boolean;
  addedOrder: number;
  lastUpdated: string;
  sources: LegendSource[];
}

export interface DownloadedWikiReference {
  legendId: string;
  title: string;
  description?: string;
  extract: string;
  canonicalUrl: string;
  thumbnailUrl?: string;
  thumbnailLicenseNote?: string;
  fetchedAt: string;
}

export interface LegendCollection {
  id: string;
  name: string;
  description: string;
  legendIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface LegendQuizAttempt {
  id: string;
  mode: string;
  difficulty: 'easy' | 'medium' | 'hard';
  score: number;
  total: number;
  playedAt: string;
}

export interface LegendsUserState {
  id: 'legends-user-state';
  favorites: string[];
  collections: LegendCollection[];
  recentlyViewed: Array<{id: string; viewedAt: string}>;
  searchCounts: Record<string, number>;
  quizHistory: LegendQuizAttempt[];
}

export interface LegendsSchemaExtensions {
  id: 'legends-schema-extensions';
  customCategories: LegendCategory[];
  customSubcategories: Array<{categoryId: string; subcategory: LegendSubcategory}>;
  lastEditedNote: string;
}
