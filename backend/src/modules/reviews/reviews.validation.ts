import { z } from 'zod';

export const itemRatingEntrySchema = z.object({
  menuItemId: z.string().trim().min(1),
  rating: z.coerce.number().int().min(1).max(5),
});

export const createPublicReviewSchema = z.object({
  qrToken: z.string().trim().min(10, 'Valid table QR token is required'),
  customerName: z.string().trim().max(80).optional(),
  overallRating: z.coerce.number().int().min(1).max(5),
  foodRating: z.coerce.number().int().min(1).max(5).optional(),
  serviceRating: z.coerce.number().int().min(1).max(5).optional(),
  cleanlinessRating: z.coerce.number().int().min(1).max(5).optional(),
  ambienceRating: z.coerce.number().int().min(1).max(5).optional(),
  comment: z.string().trim().max(1000).optional(),
  itemRatings: z.array(itemRatingEntrySchema).max(50).optional(),
});

export const createPublicOrderReviewSchema = z.object({
  customerName: z.string().trim().max(80).optional(),
  overallRating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
  itemRatings: z.array(itemRatingEntrySchema).max(50).optional(),
});

export const listReviewsQuerySchema = z.object({
  rating: z.coerce.number().int().min(1).max(5).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const respondToReviewSchema = z.object({
  text: z.string().trim().min(2, 'Response text is required').max(600),
});
