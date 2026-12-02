import { Router } from 'express';
import { authenticate, requireRestaurantMembership } from '../../middleware/auth.middleware';
import { validateRequest } from '../../middleware/validate';
import {
  getActiveMembership,
  listMemberships,
  switchMembership,
  switchMembershipSchema,
} from './memberships.controller';

const membershipsRouter = Router();

membershipsRouter.get('/', authenticate, listMemberships);
membershipsRouter.get('/active', authenticate, requireRestaurantMembership, getActiveMembership);
membershipsRouter.post(
  '/switch',
  authenticate,
  validateRequest({ body: switchMembershipSchema }),
  switchMembership
);

export { membershipsRouter };
