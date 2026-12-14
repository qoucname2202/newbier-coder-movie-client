/**
 * @file clientCategoryConstants.ts
 * @description Centralized constants for Client Categories navigation and category movie listing.
 */

export const CLIENT_CATEGORY_CONSTANTS = {
  PAGINATION: {
    DEFAULT_PAGE: 1,
    DEFAULT_LIMIT: 20,
    MAX_LIMIT: 100
  },
  ROUTES: {
    GENRE_BASE: '/genre',
    buildCategoryMoviesHref: (slug: string): string =>
      `/genre/${encodeURIComponent(slug)}`
  },
  CACHE: {
    TTL_MS: 5 * 60 * 1000
  },
  ERROR_MESSAGES: {
    FETCH_CATEGORIES_FAILED: 'Không thể tải danh sách chủ đề. Vui lòng thử lại.',
    FETCH_CATEGORY_MOVIES_FAILED: 'Không thể tải danh sách phim theo chủ đề.',
    INVALID_CATEGORY_RESPONSE: 'Dữ liệu chủ đề trả về không hợp lệ.'
  }
} as const;
