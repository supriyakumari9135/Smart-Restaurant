import { z } from 'zod';
import { SERVICE_REQUEST_STATUSES, SERVICE_REQUEST_TYPES } from '../../models/serviceRequest.model';

export const createPublicServiceRequestSchema = z.object({
  qrToken: z.string().trim().min(10, 'Valid table QR token is required'),
  requestType: z.enum(SERVICE_REQUEST_TYPES),
  description: z.string().trim().max(300).optional(),
});

export const listServiceRequestsQuerySchema = z.object({
  status: z.enum(SERVICE_REQUEST_STATUSES).optional(),
  requestType: z.enum(SERVICE_REQUEST_TYPES).optional(),
  tableId: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const assignServiceRequestSchema = z.object({
  assignedToUserId: z.string().trim().optional(),
});
