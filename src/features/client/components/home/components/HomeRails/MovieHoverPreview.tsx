/**
 * @file MovieHoverPreview.tsx
 * @description Floating hover preview of a ranked movie card.
 *
 * The preview is rendered in a PORTAL (see `Top10SeriesRankingSection`) so it
 * escapes the `overflow: hidden` of the carousel, and it is positioned next to
 * the hovered card while staying inside the viewport.
 *
 * Everything here reuses the existing building blocks:
 * - the trailer URL comes from `resolveMovieTrailer` (see the section adapter),
 *   so no trailer is resolved twice and no extra request is sent;
 * - the "Watch now" and "View details" buttons are plain links to the existing
 *   movie detail route;
 * - the heart uses the shared favorites store, the plus uses the watchlist
 *   service, and the sound button opens the existing `TrailerModal`.
 *
 * Only one preview can be mounted at a time; the section owns that state.
 */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  FaChevronRight,
  FaPlay,
  FaPlus,
  FaRegHeart,
  FaStar,
  FaVolumeMute,
  FaVolumeUp
} from 'react-icons/fa';

import styles from '@/styles/Top10SeriesRanking.module.css';
import { useFavoritesStore } from '@/stores/useFavoritesStore';
import watchlistService from '@/API/services/watchlistService';
import type { Top10SeriesMovie } from './Top10SeriesRankingSection';

/** The preferred width of the popup on desktop (the spec asks 520-540px). */
const PREVIEW_WIDTH = 530;
/** The cap of the popup on desktop (the spec asks at most ~540px). */
const MAX_PREVIEW_WIDTH = 540;
/** The width of the popup, as a share of the poster width (1.8-1.9x). */
const PREVIEW_WIDTH_RATIO = 1.85;
/** The upward offset of the popup from the top edge of the poster. */
const ANCHOR_OFFSET = 24;
/** The margin kept between the popup and the viewport edges. */
const VIEWPORT_MARGIN = 12;

export interface MovieHoverPreviewProps {
  /** The normalized movie of the hovered card. */
  movie: Top10SeriesMovie;
  /** The poster element the popup is anchored to. */
  anchorEl: HTMLElement;
  /** The pointer entered the popup: the close delay must be cancelled. */
  onMouseEnter: () => void;
  /** The pointer left the popup: the close delay can start. */
  onMouseLeave: () => void;
}

/**
 * Adds the playback parameters used by the inline preview: muted (so the
 * browser autoplay policy allows it), no controls (the poster is the UI) and
 * `enablejsapi` so the existing iframe can be muted/unmuted without reloading.
 */
const toMutedEmbedUrl = (embedUrl: string): string => {
  if (!embedUrl) return '';
  try {
    const url = new URL(embedUrl);
    url.searchParams.set('autoplay', '1');
    url.searchParams.set('mute', '1');
    url.searchParams.set('controls', '0');
    url.searchParams.set('modestbranding', '1');
    url.searchParams.set('rel', '0');
    url.searchParams.set('playsinline', '1');
    // Required by the IFrame API: it lets us post mute/unMute to the
    // player that is already loaded, without touching the video source.
    url.searchParams.set('enablejsapi', '1');
    return url.toString();
  } catch {
    return embedUrl;
  }
};

