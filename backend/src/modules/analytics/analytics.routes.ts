import { Router } from 'express';
import { PERMISSIONS } from '../../constants/permissions';
import {
  authenticate,
  requirePermission,
  requireRestaurantMembership,
} from '../../middleware/auth.middleware';
import { validateRequest } from '../../middleware/validate';
import {
  exportAnalyticsCsv,
  getAnalyticsOverview,
  getOrdersAnalytics,
  getRevenueAnalytics,
  getTopItemsAnalytics,
} from './analytics.controller';
import { analyticsRangeQuerySchema } from './analytics.validation';

const analyticsRouter = Router();

analyticsRouter.get(
  '/overview',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.ANALYTICS_READ),
  validateRequest({ query: analyticsRangeQuerySchema }),
  getAnalyticsOverview
);

analyticsRouter.get(
  '/revenue',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.ANALYTICS_READ),
  validateRequest({ query: analyticsRangeQuerySchema }),
  getRevenueAnalytics
);

analyticsRouter.get(
  '/orders',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.ANALYTICS_READ),
  validateRequest({ query: analyticsRangeQuerySchema }),
  getOrdersAnalytics
);

analyticsRouter.get(
  '/top-items',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.ANALYTICS_READ),
  validateRequest({ query: analyticsRangeQuerySchema }),
  getTopItemsAnalytics
);

analyticsRouter.get(
  '/export',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.ANALYTICS_READ),
  validateRequest({ query: analyticsRangeQuerySchema }),
  exportAnalyticsCsv
);

export { analyticsRouter };
