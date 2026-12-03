import { z } from 'zod';
import { RESERVATION_STATUSES } from '../../models/reservation.model';
import { TABLE_STATUSES } from '../../models/table.model';

const emptyToUndefined = (val: unknown): unknown =>
  typeof val === 'string' && val.trim() === '' ? undefined : val;

export const listTablesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  search: z.string().trim().max(80).optional(),
  floor: z.string().trim().max(60).optional(),
  sectionId: z.string().trim().optional(),
  status: z.enum(TABLE_STATUSES).optional(),
  isActive: z.preprocess(
    (val) => (val === 'true' ? true : val === 'false' ? false : undefined),
    z.boolean().optional()
  ),
});

export const createTableSchema = z.object({
  tableNumber: z.string().trim().min(1, 'Table number is required').max(30),
  displayName: z.preprocess(emptyToUndefined, z.string().trim().min(1).max(80).optional()),
  capacity: z.coerce.number().int().min(1).max(50),
  sectionId: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  floor: z.string().trim().min(1).max(60).default('Ground Floor'),
  description: z.preprocess(emptyToUndefined, z.string().trim().max(300).optional()),
});

export const updateTableSchema = createTableSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const updateTableStatusSchema = z.object({
  status: z.enum(TABLE_STATUSES),
});

export const bulkCreateTablesSchema = z
  .object({
    startNumber: z.coerce.number().int().min(1).max(9999),
    endNumber: z.coerce.number().int().min(1).max(9999),
    prefix: z.string().trim().max(10).default('T-'),
    zeroPad: z.boolean().default(true),
    defaultCapacity: z.coerce.number().int().min(1).max(50).default(4),
    floor: z.string().trim().min(1).max(60).default('Ground Floor'),
    sectionId: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  })
  .refine((d) => d.endNumber >= d.startNumber, {
    path: ['endNumber'],
    message: 'Ending table number must be greater than or equal to starting number',
  })
  .refine((d) => d.endNumber - d.startNumber + 1 <= 100, {
    path: ['endNumber'],
    message: 'Bulk creation is limited to 100 tables per request',
  });

export const openSessionSchema = z.object({
  guestCount: z.coerce.number().int().min(1).max(50).default(2),
  guestName: z.preprocess(emptyToUndefined, z.string().trim().max(120).optional()),
  notes: z.preprocess(emptyToUndefined, z.string().trim().max(300).optional()),
});

export const closeSessionSchema = z.object({
  notes: z.preprocess(emptyToUndefined, z.string().trim().max(300).optional()),
  forceOverride: z.boolean().optional(),
  overrideReason: z.preprocess(emptyToUndefined, z.string().trim().max(240).optional()),
});

export const createReservationSchema = z.object({
  customerName: z.string().trim().min(2, 'Customer name is required').max(120),
  customerPhone: z.string().trim().min(7, 'Customer phone is required').max(30),
  customerEmail: z.preprocess(emptyToUndefined, z.string().trim().email().optional()),
  partySize: z.coerce.number().int().min(1).max(50),
  reservedFor: z.coerce.date(),
  durationMinutes: z.coerce.number().int().min(15).max(480).default(90),
  notes: z.preprocess(emptyToUndefined, z.string().trim().max(400).optional()),
});

export const updateReservationStatusSchema = z.object({
  status: z.enum(RESERVATION_STATUSES),
});

export const listReservationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(RESERVATION_STATUSES).optional(),
  tableId: z.string().trim().optional(),
});

export const listHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
