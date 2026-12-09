import React, {useEffect, useState} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Bookmark,
  ExternalLink,
  GitCompare,
  Globe,
  RefreshCw,
  Star,
  WifiOff,
} from 'lucide-react';
import {useOnlineStatus} from '../../hooks/useOnlineStatus';
import {LEGEND_BY_ID, LEGEND_CATEGORIES} from './batch27LegendsData';
import {
  fetchWikipediaReference,
  isValidSafeHttpsUrl,
  legendsStorage,
} from './batch27LegendsEngine';
import type {
  DownloadedWikiReference,
  LegendCollection,
  LegendProfile,
} from './batch27LegendsTypes';

interface PortraitBlockProps {
  profile: LegendProfile;
  downloadedRef?: DownloadedWikiReference | null;
  compact?: boolean;
}

export const LegendPortraitFrame: React.FC<PortraitBlockProps> = ({
  profile,
  downloadedRef,
  compact = false,
}) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [profile.id, downloadedRef?.thumbnailUrl]);

  const remoteImg =
    downloadedRef?.thumbnailUrl && isValidSafeHttpsUrl(downloadedRef.thumbnailUrl)
      ? downloadedRef.thumbnailUrl
      : profile.portrait.imageUrl && isValidSafeHttpsUrl(profile.portrait.imageUrl)
        ? profile.portrait.imageUrl
        : undefined;

  if (remoteImg && !imgError) {
    return (
      <figure className="space-y-1.5">
        <div
          className={`overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 flex items-center justify-center ${
            compact ? 'w-14 h-14' : 'w-full aspect-[3/4]'
          }`}
        >
          <img
            src={remoteImg}
            alt={`Archival portrait of ${profile.popularName}`}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        </div>
        {!compact && (
          <figcaption className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
            {downloadedRef?.thumbnailLicenseNote || profile.portrait.label}
          </figcaption>
        )}
      </figure>
    );
  }

  return (
    <figure className="space-y-1.5">
      <div
        className={`rounded-lg border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center select-none ${
          compact ? 'w-14 h-14' : 'w-full aspect-[3/4] p-4'
        }`}
        style={{
          background: `linear-gradient(145deg, ${profile.portrait.accentHex}18 0%, ${profile.portrait.accentHex}08 100%)`,
        }}
        aria-label={`Monogram portrait for ${profile.popularName}`}
      >
        <span
          className={`font-serif font-semibold tracking-wider ${
            compact ? 'text-base' : 'text-4xl'
          }`}
          style={{color: profile.portrait.accentHex}}
        >
          {profile.portrait.initials}
        </span>
        {!compact && (
          <span className="mt-2 text-[11px] text-center text-slate-500 dark:text-slate-400">
            {profile.recordNature === 'mythological-traditional'
              ? 'Traditional narrative monogram'
              : 'Archival monogram'}
          </span>
        )}
      </div>
      {!compact && (
        <figcaption className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
          {profile.portrait.label}
        </figcaption>
      )}
    </figure>
  );
};

interface ProfileViewProps {
  profile: LegendProfile;
  isFavorite: boolean;
  inCompare: boolean;
  collections: LegendCollection[];
  onBack: () => void;
  onToggleFavorite: (id: string) => void;
  onToggleCompare: (id: string) => void;
  onToggleCollectionMember: (collectionId: string, legendId: string) => void;
  onSelectProfile: (id: string) => void;
}

