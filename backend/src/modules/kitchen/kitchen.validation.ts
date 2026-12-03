import { z } from 'zod';
import { KITCHEN_PRIORITIES } from '../../models/order.model';

export const kitchenDelaySchema = z.object({
  isDelayed: z.boolean().default(true),
  delayMinutes: z.coerce.number().int().min(1).max(240).optional(),
  delayReason: z.string().trim().max(240).optional(),
});

export const kitchenPrioritySchema = z.object({
  priority: z.enum(KITCHEN_PRIORITIES),
});

export const kitchenNotesSchema = z.object({
  internalNotes: z.string().trim().max(500),
});
