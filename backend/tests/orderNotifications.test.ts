import http from 'http';
import request from 'supertest';
import { io as createSocketClient, Socket as ClientSocket } from 'socket.io-client';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { closeSocketServer, initializeSocketServer } from '../src/config/socket';
import { SOCKET_EVENTS } from '../src/constants/socketEvents';
import { emailService } from '../src/services/email.service';
import { menuCacheService } from '../src/services/menuCache.service';
import {
  clearTestDatabase,
  extractTokenFromPreviewUrl,
  startTestDatabase,
  stopTestDatabase,
} from './helpers/testDb';

describe('Real-Time New Order Socket.IO Notification System', () => {
  const app = createApp();

  beforeAll(async () => {
    await startTestDatabase();
  });

  beforeEach(async () => {
    menuCacheService.clearAll();
    await clearTestDatabase();
  });

  afterAll(async () => {
    await closeSocketServer();
    await stopTestDatabase();
  });

  async function setupRestaurant(email: string, name: string) {
    await request(app).post('/api/v1/auth/register').send({
      name: `Owner ${name}`,
      email,
      phone: '+91 9876543210',
      password: 'OwnerPassword123!',
      confirmPassword: 'OwnerPassword123!',
      acceptTerms: true,
    });
    const verifyToken = extractTokenFromPreviewUrl(
      emailService.getRecentDevPreviews()[0]?.actionUrl
    );
    const verifyRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: verifyToken });
    const onboardRes = await request(app)
      .post('/api/v1/onboarding/restaurant')
      .set('Authorization', `Bearer ${verifyRes.body.data.accessToken}`)
      .send({
        name,
        email,
        phone: '+91 9876500000',
        restaurantType: 'Casual Dining',
        address: {
          street: '10 MG Road',
          city: 'Bengaluru',
          state: 'KA',
          postalCode: '560001',
          country: 'India',
        },
      });

    const accessToken = onboardRes.body.data.accessToken as string;
    const restaurantId = onboardRes.body.data.restaurant._id as string;
    const slug = onboardRes.body.data.restaurant.slug as string;

    const tableRes = await request(app)
      .post('/api/v1/tables')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ tableNumber: 'T-04', displayName: 'Table 04', capacity: 4, floor: 'Main Hall' });
    const tableId = tableRes.body.data.table.id as string;

    const qrListRes = await request(app)
      .get('/api/v1/tables/qr/list')
      .set('Authorization', `Bearer ${accessToken}`);
    const qrUrl = qrListRes.body.data.items[0].qrUrl as string;
    const qrToken = decodeURIComponent(qrUrl.split('/qr/')[1] ?? '');

    await request(app)
      .post(`/api/v1/tables/${tableId}/sessions/open`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ guestCount: 2, guestName: 'Guest' });

    const catRes = await request(app)
      .post('/api/v1/menu/categories')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Starters', isActive: true, isPublished: true });

    const itemRes = await request(app)
      .post('/api/v1/menu/items')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        categoryId: catRes.body.data.id,
        name: 'Crispy Paneer Tikka',
        price: 225,
        dietaryType: 'VEG',
        preparationTime: 15,
      });

    return {
      accessToken,
      restaurantId,
      slug,
      tableId,
      qrToken,
      menuItemId: itemRes.body.data.id as string,
    };
  }

  async function inviteAndAcceptStaff(
    ownerToken: string,
    email: string,
    staffName: string,
    role: 'MANAGER' | 'KITCHEN' | 'WAITER'
  ): Promise<string> {
    const inviteRes = await request(app)
      .post('/api/v1/staff/invitations')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email, staffName, role });
    expect(inviteRes.status).toBe(201);
    const token = extractTokenFromPreviewUrl(inviteRes.body.data.devEmailPreview.actionUrl);

    const acceptRes = await request(app).post('/api/v1/staff/invitations/accept').send({
      token,
      name: staffName,
      password: 'StaffPassword123!',
      confirmPassword: 'StaffPassword123!',
    });
    expect(acceptRes.status).toBe(200);
    return acceptRes.body.data.accessToken as string;
  }

  it('emits new-order once per new order to Owner, Manager, Kitchen & Waiter of the same restaurant, blocks other tenants, and ignores replays/status updates', async () => {
    const restA = await setupRestaurant('owner-alerts-a@restro.com', 'Restro Alpha');
    const restB = await setupRestaurant('owner-alerts-b@restro.com', 'Restro Beta');

    const [managerToken, kitchenToken, waiterToken] = await Promise.all([
      inviteAndAcceptStaff(restA.accessToken, 'manager-a@restro.com', 'Manager Priya', 'MANAGER'),
      inviteAndAcceptStaff(restA.accessToken, 'kitchen-a@restro.com', 'Chef Kabir', 'KITCHEN'),
      inviteAndAcceptStaff(restA.accessToken, 'waiter-a@restro.com', 'Waiter Sam', 'WAITER'),
    ]);

    const httpServer = http.createServer(app);
    initializeSocketServer(httpServer);
    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => resolve());
    });

    const addr = httpServer.address() as { port: number };
    const wsUrl = `http://127.0.0.1:${addr.port}`;

    let ownerSock: ClientSocket | null = null;
    let managerSock: ClientSocket | null = null;
    let kitchenSock: ClientSocket | null = null;
    let waiterSock: ClientSocket | null = null;
    let restBSock: ClientSocket | null = null;
    let anonSock: ClientSocket | null = null;

    try {
      ownerSock = createSocketClient(wsUrl, {
        auth: { token: restA.accessToken },
        transports: ['websocket'],
      });
      managerSock = createSocketClient(wsUrl, {
        auth: { token: managerToken },
        transports: ['websocket'],
      });
      kitchenSock = createSocketClient(wsUrl, {
        auth: { token: kitchenToken },
        transports: ['websocket'],
      });
      waiterSock = createSocketClient(wsUrl, {
        auth: { token: waiterToken },
        transports: ['websocket'],
      });
      restBSock = createSocketClient(wsUrl, {
        auth: { token: restB.accessToken },
        transports: ['websocket'],
      });
      anonSock = createSocketClient(wsUrl, {
        transports: ['websocket'],
      });

      await Promise.all([
        new Promise<void>((resolve) => ownerSock!.on('connect', () => resolve())),
        new Promise<void>((resolve) => managerSock!.on('connect', () => resolve())),
        new Promise<void>((resolve) => kitchenSock!.on('connect', () => resolve())),
        new Promise<void>((resolve) => waiterSock!.on('connect', () => resolve())),
        new Promise<void>((resolve) => restBSock!.on('connect', () => resolve())),
        new Promise<void>((resolve) => anonSock!.on('connect', () => resolve())),
      ]);

      // Verify tenant isolation on explicit room:join
      const [restBJoinAck, anonJoinAck] = await Promise.all([
        new Promise<{ ok: boolean; code?: string }>((resolve) => {
          restBSock!.emit(
            SOCKET_EVENTS.ROOM_JOIN,
            { room: `restaurant:${restA.restaurantId}:orders` },
            (ack: { ok: boolean; code?: string }) => resolve(ack)
          );
        }),
        new Promise<{ ok: boolean; code?: string }>((resolve) => {
          anonSock!.emit(
            SOCKET_EVENTS.ROOM_JOIN,
            { room: `restaurant:${restA.restaurantId}:orders` },
            (ack: { ok: boolean; code?: string }) => resolve(ack)
          );
        }),
      ]);
      expect(restBJoinAck.ok).toBe(false);
      expect(restBJoinAck.code).toBe('FORBIDDEN_ROOM');
      expect(anonJoinAck.ok).toBe(false);
      expect(anonJoinAck.code).toBe('FORBIDDEN_ROOM');

      const ownerEvents: Record<string, unknown>[] = [];
      const managerEvents: Record<string, unknown>[] = [];
      const kitchenEvents: Record<string, unknown>[] = [];
      const waiterEvents: Record<string, unknown>[] = [];
      const restBEvents: Record<string, unknown>[] = [];
      const anonEvents: Record<string, unknown>[] = [];

      ownerSock.on(SOCKET_EVENTS.NEW_ORDER, (p) => ownerEvents.push(p));
      managerSock.on(SOCKET_EVENTS.NEW_ORDER, (p) => managerEvents.push(p));
      kitchenSock.on(SOCKET_EVENTS.NEW_ORDER, (p) => kitchenEvents.push(p));
      waiterSock.on(SOCKET_EVENTS.NEW_ORDER, (p) => waiterEvents.push(p));
      restBSock.on(SOCKET_EVENTS.NEW_ORDER, (p) => restBEvents.push(p));
      anonSock.on(SOCKET_EVENTS.NEW_ORDER, (p) => anonEvents.push(p));

      // Wait briefly so initial socket auto-joins settle
      await new Promise((resolve) => setTimeout(resolve, 100));

      // 1. Customer places a new order
      const orderPayload = {
        qrToken: restA.qrToken,
        idempotencyKey: 'new-order-notif-1',
        customerName: 'Aarav',
        customerPhone: '9876543219',
        items: [{ menuItemId: restA.menuItemId, quantity: 2 }],
      };

      const orderRes = await request(app)
        .post(`/api/v1/public/restaurants/${restA.slug}/orders`)
        .send(orderPayload);
      expect(orderRes.status).toBe(201);

      await new Promise((resolve) => setTimeout(resolve, 180));

      expect(ownerEvents).toHaveLength(1);
      expect(managerEvents).toHaveLength(1);
      expect(kitchenEvents).toHaveLength(1);
      expect(waiterEvents).toHaveLength(1);
      expect(restBEvents).toHaveLength(0);
      expect(anonEvents).toHaveLength(0);

      const alert = ownerEvents[0] as {
        eventId: string;
        orderId: string;
        orderNumber: string;
        restaurantId: string;
        tableName: string;
        totalAmount: number;
        itemCount: number;
        status: string;
      };
      expect(alert.eventId).toBeTruthy();
      expect(alert.orderId).toBeTruthy();
      expect(alert.orderNumber).toBe(orderRes.body.data.orderNumber);
      expect(alert.restaurantId).toBe(restA.restaurantId);
      expect(alert.tableName).toBe('Table 04');
      expect(alert.totalAmount).toBe(450);
      expect(alert.itemCount).toBe(2);
      expect(alert.status).toBe('RECEIVED');
      expect(JSON.stringify(alert)).not.toContain('9876543219');

      // 2. Idempotent replay must NOT trigger a second new-order event
      const replayRes = await request(app)
        .post(`/api/v1/public/restaurants/${restA.slug}/orders`)
        .send(orderPayload);
      expect(replayRes.status).toBe(200);
      expect(replayRes.body.data.orderNumber).toBe(alert.orderNumber);

      await new Promise((resolve) => setTimeout(resolve, 120));
      expect(ownerEvents).toHaveLength(1);
      expect(kitchenEvents).toHaveLength(1);

      // 3. Kitchen accept & status transitions must NOT trigger new-order
      const acceptRes = await request(app)
        .post(`/api/v1/kitchen/orders/${alert.orderId}/accept`)
        .set('Authorization', `Bearer ${kitchenToken}`)
        .send({});
      expect(acceptRes.status).toBe(200);

      const prepRes = await request(app)
        .post(`/api/v1/kitchen/orders/${alert.orderId}/start`)
        .set('Authorization', `Bearer ${kitchenToken}`)
        .send({});
      expect(prepRes.status).toBe(200);

      await new Promise((resolve) => setTimeout(resolve, 120));
      expect(ownerEvents).toHaveLength(1);
      expect(managerEvents).toHaveLength(1);
      expect(kitchenEvents).toHaveLength(1);
      expect(waiterEvents).toHaveLength(1);
    } finally {
      ownerSock?.disconnect();
      managerSock?.disconnect();
      kitchenSock?.disconnect();
      waiterSock?.disconnect();
      restBSock?.disconnect();
      anonSock?.disconnect();
      await closeSocketServer();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  });
});
