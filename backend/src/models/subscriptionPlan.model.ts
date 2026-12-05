import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export const ACTIVE_PAID_PLAN_CODES = ['MONTHLY', 'SIX_MONTHS'] as const;
export type ActivePaidPlanCode = (typeof ACTIVE_PAID_PLAN_CODES)[number];

export const SUBSCRIPTION_PLAN_CODES = [
  'MONTHLY',
  'SIX_MONTHS',
  'TRIAL',
  'STARTER',
  'GROWTH',
  'ENTERPRISE',
] as const;
export type SubscriptionPlanCode = (typeof SUBSCRIPTION_PLAN_CODES)[number];

export const PLAN_BILLING_INTERVALS = ['MONTHLY', 'SIX_MONTHS', 'TRIAL'] as const;
export type PlanBillingInterval = (typeof PLAN_BILLING_INTERVALS)[number];

export interface ISubscriptionPlanLimits {
  maxStaffAccounts: number;
  maxTables: number;
  maxMenuItems: number;
  maxBranches: number;
  maxMonthlyOrders?: number;
  analyticsEnabled: boolean;
  onlinePaymentsEnabled: boolean;
}

export interface ISubscriptionPlan extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  code: SubscriptionPlanCode;
  description?: string;
  amount: number;
  amountPaise: number;
  effectiveMonthlyAmount: number;
  effectiveMonthlyPaise: number;
  billingDurationMonths: number;
  billingInterval: PlanBillingInterval;
  monthlyPrice: number;
  yearlyPrice: number;
  currency: string;
  isBestValue: boolean;
  limits: ISubscriptionPlanLimits;
  features: string[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const subscriptionPlanSchema = new Schema<ISubscriptionPlan>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    code: {
      type: String,
      enum: SUBSCRIPTION_PLAN_CODES,
      required: true,
      unique: true,
    },
    description: { type: String, trim: true, maxlength: 400 },
    amount: { type: Number, required: true, min: 0, default: 299 },
    amountPaise: { type: Number, required: true, min: 0, default: 29900 },
    effectiveMonthlyAmount: { type: Number, required: true, min: 0, default: 299 },
    effectiveMonthlyPaise: { type: Number, required: true, min: 0, default: 29900 },
    billingDurationMonths: { type: Number, required: true, min: 0, default: 1 },
    billingInterval: {
      type: String,
      enum: PLAN_BILLING_INTERVALS,
      default: 'MONTHLY',
      required: true,
    },
    monthlyPrice: { type: Number, required: true, min: 0, default: 299 },
    yearlyPrice: { type: Number, required: true, min: 0, default: 1194 },
    currency: { type: String, default: 'INR', trim: true, maxlength: 10 },
    isBestValue: { type: Boolean, default: false },
    limits: {
      maxStaffAccounts: { type: Number, required: true, min: 1, default: 100000 },
      maxTables: { type: Number, required: true, min: 1, default: 100000 },
      maxMenuItems: { type: Number, required: true, min: 1, default: 100000 },
      maxBranches: { type: Number, required: true, min: 1, default: 100 },
      maxMonthlyOrders: { type: Number, min: 1, default: 1000000 },
      analyticsEnabled: { type: Boolean, default: true },
      onlinePaymentsEnabled: { type: Boolean, default: true },
    },
    features: { type: [String], default: [] },
    isActive: { type: Boolean, default: true, required: true },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.SUBSCRIPTION_PLANS,
  }
);

subscriptionPlanSchema.index({ isActive: 1, amount: 1 });

export const SubscriptionPlan = mongoose.model<ISubscriptionPlan>(
  'SubscriptionPlan',
  subscriptionPlanSchema
);
