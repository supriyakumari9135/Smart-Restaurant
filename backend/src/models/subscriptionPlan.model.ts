import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export const SUBSCRIPTION_PLAN_CODES = ['TRIAL', 'STARTER', 'GROWTH', 'ENTERPRISE'] as const;
export type SubscriptionPlanCode = (typeof SUBSCRIPTION_PLAN_CODES)[number];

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
  monthlyPrice: number;
  yearlyPrice: number;
  currency: string;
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
    monthlyPrice: { type: Number, required: true, min: 0 },
    yearlyPrice: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'USD', trim: true, maxlength: 10 },
    limits: {
      maxStaffAccounts: { type: Number, required: true, min: 1, default: 10 },
      maxTables: { type: Number, required: true, min: 1, default: 25 },
      maxMenuItems: { type: Number, required: true, min: 1, default: 150 },
      maxBranches: { type: Number, required: true, min: 1, default: 1 },
      maxMonthlyOrders: { type: Number, min: 1, default: 10000 },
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

export const SubscriptionPlan = mongoose.model<ISubscriptionPlan>(
  'SubscriptionPlan',
  subscriptionPlanSchema
);
