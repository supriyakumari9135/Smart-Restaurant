import mongoose from 'mongoose';
import { HTTP_STATUS } from '../constants/httpStatus';
import { AppError } from './AppError';

/**
 * Recursively strips MongoDB operator keys (`$`-prefixed or containing `.` in keys)
 * from untrusted request objects to defend against NoSQL injection.
 */
export function sanitizeNoSqlPayload(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sanitizeNoSqlPayload);
  }

  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (key.startsWith('$') || key.includes('.')) {
        continue;
      }
      cleaned[key] = sanitizeNoSqlPayload(entry);
    }
    return cleaned;
  }

  return value;
}

export function assertValidObjectId(id: string, label = 'Resource ID'): mongoose.Types.ObjectId {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(`Invalid ${label}`, HTTP_STATUS.BAD_REQUEST, 'INVALID_IDENTIFIER');
  }
  return new mongoose.Types.ObjectId(id);
}

/**
 * Escapes regex metacharacters from search input to prevent ReDoS on MongoDB `$regex` filters.
 */
export function sanitizeSearchRegex(input: string): string {
  return input.trim().slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
