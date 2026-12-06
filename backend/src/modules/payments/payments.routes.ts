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
  createPaymentIntent,
  handlePaymentWebhook,
  listPayments,
  refundPayment,
  verifyPayment,
} from './payments.controller';
import {
  createPaymentIntentSchema,
  listPaymentsQuerySchema,
  refundPaymentSchema,
  verifyPaymentSchema,
} from './payments.validation';

const paymentsRouter = Router();

paymentsRouter.get(
  '/',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.BILLING_READ),
  validateRequest({ query: listPaymentsQuerySchema }),
  listPayments
);

paymentsRouter.post(
  '/create',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.PAYMENTS_MANAGE),
  paymentRateLimiter,
  validateRequest({ body: createPaymentIntentSchema }),
  createPaymentIntent
);

paymentsRouter.post(
  '/verify',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.PAYMENTS_MANAGE),
  paymentRateLimiter,
  validateRequest({ body: verifyPaymentSchema }),
  verifyPayment
);

paymentsRouter.post('/webhook', handlePaymentWebhook);

paymentsRouter.post(
  '/:id/refund',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.PAYMENTS_MANAGE),
  validateRequest({ body: refundPaymentSchema }),
  refundPayment
);

export { paymentsRouter };
