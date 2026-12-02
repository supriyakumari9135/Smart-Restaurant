import mongoose from 'mongoose';

/**
 * Enforces mandatory `restaurantId` scoping on every tenant-owned database query
 * so cross-tenant data leakage is structurally prevented across all modules.
 */
export function scopeByTenant<T extends Record<string, unknown>>(
  restaurantId: string | mongoose.Types.ObjectId,
  filter: T = {} as T
): T & { restaurantId: mongoose.Types.ObjectId } {
  return {
    ...filter,
    restaurantId:
      typeof restaurantId === 'string'
        ? new mongoose.Types.ObjectId(restaurantId)
        : restaurantId,
  };
}
