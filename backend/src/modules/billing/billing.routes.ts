import { Router } from 'express';
import { PERMISSIONS } from '../../constants/permissions';
import {
  authenticate,
  requirePermission,
  requireRestaurantMembership,
} from '../../middleware/auth.middleware';
import { validateRequest } from '../../middleware/validate';
import { generateBill, getBillById, listBills, settleCashBill } from './billing.controller';
import { generateBillSchema, listBillsQuerySchema, settleCashBillSchema } from './billing.validation';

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

export { billingRouter };
