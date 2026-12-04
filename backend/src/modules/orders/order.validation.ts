import { z } from 'zod';

const objectIdString = z.string().trim().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier format');

export const selectedAddonInputSchema = z.object({
  addonGroupId: objectIdString,
  optionIds: z.array(objectIdString).max(50),
});

export const orderItemInputSchema = z.object({
  menuItemId: objectIdString,
  variantId: objectIdString.optional(),
  quantity: z
    .number({ message: 'Quantity is required' })
    .int('Quantity must be a whole number')
    .min(1, 'Minimum quantity is 1')
    .max(50, 'Maximum quantity per line is 50'),
  selectedAddons: z.array(selectedAddonInputSchema).max(20).default([]),
  specialInstructions: z.string().trim().max(300).optional(),
});

export const createPublicOrderSchema = z.object({
  qrToken: z.string().trim().min(16, 'Valid QR token is required').max(256),
  items: z
    .array(orderItemInputSchema)
    .min(1, 'Cart cannot be empty')
    .max(50, 'Maximum 50 distinct cart items allowed per order'),
  customerName: z.string().trim().max(100).optional(),
  customerPhone: z.string().trim().max(30).optional(),
  specialInstructions: z.string().trim().max(500).optional(),
  idempotencyKey: z
    .string()
    .trim()
    .min(8, 'Idempotency key must be at least 8 characters')
    .max(128, 'Idempotency key too long'),
});

export type CreatePublicOrderInput = z.infer<typeof createPublicOrderSchema>;
export type OrderItemInput = z.infer<typeof orderItemInputSchema>;
export type SelectedAddonInput = z.infer<typeof selectedAddonInputSchema>;

export const updateOrderStatusSchema = z.object({
  status: z.enum(['RECEIVED', 'PREPARING', 'READY', 'SERVED', 'CANCELLED']),
  note: z.string().trim().max(240).optional(),
  cancelReason: z.string().trim().max(240).optional(),
});

export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;
