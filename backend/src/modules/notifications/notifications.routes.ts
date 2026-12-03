import { Router } from 'express';
import { PERMISSIONS } from '../../constants/permissions';
import {
  authenticate,
  requirePermission,
  requireRestaurantMembership,
} from '../../middleware/auth.middleware';
import { notificationsController } from './notifications.controller';

const notificationsRouter = Router();

notificationsRouter.use(authenticate, requireRestaurantMembership);

notificationsRouter.get(
  '/',
  requirePermission(PERMISSIONS.NOTIFICATIONS_READ),
  notificationsController.list
);
notificationsRouter.post(
  '/read-all',
  requirePermission(PERMISSIONS.NOTIFICATIONS_READ),
  notificationsController.markAllRead
);
notificationsRouter.patch(
  '/:id/read',
  requirePermission(PERMISSIONS.NOTIFICATIONS_READ),
  notificationsController.markRead
);

export { notificationsRouter };
