/**
 * Planned MongoDB Atlas collection names for Phase 2+ modules.
 * Every restaurant-owned collection must enforce restaurantId isolation.
 */
export const COLLECTIONS = {
  RESTAURANTS: 'restaurants',
  USERS: 'users',
  ROLES: 'roles',
  TABLES: 'tables',
  TABLE_SESSIONS: 'tableSessions',
  MENU_CATEGORIES: 'menuCategories',
  MENU_ITEMS: 'menuItems',
  ADDONS: 'addons',
  ORDERS: 'orders',
  ORDER_ITEMS: 'orderItems',
  SERVICE_REQUESTS: 'serviceRequests',
  STAFF_TASKS: 'staffTasks',
  PAYMENTS: 'payments',
  REVIEWS: 'reviews',
  NOTIFICATIONS: 'notifications',
  WIFI_SETTINGS: 'wifiSettings',
  RESTAURANT_SETTINGS: 'restaurantSettings',
} as const;

export type CollectionName = (typeof COLLECTIONS)[keyof typeof COLLECTIONS];
