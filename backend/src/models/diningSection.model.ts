import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export interface IDiningSection extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  name: string;
  normalizedName: string;
  description?: string;
  floor: string;
  color: string;
  displayOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const diningSectionSchema = new Schema<IDiningSection>(
  {
    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    normalizedName: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 300,
    },
    floor: {
      type: String,
      required: true,
      trim: true,
      default: 'Ground Floor',
      maxlength: 60,
    },
    color: {
      type: String,
      default: '#2563EB',
      trim: true,
    },
    displayOrder: {
      type: Number,
      default: 0,
      min: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.DINING_SECTIONS,
  }
);

diningSectionSchema.index({ restaurantId: 1, normalizedName: 1 }, { unique: true });
diningSectionSchema.index({ restaurantId: 1, floor: 1, displayOrder: 1 });

export const DiningSection = mongoose.model<IDiningSection>(
  'DiningSection',
  diningSectionSchema
);
