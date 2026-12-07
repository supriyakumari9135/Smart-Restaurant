import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export const DELETION_REQUEST_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] as const;
export type DeletionRequestStatus = (typeof DELETION_REQUEST_STATUSES)[number];

export interface IDeletionRequest extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  restaurantName: string;
  restaurantSlug: string;
  ownerId: mongoose.Types.ObjectId;
  ownerName: string;
  ownerEmail: string;
  requestedBy: mongoose.Types.ObjectId;
  reason?: string;
  status: DeletionRequestStatus;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  adminNote?: string;
  deletionSummary?: Record<string, number>;
  createdAt: Date;
  updatedAt: Date;
}

const deletionRequestSchema = new Schema<IDeletionRequest>(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    restaurantName: { type: String, required: true, trim: true, maxlength: 140 },
    restaurantSlug: { type: String, required: true, trim: true, maxlength: 160 },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    ownerName: { type: String, required: true, trim: true, maxlength: 140 },
    ownerEmail: { type: String, required: true, trim: true, maxlength: 180 },
    requestedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reason: { type: String, trim: true, maxlength: 500 },
    status: {
      type: String,
      enum: DELETION_REQUEST_STATUSES,
      default: 'PENDING',
      required: true,
    },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    adminNote: { type: String, trim: true, maxlength: 500 },
    deletionSummary: { type: Schema.Types.Mixed },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.DELETION_REQUESTS,
  }
);

deletionRequestSchema.index({ restaurantId: 1, status: 1 });
deletionRequestSchema.index({ status: 1, createdAt: -1 });

export const DeletionRequest = mongoose.model<IDeletionRequest>(
  'DeletionRequest',
  deletionRequestSchema
);
