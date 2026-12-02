import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export interface IOrderCounter extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  year: number;
  seq: number;
}

const orderCounterSchema = new Schema<IOrderCounter>(
  {
    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
    },
    year: {
      type: Number,
      required: true,
    },
    seq: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.ORDER_COUNTERS,
  }
);

orderCounterSchema.index({ restaurantId: 1, year: 1 }, { unique: true });

export const OrderCounter = mongoose.model<IOrderCounter>('OrderCounter', orderCounterSchema);
