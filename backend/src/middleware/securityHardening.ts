import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import zlib from 'zlib';

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeValue(value: unknown): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      sanitizeValue(item);
    }
    return;
  }

  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    for (const key of Object.keys(obj)) {
      if (key.startsWith('$') || key.includes('.') || DANGEROUS_KEYS.has(key)) {
        delete obj[key];
      } else {
        sanitizeValue(obj[key]);
      }
    }
  }
}

/**
 * Strips MongoDB $-operator injections, dotted key paths, and prototype-pollution keys
 * in-place across req.body, req.query, and req.params (compatible with Express 5 getters).
 */
export function sanitizeInputMiddleware(req: Request, _res: Response, next: NextFunction): void {
  if (req.body && typeof req.body === 'object') {
    sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    sanitizeValue(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    sanitizeValue(req.params);
  }
  next();
}

/**
 * Attaches X-Request-Id correlation header and sets safe API Cache-Control defaults.
 */
export function requestContextMiddleware(req: Request, res: Response, next: NextFunction): void {
  const existingId = req.header('x-request-id')?.trim();
  const requestId = existingId && existingId.length <= 128 ? existingId : crypto.randomUUID();
  res.setHeader('X-Request-Id', requestId);

  if (req.path.startsWith('/api/v1/public/restaurants/') && req.method === 'GET' && req.path.endsWith('/menu')) {
    res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=30');
  } else if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
  }

  next();
}

const MIN_COMPRESS_BYTES = 1024;

/**
 * Compresses large JSON/text API responses with gzip when accepted by the client.
 */
export function jsonCompressionMiddleware(req: Request, res: Response, next: NextFunction): void {
  const acceptEncoding = req.header('accept-encoding') ?? '';
  if (!acceptEncoding.includes('gzip')) {
    next();
    return;
  }

  const originalJson = res.json.bind(res);
  res.json = function compressedJson(body: unknown) {
    if (res.headersSent) {
      return originalJson(body);
    }
    const serialized = JSON.stringify(body);
    if (!serialized || Buffer.byteLength(serialized, 'utf8') < MIN_COMPRESS_BYTES) {
      return originalJson(body);
    }

    try {
      const gzipped = zlib.gzipSync(serialized);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Length', gzipped.length);
      return res.send(gzipped);
    } catch {
      return originalJson(body);
    }
  };

  next();
}
