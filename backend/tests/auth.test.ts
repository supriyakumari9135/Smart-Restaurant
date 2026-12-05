import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { EmailVerificationToken } from '../src/models/emailVerificationToken.model';
import { PasswordResetToken } from '../src/models/passwordResetToken.model';
import { User } from '../src/models/user.model';
import { emailService } from '../src/services/email.service';
import { generateOpaqueToken, hashToken } from '../src/utils/crypto';
import { hashPassword } from '../src/utils/password';
import {
  clearTestDatabase,
  extractCookieMap,
  extractTokenFromPreviewUrl,
  startTestDatabase,
  stopTestDatabase,
} from './helpers/testDb';

describe('Authentication, JWT Rotation & Password Lifecycle', () => {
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

  const validOwnerPayload = {
    name: 'Aarav Mehta',
    email: 'Aarav@SaffronOak.com',
    phone: '+1 555-0142',
    password: 'StrongPassword123!',
    confirmPassword: 'StrongPassword123!',
    acceptTerms: true,
  };

  async function registerAndVerifyOwner(overrides: Partial<typeof validOwnerPayload> = {}) {
    const payload = { ...validOwnerPayload, ...overrides };
    const regRes = await request(app).post('/api/v1/auth/register').send(payload);
    expect(regRes.status).toBe(201);

    const preview = emailService.getRecentDevPreviews()[0];
    const verifyToken = extractTokenFromPreviewUrl(preview?.actionUrl);

    const verifyRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: verifyToken });
    expect(verifyRes.status).toBe(200);
    return verifyRes;
  }

  it('registers a new owner, stores hashed verification token, and prevents duplicate emails', async () => {
    const res = await request(app).post('/api/v1/auth/register').send(validOwnerPayload);
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe('Aarav@SaffronOak.com');
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.user.accountStatus).toBe('PENDING_VERIFICATION');

    const dbToken = await EmailVerificationToken.findOne({});
    expect(dbToken).not.toBeNull();
    const rawToken = extractTokenFromPreviewUrl(res.body.data.devEmailPreview.actionUrl);
    expect(dbToken?.tokenHash).not.toBe(rawToken);
    expect(dbToken?.tokenHash).toBe(hashToken(rawToken));

    // Normalized duplicate email check
    const dupRes = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...validOwnerPayload, email: 'aarav@saffronoak.com' });
    expect(dupRes.status).toBe(409);
  });

  it('rejects invalid email and weak passwords on registration', async () => {
    const invalidEmail = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...validOwnerPayload, email: 'not-an-email' });
    expect(invalidEmail.status).toBe(400);

    const weakPwd = await request(app)
      .post('/api/v1/auth/register')
      .send({
        ...validOwnerPayload,
        password: 'weak',
        confirmPassword: 'weak',
      });
    expect(weakPwd.status).toBe(400);
  });

  it('blocks login for unverified and suspended accounts and handles wrong password', async () => {
    await request(app).post('/api/v1/auth/register').send(validOwnerPayload);

    // Unverified login attempt
    const unverifiedRes = await request(app).post('/api/v1/auth/login').send({
      email: 'aarav@saffronoak.com',
      password: validOwnerPayload.password,
    });
    expect(unverifiedRes.status).toBe(403);
    expect(unverifiedRes.body.error.code).toBe('ACCOUNT_UNDER_REVIEW');

    // Verify account
    const preview = emailService.getRecentDevPreviews()[0];
    const verifyToken = extractTokenFromPreviewUrl(preview?.actionUrl);
    await request(app).post('/api/v1/auth/verify-email').send({ token: verifyToken });

    // Wrong password
    const wrongPwd = await request(app).post('/api/v1/auth/login').send({
      email: 'aarav@saffronoak.com',
      password: 'WrongPassword999!',
    });
    expect(wrongPwd.status).toBe(401);
    expect(wrongPwd.body.error.code).toBe('INVALID_CREDENTIALS');

    // Successful login
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'aarav@saffronoak.com',
      password: validOwnerPayload.password,
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.accessToken).toBeDefined();

    // Suspend account & verify blocked
    await User.updateOne(
      { normalizedEmail: 'aarav@saffronoak.com' },
      { $set: { accountStatus: 'SUSPENDED' } }
    );
    const suspendedLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'aarav@saffronoak.com',
      password: validOwnerPayload.password,
    });
    expect(suspendedLogin.status).toBe(403);
    expect(suspendedLogin.body.error.code).toBe('ACCOUNT_SUSPENDED');
  });

  it('supports refresh token rotation and revokes the entire token family on reuse', async () => {
    await registerAndVerifyOwner();

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'aarav@saffronoak.com',
      password: validOwnerPayload.password,
    });
    expect(loginRes.status).toBe(200);

    const firstCookies = extractCookieMap(loginRes.headers['set-cookie']);
    const firstCookieHeader = `sr_refresh_token=${firstCookies.sr_refresh_token}; sr_csrf_token=${firstCookies.sr_csrf_token}`;

    // Rotate refresh token cleanly
    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', firstCookieHeader)
      .set('x-csrf-token', firstCookies.sr_csrf_token);
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toBeDefined();

    const rotatedCookies = extractCookieMap(refreshRes.headers['set-cookie']);
    expect(rotatedCookies.sr_refresh_token).not.toBe(firstCookies.sr_refresh_token);

    // Attempt to reuse the FIRST (already rotated) refresh token -> triggers family revocation!
    const reuseRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', firstCookieHeader)
      .set('x-csrf-token', firstCookies.sr_csrf_token);
    expect(reuseRes.status).toBe(401);
    expect(reuseRes.body.error.code).toBe('REFRESH_TOKEN_REUSED');

    // Now even the newer rotated token in that same family must be revoked!
    const rotatedCookieHeader = `sr_refresh_token=${rotatedCookies.sr_refresh_token}; sr_csrf_token=${rotatedCookies.sr_csrf_token}`;
    const postReuseRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', rotatedCookieHeader)
      .set('x-csrf-token', rotatedCookies.sr_csrf_token);
    expect(postReuseRes.status).toBe(401);
  });

  it('revokes session on logout and revokes all sessions on logout-all', async () => {
    await registerAndVerifyOwner();

    const session1 = await request(app).post('/api/v1/auth/login').send({
      email: 'aarav@saffronoak.com',
      password: validOwnerPayload.password,
    });
    const session2 = await request(app).post('/api/v1/auth/login').send({
      email: 'aarav@saffronoak.com',
      password: validOwnerPayload.password,
    });

    const c1 = extractCookieMap(session1.headers['set-cookie']);
    const c2 = extractCookieMap(session2.headers['set-cookie']);

    // Logout session 1
    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', `sr_refresh_token=${c1.sr_refresh_token}; sr_csrf_token=${c1.sr_csrf_token}`)
      .set('x-csrf-token', c1.sr_csrf_token);
    expect(logoutRes.status).toBe(200);

    const refreshAfterLogout = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', `sr_refresh_token=${c1.sr_refresh_token}; sr_csrf_token=${c1.sr_csrf_token}`)
      .set('x-csrf-token', c1.sr_csrf_token);
    expect(refreshAfterLogout.status).toBe(401);

    // Logout all using session 2 access token -> revokes session 2 too
    const logoutAllRes = await request(app)
      .post('/api/v1/auth/logout-all')
      .set('Authorization', `Bearer ${session2.body.data.accessToken}`)
      .set('Cookie', `sr_refresh_token=${c2.sr_refresh_token}; sr_csrf_token=${c2.sr_csrf_token}`)
      .set('x-csrf-token', c2.sr_csrf_token);
    expect(logoutAllRes.status).toBe(200);

    const refreshS2 = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', `sr_refresh_token=${c2.sr_refresh_token}; sr_csrf_token=${c2.sr_csrf_token}`)
      .set('x-csrf-token', c2.sr_csrf_token);
    expect(refreshS2.status).toBe(401);
  });

  it('supports password reset and rejects expired reset tokens without enumerating emails', async () => {
    await registerAndVerifyOwner();

    // Non-existent email returns identical 200 generic response
    const unknownForgot = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'nobody@example.com' });
    expect(unknownForgot.status).toBe(200);

    const forgotRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'aarav@saffronoak.com' });
    expect(forgotRes.status).toBe(200);

    const resetPreview = emailService
      .getRecentDevPreviews()
      .find((p) => p.template === 'password-reset');
    const resetToken = extractTokenFromPreviewUrl(resetPreview?.actionUrl);

    const resetRes = await request(app).post('/api/v1/auth/reset-password').send({
      token: resetToken,
      password: 'NewStrongPassword456!',
      confirmPassword: 'NewStrongPassword456!',
    });
    expect(resetRes.status).toBe(200);

    // Old password fails, new password succeeds
    const oldLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'aarav@saffronoak.com',
      password: validOwnerPayload.password,
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'aarav@saffronoak.com',
      password: 'NewStrongPassword456!',
    });
    expect(newLogin.status).toBe(200);

    // Expired reset token rejected
    const user = await User.findOne({ normalizedEmail: 'aarav@saffronoak.com' });
    const expiredRaw = generateOpaqueToken(32);
    await PasswordResetToken.create({
      userId: user!._id,
      tokenHash: hashToken(expiredRaw),
      expiresAt: new Date(Date.now() - 1000),
    });

    const expiredRes = await request(app).post('/api/v1/auth/reset-password').send({
      token: expiredRaw,
      password: 'AnotherStrongPassword789!',
      confirmPassword: 'AnotherStrongPassword789!',
    });
    expect(expiredRes.status).toBe(400);
    expect(expiredRes.body.error.code).toBe('INVALID_RESET_TOKEN');
  });

  it('issues a tracking ID on registration, supports public status tracking, and requires admin approval before login', async () => {
    const regRes = await request(app)
      .post('/api/v1/auth/register')
      .send({
        ...validOwnerPayload,
        restaurantName: 'Royal Spice Bistro',
      });
    expect(regRes.status).toBe(201);
    const trackingId = regRes.body.data.trackingId as string;
    const ownerUserId = regRes.body.data.user.id as string;
    expect(trackingId).toMatch(/^TRK-\d{8}-[A-Z0-9]{6}$/);
    expect(regRes.body.data.reviewStatus).toBe('UNDER_REVIEW');

    // Public status lookup by tracking ID
    const trackUnderReview = await request(app)
      .get('/api/v1/auth/registration-status')
      .query({ trackingId });
    expect(trackUnderReview.status).toBe(200);
    expect(trackUnderReview.body.data.reviewStatus).toBe('UNDER_REVIEW');
    expect(trackUnderReview.body.data.restaurantNameHint).toBe('Royal Spice Bistro');
    expect(trackUnderReview.body.data.canLogin).toBe(false);

    // Create Super Admin and sign in
    const adminPasswordHash = await hashPassword('AdminStrong123!');
    await User.create({
      name: 'Platform Admin',
      email: 'superadmin@smartrestaurant.test',
      normalizedEmail: 'superadmin@smartrestaurant.test',
      passwordHash: adminPasswordHash,
      emailVerified: true,
      accountStatus: 'ACTIVE',
      isSuperAdmin: true,
    });
    const adminLoginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'superadmin@smartrestaurant.test',
      password: 'AdminStrong123!',
    });
    expect(adminLoginRes.status).toBe(200);
    const adminToken = adminLoginRes.body.data.accessToken as string;

    // Super Admin approves the owner registration
    const approveRes = await request(app)
      .patch(`/api/v1/admin/users/${ownerUserId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE', note: 'Verified business details' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.accountStatus).toBe('ACTIVE');
    expect(approveRes.body.data.adminReviewStatus).toBe('APPROVED');

    // Status tracker now reflects APPROVED + canLogin: true
    const trackApproved = await request(app)
      .get('/api/v1/auth/registration-status')
      .query({ trackingId });
    expect(trackApproved.status).toBe(200);
    expect(trackApproved.body.data.reviewStatus).toBe('APPROVED');
    expect(trackApproved.body.data.canLogin).toBe(true);

    // Owner can now sign in cleanly
    const ownerLoginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'aarav@saffronoak.com',
      password: validOwnerPayload.password,
    });
    expect(ownerLoginRes.status).toBe(200);
    expect(ownerLoginRes.body.data.accessToken).toBeDefined();

    // Register a second restaurant and test rejection flow
    const reg2Res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        ...validOwnerPayload,
        email: 'rejected@bistro.com',
        restaurantName: 'Unverified Kitchen',
      });
    expect(reg2Res.status).toBe(201);
    const rejectedUserId = reg2Res.body.data.user.id as string;
    const rejectedTrackingId = reg2Res.body.data.trackingId as string;

    const rejectRes = await request(app)
      .patch(`/api/v1/admin/users/${rejectedUserId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'REJECT', note: 'Incomplete contact information' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.accountStatus).toBe('REJECTED');

    const trackRejected = await request(app)
      .get('/api/v1/auth/registration-status')
      .query({ trackingId: rejectedTrackingId });
    expect(trackRejected.status).toBe(200);
    expect(trackRejected.body.data.reviewStatus).toBe('REJECTED');
    expect(trackRejected.body.data.reviewNote).toBe('Incomplete contact information');
    expect(trackRejected.body.data.canLogin).toBe(false);

    const rejectedLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'rejected@bistro.com',
      password: validOwnerPayload.password,
    });
    expect(rejectedLogin.status).toBe(403);
    expect(rejectedLogin.body.error.code).toBe('ACCOUNT_REJECTED');
  });
});
