/**
 * @file GenreEmptyState.tsx
 * @description Vivid minimal-text Glassmorphism empty state for categories with no movies.
 */

import React from 'react';
import Link from 'next/link';
import { useClientCategories } from '@/features/client/categories/hooks/useClientCategories';
import { FaFilm, FaRedo, FaCompass, FaHome } from 'react-icons/fa';
import styles from './GenreEmptyState.module.css';

export interface GenreEmptyStateProps {
  genreTitle: string;
  currentSlug: string;
  hasFilters: boolean;
  onResetFilters: () => void;
}

const GenreEmptyState: React.FC<GenreEmptyStateProps> = ({
  genreTitle,
  currentSlug,
  hasFilters,
  onResetFilters
}) => {
  const { categories: dynamicCategories } = useClientCategories();
  const matchedDynamic = dynamicCategories.find((c) => c.slug === currentSlug);
  const resolvedTitle = matchedDynamic?.name || genreTitle;

  return (
    <div className={styles.emptySection}>
      <div className={styles.glassStage}>
        <div className={styles.orbPrimary} aria-hidden="true" />
        <div className={styles.orbSecondary} aria-hidden="true" />

        <div className={styles.emptyContainer} role="region" aria-label="Không tìm thấy phim">
          <div className={styles.visualStage} aria-hidden="true">
            <div className={styles.glassRing} />
            <div className={styles.iconCircle}>
              <FaFilm size={26} />
            </div>
            <span className={styles.sparkleDotTop} />
            <span className={styles.sparkleDotBottom} />
          </div>

          <h3 className={styles.emptyTitle}>
            {hasFilters ? `Không tìm thấy phim ${resolvedTitle}` : `Chưa có phim ${resolvedTitle}`}
          </h3>

          <p className={styles.emptySubtitle}>
            {hasFilters
              ? 'Thử đặt lại bộ lọc để xem lại danh sách.'
              : 'Nội dung đang được cập nhật, mời bạn khám phá thêm phim khác.'}
          </p>

          <div className={styles.actionRow}>
            {hasFilters && (
              <button type="button" className={styles.primaryButton} onClick={onResetFilters}>
                <FaRedo size={12} aria-hidden="true" />
                <span>Đặt lại</span>
              </button>
            )}

            <Link
              href="/search"
              className={hasFilters ? styles.secondaryButton : styles.primaryButton}
            >
              <FaCompass size={14} aria-hidden="true" />
              <span>Khám phá phim</span>
            </Link>

            <Link href="/" className={styles.secondaryButton}>
              <FaHome size={14} aria-hidden="true" />
              <span>Trang chủ</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GenreEmptyState;
