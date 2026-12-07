/**
 * @file TheaterSpotlightSlider.tsx
 * @description Horizontal widescreen-backdrop + overlapping vertical poster-inset slider
 * inspired by the "Mãn Nhãn với Phim Chiếu Rạp" reference section.
 */

import React, { useRef, useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import Skeleton from '@/features/shared/components/UI/Skeleton';
import {
  pickImageSrc,
  BACKDROP_FIELDS,
  POSTER_FIELDS,
  FALLBACK_BACKDROP,
  FALLBACK_POSTER
} from '@/utils/imageSource';
import { formatYear, getTaxonomyName } from '@/utils/taxonomy';
import styles from './TheaterSpotlightSlider.module.css';

export type TheaterMovie = Record<string, unknown> & {
  _id?: string;
  id?: string;
  slug?: string;
  name?: string;
  origin_name?: string;
  originName?: string;
  quality?: string;
  lang?: string;
  language?: string;
  year?: number | string;
  time?: string;
  duration?: string | number;
  durationMinutes?: number;
  backdrop_url?: string;
  poster_url?: string;
  thumb_url?: string;
};

export interface TheaterSpotlightSliderProps {
  title?: string;
  viewAllHref?: string;
  movies?: TheaterMovie[];
  loading?: boolean;
}

/** Parses language badges (`P.Đề`, `T.Minh`, `L.Tiếng`) from movie `lang` / `language`. */
const resolveLanguageBadges = (movie: TheaterMovie): Array<{ label: string; variant: 'sub' | 'dub' | 'voice' }> => {
  const raw = `${getTaxonomyName(movie.lang)} ${getTaxonomyName(movie.language)}`.toLowerCase();
  const badges: Array<{ label: string; variant: 'sub' | 'dub' | 'voice' }> = [];

  if (raw.includes('vietsub') || raw.includes('subbed') || raw.includes('phụ đề') || !raw.trim()) {
    badges.push({ label: 'P.Đề', variant: 'sub' });
  }
  if (raw.includes('thuyết minh') || raw.includes('voiceover')) {
    badges.push({ label: 'T.Minh', variant: 'voice' });
  }
  if (raw.includes('lồng tiếng') || raw.includes('dubbed')) {
    badges.push({ label: 'L.Tiếng', variant: 'dub' });
  }

  return badges.length > 0 ? badges : [{ label: 'P.Đề', variant: 'sub' }];
};

/** Formats movie duration into compact `2h 17m` or fallback label. */
const formatCompactDuration = (movie: TheaterMovie): string => {
  if (typeof movie.durationMinutes === 'number' && movie.durationMinutes > 0) {
    const h = Math.floor(movie.durationMinutes / 60);
    const m = movie.durationMinutes % 60;
    return h > 0 ? (m > 0 ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
  }
  const raw = String(movie.time || movie.duration || '').trim();
  const minsMatch = raw.match(/(\d+)\s*(?:phút|p|min)/i);
  if (minsMatch) {
    const totalMins = parseInt(minsMatch[1], 10);
    if (Number.isFinite(totalMins) && totalMins > 0) {
      const h = Math.floor(totalMins / 60);
      const m = totalMins % 60;
      return h > 0 ? (m > 0 ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
    }
  }
  return raw && !/^[?.…]+$/.test(raw) ? raw : 'Full HD';
};

export const TheaterSpotlightSliderSkeleton: React.FC<{ title?: string }> = ({
  title = 'Mãn Nhãn với Phim Chiếu Rạp'
}) => (
  <section className={styles.sectionWrapper} aria-label="Đang tải phim chiếu rạp">
    <div className={styles.rowHeader}>
      <h2 className={styles.categoryName}>{title}</h2>
    </div>
    <div className={styles.skeletonTrack}>
      {Array.from({ length: 4 }).map((_, idx) => (
        <div key={idx} className={styles.skeletonCard}>
          <Skeleton width="100%" height="186px" borderRadius="12px" />
          <div style={{ display: 'flex', gap: '12px', marginTop: '10px', padding: '0 8px' }}>
            <Skeleton width="72px" height="104px" borderRadius="8px" />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '6px' }}>
              <Skeleton width="85%" height="16px" borderRadius="4px" />
              <Skeleton width="65%" height="13px" borderRadius="4px" />
              <Skeleton width="55%" height="12px" borderRadius="4px" />
            </div>
          </div>
        </div>
      ))}
    </div>
  </section>
);

const TheaterSpotlightSlider: React.FC<TheaterSpotlightSliderProps> = ({
  title = 'Mãn Nhãn với Phim Chiếu Rạp',
  viewAllHref = '/browse/movies',
  movies = [],
  loading = false
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [canScrollPrev, setCanScrollPrev] = useState<boolean>(false);
  const [canScrollNext, setCanScrollNext] = useState<boolean>(true);

  const items = Array.isArray(movies) ? movies.slice(0, 16) : [];

  const updateScrollButtons = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanScrollPrev(el.scrollLeft > 8);
    setCanScrollNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    updateScrollButtons();
    window.addEventListener('resize', updateScrollButtons);
    return () => window.removeEventListener('resize', updateScrollButtons);
  }, [items.length, updateScrollButtons]);

  const handleSlide = (direction: 'prev' | 'next'): void => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(320, el.clientWidth * 0.78);
    el.scrollBy({ left: direction === 'next' ? step : -step, behavior: 'smooth' });
  };

  if (loading && items.length === 0) {
    return <TheaterSpotlightSliderSkeleton title={title} />;
  }

  if (items.length === 0) return null;

  return (
    <section className={styles.sectionWrapper} aria-label={title}>
      <div className={styles.rowHeader}>
        <h2 className={styles.categoryName}>{title}</h2>
        <Link href={viewAllHref} className={styles.moreLink}>
          <span>Xem thêm</span>
          <i className="fas fa-chevron-right" aria-hidden="true" />
        </Link>
      </div>

      <div className={styles.sliderViewport}>
        <button
          type="button"
          className={`${styles.navBtn} ${styles.navPrev}`}
          onClick={() => handleSlide('prev')}
          disabled={!canScrollPrev}
          aria-label="Xem trước"
        >
          <i className="fas fa-chevron-left" aria-hidden="true" />
        </button>

        <div
          ref={trackRef}
          className={styles.sliderTrack}
          onScroll={updateScrollButtons}
        >
          {items.map((movie, idx) => {
            const slug = String(movie.slug || movie._id || movie.id || '');
            const href = `/movie/${encodeURIComponent(slug)}`;
            const titleVi = getTaxonomyName(movie.name) || 'Phim Chiếu Rạp';
            const titleOrigin = getTaxonomyName(movie.origin_name || movie.originName) || '';
            const backdropSrc = pickImageSrc(movie as Record<string, unknown>, BACKDROP_FIELDS, FALLBACK_BACKDROP);
            const posterSrc = pickImageSrc(movie as Record<string, unknown>, POSTER_FIELDS, FALLBACK_POSTER);
            const langBadges = resolveLanguageBadges(movie);
            const qualityLabel = getTaxonomyName(movie.quality, 'HD');
            const yearLabel = formatYear(movie.year, 2026);
            const durationLabel = formatCompactDuration(movie);

            return (
              <article key={slug || String(idx)} className={styles.slideCard}>
                <Link href={href} className={styles.backdropLink} aria-label={titleVi}>
                  <img
                    src={backdropSrc}
                    alt={titleVi}
                    className={styles.backdropImg}
                    loading="lazy"
                    onError={(e) => {
                      const img = e.currentTarget as HTMLImageElement;
                      img.onerror = null;
                      img.src = FALLBACK_BACKDROP;
                    }}
                  />
                  <div className={styles.backdropFade} aria-hidden="true" />

                  <div className={styles.pinGroup}>
                    {langBadges.map((b) => (
                      <span
                        key={b.label}
                        className={`${styles.pinBadge} ${
                          b.variant === 'voice'
                            ? styles.pinVoice
                            : b.variant === 'dub'
                              ? styles.pinDub
                              : styles.pinSub
                        }`}
                      >
                        {b.label}
                      </span>
                    ))}
                  </div>
                </Link>

                <div className={styles.cardBottomRow}>
                  <Link href={href} className={styles.insetPosterLink} tabIndex={-1} aria-hidden="true">
                    <img
                      src={posterSrc}
                      alt=""
                      className={styles.insetPosterImg}
                      loading="lazy"
                      onError={(e) => {
                        const img = e.currentTarget as HTMLImageElement;
                        img.onerror = null;
                        img.src = FALLBACK_POSTER;
                      }}
                    />
                  </Link>

                  <div className={styles.infoCol}>
                    <h3 className={styles.movieTitle}>
                      <Link href={href} title={titleVi}>
                        {titleVi}
                      </Link>
                    </h3>
                    {titleOrigin && titleOrigin.toLowerCase() !== titleVi.toLowerCase() && (
                      <p className={styles.aliasTitle} title={titleOrigin}>
                        {titleOrigin}
                      </p>
                    )}
                    <div className={styles.infoLine}>
                      <span className={styles.tagStrong}>{qualityLabel}</span>
                      <span className={styles.dot} aria-hidden="true" />
                      <span>{yearLabel}</span>
                      <span className={styles.dot} aria-hidden="true" />
                      <span>{durationLabel}</span>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        <button
          type="button"
          className={`${styles.navBtn} ${styles.navNext}`}
          onClick={() => handleSlide('next')}
          disabled={!canScrollNext}
          aria-label="Xem tiếp"
        >
          <i className="fas fa-chevron-right" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
};

export default TheaterSpotlightSlider;
