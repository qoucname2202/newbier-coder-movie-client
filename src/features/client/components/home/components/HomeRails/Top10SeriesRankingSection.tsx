/**
 * @file Top10SeriesRankingSection.tsx
 * @description Premium cinematic "Top 10 phim bộ hôm nay" ranking carousel.
 *
 * DESIGN
 * - Dark charcoal shell (#171a22) with a gold oversized italic rank number
 *   sitting to the LEFT of the movie information, exactly like the reference.
 * - Vertical 2:3 posters with 16px rounded corners, `object-fit: cover`.
 * - Episode badges overlaid on the bottom-right corner of the poster.
 *
 * DATA
 * The section is fed by the backend: the `load` loader (declared in
 * `homeSectionsConfig`) fetches the movies through `movieService` and the
 * raw payload is normalized by the adapter declared below. No local sample
 * dataset is shipped with the component.
 *
 * The `movies` prop still WINS when the parent already holds the data.
 *
 * CAROUSEL
 * The carousel is implemented with a native scroll container + CSS
 * `scroll-snap`, NOT with a slider library. This keeps the DOM light, gives
 * native momentum scrolling on touch devices for free, and lets the project
 * keep its single existing carousel dependency untouched.
 *
 * RESPONSIVE
 * The card width is expressed in `calc()` so the number of visible cards
 * follows the viewport without any JavaScript measurement:
 *   >= 1440px -> 5 cards | >= 1024px -> 4 | >= 768px -> 3 | < 768px -> ~1.7
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { FaChevronLeft, FaChevronRight } from 'react-icons/fa';

import styles from '@/styles/Top10SeriesRanking.module.css';
import { pickMovieImage } from '@/utils/imageSource';
import { resolveMovieTrailer } from '@/utils/trailer';
import { resolveMovieCategories, resolveMovieYear } from '@/utils/movieNormalizer';
import { getTaxonomyName } from '@/utils/taxonomy';
import MovieHoverPreview from './MovieHoverPreview';

/* ==========================================================================
   1. DATA MODEL
   ========================================================================== */

/**
 * The badge of an episode, overlaid on the poster.
 */
export interface Top10EpisodeBadge {
  /** The visible label, for example `PĐ. Tập 10`. */
  label: string;
  /**
   * `true` when the episode has just been released: the badge then uses
   * the green "new" treatment instead of the dark translucent one.
   */
  isNew?: boolean;
}

/**
 * The normalized shape of a single ranked movie.
 */
export interface Top10SeriesMovie {
  /** Stable identifier of the movie. */
  id: string;
  /** The position in the ranking, starting at 1. */
  rank: number;
  /** The Vietnamese title. */
  title: string;
  /** The original (non-translated) title. */
  originalTitle: string;
  /** The poster URL. */
  poster: string;
  /** The age rating, for example `T19`. */
  ageRating: string;
  /** The season, for example `Phần 1`. */
  season: string;
  /** The latest episode, for example `Tập 10`. */
  episode: string;
  /** The badges overlaid on the bottom-right corner of the poster. */
  episodeBadges: Top10EpisodeBadge[];
  /** The link to the movie detail page. */
  url: string;

  // ---- Extra fields used by the hover preview (all read from the same raw
  //      movie, so the preview never triggers another API request) ----
  /** The release year, empty when unknown. */
  year: number | string | '';
  /** The IMDb-style rating, `undefined` when the API has none. */
  rating?: number;
  /** The TMDB rating, `undefined` when the API has none. */
  tmdbRating?: number;
  /** The video quality, for example `HD`. */
  quality: string;
  /** The genre names, empty when the API has none. */
  genres: string[];
  /** The muted YouTube embed URL of the trailer, empty when unavailable. */
  trailerEmbedUrl: string;
  /** The raw movie, kept for the favorites / watchlist payloads. */
  source: RawSeriesMovie;
}

/**
 * The raw shape this project uses for a movie entity.
 *
 * It is intentionally loose: the adapter below only reads the fields it
 * needs and tolerates every one of them being missing.
 */
