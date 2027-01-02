/**
 * @file FormatMovieCard.tsx
 * @description Memoized 2:3 cinema movie card with `next/image`, TMDB w342 sizing,
 * compact card footer, and animated hover Heart + Bookmark action buttons.
 */

import React, { useState, MouseEvent, memo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  FaPlay,
  FaStar,
  FaHeart,
  FaRegHeart,
  FaBookmark,
  FaRegBookmark,
  FaExclamationCircle
} from 'react-icons/fa';
import { resolveImageUrl } from '@/config/movieConfig';
import { LOCAL_DEFAULT_POSTER } from '@/config/movieFallbackConfig';
import { formatYear } from '@/utils/taxonomy';
import { cleanMovieTitle } from '@/utils/movieNormalizer';
import { getWatchProgress } from '@/utils/watchProgress';
import watchLaterService from '@/API/services/watchLaterService';
import { useFavoritesStore } from '@/stores/useFavoritesStore';
import {
  getQualityTier,
  getLanguageType,
  type QualityTier,
  type LanguageType
} from '../utils/formatHelpers';
import type { FormatMovieItem } from '../types/format.types';
import styles from '@/styles/FormatPage.module.css';

export interface FormatMovieCardProps {
  movie: FormatMovieItem;
  onPlayTrailer?: (movie: FormatMovieItem) => void;
  priority?: boolean;
}

const LOCAL_WATCH_LATER_KEY = 'user_local_watch_later';

/** Ensures TMDB poster URLs use w342 instead of original for fast LCP/bandwidth. */
const optimizePosterUrl = (url: string): string => {
  if (!url) return LOCAL_DEFAULT_POSTER;
  if (url.includes('image.tmdb.org/t/p/original/')) {
    return url.replace('/t/p/original/', '/t/p/w342/');
  }
  return url;
};

