import mongoose from 'mongoose';
import { Server as SocketIOServer, Socket } from 'socket.io';
import {
  Permission,
  PERMISSIONS,
  resolveEffectivePermissions,
} from '../constants/permissions';
import { SOCKET_EVENTS } from '../constants/socketEvents';
import { Order } from '../models/order.model';
import { Restaurant } from '../models/restaurant.model';
import { RestaurantMembership } from '../models/restaurantMembership.model';
import { User } from '../models/user.model';
import {
  buildKitchenRoom,
  buildOrderAlertsRoom,
  buildPublicMenuRoom,
  buildPublicOrderRoom,
  buildRestaurantRoom,
  buildWaitersRoom,
} from '../services/realtime.service';
import { hashToken, timingSafeEqualHex } from '../utils/crypto';
import { verifyAccessToken } from '../utils/jwt';
import { logger } from '../utils/logger';

interface SocketAuthContext {
  userId: string;
  restaurantId?: string;
  permissions: Set<Permission>;
  isSuperAdmin: boolean;
}

interface RoomJoinAck {
  (response: { ok: boolean; room?: string; code?: string; message?: string }): void;
}

async function resolveSocketAuth(socket: Socket): Promise<SocketAuthContext | null> {
  const rawAuthToken =
    typeof socket.handshake.auth?.token === 'string'
      ? socket.handshake.auth.token
      : typeof socket.handshake.headers.authorization === 'string' &&
          socket.handshake.headers.authorization.startsWith('Bearer ')
        ? socket.handshake.headers.authorization.slice(7).trim()
        : null;

  if (!rawAuthToken) {
    return null;
  }

  const payload = verifyAccessToken(rawAuthToken);
  const user = await User.findById(payload.sub);
  if (!user || !user.emailVerified || user.accountStatus !== 'ACTIVE') {
    throw new Error('INVALID_SOCKET_USER');
  }

  let restaurantId: string | undefined;
  let permissions = new Set<Permission>();
  if (!user.isSuperAdmin && payload.restaurantId && mongoose.isValidObjectId(payload.restaurantId)) {
    const membership = await RestaurantMembership.findOne({
      userId: user._id,
      restaurantId: new mongoose.Types.ObjectId(payload.restaurantId),
      status: 'ACTIVE',
    });
    if (membership) {
      restaurantId = membership.restaurantId.toString();
      permissions = new Set(
        resolveEffectivePermissions(
          membership.role,
          membership.permissions,
          Boolean(membership.useCustomPermissions)
        )
      );
    }
  }

  return {
    userId: user._id.toString(),
    restaurantId,
    permissions,
    isSuperAdmin: user.isSuperAdmin,
  };
}

function canReceiveOrderAlerts(authCtx: SocketAuthContext): boolean {
  return (
    authCtx.permissions.has(PERMISSIONS.ORDERS_READ) ||
    authCtx.permissions.has(PERMISSIONS.KITCHEN_READ)
  );
}

