/**
 * @file useFavoritesStore.ts
 * @description Centralized Zustand store for user favorite movies.
 * Keeps favorite state reactive and synchronized across MovieCard, MovieHeroHeader, and Favorites page.
 */

import { create } from 'zustand';
import favoritesService, { type FavoriteMovie, type FavoriteMovieInput } from '@/API/services/favoritesService';
import { getStoredAccessToken } from '@/API/services/authService';

const LOCAL_FAVORITE_SLUGS_KEY = 'c_fav_slugs';
/** Minimum cooldown (ms) between consecutive identical favorite actions for the same slug. */
export const FAVORITE_TOGGLE_COOLDOWN_MS = 350;

let inFlightFetchPromise: Promise<FavoriteMovie[]> | null = null;

/**
 * Converts a `FavoriteMovieInput` payload into a normalized `FavoriteMovie` entry
 * so newly added favorites appear immediately in the Favorites page without reload.
 *
 * @param movie - Input movie metadata from card or detail view.
 * @returns Normalized `FavoriteMovie` item.
 */
export const toFavoriteMovieItem = (movie: FavoriteMovieInput): FavoriteMovie => {
  const slug = String(movie.slug || movie._id || movie.id || '');
  const id = String(movie._id || movie.id || slug);
  const title = String(movie.title || movie.name || 'Phim mới');
  const originName = String(movie.origin_name || movie.originName || '');
  const poster = String(
    movie.poster_url || movie.posterUrl || movie.thumb_url || movie.thumbUrl || movie.thumbnail || ''
  );
  const parsedYear = typeof movie.year === 'number' ? movie.year : Number(movie.year);
  const nowIso = new Date().toISOString();

  return {
    id,
    slug,
    title,
    original_title: originName || title,
    originName,
    thumbnail: poster,
    poster_url: poster,
    thumb_url: poster,
    year: Number.isFinite(parsedYear) && parsedYear > 0 ? parsedYear : 2026,
    quality: String(movie.quality || 'HD'),
    type: movie.type === 'series' ? 'series' : 'movie',
    rating: typeof movie.rating === 'number' ? movie.rating : 0,
    dateAdded: nowIso,
    addedAt: nowIso
  };
};

const readCachedSlugs = (): string[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_FAVORITE_SLUGS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const saveCachedSlugs = (slugs: string[]): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_FAVORITE_SLUGS_KEY, JSON.stringify(slugs));
  } catch {
    // Ignore storage quota errors
  }
};

export interface FavoritesState {
  favorites: FavoriteMovie[];
  favoriteSlugs: string[];
  loading: boolean;
  initialized: boolean;
  inFlightSlugs: Record<string, boolean>;
  lastToggleAt: Record<string, number>;
  fetchFavorites: (page?: number, limit?: number, forceRefresh?: boolean) => Promise<FavoriteMovie[]>;
  isFavorite: (slug: string) => boolean;
  isSlugBusy: (slug: string) => boolean;
  addFavorite: (movie: FavoriteMovieInput) => Promise<boolean>;
  removeFavorite: (slug: string) => Promise<boolean>;
  toggleFavorite: (movie: FavoriteMovieInput) => Promise<boolean>;
  syncWithEvent: (slug: string, isFav: boolean, movie?: FavoriteMovieInput) => void;
}

