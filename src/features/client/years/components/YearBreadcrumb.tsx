/**
 * @file YearBreadcrumb.tsx
 * @description Accessible Breadcrumb navigation with XSS-safe Schema.org JSON-LD for release years.
 */

import React from 'react';
import Link from 'next/link';
import Head from 'next/head';
import { FaHome, FaChevronRight } from 'react-icons/fa';
import { CLIENT_ENV } from '@/config/env';
import { CLIENT_YEAR_CONSTANTS } from '@/constants/clientYearConstants';
import styles from '@/styles/FormatPage.module.css';

export interface YearBreadcrumbProps {
  yearLabel: string;
  yearSlug: string;
}

/**
 * Renders accessible breadcrumb navigation and structured BreadcrumbList JSON-LD for year pages.
 *
 * @param props - Display year label and URL slug.
 */
export const YearBreadcrumb: React.FC<YearBreadcrumbProps> = ({ yearLabel, yearSlug }) => {
  const origin =
    CLIENT_ENV.NEXT_PUBLIC_SITE_URL || CLIENT_YEAR_CONSTANTS.UI.CANONICAL_FALLBACK_ORIGIN;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Trang chủ',
        item: origin,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: `Phim năm ${yearLabel}`,
        item: `${origin}${CLIENT_YEAR_CONSTANTS.ROUTES.YEAR_BASE_PATH}/${encodeURIComponent(yearSlug)}${CLIENT_YEAR_CONSTANTS.ROUTES.YEAR_MOVIES_SUFFIX}`,
      },
    ],
  };

  const safeJsonLd = JSON.stringify(jsonLd).replace(/</g, '\\u003c');

  return (
    <>
      <Head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd }}
        />
      </Head>

      <nav aria-label="Đường dẫn trang" className={styles.breadcrumbNav}>
        <Link href="/" className={styles.breadcrumbItem} title="Về trang chủ">
          <FaHome aria-hidden="true" />
          <span>Trang chủ</span>
        </Link>
        <FaChevronRight className={styles.breadcrumbSeparator} aria-hidden="true" />
        <span className={styles.breadcrumbItem}>Năm phát hành</span>
        <FaChevronRight className={styles.breadcrumbSeparator} aria-hidden="true" />
        <span className={styles.breadcrumbActive} aria-current="page">
          Năm {yearLabel}
        </span>
      </nav>
    </>
  );
};
