/**
 * @file YearMoviesView.tsx
 * @description Presentational + container composition for the Year Movies listing page,
 * mirroring the visual design and responsive grid of Phim Bộ and Phim Lẻ.
 */

import React, { useState, useCallback } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { FaExclamationTriangle, FaFilm, FaRedoAlt, FaHome } from 'react-icons/fa';
import { CLIENT_ENV } from '@/config/env';
import { CLIENT_YEAR_CONSTANTS } from '@/constants/clientYearConstants';
import {
  FormatMovieCard,
  FormatPagination,
  FormatSkeletonGrid,
} from '@/features/client/formats';
import type { TrailerMovie } from '@/features/client/components/detail/components/TrailerModal';
import movieService from '@/API/services/movieService';
import BackToTop from '@/features/shared/components/UI/BackToTop';
import ErrorBoundary from '@/features/shared/components/UI/ErrorBoundary';
import { useClientYears } from '../hooks/useClientYears';
import { useYearMovies } from '../hooks/useYearMovies';
import { YearBreadcrumb } from './YearBreadcrumb';
import { YearFilterBar } from './YearFilterBar';
import type { IYearClientService, YearMovieItem } from '../types/year.types';
import styles from '@/styles/FormatPage.module.css';

const LazyTrailerModal = dynamic(
  () => import('@/features/movie-detail').then((mod) => mod.TrailerModal),
  { ssr: false }
);

export interface YearMoviesViewProps {
  slug: string;
  service?: IYearClientService;
}

/**
 * Renders the complete Year Movies page including breadcrumb, filters, responsive grid,
 * pagination, skeleton loading, empty/error states with retry, and lazy trailer modal.
 *
 * @param props - Target year slug and optional injected `IYearClientService`.
 */
export const YearMoviesView: React.FC<YearMoviesViewProps> = ({ slug, service }) => {
  const [activeTrailerMovie, setActiveTrailerMovie] = useState<TrailerMovie | null>(null);

  const { activeYears } = useClientYears({ service });
  const {
    movies,
    pagination,
    yearLabel,
    isLoading,
    error,
    sort,
    changePage,
    changeSort,
    changeYearSlug,
    retry,
  } = useYearMovies({
    slug,
    defaultLimit: CLIENT_YEAR_CONSTANTS.PAGINATION.DEFAULT_LIMIT,
    service,
  });

  const handleOpenTrailer = useCallback(async (movie: YearMovieItem): Promise<void> => {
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
      quality: movie.quality || undefined,
    };

    setActiveTrailerMovie(initialTrailer);

    if (!movie.trailerUrl && movie.slug) {
      try {
        const detailRes = await movieService.getMovieDetails(movie.slug);
        const data = detailRes?.responseData;
        const moviePayload =
          (data as { movie?: Record<string, unknown> })?.movie ||
          (data as Record<string, unknown>) ||
          (detailRes as { movie?: Record<string, unknown> })?.movie;

        if (moviePayload && typeof moviePayload === 'object') {
          const trailerUrl =
            (moviePayload as { trailer_url?: string; trailerUrl?: string }).trailer_url ||
            (moviePayload as { trailerUrl?: string }).trailerUrl;
          if (trailerUrl) {
            setActiveTrailerMovie((prev) => {
              if (!prev || prev.slug !== movie.slug) return prev;
              return {
                ...prev,
                trailer_url: trailerUrl,
                trailerUrl,
                ...moviePayload,
              };
            });
          }
        }
      } catch {
        // Retain initial trailer payload when detail lookup fails
      }
    }
  }, []);

  const displayYear = yearLabel || (slug ? slug : '...');
  const pageTitle = yearLabel
    ? `Phim Năm ${displayYear} Hay Chọn Lọc Mới Nhất - Xem Phim Online Vietsub HD`
    : 'Danh Sách Phim Theo Năm - Xem Phim Online Vietsub HD';
  const pageDesc = `Tuyển tập danh sách phim phát hành năm ${displayYear} mới nhất, xem online chất lượng cao HD, FullHD, Vietsub, Thuyết minh miễn phí.`;
  const origin =
    CLIENT_ENV.NEXT_PUBLIC_SITE_URL || CLIENT_YEAR_CONSTANTS.UI.CANONICAL_FALLBACK_ORIGIN;
  const canonicalUrl = `${origin}${CLIENT_YEAR_CONSTANTS.ROUTES.YEAR_BASE_PATH}/${encodeURIComponent(slug)}${CLIENT_YEAR_CONSTANTS.ROUTES.YEAR_MOVIES_SUFFIX}`;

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
          <ErrorBoundary onReset={retry}>
            <YearBreadcrumb yearLabel={displayYear} yearSlug={slug} />

            <div className={styles.headerRow}>
              <div className={styles.titleArea}>
                <h1 className={styles.pageTitle}>Phim Năm {displayYear}</h1>
                <span className={styles.formatBadge}>
                  {CLIENT_YEAR_CONSTANTS.UI.PAGE_BADGE_LABEL}
                </span>
              </div>
            </div>

            <YearFilterBar
              currentSort={sort}
              currentYearSlug={slug}
              availableYears={activeYears}
              totalItems={pagination.totalItems}
              onSortChange={changeSort}
              onYearChange={changeYearSlug}
            />

            {isLoading && (
              <FormatSkeletonGrid count={CLIENT_YEAR_CONSTANTS.UI.SKELETON_COUNT} />
            )}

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
                <FaFilm
                  className={styles.stateIcon}
                  style={{ color: '#64748b' }}
                  aria-hidden="true"
                />
                <h2 className={styles.stateTitle}>Không có phim nào</h2>
                <p className={styles.stateDesc}>
                  Hiện tại chưa tìm thấy phim phát hành trong năm {displayYear}. Bạn vui lòng chọn
                  năm khác hoặc quay lại sau.
                </p>
                <div
                  style={{
                    display: 'flex',
                    gap: '12px',
                    justifyContent: 'center',
                    flexWrap: 'wrap',
                  }}
                >
                  <button
                    type="button"
                    className={styles.actionBtn}
                    onClick={retry}
                  >
                    <FaRedoAlt aria-hidden="true" />
                    <span>Tải lại</span>
                  </button>
                  <Link href="/" className={styles.actionBtn} style={{ background: '#334155' }}>
                    <FaHome aria-hidden="true" />
                    <span>Về trang chủ</span>
                  </Link>
                </div>
              </div>
            )}

            {!isLoading && !error && movies.length > 0 && (
              <>
                <div className={styles.movieGrid} aria-label={`Danh sách phim năm ${displayYear}`}>
                  {movies.map((movie) => (
                    <FormatMovieCard
                      key={movie.id || movie.slug}
                      movie={movie}
                      onPlayTrailer={handleOpenTrailer}
                    />
                  ))}
                </div>

                <FormatPagination
                  currentPage={pagination.currentPage}
                  totalPages={pagination.totalPages}
                  onPageChange={changePage}
                />
              </>
            )}
          </ErrorBoundary>
        </div>

        {activeTrailerMovie && (
          <LazyTrailerModal
            movie={activeTrailerMovie}
            onClose={() => setActiveTrailerMovie(null)}
          />
        )}
      </main>

      <BackToTop />
    </>
  );
};
