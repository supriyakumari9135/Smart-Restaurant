import { getSocketServer } from '../config/socket';
import { SocketEventName } from '../constants/socketEvents';
import { logger } from '../utils/logger';

export function buildRestaurantRoom(restaurantId: string): string {
  return `restaurant:${restaurantId}`;
}

export function buildPublicMenuRoom(slug: string): string {
  return `public:menu:${slug.toLowerCase()}`;
}

export function buildPublicOrderRoom(orderAccessTokenHash: string): string {
  return `public:order:${orderAccessTokenHash}`;
}

export const realtimeService = {
  /**
   * Emits an event strictly to authenticated staff/owners connected to the restaurant's private room.
   * Must only be called AFTER database mutations succeed.
   */
  emitToRestaurant(
    restaurantId: string,
    event: SocketEventName,
    payload: Record<string, unknown>
  ): void {
    const io = getSocketServer();
    if (!io) {
      return;
    }
    const room = buildRestaurantRoom(restaurantId);
    io.to(room).emit(event, {
      ...payload,
      restaurantId,
      emittedAt: new Date().toISOString(),
    });
    logger.info('Socket event emitted to restaurant room', { event, room });
  },

  /**
   * Emits sanitized read-only menu/availability updates to public menu subscribers (no private fields).
   */
  emitToPublicMenu(
    slug: string | undefined,
    event: SocketEventName,
    safePayload: Record<string, unknown>
  ): void {
    if (!slug) {
      return;
    }
    const io = getSocketServer();
    if (!io) {
      return;
    }
    const room = buildPublicMenuRoom(slug);
    io.to(room).emit(event, {
      ...safePayload,
      slug: slug.toLowerCase(),
      emittedAt: new Date().toISOString(),
    });
  },

  /**
   * Emits customer-safe order status updates strictly to the verified order access token room.
   */
  emitToPublicOrder(
    orderAccessTokenHash: string,
    event: SocketEventName,
    safePayload: Record<string, unknown>
  ): void {
    const io = getSocketServer();
    if (!io) {
      return;
    }
    const room = buildPublicOrderRoom(orderAccessTokenHash);
    io.to(room).emit(event, {
      ...safePayload,
      emittedAt: new Date().toISOString(),
    });
    logger.info('Socket event emitted to public order room', { event });
  },
};
