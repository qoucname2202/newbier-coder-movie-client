/**
 * @file useFormatMovies.ts
 * @description Custom hook for managing movie format listings with Infinite Scroll,
 * advanced search integration (`/movies/search`), deduplication by movie.id,
 * AbortSignal cancellation, and in-memory list/scroll restoration.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/router';
import { isSessionTerminated } from '@/auth/authToken';
import movieService, { type RawMovie } from '@/API/services/movieService';
import { filterStateToQueryParams, type MovieFilterState } from '@/components/Movie/MovieFilter';
import { formatClientService } from '../services/formatClientService';
import { resolveFormatDisplayName } from '../utils/formatHelpers';
import type {
  FormatMovieItem,
  FormatPaginationInfo,
  FormatSortOption,
  FormatQueryParams
} from '../types/format.types';

export interface UseFormatMoviesOptions {
  slug: string;
  defaultLimit?: number;
}

export interface UseFormatMoviesResult {
  movies: FormatMovieItem[];
  pagination: FormatPaginationInfo;
  formatTitle: string;
  isLoading: boolean;
  isLoadingMore: boolean;
  error: string | null;
  loadMoreError: string | null;
  hasMore: boolean;
  page: number;
  limit: number;
  sort: FormatSortOption;
  year: string;
  category: string;
  advancedFilter: MovieFilterState | null;
  changePage: (newPage: number) => void;
  changeSort: (newSort: FormatSortOption) => void;
  changeYear: (newYear: string) => void;
  changeCategory: (newCategory: string) => void;
  applyAdvancedFilter: (filters: MovieFilterState) => void;
  resetAdvancedFilter: () => void;
  loadMore: () => void;
  retry: () => void;
  retryLoadMore: () => void;
}

interface FormatSnapshot {
  movies: FormatMovieItem[];
  pagination: FormatPaginationInfo;
  page: number;
  scrollY: number;
}

/** In-memory cache keyed by filter state for instant back-navigation restoration. */
const formatMemoryCache = new Map<string, FormatSnapshot>();

