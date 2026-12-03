import { Router } from 'express';
import { PERMISSIONS } from '../../constants/permissions';
import {
  authenticate,
  requirePermission,
  requireRestaurantMembership,
} from '../../middleware/auth.middleware';
import { validateRequest } from '../../middleware/validate';
import { updateOrderStatusSchema } from './order.validation';
import { ordersController } from './orders.controller';

const ordersRouter = Router();

ordersRouter.use(authenticate, requireRestaurantMembership);

ordersRouter.get('/', requirePermission(PERMISSIONS.ORDERS_READ), ordersController.listOrders);
ordersRouter.get('/:id', requirePermission(PERMISSIONS.ORDERS_READ), ordersController.getOrderById);
ordersRouter.patch(
  '/:id/status',
  requirePermission(PERMISSIONS.ORDERS_MANAGE),
  validateRequest({ body: updateOrderStatusSchema }),
  ordersController.updateOrderStatus
);

export { ordersRouter };
