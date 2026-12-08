import React, {useMemo} from 'react';
import {Bookmark, Heart, Star} from 'lucide-react';
import {useApp} from '../../storage/settingsContext';
import {useLocalKindStore} from '../../utils/batch16Shared';
import {todayYmd} from '../../utils/batch14Shared';
import {VERIFIED_BOOKS, VERIFIED_MOVIES, VERIFIED_TV_SHOWS, type BookSeed, type MediaKind, type MovieSeed, type TvSeed} from './batch24EntData';
import type {CustomCatalogueEntry} from './batch24EntEngines';

export interface SavedEntertainmentRecord {
  id: string;
  kind: 'ent_saved_list';
  itemKey: string;
  mediaType: MediaKind;
  title: string;
  creator: string;
  year: number;
  listType: 'watchlist' | 'reading_list' | 'favourite';
  userRating: number;
  notes: string;
  updatedAt: string;
}

export function useMergedCatalogues() {
  const {items: customItems} = useLocalKindStore<CustomCatalogueEntry>('toolState', 'ent_custom_item');

  const movies = useMemo<MovieSeed[]>(() => {
    const extra: MovieSeed[] = customItems
      .filter((c) => c.mediaType === 'movie')
      .map((c) => ({
        id: `custom-${c.id}`,
        title: c.title,
        year: c.year,
        country: c.country,
        language: c.language,
        directors: [c.creator],
        cast: [],
        genres: c.genres.split(',').map((s) => s.trim()).filter(Boolean),
        moods: c.moods.split(',').map((s) => s.trim()).filter(Boolean),
        themes: [],
        runtimeMin: c.lengthValue,
        ageRating: (['G', 'PG', 'PG-13', 'R', 'Not Rated'].includes(c.ageRating) ? c.ageRating : 'Not Rated') as MovieSeed['ageRating'],
        familyFriendly: c.ageRating === 'G' || c.ageRating === 'PG',
        isAnimated: c.genres.toLowerCase().includes('animat'),
        isDocumentary: c.genres.toLowerCase().includes('document'),
        isHiddenGem: false,
        awards: [],
        awardSource: 'User-Imported Custom Catalogue',
        synopsis: c.synopsis,
        catalogueSource: 'User Local Custom Import',
      }));
    return [...VERIFIED_MOVIES, ...extra];
  }, [customItems]);

  const tvShows = useMemo<TvSeed[]>(() => {
    const extra: TvSeed[] = customItems
      .filter((c) => c.mediaType === 'tv')
      .map((c) => ({
        id: `custom-${c.id}`,
        title: c.title,
        startYear: c.year,
        endYear: c.year,
        status: 'Ended',
        country: c.country,
        language: c.language,
        creators: [c.creator],
        genres: c.genres.split(',').map((s) => s.trim()).filter(Boolean),
        moods: c.moods.split(',').map((s) => s.trim()).filter(Boolean),
        themes: [],
        seasons: 1,
        episodes: Math.max(1, c.lengthValue),
        avgEpisodeMin: 45,
        ageRating: 'TV-PG',
        familyFriendly: c.ageRating === 'TV-Y' || c.ageRating === 'TV-G' || c.ageRating === 'TV-PG',
        isMiniSeries: c.lengthValue <= 12,
        isDocumentary: c.genres.toLowerCase().includes('document'),
        awards: [],
        synopsis: c.synopsis,
        catalogueSource: 'User Local Custom Import',
      }));
    return [...VERIFIED_TV_SHOWS, ...extra];
  }, [customItems]);

  const books = useMemo<BookSeed[]>(() => {
    const extra: BookSeed[] = customItems
      .filter((c) => c.mediaType === 'book')
      .map((c) => ({
        id: `custom-${c.id}`,
        title: c.title,
        author: c.creator,
        year: c.year,
        language: c.language,
        category: c.genres.toLowerCase().includes('history') || c.genres.toLowerCase().includes('science') || c.genres.toLowerCase().includes('biography') ? 'Non-Fiction' : 'Fiction',
        genres: c.genres.split(',').map((s) => s.trim()).filter(Boolean),
        moods: c.moods.split(',').map((s) => s.trim()).filter(Boolean),
        themes: [],
        pages: Math.max(10, c.lengthValue),
        readingLevel: 'General Adult',
        ageSuitability: c.ageRating || 'General',
        isClassic: c.year < 1975,
        isChildren: c.genres.toLowerCase().includes('child'),
        awards: [],
        awardSource: 'User-Imported Custom Catalogue',
        synopsis: c.synopsis,
        publicDomain: false,
        catalogueSource: 'User Local Custom Import',
      }));
    return [...VERIFIED_BOOKS, ...extra];
  }, [customItems]);

  return {movies, tvShows, books, customCount: customItems.length};
}

