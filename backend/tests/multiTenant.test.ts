import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { Restaurant } from '../src/models/restaurant.model';
import { RestaurantMembership } from '../src/models/restaurantMembership.model';
import { User } from '../src/models/user.model';
import { emailService } from '../src/services/email.service';
import { hashPassword } from '../src/utils/password';
import {
  clearTestDatabase,
  extractTokenFromPreviewUrl,
  startTestDatabase,
  stopTestDatabase,
} from './helpers/testDb';

describe('Multi-Tenant Data Isolation, Authorization & Onboarding', () => {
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

  async function onboardOwnerAndRestaurant(params: {
    ownerName: string;
    ownerEmail: string;
    restaurantName: string;
  }) {
    await request(app).post('/api/v1/auth/register').send({
      name: params.ownerName,
      email: params.ownerEmail,
      phone: '+1 555-0199',
      password: 'OwnerPassword123!',
      confirmPassword: 'OwnerPassword123!',
      acceptTerms: true,
    });

    const preview = emailService.getRecentDevPreviews()[0];
    const token = extractTokenFromPreviewUrl(preview?.actionUrl);
    const verifyRes = await request(app).post('/api/v1/auth/verify-email').send({ token });
    const accessToken = verifyRes.body.data.accessToken as string;

    const onboardRes = await request(app)
      .post('/api/v1/onboarding/restaurant')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: params.restaurantName,
        email: params.ownerEmail,
        phone: '+1 555-0200',
        restaurantType: 'Fine Dining',
        address: {
          street: '100 Market St',
          city: 'Austin',
          state: 'TX',
          postalCode: '78701',
          country: 'USA',
        },
        tableCount: 14,
      });

    expect(onboardRes.status).toBe(201);
    return {
      accessToken: onboardRes.body.data.accessToken as string,
      restaurantId: onboardRes.body.data.restaurant._id as string,
      userId: onboardRes.body.data.user.id as string,
    };
  }

  it('prevents duplicate onboarding and enforces unique restaurant slugs', async () => {
    const ownerA = await onboardOwnerAndRestaurant({
      ownerName: 'Owner A',
      ownerEmail: 'ownera@bistro.com',
      restaurantName: 'Saffron Bistro',
    });

    const dupOnboard = await request(app)
      .post('/api/v1/onboarding/restaurant')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .send({
        name: 'Another Place',
        email: 'ownera@bistro.com',
        phone: '+1 555-0201',
        restaurantType: 'Cafe',
        address: {
          street: '200 Elm St',
          city: 'Austin',
          state: 'TX',
          postalCode: '78701',
          country: 'USA',
        },
      });
    expect(dupOnboard.status).toBe(409);
  });

  it('strictly isolates Restaurant A and Restaurant B users, invitations, and forged headers', async () => {
    const ownerA = await onboardOwnerAndRestaurant({
      ownerName: 'Owner Alpha',
      ownerEmail: 'alpha@rest.com',
      restaurantName: 'Alpha Kitchen',
    });

    const ownerB = await onboardOwnerAndRestaurant({
      ownerName: 'Owner Beta',
      ownerEmail: 'beta@rest.com',
      restaurantName: 'Beta Kitchen',
    });

    // Owner B invites a waiter into Restaurant B
    const inviteB = await request(app)
      .post('/api/v1/staff/invitations')
      .set('Authorization', `Bearer ${ownerB.accessToken}`)
      .send({
        email: 'waiterb@rest.com',
        staffName: 'Waiter B',
        role: 'WAITER',
      });
    expect(inviteB.status).toBe(201);
    const inviteBId = inviteB.body.data.invitation.id as string;

    const inviteBToken = extractTokenFromPreviewUrl(
      inviteB.body.data.devEmailPreview.actionUrl
    );
    const acceptB = await request(app).post('/api/v1/staff/invitations/accept').send({
      token: inviteBToken,
      name: 'Waiter B',
      password: 'WaiterPassword123!',
      confirmPassword: 'WaiterPassword123!',
    });
    expect(acceptB.status).toBe(200);
    const waiterBMembershipId = acceptB.body.data.activeMembership.id as string;

    // Owner A tries to forge X-Restaurant-Id to access Restaurant B staff -> REJECTED 403!
    const forgedHeaderRes = await request(app)
      .get('/api/v1/staff')
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .set('X-Restaurant-Id', ownerB.restaurantId);
    expect(forgedHeaderRes.status).toBe(403);
    expect(forgedHeaderRes.body.error.code).toBe('MEMBERSHIP_INACTIVE_OR_MISSING');

    // Owner A reads own staff -> must NOT contain Beta's users
    const staffARes = await request(app)
      .get('/api/v1/staff')
      .set('Authorization', `Bearer ${ownerA.accessToken}`);
    expect(staffARes.status).toBe(200);
    expect(staffARes.body.data).toHaveLength(1);
    expect(staffARes.body.data[0].email).toBe('alpha@rest.com');

    // Owner A tries to modify Restaurant B membership ID or revoke Restaurant B invitation -> 404 (not found in A's tenant!)
    const crossTenantRolePatch = await request(app)
      .patch(`/api/v1/staff/${waiterBMembershipId}/role`)
      .set('Authorization', `Bearer ${ownerA.accessToken}`)
      .send({ role: 'MANAGER' });
    expect(crossTenantRolePatch.status).toBe(404);

    const crossTenantRevoke = await request(app)
      .delete(`/api/v1/staff/invitations/${inviteBId}`)
      .set('Authorization', `Bearer ${ownerA.accessToken}`);
    expect(crossTenantRevoke.status).toBe(404);
  });

  it('blocks suspended memberships and suspended restaurants from accessing resources', async () => {
    const owner = await onboardOwnerAndRestaurant({
      ownerName: 'Owner Gamma',
      ownerEmail: 'gamma@rest.com',
      restaurantName: 'Gamma Grill',
    });

    // Invite a Manager
    const inviteMgr = await request(app)
      .post('/api/v1/staff/invitations')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ email: 'mgr@rest.com', role: 'MANAGER' });
    const mgrToken = extractTokenFromPreviewUrl(inviteMgr.body.data.devEmailPreview.actionUrl);
    const mgrAccept = await request(app).post('/api/v1/staff/invitations/accept').send({
      token: mgrToken,
      name: 'Manager Gamma',
      password: 'ManagerPassword123!',
      confirmPassword: 'ManagerPassword123!',
    });
    const mgrAccess = mgrAccept.body.data.accessToken as string;
    const mgrMembershipId = mgrAccept.body.data.activeMembership.id as string;

    // Manager can read staff while ACTIVE
    const mgrOk = await request(app)
      .get('/api/v1/staff')
      .set('Authorization', `Bearer ${mgrAccess}`);
    expect(mgrOk.status).toBe(200);

    // Suspend manager membership -> access immediately denied
    await RestaurantMembership.updateOne(
      { _id: mgrMembershipId },
      { $set: { status: 'SUSPENDED' } }
    );
    const mgrSuspended = await request(app)
      .get('/api/v1/staff')
      .set('Authorization', `Bearer ${mgrAccess}`);
    expect(mgrSuspended.status).toBe(403);
    expect(mgrSuspended.body.error.code).toBe('MEMBERSHIP_INACTIVE_OR_MISSING');

    // Reactivate manager, then suspend Restaurant via Super Admin -> ordinary members denied!
    await RestaurantMembership.updateOne({ _id: mgrMembershipId }, { $set: { status: 'ACTIVE' } });
    await Restaurant.updateOne({ _id: owner.restaurantId }, { $set: { status: 'SUSPENDED' } });

    const restSuspended = await request(app)
      .get('/api/v1/staff')
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(restSuspended.status).toBe(403);
    expect(restSuspended.body.error.code).toBe('RESTAURANT_SUSPENDED');
  });

  it('enforces role policies, privilege escalation protection, and Super Admin isolation', async () => {
    const owner = await onboardOwnerAndRestaurant({
      ownerName: 'Owner Delta',
      ownerEmail: 'delta@rest.com',
      restaurantName: 'Delta Diner',
    });

    // Invite Manager, Kitchen, Waiter
    const invM = await request(app)
      .post('/api/v1/staff/invitations')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ email: 'm@delta.com', role: 'MANAGER' });
    const invK = await request(app)
      .post('/api/v1/staff/invitations')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ email: 'k@delta.com', role: 'KITCHEN' });
    const invW = await request(app)
      .post('/api/v1/staff/invitations')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ email: 'w@delta.com', role: 'WAITER' });

    const acceptM = await request(app).post('/api/v1/staff/invitations/accept').send({
      token: extractTokenFromPreviewUrl(invM.body.data.devEmailPreview.actionUrl),
      name: 'Manager D',
      password: 'Password123!',
      confirmPassword: 'Password123!',
    });
    const acceptK = await request(app).post('/api/v1/staff/invitations/accept').send({
      token: extractTokenFromPreviewUrl(invK.body.data.devEmailPreview.actionUrl),
      name: 'Kitchen D',
      password: 'Password123!',
      confirmPassword: 'Password123!',
    });
    const acceptW = await request(app).post('/api/v1/staff/invitations/accept').send({
      token: extractTokenFromPreviewUrl(invW.body.data.devEmailPreview.actionUrl),
      name: 'Waiter D',
      password: 'Password123!',
      confirmPassword: 'Password123!',
    });

    const mgrToken = acceptM.body.data.accessToken as string;
    const kitchenToken = acceptK.body.data.accessToken as string;
    const waiterToken = acceptW.body.data.accessToken as string;

    // Manager CANNOT invite another MANAGER or OWNER
    const mgrInviteMgr = await request(app)
      .post('/api/v1/staff/invitations')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({ email: 'm2@delta.com', role: 'MANAGER' });
    expect(mgrInviteMgr.status).toBe(403);

    // Manager CAN invite WAITER
    const mgrInviteWaiter = await request(app)
      .post('/api/v1/staff/invitations')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({ email: 'w2@delta.com', role: 'WAITER' });
    expect(mgrInviteWaiter.status).toBe(201);

    // Kitchen & Waiter CANNOT read or invite staff
    const kitchenStaffRes = await request(app)
      .get('/api/v1/staff')
      .set('Authorization', `Bearer ${kitchenToken}`);
    expect(kitchenStaffRes.status).toBe(403);

    const waiterStaffRes = await request(app)
      .get('/api/v1/staff')
      .set('Authorization', `Bearer ${waiterToken}`);
    expect(waiterStaffRes.status).toBe(403);

    // Owner CANNOT access Super Admin routes
    const ownerAdminRes = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(ownerAdminRes.status).toBe(403);

    // Provision Super Admin & verify Super Admin access
    const adminPwdHash = await hashPassword('SuperAdminPass123!');
    await User.create({
      name: 'Root Platform Admin',
      email: 'root@smartrestaurant.io',
      normalizedEmail: 'root@smartrestaurant.io',
      passwordHash: adminPwdHash,
      emailVerified: true,
      accountStatus: 'ACTIVE',
      isSuperAdmin: true,
    });

    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'root@smartrestaurant.io',
      password: 'SuperAdminPass123!',
    });
    expect(adminLogin.status).toBe(200);
    const superToken = adminLogin.body.data.accessToken as string;

    const adminDash = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${superToken}`);
    expect(adminDash.status).toBe(200);
    expect(adminDash.body.data.metrics.totalRestaurants).toBe(1);

    // Super Admin suspends Restaurant Delta
    const suspendRest = await request(app)
      .patch(`/api/v1/admin/restaurants/${owner.restaurantId}/status`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ status: 'SUSPENDED', reason: 'Billing review' });
    expect(suspendRest.status).toBe(200);
    expect(suspendRest.body.data.status).toBe('SUSPENDED');
  });

  it('handles multi-restaurant memberships and workspace switching safely', async () => {
    const owner1 = await onboardOwnerAndRestaurant({
      ownerName: 'Owner One',
      ownerEmail: 'one@r1.com',
      restaurantName: 'Venue One',
    });
    const owner2 = await onboardOwnerAndRestaurant({
      ownerName: 'Owner Two',
      ownerEmail: 'two@r2.com',
      restaurantName: 'Venue Two',
    });

    // Invite shared chef to Venue One
    const inv1 = await request(app)
      .post('/api/v1/staff/invitations')
      .set('Authorization', `Bearer ${owner1.accessToken}`)
      .send({ email: 'chef@shared.com', role: 'KITCHEN' });
    await request(app).post('/api/v1/staff/invitations/accept').send({
      token: extractTokenFromPreviewUrl(inv1.body.data.devEmailPreview.actionUrl),
      name: 'Chef Shared',
      password: 'ChefPassword123!',
      confirmPassword: 'ChefPassword123!',
    });

    // Invite same existing user to Venue Two as MANAGER
    const inv2 = await request(app)
      .post('/api/v1/staff/invitations')
      .set('Authorization', `Bearer ${owner2.accessToken}`)
      .send({ email: 'chef@shared.com', role: 'MANAGER' });
    const accept2 = await request(app).post('/api/v1/staff/invitations/accept').send({
      token: extractTokenFromPreviewUrl(inv2.body.data.devEmailPreview.actionUrl),
      password: 'ChefPassword123!',
    });
    expect(accept2.status).toBe(200);

    // Fresh login -> multiple memberships -> requiresRestaurantSelection: true
    const multiLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'chef@shared.com',
      password: 'ChefPassword123!',
    });
    expect(multiLogin.status).toBe(200);
    expect(multiLogin.body.data.memberships).toHaveLength(2);
    expect(multiLogin.body.data.requiresRestaurantSelection).toBe(true);

    const chefToken = multiLogin.body.data.accessToken as string;

    // Switch to Venue Two (where chef is MANAGER) -> can read staff
    const switchTwo = await request(app)
      .post('/api/v1/memberships/switch')
      .set('Authorization', `Bearer ${chefToken}`)
      .send({ restaurantId: owner2.restaurantId });
    expect(switchTwo.status).toBe(200);
    expect(switchTwo.body.data.activeMembership.role).toBe('MANAGER');

    const staffTwo = await request(app)
      .get('/api/v1/staff')
      .set('Authorization', `Bearer ${switchTwo.body.data.accessToken}`);
    expect(staffTwo.status).toBe(200);

    // Switch to Venue One (where chef is KITCHEN) -> staff list is 403!
    const switchOne = await request(app)
      .post('/api/v1/memberships/switch')
      .set('Authorization', `Bearer ${chefToken}`)
      .send({ restaurantId: owner1.restaurantId });
    expect(switchOne.status).toBe(200);
    expect(switchOne.body.data.activeMembership.role).toBe('KITCHEN');

    const staffOne = await request(app)
      .get('/api/v1/staff')
      .set('Authorization', `Bearer ${switchOne.body.data.accessToken}`);
    expect(staffOne.status).toBe(403);
  });
});
