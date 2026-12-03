import { Router } from 'express';
import { PERMISSIONS } from '../../constants/permissions';
import {
  authenticate,
  requirePermission,
  requireRestaurantMembership,
} from '../../middleware/auth.middleware';
import { authRateLimiter } from '../../middleware/rateLimiter';
import { validateRequest } from '../../middleware/validate';
import {
  acceptInvitation,
  createInvitation,
  createStaffTask,
  getServingQueue,
  inspectInvitation,
  listInvitations,
  listStaff,
  listStaffTasks,
  resendInvitation,
  revokeInvitation,
  updateStaffAssignments,
  updateStaffPermissions,
  updateStaffRole,
  updateStaffStatus,
  updateStaffTaskStatus,
} from './staff.controller';
import {
  acceptInvitationSchema,
  createInvitationSchema,
  createStaffTaskSchema,
  listPaginationQuerySchema,
  listStaffTasksQuerySchema,
  resendInvitationSchema,
  updateStaffAssignmentsSchema,
  updateStaffPermissionsSchema,
  updateStaffRoleSchema,
  updateStaffStatusSchema,
  updateStaffTaskStatusSchema,
} from './staff.validation';

const staffRouter = Router();

// Invitation inspection & acceptance endpoints (token-verified)
staffRouter.get('/invitations/inspect', authRateLimiter, inspectInvitation);
staffRouter.post(
  '/invitations/accept',
  authRateLimiter,
  validateRequest({ body: acceptInvitationSchema }),
  acceptInvitation
);

// Tenant-scoped staff & invitation management
staffRouter.get(
  '/',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.USERS_READ),
  validateRequest({ query: listPaginationQuerySchema }),
  listStaff
);

staffRouter.get(
  '/invitations',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.USERS_READ),
  validateRequest({ query: listPaginationQuerySchema }),
  listInvitations
);

staffRouter.post(
  '/invitations',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.USERS_INVITE),
  validateRequest({ body: createInvitationSchema }),
  createInvitation
);

staffRouter.post(
  '/invitations/resend',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.USERS_INVITE),
  validateRequest({ body: resendInvitationSchema }),
  resendInvitation
);

staffRouter.delete(
  '/invitations/:id',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.USERS_INVITE),
  revokeInvitation
);

staffRouter.get(
  '/serving-queue',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.TABLES_READ),
  getServingQueue
);

staffRouter.get(
  '/tasks',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.TABLES_READ),
  validateRequest({ query: listStaffTasksQuerySchema }),
  listStaffTasks
);

staffRouter.post(
  '/tasks',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.STAFF_MANAGE),
  validateRequest({ body: createStaffTaskSchema }),
  createStaffTask
);

staffRouter.patch(
  '/tasks/:id/status',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.SESSIONS_MANAGE),
  validateRequest({ body: updateStaffTaskStatusSchema }),
  updateStaffTaskStatus
);

staffRouter.patch(
  '/:id/assignments',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.USERS_UPDATE),
  validateRequest({ body: updateStaffAssignmentsSchema }),
  updateStaffAssignments
);

staffRouter.patch(
  '/:id/role',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.USERS_ASSIGN_ROLES),
  validateRequest({ body: updateStaffRoleSchema }),
  updateStaffRole
);

staffRouter.patch(
  '/:id/permissions',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.USERS_ASSIGN_ROLES),
  validateRequest({ body: updateStaffPermissionsSchema }),
  updateStaffPermissions
);

staffRouter.patch(
  '/:id/status',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.USERS_UPDATE),
  validateRequest({ body: updateStaffStatusSchema }),
  updateStaffStatus
);

export { staffRouter };
