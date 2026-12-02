import { Router } from 'express';
import { adminRouter } from './admin/admin.routes';
import { authRouter } from './auth/auth.routes';
import { diningSectionsRouter } from './dining-sections/diningSections.routes';
import { healthRouter } from './health/health.routes';
import { membershipsRouter } from './memberships/memberships.routes';
import { menuRouter } from './menu/menu.routes';
import { onboardingRouter } from './onboarding/onboarding.routes';
import { publicRouter } from './public/public.routes';
import { restaurantsRouter } from './restaurants/restaurants.routes';
import { staffRouter } from './staff/staff.routes';
import { tablesRouter } from './tables/tables.routes';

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
  // Phase 5+ operational modules will mount here:
  // { path: '/orders', router: ordersRouter },
  // { path: '/kitchen', router: kitchenRouter },
  // { path: '/billing', router: billingRouter },
  // { path: '/payments', router: paymentsRouter },
  // { path: '/analytics', router: analyticsRouter },
  // { path: '/reviews', router: reviewsRouter },
  // { path: '/notifications', router: notificationsRouter },
];

export function registerApiModules(): Router {
  const apiRouter = Router();

  for (const route of moduleRoutes) {
    apiRouter.use(route.path, route.router);
  }

  return apiRouter;
}
