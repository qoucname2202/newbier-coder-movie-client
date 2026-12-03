/**
 * @file pages/client/years/[slug].tsx
 * @description Client Year Movies Listing Page matching Phim Bộ and Phim Lẻ layout.
 */

import React from 'react';
import { useRouter } from 'next/router';
import { YearMoviesView } from '@/features/client/years';

/**
 * Next.js page component rendering movies filtered by release year slug.
 */
export default function YearPage(): React.ReactElement {
  const router = useRouter();
  const rawSlug = router.query.slug;
  const slug = typeof rawSlug === 'string' ? rawSlug.trim() : '';

  return <YearMoviesView slug={slug} />;
}
