export const APP_ROUTES = {
  HOME: '/',
  LOGIN: '/login',
  OWNER_DASHBOARD: '/dashboard',
  OWNER_TABLES: '/tables',
  KITCHEN: '/kitchen',
  CUSTOMER_MENU: '/menu',
} as const;

export type AppRoute = (typeof APP_ROUTES)[keyof typeof APP_ROUTES];
