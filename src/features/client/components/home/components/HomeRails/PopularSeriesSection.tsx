/**
 * @file PopularSeriesSection.tsx
 * @description "Phim và Series Ăn Khách Nhất" section featuring a 3-poster stacked
 * fan card carousel placed directly below "Top 10 phim bộ hôm nay".
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { FaChevronLeft, FaChevronRight } from 'react-icons/fa';
import { LOCAL_DEFAULT_POSTER } from '@/config/movieFallbackConfig';
import { pickMovieImage } from '@/utils/imageSource';
import { formatYear } from '@/utils/taxonomy';
import styles from '@/styles/PopularSeriesSection.module.css';

export interface PopularSeriesRawMovie {
  _id?: string;
  id?: string | number;
  slug?: string;
  name?: string;
  title?: string;
  originName?: string;
  origin_name?: string;
  original_title?: string;
  posterUrl?: string;
  poster_url?: string;
  thumbUrl?: string;
  thumb_url?: string;
  backdropUrl?: string;
  backdrop_url?: string;
  year?: number | string;
  episodeCurrent?: string;
  episode_current?: string;
  episodeTotal?: string | number;
  episode_total?: string | number;
  [key: string]: unknown;
}

export interface PopularSeriesSectionProps {
  title?: string;
  viewAllHref?: string;
  movies?: PopularSeriesRawMovie[];
  load?: (fallback?: unknown[]) => Promise<unknown[]>;
}

interface PosterLayer {
  src: string;
  year: string;
}

interface NormalizedStackCard {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  posters: [PosterLayer, PosterLayer, PosterLayer];
}

const resolveYearText = (movie: PopularSeriesRawMovie, fallbackYear = '2026'): string => {
  const formatted = formatYear(movie.year);
  return formatted || fallbackYear;
};

const resolveSubtitle = (movie: PopularSeriesRawMovie): string => {
  const origin = String(movie.originName || movie.origin_name || movie.original_title || '').trim();
  const totalEp = movie.episodeTotal ?? movie.episode_total;
  const currentEp = String(movie.episodeCurrent || movie.episode_current || '').trim();

  let prefix = '';
  if (totalEp && Number(totalEp) > 0) {
    prefix = `Trọn bộ ${totalEp} tập`;
  } else if (currentEp) {
    prefix = currentEp;
  }

  if (prefix && origin) return `${prefix} - ${origin}`;
  return origin || prefix || 'Phim bộ đặc sắc';
};

/**
 * Builds 3 distinct poster layers for the stacked fan card from the movie's own
 * images and neighboring series posters in the pool as visual depth fallbacks.
 */
