import { Router } from 'express';
import { PERMISSIONS } from '../../constants/permissions';
import {
  authenticate,
  requirePermission,
  requireRestaurantMembership,
} from '../../middleware/auth.middleware';
import { validateRequest } from '../../middleware/validate';
import {
  createPaymentIntent,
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
  validateRequest({ body: createPaymentIntentSchema }),
  createPaymentIntent
);

paymentsRouter.post(
  '/verify',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.PAYMENTS_MANAGE),
  validateRequest({ body: verifyPaymentSchema }),
  verifyPayment
);

paymentsRouter.post(
  '/:id/refund',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.PAYMENTS_MANAGE),
  validateRequest({ body: refundPaymentSchema }),
  refundPayment
);

export { paymentsRouter };
