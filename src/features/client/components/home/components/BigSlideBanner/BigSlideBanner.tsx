/**
 * @file BigSlideBanner.tsx
 * @description Editorial Anime Spotlight showcase inspired by modern cinema UI:
 * warm gold origin title, outlined year/episode badges, genre chips, airy synopsis
 * spacing, circular gold Play CTA + Favorite/Detail/Trailer pill, 3D stacked poster deck,
 * and centered bottom mini-poster strip with active white ring.
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import Skeleton from '@/features/shared/components/UI/Skeleton';
import SectionHeader from '@/features/shared/components/MovieSection/SectionHeader';
import { useFavoritesStore } from '@/stores/useFavoritesStore';
import styles from './BigSlideBanner.module.css';
import {
  pickImageSrc,
  BACKDROP_FIELDS,
  POSTER_FIELDS,
  THUMB_FIELDS,
  FALLBACK_BACKDROP,
  FALLBACK_POSTER
} from '@/utils/imageSource';
import { hasValidTrailer } from '@/utils/trailer';
import { formatYear, getTaxonomyName } from '@/utils/taxonomy';

/** A raw movie coming from the API. The shape is loose. */
export type SpotlightMovie = Record<string, unknown> & {
  _id?: string;
  id?: string;
  slug?: string;
  name?: string;
  origin_name?: string;
  rating?: number | string;
  quality?: string;
  lang?: string;
  year?: number | string;
  time?: string;
  content?: string;
  status?: string;
  type?: string;
  episode_current?: string;
  episode_total?: string | number;
  poster_url?: string;
  thumb_url?: string;
  backdrop_url?: string;
};

/** Props for BigSlideBanner */
export interface BigSlideBannerProps {
  movies?: SpotlightMovie[];
  loading?: boolean;
  onPlayTrailer?: (movie: SpotlightMovie) => void;
  title?: string;
  badge?: string;
  viewAllHref?: string;
  autoPlayInterval?: number;
}

/** Extracts up to 4 clean genre names from a movie's category/categories array. */
const extractGenreLabels = (movie: SpotlightMovie): string[] => {
  const raw = Array.isArray(movie.categories) && movie.categories.length > 0
    ? movie.categories
    : Array.isArray(movie.category)
      ? movie.category
      : [];

  const names = raw
    .map((item) => (typeof item === 'string' ? item.trim() : getTaxonomyName(item)))
    .filter((name) => Boolean(name));

  return names.length > 0 ? names.slice(0, 4) : ['Hoạt Hình'];
};

/** Formats episode badge text cleanly without placeholder artifacts. */
const resolveEpisodeBadge = (movie: SpotlightMovie): string => {
  const rawCurrent = typeof movie.episode_current === 'string' ? movie.episode_current.trim() : '';
  const rawTotal = movie.episode_total !== undefined && movie.episode_total !== null
    ? String(movie.episode_total).trim()
    : '';

  if (movie.type === 'single' || rawTotal === '1') {
    return 'Tập Full';
  }
  if (rawCurrent && !/^[?.…\s]+$/.test(rawCurrent)) {
    return rawCurrent.toLowerCase().startsWith('tập') || rawCurrent.toLowerCase().includes('hoàn')
      ? rawCurrent
      : `Tập ${rawCurrent}`;
  }
  if (rawTotal && !/^[?.…\s]+$/.test(rawTotal)) {
    return `Tập ${rawTotal}`;
  }
  return 'Đang cập nhật';
};

/** Skeleton loading placeholder for BigSlideBanner */
export const BigSlideBannerSkeleton: React.FC<{ title?: string }> = ({ title = 'Tiêu Điểm Anime' }) => (
  <section className={styles.bigSlideSection} aria-label="Đang tải anime tiêu điểm">
    {title && (
      <SectionHeader
        title={title}
        viewAllHref="/genre/hoat-hinh"
        viewAllText="Xem tất cả anime"
      />
    )}
    <div className={styles.bigSlideContainer} style={{ minHeight: '460px', padding: '2.5rem' }}>
      <div className={styles.slideInnerGrid}>
        <div className={styles.contentBox}>
          <Skeleton width="340px" height="36px" borderRadius="8px" />
          <div style={{ margin: '0.65rem 0 1rem' }}>
            <Skeleton width="240px" height="18px" borderRadius="4px" />
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
            <Skeleton width="64px" height="26px" borderRadius="6px" />
            <Skeleton width="76px" height="26px" borderRadius="6px" />
          </div>
          <Skeleton width="100%" height="64px" borderRadius="8px" />
          <div style={{ display: 'flex', gap: '0.8rem', marginTop: '1.5rem' }}>
            <Skeleton width="52px" height="52px" borderRadius="50%" />
            <Skeleton width="110px" height="46px" borderRadius="999px" />
          </div>
        </div>
        <div className={styles.deckStage}>
          <Skeleton width="225px" height="330px" borderRadius="14px" />
        </div>
      </div>
    </div>
  </section>
);

