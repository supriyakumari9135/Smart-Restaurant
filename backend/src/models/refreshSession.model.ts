import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export interface IRefreshSession extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  tokenHash: string;
  familyId: string;
  activeRestaurantId?: mongoose.Types.ObjectId;
  expiresAt: Date;
  revokedAt?: Date;
  revokedReason?: string;
  replacedBySessionId?: mongoose.Types.ObjectId;
  userAgent?: string;
  ipAddress?: string;
  createdAt: Date;
}

const refreshSessionSchema = new Schema<IRefreshSession>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    familyId: {
      type: String,
      required: true,
      index: true,
    },
    activeRestaurantId: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant',
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    revokedAt: {
      type: Date,
    },
    revokedReason: {
      type: String,
      trim: true,
    },
    replacedBySessionId: {
      type: Schema.Types.ObjectId,
      ref: 'RefreshSession',
    },
    userAgent: {
      type: String,
      trim: true,
      maxlength: 400,
    },
    ipAddress: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    createdAt: {
      type: Date,
      default: () => new Date(),
      required: true,
    },
  },
  {
    collection: COLLECTIONS.REFRESH_SESSIONS,
  }
);

refreshSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
refreshSessionSchema.index({ userId: 1, revokedAt: 1 });

export const RefreshSession = mongoose.model<IRefreshSession>(
  'RefreshSession',
  refreshSessionSchema
);
