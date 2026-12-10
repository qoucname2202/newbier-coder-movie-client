/**
 * @file AnimeCoverflowSection.tsx
 * @description 3D coverflow carousel for "Anime & Hoạt Hình Nổi Bật" with
 * elevated hover preview card anchored inside the hovered slide.
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import Skeleton from '@/features/shared/components/UI/Skeleton';
import {
  pickImageSrc,
  BACKDROP_FIELDS,
  POSTER_FIELDS,
  FALLBACK_BACKDROP,
  FALLBACK_POSTER
} from '@/utils/imageSource';
import { formatYear, getTaxonomyName } from '@/utils/taxonomy';
import { useAuth } from '@/context/AuthContext';
import favoritesService from '@/API/services/favoritesService';
import watchLaterService from '@/API/services/watchLaterService';
import bookmarkService from '@/API/services/bookmarkService';
import styles from './AnimeCoverflowSection.module.css';

export type AnimeCoverflowMovie = Record<string, unknown> & {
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
  rating?: number | string;
  rate?: number | string;
  vote_average?: number | string;
  imdb?: { rating?: number | string; score?: number | string } | number | string;
  tmdb?: { vote_average?: number | string; score?: number | string };
  episode_current?: string;
  episodeCurrent?: string;
  episode_total?: string | number;
  episodeTotal?: string | number;
  episodes?: { current?: number; total?: number };
  categories?: Array<{ name?: string; slug?: string } | string>;
  category?: Array<{ name?: string; slug?: string } | string>;
  backdrop_url?: string;
  poster_url?: string;
  thumb_url?: string;
};

export interface AnimeCoverflowSectionProps {
  title?: string;
  viewAllHref?: string;
  movies?: AnimeCoverflowMovie[];
  load?: (fallback?: unknown[]) => Promise<unknown[]>;
  loading?: boolean;
}

const resolveCompactLang = (movie: AnimeCoverflowMovie): string => {
  const raw = `${getTaxonomyName(movie.lang)} ${getTaxonomyName(movie.language)}`.toLowerCase();
  if (raw.includes('thuyết minh') || raw.includes('voiceover')) return 'T.M';
  if (raw.includes('lồng tiếng') || raw.includes('dubbed')) return 'L.T';
  return 'P.Đ';
};

const readNumericScore = (val: unknown): number => {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 10) / 10 : 0;
};

const resolveImdbScore = (movie: AnimeCoverflowMovie): number => {
  if (typeof movie.imdb === 'object' && movie.imdb !== null) {
    const obj = movie.imdb as Record<string, unknown>;
    const s = readNumericScore(obj.rating ?? obj.score);
    if (s > 0) return s;
  }
  return readNumericScore(movie.rating ?? movie.rate ?? movie.vote_average);
};

const resolveTmdbScore = (movie: AnimeCoverflowMovie): number => {
  if (typeof movie.tmdb === 'object' && movie.tmdb !== null) {
    const obj = movie.tmdb as Record<string, unknown>;
    const s = readNumericScore(obj.vote_average ?? obj.score);
    if (s > 0) return s;
  }
  return readNumericScore(movie.vote_average);
};

const resolveEpisodeBadge = (movie: AnimeCoverflowMovie, langCode: string): string => {
  const epObj = typeof movie.episodes === 'object' && movie.episodes !== null ? movie.episodes : null;
  const current = epObj?.current ?? movie.episodeCurrent ?? movie.episode_current;
  if (current !== undefined && current !== null && String(current).trim() !== '') {
    const digits = String(current).match(/\d+/);
    if (digits) return `${langCode} ${digits[0]}`;
    return `${langCode} ${String(current).trim()}`;
  }
  return langCode;
};

const resolveEpisodeSummary = (movie: AnimeCoverflowMovie): string => {
  const epObj = typeof movie.episodes === 'object' && movie.episodes !== null ? movie.episodes : null;
  const total = epObj?.total ?? movie.episodeTotal ?? movie.episode_total;
  const current = epObj?.current ?? movie.episodeCurrent ?? movie.episode_current;
  if (total && Number(total) > 0) {
    return `Trọn bộ ${total} Tập`;
  }
  if (current) {
    const str = String(current).trim();
    return /tập|full/i.test(str) ? str : `Tập ${str}`;
  }
  return 'HD Vietsub';
};

const resolveCategoryNames = (movie: AnimeCoverflowMovie): string[] => {
  const list = Array.isArray(movie.categories)
    ? movie.categories
    : Array.isArray(movie.category)
      ? movie.category
      : [];
  return list
    .map((item) => getTaxonomyName(item))
    .filter((name) => Boolean(name && name.trim()))
    .slice(0, 4);
};

const AnimeCoverflowSection: React.FC<AnimeCoverflowSectionProps> = ({
  title = 'Anime & Hoạt Hình Nổi Bật',
  viewAllHref = '/genre/hoat-hinh',
  movies: propMovies,
  load,
  loading: propLoading = false
}) => {
  const { isAuthenticated } = useAuth();
  const [loadedMovies, setLoadedMovies] = useState<AnimeCoverflowMovie[]>([]);
  const [internalLoading, setInternalLoading] = useState<boolean>(Boolean(load));
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [viewportWidth, setViewportWidth] = useState<number>(1280);
  const [stageWidth, setStageWidth] = useState<number>(1280);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [isStagePaused, setIsStagePaused] = useState<boolean>(false);
  const [favSlugs, setFavSlugs] = useState<Record<string, boolean>>({});
  const [laterSlugs, setLaterSlugs] = useState<Record<string, boolean>>({});
  const [bookmarkSlugs, setBookmarkSlugs] = useState<Record<string, boolean>>({});
  const [busySlug, setBusySlug] = useState<string | null>(null);

  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const edgeStepCooldownRef = useRef<number>(0);
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const dragStartXRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = (): void => {
      setViewportWidth(window.innerWidth);
      if (stageWrapperRef.current) {
        setStageWidth(stageWrapperRef.current.clientWidth || window.innerWidth);
      }
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    const el = stageWrapperRef.current;
    const ro = typeof ResizeObserver !== 'undefined' && el
      ? new ResizeObserver(() => handleResize())
      : null;
    if (ro && el) ro.observe(el);
    return () => {
      window.removeEventListener('resize', handleResize);
      if (ro) ro.disconnect();
    };
  }, [propLoading, internalLoading, loadedMovies.length]);

  useEffect(() => {
    if (Array.isArray(propMovies) && propMovies.length > 0) {
      setInternalLoading(false);
      return;
    }
    if (typeof load !== 'function') {
      setInternalLoading(false);
      return;
    }
    let mounted = true;
    const fetchMovies = async (): Promise<void> => {
      try {
        setInternalLoading(true);
        const res = await load([]);
        if (mounted && Array.isArray(res)) {
          setLoadedMovies(res as AnimeCoverflowMovie[]);
        }
      } catch {
        if (mounted) setLoadedMovies([]);
      } finally {
        if (mounted) setInternalLoading(false);
      }
    };
    fetchMovies();
    return () => {
      mounted = false;
    };
  }, [propMovies, load]);

  const movies = (Array.isArray(propMovies) && propMovies.length > 0 ? propMovies : loadedMovies).slice(0, 18);
  const isLoading = propLoading || internalLoading;

  useEffect(() => {
    if (movies.length > 0) {
      setActiveIndex(Math.min(2, Math.floor(movies.length / 2)));
    }
  }, [movies.length]);

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    };
  }, []);

  // Auto-advance coverflow every 6s when not hovered/paused
  useEffect(() => {
    if (movies.length <= 1 || isStagePaused || hoveredIndex !== null) return;
    const interval = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % movies.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [movies.length, isStagePaused, hoveredIndex]);

  const handlePrev = useCallback((): void => {
    if (movies.length === 0) return;
    setHoveredIndex(null);
    setActiveIndex((prev) => (prev - 1 + movies.length) % movies.length);
  }, [movies.length]);

  const handleNext = useCallback((): void => {
    if (movies.length === 0) return;
    setHoveredIndex(null);
    setActiveIndex((prev) => (prev + 1) % movies.length);
  }, [movies.length]);

  const handleSlideMouseEnter = (
    idx: number,
    movie: AnimeCoverflowMovie,
    offset: number,
    maxVisible: number
  ): void => {
    if (viewportWidth < 768) return;
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);

    const isOuterEdge = Math.abs(offset) === maxVisible && movies.length > 1;

    const activateHover = (): void => {
      if (isOuterEdge && Date.now() >= edgeStepCooldownRef.current) {
        edgeStepCooldownRef.current = Date.now() + 750;
        const step = offset < 0 ? -1 : 1;
        setActiveIndex((prev) => (prev + step + movies.length) % movies.length);
      }
      setHoveredIndex(idx);
      const slug = String(movie.slug || '');
      if (isAuthenticated && slug) {
        favoritesService.checkFavoriteStatus(slug).then((isFav) => {
          setFavSlugs((prev) => ({ ...prev, [slug]: isFav }));
        }).catch(() => {});
        watchLaterService.checkWatchLaterStatus(slug).then((isLater) => {
          setLaterSlugs((prev) => ({ ...prev, [slug]: isLater }));
        }).catch(() => {});
        bookmarkService.checkBookmarkStatus(slug).then((isBk) => {
          setBookmarkSlugs((prev) => ({ ...prev, [slug]: isBk }));
        }).catch(() => {});
      }
    };

    const intentDelay = isOuterEdge ? 200 : hoveredIndex !== null ? 80 : 120;
    hoverTimerRef.current = setTimeout(activateHover, intentDelay);
  };

  const handleSlideMouseLeave = (idx: number): void => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setHoveredIndex((prev) => (prev === idx ? null : prev));
  };

  const handleToggleFavorite = async (
    e: React.MouseEvent,
    movie: AnimeCoverflowMovie
  ): Promise<void> => {
    e.preventDefault();
    e.stopPropagation();
    const slug = String(movie.slug || '');
    if (!slug) return;
    if (!isAuthenticated) {
      toast.error('Vui lòng đăng nhập để thêm phim yêu thích');
      return;
    }
    if (busySlug === slug) return;
    setBusySlug(slug);
    try {
      const isFav = Boolean(favSlugs[slug]);
      if (isFav) {
        await favoritesService.removeFromFavorites(String(movie._id || movie.id || slug), slug);
        setFavSlugs((prev) => ({ ...prev, [slug]: false }));
        toast.success('Đã bỏ khỏi danh sách yêu thích');
      } else {
        await favoritesService.addToFavorites({
          id: String(movie._id || movie.id || slug),
          slug,
          name: String(movie.name || ''),
          origin_name: String(movie.origin_name || movie.originName || ''),
          poster_url: pickImageSrc(movie, POSTER_FIELDS, FALLBACK_POSTER),
          thumb_url: pickImageSrc(movie, BACKDROP_FIELDS, FALLBACK_BACKDROP),
          year: movie.year,
          quality: String(movie.quality || 'HD'),
        });
        setFavSlugs((prev) => ({ ...prev, [slug]: true }));
        toast.success('Đã thêm vào danh sách yêu thích');
      }
    } catch {
      toast.error('Không thể cập nhật danh sách yêu thích');
    } finally {
      setBusySlug(null);
    }
  };

  const handleToggleBookmark = async (
    e: React.MouseEvent,
    movie: AnimeCoverflowMovie
  ): Promise<void> => {
    e.preventDefault();
    e.stopPropagation();
    const slug = String(movie.slug || '');
    if (!slug) return;
    if (!isAuthenticated) {
      toast.error('Vui lòng đăng nhập để đánh dấu phim (Bookmark)');
      return;
    }
    if (busySlug === slug) return;
    setBusySlug(slug);
    try {
      const isBk = Boolean(bookmarkSlugs[slug]);
      if (isBk) {
        await bookmarkService.removeBookmark(slug);
        setBookmarkSlugs((prev) => ({ ...prev, [slug]: false }));
        toast.success('Đã bỏ đánh dấu phim');
      } else {
        await bookmarkService.addBookmark(slug);
        setBookmarkSlugs((prev) => ({ ...prev, [slug]: true }));
        toast.success('Đã đánh dấu phim vào Bookmark');
      }
    } catch {
      toast.error('Không thể cập nhật bookmark');
    } finally {
      setBusySlug(null);
    }
  };

  const handleToggleWatchLater = async (
    e: React.MouseEvent,
    movie: AnimeCoverflowMovie
  ): Promise<void> => {
    e.preventDefault();
    e.stopPropagation();
    const slug = String(movie.slug || '');
    if (!slug) return;
    if (!isAuthenticated) {
      toast.error('Vui lòng đăng nhập để lưu phim xem sau');
      return;
    }
    if (busySlug === slug) return;
    setBusySlug(slug);
    try {
      const isLater = Boolean(laterSlugs[slug]);
      if (isLater) {
        await watchLaterService.removeFromWatchLater(String(movie._id || movie.id || slug));
        setLaterSlugs((prev) => ({ ...prev, [slug]: false }));
        toast.success('Đã xóa khỏi danh sách xem sau');
      } else {
        await watchLaterService.addToWatchLater({
          id: String(movie._id || movie.id || slug),
          slug,
          name: String(movie.name || ''),
          origin_name: String(movie.origin_name || movie.originName || ''),
          poster_url: pickImageSrc(movie, POSTER_FIELDS, FALLBACK_POSTER),
          thumb_url: pickImageSrc(movie, BACKDROP_FIELDS, FALLBACK_BACKDROP),
          year: Number.isFinite(Number(movie.year)) ? Number(movie.year) : undefined,
          quality: String(movie.quality || 'HD'),
        });
        setLaterSlugs((prev) => ({ ...prev, [slug]: true }));
        toast.success('Đã lưu vào danh sách xem sau');
      }
    } catch {
      toast.error('Không thể cập nhật danh sách xem sau');
    } finally {
      setBusySlug(null);
    }
  };

  if (isLoading) {
    return (
      <section className={styles.section} aria-label={title}>
        <div className={styles.header}>
          <div className={styles.titleLink}>
            <h2 className={styles.title}>{title}</h2>
          </div>
        </div>
        <div className={styles.skeletonTrack}>
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className={styles.skeletonCard} />
          ))}
        </div>
      </section>
    );
  }

  if (movies.length === 0) return null;

  const maxVisibleOffset = stageWidth < 680 ? 1 : 2;
  const cardWidth = stageWidth < 640 ? 268 : stageWidth < 1024 ? 310 : 370;
  const xStep = Math.max(
    175,
    Math.min(275, Math.floor((stageWidth - cardWidth - 64) / (maxVisibleOffset * 2)))
  );

  const getCircularOffset = (index: number): number => {
    const total = movies.length;
    let diff = index - activeIndex;
    if (diff > total / 2) diff -= total;
    if (diff < -total / 2) diff += total;
    return diff;
  };

  return (
    <section className={styles.section} aria-label={title}>
      <div className={styles.header}>
        <Link href={viewAllHref} className={styles.titleLink}>
          <h2 className={styles.title}>{title}</h2>
          <svg
            className={styles.titleChevron}
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M6 3.5L10.5 8L6 12.5"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </Link>
        <Link href={viewAllHref} className={styles.viewAllLink}>
          <span>Xem tất cả</span>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M6 3.5L10.5 8L6 12.5"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </Link>
      </div>

      <div
        ref={stageWrapperRef}
        className={styles.stageWrapper}
        onMouseEnter={() => setIsStagePaused(true)}
        onMouseLeave={() => {
          setIsStagePaused(false);
          setHoveredIndex(null);
        }}
        onPointerDown={(e) => {
          dragStartXRef.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (dragStartXRef.current === null) return;
          const delta = e.clientX - dragStartXRef.current;
          dragStartXRef.current = null;
          if (delta > 45) handlePrev();
          else if (delta < -45) handleNext();
        }}
      >
        <button
          type="button"
          className={`${styles.navBtn} ${styles.navBtnPrev}`}
          onClick={handlePrev}
          aria-label="Slide trước"
        >
          <svg width="18" height="18" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M10 3.5L5.5 8L10 12.5"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        <div className={styles.stage}>
          {movies.map((movie, idx) => {
            const offset = getCircularOffset(idx);
            const absOffset = Math.abs(offset);
            if (absOffset > maxVisibleOffset) return null;

            const isHovered = hoveredIndex === idx;
            const slug = String(movie.slug || '');
            const detailHref = slug ? `/movies/${slug}` : viewAllHref;
            const watchHref = slug ? `/watch/${slug}` : viewAllHref;
            const backdropSrc = pickImageSrc(movie, BACKDROP_FIELDS, FALLBACK_BACKDROP);
            const posterSrc = pickImageSrc(movie, POSTER_FIELDS, FALLBACK_POSTER);
            const langBadge = resolveCompactLang(movie);
            const quality = String(movie.quality || 'HD').trim() || 'HD';
            const year = formatYear(movie.year) || '2026';
            const origin = String(movie.origin_name || movie.originName || '').trim();

            const translateX = offset * xStep;
            const rotateY = offset * -14;
            const scale = offset === 0 ? 1 : Math.max(0.78, 1 - absOffset * 0.07);
            const zIndex = isHovered ? 110 : 20 - absOffset;
            const opacity = isHovered ? 1 : absOffset === maxVisibleOffset ? 0.8 : 1;
            const slideTransform = isHovered
              ? `translate(${translateX}px, 0px)`
              : `perspective(1200px) translate3d(${translateX}px, 0px, 0px) rotateY(${rotateY}deg) scale(${scale})`;

            const alignClass =
              offset <= -maxVisibleOffset + 1 && maxVisibleOffset >= 2
                ? styles.hoverCardAlignLeft
                : offset >= maxVisibleOffset - 1 && maxVisibleOffset >= 2
                  ? styles.hoverCardAlignRight
                  : '';

            const imdbScore = resolveImdbScore(movie);
            const tmdbScore = resolveTmdbScore(movie);
            const epBadge = resolveEpisodeBadge(movie, langBadge);
            const epSummary = resolveEpisodeSummary(movie);
            const categories = resolveCategoryNames(movie);
            const isFav = Boolean(slug && favSlugs[slug]);
            const isLater = Boolean(slug && laterSlugs[slug]);
            const isBk = Boolean(slug && bookmarkSlugs[slug]);

            return (
              <div
                key={String(movie._id || movie.id || slug || idx)}
                className={`${styles.slide} ${offset === 0 ? styles.slideActive : ''} ${isHovered ? styles.slideHovered : ''}`}
                style={{
                  transform: slideTransform,
                  zIndex,
                  opacity,
                }}
                onMouseEnter={() => handleSlideMouseEnter(idx, movie, offset, maxVisibleOffset)}
                onMouseLeave={() => handleSlideMouseLeave(idx)}
                onClick={(e) => {
                  if (offset !== 0 && !isHovered) {
                    e.preventDefault();
                    setActiveIndex(idx);
                  }
                }}
              >
                <div className={styles.card}>
                  <Link
                    href={detailHref}
                    className={styles.cardLink}
                    onClick={(e) => {
                      if (offset !== 0 && !isHovered) e.preventDefault();
                    }}
                  >
                    <div className={styles.backdropBox}>
                      <img
                        src={backdropSrc}
                        alt={String(movie.name || 'Anime')}
                        loading="lazy"
                        draggable={false}
                        className={styles.backdropImg}
                      />
                      <div className={styles.backdropBlurLayer} aria-hidden="true">
                        <img
                          src={backdropSrc}
                          alt=""
                          loading="lazy"
                          draggable={false}
                          className={styles.backdropBlurImg}
                        />
                      </div>
                      <div className={styles.backdropGradient} aria-hidden="true" />
                    </div>

                    <div className={styles.cardContent}>
                      <div className={styles.posterFrame}>
                        <div className={styles.posterInner}>
                          <img
                            src={posterSrc}
                            alt={String(movie.name || 'Poster')}
                            loading="lazy"
                            draggable={false}
                            className={styles.posterImg}
                          />
                        </div>
                      </div>

                      <div className={styles.cardMeta}>
                        <div className={styles.badgeRow}>
                          <span className={styles.pillBadge}>{langBadge}</span>
                          <span className={styles.pillBadge}>{quality}</span>
                        </div>
                        <h3 className={styles.cardTitle}>{String(movie.name || 'Đang cập nhật')}</h3>
                        {origin && <p className={styles.cardOrigin}>{origin}</p>}
                        <div className={styles.cardSubMeta}>
                          <span className={styles.ageTag}>T16</span>
                          <span>{year}</span>
                        </div>
                      </div>
                    </div>
                  </Link>
                </div>

                {/* Hover Preview Card anchored inside the hovered slide */}
                {isHovered && (
                  <div
                    className={`${styles.hoverCard} ${alignClass}`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className={styles.hoverMedia}>
                      <img
                        src={backdropSrc}
                        alt={String(movie.name || '')}
                        className={styles.hoverImg}
                      />
                      <div className={styles.hoverMediaGradient} aria-hidden="true" />
                      {imdbScore > 0 && (
                        <span className={styles.hoverImdbBadge}>IMDb {imdbScore}</span>
                      )}
                      <span className={styles.hoverEpBadge}>{epBadge}</span>
                    </div>

                    <div className={styles.hoverBody}>
                      <h4 className={styles.hoverTitle}>{String(movie.name || 'Đang cập nhật')}</h4>
                      {origin && <p className={styles.hoverOrigin}>{origin}</p>}

                      <div className={styles.hoverActions}>
                        <Link href={watchHref} className={styles.watchNowBtn}>
                          <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                            <path d="M4 2.8v10.4a.6.6 0 0 0 .92.51l8.6-5.2a.6.6 0 0 0 0-1.02L4.92 2.29A.6.6 0 0 0 4 2.8z" />
                          </svg>
                          <span>Xem ngay</span>
                        </Link>

                        <button
                          type="button"
                          className={`${styles.circleActionBtn} ${isLater ? styles.circleActionActive : ''}`}
                          onClick={(e) => handleToggleWatchLater(e, movie)}
                          aria-label={isLater ? 'Xóa khỏi xem sau' : 'Thêm vào xem sau'}
                          title={isLater ? 'Xóa khỏi xem sau' : 'Thêm vào xem sau'}
                        >
                          {isLater ? (
                            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                              <path d="M3.5 8.5L6.5 11.5L12.5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          ) : (
                            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                              <path d="M8 3.5V12.5M3.5 8H12.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                            </svg>
                          )}
                        </button>

                        <button
                          type="button"
                          className={`${styles.circleActionBtn} ${isFav ? styles.circleActionHeartActive : ''}`}
                          onClick={(e) => handleToggleFavorite(e, movie)}
                          aria-label={isFav ? 'Bỏ yêu thích' : 'Yêu thích'}
                          title={isFav ? 'Bỏ yêu thích' : 'Yêu thích'}
                        >
                          <svg
                            width="15"
                            height="15"
                            viewBox="0 0 16 16"
                            fill={isFav ? 'currentColor' : 'none'}
                            aria-hidden="true"
                          >
                            <path
                              d="M8 13.7s-5.2-3.3-5.2-7.1A3.1 3.1 0 0 1 8 4.4a3.1 3.1 0 0 1 5.2 2.2c0 3.8-5.2 7.1-5.2 7.1Z"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </button>

                        <button
                          type="button"
                          className={`${styles.circleActionBtn} ${isBk ? styles.circleActionActive : ''}`}
                          onClick={(e) => handleToggleBookmark(e, movie)}
                          aria-label={isBk ? 'Bỏ bookmark' : 'Đánh dấu bookmark'}
                          title={isBk ? 'Bỏ bookmark' : 'Đánh dấu bookmark'}
                        >
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 16 16"
                            fill={isBk ? 'currentColor' : 'none'}
                            aria-hidden="true"
                          >
                            <path
                              d="M4 2.5h8a.5.5 0 0 1 .5.5v10.8L8 11.1l-4.5 2.7V3a.5.5 0 0 1 .5-.5Z"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </button>

                        <Link
                          href={detailHref}
                          className={`${styles.circleActionBtn} ${styles.detailPushRight}`}
                          aria-label="Chi tiết phim"
                          title="Chi tiết phim"
                        >
                          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                            <path
                              d="M6 3.5L10.5 8L6 12.5"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </Link>
                      </div>

                      <div className={styles.hoverMetaRow}>
                        <div className={styles.hoverMetaPills}>
                          {imdbScore > 0 && (
                            <span className={styles.ratingPill}>
                              <span>★</span>
                              <span>{imdbScore}</span>
                            </span>
                          )}
                          <span>{year}</span>
                          <span className={styles.ageHoverPill}>T18</span>
                          <span className={styles.qualityHoverPill}>{quality}</span>
                          {tmdbScore > 0 && (
                            <span className={styles.tmdbHoverPill}>TMDB: {tmdbScore}</span>
                          )}
                        </div>
                        <span className={styles.episodeStatusText}>{epSummary}</span>
                      </div>

                      {categories.length > 0 && (
                        <div className={styles.hoverGenres}>
                          {categories.join(' • ')}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          className={`${styles.navBtn} ${styles.navBtnNext}`}
          onClick={handleNext}
          aria-label="Slide tiếp theo"
        >
          <svg width="18" height="18" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M6 3.5L10.5 8L6 12.5"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
    </section>
  );
};

export default AnimeCoverflowSection;
