import { z } from 'zod';

export const analyticsRangeQuerySchema = z.object({
  range: z.enum(['today', 'yesterday', '7d', '30d', 'custom']).default('7d'),
  startDate: z.string().trim().optional(),
  endDate: z.string().trim().optional(),
});
