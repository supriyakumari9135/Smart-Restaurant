import { z } from 'zod';
import { PAYMENT_STATUSES } from '../../models/order.model';

export const generateBillSchema = z.object({
  tableSessionId: z.string().trim().min(1, 'tableSessionId is required'),
  discountAmount: z.coerce.number().min(0).max(1000000).optional(),
  notes: z.string().trim().max(400).optional(),
});

export const settleCashBillSchema = z.object({
  amount: z.coerce.number().positive('Settlement amount must be greater than zero').optional(),
  discountAmount: z.coerce.number().min(0).max(1000000).optional(),
  notes: z.string().trim().max(400).optional(),
});

export const listBillsQuerySchema = z.object({
  paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  status: z.enum(['OPEN', 'PAID', 'VOID']).optional(),
  tableId: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
