/**
 * @file EmptyMoviesState.tsx
 * @description Centered cinema empty-state card displayed when no movies match
 * the active search query or filter criteria.
 */
import React from 'react';
import Link from 'next/link';
import { FaFilm, FaRedoAlt, FaHome } from 'react-icons/fa';
import styles from './EmptyMoviesState.module.css';

export interface EmptyMoviesStateProps {
  title?: string;
  description?: string;
  onResetFilters?: () => void;
  showHomeLink?: boolean;
}

const EmptyMoviesState: React.FC<EmptyMoviesStateProps> = ({
  title = 'Không tìm thấy phim',
  description = 'Vui lòng thử chọn tiêu chí khác hoặc đặt lại bộ lọc để xem toàn bộ danh sách phim.',
  onResetFilters,
  showHomeLink = true
}) => {
  return (
    <div className={styles.emptyWrapper} role="status" aria-live="polite">
      <div className={styles.emptyCard}>
        <div className={styles.iconRing} aria-hidden="true">
          <FaFilm />
        </div>
        <h2 className={styles.title}>{title}</h2>
        <p className={styles.description}>{description}</p>
        <div className={styles.actions}>
          {onResetFilters && (
            <button type="button" className={styles.primaryBtn} onClick={onResetFilters}>
              <FaRedoAlt aria-hidden="true" />
              <span>Đặt lại bộ lọc</span>
            </button>
          )}
          {showHomeLink && (
            <Link href="/" className={onResetFilters ? styles.secondaryBtn : styles.primaryBtn}>
              <FaHome aria-hidden="true" />
              <span>Về trang chủ</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};

export default EmptyMoviesState;
