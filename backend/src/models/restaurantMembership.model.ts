import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';
import { RESTAURANT_ROLES, RestaurantRole } from '../constants/roles';

export const MEMBERSHIP_STATUSES = ['INVITED', 'ACTIVE', 'SUSPENDED', 'REMOVED'] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export interface IRestaurantMembership extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  role: RestaurantRole;
  permissions: string[];
  useCustomPermissions?: boolean;
  status: MembershipStatus;
  assignedSectionIds?: mongoose.Types.ObjectId[];
  assignedTableIds?: mongoose.Types.ObjectId[];
  invitedBy?: mongoose.Types.ObjectId;
  joinedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const restaurantMembershipSchema = new Schema<IRestaurantMembership>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
    },
    role: {
      type: String,
      enum: RESTAURANT_ROLES,
      required: true,
    },
    permissions: {
      type: [String],
      default: [],
      required: true,
    },
    useCustomPermissions: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: MEMBERSHIP_STATUSES,
      default: 'ACTIVE',
      required: true,
    },
    assignedSectionIds: [{ type: Schema.Types.ObjectId, ref: 'DiningSection' }],
    assignedTableIds: [{ type: Schema.Types.ObjectId, ref: 'Table' }],
    invitedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    joinedAt: {
      type: Date,
      default: () => new Date(),
    },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.RESTAURANT_MEMBERSHIPS,
  }
);

restaurantMembershipSchema.index({ userId: 1, restaurantId: 1 }, { unique: true });
restaurantMembershipSchema.index({ restaurantId: 1, status: 1, role: 1 });
restaurantMembershipSchema.index({ userId: 1, status: 1 });

export const RestaurantMembership = mongoose.model<IRestaurantMembership>(
  'RestaurantMembership',
  restaurantMembershipSchema
);
