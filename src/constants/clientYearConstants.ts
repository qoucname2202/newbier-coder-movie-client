/**
 * @file clientYearConstants.ts
 * @description Centralized immutable constants for Client Release Year navigation and movie listing.
 * Eliminates magic strings, numbers, and hardcoded messages across hooks, services, and UI.
 */

export const CLIENT_YEAR_CONSTANTS = {
  API: {
    DEFAULT_BASE_URL: 'https://core-movie-service.onrender.com/api/v1',
  },
  ENDPOINTS: {
    YEARS_LIST: '/years',
    YEAR_MOVIES: '/years/{0}/movies',
  },
  PAGINATION: {
    DEFAULT_PAGE: 1,
    DEFAULT_LIMIT: 20,
    MAX_LIMIT: 100,
    YEARS_MENU_PAGE: 1,
    YEARS_MENU_LIMIT: 20,
    YEARS_MENU_SORT: 'name',
    MAX_MENU_PAGES: 5,
  },
  CACHE: {
    YEARS_SESSION_KEY: 'cine_client_years_v2',
    YEARS_TTL_MS: 5 * 60 * 1000,
  },
  VALIDATION: {
    YEAR_SLUG_REGEX: /^[a-z0-9]+(?:-[a-z0-9]+)*$/i,
    DEFAULT_FALLBACK_YEAR: '2025',
  },
  ROUTES: {
    YEAR_BASE_PATH: '/years',
    YEAR_MOVIES_SUFFIX: '/movies',
    YEAR_LEGACY_PREFIX: '/nam',
    buildYearMoviesHref: (slug: string, page = 1, limit = 20): string =>
      `/years/${encodeURIComponent(slug)}/movies?page=${page}&limit=${limit}`,
  },
  SORT_OPTIONS: [
    { value: 'newest', label: 'Mới nhất cập nhật' },
    { value: 'highest-rating', label: 'Đánh giá cao nhất' },
    { value: 'year-desc', label: 'Năm phát hành mới nhất' },
    { value: 'year-asc', label: 'Năm phát hành cũ nhất' },
    { value: 'a-z', label: 'Tên A → Z' },
    { value: 'z-a', label: 'Tên Z → A' },
    { value: 'oldest', label: 'Cũ nhất' },
  ] as const,
  UI: {
    PAGE_BADGE_LABEL: 'NĂM PHÁT HÀNH',
    SKELETON_COUNT: 20,
    MENU_LOADING_TEXT: 'Đang tải danh sách năm...',
    MENU_EMPTY_TEXT: 'Chưa có năm phát hành',
    MENU_ERROR_TEXT: 'Không thể tải danh sách năm',
    MENU_RETRY_TEXT: 'Thử lại',
    CANONICAL_FALLBACK_ORIGIN: 'https://xomphim-mocha.vercel.app',
  },
  MESSAGES: {
    INVALID_YEAR_PARAM: 'Năm phát hành không hợp lệ.',
    FETCH_YEARS_ERROR: 'Không thể tải danh sách năm phát hành. Vui lòng thử lại sau.',
    FETCH_MOVIES_ERROR: 'Không thể tải danh sách phim theo năm. Vui lòng thử lại sau.',
    BAD_REQUEST: 'Tham số truy vấn không hợp lệ.',
    UNAUTHORIZED: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.',
    FORBIDDEN: 'Bạn không có quyền truy cập nội dung này.',
    NOT_FOUND: 'Không tìm thấy dữ liệu cho năm phát hành này.',
    PAYLOAD_TOO_LARGE: 'Dữ liệu yêu cầu vượt quá giới hạn cho phép.',
    UNSUPPORTED_MEDIA_TYPE: 'Định dạng dữ liệu không được hỗ trợ.',
    UNPROCESSABLE_ENTITY: 'Dữ liệu truy vấn không đáp ứng quy chuẩn hệ thống.',
    SERVER_ERROR: 'Máy chủ đang bận hoặc gặp sự cố. Vui lòng thử lại sau.',
    NETWORK_ERROR: 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra đường truyền và thử lại.',
    TIMEOUT_ERROR: 'Yêu cầu quá thời gian chờ. Vui lòng thử lại.',
  },
} as const;

export type ClientYearConstants = typeof CLIENT_YEAR_CONSTANTS;
