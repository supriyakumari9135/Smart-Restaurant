import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export const TABLE_SESSION_STATUSES = ['ACTIVE', 'CLOSED', 'EXPIRED'] as const;
export type TableSessionStatus = (typeof TABLE_SESSION_STATUSES)[number];

export interface ITableSession extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  tableId: mongoose.Types.ObjectId;
  status: TableSessionStatus;
  guestCount: number;
  guestName?: string;
  notes?: string;
  openedBy?: mongoose.Types.ObjectId;
  closedBy?: mongoose.Types.ObjectId;
  openedAt: Date;
  closedAt?: Date;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const tableSessionSchema = new Schema<ITableSession>(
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
    status: {
      type: String,
      enum: TABLE_SESSION_STATUSES,
      default: 'ACTIVE',
      required: true,
    },
    guestCount: {
      type: Number,
      default: 2,
      min: 1,
      max: 50,
    },
    guestName: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 300,
    },
    openedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    closedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    openedAt: {
      type: Date,
      default: () => new Date(),
      required: true,
    },
    closedAt: {
      type: Date,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.TABLE_SESSIONS,
  }
);

tableSessionSchema.index({ restaurantId: 1, tableId: 1, status: 1, openedAt: -1 });
tableSessionSchema.index({ restaurantId: 1, status: 1, openedAt: -1 });
tableSessionSchema.index({ status: 1, expiresAt: 1 });

export const TableSession = mongoose.model<ITableSession>(
  'TableSession',
  tableSessionSchema
);
