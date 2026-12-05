import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export const ACCOUNT_STATUSES = [
  'ACTIVE',
  'PENDING_VERIFICATION',
  'REJECTED',
  'SUSPENDED',
  'DISABLED',
] as const;

export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const ADMIN_REVIEW_STATUSES = ['UNDER_REVIEW', 'APPROVED', 'REJECTED'] as const;

export type AdminReviewStatus = (typeof ADMIN_REVIEW_STATUSES)[number];

export interface IUser extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  normalizedEmail: string;
  phone?: string;
  passwordHash: string;
  avatar?: string;
  emailVerified: boolean;
  accountStatus: AccountStatus;
  registrationTrackingId?: string;
  restaurantNameHint?: string;
  adminReviewStatus?: AdminReviewStatus;
  adminReviewNote?: string;
  reviewedAt?: Date;
  reviewedBy?: mongoose.Types.ObjectId;
  isSuperAdmin: boolean;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    email: {
      type: String,
      required: true,
      trim: true,
    },
    normalizedEmail: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 30,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    avatar: {
      type: String,
      trim: true,
    },
    emailVerified: {
      type: Boolean,
      default: false,
      required: true,
    },
    accountStatus: {
      type: String,
      enum: ACCOUNT_STATUSES,
      default: 'PENDING_VERIFICATION',
      required: true,
    },
    registrationTrackingId: {
      type: String,
      trim: true,
      uppercase: true,
    },
    restaurantNameHint: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    adminReviewStatus: {
      type: String,
      enum: ADMIN_REVIEW_STATUSES,
      default: 'APPROVED',
    },
    adminReviewNote: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    reviewedAt: {
      type: Date,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    isSuperAdmin: {
      type: Boolean,
      default: false,
      required: true,
    },
    lastLoginAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.USERS,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.index({ accountStatus: 1 });
userSchema.index({ registrationTrackingId: 1 }, { unique: true, sparse: true });
userSchema.index({ adminReviewStatus: 1 });

export const User = mongoose.model<IUser>('User', userSchema);
