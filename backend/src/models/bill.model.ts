import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';
import { PAYMENT_STATUSES, PaymentStatus } from './order.model';

export const BILL_LIFECYCLE_STATUSES = ['OPEN', 'PAID', 'VOID'] as const;
export type BillLifecycleStatus = (typeof BILL_LIFECYCLE_STATUSES)[number];

export interface IBillLineItem {
  orderId: mongoose.Types.ObjectId;
  orderNumber: string;
  itemName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

const billLineItemSchema = new Schema<IBillLineItem>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
    orderNumber: { type: String, required: true, trim: true },
    itemName: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

export interface IBill extends Document {
  _id: mongoose.Types.ObjectId;
  billNumber: string;
  restaurantId: mongoose.Types.ObjectId;
  tableId: mongoose.Types.ObjectId;
  tableNumberSnapshot: string;
  tableDisplayNameSnapshot: string;
  tableSessionId: mongoose.Types.ObjectId;
  orderIds: mongoose.Types.ObjectId[];
  orderNumbers: string[];
  lineItems: IBillLineItem[];
  subtotal: number;
  subtotalMinor: number;
  taxRatePercent: number;
  taxAmount: number;
  taxAmountMinor: number;
  serviceChargePercent: number;
  serviceCharge: number;
  serviceChargeMinor: number;
  discountAmount: number;
  discountAmountMinor: number;
  totalAmount: number;
  totalAmountMinor: number;
  paidAmount: number;
  paidAmountMinor: number;
  refundedAmount: number;
  refundedAmountMinor: number;
  currency: string;
  paymentStatus: PaymentStatus;
  status: BillLifecycleStatus;
  notes?: string;
  createdBy?: mongoose.Types.ObjectId;
  settledBy?: mongoose.Types.ObjectId;
  settledAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const billSchema = new Schema<IBill>(
  {
    billNumber: { type: String, required: true, trim: true, maxlength: 40 },
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    tableId: { type: Schema.Types.ObjectId, ref: 'Table', required: true },
    tableNumberSnapshot: { type: String, required: true, trim: true, maxlength: 30 },
    tableDisplayNameSnapshot: { type: String, required: true, trim: true, maxlength: 80 },
    tableSessionId: { type: Schema.Types.ObjectId, ref: 'TableSession', required: true },
    orderIds: [{ type: Schema.Types.ObjectId, ref: 'Order', required: true }],
    orderNumbers: [{ type: String, trim: true }],
    lineItems: { type: [billLineItemSchema], default: [] },
    subtotal: { type: Number, required: true, min: 0 },
    subtotalMinor: { type: Number, required: true, min: 0 },
    taxRatePercent: { type: Number, required: true, default: 0, min: 0 },
    taxAmount: { type: Number, required: true, default: 0, min: 0 },
    taxAmountMinor: { type: Number, required: true, default: 0, min: 0 },
    serviceChargePercent: { type: Number, required: true, default: 0, min: 0 },
    serviceCharge: { type: Number, required: true, default: 0, min: 0 },
    serviceChargeMinor: { type: Number, required: true, default: 0, min: 0 },
    discountAmount: { type: Number, required: true, default: 0, min: 0 },
    discountAmountMinor: { type: Number, required: true, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    totalAmountMinor: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, required: true, default: 0, min: 0 },
    paidAmountMinor: { type: Number, required: true, default: 0, min: 0 },
    refundedAmount: { type: Number, required: true, default: 0, min: 0 },
    refundedAmountMinor: { type: Number, required: true, default: 0, min: 0 },
    currency: { type: String, required: true, default: 'INR', trim: true, maxlength: 10 },
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: 'UNPAID',
      required: true,
    },
    status: {
      type: String,
      enum: BILL_LIFECYCLE_STATUSES,
      default: 'OPEN',
      required: true,
    },
    notes: { type: String, trim: true, maxlength: 300 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    settledBy: { type: Schema.Types.ObjectId, ref: 'User' },
    settledAt: { type: Date },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.BILLS,
  }
);

billSchema.index({ restaurantId: 1, createdAt: -1 });
billSchema.index({ restaurantId: 1, billNumber: 1 }, { unique: true });
billSchema.index({ restaurantId: 1, tableSessionId: 1, status: 1 });
billSchema.index({ restaurantId: 1, paymentStatus: 1, createdAt: -1 });

export const Bill = mongoose.model<IBill>('Bill', billSchema);
