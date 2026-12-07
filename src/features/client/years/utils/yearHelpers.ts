/**
 * @file yearHelpers.ts
 * @description Pure mapping, sorting, error mapping, and formatting utilities for Client Release Years.
 */

import { AppError } from '@/utils/errors/appError';
import { CLIENT_YEAR_CONSTANTS } from '@/constants/clientYearConstants';
import type { YearEntity } from '@/features/admin/years/types/year.types';
import type { FormatMovieCategoryDto } from '@/features/client/formats/types/format.types';
import type { YearItemDto, YearMovieDto, YearSortOption } from '../schemas/year.schema';
import type { YearMovieItem } from '../types/year.types';

/**
 * Maps a raw Year DTO from `GET /api/v1/years` into a normalized `YearEntity`.
 *
 * @param dto - Validated Year DTO item.
 * @returns Normalized YearEntity.
 */
export function mapYearDtoToEntity(dto: YearItemDto): YearEntity {
  const slug = String(dto.slug || dto.name || '').trim();
  const name = String(dto.name || slug).trim();

  return {
    id: String(dto.id || dto._id || slug),
    name,
    slug,
    description: dto.description || '',
    isActive: dto.isActive !== false,
    movieCount: typeof dto.movieCount === 'number' ? dto.movieCount : 0,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
  };
}

/**
 * Sorts release years chronologically descending by numeric year value, falling back to string comparison.
 *
 * @param years - Array of YearEntity items.
 * @returns New sorted array of active years.
 */
export function sortActiveYearsDesc(years: YearEntity[]): YearEntity[] {
  return [...years]
    .filter((item) => item.isActive !== false && Boolean(item.slug))
    .sort((a, b) => {
      const numA = parseInt(a.name, 10);
      const numB = parseInt(b.name, 10);
      if (Number.isFinite(numA) && Number.isFinite(numB) && numA !== numB) {
        return numB - numA;
      }
      return b.name.localeCompare(a.name, 'vi');
    });
}

/**
 * Extracts a playable trailer URL from either `trailerUrl` or embedded `trailer` metadata.
 *
 * @param dto - Movie DTO returned by `/years/:year/movies`.
 * @returns Resolved trailer URL or null.
 */
export function resolveTrailerUrlFromDto(dto: YearMovieDto): string | null {
  if (dto.trailerUrl && dto.trailerUrl.trim()) {
    return dto.trailerUrl.trim();
  }

  if (dto.trailer?.url && dto.trailer.url.trim()) {
    return dto.trailer.url.trim();
  }

  if (dto.trailer?.key && dto.trailer.key.trim()) {
    return `https://www.youtube.com/watch?v=${encodeURIComponent(dto.trailer.key.trim())}`;
  }

  return null;
}

/**
 * Normalizes mixed category references (string or object) into `FormatMovieCategoryDto[]`.
 *
 * @param rawCategories - Raw category array from movie DTO.
 * @returns Normalized category array.
 */
function normalizeCategoryRefs(rawCategories: YearMovieDto['category']): FormatMovieCategoryDto[] {
  if (!Array.isArray(rawCategories)) return [];

  return rawCategories
    .map((item): FormatMovieCategoryDto | null => {
      if (typeof item === 'string') {
        const trimmed = item.trim();
        return trimmed ? { name: trimmed, slug: trimmed } : null;
      }
      if (item && typeof item === 'object') {
        return {
          id: item.id || item._id,
          slug: item.slug,
          name: item.name,
        };
      }
      return null;
    })
    .filter((item): item is FormatMovieCategoryDto => item !== null && Boolean(item.name || item.slug));
}

/**
 * Normalizes a numeric or string year value into a finite integer or null.
 *
 * @param rawYear - Raw year value (`"2025"`, `2025`, or null/undefined).
 * @returns Parsed 4-digit year number or null.
 */