const deduplicateById = (items: FormatMovieItem[]): FormatMovieItem[] => {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = String(item.id || item._id || item.slug || '');
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const normalizeRawMovieToFormatItem = (m: RawMovie): FormatMovieItem => {
  const parsedYear = Number(m.year);
  return {
    ...(m as Record<string, unknown>),
    id: String(m.id || m._id || m.slug || ''),
    slug: String(m.slug || m._id || m.id || ''),
    name: String(m.name || m.title || 'Phim mới'),
    originName: String(m.originName || m.origin_name || m.original_title || ''),
    posterUrl: String(m.posterUrl || m.poster_url || m.thumbUrl || m.thumb_url || '/img/Phim.png'),
    thumbUrl: String(m.thumbUrl || m.thumb_url || m.posterUrl || m.poster_url || '/img/Phim.png'),
    year: Number.isFinite(parsedYear) && parsedYear > 0 ? parsedYear : null,
    quality: typeof m.quality === 'string' ? m.quality : 'HD',
    lang: typeof m.lang === 'string' ? m.lang : 'Vietsub',
    type: m.type === 'series' ? 'series' : 'single',
    duration: typeof m.time === 'string' ? m.time : '',
    episodeCurrent:
      typeof (m.episodeCurrent || m.episode_current) === 'string'
        ? String(m.episodeCurrent || m.episode_current)
        : ''
  };
};

export function useFormatMovies({
  slug,
  defaultLimit = 20
}: UseFormatMoviesOptions): UseFormatMoviesResult {
  const router = useRouter();

  const [movies, setMovies] = useState<FormatMovieItem[]>([]);
  const [pagination, setPagination] = useState<FormatPaginationInfo>({
    currentPage: 1,
    totalPages: 1,
    totalItems: 0,
    limit: defaultLimit,
    hasNext: false,
    hasPrevious: false
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);

  const [page, setPage] = useState<number>(1);
  const [limit, setLimit] = useState<number>(defaultLimit);
  const [sort, setSort] = useState<FormatSortOption>('newest');
  const [year, setYear] = useState<string>('all');
  const [category, setCategory] = useState<string>('all');
  const [advancedFilter, setAdvancedFilter] = useState<MovieFilterState | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const loadMoreAbortRef = useRef<AbortController | null>(null);
  const isFetchingMoreRef = useRef<boolean>(false);
  const formatTitle = resolveFormatDisplayName(slug);

  const cacheKey = advancedFilter
    ? `adv|${slug}|${JSON.stringify(filterStateToQueryParams(advancedFilter))}|${limit}`
    : `${slug}|${sort}|${year}|${category}|${limit}`;

  // Sync from URL query params when router is ready
  useEffect(() => {
    if (!router.isReady) return;

    const qLimit = router.query.limit ? parseInt(String(router.query.limit), 10) : defaultLimit;
    const qSort = (router.query.sort as FormatSortOption) || 'newest';
    const qYear = router.query.year ? String(router.query.year) : 'all';
    const qCategory = router.query.category ? String(router.query.category) : 'all';

    setPage(1);
    setLimit(Number.isFinite(qLimit) && qLimit > 0 ? qLimit : defaultLimit);
    setSort(qSort);
    setYear(qYear);
    setCategory(qCategory);
    setAdvancedFilter(null);
  }, [router.isReady, router.query.limit, router.query.sort, router.query.year, router.query.category, slug, defaultLimit]);

  // Save scroll position on route change away from this page
  useEffect(() => {
    const saveScroll = (): void => {
      const existing = formatMemoryCache.get(cacheKey);
      if (existing && typeof window !== 'undefined') {
        formatMemoryCache.set(cacheKey, { ...existing, scrollY: window.scrollY });
      }
    };
    router.events.on('routeChangeStart', saveScroll);
    return () => {
      router.events.off('routeChangeStart', saveScroll);
    };
  }, [cacheKey, router.events]);

  const fetchFormatOrAdvancedPage = useCallback(
    async (targetPage: number, signal: AbortSignal): Promise<{
      data: FormatMovieItem[];
      pagination: FormatPaginationInfo;
    }> => {
      if (advancedFilter) {
        const searchParams = filterStateToQueryParams(advancedFilter);
        const searchRes = await movieService.searchMovies(
          '',
          searchParams as Record<string, string | undefined>,
          targetPage,
          limit,
          signal
        );
        const normalized = searchRes.hits.map(normalizeRawMovieToFormatItem);
        return {
          data: normalized,
          pagination: {
            currentPage: searchRes.page,
            totalPages: Math.max(searchRes.totalPages, 1),
            totalItems: searchRes.total,
            limit: searchRes.limit,
            hasNext: searchRes.hasNext,
            hasPrevious: searchRes.hasPrevious
          }
        };
      }

      const queryParams: FormatQueryParams = {
        slug,
        page: targetPage,
        limit,
        sort,
        year: year !== 'all' ? year : undefined,
        category: category !== 'all' ? category : undefined
      };
      const result = await formatClientService.getMoviesByFormat(queryParams, signal);
      return {
        data: result.data,
        pagination: {
          currentPage: result.page,
          totalPages: Math.max(result.totalPages, 1),
          totalItems: result.total,
          limit: result.limit,
          hasNext: result.hasNext,
          hasPrevious: result.hasPrevious
        }
      };
    },
    [advancedFilter, slug, limit, sort, year, category]
  );

  // Initial page 1 load (with back-navigation restoration)
  const loadData = useCallback(async (forceRefresh = false) => {
    if (isSessionTerminated()) {
      setIsLoading(false);
      return;
    }

    if (!forceRefresh) {
      const cached = formatMemoryCache.get(cacheKey);
      if (cached && cached.movies.length > 0) {
        setMovies(cached.movies);
        setPagination(cached.pagination);
        setPage(cached.page);
        setIsLoading(false);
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

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    setError(null);
    setLoadMoreError(null);

    try {
      const result = await fetchFormatOrAdvancedPage(1, controller.signal);
      if (controller.signal.aborted) return;

      const deduped = deduplicateById(result.data);
      setMovies(deduped);
      setPagination(result.pagination);
      setPage(1);

      formatMemoryCache.set(cacheKey, {
        movies: deduped,
        pagination: result.pagination,
        page: 1,
        scrollY: 0
      });
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      const message = err instanceof Error ? err.message : 'Không thể tải danh sách phim';
      setError(message);
      setMovies([]);
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [cacheKey, fetchFormatOrAdvancedPage]);

  useEffect(() => {
    if (!router.isReady || !slug) return;
    void loadData(false);

    return () => {
      if (abortControllerRef.current) abortControllerRef.current.abort();
      if (loadMoreAbortRef.current) loadMoreAbortRef.current.abort();
    };
  }, [router.isReady, slug, loadData]);

  // Infinite scroll: load next page and append deduplicated movies
  const loadMore = useCallback(async () => {
    if (isFetchingMoreRef.current || isLoading || !pagination.hasNext) return;
    if (isSessionTerminated()) return;

    isFetchingMoreRef.current = true;
    setIsLoadingMore(true);
    setLoadMoreError(null);

    if (loadMoreAbortRef.current) {
      loadMoreAbortRef.current.abort();
    }
    const controller = new AbortController();
    loadMoreAbortRef.current = controller;

    const nextPage = page + 1;

    try {
      const result = await fetchFormatOrAdvancedPage(nextPage, controller.signal);
      if (controller.signal.aborted) return;

      setMovies((prev) => {
        const merged = deduplicateById([...prev, ...result.data]);
        setPagination(result.pagination);
        setPage(nextPage);
        formatMemoryCache.set(cacheKey, {
          movies: merged,
          pagination: result.pagination,
          page: nextPage,
          scrollY: typeof window !== 'undefined' ? window.scrollY : 0
        });
        return merged;
      });
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      const message = err instanceof Error ? err.message : 'Không thể tải thêm phim';
      setLoadMoreError(message);
    } finally {
      isFetchingMoreRef.current = false;
      if (!controller.signal.aborted) {
        setIsLoadingMore(false);
      }
    }
  }, [isLoading, pagination.hasNext, page, fetchFormatOrAdvancedPage, cacheKey]);

  const updateQueryUrl = useCallback(
    (newParams: { page?: number; sort?: string; year?: string; category?: string }) => {
      if (!router.isReady) return;

      const currentQuery = { ...router.query };
      if (newParams.page !== undefined) currentQuery.page = String(newParams.page);
      if (newParams.sort !== undefined) currentQuery.sort = newParams.sort;
      if (newParams.year !== undefined) {
        if (newParams.year === 'all') delete currentQuery.year;
        else currentQuery.year = newParams.year;
      }
      if (newParams.category !== undefined) {
        if (newParams.category === 'all') delete currentQuery.category;
        else currentQuery.category = newParams.category;
      }

      void router.push(
        { pathname: router.pathname, query: currentQuery },
        undefined,
        { shallow: true, scroll: false }
      );
    },
    [router]
  );

  const changePage = useCallback(
    (newPage: number) => {
      if (newPage < 1 || newPage > pagination.totalPages || newPage === page) return;
      setPage(newPage);
      updateQueryUrl({ page: newPage });
    },
    [page, pagination.totalPages, updateQueryUrl]
  );

  const changeSort = useCallback(
    (newSort: FormatSortOption) => {
      if (newSort === sort) return;
      setSort(newSort);
      setPage(1);
      updateQueryUrl({ sort: newSort, page: 1 });
    },
    [sort, updateQueryUrl]
  );

  const changeYear = useCallback(
    (newYear: string) => {
      if (newYear === year) return;
      setYear(newYear);
      setPage(1);
      updateQueryUrl({ year: newYear, page: 1 });
    },
    [year, updateQueryUrl]
  );

  const changeCategory = useCallback(
    (newCat: string) => {
      if (newCat === category) return;
      setCategory(newCat);
      setPage(1);
      updateQueryUrl({ category: newCat, page: 1 });
    },
    [category, updateQueryUrl]
  );

  const applyAdvancedFilter = useCallback((filters: MovieFilterState) => {
    setPage(1);
    setAdvancedFilter(filters);
  }, []);

  const resetAdvancedFilter = useCallback(() => {
    setPage(1);
    setAdvancedFilter(null);
    setYear('all');
    setCategory('all');
    setSort('newest');
  }, []);

  const retry = useCallback(() => {
    void loadData(true);
  }, [loadData]);

  const retryLoadMore = useCallback(() => {
    setLoadMoreError(null);
    void loadMore();
  }, [loadMore]);

  return {
    movies,
    pagination,
    formatTitle,
    isLoading,
    isLoadingMore,
    error,
    loadMoreError,
    hasMore: pagination.hasNext,
    page,
    limit,
    sort,
    year,
    category,
    advancedFilter,
    changePage,
    changeSort,
    changeYear,
    changeCategory,
    applyAdvancedFilter,
    resetAdvancedFilter,
    loadMore: () => { void loadMore(); },
    retry,
    retryLoadMore
  };
}
