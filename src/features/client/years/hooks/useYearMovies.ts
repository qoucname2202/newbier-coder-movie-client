/**
 * @file useYearMovies.ts
 * @description Custom hook orchestrating Year movie listings, URL query synchronization,
 * pagination, sorting, error states, and AbortController cancellation.
 */

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useRouter } from 'next/router';
import { isSessionTerminated } from '@/auth/authToken';
import { CLIENT_YEAR_CONSTANTS } from '@/constants/clientYearConstants';
import { yearClientService as defaultYearClientService } from '../services/yearClientService';
import { yearSortOptionSchema, type YearSortOption } from '../schemas/year.schema';
import { isAbortError, resolveYearDisplayName } from '../utils/yearHelpers';
import type {
  IYearClientService,
  YearMovieItem,
  YearMoviesQueryParams,
  YearPaginationInfo,
} from '../types/year.types';

export interface UseYearMoviesOptions {
  slug: string;
  defaultLimit?: number;
  service?: IYearClientService;
}

export interface UseYearMoviesResult {
  movies: YearMovieItem[];
  pagination: YearPaginationInfo;
  yearLabel: string;
  isLoading: boolean;
  error: string | null;
  page: number;
  limit: number;
  sort: YearSortOption;
  changePage: (newPage: number) => void;
  changeSort: (newSort: YearSortOption) => void;
  changeYearSlug: (nextYearSlug: string) => void;
  retry: () => void;
}

/**
 * Manages state, URL query sync, and data fetching for the Year Movies listing page.
 *
 * @param options - Year slug, default page limit, and optional injected service.
 * @returns Movie list, pagination info, loading/error states, and user action handlers.
 */
export function useYearMovies({
  slug,
  defaultLimit = CLIENT_YEAR_CONSTANTS.PAGINATION.DEFAULT_LIMIT,
  service = defaultYearClientService,
}: UseYearMoviesOptions): UseYearMoviesResult {
  const router = useRouter();

  const [movies, setMovies] = useState<YearMovieItem[]>([]);
  const [pagination, setPagination] = useState<YearPaginationInfo>({
    currentPage: CLIENT_YEAR_CONSTANTS.PAGINATION.DEFAULT_PAGE,
    totalPages: 1,
    totalItems: 0,
    limit: defaultLimit,
    hasNext: false,
    hasPrevious: false,
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  const abortControllerRef = useRef<AbortController | null>(null);
  const yearLabel = resolveYearDisplayName(slug);

  const page = useMemo<number>(() => {
    if (!router.isReady || !router.query.page) return 1;
    const rawPage = parseInt(String(router.query.page), 10);
    return Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  }, [router.isReady, router.query.page]);

  const limit = useMemo<number>(() => {
    if (!router.isReady || !router.query.limit) return defaultLimit;
    const rawLimit = parseInt(String(router.query.limit), 10);
    return Number.isFinite(rawLimit) &&
      rawLimit > 0 &&
      rawLimit <= CLIENT_YEAR_CONSTANTS.PAGINATION.MAX_LIMIT
      ? rawLimit
      : defaultLimit;
  }, [router.isReady, router.query.limit, defaultLimit]);

  const sort = useMemo<YearSortOption>(() => {
    if (!router.isReady) return 'newest';
    const parsedSort = yearSortOptionSchema.safeParse(router.query.sort);
    return parsedSort.success ? parsedSort.data : 'newest';
  }, [router.isReady, router.query.sort]);

  const loadData = useCallback(
    async (externalSignal?: AbortSignal): Promise<void> => {
      if (!slug) {
        setIsLoading(false);
        return;
      }

      if (isSessionTerminated()) {
        setIsLoading(false);
        return;
      }

      if (!externalSignal) {
        abortControllerRef.current?.abort();
        abortControllerRef.current = new AbortController();
      }
      const signal = externalSignal ?? abortControllerRef.current?.signal;

      setIsLoading(true);
      setError(null);

      const queryParams: YearMoviesQueryParams = {
        slug,
        page,
        limit,
        sort,
      };

      try {
        const result = await service.getMoviesByYear(queryParams, signal);
        if (signal?.aborted) return;

        setMovies(result.data);
        setPagination({
          currentPage: result.page,
          totalPages: Math.max(result.totalPages, 1),
          totalItems: result.total,
          limit: result.limit,
          hasNext: result.hasNext,
          hasPrevious: result.hasPrevious,
        });
      } catch (err: unknown) {
        if (signal?.aborted || isAbortError(err)) return;
        const message =
          err instanceof Error ? err.message : CLIENT_YEAR_CONSTANTS.MESSAGES.FETCH_MOVIES_ERROR;
        setError(message);
        setMovies([]);
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [slug, page, limit, sort, service]
  );

  useEffect(() => {
    if (!router.isReady || !slug) return;

    const controller = new AbortController();
    const timerId = window.setTimeout(() => {
      void loadData(controller.signal);
    }, 0);

    return () => {
      window.clearTimeout(timerId);
      controller.abort();
      abortControllerRef.current?.abort();
    };
  }, [router.isReady, slug, loadData, reloadNonce]);

  const updateQueryUrl = useCallback(
    (nextParams: { page?: number; sort?: YearSortOption }): void => {
      if (!router.isReady) return;

      const currentQuery: Record<string, string | string[] | undefined> = { ...router.query };
      if (nextParams.page !== undefined) {
        currentQuery.page = String(nextParams.page);
      }
      if (nextParams.sort !== undefined) {
        if (nextParams.sort === 'newest') {
          delete currentQuery.sort;
        } else {
          currentQuery.sort = nextParams.sort;
        }
      }

      const cleanBasePath = router.asPath.split('?')[0];
      const searchParams = new URLSearchParams();
      if (currentQuery.page) searchParams.set('page', String(currentQuery.page));
      searchParams.set('limit', String(currentQuery.limit || limit));
      if (currentQuery.sort) searchParams.set('sort', String(currentQuery.sort));

      void router.push(
        {
          pathname: router.pathname,
          query: currentQuery,
        },
        `${cleanBasePath}?${searchParams.toString()}`,
        { shallow: true, scroll: false }
      );
    },
    [router, limit]
  );

  const changePage = useCallback(
    (newPage: number): void => {
      if (newPage < 1 || newPage > pagination.totalPages || newPage === page) return;
      updateQueryUrl({ page: newPage });
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [page, pagination.totalPages, updateQueryUrl]
  );

  const changeSort = useCallback(
    (newSort: YearSortOption): void => {
      if (newSort === sort) return;
      updateQueryUrl({ sort: newSort, page: 1 });
    },
    [sort, updateQueryUrl]
  );

  const changeYearSlug = useCallback(
    (nextYearSlug: string): void => {
      const cleaned = nextYearSlug.trim();
      if (!cleaned || cleaned === slug) return;
      void router.push(
        CLIENT_YEAR_CONSTANTS.ROUTES.buildYearMoviesHref(cleaned, 1, limit)
      );
    },
    [router, slug, limit]
  );

  const retry = useCallback((): void => {
    setReloadNonce((prev) => prev + 1);
  }, []);

  return {
    movies,
    pagination,
    yearLabel,
    isLoading,
    error,
    page,
    limit,
    sort,
    changePage,
    changeSort,
    changeYearSlug,
    retry,
  };
}
