/**
 * @file actorService.ts
 * @description Client-side service for Actor / Performer details and filmography.
 * Calls GET /api/v1/actors/:slug and normalizes response from Fastify enterprise envelope.
 */

import axiosInstance from '@/API/config/axiosConfig';
import { endpoints } from '@/config/API';
import movieService from '@/API/services/movieService';

export interface ActorDetailData {
  id: string;
  name: string;
  slug: string;
  birthName?: string;
  dateOfBirth?: string | null;
  placeOfBirth?: string;
  nationality?: string;
  gender?: 'male' | 'female' | 'other' | 'unknown' | string;
  height?: number | null;
  profileImage?: string;
  coverImage?: string;
  biography?: string;
  knownFor?: string;
  debutYear?: number | null;
  socialMedia?: Record<string, string>;
  movieCount?: number;
  popularity?: number;
  viewCount?: number;
  source?: string;
  externalId?: string;
  awards?: string[];
}

export interface ActorMovieCredit {
  id: string;
  slug: string;
  name: string;
  title?: string;
  origin_name?: string;
  poster_url?: string;
  thumb_url?: string;
  year?: number | string;
  quality?: string;
  rating?: number;
  type?: string;
  character?: string;
  role?: string;
}

/** Default fallback avatar used when an actor has no profile image. */
export const UNKNOWN_ACTOR_AVATAR = '/img/user-avatar.png';

/**
 * Resolves an actor image URL or returns the default unknown avatar fallback.
 *
 * @param rawUrl - Candidate image URL from actor payload.
 * @returns Valid image URL or `UNKNOWN_ACTOR_AVATAR`.
 */
export const resolveActorAvatar = (rawUrl: unknown): string => {
  if (typeof rawUrl !== 'string') return UNKNOWN_ACTOR_AVATAR;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'undefined') {
    return UNKNOWN_ACTOR_AVATAR;
  }
  return trimmed;
};

export interface ActorsListResult {
  data: ActorDetailData[];
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
}

export interface ActorMoviesResult {
  data: ActorMovieCredit[];
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
}

const SUCCESS_CODE = '000000';

/**
 * Maps a raw actor record from `/api/v1/actors` or `/api/v1/actors/:slug` into `ActorDetailData`.
 */
const mapActorRecord = (data: Record<string, unknown>, fallbackSlug = ''): ActorDetailData => {
  const slug = String(data.slug || data.id || data._id || fallbackSlug).trim();
  const rawAvatar = data.profileImage || data.avatarUrl || data.avatar || data.poster_url || data.thumbUrl;
  return {
    id: String(data.id || data._id || slug),
    name: String(data.name || slug.replace(/-/g, ' ')),
    slug,
    birthName: data.birthName ? String(data.birthName) : undefined,
    dateOfBirth: data.dateOfBirth ? String(data.dateOfBirth) : null,
    placeOfBirth: data.placeOfBirth ? String(data.placeOfBirth) : '',
    nationality: data.nationality ? String(data.nationality) : '',
    gender: String(data.gender || 'unknown'),
    height: typeof data.height === 'number' ? data.height : null,
    profileImage: resolveActorAvatar(rawAvatar),
    coverImage: String(data.coverImage || data.backdrop || ''),
    biography: String(data.biography || data.bio || ''),
    knownFor: String(data.knownFor || ''),
    debutYear: typeof data.debutYear === 'number' ? data.debutYear : null,
    socialMedia:
      data.socialMedia && typeof data.socialMedia === 'object'
        ? (data.socialMedia as Record<string, string>)
        : {},
    movieCount: typeof data.movieCount === 'number' ? data.movieCount : 0,
    popularity: typeof data.popularity === 'number' ? data.popularity : 1,
    viewCount: typeof data.viewCount === 'number' ? data.viewCount : 1,
    source: String(data.source || 'manual'),
    externalId: String(data.externalId || ''),
    awards: Array.isArray(data.awards) ? (data.awards as string[]) : []
  };
};

/**
 * Maps a raw movie record from `/api/v1/actors/:slug/movies` or fallback search into `ActorMovieCredit`.
 */
const mapActorMovieRecord = (m: Record<string, unknown>, index: number): ActorMovieCredit => ({
  id: String(m.id || m._id || `m-${index}`),
  slug: String(m.slug || m._id || ''),
  name: String(m.name || m.title || 'Phim'),
  title: String(m.title || m.name || 'Phim'),
  origin_name: String(m.originName || m.origin_name || m.original_name || ''),
  poster_url: String(m.poster || m.posterUrl || m.poster_url || m.thumbnail || m.thumbUrl || m.thumb_url || ''),
  thumb_url: String(m.thumbnail || m.thumbUrl || m.thumb_url || m.poster || m.posterUrl || m.poster_url || ''),
  year: (m.year as number | string | undefined),
  quality: String(m.quality || 'HD'),
  rating: Number(m.rating || m.vote_average || 8.6),
  type: String(m.type || 'single')
});

