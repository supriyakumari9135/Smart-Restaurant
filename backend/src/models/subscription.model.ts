import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export const BILLING_CYCLES = ['MONTHLY', 'YEARLY'] as const;
export type BillingCycle = (typeof BILLING_CYCLES)[number];

export const SAAS_SUBSCRIPTION_STATUSES = [
  'TRIALING',
  'ACTIVE',
  'PAST_DUE',
  'GRACE_PERIOD',
  'CANCELLED',
  'EXPIRED',
] as const;
export type SaasSubscriptionStatus = (typeof SAAS_SUBSCRIPTION_STATUSES)[number];

export interface ISubscription extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  planId: mongoose.Types.ObjectId;
  planCode: 'TRIAL' | 'STARTER' | 'GROWTH' | 'ENTERPRISE';
  billingCycle: BillingCycle;
  status: SaasSubscriptionStatus;
  startDate: Date;
  endDate?: Date;
  gracePeriodEndsAt?: Date;
  assignedBy?: mongoose.Types.ObjectId;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const subscriptionSchema = new Schema<ISubscription>(
  {
    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      unique: true,
    },
    planId: {
      type: Schema.Types.ObjectId,
      ref: 'SubscriptionPlan',
      required: true,
    },
    planCode: {
      type: String,
      enum: ['TRIAL', 'STARTER', 'GROWTH', 'ENTERPRISE'],
      required: true,
    },
    billingCycle: {
      type: String,
      enum: ['MONTHLY', 'YEARLY'],
      default: 'MONTHLY',
      required: true,
    },
    status: {
      type: String,
      enum: SAAS_SUBSCRIPTION_STATUSES,
      default: 'TRIALING',
      required: true,
    },
    startDate: { type: Date, default: () => new Date(), required: true },
    endDate: { type: Date },
    gracePeriodEndsAt: { type: Date },
    assignedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    notes: { type: String, trim: true, maxlength: 400 },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.SUBSCRIPTIONS,
  }
);

subscriptionSchema.index({ status: 1, endDate: 1 });

export const Subscription = mongoose.model<ISubscription>('Subscription', subscriptionSchema);
