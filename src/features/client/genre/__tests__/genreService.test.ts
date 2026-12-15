/**
 * @file genreService.test.ts
 * @description Unit tests for GenreService sort parameter mapping and DI category service integration.
 */

import { GenreService, mapGenreSortToCategoryParams } from '../services/genreService';
import type { ICategoryClientService } from '@/features/client/categories/services/categoryClientService';

describe('GenreService & Sort Mapping', () => {
  it('maps UI sort options to backend category API sort/order parameters', () => {
    expect(mapGenreSortToCategoryParams('newest')).toEqual({});
    expect(mapGenreSortToCategoryParams('year-desc')).toEqual({ sort: 'year', order: 'desc' });
    expect(mapGenreSortToCategoryParams('a-z')).toEqual({ sort: 'name' });
    expect(mapGenreSortToCategoryParams('z-a')).toEqual({ sort: 'name', order: 'desc' });
    expect(mapGenreSortToCategoryParams('highest-rating')).toEqual({ sort: 'rating', order: 'desc' });
  });

  it('forwards mapped sort/order params to injected ICategoryClientService', async () => {
    const getCategoryMovies = jest.fn().mockResolvedValue({
      items: [
        {
          id: '6af5e9f0e7e4c76d79e9369e',
          slug: 'mahou-shoujo-ikusei-keikaku-restart',
          name: 'Mahou Shoujo Ikusei Keikaku: Restart',
          originName: 'Magical Girl Raising Project: Restart',
          type: 'series',
          posterUrl: 'https://img.nguonc.com/images/poster.png',
          quality: 'HD',
          lang: 'Vietsub',
          time: '24 phút/tập',
          episodeCurrent: 'Tập 6',
          year: 2026,
          trailerUrl: 'https://www.youtube.com/watch?v=iM1tMzcY1qE'
        }
      ],
      total: 28,
      page: 1,
      limit: 20,
      totalPages: 2,
      hasNext: true,
      hasPrevious: false
    });

    const mockCategoryService: ICategoryClientService = {
      getCategories: jest.fn(),
      getCategoryMovies,
      clearCache: jest.fn()
    };

    const service = new GenreService(mockCategoryService);
    const res = await service.fetchGenreMovies({
      slug: 'hoat-hinh',
      page: 1,
      limit: 20,
      sort: 'z-a'
    });

    expect(getCategoryMovies).toHaveBeenCalledWith(
      'hoat-hinh',
      1,
      20,
      undefined,
      { sort: 'name', order: 'desc' }
    );
    expect(res.items).toHaveLength(1);
    expect(res.total).toBe(28);
    expect(res.hasMore).toBe(true);
  });
});
