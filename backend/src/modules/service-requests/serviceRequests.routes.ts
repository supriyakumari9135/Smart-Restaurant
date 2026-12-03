import { Router } from 'express';
import { PERMISSIONS } from '../../constants/permissions';
import {
  authenticate,
  requirePermission,
  requireRestaurantMembership,
} from '../../middleware/auth.middleware';
import { validateRequest } from '../../middleware/validate';
import {
  acceptServiceRequest,
  completeServiceRequest,
  listServiceRequests,
  startServiceRequest,
} from './serviceRequests.controller';
import {
  assignServiceRequestSchema,
  listServiceRequestsQuerySchema,
} from './serviceRequests.validation';

const serviceRequestsRouter = Router();

serviceRequestsRouter.get(
  '/',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.TABLES_READ),
  validateRequest({ query: listServiceRequestsQuerySchema }),
  listServiceRequests
);

serviceRequestsRouter.patch(
  '/:id/accept',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.SESSIONS_MANAGE),
  validateRequest({ body: assignServiceRequestSchema }),
  acceptServiceRequest
);

serviceRequestsRouter.patch(
  '/:id/in-progress',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.SESSIONS_MANAGE),
  startServiceRequest
);

serviceRequestsRouter.patch(
  '/:id/complete',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.SESSIONS_MANAGE),
  completeServiceRequest
);

export { serviceRequestsRouter };
