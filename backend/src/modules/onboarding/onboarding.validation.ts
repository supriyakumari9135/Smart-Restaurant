import { z } from 'zod';

export const createOnboardingRestaurantSchema = z.object({
  name: z.string().trim().min(2, 'Restaurant name must be at least 2 characters').max(140),
  email: z.string().trim().email('Please provide a valid restaurant email'),
  phone: z.string().trim().min(7, 'Contact number must be at least 7 digits').max(30),
  restaurantType: z.string().trim().min(2, 'Restaurant type is required').max(80),
  address: z.object({
    street: z.string().trim().min(3, 'Street address is required').max(200),
    city: z.string().trim().min(2, 'City is required').max(100),
    state: z.string().trim().min(2, 'State / Province is required').max(100),
    postalCode: z.string().trim().min(2, 'Postal code is required').max(30),
    country: z.string().trim().min(2, 'Country is required').max(100),
  }),
  tableCount: z.coerce.number().int().min(1).max(1000).optional(),
  description: z.string().trim().max(600).optional(),
  logo: z.string().trim().max(500).optional(),
  submitForReview: z.boolean().optional(),
});

export const updateRestaurantProfileSchema = createOnboardingRestaurantSchema.partial();

export type CreateOnboardingRestaurantInput = z.infer<typeof createOnboardingRestaurantSchema>;
export type UpdateRestaurantProfileInput = z.infer<typeof updateRestaurantProfileSchema>;
