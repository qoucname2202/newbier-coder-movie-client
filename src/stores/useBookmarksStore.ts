/**
 * @file useBookmarksStore.ts
 * @description Reactive Zustand store synchronizing movie bookmarks with backend
 * endpoints (`/api/v1/movies/:slug/bookmark` and `/api/v1/me/bookmarks`).
 */

import { create } from 'zustand';
import bookmarkService, { type BookmarkMovie } from '@/API/services/bookmarkService';

interface BookmarksState {
  bookmarks: BookmarkMovie[];
  bookmarkedSlugs: string[];
  loading: boolean;
  initialized: boolean;
  busySlugs: Record<string, boolean>;
  fetchBookmarks: (page?: number, limit?: number) => Promise<BookmarkMovie[]>;
  toggleBookmark: (movie: Partial<BookmarkMovie> & { slug: string }) => Promise<boolean>;
  removeBookmark: (slug: string) => Promise<boolean>;
  isBookmarked: (slug?: string) => boolean;
  isSlugBusy: (slug?: string) => boolean;
  reset: () => void;
}

export const useBookmarksStore = create<BookmarksState>((set, get) => ({
  bookmarks: [],
  bookmarkedSlugs: [],
  loading: false,
  initialized: false,
  busySlugs: {},

  fetchBookmarks: async (page = 1, limit = 20) => {
    set({ loading: true });
    try {
      const res = await bookmarkService.getBookmarks(page, limit);
      const slugs = res.data.map((m) => m.slug).filter(Boolean);
      set({
        bookmarks: res.data,
        bookmarkedSlugs: slugs,
        loading: false,
        initialized: true
      });
      return res.data;
    } catch {
      set({ loading: false, initialized: true });
      return [];
    }
  },

  toggleBookmark: async (movie) => {
    const slug = String(movie.slug || '').trim();
    if (!slug) return false;
    if (get().busySlugs[slug]) return get().isBookmarked(slug);

    const currentlyBookmarked = get().isBookmarked(slug);
    set((state) => ({
      busySlugs: { ...state.busySlugs, [slug]: true }
    }));

    try {
      if (currentlyBookmarked) {
        await bookmarkService.removeBookmark(slug);
        set((state) => ({
          bookmarks: state.bookmarks.filter((m) => m.slug !== slug),
          bookmarkedSlugs: state.bookmarkedSlugs.filter((s) => s !== slug)
        }));
        return false;
      } else {
        await bookmarkService.addBookmark(slug);
        const entry: BookmarkMovie = {
          id: String(movie.id || slug),
          slug,
          name: String(movie.name || 'Phim đã đánh dấu'),
          originName: movie.originName,
          posterUrl: movie.posterUrl,
          thumbUrl: movie.thumbUrl,
          quality: movie.quality,
          year: movie.year
        };
        set((state) => ({
          bookmarks: [entry, ...state.bookmarks.filter((m) => m.slug !== slug)],
          bookmarkedSlugs: state.bookmarkedSlugs.includes(slug)
            ? state.bookmarkedSlugs
            : [slug, ...state.bookmarkedSlugs]
        }));
        return true;
      }
    } finally {
      set((state) => {
        const nextBusy = { ...state.busySlugs };
        delete nextBusy[slug];
        return { busySlugs: nextBusy };
      });
    }
  },

  removeBookmark: async (slug) => {
    if (!slug) return false;
    set((state) => ({
      busySlugs: { ...state.busySlugs, [slug]: true }
    }));
    try {
      await bookmarkService.removeBookmark(slug);
      set((state) => ({
        bookmarks: state.bookmarks.filter((m) => m.slug !== slug),
        bookmarkedSlugs: state.bookmarkedSlugs.filter((s) => s !== slug)
      }));
      return true;
    } catch {
      return false;
    } finally {
      set((state) => {
        const nextBusy = { ...state.busySlugs };
        delete nextBusy[slug];
        return { busySlugs: nextBusy };
      });
    }
  },

  isBookmarked: (slug) => Boolean(slug && get().bookmarkedSlugs.includes(slug)),
  isSlugBusy: (slug) => Boolean(slug && get().busySlugs[slug]),
  reset: () => set({ bookmarks: [], bookmarkedSlugs: [], loading: false, initialized: false, busySlugs: {} })
}));

export default useBookmarksStore;
