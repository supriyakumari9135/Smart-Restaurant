const SENSITIVE_KEY_PATTERN =
  /password|secret|token|authorization|cookie|apikey|api_key|mongodb_uri/i;

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || value === undefined) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, depth + 1));
  }

  if (typeof value === 'object') {
    const sanitized: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        sanitized[key] = '[REDACTED]';
      } else {
        sanitized[key] = sanitizeValue(entry, depth + 1);
      }
    }
    return sanitized;
  }

  return value;
}

function formatLog(level: string, message: string, meta?: Record<string, unknown>): string {
  const timestamp = new Date().toISOString();
  const safeMeta = meta ? ` ${JSON.stringify(sanitizeValue(meta))}` : '';
  return `[${timestamp}] [${level.toUpperCase()}] ${message}${safeMeta}`;
}

export const logger = {
  info(message: string, meta?: Record<string, unknown>): void {
    console.info(formatLog('info', message, meta));
  },
  warn(message: string, meta?: Record<string, unknown>): void {
    console.warn(formatLog('warn', message, meta));
  },
  error(message: string, meta?: Record<string, unknown>): void {
    console.error(formatLog('error', message, meta));
  },
  debug(message: string, meta?: Record<string, unknown>): void {
    if (process.env.NODE_ENV === 'development') {
      console.debug(formatLog('debug', message, meta));
    }
  },
};
