import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export interface IBillCounter extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  year: number;
  seq: number;
}

const billCounterSchema = new Schema<IBillCounter>(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    year: { type: Number, required: true },
    seq: { type: Number, required: true, default: 0, min: 0 },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.BILL_COUNTERS,
  }
);

billCounterSchema.index({ restaurantId: 1, year: 1 }, { unique: true });

export const BillCounter = mongoose.model<IBillCounter>('BillCounter', billCounterSchema);
