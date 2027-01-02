/**
 * @file MovieFilter.tsx
 * @description Browse & Search filter bar ("Kho Phim Tuyển Chọn") with format
 * tabs, collapsible 5-column custom downward dropdowns (Genre, Country, Year,
 * Language, Sort including Điểm TMDB), and instant filter application.
 */
import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import {
  FaFilter,
  FaUndo,
  FaChevronUp,
  FaChevronDown,
  FaTag,
  FaGlobe,
  FaCalendarAlt,
  FaLanguage,
  FaSortAmountDown,
  FaCheck
} from 'react-icons/fa';
import styles from '@/styles/MovieFilter.module.css';
import { useClientYears } from '@/features/client/years/hooks/useClientYears';

export interface MovieFilterState {
  status: string;
  format: string;
  country: string;
  type: string;
  ageRating: string;
  categories: string[];
  version: string;
  year: string;
  sort: string;
}

export interface MovieFilterProps {
  value?: MovieFilterState;
  defaultValue?: Partial<MovieFilterState>;
  onChange?: (filters: MovieFilterState) => void;
  onSubmit?: (filters: MovieFilterState) => void;
  onClose?: () => void;
  onReset?: () => void;
  themeColor?: 'amber' | 'red';
  showTitleHeader?: boolean;
  titleText?: string;
  className?: string;
  defaultOpen?: boolean;
}

export const STATUS_LIST = ['Tất cả', 'Sắp chiếu', 'Đang chiếu', 'Trọn bộ'];
export const FORMAT_LIST = ['Tất cả', 'Chiếu Rạp'];

export const COUNTRY_LIST = [
  'Tất cả', 'Âu Mỹ', 'Ba Lan', 'Canada', 'Châu Á', 'Châu Âu', 'Colombia',
  'Đài Loan', 'Đức', 'Hàn Quốc', 'Hồng Kông', 'Indonesia', 'Ireland',
  'Malaysia', 'Nhật Bản', 'Philippines', 'Tây Ban Nha', 'Thái Lan',
  'Trung Quốc', 'Việt Nam'
];

export const TYPE_LIST = ['Tất cả', 'Phim lẻ', 'Phim bộ', 'TV Shows'];

export const AGE_RATING_LIST = [
  'Tất cả',
  'P (Mọi lứa tuổi)',
  'K (Dưới 13 tuổi)',
  'T13 (13 tuổi trở lên)',
  'T16 (16 tuổi trở lên)',
  'T18 (18 tuổi trở lên)'
];

export const CATEGORY_LIST = [
  'Tất cả', 'Âm Nhạc', 'Ẩm Thực', 'Anime', 'Báo Thù', 'Bí ẩn', 'Cảm Động',
  'Chiến Tranh', 'Chiếu Rạp', 'Chính kịch', 'Cổ Trang', 'Cung Đấu', 'Đô Thị',
  'Gia đình', 'Giả Tưởng', 'Giật gân', 'Hài Hước', 'Hành Động', 'Hình Sự',
  'Hoạt Hình', 'Học Đường', 'Hồi Hộp', 'Huyền Huyễn', 'Khoa Học', 'Kiếm Hiệp',
  'Kinh Dị', 'Kinh Điển', 'Kỳ Ảo', 'Lãng Mạn', 'Lịch Sử', 'Ngôn Tình',
  'Phiêu Lưu', 'Siêu Anh Hùng', 'Siêu Nhiên', 'Sitcom', 'Tài liệu', 'Tâm Lý',
  'Thần Thoại', 'Thanh Xuân', 'Thể Thao', 'Tiên Hiệp', 'Tình Cảm', 'Tội Phạm',
  'Trinh Thám', 'Viễn Tưởng', 'Võ Thuật', 'Xuyên Không', 'Y khoa'
];

export const VERSION_LIST = [
  'Tất cả',
  'Thuyết minh',
  'Phụ đề',
  'Lồng tiếng'
];

export const YEAR_LIST = [
  'Tất cả', '2026', '2025', '2024', '2023', '2022', '2021', '2020',
  '2019', '2018', '2017', '2016', '2015', '2014', '2013', '2012', '2011'
];

export const SORT_LIST = [
  'Mặc định',
  'Mới nhất',
  'Điểm TMDB',
  'Năm (mới - cũ)',
  'Năm (cũ - mới)',
  'Cũ nhất'
];

export const INITIAL_MOVIE_FILTER_STATE: MovieFilterState = {
  status: 'Tất cả',
  format: 'Tất cả',
  country: 'Tất cả',
  type: 'Tất cả',
  ageRating: 'Tất cả',
  categories: ['Tất cả'],
  version: 'Tất cả',
  year: 'Tất cả',
  sort: 'Mặc định'
};

