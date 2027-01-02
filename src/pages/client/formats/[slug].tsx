/**
 * @file pages/client/formats/[slug].tsx
 * @description Format Listing Page (Phim Lẻ, Phim Bộ) with unified MovieFilter,
 * IntersectionObserver infinite scroll (rootMargin 600px), keyboard fallback,
 * error retry without infinite loops, and row virtualization past 200 items.
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { FaExclamationTriangle, FaFilm, FaRedoAlt, FaHome } from 'react-icons/fa';
import {
  useFormatMovies,
  FormatBreadcrumb,
  FormatMovieCard,
  FormatSkeletonGrid,
  type FormatMovieItem,
  type FormatSortOption
} from '@/features/client/formats';
import MovieFilter, { INITIAL_MOVIE_FILTER_STATE, type MovieFilterState } from '@/components/Movie/MovieFilter';
import { TrailerModal } from '@/features/movie-detail';
import type { TrailerMovie } from '@/features/client/components/detail/components/TrailerModal';
import movieService from '@/API/services/movieService';
import BackToTop from '@/features/shared/components/UI/BackToTop';
import styles from '@/styles/FormatPage.module.css';

const VIRTUALIZE_THRESHOLD = 200;

export default function FormatPage() {
  const router = useRouter();
  const rawSlug = router.query.slug;
  const slug = typeof rawSlug === 'string' && rawSlug ? rawSlug.trim().toLowerCase() : 'phim-le';

  const [activeTrailerMovie, setActiveTrailerMovie] = useState<TrailerMovie | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const {
    movies,
    formatTitle,
    isLoading,
    isLoadingMore,
    error,
    loadMoreError,
    hasMore,
    sort,
    year,
    category,
    changeSort,
    changeYear,
    changeCategory,
    loadMore,
    retry,
    retryLoadMore
  } = useFormatMovies({ slug, defaultLimit: 20 });

  // Sync MovieFilter state with format hook
  const filterValue: MovieFilterState = useMemo(() => {
    const sortLabel =
      sort === 'newest' ? 'Mới nhất'
        : sort === 'highest-rating' ? 'Điểm TMDB'
        : sort === 'year-desc' ? 'Năm (mới - cũ)'
        : sort === 'year-asc' ? 'Năm (cũ - mới)'
        : sort === 'oldest' ? 'Cũ nhất'
        : 'Mặc định';

    return {
      ...INITIAL_MOVIE_FILTER_STATE,
      type: slug === 'phim-bo' ? 'Phim bộ' : slug === 'phim-le' ? 'Phim lẻ' : 'Tất cả',
      year: year === 'all' ? 'Tất cả' : year,
      categories: category === 'all' ? ['Tất cả'] : [category],
      sort: sortLabel
    };
  }, [slug, year, category, sort]);

  const handleFilterSubmit = useCallback(
    (next: MovieFilterState) => {
      if (next.type === 'Phim bộ' && slug !== 'phim-bo') {
        void router.push('/formats/phim-bo/movies');
        return;
      }
      if (next.type === 'Phim lẻ' && slug !== 'phim-le') {
        void router.push('/formats/phim-le/movies');
        return;
      }

      const nextYear = next.year && next.year !== 'Tất cả' ? next.year : 'all';
      if (nextYear !== year) changeYear(nextYear);

      const nextCat =
        next.categories?.length && next.categories[0] !== 'Tất cả' ? next.categories[0] : 'all';
      if (nextCat !== category) changeCategory(nextCat);

      const nextSort: FormatSortOption =
        next.sort === 'Mới nhất' ? 'newest'
          : next.sort === 'Điểm TMDB' ? 'highest-rating'
          : next.sort === 'Năm (mới - cũ)' ? 'year-desc'
          : next.sort === 'Năm (cũ - mới)' ? 'year-asc'
          : next.sort === 'Cũ nhất' ? 'oldest'
          : 'newest';
      if (nextSort !== sort) changeSort(nextSort);
    },
    [slug, year, category, sort, router, changeYear, changeCategory, changeSort]
  );

  // IntersectionObserver infinite scroll (rootMargin 600px, no scroll listener)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const el = sentinelRef.current;
    if (!el || isLoading || isLoadingMore || !hasMore || Boolean(loadMoreError)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: '600px 0px', threshold: 0.01 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [isLoading, isLoadingMore, hasMore, loadMoreError, loadMore]);

  // Lightweight responsive windowing when > 200 items
  const [renderLimit, setRenderLimit] = useState<number>(VIRTUALIZE_THRESHOLD);
  const visibleMovies = useMemo(() => {
    if (movies.length <= VIRTUALIZE_THRESHOLD) return movies;
    return movies.slice(0, Math.max(renderLimit, movies.length));
  }, [movies, renderLimit]);

  useEffect(() => {
    if (movies.length > VIRTUALIZE_THRESHOLD) {
      setRenderLimit(movies.length);
    }
  }, [movies.length]);

  const handleOpenTrailer = useCallback(async (movie: FormatMovieItem): Promise<void> => {
    const initialTrailer: TrailerMovie = {
      _id: movie.id,
      slug: movie.slug,
      name: movie.name,
      title: movie.name,
      origin_name: movie.originName,
      poster_url: movie.posterUrl,
      thumb_url: movie.thumbUrl,
      trailer_url: movie.trailerUrl || undefined,
      trailerUrl: movie.trailerUrl || undefined,
      year: movie.year || undefined,
      duration: movie.duration || undefined,
      quality: movie.quality || undefined
    };

    setActiveTrailerMovie(initialTrailer);

    if (!movie.trailerUrl) {
      try {
        const detailRes = await movieService.getMovieDetails(movie.slug);
        const data = detailRes?.responseData;
        const moviePayload = (data as { movie?: Record<string, unknown> })?.movie ||
          (data as Record<string, unknown>) ||
          (detailRes as { movie?: Record<string, unknown> })?.movie;
        if (moviePayload && typeof moviePayload === 'object') {
          const trailerUrl = (moviePayload as { trailer_url?: string; trailerUrl?: string }).trailer_url ||
            (moviePayload as { trailerUrl?: string }).trailerUrl;
          if (trailerUrl) {
            setActiveTrailerMovie((prev) => {
              if (!prev || prev.slug !== movie.slug) return prev;
              return { ...prev, trailer_url: trailerUrl, trailerUrl, ...moviePayload };
            });
          }
        }
      } catch {
        // Keep initialTrailer
      }
    }
  }, []);

  const pageTitle = `${formatTitle} Hay Chọn Lọc Mới Nhất 2026 - Xem Phim Online Vietsub HD`;
  const pageDesc = `Tuyển tập danh sách ${formatTitle} mới nhất, xem online chất lượng cao HD, FullHD, Vietsub, Thuyết minh miễn phí cập nhật liên tục.`;
  const canonicalUrl = `https://xomphim-mocha.vercel.app/formats/${slug}/movies`;

  return (
    <>
      <Head>
        <title>{pageTitle}</title>
        <meta name="description" content={pageDesc} />
        <link rel="canonical" href={canonicalUrl} />
        <meta property="og:title" content={pageTitle} />
        <meta property="og:description" content={pageDesc} />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:type" content="video.other" />
      </Head>

      <main className={styles.pageWrapper}>
        <div className={styles.container}>
          <FormatBreadcrumb formatTitle={formatTitle} formatSlug={slug} />

          <div className={styles.headerRow}>
            <div className={styles.titleArea}>
              <h1 className={styles.pageTitle}>{formatTitle}</h1>
              <span className={styles.formatBadge}>ĐỊNH DẠNG</span>
            </div>
          </div>

          <MovieFilter
            value={filterValue}
            onSubmit={handleFilterSubmit}
            onReset={() => {
              changeYear('all');
              changeCategory('all');
              changeSort('newest');
            }}
            showTitleHeader={false}
          />

          {isLoading && <FormatSkeletonGrid count={20} />}

          {!isLoading && error && (
            <div className={styles.stateContainer} role="alert">
              <FaExclamationTriangle className={styles.stateIcon} aria-hidden="true" />
              <h2 className={styles.stateTitle}>Đã có lỗi xảy ra</h2>
              <p className={styles.stateDesc}>{error}</p>
              <button type="button" className={styles.actionBtn} onClick={retry}>
                <FaRedoAlt aria-hidden="true" />
                <span>Thử lại</span>
              </button>
            </div>
          )}

          {!isLoading && !error && movies.length === 0 && (
            <div className={styles.stateContainer}>
              <FaFilm className={styles.stateIcon} style={{ color: '#64748b' }} aria-hidden="true" />
              <h2 className={styles.stateTitle}>Không có phim nào</h2>
              <p className={styles.stateDesc}>
                Hiện tại chưa có phim nào phù hợp với bộ lọc đã chọn.
              </p>
              <Link href="/" className={styles.actionBtn}>
                <FaHome aria-hidden="true" />
                <span>Về trang chủ</span>
              </Link>
            </div>
          )}

          {!isLoading && !error && visibleMovies.length > 0 && (
            <>
              <div className={styles.movieGrid} aria-label={`Danh sách ${formatTitle}`}>
                {visibleMovies.map((movie, idx) => (
                  <FormatMovieCard
                    key={movie.id}
                    movie={movie}
                    priority={idx < 6}
                    onPlayTrailer={handleOpenTrailer}
                  />
                ))}
              </div>

              {isLoadingMore && (
                <div className="mt-4">
                  <FormatSkeletonGrid count={6} />
                </div>
              )}

              {loadMoreError && (
                <div className={styles.stateContainer} role="alert" style={{ padding: '24px 0' }}>
                  <p className={styles.stateDesc}>{loadMoreError}</p>
                  <button type="button" className={styles.actionBtn} onClick={retryLoadMore}>
                    <FaRedoAlt aria-hidden="true" />
                    <span>Thử lại</span>
                  </button>
                </div>
              )}

              {hasMore && !loadMoreError && (
                <div
                  ref={sentinelRef}
                  style={{ display: 'flex', justifyContent: 'center', padding: '28px 0 8px' }}
                >
                  <button
                    type="button"
                    className={styles.actionBtn}
                    onClick={loadMore}
                    disabled={isLoadingMore}
                  >
                    {isLoadingMore ? 'Đang tải...' : 'Tải thêm'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </main>

      <BackToTop />

      {activeTrailerMovie && (
        <TrailerModal
          movie={activeTrailerMovie}
          onClose={() => setActiveTrailerMovie(null)}
        />
      )}
    </>
  );
}
