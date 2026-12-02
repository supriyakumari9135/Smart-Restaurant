import { Router } from 'express';
import { PERMISSIONS } from '../../constants/permissions';
import {
  authenticate,
  requirePermission,
  requireRestaurantMembership,
} from '../../middleware/auth.middleware';
import { validateRequest } from '../../middleware/validate';
import {
  createDiningSection,
  deleteDiningSection,
  listDiningSections,
  updateDiningSection,
  updateDiningSectionStatus,
} from './diningSections.controller';
import {
  createDiningSectionSchema,
  updateDiningSectionSchema,
  updateDiningSectionStatusSchema,
} from './diningSections.validation';

const diningSectionsRouter = Router();

diningSectionsRouter.use(authenticate, requireRestaurantMembership);

diningSectionsRouter.get(
  '/',
  requirePermission(PERMISSIONS.SECTIONS_READ),
  listDiningSections
);

diningSectionsRouter.post(
  '/',
  requirePermission(PERMISSIONS.SECTIONS_MANAGE),
  validateRequest({ body: createDiningSectionSchema }),
  createDiningSection
);

diningSectionsRouter.put(
  '/:id',
  requirePermission(PERMISSIONS.SECTIONS_MANAGE),
  validateRequest({ body: updateDiningSectionSchema }),
  updateDiningSection
);

diningSectionsRouter.patch(
  '/:id/status',
  requirePermission(PERMISSIONS.SECTIONS_MANAGE),
  validateRequest({ body: updateDiningSectionStatusSchema }),
  updateDiningSectionStatus
);

diningSectionsRouter.delete(
  '/:id',
  requirePermission(PERMISSIONS.SECTIONS_MANAGE),
  deleteDiningSection
);

export { diningSectionsRouter };
