import { RestaurantRole, USER_ROLES, UserRole } from './roles';

export const PERMISSIONS = {
  // Restaurant & Profile
  RESTAURANT_READ: 'restaurant:read',
  RESTAURANT_UPDATE: 'restaurant:update',
  RESTAURANT_SETTINGS_UPDATE: 'restaurant:settings:update',

  // Staff & Membership Management
  USERS_READ: 'users:read',
  USERS_INVITE: 'users:invite',
  USERS_UPDATE: 'users:update',
  USERS_REMOVE: 'users:remove',
  USERS_ASSIGN_ROLES: 'users:assign_roles',

  // Tables, Dining Sections, Sessions, Reservations & QR
  DASHBOARD_READ: 'dashboard:read',
  TABLES_READ: 'tables:read',
  TABLES_CREATE: 'tables:create',
  TABLES_UPDATE: 'tables:update',
  TABLES_DELETE: 'tables:delete',
  SECTIONS_READ: 'sections:read',
  SECTIONS_MANAGE: 'sections:manage',
  QR_MANAGE: 'qr:manage',
  SESSIONS_MANAGE: 'sessions:manage',
  RESERVATIONS_MANAGE: 'reservations:manage',

  // Digital Menu & Availability Management (Phase 4)
  MENU_READ: 'menu:read',
  MENU_CREATE: 'menu:create',
  MENU_UPDATE: 'menu:update',
  MENU_DELETE: 'menu:delete',
  MENU_PUBLISH: 'menu:publish',
  MENU_AVAILABILITY_UPDATE: 'menu:availability:update',
  MENU_CATEGORIES_MANAGE: 'menu:categories:manage',
  MENU_ADDONS_MANAGE: 'menu:addons:manage',
  MENU_SETTINGS_MANAGE: 'menu:settings:manage',
  MENU_IMAGES_UPLOAD: 'menu:images:upload',

  // Operational Module Permissions (Orders, KDS, Staff, Billing, Analytics, Wi-Fi, Reviews)
  ORDERS_READ: 'orders:read',
  ORDERS_MANAGE: 'orders:manage',
  KITCHEN_READ: 'kitchen:read',
  KITCHEN_MANAGE: 'kitchen:manage',
  STAFF_READ: 'staff:read',
  STAFF_MANAGE: 'staff:manage',
  BILLING_READ: 'billing:read',
  BILLING_MANAGE: 'billing:manage',
  PAYMENTS_MANAGE: 'payments:manage',
  ANALYTICS_READ: 'analytics:read',
  WIFI_MANAGE: 'wifi:manage',
  REVIEWS_READ: 'reviews:read',
  REVIEWS_MANAGE: 'reviews:manage',
  NOTIFICATIONS_READ: 'notifications:read',

  // Platform Administration (SUPER_ADMIN only)
  ADMIN_DASHBOARD_READ: 'admin:dashboard:read',
  ADMIN_RESTAURANTS_READ: 'admin:restaurants:read',
  ADMIN_RESTAURANTS_MANAGE: 'admin:restaurants:manage',
  ADMIN_USERS_READ: 'admin:users:read',
  ADMIN_USERS_MANAGE: 'admin:users:manage',
  ADMIN_SETTINGS_MANAGE: 'admin:settings:manage',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  [USER_ROLES.SUPER_ADMIN]: [
    PERMISSIONS.ADMIN_DASHBOARD_READ,
    PERMISSIONS.ADMIN_RESTAURANTS_READ,
    PERMISSIONS.ADMIN_RESTAURANTS_MANAGE,
    PERMISSIONS.ADMIN_USERS_READ,
    PERMISSIONS.ADMIN_USERS_MANAGE,
    PERMISSIONS.ADMIN_SETTINGS_MANAGE,
  ],
  [USER_ROLES.OWNER]: [
    PERMISSIONS.RESTAURANT_READ,
    PERMISSIONS.RESTAURANT_UPDATE,
    PERMISSIONS.RESTAURANT_SETTINGS_UPDATE,
    PERMISSIONS.USERS_READ,
    PERMISSIONS.USERS_INVITE,
    PERMISSIONS.USERS_UPDATE,
    PERMISSIONS.USERS_REMOVE,
    PERMISSIONS.USERS_ASSIGN_ROLES,
    PERMISSIONS.DASHBOARD_READ,
    PERMISSIONS.TABLES_READ,
    PERMISSIONS.TABLES_CREATE,
    PERMISSIONS.TABLES_UPDATE,
    PERMISSIONS.TABLES_DELETE,
    PERMISSIONS.SECTIONS_READ,
    PERMISSIONS.SECTIONS_MANAGE,
    PERMISSIONS.QR_MANAGE,
    PERMISSIONS.SESSIONS_MANAGE,
    PERMISSIONS.RESERVATIONS_MANAGE,
    PERMISSIONS.MENU_READ,
    PERMISSIONS.MENU_CREATE,
    PERMISSIONS.MENU_UPDATE,
    PERMISSIONS.MENU_DELETE,
    PERMISSIONS.MENU_PUBLISH,
    PERMISSIONS.MENU_AVAILABILITY_UPDATE,
    PERMISSIONS.MENU_CATEGORIES_MANAGE,
    PERMISSIONS.MENU_ADDONS_MANAGE,
    PERMISSIONS.MENU_SETTINGS_MANAGE,
    PERMISSIONS.MENU_IMAGES_UPLOAD,
    PERMISSIONS.ORDERS_READ,
    PERMISSIONS.ORDERS_MANAGE,
    PERMISSIONS.KITCHEN_READ,
    PERMISSIONS.KITCHEN_MANAGE,
    PERMISSIONS.STAFF_READ,
    PERMISSIONS.STAFF_MANAGE,
    PERMISSIONS.BILLING_READ,
    PERMISSIONS.BILLING_MANAGE,
    PERMISSIONS.PAYMENTS_MANAGE,
    PERMISSIONS.ANALYTICS_READ,
    PERMISSIONS.WIFI_MANAGE,
    PERMISSIONS.REVIEWS_READ,
    PERMISSIONS.REVIEWS_MANAGE,
    PERMISSIONS.NOTIFICATIONS_READ,
  ],
  [USER_ROLES.MANAGER]: [
    PERMISSIONS.RESTAURANT_READ,
    PERMISSIONS.USERS_READ,
    PERMISSIONS.USERS_INVITE,
    PERMISSIONS.USERS_UPDATE,
    PERMISSIONS.DASHBOARD_READ,
    PERMISSIONS.TABLES_READ,
    PERMISSIONS.TABLES_CREATE,
    PERMISSIONS.TABLES_UPDATE,
    PERMISSIONS.SECTIONS_READ,
    PERMISSIONS.SECTIONS_MANAGE,
    PERMISSIONS.QR_MANAGE,
    PERMISSIONS.SESSIONS_MANAGE,
    PERMISSIONS.RESERVATIONS_MANAGE,
    PERMISSIONS.MENU_READ,
    PERMISSIONS.MENU_CREATE,
    PERMISSIONS.MENU_UPDATE,
    PERMISSIONS.MENU_PUBLISH,
    PERMISSIONS.MENU_AVAILABILITY_UPDATE,
    PERMISSIONS.MENU_CATEGORIES_MANAGE,
    PERMISSIONS.MENU_ADDONS_MANAGE,
    PERMISSIONS.MENU_SETTINGS_MANAGE,
    PERMISSIONS.MENU_IMAGES_UPLOAD,
    PERMISSIONS.ORDERS_READ,
    PERMISSIONS.ORDERS_MANAGE,
    PERMISSIONS.KITCHEN_READ,
    PERMISSIONS.KITCHEN_MANAGE,
    PERMISSIONS.STAFF_READ,
    PERMISSIONS.STAFF_MANAGE,
    PERMISSIONS.BILLING_READ,
    PERMISSIONS.BILLING_MANAGE,
    PERMISSIONS.PAYMENTS_MANAGE,
    PERMISSIONS.ANALYTICS_READ,
    PERMISSIONS.REVIEWS_READ,
    PERMISSIONS.NOTIFICATIONS_READ,
  ],
  [USER_ROLES.KITCHEN]: [
    PERMISSIONS.RESTAURANT_READ,
    PERMISSIONS.KITCHEN_READ,
    PERMISSIONS.KITCHEN_MANAGE,
    PERMISSIONS.ORDERS_READ,
    PERMISSIONS.MENU_READ,
    PERMISSIONS.NOTIFICATIONS_READ,
  ],
  [USER_ROLES.WAITER]: [
    PERMISSIONS.RESTAURANT_READ,
    PERMISSIONS.STAFF_READ,
    PERMISSIONS.STAFF_MANAGE,
    PERMISSIONS.TABLES_READ,
    PERMISSIONS.TABLES_UPDATE,
    PERMISSIONS.SECTIONS_READ,
    PERMISSIONS.SESSIONS_MANAGE,
    PERMISSIONS.RESERVATIONS_MANAGE,
    PERMISSIONS.ORDERS_READ,
    PERMISSIONS.ORDERS_MANAGE,
    PERMISSIONS.MENU_READ,
    PERMISSIONS.BILLING_READ,
    PERMISSIONS.NOTIFICATIONS_READ,
  ],
};

