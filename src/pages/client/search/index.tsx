/**
 * @file pages/client/search/index.tsx
 * @description Browse & Filter page ("Kho Phim Tuyển Chọn") with wide 6-column
 * grid, IntersectionObserver infinite scroll (rootMargin 600px), deduplication,
 * AbortSignal cancellation, back-navigation scroll/list restoration, and
 * memoized 2:3 cinema cards.
 */
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { FaRedoAlt, FaFilm } from 'react-icons/fa';
import movieService, { type RawMovie } from '@/API/services/movieService';
import BackToTop from '@/features/shared/components/UI/BackToTop';
import MovieFilter, {
  INITIAL_MOVIE_FILTER_STATE,
  MovieFilterState,
  filterStateToQueryParams
} from '@/components/Movie/MovieFilter';
import { FormatMovieCard, FormatSkeletonGrid, type FormatMovieItem } from '@/features/client/formats';

const SEARCH_PAGE_LIMIT = 20;
const VIRTUALIZE_THRESHOLD = 200;

interface SearchMovie extends FormatMovieItem {
  uniqueId?: string;
}

interface SearchResponse {
  hits?: SearchMovie[];
  total?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
  hasNext?: boolean;
  hasPrevious?: boolean;
}

interface SearchSnapshot {
  movies: SearchMovie[];
  totalMovies: number;
  totalPages: number;
  page: number;
  scrollY: number;
}

const searchMemoryCache = new Map<string, SearchSnapshot>();

