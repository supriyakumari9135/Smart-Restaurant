import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export const RESTAURANT_AVAILABILITY_STATUSES = ['OPEN', 'CLOSED'] as const;
export type RestaurantAvailabilityStatus = (typeof RESTAURANT_AVAILABILITY_STATUSES)[number];

export interface IMenuSettings extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  restaurantStatus: RestaurantAvailabilityStatus;
  ordersPaused: boolean;
  pauseReason?: string;
  busyMode: boolean;
  dineInEnabled: boolean;
  menuPublished: boolean;
  defaultPreparationTime: number;
  busyModePrepAdjustment: number;
  customPrepAdjustment: number;
  respectOperatingHours: boolean;
  showSoldOutItemsInPublicMenu: boolean;
  lastAvailabilityChangedBy?: mongoose.Types.ObjectId;
  lastAvailabilityChangedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const menuSettingsSchema = new Schema<IMenuSettings>(
  {
    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      unique: true,
    },
    restaurantStatus: {
      type: String,
      enum: RESTAURANT_AVAILABILITY_STATUSES,
      default: 'OPEN',
    },
    ordersPaused: {
      type: Boolean,
      default: false,
    },
    pauseReason: {
      type: String,
      trim: true,
      maxlength: 240,
    },
    busyMode: {
      type: Boolean,
      default: false,
    },
    dineInEnabled: {
      type: Boolean,
      default: true,
    },
    menuPublished: {
      type: Boolean,
      default: true,
    },
    defaultPreparationTime: {
      type: Number,
      default: 20,
      min: 0,
      max: 240,
    },
    busyModePrepAdjustment: {
      type: Number,
      default: 10,
      min: 0,
      max: 120,
    },
    customPrepAdjustment: {
      type: Number,
      default: 0,
      min: -30,
      max: 120,
    },
    respectOperatingHours: {
      type: Boolean,
      default: true,
    },
    showSoldOutItemsInPublicMenu: {
      type: Boolean,
      default: true,
    },
    lastAvailabilityChangedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    lastAvailabilityChangedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.MENU_SETTINGS,
  }
);

export const MenuSettings = mongoose.model<IMenuSettings>('MenuSettings', menuSettingsSchema);
