import { Router } from 'express';
import { PERMISSIONS } from '../../constants/permissions';
import {
  authenticate,
  requirePermission,
  requireRestaurantMembership,
} from '../../middleware/auth.middleware';
import { paymentRateLimiter } from '../../middleware/rateLimiter';
import { validateRequest } from '../../middleware/validate';
import { generateBill, getBillById, listBills, settleCashBill } from './billing.controller';
import { generateBillSchema, listBillsQuerySchema, settleCashBillSchema } from './billing.validation';
import {
  cancelOwnerSubscription,
  cancelOwnerSubscriptionSchema,
  createSubscriptionCheckout,
  createSubscriptionCheckoutSchema,
  getOwnerSubscription,
  handleSubscriptionWebhook,
  reconcileOwnerSubscriptionPayments,
  verifySubscriptionCheckout,
  verifySubscriptionCheckoutSchema,
} from './subscription.controller';

const billingRouter = Router();

billingRouter.get(
  '/bills',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.BILLING_READ),
  validateRequest({ query: listBillsQuerySchema }),
  listBills
);

billingRouter.get(
  '/bills/:id',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.BILLING_READ),
  getBillById
);

billingRouter.post(
  '/bills/generate',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.BILLING_MANAGE),
  validateRequest({ body: generateBillSchema }),
  generateBill
);

billingRouter.post(
  '/bills/:id/settle',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.BILLING_MANAGE),
  validateRequest({ body: settleCashBillSchema }),
  settleCashBill
);

billingRouter.get(
  '/subscription',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.RESTAURANT_READ),
  getOwnerSubscription
);

billingRouter.post(
  '/subscription/checkout',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.BILLING_MANAGE),
  paymentRateLimiter,
  validateRequest({ body: createSubscriptionCheckoutSchema }),
  createSubscriptionCheckout
);

billingRouter.post(
  '/subscription/verify',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.BILLING_MANAGE),
  paymentRateLimiter,
  validateRequest({ body: verifySubscriptionCheckoutSchema }),
  verifySubscriptionCheckout
);

billingRouter.post(
  '/subscription/reconcile',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.BILLING_MANAGE),
  paymentRateLimiter,
  reconcileOwnerSubscriptionPayments
);

billingRouter.post(
  '/subscription/cancel',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.BILLING_MANAGE),
  validateRequest({ body: cancelOwnerSubscriptionSchema }),
  cancelOwnerSubscription
);

billingRouter.post('/subscription/webhooks/:provider', handleSubscriptionWebhook);

export { billingRouter };
