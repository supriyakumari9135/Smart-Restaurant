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
  adminFinanceQuerySchema,
  adminListQuerySchema,
  assignRestaurantSubscription,
  assignSubscriptionSchema,
  cancelRestaurantSubscription,
  cancelSubscriptionAdminSchema,
  createAdminRestaurantSchema,
  createPlanSchema,
  createRestaurantByAdmin,
  extendPaidSubscriptionAdmin,
  extendSubscriptionSchema,
  extendTrialSubscription,
  getAdminDashboard,
  getIntegrationsStatus,
  getNotificationsCenter,
  getPlatformAnalytics,
  getPlatformSettings,
  getRolesMatrix,
  getSystemHealthTelemetry,
  getTrialConfig,
  listAdminAuditLogs,
  listAllRestaurants,
  listAllUsers,
  listDeletionRequestsAdmin,
  listPlans,
  listPlatformInvoices,
  listPlatformPayments,
  listSubscriptionPayments,
  listSubscriptions,
  reconcileSubscriptionPaymentsAdmin,
  reviewDeletionRequestAdmin,
  reviewDeletionRequestSchema,
  reviewOwnerRegistration,
  reviewOwnerRegistrationSchema,
  sendIntegrationTestEmail,
  testEmailSchema,
  updateAdminOnboardingSchema,
  updatePlan,
  updatePlanSchema,
  updatePlatformSettings,
  updatePlatformSettingsSchema,
  updateRestaurantOnboarding,
  updateRestaurantStatus,
  updateRestaurantStatusSchema,
  updateTrialConfig,
  updateTrialConfigSchema,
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

adminRouter.patch(
  '/users/:id/review',
  requirePermission(PERMISSIONS.ADMIN_USERS_MANAGE),
  validateRequest({ body: reviewOwnerRegistrationSchema }),
  reviewOwnerRegistration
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
  '/trial-config',
  requirePermission(PERMISSIONS.ADMIN_SETTINGS_MANAGE),
  getTrialConfig
);

adminRouter.patch(
  '/trial-config',
  requirePermission(PERMISSIONS.ADMIN_SETTINGS_MANAGE),
  validateRequest({ body: updateTrialConfigSchema }),
  updateTrialConfig
);

adminRouter.get(
  '/subscriptions',
  requirePermission(PERMISSIONS.ADMIN_RESTAURANTS_READ),
  listSubscriptions
);

adminRouter.get(
  '/subscription-payments',
  requirePermission(PERMISSIONS.ADMIN_RESTAURANTS_READ),
  listSubscriptionPayments
);

adminRouter.post(
  '/subscription-payments/reconcile',
  requirePermission(PERMISSIONS.ADMIN_RESTAURANTS_MANAGE),
  reconcileSubscriptionPaymentsAdmin
);

adminRouter.post(
  '/subscriptions/assign',
  requirePermission(PERMISSIONS.ADMIN_RESTAURANTS_MANAGE),
  validateRequest({ body: assignSubscriptionSchema }),
  assignRestaurantSubscription
);

adminRouter.post(
  '/subscriptions/:restaurantId/extend-trial',
  requirePermission(PERMISSIONS.ADMIN_RESTAURANTS_MANAGE),
  validateRequest({ body: extendSubscriptionSchema }),
  extendTrialSubscription
);

adminRouter.post(
  '/subscriptions/:restaurantId/extend',
  requirePermission(PERMISSIONS.ADMIN_RESTAURANTS_MANAGE),
  validateRequest({ body: extendSubscriptionSchema }),
  extendPaidSubscriptionAdmin
);

adminRouter.post(
  '/subscriptions/:restaurantId/cancel',
  requirePermission(PERMISSIONS.ADMIN_RESTAURANTS_MANAGE),
  validateRequest({ body: cancelSubscriptionAdminSchema }),
  cancelRestaurantSubscription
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

adminRouter.post(
  '/restaurants',
  requirePermission(PERMISSIONS.ADMIN_RESTAURANTS_MANAGE),
  validateRequest({ body: createAdminRestaurantSchema }),
  createRestaurantByAdmin
);

adminRouter.patch(
  '/restaurants/:id/onboarding',
  requirePermission(PERMISSIONS.ADMIN_RESTAURANTS_MANAGE),
  validateRequest({ body: updateAdminOnboardingSchema }),
  updateRestaurantOnboarding
);

adminRouter.get(
  '/analytics',
  requirePermission(PERMISSIONS.ADMIN_DASHBOARD_READ),
  getPlatformAnalytics
);

adminRouter.get(
  '/invoices',
  requirePermission(PERMISSIONS.ADMIN_RESTAURANTS_READ),
  validateRequest({ query: adminFinanceQuerySchema }),
  listPlatformInvoices
);

adminRouter.get(
  '/payments',
  requirePermission(PERMISSIONS.ADMIN_RESTAURANTS_READ),
  validateRequest({ query: adminFinanceQuerySchema }),
  listPlatformPayments
);

adminRouter.get(
  '/roles-matrix',
  requirePermission(PERMISSIONS.ADMIN_USERS_READ),
  getRolesMatrix
);

adminRouter.get(
  '/integrations',
  requirePermission(PERMISSIONS.ADMIN_SETTINGS_MANAGE),
  getIntegrationsStatus
);

adminRouter.post(
  '/integrations/test-email',
  requirePermission(PERMISSIONS.ADMIN_SETTINGS_MANAGE),
  validateRequest({ body: testEmailSchema }),
  sendIntegrationTestEmail
);

adminRouter.get(
  '/notifications-center',
  requirePermission(PERMISSIONS.ADMIN_DASHBOARD_READ),
  getNotificationsCenter
);

adminRouter.get(
  '/system-health',
  requirePermission(PERMISSIONS.ADMIN_DASHBOARD_READ),
  getSystemHealthTelemetry
);

adminRouter.get(
  '/deletion-requests',
  requirePermission(PERMISSIONS.ADMIN_RESTAURANTS_READ),
  listDeletionRequestsAdmin
);

adminRouter.patch(
  '/deletion-requests/:id/review',
  requirePermission(PERMISSIONS.ADMIN_RESTAURANTS_MANAGE),
  validateRequest({ body: reviewDeletionRequestSchema }),
  reviewDeletionRequestAdmin
);

export { adminRouter };