export interface RawSeriesMovie {
  _id?: string;
  id?: string;
  slug?: string;
  name?: string;
  origin_name?: string;
  year?: number | string;
  type?: string;
  poster_url?: string;
  thumb_url?: string;
  posterUrl?: string;
  thumbUrl?: string;
  episode_current?: string;
  episode_total?: number;
  age_rating?: string;
  certification?: string;
  content_rating?: string;
  episodes?: Array<{ server_name?: string; server_data?: Array<{ name?: string }> }>;
  [key: string]: unknown;
}

/** The poster used when a movie has no usable image. */
export const FALLBACK_POSTER = '/img/placeholder-poster.svg';

/**
 * The number of movies the section is designed for.
 */
const RANKING_SIZE = 10;

/**
 * Reads the first usable poster URL of a raw movie.
 *
 * The shared helper is used so the chain accepts BOTH the snake_case and the
 * camelCase contract of the backend (`poster_url` / `posterUrl`).
 */
const resolvePoster = (raw: RawSeriesMovie): string =>
  pickMovieImage(raw as Record<string, unknown>, 'poster', FALLBACK_POSTER);

/**
 * Reads the age rating, with a neutral fallback.
 */
const resolveAgeRating = (raw: RawSeriesMovie): string => {
  const candidates = [raw.age_rating, raw.certification, raw.content_rating];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const value = candidate.trim();
    if (value) return value.toUpperCase();
  }
  return 'T13';
};

/**
 * Reads the season of a series.
 *
 * The backend does not expose a dedicated season field on the list
 * endpoints, so the season falls back to `Phần 1`.
 */
const resolveSeason = (raw: RawSeriesMovie): string => {
  const explicit = raw.season;
  if (typeof explicit === 'string' && explicit.trim()) return explicit.trim();
  if (typeof explicit === 'number' && Number.isFinite(explicit)) return `Phần ${explicit}`;
  return 'Phần 1';
};

/**
 * Reads the latest episode of a series.
 */
const resolveEpisode = (raw: RawSeriesMovie): string => {
  const explicit = raw.episode_current;
  if (typeof explicit === 'string' && explicit.trim()) return explicit.trim();
  return 'Full';
};

/**
 * Derives the episode badges from the raw movie.
 *
 * The backend exposes the servers of a series through `episodes`. Each
 * server becomes one badge, and the episode of that server completes the
 * label (`PĐ. Tập 10`, `TM. Tập 10`, `PĐ. Full`).
 *
 * The badge of the LAST server is marked as `new`, because the last server
 * is the one that was filled last.
 */
const resolveEpisodeBadges = (raw: RawSeriesMovie): Top10EpisodeBadge[] => {
  const servers = Array.isArray(raw.episodes) ? raw.episodes : [];
  const badges: Top10EpisodeBadge[] = [];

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

  if (badges.length === 0) {
    badges.push({ label: resolveEpisode(raw) });
  }

  // The last server is the most recently updated one.
  const last = badges[badges.length - 1];
  if (last && !/full/i.test(last.label)) {
    last.isNew = true;
  }

  return badges;
};

/**
 * Reads the first numeric value of a list of fields.
 */
const resolveNumber = (raw: Record<string, unknown>, keys: readonly string[]): number | undefined => {
  for (const key of keys) {
    const value = raw[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
      return Number(value);
    }
  }
  return undefined;
};

/**
 * Turns a raw movie into the normalized ranking model.
 *
 * @param raw - The raw movie.
 * @param rank - The position of the movie in the ranking.
 * @returns The normalized movie.
 */
