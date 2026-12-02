import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export const RESERVATION_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'SEATED',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
] as const;

export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

export interface IReservation extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  tableId: mongoose.Types.ObjectId;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  partySize: number;
  reservedFor: Date;
  durationMinutes: number;
  status: ReservationStatus;
  notes?: string;
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const reservationSchema = new Schema<IReservation>(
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
    customerName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    customerPhone: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30,
    },
    customerEmail: {
      type: String,
      trim: true,
      lowercase: true,
    },
    partySize: {
      type: Number,
      required: true,
      min: 1,
      max: 50,
    },
    reservedFor: {
      type: Date,
      required: true,
    },
    durationMinutes: {
      type: Number,
      default: 90,
      min: 15,
      max: 480,
    },
    status: {
      type: String,
      enum: RESERVATION_STATUSES,
      default: 'CONFIRMED',
      required: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 400,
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
    collection: COLLECTIONS.RESERVATIONS,
  }
);

reservationSchema.index({ restaurantId: 1, reservedFor: 1, status: 1 });
reservationSchema.index({ restaurantId: 1, tableId: 1, status: 1, reservedFor: 1 });

export const Reservation = mongoose.model<IReservation>('Reservation', reservationSchema);