const actorService = {
  /**
   * Fetches paginated actors list from `GET /api/v1/actors`.
   * Falls back to `UNKNOWN_ACTOR_AVATAR` when an actor has no image.
   *
   * @param page - Page number (default 1).
   * @param limit - Page size (default 20).
   * @param search - Optional actor name filter.
   * @returns Paginated list of normalized `ActorDetailData`.
   */
  getActorsList: async (
    page = 1,
    limit = 20,
    search?: string
  ): Promise<ActorsListResult> => {
    try {
      const response = await axiosInstance.get(endpoints.actors.getAll(page, limit, search?.trim() || undefined));
      const payload = (response.data || {}) as {
        responseStatus?: { responseCode?: string };
        responseData?: {
          data?: Array<Record<string, unknown>>;
          pagination?: { page?: number; limit?: number; totalItems?: number; totalPages?: number };
          total?: number;
          page?: number;
          limit?: number;
          totalPages?: number;
        };
        data?: Array<Record<string, unknown>>;
      };

      if (payload.responseStatus?.responseCode && payload.responseStatus.responseCode !== SUCCESS_CODE) {
        return { data: [], page, limit, totalItems: 0, totalPages: 1 };
      }

      const rawList = Array.isArray(payload.responseData?.data)
        ? payload.responseData.data
        : Array.isArray(payload.responseData)
          ? (payload.responseData as unknown as Array<Record<string, unknown>>)
          : Array.isArray(payload.data)
            ? payload.data
            : [];

      const pagination = payload.responseData?.pagination;
      const totalItems = pagination?.totalItems ?? payload.responseData?.total ?? rawList.length;
      const totalPages = Math.max(pagination?.totalPages ?? payload.responseData?.totalPages ?? 1, 1);

      return {
        data: rawList.map((item) => mapActorRecord(item)),
        page: pagination?.page ?? payload.responseData?.page ?? page,
        limit: pagination?.limit ?? payload.responseData?.limit ?? limit,
        totalItems,
        totalPages
      };
    } catch {
      return { data: [], page, limit, totalItems: 0, totalPages: 1 };
    }
  },

  /**
   * Fetches actor profile details by slug from `GET /api/v1/actors/:slug`.
   */
  getActorDetail: async (slug: string): Promise<ActorDetailData | null> => {
    if (!slug) return null;
    try {
      const response = await axiosInstance.get(endpoints.actors.getDetail(slug));
      const payload = response.data as {
        responseStatus?: { responseCode?: string; responseMessage?: string };
        responseData?: Record<string, unknown>;
      };

      if (
        payload &&
        payload.responseStatus &&
        payload.responseStatus.responseCode &&
        payload.responseStatus.responseCode !== SUCCESS_CODE
      ) {
        return null;
      }

      const data = (payload?.responseData || payload) as Record<string, unknown>;
      if (!data || typeof data !== 'object') return null;

      return mapActorRecord(data, slug);
    } catch {
      return null;
    }
  },

  /**
   * Fetches paginated movies starring an actor from `GET /api/v1/actors/:slug/movies`.
   *
   * @param slug - Actor slug identifier.
   * @param page - Page number (default 1).
   * @param limit - Page size (default 20).
   * @returns Paginated list of `ActorMovieCredit`.
   */
  getActorMovies: async (
    slug: string,
    page = 1,
    limit = 20
  ): Promise<ActorMoviesResult> => {
    if (!slug) return { data: [], page, limit, totalItems: 0, totalPages: 1 };
    try {
      const response = await axiosInstance.get(endpoints.actors.getMovies(slug, page, limit));
      const payload = (response.data || {}) as {
        responseStatus?: { responseCode?: string };
        responseData?: {
          data?: Array<Record<string, unknown>>;
          movies?: Array<Record<string, unknown>>;
          pagination?: { page?: number; limit?: number; totalItems?: number; totalPages?: number };
          total?: number;
          page?: number;
          limit?: number;
          totalPages?: number;
        };
        data?: Array<Record<string, unknown>>;
      };

      if (payload.responseStatus?.responseCode && payload.responseStatus.responseCode !== SUCCESS_CODE) {
        return { data: [], page, limit, totalItems: 0, totalPages: 1 };
      }

      const rawList = Array.isArray(payload.responseData?.data)
        ? payload.responseData.data
        : Array.isArray(payload.responseData?.movies)
          ? payload.responseData.movies
          : Array.isArray(payload.responseData)
            ? (payload.responseData as unknown as Array<Record<string, unknown>>)
            : Array.isArray(payload.data)
              ? payload.data
              : [];

      const pagination = payload.responseData?.pagination;
      const totalItems = pagination?.totalItems ?? payload.responseData?.total ?? rawList.length;
      const totalPages = Math.max(pagination?.totalPages ?? payload.responseData?.totalPages ?? 1, 1);

      return {
        data: rawList.map(mapActorMovieRecord),
        page: pagination?.page ?? payload.responseData?.page ?? page,
        limit: pagination?.limit ?? payload.responseData?.limit ?? limit,
        totalItems,
        totalPages
      };
    } catch {
      return { data: [], page, limit, totalItems: 0, totalPages: 1 };
    }
  },

  /**
   * Fetches movies associated with an actor: prioritizes `GET /api/v1/actors/:slug/movies`,
   * falling back to catalog search by actor name if the endpoint returns empty.
   */
  getActorFilmography: async (actorSlugOrName: string, fallbackName?: string): Promise<ActorMovieCredit[]> => {
    if (!actorSlugOrName && !fallbackName) return [];
    if (actorSlugOrName) {
      const bySlug = await actorService.getActorMovies(actorSlugOrName, 1, 20);
      if (bySlug.data.length > 0) {
        return bySlug.data;
      }
    }
    const query = fallbackName || actorSlugOrName;
    if (!query) return [];
    try {
      const searchResult = await movieService.searchMovies(query, {}, 1, 30);
      const raw = searchResult as Record<string, unknown>;
      const items = (raw?.hits || raw?.data || raw?.items || searchResult || []) as Array<Record<string, unknown>>;
      if (!Array.isArray(items)) return [];
      return items.map(mapActorMovieRecord);
    } catch {
      return [];
    }
  }
};

export default actorService;