const MovieHoverPreview: React.FC<MovieHoverPreviewProps> = ({
  movie,
  anchorEl,
  onMouseEnter,
  onMouseLeave
}) => {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  /** `true` when the trailer inside the preview plays with sound. */
  const [isUnmuted, setIsUnmuted] = useState<boolean>(false);
  const [position, setPosition] = useState<{ left: number; top: number; width: number }>({
    left: -9999,
    top: -9999,
    width: PREVIEW_WIDTH
  });
  const [trailerFailed, setTrailerFailed] = useState<boolean>(false);
  /** The trailer is mounted only once the preview is actually open. */
  const [trailerReady, setTrailerReady] = useState<boolean>(false);

  // ---- Existing favorites functionality (shared Zustand store) ----
  const slug = String(movie.source.slug || '');
  const movieKey = String(movie.source._id || movie.source.id || slug);
  const isFavorite = useFavoritesStore((state) => Boolean(slug) && state.favoriteSlugs.includes(slug));
  const isFavoriteBusy = useFavoritesStore((state) => (slug ? state.isSlugBusy(slug) : false));
  const toggleFavorite = useFavoritesStore((state) => state.toggleFavorite);

  // ---- Existing watchlist functionality ----
  const [inWatchlist, setInWatchlist] = useState<boolean>(false);
  const [watchlistBusy, setWatchlistBusy] = useState<boolean>(false);

  const embedUrl = useMemo(
    () => (trailerFailed ? '' : toMutedEmbedUrl(movie.trailerEmbedUrl)),
    [movie.trailerEmbedUrl, trailerFailed]
  );

  /**
   * The trailer is lazy-loaded: it starts mounting only once the preview is
   * open, so no trailer is preloaded for the cards that are merely scrolled.
   * The backdrop stays visible underneath until the iframe is ready.
   */
  useEffect(() => {
    setTrailerReady(false);
    setTrailerFailed(false);
    if (!movie.trailerEmbedUrl) return;
    const timer = setTimeout(() => setTrailerReady(true), 60);
    return () => clearTimeout(timer);
  }, [movie.id, movie.trailerEmbedUrl]);

  /**
   * Places the popup in front of the poster: its top edge starts at the top
   * edge of the poster (with a small upward offset) and it is horizontally
   * centred on the poster, clamped inside the viewport.
   *
   * The rectangle is read from the live element on every call, so a page
   * scroll or a carousel scroll never leaves the popup behind.
   */
  const place = useCallback((): void => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Viewport-relative rectangle: the popup is `position: fixed`, so the
    // two coordinate systems match.
    const rect = anchorEl.getBoundingClientRect();

    // The popup is 1.8-1.9x the poster width, capped at 540px on desktop and
    // clamped to the viewport so it can never overflow on a small screen.
    const width = Math.min(
      Math.max(PREVIEW_WIDTH, rect.width * PREVIEW_WIDTH_RATIO),
      MAX_PREVIEW_WIDTH,
      vw - VIEWPORT_MARGIN * 2
    );
    const height = boxRef.current?.offsetHeight ?? 430;

    const left = Math.min(
      Math.max(VIEWPORT_MARGIN, rect.left + (rect.width - width) / 2),
      vw - width - VIEWPORT_MARGIN
    );

    // The top edge is anchored on the poster, never below it; it only moves
    // down when the popup would overflow the bottom of the viewport.
    const top = Math.min(
      Math.max(VIEWPORT_MARGIN, rect.top - ANCHOR_OFFSET),
      Math.max(VIEWPORT_MARGIN, vh - height - VIEWPORT_MARGIN)
    );

    setPosition({ left, top, width });
  }, [anchorEl]);

  // Measured after mount (the real height is known), then kept in sync on
  // resize, page scroll and carousel scroll.
  useLayoutEffect(() => {
    place();
    const onScroll = (): void => place();

    window.addEventListener('resize', place);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [place]);

  // Reset to muted whenever a new preview opens (the iframe is recreated).
  React.useEffect(() => {
    setIsUnmuted(false);
  }, [movie.id]);

  /**
   * Sends a command to the YouTube player already loaded in the iframe.
   *
   * The IFrame API listens on the iframe's `window` through `postMessage`,
   * so the player is controlled in place: the video keeps its timestamp and
   * is never reloaded or recreated.
   */
  const postYouTubeCommand = useCallback((func: 'mute' | 'unMute'): void => {
    const frame = iframeRef.current;
    if (!frame || !frame.contentWindow) return;
    frame.contentWindow.postMessage(
      JSON.stringify({ event: 'command', func, args: [] }),
      '*'
    );
  }, []);

  /**
   * The volume button: toggles the sound of the CURRENT trailer in place.
   * It never opens a modal and never navigates.
   */
  const handleToggleVolume = useCallback((event: React.MouseEvent<HTMLButtonElement>): void => {
    event.preventDefault();
    event.stopPropagation();

    // No trailer in the preview (image fallback): there is nothing to mute.
    if (!embedUrl) return;

    if (isUnmuted) {
      postYouTubeCommand('mute');
      setIsUnmuted(false);
    } else {
      postYouTubeCommand('unMute');
      setIsUnmuted(true);
    }
  }, [embedUrl, isUnmuted, postYouTubeCommand]);

  const handleFavorite = useCallback((): void => {
    if (!slug || isFavoriteBusy) return;
    void toggleFavorite({
      id: movieKey,
      slug,
      title: movie.title,
      origin_name: movie.originalTitle,
      poster_url: movie.poster,
      year: movie.year,
      type: movie.source.type,
      rating: movie.rating
    });
  }, [slug, movieKey, isFavoriteBusy, toggleFavorite, movie]);

  const handleWatchlist = useCallback(async (): Promise<void> => {
    if (!movieKey || watchlistBusy) return;
    setWatchlistBusy(true);
    try {
      if (inWatchlist) {
        const result = await watchlistService.removeFromWatchlist(movieKey);
        if (result.success) setInWatchlist(false);
      } else {
        const result = await watchlistService.addToWatchlist({
          id: movieKey,
          movieId: movieKey,
          slug,
          title: movie.title,
          poster_url: movie.poster
        });
        if (result.success) setInWatchlist(true);
      }
    } finally {
      setWatchlistBusy(false);
    }
  }, [movieKey, slug, movie.title, movie.poster, inWatchlist, watchlistBusy]);

  return (
    <div
      ref={boxRef}
      key={movie.id}
      className={styles.preview}
      style={
        {
          left: `${position.left}px`,
          top: `${position.top}px`,
          '--preview-width': `${Math.round(position.width)}px`
        } as React.CSSProperties
      }
      role="dialog"
      aria-label={`Xem nhanh ${movie.title}`}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onFocus={onMouseEnter}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onMouseLeave();
      }}
    >
      {/* ── Trailer area (16:9) ─────────────────────────────────────────── */}
      <div className={styles.previewTrailer}>
        <img
          src={movie.poster}
          alt=""
          aria-hidden="true"
          className={styles.previewBackdrop}
          draggable={false}
        />

        {trailerReady && embedUrl && (
          <iframe
            ref={iframeRef}
            src={embedUrl}
            title={`Trailer ${movie.title}`}
            className={styles.previewIframe}
            loading="lazy"
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen={false}
            tabIndex={-1}
            onLoad={() => setTrailerFailed(false)}
            onError={() => setTrailerFailed(true)}
          />
        )}

        {/* Blends the trailer into the information area. */}
        <div className={styles.previewTrailerFade} aria-hidden="true" />

        {typeof movie.rating === 'number' && (
          <span className={styles.previewImdb}>
            <FaStar aria-hidden="true" /> {movie.rating.toFixed(1)}
          </span>
        )}

        <button
          type="button"
          className={styles.previewSoundBtn}
          onClick={handleToggleVolume}
          aria-label={isUnmuted ? 'Tắt âm thanh trailer' : 'Bật âm thanh trailer'}
          aria-pressed={isUnmuted}
          title={isUnmuted ? 'Tắt âm thanh trailer' : 'Bật âm thanh trailer'}
          disabled={!embedUrl}
        >
          {isUnmuted ? <FaVolumeUp aria-hidden="true" /> : <FaVolumeMute aria-hidden="true" />}
        </button>
      </div>

      {/* ── Movie information (a distinct block below the trailer) ─────── */}
      <div className={styles.previewBody}>
        <h3 className={styles.previewTitle} title={movie.title}>
          {movie.title}
        </h3>
        {movie.originalTitle && movie.originalTitle !== movie.title && (
          <p className={styles.previewOriginTitle} title={movie.originalTitle}>
            {movie.originalTitle}
          </p>
        )}

        {/* Action row: watch now, watchlist, favorite, details */}
        <div className={styles.previewActions}>
          <Link href={movie.url} className={styles.previewWatchNow}>
            <FaPlay aria-hidden="true" />
            <span>Xem ngay</span>
          </Link>

          <button
            type="button"
            className={`${styles.previewIconBtn} ${inWatchlist ? styles.previewIconBtnActive : ''}`}
            onClick={() => void handleWatchlist()}
            disabled={watchlistBusy}
            aria-label={inWatchlist ? 'Xóa khỏi danh sách xem sau' : 'Thêm vào danh sách xem sau'}
            aria-pressed={inWatchlist}
            title={inWatchlist ? 'Đã có trong danh sách xem sau' : 'Thêm vào danh sách xem sau'}
          >
            <FaPlus aria-hidden="true" />
          </button>

          <button
            type="button"
            className={`${styles.previewIconBtn} ${isFavorite ? styles.previewIconBtnActive : ''}`}
            onClick={handleFavorite}
            disabled={isFavoriteBusy}
            aria-label={isFavorite ? 'Bỏ yêu thích' : 'Yêu thích phim'}
            aria-pressed={isFavorite}
            title={isFavorite ? 'Bỏ yêu thích' : 'Yêu thích phim'}
          >
            <FaRegHeart aria-hidden="true" />
          </button>

          <Link
            href={movie.url}
            className={`${styles.previewIconBtn} ${styles.previewDetailsBtn}`}
            aria-label={`Xem chi tiết ${movie.title}`}
            title="Xem chi tiết"
          >
            <FaChevronRight aria-hidden="true" />
          </Link>
        </div>

        {/* Metadata row */}
        <div className={styles.previewMeta}>
          {typeof movie.rating === 'number' && (
            <span className={styles.previewMetaRating}>
              <FaStar aria-hidden="true" /> {movie.rating.toFixed(1)}
            </span>
          )}
          {movie.year && <span className={styles.previewMetaYear}>{movie.year}</span>}
          {movie.ageRating && <span className={styles.previewBadgeAge}>{movie.ageRating}</span>}
          {movie.quality && <span className={styles.previewBadgeQuality}>{movie.quality}</span>}
          {typeof movie.tmdbRating === 'number' && (
            <span className={styles.previewBadgeTmdb}>TMDB {movie.tmdbRating.toFixed(1)}</span>
          )}
          <span className={styles.previewEpisodeStatus}>{movie.episode}</span>
        </div>

        {/* Subtle divider between the metadata and the genres. */}
        <div className={styles.previewMetaDivider} aria-hidden="true" />

        {movie.genres.length > 0 && (
          <p className={styles.previewGenres}>
            {movie.genres.map((genre, index) => (
              <React.Fragment key={`${genre}-${index}`}>
                {index > 0 && <span aria-hidden="true"> • </span>}
                {genre}
              </React.Fragment>
            ))}
          </p>
        )}
      </div>
    </div>
  );
};

export default MovieHoverPreview;
