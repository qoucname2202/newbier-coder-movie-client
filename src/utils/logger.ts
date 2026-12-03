/**
 * @file logger.ts
 * @description Centralized structured logger with automatic sensitive data masking.
 * Prevents raw `console.log` sprawl and ensures tokens/credentials are never leaked.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogContext {
  action?: string;
  requestId?: string;
  endpoint?: string;
  status?: number;
  durationMs?: number;
  errorCode?: string;
  [key: string]: unknown;
}

export interface AppLogger {
  debug: (message: string, context?: LogContext) => void;
  info: (message: string, context?: LogContext) => void;
  warn: (message: string, context?: LogContext) => void;
  error: (message: string, context?: LogContext) => void;
}

const SENSITIVE_KEY_PATTERN =
  /^(authorization|token|accesstoken|refreshtoken|password|secret|cookie|set-cookie|apikey|api_key)$/i;

const BEARER_PATTERN = /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi;

/**
 * Masks sensitive strings such as JWT Bearer tokens.
 *
 * @param value - Raw string value.
 * @returns Masked string safe for logging.
 */
export function maskSensitiveString(value: string): string {
  return value.replace(BEARER_PATTERN, 'Bearer ***REDACTED***');
}

/**
 * Recursively sanitizes log context objects, masking sensitive keys and Bearer tokens.
 *
 * @param context - Arbitrary log metadata object.
 * @returns Sanitized shallow/deep copy safe for structured logging.
 */
export function sanitizeLogContext(context?: LogContext): Record<string, unknown> {
  if (!context || typeof context !== 'object') {
    return {};
  }

  const sanitized: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(context)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      sanitized[key] = '***REDACTED***';
      continue;
    }

    if (typeof value === 'string') {
      sanitized[key] = maskSensitiveString(value);
    } else if (value instanceof Error) {
      sanitized[key] = {
        name: value.name,
        message: maskSensitiveString(value.message),
      };
    } else if (Array.isArray(value)) {
      sanitized[key] = value.map((item) =>
        typeof item === 'string' ? maskSensitiveString(item) : item
      );
    } else if (value && typeof value === 'object') {
      sanitized[key] = sanitizeLogContext(value as LogContext);
    } else {
      sanitized[key] = value;
    }
  }

  return sanitized;
}

/**
 * Generates a unique correlation/request trace identifier.
 *
 * @returns UUID v4 or timestamp-based trace ID.
 */
export function createRequestTraceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Creates a namespaced structured logger instance.
 *
 * @param namespace - Logical module or service name (e.g., "YearClientService").
 * @returns AppLogger instance.
 */
export function createLogger(namespace: string): AppLogger {
  const isDev = process.env.NODE_ENV === 'development';

  const emit = (level: LogLevel, message: string, context?: LogContext): void => {
    if (level === 'debug' && !isDev) {
      return;
    }

    const payload = {
      timestamp: new Date().toISOString(),
      level,
      namespace,
      message: maskSensitiveString(message),
      ...sanitizeLogContext(context),
    };

    if (level === 'error') {
      console.error(`[${namespace}]`, payload);
    } else if (level === 'warn') {
      console.warn(`[${namespace}]`, payload);
    } else if (isDev) {
      console.info(`[${namespace}]`, payload);
    }
  };

  return {
    debug: (message, context) => emit('debug', message, context),
    info: (message, context) => emit('info', message, context),
    warn: (message, context) => emit('warn', message, context),
    error: (message, context) => emit('error', message, context),
  };
}
