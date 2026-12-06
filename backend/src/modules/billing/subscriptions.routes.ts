import { Router } from 'express';
import { PERMISSIONS } from '../../constants/permissions';
import {
  authenticate,
  requirePermission,
  requireRestaurantMembership,
} from '../../middleware/auth.middleware';
import { paymentRateLimiter } from '../../middleware/rateLimiter';
import { validateRequest } from '../../middleware/validate';
import {
  cancelOwnerSubscription,
  cancelOwnerSubscriptionSchema,
  createSubscriptionCheckout,
  createSubscriptionCheckoutSchema,
  getOwnerSubscription,
  reconcileOwnerSubscriptionPayments,
  verifySubscriptionCheckout,
  verifySubscriptionCheckoutSchema,
} from './subscription.controller';

const subscriptionsRouter = Router();

subscriptionsRouter.get(
  '/',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.RESTAURANT_READ),
  getOwnerSubscription
);

subscriptionsRouter.post(
  '/checkout',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.BILLING_MANAGE),
  paymentRateLimiter,
  validateRequest({ body: createSubscriptionCheckoutSchema }),
  createSubscriptionCheckout
);

subscriptionsRouter.post(
  '/verify',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.BILLING_MANAGE),
  paymentRateLimiter,
  validateRequest({ body: verifySubscriptionCheckoutSchema }),
  verifySubscriptionCheckout
);

subscriptionsRouter.post(
  '/reconcile',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.BILLING_MANAGE),
  paymentRateLimiter,
  reconcileOwnerSubscriptionPayments
);

subscriptionsRouter.post(
  '/cancel',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.BILLING_MANAGE),
  validateRequest({ body: cancelOwnerSubscriptionSchema }),
  cancelOwnerSubscription
);

export { subscriptionsRouter };
