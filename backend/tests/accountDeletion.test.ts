import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { AuditLog } from '../src/models/auditLog.model';
import { MenuCategory } from '../src/models/menuCategory.model';
import { MenuItem } from '../src/models/menuItem.model';
import { Restaurant } from '../src/models/restaurant.model';
import { RestaurantMembership } from '../src/models/restaurantMembership.model';
import { Subscription } from '../src/models/subscription.model';
import { Table } from '../src/models/table.model';
import { User } from '../src/models/user.model';
import { emailService } from '../src/services/email.service';
import { menuCacheService } from '../src/services/menuCache.service';
import {
  clearTestDatabase,
  extractTokenFromPreviewUrl,
  startTestDatabase,
  stopTestDatabase,
} from './helpers/testDb';

describe('Account & Data Deletion Request Workflow', () => {
  const app = createApp();

  beforeAll(async () => {
    await startTestDatabase();
  });

  beforeEach(async () => {
    menuCacheService.clearAll();
    await clearTestDatabase();
  });

  afterAll(async () => {
    await stopTestDatabase();
  });

  async function setupOwnerWithData(email: string, name: string) {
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

    expect(onboardRes.status).toBe(201);
    const ownerToken = onboardRes.body.data.accessToken as string;
    const restaurantId = onboardRes.body.data.restaurant._id as string;

    await request(app)
      .post('/api/v1/tables')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ tableNumber: 'T-01', capacity: 4, floor: 'Main' })
      .expect(201);

    const catRes = await request(app)
      .post('/api/v1/menu/categories')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Starters', isActive: true, isPublished: true })
      .expect(201);

    await request(app)
      .post('/api/v1/menu/items')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        categoryId: catRes.body.data.id,
        name: 'Masala Papad',
        price: 99,
        dietaryType: 'VEG',
        isAvailable: true,
        isPublished: true,
      })
      .expect(201);

    return { ownerToken, restaurantId };
  }

  async function createVerifiedSuperAdmin(email = 'superadmin-del@platform.local') {
    const { hashPassword } = await import('../src/utils/password');
    await User.create({
      name: 'Platform Admin',
      email,
      normalizedEmail: email.toLowerCase(),
      passwordHash: await hashPassword('SuperAdminPass123!'),
      role: 'SUPER_ADMIN',
      isSuperAdmin: true,
      emailVerified: true,
      accountStatus: 'ACTIVE',
    });

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'SuperAdminPass123!' });
    expect(loginRes.status).toBe(200);
    return loginRes.body.data.accessToken as string;
  }

  it('allows owner to request, cancel, get rejected, and permanently delete restaurant & account data upon Super Admin approval', async () => {
    const superToken = await createVerifiedSuperAdmin();
    const { ownerToken, restaurantId } = await setupOwnerWithData(
      'delete-me@test.com',
      'Delete Me Bistro'
    );

    // Invalid confirmation phrase rejected
    const badConfirm = await request(app)
      .post('/api/v1/restaurants/deletion-request')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ confirmText: 'NOPE', reason: 'Closing' });
    expect(badConfirm.status).toBe(400);

    // Submit valid request
    const submit1 = await request(app)
      .post('/api/v1/restaurants/deletion-request')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ confirmText: 'DELETE', reason: 'Shutting down branch' });
    expect(submit1.status).toBe(201);
    expect(submit1.body.data.deletionRequest.status).toBe('PENDING');

    // Duplicate pending request blocked
    const dupSubmit = await request(app)
      .post('/api/v1/restaurants/deletion-request')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ confirmText: 'DELETE' });
    expect(dupSubmit.status).toBe(409);

    // Withdraw request
    const withdrawRes = await request(app)
      .delete('/api/v1/restaurants/deletion-request')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(withdrawRes.status).toBe(200);
    expect(withdrawRes.body.data.deletionRequest.status).toBe('CANCELLED');

    // Re-submit & Super Admin rejects
    const submit2 = await request(app)
      .post('/api/v1/restaurants/deletion-request')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ confirmText: 'DELETE', reason: 'Closing permanently' });
    expect(submit2.status).toBe(201);
    const req2Id = submit2.body.data.deletionRequest.id as string;

    // Owner cannot approve their own request
    const ownerAdminAttempt = await request(app)
      .patch(`/api/v1/admin/deletion-requests/${req2Id}/review`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ decision: 'APPROVE' });
    expect(ownerAdminAttempt.status).toBe(403);

    const rejectRes = await request(app)
      .patch(`/api/v1/admin/deletion-requests/${req2Id}/review`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ decision: 'REJECT', note: 'Pending invoice settlement' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.status).toBe('REJECTED');

    // Restaurant still exists after rejection
    expect(await Restaurant.findById(restaurantId)).toBeTruthy();

    // Re-submit & Super Admin approves permanent deletion
    const submit3 = await request(app)
      .post('/api/v1/restaurants/deletion-request')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ confirmText: 'DELETE', reason: 'All settled, delete account & data' });
    expect(submit3.status).toBe(201);
    const req3Id = submit3.body.data.deletionRequest.id as string;

    const listAdmin = await request(app)
      .get('/api/v1/admin/deletion-requests?status=PENDING')
      .set('Authorization', `Bearer ${superToken}`);
    expect(listAdmin.status).toBe(200);
    expect(listAdmin.body.data.length).toBe(1);

    const approveRes = await request(app)
      .patch(`/api/v1/admin/deletion-requests/${req3Id}/review`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ decision: 'APPROVE', note: 'Verified and approved' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe('APPROVED');
    expect(approveRes.body.data.deletionSummary.restaurants).toBe(1);
    expect(approveRes.body.data.deletionSummary.users).toBe(1);

    // Verify all tenant records & owner user account were permanently deleted
    expect(await Restaurant.findById(restaurantId)).toBeNull();
    expect(await User.findOne({ email: 'delete-me@test.com' })).toBeNull();
    expect(await RestaurantMembership.countDocuments({ restaurantId })).toBe(0);
    expect(await Table.countDocuments({ restaurantId })).toBe(0);
    expect(await MenuCategory.countDocuments({ restaurantId })).toBe(0);
    expect(await MenuItem.countDocuments({ restaurantId })).toBe(0);
    expect(await Subscription.countDocuments({ restaurantId })).toBe(0);

    // Login fails cleanly for deleted user
    const deletedLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'delete-me@test.com',
      password: 'OwnerPassword123!',
    });
    expect(deletedLogin.status).toBe(401);

    // Audit log recorded
    const audit = await AuditLog.findOne({ action: 'admin.restaurant_deletion_approved' }).lean();
    expect(audit).toBeTruthy();
  });
});
