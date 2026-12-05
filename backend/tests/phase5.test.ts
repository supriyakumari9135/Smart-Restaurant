import http from 'http';
import request from 'supertest';
import { io as createSocketClient, Socket as ClientSocket } from 'socket.io-client';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { closeSocketServer, initializeSocketServer } from '../src/config/socket';
import { SOCKET_EVENTS } from '../src/constants/socketEvents';
import { Order } from '../src/models/order.model';
import { Table } from '../src/models/table.model';
import { TableSession } from '../src/models/tableSession.model';
import { ordersService } from '../src/modules/orders/orders.service';
import { emailService } from '../src/services/email.service';
import { menuCacheService } from '../src/services/menuCache.service';
import {
  clearTestDatabase,
  extractTokenFromPreviewUrl,
  startTestDatabase,
  stopTestDatabase,
} from './helpers/testDb';

describe('Phase 5: Customer QR Ordering, Cart Pricing, Idempotency, Snapshots & Realtime Tracking', () => {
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

  async function setupRestaurantWithTableAndMenu(email: string, name: string) {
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

    // Create Table T-01 + fetch raw QR token
    const tableRes = await request(app)
      .post('/api/v1/tables')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ tableNumber: 'T-01', capacity: 4, floor: 'Ground Floor' });
    const tableId = tableRes.body.data.table.id as string;

    const qrListRes = await request(app)
      .get('/api/v1/tables/qr/list')
      .set('Authorization', `Bearer ${accessToken}`);
    const qrUrl = qrListRes.body.data.items[0].qrUrl as string;
    const qrToken = decodeURIComponent(qrUrl.split('/qr/')[1] ?? '');

    // Open active session
    const sessionRes = await request(app)
      .post(`/api/v1/tables/${tableId}/sessions/open`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ guestCount: 2, guestName: 'Walk-in Guest' });
    const sessionId = sessionRes.body.data.session._id as string;

    // Create category & food items & addons
    const catRes = await request(app)
      .post('/api/v1/menu/categories')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Pizzas', isActive: true, isPublished: true });

    const sizeGroupRes = await request(app)
      .post('/api/v1/menu/addon-groups')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Choose Size',
        selectionType: 'SINGLE',
        minSelections: 1,
        maxSelections: 1,
        isRequired: true,
      });
    const sizeGroupId = sizeGroupRes.body.data.id as string;

    const regularOpt = await request(app)
      .post(`/api/v1/menu/addon-groups/${sizeGroupId}/options`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Regular', price: 0, isAvailable: true });
    const largeOpt = await request(app)
      .post(`/api/v1/menu/addon-groups/${sizeGroupId}/options`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Large', price: 150, isAvailable: true });

    const toppingsGroupRes = await request(app)
      .post('/api/v1/menu/addon-groups')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Extra Toppings',
        selectionType: 'MULTIPLE',
        minSelections: 0,
        maxSelections: 2,
        isRequired: false,
      });
    const toppingsGroupId = toppingsGroupRes.body.data.id as string;

    const cheeseOpt = await request(app)
      .post(`/api/v1/menu/addon-groups/${toppingsGroupId}/options`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Extra Cheese', price: 40, isAvailable: true });
    const olivesOpt = await request(app)
      .post(`/api/v1/menu/addon-groups/${toppingsGroupId}/options`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Olives', price: 30, isAvailable: true });
    const unavailOpt = await request(app)
      .post(`/api/v1/menu/addon-groups/${toppingsGroupId}/options`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Truffle Shavings', price: 90, isAvailable: false });

    const pizzaItemRes = await request(app)
      .post('/api/v1/menu/items')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        categoryId: catRes.body.data.id,
        name: 'Paneer Tikka Pizza',
        price: 200,
        dietaryType: 'VEG',
        preparationTime: 18,
        addonGroupIds: [sizeGroupId, toppingsGroupId],
      });

    const soldOutItemRes = await request(app)
      .post('/api/v1/menu/items')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        categoryId: catRes.body.data.id,
        name: 'Sold Out Cake',
        price: 120,
        isAvailable: false,
        availabilityStatus: 'SOLD_OUT',
      });

    const draftItemRes = await request(app)
      .post('/api/v1/menu/items')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        categoryId: catRes.body.data.id,
        name: 'Unpublished Pasta',
        price: 250,
        isPublished: false,
      });

    return {
      accessToken,
      restaurantId,
      slug,
      tableId,
      qrToken,
      sessionId,
      categoryId: catRes.body.data.id as string,
      pizzaItemId: pizzaItemRes.body.data.id as string,
      soldOutItemId: soldOutItemRes.body.data.id as string,
      draftItemId: draftItemRes.body.data.id as string,
      sizeGroupId,
      regularOptId: regularOpt.body.data.id as string,
      largeOptId: largeOpt.body.data.id as string,
      toppingsGroupId,
      cheeseOptId: cheeseOpt.body.data.id as string,
      olivesOptId: olivesOpt.body.data.id as string,
      unavailOptId: unavailOpt.body.data.id as string,
    };
  }

  it('validates QR resolution, table status, cross-restaurant tokens, missing sessions, and expired sessions', async () => {
    const restA = await setupRestaurantWithTableAndMenu('qr-a@order.com', 'Spice Garden');
    const restB = await setupRestaurantWithTableAndMenu('qr-b@order.com', 'Ocean Grill');

    // Valid QR + active session
    const validRes = await request(app).get(
      `/api/v1/public/restaurants/${restA.slug}/qr/${restA.qrToken}`
    );
    expect(validRes.status).toBe(200);
    expect(validRes.body.data.session.isValid).toBe(true);
    expect(validRes.body.data.session.sessionId).toBe(restA.sessionId);
    expect(validRes.body.data.session.status).toBe('ACTIVE');
    expect(validRes.body.data.ordering.canPlaceOrder).toBe(true);

    // Invalid QR token
    const invalidRes = await request(app).get(
      `/api/v1/public/restaurants/${restA.slug}/qr/nonexistent_token_value_12345`
    );
    expect(invalidRes.status).toBe(404);

    // QR belonging to Restaurant A accessed via Restaurant B's slug
    const crossQr = await request(app).get(
      `/api/v1/public/restaurants/${restB.slug}/qr/${restA.qrToken}`
    );
    expect(crossQr.status).toBe(404);

    // Expired session detection & checkout rejection
    await TableSession.findByIdAndUpdate(restA.sessionId, {
      expiresAt: new Date(Date.now() - 60_000),
    });
    const expiredQr = await request(app).get(
      `/api/v1/public/restaurants/${restA.slug}/qr/${restA.qrToken}`
    );
    expect(expiredQr.status).toBe(200);
    expect(expiredQr.body.data.session.isValid).toBe(false);
    expect(expiredQr.body.data.session.sessionId).toBeNull();
    expect(expiredQr.body.data.session.status).toBe('EXPIRED');
    expect(expiredQr.body.data.ordering.canPlaceOrder).toBe(false);

    // Missing session checkout failure
    await TableSession.deleteMany({ restaurantId: restA.restaurantId });
    const noSessionOrder = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/orders`)
      .send({
        qrToken: restA.qrToken,
        idempotencyKey: 'idem-missing-session-1',
        items: [
          {
            menuItemId: restA.pizzaItemId,
            quantity: 1,
            selectedAddons: [{ addonGroupId: restA.sizeGroupId, optionIds: [restA.regularOptId] }],
          },
        ],
      });
    expect(noSessionOrder.status).toBe(409);
    expect(noSessionOrder.body.error.code).toBe('NO_ACTIVE_TABLE_SESSION');

    // Disabled table
    await Table.findByIdAndUpdate(restA.tableId, { isActive: false, status: 'INACTIVE' });
    const disabledQr = await request(app).get(
      `/api/v1/public/restaurants/${restA.slug}/qr/${restA.qrToken}`
    );
    expect(disabledQr.status).toBe(404);
  });

  it('enforces menu item availability, customization rules, cross-tenant rejection, and server price/tax calculation', async () => {
    const restA = await setupRestaurantWithTableAndMenu('menu-a@order.com', 'Royal Curry');
    const restB = await setupRestaurantWithTableAndMenu('menu-b@order.com', 'Bistro Two');

    // Empty cart rejected
    const emptyCart = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/orders`)
      .send({
        qrToken: restA.qrToken,
        idempotencyKey: 'idem-empty-cart',
        items: [],
      });
    expect(emptyCart.status).toBe(400);

    // Invalid quantity rejected
    const badQty = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/orders`)
      .send({
        qrToken: restA.qrToken,
        idempotencyKey: 'idem-bad-qty',
        items: [{ menuItemId: restA.pizzaItemId, quantity: 0 }],
      });
    expect(badQty.status).toBe(400);

    // Sold-out item rejected
    const soldOutOrder = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/orders`)
      .send({
        qrToken: restA.qrToken,
        idempotencyKey: 'idem-sold-out',
        items: [{ menuItemId: restA.soldOutItemId, quantity: 1 }],
      });
    expect(soldOutOrder.status).toBe(409);
    expect(soldOutOrder.body.error.code).toBe('ITEM_SOLD_OUT');

    // Unpublished item rejected
    const draftOrder = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/orders`)
      .send({
        qrToken: restA.qrToken,
        idempotencyKey: 'idem-draft-item',
        items: [{ menuItemId: restA.draftItemId, quantity: 1 }],
      });
    expect(draftOrder.status).toBe(409);

    // Cross-restaurant item rejected
    const crossItem = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/orders`)
      .send({
        qrToken: restA.qrToken,
        idempotencyKey: 'idem-cross-item',
        items: [{ menuItemId: restB.pizzaItemId, quantity: 1 }],
      });
    expect(crossItem.status).toBe(400);

    // Missing required addon group
    const missingRequired = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/orders`)
      .send({
        qrToken: restA.qrToken,
        idempotencyKey: 'idem-missing-req-addon',
        items: [{ menuItemId: restA.pizzaItemId, quantity: 1, selectedAddons: [] }],
      });
    expect(missingRequired.status).toBe(400);
    expect(missingRequired.body.error.code).toBe('REQUIRED_ADDON_MISSING');

    // Single selection violation
    const singleViolation = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/orders`)
      .send({
        qrToken: restA.qrToken,
        idempotencyKey: 'idem-single-viol',
        items: [
          {
            menuItemId: restA.pizzaItemId,
            quantity: 1,
            selectedAddons: [
              {
                addonGroupId: restA.sizeGroupId,
                optionIds: [restA.regularOptId, restA.largeOptId],
              },
            ],
          },
        ],
      });
    expect(singleViolation.status).toBe(400);
    expect(singleViolation.body.error.code).toBe('ADDON_SINGLE_SELECTION_EXCEEDED');

    // Unavailable addon option rejected
    const unavailAddon = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/orders`)
      .send({
        qrToken: restA.qrToken,
        idempotencyKey: 'idem-unavail-addon',
        items: [
          {
            menuItemId: restA.pizzaItemId,
            quantity: 1,
            selectedAddons: [
              { addonGroupId: restA.sizeGroupId, optionIds: [restA.regularOptId] },
              { addonGroupId: restA.toppingsGroupId, optionIds: [restA.unavailOptId] },
            ],
          },
        ],
      });
    expect(unavailAddon.status).toBe(409);
    expect(unavailAddon.body.error.code).toBe('ADDON_OPTION_UNAVAILABLE');

    // Configure 5% tax and 10% service charge on restaurant settings
    const settingsGet = await request(app)
      .get('/api/v1/restaurants/settings')
      .set('Authorization', `Bearer ${restA.accessToken}`);
    expect(settingsGet.status).toBe(200);

    await request(app)
      .put('/api/v1/restaurants/settings')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({
        billing: {
          taxRatePercent: 5,
          serviceChargePercent: 10,
        },
      });

    // Valid order: Paneer Pizza (200) + Large (150) + Extra Cheese (40) = 390 x 2 = 780 subtotal
    // Tax 5% = 39, Service Charge 10% = 78 -> Total = 897
    const okOrder = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/orders`)
      .send({
        qrToken: restA.qrToken,
        idempotencyKey: 'idem-valid-priced-order',
        customerName: 'Aarav',
        specialInstructions: 'Serve hot please',
        items: [
          {
            menuItemId: restA.pizzaItemId,
            quantity: 2,
            specialInstructions: 'Crispy crust',
            selectedAddons: [
              { addonGroupId: restA.sizeGroupId, optionIds: [restA.largeOptId] },
              { addonGroupId: restA.toppingsGroupId, optionIds: [restA.cheeseOptId] },
            ],
          },
        ],
      });
    expect(okOrder.status).toBe(201);
    expect(okOrder.body.data.orderNumber).toMatch(/^ORD-\d{4}-0001$/);
    expect(okOrder.body.data.status).toBe('RECEIVED');
    expect(okOrder.body.data.subtotal).toBe(780);
    expect(okOrder.body.data.taxAmount).toBe(39);
    expect(okOrder.body.data.serviceCharge).toBe(78);
    expect(okOrder.body.data.totalAmount).toBe(897);
    expect(okOrder.body.data.orderAccessToken).toBeTruthy();

    // Table transitioned to ORDERING
    const updatedTable = await Table.findById(restA.tableId).lean();
    expect(updatedTable?.status).toBe('ORDERING');
  });

  it('prevents duplicate orders on retries and concurrent requests, and blocks closed/paused restaurants', async () => {
    const restA = await setupRestaurantWithTableAndMenu('idem-a@order.com', 'Turbo Kitchen');

    const payload = {
      qrToken: restA.qrToken,
      idempotencyKey: 'idem-concurrent-key-999',
      items: [
        {
          menuItemId: restA.pizzaItemId,
          quantity: 1,
          selectedAddons: [{ addonGroupId: restA.sizeGroupId, optionIds: [restA.regularOptId] }],
        },
      ],
    };

    // Concurrent duplicate requests with identical idempotency key
    const [r1, r2, r3] = await Promise.all([
      request(app).post(`/api/v1/public/restaurants/${restA.slug}/orders`).send(payload),
      request(app).post(`/api/v1/public/restaurants/${restA.slug}/orders`).send(payload),
      request(app).post(`/api/v1/public/restaurants/${restA.slug}/orders`).send(payload),
    ]);

    expect([r1.status, r2.status, r3.status].every((s) => s === 200 || s === 201)).toBe(true);
    const numbers = new Set([
      r1.body.data.orderNumber,
      r2.body.data.orderNumber,
      r3.body.data.orderNumber,
    ]);
    expect(numbers.size).toBe(1);

    const dbCount = await Order.countDocuments({ restaurantId: restA.restaurantId });
    expect(dbCount).toBe(1);

    // Same idempotency key with tampered quantity -> rejected 409 conflict
    const tampered = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/orders`)
      .send({
        ...payload,
        items: [{ ...payload.items[0], quantity: 4 }],
      });
    expect(tampered.status).toBe(409);
    expect(tampered.body.error.code).toBe('IDEMPOTENCY_KEY_CONFLICT');

    // Pause orders rejects new orders
    await request(app)
      .patch('/api/v1/menu/settings/pause-orders')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ ordersPaused: true, pauseReason: 'Full kitchen' });

    const pausedRes = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/orders`)
      .send({ ...payload, idempotencyKey: 'idem-while-paused' });
    expect(pausedRes.status).toBe(409);
    expect(pausedRes.body.error.code).toBe('ORDERS_PAUSED');

    // Unpause then close restaurant -> rejects
    await request(app)
      .patch('/api/v1/menu/settings/pause-orders')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ ordersPaused: false });
    await request(app)
      .patch('/api/v1/menu/settings/restaurant-status')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ restaurantStatus: 'CLOSED' });

    const closedRes = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/orders`)
      .send({ ...payload, idempotencyKey: 'idem-while-closed' });
    expect(closedRes.status).toBe(409);
    expect(closedRes.body.error.code).toBe('RESTAURANT_CLOSED');
  });

  it('preserves historical order item & addon price snapshots even after owner edits menu prices', async () => {
    const restA = await setupRestaurantWithTableAndMenu('snap-a@order.com', 'Snapshot Cafe');

    // Order created at ₹200 base price (+ Regular ₹0)
    const createRes = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/orders`)
      .send({
        qrToken: restA.qrToken,
        idempotencyKey: 'idem-snapshot-test-200',
        items: [
          {
            menuItemId: restA.pizzaItemId,
            quantity: 1,
            selectedAddons: [{ addonGroupId: restA.sizeGroupId, optionIds: [restA.regularOptId] }],
          },
        ],
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.totalAmount).toBe(200);
    const accessToken = createRes.body.data.orderAccessToken as string;

    // Owner changes menu price from ₹200 to ₹250
    const editPriceRes = await request(app)
      .put(`/api/v1/menu/items/${restA.pizzaItemId}`)
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ price: 250 });
    expect(editPriceRes.status).toBe(200);
    expect(editPriceRes.body.data.price).toBe(250);

    // Fetch previously created order -> MUST STILL SHOW ₹200
    const oldOrderRes = await request(app).get(
      `/api/v1/public/restaurants/${restA.slug}/orders/${accessToken}`
    );
    expect(oldOrderRes.status).toBe(200);
    expect(oldOrderRes.body.data.items[0].basePrice).toBe(200);
    expect(oldOrderRes.body.data.items[0].unitPrice).toBe(200);
    expect(oldOrderRes.body.data.items[0].lineTotal).toBe(200);
    expect(oldOrderRes.body.data.subtotal).toBe(200);
    expect(oldOrderRes.body.data.totalAmount).toBe(200);
  });

  it('secures customer tracking tokens and streams realtime status updates safely per order room', async () => {
    const restA = await setupRestaurantWithTableAndMenu('track-a@order.com', 'Live Diner');
    const restB = await setupRestaurantWithTableAndMenu('track-b@order.com', 'Other Diner');

    const orderRes = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/orders`)
      .send({
        qrToken: restA.qrToken,
        idempotencyKey: 'idem-track-1',
        items: [
          {
            menuItemId: restA.pizzaItemId,
            quantity: 1,
            selectedAddons: [{ addonGroupId: restA.sizeGroupId, optionIds: [restA.regularOptId] }],
          },
        ],
      });
    expect(orderRes.status).toBe(201);
    const accessToken = orderRes.body.data.orderAccessToken as string;
    const orderNumber = orderRes.body.data.orderNumber as string;

    // Invalid token denied
    const badTrack = await request(app).get(
      `/api/v1/public/restaurants/${restA.slug}/orders/wrong_token_1234567890`
    );
    expect(badTrack.status).toBe(404);

    // Cross-restaurant tracking denied even with valid Restaurant A token
    const crossTrack = await request(app).get(
      `/api/v1/public/restaurants/${restB.slug}/orders/${accessToken}`
    );
    expect(crossTrack.status).toBe(404);

    // Valid tracking lookup exposes zero internal tokens/keys
    const validTrack = await request(app).get(
      `/api/v1/public/restaurants/${restA.slug}/orders/${accessToken}`
    );
    expect(validTrack.status).toBe(200);
    expect(validTrack.body.data.orderNumber).toBe(orderNumber);
    expect(JSON.stringify(validTrack.body.data)).not.toContain('idem-track-1');
    expect(JSON.stringify(validTrack.body.data)).not.toContain(accessToken);

    const dbOrder = await Order.findOne({
      restaurantId: restA.restaurantId,
      orderNumber,
    }).lean();
    expect(dbOrder).toBeTruthy();

    // Realtime Socket.IO order status update & isolation check
    const httpServer = http.createServer(app);
    initializeSocketServer(httpServer);

    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => resolve());
    });

    const addr = httpServer.address() as { port: number };
    const wsUrl = `http://127.0.0.1:${addr.port}`;

    let ownerCustomerClient: ClientSocket | null = null;
    let snoopingClient: ClientSocket | null = null;

    try {
      ownerCustomerClient = createSocketClient(wsUrl, { transports: ['websocket'] });
      snoopingClient = createSocketClient(wsUrl, { transports: ['websocket'] });

      await Promise.all([
        new Promise<void>((resolve) => ownerCustomerClient!.on('connect', () => resolve())),
        new Promise<void>((resolve) => snoopingClient!.on('connect', () => resolve())),
      ]);

      const okJoin = await new Promise<{ ok: boolean }>((resolve) => {
        ownerCustomerClient!.emit(
          SOCKET_EVENTS.ROOM_JOIN,
          `public:order:${restA.slug}:${accessToken}`,
          (ack: { ok: boolean }) => resolve(ack)
        );
      });
      expect(okJoin.ok).toBe(true);

      const deniedJoin = await new Promise<{ ok: boolean; code?: string }>((resolve) => {
        snoopingClient!.emit(
          SOCKET_EVENTS.ROOM_JOIN,
          `public:order:${restA.slug}:invalid_guessing_token_999`,
          (ack: { ok: boolean; code?: string }) => resolve(ack)
        );
      });
      expect(deniedJoin.ok).toBe(false);
      expect(deniedJoin.code).toBe('ORDER_ROOM_FORBIDDEN');

      let snooperGotEvent = false;
      snoopingClient.on(SOCKET_EVENTS.CUSTOMER_ORDER_STATUS_UPDATED, () => {
        snooperGotEvent = true;
      });

      const statusEventPromise = new Promise<{ order: { status: string; orderNumber: string } }>(
        (resolve) => {
          ownerCustomerClient!.on(SOCKET_EVENTS.CUSTOMER_ORDER_STATUS_UPDATED, (payload) => {
            resolve(payload);
          });
        }
      );

      await ordersService.updateOrderStatusInternal({
        restaurantId: restA.restaurantId,
        orderId: dbOrder!._id.toString(),
        status: 'PREPARING',
        note: 'Started on wood-fired oven',
      });

      const received = await statusEventPromise;
      expect(received.order.orderNumber).toBe(orderNumber);
      expect(received.order.status).toBe('PREPARING');

      await new Promise((resolve) => setTimeout(resolve, 150));
      expect(snooperGotEvent).toBe(false);
    } finally {
      ownerCustomerClient?.disconnect();
      snoopingClient?.disconnect();
      await closeSocketServer();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  });

  it('supports menu item variants, validates required/available variants, calculates server-side prices, and exposes snapshots to KDS', async () => {
    const restA = await setupRestaurantWithTableAndMenu('variants@order.com', 'Variant Bistro');

    const variantItemRes = await request(app)
      .post('/api/v1/menu/items')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({
        categoryId: restA.categoryId,
        subcategory: 'Wood-Fired',
        name: 'Artisan Pizza',
        price: 199,
        dietaryType: 'VEG',
        preparationTime: 16,
        variantRequired: true,
        addonGroupIds: [restA.toppingsGroupId],
        variants: [
          {
            name: 'Small Margherita',
            size: 'Small',
            flavour: 'Margherita',
            portion: 'Regular',
            price: 199,
            isAvailable: true,
            isDefault: true,
          },
          {
            name: 'Large Margherita',
            size: 'Large',
            flavour: 'Margherita',
            portion: 'Full',
            price: 399,
            isAvailable: true,
            isDefault: false,
          },
          {
            name: 'Medium Truffle',
            size: 'Medium',
            flavour: 'Truffle',
            portion: 'Regular',
            price: 499,
            isAvailable: false,
            isDefault: false,
          },
        ],
      });

    expect(variantItemRes.status).toBe(201);
    const variantItem = variantItemRes.body.data;
    expect(variantItem.subcategory).toBe('Wood-Fired');
    expect(variantItem.variantRequired).toBe(true);
    expect(variantItem.variants).toHaveLength(3);

    const largeVariant = variantItem.variants.find(
      (v: { name: string }) => v.name === 'Large Margherita'
    );
    const unavailableVariant = variantItem.variants.find(
      (v: { name: string }) => v.name === 'Medium Truffle'
    );

    // Public menu exposes subcategory & variants
    const publicMenuRes = await request(app).get(
      `/api/v1/public/restaurants/${restA.slug}/menu`
    );
    expect(publicMenuRes.status).toBe(200);
    const publicItem = publicMenuRes.body.data.items.find(
      (i: { id: string }) => i.id === variantItem.id
    );
    expect(publicItem.subcategory).toBe('Wood-Fired');
    expect(publicItem.variantRequired).toBe(true);
    expect(publicItem.variants).toHaveLength(3);

    // Missing required variant is rejected
    const missingVariantRes = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/orders`)
      .send({
        qrToken: restA.qrToken,
        idempotencyKey: 'idem-variant-missing-1',
        items: [{ menuItemId: variantItem.id, quantity: 1 }],
      });
    expect(missingVariantRes.status).toBe(400);
    expect(missingVariantRes.body.error.code).toBe('REQUIRED_VARIANT_MISSING');

    // Unavailable variant is rejected
    const unavailVariantRes = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/orders`)
      .send({
        qrToken: restA.qrToken,
        idempotencyKey: 'idem-variant-unavail-1',
        items: [
          {
            menuItemId: variantItem.id,
            variantId: unavailableVariant.id,
            quantity: 1,
          },
        ],
      });
    expect(unavailVariantRes.status).toBe(409);
    expect(unavailVariantRes.body.error.code).toBe('VARIANT_UNAVAILABLE');

    // Valid variant + addon + quantity + special instructions computes server-side price & snapshot
    const orderRes = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/orders`)
      .send({
        qrToken: restA.qrToken,
        idempotencyKey: 'idem-variant-valid-1',
        items: [
          {
            menuItemId: variantItem.id,
            variantId: largeVariant.id,
            quantity: 2,
            selectedAddons: [
              { addonGroupId: restA.toppingsGroupId, optionIds: [restA.cheeseOptId] },
            ],
            specialInstructions: 'Extra crispy',
          },
        ],
      });
    expect(orderRes.status).toBe(201);
    const order = orderRes.body.data;
    expect(order.totalAmount).toBe(878); // (399 + 40) * 2
    expect(order.items[0].unitPrice).toBe(439);
    expect(order.items[0].selectedVariant).toMatchObject({
      variantId: largeVariant.id,
      name: 'Large Margherita',
      size: 'Large',
      flavour: 'Margherita',
      portion: 'Full',
      price: 399,
    });

    // KDS queue exposes selectedVariant snapshot prominently
    const kdsRes = await request(app)
      .get('/api/v1/kitchen/orders')
      .set('Authorization', `Bearer ${restA.accessToken}`);
    expect(kdsRes.status).toBe(200);
    const kdsOrder = kdsRes.body.data.columns.NEW[0];
    expect(kdsOrder.items[0].selectedVariant).toMatchObject({
      name: 'Large Margherita',
      size: 'Large',
      flavour: 'Margherita',
      portion: 'Full',
      price: 399,
    });
    expect(kdsOrder.items[0].specialInstructions).toBe('Extra crispy');
  });
});
