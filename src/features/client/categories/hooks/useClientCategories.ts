/**
 * @file useClientCategories.ts
 * @description Custom React hook for fetching and caching the categories list
 * (`GET /api/v1/categories?page=1&limit=20`) with loading, error, and retry support.
 */

import { useState, useEffect, useCallback } from 'react';
import {
  categoryClientService,
  type CategoryEntity,
  type ICategoryClientService
} from '../services/categoryClientService';
import { CLIENT_CATEGORY_CONSTANTS } from '@/constants/clientCategoryConstants';

export interface UseClientCategoriesOptions {
  page?: number;
  limit?: number;
  service?: ICategoryClientService;
}

export interface UseClientCategoriesReturn {
  categories: CategoryEntity[];
  loading: boolean;
  error: string | null;
  retry: () => void;
}

/**
 * Fetches categories from the backend for the navigation menu and category filters.
 *
 * @param options - Optional pagination and injected service instance.
 * @returns Categories list, loading state, error message, and retry handler.
 */
export function useClientCategories(
  options: UseClientCategoriesOptions = {}
): UseClientCategoriesReturn {
  const {
    page = CLIENT_CATEGORY_CONSTANTS.PAGINATION.DEFAULT_PAGE,
    limit = CLIENT_CATEGORY_CONSTANTS.PAGINATION.DEFAULT_LIMIT,
    service = categoryClientService
  } = options;

  const [categories, setCategories] = useState<CategoryEntity[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState<number>(0);

  const retry = useCallback((): void => {
    service.clearCache();
    setReloadTick((prev) => prev + 1);
  }, [service]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const load = async (): Promise<void> => {
      try {
        setLoading(true);
        setError(null);
        const list = await service.getCategories(page, limit, controller.signal);
        if (active) {
          setCategories(list);
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError' || !active) return;
        setError(
          err instanceof Error
            ? err.message
            : CLIENT_CATEGORY_CONSTANTS.ERROR_MESSAGES.FETCH_CATEGORIES_FAILED
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [page, limit, service, reloadTick]);

  return { categories, loading, error, retry };
}
