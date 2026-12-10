/**
 * @file bookmarkService.ts
 * @description Bookmark API client for saving, checking, removing, and listing bookmarked movies.
 *
 * Endpoints:
 *   PUT    /api/v1/movies/:slug/bookmark  -> add bookmark
 *   GET    /api/v1/movies/:slug/bookmark  -> check bookmark status
 *   DELETE /api/v1/movies/:slug/bookmark  -> remove bookmark
 *   GET    /api/v1/me/bookmarks           -> list user's bookmarked movies (paged)
 */

import axiosInstance from '@/API/config/axiosConfig';
import { endpoints } from '@/config/API';
import { getStoredAccessToken } from './authService';

export interface BookmarkMovie {
  id: string;
  slug: string;
  name: string;
  originName?: string;
  posterUrl?: string;
  thumbUrl?: string;
  quality?: string;
  lang?: string;
  year?: string | number;
  type?: string;
  episodeCurrent?: string;
  createdAt?: string;
  [key: string]: unknown;
}

export interface BookmarkListResponse {
  data: BookmarkMovie[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const getAuthToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  return getStoredAccessToken();
};

const unwrapEnvelope = (raw: unknown): Record<string, unknown> => {
  if (!raw || typeof raw !== 'object') return {};
  const record = raw as Record<string, unknown>;
  if (record.responseData && typeof record.responseData === 'object') {
    return record.responseData as Record<string, unknown>;
  }
  return record;
};

const normalizeBookmarkMovie = (raw: unknown, idx: number): BookmarkMovie | null => {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const nestedMovie =
    record.movie && typeof record.movie === 'object'
      ? (record.movie as Record<string, unknown>)
      : record;

  const slug = String(nestedMovie.slug || record.movieSlug || record.slug || '').trim();
  const id = String(nestedMovie.id || nestedMovie._id || record.movieId || record.id || slug || idx);
  if (!slug && !id) return null;

  return {
    id,
    slug,
    name: String(nestedMovie.name || nestedMovie.title || record.name || 'Phim đã lưu'),
    originName: String(nestedMovie.originName || nestedMovie.origin_name || ''),
    posterUrl: String(
      nestedMovie.posterUrl ||
        nestedMovie.poster_url ||
        nestedMovie.thumbUrl ||
        nestedMovie.thumb_url ||
        ''
    ),
    thumbUrl: String(
      nestedMovie.thumbUrl ||
        nestedMovie.thumb_url ||
        nestedMovie.posterUrl ||
        nestedMovie.poster_url ||
        ''
    ),
    quality: String(nestedMovie.quality || 'HD'),
    lang: String(nestedMovie.lang || ''),
    year: (nestedMovie.year as string | number | undefined) ?? '',
    type: String(nestedMovie.type || ''),
    episodeCurrent: String(nestedMovie.episodeCurrent || nestedMovie.episode_current || ''),
    createdAt: String(record.createdAt || nestedMovie.createdAt || '')
  };
};

const bookmarkService = {
  /** Adds a movie to the user's bookmarks via `PUT /api/v1/movies/:slug/bookmark`. */
  addBookmark: async (slug: string): Promise<boolean> => {
    if (!slug || !getAuthToken()) throw new Error('Vui lòng đăng nhập để lưu bookmark');
    await axiosInstance.put(endpoints.bookmarks.add(slug));
    return true;
  },

  /** Checks whether a movie is bookmarked via `GET /api/v1/movies/:slug/bookmark`. */
  checkBookmarkStatus: async (slug: string): Promise<boolean> => {
    if (!slug || !getAuthToken()) return false;
    try {
      const response = await axiosInstance.get(endpoints.bookmarks.check(slug));
      const payload = unwrapEnvelope(response.data);
      if (typeof payload.bookmarked === 'boolean') return payload.bookmarked;
      if (typeof payload.isBookmarked === 'boolean') return payload.isBookmarked;
      if (typeof payload.exists === 'boolean') return payload.exists;
      return Boolean(payload.id || payload._id || payload.slug);
    } catch {
      return false;
    }
  },

  /** Removes a movie from the user's bookmarks via `DELETE /api/v1/movies/:slug/bookmark`. */
  removeBookmark: async (slug: string): Promise<boolean> => {
    if (!slug || !getAuthToken()) throw new Error('Vui lòng đăng nhập để xóa bookmark');
    await axiosInstance.delete(endpoints.bookmarks.remove(slug));
    return true;
  },

  /** Lists bookmarked movies via `GET /api/v1/me/bookmarks?page=1&limit=20`. */
  getBookmarks: async (page = 1, limit = 20): Promise<BookmarkListResponse> => {
    if (!getAuthToken()) {
      return { data: [], total: 0, page, limit, totalPages: 1 };
    }
    try {
      const response = await axiosInstance.get(endpoints.bookmarks.getAll(page, limit));
      const payload = unwrapEnvelope(response.data);
      const rawList = Array.isArray(payload.data)
        ? payload.data
        : Array.isArray(payload.bookmarks)
          ? payload.bookmarks
          : Array.isArray(payload.items)
            ? payload.items
            : Array.isArray(response.data)
              ? response.data
              : [];

      const items = rawList
        .map((row, idx) => normalizeBookmarkMovie(row, idx))
        .filter((item): item is BookmarkMovie => item !== null);

      const total = typeof payload.total === 'number' ? payload.total : items.length;
      const totalPages =
        typeof payload.totalPages === 'number'
          ? payload.totalPages
          : Math.max(1, Math.ceil(total / limit));

      return {
        data: items,
        total,
        page: typeof payload.page === 'number' ? payload.page : page,
        limit: typeof payload.limit === 'number' ? payload.limit : limit,
        totalPages
      };
    } catch {
      return { data: [], total: 0, page, limit, totalPages: 1 };
    }
  }
};

export default bookmarkService;