export const LegendProfilePage: React.FC<ProfileViewProps> = ({
  profile,
  isFavorite,
  inCompare,
  collections,
  onBack,
  onToggleFavorite,
  onToggleCompare,
  onToggleCollectionMember,
  onSelectProfile,
}) => {
  const isOnline = useOnlineStatus();
  const [downloadedRef, setDownloadedRef] = useState<DownloadedWikiReference | null>(null);
  const [loadingOnline, setLoadingOnline] = useState(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [showCollectionsMenu, setShowCollectionsMenu] = useState(false);

  useEffect(() => {
    let active = true;
    setOnlineError(null);
    legendsStorage.getDownloadedWikiRef(profile.id).then((cached) => {
      if (active) setDownloadedRef(cached);
    });
    return () => {
      active = false;
    };
  }, [profile.id]);

  const handleFetchOnlineRef = async () => {
    setLoadingOnline(true);
    setOnlineError(null);
    try {
      const refData = await fetchWikipediaReference(profile, isOnline);
      setDownloadedRef(refData);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Unable to fetch online summary.');
    } finally {
      setLoadingOnline(false);
    }
  };

  const mainCat = LEGEND_CATEGORIES.find((c) => c.id === profile.mainCategoryId);
  const subNameMap = new Map<string, string>();
  for (const cat of LEGEND_CATEGORIES) {
    for (const sub of cat.subcategories) subNameMap.set(sub.id, sub.name);
  }
  const subcategoryLabels = profile.subcategoryIds
    .map((id) => subNameMap.get(id))
    .filter((v): v is string => Boolean(v));

  const natureLabel =
    profile.recordNature === 'mythological-traditional'
      ? 'Traditional & Mythological Narrative'
      : profile.recordNature === 'contemporary'
        ? 'Contemporary Public Record'
        : 'Historical Evidence Record';

  const statusLabel =
    profile.verificationStatus === 'disputed'
      ? 'Disputed Historical Details Noted'
      : profile.verificationStatus === 'incomplete'
        ? 'Partial Record'
        : 'Verified Record';

  return (
    <article className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Directory</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleFavorite(profile.id)}
            className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border text-xs font-medium whitespace-nowrap transition-colors ${
              isFavorite
                ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Star className={`w-4 h-4 ${isFavorite ? 'fill-amber-400 text-amber-500' : ''}`} />
            <span>{isFavorite ? 'Saved Favourite' : 'Add Favourite'}</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowCollectionsMenu((v) => !v)}
              aria-expanded={showCollectionsMenu}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Bookmark className="w-4 h-4" />
              <span>Collections</span>
            </button>
            {showCollectionsMenu && (
              <div className="absolute right-0 mt-1.5 w-64 z-20 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg p-3 space-y-2">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Save to custom collection
                </p>
                {collections.map((col) => {
                  const member = col.legendIds.includes(profile.id);
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => onToggleCollectionMember(col.id, profile.id)}
                      className="w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200"
                    >
                      <span className="truncate pr-2">{col.name}</span>
                      <span className="text-[11px] text-slate-500 shrink-0">
                        {member ? 'Added' : 'Add'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onToggleCompare(profile.id)}
            className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border text-xs font-medium whitespace-nowrap transition-colors ${
              inCompare
                ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <GitCompare className="w-4 h-4" />
            <span>{inCompare ? 'Selected for Compare' : 'Compare'}</span>
          </button>
        </div>
      </div>

      {/* Notices for Traditional / Disputed / Content Context */}
      {profile.recordNature === 'mythological-traditional' && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-4 text-xs sm:text-sm text-amber-950 dark:text-amber-200 flex items-start gap-3">
          <BookOpen className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Mythological &amp; Traditional Narrative Notice</p>
            <p className="mt-0.5 text-xs opacity-90 leading-relaxed">
              This profile documents cultural, scriptural, and epic traditions rather than empirically dated modern historiography.
            </p>
          </div>
        </div>
      )}

      {profile.contentWarningNote && (
        <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 p-4 text-xs sm:text-sm text-slate-800 dark:text-slate-200 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-semibold">Historical Documentation Context</p>
            <p className="mt-0.5 text-xs opacity-90 leading-relaxed">{profile.contentWarningNote}</p>
          </div>
        </div>
      )}

      {/* Editorial Header Split: Portrait + Accession Metadata Table */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        <div className="md:col-span-4 lg:col-span-3 space-y-3">
          <LegendPortraitFrame profile={profile} downloadedRef={downloadedRef} />

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                External Reference
              </span>
              {!isOnline && (
                <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400">
                  <WifiOff className="w-3 h-3" />
                  <span>Offline</span>
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleFetchOnlineRef}
              disabled={loadingOnline}
              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingOnline ? 'animate-spin' : ''}`} />
              <span>
                {loadingOnline
                  ? 'Fetching Summary...'
                  : downloadedRef
                    ? 'Cached Reference Ready'
                    : 'Fetch Online Wikipedia Summary'}
              </span>
            </button>
            {onlineError && (
              <p className="text-[11px] text-rose-700 dark:text-rose-400 leading-snug" role="alert">
                {onlineError}
              </p>
            )}
          </div>
        </div>

        <div className="md:col-span-8 lg:col-span-9 space-y-5">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{mainCat ? `${mainCat.code}. ${mainCat.name}` : profile.mainCategoryId}</span>
              <span aria-hidden="true">·</span>
              <span>{profile.era}</span>
              <span aria-hidden="true">·</span>
              <span>{natureLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{statusLabel}</span>
            </div>

            <h2 className="mt-1.5 text-2xl sm:text-3xl font-serif font-semibold text-slate-900 dark:text-white tracking-tight text-balance">
              {profile.popularName}
            </h2>
            {profile.fullName !== profile.popularName && (
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                Full name: {profile.fullName}
              </p>
            )}
            {profile.aliases.length > 0 && (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Also known as: {profile.aliases.join(' · ')}
              </p>
            )}
            <p className="mt-3 text-sm sm:text-base leading-relaxed text-slate-800 dark:text-slate-200 max-w-prose">
              {profile.historicalSignificance}
            </p>
          </div>

          {/* Accession Metadata Grid (Strictly hides unavailable fields) */}
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 border-t border-b border-slate-200 dark:border-slate-800 py-4 text-xs sm:text-sm">
            {profile.birthDate && (
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">
                  Date of Birth {profile.birthApprox ? '(Approximate)' : ''}
                </dt>
                <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                  {profile.birthDate}
                </dd>
              </div>
            )}
            {profile.deathDate ? (
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">
                  Date of Death {profile.deathApprox ? '(Approximate)' : ''}
                </dt>
                <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                  {profile.deathDate}
                </dd>
              </div>
            ) : profile.isLiving ? (
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Status</dt>
                <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">Living</dd>
              </div>
            ) : null}

            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Nationality</dt>
              <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                {profile.nationality}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Country / Region of Origin</dt>
              <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                {profile.countryOfOrigin}
                {profile.indianState ? ` (${profile.indianState})` : ''}
              </dd>
            </div>
            {profile.birthPlace && (
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Birthplace</dt>
                <dd className="mt-0.5 text-slate-800 dark:text-slate-200">{profile.birthPlace}</dd>
              </div>
            )}
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Profession</dt>
              <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                {profile.profession}
              </dd>
            </div>
            {subcategoryLabels.length > 0 && (
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-500 dark:text-slate-400">Subcategories</dt>
                <dd className="mt-0.5 text-slate-800 dark:text-slate-200">
                  {subcategoryLabels.join(' · ')}
                </dd>
              </div>
            )}
          </dl>
        </div>
      </div>

      {/* Cached / Downloaded Online Wikipedia Reference Section (if fetched) */}
      {downloadedRef && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Downloaded Wikipedia Reference (Cached Offline)</span>
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              Cached {downloadedRef.fetchedAt.slice(0, 10)}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-w-prose">
            {downloadedRef.extract}
          </p>
          <a
            href={downloadedRef.canonicalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
          >
            <span>Open Full Article ({downloadedRef.title})</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </section>
      )}

      {/* Biographical Narrative Sections (hide empty ones strictly) */}
      {(profile.earlyLife ||
        profile.education ||
        profile.careerBeginning ||
        profile.careerDevelopment) && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5 border-b border-slate-200 dark:border-slate-800 pb-6">
          {profile.earlyLife && (
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Background &amp; Early Life
              </h3>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {profile.earlyLife}
              </p>
            </div>
          )}
          {profile.education && (
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Education</h3>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {profile.education}
              </p>
            </div>
          )}
          {profile.careerBeginning && (
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Career Beginning
              </h3>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {profile.careerBeginning}
              </p>
            </div>
          )}
          {profile.careerDevelopment && (
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Career Development &amp; Legacy
              </h3>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {profile.careerDevelopment}
              </p>
            </div>
          )}
        </section>
      )}

      {/* Achievements, Contributions, Works, Awards, Influence */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6 border-b border-slate-200 dark:border-slate-800 pb-6">
        {profile.achievements.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">
              Major Achievements
            </h3>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {profile.achievements.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          </div>
        )}

        {profile.contributions.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">
              Important Contributions
            </h3>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {profile.contributions.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </div>
        )}

        {profile.famousWorks.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">
              Famous Works, Performances or Inventions
            </h3>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
              {profile.famousWorks.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {profile.awards.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">
              Awards &amp; Honours
            </h3>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
              {profile.awards.map((aw, i) => (
                <li key={i}>{aw}</li>
              ))}
            </ul>
          </div>
        )}

        {profile.recordsMilestones.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">
              Records &amp; Milestones
            </h3>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
              {profile.recordsMilestones.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>
        )}

        {(profile.sportsTeams?.length || profile.influence) && (
          <div className="space-y-3">
            {profile.sportsTeams && profile.sportsTeams.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
                  Teams &amp; Affiliations
                </h3>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                  {profile.sportsTeams.join(' · ')}
                </p>
              </div>
            )}
            {profile.influence && (
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
                  Influence on Society or Field
                </h3>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {profile.influence}
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Timeline Milestones */}
      {profile.timeline.length > 0 && (
        <section className="border-b border-slate-200 dark:border-slate-800 pb-6 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Chronological Timeline
          </h3>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900">
            {profile.timeline.map((ev, idx) => (
              <div key={idx} className="p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-12 gap-2">
                <div className="sm:col-span-3 font-mono text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                  {ev.yearLabel}
                  {ev.isApprox ? ' (approx.)' : ''}
                </div>
                <div className="sm:col-span-9">
                  <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                    {ev.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {ev.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Related Personalities, Rivalries & Verified Facts / Disputed Notes */}
      {(profile.connections.length > 0 ||
        profile.interestingFacts.length > 0 ||
        (profile.disputedNotes && profile.disputedNotes.length > 0)) && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6 border-b border-slate-200 dark:border-slate-800 pb-6">
          {profile.connections.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Documented Connections &amp; Rivalries
              </h3>
              <div className="space-y-3">
                {profile.connections.map((conn, idx) => {
                  const targetExists = conn.targetId && LEGEND_BY_ID.has(conn.targetId);
                  return (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        {targetExists ? (
                          <button
                            type="button"
                            onClick={() => onSelectProfile(conn.targetId!)}
                            className="text-xs sm:text-sm font-semibold text-blue-700 dark:text-blue-400 hover:underline text-left"
                          >
                            {conn.targetName}
                          </button>
                        ) : (
                          <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                            {conn.targetName}
                          </span>
                        )}
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {conn.type}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {conn.context}
                      </p>
                      {conn.sourceUrl && isValidSafeHttpsUrl(conn.sourceUrl) && (
                        <a
                          href={conn.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          <span>{conn.sourceTitle || 'Source'}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-4">
            {profile.interestingFacts.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Verified Historical Notes
                </h3>
                <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {profile.interestingFacts.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </div>
            )}

            {profile.disputedNotes && profile.disputedNotes.length > 0 && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 p-3.5 space-y-1.5">
                <h3 className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                  Disputed Accounts &amp; Historiography Notes
                </h3>
                <ul className="list-disc pl-4 space-y-1 text-xs text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
                  {profile.disputedNotes.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Sources & References */}
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          Sources &amp; Institutional References
        </h3>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900">
          {profile.sources.map((src, idx) => (
            <div
              key={idx}
              className="p-3 sm:px-4 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <p className="font-medium text-slate-900 dark:text-white">{src.title}</p>
                <p className="text-slate-500 dark:text-slate-400">
                  {src.publisher} · {src.sourceType === 'primary' ? 'Primary / Official Source' : 'Secondary Encyclopedic Source'}
                </p>
              </div>
              {isValidSafeHttpsUrl(src.url) && (
                <a
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-blue-700 dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <span>Verify Source</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          ))}
        </div>
      </section>
    </article>
  );
};
