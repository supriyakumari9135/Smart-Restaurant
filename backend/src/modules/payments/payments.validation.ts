import { z } from 'zod';
import { PAYMENT_STATUSES } from '../../models/order.model';
import { PAYMENT_PROVIDERS } from '../../models/payment.model';

export const createPaymentIntentSchema = z.object({
  billId: z.string().trim().min(1, 'billId is required'),
  provider: z.enum(['RAZORPAY', 'CASHFREE']),
  idempotencyKey: z.string().trim().min(8).max(120),
});

export const verifyPaymentSchema = z
  .object({
    paymentId: z.string().trim().min(1).optional(),
    provider: z.enum(['RAZORPAY', 'CASHFREE']).default('RAZORPAY'),
    providerOrderId: z.string().trim().min(1).optional(),
    providerPaymentId: z.string().trim().min(1).optional(),
    providerSignature: z.string().trim().min(16).optional(),
    razorpay_order_id: z.string().trim().min(1).optional(),
    razorpay_payment_id: z.string().trim().min(1).optional(),
    razorpay_signature: z.string().trim().min(16).optional(),
  })
  .refine(
    (data) =>
      Boolean(data.providerOrderId || data.razorpay_order_id) &&
      Boolean(data.providerPaymentId || data.razorpay_payment_id) &&
      Boolean(data.providerSignature || data.razorpay_signature),
    {
      message: 'orderId, paymentId, and signature are required',
    }
  );

export const listPaymentsQuerySchema = z.object({
  provider: z.enum(PAYMENT_PROVIDERS).optional(),
  status: z.enum(PAYMENT_STATUSES).optional(),
  billId: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const refundPaymentSchema = z.object({
  amount: z.coerce.number().positive('Refund amount must be positive').optional(),
  reason: z.string().trim().min(2, 'Refund reason is required').max(300),
});