export function parseMovieYearNumber(rawYear: string | number | null | undefined): number | null {
  if (typeof rawYear === 'number') {
    return Number.isFinite(rawYear) ? rawYear : null;
  }
  if (typeof rawYear === 'string' && rawYear.trim()) {
    const parsed = parseInt(rawYear.trim(), 10);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/**
 * Maps backend language enum codes (`SUBBED`, `DUBBED`, `VOICEOVER`) to readable Vietnamese labels.
 *
 * @param dto - Movie DTO returned by `/years/:year/movies`.
 * @returns Human-readable language label.
 */
function resolveLanguageLabel(dto: YearMovieDto): string {
  const raw = String(dto.language || dto.lang || '').trim();
  const upper = raw.toUpperCase();
  if (upper === 'SUBBED' || upper === 'VIETSUB') return 'Vietsub';
  if (upper === 'DUBBED' || upper === 'LONG_TIENG') return 'Lồng tiếng';
  if (upper === 'VOICEOVER' || upper === 'THUYET_MINH') return 'Thuyết minh';
  return raw || 'Vietsub';
}

/**
 * Resolves formatted episode badge text from structured `episodes` or legacy `episodeCurrent`.
 *
 * @param dto - Movie DTO returned by `/years/:year/movies`.
 * @returns Episode label or null.
 */
function resolveEpisodeLabel(dto: YearMovieDto): string | null {
  if (dto.episodeCurrent && dto.episodeCurrent.trim()) {
    return dto.episodeCurrent.trim();
  }
  const ep = dto.episodes;
  if (!ep) return null;

  const current = ep.current;
  const total = ep.total;
  if (dto.type === 'single' || Number(total) === 1) {
    return 'Full';
  }
  if (current !== undefined && current !== null && total !== undefined && total !== null) {
    return dto.status === 'completed'
      ? `Hoàn tất (${current}/${total})`
      : `Tập ${current}/${total}`;
  }
  if (current !== undefined && current !== null) {
    return `Tập ${current}`;
  }
  return null;
}

/**
 * Maps a raw `YearMovieDto` from `GET /api/v1/years/:year/movies` into `YearMovieItem`
 * compatible with `FormatMovieCard` and `TrailerModal`.
 *
 * @param dto - Validated movie DTO from year movies endpoint.
 * @returns Normalized YearMovieItem.
 */
export function mapYearMovieDtoToItem(dto: YearMovieDto): YearMovieItem {
  const slug = String(dto.slug || dto.id || dto._id || '').trim();
  const id = String(dto.id || dto._id || slug);
  const parsedYear = parseMovieYearNumber(dto.year);
  const resolvedCategories =
    Array.isArray(dto.categories) && dto.categories.length > 0 ? dto.categories : dto.category;
  const resolvedCountries =
    Array.isArray(dto.countries) && dto.countries.length > 0 ? dto.countries : dto.country;
  const formattedDuration =
    typeof dto.durationMinutes === 'number' && dto.durationMinutes > 0
      ? `${dto.durationMinutes} phút`
      : dto.duration ?? dto.time ?? null;

  return {
    id,
    slug,
    name: dto.name || 'Phim mới',
    originName: dto.originName || '',
    trailerUrl: resolveTrailerUrlFromDto(dto),
    posterUrl: dto.poster || dto.posterUrl || '',
    thumbUrl: dto.thumbnail || dto.thumbUrl || dto.poster || dto.posterUrl || '',
    quality: dto.quality || 'HD',
    lang: resolveLanguageLabel(dto),
    episodeCurrent: resolveEpisodeLabel(dto),
    status: dto.status ?? null,
    year: parsedYear,
    duration: formattedDuration,
    time: typeof formattedDuration === 'string' ? formattedDuration : dto.time ?? undefined,
    type: dto.type ?? undefined,
    vote_average: dto.vote_average ?? null,
    rating: dto.rating ?? null,
    view: dto.view ?? 0,
    isCinemaMovie: dto.isCinemaMovie ?? false,
    releaseDate: dto.releaseDate ?? null,
    category: normalizeCategoryRefs(resolvedCategories),
    country: Array.isArray(resolvedCountries) ? resolvedCountries : [],
  };
}

/**
 * Applies deterministic client-side sorting when the backend returns unsorted results
 * or when sorting options are changed locally.
 *
 * @param movies - Normalized movie list.
 * @param sort - Active sort option.
 * @returns Sorted copy of movies when non-default sort is requested.
 */
export function sortYearMovies(movies: YearMovieItem[], sort: YearSortOption): YearMovieItem[] {
  if (sort === 'newest' || movies.length <= 1) {
    return movies;
  }

  const copy = [...movies];

  switch (sort) {
    case 'oldest':
      return copy.reverse();
    case 'highest-rating':
      return copy.sort(
        (a, b) => Number(b.vote_average ?? b.rating ?? 0) - Number(a.vote_average ?? a.rating ?? 0)
      );
    case 'year-desc':
      return copy.sort((a, b) => Number(b.year ?? 0) - Number(a.year ?? 0));
    case 'year-asc':
      return copy.sort((a, b) => Number(a.year ?? 0) - Number(b.year ?? 0));
    case 'a-z':
      return copy.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    case 'z-a':
      return copy.sort((a, b) => b.name.localeCompare(a.name, 'vi'));
    default:
      return movies;
  }
}

/**
 * Formats a year slug into a clean human-readable display label (e.g., "2025" -> "2025").
 *
 * @param slug - Year slug or parameter.
 * @returns Display label for UI headings and breadcrumbs.
 */
export function resolveYearDisplayName(slug: string): string {
  const cleaned = slug.trim();
  if (!cleaned) return '';
  return cleaned.replace(/-/g, ' ').trim();
}

/**
 * Maps an HTTP status code from fetch responses into a standardized, user-friendly `AppError`
 * without exposing internal infrastructure or stack details.
 *
 * @param status - HTTP status code.
 * @param fallbackMessage - Fallback user-facing error message.
 * @returns Standardized AppError instance.
 */
export function mapYearHttpStatusToAppError(status: number, fallbackMessage?: string): AppError {
  const { MESSAGES } = CLIENT_YEAR_CONSTANTS;

  switch (status) {
    case 400:
      return new AppError(MESSAGES.BAD_REQUEST, 400, 'BAD_REQUEST');
    case 401:
      return new AppError(MESSAGES.UNAUTHORIZED, 401, 'UNAUTHORIZED');
    case 403:
      return new AppError(MESSAGES.FORBIDDEN, 403, 'FORBIDDEN');
    case 404:
      return new AppError(MESSAGES.NOT_FOUND, 404, 'NOT_FOUND');
    case 413:
      return new AppError(MESSAGES.PAYLOAD_TOO_LARGE, 413, 'PAYLOAD_TOO_LARGE');
    case 415:
      return new AppError(MESSAGES.UNSUPPORTED_MEDIA_TYPE, 415, 'UNSUPPORTED_MEDIA_TYPE');
    case 422:
      return new AppError(MESSAGES.UNPROCESSABLE_ENTITY, 422, 'UNPROCESSABLE_ENTITY');
    case 504:
      return new AppError(MESSAGES.TIMEOUT_ERROR, 504, 'TIMEOUT');
    case 500:
    case 502:
    case 503:
      return new AppError(MESSAGES.SERVER_ERROR, status, 'SERVER_ERROR');
    default:
      return new AppError(
        fallbackMessage || `${MESSAGES.FETCH_MOVIES_ERROR} (${status})`,
        status,
        'HTTP_ERROR'
      );
  }
}

/**
 * Type guard verifying whether an unknown caught value is an AbortError.
 *
 * @param error - Unknown error value.
 * @returns True when the request was aborted.
 */
export function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}
