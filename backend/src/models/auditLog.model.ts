import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export interface IAuditLog extends Document {
  _id: mongoose.Types.ObjectId;
  actorUserId?: mongoose.Types.ObjectId;
  restaurantId?: mongoose.Types.ObjectId;
  action: string;
  targetType: string;
  targetId?: string;
  timestamp: Date;
  metadata?: Record<string, unknown>;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    actorUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant',
      index: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    targetType: {
      type: String,
      required: true,
      trim: true,
    },
    targetId: {
      type: String,
      trim: true,
    },
    timestamp: {
      type: Date,
      default: () => new Date(),
      required: true,
      index: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
    },
  },
  {
    collection: COLLECTIONS.AUDIT_LOGS,
  }
);

auditLogSchema.index({ restaurantId: 1, timestamp: -1 });

export const AuditLog = mongoose.model<IAuditLog>('AuditLog', auditLogSchema);
