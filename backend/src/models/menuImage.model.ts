import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export interface IMenuImage extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  publicId: string;
  url: string;
  storageMode: 'cloudinary' | 'placeholder';
  mimeType: string;
  sizeBytes: number;
  originalName?: string;
  uploadedBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const menuImageSchema = new Schema<IMenuImage>(
  {
    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
    },
    publicId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    url: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    storageMode: {
      type: String,
      enum: ['cloudinary', 'placeholder'],
      required: true,
    },
    mimeType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 1,
    },
    originalName: {
      type: String,
      trim: true,
      maxlength: 255,
    },
    uploadedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.MENU_IMAGES,
  }
);

menuImageSchema.index({ restaurantId: 1, createdAt: -1 });
menuImageSchema.index({ restaurantId: 1, publicId: 1 }, { unique: true });

export const MenuImage = mongoose.model<IMenuImage>('MenuImage', menuImageSchema);