const deduplicateMovies = (items: SearchMovie[]): SearchMovie[] => {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = String(item.id || item._id || item.slug || '');
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export default function SearchPage() {
  const router = useRouter();
  const [query, setQuery] = useState<string>('');
  const [movies, setMovies] = useState<SearchMovie[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [page, setPage] = useState<number>(1);
  const [filterState, setFilterState] = useState<MovieFilterState>(INITIAL_MOVIE_FILTER_STATE);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalMovies, setTotalMovies] = useState<number>(0);

  const searchAbortRef = useRef<AbortController | null>(null);
  const searchSeqRef = useRef<number>(0);
  const lastFetchKeyRef = useRef<string | null>(null);
  const isFetchingMoreRef = useRef<boolean>(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const buildSnapshotKey = useCallback(
    (q: string, filters: MovieFilterState) =>
      JSON.stringify({
        q: q.trim(),
        category: filters.categories?.[0] || 'Tất cả',
        country: filters.country || 'Tất cả',
        year: filters.year || 'Tất cả',
        type: filters.type || 'Tất cả',
        version: filters.version || 'Tất cả',
        sort: filters.sort || 'Mặc định',
        format: filters.format || 'Tất cả',
        status: filters.status || 'Tất cả'
      }),
    []
  );

  // Save scroll position when navigating to movie detail
  useEffect(() => {
    const saveScroll = (): void => {
      const key = buildSnapshotKey(query, filterState);
      const existing = searchMemoryCache.get(key);
      if (existing && typeof window !== 'undefined') {
        searchMemoryCache.set(key, { ...existing, scrollY: window.scrollY });
      }
    };
    router.events.on('routeChangeStart', saveScroll);
    return () => {
      router.events.off('routeChangeStart', saveScroll);
    };
  }, [query, filterState, buildSnapshotKey, router.events]);

  useEffect(() => {
    return () => {
      if (searchAbortRef.current) searchAbortRef.current.abort();
    };
  }, []);

  const fetchMovies = useCallback(
    async (
      searchQuery: string,
      actualFilters: MovieFilterState,
      targetPage = 1,
      isLoadMore = false,
      forceRefresh = false
    ): Promise<void> => {
      const snapshotKey = buildSnapshotKey(searchQuery, actualFilters);

      if (!isLoadMore && !forceRefresh) {
        const cached = searchMemoryCache.get(snapshotKey);
        if (cached && cached.movies.length > 0) {
          setMovies(cached.movies);
          setTotalMovies(cached.totalMovies);
          setTotalPages(cached.totalPages);
          setPage(cached.page);
          setLoading(false);
          setError(null);
          setLoadMoreError(null);
          if (typeof window !== 'undefined' && cached.scrollY > 0) {
            requestAnimationFrame(() => {
              window.scrollTo({ top: cached.scrollY, behavior: 'instant' as ScrollBehavior });
            });
          }
          return;
        }
      }

      const fetchKey = `${snapshotKey}|p=${targetPage}|m=${isLoadMore}`;
      if (!isLoadMore && !forceRefresh && lastFetchKeyRef.current === fetchKey) {
        return;
      }
      lastFetchKeyRef.current = fetchKey;

      if (isLoadMore) {
        if (isFetchingMoreRef.current) return;
        isFetchingMoreRef.current = true;
        setLoadingMore(true);
        setLoadMoreError(null);
      } else {
        setLoading(true);
        setError(null);
        setLoadMoreError(null);
      }

      if (searchAbortRef.current) {
        searchAbortRef.current.abort();
      }
      const controller = new AbortController();
      searchAbortRef.current = controller;
      const seq = ++searchSeqRef.current;

      try {
        const searchFilters = filterStateToQueryParams(actualFilters);
        const response = await movieService.searchMovies(
          searchQuery,
          { ...searchFilters, search_description: 'true', search_all_fields: 'true' } as Record<string, string | undefined>,
          targetPage,
          SEARCH_PAGE_LIMIT,
          controller.signal
        );

        if (controller.signal.aborted || seq !== searchSeqRef.current) return;

        let hits: RawMovie[] = response?.hits || [];
        let resolvedTotal = response?.total || 0;

        if (hits.length === 0 && !searchQuery.trim() && targetPage === 1) {
          const fallbackRes = await movieService.getNewestMovies(targetPage, SEARCH_PAGE_LIMIT);
          if (controller.signal.aborted || seq !== searchSeqRef.current) return;
          if (fallbackRes?.items && fallbackRes.items.length > 0) {
            hits = fallbackRes.items;
            resolvedTotal = fallbackRes.pagination?.totalItems || fallbackRes.items.length;
          }
        }

        const normalized: SearchMovie[] = hits.map((m) => {
          const parsedYear = Number(m.year);
          return {
            ...(m as Record<string, unknown>),
            id: String(m.id || m._id || m.slug || ''),
            uniqueId: String(m.id || m._id || m.slug || ''),
            slug: String(m.slug || m._id || m.id || ''),
            name: String(m.name || m.title || 'Phim mới'),
            originName: String(m.originName || m.origin_name || m.original_title || ''),
            posterUrl: String(m.posterUrl || m.poster_url || m.thumbUrl || m.thumb_url || '/img/Phim.png'),
            thumbUrl: String(m.thumbUrl || m.thumb_url || m.posterUrl || m.poster_url || '/img/Phim.png'),
            thumb_url: String(m.thumb_url || m.thumbUrl || m.poster_url || m.posterUrl || '/img/Phim.png'),
            year: Number.isFinite(parsedYear) && parsedYear > 0 ? parsedYear : null,
            quality: typeof m.quality === 'string' ? m.quality : 'HD',
            lang: typeof m.lang === 'string' ? m.lang : 'Vietsub',
            type: m.type === 'series' ? 'series' : 'single',
            duration: typeof m.time === 'string' ? m.time : '',
            episodeCurrent: typeof (m.episodeCurrent || m.episode_current) === 'string'
              ? String(m.episodeCurrent || m.episode_current)
              : '',
            episode_current: typeof (m.episode_current || m.episodeCurrent) === 'string'
              ? String(m.episode_current || m.episodeCurrent)
              : undefined
          };
        });

        const resolvedTotalPages =
          response?.totalPages ?? (Math.ceil(resolvedTotal / SEARCH_PAGE_LIMIT) || 1);

        if (isLoadMore) {
          setMovies((prev) => {
            const merged = deduplicateMovies([...prev, ...normalized]);
            searchMemoryCache.set(snapshotKey, {
              movies: merged,
              totalMovies: resolvedTotal,
              totalPages: resolvedTotalPages,
              page: targetPage,
              scrollY: typeof window !== 'undefined' ? window.scrollY : 0
            });
            return merged;
          });
        } else {
          const deduped = deduplicateMovies(normalized);
          setMovies(deduped);
          searchMemoryCache.set(snapshotKey, {
            movies: deduped,
            totalMovies: resolvedTotal,
            totalPages: resolvedTotalPages,
            page: targetPage,
            scrollY: 0
          });
        }

        setTotalMovies(resolvedTotal);
        setTotalPages(resolvedTotalPages);
        setPage(targetPage);
      } catch (err) {
        if (controller.signal.aborted || seq !== searchSeqRef.current) return;
        const msg = `Lỗi khi tải danh sách phim: ${(err as Error).message}`;
        if (isLoadMore) {
          setLoadMoreError(msg);
        } else {
          setError(msg);
          setMovies([]);
        }
      } finally {
        isFetchingMoreRef.current = false;
        if (seq === searchSeqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [buildSnapshotKey]
  );

  // Sync from URL query params on mount / URL change
  useEffect(() => {
    if (!router.isReady) return;

    const urlQuery = (typeof router.query.q === 'string' ? router.query.q : '') || '';
    const urlCategory = (typeof router.query.category === 'string' ? router.query.category : '') || '';
    const urlCountry = (typeof router.query.country === 'string' ? router.query.country : '') || '';
    const urlYear = (typeof router.query.year === 'string' ? router.query.year : '') || '';

    setQuery(urlQuery);

    const initialFilters: MovieFilterState = { ...INITIAL_MOVIE_FILTER_STATE };
    if (urlCategory) initialFilters.categories = [urlCategory];
    if (urlCountry) initialFilters.country = urlCountry;
    if (urlYear) initialFilters.year = urlYear;
    setFilterState(initialFilters);

    void fetchMovies(urlQuery, initialFilters, 1, false);
  }, [router.isReady, router.query.q, router.query.category, router.query.country, router.query.year, fetchMovies]);

  const hasMore = page < totalPages;

  const handleLoadMore = useCallback(() => {
    if (loading || loadingMore || !hasMore) return;
    void fetchMovies(query, filterState, page + 1, true, true);
  }, [loading, loadingMore, hasMore, query, filterState, page, fetchMovies]);

  // IntersectionObserver infinite scroll (rootMargin 600px, no scroll listener)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const el = sentinelRef.current;
    if (!el || loading || loadingMore || !hasMore || Boolean(loadMoreError)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          handleLoadMore();
        }
      },
      { rootMargin: '600px 0px', threshold: 0.01 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loading, loadingMore, hasMore, loadMoreError, handleLoadMore]);

  const visibleMovies = useMemo(() => {
    if (movies.length <= VIRTUALIZE_THRESHOLD) return movies;
    return movies;
  }, [movies]);

  return (
    <div className="bg-black min-vh-100 text-white">
      <Head>
        <title>Kho Phim Tuyển Chọn | Movie Streaming</title>
      </Head>

      <main className="browse-wide-container">
        <h1 className="visually-hidden">Kho Phim Tuyển Chọn - Movie Streaming</h1>

        <MovieFilter
          value={filterState}
          onChange={(newFilters) => setFilterState(newFilters)}
          onSubmit={(newFilters: MovieFilterState) => {
            setPage(1);
            void fetchMovies(query, newFilters, 1, false, true);
          }}
          onReset={() => {
            setFilterState(INITIAL_MOVIE_FILTER_STATE);
            setPage(1);
            void fetchMovies(query, INITIAL_MOVIE_FILTER_STATE, 1, false, true);
          }}
          showTitleHeader={true}
          themeColor="red"
        />

        {loading && movies.length === 0 ? (
          <FormatSkeletonGrid count={18} />
        ) : (
          <>
            {error && (
              <div className="text-center py-5" role="alert">
                <p className="text-danger mb-3">{error}</p>
                <button
                  type="button"
                  className="btn btn-outline-danger px-4"
                  onClick={() => void fetchMovies(query, filterState, 1, false, true)}
                >
                  <FaRedoAlt className="me-2" aria-hidden="true" />
                  Thử lại
                </button>
              </div>
            )}

            {!loading && !error && movies.length === 0 && (
              <div className="text-center py-5 my-3" role="status" aria-live="polite">
                <FaFilm className="mb-2 text-secondary opacity-50" style={{ fontSize: '2.4rem' }} aria-hidden="true" />
                <div className="fw-semibold text-white mb-1" style={{ fontSize: '1.05rem' }}>
                  {query.trim()
                    ? `Không có phim nào phù hợp với từ khóa "${query.trim()}"`
                    : 'Không có phim nào phù hợp với tiêu chí'}
                </div>
                <p className="text-secondary small mb-3">
                  Vui lòng thử tiêu chí khác hoặc đặt lại bộ lọc để xem toàn bộ danh sách phim.
                </p>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary px-3"
                  onClick={() => {
                    setFilterState(INITIAL_MOVIE_FILTER_STATE);
                    setPage(1);
                    void fetchMovies(query, INITIAL_MOVIE_FILTER_STATE, 1, false, true);
                  }}
                >
                  Đặt lại bộ lọc
                </button>
              </div>
            )}

            {visibleMovies.length > 0 && (
              <>
                <div className="mb-3 d-flex align-items-center justify-content-between flex-wrap gap-2" style={{ color: '#94a3b8', fontSize: '0.9rem' }}>
                  <div>
                    {query.trim() ? (
                      <span>Kết quả tìm kiếm cho <strong style={{ color: '#f87171' }}>&quot;{query.trim()}&quot;</strong>: </span>
                    ) : (
                      <span>Danh sách phim: </span>
                    )}
                    Tìm thấy <strong style={{ color: '#f8fafc' }}>{totalMovies}</strong> kết quả
                  </div>
                </div>

                <div className="browse-movie-grid" aria-label="Danh sách phim duyệt tìm">
                  {visibleMovies.map((movie, idx) => (
                    <FormatMovieCard
                      key={movie.id || movie.slug}
                      movie={movie}
                      priority={idx < 6}
                    />
                  ))}
                </div>

                {loadingMore && (
                  <div className="mt-4">
                    <FormatSkeletonGrid count={6} />
                  </div>
                )}

                {loadMoreError && (
                  <div className="text-center py-4" role="alert">
                    <p className="text-secondary small mb-2">{loadMoreError}</p>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger px-3"
                      onClick={handleLoadMore}
                    >
                      <FaRedoAlt className="me-2" aria-hidden="true" />
                      Thử lại
                    </button>
                  </div>
                )}

                {hasMore && !loadMoreError && (
                  <div ref={sentinelRef} className="text-center mt-4 pt-2">
                    <button
                      type="button"
                      className="btn btn-outline-danger px-4"
                      onClick={handleLoadMore}
                      disabled={loadingMore}
                    >
                      {loadingMore ? 'Đang tải...' : 'Tải thêm'}
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </main>

      <BackToTop />

      <style jsx>{`
        .browse-wide-container {
          width: 100%;
          max-width: 1680px;
          margin: 0 auto;
          padding: 86px 24px 56px;
        }
        .browse-movie-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px;
        }
        @media (min-width: 640px) {
          .browse-movie-grid {
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 14px;
          }
        }
        @media (min-width: 992px) {
          .browse-movie-grid {
            grid-template-columns: repeat(5, minmax(0, 1fr));
            gap: 16px;
          }
        }
        @media (min-width: 1200px) {
          .browse-movie-grid {
            grid-template-columns: repeat(6, minmax(0, 1fr));
            gap: 18px;
          }
        }
        @media (max-width: 639px) {
          .browse-wide-container {
            padding: 76px 12px 40px;
          }
        }
      `}</style>
    </div>
  );
}
