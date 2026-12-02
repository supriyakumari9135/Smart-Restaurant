import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { WEEKDAYS } from '../src/models/restaurant.model';
import { emailService } from '../src/services/email.service';
import {
  clearTestDatabase,
  extractTokenFromPreviewUrl,
  startTestDatabase,
  stopTestDatabase,
} from './helpers/testDb';

describe('Phase 3: Restaurant Profile, Settings, Tables, Dining Sections, Sessions, Reservations & QR', () => {
  const app = createApp();

  beforeAll(async () => {
    await startTestDatabase();
  });

  beforeEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await stopTestDatabase();
  });

  async function onboardOwner(email: string, restaurantName: string) {
    await request(app).post('/api/v1/auth/register').send({
      name: 'Owner Test',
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
        restaurantType: 'Fine Dining',
        address: {
          street: '100 Main St',
          city: 'Austin',
          state: 'TX',
          postalCode: '78701',
          country: 'USA',
        },
      });
    return {
      accessToken: onboardRes.body.data.accessToken as string,
      restaurantId: onboardRes.body.data.restaurant._id as string,
    };
  }

  it('updates restaurant profile, operating hours, branding media, and settings with validation', async () => {
    const owner = await onboardOwner('profile@rest.com', 'Saffron Bistro');

    // Reject overlapping intervals in operating hours
    const badHours = WEEKDAYS.map((day) => ({
      day,
      isClosed: false,
      intervals: [
        { open: '09:00', close: '14:00' },
        { open: '13:00', close: '22:00' },
      ],
    }));

    const badProfileRes = await request(app)
      .put('/api/v1/restaurants/profile')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ operatingHours: badHours });
    expect(badProfileRes.status).toBe(400);

    // Valid profile + branding update
    const validHours = WEEKDAYS.map((day) => ({
      day,
      isClosed: day === 'SUNDAY',
      intervals:
        day === 'SUNDAY'
          ? []
          : [
              { open: '09:00', close: '14:00' },
              { open: '17:00', close: '22:30' },
            ],
    }));

    const updateRes = await request(app)
      .put('/api/v1/restaurants/profile')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({
        displayName: 'Saffron Bistro Flagship',
        website: 'https://saffronbistro.example.com',
        operatingHours: validHours,
        branding: {
          primaryColor: '#2563EB',
          secondaryColor: '#F97316',
          displayName: 'Saffron Bistro Flagship',
        },
        businessInfo: {
          seatingAreasCount: 3,
          contactPerson: 'Aarav Mehta',
        },
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.restaurant.displayName).toBe('Saffron Bistro Flagship');

    // Upload branding placeholder media
    const mediaRes = await request(app)
      .post('/api/v1/restaurants/branding/media')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ assetType: 'logo', imageDataOrUrl: '/icons/brand-mark.svg' });
    expect(mediaRes.status).toBe(200);
    expect(mediaRes.body.data.upload.storageMode).toBe('placeholder');

    // Update settings
    const settingsRes = await request(app)
      .put('/api/v1/restaurants/settings')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({
        general: {
          displayName: 'Saffron Bistro Flagship',
          timezone: 'America/Chicago',
          currency: 'USD',
          language: 'en',
          defaultCountry: 'United States',
        },
        dining: {
          defaultTableCapacity: 4,
          reservationsEnabled: true,
          qrOrderingReady: true,
          allowMultipleActiveSessions: false,
          sessionExpiryMinutes: 120,
          cleaningWorkflowEnabled: true,
        },
      });
    expect(settingsRes.status).toBe(200);
    expect(settingsRes.body.data.settings.dining.sessionExpiryMinutes).toBe(120);
  });

  it('manages dining sections, bulk table creation, and safe section deletion with reassignment', async () => {
    const owner = await onboardOwner('tables@rest.com', 'Oak Grill');

    const sec1 = await request(app)
      .post('/api/v1/dining-sections')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ name: 'Main Dining', floor: 'Ground Floor', color: '#2563EB' });
    expect(sec1.status).toBe(201);
    const sec1Id = sec1.body.data.id as string;

    const sec2 = await request(app)
      .post('/api/v1/dining-sections')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ name: 'Rooftop', floor: 'Level 2', color: '#10B981' });
    const sec2Id = sec2.body.data.id as string;

    // Pre-create T-02 to test bulk skip without overwrite
    await request(app)
      .post('/api/v1/tables')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ tableNumber: 'T-02', capacity: 6, sectionId: sec1Id, floor: 'Ground Floor' });

    const bulkRes = await request(app)
      .post('/api/v1/tables/bulk')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({
        startNumber: 1,
        endNumber: 5,
        prefix: 'T-',
        zeroPad: true,
        defaultCapacity: 4,
        floor: 'Ground Floor',
        sectionId: sec1Id,
      });
    expect(bulkRes.status).toBe(201);
    expect(bulkRes.body.data.createdCount).toBe(4);
    expect(bulkRes.body.data.skippedCount).toBe(1);
    expect(bulkRes.body.data.skipped[0].tableNumber).toBe('T-02');

    // Deleting section with active tables fails unless reassigned
    const blockedDel = await request(app)
      .delete(`/api/v1/dining-sections/${sec1Id}`)
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(blockedDel.status).toBe(409);

    const safeDel = await request(app)
      .delete(`/api/v1/dining-sections/${sec1Id}?reassignToSectionId=${sec2Id}`)
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(safeDel.status).toBe(200);

    const sectionsAfter = await request(app)
      .get('/api/v1/dining-sections')
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(sectionsAfter.body.data).toHaveLength(1);
    expect(sectionsAfter.body.data[0].tableCount).toBe(5);
  });

  it('handles sessions, reservations, deletion guards, QR generation, regeneration & public QR resolution', async () => {
    const owner = await onboardOwner('qr@rest.com', 'Lotus Kitchen');
    const otherOwner = await onboardOwner('other@rest.com', 'Other Place');

    const tblRes = await request(app)
      .post('/api/v1/tables')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ tableNumber: 'T-10', capacity: 4, floor: 'Ground Floor' });
    const tableId = tblRes.body.data.table.id as string;

    // Cross-tenant isolation: otherOwner cannot read or regenerate owner's table
    const crossGet = await request(app)
      .get(`/api/v1/tables/${tableId}`)
      .set('Authorization', `Bearer ${otherOwner.accessToken}`);
    expect(crossGet.status).toBe(404);

    // QR list & download PNG + SVG
    const qrList = await request(app)
      .get('/api/v1/tables/qr/list')
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(qrList.status).toBe(200);
    const firstQrUrl = qrList.body.data.items[0].qrUrl as string;
    const firstToken = firstQrUrl.split('/qr/')[1];

    const dlPng = await request(app)
      .get(`/api/v1/tables/${tableId}/qr/download?format=png`)
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(dlPng.status).toBe(200);
    expect(dlPng.headers['content-type']).toContain('image/png');

    const dlSvg = await request(app)
      .get(`/api/v1/tables/${tableId}/qr/download?format=svg`)
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(dlSvg.status).toBe(200);
    expect(dlSvg.headers['content-type']).toContain('image/svg+xml');

    // Public QR resolution returns ONLY public safe fields
    const pubRes = await request(app).get(`/api/v1/public/qr/${firstToken}`);
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.table.tableNumber).toBe('T-10');
    expect(pubRes.body.data.table.qrVersion).toBe(1);
    expect(pubRes.body.data.restaurant.displayName).toBe('Lotus Kitchen');
    expect(pubRes.body.data.restaurant.ownerId).toBeUndefined();
    expect(pubRes.body.data.restaurant.subscription).toBeUndefined();

    // Regenerate QR -> old token invalidated, version incremented
    const regenRes = await request(app)
      .post(`/api/v1/tables/${tableId}/qr/regenerate`)
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(regenRes.status).toBe(200);
    expect(regenRes.body.data.qrVersion).toBe(2);
    const newToken = (regenRes.body.data.qrUrl as string).split('/qr/')[1];

    const oldScan = await request(app).get(`/api/v1/public/qr/${firstToken}`);
    expect(oldScan.status).toBe(404);

    const newScan = await request(app).get(`/api/v1/public/qr/${newToken}`);
    expect(newScan.status).toBe(200);
    expect(newScan.body.data.table.qrVersion).toBe(2);

    // Open session -> blocks table deletion while active
    const openSession = await request(app)
      .post(`/api/v1/tables/${tableId}/sessions/open`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ guestCount: 3, guestName: 'Maya' });
    expect(openSession.status).toBe(201);
    const sessionId = openSession.body.data.session._id as string;

    const delActive = await request(app)
      .delete(`/api/v1/tables/${tableId}`)
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(delActive.status).toBe(409);

    // Close session -> cleaningWorkflowEnabled transitions to CLEANING
    const closeSession = await request(app)
      .post(`/api/v1/tables/${tableId}/sessions/${sessionId}/close`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({});
    expect(closeSession.status).toBe(200);
    expect(closeSession.body.data.tableStatus).toBe('CLEANING');

    // Now deleting table soft-deactivates because historical session exists!
    const softDel = await request(app)
      .delete(`/api/v1/tables/${tableId}`)
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(softDel.status).toBe(200);
    expect(softDel.body.data.mode).toBe('deactivated');

    // Reservation capacity check on a fresh table
    const tbl2 = await request(app)
      .post('/api/v1/tables')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ tableNumber: 'T-11', capacity: 2, floor: 'Patio' });
    const table2Id = tbl2.body.data.table.id as string;

    const tooBigRes = await request(app)
      .post(`/api/v1/tables/${table2Id}/reservations`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({
        customerName: 'Large Party',
        customerPhone: '+1 555-9999',
        partySize: 6,
        reservedFor: new Date(Date.now() + 3600_000).toISOString(),
      });
    expect(tooBigRes.status).toBe(400);

    const validResv = await request(app)
      .post(`/api/v1/tables/${table2Id}/reservations`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({
        customerName: 'Sam Lee',
        customerPhone: '+1 555-8888',
        partySize: 2,
        reservedFor: new Date(Date.now() + 3600_000).toISOString(),
      });
    expect(validResv.status).toBe(201);
  });
});
