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
  SORT: {
    FIELDS: ['year', 'name', 'rating'] as const,
    ORDERS: ['asc', 'desc'] as const,
    API_PARAM_MAP: {
      newest: {},
      'year-desc': { sort: 'year', order: 'desc' },
      'a-z': { sort: 'name' },
      'z-a': { sort: 'name', order: 'desc' },
      'highest-rating': { sort: 'rating', order: 'desc' }
    } as const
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
    INVALID_CATEGORY_PARAM: 'Tham số chủ đề hoặc sắp xếp không hợp lệ.',
    FETCH_CATEGORIES_FAILED: 'Không thể tải danh sách chủ đề. Vui lòng thử lại.',
    FETCH_CATEGORY_MOVIES_FAILED: 'Không thể tải danh sách phim theo chủ đề.',
    INVALID_CATEGORY_RESPONSE: 'Dữ liệu chủ đề trả về không hợp lệ.',
    BAD_REQUEST: 'Tham số truy vấn không hợp lệ.',
    UNAUTHORIZED: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.',
    FORBIDDEN: 'Bạn không có quyền truy cập nội dung này.',
    NOT_FOUND: 'Không tìm thấy dữ liệu cho chủ đề này.',
    PAYLOAD_TOO_LARGE: 'Dữ liệu yêu cầu vượt quá giới hạn cho phép.',
    UNSUPPORTED_MEDIA_TYPE: 'Định dạng dữ liệu không được hỗ trợ.',
    UNPROCESSABLE_ENTITY: 'Dữ liệu truy vấn không đáp ứng quy chuẩn hệ thống.',
    SERVER_ERROR: 'Máy chủ đang bận hoặc gặp sự cố. Vui lòng thử lại sau.'
  }
} as const;
