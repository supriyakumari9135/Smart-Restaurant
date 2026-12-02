/**
 * Multi-tenant room naming conventions for Socket.IO.
 * Rooms must only be joined after verifying JWT or signed table QR session tokens.
 */
export const socketRooms = {
  restaurant: (restaurantId: string): string => `restaurant:${restaurantId}`,
  kitchen: (restaurantId: string): string => `restaurant:${restaurantId}:kitchen`,
  waiters: (restaurantId: string): string => `restaurant:${restaurantId}:waiters`,
  table: (restaurantId: string, tableId: string): string =>
    `restaurant:${restaurantId}:table:${tableId}`,
} as const;
