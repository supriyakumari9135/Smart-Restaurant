import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';
import { INVITABLE_STAFF_ROLES, InvitableStaffRole } from '../constants/roles';

export const INVITATION_STATUSES = ['PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED'] as const;
export type InvitationStatus = (typeof INVITATION_STATUSES)[number];

export interface IRestaurantInvitation extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  email: string;
  normalizedEmail: string;
  staffName?: string;
  role: InvitableStaffRole;
  message?: string;
  tokenHash: string;
  invitedBy: mongoose.Types.ObjectId;
  expiresAt: Date;
  acceptedAt?: Date;
  status: InvitationStatus;
  createdAt: Date;
  updatedAt: Date;
}

const restaurantInvitationSchema = new Schema<IRestaurantInvitation>(
  {
    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
    },
    normalizedEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    staffName: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    role: {
      type: String,
      enum: INVITABLE_STAFF_ROLES,
      required: true,
    },
    message: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    invitedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    acceptedAt: {
      type: Date,
    },
    status: {
      type: String,
      enum: INVITATION_STATUSES,
      default: 'PENDING',
      required: true,
    },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.RESTAURANT_INVITATIONS,
  }
);

restaurantInvitationSchema.index(
  { restaurantId: 1, normalizedEmail: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'PENDING' },
  }
);
restaurantInvitationSchema.index({ restaurantId: 1, status: 1, createdAt: -1 });

export const RestaurantInvitation = mongoose.model<IRestaurantInvitation>(
  'RestaurantInvitation',
  restaurantInvitationSchema
);
