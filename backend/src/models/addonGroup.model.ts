import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export const ADDON_SELECTION_TYPES = ['SINGLE', 'MULTIPLE'] as const;
export type AddonSelectionType = (typeof ADDON_SELECTION_TYPES)[number];

export interface IAddonGroup extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  name: string;
  description?: string;
  selectionType: AddonSelectionType;
  minSelections: number;
  maxSelections: number;
  isRequired: boolean;
  isActive: boolean;
  displayOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const addonGroupSchema = new Schema<IAddonGroup>(
  {
    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 300,
    },
    selectionType: {
      type: String,
      enum: ADDON_SELECTION_TYPES,
      default: 'SINGLE',
    },
    minSelections: {
      type: Number,
      default: 0,
      min: 0,
      max: 50,
    },
    maxSelections: {
      type: Number,
      default: 1,
      min: 1,
      max: 50,
    },
    isRequired: {
      type: Boolean,
      default: false,
    },
    isActive: {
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
    collection: COLLECTIONS.ADDON_GROUPS,
  }
);

addonGroupSchema.index({ restaurantId: 1, name: 1 });
addonGroupSchema.index({ restaurantId: 1, displayOrder: 1 });

export const AddonGroup = mongoose.model<IAddonGroup>('AddonGroup', addonGroupSchema);
