import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export interface IWiFiSettings extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  networkName: string;
  passwordCiphertext?: string;
  instructions?: string;
  isEnabled: boolean;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const wifiSettingsSchema = new Schema<IWiFiSettings>(
  {
    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      unique: true,
    },
    networkName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    passwordCiphertext: {
      type: String,
      select: false,
    },
    instructions: {
      type: String,
      trim: true,
      maxlength: 400,
    },
    isEnabled: {
      type: Boolean,
      default: false,
      required: true,
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.WIFI_SETTINGS,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.passwordCiphertext;
        return ret;
      },
    },
  }
);

wifiSettingsSchema.index({ restaurantId: 1, isEnabled: 1 });

export const WiFiSettings = mongoose.model<IWiFiSettings>('WiFiSettings', wifiSettingsSchema);
