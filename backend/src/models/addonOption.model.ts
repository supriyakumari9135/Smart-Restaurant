import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export interface IAddonOption extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  addonGroupId: mongoose.Types.ObjectId;
  name: string;
  description?: string;
  price: number;
  isAvailable: boolean;
  displayOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const addonOptionSchema = new Schema<IAddonOption>(
  {
    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
    },
    addonGroupId: {
      type: Schema.Types.ObjectId,
      ref: 'AddonGroup',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 250,
    },
    price: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      max: 100000,
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    displayOrder: {
      type: Number,
      default: 0,
      min: 0,
      max: 10000,
    },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.ADDON_OPTIONS,
  }
);

addonOptionSchema.index({ restaurantId: 1, addonGroupId: 1 });
addonOptionSchema.index({ addonGroupId: 1, displayOrder: 1 });

export const AddonOption = mongoose.model<IAddonOption>('AddonOption', addonOptionSchema);
