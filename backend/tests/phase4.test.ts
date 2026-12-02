import http from 'http';
import request from 'supertest';
import { io as createSocketClient, Socket as ClientSocket } from 'socket.io-client';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { closeSocketServer, initializeSocketServer } from '../src/config/socket';
import { SOCKET_EVENTS } from '../src/constants/socketEvents';
import { Restaurant } from '../src/models/restaurant.model';
import { emailService } from '../src/services/email.service';
import { menuCacheService } from '../src/services/menuCache.service';
import {
  clearTestDatabase,
  extractTokenFromPreviewUrl,
  startTestDatabase,
  stopTestDatabase,
} from './helpers/testDb';

// Minimal valid 1x1 PNG binary buffer
const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde,
]);

// Minimal JPEG SOI + APP0 signature buffer (>12 bytes)
const VALID_JPEG_BUFFER = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
]);

describe('Phase 4: Digital Menu Management, Addons, Images, Availability, Public Menu & Realtime', () => {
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

  async function onboardOwner(email: string, restaurantName: string) {
    await request(app).post('/api/v1/auth/register').send({
      name: `Owner of ${restaurantName}`,
      email,
      phone: '+1 555-0100',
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
        name: restaurantName,
        email,
        phone: '+1 555-0200',
        restaurantType: 'Bistro',
        address: {
          street: '42 Market St',
          city: 'Austin',
          state: 'TX',
          postalCode: '78701',
          country: 'USA',
        },
      });
    return {
      accessToken: onboardRes.body.data.accessToken as string,
      restaurantId: onboardRes.body.data.restaurant._id as string,
      slug: onboardRes.body.data.restaurant.slug as string,
    };
  }

  it('manages categories CRUD, prevents duplicates, reorders, protects cross-tenant access, and blocks unsafe deletion', async () => {
    const restA = await onboardOwner('cat-a@menu.com', 'Pizza Palace');
    const restB = await onboardOwner('cat-b@menu.com', 'Taco Corner');

    const c1 = await request(app)
      .post('/api/v1/menu/categories')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ name: 'Pizza', description: 'Wood fired', displayOrder: 0 });
    expect(c1.status).toBe(201);

    const c2 = await request(app)
      .post('/api/v1/menu/categories')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ name: 'Beverages', displayOrder: 1 });
    expect(c2.status).toBe(201);

    // Reject duplicate category slug inside same restaurant
    const dup = await request(app)
      .post('/api/v1/menu/categories')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ name: 'Pizza', description: 'Duplicate' });
    expect(dup.status).toBe(409);

    // Update category
    const updated = await request(app)
      .put(`/api/v1/menu/categories/${c1.body.data.id}`)
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ description: 'Artisan wood fired pizzas' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.description).toBe('Artisan wood fired pizzas');

    // Cross-tenant isolation on read & delete
    const crossRead = await request(app)
      .get(`/api/v1/menu/categories/${c1.body.data.id}`)
      .set('Authorization', `Bearer ${restB.accessToken}`);
    expect(crossRead.status).toBe(404);

    const crossDel = await request(app)
      .delete(`/api/v1/menu/categories/${c1.body.data.id}`)
      .set('Authorization', `Bearer ${restB.accessToken}`);
    expect(crossDel.status).toBe(404);

    // Reorder categories
    const reorderRes = await request(app)
      .patch('/api/v1/menu/categories/reorder')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ orderedIds: [c2.body.data.id, c1.body.data.id] });
    expect(reorderRes.status).toBe(200);
    expect(reorderRes.body.data[0].id).toBe(c2.body.data.id);

    // Add item under Pizza so unsafe deletion is blocked
    const itemRes = await request(app)
      .post('/api/v1/menu/items')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({
        categoryId: c1.body.data.id,
        name: 'Margherita Pizza',
        price: 14.5,
        dietaryType: 'VEG',
        preparationTime: 18,
      });
    expect(itemRes.status).toBe(201);

    const blockedDelete = await request(app)
      .delete(`/api/v1/menu/categories/${c1.body.data.id}`)
      .set('Authorization', `Bearer ${restA.accessToken}`);
    expect(blockedDelete.status).toBe(409);
    expect(blockedDelete.body.error.code).toBe('CATEGORY_HAS_ITEMS');

    // Reassign item to Beverages during deletion
    const reassignedDelete = await request(app)
      .delete(
        `/api/v1/menu/categories/${c1.body.data.id}?reassignCategoryId=${c2.body.data.id}`
      )
      .set('Authorization', `Bearer ${restA.accessToken}`);
    expect(reassignedDelete.status).toBe(200);

    // Delete empty unused category cleanly
    const c3 = await request(app)
      .post('/api/v1/menu/categories')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ name: 'Desserts' });
    const delUnused = await request(app)
      .delete(`/api/v1/menu/categories/${c3.body.data.id}`)
      .set('Authorization', `Bearer ${restA.accessToken}`);
    expect(delUnused.status).toBe(200);
  });

  it('validates food items, duplication, prices, prep times, addon groups/options & cross-tenant references', async () => {
    const restA = await onboardOwner('item-a@menu.com', 'Chef Bistro');
    const restB = await onboardOwner('item-b@menu.com', 'Other Bistro');

    const catA = await request(app)
      .post('/api/v1/menu/categories')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ name: 'Mains' });
    const catB = await request(app)
      .post('/api/v1/menu/categories')
      .set('Authorization', `Bearer ${restB.accessToken}`)
      .send({ name: 'Mains B' });

    // Reject invalid SINGLE addon group (maxSelections != 1)
    const badSingleGroup = await request(app)
      .post('/api/v1/menu/addon-groups')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({
        name: 'Choose Size',
        selectionType: 'SINGLE',
        minSelections: 1,
        maxSelections: 3,
        isRequired: true,
      });
    expect(badSingleGroup.status).toBe(400);

    // Reject required group with minSelections = 0
    const badRequiredGroup = await request(app)
      .post('/api/v1/menu/addon-groups')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({
        name: 'Required Toppings',
        selectionType: 'MULTIPLE',
        minSelections: 0,
        maxSelections: 3,
        isRequired: true,
      });
    expect(badRequiredGroup.status).toBe(400);

    // Create valid SINGLE & MULTIPLE addon groups + options
    const sizeGroup = await request(app)
      .post('/api/v1/menu/addon-groups')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({
        name: 'Choose Pizza Size',
        selectionType: 'SINGLE',
        minSelections: 1,
        maxSelections: 1,
        isRequired: true,
      });
    expect(sizeGroup.status).toBe(201);

    const badOpt = await request(app)
      .post(`/api/v1/menu/addon-groups/${sizeGroup.body.data.id}/options`)
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ name: 'Invalid Price', price: -5 });
    expect(badOpt.status).toBe(400);

    const optMedium = await request(app)
      .post(`/api/v1/menu/addon-groups/${sizeGroup.body.data.id}/options`)
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ name: 'Medium', price: 80, isAvailable: true });
    expect(optMedium.status).toBe(201);

    const groupB = await request(app)
      .post('/api/v1/menu/addon-groups')
      .set('Authorization', `Bearer ${restB.accessToken}`)
      .send({
        name: 'Secret Group B',
        selectionType: 'SINGLE',
        minSelections: 0,
        maxSelections: 1,
        isRequired: false,
      });
    expect(groupB.status).toBe(201);

    // Reject negative price and cross-tenant category / addonGroup references
    const badPrice = await request(app)
      .post('/api/v1/menu/items')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({
        categoryId: catA.body.data.id,
        name: 'Negative Pizza',
        price: -10,
      });
    expect(badPrice.status).toBe(400);

    const badPrep = await request(app)
      .post('/api/v1/menu/items')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({
        categoryId: catA.body.data.id,
        name: 'Impossible Prep',
        price: 100,
        preparationTime: -4,
      });
    expect(badPrep.status).toBe(400);

    const crossCategory = await request(app)
      .post('/api/v1/menu/items')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({
        categoryId: catB.body.data.id,
        name: 'Cross Cat Dish',
        price: 150,
      });
    expect(crossCategory.status).toBe(400);

    const crossAddon = await request(app)
      .post('/api/v1/menu/items')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({
        categoryId: catA.body.data.id,
        name: 'Cross Addon Dish',
        price: 150,
        addonGroupIds: [groupB.body.data.id],
      });
    expect(crossAddon.status).toBe(400);

    // Create valid food item with Restaurant A addonGroup
    const createdItem = await request(app)
      .post('/api/v1/menu/items')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({
        categoryId: catA.body.data.id,
        name: 'Truffle Pasta',
        shortDescription: 'Creamy black truffle',
        price: 299,
        compareAtPrice: 349,
        itemType: 'FOOD',
        dietaryType: 'VEG',
        preparationTime: 22,
        addonGroupIds: [sizeGroup.body.data.id],
      });
    expect(createdItem.status).toBe(201);
    const itemId = createdItem.body.data.id as string;

    // Duplicate item -> starts unpublished
    const dupRes = await request(app)
      .post(`/api/v1/menu/items/${itemId}/duplicate`)
      .set('Authorization', `Bearer ${restA.accessToken}`);
    expect(dupRes.status).toBe(201);
    expect(dupRes.body.data.isPublished).toBe(false);
    expect(dupRes.body.data.name).toContain('(Copy)');

    // Update bestseller, publish, and availability
    const bestRes = await request(app)
      .patch(`/api/v1/menu/items/${itemId}/bestseller`)
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ value: true });
    expect(bestRes.status).toBe(200);
    expect(bestRes.body.data.isBestseller).toBe(true);

    const availRes = await request(app)
      .patch(`/api/v1/menu/items/${itemId}/availability`)
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ status: 'SOLD_OUT', reason: 'Out of truffles tonight' });
    expect(availRes.status).toBe(200);
    expect(availRes.body.data.isAvailable).toBe(false);
    expect(availRes.body.data.availabilitySettings.status).toBe('SOLD_OUT');
    expect(availRes.body.data.availabilitySettings.lastChangedBy).toBeTruthy();

    const delRes = await request(app)
      .delete(`/api/v1/menu/items/${dupRes.body.data.id}`)
      .set('Authorization', `Bearer ${restA.accessToken}`);
    expect(delRes.status).toBe(200);
  });

  it('enforces image validation (MIME, magic-bytes, 5MB limit), authorization, and cross-tenant isolation', async () => {
    const restA = await onboardOwner('img-a@menu.com', 'Photo Kitchen A');
    const restB = await onboardOwner('img-b@menu.com', 'Photo Kitchen B');

    // Unauthenticated upload blocked
    const noAuth = await request(app)
      .post('/api/v1/menu/images/upload')
      .attach('image', VALID_PNG_BUFFER, { filename: 'dish.png', contentType: 'image/png' });
    expect(noAuth.status).toBe(401);

    // Invalid MIME rejected
    const badMime = await request(app)
      .post('/api/v1/menu/images/upload')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .attach('image', Buffer.from('%PDF-1.4 fake'), {
        filename: 'menu.pdf',
        contentType: 'application/pdf',
      });
    expect(badMime.status).toBe(400);

    // Spoofed binary header rejected (declared PNG, actually plain text)
    const spoofed = await request(app)
      .post('/api/v1/menu/images/upload')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .attach('image', Buffer.from('not really a png image at all'), {
        filename: 'evil.png',
        contentType: 'image/png',
      });
    expect(spoofed.status).toBe(400);
    expect(spoofed.body.error.code).toBe('INVALID_IMAGE_CONTENT');

    // Oversized image (>5MB) rejected
    const bigBuffer = Buffer.concat([VALID_PNG_BUFFER, Buffer.alloc(5 * 1024 * 1024 + 100)]);
    const oversized = await request(app)
      .post('/api/v1/menu/images/upload')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .attach('image', bigBuffer, {
        filename: 'huge.png',
        contentType: 'image/png',
      });
    expect(oversized.status).toBe(400);
    expect(oversized.body.error.code).toBe('IMAGE_TOO_LARGE');

    // Valid JPEG upload succeeds (placeholder fallback in test env without Cloudinary creds)
    const okUpload = await request(app)
      .post('/api/v1/menu/images/upload')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .attach('image', VALID_JPEG_BUFFER, {
        filename: 'pizza.jpg',
        contentType: 'image/jpeg',
      });
    expect(okUpload.status).toBe(201);
    const imageId = okUpload.body.data.id as string;

    // Cross-tenant delete blocked
    const crossDel = await request(app)
      .delete(`/api/v1/menu/images/${imageId}`)
      .set('Authorization', `Bearer ${restB.accessToken}`);
    expect(crossDel.status).toBe(404);

    // Owner delete succeeds
    const ownDel = await request(app)
      .delete(`/api/v1/menu/images/${imageId}`)
      .set('Authorization', `Bearer ${restA.accessToken}`);
    expect(ownDel.status).toBe(200);
  });

  it('controls restaurant availability, pause orders, busy mode, dine-in, public menu API & privacy', async () => {
    const restA = await onboardOwner('pub-a@menu.com', 'Sunset Grill');

    const catRes = await request(app)
      .post('/api/v1/menu/categories')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ name: 'Starters', isActive: true, isPublished: true });

    const pubItemRes = await request(app)
      .post('/api/v1/menu/items')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({
        categoryId: catRes.body.data.id,
        name: 'Crispy Paneer',
        price: 180,
        preparationTime: 12,
        isPublished: true,
        isAvailable: true,
      });

    const draftItemRes = await request(app)
      .post('/api/v1/menu/items')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({
        categoryId: catRes.body.data.id,
        name: 'Secret Chef Draft',
        price: 999,
        isPublished: false,
      });

    // Busy mode + Pause orders while restaurant stays OPEN
    const busyRes = await request(app)
      .patch('/api/v1/menu/settings/busy-mode')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ busyMode: true, busyModePrepAdjustment: 15 });
    expect(busyRes.status).toBe(200);
    expect(busyRes.body.data.busyMode).toBe(true);
    expect(busyRes.body.data.estimatedPreparationTime).toBe(35);

    const pauseRes = await request(app)
      .patch('/api/v1/menu/settings/pause-orders')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ ordersPaused: true, pauseReason: 'Kitchen catching up' });
    expect(pauseRes.status).toBe(200);
    expect(pauseRes.body.data.restaurantStatus).toBe('OPEN');
    expect(pauseRes.body.data.ordersPaused).toBe(true);
    expect(pauseRes.body.data.canAcceptOrders).toBe(false);

    const dineInRes = await request(app)
      .patch('/api/v1/menu/settings/dine-in')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ dineInEnabled: false });
    expect(dineInRes.status).toBe(200);
    expect(dineInRes.body.data.dineInEnabled).toBe(false);

    // Mark published item SOLD_OUT
    await request(app)
      .patch(`/api/v1/menu/items/${pubItemRes.body.data.id}/availability`)
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ status: 'SOLD_OUT' });

    // Fetch Public Menu API
    const publicMenu = await request(app).get(
      `/api/v1/public/restaurants/${restA.slug}/menu?search=Paneer&categoryId=${catRes.body.data.id}`
    );
    expect(publicMenu.status).toBe(200);
    expect(publicMenu.body.data.items).toHaveLength(1);
    expect(publicMenu.body.data.items[0].availabilityStatus).toBe('SOLD_OUT');
    expect(publicMenu.body.data.items[0].preparationTime).toBe(27); // 12 + 15 busy mode adjustment

    // Ensure unpublished draft is NOT exposed on public endpoint
    const serialized = JSON.stringify(publicMenu.body.data);
    expect(serialized).not.toContain('Secret Chef Draft');
    expect(serialized).not.toContain('pub-a@menu.com');
    expect(serialized).not.toContain(draftItemRes.body.data.id);

    // Resume orders & close restaurant status
    await request(app)
      .patch('/api/v1/menu/settings/pause-orders')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ ordersPaused: false });
    await request(app)
      .patch('/api/v1/menu/settings/restaurant-status')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ restaurantStatus: 'CLOSED' });

    const pubAvail = await request(app).get(
      `/api/v1/public/restaurants/${restA.slug}/menu/availability`
    );
    expect(pubAvail.status).toBe(200);
    expect(pubAvail.body.data.restaurantStatus).toBe('CLOSED');
    expect(pubAvail.body.data.canAcceptOrders).toBe(false);

    // Unpublish entire menu -> public menu returns 404
    await request(app)
      .put('/api/v1/menu/settings')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ menuPublished: false });

    const unpublishedPublic = await request(app).get(
      `/api/v1/public/restaurants/${restA.slug}/menu`
    );
    expect(unpublishedPublic.status).toBe(404);

    // Invalid slug rejected
    const badSlug = await request(app).get('/api/v1/public/restaurants/nonexistent-slug/menu');
    expect(badSlug.status).toBe(404);

    // Suspended restaurant rejected
    await Restaurant.findByIdAndUpdate(restA.restaurantId, { status: 'SUSPENDED' });
    const suspendedPub = await request(app).get(
      `/api/v1/public/restaurants/${restA.slug}/menu/availability`
    );
    expect(suspendedPub.status).toBe(404);
  });

  it('broadcasts realtime menu and availability updates strictly within tenant rooms', async () => {
    const restA = await onboardOwner('sock-a@menu.com', 'Socket Bistro A');
    const restB = await onboardOwner('sock-b@menu.com', 'Socket Bistro B');

    const catA = await request(app)
      .post('/api/v1/menu/categories')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ name: 'Soups' });

    const itemA = await request(app)
      .post('/api/v1/menu/items')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({
        categoryId: catA.body.data.id,
        name: 'Tomato Basil Soup',
        price: 120,
      });

    const httpServer = http.createServer(app);
    initializeSocketServer(httpServer);

    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => resolve());
    });

    const addr = httpServer.address() as { port: number };
    const wsUrl = `http://127.0.0.1:${addr.port}`;

    let clientA: ClientSocket | null = null;
    let clientB: ClientSocket | null = null;

    try {
      clientA = createSocketClient(wsUrl, {
        auth: { token: restA.accessToken },
        transports: ['websocket'],
      });
      clientB = createSocketClient(wsUrl, {
        auth: { token: restB.accessToken },
        transports: ['websocket'],
      });

      await Promise.all([
        new Promise<void>((resolve) => clientA!.on('connect', () => resolve())),
        new Promise<void>((resolve) => clientB!.on('connect', () => resolve())),
      ]);

      // Restaurant B attempts to join Restaurant A's private room -> must be denied
      const joinAck = await new Promise<{ ok: boolean; code?: string }>((resolve) => {
        clientB!.emit(
          SOCKET_EVENTS.ROOM_JOIN,
          `restaurant:${restA.restaurantId}`,
          (ack: { ok: boolean; code?: string }) => resolve(ack)
        );
      });
      expect(joinAck.ok).toBe(false);
      expect(joinAck.code).toBe('FORBIDDEN_ROOM');

      let clientBReceivedEvent = false;
      clientB.on(SOCKET_EVENTS.MENU_ITEM_AVAILABILITY_CHANGED, () => {
        clientBReceivedEvent = true;
      });

      const eventPromise = new Promise<{
        itemId: string;
        isAvailable: boolean;
        availabilityStatus: string;
      }>((resolve) => {
        clientA!.on(SOCKET_EVENTS.MENU_ITEM_AVAILABILITY_CHANGED, (payload) => {
          resolve(payload);
        });
      });

      await request(app)
        .patch(`/api/v1/menu/items/${itemA.body.data.id}/availability`)
        .set('Authorization', `Bearer ${restA.accessToken}`)
        .send({ status: 'SOLD_OUT' });

      const received = await eventPromise;
      expect(received.itemId).toBe(itemA.body.data.id);
      expect(received.isAvailable).toBe(false);
      expect(received.availabilityStatus).toBe('SOLD_OUT');

      await new Promise((resolve) => setTimeout(resolve, 150));
      expect(clientBReceivedEvent).toBe(false);
    } finally {
      clientA?.disconnect();
      clientB?.disconnect();
      await closeSocketServer();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  });
});
