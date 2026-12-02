import mongoose from 'mongoose';
import { AuditLog } from '../models/auditLog.model';
import { logger } from '../utils/logger';

const SENSITIVE_KEYS = /password|token|secret|authorization|cookie|hash/i;

function sanitizeMetadata(meta?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!meta) {
    return undefined;
  }
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (SENSITIVE_KEYS.test(key)) {
      continue;
    }
    safe[key] = value;
  }
  return safe;
}

export interface RecordAuditParams {
  actorUserId?: string | mongoose.Types.ObjectId;
  restaurantId?: string | mongoose.Types.ObjectId;
  action: string;
  targetType: string;
  targetId?: string | mongoose.Types.ObjectId;
  metadata?: Record<string, unknown>;
}

export const auditService = {
  async record(params: RecordAuditParams): Promise<void> {
    try {
      await AuditLog.create({
        actorUserId: params.actorUserId
          ? new mongoose.Types.ObjectId(String(params.actorUserId))
          : undefined,
        restaurantId: params.restaurantId
          ? new mongoose.Types.ObjectId(String(params.restaurantId))
          : undefined,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId ? String(params.targetId) : undefined,
        timestamp: new Date(),
        metadata: sanitizeMetadata(params.metadata),
      });
    } catch (error) {
      // Audit logging failures are logged safely without blocking primary flow or leaking secrets
      logger.error('Failed to persist audit log entry', {
        action: params.action,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  },
};
