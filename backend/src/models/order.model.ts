import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';
import { IOrderItemSnapshot, orderItemSnapshotSchema } from './orderItem.model';

export const ORDER_TYPES = ['DINE_IN'] as const;
export type OrderType = (typeof ORDER_TYPES)[number];

export const ORDER_STATUSES = [
  'RECEIVED',
  'PREPARING',
  'READY',
  'SERVED',
  'CANCELLED',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_SOURCES = ['QR'] as const;
export type OrderSource = (typeof ORDER_SOURCES)[number];

export const PAYMENT_STATUSES = [
  'UNPAID',
  'PENDING',
  'PARTIALLY_PAID',
  'PAID',
  'FAILED',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const KITCHEN_PRIORITIES = ['NORMAL', 'HIGH', 'URGENT'] as const;
export type KitchenPriority = (typeof KITCHEN_PRIORITIES)[number];

export interface IKitchenMetadata {
  acceptedAt?: Date;
  acceptedBy?: mongoose.Types.ObjectId;
  startedAt?: Date;
  readyAt?: Date;
  servedAt?: Date;
  cancelledAt?: Date;
  cancelReason?: string;
  priority: KitchenPriority;
  isDelayed: boolean;
  delayMinutes?: number;
  delayReason?: string;
  internalNotes?: string;
}

export interface IOrderStatusHistoryEntry {
  status: OrderStatus;
  changedAt: Date;
  note?: string;
  changedBy?: mongoose.Types.ObjectId;
}

export interface IOrder extends Document {
  _id: mongoose.Types.ObjectId;
  orderNumber: string;
  restaurantId: mongoose.Types.ObjectId;
  tableId: mongoose.Types.ObjectId;
  tableNumberSnapshot: string;
  tableDisplayNameSnapshot: string;
  tableSessionId: mongoose.Types.ObjectId;
  customerName?: string;
  customerPhone?: string;
  orderType: OrderType;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  billId?: mongoose.Types.ObjectId;
  kitchen: IKitchenMetadata;
  items: IOrderItemSnapshot[];
  subtotal: number;
  subtotalMinor: number;
  taxAmount: number;
  taxAmountMinor: number;
  taxRatePercent: number;
  serviceCharge: number;
  serviceChargeMinor: number;
  serviceChargePercent: number;
  discountAmount: number;
  discountAmountMinor: number;
  totalAmount: number;
  totalAmountMinor: number;
  currency: string;
  specialInstructions?: string;
  idempotencyKey: string;
  requestFingerprint: string;
  orderAccessTokenHash: string;
  orderAccessTokenCiphertext: string;
  source: OrderSource;
  statusHistory: IOrderStatusHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const statusHistorySchema = new Schema<IOrderStatusHistoryEntry>(
  {
    status: {
      type: String,
      enum: ORDER_STATUSES,
      required: true,
    },
    changedAt: {
      type: Date,
      default: () => new Date(),
      required: true,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 240,
    },
    changedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { _id: false }
);

const kitchenMetadataSchema = new Schema<IKitchenMetadata>(
  {
    acceptedAt: { type: Date },
    acceptedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    startedAt: { type: Date },
    readyAt: { type: Date },
    servedAt: { type: Date },
    cancelledAt: { type: Date },
    cancelReason: { type: String, trim: true, maxlength: 240 },
    priority: {
      type: String,
      enum: KITCHEN_PRIORITIES,
      default: 'NORMAL',
      required: true,
    },
    isDelayed: { type: Boolean, default: false },
    delayMinutes: { type: Number, min: 1, max: 300 },
    delayReason: { type: String, trim: true, maxlength: 240 },
    internalNotes: { type: String, trim: true, maxlength: 500 },
  },
  { _id: false }
);

const orderSchema = new Schema<IOrder>(
  {
    orderNumber: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
    },
    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
    },
    tableId: {
      type: Schema.Types.ObjectId,
      ref: 'Table',
      required: true,
    },
    tableNumberSnapshot: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30,
    },
    tableDisplayNameSnapshot: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    tableSessionId: {
      type: Schema.Types.ObjectId,
      ref: 'TableSession',
      required: true,
    },
    customerName: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    customerPhone: {
      type: String,
      trim: true,
      maxlength: 30,
    },
    orderType: {
      type: String,
      enum: ORDER_TYPES,
      default: 'DINE_IN',
      required: true,
    },
    status: {
      type: String,
      enum: ORDER_STATUSES,
      default: 'RECEIVED',
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: 'UNPAID',
      required: true,
    },
    billId: {
      type: Schema.Types.ObjectId,
      ref: 'Bill',
    },
    kitchen: {
      type: kitchenMetadataSchema,
      default: () => ({ priority: 'NORMAL', isDelayed: false }),
    },
    items: {
      type: [orderItemSnapshotSchema],
      required: true,
      validate: {
        validator: (val: IOrderItemSnapshot[]) => Array.isArray(val) && val.length > 0,
        message: 'Order must contain at least one item snapshot',
      },
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
    subtotalMinor: {
      type: Number,
      required: true,
      min: 0,
    },
    taxAmount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    taxAmountMinor: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    taxRatePercent: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    serviceCharge: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    serviceChargeMinor: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    serviceChargePercent: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    discountAmount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    discountAmountMinor: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    totalAmountMinor: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      required: true,
      default: 'INR',
      trim: true,
      maxlength: 10,
    },
    specialInstructions: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    idempotencyKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 128,
    },
    requestFingerprint: {
      type: String,
      required: true,
      select: false,
    },
    orderAccessTokenHash: {
      type: String,
      required: true,
      select: false,
    },
    orderAccessTokenCiphertext: {
      type: String,
      required: true,
      select: false,
    },
    source: {
      type: String,
      enum: ORDER_SOURCES,
      default: 'QR',
      required: true,
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: () => [{ status: 'RECEIVED', changedAt: new Date() }],
    },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.ORDERS,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.orderAccessTokenHash;
        delete ret.orderAccessTokenCiphertext;
        delete ret.requestFingerprint;
        return ret;
      },
    },
  }
);

orderSchema.index({ restaurantId: 1, createdAt: -1 });
orderSchema.index({ restaurantId: 1, createdAt: -1, status: 1 });
orderSchema.index({ restaurantId: 1, status: 1, createdAt: -1 });
orderSchema.index({ tableSessionId: 1, createdAt: -1 });
orderSchema.index({ restaurantId: 1, orderNumber: 1 }, { unique: true });
orderSchema.index({ restaurantId: 1, idempotencyKey: 1 }, { unique: true });
orderSchema.index({ orderAccessTokenHash: 1 }, { unique: true });

export const Order = mongoose.model<IOrder>('Order', orderSchema);
