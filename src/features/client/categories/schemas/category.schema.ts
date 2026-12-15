/**
 * @file category.schema.ts
 * @description Zod runtime validation schemas (single source of truth) for
 * `GET /api/v1/categories` and `GET /api/v1/categories/:slug/movies`.
 */

import { z } from 'zod';
import { CLIENT_CATEGORY_CONSTANTS } from '@/constants/clientCategoryConstants';

export const responseStatusSchema = z.object({
  responseCode: z.string(),
  responseMessage: z.string()
});

export const categoryDtoSchema = z.object({
  id: z.string().optional(),
  _id: z.string().optional(),
  name: z.string().min(1),
  slug: z.string().min(1),
  movieCount: z.number().int().nonnegative().optional().default(0)
});

export type CategoryDto = z.infer<typeof categoryDtoSchema>;

export const categoriesListDataSchema = z.object({
  data: z.array(categoryDtoSchema),
  total: z.number().int().nonnegative().default(0),
  page: z.number().int().positive().default(CLIENT_CATEGORY_CONSTANTS.PAGINATION.DEFAULT_PAGE),
  limit: z.number().int().positive().default(CLIENT_CATEGORY_CONSTANTS.PAGINATION.DEFAULT_LIMIT),
  totalPages: z.number().int().nonnegative().default(1),
  hasNext: z.boolean().default(false),
  hasPrevious: z.boolean().default(false)
});

export const categoriesListApiResponseSchema = z.object({
  requestTrace: z.string().optional(),
  responseDateTime: z.string().optional(),
  responseStatus: responseStatusSchema,
  responseData: categoriesListDataSchema
});

export type CategoriesListApiResponse = z.infer<typeof categoriesListApiResponseSchema>;

export const categoryMovieDtoSchema = z.object({
  id: z.string().optional(),
  _id: z.string().optional(),
  slug: z.string().min(1),
  name: z.string().min(1),
  originName: z.string().optional().default(''),
  origin_name: z.string().optional(),
  type: z.string().optional().default('single'),
  posterUrl: z.string().optional().default(''),
  poster_url: z.string().optional(),
  thumbUrl: z.string().optional(),
  thumb_url: z.string().optional(),
  quality: z.string().optional().default('HD'),
  lang: z.string().optional().default('Vietsub'),
  time: z.string().optional().default(''),
  episodeCurrent: z.string().optional(),
  episode_current: z.string().optional(),
  year: z.union([z.number(), z.string()]).optional(),
  trailerUrl: z.string().optional().nullable(),
  trailer_url: z.string().optional().nullable()
}).passthrough();

export type CategoryMovieDto = z.infer<typeof categoryMovieDtoSchema>;

export const categoryMoviesDataSchema = z.object({
  data: z.array(categoryMovieDtoSchema),
  total: z.number().int().nonnegative().default(0),
  page: z.number().int().positive().default(CLIENT_CATEGORY_CONSTANTS.PAGINATION.DEFAULT_PAGE),
  limit: z.number().int().positive().default(CLIENT_CATEGORY_CONSTANTS.PAGINATION.DEFAULT_LIMIT),
  totalPages: z.number().int().nonnegative().default(1),
  hasNext: z.boolean().default(false),
  hasPrevious: z.boolean().default(false)
});

export const categoryMoviesApiResponseSchema = z.object({
  requestTrace: z.string().optional(),
  responseDateTime: z.string().optional(),
  responseStatus: responseStatusSchema,
  responseData: categoryMoviesDataSchema
});

export type CategoryMoviesApiResponse = z.infer<typeof categoryMoviesApiResponseSchema>;

export const categoryMovieSortFieldSchema = z.enum(CLIENT_CATEGORY_CONSTANTS.SORT.FIELDS);

export type CategoryMovieSortField = z.infer<typeof categoryMovieSortFieldSchema>;

export const categoryMovieSortOrderSchema = z.enum(CLIENT_CATEGORY_CONSTANTS.SORT.ORDERS);

export type CategoryMovieSortOrder = z.infer<typeof categoryMovieSortOrderSchema>;

export const categoryMoviesQuerySchema = z.object({
  slug: z.string().trim().min(1, 'Category slug is required'),
  page: z.coerce.number().int().min(1).default(CLIENT_CATEGORY_CONSTANTS.PAGINATION.DEFAULT_PAGE),
  limit: z.coerce.number().int().min(1).max(CLIENT_CATEGORY_CONSTANTS.PAGINATION.MAX_LIMIT).default(CLIENT_CATEGORY_CONSTANTS.PAGINATION.DEFAULT_LIMIT),
  sort: categoryMovieSortFieldSchema.optional(),
  order: categoryMovieSortOrderSchema.optional()
});

export type CategoryMoviesQuery = z.infer<typeof categoryMoviesQuerySchema>;