export function useSavedEntertainmentLists() {
  const {items, loading, saveItem, removeItem, reload} = useLocalKindStore<SavedEntertainmentRecord>('toolState', 'ent_saved_list');
  const {showToast} = useApp();

  const toggleSaved = async (
    itemKey: string,
    mediaType: MediaKind,
    title: string,
    creator: string,
    year: number,
    listType: 'watchlist' | 'reading_list' | 'favourite',
    userRating = 0
  ) => {
    const existing = items.find((i) => i.itemKey === itemKey && i.listType === listType);
    if (existing) {
      await removeItem(existing.id);
      showToast(`Removed "${title}" from ${listType.replace('_', ' ')}.`);
    } else {
      await saveItem({
        itemKey,
        mediaType,
        title,
        creator,
        year,
        listType,
        userRating,
        notes: '',
        updatedAt: todayYmd(),
      });
      showToast(`Saved "${title}" locally.`);
    }
  };

  const setUserRatingForItem = async (
    itemKey: string,
    mediaType: MediaKind,
    title: string,
    creator: string,
    year: number,
    rating: number
  ) => {
    const existing = items.find((i) => i.itemKey === itemKey);
    if (existing) {
      await saveItem({...existing, userRating: rating, updatedAt: todayYmd()});
    } else {
      await saveItem({
        itemKey,
        mediaType,
        title,
        creator,
        year,
        listType: mediaType === 'book' ? 'reading_list' : 'watchlist',
        userRating: rating,
        notes: '',
        updatedAt: todayYmd(),
      });
    }
    showToast(`Saved your ${rating}/5 rating for "${title}".`);
  };

  return {items, loading, reload, toggleSaved, removeItem, saveItem, setUserRatingForItem};
}

export const RecommendationCard: React.FC<{
  itemKey: string;
  mediaType: MediaKind;
  title: string;
  subtitle: string;
  metaParts: string[];
  synopsis: string;
  reasons: string[];
  awards?: string[];
  awardSource?: string;
  sourceLabel: string;
  savedItems: SavedEntertainmentRecord[];
  onToggleList: (listType: 'watchlist' | 'reading_list' | 'favourite') => void;
  onRate: (rating: number) => void;
}> = ({
  itemKey,
  mediaType,
  title,
  subtitle,
  metaParts,
  synopsis,
  reasons,
  awards,
  awardSource,
  sourceLabel,
  savedItems,
  onToggleList,
  onRate,
}) => {
  const defaultListType: 'watchlist' | 'reading_list' = mediaType === 'book' ? 'reading_list' : 'watchlist';
  const inPrimaryList = savedItems.some((i) => i.itemKey === itemKey && i.listType === defaultListType);
  const inFavourites = savedItems.some((i) => i.itemKey === itemKey && i.listType === 'favourite');
  const ratedEntry = savedItems.find((i) => i.itemKey === itemKey && i.userRating > 0);
  const currentRating = ratedEntry?.userRating || 0;

  return (
    <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white leading-snug">{title}</h3>
          <p className="text-xs text-slate-600 dark:text-slate-300">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => onToggleList(defaultListType)}
            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
              inPrimaryList
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-600'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
            {mediaType === 'book' ? (inPrimaryList ? 'In Reading List' : 'Reading List') : inPrimaryList ? 'In Watchlist' : 'Watchlist'}
          </button>
          <button
            type="button"
            onClick={() => onToggleList('favourite')}
            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
              inFavourites
                ? 'bg-rose-600 text-white border-rose-600'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <Heart className="w-3.5 h-3.5" aria-hidden="true" />
            {inFavourites ? 'Favourited' : 'Favourite'}
          </button>
        </div>
      </div>

      {/* Unboxed metadata with typographic separators */}
      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-1">
        {metaParts.map((part, idx) => (
          <React.Fragment key={`${itemKey}-m-${idx}`}>
            {idx > 0 && <span aria-hidden="true">·</span>}
            <span>{part}</span>
          </React.Fragment>
        ))}
      </div>

      <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{synopsis}</p>

      {awards && awards.length > 0 && (
        <div className="text-xs text-slate-600 dark:text-slate-300 pt-1 border-t border-slate-100 dark:border-slate-800">
          <span className="font-semibold">Recorded Recognition:</span> {awards.join('; ')}
          {awardSource ? <span className="text-slate-500 dark:text-slate-400"> ({awardSource})</span> : null}
        </div>
      )}

      <div className="text-xs text-blue-700 dark:text-blue-300 pt-1 border-t border-slate-100 dark:border-slate-800">
        <span className="font-semibold">Why recommended:</span> {reasons.join(' · ')}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
        <span>Source: {sourceLabel}</span>
        <div className="flex items-center gap-1" aria-label="Personal rating">
          <span className="mr-1">Your rating:</span>
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => onRate(star)}
              aria-label={`Rate ${title} ${star} out of 5`}
              className={`p-1 rounded transition-colors ${
                star <= currentRating ? 'text-amber-500' : 'text-slate-300 dark:text-slate-600 hover:text-amber-400'
              }`}
            >
              <Star className="w-3.5 h-3.5 fill-current" />
            </button>
          ))}
        </div>
      </div>
    </article>
  );
};