export const INVITE_POLICY: Partial<Record<RestaurantRole, readonly RestaurantRole[]>> = {
  [USER_ROLES.OWNER]: [USER_ROLES.MANAGER, USER_ROLES.KITCHEN, USER_ROLES.WAITER],
  [USER_ROLES.MANAGER]: [USER_ROLES.KITCHEN, USER_ROLES.WAITER],
};

export function getPermissionsForRole(role: UserRole): Permission[] {
  return [...(ROLE_PERMISSIONS[role] ?? [])];
}

export function resolveEffectivePermissions(
  role: UserRole,
  explicitPermissions?: string[],
  useCustomPermissions = false
): Permission[] {
  const validAll = new Set<string>(Object.values(PERMISSIONS));
  if (useCustomPermissions) {
    const customSet = new Set<Permission>();
    for (const perm of explicitPermissions ?? []) {
      if (validAll.has(perm) && !perm.startsWith('admin:')) {
        customSet.add(perm as Permission);
      }
    }
    return Array.from(customSet);
  }

  const base = new Set<Permission>(ROLE_PERMISSIONS[role] ?? []);
  if (explicitPermissions && explicitPermissions.length > 0) {
    for (const perm of explicitPermissions) {
      if (validAll.has(perm) && !perm.startsWith('admin:')) {
        base.add(perm as Permission);
      }
    }
  }
  return Array.from(base);
}
