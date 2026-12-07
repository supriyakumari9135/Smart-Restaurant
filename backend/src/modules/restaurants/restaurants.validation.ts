import { z } from 'zod';
import { WEEKDAYS } from '../../models/restaurant.model';
import { QR_PRINT_LAYOUTS } from '../../models/restaurantSettings.model';

const emptyToUndefined = (val: unknown): unknown =>
  typeof val === 'string' && val.trim() === '' ? undefined : val;

const optionalTrimmed = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());

const optionalUrl = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .trim()
    .refine(
      (val) =>
        val.startsWith('http://') ||
        val.startsWith('https://') ||
        val.startsWith('/') ||
        val.startsWith('data:image/'),
      'Must be a valid http(s) URL or local asset path'
    )
    .optional()
);

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a 6-digit hex value (e.g. #2563EB)');

const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;

const operatingIntervalSchema = z
  .object({
    open: z.string().regex(timeRegex, 'Open time must use HH:MM 24h format'),
    close: z.string().regex(timeRegex, 'Close time must use HH:MM 24h format'),
  })
  .refine((interval) => interval.open < interval.close, {
    message: 'Closing time must be later than opening time',
  });

const dayOperatingHoursSchema = z
  .object({
    day: z.enum(WEEKDAYS),
    isClosed: z.boolean(),
    intervals: z.array(operatingIntervalSchema).max(4),
  })
  .superRefine((dayCfg, ctx) => {
    if (!dayCfg.isClosed && dayCfg.intervals.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['intervals'],
        message: `${dayCfg.day} requires at least one opening interval when open`,
      });
      return;
    }

    const sorted = [...dayCfg.intervals].sort((a, b) => a.open.localeCompare(b.open));
    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i].open < sorted[i - 1].close) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['intervals'],
          message: `Overlapping operating hours on ${dayCfg.day}`,
        });
        break;
      }
    }
  });

export const updateRestaurantFullProfileSchema = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  displayName: optionalTrimmed(140),
  description: optionalTrimmed(600),
  restaurantType: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().email().optional(),
  phone: z.string().trim().min(7).max(30).optional(),
  website: z.preprocess(emptyToUndefined, z.string().trim().url('Invalid website URL').optional()),
  logo: optionalUrl,
  coverImage: optionalUrl,
  operatingTimezone: z.string().trim().min(2).max(80).optional(),
  address: z
    .object({
      street: z.string().trim().min(3).max(200),
      line2: optionalTrimmed(200),
      city: z.string().trim().min(2).max(100),
      state: z.string().trim().min(2).max(100),
      postalCode: z.string().trim().min(2).max(30),
      country: z.string().trim().min(2).max(100),
      latitude: z.coerce.number().min(-90).max(90).optional(),
      longitude: z.coerce.number().min(-180).max(180).optional(),
    })
    .optional(),
  businessInfo: z
    .object({
      openingDate: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
      seatingAreasCount: z.preprocess(
        emptyToUndefined,
        z.coerce.number().int().min(1).max(100).optional()
      ),
      contactPerson: optionalTrimmed(120),
      taxRegistrationNumber: optionalTrimmed(80),
    })
    .optional(),
  operatingHours: z.array(dayOperatingHoursSchema).length(7).optional(),
  branding: z
    .object({
      primaryColor: hexColorSchema,
      secondaryColor: hexColorSchema,
      displayName: optionalTrimmed(140),
      logoUrl: optionalUrl,
      coverImageUrl: optionalUrl,
    })
    .optional(),
});

export const uploadBrandingMediaSchema = z.object({
  assetType: z.enum(['logo', 'cover']),
  imageDataOrUrl: z.string().trim().min(1).max(2_000_000),
});

export const updateRestaurantSettingsSchema = z.object({
  general: z
    .object({
      displayName: optionalTrimmed(140),
      timezone: z.string().trim().min(2).max(80),
      currency: z.string().trim().min(3).max(10),
      language: z.string().trim().min(2).max(20),
      defaultCountry: z.string().trim().min(2).max(100),
    })
    .optional(),
  dining: z
    .object({
      defaultTableCapacity: z.coerce.number().int().min(1).max(50),
      reservationsEnabled: z.boolean(),
      qrOrderingReady: z.boolean(),
      allowMultipleActiveSessions: z.boolean(),
      sessionExpiryMinutes: z.coerce.number().int().min(15).max(1440),
      cleaningWorkflowEnabled: z.boolean(),
    })
    .optional(),
  qr: z
    .object({
      showRestaurantName: z.boolean(),
      showTableNumber: z.boolean(),
      printLayout: z.enum(QR_PRINT_LAYOUTS),
      customBaseUrl: z.preprocess(
        emptyToUndefined,
        z.string().trim().url('Custom QR base URL must be a valid URL').optional()
      ),
    })
    .optional(),
  notifications: z
    .object({
      onNewTableSession: z.boolean(),
      onTableReservation: z.boolean(),
      onSessionClosure: z.boolean(),
      onTableStatusChange: z.boolean(),
    })
    .optional(),
  billing: z
    .object({
      taxRatePercent: z.coerce.number().min(0).max(50).optional(),
      serviceChargePercent: z.coerce.number().min(0).max(30).optional(),
      requireCustomerInfo: z.boolean().optional(),
    })
    .optional(),
});

export const requestDeletionSchema = z.object({
  confirmText: z.string().trim().min(1, 'Please type DELETE to confirm'),
  reason: optionalTrimmed(500),
});

export type UpdateRestaurantFullProfileInput = z.infer<
  typeof updateRestaurantFullProfileSchema
>;
export type UpdateRestaurantSettingsInput = z.infer<typeof updateRestaurantSettingsSchema>;
