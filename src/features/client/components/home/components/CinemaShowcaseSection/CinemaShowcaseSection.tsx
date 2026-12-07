/**
 * @file CinemaShowcaseSection.tsx
 * @description "Phim Điện Ảnh Mới" showcase section featuring a 4-column
 * alternating-direction scrolling poster wall background, interactive filter tabs
 * (`Tất cả`, `Chiếu Rạp`, `Phim Lẻ Mới`), pause/play motion toggle, and a
 * horizontal poster card slider.
 */

import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import Link from 'next/link';
import Skeleton from '@/features/shared/components/UI/Skeleton';
import {
  pickImageSrc,
  POSTER_FIELDS,
  FALLBACK_POSTER
} from '@/utils/imageSource';
import { formatYear, getTaxonomyName } from '@/utils/taxonomy';
import styles from './CinemaShowcaseSection.module.css';

export type CinemaShowcaseMovie = Record<string, unknown> & {
  _id?: string;
  id?: string;
  slug?: string;
  name?: string;
  origin_name?: string;
  originName?: string;
  quality?: string;
  year?: number | string;
  type?: string;
  isCinemaMovie?: boolean;
  chieurap?: boolean;
  episode_current?: string;
  episodeCurrent?: string;
  poster_url?: string;
  thumb_url?: string;
};

export interface CinemaShowcaseSectionProps {
  movies?: CinemaShowcaseMovie[];
  loading?: boolean;
  exploreHref?: string;
}

type FilterTabId = 'all' | 'theater' | 'single';

const FILTER_TABS: Array<{ id: FilterTabId; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'theater', label: 'Chiếu Rạp' },
  { id: 'single', label: 'Phim Lẻ Mới' }
];

export const CinemaShowcaseSkeleton: React.FC = () => (
  <section className={styles.showcaseSection} aria-label="Đang tải Phim Điện Ảnh Mới">
    <div className={styles.showcaseCard}>
      <div className={styles.innerContent}>
        <div className={styles.leftColumn}>
          <Skeleton width="240px" height="36px" borderRadius="8px" />
          <div style={{ marginTop: '12px' }}>
            <Skeleton width="100%" height="44px" borderRadius="8px" />
          </div>
          <div style={{ marginTop: '16px' }}>
            <Skeleton width="250px" height="38px" borderRadius="999px" />
          </div>
          <div style={{ marginTop: '18px' }}>
            <Skeleton width="160px" height="42px" borderRadius="999px" />
          </div>
        </div>
        <div className={styles.rightSliderWrap}>
          <div className={styles.skeletonRow}>
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} width="144px" height="216px" borderRadius="10px" />
            ))}
          </div>
        </div>
      </div>
    </div>
  </section>
);

