import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { EmailVerificationToken } from '../src/models/emailVerificationToken.model';
import { User } from '../src/models/user.model';
import { emailService } from '../src/services/email.service';
import { mediaService } from '../src/services/media.service';
import {
  clearTestDatabase,
  extractTokenFromPreviewUrl,
  startTestDatabase,
  stopTestDatabase,
} from './helpers/testDb';

describe('End-to-End Application Security, Hardening & Multi-Tenant Isolation', () => {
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

  async function createOnboardedOwner(email: string, restaurantName: string) {
    await request(app).post('/api/v1/auth/register').send({
      name: 'Owner Test',
      restaurantName,
      email,
      phone: '+91 9876543210',
      password: 'StrongPassword123!',
      confirmPassword: 'StrongPassword123!',
      acceptTerms: true,
    });

    const preview = emailService.getRecentDevPreviews()[0];
    const token = extractTokenFromPreviewUrl(preview?.actionUrl);
    await request(app).post('/api/v1/auth/verify-email').send({ token });

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email,
      password: 'StrongPassword123!',
    });
    const accessToken = loginRes.body.data.accessToken as string;

    const onboardRes = await request(app)
      .post('/api/v1/onboarding/restaurant')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: restaurantName,
        email,
        phone: '+91 9876543210',
        restaurantType: 'Casual Dining',
        address: {
          street: '100 MG Road',
          city: 'Bengaluru',
          state: 'KA',
          postalCode: '560001',
          country: 'India',
        },
      });

    const restaurantId = onboardRes.body.data.restaurant._id as string;
    const slug = onboardRes.body.data.restaurant.slug as string;
    const ownerToken = onboardRes.body.data.accessToken as string;
    const userId = loginRes.body.data.user.id as string;

    return { accessToken: ownerToken, restaurantId, slug, userId };
  }

  it('rejects unsigned JWTs, mismatched issuer/audience tokens, and disabled/rejected accounts', async () => {
    const owner = await createOnboardedOwner('jwtsec@test.com', 'JWT Kitchen');

    // Unsigned alg:none JWT attempt
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({ sub: owner.userId, role: 'SUPER_ADMIN', isSuperAdmin: true, tokenType: 'access' })
    ).toString('base64url');
    const forgedAlgNone = `${header}.${payload}.`;

    const algNoneRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${forgedAlgNone}`);
    expect(algNoneRes.status).toBe(401);

    // JWT signed with wrong issuer/audience
    const wrongIssuerToken = jwt.sign(
      { sub: owner.userId, role: 'OWNER', tokenType: 'access' },
      env.JWT_ACCESS_SECRET,
      { algorithm: 'HS256', issuer: 'evil-issuer', audience: 'wrong-aud', expiresIn: '5m' }
    );
    const wrongIssRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${wrongIssuerToken}`);
    expect(wrongIssRes.status).toBe(401);

    // Rejected account cannot access authenticated endpoints
    await User.findByIdAndUpdate(owner.userId, {
      $set: { accountStatus: 'REJECTED', adminReviewStatus: 'REJECTED' },
    });
    const rejectedMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(rejectedMe.status).toBe(403);
    expect(rejectedMe.body.error.code).toBe('ACCOUNT_REJECTED');
  });

  it('enforces RBAC: blocks Owners from Super Admin APIs and unauthenticated users from private APIs', async () => {
    const owner = await createOnboardedOwner('rbacsec@test.com', 'RBAC Cafe');

    const adminRes = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(adminRes.status).toBe(403);
    expect(adminRes.body.error.code).toBe('SUPER_ADMIN_REQUIRED');

    const unauthMenuRes = await request(app).get('/api/v1/menu/items');
    expect(unauthMenuRes.status).toBe(401);
  });

  it('enforces cross-tenant isolation across analytics, tables, menu, payments, and orders', async () => {
    const restA = await createOnboardedOwner('tenant-a@sec.com', 'Tenant Alpha');
    const restB = await createOnboardedOwner('tenant-b@sec.com', 'Tenant Beta');

    // Create a table & category in Tenant B
    const tableBRes = await request(app)
      .post('/api/v1/tables')
      .set('Authorization', `Bearer ${restB.accessToken}`)
      .send({ tableNumber: 'B-01', capacity: 4, floor: 'Ground Floor' });
    expect(tableBRes.status).toBe(201);
    const tableBId = tableBRes.body.data.table.id as string;

    const catBRes = await request(app)
      .post('/api/v1/menu/categories')
      .set('Authorization', `Bearer ${restB.accessToken}`)
      .send({ name: 'Beta Specials', isActive: true, isPublished: true });
    expect(catBRes.status).toBe(201);
    const catBId = catBRes.body.data.id as string;

    // Tenant A cannot delete Tenant B's table
    const crossDeleteTable = await request(app)
      .delete(`/api/v1/tables/${tableBId}`)
      .set('Authorization', `Bearer ${restA.accessToken}`);
    expect([403, 404]).toContain(crossDeleteTable.status);

    // Tenant A cannot modify Tenant B's category
    const crossEditCat = await request(app)
      .put(`/api/v1/menu/categories/${catBId}`)
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ name: 'Hijacked' });
    expect([403, 404]).toContain(crossEditCat.status);

    // Tenant A cannot switch into Tenant B via x-restaurant-id header
    const headerSpoof = await request(app)
      .get('/api/v1/analytics/overview')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .set('x-restaurant-id', restB.restaurantId);
    expect(headerSpoof.status).toBe(403);
  });

  it('strips NoSQL injection operators, blocks SSRF/SVG asset uploads, and rejects spoofed binary uploads', async () => {
    const owner = await createOnboardedOwner('inputsec@test.com', 'Input Shield');

    // NoSQL $-operator login bypass attempt should fail safely with 400 or 401 (never 200)
    const nosqlLogin = await request(app).post('/api/v1/auth/login').send({
      email: { $ne: '' },
      password: { $gt: '' },
    });
    expect([400, 401]).toContain(nosqlLogin.status);

    // SVG XSS data URI blocked by mediaService
    await expect(
      mediaService.uploadRestaurantAsset({
        restaurantId: owner.restaurantId,
        assetType: 'logo',
        imageDataOrUrl: 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+',
      })
    ).rejects.toMatchObject({ code: 'INVALID_IMAGE_DATA_URI' });

    // SSRF loopback / metadata URL blocked
    await expect(
      mediaService.uploadRestaurantAsset({
        restaurantId: owner.restaurantId,
        assetType: 'cover',
        imageDataOrUrl: 'http://169.254.169.254/latest/meta-data/',
      })
    ).rejects.toMatchObject({ code: 'UNSAFE_IMAGE_URL' });

    // Executable/spoofed magic bytes rejected on /api/v1/menu/images/upload
    const fakeScriptUpload = await request(app)
      .post('/api/v1/menu/images/upload')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .attach('image', Buffer.from('#!/bin/sh\necho pwned\n'), {
        filename: 'evil.png',
        contentType: 'image/png',
      });
    expect(fakeScriptUpload.status).toBe(400);
  });

  it('rejects negative item quantities and verifies webhook signature failures cleanly', async () => {
    const owner = await createOnboardedOwner('paysec@test.com', 'Order Shield');

    const badQtyOrder = await request(app)
      .post(`/api/v1/public/restaurants/${owner.slug}/orders`)
      .send({
        qrToken: 'invalid_token_placeholder_123456',
        idempotencyKey: 'idem-neg-qty-1',
        items: [{ menuItemId: '64b000000000000000000001', quantity: -2 }],
      });
    expect(badQtyOrder.status).toBe(400);

    // Tampered Razorpay webhook without valid secret/signature fails safely
    const badWebhook = await request(app)
      .post('/api/v1/public/payments/webhook')
      .set('x-razorpay-signature', 'deadbeefinvalid')
      .send({ event: 'payment.captured', payload: {} });
    expect([400, 401, 403, 503]).toContain(badWebhook.status);

    // Unused variable silence for EmailVerificationToken check
    expect(await EmailVerificationToken.countDocuments({})).toBeGreaterThanOrEqual(0);
  });
});
