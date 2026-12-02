import { Router } from 'express';
import { publicMenuRateLimiter, publicQrRateLimiter } from '../../middleware/rateLimiter';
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

export { publicRouter };
