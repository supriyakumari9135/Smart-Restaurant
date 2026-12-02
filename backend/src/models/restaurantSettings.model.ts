import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export const QR_PRINT_LAYOUTS = ['MINIMAL_WHITE', 'BRANDED_COLOR', 'TENT_CARD'] as const;
export type QrPrintLayout = (typeof QR_PRINT_LAYOUTS)[number];

export interface IRestaurantSettings extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  general: {
    displayName?: string;
    timezone: string;
    currency: string;
    language: string;
    defaultCountry: string;
  };
  dining: {
    defaultTableCapacity: number;
    reservationsEnabled: boolean;
    qrOrderingReady: boolean;
    allowMultipleActiveSessions: boolean;
    sessionExpiryMinutes: number;
    cleaningWorkflowEnabled: boolean;
  };
  qr: {
    showRestaurantName: boolean;
    showTableNumber: boolean;
    printLayout: QrPrintLayout;
    customBaseUrl?: string;
  };
  notifications: {
    onNewTableSession: boolean;
    onTableReservation: boolean;
    onSessionClosure: boolean;
    onTableStatusChange: boolean;
  };
  billing?: {
    taxRatePercent?: number;
    serviceChargePercent?: number;
    requireCustomerInfo?: boolean;
  };
  createdAt: Date;
  updatedAt: Date;
}

const restaurantSettingsSchema = new Schema<IRestaurantSettings>(
  {
    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      unique: true,
    },
    general: {
      displayName: { type: String, trim: true, maxlength: 140 },
      timezone: { type: String, default: 'America/New_York', trim: true },
      currency: { type: String, default: 'USD', trim: true, maxlength: 10 },
      language: { type: String, default: 'en', trim: true, maxlength: 20 },
      defaultCountry: { type: String, default: 'United States', trim: true, maxlength: 100 },
    },
    dining: {
      defaultTableCapacity: { type: Number, default: 4, min: 1, max: 50 },
      reservationsEnabled: { type: Boolean, default: true },
      qrOrderingReady: { type: Boolean, default: true },
      allowMultipleActiveSessions: { type: Boolean, default: false },
      sessionExpiryMinutes: { type: Number, default: 180, min: 15, max: 1440 },
      cleaningWorkflowEnabled: { type: Boolean, default: true },
    },
    qr: {
      showRestaurantName: { type: Boolean, default: true },
      showTableNumber: { type: Boolean, default: true },
      printLayout: {
        type: String,
        enum: QR_PRINT_LAYOUTS,
        default: 'BRANDED_COLOR',
      },
      customBaseUrl: { type: String, trim: true, maxlength: 300 },
    },
    notifications: {
      onNewTableSession: { type: Boolean, default: true },
      onTableReservation: { type: Boolean, default: true },
      onSessionClosure: { type: Boolean, default: false },
      onTableStatusChange: { type: Boolean, default: true },
    },
    billing: {
      taxRatePercent: { type: Number, min: 0, max: 50 },
      serviceChargePercent: { type: Number, min: 0, max: 30 },
      requireCustomerInfo: { type: Boolean, default: false },
    },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.RESTAURANT_SETTINGS,
  }
);

export const RestaurantSettings = mongoose.model<IRestaurantSettings>(
  'RestaurantSettings',
  restaurantSettingsSchema
);
