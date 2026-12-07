/**
 * @file year.schema.ts
 * @description Zod runtime validation schemas for Client Release Year API contracts and query params.
 * Acts as the single source of truth for both TypeScript types and runtime validation.
 */

import { z } from 'zod';
import { CLIENT_YEAR_CONSTANTS } from '@/constants/clientYearConstants';

/**
 * Schema for responseStatus envelope returned by backend services.
 */
export const apiResponseStatusSchema = z.object({
  responseCode: z.string().default('000000'),
  responseMessage: z.string().default('Success'),
});

/**
 * Schema for a single release year record returned by `GET /api/v1/years`.
 */
export const yearItemDtoSchema = z
  .object({
    id: z.string().optional(),
    _id: z.string().optional(),
    name: z.union([z.string(), z.number()]).transform((val) => String(val).trim()),
    slug: z.union([z.string(), z.number()]).transform((val) => String(val).trim()),
    description: z.string().nullable().optional().default(''),
    isActive: z.boolean().optional().default(true),
    movieCount: z.number().int().nonnegative().optional().default(0),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  })
  .passthrough();

/**
 * Schema for paginated response payload of `GET /api/v1/years`.
 */
export const yearsPaginationPayloadSchema = z.object({
  data: z.array(yearItemDtoSchema).default([]),
  total: z.number().int().nonnegative().default(0),
  page: z.number().int().positive().default(1),
  limit: z.number().int().positive().default(CLIENT_YEAR_CONSTANTS.PAGINATION.YEARS_MENU_LIMIT),
  totalPages: z.number().int().nonnegative().default(1),
  hasNext: z.boolean().optional().default(false),
  hasPrevious: z.boolean().optional().default(false),
});

/**
 * Schema for full `GET /api/v1/years` envelope response.
 */
export const yearsListApiResponseSchema = z.object({
  requestTrace: z.string().optional().default(''),
  responseDateTime: z.string().optional().default(''),
  responseStatus: apiResponseStatusSchema.optional(),
  responseData: yearsPaginationPayloadSchema,
});

/**
 * Schema for embedded trailer metadata returned in year movies payload.
 */
export const yearMovieTrailerSchema = z
  .object({
    name: z.string().nullable().optional(),
    key: z.string().nullable().optional(),
    site: z.string().nullable().optional(),
    type: z.string().nullable().optional(),
    official: z.boolean().nullable().optional(),
    publishedAt: z.string().nullable().optional(),
    url: z.string().nullable().optional(),
    viewCount: z.number().nullable().optional(),
  })
  .passthrough();

/**
 * Schema for taxonomy reference items (category, country) inside movie DTO.
 */
export const yearMovieTaxonomyRefSchema = z.union([
  z.string(),
  z
    .object({
      id: z.string().optional(),
      _id: z.string().optional(),
      slug: z.string().optional(),
      name: z.string().optional(),
    })
    .passthrough(),
]);

/**
 * Schema for structured episodes progress returned in optimized year movies payload.
 */
export const yearMovieEpisodesSchema = z
  .object({
    current: z.union([z.number(), z.string()]).nullable().optional(),
    total: z.union([z.number(), z.string()]).nullable().optional(),
  })
  .passthrough();

/**
 * Schema for a movie item returned by `GET /api/v1/years/:year/movies`.
 * Supports both the optimized v1 slim payload and legacy fields.
 */
export const yearMovieDtoSchema = z
  .object({
    id: z.string().optional(),
    _id: z.string().optional(),
    slug: z.string().default(''),
    name: z.string().default(''),
    originName: z.string().nullable().optional().default(''),
    type: z.string().nullable().optional(),
    status: z.string().nullable().optional(),
    poster: z.string().nullable().optional(),
    posterUrl: z.string().nullable().optional().default(''),
    thumbnail: z.string().nullable().optional(),
    thumbUrl: z.string().nullable().optional().default(''),
    backdropUrl: z.string().nullable().optional().default(''),
    quality: z.string().nullable().optional().default('HD'),
    language: z.string().nullable().optional(),
    lang: z.string().nullable().optional().default('Vietsub'),
    durationMinutes: z.number().nullable().optional(),
    time: z.string().nullable().optional(),
    duration: z.union([z.string(), z.number()]).nullable().optional(),
    episodes: yearMovieEpisodesSchema.nullable().optional(),
    episodeCurrent: z.string().nullable().optional(),
    episodeTotal: z.union([z.string(), z.number()]).nullable().optional(),
    view: z.number().nullable().optional().default(0),
    isCinemaMovie: z.boolean().nullable().optional().default(false),
    isCopyright: z.boolean().nullable().optional().default(false),
    isPublished: z.boolean().nullable().optional().default(true),
    releaseDate: z.string().nullable().optional(),
    year: z.union([z.number(), z.string()]).nullable().optional(),
    vote_average: z.number().nullable().optional(),
    rating: z.number().nullable().optional(),
    trailerUrl: z.string().nullable().optional(),
    trailer: yearMovieTrailerSchema.nullable().optional(),
    categories: z.array(yearMovieTaxonomyRefSchema).optional().default([]),
    category: z.array(yearMovieTaxonomyRefSchema).optional().default([]),
    countries: z.array(yearMovieTaxonomyRefSchema).optional().default([]),
    country: z.array(yearMovieTaxonomyRefSchema).optional().default([]),
    actor: z.array(z.unknown()).optional().default([]),
    director: z.array(z.unknown()).optional().default([]),
  })
  .passthrough();

