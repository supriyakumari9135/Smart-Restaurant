import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';
import { SUBSCRIPTION_PLAN_CODES, SubscriptionPlanCode } from './subscriptionPlan.model';

export const BILLING_CYCLES = ['MONTHLY', 'SIX_MONTHS', 'TRIAL', 'YEARLY'] as const;
export type BillingCycle = (typeof BILLING_CYCLES)[number];

export const SAAS_SUBSCRIPTION_STATUSES = [
  'TRIALING',
  'ACTIVE',
  'EXPIRING',
  'EXPIRED',
  'CANCELLED',
  'PAST_DUE',
  'GRACE_PERIOD',
] as const;
export type SaasSubscriptionStatus = (typeof SAAS_SUBSCRIPTION_STATUSES)[number];

export const SUBSCRIPTION_PAYMENT_STATUSES = [
  'PENDING',
  'SUCCESS',
  'FAILED',
  'REFUNDED',
] as const;
export type SubscriptionPaymentStatus = (typeof SUBSCRIPTION_PAYMENT_STATUSES)[number];

export interface ISubscriptionRenewalEntry {
  paymentId?: mongoose.Types.ObjectId;
  internalPaymentReference?: string;
  provider?: string;
  providerOrderId?: string;
  providerPaymentId?: string;
  planCode: SubscriptionPlanCode;
  planName: string;
  amount: number;
  currency: string;
  startDate: Date;
  expiryDate: Date;
  activatedAt: Date;
  source: 'CHECKOUT_VERIFY' | 'WEBHOOK' | 'RECONCILIATION' | 'ADMIN';
}

export interface ISubscription extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  planId?: mongoose.Types.ObjectId;
  planCode: SubscriptionPlanCode;
  planName: string;
  amount: number;
  amountPaise: number;
  currency: string;
  billingDurationMonths: number;
  billingCycle: BillingCycle;
  status: SaasSubscriptionStatus;
  startDate: Date;
  expiryDate?: Date;
  endDate?: Date;
  trialStartDate?: Date;
  trialEndDate?: Date;
  activatedAt?: Date;
  gracePeriodEndsAt?: Date;
  paymentReference?: string;
  paymentStatus: SubscriptionPaymentStatus;
  lastPaymentId?: mongoose.Types.ObjectId;
  lastPaymentAmount?: number;
  lastPaymentDate?: Date;
  renewalHistory: ISubscriptionRenewalEntry[];
  lastReminderSentAt?: Date;
  nextReminderDate?: Date;
  billingPeriodKey?: string;
  sentReminderKeys: string[];
  autoRenew: boolean;
  assignedBy?: mongoose.Types.ObjectId;
  notes?: string;
  cancelledAt?: Date;
  cancellationReason?: string;
  expiryNotifiedAt?: Date;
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
    },
    planCode: {
      type: String,
      enum: SUBSCRIPTION_PLAN_CODES,
      required: true,
      default: 'TRIAL',
    },
    planName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
      default: 'Free Trial',
    },
    amount: { type: Number, required: true, min: 0, default: 0 },
    amountPaise: { type: Number, required: true, min: 0, default: 0 },
    currency: { type: String, required: true, default: 'INR', trim: true, maxlength: 10 },
    billingDurationMonths: { type: Number, required: true, min: 0, default: 0 },
    billingCycle: {
      type: String,
      enum: BILLING_CYCLES,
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
    expiryDate: { type: Date },
    endDate: { type: Date },
    trialStartDate: { type: Date },
    trialEndDate: { type: Date },
    activatedAt: { type: Date },
    gracePeriodEndsAt: { type: Date },
    paymentReference: { type: String, trim: true, maxlength: 180 },
    paymentStatus: {
      type: String,
      enum: SUBSCRIPTION_PAYMENT_STATUSES,
      default: 'PENDING',
      required: true,
    },
    lastPaymentId: { type: Schema.Types.ObjectId, ref: 'SubscriptionPayment' },
    lastPaymentAmount: { type: Number, min: 0 },
    lastPaymentDate: { type: Date },
    renewalHistory: {
      type: [
        {
          paymentId: { type: Schema.Types.ObjectId, ref: 'SubscriptionPayment' },
          internalPaymentReference: { type: String, trim: true },
          provider: { type: String, trim: true },
          providerOrderId: { type: String, trim: true },
          providerPaymentId: { type: String, trim: true },
          planCode: { type: String, required: true },
          planName: { type: String, required: true },
          amount: { type: Number, required: true },
          currency: { type: String, default: 'INR' },
          startDate: { type: Date, required: true },
          expiryDate: { type: Date, required: true },
          activatedAt: { type: Date, required: true },
          source: {
            type: String,
            enum: ['CHECKOUT_VERIFY', 'WEBHOOK', 'RECONCILIATION', 'ADMIN'],
            default: 'CHECKOUT_VERIFY',
          },
        },
      ],
      default: [],
    },
    lastReminderSentAt: { type: Date },
    nextReminderDate: { type: Date },
    billingPeriodKey: { type: String, trim: true, maxlength: 120 },
    sentReminderKeys: { type: [String], default: [] },
    autoRenew: { type: Boolean, default: false },
    assignedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    notes: { type: String, trim: true, maxlength: 400 },
    cancelledAt: { type: Date },
    cancellationReason: { type: String, trim: true, maxlength: 300 },
    expiryNotifiedAt: { type: Date },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.SUBSCRIPTIONS,
  }
);

subscriptionSchema.index({ restaurantId: 1, status: 1 });
subscriptionSchema.index({ status: 1, expiryDate: 1 });
subscriptionSchema.index({ status: 1, endDate: 1 });

export const Subscription = mongoose.model<ISubscription>('Subscription', subscriptionSchema);
