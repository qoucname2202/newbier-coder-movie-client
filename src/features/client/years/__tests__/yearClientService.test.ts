/**
 * @file yearClientService.test.ts
 * @description Unit tests for Year Zod validation schemas, pure mappers, and DI YearClientService.
 */

import {
  yearsListApiResponseSchema,
  yearMoviesApiResponseSchema,
  yearMoviesQueryParamsSchema,
} from '../schemas/year.schema';
import {
  mapYearDtoToEntity,
  mapYearMovieDtoToItem,
  sortActiveYearsDesc,
  sortYearMovies,
  mapYearHttpStatusToAppError,
} from '../utils/yearHelpers';
import { createYearClientService } from '../services/yearClientService';
import type { AppLogger } from '@/utils/logger';

const createSilentLogger = (): AppLogger => ({
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
});

describe('Client Year Schemas, Helpers & Service', () => {
  describe('Zod validation schemas', () => {
    it('should validate GET /api/v1/years payload contract', () => {
      const sampleResponse = {
        requestTrace: '076fcfe4-363e-4d7a-b950-cc0112bf950f',
        responseDateTime: '2026-12-03T22:28:09+07:00',
        responseStatus: { responseCode: '000000', responseMessage: 'Success' },
        responseData: {
          data: [
            {
              id: '6ade258add7916cc4cfda625',
              name: '2027',
              slug: '2027',
              description: 'Phim chiếu rạp năm 2027',
              isActive: true,
              movieCount: 0,
              createdAt: '2026-10-25T15:51:38.217Z',
              updatedAt: '2026-10-29T15:43:14.195Z',
            },
            {
              id: '6ac7aadfc86a787a7d32d647',
              name: '2025',
              slug: '2025',
              description: '',
              isActive: true,
              movieCount: 9,
            },
          ],
          total: 28,
          page: 1,
          limit: 20,
          totalPages: 2,
          hasNext: true,
          hasPrevious: false,
        },
      };

      const parsed = yearsListApiResponseSchema.parse(sampleResponse);
      expect(parsed.responseData.data).toHaveLength(2);
      expect(parsed.responseData.total).toBe(28);
      expect(parsed.responseData.hasNext).toBe(true);
    });

    it('should validate GET /api/v1/years/:year/movies payload with string year and trailer object', () => {
      const sampleMoviesResponse = {
        requestTrace: 'f70a46ae-a7ca-4d08-bec8-c3e54775156f',
        responseDateTime: '2026-12-03T22:31:52+07:00',
        responseStatus: { responseCode: '000000', responseMessage: 'Success' },
        responseData: {
          data: [
            {
              id: '6af3072ce7e4c76d79e92fb5',
              slug: 'quyen-luc-quyen-iii-nuoi-day-kanan-phan-4',
              name: 'Quyền Lực - Quyển III: Nuôi Dạy Kanan (Phần 4)',
              originName: 'Power Book III: Raising Kanan (Season 4)',
              type: 'series',
              status: 'completed',
              posterUrl: 'https://img.nguonc.com/images/poster.png',
              thumbUrl: 'https://img.nguonc.com/images/thumb.png',
              backdropUrl: '',
              quality: 'HD',
              lang: 'Vietsub',
              time: '56 phút/tập',
              episodeCurrent: 'Hoàn tất (10/10)',
              episodeTotal: '10',
              view: 0,
              isCinemaMovie: false,
              isCopyright: false,
              isPublished: true,
              releaseDate: '2025-01-01T00:00:00.000Z',
              year: '2025',
              category: [],
              country: [],
              actor: [],
              director: [],
              trailer: {
                name: 'Official Trailer',
                key: '0x7EWXB0u9M',
                site: 'YouTube',
                type: 'Trailer',
                official: true,
                publishedAt: '2025-02-11T18:02:16.000Z',
                url: 'https://www.youtube.com/watch?v=0x7EWXB0u9M',
                viewCount: 0,
              },
            },
          ],
          total: 9,
          page: 1,
          limit: 20,
          totalPages: 1,
          hasNext: false,
          hasPrevious: false,
        },
      };

      const parsed = yearMoviesApiResponseSchema.parse(sampleMoviesResponse);
      expect(parsed.responseData.data[0].year).toBe('2025');
      expect(parsed.responseData.data[0].trailer?.key).toBe('0x7EWXB0u9M');
    });

    it('should reject invalid year slug containing unsafe characters', () => {
      expect(() =>
        yearMoviesQueryParamsSchema.parse({ slug: '../admin/secret' })
      ).toThrow();
      expect(() => yearMoviesQueryParamsSchema.parse({ slug: '' })).toThrow();
    });
  });

  describe('Mapper & sorting utilities', () => {
    it('should filter inactive years and sort descending numerically', () => {
      const mapped = [
        mapYearDtoToEntity({ id: '1', name: '2020', slug: '2020', description: '', isActive: true, movieCount: 2 }),
        mapYearDtoToEntity({ id: '2', name: '2027', slug: '2027', description: '', isActive: true, movieCount: 0 }),
        mapYearDtoToEntity({ id: '3', name: '2024', slug: '2024', description: '', isActive: false, movieCount: 4 }),
      ];

      const sorted = sortActiveYearsDesc(mapped);
      expect(sorted.map((y) => y.name)).toEqual(['2027', '2020']);
    });

    it('should map movie DTO time, string year, and trailer url properly', () => {
      const dto = yearMoviesApiResponseSchema.parse({
        responseData: {
          data: [
            {
              id: 'm1',
              slug: 'test-movie',
              name: 'Test Movie',
              time: '56 phút/tập',
              year: '2025',
              trailer: { key: 'abc123', url: 'https://www.youtube.com/watch?v=abc123' },
            },
          ],
          total: 1,
          page: 1,
          limit: 20,
          totalPages: 1,
        },
      }).responseData.data[0];

      const item = mapYearMovieDtoToItem(dto);
      expect(item.year).toBe(2025);
      expect(item.duration).toBe('56 phút/tập');
      expect(item.trailerUrl).toBe('https://www.youtube.com/watch?v=abc123');
    });

    it('should sort movies alphabetically when a-z is selected', () => {
      const sorted = sortYearMovies(
        [
          { id: '1', slug: 'b', name: 'Beta', originName: '', posterUrl: '', thumbUrl: '', quality: 'HD', lang: 'Vietsub' },
          { id: '2', slug: 'a', name: 'Alpha', originName: '', posterUrl: '', thumbUrl: '', quality: 'HD', lang: 'Vietsub' },
        ],
        'a-z'
      );
      expect(sorted.map((m) => m.name)).toEqual(['Alpha', 'Beta']);
    });

    it('should map HTTP error codes into user-friendly AppError instances', () => {
      expect(mapYearHttpStatusToAppError(400).statusCode).toBe(400);
      expect(mapYearHttpStatusToAppError(401).code).toBe('UNAUTHORIZED');
      expect(mapYearHttpStatusToAppError(403).code).toBe('FORBIDDEN');
      expect(mapYearHttpStatusToAppError(422).code).toBe('UNPROCESSABLE_ENTITY');
      expect(mapYearHttpStatusToAppError(500).code).toBe('SERVER_ERROR');
    });
  });

  describe('YearClientService with Dependency Injection', () => {
    it('should fetch paginated active years across pages, filter inactive, and cache', async () => {
      const fetcher = jest
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({
            responseStatus: { responseCode: '000000', responseMessage: 'Success' },
            responseData: {
              data: [
                { id: '1', name: '2025', slug: '2025', isActive: true, movieCount: 9 },
                { id: '2', name: '2026', slug: '2026', isActive: false, movieCount: 1 },
              ],
              total: 2,
              page: 1,
              limit: 20,
              totalPages: 2,
              hasNext: true,
              hasPrevious: false,
            },
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({
            responseStatus: { responseCode: '000000', responseMessage: 'Success' },
            responseData: {
              data: [{ id: '3', name: '2027', slug: '2027', isActive: true, movieCount: 0 }],
              total: 2,
              page: 2,
              limit: 20,
              totalPages: 2,
              hasNext: false,
              hasPrevious: true,
            },
          }),
        });

      const service = createYearClientService({
        fetcher: fetcher as unknown as typeof fetch,
        getBaseUrl: () => 'https://core-movie-service.onrender.com/api/v1',
        ensureReady: async () => undefined,
        getToken: () => 'mock-jwt-token',
        hasActiveSession: () => false,
        logger: createSilentLogger(),
        getStorage: () => null,
      });

      const first = await service.getActiveYears();
      const second = await service.getActiveYears();

      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(fetcher.mock.calls[0][0]).toBe(
        'https://core-movie-service.onrender.com/api/v1/years?page=1&limit=20&sort=name'
      );
      expect(first.map((y) => y.name)).toEqual(['2027', '2025']);
      expect(second).toBe(first);
    });

    it('should fetch movies by year and handle 401 refresh retry once', async () => {
      const fetcher = jest
        .fn()
        .mockResolvedValueOnce({ ok: false, status: 401 })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({
            responseStatus: { responseCode: '000000', responseMessage: 'Success' },
            responseData: {
              data: [
                {
                  id: 'm1',
                  slug: 'movie-2025',
                  name: 'Movie 2025',
                  year: '2025',
                  quality: 'HD',
                  lang: 'Vietsub',
                  episodeCurrent: 'Hoàn tất (10/10)',
                },
              ],
              total: 1,
              page: 1,
              limit: 20,
              totalPages: 1,
              hasNext: false,
              hasPrevious: false,
            },
          }),
        });

      const refreshToken = jest.fn().mockResolvedValue('fresh-token');

      const service = createYearClientService({
        fetcher: fetcher as unknown as typeof fetch,
        getBaseUrl: () => 'https://core-movie-service.onrender.com/api/v1',
        ensureReady: async () => undefined,
        getToken: () => 'stale-token',
        hasActiveSession: () => true,
        refreshToken,
        isSessionTerminated: () => false,
        logger: createSilentLogger(),
        getStorage: () => null,
      });

      const res = await service.getMoviesByYear({ slug: '2025', page: 1, limit: 20 });

      expect(refreshToken).toHaveBeenCalledTimes(1);
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(fetcher.mock.calls[0][0]).toBe(
        'https://core-movie-service.onrender.com/api/v1/years/2025/movies?page=1&limit=20'
      );
      expect(res.data).toHaveLength(1);
      expect(res.data[0].year).toBe(2025);
    });

    it('should throw AppError 400 when slug validation fails', async () => {
      const service = createYearClientService({
        getBaseUrl: () => 'https://core-movie-service.onrender.com/api/v1',
        ensureReady: async () => undefined,
        logger: createSilentLogger(),
      });

      await expect(service.getMoviesByYear({ slug: 'invalid/slug!' })).rejects.toMatchObject({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
      });
    });
  });
});
