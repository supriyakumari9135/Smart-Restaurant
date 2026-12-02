import { Router } from 'express';
import { PERMISSIONS } from '../../constants/permissions';
import {
  authenticate,
  requirePermission,
  requireSuperAdmin,
} from '../../middleware/auth.middleware';
import { validateRequest } from '../../middleware/validate';
import {
  adminListQuerySchema,
  getAdminDashboard,
  listAllRestaurants,
  listAllUsers,
  updateRestaurantStatus,
  updateRestaurantStatusSchema,
  updateUserStatus,
  updateUserStatusSchema,
} from './admin.controller';

const adminRouter = Router();

adminRouter.use(authenticate, requireSuperAdmin);

adminRouter.get(
  '/dashboard',
  requirePermission(PERMISSIONS.ADMIN_DASHBOARD_READ),
  getAdminDashboard
);

adminRouter.get(
  '/restaurants',
  requirePermission(PERMISSIONS.ADMIN_RESTAURANTS_READ),
  validateRequest({ query: adminListQuerySchema }),
  listAllRestaurants
);

adminRouter.patch(
  '/restaurants/:id/status',
  requirePermission(PERMISSIONS.ADMIN_RESTAURANTS_MANAGE),
  validateRequest({ body: updateRestaurantStatusSchema }),
  updateRestaurantStatus
);

adminRouter.get(
  '/users',
  requirePermission(PERMISSIONS.ADMIN_USERS_READ),
  validateRequest({ query: adminListQuerySchema }),
  listAllUsers
);

adminRouter.patch(
  '/users/:id/status',
  requirePermission(PERMISSIONS.ADMIN_USERS_MANAGE),
  validateRequest({ body: updateUserStatusSchema }),
  updateUserStatus
);

export { adminRouter };
