import { Router } from 'express';
import { PERMISSIONS } from '../../constants/permissions';
import {
  authenticate,
  requirePermission,
  requireSuperAdmin,
} from '../../middleware/auth.middleware';
import { validateRequest } from '../../middleware/validate';
import {
  adminAuditLogsQuerySchema,
  adminListQuerySchema,
  assignRestaurantSubscription,
  assignSubscriptionSchema,
  createPlanSchema,
  getAdminDashboard,
  getPlatformSettings,
  listAdminAuditLogs,
  listAllRestaurants,
  listAllUsers,
  listPlans,
  listSubscriptions,
  updatePlan,
  updatePlanSchema,
  updatePlatformSettings,
  updatePlatformSettingsSchema,
  updateRestaurantStatus,
  updateRestaurantStatusSchema,
  updateUserStatus,
  updateUserStatusSchema,
  upsertOrCreatePlan,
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

adminRouter.get(
  '/plans',
  requirePermission(PERMISSIONS.ADMIN_SETTINGS_MANAGE),
  listPlans
);

adminRouter.post(
  '/plans',
  requirePermission(PERMISSIONS.ADMIN_SETTINGS_MANAGE),
  validateRequest({ body: createPlanSchema }),
  upsertOrCreatePlan
);

adminRouter.patch(
  '/plans/:id',
  requirePermission(PERMISSIONS.ADMIN_SETTINGS_MANAGE),
  validateRequest({ body: updatePlanSchema }),
  updatePlan
);

adminRouter.get(
  '/subscriptions',
  requirePermission(PERMISSIONS.ADMIN_RESTAURANTS_READ),
  listSubscriptions
);

adminRouter.post(
  '/subscriptions/assign',
  requirePermission(PERMISSIONS.ADMIN_RESTAURANTS_MANAGE),
  validateRequest({ body: assignSubscriptionSchema }),
  assignRestaurantSubscription
);

adminRouter.get(
  '/audit-logs',
  requirePermission(PERMISSIONS.ADMIN_DASHBOARD_READ),
  validateRequest({ query: adminAuditLogsQuerySchema }),
  listAdminAuditLogs
);

adminRouter.get(
  '/settings',
  requirePermission(PERMISSIONS.ADMIN_SETTINGS_MANAGE),
  getPlatformSettings
);

adminRouter.put(
  '/settings',
  requirePermission(PERMISSIONS.ADMIN_SETTINGS_MANAGE),
  validateRequest({ body: updatePlatformSettingsSchema }),
  updatePlatformSettings
);

export { adminRouter };
