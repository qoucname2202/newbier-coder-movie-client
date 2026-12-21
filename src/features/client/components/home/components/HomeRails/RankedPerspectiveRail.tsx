/**
 * @file RankedPerspectiveRail.tsx
 * @description Reusable ranked poster rail with the alternating 3D
 * perspective effect, fed by the backend or by a `movies` prop.
 *
 * DATA
 * The rail mirrors the convention of the other HomeRails sections: a `load`
 * loader (declared in `homeSectionsConfig`) resolves the raw movies, and the
 * `movies` prop wins when the parent already holds the data. The raw payload
 * is normalized by the small adapter below, which reuses the shared
 * `pickMovieImage` helper for the poster.
 *
 * LAYOUT
 * The list is a native scroll container with `scroll-snap` (no slider
 * library). The card width is expressed in `calc()`, so the number of visible
 * cards follows the viewport without any JavaScript measurement:
 *   >= 1600px -> 6 | >= 1280px -> 5 | >= 1024px -> 4 | >= 768px -> 3 | else 2.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';

import RankedPerspectiveCard, {
  type RankedBadge
} from '@/features/shared/components/MovieCard/RankedPerspectiveCard';
import styles from '@/styles/RankedPerspective.module.css';
import { pickMovieImage } from '@/utils/imageSource';

/* ==========================================================================
   1. DATA MODEL
   ========================================================================== */

/**
 * The raw shape this project uses for a movie entity.
 *
 * It is intentionally loose: the adapter only reads the fields it needs and
 * tolerates every one of them being missing.
 */
export interface RawRankedMovie {
  _id?: string;
  id?: string;
  slug?: string;
  name?: string;
  origin_name?: string;
  poster_url?: string;
  thumb_url?: string;
  posterUrl?: string;
  thumbUrl?: string;
  episode_current?: string;
  age_rating?: string;
  certification?: string;
  content_rating?: string;
  season?: string | number;
  episodes?: Array<{ server_name?: string; server_data?: Array<{ name?: string }> }>;
  [key: string]: unknown;
}

/** The loader of the rail, as declared in `homeSectionsConfig`. */
export type RankedPerspectiveLoader = (fallback?: unknown[]) => Promise<unknown[]>;

export interface RankedPerspectiveRailProps {
  /** The raw movies of the ranking. Wins over the loader when not empty. */
  movies?: readonly RawRankedMovie[];
  /** The API loader of the rail. */
  load?: RankedPerspectiveLoader;
  /** The title of the section. */
  title?: string;
  /** The subtitle of the section. */
  subtitle?: string;
  /** The link of the "view all" button. */
  viewAllHref?: string;
  /** The label of the "view all" button. */
  viewAllText?: string;
  /** Shows the skeleton instead of the cards. */
  loading?: boolean;
  /** Extra class applied to the section. */
  className?: string;
}

/* ==========================================================================
   2. ADAPTERS
   ========================================================================== */

const FALLBACK_POSTER = '/img/placeholder-poster.svg';

const resolvePoster = (raw: RawRankedMovie): string =>
  pickMovieImage(raw as Record<string, unknown>, 'poster', FALLBACK_POSTER);

const resolveAgeRating = (raw: RawRankedMovie): string => {
  const candidates = [raw.age_rating, raw.certification, raw.content_rating];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const value = candidate.trim();
    if (value) return value.toUpperCase();
  }
  return 'T13';
};

const resolveSeason = (raw: RawRankedMovie): string => {
  const explicit = raw.season;
  if (typeof explicit === 'string' && explicit.trim()) return explicit.trim();
  if (typeof explicit === 'number' && Number.isFinite(explicit)) return `Phần ${explicit}`;
  return 'Phần 1';
};

const resolveEpisode = (raw: RawRankedMovie): string => {
  const explicit = raw.episode_current;
  if (typeof explicit === 'string' && explicit.trim()) return explicit.trim();
  return 'Full';
};

/**
 * Derives the poster badges: one per server (`PĐ. Tập 16`, `TM. Tập 16`).
 * The last server is the most recently updated one, so it gets the green
 * treatment.
 */
const resolveBadges = (raw: RawRankedMovie): RankedBadge[] => {
  const servers = Array.isArray(raw.episodes) ? raw.episodes : [];
  const badges: RankedBadge[] = [];

  for (const server of servers) {
    if (!server || typeof server !== 'object') continue;

    const tag = typeof server.server_name === 'string' ? server.server_name.trim() : '';
    const episodes = Array.isArray(server.server_data) ? server.server_data : [];
    const lastEpisode = episodes.length > 0 ? episodes[episodes.length - 1] : undefined;
    const episodeLabel =
      typeof lastEpisode?.name === 'string' && lastEpisode.name.trim()
        ? lastEpisode.name.trim()
        : resolveEpisode(raw);

    const label = tag ? `${tag}. ${episodeLabel}` : episodeLabel;
    if (label) badges.push({ label });
  }

  if (badges.length === 0) badges.push({ label: resolveEpisode(raw) });

  const last = badges[badges.length - 1];
  if (last) last.tone = /full/i.test(last.label) ? 'gold' : 'green';

  return badges;
};