type FormatTabId =
  | 'all'
  | 'single'
  | 'series'
  | 'anime'
  | 'cinema'
  | 'ongoing'
  | 'tvshows';

type DropdownKey = 'category' | 'country' | 'year' | 'language' | 'sort';

interface FormatTabItem {
  id: FormatTabId;
  label: string;
}

const FORMAT_TABS: FormatTabItem[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'single', label: 'Phim Lẻ' },
  { id: 'series', label: 'Phim Bộ' },
  { id: 'anime', label: 'Hoạt Hình' },
  { id: 'cinema', label: 'Phim Chiếu Rạp' },
  { id: 'ongoing', label: 'Phim đang chiếu' },
  { id: 'tvshows', label: 'TV Shows' }
];

function toDatabaseSlug(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

/**
 * Converts the filter state into the query parameters expected by the
 * backend movies endpoint.
 */
export function filterStateToQueryParams(filters: MovieFilterState): Record<string, string | boolean> {
  const params: Record<string, string | boolean> = {};

  if (filters.status && filters.status !== 'Tất cả') {
    if (filters.status === 'Sắp chiếu') params.status = 'trailer';
    else if (filters.status === 'Đang chiếu') params.status = 'ongoing';
    else if (filters.status === 'Trọn bộ') params.status = 'completed';
    else params.status = toDatabaseSlug(filters.status);
  }

  if (filters.format === 'Chiếu Rạp') {
    params.chieuRap = true;
  }

  if (filters.type && filters.type !== 'Tất cả') {
    if (filters.type === 'Phim lẻ') params.type = 'single';
    else if (filters.type === 'Phim bộ') params.type = 'series';
    else if (filters.type === 'TV Shows') params.type = 'tvshows';
    else params.type = toDatabaseSlug(filters.type);
  }

  if (filters.country && filters.country !== 'Tất cả') {
    params.countries = toDatabaseSlug(filters.country);
  }

  if (filters.categories && filters.categories.length > 0 && !filters.categories.includes('Tất cả')) {
    params.categories = filters.categories.map((c) => toDatabaseSlug(c)).join(',');
  }

  if (filters.version && filters.version !== 'Tất cả') {
    if (filters.version === 'Phụ đề') params.lang = 'Vietsub';
    else if (filters.version === 'Lồng tiếng') params.lang = 'Lồng Tiếng';
    else params.lang = 'Thuyết Minh';
  }

  if (filters.year && filters.year !== 'Tất cả') {
    params.year = filters.year;
  }

  if (filters.sort && filters.sort !== 'Mặc định') {
    if (filters.sort === 'Mới nhất') params.sort = 'newest';
    else if (filters.sort === 'Điểm TMDB') params.sort = 'rating';
    else if (filters.sort === 'Năm (mới - cũ)') params.sort = 'year_desc';
    else if (filters.sort === 'Năm (cũ - mới)') params.sort = 'year_asc';
    else if (filters.sort === 'Cũ nhất') params.sort = 'oldest';
  }

  return params;
}

interface CustomSelectFieldProps {
  id: string;
  label: string;
  icon: React.ReactNode;
  value: string;
  options: Array<{ value: string; label: string }>;
  isOpen: boolean;
  onToggle: () => void;
  onSelect: (val: string) => void;
}

const CustomSelectField: React.FC<CustomSelectFieldProps> = ({
  id,
  label,
  icon,
  value,
  options,
  isOpen,
  onToggle,
  onSelect
}) => {
  const activeOption = options.find((opt) => opt.value === value) || options[0];

  return (
    <div className={styles.filterField}>
      <label htmlFor={id} className={styles.fieldLabel}>
        <span className={styles.fieldIcon} aria-hidden="true">{icon}</span>
        <span>{label}</span>
      </label>
      <div className={styles.dropdownWrap}>
        <button
          id={id}
          type="button"
          className={`${styles.selectTrigger} ${isOpen ? styles.selectTriggerOpen : ''}`}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          onClick={onToggle}
        >
          <span className={styles.selectValueText}>{activeOption?.label ?? value}</span>
          {isOpen ? (
            <FaChevronUp aria-hidden="true" className={styles.selectCaret} />
          ) : (
            <FaChevronDown aria-hidden="true" className={styles.selectCaret} />
          )}
        </button>

        {isOpen && (
          <ul
            className={styles.dropdownMenu}
            role="listbox"
            aria-labelledby={id}
          >
            {options.map((opt) => {
              const selected = opt.value === value;
              return (
                <li key={opt.value} role="option" aria-selected={selected}>
                  <button
                    type="button"
                    className={`${styles.dropdownOption} ${selected ? styles.dropdownOptionActive : ''}`}
                    onClick={() => onSelect(opt.value)}
                  >
                    <span className={styles.dropdownOptionLabel}>{opt.label}</span>
                    {selected && <FaCheck className={styles.dropdownCheck} aria-hidden="true" />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};

const MovieFilter: React.FC<MovieFilterProps> = ({
  value,
  defaultValue,
  onChange,
  onSubmit,
  onReset,
  showTitleHeader = true,
  titleText = 'Kho Phim Tuyển Chọn',
  className = '',
  defaultOpen = true
}) => {
  const [internalState, setInternalState] = useState<MovieFilterState>({
    ...INITIAL_MOVIE_FILTER_STATE,
    ...defaultValue
  });
  const [isOpen, setIsOpen] = useState<boolean>(defaultOpen);
  const [openDropdown, setOpenDropdown] = useState<DropdownKey | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const { activeYears } = useClientYears();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent): void => {
      if (gridRef.current && !gridRef.current.contains(event.target as Node)) {
        setOpenDropdown(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const availableYears = useMemo(() => {
    if (activeYears && activeYears.length > 0) {
      const names = activeYears
        .filter((y) => y.isActive !== false)
        .map((y) => y.name);
      return ['Tất cả', ...names];
    }
    return YEAR_LIST;
  }, [activeYears]);

  const activeState = value || internalState;

  const activeTabId: FormatTabId = useMemo(() => {
    if (activeState.type === 'Phim lẻ') return 'single';
    if (activeState.type === 'Phim bộ') return 'series';
    if (activeState.type === 'TV Shows') return 'tvshows';
    if (activeState.categories?.includes('Hoạt Hình')) return 'anime';
    if (activeState.format === 'Chiếu Rạp') return 'cinema';
    if (activeState.status === 'Đang chiếu') return 'ongoing';
    return 'all';
  }, [activeState]);

  const commitFilters = useCallback(
    (nextState: MovieFilterState) => {
      if (!value) {
        setInternalState(nextState);
      }
      onChange?.(nextState);
      onSubmit?.(nextState);
    },
    [value, onChange, onSubmit]
  );

  const handleTabClick = useCallback(
    (tabId: FormatTabId) => {
      const next: MovieFilterState = {
        ...activeState,
        type: 'Tất cả',
        format: 'Tất cả',
        status: 'Tất cả',
        categories: activeState.categories.filter((c) => c !== 'Hoạt Hình')
      };
      if (next.categories.length === 0) next.categories = ['Tất cả'];

      if (tabId === 'single') next.type = 'Phim lẻ';
      else if (tabId === 'series') next.type = 'Phim bộ';
      else if (tabId === 'tvshows') next.type = 'TV Shows';
      else if (tabId === 'anime') next.categories = ['Hoạt Hình'];
      else if (tabId === 'cinema') next.format = 'Chiếu Rạp';
      else if (tabId === 'ongoing') next.status = 'Đang chiếu';

      commitFilters(next);
    },
    [activeState, commitFilters]
  );

  const handleReset = useCallback(() => {
    const resetState = { ...INITIAL_MOVIE_FILTER_STATE };
    setOpenDropdown(null);
    if (!value) {
      setInternalState(resetState);
    }
    onChange?.(resetState);
    onReset?.();
    onSubmit?.(resetState);
  }, [value, onChange, onReset, onSubmit]);

  const selectedCategory =
    activeState.categories?.length && !activeState.categories.includes('Tất cả')
      ? activeState.categories[0]
      : 'Tất cả';

  const categoryOptions = useMemo(
    () => [
      { value: 'Tất cả', label: 'Toàn bộ thể loại' },
      ...CATEGORY_LIST.filter((c) => c !== 'Tất cả').map((c) => ({ value: c, label: c }))
    ],
    []
  );

  const countryOptions = useMemo(
    () => [
      { value: 'Tất cả', label: 'Toàn bộ khu vực' },
      ...COUNTRY_LIST.filter((c) => c !== 'Tất cả').map((c) => ({ value: c, label: c }))
    ],
    []
  );

  const yearOptions = useMemo(
    () => [
      { value: 'Tất cả', label: 'Toàn bộ các năm' },
      ...availableYears.filter((y) => y !== 'Tất cả').map((y) => ({ value: y, label: y }))
    ],
    [availableYears]
  );

  const languageOptions = useMemo(
    () => [
      { value: 'Tất cả', label: 'Toàn bộ ngôn ngữ' },
      ...VERSION_LIST.filter((v) => v !== 'Tất cả').map((v) => ({ value: v, label: v }))
    ],
    []
  );

  const sortOptions = useMemo(
    () => SORT_LIST.map((s) => ({ value: s, label: s })),
    []
  );

  return (
    <section className={`${styles.browseFilterWrap} ${className}`} aria-label="Bộ lọc kho phim">
      {showTitleHeader && (
        <div className={styles.heroHeader}>
          <h2 className={styles.heroTitle}>{titleText}</h2>
          <p className={styles.heroSubtitle}>
            Khám phá kho phim trực tuyến phong phú đầy đủ thể loại, cập nhật nội dung chất lượng cao HD &amp; Vietsub mỗi ngày.
          </p>
        </div>
      )}

      {/* Format Tabs Row */}
      <div className={styles.tabsBar} role="tablist" aria-label="Danh mục phim">
        {FORMAT_TABS.map((tab) => {
          const isActive = activeTabId === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`${styles.tabBtn} ${isActive ? styles.tabBtnActive : ''}`}
              onClick={() => handleTabClick(tab.id)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Filter Toggle & Clear Row */}
      <div className={styles.toolbarRow}>
        <button
          type="button"
          className={`${styles.toggleBtn} ${isOpen ? styles.toggleBtnActive : ''}`}
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
        >
          <FaFilter aria-hidden="true" className={styles.toolbarIcon} />
          <span>{isOpen ? 'Thu gọn bộ lọc' : 'Mở rộng bộ lọc'}</span>
          {isOpen ? (
            <FaChevronUp aria-hidden="true" className={styles.chevronIcon} />
          ) : (
            <FaChevronDown aria-hidden="true" className={styles.chevronIcon} />
          )}
        </button>

        <button
          type="button"
          className={styles.clearBtn}
          onClick={handleReset}
        >
          <FaUndo aria-hidden="true" className={styles.toolbarIcon} />
          <span>Xóa bộ lọc</span>
        </button>
      </div>

      {/* 5-Column Custom Downward Dropdowns Row */}
      {isOpen && (
        <div className={styles.dropdownGrid} ref={gridRef}>
          <CustomSelectField
            id="filter-category"
            label="LOẠI HÌNH"
            icon={<FaTag />}
            value={selectedCategory}
            options={categoryOptions}
            isOpen={openDropdown === 'category'}
            onToggle={() => setOpenDropdown((prev) => (prev === 'category' ? null : 'category'))}
            onSelect={(val) => {
              setOpenDropdown(null);
              commitFilters({ ...activeState, categories: [val] });
            }}
          />

          <CustomSelectField
            id="filter-country"
            label="KHU VỰC"
            icon={<FaGlobe />}
            value={activeState.country || 'Tất cả'}
            options={countryOptions}
            isOpen={openDropdown === 'country'}
            onToggle={() => setOpenDropdown((prev) => (prev === 'country' ? null : 'country'))}
            onSelect={(val) => {
              setOpenDropdown(null);
              commitFilters({ ...activeState, country: val });
            }}
          />

          <CustomSelectField
            id="filter-year"
            label="NĂM PHÁT HÀNH"
            icon={<FaCalendarAlt />}
            value={activeState.year || 'Tất cả'}
            options={yearOptions}
            isOpen={openDropdown === 'year'}
            onToggle={() => setOpenDropdown((prev) => (prev === 'year' ? null : 'year'))}
            onSelect={(val) => {
              setOpenDropdown(null);
              commitFilters({ ...activeState, year: val });
            }}
          />

          <CustomSelectField
            id="filter-language"
            label="NGÔN NGỮ"
            icon={<FaLanguage />}
            value={activeState.version || 'Tất cả'}
            options={languageOptions}
            isOpen={openDropdown === 'language'}
            onToggle={() => setOpenDropdown((prev) => (prev === 'language' ? null : 'language'))}
            onSelect={(val) => {
              setOpenDropdown(null);
              commitFilters({ ...activeState, version: val });
            }}
          />

          <CustomSelectField
            id="filter-sort"
            label="SẮP XẾP"
            icon={<FaSortAmountDown />}
            value={activeState.sort || 'Mặc định'}
            options={sortOptions}
            isOpen={openDropdown === 'sort'}
            onToggle={() => setOpenDropdown((prev) => (prev === 'sort' ? null : 'sort'))}
            onSelect={(val) => {
              setOpenDropdown(null);
              commitFilters({ ...activeState, sort: val });
            }}
          />
        </div>
      )}
    </section>
  );
};

export default MovieFilter;
