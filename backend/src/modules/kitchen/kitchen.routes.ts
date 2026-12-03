import { Router } from 'express';
import { PERMISSIONS } from '../../constants/permissions';
import {
  authenticate,
  requirePermission,
  requireRestaurantMembership,
} from '../../middleware/auth.middleware';
import { validateRequest } from '../../middleware/validate';
import { kitchenController } from './kitchen.controller';
import {
  kitchenDelaySchema,
  kitchenNotesSchema,
  kitchenPrioritySchema,
} from './kitchen.validation';

const kitchenRouter = Router();

kitchenRouter.use(authenticate, requireRestaurantMembership);

kitchenRouter.get('/orders', requirePermission(PERMISSIONS.KITCHEN_READ), kitchenController.getOrders);
kitchenRouter.post(
  '/orders/:id/accept',
  requirePermission(PERMISSIONS.KITCHEN_MANAGE),
  kitchenController.acceptOrder
);
kitchenRouter.post(
  '/orders/:id/start',
  requirePermission(PERMISSIONS.KITCHEN_MANAGE),
  kitchenController.startOrder
);
kitchenRouter.post(
  '/orders/:id/ready',
  requirePermission(PERMISSIONS.KITCHEN_MANAGE),
  kitchenController.readyOrder
);
kitchenRouter.patch(
  '/orders/:id/delay',
  requirePermission(PERMISSIONS.KITCHEN_MANAGE),
  validateRequest({ body: kitchenDelaySchema }),
  kitchenController.markDelayed
);
kitchenRouter.patch(
  '/orders/:id/priority',
  requirePermission(PERMISSIONS.KITCHEN_MANAGE),
  validateRequest({ body: kitchenPrioritySchema }),
  kitchenController.setPriority
);
kitchenRouter.patch(
  '/orders/:id/notes',
  requirePermission(PERMISSIONS.KITCHEN_MANAGE),
  validateRequest({ body: kitchenNotesSchema }),
  kitchenController.updateNotes
);

export { kitchenRouter };
