import { Router } from 'express';
import { PERMISSIONS } from '../../constants/permissions';
import {
  authenticate,
  requirePermission,
  requireRestaurantMembership,
} from '../../middleware/auth.middleware';
import { validateRequest } from '../../middleware/validate';
import {
  createOnboardingRestaurant,
  getOnboardingStatus,
  updateOnboardingRestaurant,
} from './onboarding.controller';
import {
  createOnboardingRestaurantSchema,
  updateRestaurantProfileSchema,
} from './onboarding.validation';

const onboardingRouter = Router();

onboardingRouter.get('/status', authenticate, getOnboardingStatus);

onboardingRouter.post(
  '/restaurant',
  authenticate,
  validateRequest({ body: createOnboardingRestaurantSchema }),
  createOnboardingRestaurant
);

onboardingRouter.put(
  '/restaurant',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.RESTAURANT_UPDATE),
  validateRequest({ body: updateRestaurantProfileSchema }),
  updateOnboardingRestaurant
);

export { onboardingRouter };
