export const USER_ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  OWNER: 'OWNER',
  MANAGER: 'MANAGER',
  KITCHEN: 'KITCHEN',
  WAITER: 'WAITER',
} as const;

export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

export const RESTAURANT_ROLES = [
  USER_ROLES.OWNER,
  USER_ROLES.MANAGER,
  USER_ROLES.KITCHEN,
  USER_ROLES.WAITER,
] as const;

export type RestaurantRole = (typeof RESTAURANT_ROLES)[number];

export const INVITABLE_STAFF_ROLES = [
  USER_ROLES.MANAGER,
  USER_ROLES.KITCHEN,
  USER_ROLES.WAITER,
] as const;

export type InvitableStaffRole = (typeof INVITABLE_STAFF_ROLES)[number];
