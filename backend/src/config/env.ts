import crypto from 'crypto';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const emptyStringToUndefined = (value: unknown): unknown => {
  if (typeof value === 'string' && value.trim() === '') {
    return undefined;
  }
  return value;
};

const optionalNonEmptyString = z.preprocess(emptyStringToUndefined, z.string().trim().optional());

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    MONGODB_URI: z.preprocess(
      emptyStringToUndefined,
      z
        .string()
        .trim()
        .refine(
          (uri) => uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://'),
          'MONGODB_URI must start with mongodb:// or mongodb+srv://'
        )
        .optional()
    ),
    CLIENT_URL: z.preprocess(emptyStringToUndefined, z.string().trim().optional()),
    JWT_ACCESS_SECRET: z.preprocess(
      emptyStringToUndefined,
      z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 characters').optional()
    ),
    JWT_REFRESH_SECRET: z.preprocess(
      emptyStringToUndefined,
      z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 characters').optional()
    ),
    JWT_ACCESS_EXPIRES_IN: z.preprocess(emptyStringToUndefined, z.string().trim().default('15m')),
    JWT_REFRESH_EXPIRES_IN: z.preprocess(emptyStringToUndefined, z.string().trim().default('7d')),
    COOKIE_SECRET: z.preprocess(
      emptyStringToUndefined,
      z.string().min(16, 'COOKIE_SECRET must be at least 16 characters').optional()
    ),
    EMAIL_PROVIDER: z
      .preprocess(emptyStringToUndefined, z.enum(['preview', 'smtp', 'disabled']).default('preview')),
    EMAIL_FROM: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().default('no-reply@restroonly.co.in')
    ),
    EMAIL_API_KEY: optionalNonEmptyString,
    EMAIL_VERIFICATION_URL: z.preprocess(
      emptyStringToUndefined,
      z.string().url().default('https://www.restroonly.co.in/verify-email')
    ),
    PASSWORD_RESET_URL: z.preprocess(
      emptyStringToUndefined,
      z.string().url().default('https://www.restroonly.co.in/reset-password')
    ),
    INVITATION_ACCEPT_URL: z.preprocess(
      emptyStringToUndefined,
      z.string().url().default('https://www.restroonly.co.in/accept-invitation')
    ),
    PUBLIC_QR_BASE_URL: z.preprocess(
      emptyStringToUndefined,
      z.string().url().default('https://www.restroonly.co.in')
    ),
    CLOUDINARY_CLOUD_NAME: optionalNonEmptyString,
    CLOUDINARY_API_KEY: optionalNonEmptyString,
    CLOUDINARY_API_SECRET: optionalNonEmptyString,
    PAYMENT_PROVIDER: z
      .preprocess(emptyStringToUndefined, z.enum(['razorpay', 'cashfree', 'none']).default('none')),
    RAZORPAY_KEY_ID: optionalNonEmptyString,
    RAZORPAY_KEY_SECRET: optionalNonEmptyString,
    RAZORPAY_WEBHOOK_SECRET: optionalNonEmptyString,
    CASHFREE_APP_ID: optionalNonEmptyString,
    CASHFREE_SECRET_KEY: optionalNonEmptyString,
    CASHFREE_WEBHOOK_SECRET: optionalNonEmptyString,
    CASHFREE_ENV: z.preprocess(emptyStringToUndefined, z.enum(['sandbox', 'production']).default('sandbox')),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production') {
      if (!data.MONGODB_URI) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['MONGODB_URI'],
          message: 'MONGODB_URI is required in production',
        });
      }
      if (!data.JWT_ACCESS_SECRET || data.JWT_ACCESS_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_ACCESS_SECRET'],
          message: 'JWT_ACCESS_SECRET (min 32 chars) is required in production',
        });
      }
      if (!data.JWT_REFRESH_SECRET || data.JWT_REFRESH_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_REFRESH_SECRET'],
          message: 'JWT_REFRESH_SECRET (min 32 chars) is required in production',
        });
      }
      if (!data.COOKIE_SECRET || data.COOKIE_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['COOKIE_SECRET'],
          message: 'COOKIE_SECRET (min 32 chars) is required in production',
        });
      }
      if (!data.CLIENT_URL) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CLIENT_URL'],
          message: 'CLIENT_URL is required in production',
        });
      }
    }

    if (data.CLIENT_URL) {
      const origins = data.CLIENT_URL.split(',')
        .map((item) => item.trim())
        .filter(Boolean);
      for (const origin of origins) {
        if (origin === '*') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['CLIENT_URL'],
            message: 'Wildcard "*" is not permitted in CLIENT_URL when credentials are enabled',
          });
          continue;
        }
        try {
          const parsed = new URL(origin);
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            throw new Error('Invalid protocol');
          }
        } catch {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['CLIENT_URL'],
            message: `Invalid origin URL in CLIENT_URL: "${origin}"`,
          });
        }
      }
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const formatted = parsed.error.issues
    .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
    .join('; ');
  throw new Error(`Environment configuration validation failed: ${formatted}`);
}

