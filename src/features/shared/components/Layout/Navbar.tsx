import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  FaSearch,
  FaBars,
  FaTimes,
  FaFilm,
  FaHeart,
  FaBookmark,
  FaHistory,
  FaSignOutAlt,
  FaUserCircle,
  FaUserPlus,
  FaTimesCircle,
  FaChevronDown,
  FaChevronRight,
  FaCog,
  FaPlay
} from 'react-icons/fa';
import { useRouter } from 'next/router';
import { getApiOrigin } from '@/config/apiBase';
import { getStoredAccessToken } from '@/API/services/authService';

// Zustand store cho user (cache profile + favorites)
import { useUserStore } from '@/stores/useUserStore';

// .js deps - cast for strict TS
import { useAuth as useAuthRaw, isAdminUser } from '@/context/AuthContext';
const { useAuth } = { useAuth: useAuthRaw as unknown as () => AuthApi };
import searchHistoryServiceRaw from '@/API/services/searchHistoryService';
const searchHistoryService = searchHistoryServiceRaw as unknown as {
  saveSearchHistory: (q: string, filters?: Record<string, unknown>) => Promise<unknown>;
};
import FeedbackFormRaw from '@/features/shared/components/Feedback/FeedbackForm';
const FeedbackFormComponent = FeedbackFormRaw as unknown as React.ComponentType<{
  isOpen: boolean;
  onClose: () => void;
  ref?: React.Ref<unknown>;
}>;
import movieServiceRaw, { safeFetchJson, extractMovieList } from '@/API/services/movieService';
const movieService = movieServiceRaw as unknown as {
  getHeroMovies: (limit?: number) => Promise<unknown[]>;
};
import { LOCAL_DEFAULT_POSTER } from '@/config/movieFallbackConfig';
import { TMDB_CONFIG } from '@/config/systemConfig';
import { apiPath } from '@/config/apiPaths';
import { useClientYears } from '@/features/client/years/hooks/useClientYears';
import { CLIENT_YEAR_CONSTANTS } from '@/constants/clientYearConstants';
import { useClientCountries } from '@/features/client/countries';
import { useClientCategories } from '@/features/client/categories/hooks/useClientCategories';
import { CLIENT_CATEGORY_CONSTANTS } from '@/constants/clientCategoryConstants';
import {
  MAIN_NAV_ITEMS,
  NAVBAR_SEARCH_CONFIG
} from '@/config/navigationConfig';

/** ---------- local types ---------- */
interface AuthUser {
  avatar?: string;
  image?: string;
  fullname?: string;
  name?: string;
  email?: string;
  role?: string;
  isAdmin?: boolean;
  [key: string]: unknown;
}

interface AuthApi {
  user: AuthUser | null;
  logout: () => void;
  isAuthenticated: boolean;
  loading: boolean;
}

interface IndicatorStyle {
  left?: number;
  width?: number;
  opacity: number;
}

interface NavSubItem {
  slug: string;
  name: string;
  href: string;
}

interface NavItemBase {
  id: string;
  label: string;
  type?: 'link' | 'dropdown';
  href?: string;
  matchExact?: boolean;
  matchPrefix?: string;
  dropdownType?: 'genres' | 'countries' | 'years';
  items?: NavSubItem[];
}

interface SearchResultActor {
  id?: number;
  name?: string;
  original_name?: string;
  profile_path?: string | null;
  known_for_department?: string;
  known_for?: Array<{ title?: string; name?: string }>;
  [key: string]: unknown;
}

interface SearchResultMovie {
  name?: string;
  title?: string;
  originName?: string;
  origin_name?: string;
  original_title?: string;
  year?: number | string;
  chieurap?: boolean;
  quality?: string;
  lang?: string;
  episodeCurrent?: string;
  episode_current?: string;
  time?: string;
  type?: string;
  posterUrl?: string;
  thumbUrl?: string;
  poster_url?: string;
  thumb_url?: string;
  slug?: string;
  id?: string | number;
  _id?: string | number;
  createdAt?: string;
  [key: string]: unknown;
}

const USER_ICONS = {
  user: <FaUserCircle className="me-2 text-primary" />,
  heart: <FaHeart className="me-2 text-danger" />,
  bookmark: <FaBookmark className="me-2 text-warning" />,
  history: <FaHistory className="me-2 text-info" />
};

interface CinemaAvatarSvgProps {
  size?: number;
  className?: string;
}

/**
 * A modern vector SVG cinema avatar.
 *
 * The gradient is bright and colorful, so the default placeholder never
 * looks completely black against the dark navbar. The signature cinema
 * palette is used (warm amber to coral to magenta).
 */
