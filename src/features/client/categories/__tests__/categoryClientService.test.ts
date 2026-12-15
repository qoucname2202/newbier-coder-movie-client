/**
 * @file categoryClientService.test.ts
 * @description Unit tests for Category Zod schemas and DI CategoryClientService.
 */

import {
  categoriesListApiResponseSchema,
  categoryMoviesApiResponseSchema
} from '../schemas/category.schema';
import { createCategoryClientService } from '../services/categoryClientService';
import { AppError } from '@/utils/errors/appError';
import type { AppLogger } from '@/utils/logger';

const createSilentLogger = (): AppLogger => ({
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
});

describe('Client Category Schemas & DI Service', () => {
  describe('Zod schemas', () => {
    it('should validate GET /api/v1/categories payload contract', () => {
      const sampleResponse = {
        requestTrace: '076fcfe4-363e-4d7a-b950-cc0112bf950f',
        responseDateTime: '2026-12-03T22:28:09+07:00',
        responseStatus: { responseCode: '000000', responseMessage: 'Success' },
        responseData: {
          data: [
            {
              id: '6ac7aa8ac86a787a7d32d182',
              name: 'Tình Cảm',
              slug: 'tinh-cam',
              movieCount: 84
            }
          ],
          total: 28,
          page: 1,
          limit: 20,
          totalPages: 2,
          hasNext: true,
          hasPrevious: false
        }
      };

      const parsed = categoriesListApiResponseSchema.parse(sampleResponse);
      expect(parsed.responseData.data).toHaveLength(1);
      expect(parsed.responseData.data[0].slug).toBe('tinh-cam');
      expect(parsed.responseData.total).toBe(28);
    });

    it('should validate GET /api/v1/categories/:slug/movies payload contract', () => {
      const sampleMovies = {
        requestTrace: 'f70a46ae-a7ca-4d08-bec8-c3e54775156f',
        responseDateTime: '2026-12-03T22:31:52+07:00',
        responseStatus: { responseCode: '000000', responseMessage: 'Success' },
        responseData: {
          data: [
            {
              id: '6ac7aa828b9bf8972e998746',
              slug: 'oan-linh-duc-vong',
              name: 'Oán Linh Dục Vọng',
              originName: 'Cycle Of Sin',
              type: 'series',
              posterUrl: 'https://res.cloudinary.com/wwnszo5r/image/upload/v1794313070/poster/oan-linh-duc-vong.jpg',
              quality: 'HD',
              lang: 'Vietsub',
              time: '46 Phút/Tập',
              episodeCurrent: 'Hoàn tất (10/10)',
              year: 2026,
              trailerUrl: 'https://www.youtube.com/watch?v=_G8J7xmkD1w'
            }
          ],
          total: 9,
          page: 1,
          limit: 20,
          totalPages: 1,
          hasNext: false,
          hasPrevious: false
        }
      };

      const parsed = categoryMoviesApiResponseSchema.parse(sampleMovies);
      expect(parsed.responseData.data).toHaveLength(1);
      expect(parsed.responseData.data[0].slug).toBe('oan-linh-duc-vong');
      expect(parsed.responseData.totalPages).toBe(1);
    });
  });

  describe('CategoryClientService', () => {
    it('fetches and caches categories list', async () => {
      const mockHttp = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          responseStatus: { responseCode: '000000', responseMessage: 'Success' },
          responseData: {
            data: [{ id: '1', name: 'Kinh Dị', slug: 'kinh-di', movieCount: 9 }],
            total: 1,
            page: 1,
            limit: 20,
            totalPages: 1,
            hasNext: false,
            hasPrevious: false
          }
        })
      });

      const service = createCategoryClientService({
        httpClient: mockHttp,
        logger: createSilentLogger()
      });

      const first = await service.getCategories(1, 20);
      const second = await service.getCategories(1, 20);

      expect(first).toHaveLength(1);
      expect(first[0].name).toBe('Kinh Dị');
      expect(second).toHaveLength(1);
      expect(mockHttp).toHaveBeenCalledTimes(1);
    });

    it('fetches paginated category movies and throws AppError on HTTP failure', async () => {
      const mockHttp = jest.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          responseStatus: { responseCode: '000000', responseMessage: 'Success' },
          responseData: {
            data: [
              {
                id: '6ac7aa828b9bf8972e998746',
                slug: 'oan-linh-duc-vong',
                name: 'Oán Linh Dục Vọng',
                originName: 'Cycle Of Sin',
                type: 'series',
                posterUrl: 'https://example.com/poster.jpg',
                quality: 'HD',
                lang: 'Vietsub',
                time: '46 Phút/Tập',
                episodeCurrent: 'Hoàn tất (10/10)',
                year: 2026
              }
            ],
            total: 9,
            page: 1,
            limit: 20,
            totalPages: 1,
            hasNext: false,
            hasPrevious: false
          }
        })
      });

      const service = createCategoryClientService({
        httpClient: mockHttp,
        logger: createSilentLogger()
      });

      const result = await service.getCategoryMovies('kinh-di', 1, 20);
      expect(result.items).toHaveLength(1);
      expect(result.total).toBe(9);
      expect(mockHttp.mock.calls[0][0]).toContain('/categories/kinh-di/movies');

      mockHttp.mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => ({})
      });

      await expect(service.getCategoryMovies('kinh-di', 1, 20)).rejects.toBeInstanceOf(AppError);
    });

    it('passes sort and order query params for year desc, name asc/desc, and rating desc', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        json: async () => ({
          requestTrace: '076fcfe4-363e-4d7a-b950-cc0112bf950f',
          responseDateTime: '2026-12-03T22:28:09+07:00',
          responseStatus: { responseCode: '000000', responseMessage: 'Success' },
          responseData: {
            data: [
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
          }
        })
      };

      const mockHttp = jest.fn().mockResolvedValue(mockResponse);
      const service = createCategoryClientService({
        httpClient: mockHttp,
        logger: createSilentLogger()
      });

      await service.getCategoryMovies('hoat-hinh', 1, 20, undefined, { sort: 'year', order: 'desc' });
      expect(mockHttp.mock.calls[0][0]).toContain('/categories/hoat-hinh/movies?page=1&limit=20&sort=year&order=desc');

      await service.getCategoryMovies('hoat-hinh', 1, 20, undefined, { sort: 'name' });
      expect(mockHttp.mock.calls[1][0]).toContain('/categories/hoat-hinh/movies?page=1&limit=20&sort=name');
      expect(mockHttp.mock.calls[1][0]).not.toContain('order=');

      await service.getCategoryMovies('hoat-hinh', 1, 20, undefined, { sort: 'name', order: 'desc' });
      expect(mockHttp.mock.calls[2][0]).toContain('/categories/hoat-hinh/movies?page=1&limit=20&sort=name&order=desc');

      await service.getCategoryMovies('hoat-hinh', 1, 20, undefined, { sort: 'rating', order: 'desc' });
      expect(mockHttp.mock.calls[3][0]).toContain('/categories/hoat-hinh/movies?page=1&limit=20&sort=rating&order=desc');
    });

    it('rejects invalid sort parameters with AppError 400', async () => {
      const mockHttp = jest.fn();
      const service = createCategoryClientService({
        httpClient: mockHttp,
        logger: createSilentLogger()
      });

      await expect(
        service.getCategoryMovies('hoat-hinh', 1, 20, undefined, {
          sort: 'invalid' as unknown as 'year'
        })
      ).rejects.toMatchObject({
        statusCode: 400,
        code: 'VALIDATION_ERROR'
      });
      expect(mockHttp).not.toHaveBeenCalled();
    });
  });
});