/**
 * Schema for nested pagination metadata returned by optimized listing endpoints.
 */
export const yearMoviesNestedPaginationSchema = z.object({
  page: z.number().int().positive().default(1),
  limit: z.number().int().positive().default(CLIENT_YEAR_CONSTANTS.PAGINATION.DEFAULT_LIMIT),
  totalItems: z.number().int().nonnegative().default(0),
  totalPages: z.number().int().nonnegative().default(1),
});

/**
 * Schema for paginated payload of `GET /api/v1/years/:year/movies`.
 * Supports both `responseData.pagination` and legacy flat pagination fields.
 */
export const yearMoviesPaginationPayloadSchema = z.object({
  data: z.array(yearMovieDtoSchema).default([]),
  pagination: yearMoviesNestedPaginationSchema.optional(),
  total: z.number().int().nonnegative().optional(),
  page: z.number().int().positive().optional(),
  limit: z.number().int().positive().optional(),
  totalPages: z.number().int().nonnegative().optional(),
  hasNext: z.boolean().optional(),
  hasPrevious: z.boolean().optional(),
});

/**
 * Schema for full `GET /api/v1/years/:year/movies` envelope response.
 */
export const yearMoviesApiResponseSchema = z.object({
  requestTrace: z.string().optional().default(''),
  responseDateTime: z.string().optional().default(''),
  responseStatus: apiResponseStatusSchema.optional(),
  responseData: yearMoviesPaginationPayloadSchema,
});

/**
 * Validated sort options matching Phim Bộ / Phim Lẻ listing controls.
 */
export const yearSortOptionSchema = z.enum([
  'newest',
  'highest-rating',
  'year-desc',
  'year-asc',
  'a-z',
  'z-a',
  'oldest',
]);

/**
 * Query parameter schema for `GET /api/v1/years`.
 */
export const yearsListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(CLIENT_YEAR_CONSTANTS.PAGINATION.YEARS_MENU_PAGE),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(CLIENT_YEAR_CONSTANTS.PAGINATION.MAX_LIMIT)
    .default(CLIENT_YEAR_CONSTANTS.PAGINATION.YEARS_MENU_LIMIT),
  sort: z.string().trim().min(1).default(CLIENT_YEAR_CONSTANTS.PAGINATION.YEARS_MENU_SORT),
});

/**
 * Query parameter schema for `GET /api/v1/years/:year/movies` and page URL state.
 */
export const yearMoviesQueryParamsSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1, CLIENT_YEAR_CONSTANTS.MESSAGES.INVALID_YEAR_PARAM)
    .regex(CLIENT_YEAR_CONSTANTS.VALIDATION.YEAR_SLUG_REGEX, CLIENT_YEAR_CONSTANTS.MESSAGES.INVALID_YEAR_PARAM),
  page: z.coerce.number().int().min(1).default(CLIENT_YEAR_CONSTANTS.PAGINATION.DEFAULT_PAGE),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(CLIENT_YEAR_CONSTANTS.PAGINATION.MAX_LIMIT)
    .default(CLIENT_YEAR_CONSTANTS.PAGINATION.DEFAULT_LIMIT),
  sort: yearSortOptionSchema.default('newest'),
});

export type YearItemDto = z.infer<typeof yearItemDtoSchema>;
export type YearsListApiResponse = z.infer<typeof yearsListApiResponseSchema>;
export type YearMovieDto = z.infer<typeof yearMovieDtoSchema>;
export type YearMoviesApiResponse = z.infer<typeof yearMoviesApiResponseSchema>;
export type YearSortOption = z.infer<typeof yearSortOptionSchema>;
export type ValidatedYearsListQuery = z.infer<typeof yearsListQuerySchema>;
export type ValidatedYearMoviesQueryParams = z.infer<typeof yearMoviesQueryParamsSchema>;
