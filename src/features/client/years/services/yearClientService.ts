/**
 * @file yearClientService.ts
 * @description Dependency-injectable client service for fetching active release years
 * (`GET /api/v1/years`) and paginated movies by release year (`GET /api/v1/years/:year/movies`).
 * Enforces Zod runtime validation, standardized AppError mapping, structured logging,
 * token refresh on 401, and multi-tier caching.
 */

import { apiPath, withQuery } from '@/config/apiPaths';
import { DEFAULT_PRODUCTION_API, getApiBaseUrl } from '@/config/apiBase';
import {
  getAccessToken,
  ensureFreshToken,
  hasActiveSessionMarker,
  isSessionTerminated,
  handleSessionHardFailure,
} from '@/auth/authToken';
import { ensureSessionReady } from '@/utils/accessTokenStore';
import { CLIENT_YEAR_CONSTANTS } from '@/constants/clientYearConstants';
import { AppError, parseApiError } from '@/utils/errors/appError';
import { createLogger, createRequestTraceId, type AppLogger } from '@/utils/logger';
import type { YearEntity } from '@/features/admin/years/types/year.types';
import {
  yearsListApiResponseSchema,
  yearsListQuerySchema,
  yearMoviesApiResponseSchema,
  yearMoviesQueryParamsSchema,
} from '../schemas/year.schema';
import {
  isAbortError,
  mapYearDtoToEntity,
  mapYearHttpStatusToAppError,
  mapYearMovieDtoToItem,
  sortActiveYearsDesc,
  sortYearMovies,
} from '../utils/yearHelpers';
import type {
  GetActiveYearsOptions,
  IYearClientService,
  YearMoviesPaginationPayload,
  YearMoviesQueryParams,
} from '../types/year.types';

/**
 * Injected dependencies for `YearClientService`.
 * All runtime capabilities can be overridden in unit tests without global monkey-patching.
 */
export interface YearClientServiceDeps {
  fetcher?: typeof fetch;
  getBaseUrl?: () => string;
  ensureReady?: () => Promise<unknown>;
  getToken?: () => string | null;
  hasActiveSession?: () => boolean;
  refreshToken?: (thresholdSeconds?: number) => Promise<string>;
  isSessionTerminated?: () => boolean;
  handleHardFailure?: (forceRedirect?: boolean) => void;
  logger?: AppLogger;
  getStorage?: () => Storage | null;
}

interface CachedYearsEntry {
  timestamp: number;
  items: YearEntity[];
}

/**
 * Client-facing Release Year Service with explicit Dependency Injection.
 */
export class YearClientService implements IYearClientService {
  private readonly fetcher: typeof fetch;
  private readonly getBaseUrl: () => string;
  private readonly ensureReady: () => Promise<unknown>;
  private readonly getToken: () => string | null;
  private readonly hasActiveSession: () => boolean;
  private readonly refreshToken: (thresholdSeconds?: number) => Promise<string>;
  private readonly checkSessionTerminated: () => boolean;
  private readonly handleHardFailure: (forceRedirect?: boolean) => void;
  private readonly logger: AppLogger;
  private readonly getStorage: () => Storage | null;

  private cachedActiveYears: YearEntity[] | null = null;
  private cachedAt: number = 0;
  private inFlightYearsPromise: Promise<YearEntity[]> | null = null;

