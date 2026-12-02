export const APP_ROUTES = {
  HOME: '/',
  LOGIN: '/login',
  REGISTER: '/register',
  FORGOT_PASSWORD: '/forgot-password',
  RESET_PASSWORD: '/reset-password',
  VERIFY_EMAIL: '/verify-email',
  ACCEPT_INVITATION: '/accept-invitation',
  UNAUTHORIZED: '/unauthorized',
  SELECT_RESTAURANT: '/select-restaurant',

  ONBOARDING_RESTAURANT: '/onboarding/restaurant',
  ONBOARDING_LOCATION: '/onboarding/location',
  ONBOARDING_BUSINESS: '/onboarding/business',
  ONBOARDING_REVIEW: '/onboarding/review',

  OWNER_DASHBOARD: '/owner/dashboard',
  OWNER_PROFILE: '/owner/profile',
  OWNER_SETTINGS: '/owner/settings',
  OWNER_TEAM: '/owner/team',
  OWNER_INVITATIONS: '/owner/team/invitations',
  OWNER_RESTAURANT_PROFILE: '/owner/restaurant-profile',
  OWNER_TABLES: '/owner/tables',
  OWNER_TABLES_CREATE: '/owner/tables/create',
  OWNER_DINING_SECTIONS: '/owner/dining-sections',
  OWNER_QR_MANAGEMENT: '/owner/qr-management',
  OWNER_MENU: '/owner/menu',
  OWNER_MENU_CATEGORIES: '/owner/menu/categories',
  OWNER_MENU_ITEMS: '/owner/menu/items',
  OWNER_MENU_ADDONS: '/owner/menu/addons',
  OWNER_MENU_SETTINGS: '/owner/menu/settings',
  OWNER_MENU_PREVIEW: '/owner/menu/preview',

  STAFF_DASHBOARD: '/staff/dashboard',
  STAFF_PROFILE: '/staff/profile',

  KITCHEN_DASHBOARD: '/kitchen/dashboard',

  SUPER_ADMIN_DASHBOARD: '/super-admin/dashboard',
  SUPER_ADMIN_RESTAURANTS: '/super-admin/restaurants',
  SUPER_ADMIN_USERS: '/super-admin/users',
  SUPER_ADMIN_SETTINGS: '/super-admin/settings',

  // Preserved Phase 1 design preview routes
  PREVIEW_DASHBOARD: '/dashboard',
  PREVIEW_TABLES: '/tables',
  KITCHEN: '/kitchen',
  CUSTOMER_MENU: '/menu',
} as const;

export type AppRoute = (typeof APP_ROUTES)[keyof typeof APP_ROUTES];
