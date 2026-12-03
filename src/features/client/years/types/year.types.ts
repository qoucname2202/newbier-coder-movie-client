/**
 * @file year.types.ts
 * @description Strictly typed domain models, DTOs, and service contracts for Client Release Years.
 * Zero `any` usage; core payload shapes derive directly from Zod schemas.
 */

import type { FormatMovieItem, FormatPaginationInfo } from '@/features/client/formats/types/format.types';
import type { YearEntity } from '@/features/admin/years/types/year.types';
import type {
  YearSortOption,
  ValidatedYearMoviesQueryParams,
  ValidatedYearsListQuery,
} from '../schemas/year.schema';

export type { YearEntity, YearSortOption, ValidatedYearMoviesQueryParams, ValidatedYearsListQuery };

/**
 * Normalized movie item displayed in the Year Movies listing page.
 * Compatible with FormatMovieItem so card and trailer UI remain consistent across Phim Bộ, Phim Lẻ, and Năm.
 */
export type YearMovieItem = FormatMovieItem;

/**
 * Pagination state for the Year Movies listing UI.
 */
export type YearPaginationInfo = FormatPaginationInfo;

/**
 * Normalized paginated payload returned by `YearClientService.getMoviesByYear`.
 */
export interface YearMoviesPaginationPayload {
  data: YearMovieItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

/**
 * Input query parameters accepted by `getMoviesByYear`.
 */
export interface YearMoviesQueryParams {
  slug: string;
  page?: number;
  limit?: number;
  sort?: YearSortOption;
}

/**
 * Options for `getActiveYears`.
 */
export interface GetActiveYearsOptions {
  forceRefresh?: boolean;
  page?: number;
  limit?: number;
  sort?: string;
}

/**
 * Dependency-injectable contract for the Client Release Year service.
 */
export interface IYearClientService {
  getActiveYears(signal?: AbortSignal, options?: GetActiveYearsOptions): Promise<YearEntity[]>;
  getCachedActiveYears?(): YearEntity[];
  getMoviesByYear(
    params: YearMoviesQueryParams,
    signal?: AbortSignal
  ): Promise<YearMoviesPaginationPayload>;
  clearCache(): void;
}