const buildStackCards = (rawMovies: PopularSeriesRawMovie[]): NormalizedStackCard[] => {
  const seen = new Set<string>();
  const unique = rawMovies.filter((m) => {
    const key = String(m.slug || m._id || m.id || '');
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  if (unique.length === 0) return [];

  return unique.slice(0, 14).map((movie, idx) => {
    const slug = String(movie.slug || movie._id || movie.id || '');
    const id = String(movie._id || movie.id || slug);
    const title = String(movie.name || movie.title || 'Phim đặc sắc');
    const year = resolveYearText(movie);

    const primaryImg = pickMovieImage(movie, 'poster', '') || pickMovieImage(movie, 'thumb', LOCAL_DEFAULT_POSTER);
    const thumbImg = pickMovieImage(movie, 'thumb', '');
    const backdropImg = String(movie.backdropUrl || movie.backdrop_url || '');

    const neighborA = unique[(idx + 1) % unique.length];
    const neighborB = unique[(idx + 2) % unique.length];
    const neighborAImg = neighborA ? pickMovieImage(neighborA, 'poster', LOCAL_DEFAULT_POSTER) : LOCAL_DEFAULT_POSTER;
    const neighborBImg = neighborB ? pickMovieImage(neighborB, 'poster', LOCAL_DEFAULT_POSTER) : LOCAL_DEFAULT_POSTER;

    const secondaryImg =
      thumbImg && thumbImg !== primaryImg
        ? thumbImg
        : neighborAImg;
    const tertiaryImg =
      backdropImg && backdropImg !== primaryImg && backdropImg !== secondaryImg
        ? backdropImg
        : neighborBImg;

    const yearNum = Number(year);
    const yearB = Number.isFinite(yearNum) && yearNum > 2000 ? String(yearNum + 1) : year;
    const yearC = Number.isFinite(yearNum) && yearNum > 2000 ? String(yearNum + 2) : year;

    return {
      id,
      slug,
      title,
      subtitle: resolveSubtitle(movie),
      posters: [
        { src: primaryImg || LOCAL_DEFAULT_POSTER, year },
        { src: secondaryImg || LOCAL_DEFAULT_POSTER, year: neighborA ? resolveYearText(neighborA, yearB) : yearB },
        { src: tertiaryImg || LOCAL_DEFAULT_POSTER, year: neighborB ? resolveYearText(neighborB, yearC) : yearC }
      ]
    };
  });
};

const PopularSeriesSection: React.FC<PopularSeriesSectionProps> = ({
  title = 'Phim và Series Ăn Khách Nhất',
  viewAllHref = '/browse/series',
  movies: propMovies,
  load
}) => {
  const [loadedMovies, setLoadedMovies] = useState<PopularSeriesRawMovie[]>([]);
  const [loading, setLoading] = useState<boolean>(Boolean(load && !propMovies));
  const [canPrev, setCanPrev] = useState<boolean>(false);
  const [canNext, setCanNext] = useState<boolean>(true);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{ active: boolean; startX: number; scrollLeft: number; moved: boolean }>({
    active: false,
    startX: 0,
    scrollLeft: 0,
    moved: false
  });

  useEffect(() => {
    if (propMovies && propMovies.length > 0) {
      setLoading(false);
      return;
    }
    if (!load) return;

    let active = true;
    setLoading(true);
    load([])
      .then((res) => {
        if (!active) return;
        setLoadedMovies(Array.isArray(res) ? (res as PopularSeriesRawMovie[]) : []);
      })
      .catch(() => {
        if (active) setLoadedMovies([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [load, propMovies]);

  const cards = useMemo(
    () => buildStackCards(propMovies && propMovies.length > 0 ? propMovies : loadedMovies),
    [propMovies, loadedMovies]
  );

  const updateScrollButtons = useCallback((): void => {
    const el = trackRef.current;
    if (!el) return;
    setCanPrev(el.scrollLeft > 8);
    setCanNext(el.scrollLeft < el.scrollWidth - el.clientWidth - 8);
  }, []);

  useEffect(() => {
    updateScrollButtons();
    window.addEventListener('resize', updateScrollButtons);
    return () => window.removeEventListener('resize', updateScrollButtons);
  }, [cards.length, updateScrollButtons]);

  const scrollByStep = (direction: -1 | 1): void => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(el.clientWidth * 0.78, 280);
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>): void => {
    const el = trackRef.current;
    if (!el) return;
    dragStateRef.current = {
      active: true,
      startX: e.pageX - el.offsetLeft,
      scrollLeft: el.scrollLeft,
      moved: false
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>): void => {
    const el = trackRef.current;
    if (!el || !dragStateRef.current.active) return;
    const x = e.pageX - el.offsetLeft;
    const walk = x - dragStateRef.current.startX;
    if (Math.abs(walk) > 6) {
      dragStateRef.current.moved = true;
      setIsDragging(true);
      el.scrollLeft = dragStateRef.current.scrollLeft - walk;
    }
  };

  const handleMouseUpOrLeave = (): void => {
    dragStateRef.current.active = false;
    setTimeout(() => {
      dragStateRef.current.moved = false;
      setIsDragging(false);
    }, 50);
  };

  if (!loading && cards.length === 0) return null;

  return (
    <section className={styles.section} aria-label={title}>
      <div className={styles.inner}>
        {/* Header */}
        <div className={styles.header}>
          <Link href={viewAllHref} className={styles.titleLink}>
            <h2 className={styles.title}>{title}</h2>
            <FaChevronRight className={styles.titleChevron} aria-hidden="true" />
          </Link>

          <Link href={viewAllHref} className={styles.viewAllLink}>
            <span>Xem tất cả</span>
            <FaChevronRight className={styles.viewAllChevron} aria-hidden="true" />
          </Link>
        </div>

        {/* Carousel */}
        <div className={styles.carouselWrap}>
          {loading ? (
            <div className={styles.track}>
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className={styles.slide}>
                  <div className={styles.skeletonStack} />
                  <div className={styles.skeletonTitle} />
                  <div className={styles.skeletonSub} />
                </div>
              ))}
            </div>
          ) : (
            <>
              <div
                ref={trackRef}
                className={`${styles.track} ${isDragging ? styles.dragging : ''}`}
                onScroll={updateScrollButtons}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUpOrLeave}
                onMouseLeave={handleMouseUpOrLeave}
              >
                {cards.map((card) => {
                  const href = `/movie/${card.slug}`;
                  return (
                    <article
                      key={card.id}
                      className={styles.slide}
                      onClick={(e) => {
                        if (dragStateRef.current.moved) {
                          e.preventDefault();
                        }
                      }}
                    >
                      <Link href={href} className={styles.cardLinkOverlay} aria-label={card.title} />

                      <div className={styles.posterStack}>
                        {card.posters.map((layer, layerIdx) => {
                          const slotClass =
                            layerIdx === 0
                              ? styles.posterPrimary
                              : layerIdx === 1
                              ? styles.posterSecondary
                              : styles.posterTertiary;

                          return (
                            <Link
                              key={`${card.id}-p-${layerIdx}`}
                              href={href}
                              title={card.title}
                              aria-label={card.title}
                              className={`${styles.posterSlot} ${slotClass}`}
                            >
                              <div className={styles.posterFrame}>
                                <img
                                  src={layer.src}
                                  alt={card.title}
                                  loading="lazy"
                                  decoding="async"
                                  draggable={false}
                                  className={styles.posterImg}
                                  onError={(e) => {
                                    e.currentTarget.src = LOCAL_DEFAULT_POSTER;
                                  }}
                                />
                                <span className={styles.yearTag}>{layer.year}</span>
                              </div>
                            </Link>
                          );
                        })}
                      </div>

                      <div className={styles.meta}>
                        <h3 className={styles.cardTitle} title={card.title}>
                          {card.title}
                        </h3>
                        <p className={styles.cardSub} title={card.subtitle}>
                          {card.subtitle}
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>

              <button
                type="button"
                aria-label="Series trước"
                className={`${styles.navBtn} ${styles.navBtnPrev}`}
                disabled={!canPrev}
                onClick={() => scrollByStep(-1)}
              >
                <FaChevronLeft aria-hidden="true" />
              </button>

              <button
                type="button"
                aria-label="Series tiếp theo"
                className={`${styles.navBtn} ${styles.navBtnNext}`}
                disabled={!canNext}
                onClick={() => scrollByStep(1)}
              >
                <FaChevronRight aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
};

export default PopularSeriesSection;
