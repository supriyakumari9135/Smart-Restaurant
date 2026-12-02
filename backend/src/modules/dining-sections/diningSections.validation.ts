import { z } from 'zod';

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a 6-digit hex code')
  .default('#2563EB');

export const createDiningSectionSchema = z.object({
  name: z.string().trim().min(2, 'Section name must be at least 2 characters').max(80),
  description: z.string().trim().max(300).optional(),
  floor: z.string().trim().min(1, 'Floor is required').max(60).default('Ground Floor'),
  color: hexColorSchema,
  displayOrder: z.coerce.number().int().min(0).default(0),
});

export const updateDiningSectionSchema = createDiningSectionSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const updateDiningSectionStatusSchema = z.object({
  isActive: z.boolean(),
});

export type CreateDiningSectionInput = z.infer<typeof createDiningSectionSchema>;
export type UpdateDiningSectionInput = z.infer<typeof updateDiningSectionSchema>;