export const useFavoritesStore = create<FavoritesState>((set, get) => {
  // Listen to window event for cross-component sync
  if (typeof window !== 'undefined') {
    window.addEventListener('favorites_changed', ((e: CustomEvent<{ slug: string; isFavorite: boolean; movie?: FavoriteMovieInput }>) => {
      const { slug, isFavorite, movie } = e.detail || {};
      if (slug) {
        get().syncWithEvent(slug, isFavorite, movie);
      }
    }) as EventListener);
  }

  return {
    favorites: [],
    favoriteSlugs: readCachedSlugs(),
    loading: false,
    initialized: false,
    inFlightSlugs: {},
    lastToggleAt: {},

    isFavorite: (slug: string): boolean => {
      if (!slug) return false;
      return get().favoriteSlugs.includes(slug);
    },

    isSlugBusy: (slug: string): boolean => {
      if (!slug) return false;
      const state = get();
      if (state.inFlightSlugs[slug]) return true;
      const nextActionKey = state.favoriteSlugs.includes(slug) ? `remove:${slug}` : `add:${slug}`;
      const last = state.lastToggleAt[nextActionKey] ?? 0;
      return Date.now() - last < FAVORITE_TOGGLE_COOLDOWN_MS;
    },

    syncWithEvent: (slug: string, isFav: boolean, movie?: FavoriteMovieInput) => {
      const current = get().favoriteSlugs;
      let nextSlugs: string[];
      if (isFav) {
        nextSlugs = current.includes(slug) ? current : [...current, slug];
      } else {
        nextSlugs = current.filter((s) => s !== slug);
      }
      saveCachedSlugs(nextSlugs);
      set((state) => {
        if (!isFav) {
          return {
            favoriteSlugs: nextSlugs,
            favorites: state.favorites.filter((m) => m.slug !== slug && m.id !== slug)
          };
        }
        if (movie && !state.favorites.some((m) => m.slug === slug || m.id === slug)) {
          return {
            favoriteSlugs: nextSlugs,
            favorites: [toFavoriteMovieItem(movie), ...state.favorites]
          };
        }
        return { favoriteSlugs: nextSlugs };
      });
    },

    fetchFavorites: async (page = 1, limit = 50, forceRefresh = false): Promise<FavoriteMovie[]> => {
      const token = typeof window !== 'undefined' ? getStoredAccessToken() : null;
      if (!token) {
        set({ favorites: [], favoriteSlugs: [], loading: false, initialized: true });
        saveCachedSlugs([]);
        return [];
      }

      if (inFlightFetchPromise && !forceRefresh) {
        return inFlightFetchPromise;
      }

      set({ loading: true });
      const promise = (async (): Promise<FavoriteMovie[]> => {
        try {
          const list = await favoritesService.getFavorites(page, limit, forceRefresh);
          const currentState = get();
          // Preserve any optimistically added items that are still in-flight
          const inFlightItems = currentState.favorites.filter(
            (item) => item.slug && currentState.inFlightSlugs[item.slug] && !list.some((s) => s.slug === item.slug)
          );
          const mergedList = [...inFlightItems, ...list];
          const slugs = mergedList
            .map((m) => m.slug || '')
            .filter((s): s is string => Boolean(s));

          saveCachedSlugs(slugs);
          set({
            favorites: mergedList,
            favoriteSlugs: slugs,
            loading: false,
            initialized: true
          });
          return mergedList;
        } catch {
          set({ loading: false, initialized: true });
          return get().favorites;
        } finally {
          inFlightFetchPromise = null;
        }
      })();

      inFlightFetchPromise = promise;
      return promise;
    },

    addFavorite: async (movie: FavoriteMovieInput): Promise<boolean> => {
      const slug = movie.slug;
      if (!slug) return false;

      const state = get();
      const actionKey = `add:${slug}`;
      if (state.inFlightSlugs[slug]) return false;
      const last = state.lastToggleAt[actionKey] ?? 0;
      if (Date.now() - last < FAVORITE_TOGGLE_COOLDOWN_MS) return false;
      if (state.favoriteSlugs.includes(slug) && state.favorites.some((m) => m.slug === slug)) {
        return true;
      }

      const prevSlugs = state.favoriteSlugs;
      const prevFavorites = state.favorites;
      const nextSlugs = prevSlugs.includes(slug) ? prevSlugs : [...prevSlugs, slug];
      const nextItem = toFavoriteMovieItem(movie);
      const nextFavorites = prevFavorites.some((m) => m.slug === slug || m.id === nextItem.id)
        ? prevFavorites
        : [nextItem, ...prevFavorites];

      saveCachedSlugs(nextSlugs);
      set((s) => ({
        favoriteSlugs: nextSlugs,
        favorites: nextFavorites,
        inFlightSlugs: { ...s.inFlightSlugs, [slug]: true },
        lastToggleAt: { ...s.lastToggleAt, [actionKey]: Date.now() }
      }));

      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('favorites_changed', { detail: { slug, isFavorite: true, movie } })
        );
      }

      try {
        const res = await favoritesService.addToFavorites(movie);
        if (!res.success && !res.alreadyExists) {
          saveCachedSlugs(prevSlugs);
          set({ favoriteSlugs: prevSlugs, favorites: prevFavorites });
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('favorites_changed', { detail: { slug, isFavorite: false } })
            );
          }
          return false;
        }
        return true;
      } catch {
        saveCachedSlugs(prevSlugs);
        set({ favoriteSlugs: prevSlugs, favorites: prevFavorites });
        return false;
      } finally {
        set((s) => {
          const nextInFlight = { ...s.inFlightSlugs };
          delete nextInFlight[slug];
          return { inFlightSlugs: nextInFlight };
        });
      }
    },

    removeFavorite: async (slug: string): Promise<boolean> => {
      if (!slug) return false;

      const state = get();
      const actionKey = `remove:${slug}`;
      if (state.inFlightSlugs[slug]) return false;
      const last = state.lastToggleAt[actionKey] ?? 0;
      if (Date.now() - last < FAVORITE_TOGGLE_COOLDOWN_MS) return false;

      const prevSlugs = state.favoriteSlugs;
      const prevFavorites = state.favorites;
      const nextSlugs = prevSlugs.filter((s) => s !== slug);

      saveCachedSlugs(nextSlugs);
      set((s) => ({
        favoriteSlugs: nextSlugs,
        favorites: prevFavorites.filter((m) => m.slug !== slug && m.id !== slug),
        inFlightSlugs: { ...s.inFlightSlugs, [slug]: true },
        lastToggleAt: { ...s.lastToggleAt, [actionKey]: Date.now() }
      }));

      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('favorites_changed', { detail: { slug, isFavorite: false } })
        );
      }

      try {
        const res = await favoritesService.removeFromFavorites(slug, slug);
        if (!res.success) {
          saveCachedSlugs(prevSlugs);
          set({ favoriteSlugs: prevSlugs, favorites: prevFavorites });
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('favorites_changed', { detail: { slug, isFavorite: true } })
            );
          }
          return false;
        }
        return true;
      } catch {
        saveCachedSlugs(prevSlugs);
        set({ favoriteSlugs: prevSlugs, favorites: prevFavorites });
        return false;
      } finally {
        set((s) => {
          const nextInFlight = { ...s.inFlightSlugs };
          delete nextInFlight[slug];
          return { inFlightSlugs: nextInFlight };
        });
      }
    },

    toggleFavorite: async (movie: FavoriteMovieInput): Promise<boolean> => {
      const slug = movie.slug;
      if (!slug || get().isSlugBusy(slug)) return false;
      const isFav = get().isFavorite(slug);
      if (isFav) {
        return await get().removeFavorite(slug);
      }
      return await get().addFavorite(movie);
    }
  };
});

export default useFavoritesStore;

