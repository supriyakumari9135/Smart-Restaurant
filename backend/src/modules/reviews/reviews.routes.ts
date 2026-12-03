import { Router } from 'express';
import { PERMISSIONS } from '../../constants/permissions';
import {
  authenticate,
  requirePermission,
  requireRestaurantMembership,
} from '../../middleware/auth.middleware';
import { validateRequest } from '../../middleware/validate';
import { listReviews, respondToReview } from './reviews.controller';
import { listReviewsQuerySchema, respondToReviewSchema } from './reviews.validation';

const reviewsRouter = Router();

reviewsRouter.get(
  '/',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.REVIEWS_READ),
  validateRequest({ query: listReviewsQuerySchema }),
  listReviews
);

reviewsRouter.patch(
  '/:id/respond',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.REVIEWS_MANAGE),
  validateRequest({ body: respondToReviewSchema }),
  respondToReview
);

export { reviewsRouter };
