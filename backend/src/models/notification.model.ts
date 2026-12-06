import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export interface INotification extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  targetRoles: string[];
  type: string;
  title: string;
  message: string;
  targetType?: string;
  targetId?: string;
  deduplicationKey?: string;
  isRead: boolean;
  readAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    targetRoles: { type: [String], default: ['OWNER', 'MANAGER'] },
    type: { type: String, required: true, trim: true, maxlength: 60 },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    message: { type: String, required: true, trim: true, maxlength: 400 },
    targetType: { type: String, trim: true, maxlength: 60 },
    targetId: { type: String, trim: true, maxlength: 80 },
    deduplicationKey: { type: String, trim: true, maxlength: 180 },
    isRead: { type: Boolean, default: false, required: true },
    readAt: { type: Date },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.NOTIFICATIONS,
  }
);

notificationSchema.index({ restaurantId: 1, createdAt: -1 });
notificationSchema.index({ restaurantId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ deduplicationKey: 1 }, { unique: true, sparse: true });
// Automatically expire old notifications after 60 days
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 24 * 60 * 60 });

export const Notification = mongoose.model<INotification>('Notification', notificationSchema);
