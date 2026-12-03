/**
 * @file env.ts
 * @description Centralized environment variable schema and validated accessor using Zod.
 * Ensures public vs server-only separation and type-safe runtime configuration.
 */

import { z } from 'zod';

/**
 * Schema for client-safe public environment variables (`NEXT_PUBLIC_*` only).
 */
const clientEnvSchema = z.object({
  NEXT_PUBLIC_CORE_API_URL: z.string().trim().optional(),
  NEXT_PUBLIC_API_URL: z.string().trim().optional(),
  NEXT_PUBLIC_DATA_MODE: z.enum(['api_only', 'hybrid', 'mock']).default('api_only'),
  NEXT_PUBLIC_USE_MOCK_DATA: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => val === 'true'),
  NEXT_PUBLIC_DEBUG_MOVIES: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => val === 'true'),
  NEXT_PUBLIC_LOCALE: z.string().trim().min(2).default('vi'),
  NEXT_PUBLIC_API_TIMEOUT: z.coerce.number().int().positive().default(8000),
  NEXT_PUBLIC_SITE_URL: z.string().trim().url().optional(),
});

/**
 * Schema for server-only environment variables (never exposed to browser bundle).
 */
const serverEnvSchema = z.object({
  BACKEND_API_URL: z.string().trim().optional(),
  BACKEND_LOCAL_API_URL: z.string().trim().optional(),
  API_ROUTE_MAP: z.string().trim().optional(),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
});

export type ClientEnvConfig = z.infer<typeof clientEnvSchema>;
export type ServerEnvConfig = z.infer<typeof serverEnvSchema>;

/**
 * Parses and validates public client environment variables safely.
 *
 * @returns Validated client environment configuration.
 */
export function getClientEnv(): ClientEnvConfig {
  const parsed = clientEnvSchema.safeParse({
    NEXT_PUBLIC_CORE_API_URL: process.env.NEXT_PUBLIC_CORE_API_URL,
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    NEXT_PUBLIC_DATA_MODE: process.env.NEXT_PUBLIC_DATA_MODE || 'api_only',
    NEXT_PUBLIC_USE_MOCK_DATA: process.env.NEXT_PUBLIC_USE_MOCK_DATA,
    NEXT_PUBLIC_DEBUG_MOVIES: process.env.NEXT_PUBLIC_DEBUG_MOVIES,
    NEXT_PUBLIC_LOCALE: process.env.NEXT_PUBLIC_LOCALE || 'vi',
    NEXT_PUBLIC_API_TIMEOUT: process.env.NEXT_PUBLIC_API_TIMEOUT || '8000',
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || undefined,
  });

  if (parsed.success) {
    return parsed.data;
  }

  return {
    NEXT_PUBLIC_DATA_MODE: 'api_only',
    NEXT_PUBLIC_USE_MOCK_DATA: false,
    NEXT_PUBLIC_DEBUG_MOVIES: false,
    NEXT_PUBLIC_LOCALE: 'vi',
    NEXT_PUBLIC_API_TIMEOUT: 8000,
  };
}

/**
 * Parses and validates server-only environment variables.
 * Throws in server runtime if called on the browser.
 *
 * @returns Validated server environment configuration.
 */
export function getServerEnv(): ServerEnvConfig {
  if (typeof window !== 'undefined') {
    throw new Error('[env] getServerEnv() must never be invoked in the browser.');
  }

  const parsed = serverEnvSchema.safeParse({
    BACKEND_API_URL: process.env.BACKEND_API_URL,
    BACKEND_LOCAL_API_URL: process.env.BACKEND_LOCAL_API_URL,
    API_ROUTE_MAP: process.env.API_ROUTE_MAP,
    NODE_ENV: process.env.NODE_ENV || 'development',
  });

  if (parsed.success) {
    return parsed.data;
  }

  return {
    NODE_ENV: 'development',
  };
}

export const CLIENT_ENV = getClientEnv();
