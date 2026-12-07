import { Router } from 'express';
import { PERMISSIONS } from '../../constants/permissions';
import {
  authenticate,
  requirePermission,
  requireRestaurantMembership,
} from '../../middleware/auth.middleware';
import { validateRequest } from '../../middleware/validate';
import {
  cancelDeletionRequest,
  getDeletionRequest,
  getRestaurantEntitlements,
  getRestaurantProfile,
  getRestaurantSettings,
  submitDeletionRequest,
  updateRestaurantProfile,
  updateRestaurantSettings,
  uploadBrandingMedia,
} from './restaurants.controller';
import {
  requestDeletionSchema,
  updateRestaurantFullProfileSchema,
  updateRestaurantSettingsSchema,
  uploadBrandingMediaSchema,
} from './restaurants.validation';

const restaurantsRouter = Router();

restaurantsRouter.use(authenticate, requireRestaurantMembership);

restaurantsRouter.get(
  '/profile',
  requirePermission(PERMISSIONS.RESTAURANT_READ),
  getRestaurantProfile
);

restaurantsRouter.put(
  '/profile',
  requirePermission(PERMISSIONS.RESTAURANT_UPDATE),
  validateRequest({ body: updateRestaurantFullProfileSchema }),
  updateRestaurantProfile
);

restaurantsRouter.post(
  '/branding/media',
  requirePermission(PERMISSIONS.RESTAURANT_UPDATE),
  validateRequest({ body: uploadBrandingMediaSchema }),
  uploadBrandingMedia
);

restaurantsRouter.get(
  '/settings',
  requirePermission(PERMISSIONS.RESTAURANT_READ),
  getRestaurantSettings
);

restaurantsRouter.put(
  '/settings',
  requirePermission(PERMISSIONS.RESTAURANT_SETTINGS_UPDATE),
  validateRequest({ body: updateRestaurantSettingsSchema }),
  updateRestaurantSettings
);

restaurantsRouter.get(
  '/entitlements',
  requirePermission(PERMISSIONS.RESTAURANT_READ),
  getRestaurantEntitlements
);

restaurantsRouter.get(
  '/deletion-request',
  requirePermission(PERMISSIONS.RESTAURANT_READ),
  getDeletionRequest
);

restaurantsRouter.post(
  '/deletion-request',
  requirePermission(PERMISSIONS.RESTAURANT_UPDATE),
  validateRequest({ body: requestDeletionSchema }),
  submitDeletionRequest
);

restaurantsRouter.delete(
  '/deletion-request',
  requirePermission(PERMISSIONS.RESTAURANT_UPDATE),
  cancelDeletionRequest
);

export { restaurantsRouter };