  /**
   * Creates a new `YearClientService` instance.
   *
   * @param deps - Optional dependency overrides for HTTP transport, auth, logging, and storage.
   */
  constructor(deps: YearClientServiceDeps = {}) {
    this.fetcher =
      deps.fetcher ??
      ((input: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(input, init));
    this.getBaseUrl = deps.getBaseUrl ?? getApiBaseUrl;
    this.ensureReady = deps.ensureReady ?? (() => ensureSessionReady());
    this.getToken = deps.getToken ?? getAccessToken;
    this.hasActiveSession = deps.hasActiveSession ?? hasActiveSessionMarker;
    this.refreshToken = deps.refreshToken ?? ensureFreshToken;
    this.checkSessionTerminated = deps.isSessionTerminated ?? isSessionTerminated;
    this.handleHardFailure = deps.handleHardFailure ?? handleSessionHardFailure;
    this.logger = deps.logger ?? createLogger('YearClientService');
    this.getStorage =
      deps.getStorage ??
      (() => (typeof window !== 'undefined' ? window.sessionStorage : null));
  }

  /**
   * Synchronously reads active release years from memory or sessionStorage cache when valid.
   *
   * @returns Cached active years array, or empty array on cache miss/expiration.
   */
  getCachedActiveYears(): YearEntity[] {
    const now = Date.now();
    if (
      this.cachedActiveYears &&
      this.cachedActiveYears.length > 0 &&
      now - this.cachedAt < CLIENT_YEAR_CONSTANTS.CACHE.YEARS_TTL_MS
    ) {
      return this.cachedActiveYears;
    }

    const storage = this.getStorage();
    if (!storage) return [];

    try {
      const raw = storage.getItem(CLIENT_YEAR_CONSTANTS.CACHE.YEARS_SESSION_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as CachedYearsEntry;
      if (
        parsed &&
        Array.isArray(parsed.items) &&
        parsed.items.length > 0 &&
        typeof parsed.timestamp === 'number' &&
        now - parsed.timestamp < CLIENT_YEAR_CONSTANTS.CACHE.YEARS_TTL_MS
      ) {
        this.cachedActiveYears = parsed.items;
        this.cachedAt = parsed.timestamp;
        return parsed.items;
      }
    } catch {
      // Storage unavailable or corrupted JSON; ignore and fetch fresh data
    }

    return [];
  }

  /**
   * Fetches active release years from `GET /api/v1/years?page=1&limit=20&sort=name`.
   * Automatically fetches subsequent pages when `hasNext` is true (capped by `MAX_MENU_PAGES`),
   * filters out inactive years (`isActive: false`), and sorts chronologically descending.
   *
   * @param signal - Optional AbortSignal for request cancellation.
   * @param options - Optional pagination or cache bypass flags.
   * @returns Active `YearEntity` array sorted newest first.
   */
  async getActiveYears(
    signal?: AbortSignal,
    options: GetActiveYearsOptions = {}
  ): Promise<YearEntity[]> {
    if (!options.forceRefresh) {
      const cached = this.getCachedActiveYears();
      if (cached.length > 0) {
        return cached;
      }
    }

    if (this.inFlightYearsPromise && !options.forceRefresh) {
      return this.inFlightYearsPromise;
    }

    const validatedQuery = yearsListQuerySchema.safeParse({
      page: options.page ?? CLIENT_YEAR_CONSTANTS.PAGINATION.YEARS_MENU_PAGE,
      limit: options.limit ?? CLIENT_YEAR_CONSTANTS.PAGINATION.YEARS_MENU_LIMIT,
      sort: options.sort ?? CLIENT_YEAR_CONSTANTS.PAGINATION.YEARS_MENU_SORT,
    });

    const queryParams = validatedQuery.success
      ? validatedQuery.data
      : {
          page: CLIENT_YEAR_CONSTANTS.PAGINATION.YEARS_MENU_PAGE,
          limit: CLIENT_YEAR_CONSTANTS.PAGINATION.YEARS_MENU_LIMIT,
          sort: CLIENT_YEAR_CONSTANTS.PAGINATION.YEARS_MENU_SORT,
        };

    const runRequest = async (): Promise<YearEntity[]> => {
      const allEntities: YearEntity[] = [];
      let currentPage = queryParams.page;
      let shouldFetchNext = true;
      let pagesFetched = 0;

      while (shouldFetchNext && pagesFetched < CLIENT_YEAR_CONSTANTS.PAGINATION.MAX_MENU_PAGES) {
        const endpoint = withQuery(apiPath('taxonomyYears'), {
          page: currentPage,
          limit: queryParams.limit,
          sort: queryParams.sort,
        });

        const payload = await this.requestWithValidation(
          endpoint,
          'GET_ACTIVE_YEARS',
          (json) => yearsListApiResponseSchema.safeParse(json),
          CLIENT_YEAR_CONSTANTS.MESSAGES.FETCH_YEARS_ERROR,
          signal
        );

        if (
          payload.responseStatus &&
          payload.responseStatus.responseCode !== '000000'
        ) {
          throw new AppError(
            payload.responseStatus.responseMessage ||
              CLIENT_YEAR_CONSTANTS.MESSAGES.FETCH_YEARS_ERROR,
            422,
            payload.responseStatus.responseCode
          );
        }

        const pageItems = payload.responseData.data.map(mapYearDtoToEntity);
        allEntities.push(...pageItems);
        pagesFetched += 1;

        const hasMorePages =
          Boolean(payload.responseData.hasNext) &&
          currentPage < (payload.responseData.totalPages || 1);

        shouldFetchNext = hasMorePages && options.page === undefined;
        currentPage += 1;
      }

      const uniqueBySlug = new Map<string, YearEntity>();
      for (const item of allEntities) {
        if (item.isActive !== false && item.slug) {
          uniqueBySlug.set(item.slug, item);
        }
      }

      const sortedActive = sortActiveYearsDesc(Array.from(uniqueBySlug.values()));
      this.persistYearsCache(sortedActive);
      return sortedActive;
    };

    const promise = runRequest().finally(() => {
      if (this.inFlightYearsPromise === promise) {
        this.inFlightYearsPromise = null;
      }
    });

    if (!options.forceRefresh) {
      this.inFlightYearsPromise = promise;
    }

    return promise;
  }

  /**
   * Fetches paginated movies for a specific release year via `GET /api/v1/years/:year/movies`.
   *
   * @param params - Query parameters (`slug`, `page`, `limit`, `sort`).
   * @param signal - Optional AbortSignal for cancelling stale requests.
   * @returns Validated, normalized pagination payload of `YearMovieItem`.
   */
  async getMoviesByYear(
    params: YearMoviesQueryParams,
    signal?: AbortSignal
  ): Promise<YearMoviesPaginationPayload> {
    const emptyFallback: YearMoviesPaginationPayload = {
      data: [],
      total: 0,
      page: params.page || CLIENT_YEAR_CONSTANTS.PAGINATION.DEFAULT_PAGE,
      limit: params.limit || CLIENT_YEAR_CONSTANTS.PAGINATION.DEFAULT_LIMIT,
      totalPages: 1,
      hasNext: false,
      hasPrevious: false,
    };

    if (this.checkSessionTerminated()) {
      return emptyFallback;
    }

    const parsedParams = yearMoviesQueryParamsSchema.safeParse(params);
    if (!parsedParams.success) {
      throw new AppError(
        CLIENT_YEAR_CONSTANTS.MESSAGES.INVALID_YEAR_PARAM,
        400,
        'VALIDATION_ERROR'
      );
    }

    const validated = parsedParams.data;
    const cleanSlug = validated.slug.trim();

    const queryRecord: Record<string, string | number | undefined> = {
      page: validated.page,
      limit: validated.limit,
    };
    if (validated.sort && validated.sort !== 'newest') {
      queryRecord.sort = validated.sort;
    }

    const endpoint = withQuery(apiPath('moviesByYear', cleanSlug), queryRecord);

    const payload = await this.requestWithValidation(
      endpoint,
      'GET_MOVIES_BY_YEAR',
      (json) => yearMoviesApiResponseSchema.safeParse(json),
      CLIENT_YEAR_CONSTANTS.MESSAGES.FETCH_MOVIES_ERROR,
      signal
    );

    if (
      payload.responseStatus &&
      payload.responseStatus.responseCode !== '000000'
    ) {
      throw new AppError(
        payload.responseStatus.responseMessage ||
          CLIENT_YEAR_CONSTANTS.MESSAGES.FETCH_MOVIES_ERROR,
        422,
        payload.responseStatus.responseCode
      );
    }

    const normalizedMovies = payload.responseData.data
      .map(mapYearMovieDtoToItem)
      .filter((movie) => Boolean(movie.slug || movie.id));

    const sortedMovies = sortYearMovies(normalizedMovies, validated.sort);
    const pagination = payload.responseData.pagination;
    const currentPage = pagination?.page ?? payload.responseData.page ?? validated.page;
    const currentLimit = pagination?.limit ?? payload.responseData.limit ?? validated.limit;
    const totalItems =
      pagination?.totalItems ?? payload.responseData.total ?? sortedMovies.length;
    const totalPages = Math.max(
      pagination?.totalPages ?? payload.responseData.totalPages ?? 1,
      1
    );

    return {
      data: sortedMovies,
      total: totalItems,
      page: currentPage,
      limit: currentLimit,
      totalPages,
      hasNext:
        typeof payload.responseData.hasNext === 'boolean'
          ? payload.responseData.hasNext
          : currentPage < totalPages,
      hasPrevious:
        typeof payload.responseData.hasPrevious === 'boolean'
          ? payload.responseData.hasPrevious
          : currentPage > 1,
    };
  }

  /**
   * Clears in-memory and sessionStorage year caches.
   */
  clearCache(): void {
    this.cachedActiveYears = null;
    this.cachedAt = 0;
    this.inFlightYearsPromise = null;

    const storage = this.getStorage();
    if (storage) {
      try {
        storage.removeItem(CLIENT_YEAR_CONSTANTS.CACHE.YEARS_SESSION_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  }

  private persistYearsCache(items: YearEntity[]): void {
    const now = Date.now();
    this.cachedActiveYears = items;
    this.cachedAt = now;

    const storage = this.getStorage();
    if (!storage || items.length === 0) return;

    try {
      const entry: CachedYearsEntry = { timestamp: now, items };
      storage.setItem(
        CLIENT_YEAR_CONSTANTS.CACHE.YEARS_SESSION_KEY,
        JSON.stringify(entry)
      );
    } catch {
      // Ignore quota exceeded / private mode errors
    }
  }

  private buildFullUrl(endpoint: string): string {
    const resolvedBase = this.getBaseUrl() || DEFAULT_PRODUCTION_API;
    const base = resolvedBase.replace(/\/+$/, '');
    const normalizedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    return `${base}${normalizedEndpoint}`;
  }

  private async requestWithValidation<T>(
    endpoint: string,
    action: string,
    parseFn: (json: unknown) => { success: true; data: T } | { success: false },
    fallbackMessage: string,
    signal?: AbortSignal
  ): Promise<T> {
    const requestId = createRequestTraceId();
    const startTime = Date.now();
    const fullUrl = this.buildFullUrl(endpoint);

    try {
      await this.ensureReady();
    } catch {
      // Proceed without token if session restore fails
    }

    const headers: Record<string, string> = {
      Accept: 'application/json',
    };

    const token = this.getToken();
    if (token && token !== 'undefined' && token !== 'null') {
      headers.Authorization = `Bearer ${token}`;
    }

    this.logger.debug('Sending request', { action, requestId, endpoint });

    try {
      let response = await this.fetcher(fullUrl, {
        method: 'GET',
        headers,
        signal,
      });

      if (
        response.status === 401 &&
        !this.checkSessionTerminated() &&
        (Boolean(token) || this.hasActiveSession())
      ) {
        try {
          const freshToken = await this.refreshToken(0);
          if (freshToken) {
            headers.Authorization = `Bearer ${freshToken}`;
            response = await this.fetcher(fullUrl, {
              method: 'GET',
              headers,
              signal,
            });
          }
        } catch {
          this.handleHardFailure(true);
          throw mapYearHttpStatusToAppError(401, fallbackMessage);
        }
      }

      if (!response.ok) {
        const mappedError = mapYearHttpStatusToAppError(response.status, fallbackMessage);
        this.logger.warn('HTTP error response received', {
          action,
          requestId,
          endpoint,
          status: response.status,
          errorCode: mappedError.code,
          durationMs: Date.now() - startTime,
        });
        throw mappedError;
      }

      const json: unknown = await response.json();
      const parsed = parseFn(json);

      if (!parsed.success) {
        this.logger.error('API response schema validation failed', {
          action,
          requestId,
          endpoint,
          status: response.status,
          errorCode: 'SCHEMA_VALIDATION_ERROR',
          durationMs: Date.now() - startTime,
        });
        throw new AppError(fallbackMessage, 502, 'SCHEMA_VALIDATION_ERROR');
      }

      this.logger.debug('Request succeeded', {
        action,
        requestId,
        endpoint,
        status: response.status,
        durationMs: Date.now() - startTime,
      });

      return parsed.data;
    } catch (err: unknown) {
      if (signal?.aborted || isAbortError(err)) {
        throw err;
      }
      if (err instanceof AppError) {
        throw err;
      }

      const appError = parseApiError(err, CLIENT_YEAR_CONSTANTS.MESSAGES.NETWORK_ERROR);
      this.logger.error('Request failed unexpectedly', {
        action,
        requestId,
        endpoint,
        status: appError.statusCode,
        errorCode: appError.code,
        durationMs: Date.now() - startTime,
      });
      throw appError;
    }
  }
}

/**
 * Factory helper to construct `YearClientService` with optional Dependency Injection overrides.
 *
 * @param deps - Optional dependency overrides.
 * @returns Configured `IYearClientService` instance.
 */
export function createYearClientService(deps?: YearClientServiceDeps): IYearClientService {
  return new YearClientService(deps);
}

export const yearClientService: IYearClientService = createYearClientService();