export const CinemaAvatarSvg: React.FC<CinemaAvatarSvgProps> = ({ size = 32, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    style={{ width: `${size}px`, height: `${size}px`, display: 'block', flexShrink: 0 }}
    aria-label="Avatar"
  >
    <defs>
      <linearGradient id="cinemaAvatarGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#f59e0b" />
        <stop offset="55%" stopColor="#ef4444" />
        <stop offset="100%" stopColor="#ec4899" />
      </linearGradient>
      <linearGradient id="cinemaAvatarIconGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="100%" stopColor="#fff7ed" />
      </linearGradient>
    </defs>
    <circle cx="18" cy="18" r="17.5" fill="url(#cinemaAvatarGrad)" stroke="rgba(255, 255, 255, 0.25)" strokeWidth="1" />
    <circle cx="18" cy="13" r="5.25" fill="url(#cinemaAvatarIconGrad)" />
    <path
      d="M8.5 28.5C8.5 23.5 12.2 20.5 18 20.5C23.8 20.5 27.5 23.5 27.5 28.5C27.5 29.5 26.8 30 25.8 30H10.2C9.2 30 8.5 29.5 8.5 28.5Z"
      fill="url(#cinemaAvatarIconGrad)"
    />
  </svg>
);

const getAvatarUrl = (user: AuthUser | null | undefined): string | null => {
  if (!user) return null;

  let avatarUrl: string | undefined = (user.avatarUrl as string | undefined) || user.avatar || (user.image as string | undefined);
  if (!avatarUrl || avatarUrl === '/img/avatar.png') return null;

  if (avatarUrl.startsWith('/')) {
    const baseWithoutApi = getApiOrigin();

    avatarUrl = `${baseWithoutApi}${avatarUrl}`;
  }

  if (!avatarUrl.includes('?') &&
      !avatarUrl.includes('googleusercontent.com') &&
      !avatarUrl.includes('cloudinary.com')) {
    avatarUrl = `${avatarUrl}?t=${Date.now()}`;
  }

  return avatarUrl;
};

interface UserAvatarDisplayProps {
  user: AuthUser | null;
  size?: number;
  className?: string;
}

const UserAvatarDisplay: React.FC<UserAvatarDisplayProps> = ({ user, size = 34, className = '' }) => {
  const [imgError, setImgError] = useState<boolean>(false);
  const avatarUrl = getAvatarUrl(user);

  useEffect(() => {
    setImgError(false);
  }, [user?.avatarUrl, user?.avatar, user?.image]);

  if (avatarUrl && !imgError) {
    return (
      <img
        src={avatarUrl}
        alt={user?.fullname || user?.name || 'User Avatar'}
        className={`rounded-circle ${className}`}
        style={{ width: `${size}px`, height: `${size}px`, objectFit: 'cover' }}
        onError={() => setImgError(true)}
      />
    );
  }

  return <CinemaAvatarSvg size={size} className={`rounded-circle ${className}`} />;
};

const Navbar: React.FC = () => {
  const [isScrolled, setIsScrolled] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showSearchInput, setShowSearchInput] = useState<boolean>(false);
  const [isMenuOpen, setIsMenuOpen] = useState<boolean>(false);
  const [showUserMenu, setShowUserMenu] = useState<boolean>(false);
  const [showFeedbackForm, setShowFeedbackForm] = useState<boolean>(false);

  // Navigation Dropdown States
  const [showGenresDropdown, setShowGenresDropdown] = useState<boolean>(false);
  const [showCountriesDropdown, setShowCountriesDropdown] = useState<boolean>(false);
  const [showYearsDropdown, setShowYearsDropdown] = useState<boolean>(false);
  const [lockedDropdown, setLockedDropdown] = useState<'genres' | 'countries' | 'years' | null>(null);
  const {
    activeYears,
    isLoading: yearsLoading,
    error: yearsError,
    refresh: refreshYears
  } = useClientYears();
  const { countries: activeCountries } = useClientCountries();
  const { categories: activeCategories } = useClientCategories();
  const dropdownCloseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Dual Search Dropdown States
  const [showSearchDropdown, setShowSearchDropdown] = useState<boolean>(false);
  const [searchMoviesResult, setSearchMoviesResult] = useState<SearchResultMovie[]>([]);
  const [searchActorsResult, setSearchActorsResult] = useState<SearchResultActor[]>([]);
  const [searchDropdownLoading, setSearchDropdownLoading] = useState<boolean>(false);

  // Search History States
  const [searchHistory, setSearchHistory] = useState<unknown[]>([]);
  const [showSearchHistory, setShowSearchHistory] = useState<boolean>(false);
  const [searchHistoryLoading, setSearchHistoryLoading] = useState<boolean>(false);

  const router = useRouter();
  const { user, logout, isAuthenticated, loading: authLoading } = useAuth();

  // ---- The Zustand store: the user data is synced with the cache on
  // login and on logout ----
  // IMPORTANT: every selector has to return a primitive value or a stable
  // reference (a function). It must NOT return a new `{...}` object,
  // because Zustand would see a different reference, the component would
  // re-render, and the loop would never end.
  //
  // The navbar only re-renders when `isAuthenticated` changes.
  const zustandIsAuthenticated = useUserStore((s) => s.isAuthenticated);
  const setCachedProfile = useUserStore((s) => s.setCachedProfile);
  const setToken = useUserStore((s) => s.setToken);
  const zustandLogout = useUserStore((s) => s.logout);

  // The store is synced when the user signs in or signs out.
  useEffect(() => {
    // The auth state is not resolved yet: the store must not be touched,
    // otherwise the persisted favorite cache would be wiped on every load.
    if (authLoading) return;

    if (isAuthenticated && user) {
      // The profile is cached in the Zustand store.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setCachedProfile(user as any);
      // The token is synced when there is one. It is read from the MEMORY of
      // the tab: it is not stored in the Web Storage any more.
      const token = typeof window !== 'undefined' ? getStoredAccessToken() : null;
      if (token) setToken(token);
    } else if (!isAuthenticated) {
      // On logout the cache is cleared.
      zustandLogout();
    }
  }, [isAuthenticated, authLoading, user, setCachedProfile, setToken, zustandLogout]);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement | null>(null);
  const searchWrapperRef = useRef<HTMLDivElement | null>(null);
  const mobileSearchWrapperRef = useRef<HTMLDivElement | null>(null);
  const genresDropdownRef = useRef<HTMLLIElement | null>(null);
  const countriesDropdownRef = useRef<HTMLLIElement | null>(null);
  const yearsDropdownRef = useRef<HTMLLIElement | null>(null);
  const feedbackRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLUListElement | null>(null);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const liveSearchSeqRef = useRef<number>(0);
  const lastLiveSearchKeyRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
      if (searchAbortRef.current) searchAbortRef.current.abort();
    };
  }, []);

  const [indicatorStyle, setIndicatorStyle] = useState<IndicatorStyle>({
    left: 0,
    width: 0,
    opacity: 0
  });

  const isActive = (path: string): boolean => {
    if (path === '/' && router.pathname === '/') return true;
    if (path !== '/' && router.pathname.startsWith(path)) return true;
    return false;
  };

  const isGenreActive = (): boolean => router.pathname.startsWith('/genre');
  const isCountryActive = (): boolean =>
    router.pathname.startsWith('/country') ||
    router.pathname.startsWith('/quoc-gia') ||
    router.asPath.startsWith('/country') ||
    router.asPath.startsWith('/quoc-gia');
  const isYearActive = (): boolean =>
    router.pathname.startsWith('/years') ||
    router.pathname.startsWith('/nam') ||
    router.asPath.startsWith('/years') ||
    router.asPath.startsWith('/nam') ||
    Boolean(router.query.year);

  const handleDropdownMouseEnter = (type: 'genres' | 'countries' | 'years'): void => {
    if (dropdownCloseTimeoutRef.current) {
      clearTimeout(dropdownCloseTimeoutRef.current);
    }
    setShowGenresDropdown(type === 'genres');
    setShowCountriesDropdown(type === 'countries');
    setShowYearsDropdown(type === 'years');

    if (type === 'years' && activeYears.length === 0 && !yearsLoading && yearsError) {
      void refreshYears(true);
    }
  };

  const handleDropdownMouseLeave = (type: 'genres' | 'countries' | 'years'): void => {
    if (lockedDropdown === type) return;
    if (dropdownCloseTimeoutRef.current) {
      clearTimeout(dropdownCloseTimeoutRef.current);
    }
    dropdownCloseTimeoutRef.current = setTimeout(() => {
      if (type === 'genres') {
        setShowGenresDropdown(false);
      } else if (type === 'countries') {
        setShowCountriesDropdown(false);
      } else if (type === 'years') {
        setShowYearsDropdown(false);
      }
    }, 380);
  };

  const handleDropdownClick = (type: 'genres' | 'countries' | 'years'): void => {
    if (dropdownCloseTimeoutRef.current) {
      clearTimeout(dropdownCloseTimeoutRef.current);
    }
    if (lockedDropdown === type) {
      setLockedDropdown(null);
      setShowGenresDropdown(false);
      setShowCountriesDropdown(false);
      setShowYearsDropdown(false);
    } else {
      setLockedDropdown(type);
      setShowGenresDropdown(type === 'genres');
      setShowCountriesDropdown(type === 'countries');
      setShowYearsDropdown(type === 'years');

      if (type === 'years' && activeYears.length === 0 && !yearsLoading && yearsError) {
        void refreshYears(true);
      }
    }
  };

  useEffect(() => {
    let ticking = false;
    const handleScroll = (): void => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          setIsScrolled(window.scrollY > 30);
          ticking = false;
        });
        ticking = true;
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Update sliding indicator for active navbar item
  useEffect(() => {
    const updateIndicator = (): void => {
      if (navRef.current && window.innerWidth >= 992) {
        const navItems = navRef.current.querySelectorAll<HTMLElement>('.nav-link');
        let activeItem: HTMLElement | null = null;

        navItems.forEach((item) => {
          if (item.classList.contains('active')) {
            activeItem = item;
          }
        });

        if (activeItem) {
          const { left, width } = (activeItem as HTMLElement).getBoundingClientRect();
          const navLeft = navRef.current?.getBoundingClientRect().left ?? 0;

          setIndicatorStyle({
            left: left - navLeft,
            width: width,
            opacity: 1
          });
        } else {
          setIndicatorStyle({ opacity: 0 });
        }
      }
    };

    updateIndicator();
    window.addEventListener('resize', updateIndicator);
    return () => window.removeEventListener('resize', updateIndicator);
  }, [router.pathname, router.query]);

  /**
   * Fetches live movie and actor search results for the navbar dropdown.
   *
   * Deduplicates repeated focus calls for the same query and aborts stale
   * in-flight requests so older responses never overwrite newer ones.
   */
  const fetchLiveSearch = async (queryText: string, force = false): Promise<void> => {
    const q = (queryText || '').trim();
    if (!force && lastLiveSearchKeyRef.current === q) {
      return;
    }

    if (searchAbortRef.current) {
      searchAbortRef.current.abort();
    }
    const controller = new AbortController();
    searchAbortRef.current = controller;
    const seq = ++liveSearchSeqRef.current;

    setSearchDropdownLoading(true);

    try {
      if (!q) {
        const [latestMovies, tmdbActors] = await Promise.all([
          movieService.getHeroMovies(NAVBAR_SEARCH_CONFIG.movieLimit).catch(() => []),
          fetch(`${TMDB_CONFIG.baseUrl}/person/popular?api_key=${TMDB_CONFIG.apiKey}&language=vi-VN&page=1`, {
            signal: controller.signal
          })
            .then((res) => (res.ok ? res.json() : { results: [] }))
            .then((data: { results?: SearchResultActor[] }) => (data.results || []).slice(0, NAVBAR_SEARCH_CONFIG.actorLimit))
            .catch(() => [])
        ]);

        if (controller.signal.aborted || seq !== liveSearchSeqRef.current) return;
        setSearchMoviesResult(Array.isArray(latestMovies) ? (latestMovies as SearchResultMovie[]) : []);
        setSearchActorsResult(Array.isArray(tmdbActors) ? tmdbActors : []);
        lastLiveSearchKeyRef.current = q;
      } else {
        const [moviesResp, tmdbActors] = await Promise.all([
          safeFetchJson(
            apiPath(`moviesSearch`) + `?q=${encodeURIComponent(q)}&page=1&limit=${NAVBAR_SEARCH_CONFIG.movieLimit}`,
            { signal: controller.signal },
            []
          )
            .then(extractMovieList)
            .catch(() => []),
          fetch(`${TMDB_CONFIG.baseUrl}/search/person?api_key=${TMDB_CONFIG.apiKey}&query=${encodeURIComponent(q)}&language=vi-VN&page=1`, {
            signal: controller.signal
          })
            .then((res) => (res.ok ? res.json() : { results: [] }))
            .then((data: { results?: SearchResultActor[] }) => (data.results || []).slice(0, NAVBAR_SEARCH_CONFIG.actorLimit))
            .catch(() => [])
        ]);

        if (controller.signal.aborted || seq !== liveSearchSeqRef.current) return;
        setSearchMoviesResult(Array.isArray(moviesResp) ? (moviesResp as SearchResultMovie[]) : []);
        setSearchActorsResult(Array.isArray(tmdbActors) ? tmdbActors : []);
        lastLiveSearchKeyRef.current = q;
      }
    } catch {
      // Ignore aborted/failed live search; state falls back to empty results
    } finally {
      if (seq === liveSearchSeqRef.current) {
        setSearchDropdownLoading(false);
      }
    }
  };

  const handleSearchInputChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const newQuery = e.target.value;
    setSearchQuery(newQuery);
    setShowSearchDropdown(true);
    lastLiveSearchKeyRef.current = null;

    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }

    searchDebounceRef.current = setTimeout(() => {
      void fetchLiveSearch(newQuery, true);
    }, NAVBAR_SEARCH_CONFIG.debounceMs);
  };

  const handleSearch = (e: React.FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    if (searchQuery.trim()) {
      if (isAuthenticated) {
        saveToSearchHistory(searchQuery);
      }
      localStorage.removeItem('lastSearchQuery');
      router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
      setShowSearchDropdown(false);
      setShowSearchInput(false);
    }
  };

  const toggleSearchInput = (): void => {
    const nextOpen = !showSearchInput;
    setShowSearchInput(nextOpen);
    if (nextOpen) {
      setShowSearchDropdown(true);
    }
  };

  const toggleMenu = (): void => {
    setIsMenuOpen(!isMenuOpen);
  };

  const closeMenu = (): void => {
    setIsMenuOpen(false);
    setShowGenresDropdown(false);
    setShowCountriesDropdown(false);
    setShowYearsDropdown(false);
    setLockedDropdown(null);
  };

  const toggleUserMenu = (): void => {
    setShowUserMenu(!showUserMenu);
  };

  // Outside click listener
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent): void => {
      const target = event.target as Node;
      const navbarCollapse = document.getElementById('navbarNav');
      const navbarToggler = document.querySelector('.navbar-toggler');
      const userMenu = document.getElementById('userMenu');
      const userAvatar = document.querySelector('.profile-avatar');

      // Search dropdown click outside
      const inDesktopSearch = searchWrapperRef.current && searchWrapperRef.current.contains(target);
      const inMobileSearch = mobileSearchWrapperRef.current && mobileSearchWrapperRef.current.contains(target);
      if (!inDesktopSearch && !inMobileSearch) {
        setShowSearchDropdown(false);
      }

      // Genres dropdown click outside
      if (genresDropdownRef.current && !genresDropdownRef.current.contains(target)) {
        setShowGenresDropdown(false);
        setLockedDropdown((prev) => (prev === 'genres' ? null : prev));
      }

      // Countries dropdown click outside
      if (countriesDropdownRef.current && !countriesDropdownRef.current.contains(target)) {
        setShowCountriesDropdown(false);
        setLockedDropdown((prev) => (prev === 'countries' ? null : prev));
      }

      // Years dropdown click outside
      if (yearsDropdownRef.current && !yearsDropdownRef.current.contains(target)) {
        setShowYearsDropdown(false);
        setLockedDropdown((prev) => (prev === 'years' ? null : prev));
      }

      // User menu click outside
      if (showUserMenu && userMenu && !userMenu.contains(target) && userAvatar && !userAvatar.contains(target)) {
        setShowUserMenu(false);
      }

      // Mobile drawer click outside
      if (isMenuOpen && navbarCollapse && !navbarCollapse.contains(target) && !navbarToggler?.contains(target)) {
        setIsMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setShowSearchDropdown(false);
        setShowSearchInput(false);
        setShowUserMenu(false);
        setShowGenresDropdown(false);
        setShowCountriesDropdown(false);
        setShowYearsDropdown(false);
        setLockedDropdown(null);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showUserMenu, isMenuOpen]);

  const handleAvatarClick = (e: React.MouseEvent): void => {
    e.stopPropagation();
    if (isAuthenticated) {
      toggleUserMenu();
    } else {
      router.push('/auth/login');
    }
  };

  const handleProfileClick = (): void => {
    setShowUserMenu(false);
    router.push('/profile');
  };

  const handleLogout = (): void => {
    setShowUserMenu(false);
    logout();
  };

  const handleOverlayClick = (e: React.MouseEvent): void => {
    e.stopPropagation();
    closeMenu();
  };

  const saveToSearchHistory = async (query: string, filters: Record<string, unknown> = {}): Promise<void> => {
    if (!isAuthenticated || !query || typeof query !== 'string' || !query.trim()) return;
    try {
      await searchHistoryService.saveSearchHistory(query.trim(), filters);
    } catch (error) {

    }
  };

  // Dual search dropdown rendering
  const renderDualSearchDropdown = (): React.ReactNode => {
    if (!showSearchDropdown) return null;

    const hasMovies = searchMoviesResult && searchMoviesResult.length > 0;
    const hasActors = searchActorsResult && searchActorsResult.length > 0;
    const isQueryEmpty = !searchQuery.trim();

    return (
      <div className="search-dual-dropdown animate-fade-in">
        {/* Top category label banner */}
        <div className="search-dropdown-banner">
          <span className="banner-title">
            {isQueryEmpty ? 'Gợi ý tìm kiếm' : `Kết quả cho "${searchQuery}"`}
          </span>
          <span className="banner-hint">Bao gồm phim & diễn viên</span>
        </div>

        <div className="search-dual-body">
          {searchDropdownLoading ? (
            <div className="search-loading-container">
              <div className="spinner-border spinner-border-sm text-danger" role="status" />
              <span className="search-loading-text">Đang tra cứu dữ liệu...</span>
            </div>
          ) : !hasMovies && !hasActors ? (
            <div className="search-empty-state">
              <FaSearch className="empty-icon text-muted mb-2" />
              <p className="empty-title">Không tìm thấy kết quả phù hợp</p>
              <p className="empty-desc">Thử tìm với từ khoá tên phim hoặc diễn viên khác</p>
            </div>
          ) : (
            <>
              {/* SECTION 1: DANH SÁCH PHIM */}
              <div className="search-dual-section">
                <div className="section-header">
                  <div className="d-flex align-items-center gap-2">
                    <FaFilm className="section-icon text-danger" />
                    <span className="section-title">Danh sách phim</span>
                  </div>
                  {hasMovies && (
                    <span className="section-count">{searchMoviesResult.length} phim</span>
                  )}
                </div>

                {hasMovies ? (
                  <div className="search-items-list">
                    {searchMoviesResult.map((movie) => {
                      const title: string = movie.name || movie.title || 'Phim chưa đặt tên';
                      const originalTitle: string = movie.originName || movie.origin_name || movie.original_title || '';
                      const year: number | string = movie.year || (movie.createdAt ? new Date(movie.createdAt).getFullYear() : '2026');
                      const ratingBadge: string = movie.chieurap ? 'Chiếu Rạp' : (movie.quality || 'P');
                      const episodeBadge: string = movie.episodeCurrent || movie.episode_current || movie.time || (movie.type === 'series' ? 'Nhiều tập' : 'Full');
                      const posterUrl: string = movie.poster_url || movie.posterUrl || movie.thumb_url || movie.thumbUrl || LOCAL_DEFAULT_POSTER;
                      const movieSlug: string = String(movie.slug || movie.id || movie._id || '');

                      return (
                        <Link
                          key={movieSlug}
                          href={`/movie/${movieSlug}`}
                          className="search-movie-row"
                          onClick={() => {
                            setShowSearchDropdown(false);
                            setShowSearchInput(false);
                          }}
                        >
                          <div className="movie-thumb-wrapper">
                            <img
                              src={posterUrl}
                              alt={title}
                              className="movie-thumb-img"
                              onError={(e) => {
                                e.currentTarget.src = LOCAL_DEFAULT_POSTER;
                              }}
                            />
                            <div className="movie-thumb-play" aria-hidden="true">
                              <FaPlay />
                            </div>
                          </div>

                          <div className="movie-row-content">
                            <div className="movie-row-name" title={title}>
                              {title}
                            </div>
                            {originalTitle && originalTitle !== title && (
                              <div className="movie-row-origin" title={originalTitle}>
                                {originalTitle}
                              </div>
                            )}
                            <div className="movie-row-badges">
                              <span className="meta-badge badge-rating">{ratingBadge}</span>
                              <span className="meta-badge badge-year">{String(year)}</span>
                              <span className="meta-badge badge-episode">{episodeBadge}</span>
                              {movie.lang && (
                                <span className="meta-badge badge-lang">{String(movie.lang)}</span>
                              )}
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                ) : (
                  <div className="section-empty-hint">Không có phim nào khớp từ khoá</div>
                )}
              </div>

              {/* SEPARATOR */}
              <div className="search-section-divider" />

              {/* SECTION 2: DANH SÁCH DIỄN VIÊN */}
              <div className="search-dual-section">
                <div className="section-header">
                  <div className="d-flex align-items-center gap-2">
                    <FaUserCircle className="section-icon text-warning" />
                    <span className="section-title">Danh sách diễn viên</span>
                  </div>
                  {hasActors && (
                    <span className="section-count">{searchActorsResult.length} người</span>
                  )}
                </div>

                {hasActors ? (
                  <div className="search-items-list">
                    {searchActorsResult.map((actor) => {
                      const actorAvatar: string = actor.profile_path
                        ? TMDB_CONFIG.getImageUrl(actor.profile_path, 'w185', '/img/avatar.png')
                        : '/img/avatar.png';
                      const actorName: string = actor.name || actor.original_name || 'Diễn viên';
                      const actorRole: string = actor.known_for_department === 'Acting'
                        ? 'Diễn viên'
                        : (actor.known_for_department || 'Diễn viên');
                      const knownWork: string | undefined = actor.known_for?.[0]?.title || actor.known_for?.[0]?.name;
                      const actorId: number | undefined = actor.id;

                      return (
                        <Link
                          key={actorId || actorName}
                          href={actorId ? `/performer/${actorId}` : `/search?q=${encodeURIComponent(actorName)}`}
                          className="search-actor-row"
                          onClick={() => {
                            setShowSearchDropdown(false);
                            setShowSearchInput(false);
                          }}
                        >
                          <img
                            src={actorAvatar}
                            alt={actorName}
                            className="actor-thumb-img"
                            onError={(e) => {
                              e.currentTarget.src = '/img/avatar.png';
                            }}
                          />
                          <div className="actor-row-content">
                            <div className="actor-row-name">{actorName}</div>
                            <div className="actor-row-sub">
                              {actorRole}
                              {knownWork ? ` • Phim: ${knownWork}` : ''}
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                ) : (
                  <div className="section-empty-hint">Không có diễn viên nào khớp từ khoá</div>
                )}
              </div>
            </>
          )}
        </div>

        {/* BOTTOM ALL RESULTS CTA */}
        {searchQuery.trim() && (
          <div className="search-dropdown-footer">
            <Link
              href={`/search?q=${encodeURIComponent(searchQuery.trim())}`}
              className="footer-view-all"
              onClick={() => {
                setShowSearchDropdown(false);
                setShowSearchInput(false);
              }}
            >
              Xem tất cả kết quả cho &quot;{searchQuery.trim()}&quot; →
            </Link>
          </div>
        )}
      </div>
    );
  };

  return (
    <nav className={`navbar navbar-expand-lg fixed-top ${isScrolled ? 'navbar-scrolled' : 'navbar-top'}`}>
      {isMenuOpen && (
        <div
          className="menu-overlay d-lg-none"
          onClick={handleOverlayClick}
          aria-hidden="true"
        />
      )}

      <div className="container-fluid px-3 px-lg-5">
        {/* BRAND & TOGGLER */}
        <div className={`d-flex align-items-center ${showSearchInput ? 'd-none d-lg-flex' : ''}`}>
          <button
            className="navbar-toggler border-0 d-lg-none p-0 me-2"
            type="button"
            onClick={toggleMenu}
            aria-expanded={isMenuOpen}
            aria-label="Mở menu"
          >
            <FaBars className="text-white fs-5" />
          </button>

          <Link href="/" className="navbar-brand d-flex align-items-center me-lg-4">
            <img
              src="/img/logo/xom-phim.png"
              alt="Xóm Phim"
              className="navbar-logo"
            />
          </Link>
        </div>

        {/* MOBILE CONTROLS */}
        <div className={`d-flex d-lg-none align-items-center ms-auto gap-2 ${showSearchInput ? 'd-none' : ''}`}>
          <button
            className="btn btn-link text-white p-2 mobile-search-trigger-btn"
            onClick={toggleSearchInput}
            aria-label="Mở tìm kiếm"
          >
            <FaSearch className="fs-5" />
          </button>

          <div className="profile-avatar" onClick={handleAvatarClick} title="Tài khoản cá nhân">
            <UserAvatarDisplay user={user} size={32} className="avatar-small" />
          </div>
        </div>

        {/* MOBILE FULL-WIDTH SEARCH BAR */}
        {showSearchInput && (
          <div className="mobile-search-fullbar d-flex d-lg-none align-items-center w-100" ref={mobileSearchWrapperRef}>
            <button
              type="button"
              className="btn btn-link text-white p-2 me-1 mobile-search-back-btn"
              onClick={() => {
                setShowSearchInput(false);
                setShowSearchDropdown(false);
              }}
              aria-label="Đóng tìm kiếm"
            >
              <FaTimes className="fs-5" />
            </button>
            <form onSubmit={handleSearch} className="mobile-search-box flex-grow-1 position-relative">
              <FaSearch className="mobile-search-icon" />
              <input
                type="text"
                value={searchQuery}
                onChange={handleSearchInputChange}
                className="mobile-search-input"
                placeholder="Tìm phim, diễn viên..."
                autoFocus
                ref={mobileSearchInputRef}
                onFocus={() => {
                  setShowSearchDropdown(true);
                  fetchLiveSearch(searchQuery);
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="mobile-search-clear-btn"
                  onClick={() => {
                    setSearchQuery('');
                    fetchLiveSearch('');
                  }}
                  aria-label="Xoá tìm kiếm"
                >
                  <FaTimesCircle />
                </button>
              )}
            </form>
            {renderDualSearchDropdown()}
          </div>
        )}

        {/* DESKTOP & MOBILE DRAWER NAVIGATION */}
        <div className={`collapse navbar-collapse ${isMenuOpen ? 'show' : ''}`} id="navbarNav">
          {/* Mobile Drawer Header */}
          <div className="d-lg-none mobile-drawer-header">
            <div className="d-flex align-items-center gap-2">
              <img src="/img/logo/xom-phim.png" alt="Xóm Phim" className="drawer-logo" />
            </div>
            <button
              className="mobile-drawer-close-btn"
              onClick={closeMenu}
              aria-label="Đóng menu"
            >
              <FaTimes />
            </button>
          </div>

          <ul className="navbar-nav align-items-lg-center mx-auto" ref={navRef}>
            {MAIN_NAV_ITEMS.map((navItem: NavItemBase) => {
              if (navItem.type === 'dropdown') {
                const isGenres = navItem.dropdownType === 'genres';
                const isCountries = navItem.dropdownType === 'countries';
                const isYears = navItem.dropdownType === 'years';
                const isOpen = isGenres
                  ? showGenresDropdown
                  : isCountries
                  ? showCountriesDropdown
                  : showYearsDropdown;
                const ref = isGenres
                  ? genresDropdownRef
                  : isCountries
                  ? countriesDropdownRef
                  : yearsDropdownRef;
                const isLocked = lockedDropdown === navItem.dropdownType;

                const active =
                  (navItem.matchPrefix ? router.pathname.startsWith(navItem.matchPrefix) || router.asPath.startsWith(navItem.matchPrefix) : false) ||
                  isLocked ||
                  (isCountries && isCountryActive()) ||
                  (isYears && isYearActive());

                // Strictly filter out inactive items and resolve dynamic client navigation
                const subItems: NavSubItem[] = isYears
                  ? activeYears
                      .filter((y) => y.isActive !== false)
                      .map((y) => ({
                        slug: y.slug,
                        name: y.name,
                        href: CLIENT_YEAR_CONSTANTS.ROUTES.buildYearMoviesHref(
                          y.slug,
                          CLIENT_YEAR_CONSTANTS.PAGINATION.DEFAULT_PAGE,
                          CLIENT_YEAR_CONSTANTS.PAGINATION.DEFAULT_LIMIT
                        ),
                      }))
                  : isCountries
                  ? (activeCountries && activeCountries.length > 0
                      ? activeCountries.map((c) => ({
                          slug: c.slug,
                          name: c.name,
                          href: `/quoc-gia/${c.slug}`,
                        }))
                      : (navItem.items || []).map((c) => ({
                          slug: c.slug,
                          name: c.name,
                          href: `/quoc-gia/${c.slug}`,
                        })))
                  : isGenres
                  ? (activeCategories && activeCategories.length > 0
                      ? activeCategories.map((cat) => ({
                          slug: cat.slug,
                          name: cat.name,
                          href: CLIENT_CATEGORY_CONSTANTS.ROUTES.buildCategoryMoviesHref(cat.slug),
                        }))
                      : navItem.items || [])
                  : navItem.items || [];
                const popoverClass = isGenres
                  ? 'genres-popover'
                  : isCountries
                  ? 'countries-popover'
                  : 'years-popover';
                const gridClass = isGenres
                  ? 'genres-grid'
                  : isCountries
                  ? 'countries-grid'
                  : 'years-grid';

                return (
                  <li
                    key={navItem.id}
                    className={`nav-item dropdown-wrapper ${active ? 'active' : ''}`}
                    ref={ref}
                    onMouseEnter={() => handleDropdownMouseEnter(navItem.dropdownType as 'genres' | 'countries' | 'years')}
                    onMouseLeave={() => handleDropdownMouseLeave(navItem.dropdownType as 'genres' | 'countries' | 'years')}
                  >
                    <button
                      type="button"
                      className={`nav-link nav-link-btn ${active ? 'active' : ''}`}
                      onClick={() => handleDropdownClick(navItem.dropdownType as 'genres' | 'countries' | 'years')}
                      aria-expanded={isOpen}
                      aria-haspopup="true"
                      aria-controls={`nav-dropdown-${navItem.id}`}
                    >
                      <span className="nav-item-title">{navItem.label}</span>
                      <span className="nav-dropdown-arrow-box" aria-hidden="true">
                        <FaChevronDown className={`chevron-icon ${isOpen ? 'rotate-180' : ''}`} />
                      </span>
                    </button>

                    {isOpen && (
                      <div
                        id={`nav-dropdown-${navItem.id}`}
                        className={`custom-dropdown-popover ${popoverClass} animate-fade-in d-none d-lg-block`}
                        role="region"
                        aria-label={`Danh sách ${navItem.label}`}
                      >
                        {isYears && yearsLoading && subItems.length === 0 ? (
                          <div className="dropdown-state-box" role="status">
                            <div className="spinner-border spinner-border-sm text-danger" aria-hidden="true" />
                            <span>{CLIENT_YEAR_CONSTANTS.UI.MENU_LOADING_TEXT}</span>
                          </div>
                        ) : isYears && yearsError && subItems.length === 0 ? (
                          <div className="dropdown-state-box" role="alert">
                            <span>{CLIENT_YEAR_CONSTANTS.UI.MENU_ERROR_TEXT}</span>
                            <button
                              type="button"
                              className="dropdown-retry-btn"
                              onClick={() => void refreshYears(true)}
                            >
                              {CLIENT_YEAR_CONSTANTS.UI.MENU_RETRY_TEXT}
                            </button>
                          </div>
                        ) : subItems.length === 0 ? (
                          <div className="dropdown-state-box">
                            <span>{CLIENT_YEAR_CONSTANTS.UI.MENU_EMPTY_TEXT}</span>
                          </div>
                        ) : (
                          <div className={gridClass}>
                            {subItems.map((subItem) => {
                              const isCurrentYear =
                                isYears &&
                                (router.asPath.startsWith(`/years/${subItem.slug}`) ||
                                  router.asPath.startsWith(`/nam/${subItem.slug}`));

                              return (
                                <Link
                                  key={subItem.slug}
                                  href={subItem.href}
                                  className={`dropdown-grid-link ${isCurrentYear ? 'dropdown-grid-link-active' : ''}`}
                                  onClick={() => {
                                    setShowGenresDropdown(false);
                                    setShowCountriesDropdown(false);
                                    setShowYearsDropdown(false);
                                    setLockedDropdown(null);
                                  }}
                                >
                                  <span className="dropdown-grid-label" title={subItem.name}>
                                    {subItem.name}
                                  </span>
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="d-lg-none">
                      {isOpen && (
                        <div className="mobile-submenu">
                          {isYears && yearsLoading && subItems.length === 0 ? (
                            <div className="mobile-submenu-state">{CLIENT_YEAR_CONSTANTS.UI.MENU_LOADING_TEXT}</div>
                          ) : isYears && yearsError && subItems.length === 0 ? (
                            <div className="mobile-submenu-state">
                              <span>{CLIENT_YEAR_CONSTANTS.UI.MENU_ERROR_TEXT}</span>
                              <button
                                type="button"
                                className="dropdown-retry-btn"
                                onClick={() => void refreshYears(true)}
                              >
                                {CLIENT_YEAR_CONSTANTS.UI.MENU_RETRY_TEXT}
                              </button>
                            </div>
                          ) : subItems.length === 0 ? (
                            <div className="mobile-submenu-state">{CLIENT_YEAR_CONSTANTS.UI.MENU_EMPTY_TEXT}</div>
                          ) : (
                            subItems.map((subItem) => (
                              <Link
                                key={subItem.slug}
                                href={subItem.href}
                                className="mobile-sublink"
                                onClick={closeMenu}
                              >
                                <span>{subItem.name}</span>
                              </Link>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                );
              }

              // Regular link
              const active = navItem.matchExact
                ? router.pathname === navItem.href
                : (navItem.href ? router.pathname.startsWith(navItem.href) : false);

              return (
                <li key={navItem.id} className={`nav-item ${active ? 'active' : ''}`}>
                  <Link
                    href={navItem.href || '/'}
                    className={`nav-link ${active ? 'active' : ''}`}
                    onClick={closeMenu}
                  >
                    <span className="nav-item-title">{navItem.label}</span>
                  </Link>
                </li>
              );
            })}

            {/* MOBILE ONLY USER DASHBOARD LINKS */}
            <li className="nav-item-user-section d-lg-none">
              <div className="mobile-section-divider" />
              <div className="mobile-section-title">Tiện ích tài khoản</div>

              <Link href="/user/history" className="mobile-user-nav-link" onClick={closeMenu}>
                <span className="mobile-nav-icon icon-history"><FaHistory /></span>
                <span className="mobile-nav-label">Lịch sử phim đã xem</span>
              </Link>
              <Link href="/user/favorites" className="mobile-user-nav-link" onClick={closeMenu}>
                <span className="mobile-nav-icon icon-favorites"><FaHeart /></span>
                <span className="mobile-nav-label">Phim yêu thích</span>
              </Link>
              {isAuthenticated ? (
                <>
                  {isAdminUser(user) && (
                    <Link
                      href="/admin"
                      className="mobile-user-nav-link admin-nav-link"
                      onClick={closeMenu}
                    >
                      <span className="mobile-nav-icon icon-admin"><FaCog /></span>
                      <span className="mobile-nav-label">Trang quản lý</span>
                      <span className="admin-badge ms-auto">ADMIN</span>
                    </Link>
                  )}
                  <Link href="/profile" className="mobile-user-nav-link" onClick={closeMenu}>
                    <span className="mobile-nav-icon icon-profile"><FaUserCircle /></span>
                    <span className="mobile-nav-label">Hồ sơ của tôi</span>
                  </Link>
                  <button
                    onClick={() => {
                      closeMenu();
                      handleLogout();
                    }}
                    className="mobile-user-nav-link logout-nav-link"
                  >
                    <span className="mobile-nav-icon icon-logout"><FaSignOutAlt /></span>
                    <span className="mobile-nav-label">Đăng xuất</span>
                  </button>
                </>
              ) : (
                <Link href="/auth/login" className="mobile-user-nav-link login-nav-link" onClick={closeMenu}>
                  <span className="mobile-nav-icon icon-login"><FaUserCircle /></span>
                  <span className="mobile-nav-label">Đăng nhập / Đăng ký</span>
                </Link>
              )}
            </li>

            <div className="nav-indicator d-none d-lg-block" style={indicatorStyle} />
          </ul>

          {/* DESKTOP RIGHT ACTION SECTION */}
          <div className="d-none d-lg-flex align-items-center gap-3 ms-auto">
            <div className="search-wrapper position-relative" ref={searchWrapperRef}>
              <form onSubmit={handleSearch} className="expanded-search-form">
                <div className="expanded-search-box">
                  <FaSearch className="search-icon" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={handleSearchInputChange}
                    className="expanded-search-input"
                    placeholder="Tìm phim, diễn viên..."
                    ref={searchInputRef}
                    onFocus={() => {
                      setShowSearchDropdown(true);
                      fetchLiveSearch(searchQuery);
                    }}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="btn-clear-search"
                      onClick={() => {
                        setSearchQuery('');
                        fetchLiveSearch('');
                      }}
                      title="Xoá tìm kiếm"
                    >
                      <FaTimesCircle />
                    </button>
                  )}
                </div>
              </form>

              {renderDualSearchDropdown()}
            </div>

            <div
              className="profile-avatar position-relative"
              onClick={handleAvatarClick}
              title={isAuthenticated ? (user?.fullname || user?.name || 'Tài khoản cá nhân') : 'Tài khoản / Đăng nhập'}
            >
              <UserAvatarDisplay user={user} size={36} className="avatar-desktop" />
              {isAuthenticated && <div className="user-status-indicator" />}
            </div>
          </div>
        </div>
      </div>

      {/* USER PROFILE DROPDOWN MENU */}
      {showUserMenu && (
        <div id="userMenu" className="user-menu animate-fade-in" role="menu" aria-label="Menu người dùng">
          {isAuthenticated ? (
            <>
              {/* Profile Card Header */}
              <div className="user-menu-header">
                <div className="user-avatar-ring">
                  <UserAvatarDisplay user={user} size={42} className="user-menu-avatar-img" />
                </div>
                <div className="user-menu-meta">
                  <p className="user-menu-name" title={user?.fullname || user?.name || 'Thành viên'}>
                    {user?.fullname || user?.name || 'Thành viên'}
                  </p>
                  <div className="user-menu-sub">
                    {isAdminUser(user) ? (
                      <span className="user-role-pill role-admin">Quản trị viên</span>
                    ) : (
                      <span className="user-role-pill role-vip">Thành viên VIP</span>
                    )}
                    <span className="user-menu-email" title={user?.email || ''}>
                      {user?.email || (user?.username as string) || ''}
                    </span>
                  </div>
                </div>
              </div>

              <div className="user-menu-divider" />

              {/* Admin Panel Quick Link */}
              {isAdminUser(user) && (
                <Link
                  href="/admin"
                  className="user-menu-item item-admin"
                  onClick={() => setShowUserMenu(false)}
                  role="menuitem"
                >
                  <span className="item-icon-box box-admin">
                    <FaCog />
                  </span>
                  <span className="item-title">Trang quản lý</span>
                  <span className="admin-badge ms-auto">ADMIN</span>
                </Link>
              )}

              {/* Navigation Items */}
              <button
                type="button"
                className="user-menu-item"
                onClick={() => {
                  setShowUserMenu(false);
                  router.push('/user/history');
                }}
                role="menuitem"
              >
                <span className="item-icon-box box-history">
                  <FaHistory />
                </span>
                <span className="item-title">Lịch sử phim đã xem</span>
                <FaChevronRight className="item-chevron ms-auto" />
              </button>

              <button
                type="button"
                className="user-menu-item"
                onClick={() => {
                  setShowUserMenu(false);
                  router.push('/user/favorites');
                }}
                role="menuitem"
              >
                <span className="item-icon-box box-favorites">
                  <FaHeart />
                </span>
                <span className="item-title">Phim yêu thích</span>
                <FaChevronRight className="item-chevron ms-auto" />
              </button>

              <button
                type="button"
                className="user-menu-item"
                onClick={() => {
                  setShowUserMenu(false);
                  router.push('/profile');
                }}
                role="menuitem"
              >
                <span className="item-icon-box box-profile">
                  <FaUserCircle />
                </span>
                <span className="item-title">Hồ sơ của tôi</span>
                <FaChevronRight className="item-chevron ms-auto" />
              </button>

              <div className="user-menu-divider" />

              {/* Logout Button */}
              <button
                type="button"
                className="user-menu-item item-logout"
                onClick={handleLogout}
                role="menuitem"
              >
                <span className="item-icon-box box-logout">
                  <FaSignOutAlt />
                </span>
                <span className="item-title">Đăng xuất</span>
                <FaChevronRight className="item-chevron ms-auto" />
              </button>
            </>
          ) : (
            <>
              {/* Guest Header */}
              <div className="user-menu-header">
                <div className="user-avatar-ring">
                  <UserAvatarDisplay user={null} size={40} className="user-menu-avatar-img" />
                </div>
                <div className="user-menu-meta">
                  <p className="user-menu-name">Khách xem phim</p>
                  <p className="user-menu-email">Đăng nhập để lưu phim & đồng bộ</p>
                </div>
              </div>

              <div className="user-menu-divider" />

              <button
                type="button"
                className="user-menu-item"
                onClick={() => {
                  setShowUserMenu(false);
                  router.push('/user/history');
                }}
                role="menuitem"
              >
                <span className="item-icon-box box-history">
                  <FaHistory />
                </span>
                <span className="item-title">Lịch sử phim đã xem</span>
                <FaChevronRight className="item-chevron ms-auto" />
              </button>

              <button
                type="button"
                className="user-menu-item"
                onClick={() => {
                  setShowUserMenu(false);
                  router.push('/user/favorites');
                }}
                role="menuitem"
              >
                <span className="item-icon-box box-favorites">
                  <FaHeart />
                </span>
                <span className="item-title">Phim yêu thích</span>
                <FaChevronRight className="item-chevron ms-auto" />
              </button>

              <div className="user-menu-divider" />

              <Link
                href="/auth/login"
                className="user-menu-btn-primary"
                onClick={() => setShowUserMenu(false)}
                role="menuitem"
              >
                <FaUserCircle className="me-2" />
                <span>Đăng nhập</span>
              </Link>

              <Link
                href="/auth/signup"
                className="user-menu-btn-secondary"
                onClick={() => setShowUserMenu(false)}
                role="menuitem"
              >
                <FaUserPlus className="me-2" />
                <span>Đăng ký tài khoản</span>
              </Link>
            </>
          )}
        </div>
      )}

      {/* FeedbackForm: .js dep, cast through unknown for strict TS */}
      {showFeedbackForm && (
        <FeedbackFormComponent
          isOpen={showFeedbackForm}
          onClose={() => setShowFeedbackForm(false)}
        />
      )}

      <style jsx global>{`
        .navbar {
          height: calc(64px + env(safe-area-inset-top, 0px));
          padding-top: env(safe-area-inset-top, 0px);
          transition: background 0.3s cubic-bezier(0.4, 0, 0.2, 1),
                      backdrop-filter 0.3s ease,
                      box-shadow 0.3s ease,
                      border-color 0.3s ease;
          z-index: 1000;
        }

        .navbar-top {
          background: rgba(10, 14, 22, 0.55);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          border-bottom: 1px solid rgba(255, 255, 255, 0.06);
        }

        .navbar-scrolled {
          background: rgba(8, 11, 16, 0.88);
          backdrop-filter: blur(24px);
          -webkit-backdrop-filter: blur(24px);
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          box-shadow: 0 4px 24px rgba(0, 0, 0, 0.5);
        }

        .navbar-logo {
          width: auto;
          height: 42px;
          max-width: 160px;
          object-fit: contain;
          filter: drop-shadow(0 2px 8px rgba(0, 0, 0, 0.55));
          transition: transform 0.2s ease, filter 0.2s ease;
        }

        .navbar-logo:hover {
          transform: scale(1.03);
          filter: drop-shadow(0 4px 12px rgba(0, 0, 0, 0.7));
        }

        .navbar-nav {
          position: relative;
          gap: 2px;
        }

        .nav-link,
        .nav-link-btn {
          font-size: 14.5px;
          font-weight: 500;
          color: #cbd5e1 !important;
          padding: 0.45rem 0.85rem !important;
          border-radius: 6px;
          background: transparent !important;
          border: none;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 7px;
          text-decoration: none;
          white-space: nowrap;
          transition: color 0.18s ease, background 0.18s ease;
        }

        .nav-link:hover,
        .nav-link-btn:hover {
          color: #ffffff !important;
          background: rgba(255, 255, 255, 0.05) !important;
        }

        .nav-link.active,
        .nav-link-btn.active {
          color: #ffffff !important;
          font-weight: 600;
          background: transparent !important;
        }

        .nav-dropdown-arrow-box {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 20px;
          height: 20px;
          border-radius: 5px;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.09);
          margin-left: 2px;
          flex-shrink: 0;
          transition: background 0.18s ease, border-color 0.18s ease, transform 0.2s ease;
        }

        .nav-link-btn:hover .nav-dropdown-arrow-box {
          background: rgba(255, 255, 255, 0.12);
          border-color: rgba(255, 255, 255, 0.2);
        }

        .nav-link-btn.active .nav-dropdown-arrow-box,
        .nav-link-btn[aria-expanded='true'] .nav-dropdown-arrow-box {
          background: rgba(229, 9, 20, 0.16);
          border-color: rgba(229, 9, 20, 0.4);
        }

        .chevron-icon {
          font-size: 9px;
          display: block;
          color: #94a3b8;
          transition: transform 0.2s ease, color 0.18s ease;
        }

        .nav-link-btn:hover .chevron-icon {
          color: #ffffff;
        }

        .rotate-180 {
          transform: rotate(180deg);
          color: #e50914 !important;
        }

        .nav-indicator {
          position: absolute;
          bottom: -4px;
          height: 2.5px;
          background: linear-gradient(90deg, #ff4d58, #e50914);
          border-radius: 4px;
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
          box-shadow: 0 0 10px rgba(229, 9, 20, 0.7);
          pointer-events: none;
        }

        .dropdown-wrapper {
          position: relative;
        }

        .custom-dropdown-popover {
          position: absolute;
          top: calc(100% + 8px);
          background: rgba(13, 17, 24, 0.98);
          backdrop-filter: blur(24px);
          -webkit-backdrop-filter: blur(24px);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 6px;
          padding: 12px 14px;
          box-shadow: 0 16px 40px rgba(0, 0, 0, 0.8), 0 0 1px rgba(255, 255, 255, 0.15);
          z-index: 1050;
        }

        .genres-popover {
          width: 660px;
          max-width: calc(100vw - 32px);
          left: -40px;
          transform: none;
        }

        .genres-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 4px 8px;
        }

        .years-popover {
          width: 390px;
          max-width: calc(100vw - 32px);
          max-height: 360px;
          overflow-y: auto;
          left: 50%;
          transform: translateX(-50%);
        }

        .years-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 6px;
        }

        .countries-popover {
          width: 560px;
          max-width: calc(100vw - 32px);
          max-height: 480px;
          overflow-y: auto;
          left: 50%;
          transform: translateX(-50%);
        }

        .countries-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 4px 8px;
        }

        .dropdown-grid-link {
          display: flex;
          align-items: center;
          padding: 8px 12px;
          border-radius: 4px;
          color: #cbd5e1;
          text-decoration: none;
          font-size: 13.5px;
          font-weight: 500;
          min-width: 0;
          transition: color 0.15s ease, background 0.15s ease;
        }

        .dropdown-grid-link:hover {
          color: #ffffff;
          background: rgba(255, 255, 255, 0.08);
        }

        .dropdown-grid-link-active {
          color: #ffffff;
          background: rgba(229, 9, 20, 0.2);
          border: 1px solid rgba(229, 9, 20, 0.45);
          font-weight: 600;
        }

        .dropdown-state-box {
          display: flex;
          align-items: center;
          justify-content: center;
          flex-wrap: wrap;
          gap: 10px;
          padding: 16px 12px;
          font-size: 13px;
          color: #94a3b8;
          text-align: center;
        }

        .dropdown-retry-btn {
          background: rgba(229, 9, 20, 0.18);
          color: #fca5a5;
          border: 1px solid rgba(229, 9, 20, 0.45);
          border-radius: 6px;
          padding: 4px 10px;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.15s ease, color 0.15s ease;
        }

        .dropdown-retry-btn:hover {
          background: #e50914;
          color: #ffffff;
        }

        .dropdown-grid-label {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          display: block;
          width: 100%;
          min-width: 0;
        }

        .expanded-search-form {
          display: flex;
          align-items: center;
        }

        .expanded-search-box {
          display: flex;
          align-items: center;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 9999px;
          padding: 0.36rem 0.95rem;
          width: 340px;
          height: 38px;
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          transition: background 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
        }

        .expanded-search-box:hover {
          background: rgba(255, 255, 255, 0.09);
          border-color: rgba(255, 255, 255, 0.24);
        }

        .expanded-search-box:focus-within {
          background: rgba(13, 17, 23, 0.96);
          border-color: rgba(229, 9, 20, 0.85);
          box-shadow: 0 0 16px rgba(229, 9, 20, 0.32), 0 4px 20px rgba(0, 0, 0, 0.5);
        }

        .search-icon {
          color: #94a3b8;
          font-size: 13.5px;
          margin-right: 9px;
          flex-shrink: 0;
          transition: color 0.25s ease;
        }

        .expanded-search-box:focus-within .search-icon {
          color: #e50914;
        }

        .expanded-search-input {
          background: transparent;
          border: none;
          color: #ffffff;
          font-size: 13.5px;
          width: 100%;
          outline: none;
        }

        .expanded-search-input::placeholder {
          color: #94a3b8;
          font-size: 13px;
        }

        .btn-clear-search {
          background: transparent;
          border: none;
          color: #64748b;
          font-size: 14.5px;
          cursor: pointer;
          padding: 2px 4px;
          display: flex;
          align-items: center;
          margin-left: 6px;
          transition: color 0.2s ease, transform 0.15s ease;
        }

        .btn-clear-search:hover {
          color: #ffffff;
          transform: scale(1.1);
        }

        .search-dual-dropdown {
          position: absolute;
          top: calc(100% + 12px);
          right: 0;
          width: 490px;
          max-width: min(490px, calc(100vw - 32px));
          max-height: 540px;
          display: flex;
          flex-direction: column;
          background: linear-gradient(180deg, rgba(16, 20, 28, 0.98) 0%, rgba(10, 12, 18, 0.98) 100%);
          backdrop-filter: blur(26px);
          -webkit-backdrop-filter: blur(26px);
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-top: 2px solid rgba(229, 9, 20, 0.75);
          border-radius: 16px;
          box-shadow: 0 24px 60px rgba(0, 0, 0, 0.85), 0 0 24px rgba(229, 9, 20, 0.1);
          overflow: hidden;
          z-index: 1060;
        }

        .search-dropdown-banner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 14px;
          background: rgba(255, 255, 255, 0.03);
          border-bottom: 1px solid rgba(255, 255, 255, 0.06);
        }

        .banner-title {
          font-size: 12.5px;
          font-weight: 600;
          color: #e2e8f0;
          max-width: 220px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .banner-hint {
          font-size: 11px;
          color: #94a3b8;
          background: rgba(255, 255, 255, 0.05);
          padding: 2px 7px;
          border-radius: 9999px;
        }

        .search-dual-body {
          flex: 1;
          overflow-y: auto;
          max-height: 380px;
          padding: 8px;
        }

        .search-dual-body::-webkit-scrollbar {
          width: 5px;
        }
        .search-dual-body::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.16);
          border-radius: 4px;
        }

        .search-dual-section {
          display: flex;
          flex-direction: column;
        }

        .section-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 6px 8px;
          margin-bottom: 4px;
        }

        .section-title {
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: #94a3b8;
        }

        .section-count {
          font-size: 10.5px;
          color: #64748b;
          font-weight: 500;
        }

        .search-section-divider {
          height: 1px;
          background: rgba(255, 255, 255, 0.06);
          margin: 10px 4px;
        }

        .search-items-list {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .search-movie-row {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 8px 10px;
          border-radius: 12px;
          border: 1px solid transparent;
          background: rgba(255, 255, 255, 0.02);
          text-decoration: none;
          transition: background 0.2s ease, border-color 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;
        }

        .search-movie-row:hover {
          background: linear-gradient(90deg, rgba(229, 9, 20, 0.12) 0%, rgba(255, 255, 255, 0.05) 100%);
          border-color: rgba(229, 9, 20, 0.35);
          box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);
          transform: translateX(3px);
        }

        .movie-thumb-wrapper {
          position: relative;
          width: 48px;
          height: 68px;
          flex-shrink: 0;
          border-radius: 8px;
          overflow: hidden;
          background: #141822;
          border: 1px solid rgba(255, 255, 255, 0.1);
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45);
        }

        .movie-thumb-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          transition: transform 0.3s ease, filter 0.25s ease;
        }

        .search-movie-row:hover .movie-thumb-img {
          transform: scale(1.06);
          filter: brightness(0.75);
        }

        .movie-thumb-play {
          position: absolute;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          opacity: 0;
          color: #ffffff;
          font-size: 11px;
          background: rgba(229, 9, 20, 0.35);
          transition: opacity 0.2s ease;
        }

        .movie-thumb-play svg {
          transform: translateX(1px);
          filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.6));
        }

        .search-movie-row:hover .movie-thumb-play {
          opacity: 1;
        }

        .movie-row-content {
          flex: 1;
          min-width: 0;
        }

        .movie-row-name {
          font-size: 14px;
          font-weight: 700;
          color: #f8fafc;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          line-height: 1.35;
          transition: color 0.2s ease;
        }

        .search-movie-row:hover .movie-row-name {
          color: #ff4d58;
        }

        .movie-row-origin {
          font-size: 12px;
          color: #94a3b8;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          line-height: 1.3;
          margin-top: 2px;
        }

        .movie-row-badges {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 5px;
          margin-top: 6px;
        }

        .meta-badge {
          font-size: 10.5px;
          font-weight: 600;
          padding: 2px 7px;
          border-radius: 5px;
          line-height: 1.25;
        }

        .badge-rating {
          background: rgba(229, 9, 20, 0.22);
          color: #ff6b74;
          border: 1px solid rgba(229, 9, 20, 0.4);
        }

        .badge-year {
          background: rgba(255, 255, 255, 0.08);
          color: #e2e8f0;
          border: 1px solid rgba(255, 255, 255, 0.1);
        }

        .badge-episode {
          background: rgba(16, 185, 129, 0.16);
          color: #34d399;
          border: 1px solid rgba(16, 185, 129, 0.3);
        }

        .badge-lang {
          background: rgba(255, 255, 255, 0.06);
          color: #cbd5e1;
          border: 1px solid rgba(255, 255, 255, 0.1);
        }

        .search-actor-row {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 6px 8px;
          border-radius: 8px;
          text-decoration: none;
          transition: background 0.15s ease, transform 0.15s ease;
        }

        .search-actor-row:hover {
          background: rgba(255, 255, 255, 0.06);
          transform: translateX(2px);
        }

        .actor-thumb-img {
          width: 36px;
          height: 36px;
          border-radius: 50%;
          object-fit: cover;
          flex-shrink: 0;
          border: 1px solid rgba(255, 255, 255, 0.1);
        }

        .actor-row-content {
          flex: 1;
          min-width: 0;
        }

        .actor-row-name {
          font-size: 13.5px;
          font-weight: 600;
          color: #ffffff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .actor-row-sub {
          font-size: 12px;
          color: #94a3b8;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          margin-top: 1px;
        }

        .section-empty-hint {
          font-size: 12px;
          color: #64748b;
          padding: 6px 8px;
          font-style: italic;
        }

        .search-loading-container {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          padding: 30px 15px;
        }

        .search-loading-text {
          font-size: 13px;
          color: #94a3b8;
        }

        .search-empty-state {
          text-align: center;
          padding: 30px 15px;
        }

        .empty-title {
          font-size: 13.5px;
          font-weight: 600;
          color: #ffffff;
          margin-bottom: 2px;
        }

        .empty-desc {
          font-size: 12px;
          color: #94a3b8;
          margin-bottom: 0;
        }

        .search-dropdown-footer {
          padding: 8px 12px;
          background: rgba(255, 255, 255, 0.02);
          border-top: 1px solid rgba(255, 255, 255, 0.06);
          text-align: center;
        }

        .footer-view-all {
          font-size: 12.5px;
          font-weight: 600;
          color: #ff4d58;
          text-decoration: none;
          transition: color 0.15s ease;
        }

        .footer-view-all:hover {
          color: #ffffff;
          text-decoration: underline;
        }

        .profile-avatar {
          cursor: pointer;
          display: flex;
          align-items: center;
        }

        .avatar-desktop {
          width: 36px;
          height: 36px;
          object-fit: cover;
          border: 2px solid transparent;
          transition: border-color 0.2s ease, transform 0.2s ease;
        }

        .avatar-small {
          width: 32px;
          height: 32px;
          object-fit: cover;
        }

        .profile-avatar:hover .avatar-desktop {
          border-color: #e50914;
          transform: scale(1.04);
        }

        .user-status-indicator {
          position: absolute;
          width: 9px;
          height: 9px;
          background-color: #22c55e;
          border-radius: 50%;
          bottom: 1px;
          right: 1px;
          border: 1.5px solid #0d1118;
        }

        /* ==========================================================================
           USER PROFILE DROPDOWN MENU (Cinema Glassmorphic Redesign)
           ========================================================================== */
        .user-menu {
          position: absolute;
          top: 66px;
          right: 24px;
          width: 275px;
          background: rgba(10, 14, 22, 0.96);
          backdrop-filter: blur(28px);
          -webkit-backdrop-filter: blur(28px);
          border-radius: 16px;
          box-shadow: 0 20px 48px -6px rgba(0, 0, 0, 0.85),
                      0 0 0 1px rgba(255, 255, 255, 0.12),
                      inset 0 1px 1px rgba(255, 255, 255, 0.15);
          z-index: 1050;
          padding: 10px;
          transform-origin: top right;
          border: none;
        }

        .user-menu-header {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 10px 10px;
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.06) 0%, rgba(255, 255, 255, 0.02) 100%);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 12px;
          margin-bottom: 6px;
        }

        .user-avatar-ring {
          position: relative;
          flex-shrink: 0;
          border-radius: 50%;
          padding: 2px;
          background: linear-gradient(135deg, #e50914 0%, #f59e0b 100%);
          box-shadow: 0 0 12px rgba(229, 9, 20, 0.35);
        }

        .user-menu-avatar-img {
          display: block;
        }

        .user-menu-meta {
          min-width: 0;
          flex: 1 1 auto;
        }

        .user-menu-name {
          margin: 0;
          font-size: 14px;
          font-weight: 700;
          color: #ffffff;
          line-height: 1.3;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .user-menu-sub {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-top: 3px;
          flex-wrap: wrap;
        }

        .user-role-pill {
          font-size: 9px;
          font-weight: 700;
          letter-spacing: 0.3px;
          padding: 1.5px 6px;
          border-radius: 4px;
          text-transform: uppercase;
          line-height: 1.3;
          white-space: nowrap;
        }

        .role-admin {
          background: linear-gradient(90deg, #e50914, #ff4d58);
          color: #ffffff;
          box-shadow: 0 2px 6px rgba(229, 9, 20, 0.4);
        }

        .role-vip {
          background: linear-gradient(90deg, #10b981, #059669);
          color: #ffffff;
          box-shadow: 0 2px 6px rgba(16, 185, 129, 0.35);
        }

        .user-menu-email {
          font-size: 11px;
          color: #94a3b8;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 130px;
        }

        .user-menu-divider {
          height: 1px;
          background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.1), transparent);
          margin: 6px 0;
        }

        .user-menu-item {
          display: flex !important;
          align-items: center !important;
          justify-content: flex-start !important;
          text-align: left !important;
          width: 100% !important;
          padding: 8px 10px;
          border-radius: 8px;
          color: #cbd5e1;
          font-size: 13px;
          font-weight: 500;
          background: transparent;
          border: none;
          text-decoration: none;
          cursor: pointer;
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
          margin: 2px 0;
          box-sizing: border-box;
        }

        .user-menu-item:hover {
          background: rgba(255, 255, 255, 0.08);
          color: #ffffff;
          transform: translateX(3px);
        }

        .item-icon-box {
          width: 28px;
          height: 28px;
          border-radius: 7px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-size: 13px;
          margin-right: 10px;
          flex-shrink: 0;
          transition: all 0.2s ease;
        }

        .box-history {
          background: rgba(6, 182, 212, 0.14);
          color: #22d3ee;
        }
        .box-favorites {
          background: rgba(239, 68, 68, 0.14);
          color: #f87171;
        }
        .box-profile {
          background: rgba(99, 102, 241, 0.14);
          color: #818cf8;
        }
        .box-admin {
          background: rgba(229, 9, 20, 0.2);
          color: #ff4d58;
        }
        .box-logout {
          background: rgba(239, 68, 68, 0.12);
          color: #ef4444;
        }

        .item-title {
          font-size: 13px;
          font-weight: 500;
          line-height: 1.2;
          white-space: nowrap;
        }

        .item-chevron {
          font-size: 10px;
          color: #64748b;
          transition: transform 0.2s ease, color 0.2s ease;
        }

        .user-menu-item:hover .item-chevron {
          color: #cbd5e1;
          transform: translateX(2px);
        }

        .item-admin {
          background: linear-gradient(135deg, rgba(229, 9, 20, 0.12) 0%, rgba(229, 9, 20, 0.04) 100%);
          border: 1px solid rgba(229, 9, 20, 0.25);
          color: #ff6b6b;
          font-weight: 600;
        }
        .item-admin:hover {
          background: linear-gradient(135deg, rgba(229, 9, 20, 0.25) 0%, rgba(229, 9, 20, 0.1) 100%);
          border-color: rgba(229, 9, 20, 0.5);
          color: #ffffff;
        }

        .item-logout {
          color: #fca5a5;
        }
        .item-logout:hover {
          background: rgba(239, 68, 68, 0.15) !important;
          color: #ef4444 !important;
        }

        .user-menu-btn-primary {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 100%;
          padding: 8px 12px;
          margin: 4px 0;
          background: linear-gradient(135deg, #e50914 0%, #b20710 100%);
          color: #ffffff !important;
          font-size: 13px;
          font-weight: 600;
          border-radius: 8px;
          text-decoration: none;
          box-shadow: 0 4px 12px rgba(229, 9, 20, 0.35);
          transition: transform 0.2s ease, box-shadow 0.2s ease;
        }
        .user-menu-btn-primary:hover {
          transform: translateY(-1px);
          box-shadow: 0 6px 16px rgba(229, 9, 20, 0.5);
        }

        .user-menu-btn-secondary {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 100%;
          padding: 7px 12px;
          margin: 4px 0;
          background: rgba(255, 255, 255, 0.08);
          color: #e2e8f0 !important;
          font-size: 13px;
          font-weight: 500;
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 8px;
          text-decoration: none;
          transition: background 0.2s ease;
        }
        .user-menu-btn-secondary:hover {
          background: rgba(255, 255, 255, 0.14);
          color: #ffffff !important;
        }

        .admin-badge {
          background: linear-gradient(90deg, #e50914, #ff4d58);
          color: #ffffff;
          font-size: 9px;
          font-weight: 700;
          padding: 2px 6px;
          border-radius: 4px;
          letter-spacing: 0.5px;
          box-shadow: 0 2px 6px rgba(229, 9, 20, 0.4);
        }

        .dropdown-divider {
          border-top: 1px solid rgba(255, 255, 255, 0.08);
        }

        @media (min-width: 992px) and (max-width: 1199px) {
          .nav-link,
          .nav-link-btn {
            font-size: 12.5px;
            padding: 0.35rem 0.52rem !important;
            gap: 5px;
          }
          .nav-dropdown-arrow-box {
            width: 17px;
            height: 17px;
          }
          .expanded-search-box {
            width: 210px;
          }
          .navbar-logo {
            width: auto;
            height: 36px;
            max-width: 135px;
          }
        }

        @media (min-width: 1200px) and (max-width: 1399px) {
          .nav-link,
          .nav-link-btn {
            font-size: 13.5px;
            padding: 0.35rem 0.65rem !important;
          }
          .expanded-search-box {
            width: 280px;
          }
        }

        @media (min-width: 1400px) {
          .expanded-search-box {
            width: 380px;
          }
        }

        @media (max-width: 991px) {
          .navbar-collapse {
            position: fixed;
            top: 0;
            left: -295px;
            width: 295px;
            max-width: 86vw;
            height: 100vh;
            height: 100dvh;
            background: rgba(8, 11, 16, 0.98);
            backdrop-filter: blur(28px);
            -webkit-backdrop-filter: blur(28px);
            padding: calc(16px + env(safe-area-inset-top, 0px)) 1rem calc(2rem + env(safe-area-inset-bottom, 0px));
            z-index: 1100;
            border-right: 1px solid rgba(255, 255, 255, 0.1);
            transition: left 0.3s cubic-bezier(0.4, 0, 0.2, 1);
            overflow-y: auto;
            box-sizing: border-box;
          }

          .navbar-collapse.show {
            left: 0;
            box-shadow: 0 0 35px rgba(0, 0, 0, 0.85);
          }

          .mobile-drawer-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 4px 4px 14px 4px;
            margin-bottom: 8px;
            border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          }

          .drawer-logo {
            width: auto;
            height: 38px;
            max-width: 145px;
            object-fit: contain;
            filter: drop-shadow(0 2px 8px rgba(0, 0, 0, 0.5));
          }

          .mobile-drawer-close-btn {
            width: 32px;
            height: 32px;
            border-radius: 50%;
            background: rgba(255, 255, 255, 0.08);
            border: 1px solid rgba(255, 255, 255, 0.12);
            color: #cbd5e1;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 14px;
            cursor: pointer;
            transition: all 0.2s ease;
          }

          .mobile-drawer-close-btn:hover {
            background: rgba(229, 9, 20, 0.2);
            border-color: rgba(229, 9, 20, 0.4);
            color: #ffffff;
          }

          .navbar-nav {
            display: flex;
            flex-direction: column;
            width: 100%;
            gap: 2px;
          }

          .nav-item {
            margin: 1px 0;
            border-bottom: none;
            padding-bottom: 0;
            width: 100%;
          }

          .nav-link,
          .nav-link-btn {
            width: 100% !important;
            display: flex !important;
            align-items: center !important;
            justify-content: space-between !important;
            padding: 9px 12px !important;
            font-size: 14.5px !important;
            font-weight: 500;
            color: #cbd5e1 !important;
            border-radius: 8px !important;
            background: transparent !important;
            transition: all 0.18s ease;
            text-align: left !important;
            box-sizing: border-box;
          }

          .nav-link:hover,
          .nav-link-btn:hover {
            background: rgba(255, 255, 255, 0.06) !important;
            color: #ffffff !important;
          }

          .nav-link.active,
          .nav-link-btn.active {
            background: rgba(229, 9, 20, 0.14) !important;
            color: #ff4d58 !important;
            font-weight: 600 !important;
          }

          .nav-item-title {
            display: inline-block;
            text-align: left;
            flex: 1 1 auto;
          }

          .nav-dropdown-arrow-box {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 22px;
            height: 22px;
            border-radius: 4px;
            background: rgba(255, 255, 255, 0.05);
            flex-shrink: 0;
            margin-left: 8px;
            transition: background 0.2s ease;
          }

          .nav-link-btn:hover .nav-dropdown-arrow-box {
            background: rgba(255, 255, 255, 0.1);
          }

          .mobile-submenu {
            padding: 6px 8px;
            margin: 4px 0 6px 8px;
            background: rgba(255, 255, 255, 0.03);
            border-left: 2px solid #e50914;
            border-radius: 0 8px 8px 0;
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 4px 6px;
          }

          .mobile-sublink {
            font-size: 13px;
            color: #94a3b8;
            text-decoration: none;
            padding: 5px 8px;
            border-radius: 6px;
            display: flex;
            align-items: center;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            transition: all 0.15s ease;
          }

          .mobile-sublink:hover {
            color: #ffffff;
            background: rgba(255, 255, 255, 0.07);
          }

          .mobile-submenu-state {
            grid-column: 1 / -1;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            padding: 6px 8px;
            font-size: 12.5px;
            color: #94a3b8;
          }

          /* Mobile user dashboard section */
          .nav-item-user-section {
            width: 100%;
            margin-top: 10px;
            list-style: none;
          }

          .mobile-section-divider {
            height: 1px;
            background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.12), transparent);
            margin: 8px 0 12px;
          }

          .mobile-section-title {
            font-size: 11px;
            font-weight: 700;
            letter-spacing: 0.5px;
            text-transform: uppercase;
            color: #64748b;
            padding: 0 10px 6px;
          }

          .mobile-user-nav-link {
            display: flex !important;
            align-items: center !important;
            justify-content: flex-start !important;
            gap: 10px;
            width: 100%;
            padding: 8px 10px;
            border-radius: 8px;
            font-size: 13.5px;
            font-weight: 500;
            color: #cbd5e1;
            text-decoration: none;
            background: transparent;
            border: none;
            margin: 2px 0;
            cursor: pointer;
            transition: all 0.18s ease;
            box-sizing: border-box;
            text-align: left;
          }

          .mobile-user-nav-link:hover {
            background: rgba(255, 255, 255, 0.06);
            color: #ffffff;
            transform: translateX(2px);
          }

          .mobile-nav-icon {
            width: 28px;
            height: 28px;
            border-radius: 7px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 13px;
            flex-shrink: 0;
          }

          .mobile-nav-label {
            font-size: 13.5px;
            font-weight: 500;
            white-space: nowrap;
          }

          .icon-history { background: rgba(6, 182, 212, 0.14); color: #22d3ee; }
          .icon-favorites { background: rgba(239, 68, 68, 0.14); color: #f87171; }
          .icon-profile { background: rgba(99, 102, 241, 0.14); color: #818cf8; }
          .icon-admin { background: rgba(229, 9, 20, 0.2); color: #ff4d58; }
          .icon-logout { background: rgba(239, 68, 68, 0.12); color: #ef4444; }
          .icon-login { background: rgba(229, 9, 20, 0.15); color: #ff4d58; }

          .admin-nav-link {
            background: linear-gradient(135deg, rgba(229, 9, 20, 0.12) 0%, rgba(229, 9, 20, 0.04) 100%);
            border: 1px solid rgba(229, 9, 20, 0.25);
            color: #ff6b6b;
          }
          .admin-nav-link:hover {
            background: linear-gradient(135deg, rgba(229, 9, 20, 0.25) 0%, rgba(229, 9, 20, 0.1) 100%);
            color: #ffffff;
          }

          .logout-nav-link {
            color: #fca5a5;
          }
          .logout-nav-link:hover {
            background: rgba(239, 68, 68, 0.15);
            color: #ef4444;
          }

          .search-dual-dropdown {
            position: fixed;
            top: calc(64px + env(safe-area-inset-top, 0px));
            left: calc(10px + env(safe-area-inset-left, 0px));
            right: calc(10px + env(safe-area-inset-right, 0px));
            width: auto;
            max-width: none;
            max-height: calc(85vh - 64px - env(safe-area-inset-top, 0px));
            max-height: calc(85dvh - 64px - env(safe-area-inset-top, 0px));
            border-radius: 14px;
          }

          .mobile-search-fullbar {
            height: 48px;
            padding: 0 2px;
            gap: 6px;
          }

          .user-menu {
            top: calc(56px + env(safe-area-inset-top, 0px));
            right: 10px;
            width: min(290px, calc(100vw - 20px));
            padding: 8px;
          }

          .nav-indicator {
            display: none;
          }
        }

        @media (max-width: 374px) {
          .navbar {
            height: calc(58px + env(safe-area-inset-top, 0px));
            padding-top: env(safe-area-inset-top, 0px);
          }
          .navbar-logo {
            width: auto;
            height: 36px;
            max-width: 135px;
          }
          .mobile-search-box {
            height: 34px;
            padding: 0.25rem 0.6rem;
          }
          .mobile-search-input {
            font-size: 16px !important;
          }
          .search-dual-dropdown {
            top: calc(58px + env(safe-area-inset-top, 0px));
            left: calc(6px + env(safe-area-inset-left, 0px));
            right: calc(6px + env(safe-area-inset-right, 0px));
          }
        }

        /* Mobile Landscape mode: compact navigation */
        @media (orientation: landscape) and (max-height: 500px) {
          .navbar {
            height: 50px;
          }
          .navbar-logo {
            max-height: 32px;
            height: 32px;
            width: auto;
            max-width: 120px;
          }
          .navbar-collapse {
            padding-top: 56px;
            width: 260px;
          }
          .search-dual-dropdown {
            top: 50px;
            max-height: calc(100vh - 54px);
            max-height: calc(100dvh - 54px);
          }
          .mobile-search-fullbar {
            height: 44px;
          }
        }

          .mobile-search-box {
            display: flex;
            align-items: center;
            background: rgba(255, 255, 255, 0.08);
            border: 1px solid rgba(255, 255, 255, 0.16);
            border-radius: 9999px;
            padding: 0.35rem 0.85rem;
            height: 38px;
            backdrop-filter: blur(16px);
            -webkit-backdrop-filter: blur(16px);
            transition: all 0.2s ease;
          }

          .mobile-search-box:focus-within {
            background: rgba(13, 17, 24, 0.98);
            border-color: rgba(229, 9, 20, 0.85);
            box-shadow: 0 0 14px rgba(229, 9, 20, 0.35);
          }

          .mobile-search-icon {
            color: #94a3b8;
            font-size: 13px;
            margin-right: 8px;
            flex-shrink: 0;
          }

          .mobile-search-box:focus-within .mobile-search-icon {
            color: #e50914;
          }

          .mobile-search-input {
            background: transparent;
            border: none;
            color: #ffffff;
            font-size: 16px;
            width: 100%;
            outline: none;
          }

          .mobile-search-input::placeholder {
            color: #94a3b8;
            font-size: 13px;
          }

          .mobile-search-back-btn {
            border: none;
            background: transparent;
            display: flex;
            align-items: center;
            justify-content: center;
            width: 36px;
            height: 36px;
            border-radius: 50%;
            color: #cbd5e1;
            transition: background 0.15s ease, color 0.15s ease;
          }

          .mobile-search-back-btn:hover {
            background: rgba(255, 255, 255, 0.1);
            color: #ffffff;
          }

          .mobile-search-clear-btn {
            background: transparent;
            border: none;
            color: #64748b;
            font-size: 15px;
            cursor: pointer;
            padding: 2px 4px;
            display: flex;
            align-items: center;
            margin-left: 6px;
            transition: color 0.2s ease;
          }

          .mobile-search-clear-btn:hover {
            color: #ffffff;
          }

          .mobile-search-trigger-btn {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 36px;
            height: 36px;
            border-radius: 50%;
            transition: background 0.2s ease;
          }

          .mobile-search-trigger-btn:hover {
            background: rgba(255, 255, 255, 0.1);
          }

        .menu-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0, 0, 0, 0.65);
          backdrop-filter: blur(4px);
          z-index: 1080;
        }

        .animate-fade-in {
          animation: navFadeIn 0.2s cubic-bezier(0.4, 0, 0.2, 1) forwards;
        }

        @keyframes navFadeIn {
          from {
            opacity: 0;
            transform: translateY(6px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </nav>
  );
};

export default Navbar;
