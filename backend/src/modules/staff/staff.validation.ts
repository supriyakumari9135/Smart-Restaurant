import { z } from 'zod';
import { INVITABLE_STAFF_ROLES } from '../../constants/roles';
import { passwordPolicySchema } from '../auth/auth.validation';

export const listPaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.string().trim().optional(),
  role: z.string().trim().optional(),
  search: z.string().trim().max(100).optional(),
});

export const createInvitationSchema = z.object({
  email: z.string().trim().email('Please provide a valid staff email address'),
  staffName: z.string().trim().min(2).max(120).optional(),
  role: z.enum(INVITABLE_STAFF_ROLES),
  message: z.string().trim().max(500).optional(),
});

export const resendInvitationSchema = z.object({
  invitationId: z.string().trim().min(1, 'invitationId is required'),
});

export const acceptInvitationSchema = z
  .object({
    token: z.string().trim().min(16, 'Invitation token is required'),
    name: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().min(7).max(25).optional().or(z.literal('')),
    password: z.string().optional(),
    confirmPassword: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.password !== undefined && data.password.length > 0) {
      const policy = passwordPolicySchema.safeParse(data.password);
      if (!policy.success && data.name) {
        for (const issue of policy.error.issues) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['password'],
            message: issue.message,
          });
        }
      }
      if (data.confirmPassword !== undefined && data.password !== data.confirmPassword) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['confirmPassword'],
          message: 'Passwords do not match',
        });
      }
    }
  });

export const updateStaffRoleSchema = z.object({
  role: z.enum(INVITABLE_STAFF_ROLES),
});

export const updateStaffPermissionsSchema = z.object({
  permissions: z.array(z.string().trim().min(1)).max(60),
});

export const updateStaffStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED', 'REMOVED']),
});

export const updateStaffAssignmentsSchema = z.object({
  assignedSectionIds: z.array(z.string().trim()).max(50).default([]),
  assignedTableIds: z.array(z.string().trim()).max(100).default([]),
});

export const listStaffTasksQuerySchema = z.object({
  status: z.enum(['PENDING', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']).optional(),
  taskType: z.enum(['SERVING', 'CLEANING', 'ASSISTANCE', 'OTHER']).optional(),
  assignedToMe: z.coerce.boolean().optional(),
});

export const createStaffTaskSchema = z.object({
  taskType: z.enum(['SERVING', 'CLEANING', 'ASSISTANCE', 'OTHER']).default('ASSISTANCE'),
  title: z.string().trim().min(2, 'Task title is required').max(140),
  description: z.string().trim().max(400).optional(),
  tableId: z.string().trim().optional(),
  assignedToUserId: z.string().trim().optional(),
  priority: z.enum(['NORMAL', 'HIGH']).default('NORMAL'),
});

export const updateStaffTaskStatusSchema = z.object({
  status: z.enum(['PENDING', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']),
});