const rawEnv = parsed.data;

const runtimeDevAccessSecret =
  rawEnv.JWT_ACCESS_SECRET ?? crypto.randomBytes(32).toString('hex');
const runtimeDevRefreshSecret =
  rawEnv.JWT_REFRESH_SECRET ?? crypto.randomBytes(32).toString('hex');
const runtimeDevCookieSecret = rawEnv.COOKIE_SECRET ?? crypto.randomBytes(32).toString('hex');

const clientOrigins = (
  rawEnv.CLIENT_URL ?? 'https://www.restroonly.co.in,https://restroonly.co.in'
)
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const env = {
  NODE_ENV: rawEnv.NODE_ENV,
  PORT: rawEnv.PORT,
  MONGODB_URI: rawEnv.MONGODB_URI,
  JWT_ACCESS_SECRET: runtimeDevAccessSecret,
  JWT_REFRESH_SECRET: runtimeDevRefreshSecret,
  JWT_ACCESS_EXPIRES_IN: rawEnv.JWT_ACCESS_EXPIRES_IN,
  JWT_REFRESH_EXPIRES_IN: rawEnv.JWT_REFRESH_EXPIRES_IN,
  COOKIE_SECRET: runtimeDevCookieSecret,
  HAS_EXPLICIT_JWT_SECRETS: Boolean(rawEnv.JWT_ACCESS_SECRET && rawEnv.JWT_REFRESH_SECRET),
  CLIENT_URL: rawEnv.CLIENT_URL ?? 'https://www.restroonly.co.in',
  CLIENT_ORIGINS: clientOrigins,
  EMAIL: {
    PROVIDER: rawEnv.EMAIL_PROVIDER,
    FROM: rawEnv.EMAIL_FROM,
    API_KEY: rawEnv.EMAIL_API_KEY,
    VERIFICATION_URL: rawEnv.EMAIL_VERIFICATION_URL,
    PASSWORD_RESET_URL: rawEnv.PASSWORD_RESET_URL,
    INVITATION_ACCEPT_URL: rawEnv.INVITATION_ACCEPT_URL,
  },
  PUBLIC_QR_BASE_URL: rawEnv.PUBLIC_QR_BASE_URL.replace(/\/+$/, ''),
  CLOUDINARY: {
    CLOUD_NAME: rawEnv.CLOUDINARY_CLOUD_NAME,
    API_KEY: rawEnv.CLOUDINARY_API_KEY,
    API_SECRET: rawEnv.CLOUDINARY_API_SECRET,
    IS_CONFIGURED: Boolean(
      rawEnv.CLOUDINARY_CLOUD_NAME && rawEnv.CLOUDINARY_API_KEY && rawEnv.CLOUDINARY_API_SECRET
    ),
  },
  PAYMENT: {
    DEFAULT_PROVIDER: rawEnv.PAYMENT_PROVIDER,
    IS_RAZORPAY_ACTIVE: rawEnv.PAYMENT_PROVIDER === 'razorpay',
    IS_CASHFREE_ACTIVE: false,
    RAZORPAY: {
      KEY_ID: rawEnv.RAZORPAY_KEY_ID,
      KEY_SECRET: rawEnv.RAZORPAY_KEY_SECRET,
      WEBHOOK_SECRET: rawEnv.RAZORPAY_WEBHOOK_SECRET,
      IS_CONFIGURED: Boolean(rawEnv.RAZORPAY_KEY_ID && rawEnv.RAZORPAY_KEY_SECRET),
    },
    CASHFREE: {
      APP_ID: rawEnv.CASHFREE_APP_ID,
      SECRET_KEY: rawEnv.CASHFREE_SECRET_KEY,
      WEBHOOK_SECRET: rawEnv.CASHFREE_WEBHOOK_SECRET ?? rawEnv.CASHFREE_SECRET_KEY,
      ENV: rawEnv.CASHFREE_ENV,
      IS_CONFIGURED: Boolean(rawEnv.CASHFREE_APP_ID && rawEnv.CASHFREE_SECRET_KEY),
    },
  },
  IS_PRODUCTION: rawEnv.NODE_ENV === 'production',
  IS_TEST: rawEnv.NODE_ENV === 'test',
} as const;
