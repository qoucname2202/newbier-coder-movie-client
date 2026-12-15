/**
 * @file pages/client/genre/[slug].tsx
 * @description Cinema-grade genre landing page with dynamic atmospheric theme showcase,
 * format filters, responsive 2:3 poster grid, trailer modal, and throttled infinite scrolling.
 */

import React, { useMemo } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import {
  useGenreMovies,
  getGenreThemeConfig,
  GenreHeroBanner,
  GenreFilterBar,
  GenreMovieGrid,
  GenreGridSkeleton,
  GenreScrollLoader,
  GenreEmptyState
} from '@/features/client/genre';
import { TrailerModal } from '@/features/movie-detail';
import type { TrailerMovie } from '@/features/movie-detail';

const GenrePage: React.FC = () => {
  const router = useRouter();
  const { slug } = router.query;
  const slugString = typeof slug === 'string' ? slug : '';

  // Resolve dynamic theme aesthetic and metadata
  const themeConfig = useMemo(() => getGenreThemeConfig(slugString), [slugString]);

  // Hook managing movies, filters, deduplication, and throttled scroll observer
  const {
    movies,
    total,
    hasMore,
    isLoading,
    isLoadingMore,
    isError,
    errorMessage,
    formatFilter,
    sortOption,
    sentinelRef,
    activeTrailerMovie,
    setFormatFilter,
    setSortOption,
    retry,
    openTrailer,
    closeTrailer,
    resetFilters
  } = useGenreMovies({ slug: slugString });

  const pageTitle = `${themeConfig.title} - Tuyển Tập Phim Chiếu Rạp & Bom Tấn | MovieStreaming`;
  const canonicalUrl = `https://moviestreaming.com/genre/${slugString}`;

  return (
    <>
      <Head>
        <title>{pageTitle}</title>
        <meta name="description" content={themeConfig.tagline} />
        <meta name="keywords" content={`${themeConfig.title}, phim ${themeConfig.title}, xem phim ${themeConfig.title} vietsub, phim hd`} />
        <meta name="robots" content="index, follow" />
        <link rel="canonical" href={canonicalUrl} />

        {/* OpenGraph */}
        <meta property="og:type" content="video.movie" />
        <meta property="og:title" content={pageTitle} />
        <meta property="og:description" content={themeConfig.tagline} />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:site_name" content="MovieStreaming" />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={pageTitle} />
        <meta name="twitter:description" content={themeConfig.tagline} />
      </Head>

      <div className="genre-page-root">
        {/* Hero Header with dynamic theme glow & sub-genre pills */}
        <GenreHeroBanner
          themeConfig={themeConfig}
          totalMovies={total}
          currentSlug={slugString}
          isLoading={isLoading}
        />

        {/* Floating Filter & Sorting Toolbar */}
        <GenreFilterBar
          formatFilter={formatFilter}
          sortOption={sortOption}
          onFormatChange={setFormatFilter}
          onSortChange={setSortOption}
          loadedCount={movies.length}
          totalCount={total}
          isLoading={isLoading}
        />

        {/* Main Content Area */}
        <main className="genre-content-container">
          {isLoading ? (
            <GenreGridSkeleton count={18} />
          ) : isError ? (
            <div className="genre-error-state" role="alert">
              <p className="genre-error-message">
                {errorMessage || 'Không thể tải danh sách phim theo chủ đề. Vui lòng thử lại sau.'}
              </p>
              <button
                type="button"
                className="genre-retry-button"
                onClick={retry}
              >
                Thử lại
              </button>
            </div>
          ) : movies.length === 0 ? (
            <GenreEmptyState
              genreTitle={themeConfig.title}
              currentSlug={slugString}
              hasFilters={formatFilter !== 'all'}
              onResetFilters={resetFilters}
            />
          ) : (
            <>
              <GenreMovieGrid
                movies={movies}
                hasMore={hasMore}
                totalCount={total}
                genreTitle={themeConfig.title}
                onPlayTrailer={openTrailer}
              />

              {/* Scroll Sentinel Element observed by IntersectionObserver */}
              <div
                ref={sentinelRef}
                className="scroll-sentinel"
                aria-hidden="true"
              />

              {/* Loader indicator while fetching next page */}
              {isLoadingMore && <GenreScrollLoader />}
            </>
          )}
        </main>

        {/* Interactive Trailer Modal */}
        {activeTrailerMovie && (
          <TrailerModal
            movie={activeTrailerMovie as unknown as TrailerMovie}
            onClose={closeTrailer}
          />
        )}
      </div>

      <style jsx global>{`
        .genre-page-root {
          min-height: 100vh;
          background-color: #0c0f16;
          color: #ffffff;
          overflow-x: hidden;
        }

        .genre-content-container {
          position: relative;
          width: 100%;
          min-height: calc(100vh - 280px);
          display: flex;
          flex-direction: column;
          justify-content: flex-start;
          align-items: stretch;
          padding-bottom: 3rem;
        }

        .scroll-sentinel {
          height: 30px;
          width: 100%;
          pointer-events: none;
          visibility: hidden;
        }

        .genre-error-state {
          max-width: 520px;
          margin: 4rem auto;
          padding: 2rem;
          text-align: center;
          background: rgba(22, 27, 34, 0.9);
          border: 1px solid rgba(239, 68, 68, 0.35);
          border-radius: 16px;
        }

        .genre-error-message {
          color: #fca5a5;
          font-size: 0.95rem;
          margin-bottom: 1.25rem;
        }

        .genre-retry-button {
          background: #e50914;
          color: #ffffff;
          border: none;
          border-radius: 10px;
          padding: 0.6rem 1.4rem;
          font-size: 0.9rem;
          font-weight: 600;
          cursor: pointer;
          transition: opacity 0.2s ease;
        }

        .genre-retry-button:hover {
          opacity: 0.9;
        }
      `}</style>
    </>
  );
};

export default GenrePage;
