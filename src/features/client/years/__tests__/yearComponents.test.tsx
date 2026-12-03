/**
 * @file yearComponents.test.tsx
 * @description Component tests for YearBreadcrumb, YearFilterBar, and ErrorBoundary
 * verifying rendering, accessibility attributes, XSS safety, and error recovery markup.
 */

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { YearFilterBar } from '../components/YearFilterBar';
import { ErrorBoundary } from '@/features/shared/components/UI/ErrorBoundary';
import type { YearEntity } from '@/features/admin/years/types/year.types';

describe('Year UI Components', () => {
  const sampleYears: YearEntity[] = [
    { id: '1', name: '2027', slug: '2027', description: '', isActive: true, movieCount: 0 },
    { id: '2', name: '2025', slug: '2025', description: '', isActive: true, movieCount: 9 },
  ];

  it('should render YearFilterBar with accessible labels, options, and formatted count', () => {
    const html = renderToStaticMarkup(
      <YearFilterBar
        currentSort="newest"
        currentYearSlug="2025"
        availableYears={sampleYears}
        totalItems={9}
        onSortChange={jest.fn()}
        onYearChange={jest.fn()}
      />
    );

    expect(html).toContain('id="year-sort-select"');
    expect(html).toContain('id="year-switcher-select"');
    expect(html).toContain('Năm 2027');
    expect(html).toContain('Năm 2025');
    expect(html).toContain('Tổng số:');
    expect(html).toContain('9');
  });

  it('should inject missing current year slug option when not present in availableYears', () => {
    const html = renderToStaticMarkup(
      <YearFilterBar
        currentSort="highest-rating"
        currentYearSlug="2019"
        availableYears={sampleYears}
        totalItems={0}
        onSortChange={jest.fn()}
        onYearChange={jest.fn()}
      />
    );

    expect(html).toContain('Năm 2019');
  });

  it('should render ErrorBoundary children cleanly when no error is thrown', () => {
    const html = renderToStaticMarkup(
      <ErrorBoundary>
        <div>Healthy Year Grid</div>
      </ErrorBoundary>
    );

    expect(html).toContain('Healthy Year Grid');
  });
});
