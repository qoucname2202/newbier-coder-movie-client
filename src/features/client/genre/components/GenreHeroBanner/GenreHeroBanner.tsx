/**
 * @file GenreHeroBanner.tsx
 * @description Compact, glassmorphic genre header displaying breadcrumb, genre title,
 * 1-line description, live movie count, and interactive category switcher with loading feedback.
 */

import React from 'react';
import Link from 'next/link';
import { GenreThemeConfig } from '../../types/genre.types';
import { TAXONOMY_CATEGORIES } from '@/config/taxonomyConfig';
import { useClientCategories } from '@/features/client/categories/hooks/useClientCategories';
import { FaHome, FaFilm, FaStar, FaSpinner } from 'react-icons/fa';
import styles from './GenreHeroBanner.module.css';

export interface GenreHeroBannerProps {
  themeConfig: GenreThemeConfig;
  totalMovies: number;
  currentSlug: string;
  isLoading?: boolean;
}

const GenreHeroBanner: React.FC<GenreHeroBannerProps> = ({
  themeConfig,
  totalMovies,
  currentSlug,
  isLoading = false
}) => {
  const { categories: dynamicCategories } = useClientCategories();

  const categoryList =
    dynamicCategories.length > 0
      ? dynamicCategories.map((c) => ({ slug: c.slug, nameVi: c.name }))
      : Object.values(TAXONOMY_CATEGORIES).map((c) => ({ slug: c.slug, nameVi: c.nameVi }));

  const matchedDynamic = dynamicCategories.find((c) => c.slug === currentSlug);
  const displayTitle = matchedDynamic?.name || themeConfig.title;

  return (
    <section
      className={styles.heroWrapper}
      style={{
        ['--genre-accent-color' as string]: themeConfig.accentColor,
        ['--genre-accent-glow' as string]: themeConfig.glowColor
      }}
      aria-label={`Chủ đề phim ${displayTitle}`}
    >
      <div className={styles.ambientGlow} aria-hidden="true" />

      <div className={styles.container}>
        {/* Breadcrumb */}
        <nav className={styles.breadcrumbNav} aria-label="Đường dẫn trang">
          <Link href="/" className={styles.breadcrumbLink}>
            <FaHome className={styles.homeIcon} />
            <span>Trang Chủ</span>
          </Link>
          <span className={styles.breadcrumbSeparator}>/</span>
          <span className={styles.breadcrumbMuted}>Chủ Đề</span>
          <span className={styles.breadcrumbSeparator}>/</span>
          <span className={styles.breadcrumbActive} aria-current="page">
            {displayTitle}
          </span>
        </nav>

        {/* Genre Info Header Row */}
        <div className={styles.infoRow}>
          <div className={styles.titleBlock}>
            <div className={styles.titleLine}>
              <h1 className={styles.genreTitle}>{displayTitle}</h1>
              {isLoading && (
                <span className={styles.loadingChip} aria-live="polite">
                  <FaSpinner className={styles.spinnerIcon} size={11} />
                  <span>Đang tải...</span>
                </span>
              )}
            </div>
            <p className={styles.genreTagline}>{themeConfig.tagline}</p>
          </div>

          <div className={styles.metaGlassBar}>
            <span className={styles.metaItem}>
              <FaFilm size={12} className={styles.metaIcon} aria-hidden="true" />
              <strong>{isLoading ? '...' : totalMovies}</strong> tác phẩm
            </span>
            <span className={styles.metaDivider} aria-hidden="true">•</span>
            <span className={styles.metaItem}>
              <FaStar size={12} style={{ color: '#fbbf24' }} aria-hidden="true" />
              HD / 4K
            </span>
            <span className={styles.metaDivider} aria-hidden="true">•</span>
            <span className={styles.metaItem}>Vietsub & T.Minh</span>
          </div>
        </div>

        {/* Horizontal Category Switcher */}
        <div className={styles.pillsContainer} role="tablist" aria-label="Chuyển đổi chủ đề phim nhanh">
          {categoryList.map((cat) => {
            const isActive = cat.slug === currentSlug;
            return (
              <Link
                key={cat.slug}
                href={`/genre/${cat.slug}`}
                className={`${styles.genrePill} ${isActive ? styles.genrePillActive : ''}`}
                role="tab"
                aria-selected={isActive}
              >
                {cat.nameVi}
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default GenreHeroBanner;