export const toTop10SeriesMovie = (
  raw: RawSeriesMovie,
  rank: number
): Top10SeriesMovie => {
  const slug = String(raw.slug || raw._id || raw.id || '');
  const title = String(raw.name || '').trim() || 'Phim đang cập nhật';
  const originalTitle = String(raw.origin_name || '').trim() || title;

  const trailer = resolveMovieTrailer(raw);
  const categories = resolveMovieCategories(raw);
  const genres = categories
    .map((category) => getTaxonomyName(category))
    .filter((name): name is string => Boolean(name));

  const tmdb =
    raw.tmdb && typeof raw.tmdb === 'object' ? (raw.tmdb as Record<string, unknown>) : undefined;

  return {
    id: String(raw._id || raw.id || slug || `rank-${rank}`),
    rank,
    title,
    originalTitle,
    poster: resolvePoster(raw),
    ageRating: resolveAgeRating(raw),
    season: resolveSeason(raw),
    episode: resolveEpisode(raw),
    episodeBadges: resolveEpisodeBadges(raw),
    url: `/movie/${slug}`,

    year: resolveMovieYear(raw),
    rating: resolveNumber(raw, ['vote_average', 'rating', 'avgRating', 'voteAverage'])
      ?? (tmdb ? resolveNumber(tmdb, ['vote_average', 'voteAverage', 'rating']) : undefined),
    tmdbRating: resolveNumber(raw, ['tmdb_rating', 'tmdbRating', 'tmdb_score'])
      ?? (tmdb ? resolveNumber(tmdb, ['vote_average', 'voteAverage']) : undefined),
    quality: typeof raw.quality === 'string' ? raw.quality.trim() : '',
    genres,
    trailerEmbedUrl: trailer.available ? trailer.embedUrl : '',
    source: raw
  };
};

/**
 * Normalizes a list of raw movies into the ranking model.
 *
 * The list is truncated to `limit` entries, so the caller always gets
 * exactly the number of cards the section is designed for.
 */
export const toTop10SeriesList = (
  movies: readonly RawSeriesMovie[],
  limit = RANKING_SIZE
): Top10SeriesMovie[] => {
  if (!Array.isArray(movies)) return [];
  return movies
    .filter((movie): movie is RawSeriesMovie => Boolean(movie) && typeof movie === 'object')
    .slice(0, limit)
    .map((movie, index) => toTop10SeriesMovie(movie, index + 1));
};



/* ==========================================================================
   2. THE SECTION COMPONENT
   ========================================================================== */

/**
 * The loader of the section: it resolves the raw movies from the backend.
 */
export type Top10SeriesLoader = (fallback?: unknown[]) => Promise<unknown[]>;

export interface Top10SeriesRankingSectionProps {
  /**
   * The raw movies of the ranking.
   *
   * When it is omitted (or empty), the movies resolved by `load` are
   * rendered. The prop WINS as soon as it carries at least one movie.
   */
  movies?: readonly RawSeriesMovie[];
  /**
   * The API loader of the section.
   *
   * It is the `load` declared in `homeSectionsConfig`, which fetches the
   * movies through `movieService`. Nothing is rendered from a local sample:
   * when the loader is missing and no movie is passed, the section renders
   * nothing.
   */
  load?: Top10SeriesLoader;
  /** The title of the section. */
  title?: string;
  /** The subtitle of the section. */
  subtitle?: string;
  /** The link of the "view all" button. */
  viewAllHref?: string;
  /** The label of the "view all" button. */
  viewAllText?: string;
  /** Shows the skeleton instead of the movies. */
  loading?: boolean;
  /** The class name added to the root element. */
  className?: string;
}

