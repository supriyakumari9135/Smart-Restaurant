import { Router } from 'express';
import {
  publicMenuRateLimiter,
  publicOrderRateLimiter,
  publicQrRateLimiter,
} from '../../middleware/rateLimiter';
import { validateRequest } from '../../middleware/validate';
import { createPublicOrderSchema } from '../orders/order.validation';
import { ordersController } from '../orders/orders.controller';
import {
  getPublicRestaurantAvailability,
  getPublicRestaurantCategories,
  getPublicRestaurantMenu,
  getPublicRestaurantMenuItem,
  resolvePublicQrToken,
} from './public.controller';

const publicRouter = Router();

publicRouter.get('/qr/:token', publicQrRateLimiter, resolvePublicQrToken);
publicRouter.get(
  '/restaurants/:slug/qr/:qrToken',
  publicQrRateLimiter,
  ordersController.resolveQrForOrdering
);
publicRouter.get(
  '/restaurants/:slug/menu',
  publicMenuRateLimiter,
  getPublicRestaurantMenu
);
publicRouter.get(
  '/restaurants/:slug/menu/categories',
  publicMenuRateLimiter,
  getPublicRestaurantCategories
);
publicRouter.get(
  '/restaurants/:slug/menu/items/:itemId',
  publicMenuRateLimiter,
  getPublicRestaurantMenuItem
);
publicRouter.get(
  '/restaurants/:slug/menu/availability',
  publicMenuRateLimiter,
  getPublicRestaurantAvailability
);
publicRouter.post(
  '/restaurants/:slug/orders',
  publicOrderRateLimiter,
  validateRequest({ body: createPublicOrderSchema }),
  ordersController.createPublicOrder
);
publicRouter.get(
  '/restaurants/:slug/orders/:orderAccessToken',
  publicOrderRateLimiter,
  ordersController.getPublicOrderByAccessToken
);

export { publicRouter };
