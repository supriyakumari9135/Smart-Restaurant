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
  inspectInvitation,
  listInvitations,
  listStaff,
  resendInvitation,
  revokeInvitation,
  updateStaffRole,
  updateStaffStatus,
} from './staff.controller';
import {
  acceptInvitationSchema,
  createInvitationSchema,
  listPaginationQuerySchema,
  resendInvitationSchema,
  updateStaffRoleSchema,
  updateStaffStatusSchema,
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

staffRouter.patch(
  '/:id/role',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.USERS_ASSIGN_ROLES),
  validateRequest({ body: updateStaffRoleSchema }),
  updateStaffRole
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