/* ==========================================================================
   3. THE RAIL COMPONENT
   ========================================================================== */

const SKELETON_COUNT = 6;

const RankedPerspectiveRail: React.FC<RankedPerspectiveRailProps> = ({
  movies,
  load,
  title,
  subtitle,
  viewAllHref,
  viewAllText = 'Xem tất cả',
  loading = false,
  className = ''
}) => {
  /** The movies resolved by the API loader. */
  const [apiMovies, setApiMovies] = useState<RawRankedMovie[]>([]);
  /** The loader the current `apiMovies` were resolved from. */
  const [resolvedLoader, setResolvedLoader] = useState<RankedPerspectiveLoader | null>(null);
  const trackRef = useRef<HTMLOListElement | null>(null);

  /**
   * Resolves the movies from the backend. The resolved loader is stored next
   * to the movies, so the "still loading" state is DERIVED
   * (`resolvedLoader !== load`) instead of being set inside the effect.
   */
  useEffect(() => {
    if (typeof load !== 'function') return;

    let isSubscribed = true;

    load([])
      .then((result) => {
        if (!isSubscribed) return;
        setApiMovies(Array.isArray(result) ? (result as RawRankedMovie[]) : []);
      })
      .catch(() => {
        if (isSubscribed) setApiMovies([]);
      })
      .finally(() => {
        if (isSubscribed) setResolvedLoader(() => load);
      });

    return () => {
      isSubscribed = false;
    };
  }, [load]);

  const sourceMovies: readonly RawRankedMovie[] =
    movies && movies.length > 0 ? movies : apiMovies;

  /**
   * Keyboard paging of the track: the track is focusable and the horizontal
   * arrows scroll it by exactly one card (the card width is read from the
   * DOM, so the step stays correct at every breakpoint).
   */
  const handleTrackKeyDown = useCallback((event: React.KeyboardEvent<HTMLOListElement>): void => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;

    const el = trackRef.current;
    if (!el) return;

    const firstItem = el.querySelector<HTMLElement>('li');
    if (!firstItem) return;

    const computed = window.getComputedStyle(el);
    const gap = parseFloat(computed.columnGap || computed.gap || '0') || 0;
    const step = firstItem.getBoundingClientRect().width + gap;

    event.preventDefault();
    el.scrollBy({ left: (event.key === 'ArrowRight' ? 1 : -1) * step, behavior: 'smooth' });
  }, []);

  const isValidMovie = (movie: unknown): movie is RawRankedMovie =>
    Boolean(movie) && typeof movie === 'object';

  const rankedMovies = sourceMovies.filter(isValidMovie);

  const isLoading: boolean = loading || (typeof load === 'function' && resolvedLoader !== load);

  // Nothing to show and nothing loading: render nothing (the section frame
  // then collapses thanks to `.section-layout-frame:empty`).
  if (!isLoading && rankedMovies.length === 0) return null;

  return (
    <section className={`${styles.section} ${className}`} aria-label={title || 'Bảng xếp hạng phim'}>
      <div className={styles.inner}>
        {(title || subtitle || viewAllHref) && (
          <header className={styles.header}>
            <div className={styles.titleGroup}>
              {title && <h2 className={styles.sectionTitle}>{title}</h2>}
              {subtitle && <p className={styles.headerSubtitle}>{subtitle}</p>}
            </div>

            {viewAllHref && (
              <a href={viewAllHref} className={styles.viewAll}>
                <span>{viewAllText}</span>
                <span className={styles.viewAllArrow} aria-hidden="true">›</span>
              </a>
            )}
          </header>
        )}

        <ol
          ref={trackRef}
          className={styles.track}
          aria-label={title || 'Danh sách phim xếp hạng'}
          tabIndex={0}
          onKeyDown={handleTrackKeyDown}
          aria-busy={isLoading}
        >
          {isLoading
            ? [...Array(SKELETON_COUNT)].map((_, index) => (
                <li key={`ranked-skeleton-${index}`} className={styles.item} aria-hidden="true">
                  <div className={styles.card}>
                    <div className={styles.posterStage}>
                      <div className={styles.posterTilt}>
                        <div className={styles.skeletonFrame} />
                      </div>
                    </div>
                  </div>
                </li>
              ))
            : rankedMovies.map((movie, index) => {
                const rank = index + 1;
                const title_ = String(movie.name || '').trim() || 'Phim đang cập nhật';
                const originalTitle = String(movie.origin_name || '').trim();
                const slug = String(movie.slug || movie._id || movie.id || '');

                return (
                  <li key={String(movie._id || movie.id || slug || rank)} className={styles.item}>
                    <RankedPerspectiveCard
                      rank={rank}
                      title={title_}
                      subtitle={originalTitle || undefined}
                      image={resolvePoster(movie)}
                      topBadge="Sắp Mới"
                      badges={resolveBadges(movie)}
                      metadata={[resolveAgeRating(movie), resolveSeason(movie), resolveEpisode(movie)]}
                      url={slug ? `/movie/${slug}` : '#'}
                    />
                  </li>
                );
              })}
        </ol>
      </div>
    </section>
  );
};

export default RankedPerspectiveRail;
