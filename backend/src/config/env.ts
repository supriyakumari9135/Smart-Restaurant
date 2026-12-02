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
    JWT_ACCESS_SECRET: z.preprocess(
      emptyStringToUndefined,
      z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 characters').optional()
    ),
    JWT_REFRESH_SECRET: z.preprocess(
      emptyStringToUndefined,
      z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 characters').optional()
    ),
    CLIENT_URL: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().optional()
    ),
    CLOUDINARY_CLOUD_NAME: optionalNonEmptyString,
    CLOUDINARY_API_KEY: optionalNonEmptyString,
    CLOUDINARY_API_SECRET: optionalNonEmptyString,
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

// Ephemeral runtime fallback only in non-production when env secrets are unset,
// avoiding hardcoded credentials in source control while keeping local dev functional.
const runtimeDevAccessSecret =
  rawEnv.JWT_ACCESS_SECRET ?? crypto.randomBytes(32).toString('hex');
const runtimeDevRefreshSecret =
  rawEnv.JWT_REFRESH_SECRET ?? crypto.randomBytes(32).toString('hex');

const clientOrigins = (rawEnv.CLIENT_URL ?? 'http://localhost:3000')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const env = {
  NODE_ENV: rawEnv.NODE_ENV,
  PORT: rawEnv.PORT,
  MONGODB_URI: rawEnv.MONGODB_URI,
  JWT_ACCESS_SECRET: runtimeDevAccessSecret,
  JWT_REFRESH_SECRET: runtimeDevRefreshSecret,
  HAS_EXPLICIT_JWT_SECRETS: Boolean(rawEnv.JWT_ACCESS_SECRET && rawEnv.JWT_REFRESH_SECRET),
  CLIENT_URL: rawEnv.CLIENT_URL ?? 'http://localhost:3000',
  CLIENT_ORIGINS: clientOrigins,
  CLOUDINARY: {
    CLOUD_NAME: rawEnv.CLOUDINARY_CLOUD_NAME,
    API_KEY: rawEnv.CLOUDINARY_API_KEY,
    API_SECRET: rawEnv.CLOUDINARY_API_SECRET,
    IS_CONFIGURED: Boolean(
      rawEnv.CLOUDINARY_CLOUD_NAME && rawEnv.CLOUDINARY_API_KEY && rawEnv.CLOUDINARY_API_SECRET
    ),
  },
  IS_PRODUCTION: rawEnv.NODE_ENV === 'production',
  IS_TEST: rawEnv.NODE_ENV === 'test',
} as const;
