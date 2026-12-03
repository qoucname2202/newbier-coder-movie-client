/**
 * @file useClientYears.ts
 * @description Custom hook for loading, caching, and refreshing active release years
 * for navigation menus and year filter selectors.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import type { YearEntity } from '@/features/admin/years/types/year.types';
import { CLIENT_YEAR_CONSTANTS } from '@/constants/clientYearConstants';
import { yearClientService as defaultClientService } from '../services/yearClientService';
import type { IYearClientService } from '../types/year.types';
import { isAbortError } from '../utils/yearHelpers';

export interface UseClientYearsOptions {
  service?: IYearClientService;
}

export interface UseClientYearsReturn {
  activeYears: YearEntity[];
  isLoading: boolean;
  error: string | null;
  refresh: (forceRefresh?: boolean) => Promise<void>;
}

/**
 * Fetches and manages active release years with Dependency Injection and AbortController support.
 *
 * @param options - Optional injected `IYearClientService`.
 * @returns Active years list, loading state, friendly error message, and refresh trigger.
 */
export function useClientYears({
  service = defaultClientService,
}: UseClientYearsOptions = {}): UseClientYearsReturn {
  const [activeYears, setActiveYears] = useState<YearEntity[]>(() => {
    return service.getCachedActiveYears ? service.getCachedActiveYears() : [];
  });
  const [isLoading, setIsLoading] = useState<boolean>(() => {
    const cached = service.getCachedActiveYears ? service.getCachedActiveYears() : [];
    return cached.length === 0;
  });
  const [error, setError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const loadYears = useCallback(
    async (forceRefresh = false, externalSignal?: AbortSignal): Promise<void> => {
      if (!externalSignal) {
        abortControllerRef.current?.abort();
        abortControllerRef.current = new AbortController();
      }
      const signal = externalSignal ?? abortControllerRef.current?.signal;

      try {
        setIsLoading(true);
        setError(null);
        const years = await service.getActiveYears(signal, { forceRefresh });
        if (signal?.aborted) return;
        const filtered = years.filter((item) => item.isActive !== false);
        setActiveYears(filtered);
      } catch (err: unknown) {
        if (signal?.aborted || isAbortError(err)) return;
        const message =
          err instanceof Error ? err.message : CLIENT_YEAR_CONSTANTS.MESSAGES.FETCH_YEARS_ERROR;
        setError(message);
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [service]
  );

  useEffect(() => {
    const controller = new AbortController();
    const timerId = window.setTimeout(() => {
      void loadYears(false, controller.signal);
    }, 0);

    return () => {
      window.clearTimeout(timerId);
      controller.abort();
      abortControllerRef.current?.abort();
    };
  }, [loadYears]);

  const refresh = useCallback(
    async (forceRefresh = true): Promise<void> => {
      await loadYears(forceRefresh);
    },
    [loadYears]
  );

  return {
    activeYears,
    isLoading,
    error,
    refresh,
  };
}