const Top10SeriesRankingSection: React.FC<Top10SeriesRankingSectionProps> = ({
  movies,
  load,
  title = 'Top 10 phim bộ hôm nay',
  // The reference header shows the title ONLY: the subtitle and the "view
  // all" button are opt-in, so the section can be rendered exactly like
  // the reference without changing anything else.
  subtitle,
  viewAllHref,
  viewAllText = 'Xem tất cả',
  loading = false,
  className = ''
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState<boolean>(false);
  const [canScrollRight, setCanScrollRight] = useState<boolean>(true);

  // ---- Hover preview state (desktop, hover-capable devices only) ----
  /** The movie of the card under the pointer, or null. */
  const [hovered, setHovered] = useState<Top10SeriesMovie | null>(null);
  /** The poster element of the hovered card: the preview anchors on it. */
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  /** The portal target: only available once mounted on the client. */
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);
  /** The open delay (~350ms) and the close delay (anti-flicker). */
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const HOVER_OPEN_DELAY = 450;
  const HOVER_CLOSE_DELAY = 140;

  /**
   * `true` only on devices with a real mouse: the hover preview (and its
   * autoplaying trailer) is never opened on touch-only devices, which keep
   * their existing tap-to-open behaviour.
   */
  const canHover = useRef<boolean>(false);

  useEffect(() => {
    canHover.current =
      typeof window !== 'undefined' &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  }, []);

  useEffect(() => {
    setPortalRoot(document.body);
  }, []);

  const clearTimer = (timer: React.MutableRefObject<ReturnType<typeof setTimeout> | null>): void => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };

  /** The pointer entered a card: open its preview after the delay. */
  const handleCardEnter = useCallback((movie: Top10SeriesMovie, card: HTMLElement): void => {
    if (!canHover.current) return;
    clearTimer(closeTimer);
    clearTimer(openTimer);
    // The preview is anchored on the POSTER, not on the whole card.
    const poster = card.querySelector<HTMLElement>('[data-rank-poster]') || card;
    openTimer.current = setTimeout(() => {
      openTimer.current = null;
      setAnchorEl(poster);
      setHovered(movie);
    }, HOVER_OPEN_DELAY);
  }, []);

  /** The pointer stays on the preview: cancel any pending close. */
  const handlePreviewEnter = useCallback((): void => {
    clearTimer(closeTimer);
  }, []);

  /** The pointer left both the card and the preview: close after a delay. */
  const handlePreviewLeave = useCallback((): void => {
    clearTimer(openTimer);
    clearTimer(closeTimer);
    closeTimer.current = setTimeout(() => {
      setHovered(null);
      setAnchorEl(null);
    }, HOVER_CLOSE_DELAY);
  }, []);

  // Escape closes the preview, and every timer is cleared on unmount.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setHovered(null);
        setAnchorEl(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      clearTimer(openTimer);
      clearTimer(closeTimer);
    };
  }, []);

  /** The movies resolved by the API loader. */
  const [apiMovies, setApiMovies] = useState<RawSeriesMovie[]>([]);
  /** The loader the current `apiMovies` were resolved from. */
  const [resolvedLoader, setResolvedLoader] = useState<Top10SeriesLoader | null>(null);

  /**
   * The drag state of the mouse gesture.
   *
   * It is kept in a ref because the value changes on every pointer move and
   * a re-render on each of them would be wasteful.
   */
  const dragState = useRef<{ active: boolean; startX: number; startScrollLeft: number }>({
    active: false,
    startX: 0,
    startScrollLeft: 0
  });

  /**
   * Resolves the movies from the backend.
   *
   * The loader comes from `homeSectionsConfig`, so the component never knows
   * which endpoint is used. `isSubscribed` discards an answer that arrives
   * after the component was unmounted.
   *
   * The resolved loader is stored next to the movies, so the "still loading"
   * state is DERIVED (`resolvedLoader !== load`) instead of being set
   * synchronously inside the effect.
   */
  useEffect(() => {
    if (typeof load !== 'function') return;

    let isSubscribed = true;

    load([])
      .then((result) => {
        if (!isSubscribed) return;
        setApiMovies(Array.isArray(result) ? (result as RawSeriesMovie[]) : []);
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

  /**
   * The effective dataset: the prop when it carries movies, the API result
   * otherwise.
   */
  const sourceMovies: readonly RawSeriesMovie[] =
    movies && movies.length > 0 ? movies : apiMovies;

  const rankedMovies: Top10SeriesMovie[] = toTop10SeriesList(sourceMovies, RANKING_SIZE);

  /** `true` while the skeleton has to be painted. */
  const isLoading: boolean =
    loading || (typeof load === 'function' && resolvedLoader !== load);

  /**
   * Recomputes whether the arrows can be used.
   */
  const updateScrollBounds = useCallback((): void => {
    const el = trackRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 8);
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 8);
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;

    updateScrollBounds();
    el.addEventListener('scroll', updateScrollBounds, { passive: true });
    window.addEventListener('resize', updateScrollBounds);

    return () => {
      el.removeEventListener('scroll', updateScrollBounds);
      window.removeEventListener('resize', updateScrollBounds);
    };
  }, [rankedMovies.length, updateScrollBounds]);

  /**
   * Attaches the native mouse listeners of the track: the vertical wheel
   * gesture and the drag-to-scroll gesture.
   *
   * Both are attached natively on purpose:
   * - `wheel` MUST be a non-passive listener to be able to cancel the
   *   default vertical page scroll.
   * - The drag uses the native `mousedown`/`mousemove`/`mouseup` trio so
   *   the gesture keeps working even when the pointer starts on an image
   *   or on a link.
   */
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;

    const onWheel = (event: WheelEvent): void => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;

      const atStart = el.scrollLeft <= 0;
      const atEnd = el.scrollLeft >= el.scrollWidth - el.clientWidth - 1;

      if ((event.deltaY > 0 && atEnd) || (event.deltaY < 0 && atStart)) return;

      event.preventDefault();
      el.scrollLeft += event.deltaY;
    };

    const onMouseDown = (event: MouseEvent): void => {
      if (event.button !== 0) return;

      dragState.current = {
        active: true,
        startX: event.clientX,
        startScrollLeft: el.scrollLeft
      };
      el.classList.add(styles.dragging);
    };

    const onMouseMove = (event: MouseEvent): void => {
      if (!dragState.current.active) return;

      const delta = event.clientX - dragState.current.startX;
      if (delta === 0) return;

      // A click must not be interpreted as a drag: a small movement is
      // still a click on the card.
      if (Math.abs(delta) < 6 && dragState.current.startScrollLeft === el.scrollLeft) return;

      event.preventDefault();
      el.scrollLeft = dragState.current.startScrollLeft - delta;
    };

    const onMouseUp = (): void => {
      dragState.current.active = false;
      el.classList.remove(styles.dragging);
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  /**
   * Scrolls the track by exactly one card (plus the gap).
   *
   * The card width is read from the DOM, so the step stays correct at every
   * breakpoint without any hardcoded pixel value.
   */
  const scrollByCard = useCallback((direction: 1 | -1): void => {
    const el = trackRef.current;
    if (!el) return;

    const firstCard = el.querySelector<HTMLElement>('[data-rank-card]');
    if (!firstCard) return;

    const styles_ = window.getComputedStyle(el);
    const gap = parseFloat(styles_.columnGap || styles_.gap || '0') || 0;
    const step = firstCard.getBoundingClientRect().width + gap;

    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  }, []);

  /**
   * Keyboard navigation: the arrows are reachable with the Tab key and the
   * track itself can be paged with the arrow keys.
   */
  const handleTrackKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>): void => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        scrollByCard(1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        scrollByCard(-1);
      }
    },
    [scrollByCard]
  );

  if (!isLoading && rankedMovies.length === 0) {
    return null;
  }

  return (
    <section
      className={`${styles.section} ${className}`}
      aria-label={title}
    >
      <div className={styles.inner}>
        {/* ── Section header ───────────────────────────────────────────── */}
        <div className={styles.header}>
          <div className={styles.titleGroup}>
            <h2 className={styles.sectionTitle}>{title}</h2>
            {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
          </div>

          {viewAllHref && (
            <Link href={viewAllHref} className={styles.viewAll}>
              <span>{viewAllText}</span>
              <FaChevronRight className={styles.viewAllArrow} aria-hidden="true" />
            </Link>
          )}
        </div>

        {/* ── Carousel ─────────────────────────────────────────────────── */}
        <div className={styles.viewport}>
          <div
            ref={trackRef}
            className={styles.track}
            role="region"
            aria-label={title}
            tabIndex={0}
            onKeyDown={handleTrackKeyDown}
          >
            {isLoading
              ? [...Array(5)].map((_, index) => (
                  <div key={`top10-skel-${index}`} className={styles.card}>
                    <div className={styles.posterStage}>
                      <div className={styles.posterTilt}>
                        <div className={styles.skeletonPoster} aria-hidden="true" />
                      </div>
                    </div>
                    <div className={styles.skeletonLine} aria-hidden="true" />
                  </div>
                ))
              : rankedMovies.map((movie) => (
                  <article
                    key={movie.id}
                    className={styles.card}
                    data-rank-card="true"
                    data-preview-open={hovered?.id === movie.id ? 'true' : 'false'}
                    onMouseEnter={(event) => handleCardEnter(movie, event.currentTarget)}
                    onMouseLeave={handlePreviewLeave}
                  >
                    <Link
                      href={movie.url}
                      className={styles.posterLink}
                      aria-label={`${movie.title} — Xem phim`}
                    >
                      <div className={styles.posterStage} data-rank-poster="true">
                        <div className={styles.posterTilt}>
                          <div className={styles.posterWrap}>
                            <img
                              src={movie.poster}
                              alt={`Poster phim ${movie.title}`}
                              className={styles.poster}
                              loading="lazy"
                              decoding="async"
                              draggable={false}
                            />

                            {/* Top-left corner pills: age rating + 4K flag */}
                            <div className={styles.topBadges}>
                              <span className={`${styles.cornerBadge} ${styles.cornerAge}`}>
                                {movie.ageRating}
                              </span>
                              <span className={`${styles.cornerBadge} ${styles.cornerQuality}`}>
                                4K
                              </span>
                            </div>

                            {/* Bottom dark strip with the episode badges */}
                            {movie.episodeBadges.length > 0 && (
                              <div className={styles.badges}>
                                {movie.episodeBadges.map((badge, index) => {
                                  // The badge colour follows the server tag,
                                  // exactly like the reference: PĐ is dark, TM is
                                  // green, LT is blue, and any other server stays
                                  // dark with a white label.
                                  const serverTag = badge.label.split('.')[0]?.trim().toUpperCase();
                                  const toneClass = /full/i.test(badge.label) || serverTag === 'PĐ'
                                    ? styles.badgeComplete
                                    : serverTag === 'TM'
                                      ? styles.badgeGreen
                                      : serverTag === 'LT'
                                        ? styles.badgeBlue
                                        : styles.badgeComplete;
                                  return (
                                    <span
                                      key={`${movie.id}-badge-${index}`}
                                      className={[styles.badge, toneClass].filter(Boolean).join(' ')}
                                    >
                                      {badge.label}
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </Link>

                    {/* Rank number on the LEFT, information on the RIGHT */}
                    <div className={styles.infoRow}>
                      <span
                        className={styles.rank}
                        aria-label={`Hạng ${movie.rank}`}
                      >
                        {movie.rank}
                      </span>

                      <div className={styles.info}>
                        <Link href={movie.url} className={styles.title} title={movie.title}>
                          {movie.title}
                        </Link>
                        <p className={styles.originalTitle} title={movie.originalTitle}>
                          {movie.originalTitle}
                        </p>
                        <p className={styles.metaRow}>
                          {movie.ageRating} • {movie.season} • {movie.episode}
                        </p>
                      </div>
                    </div>
                  </article>
                ))}
          </div>

          {/* Previous / Next arrows, pinned to the left/right edges of the
              carousel and vertically centred on the poster area only. */}
          <div className={styles.navOverlay}>
            <button
              type="button"
              className={`${styles.navBtn} ${styles.navBtnPrev}`}
              onClick={() => scrollByCard(-1)}
              disabled={!canScrollLeft}
              aria-label="Xem các phim trước"
            >
              <FaChevronLeft aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`${styles.navBtn} ${styles.navBtnNext}`}
              onClick={() => scrollByCard(1)}
              disabled={!canScrollRight}
              aria-label="Xem các phim tiếp theo"
            >
              <FaChevronRight aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/*
        Hover preview: rendered in a portal so the `overflow` of the carousel
        can never clip it, and only one preview is mounted at a time.
      */}
      {hovered && anchorEl && portalRoot &&
        createPortal(
          <MovieHoverPreview
            movie={hovered}
            anchorEl={anchorEl}
            onMouseEnter={handlePreviewEnter}
            onMouseLeave={handlePreviewLeave}
          />,
          portalRoot
        )}
    </section>
  );
};

export default Top10SeriesRankingSection;