const CinemaShowcaseSection: React.FC<CinemaShowcaseSectionProps> = ({
  movies = [],
  loading = false,
  exploreHref = '/browse/movies'
}) => {
  const [activeTab, setActiveTab] = useState<FilterTabId>('all');
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState<boolean>(false);
  const [canNext, setCanNext] = useState<boolean>(true);

  const safeMovies = useMemo(
    () => (Array.isArray(movies) ? movies : []),
    [movies]
  );

  const filteredMovies = useMemo(() => {
    if (activeTab === 'theater') {
      const theater = safeMovies.filter(
        (m) => Boolean(m.isCinemaMovie || m.chieurap)
      );
      return (theater.length > 0 ? theater : safeMovies).slice(0, 14);
    }
    if (activeTab === 'single') {
      const singles = safeMovies.filter((m) => m.type === 'single');
      return (singles.length > 0 ? singles : safeMovies).slice(0, 14);
    }
    return safeMovies.slice(0, 14);
  }, [safeMovies, activeTab]);

  // Build 4 columns of posters for the animated background wall
  const wallColumns = useMemo(() => {
    const pool = safeMovies.slice(0, 16);
    if (pool.length === 0) return [[], [], [], []];
    const cols: CinemaShowcaseMovie[][] = [[], [], [], []];
    for (let i = 0; i < 16; i++) {
      cols[i % 4].push(pool[i % pool.length]);
    }
    return cols;
  }, [safeMovies]);

  const updateScrollButtons = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanPrev(el.scrollLeft > 6);
    setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 6);
  }, []);

  useEffect(() => {
    updateScrollButtons();
  }, [filteredMovies, updateScrollButtons]);

  const handleSlide = (dir: 'prev' | 'next'): void => {
    const el = trackRef.current;
    if (!el) return;
    const delta = Math.max(260, el.clientWidth * 0.72);
    el.scrollBy({ left: dir === 'next' ? delta : -delta, behavior: 'smooth' });
  };

  if (loading && safeMovies.length === 0) {
    return <CinemaShowcaseSkeleton />;
  }

  if (safeMovies.length === 0) return null;

  const activeTabIndex = FILTER_TABS.findIndex((t) => t.id === activeTab);

  return (
    <section aria-label="Phim Điện Ảnh Mới" className={styles.showcaseSection}>
      <div className={styles.showcaseCard}>
        {/* Base Gradient */}
        <div aria-hidden="true" className={styles.baseGradient} />

        {/* 4-Column Alternating Scrolling Poster Wall */}
        <div aria-hidden="true" className={styles.wallLayer}>
          <div className={styles.wallMaskHorizontal}>
            <div className={styles.wallGrid}>
              {wallColumns.map((colItems, colIdx) => {
                const isDown = colIdx % 2 === 1;
                const duplicated = [...colItems, ...colItems];
                return (
                  <div
                    key={colIdx}
                    className={`${styles.wallCol} ${colIdx === 2 ? styles.wallColTablet : ''} ${colIdx === 3 ? styles.wallColDesktop : ''}`}
                  >
                    <div
                      className={`${styles.wallTrack} ${isDown ? styles.animColDown : styles.animColUp} ${isPaused ? styles.animPaused : ''}`}
                      style={{ animationDuration: `${44 + colIdx * 4}s` }}
                    >
                      {duplicated.map((m, idx) => (
                        <div key={`${colIdx}-${idx}`} className={styles.wallPosterItem}>
                          <img
                            src={pickImageSrc(m as Record<string, unknown>, POSTER_FIELDS, FALLBACK_POSTER)}
                            alt=""
                            loading="lazy"
                            className={styles.wallPosterImg}
                            onError={(e) => {
                              const img = e.currentTarget as HTMLImageElement;
                              img.onerror = null;
                              img.src = FALLBACK_POSTER;
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom Vignette */}
        <div aria-hidden="true" className={styles.bottomFade} />

        {/* Foreground Content */}
        <div className={styles.innerContent}>
          {/* Left Editorial Controls */}
          <div className={styles.leftColumn}>
            <h2 className={styles.heading}>
              Phim <span className={styles.headingHighlight}>Điện Ảnh Mới</span>
            </h2>

            <p className={styles.description}>
              Tuyển chọn những tác phẩm điện ảnh xuất sắc, bom tấn chiếu rạp và phim lẻ đặc sắc mới nhất.
            </p>

            <div className={styles.featureMeta}>
              <span className={styles.featureStrong}>Full HD &amp; 4K</span>
              <span className={styles.metaDot} aria-hidden="true">•</span>
              <span>Vietsub &amp; Thuyết minh</span>
              <span className={styles.metaDot} aria-hidden="true">•</span>
              <span>Cập nhật mỗi ngày</span>
            </div>

            {/* Filter Pill Tabs */}
            <div className={styles.tabsShell} role="tablist" aria-label="Lọc phim điện ảnh">
              {FILTER_TABS.map((tab, idx) => {
                const isActive = idx === activeTabIndex;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`${styles.tabBtn} ${isActive ? styles.tabBtnActive : ''}`}
                    onClick={() => {
                      setActiveTab(tab.id);
                      trackRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Explore CTA + Motion Pause/Play */}
            <div className={styles.ctaRow}>
              <Link href={exploreHref} className={styles.exploreBtn}>
                <span>Khám phá ngay</span>
                <i className="fas fa-arrow-right" aria-hidden="true" />
              </Link>

              <button
                type="button"
                className={styles.pauseBtn}
                onClick={() => setIsPaused((p) => !p)}
                aria-label={isPaused ? 'Tiếp tục chuyển động' : 'Tạm dừng chuyển động'}
                title={isPaused ? 'Tiếp tục' : 'Tạm dừng'}
              >
                <i className={isPaused ? 'fas fa-play' : 'fas fa-pause'} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Right Movie Poster Slider */}
          <div className={styles.rightSliderWrap}>
            <button
              type="button"
              className={`${styles.sliderArrow} ${styles.sliderPrev}`}
              onClick={() => handleSlide('prev')}
              disabled={!canPrev}
              aria-label="Phim trước"
            >
              <i className="fas fa-chevron-left" aria-hidden="true" />
            </button>

            <div
              ref={trackRef}
              className={styles.cardsTrack}
              onScroll={updateScrollButtons}
            >
              {filteredMovies.map((movie, idx) => {
                const slug = String(movie.slug || movie._id || movie.id || '');
                const href = `/movie/${encodeURIComponent(slug)}`;
                const titleVi = getTaxonomyName(movie.name) || 'Phim mới';
                const titleOrigin = getTaxonomyName(movie.origin_name || movie.originName) || '';
                const posterSrc = pickImageSrc(movie as Record<string, unknown>, POSTER_FIELDS, FALLBACK_POSTER);
                const qualityLabel = getTaxonomyName(movie.quality, 'FHD');
                const yearLabel = formatYear(movie.year, 2026);
                const rawEp = String(movie.episode_current || movie.episodeCurrent || '').trim();
                const statusBadge =
                  movie.type === 'single' || !rawEp || /^[?.…\s]+$/.test(rawEp)
                    ? 'Full'
                    : rawEp;

                return (
                  <Link
                    key={slug || String(idx)}
                    href={href}
                    className={styles.posterCard}
                    draggable={false}
                  >
                    <img
                      src={posterSrc}
                      alt={titleVi}
                      loading="lazy"
                      draggable={false}
                      className={styles.posterImg}
                      onError={(e) => {
                        const img = e.currentTarget as HTMLImageElement;
                        img.onerror = null;
                        img.src = FALLBACK_POSTER;
                      }}
                    />

                    <span className={styles.qualityPill}>{qualityLabel}</span>

                    <div className={styles.cardOverlayInfo}>
                      <h3 className={styles.cardTitle} title={titleVi}>{titleVi}</h3>
                      {titleOrigin && titleOrigin.toLowerCase() !== titleVi.toLowerCase() && (
                        <p className={styles.cardOrigin} title={titleOrigin}>{titleOrigin}</p>
                      )}
                      <div className={styles.cardDivider} />
                      <div className={styles.cardMetaBottom}>
                        <span>{yearLabel}</span>
                        <span className={styles.cardStatusPill}>{statusBadge}</span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>

            <button
              type="button"
              className={`${styles.sliderArrow} ${styles.sliderNext}`}
              onClick={() => handleSlide('next')}
              disabled={!canNext}
              aria-label="Phim tiếp"
            >
              <i className="fas fa-chevron-right" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

export default CinemaShowcaseSection;
