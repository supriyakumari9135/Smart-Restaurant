import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export interface IWebhookEvent extends Document {
  _id: mongoose.Types.ObjectId;
  provider: 'RAZORPAY' | 'CASHFREE';
  eventId: string;
  eventType: string;
  providerOrderId?: string;
  providerPaymentId?: string;
  restaurantId?: mongoose.Types.ObjectId;
  processingResult: 'PROCESSED' | 'FAILED' | 'IGNORED';
  processedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const webhookEventSchema = new Schema<IWebhookEvent>(
  {
    provider: { type: String, enum: ['RAZORPAY', 'CASHFREE'], required: true },
    eventId: { type: String, required: true, trim: true, maxlength: 180 },
    eventType: { type: String, required: true, trim: true, maxlength: 80 },
    providerOrderId: { type: String, trim: true, maxlength: 140 },
    providerPaymentId: { type: String, trim: true, maxlength: 140 },
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant' },
    processingResult: {
      type: String,
      enum: ['PROCESSED', 'FAILED', 'IGNORED'],
      default: 'PROCESSED',
      required: true,
    },
    processedAt: { type: Date, default: () => new Date(), required: true },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.WEBHOOK_EVENTS,
  }
);

webhookEventSchema.index({ provider: 1, eventId: 1 }, { unique: true });
webhookEventSchema.index({ providerOrderId: 1, createdAt: -1 });

export const WebhookEvent = mongoose.model<IWebhookEvent>('WebhookEvent', webhookEventSchema);