const FormatMovieCardComponent: React.FC<FormatMovieCardProps> = ({
  movie,
  onPlayTrailer,
  priority = false
}) => {
  const rawPoster = (movie.posterUrl || movie.poster_url || movie.thumbUrl || movie.thumb_url || '') as string;
  const resolved = resolveImageUrl(rawPoster) || LOCAL_DEFAULT_POSTER;
  const initialPosterSrc = optimizePosterUrl(resolved);
  const [imgSrc, setImgSrc] = useState<string>(initialPosterSrc);
  const [isImageLoaded, setIsImageLoaded] = useState<boolean>(false);

  const titleVi = cleanMovieTitle(movie.name || (movie.title as string) || 'Phim mới');
  const titleOrigin = cleanMovieTitle(movie.originName || (movie.origin_name as string) || titleVi);
  const slug = movie.slug || (movie._id as string) || (movie.id as string) || '';
  const yearText = formatYear(movie.year as string | number);

  const isFavorite = useFavoritesStore((s) => Boolean(slug) && s.favoriteSlugs.includes(slug));
  const toggleFavorite = useFavoritesStore((s) => s.toggleFavorite);

  const handleTrailerClick = (e: MouseEvent<HTMLButtonElement>): void => {
    e.preventDefault();
    e.stopPropagation();
    if (onPlayTrailer) {
      onPlayTrailer(movie);
    }
  };

  const handleToggleFavorite = (e: MouseEvent<HTMLButtonElement>): void => {
    e.preventDefault();
    e.stopPropagation();
    if (!slug) return;
    void toggleFavorite({
      _id: String(movie._id || movie.id || ''),
      id: String(movie.id || movie._id || ''),
      slug,
      name: titleVi,
      title: titleVi,
      originName: titleOrigin,
      poster_url: initialPosterSrc,
      posterUrl: initialPosterSrc,
      year: movie.year || undefined,
      quality: movie.quality ? String(movie.quality) : 'HD',
      type: movie.type === 'series' ? 'series' : 'movie'
    });
  };

  const rawEpisode = movie.episodeCurrent || movie.episode_current;
  const episodeBadgeText =
    rawEpisode &&
    typeof rawEpisode === 'string' &&
    rawEpisode.trim() &&
    !['...', '..', '.', 'null'].includes(rawEpisode.trim().toLowerCase())
      ? rawEpisode.trim()
      : null;

  const qualityTier: QualityTier = getQualityTier(movie.quality);
  const rawQuality = movie.quality ? String(movie.quality).toUpperCase() : 'FHD';
  const langLabel = movie.lang ? String(movie.lang) : 'Vietsub';
  const langType: LanguageType = getLanguageType(movie.lang);

  const rawRating = Number(
    movie.vote_average || movie.rating || (movie.tmdb as { vote_average?: number })?.vote_average || 0
  );
  const ratingText = rawRating > 0 ? rawRating.toFixed(1) : null;

  const defaultFormatName = episodeBadgeText ? 'Phim Bộ' : 'Phim Lẻ';
  const primaryGenre = Array.isArray(movie.category) && movie.category[0]?.name
    ? movie.category[0].name
    : (Array.isArray(movie.country) && movie.country[0]?.name ? movie.country[0].name : defaultFormatName);

  const [isBookmarked, setIsBookmarked] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !slug) return false;
    try {
      const saved = localStorage.getItem(LOCAL_WATCH_LATER_KEY);
      if (saved) {
        const set: string[] = JSON.parse(saved);
        return Array.isArray(set) && set.includes(slug);
      }
    } catch {
      // ignore
    }
    return false;
  });
  const [bookmarkLoading, setBookmarkLoading] = useState<boolean>(false);

  const handleToggleBookmark = async (e: MouseEvent<HTMLButtonElement>): Promise<void> => {
    e.preventDefault();
    e.stopPropagation();
    if (bookmarkLoading) return;

    setBookmarkLoading(true);
    const nextState = !isBookmarked;
    setIsBookmarked(nextState);

    try {
      const saved = localStorage.getItem(LOCAL_WATCH_LATER_KEY);
      let set: string[] = saved ? JSON.parse(saved) : [];
      if (!Array.isArray(set)) set = [];

      if (nextState) {
        if (!set.includes(slug)) set.push(slug);
      } else {
        set = set.filter((s) => s !== slug);
      }
      localStorage.setItem(LOCAL_WATCH_LATER_KEY, JSON.stringify(set));

      if (nextState) {
        await watchLaterService.addToWatchLater({
          id: movie.id,
          slug,
          title: titleVi,
          name: titleVi,
          origin_name: titleOrigin,
          poster_url: initialPosterSrc,
          quality: rawQuality,
          lang: langLabel,
          year: movie.year || undefined
        });
      } else {
        await watchLaterService.removeFromWatchLater(movie.id || slug);
      }
    } catch {
      // Graceful offline fallback
    } finally {
      setBookmarkLoading(false);
    }
  };

  const [progressPercent] = useState<number | null>(() => {
    if (typeof window === 'undefined' || !slug) return null;
    try {
      const progress = getWatchProgress(slug);
      return progress && progress.updatedAt ? 40 : null;
    } catch {
      return null;
    }
  });

  const getQualityClass = (): string => {
    switch (qualityTier) {
      case '4k': return styles.badgeQuality4k;
      case 'fhd': return styles.badgeQualityFhd;
      case 'hd': return styles.badgeQualityHd;
      case 'cam': return styles.badgeQualityCam;
      case 'trailer': return styles.badgeQualityTrailer;
      default: return styles.badgeQualityStandard;
    }
  };

  const getLanguageClass = (): string => {
    switch (langType) {
      case 'vietsub': return styles.badgeLangVietsub;
      case 'thuyet-minh': return styles.badgeLangThuyetMinh;
      case 'long-tieng': return styles.badgeLangLongTieng;
      case 'raw': return styles.badgeLangRaw;
      default: return styles.badgeLangVietsub;
    }
  };

  return (
    <Link
      href={`/movie/${slug}`}
      className={styles.movieCard}
      aria-label={`Xem phim ${titleVi}`}
    >
      <div className={styles.posterWrapper}>
        <Image
          src={imgSrc}
          alt={titleVi}
          fill
          sizes="(max-width: 575px) 48vw, (max-width: 991px) 31vw, (max-width: 1199px) 23vw, 15vw"
          priority={priority}
          loading={priority ? undefined : 'lazy'}
          className={`${styles.posterImg} ${isImageLoaded ? styles.posterImgLoaded : ''}`}
          onLoad={() => setIsImageLoaded(true)}
          onError={() => {
            if (imgSrc !== LOCAL_DEFAULT_POSTER) {
              setImgSrc(LOCAL_DEFAULT_POSTER);
            }
            setIsImageLoaded(true);
          }}
        />

        <div className={styles.bottomFade} aria-hidden="true" />

        {/* Top-left Badges: Quality Tier & Language */}
        <div className={styles.badgesTopLeft}>
          <span className={`${styles.badgeQuality} ${getQualityClass()}`}>
            {(qualityTier === 'cam' || qualityTier === 'trailer') && (
              <FaExclamationCircle aria-hidden="true" style={{ marginRight: '3px' }} />
            )}
            {rawQuality}
          </span>
          {langLabel && (
            <span className={`${styles.badgeLang} ${getLanguageClass()}`}>
              {langLabel}
            </span>
          )}
        </div>

        {/* Animated Hover Action Buttons: Favorite (Heart) & Watch Later (Bookmark) */}
        <div className={styles.cardActionStack}>
          <button
            type="button"
            className={`${styles.cardActionBtn} ${isFavorite ? styles.cardActionBtnFavActive : ''}`}
            onClick={handleToggleFavorite}
            aria-label={isFavorite ? 'Bỏ yêu thích' : 'Yêu thích phim'}
            title={isFavorite ? 'Đã yêu thích' : 'Yêu thích'}
          >
            {isFavorite ? (
              <FaHeart aria-hidden="true" style={{ fontSize: '0.82rem' }} />
            ) : (
              <FaRegHeart aria-hidden="true" style={{ fontSize: '0.82rem' }} />
            )}
          </button>

          <button
            type="button"
            className={`${styles.cardActionBtn} ${isBookmarked ? styles.cardActionBtnActive : ''}`}
            onClick={handleToggleBookmark}
            aria-label={isBookmarked ? 'Bỏ lưu khỏi danh sách xem sau' : 'Lưu vào danh sách xem sau'}
            title={isBookmarked ? 'Đã lưu xem sau' : 'Lưu xem sau'}
          >
            {isBookmarked ? (
              <FaBookmark aria-hidden="true" style={{ fontSize: '0.82rem' }} />
            ) : (
              <FaRegBookmark aria-hidden="true" style={{ fontSize: '0.82rem' }} />
            )}
          </button>
        </div>

        {/* Thin Watch Progress Bar */}
        {progressPercent !== null && (
          <div className={styles.progressBarTrack} title={`Đã xem ${progressPercent}%`}>
            <div
              className={styles.progressBarFill}
              style={{ width: `${progressPercent}%` }}
              aria-hidden="true"
            />
          </div>
        )}

        {/* Centered Cinema Play Icon on Hover */}
        <div className={styles.playOverlay}>
          <button
            type="button"
            className={styles.trailerPlayActionBtn}
            onClick={handleTrailerClick}
            aria-label={`Phát phim ${titleVi}`}
          >
            <div className={styles.playCircle}>
              <FaPlay className={styles.playIcon} aria-hidden="true" />
            </div>
          </button>
        </div>
      </div>

      {/* Compact Card Content Body */}
      <div className={styles.cardBody}>
        <h3 className={styles.movieTitle} title={titleVi}>
          {titleVi}
        </h3>
        {titleOrigin && titleOrigin !== titleVi && (
          <p className={styles.movieSubTitle} title={titleOrigin}>
            {titleOrigin}
          </p>
        )}

        <div className={styles.cardFooterMeta}>
          <div className={styles.metaLeft}>
            <span className={styles.metaYear}>{yearText || '2026'}</span>
            <span className={styles.metaCategory}> • {primaryGenre}</span>
          </div>
          {ratingText && (
            <span className={styles.metaRating} title={`Điểm đánh giá: ${ratingText}/10`}>
              <FaStar className={styles.ratingStarIcon} aria-hidden="true" />
              <span>{ratingText}</span>
            </span>
          )}
        </div>
      </div>
    </Link>
  );
};

export const FormatMovieCard = memo(FormatMovieCardComponent);
export default FormatMovieCard;
