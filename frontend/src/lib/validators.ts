import { z } from 'zod';
import { INVITABLE_STAFF_ROLES } from '@/constants/roles';

export const emailSchema = z
  .string()
  .trim()
  .min(1, 'Email is required')
  .email('Enter a valid email address');

export const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password cannot exceed 128 characters')
  .regex(/[a-z]/, 'Include at least one lowercase letter')
  .regex(/[A-Z]/, 'Include at least one uppercase letter')
  .regex(/[0-9]/, 'Include at least one number')
  .regex(/[^A-Za-z0-9]/, 'Include at least one special character');

export const loginFormSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean().default(false),
});

export const registerFormSchema = z
  .object({
    name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
    restaurantName: z
      .string()
      .trim()
      .max(120, 'Restaurant name cannot exceed 120 characters')
      .optional(),
    email: emailSchema,
    phone: z.string().trim().min(7, 'Enter a valid phone number').max(25),
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
    acceptTerms: z.boolean().refine((val) => val === true, {
      message: 'You must accept the Terms & Conditions',
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export const forgotPasswordFormSchema = z.object({
  email: emailSchema,
});

export const resetPasswordFormSchema = z
  .object({
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export const changePasswordFormSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export const onboardingStep1Schema = z.object({
  name: z.string().trim().min(2, 'Restaurant name is required').max(140),
  email: emailSchema,
  phone: z.string().trim().min(7, 'Contact number is required').max(30),
  restaurantType: z.string().trim().min(2, 'Restaurant type is required').max(80),
});

export const onboardingStep2Schema = z.object({
  street: z.string().trim().min(3, 'Street address is required').max(200),
  city: z.string().trim().min(2, 'City is required').max(100),
  state: z.string().trim().min(2, 'State / Province is required').max(100),
  postalCode: z.string().trim().min(2, 'Postal code is required').max(30),
  country: z.string().trim().min(2, 'Country is required').max(100),
});

export const onboardingStep3Schema = z.object({
  tableCount: z.string().trim().optional(),
  description: z.string().trim().max(600).optional(),
  logo: z.string().trim().max(500).optional(),
});

export const inviteStaffFormSchema = z.object({
  staffName: z.string().trim().max(120).optional(),
  email: emailSchema,
  role: z.enum(INVITABLE_STAFF_ROLES),
  message: z.string().trim().max(500).optional(),
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;
export type RegisterFormValues = z.infer<typeof registerFormSchema>;
export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordFormSchema>;
export type ResetPasswordFormValues = z.infer<typeof resetPasswordFormSchema>;
export type ChangePasswordFormValues = z.infer<typeof changePasswordFormSchema>;
export type OnboardingStep1Values = z.infer<typeof onboardingStep1Schema>;
export type OnboardingStep2Values = z.infer<typeof onboardingStep2Schema>;
export type OnboardingStep3Values = z.infer<typeof onboardingStep3Schema>;
export type InviteStaffFormValues = z.infer<typeof inviteStaffFormSchema>;
