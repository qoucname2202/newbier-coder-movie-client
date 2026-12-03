/**
 * @file YearFilterBar.tsx
 * @description Accessible responsive toolbar for sorting movies and switching release years.
 * Matches the layout and visual ergonomics of `FormatFilterBar` (Phim Bộ / Phim Lẻ).
 */

import React from 'react';
import { FaSortAmountDown, FaCalendarAlt } from 'react-icons/fa';
import { CLIENT_YEAR_CONSTANTS } from '@/constants/clientYearConstants';
import type { YearEntity, YearSortOption } from '../types/year.types';
import { yearSortOptionSchema } from '../schemas/year.schema';
import styles from '@/styles/FormatPage.module.css';

export interface YearFilterBarProps {
  currentSort: YearSortOption;
  currentYearSlug: string;
  availableYears: YearEntity[];
  totalItems: number;
  onSortChange: (sort: YearSortOption) => void;
  onYearChange: (yearSlug: string) => void;
}

/**
 * Renders sort and year-switcher dropdowns alongside the total movie counter.
 *
 * @param props - Active sort, active year slug, year options, total items, and change callbacks.
 */
export const YearFilterBar: React.FC<YearFilterBarProps> = ({
  currentSort,
  currentYearSlug,
  availableYears,
  totalItems,
  onSortChange,
  onYearChange,
}) => {
  const hasCurrentInList = availableYears.some((y) => y.slug === currentYearSlug);

  const handleSortChange = (event: React.ChangeEvent<HTMLSelectElement>): void => {
    const parsed = yearSortOptionSchema.safeParse(event.target.value);
    if (parsed.success) {
      onSortChange(parsed.data);
    }
  };

  return (
    <div className={styles.filterBar}>
      <div className={styles.filterControls}>
        {/* Sort Select */}
        <div className={styles.filterGroup}>
          <label htmlFor="year-sort-select" className={styles.filterLabel}>
            <FaSortAmountDown aria-hidden="true" style={{ marginRight: '4px' }} />
            Sắp xếp:
          </label>
          <select
            id="year-sort-select"
            className={styles.selectInput}
            value={currentSort}
            onChange={handleSortChange}
            aria-label="Sắp xếp danh sách phim"
          >
            {CLIENT_YEAR_CONSTANTS.SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        {/* Year Switcher Select */}
        <div className={styles.filterGroup}>
          <label htmlFor="year-switcher-select" className={styles.filterLabel}>
            <FaCalendarAlt aria-hidden="true" style={{ marginRight: '4px' }} />
            Năm:
          </label>
          <select
            id="year-switcher-select"
            className={styles.selectInput}
            value={currentYearSlug}
            onChange={(e) => onYearChange(e.target.value)}
            aria-label="Chọn năm phát hành"
          >
            {!hasCurrentInList && currentYearSlug && (
              <option value={currentYearSlug}>Năm {currentYearSlug}</option>
            )}
            {availableYears.map((y) => (
              <option key={y.id || y.slug} value={y.slug}>
                Năm {y.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className={styles.movieCountText}>
        Tổng số:{' '}
        <strong style={{ color: '#ffffff' }}>
          {totalItems.toLocaleString('vi-VN')}
        </strong>{' '}
        phim
      </div>
    </div>
  );
};
