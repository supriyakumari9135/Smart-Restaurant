import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export interface ITableActivityLog extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  tableId: mongoose.Types.ObjectId;
  actorUserId?: mongoose.Types.ObjectId;
  action: string;
  previousStatus?: string;
  newStatus?: string;
  details?: Record<string, unknown>;
  timestamp: Date;
}

const tableActivityLogSchema = new Schema<ITableActivityLog>(
  {
    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    tableId: {
      type: Schema.Types.ObjectId,
      ref: 'Table',
      required: true,
      index: true,
    },
    actorUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    action: {
      type: String,
      required: true,
      trim: true,
    },
    previousStatus: {
      type: String,
      trim: true,
    },
    newStatus: {
      type: String,
      trim: true,
    },
    details: {
      type: Schema.Types.Mixed,
    },
    timestamp: {
      type: Date,
      default: () => new Date(),
      required: true,
      index: true,
    },
  },
  {
    collection: COLLECTIONS.TABLE_ACTIVITY_LOGS,
  }
);

tableActivityLogSchema.index({ restaurantId: 1, tableId: 1, timestamp: -1 });

export const TableActivityLog = mongoose.model<ITableActivityLog>(
  'TableActivityLog',
  tableActivityLogSchema
);
