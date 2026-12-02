import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export const TABLE_STATUSES = [
  'AVAILABLE',
  'RESERVED',
  'OCCUPIED',
  'ORDERING',
  'SERVING',
  'BILL_REQUESTED',
  'CLEANING',
  'INACTIVE',
] as const;

export type TableStatus = (typeof TABLE_STATUSES)[number];

export interface ITable extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  tableNumber: string;
  displayName: string;
  capacity: number;
  sectionId?: mongoose.Types.ObjectId;
  floor: string;
  qrToken: string;
  qrTokenCiphertext?: string;
  qrVersion: number;
  status: TableStatus;
  isActive: boolean;
  description?: string;
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const tableSchema = new Schema<ITable>(
  {
    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    tableNumber: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    capacity: {
      type: Number,
      required: true,
      min: 1,
      max: 50,
    },
    sectionId: {
      type: Schema.Types.ObjectId,
      ref: 'DiningSection',
      index: true,
    },
    floor: {
      type: String,
      required: true,
      trim: true,
      default: 'Ground Floor',
      maxlength: 60,
    },
    // Stores SHA-256 hash of the QR token (never plaintext)
    qrToken: {
      type: String,
      required: true,
      unique: true,
    },
    // AES-256-GCM encrypted token accessible only to authorized QR managers for print/download
    qrTokenCiphertext: {
      type: String,
      select: false,
    },
    qrVersion: {
      type: Number,
      default: 1,
      min: 1,
      required: true,
    },
    status: {
      type: String,
      enum: TABLE_STATUSES,
      default: 'AVAILABLE',
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 300,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.TABLES,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.qrToken;
        delete ret.qrTokenCiphertext;
        delete ret.__v;
        return ret;
      },
    },
  }
);

tableSchema.index({ restaurantId: 1, tableNumber: 1 }, { unique: true });
tableSchema.index({ restaurantId: 1, status: 1, isActive: 1 });
tableSchema.index({ restaurantId: 1, floor: 1, sectionId: 1 });

export const Table = mongoose.model<ITable>('Table', tableSchema);
