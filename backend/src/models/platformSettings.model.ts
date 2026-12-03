import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export interface IPlatformSettings extends Document {
  _id: mongoose.Types.ObjectId;
  key: string;
  defaultTrialDays: number;
  gracePeriodDays: number;
  maintenanceMode: boolean;
  supportEmail: string;
  allowSelfServiceRegistration: boolean;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const platformSettingsSchema = new Schema<IPlatformSettings>(
  {
    key: { type: String, required: true, unique: true, default: 'GLOBAL' },
    defaultTrialDays: { type: Number, default: 14, min: 1, max: 365 },
    gracePeriodDays: { type: Number, default: 7, min: 0, max: 60 },
    maintenanceMode: { type: Boolean, default: false },
    supportEmail: { type: String, default: 'support@smartrestaurantos.local', trim: true },
    allowSelfServiceRegistration: { type: Boolean, default: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.PLATFORM_SETTINGS,
  }
);

export const PlatformSettings = mongoose.model<IPlatformSettings>(
  'PlatformSettings',
  platformSettingsSchema
);
