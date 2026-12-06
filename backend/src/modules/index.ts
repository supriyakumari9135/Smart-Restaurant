import { Router } from 'express';
import { adminRouter } from './admin/admin.routes';
import { analyticsRouter } from './analytics';
import { authRouter } from './auth/auth.routes';
import { billingRouter } from './billing';
import { subscriptionsRouter } from './billing/subscriptions.routes';
import { diningSectionsRouter } from './dining-sections/diningSections.routes';
import { healthRouter } from './health/health.routes';
import { kitchenRouter } from './kitchen';
import { membershipsRouter } from './memberships/memberships.routes';
import { menuRouter } from './menu/menu.routes';
import { notificationsRouter } from './notifications';
import { onboardingRouter } from './onboarding/onboarding.routes';
import { ordersRouter } from './orders/orders.routes';
import { paymentsRouter } from './payments';
import { publicRouter } from './public/public.routes';
import { restaurantsRouter } from './restaurants/restaurants.routes';
import { reviewsRouter } from './reviews';
import { serviceRequestsRouter } from './service-requests';
import { staffRouter } from './staff/staff.routes';
import { tablesRouter } from './tables/tables.routes';
import { wifiRouter } from './wifi';

interface ModuleRouteConfig {
  path: string;
  router: Router;
}

const moduleRoutes: ModuleRouteConfig[] = [
  { path: '/health', router: healthRouter },
  { path: '/auth', router: authRouter },
  { path: '/onboarding', router: onboardingRouter },
  { path: '/memberships', router: membershipsRouter },
  { path: '/staff', router: staffRouter },
  { path: '/admin', router: adminRouter },
  { path: '/restaurants', router: restaurantsRouter },
  { path: '/dining-sections', router: diningSectionsRouter },
  { path: '/tables', router: tablesRouter },
  { path: '/menu', router: menuRouter },
  { path: '/public', router: publicRouter },
  { path: '/orders', router: ordersRouter },
  { path: '/kitchen', router: kitchenRouter },
  { path: '/service-requests', router: serviceRequestsRouter },
  { path: '/wifi', router: wifiRouter },
  { path: '/billing', router: billingRouter },
  { path: '/subscriptions', router: subscriptionsRouter },
  { path: '/payments', router: paymentsRouter },
  { path: '/analytics', router: analyticsRouter },
  { path: '/reviews', router: reviewsRouter },
  { path: '/notifications', router: notificationsRouter },
];

export function registerApiModules(): Router {
  const apiRouter = Router();

  for (const route of moduleRoutes) {
    apiRouter.use(route.path, route.router);
  }

  return apiRouter;
}
