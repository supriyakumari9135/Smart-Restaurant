import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { RestaurantInvitation } from '../src/models/restaurantInvitation.model';
import { emailService } from '../src/services/email.service';
import {
  clearTestDatabase,
  extractTokenFromPreviewUrl,
  startTestDatabase,
  stopTestDatabase,
} from './helpers/testDb';

describe('Staff Invitation Lifecycle & Validation', () => {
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

  async function setupOwner() {
    await request(app).post('/api/v1/auth/register').send({
      name: 'Owner Test',
      email: 'owner@venue.com',
      phone: '+1 555-1234',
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
        name: 'Venue Bistro',
        email: 'owner@venue.com',
        phone: '+1 555-1234',
        restaurantType: 'Casual Dining',
        address: {
          street: '50 Oak Ave',
          city: 'Denver',
          state: 'CO',
          postalCode: '80202',
          country: 'USA',
        },
      });
    return onboardRes.body.data.accessToken as string;
  }

  it('prevents duplicate invitations, supports resend, revoke, and rejects expired/invalid tokens', async () => {
    const ownerToken = await setupOwner();

    // Create invitation
    const createRes = await request(app)
      .post('/api/v1/staff/invitations')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        email: 'staff@venue.com',
        staffName: 'Priya Chef',
        role: 'KITCHEN',
      });
    expect(createRes.status).toBe(201);
    const invitationId = createRes.body.data.invitation.id as string;
    const firstToken = extractTokenFromPreviewUrl(
      createRes.body.data.devEmailPreview.actionUrl
    );

    // Duplicate invitation blocked
    const dupRes = await request(app)
      .post('/api/v1/staff/invitations')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: 'STAFF@venue.com', role: 'WAITER' });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('DUPLICATE_INVITATION');

    // Resend rotates token -> old token becomes invalid
    const resendRes = await request(app)
      .post('/api/v1/staff/invitations/resend')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ invitationId });
    expect(resendRes.status).toBe(200);
    const rotatedToken = extractTokenFromPreviewUrl(
      resendRes.body.data.devEmailPreview.actionUrl
    );
    expect(rotatedToken).not.toBe(firstToken);

    const oldTokenAccept = await request(app).post('/api/v1/staff/invitations/accept').send({
      token: firstToken,
      name: 'Priya Chef',
      password: 'ChefPassword123!',
      confirmPassword: 'ChefPassword123!',
    });
    expect(oldTokenAccept.status).toBe(400);

    // Revoke invitation -> cannot accept revoked token
    const revokeRes = await request(app)
      .delete(`/api/v1/staff/invitations/${invitationId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(revokeRes.status).toBe(200);

    const revokedAccept = await request(app).post('/api/v1/staff/invitations/accept').send({
      token: rotatedToken,
      name: 'Priya Chef',
      password: 'ChefPassword123!',
      confirmPassword: 'ChefPassword123!',
    });
    expect(revokedAccept.status).toBe(400);

    // Expired invitation rejected
    const secondInv = await request(app)
      .post('/api/v1/staff/invitations')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: 'waiter@venue.com', role: 'WAITER' });
    const secondId = secondInv.body.data.invitation.id as string;
    const secondToken = extractTokenFromPreviewUrl(
      secondInv.body.data.devEmailPreview.actionUrl
    );
    await RestaurantInvitation.updateOne(
      { _id: secondId },
      { $set: { expiresAt: new Date(Date.now() - 5000) } }
    );

    const expiredAccept = await request(app).post('/api/v1/staff/invitations/accept').send({
      token: secondToken,
      name: 'Waiter Late',
      password: 'WaiterPassword123!',
      confirmPassword: 'WaiterPassword123!',
    });
    expect(expiredAccept.status).toBe(400);
  });
});
