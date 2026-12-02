import { Router } from 'express';
import { healthRouter } from './health/health.routes';

interface ModuleRouteConfig {
  path: string;
  router: Router;
}

const moduleRoutes: ModuleRouteConfig[] = [
  { path: '/health', router: healthRouter },
  // Phase 2+ modules will register here as they are implemented:
  // { path: '/auth', router: authRouter },
  // { path: '/users', router: usersRouter },
  // { path: '/restaurants', router: restaurantsRouter },
  // { path: '/tables', router: tablesRouter },
  // { path: '/menu', router: menuRouter },
  // { path: '/orders', router: ordersRouter },
  // { path: '/kitchen', router: kitchenRouter },
  // { path: '/staff', router: staffRouter },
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
