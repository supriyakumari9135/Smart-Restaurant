import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';
import { PAYMENT_STATUSES, PaymentStatus } from './order.model';

export const PAYMENT_PROVIDERS = ['CASH', 'RAZORPAY', 'CASHFREE'] as const;
export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number];

export interface IPayment extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  billId: mongoose.Types.ObjectId;
  tableSessionId: mongoose.Types.ObjectId;
  orderIds: mongoose.Types.ObjectId[];
  provider: PaymentProvider;
  providerOrderId?: string;
  providerPaymentId?: string;
  providerSignature?: string;
  amount: number;
  amountMinor: number;
  refundedAmount: number;
  refundedAmountMinor: number;
  refundReason?: string;
  currency: string;
  status: PaymentStatus;
  idempotencyKey: string;
  processedWebhookEventIds: string[];
  failureReason?: string;
  recordedBy?: mongoose.Types.ObjectId;
  verifiedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    billId: { type: Schema.Types.ObjectId, ref: 'Bill', required: true },
    tableSessionId: { type: Schema.Types.ObjectId, ref: 'TableSession', required: true },
    orderIds: [{ type: Schema.Types.ObjectId, ref: 'Order' }],
    provider: { type: String, enum: PAYMENT_PROVIDERS, required: true },
    providerOrderId: { type: String, trim: true, maxlength: 140 },
    providerPaymentId: { type: String, trim: true, maxlength: 140 },
    providerSignature: { type: String, select: false },
    amount: { type: Number, required: true, min: 0 },
    amountMinor: { type: Number, required: true, min: 0 },
    refundedAmount: { type: Number, required: true, default: 0, min: 0 },
    refundedAmountMinor: { type: Number, required: true, default: 0, min: 0 },
    refundReason: { type: String, trim: true, maxlength: 240 },
    currency: { type: String, required: true, default: 'INR', trim: true, maxlength: 10 },
    status: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: 'PENDING',
      required: true,
    },
    idempotencyKey: { type: String, required: true, trim: true, maxlength: 128 },
    processedWebhookEventIds: { type: [String], default: [] },
    failureReason: { type: String, trim: true, maxlength: 300 },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: { type: Date },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.PAYMENTS,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.providerSignature;
        return ret;
      },
    },
  }
);

paymentSchema.index({ restaurantId: 1, createdAt: -1 });
paymentSchema.index({ restaurantId: 1, billId: 1 });
paymentSchema.index({ restaurantId: 1, idempotencyKey: 1 }, { unique: true });
paymentSchema.index({ providerOrderId: 1 }, { sparse: true });

export const Payment = mongoose.model<IPayment>('Payment', paymentSchema);