export function registerSocketHandlers(io: SocketIOServer): void {
  io.use((socket, next) => {
    void resolveSocketAuth(socket)
      .then((authCtx) => {
        if (authCtx) {
          socket.data.auth = authCtx;
        }
        next();
      })
      .catch(() => {
        next(new Error('UNAUTHORIZED_SOCKET'));
      });
  });

  io.on(SOCKET_EVENTS.CONNECTION, (socket: Socket) => {
    const authCtx = socket.data.auth as SocketAuthContext | undefined;

    if (authCtx?.restaurantId) {
      void socket.join(buildRestaurantRoom(authCtx.restaurantId));
      if (canReceiveOrderAlerts(authCtx)) {
        void socket.join(buildOrderAlertsRoom(authCtx.restaurantId));
      }
      if (authCtx.permissions.has(PERMISSIONS.KITCHEN_READ)) {
        void socket.join(buildKitchenRoom(authCtx.restaurantId));
      }
      if (authCtx.permissions.has(PERMISSIONS.STAFF_READ)) {
        void socket.join(buildWaitersRoom(authCtx.restaurantId));
      }
    }

    logger.info('Socket client connected', {
      socketId: socket.id,
      transport: socket.conn.transport.name,
      authenticated: Boolean(authCtx),
    });

    socket.on(
      SOCKET_EVENTS.ROOM_JOIN,
      async (payload: { room?: string } | string, ack?: RoomJoinAck) => {
        const roomName = typeof payload === 'string' ? payload : String(payload?.room ?? '');

        if (roomName.startsWith('restaurant:')) {
          const segments = roomName.slice('restaurant:'.length).split(':');
          const targetRestaurantId = segments[0];
          const subRoom = segments[1];
          if (!authCtx?.restaurantId || authCtx.restaurantId !== targetRestaurantId) {
            ack?.({
              ok: false,
              code: 'FORBIDDEN_ROOM',
              message: 'Not authorized to join this restaurant room',
            });
            return;
          }

          if (subRoom === 'orders' && !canReceiveOrderAlerts(authCtx)) {
            ack?.({ ok: false, code: 'FORBIDDEN_ROOM', message: 'Missing orders permission' });
            return;
          }

          if (subRoom === 'kitchen' && !authCtx.permissions.has(PERMISSIONS.KITCHEN_READ)) {
            ack?.({ ok: false, code: 'FORBIDDEN_ROOM', message: 'Missing kitchen permission' });
            return;
          }

          if (subRoom === 'waiters' && !authCtx.permissions.has(PERMISSIONS.STAFF_READ)) {
            ack?.({ ok: false, code: 'FORBIDDEN_ROOM', message: 'Missing staff permission' });
            return;
          }

          await socket.join(roomName);
          ack?.({ ok: true, room: roomName });
          return;
        }

        if (roomName.startsWith('public:menu:')) {
          const slug = roomName.slice('public:menu:'.length).trim().toLowerCase();
          const restaurant = await Restaurant.findOne({ slug, status: 'ACTIVE' })
            .select('_id slug')
            .lean();
          if (!restaurant) {
            ack?.({
              ok: false,
              code: 'ROOM_NOT_FOUND',
              message: 'Public restaurant room not found',
            });
            return;
          }

          const normalizedRoom = buildPublicMenuRoom(restaurant.slug);
          await socket.join(normalizedRoom);
          ack?.({ ok: true, room: normalizedRoom });
          return;
        }

        if (roomName.startsWith('public:order:')) {
          // Format expected: public:order:<restaurantSlug>:<rawOrderAccessToken>
          const parts = roomName.split(':');
          const slug = parts[2]?.trim().toLowerCase() ?? '';
          const rawAccessToken = parts.slice(3).join(':').trim();

          if (!slug || rawAccessToken.length < 16) {
            ack?.({
              ok: false,
              code: 'ORDER_ROOM_FORBIDDEN',
              message: 'Invalid order tracking credentials',
            });
            return;
          }

          const restaurant = await Restaurant.findOne({ slug, status: 'ACTIVE' })
            .select('_id')
            .lean();
          if (!restaurant) {
            ack?.({
              ok: false,
              code: 'ORDER_ROOM_FORBIDDEN',
              message: 'Order tracking room unavailable',
            });
            return;
          }

          const tokenHash = hashToken(rawAccessToken);
          const order = await Order.findOne({
            restaurantId: restaurant._id,
            orderAccessTokenHash: tokenHash,
          })
            .select('_id orderAccessTokenHash')
            .lean();

          if (!order || !timingSafeEqualHex(order.orderAccessTokenHash, tokenHash)) {
            ack?.({
              ok: false,
              code: 'ORDER_ROOM_FORBIDDEN',
              message: 'Not authorized to track this order',
            });
            return;
          }

          const safeInternalRoom = buildPublicOrderRoom(order.orderAccessTokenHash);
          await socket.join(safeInternalRoom);
          ack?.({ ok: true, room: `public:order:${slug}` });
          return;
        }

        ack?.({
          ok: false,
          code: 'INVALID_ROOM',
          message: 'Unsupported socket room',
        });
      }
    );

    socket.on(SOCKET_EVENTS.ROOM_LEAVE, async (payload: { room?: string } | string) => {
      const roomName = typeof payload === 'string' ? payload : String(payload?.room ?? '');
      if (roomName) {
        await socket.leave(roomName);
      }
    });

    socket.on(SOCKET_EVENTS.DISCONNECT, (reason: string) => {
      logger.info('Socket client disconnected', {
        socketId: socket.id,
        reason,
      });
    });

    socket.on('error', (error: Error) => {
      logger.error('Socket error', {
        socketId: socket.id,
        message: error.message,
      });
    });
  });
}
