import { Router } from 'express';
import {
  publicMenuRateLimiter,
  publicOrderRateLimiter,
  publicQrRateLimiter,
} from '../../middleware/rateLimiter';
import { validateRequest } from '../../middleware/validate';
import { createPublicOrderSchema } from '../orders/order.validation';
import { ordersController } from '../orders/orders.controller';
import { handlePaymentWebhook, verifyPayment } from '../payments/payments.controller';
import { createPaymentIntentSchema, verifyPaymentSchema } from '../payments/payments.validation';
import {
  createPublicOrderReviewSchema,
  createPublicReviewSchema,
} from '../reviews/reviews.validation';
import { createPublicServiceRequestSchema } from '../service-requests/serviceRequests.validation';
import {
  createPublicOrderReview,
  createPublicPaymentIntentByQr,
  createPublicReview,
  createPublicServiceRequest,
  getPublicBillByQr,
  getPublicRestaurantAvailability,
  getPublicRestaurantCategories,
  getPublicRestaurantMenu,
  getPublicRestaurantMenuItem,
  getPublicWifiByQr,
  listPublicServiceRequestsByQr,
  resolvePublicQrToken,
  trackRestaurantOnboarding,
} from './public.controller';

const publicRouter = Router();

publicRouter.get('/qr/:token', publicQrRateLimiter, resolvePublicQrToken);
publicRouter.get(
  '/onboarding/track/:trackingId',
  publicQrRateLimiter,
  trackRestaurantOnboarding
);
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

publicRouter.post(
  '/restaurants/:slug/service-requests',
  publicOrderRateLimiter,
  validateRequest({ body: createPublicServiceRequestSchema }),
  createPublicServiceRequest
);
publicRouter.get(
  '/restaurants/:slug/qr/:qrToken/service-requests',
  publicQrRateLimiter,
  listPublicServiceRequestsByQr
);
publicRouter.get(
  '/restaurants/:slug/qr/:qrToken/wifi',
  publicQrRateLimiter,
  getPublicWifiByQr
);
publicRouter.get(
  '/restaurants/:slug/qr/:qrToken/bill',
  publicQrRateLimiter,
  getPublicBillByQr
);
publicRouter.post(
  '/restaurants/:slug/qr/:qrToken/payments/create',
  publicOrderRateLimiter,
  validateRequest({ body: createPaymentIntentSchema }),
  createPublicPaymentIntentByQr
);
publicRouter.post(
  '/payments/verify',
  publicOrderRateLimiter,
  validateRequest({ body: verifyPaymentSchema }),
  verifyPayment
);
publicRouter.post('/payments/webhook', handlePaymentWebhook);
publicRouter.post(
  '/restaurants/:slug/reviews',
  publicOrderRateLimiter,
  validateRequest({ body: createPublicReviewSchema }),
  createPublicReview
);
publicRouter.post(
  '/restaurants/:slug/orders/:orderAccessToken/review',
  publicOrderRateLimiter,
  validateRequest({ body: createPublicOrderReviewSchema }),
  createPublicOrderReview
);

export { publicRouter };