const BigSlideBanner: React.FC<BigSlideBannerProps> = ({
  movies = [],
  loading = false,
  onPlayTrailer,
  title = 'Tiêu Điểm Anime',
  viewAllHref = '/genre/hoat-hinh',
  autoPlayInterval = 7000
}) => {
  const rawMovies: SpotlightMovie[] = Array.isArray(movies) ? movies : [];

  const displayMovies = useMemo(
    () => rawMovies.filter((m) => hasValidTrailer(m as never)),
    [rawMovies]
  );

  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [backdropSrc, setBackdropSrc] = useState<string>(FALLBACK_BACKDROP);
  const [posterSrc, setPosterSrc] = useState<string>(FALLBACK_POSTER);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const visibleSlides = useMemo(() => displayMovies.slice(0, 12), [displayMovies]);
  const totalSlides = visibleSlides.length;

  const safeIndex = totalSlides === 0 ? 0 : Math.min(currentIndex, totalSlides - 1);
  const currentMovie: SpotlightMovie | undefined = visibleSlides[safeIndex] || visibleSlides[0];

  const currentSlug = String(currentMovie?.slug || currentMovie?._id || '');
  const isFavorited = useFavoritesStore((s) => Boolean(currentSlug) && s.favoriteSlugs.includes(currentSlug));
  const toggleFavorite = useFavoritesStore((s) => s.toggleFavorite);
  const isSlugBusy = useFavoritesStore((s) => s.isSlugBusy);

  // Resolve sharp poster & ambient backdrop sources whenever active slide changes.
  useEffect(() => {
    if (!currentMovie) {
      setBackdropSrc(FALLBACK_BACKDROP);
      setPosterSrc(FALLBACK_POSTER);
      return;
    }

    setBackdropSrc(
      pickImageSrc(currentMovie as Record<string, unknown>, BACKDROP_FIELDS, FALLBACK_BACKDROP)
    );
    setPosterSrc(
      pickImageSrc(currentMovie as Record<string, unknown>, POSTER_FIELDS, FALLBACK_POSTER)
    );
  }, [currentMovie]);

  // Smooth auto-play rotation
  useEffect(() => {
    if (totalSlides <= 1) return;

    if (isPaused) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    timerRef.current = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % totalSlides);
    }, autoPlayInterval);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [safeIndex, isPaused, totalSlides, autoPlayInterval]);

  const handleSelectSlide = (index: number): void => {
    if (totalSlides === 0) return;
    const clamped = ((index % totalSlides) + totalSlides) % totalSlides;
    setCurrentIndex(clamped);
  };

  const handleToggleFavorite = async (): Promise<void> => {
    if (!currentMovie || !currentSlug || isSlugBusy(currentSlug)) return;
    const parsedYear = typeof currentMovie.year === 'number' ? currentMovie.year : Number(currentMovie.year);
    await toggleFavorite({
      id: String(currentMovie._id || currentMovie.id || ''),
      slug: currentSlug,
      title: getTaxonomyName(currentMovie.name),
      name: getTaxonomyName(currentMovie.name),
      origin_name: getTaxonomyName(currentMovie.origin_name),
      poster_url: posterSrc,
      posterUrl: posterSrc,
      thumb_url: posterSrc,
      thumbUrl: posterSrc,
      quality: getTaxonomyName(currentMovie.quality, 'HD'),
      year: Number.isFinite(parsedYear) && parsedYear > 0 ? parsedYear : undefined
    });
  };

  if (loading && !currentMovie) {
    return <BigSlideBannerSkeleton title={title} />;
  }

  if (!currentMovie) return null;

  const movieName = getTaxonomyName(currentMovie.name);
  const movieOrigin = currentMovie.origin_name ? getTaxonomyName(currentMovie.origin_name) : '';
  const movieQuality = getTaxonomyName(currentMovie.quality, 'HD');
  const movieYear = formatYear(currentMovie.year, 2026);
  const episodeLabel = resolveEpisodeBadge(currentMovie);
  const genreLabels = extractGenreLabels(currentMovie);
  const encodedSlug = encodeURIComponent(currentSlug);
  const synopsisText =
    typeof currentMovie.content === 'string' && currentMovie.content.trim()
      ? currentMovie.content.trim()
      : 'Khám phá bộ anime nổi bật với hình ảnh sắc nét và âm thanh sống động ngay hôm nay.';

  return (
    <section className={styles.bigSlideSection} aria-label="Tiêu Điểm Anime">
      {title && (
        <SectionHeader
          title={title}
          viewAllHref={viewAllHref}
          viewAllText="Xem tất cả anime"
        />
      )}

      <div
        className={styles.bigSlideContainer}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
      >
        <div className={styles.backdropLayer} aria-hidden="true">
          {/* Right-Anchored Artwork Stage (seamless left-fade blend into dark editorial panel) */}
          <div className={styles.artworkStage}>
            <img
              key={`art-${currentMovie._id || currentMovie.slug}`}
              src={backdropSrc !== FALLBACK_BACKDROP ? backdropSrc : posterSrc}
              alt=""
              className={styles.stageArtworkImg}
              onError={() => {
                if (backdropSrc !== posterSrc) {
                  setBackdropSrc(posterSrc);
                } else {
                  setBackdropSrc(FALLBACK_BACKDROP);
                }
              }}
            />
          </div>
          <div className={styles.overlayGradient} aria-hidden="true" />
          <div className={styles.halftoneOverlay} aria-hidden="true" />
        </div>

        {/* Left Editorial Column */}
        <div className={styles.stageContentWrap}>
          <div className={styles.contentBox}>
            <h2 className={styles.title}>{movieName}</h2>

            {movieOrigin && movieOrigin.toLowerCase() !== movieName.toLowerCase() && (
              <div className={styles.originTitle}>{movieOrigin}</div>
            )}

            {/* Row 1: Outlined Year & Episode Badges + Quality */}
            <div className={styles.outlineMetaRow}>
              <span className={styles.outlineBadge}>{movieYear}</span>
              <span className={styles.outlineBadge}>{episodeLabel}</span>
              <span className={styles.qualityTag}>{movieQuality}</span>
            </div>

            {/* Row 2: Genre Chips */}
            <div className={styles.genreRow}>
              {genreLabels.map((genre) => (
                <span key={genre} className={styles.genreChip}>
                  {genre}
                </span>
              ))}
            </div>

            {/* Row 3: Airy Multi-line Synopsis */}
            <p className={styles.synopsis}>{synopsisText}</p>

            {/* Row 4: Gold Circular Play + Grouped Favorite/Detail Pill + Trailer */}
            <div className={styles.actions}>
              <Link
                href={`/movie/${encodedSlug}/watch`}
                className={styles.btnPlayCircle}
                aria-label={`Xem ngay ${movieName}`}
                title="Xem phim ngay"
              >
                <i className="fas fa-play" aria-hidden="true" />
              </Link>

              <div className={styles.actionPillGroup}>
                <button
                  type="button"
                  className={`${styles.pillActionBtn} ${isFavorited ? styles.pillActionFavActive : ''}`}
                  onClick={handleToggleFavorite}
                  aria-pressed={isFavorited}
                  aria-label={isFavorited ? 'Bỏ yêu thích' : 'Thêm vào yêu thích'}
                  title={isFavorited ? 'Đã yêu thích' : 'Yêu thích'}
                >
                  <i className={isFavorited ? 'fas fa-heart' : 'far fa-heart'} aria-hidden="true" />
                </button>
                <span className={styles.pillDivider} aria-hidden="true" />
                <Link
                  href={`/movie/${encodedSlug}`}
                  className={styles.pillActionBtn}
                  aria-label={`Chi tiết phim ${movieName}`}
                  title="Thông tin chi tiết"
                >
                  <i className="fas fa-exclamation-circle" aria-hidden="true" />
                </Link>
              </div>

              {onPlayTrailer && (
                <button
                  type="button"
                  className={styles.btnTrailer}
                  onClick={() => onPlayTrailer(currentMovie)}
                >
                  <i className="fas fa-film" aria-hidden="true" />
                  <span>Trailer</span>
                </button>
              )}
            </div>
          </div>

        </div>

      </div>

      {/* Centered Bottom Mini-Poster Strip straddling the bottom border */}
      {totalSlides > 1 && (
        <div
          className={styles.bottomPosterStripWrap}
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
        >
          <div className={styles.posterStrip} role="tablist" aria-label="Chọn anime tiêu điểm">
            {visibleSlides.map((movie, idx) => {
              const isActive = idx === safeIndex;
              const thumbTitle = getTaxonomyName(movie.name);
              return (
                <button
                  key={movie._id || movie.slug || String(idx)}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`${styles.stripPosterBtn} ${isActive ? styles.stripPosterActive : ''}`}
                  onClick={() => handleSelectSlide(idx)}
                  title={thumbTitle}
                  aria-label={thumbTitle}
                >
                  <img
                    src={pickImageSrc(
                      movie as Record<string, unknown>,
                      THUMB_FIELDS,
                      FALLBACK_POSTER
                    )}
                    alt=""
                    className={styles.stripPosterImg}
                    loading="lazy"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = FALLBACK_POSTER;
                    }}
                  />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};

export default BigSlideBanner;
