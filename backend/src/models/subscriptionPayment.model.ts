import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';
import { ActivePaidPlanCode } from './subscriptionPlan.model';

export const SUBSCRIPTION_PAYMENT_PROVIDERS = ['RAZORPAY', 'CASHFREE', 'MANUAL'] as const;
export type SubscriptionPaymentProvider = (typeof SUBSCRIPTION_PAYMENT_PROVIDERS)[number];

export const SUBSCRIPTION_PAYMENT_STATUSES = ['PENDING', 'PAID', 'FAILED', 'REFUNDED'] as const;
export type SubscriptionPaymentStatus = (typeof SUBSCRIPTION_PAYMENT_STATUSES)[number];

export const VERIFICATION_STATUSES = ['UNVERIFIED', 'VERIFIED', 'FAILED', 'RECONCILED'] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export interface ISubscriptionPayment extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  subscriptionId?: mongoose.Types.ObjectId;
  internalPaymentReference?: string;
  planCode: ActivePaidPlanCode;
  planName: string;
  billingDurationMonths: number;
  amount: number;
  amountPaise: number;
  currency: string;
  provider: SubscriptionPaymentProvider;
  providerOrderId?: string;
  providerPaymentId?: string;
  providerSignature?: string;
  status: SubscriptionPaymentStatus;
  verificationStatus: VerificationStatus;
  idempotencyKey: string;
  processedWebhookEventIds: string[];
  failureReason?: string;
  paidAt?: Date;
  lastReconciledAt?: Date;
  reconciliationAttempts: number;
  createdBy?: mongoose.Types.ObjectId;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const subscriptionPaymentSchema = new Schema<ISubscriptionPayment>(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    subscriptionId: { type: Schema.Types.ObjectId, ref: 'Subscription' },
    internalPaymentReference: { type: String, trim: true, maxlength: 80 },
    planCode: { type: String, enum: ['MONTHLY', 'SIX_MONTHS'], required: true },
    planName: { type: String, required: true, trim: true, maxlength: 100 },
    billingDurationMonths: { type: Number, required: true, min: 1 },
    amount: { type: Number, required: true, min: 0 },
    amountPaise: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, default: 'INR', trim: true, maxlength: 10 },
    provider: {
      type: String,
      enum: SUBSCRIPTION_PAYMENT_PROVIDERS,
      required: true,
    },
    providerOrderId: { type: String, trim: true, maxlength: 140 },
    providerPaymentId: { type: String, trim: true, maxlength: 140 },
    providerSignature: { type: String, select: false },
    status: {
      type: String,
      enum: SUBSCRIPTION_PAYMENT_STATUSES,
      default: 'PENDING',
      required: true,
    },
    verificationStatus: {
      type: String,
      enum: VERIFICATION_STATUSES,
      default: 'UNVERIFIED',
      required: true,
    },
    idempotencyKey: { type: String, required: true, trim: true, maxlength: 128 },
    processedWebhookEventIds: { type: [String], default: [] },
    failureReason: { type: String, trim: true, maxlength: 300 },
    paidAt: { type: Date },
    lastReconciledAt: { type: Date },
    reconciliationAttempts: { type: Number, default: 0, min: 0 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    notes: { type: String, trim: true, maxlength: 300 },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.SUBSCRIPTION_PAYMENTS,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.providerSignature;
        return ret;
      },
    },
  }
);

subscriptionPaymentSchema.index({ restaurantId: 1, createdAt: -1 });
subscriptionPaymentSchema.index({ restaurantId: 1, idempotencyKey: 1 }, { unique: true });
subscriptionPaymentSchema.index({ internalPaymentReference: 1 }, { unique: true, sparse: true });
subscriptionPaymentSchema.index({ providerOrderId: 1 }, { unique: true, sparse: true });
subscriptionPaymentSchema.index({ providerPaymentId: 1 }, { unique: true, sparse: true });
subscriptionPaymentSchema.index({ status: 1, createdAt: -1 });

export const SubscriptionPayment = mongoose.model<ISubscriptionPayment>(
  'SubscriptionPayment',
  subscriptionPaymentSchema
);
