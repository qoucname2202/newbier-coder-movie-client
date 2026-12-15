/**
 * @file categoryClientService.ts
 * @description Dependency-injectable client service for fetching categories
 * (`GET /api/v1/categories?page=1&limit=20`) and paginated movies by category
 * (`GET /api/v1/categories/:slug/movies?page=1&limit=20`).
 */

import { apiUrl, withQuery } from '@/config/apiPaths';
import { getStoredAccessToken } from '@/API/services/authService';
import { CLIENT_CATEGORY_CONSTANTS } from '@/constants/clientCategoryConstants';
import { AppError } from '@/utils/errors/appError';
import { createLogger, createRequestTraceId, type AppLogger } from '@/utils/logger';
import {
  categoriesListApiResponseSchema,
  categoryMoviesApiResponseSchema,
  categoryMoviesQuerySchema,
  type CategoryDto,
  type CategoryMovieDto,
  type CategoryMovieSortField,
  type CategoryMovieSortOrder
} from '../schemas/category.schema';

export interface CategoryEntity {
  id: string;
  name: string;
  slug: string;
  movieCount: number;
}

export interface CategoryMoviesPaginatedResult {
  items: CategoryMovieDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

export interface CategoryHttpResponse {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}

export type CategoryHttpClient = (
  url: string,
  init?: RequestInit
) => Promise<CategoryHttpResponse>;

export interface CategoryMoviesSortParams {
  sort?: CategoryMovieSortField;
  order?: CategoryMovieSortOrder;
}

export interface ICategoryClientService {
  getCategories(page?: number, limit?: number, signal?: AbortSignal): Promise<CategoryEntity[]>;
  getCategoryMovies(
    slug: string,
    page?: number,
    limit?: number,
    signal?: AbortSignal,
    sortParams?: CategoryMoviesSortParams
  ): Promise<CategoryMoviesPaginatedResult>;
  clearCache(): void;
}

export interface CategoryClientServiceDeps {
  httpClient?: CategoryHttpClient;
  logger?: AppLogger;
}

const mapCategoryDtoToEntity = (dto: CategoryDto): CategoryEntity => ({
  id: dto.id || dto._id || dto.slug,
  name: dto.name.trim(),
  slug: dto.slug.trim(),
  movieCount: dto.movieCount ?? 0
});

/**
 * Maps an HTTP status code from category API responses into a standardized `AppError`.
 *
 * @param status - HTTP status code
 * @param fallbackMessage - Default user-facing message
 * @returns Standardized AppError instance
 */
export const mapCategoryHttpStatusToAppError = (
  status: number,
  fallbackMessage: string = CLIENT_CATEGORY_CONSTANTS.ERROR_MESSAGES.FETCH_CATEGORY_MOVIES_FAILED
): AppError => {
  const { ERROR_MESSAGES } = CLIENT_CATEGORY_CONSTANTS;
  switch (status) {
    case 400:
      return new AppError(ERROR_MESSAGES.BAD_REQUEST, 400, 'BAD_REQUEST');
    case 401:
      return new AppError(ERROR_MESSAGES.UNAUTHORIZED, 401, 'UNAUTHORIZED');
    case 403:
      return new AppError(ERROR_MESSAGES.FORBIDDEN, 403, 'FORBIDDEN');
    case 404:
      return new AppError(ERROR_MESSAGES.NOT_FOUND, 404, 'NOT_FOUND');
    case 413:
      return new AppError(ERROR_MESSAGES.PAYLOAD_TOO_LARGE, 413, 'PAYLOAD_TOO_LARGE');
    case 415:
      return new AppError(ERROR_MESSAGES.UNSUPPORTED_MEDIA_TYPE, 415, 'UNSUPPORTED_MEDIA_TYPE');
    case 422:
      return new AppError(ERROR_MESSAGES.UNPROCESSABLE_ENTITY, 422, 'UNPROCESSABLE_ENTITY');
    case 500:
    case 502:
    case 503:
    case 504:
      return new AppError(ERROR_MESSAGES.SERVER_ERROR, status, 'SERVER_ERROR');
    default:
      return new AppError(fallbackMessage, status, `HTTP_${status}`);
  }
};

const buildAuthHeaders = (): HeadersInit => {
  const token = typeof window !== 'undefined' ? getStoredAccessToken() : null;
  return {
    Accept: 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
};

/**
 * Factory creating an injectable CategoryClientService instance with
 * in-memory TTL caching, Zod runtime validation, and standardized AppError mapping.
 */
export function createCategoryClientService(
  deps: CategoryClientServiceDeps = {}
): ICategoryClientService {
  const httpClient: CategoryHttpClient =
    deps.httpClient ??
    ((url, init) => fetch(url, init));

  const logger: AppLogger =
    deps.logger ?? createLogger('CategoryClientService');

  let cachedCategories: { data: CategoryEntity[]; timestamp: number } | null = null;
  let inFlightCategories: Promise<CategoryEntity[]> | null = null;

  const getCategories = async (
    page = CLIENT_CATEGORY_CONSTANTS.PAGINATION.DEFAULT_PAGE,
    limit = CLIENT_CATEGORY_CONSTANTS.PAGINATION.DEFAULT_LIMIT,
    signal?: AbortSignal
  ): Promise<CategoryEntity[]> => {
    if (
      cachedCategories &&
      Date.now() - cachedCategories.timestamp < CLIENT_CATEGORY_CONSTANTS.CACHE.TTL_MS
    ) {
      return cachedCategories.data;
    }

    if (inFlightCategories) {
      return inFlightCategories;
    }

    const requestId = createRequestTraceId();
    const endpoint = withQuery(apiUrl('categoriesList'), { page, limit });

    inFlightCategories = (async () => {
      try {
        const response = await httpClient(endpoint, {
          method: 'GET',
          headers: buildAuthHeaders(),
          signal
        });

        if (!response.ok) {
          throw new AppError(
            CLIENT_CATEGORY_CONSTANTS.ERROR_MESSAGES.FETCH_CATEGORIES_FAILED,
            response.status,
            `HTTP_${response.status}`
          );
        }

        const rawJson = await response.json();
        const parsed = categoriesListApiResponseSchema.safeParse(rawJson);
        if (!parsed.success) {
          logger.warn('Categories response schema validation failed', {
            action: 'getCategories',
            requestId,
            endpoint
          });
          throw new AppError(
            CLIENT_CATEGORY_CONSTANTS.ERROR_MESSAGES.INVALID_CATEGORY_RESPONSE,
            422,
            'INVALID_SCHEMA'
          );
        }

        const entities = parsed.data.responseData.data.map(mapCategoryDtoToEntity);
        cachedCategories = { data: entities, timestamp: Date.now() };
        return entities;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') throw err;
        logger.error('Failed to fetch categories list', {
          action: 'getCategories',
          requestId,
          endpoint,
          status: err instanceof AppError ? err.statusCode : 500
        });
        throw err instanceof AppError
          ? err
          : new AppError(
              CLIENT_CATEGORY_CONSTANTS.ERROR_MESSAGES.FETCH_CATEGORIES_FAILED,
              500,
              'CATEGORY_FETCH_ERROR'
            );
      } finally {
        inFlightCategories = null;
      }
    })();

    return inFlightCategories;
  };

  const getCategoryMovies = async (
    slug: string,
    page = CLIENT_CATEGORY_CONSTANTS.PAGINATION.DEFAULT_PAGE,
    limit = CLIENT_CATEGORY_CONSTANTS.PAGINATION.DEFAULT_LIMIT,
    signal?: AbortSignal,
    sortParams?: CategoryMoviesSortParams
  ): Promise<CategoryMoviesPaginatedResult> => {
    const parsedQuery = categoryMoviesQuerySchema.safeParse({
      slug,
      page,
      limit,
      sort: sortParams?.sort,
      order: sortParams?.order
    });

    if (!parsedQuery.success) {
      throw new AppError(
        CLIENT_CATEGORY_CONSTANTS.ERROR_MESSAGES.INVALID_CATEGORY_PARAM,
        400,
        'VALIDATION_ERROR'
      );
    }

    const validatedQuery = parsedQuery.data;
    const requestId = createRequestTraceId();
    const endpoint = withQuery(
      apiUrl('categoriesBySlugMovies', validatedQuery.slug),
      {
        page: validatedQuery.page,
        limit: validatedQuery.limit,
        sort: validatedQuery.sort,
        order: validatedQuery.order
      }
    );

    const response = await httpClient(endpoint, {
      method: 'GET',
      headers: buildAuthHeaders(),
      signal
    });

    if (!response.ok) {
      logger.warn('Category movies request failed', {
        action: 'getCategoryMovies',
        requestId,
        endpoint,
        status: response.status
      });
      throw mapCategoryHttpStatusToAppError(
        response.status,
        CLIENT_CATEGORY_CONSTANTS.ERROR_MESSAGES.FETCH_CATEGORY_MOVIES_FAILED
      );
    }

    const rawJson = await response.json();
    const parsed = categoryMoviesApiResponseSchema.safeParse(rawJson);
    if (!parsed.success) {
      logger.warn('Category movies schema validation failed', {
        action: 'getCategoryMovies',
        requestId,
        endpoint
      });
      throw new AppError(
        CLIENT_CATEGORY_CONSTANTS.ERROR_MESSAGES.INVALID_CATEGORY_RESPONSE,
        422,
        'INVALID_SCHEMA'
      );
    }

    const rd = parsed.data.responseData;
    return {
      items: rd.data,
      total: rd.total,
      page: rd.page,
      limit: rd.limit,
      totalPages: rd.totalPages,
      hasNext: rd.hasNext,
      hasPrevious: rd.hasPrevious
    };
  };

  const clearCache = (): void => {
    cachedCategories = null;
  };

  return {
    getCategories,
    getCategoryMovies,
    clearCache
  };
}

export const categoryClientService = createCategoryClientService();
